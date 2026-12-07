import { Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Suspense, useCallback, useEffect, useMemo, useRef } from 'react'
import {
  ACESFilmicToneMapping,
  type DirectionalLight,
  type Fog,
  type HemisphereLight,
  type PointLight,
  type Scene,
  type ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  type WebGLRenderer,
} from 'three'
import type { Unit } from '../domain/types'
import { useSimulatorStore, type ViewMode } from '../store/useSimulatorStore'
import { BlockModel } from './BlockModel'
import { CameraRig } from './CameraRig'
import { GlbSiteScene } from './GlbSiteScene'
import { InteriorCameraRig } from './InteriorCameraRig'
import { InteriorScene } from './InteriorScene'
import { getProjectedLabels } from './labelRegistry'
import { CAMERA_OVERVIEW } from './sceneConfig'
import { SiteGround } from './SiteGround'
import { syncSkyMaterial, useSkyMaterial } from './SkyDome'
import { evaluateSolarState, HOURS_PER_SECOND, normalizeHour, type SolarSeason } from './solar'
import { SunPathArc } from './SunPathArc'

// İzdüşüm için önceden ayrılmış geçici vektör (sıfır frame-içi tahsis).
const projected = new Vector3()

function LabelProjector() {
  useFrame(({ camera, size }) => {
    const halfW = size.width * 0.5
    const halfH = size.height * 0.5
    for (const entry of getProjectedLabels()) {
      projected.copy(entry.world).project(camera)
      const visible =
        projected.z >= -1 &&
        projected.z <= 1 &&
        projected.x >= -1.15 &&
        projected.x <= 1.15 &&
        projected.y >= -1.15 &&
        projected.y <= 1.15
      const x = Math.round((projected.x * halfW + halfW) * 10) / 10
      const y = Math.round((-projected.y * halfH + halfH) * 10) / 10
      entry.el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`
      entry.el.style.opacity = visible ? '1' : '0'
      entry.el.style.visibility = visible ? 'visible' : 'hidden'
    }
  })
  return null
}

function syncShadowFrustum(sun: DirectionalLight | null, viewMode: ViewMode): void {
  if (!sun) return
  const extent = viewMode === 'interior' ? 15 : 120
  const cam = sun.shadow.camera
  cam.left = -extent
  cam.right = extent
  cam.top = extent
  cam.bottom = -extent
  cam.near = viewMode === 'interior' ? 10 : 12
  cam.far = viewMode === 'interior' ? 280 : 380
  cam.updateProjectionMatrix()
  sun.shadow.bias = viewMode === 'interior' ? -0.00018 : -0.00022
  sun.shadow.normalBias = viewMode === 'interior' ? 0.014 : 0.038
  sun.shadow.radius = viewMode === 'interior' ? 1.5 : 2.2
}

function applySolarRig(
  hour: number,
  season: SolarSeason,
  viewMode: ViewMode,
  skyMat: ShaderMaterial,
  scene: Scene,
  gl: WebGLRenderer,
  refs: {
    sun: DirectionalLight | null
    bounce: DirectionalLight | null
    hemi: HemisphereLight | null
    fog: Fog | null
    poolLight: PointLight | null
    gateLight: PointLight | null
    cafeLight: PointLight | null
  },
): void {
  const s = evaluateSolarState(hour, season)
  syncSkyMaterial(skyMat, s)
  scene.environmentIntensity = viewMode === 'interior' ? Math.max(0.24, s.envIntensity * 0.82) : s.envIntensity

  if (refs.sun) {
    refs.sun.position.set(s.lightPosition[0], s.lightPosition[1], s.lightPosition[2])
    refs.sun.color.set(s.lightColor)
    refs.sun.intensity = s.lightIntensity
  }
  if (refs.bounce) {
    refs.bounce.position.set(-s.lightPosition[0] * 0.65, 58, -s.lightPosition[2] * 0.65)
    refs.bounce.color.set(s.bounceColor)
    refs.bounce.intensity = s.bounceIntensity
  }
  if (refs.hemi) {
    refs.hemi.color.set(s.hemiSkyColor)
    refs.hemi.groundColor.set(s.hemiGroundColor)
    refs.hemi.intensity = viewMode === 'interior' ? Math.max(0.32, s.hemiIntensity * 0.85) : s.hemiIntensity
  }
  if (refs.fog) {
    refs.fog.color.set(s.fogColor)
  }
  const exteriorLamp = viewMode === 'exterior' ? s.exteriorLampFactor : 0
  if (refs.poolLight) {
    refs.poolLight.intensity = exteriorLamp * 55
  }
  if (refs.gateLight) {
    refs.gateLight.intensity = exteriorLamp * 46
  }
  if (refs.cafeLight) {
    refs.cafeLight.intensity = exteriorLamp * 38
  }
  gl.toneMappingExposure = s.exposure
}

/**
 * Fiziksel NOAA güneş + Beer-Lambert atmosfer + 4K gölgeler + gece lokal pratik ışık hacimleri.
 */
function SolarEnvironment({ liveHourRef }: { liveHourRef: React.MutableRefObject<number> }) {
  const { gl, scene } = useThree()
  const timeOfDay = useSimulatorStore((s) => s.timeOfDay)
  const season = useSimulatorStore((s) => s.season)
  const viewMode = useSimulatorStore((s) => s.viewMode)
  const skyMat = useSkyMaterial()

  const sunRef = useRef<DirectionalLight>(null)
  const bounceRef = useRef<DirectionalLight>(null)
  const hemiRef = useRef<HemisphereLight>(null)
  const fogRef = useRef<Fog>(null)
  const poolLightRef = useRef<PointLight>(null)
  const gateLightRef = useRef<PointLight>(null)
  const cafeLightRef = useRef<PointLight>(null)
  const storeSyncAccum = useRef(0)

  const applyHourToScene = useCallback(
    (hour: number, activeSeason: SolarSeason, activeMode: ViewMode) => {
      applySolarRig(hour, activeSeason, activeMode, skyMat, scene, gl, {
        sun: sunRef.current,
        bounce: bounceRef.current,
        hemi: hemiRef.current,
        fog: fogRef.current,
        poolLight: poolLightRef.current,
        gateLight: gateLightRef.current,
        cafeLight: cafeLightRef.current,
      })
    },
    [gl, scene, skyMat],
  )

  useEffect(() => {
    syncShadowFrustum(sunRef.current, viewMode)
  }, [viewMode])

  useEffect(() => {
    liveHourRef.current = timeOfDay
    applyHourToScene(timeOfDay, season, viewMode)
  }, [timeOfDay, season, viewMode, liveHourRef, applyHourToScene])

  useEffect(() => {
    return () => skyMat.dispose()
  }, [skyMat])

  useFrame((_, delta) => {
    const state = useSimulatorStore.getState()
    if (!state.cyclePlaying) return

    const dt = Math.min(delta, 0.1)
    const nextHour = normalizeHour(liveHourRef.current + dt * HOURS_PER_SECOND)
    liveHourRef.current = nextHour
    applyHourToScene(nextHour, state.season, state.viewMode)

    storeSyncAccum.current += dt
    if (storeSyncAccum.current >= 0.08) {
      storeSyncAccum.current = 0
      state.setTimeOfDay(nextHour)
    }
  })

  return (
    <>
      <fog ref={fogRef} attach="fog" args={['#ebe6dd', 190, 520]} />
      <mesh material={skyMat} raycast={() => null}>
        <sphereGeometry args={[560, 36, 24]} />
      </mesh>

      <hemisphereLight ref={hemiRef} args={['#e8f1ff', '#b8b2a6', 0.72]} />

      {/* Ana fiziksel güneş / gece ay ışığı (4096×4096 gölge haritası) */}
      <directionalLight
        ref={sunRef}
        position={[40, 120, 60]}
        intensity={2.6}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-camera-left={-120}
        shadow-camera-right={120}
        shadow-camera-top={120}
        shadow-camera-bottom={-120}
        shadow-camera-near={12}
        shadow-camera-far={380}
        shadow-bias={-0.00022}
        shadow-normalBias={0.038}
        shadow-radius={2.2}
      />

      {/* Karşı cephe Rayleigh gökyüzü sekme dolgu ışığı (gölgede derinlik kontrastı) */}
      <directionalLight ref={bounceRef} position={[-40, 58, -60]} intensity={0.44} color="#bdd6f2" />

      {/* Gece lokal ışık havuzları (2700K lobi/giriş/kafe + turkuaz su altı havuz) */}
      <pointLight ref={poolLightRef} position={[0, 10, -2]} color="#7de8ff" intensity={0} distance={62} decay={1.6} />
      <pointLight ref={gateLightRef} position={[0, 9, 44]} color="#ffc470" intensity={0} distance={56} decay={1.6} />
      <pointLight ref={cafeLightRef} position={[2, 8, 69]} color="#ffbe68" intensity={0} distance={55} decay={1.6} />

      {/* Yerel Fresnel yansıma ortamı */}
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.2} color="#eef5ff" position={[0, 44, 0]} rotation-x={Math.PI / 2} scale={[120, 120, 1]} />
        <Lightformer form="rect" intensity={1.7} color="#fff2dc" position={[75, 18, 20]} rotation-y={-Math.PI / 2} scale={[100, 34, 1]} />
        <Lightformer form="rect" intensity={1.5} color="#cde0ff" position={[-75, 18, -20]} rotation-y={Math.PI / 2} scale={[100, 34, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#dceaff" position={[0, 18, -80]} scale={[100, 32, 1]} />
        <Lightformer form="rect" intensity={1.3} color="#fff4e2" position={[0, 18, 80]} rotation-y={Math.PI} scale={[100, 32, 1]} />
      </Environment>
    </>
  )
}

/**
 * Optik post-processing:
 *  - N8AO: pencere söveleri, balkon altları, kaide ve araç tekerleklerinde gerçekçi ortam kapatma (contact AO)
 *  - Bloom: yalnızca HDR (>1.08) gece pencereleri, sokak lambaları, havuz ve araç farlarında yumuşak optik hare
 *  - ACES Filmic: sinematik dinamik aralık eşleme
 */
function OpticalPostProcessing() {
  const timeOfDay = useSimulatorStore((s) => s.timeOfDay)
  const season = useSimulatorStore((s) => s.season)
  const viewMode = useSimulatorStore((s) => s.viewMode)
  const solar = evaluateSolarState(timeOfDay, season)

  return (
    <EffectComposer multisampling={4}>
      <N8AO
        halfRes
        aoRadius={viewMode === 'interior' ? 0.68 : 2.4}
        distanceFalloff={viewMode === 'interior' ? 0.72 : 0.85}
        intensity={solar.isDaylight ? 1.4 : 1.1}
        color="#141923"
      />
      <Bloom
        mipmapBlur
        luminanceThreshold={1.08}
        luminanceSmoothing={0.28}
        intensity={solar.bloomIntensity}
      />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}

function ProceduralFallback() {
  const project = useSimulatorStore((s) => s.project)
  const unitsByBlock = useMemo(() => {
    const map = new Map<string, Unit[]>()
    for (const u of project?.units ?? []) {
      const list = map.get(u.blockId)
      if (list) list.push(u)
      else map.set(u.blockId, [u])
    }
    return map
  }, [project])

  return (
    <>
      <SiteGround />
      {project?.blocks.map((b) => (
        <BlockModel key={b.id} block={b} units={unitsByBlock.get(b.id) ?? []} />
      ))}
    </>
  )
}

function PointerCursor() {
  const hovered = useSimulatorStore((s) => s.hoveredUnitId !== null)
  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : ''
    return () => {
      document.body.style.cursor = ''
    }
  }, [hovered])
  return null
}

export function SimulatorCanvas() {
  const hoverUnit = useSimulatorStore((s) => s.hoverUnit)
  const viewMode = useSimulatorStore((s) => s.viewMode)
  const liveHourRef = useRef(useSimulatorStore.getState().timeOfDay)

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      gl={{
        antialias: false,
        toneMapping: ACESFilmicToneMapping,
        toneMappingExposure: 1,
        outputColorSpace: SRGBColorSpace,
      }}
      camera={{ position: [...CAMERA_OVERVIEW.position], fov: 40, near: 0.15, far: 1400 }}
      onPointerLeave={() => hoverUnit(null)}
    >
      <SolarEnvironment liveHourRef={liveHourRef} />
      {viewMode === 'exterior' ? (
        <>
          <Suspense fallback={<ProceduralFallback />}>
            <GlbSiteScene liveHourRef={liveHourRef} />
          </Suspense>
          <SunPathArc />
          <OrbitControls
            makeDefault
            target={[...CAMERA_OVERVIEW.target]}
            enableDamping
            dampingFactor={0.08}
            minDistance={12}
            maxDistance={265}
            maxPolarAngle={Math.PI / 2.08}
          />
          <CameraRig />
          <LabelProjector />
        </>
      ) : (
        <>
          <InteriorScene />
          <InteriorCameraRig />
        </>
      )}
      <OpticalPostProcessing />
      <PointerCursor />
    </Canvas>
  )
}
