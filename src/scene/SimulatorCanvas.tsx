import { Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {
  ACESFilmicToneMapping,
  type DirectionalLight,
  type Fog,
  type HemisphereLight,
  PerspectiveCamera,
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
import { getProjectedLabels } from './labelRegistry'
import { CAMERA_OVERVIEW } from './sceneConfig'
import { SiteGround } from './SiteGround'
import { syncSkyMaterial, useSkyMaterial } from './SkyDome'
import { evaluateSolarState, HOURS_PER_SECOND, normalizeHour, type SolarSeason } from './solar'
import { SunPathArc } from './SunPathArc'

// Daire içi 3D motoru ayrı chunk olarak yalnızca kullanıcı içeri girdiğinde yüklenir.
const LazyInteriorExperience = lazy(() => import('./InteriorExperience'))

// İzdüşüm için önceden ayrılmış geçici vektör (sıfır frame-içi tahsis).
const projected = new Vector3()

// R3F yeniden çizimlerinde Fog/Light nesnelerinin sıfırlanmaması için sabit kurucu argümanları.
const FOG_ARGS: [string, number, number] = ['#ebe6dd', 190, 520]
const HEMI_ARGS: [string, string, number] = ['#e8f1ff', '#b8b2a6', 0.72]
const SKY_SPHERE_ARGS: [number, number, number] = [560, 32, 20]
const SHADOW_MAP_SIZE: [number, number] = [2048, 2048]
const POOL_LIGHT_POS: [number, number, number] = [0, 10, -2]
const GATE_LIGHT_POS: [number, number, number] = [0, 9, 44]
const CAFE_LIGHT_POS: [number, number, number] = [2, 8, 69]

function configureShadowCaching(gl: WebGLRenderer): void {
  gl.shadowMap.autoUpdate = false
  gl.shadowMap.needsUpdate = true
}

function requestShadowRefresh(gl: WebGLRenderer): void {
  gl.shadowMap.needsUpdate = true
}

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

function syncCameraDepthPrecision(camera: unknown, viewMode: ViewMode): void {
  if (!(camera instanceof PerspectiveCamera)) return
  // Dış sahnede yakın düzlemi 1.2 m'ye çekmek 24-bit derinlik hassasiyetini 8× artırır (uzak otopark/şerit Z-fighting'i sıfırlar).
  const nextNear = viewMode === 'exterior' ? 1.2 : 0.12
  const nextFar = viewMode === 'exterior' ? 1200 : 800
  if (camera.near !== nextNear || camera.far !== nextFar) {
    camera.near = nextNear
    camera.far = nextFar
    camera.updateProjectionMatrix()
  }
}

function syncShadowFrustum(sun: DirectionalLight | null, viewMode: ViewMode, gl: WebGLRenderer): void {
  if (!sun) return
  const extent = viewMode === 'interior' ? 15 : 115
  const cam = sun.shadow.camera
  cam.left = -extent
  cam.right = extent
  cam.top = extent
  cam.bottom = -extent
  cam.near = viewMode === 'interior' ? 10 : 12
  cam.far = viewMode === 'interior' ? 280 : 380
  cam.updateProjectionMatrix()
  sun.shadow.bias = viewMode === 'interior' ? -0.0002 : -0.00024
  sun.shadow.normalBias = viewMode === 'interior' ? 0.016 : 0.042
  sun.shadow.radius = viewMode === 'interior' ? 1.5 : 2.0
  gl.shadowMap.needsUpdate = true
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
 * Sahne geometrisi, seçili daire veya kat kesiti değiştiğinde yalnızca gölge haritasını yeniler.
 * SolarEnvironment'tan ayrı tutulduğu için daire/kat seçiminde ışık ve sis asla sıfırlanmaz.
 */
function ShadowRefreshBridge() {
  const gl = useThree((s) => s.gl)
  const viewMode = useSimulatorStore((s) => s.viewMode)
  const interiorCameraMode = useSimulatorStore((s) => s.interiorCameraMode)
  const selectedUnitId = useSimulatorStore((s) => s.selectedUnitId)
  const cutawayEnabled = useSimulatorStore((s) => s.cutawayEnabled)
  const project = useSimulatorStore((s) => s.project)

  useEffect(() => {
    requestShadowRefresh(gl)
  }, [gl, viewMode, interiorCameraMode, selectedUnitId, cutawayEnabled, project])

  return null
}

/**
 * Tek seferlik Fresnel IBL kubbesi. React.memo ile dondurulduğu için daire/saat/mod değişimlerinde
 * drei <Environment> efektini tekrar tetikleyip scene.environmentIntensity değerini 1.0'a sıfırlamaz.
 */
const StaticStudioEnvironment = memo(function StaticStudioEnvironment() {
  return (
    <Environment resolution={128} frames={1}>
      <Lightformer form="rect" intensity={2.2} color="#eef5ff" position={[0, 44, 0]} rotation-x={Math.PI / 2} scale={[120, 120, 1]} />
      <Lightformer form="rect" intensity={1.7} color="#fff2dc" position={[75, 18, 20]} rotation-y={-Math.PI / 2} scale={[100, 34, 1]} />
      <Lightformer form="rect" intensity={1.5} color="#cde0ff" position={[-75, 18, -20]} rotation-y={Math.PI / 2} scale={[100, 34, 1]} />
      <Lightformer form="rect" intensity={1.2} color="#dceaff" position={[0, 18, -80]} scale={[100, 32, 1]} />
      <Lightformer form="rect" intensity={1.3} color="#fff4e2" position={[0, 18, 80]} rotation-y={Math.PI} scale={[100, 32, 1]} />
    </Environment>
  )
})

/**
 * Fiziksel NOAA güneş + Beer-Lambert atmosfer + talep-tabanlı gölge önbelleklemesi.
 * Güneş sabitken gölge haritası tekrar çizilmez (GPU yükünde ~%50 tasarruf).
 */
function SolarEnvironment({ liveHourRef }: { liveHourRef: React.MutableRefObject<number> }) {
  const { gl, scene, camera } = useThree()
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
  const shadowAccum = useRef(0)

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

  useLayoutEffect(() => {
    syncShadowFrustum(sunRef.current, viewMode, gl)
    syncCameraDepthPrecision(camera, viewMode)
  }, [viewMode, gl, camera])

  useLayoutEffect(() => {
    liveHourRef.current = timeOfDay
    applyHourToScene(timeOfDay, season, viewMode)
    requestShadowRefresh(gl)
  }, [timeOfDay, season, viewMode, liveHourRef, applyHourToScene, gl])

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

    // 24s döngü oynarken gölge haritasını saniyede ~20 kez yenile (akıcı + hafif)
    shadowAccum.current += dt
    if (shadowAccum.current >= 0.05) {
      shadowAccum.current = 0
      requestShadowRefresh(gl)
    }

    storeSyncAccum.current += dt
    if (storeSyncAccum.current >= 0.08) {
      storeSyncAccum.current = 0
      state.setTimeOfDay(nextHour)
    }
  })

  return (
    <>
      <ShadowRefreshBridge />
      <fog ref={fogRef} attach="fog" args={FOG_ARGS} />
      <mesh material={skyMat} raycast={() => null}>
        <sphereGeometry args={SKY_SPHERE_ARGS} />
      </mesh>

      <hemisphereLight ref={hemiRef} args={HEMI_ARGS} />

      {/* Ana fiziksel güneş / gece ay ışığı (2048×2048 önbellekli gölge haritası) */}
      <directionalLight
        ref={sunRef}
        castShadow
        shadow-mapSize={SHADOW_MAP_SIZE}
        shadow-camera-left={-115}
        shadow-camera-right={115}
        shadow-camera-top={115}
        shadow-camera-bottom={-115}
        shadow-camera-near={12}
        shadow-camera-far={380}
        shadow-bias={-0.00024}
        shadow-normalBias={0.042}
        shadow-radius={2.0}
      />

      {/* Karşı cephe Rayleigh gökyüzü sekme dolgu ışığı */}
      <directionalLight ref={bounceRef} />

      {/* Gece lokal ışık havuzları (yalnızca dış görünümde etkin) */}
      <pointLight ref={poolLightRef} position={POOL_LIGHT_POS} color="#7de8ff" distance={62} decay={1.6} />
      <pointLight ref={gateLightRef} position={GATE_LIGHT_POS} color="#ffc470" distance={56} decay={1.6} />
      <pointLight ref={cafeLightRef} position={CAFE_LIGHT_POS} color="#ffbe68" distance={55} decay={1.6} />

      {/* Tek seferlik pişirilen yerel Fresnel yansıma ortamı */}
      <StaticStudioEnvironment />
    </>
  )
}

/**
 * Optimize optik post-processing:
 *  - multisampling={0} + dpr <= 1.5 (Retina GPU bellek bant genişliğinde 4× tasarruf)
 *  - N8AO halfRes + 8/4 örnek (keskin temas gölgeleri, yarım shader yükü)
 *  - Bloom yalnızca HDR (>1.08) sıcak ışıklarda
 */
function OpticalPostProcessing() {
  const viewMode = useSimulatorStore((s) => s.viewMode)
  const isDaylight = useSimulatorStore((s) => evaluateSolarState(s.timeOfDay, s.season).isDaylight)
  const bloomIntensity = useSimulatorStore((s) => Math.round(evaluateSolarState(s.timeOfDay, s.season).bloomIntensity * 20) / 20)

  return (
    <EffectComposer multisampling={0}>
      <N8AO
        halfRes
        aoSamples={8}
        denoiseSamples={4}
        aoRadius={viewMode === 'interior' ? 0.65 : 2.2}
        distanceFalloff={viewMode === 'interior' ? 0.72 : 0.85}
        intensity={isDaylight ? 1.35 : 1.05}
        color="#141923"
      />
      <Bloom
        mipmapBlur
        luminanceThreshold={1.08}
        luminanceSmoothing={0.28}
        intensity={bloomIntensity}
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

export const SimulatorCanvas = memo(function SimulatorCanvas() {
  const hoverUnit = useSimulatorStore((s) => s.hoverUnit)
  const viewMode = useSimulatorStore((s) => s.viewMode)
  const liveHourRef = useRef(useSimulatorStore.getState().timeOfDay)
  const isExterior = viewMode === 'exterior'

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 1.5]}
      gl={{
        antialias: false,
        powerPreference: 'high-performance',
        toneMapping: ACESFilmicToneMapping,
        toneMappingExposure: 1,
        outputColorSpace: SRGBColorSpace,
      }}
      camera={{ position: [...CAMERA_OVERVIEW.position], fov: 40, near: 1.2, far: 1200 }}
      onPointerLeave={() => hoverUnit(null)}
      onCreated={({ gl }) => configureShadowCaching(gl)}
    >
      <SolarEnvironment liveHourRef={liveHourRef} />

      {/* Dış site GLB bellekte sıcak tutulur: iç mekânda visible=false (0 draw call), dönüş 0 ms */}
      <Suspense fallback={isExterior ? <ProceduralFallback /> : null}>
        <GlbSiteScene visible={isExterior} liveHourRef={liveHourRef} />
      </Suspense>

      {isExterior ? (
        <>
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
        <Suspense fallback={null}>
          <LazyInteriorExperience liveHourRef={liveHourRef} />
        </Suspense>
      )}
      <OpticalPostProcessing />
      <PointerCursor />
    </Canvas>
  )
})
