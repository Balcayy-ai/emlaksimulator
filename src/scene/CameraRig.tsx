import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useRef } from 'react'
import { type Camera, MathUtils, Vector3 } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { findBlock } from '../domain/units'
import { useSimulatorStore } from '../store/useSimulatorStore'
import { blockWorldCenter, unitViewDirection, unitWorldCenter } from './layout'
import { CAMERA_OVERVIEW } from './sceneConfig'

// Frame döngüsü için önceden ayrılmış geçici nesneler (sıfır tahsis kuralı).
const goalPosition = new Vector3(...CAMERA_OVERVIEW.position)
const goalTarget = new Vector3(...CAMERA_OVERVIEW.target)
const tmpDirection = new Vector3()
const savedExteriorPos = new Vector3(...CAMERA_OVERVIEW.position)
const savedExteriorTarget = new Vector3(...CAMERA_OVERVIEW.target)
let hasSavedExterior = false

const UNIT_VIEW_DISTANCE = 34
const UNIT_VIEW_HEIGHT = 13
const BLOCK_VIEW_OFFSET = [32, 26, 44] as const
const DAMPING = 3.2

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

function snapExteriorCamera(camera: Camera, controls: OrbitControlsImpl | null, pos: Vector3, target: Vector3): void {
  camera.position.copy(pos)
  if (controls) {
    controls.target.copy(target)
    controls.update()
  } else {
    camera.lookAt(target)
  }
}

function dampExteriorCamera(
  camera: Camera,
  controls: OrbitControlsImpl,
  pos: Vector3,
  target: Vector3,
  dt: number,
): boolean {
  const p = camera.position
  const t = controls.target
  p.set(
    MathUtils.damp(p.x, pos.x, DAMPING, dt),
    MathUtils.damp(p.y, pos.y, DAMPING, dt),
    MathUtils.damp(p.z, pos.z, DAMPING, dt),
  )
  t.set(
    MathUtils.damp(t.x, target.x, DAMPING, dt),
    MathUtils.damp(t.y, target.y, DAMPING, dt),
    MathUtils.damp(t.z, target.z, DAMPING, dt),
  )
  controls.update()
  return p.distanceToSquared(pos) < 0.01 && t.distanceToSquared(target) < 0.01
}

/**
 * Seçili daireye / bloğa / genel görünüme yumuşak kamera geçişi.
 * Kullanıcı sürüklemeye başladığı anda animasyonu bırakır (kontrol kullanıcıda kalır).
 */
export function CameraRig() {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null
  const animating = useRef(false)

  const selectedUnitId = useSimulatorStore((s) => s.selectedUnitId)
  const blockFocusRequest = useSimulatorStore((s) => s.blockFocusRequest)
  const overviewRequest = useSimulatorStore((s) => s.overviewRequest)

  const beginTransition = useCallback(() => {
    if (prefersReducedMotion() && controls) {
      snapExteriorCamera(camera, controls, goalPosition, goalTarget)
      animating.current = false
      return
    }
    animating.current = true
  }, [camera, controls])

  // İç görünümden dış görünüme dönüldüğünde son dış kamerayı anında geri yükle; çıkarken kaydet.
  useEffect(() => {
    if (hasSavedExterior) {
      snapExteriorCamera(camera, controls, savedExteriorPos, savedExteriorTarget)
    } else if (camera.position.lengthSq() < 400) {
      goalPosition.set(...CAMERA_OVERVIEW.position)
      goalTarget.set(...CAMERA_OVERVIEW.target)
      snapExteriorCamera(camera, controls, goalPosition, goalTarget)
    }
    return () => {
      savedExteriorPos.copy(camera.position)
      if (controls) savedExteriorTarget.copy(controls.target)
      hasSavedExterior = true
    }
  }, [camera, controls])

  useEffect(() => {
    if (!selectedUnitId) return
    const { project, unitsById } = useSimulatorStore.getState()
    const unit = unitsById.get(selectedUnitId)
    const block = project && unit ? findBlock(project, unit.blockId) : undefined
    if (!unit || !block) return

    unitWorldCenter(block, unit, goalTarget)
    unitViewDirection(block, unit.slot, tmpDirection)
    goalPosition.copy(goalTarget).addScaledVector(tmpDirection, UNIT_VIEW_DISTANCE)
    goalPosition.y += UNIT_VIEW_HEIGHT
    beginTransition()
  }, [selectedUnitId, beginTransition])

  useEffect(() => {
    if (blockFocusRequest === 0) return
    const { project, activeBlockId } = useSimulatorStore.getState()
    const block = project && activeBlockId ? findBlock(project, activeBlockId) : undefined
    if (!block) return

    blockWorldCenter(block, goalTarget)
    goalPosition.set(
      goalTarget.x + BLOCK_VIEW_OFFSET[0],
      goalTarget.y + BLOCK_VIEW_OFFSET[1],
      goalTarget.z + BLOCK_VIEW_OFFSET[2],
    )
    beginTransition()
  }, [blockFocusRequest, beginTransition])

  useEffect(() => {
    if (overviewRequest === 0) return
    goalPosition.set(...CAMERA_OVERVIEW.position)
    goalTarget.set(...CAMERA_OVERVIEW.target)
    beginTransition()
  }, [overviewRequest, beginTransition])

  useEffect(() => {
    if (!controls) return
    const stop = () => {
      animating.current = false
    }
    controls.addEventListener('start', stop)
    return () => controls.removeEventListener('start', stop)
  }, [controls])

  useFrame((_, delta) => {
    if (!animating.current || !controls) return
    const dt = Math.min(delta, 0.1)
    if (dampExteriorCamera(camera, controls, goalPosition, goalTarget, dt)) {
      animating.current = false
    }
  })

  return null
}
