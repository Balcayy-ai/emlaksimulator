import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { type Camera, MathUtils, PerspectiveCamera, Vector3 } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { facingToRotationY, type FloorPlanSpec, getFloorPlanForLayout, type RoomSpec } from '../domain/floorPlans'
import { useSelectedUnit, useSimulatorStore } from '../store/useSimulatorStore'

const EYE_HEIGHT = 1.62
const WALK_SPEED = 3.1
const DAMPING = 5.2
const LOOK_DAMPING = 22
const MOVE_DAMPING = 14
const DOLLHOUSE_FOV = 42
const WALK_FOV = 58
const EXTERIOR_FOV = 40
const MAX_PITCH = 1.02

// Sıfır frame-içi tahsis için önceden ayrılmış geçici vektörler.
const tmpGoalPos = new Vector3()
const tmpGoalTarget = new Vector3()
const tmpForward = new Vector3()
const tmpRight = new Vector3()
const tmpDesiredVel = new Vector3()

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

function localToWorldXZ(lx: number, lz: number, rotY: number): [number, number] {
  const c = Math.cos(rotY)
  const s = Math.sin(rotY)
  return [lx * c + lz * s, -lx * s + lz * c]
}

function worldToLocalXZ(wx: number, wz: number, rotY: number): [number, number] {
  const c = Math.cos(rotY)
  const s = Math.sin(rotY)
  return [wx * c - wz * s, wx * s + wz * c]
}

function shortestAngleDelta(current: number, target: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI
  if (diff < -Math.PI) diff += Math.PI * 2
  return diff
}

