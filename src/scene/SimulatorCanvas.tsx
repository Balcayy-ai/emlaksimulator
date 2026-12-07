import { Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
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
import { useSimulatorStore } from '../store/useSimulatorStore'
import { BlockModel } from './BlockModel'
import { CameraRig } from './CameraRig'
import { GlbSiteScene } from './GlbSiteScene'
import { getProjectedLabels } from './labelRegistry'
import { CAMERA_OVERVIEW } from './sceneConfig'
import { SiteGround } from './SiteGround'
import { syncSkyMaterial, useSkyMaterial } from './SkyDome'
import { evaluateSolarState, HOURS_PER_SECOND, normalizeHour } from './solar'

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

/**
 * Fiziksel 24 saatlik güneş ve atmosfer sürücüsü.
 * - 4096×4096 yüksek çözünürlüklü gölge haritası + karşı açı gökyüzü sekme dolgu ışığı
 * - GLSL gökyüzü kubbesi (güneş diski + ufuk saçılması + gece yıldızları)
 * - Zaman döngüsü açıkken 60 saniyede 24 saat akıcı ilerler (sıfır frame tahsisi)
 */
function applySolarRig(
  hour: number,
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
  },
): void {
  const s = evaluateSolarState(hour)
  syncSkyMaterial(skyMat, s)
  scene.environmentIntensity = s.envIntensity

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
    refs.hemi.intensity = s.hemiIntensity
  }
  if (refs.fog) {
    refs.fog.color.set(s.fogColor)
  }
  if (refs.poolLight) {
    refs.poolLight.intensity = s.exteriorLampFactor * 48
  }
  if (refs.gateLight) {
    refs.gateLight.intensity = s.exteriorLampFactor * 40
  }
  gl.toneMappingExposure = s.exposure
}

function SolarEnvironment({ liveHourRef }: { liveHourRef: React.MutableRefObject<number> }) {
  const { gl, scene } = useThree()
  const timeOfDay = useSimulatorStore((s) => s.timeOfDay)
  const skyMat = useSkyMaterial()

  const sunRef = useRef<DirectionalLight>(null)
  const bounceRef = useRef<DirectionalLight>(null)
  const hemiRef = useRef<HemisphereLight>(null)
  const fogRef = useRef<Fog>(null)
  const poolLightRef = useRef<PointLight>(null)
  const gateLightRef = useRef<PointLight>(null)
  const storeSyncAccum = useRef(0)

  const applyHourToScene = useCallback(
    (hour: number) => {
      applySolarRig(hour, skyMat, scene, gl, {
        sun: sunRef.current,
        bounce: bounceRef.current,
        hemi: hemiRef.current,
        fog: fogRef.current,
        poolLight: poolLightRef.current,
        gateLight: gateLightRef.current,
      })
    },
    [gl, scene, skyMat],
  )

  useEffect(() => {
    liveHourRef.current = timeOfDay
    applyHourToScene(timeOfDay)
  }, [timeOfDay, liveHourRef, applyHourToScene])

  // SkyDome ShaderMaterial temizliği
  useEffect(() => {
    return () => skyMat.dispose()
  }, [skyMat])

  useFrame((_, delta) => {
    const state = useSimulatorStore.getState()
    if (!state.cyclePlaying) return

    const dt = Math.min(delta, 0.1)
    const nextHour = normalizeHour(liveHourRef.current + dt * HOURS_PER_SECOND)
    liveHourRef.current = nextHour
    applyHourToScene(nextHour)

    // UI saati & slider'ı saniyede ~12 kez senkronize et (sıfır React takılması)
    storeSyncAccum.current += dt
    if (storeSyncAccum.current >= 0.08) {
      storeSyncAccum.current = 0
      state.setTimeOfDay(nextHour)
    }
  })

  return (
    <>
      <fog ref={fogRef} attach="fog" args={['#eeeae2', 180, 480]} />
      {/* GLSL Gökyüzü Kubbesi */}
      <mesh material={skyMat} raycast={() => null}>
        <sphereGeometry args={[520, 32, 20]} />
      </mesh>

      <hemisphereLight ref={hemiRef} args={['#ffffff', '#beb9ad', 0.78]} />

      {/* Ana fiziksel güneş / gece ay ışığı (4K gölge haritası) */}
      <directionalLight
        ref={sunRef}
        position={[40, 120, 60]}
        intensity={2.6}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-camera-left={-115}
        shadow-camera-right={115}
        shadow-camera-top={115}
        shadow-camera-bottom={-115}
        shadow-camera-near={15}
        shadow-camera-far={360}
        shadow-bias={-0.00025}
        shadow-normalBias={0.04}
        shadow-radius={2.4}
      />

      {/* Karşı cephe yumuşak gökyüzü sekme dolgu ışığı (gölge derinliği için) */}
      <directionalLight ref={bounceRef} position={[-40, 58, -60]} intensity={0.45} color="#c8def5" />

      {/* Gece sıcak avlu havuzu & giriş kapısı dolgu ışıkları */}
      <pointLight ref={poolLightRef} position={[0, 10, -2]} color="#9beeff" intensity={0} distance={58} decay={1.6} />
      <pointLight ref={gateLightRef} position={[0, 10, 44]} color="#ffcb80" intensity={0} distance={54} decay={1.6} />

      {/* Yerel yansıma ortamı (cam & metal yansımaları için ağ bağımsız) */}
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.2} color="#eef5ff" position={[0, 42, 0]} rotation-x={Math.PI / 2} scale={[120, 120, 1]} />
        <Lightformer form="rect" intensity={1.7} color="#fff2dc" position={[75, 18, 20]} rotation-y={-Math.PI / 2} scale={[100, 34, 1]} />
        <Lightformer form="rect" intensity={1.5} color="#cde0ff" position={[-75, 18, -20]} rotation-y={Math.PI / 2} scale={[100, 34, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#dceaff" position={[0, 18, -80]} scale={[100, 32, 1]} />
        <Lightformer form="rect" intensity={1.3} color="#fff4e2" position={[0, 18, 80]} rotation-y={Math.PI} scale={[100, 32, 1]} />
      </Environment>
    </>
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
  const liveHourRef = useRef(useSimulatorStore.getState().timeOfDay)

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      gl={{
        antialias: true,
        toneMapping: ACESFilmicToneMapping,
        toneMappingExposure: 1,
        outputColorSpace: SRGBColorSpace,
      }}
      camera={{ position: [...CAMERA_OVERVIEW.position], fov: 40, near: 0.5, far: 1300 }}
      onPointerLeave={() => hoverUnit(null)}
    >
      <SolarEnvironment liveHourRef={liveHourRef} />
      <Suspense fallback={<ProceduralFallback />}>
        <GlbSiteScene liveHourRef={liveHourRef} />
      </Suspense>
      <OrbitControls
        makeDefault
        target={[...CAMERA_OVERVIEW.target]}
        enableDamping
        dampingFactor={0.08}
        minDistance={12}
        maxDistance={245}
        maxPolarAngle={Math.PI / 2.08}
      />
      <CameraRig />
      <LabelProjector />
      <PointerCursor />
    </Canvas>
  )
}
