import { Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { Suspense, useEffect, useMemo } from 'react'
import { ACESFilmicToneMapping, SRGBColorSpace, Vector3 } from 'three'
import type { Unit } from '../domain/types'
import { type LightingMode, useSimulatorStore } from '../store/useSimulatorStore'
import { BlockModel } from './BlockModel'
import { CameraRig } from './CameraRig'
import { GlbSiteScene } from './GlbSiteScene'
import { getProjectedLabels } from './labelRegistry'
import { CAMERA_OVERVIEW } from './sceneConfig'
import { SiteGround } from './SiteGround'

// İzdüşüm için önceden ayrılmış geçici vektör (sıfır frame-içi tahsis).
const projected = new Vector3()

interface MoodPreset {
  bg: string
  fogNear: number
  fogFar: number
  hemiSky: string
  hemiGround: string
  hemiIntensity: number
  sunPos: readonly [number, number, number]
  sunColor: string
  sunIntensity: number
  envTop: string
  envTopIntensity: number
  envWarm: string
  envCool: string
}

const MOODS: Record<LightingMode, MoodPreset> = {
  day: {
    bg: '#ece8e0',
    fogNear: 175,
    fogFar: 460,
    hemiSky: '#fffaf2',
    hemiGround: '#c7c3b8',
    hemiIntensity: 0.72,
    sunPos: [68, 96, 52],
    sunColor: '#fff7ea',
    sunIntensity: 2.35,
    envTop: '#eef5ff',
    envTopIntensity: 2.4,
    envWarm: '#fff5e6',
    envCool: '#d0e2ff',
  },
  golden: {
    bg: '#e5d4c0',
    fogNear: 155,
    fogFar: 420,
    hemiSky: '#ffd9b0',
    hemiGround: '#8c7e74',
    hemiIntensity: 0.62,
    sunPos: [-98, 34, 62],
    sunColor: '#ffb570',
    sunIntensity: 2.65,
    envTop: '#ffd9b8',
    envTopIntensity: 1.7,
    envWarm: '#ffba7a',
    envCool: '#9bb4d9',
  },
  evening: {
    bg: '#1c2433',
    fogNear: 155,
    fogFar: 410,
    hemiSky: '#637ea6',
    hemiGround: '#1a202c',
    hemiIntensity: 0.55,
    sunPos: [-60, 78, -55],
    sunColor: '#a6c4f0',
    sunIntensity: 0.85,
    envTop: '#2c3d59',
    envTopIntensity: 0.9,
    envWarm: '#ffcf8a',
    envCool: '#4d6c99',
  },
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

function Lighting({ mode }: { mode: LightingMode }) {
  const m = MOODS[mode]
  return (
    <>
      <color attach="background" args={[m.bg]} />
      <fog attach="fog" args={[m.bg, m.fogNear, m.fogFar]} />
      <hemisphereLight args={[m.hemiSky, m.hemiGround, m.hemiIntensity]} />
      <directionalLight
        position={[...m.sunPos]}
        color={m.sunColor}
        intensity={m.sunIntensity}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-110}
        shadow-camera-right={110}
        shadow-camera-top={110}
        shadow-camera-bottom={-110}
        shadow-camera-near={10}
        shadow-camera-far={340}
        shadow-bias={-0.0004}
        shadow-normalBias={0.05}
      />
      {/* Akşam modunda avlu havuzu ve sokaklardan sıcak dolgu ışıması */}
      {mode === 'evening' && (
        <>
          <pointLight position={[0, 12, -3]} color="#ffcb80" intensity={45} distance={60} decay={1.6} />
          <pointLight position={[0, 10, 44]} color="#ffcb80" intensity={38} distance={55} decay={1.6} />
        </>
      )}
      <Environment key={mode} resolution={256} frames={1}>
        <Lightformer
          form="rect"
          intensity={m.envTopIntensity}
          color={m.envTop}
          position={[0, 40, 0]}
          rotation-x={Math.PI / 2}
          scale={[120, 120, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          color={m.envWarm}
          position={[-70, 16, 25]}
          rotation-y={Math.PI / 2}
          scale={[100, 32, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.4}
          color={m.envCool}
          position={[70, 16, -25]}
          rotation-y={-Math.PI / 2}
          scale={[100, 32, 1]}
        />
        <Lightformer form="rect" intensity={1.1} color={m.envCool} position={[0, 16, -75]} scale={[100, 30, 1]} />
        <Lightformer
          form="rect"
          intensity={1.2}
          color={m.envWarm}
          position={[0, 16, 75]}
          rotation-y={Math.PI}
          scale={[100, 30, 1]}
        />
      </Environment>
    </>
  )
}

/** GLB yüklenirken kısa süreli prosedürel yer tutucu. */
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
  const lightingMode = useSimulatorStore((s) => s.lightingMode)

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      gl={{
        antialias: true,
        toneMapping: ACESFilmicToneMapping,
        toneMappingExposure: lightingMode === 'evening' ? 1.08 : 1.0,
        outputColorSpace: SRGBColorSpace,
      }}
      camera={{ position: [...CAMERA_OVERVIEW.position], fov: 40, near: 0.5, far: 1200 }}
      onPointerLeave={() => hoverUnit(null)}
    >
      <Lighting mode={lightingMode} />
      <Suspense fallback={<ProceduralFallback />}>
        <GlbSiteScene />
      </Suspense>
      <OrbitControls
        makeDefault
        target={[...CAMERA_OVERVIEW.target]}
        enableDamping
        dampingFactor={0.08}
        minDistance={12}
        maxDistance={240}
        maxPolarAngle={Math.PI / 2.08}
      />
      <CameraRig />
      <LabelProjector />
      <PointerCursor />
    </Canvas>
  )
}