function applyPerspectiveFov(camera: Camera, fov: number): void {
  if (camera instanceof PerspectiveCamera && Math.abs(camera.fov - fov) > 0.05) {
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
}

function snapDollhouseCamera(camera: Camera, controls: OrbitControlsImpl | null, pos: Vector3, target: Vector3): void {
  camera.position.copy(pos)
  if (controls) {
    controls.target.copy(target)
    controls.update()
  } else {
    camera.lookAt(target)
  }
}

function dampDollhouseCamera(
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
  return p.distanceToSquared(pos) < 0.004 && t.distanceToSquared(target) < 0.004
}

function applyWalkTransform(camera: Camera, x: number, y: number, z: number, yaw: number, pitch: number): void {
  camera.position.set(x, y, z)
  camera.rotation.order = 'YXZ'
  camera.rotation.set(pitch, yaw, 0)
}

function computeDollhousePose(
  plan: FloorPlanSpec,
  rotY: number,
  room: RoomSpec | null,
  fullOverview: boolean,
): { pos: [number, number, number]; target: [number, number, number] } {
  const scale = plan.width / 10.8
  if (fullOverview || !room) {
    const [tx, tz] = localToWorldXZ(-0.3, 0.35, rotY)
    const [px, pz] = localToWorldXZ(-8.2 * scale, 11.4 * scale, rotY)
    return {
      pos: [px, 13.0 * Math.max(0.95, scale), pz],
      target: [tx, 0.45, tz],
    }
  }
  const [tx, tz] = localToWorldXZ(room.x, room.z, rotY)
  const [px, pz] = localToWorldXZ(room.x - 4.0, room.z + 5.4, rotY)
  return {
    pos: [px, 7.6, pz],
    target: [tx, 0.85, tz],
  }
}

function computeWalkPose(
  room: RoomSpec,
  rotY: number,
): { pos: [number, number, number]; yaw: number; pitch: number } {
  const [fx, fz] = localToWorldXZ(room.viewFrom[0], room.viewFrom[1], rotY)
  const [lx, lz] = localToWorldXZ(room.viewLook[0], room.viewLook[1], rotY)
  const dx = lx - fx
  const dz = lz - fz
  const yaw = Math.atan2(-dx, -dz)
  const pitch = -0.04
  return { pos: [fx, EYE_HEIGHT, fz], yaw, pitch }
}

function clampLocalWalk(
  prevLz: number,
  lx: number,
  lz: number,
  plan: FloorPlanSpec,
  balconyRoom: RoomSpec | null,
): [number, number] {
  const margin = 0.38
  const halfW = plan.width / 2 - margin
  const minZ = -plan.depth / 2 + margin
  const interiorMaxZ = plan.depth / 2 - margin

  if (balconyRoom) {
    const bMinX = balconyRoom.x - balconyRoom.w / 2 + 0.3
    const bMaxX = balconyRoom.x + balconyRoom.w / 2 - 0.3
    const bMaxZ = balconyRoom.z + balconyRoom.d / 2 - 0.34
    // Balkondayken yanlara doğru yürürken ani geri sıçramayı önle
    if (prevLz > interiorMaxZ + 0.02) {
      return [MathUtils.clamp(lx, bMinX, bMaxX), MathUtils.clamp(lz, minZ, bMaxZ)]
    }
    if (lx >= bMinX && lx <= bMaxX) {
      return [MathUtils.clamp(lx, -halfW, halfW), MathUtils.clamp(lz, minZ, bMaxZ)]
    }
  }

  return [MathUtils.clamp(lx, -halfW, halfW), MathUtils.clamp(lz, minZ, interiorMaxZ)]
}

function findRoomAtLocal(lx: number, lz: number, rooms: RoomSpec[]): RoomSpec | null {
  for (const r of rooms) {
    if (Math.abs(lx - r.x) <= r.w / 2 && Math.abs(lz - r.z) <= r.d / 2) {
      return r
    }
  }
  return null
}

/**
 * Faz 3: Daire İçi Kamera Yöneticisi.
 * - `dollhouse` (Maket Bakışı): OrbitControls + oda odaklı yumuşak geçiş.
 * - `walk` (1. Şahıs Gezinti): Göz hizası (1.62 m), WASD/Ok tuşlarıyla yürüme,
 *   canvas sürükleme ile bakış yönü ve oda içi sınır koruması.
 */
export function InteriorCameraRig() {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)

  const unit = useSelectedUnit()
  const mode = useSimulatorStore((s) => s.interiorCameraMode)
  const roomFocusRequest = useSimulatorStore((s) => s.roomFocusRequest)
  const setActiveRoom = useSimulatorStore((s) => s.setActiveRoom)

  const orbitRef = useRef<OrbitControlsImpl>(null)
  const animating = useRef(false)
  const entryReqRef = useRef(roomFocusRequest)
  const lastAppliedUnitRef = useRef<string | null>(null)
  const prevModeRef = useRef(mode)

  // 1. şahıs yürüyüş durumu (sönümlemeli yumuşak bakış ve ivmelenme)
  const walkPos = useRef(new Vector3(0, EYE_HEIGHT, 0))
  const walkVel = useRef(new Vector3(0, 0, 0))
  const walkYaw = useRef(0)
  const walkPitch = useRef(-0.04)
  const targetYaw = useRef(0)
  const targetPitch = useRef(-0.04)
  const walkGoalPos = useRef(new Vector3(0, EYE_HEIGHT, 0))
  const walkGoalYaw = useRef(0)
  const walkGoalPitch = useRef(-0.04)
  const keysPressed = useRef(new Set<string>())
  const dragState = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  })

  const plan = useMemo(() => (unit ? getFloorPlanForLayout(unit.layout) : null), [unit])
  const visibleRooms = useMemo(() => {
    if (!plan || !unit) return []
    return unit.hasBalcony ? plan.rooms : plan.rooms.filter((r) => r.id !== 'balkon')
  }, [plan, unit])
  const balconyRoom = useMemo(
    () => (unit?.hasBalcony ? (plan?.rooms.find((r) => r.id === 'balkon') ?? null) : null),
    [plan, unit],
  )

  // Dış görünüme dönerken dış mekan görüş açısını (FOV) geri yükle.
  useEffect(() => {
    return () => {
      applyPerspectiveFov(camera, EXTERIOR_FOV)
    }
  }, [camera])

  // Mod & oda odak geçişlerini planla (React StrictMode çift çağrısına dayanıklı).
  useEffect(() => {
    if (!unit || !plan) return
    const rotY = facingToRotationY(unit.facing)
    const activeId = useSimulatorStore.getState().activeRoomId
    const room = visibleRooms.find((r) => r.id === activeId) ?? visibleRooms[0] ?? null
    const unitChanged = lastAppliedUnitRef.current !== null && lastAppliedUnitRef.current !== unit.id
    if (unitChanged) entryReqRef.current = roomFocusRequest
    const isInitialEntry = roomFocusRequest === entryReqRef.current
    const modeChanged = prevModeRef.current !== mode
    lastAppliedUnitRef.current = unit.id
    prevModeRef.current = mode

    if (mode === 'dollhouse') {
      applyPerspectiveFov(camera, DOLLHOUSE_FOV)
      const fullOverview = isInitialEntry || modeChanged
      const { pos, target } = computeDollhousePose(plan, rotY, room, fullOverview)
      tmpGoalPos.set(pos[0], pos[1], pos[2])
      tmpGoalTarget.set(target[0], target[1], target[2])

      if (isInitialEntry || prefersReducedMotion()) {
        snapDollhouseCamera(camera, orbitRef.current, tmpGoalPos, tmpGoalTarget)
        animating.current = false
      } else {
        animating.current = true
      }
      return
    }

    // 1. Şahıs modu
    applyPerspectiveFov(camera, WALK_FOV)
    if (!room) return
    const pose = computeWalkPose(room, rotY)
    walkGoalPos.current.set(pose.pos[0], pose.pos[1], pose.pos[2])
    walkGoalYaw.current = pose.yaw
    walkGoalPitch.current = pose.pitch

    if (isInitialEntry || modeChanged || prefersReducedMotion()) {
      walkPos.current.copy(walkGoalPos.current)
      walkVel.current.set(0, 0, 0)
      walkYaw.current = pose.yaw
      walkPitch.current = pose.pitch
      targetYaw.current = pose.yaw
      targetPitch.current = pose.pitch
      applyWalkTransform(camera, pose.pos[0], pose.pos[1], pose.pos[2], pose.yaw, pose.pitch)
      animating.current = false
    } else {
      walkVel.current.set(0, 0, 0)
      animating.current = true
    }
  }, [unit, plan, visibleRooms, mode, roomFocusRequest, camera])

  // Dollhouse'da kullanıcı sürüklemeye başladığı anda kamera animasyonunu bırak.
  useEffect(() => {
    const controls = orbitRef.current
    if (!controls || mode !== 'dollhouse') return
    const stop = () => {
      animating.current = false
    }
    controls.addEventListener('start', stop)
    return () => controls.removeEventListener('start', stop)
  }, [mode])

  // 1. Şahıs modunda klavye (WASD / Oklar) ve sürükleyerek bakma dinleyicileri.
  useEffect(() => {
    if (mode !== 'walk') {
      keysPressed.current.clear()
      dragState.current.active = false
      return
    }
    const dom = gl.domElement

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      const code = e.code
      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        keysPressed.current.add(code)
        animating.current = false
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed.current.delete(e.code)
    }

    const onBlur = () => {
      keysPressed.current.clear()
      dragState.current.active = false
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return
      dragState.current = { active: true, lastX: e.clientX, lastY: e.clientY }
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!dragState.current.active) return
      const dx = e.clientX - dragState.current.lastX
      const dy = e.clientY - dragState.current.lastY
      dragState.current.lastX = e.clientX
      dragState.current.lastY = e.clientY
      if (Math.abs(dx) + Math.abs(dy) > 0) {
        if (animating.current) {
          targetYaw.current = walkYaw.current
          targetPitch.current = walkPitch.current
          animating.current = false
        }
        targetYaw.current += dx * 0.0042
        targetPitch.current = MathUtils.clamp(targetPitch.current + dy * 0.0034, -MAX_PITCH, MAX_PITCH)
      }
    }

    const onPointerUp = () => {
      dragState.current.active = false
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    dom.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      dom.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
    }
  }, [mode, gl])

  useFrame((_, delta) => {
    if (!unit || !plan) return
    const dt = Math.min(delta, 0.1)

    if (mode === 'dollhouse') {
      if (!animating.current || !orbitRef.current) return
      const done = dampDollhouseCamera(camera, orbitRef.current, tmpGoalPos, tmpGoalTarget, dt)
      if (done) animating.current = false
      return
    }

    // 1. Şahıs oda geçiş animasyonu
    if (animating.current) {
      const p = walkPos.current
      const g = walkGoalPos.current
      p.set(
        MathUtils.damp(p.x, g.x, DAMPING, dt),
        EYE_HEIGHT,
        MathUtils.damp(p.z, g.z, DAMPING, dt),
      )
      const yawStep = shortestAngleDelta(walkYaw.current, walkGoalYaw.current)
      walkYaw.current += yawStep * (1 - Math.exp(-DAMPING * dt))
      walkPitch.current = MathUtils.damp(walkPitch.current, walkGoalPitch.current, DAMPING, dt)

      if (p.distanceToSquared(g) < 0.002 && Math.abs(yawStep) < 0.01) {
        p.copy(g)
        walkYaw.current = walkGoalYaw.current
        walkPitch.current = walkGoalPitch.current
        targetYaw.current = walkGoalYaw.current
        targetPitch.current = walkGoalPitch.current
        animating.current = false
      }
      applyWalkTransform(camera, p.x, p.y, p.z, walkYaw.current, walkPitch.current)
      return
    }

    // Yumuşak sönümlemeli bakış dönüşü (fare sürükleme takılmalarını sönümler)
    walkYaw.current = MathUtils.damp(walkYaw.current, targetYaw.current, LOOK_DAMPING, dt)
    walkPitch.current = MathUtils.damp(walkPitch.current, targetPitch.current, LOOK_DAMPING, dt)

    // WASD / Ok tuşlarıyla yumuşak ivmelenmeli yürüyüş
    const keys = keysPressed.current
    const moveFwd =
      (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
      (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)
    const moveRight =
      (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
      (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0)

    tmpDesiredVel.set(0, 0, 0)
    if (moveFwd !== 0 || moveRight !== 0) {
      const sinY = Math.sin(walkYaw.current)
      const cosY = Math.cos(walkYaw.current)
      tmpForward.set(-sinY, 0, -cosY)
      tmpRight.set(cosY, 0, -sinY)
      tmpDesiredVel
        .addScaledVector(tmpForward, moveFwd)
        .addScaledVector(tmpRight, moveRight)
      if (tmpDesiredVel.lengthSq() > 0) {
        tmpDesiredVel.normalize().multiplyScalar(WALK_SPEED)
      }
    }

    walkVel.current.set(
      MathUtils.damp(walkVel.current.x, tmpDesiredVel.x, MOVE_DAMPING, dt),
      0,
      MathUtils.damp(walkVel.current.z, tmpDesiredVel.z, MOVE_DAMPING, dt),
    )

    if (walkVel.current.lengthSq() > 0.0001) {
      const rotY = facingToRotationY(unit.facing)
      const [, prevLz] = worldToLocalXZ(walkPos.current.x, walkPos.current.z, rotY)
      const nextWx = walkPos.current.x + walkVel.current.x * dt
      const nextWz = walkPos.current.z + walkVel.current.z * dt
      const [lx, lz] = worldToLocalXZ(nextWx, nextWz, rotY)
      const [clx, clz] = clampLocalWalk(prevLz, lx, lz, plan, balconyRoom)
      const [nwx, nwz] = localToWorldXZ(clx, clz, rotY)
      walkPos.current.set(nwx, EYE_HEIGHT, nwz)

      const currentRoom = findRoomAtLocal(clx, clz, visibleRooms)
      if (currentRoom) setActiveRoom(currentRoom.id)
    }

    applyWalkTransform(
      camera,
      walkPos.current.x,
      walkPos.current.y,
      walkPos.current.z,
      walkYaw.current,
      walkPitch.current,
    )
  })

  if (mode !== 'dollhouse') return null

  return (
    <OrbitControls
      ref={orbitRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={4.2}
      maxDistance={26}
      maxPolarAngle={Math.PI / 2.15}
    />
  )
}
