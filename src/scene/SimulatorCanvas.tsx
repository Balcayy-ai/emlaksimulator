import { Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { ACESFilmicToneMapping, SRGBColorSpace, Vector3 } from 'three'
import type { Unit } from '../domain/types'
import { useSimulatorStore } from '../store/useSimulatorStore'
import { BlockModel } from './BlockModel'
import { CameraRig } from './CameraRig'
import { getProjectedLabels } from './labelRegistry'
import { CAMERA_OVERVIEW, SCENE_COLORS } from './sceneConfig'
import { SiteGround } from './SiteGround'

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

function Lighting() {
  return (
    <>
      <hemisphereLight args={['#fffaf0', '#c8c5ba', 0.68]} />
      <directionalLight
        position={[64, 92, 48]}
        intensity={2.35}
        color="#fff8ee"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-70}
        shadow-camera-right={70}
        shadow-camera-top={70}
        shadow-camera-bottom={-70}
        shadow-camera-near={10}
        shadow-camera-far={250}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      {/* Yerel Lightformer ortamı: ağdan HDR indirmeden cam/metal gökyüzü yansımaları. */}
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.6} color="#eef5ff" position={[0, 35, 0]} rotation-x={Math.PI / 2} scale={[100, 100, 1]} />
        <Lightformer form="rect" intensity={1.8} color="#fff7eb" position={[-60, 14, 20]} rotation-y={Math.PI / 2} scale={[90, 28, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#cde2ff" position={[60, 14, -20]} rotation-y={-Math.PI / 2} scale={[90, 28, 1]} />
        <Lightformer form="rect" intensity={1.4} color="#dbeaff" position={[0, 14, -65]} scale={[90, 28, 1]} />
        <Lightformer form="rect" intensity={1.4} color="#fff4e4" position={[0, 14, 65]} rotation-y={Math.PI} scale={[90, 28, 1]} />
      </Environment>
    </>
  )
}

function Buildings() {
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

  if (!project) return null
  return (
    <>
      {project.blocks.map((b) => (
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
      camera={{ position: [...CAMERA_OVERVIEW.position], fov: 40, near: 0.5, far: 1200 }}
      onPointerLeave={() => hoverUnit(null)}
    >
      <color attach="background" args={[SCENE_COLORS.background]} />
      <fog attach="fog" args={[SCENE_COLORS.background, 160, 420]} />
      <Lighting />
      <SiteGround />
      <Buildings />
      <OrbitControls
        makeDefault
        target={[...CAMERA_OVERVIEW.target]}
        enableDamping
        dampingFactor={0.08}
        minDistance={12}
        maxDistance={220}
        maxPolarAngle={Math.PI / 2.1}
      />
      <CameraRig />
      <LabelProjector />
      <PointerCursor />
    </Canvas>
  )
}
