import { useEffect, useMemo } from 'react'
import { facingToRotationY, type FloorMaterialType, getFloorPlanForLayout, type WallSpec } from '../domain/floorPlans'
import { useSelectedUnit, useSimulatorStore } from '../store/useSimulatorStore'
import { FurnitureItem } from './InteriorFurniture'
import { evaluateSolarState } from './solar'
import { createInteriorTextures } from './textures'

interface WallBoxPiece {
  key: string
  pos: [number, number, number]
  size: [number, number, number]
  kind: 'wall' | 'frame' | 'glass' | 'door_frame' | 'cap'
}

/**
 * Bir duvarı üzerindeki pencere/kapı boşluklarına göre gerçek 3D duvar parçalarına,
 * söve/lento kirişlerine ve antrasit cam doğramalara ayırır.
 */
function buildWallPieces(wall: WallSpec, ceilingH: number, index: number): {
  cx: number
  cz: number
  rotY: number
  pieces: WallBoxPiece[]
} {
  const dx = wall.x2 - wall.x1
  const dz = wall.z2 - wall.z1
  const len = Math.hypot(dx, dz)
  const cx = (wall.x1 + wall.x2) / 2
  const cz = (wall.z1 + wall.z2) / 2
  const rotY = -Math.atan2(dz, dx)
  const t = wall.thickness
  const pieces: WallBoxPiece[] = []

  const openings = [...(wall.openings ?? [])]
    .map((o) => {
      const center = o.offset * len
      const start = Math.max(0.12, center - o.width / 2)
      const end = Math.min(len - 0.12, center + o.width / 2)
      return { ...o, start, end, w: Math.max(0.1, end - start) }
    })
    .sort((a, b) => a.start - b.start)

  const addSolid = (s: number, e: number, yBottom: number, yTop: number, tag: string) => {
    const w = e - s
    const h = yTop - yBottom
    if (w < 0.04 || h < 0.04) return
    const lx = (s + e) / 2 - len / 2
    pieces.push({
      key: `w${index}-${tag}`,
      pos: [lx, (yBottom + yTop) / 2, 0],
      size: [w, h, t],
      kind: 'wall',
    })
  }

  let cursor = 0
  openings.forEach((op, oi) => {
    if (op.start > cursor) addSolid(cursor, op.start, 0, ceilingH, `pier-${oi}`)
    // Üst lento kirişi
    addSolid(op.start, op.end, op.bottom + op.height, ceilingH, `lintel-${oi}`)
    // Pencere alt duvarı
    if (op.bottom > 0.02) addSolid(op.start, op.end, 0, op.bottom, `sill-${oi}`)

    const lx = (op.start + op.end) / 2 - len / 2
    const cy = op.bottom + op.height / 2

    if (op.kind === 'window' || op.kind === 'balcony_door') {
      // Şeffaf düşük demirli mimari cam
      pieces.push({
        key: `w${index}-glass-${oi}`,
        pos: [lx, cy, 0],
        size: [op.w - 0.1, op.height - 0.1, 0.03],
        kind: 'glass',
      })
      // Antrasit doğrama çerçeve + dikey kayıtlar
      const ft = 0.06
      pieces.push(
        { key: `w${index}-ft-${oi}`, pos: [lx, op.bottom + op.height - ft / 2, 0], size: [op.w, ft, t * 0.72], kind: 'frame' },
        { key: `w${index}-fb-${oi}`, pos: [lx, op.bottom + ft / 2, 0], size: [op.w, ft, t * 0.72], kind: 'frame' },
        { key: `w${index}-fl-${oi}`, pos: [lx - op.w / 2 + ft / 2, cy, 0], size: [ft, op.height, t * 0.72], kind: 'frame' },
        { key: `w${index}-fr-${oi}`, pos: [lx + op.w / 2 - ft / 2, cy, 0], size: [ft, op.height, t * 0.72], kind: 'frame' },
      )
      if (op.w > 2.1) {
        pieces.push({
          key: `w${index}-fm-${oi}`,
          pos: [lx, cy, 0],
          size: [0.055, op.height - ft, t * 0.65],
          kind: 'frame',
        })
      }
    } else if (op.kind === 'door') {
      // Kapı kasası (iç geçiş açık — WASD ile rahat yürünür)
      const ft = 0.06
      pieces.push(
        { key: `w${index}-dt-${oi}`, pos: [lx, op.height - ft / 2, 0], size: [op.w, ft, t + 0.03], kind: 'door_frame' },
        { key: `w${index}-dl-${oi}`, pos: [lx - op.w / 2 + ft / 2, op.height / 2, 0], size: [ft, op.height, t + 0.03], kind: 'door_frame' },
        { key: `w${index}-dr-${oi}`, pos: [lx + op.w / 2 - ft / 2, op.height / 2, 0], size: [ft, op.height, t + 0.03], kind: 'door_frame' },
      )
    }
    cursor = op.end
  })

  if (cursor < len) addSolid(cursor, len, 0, ceilingH, 'tail')

  // Maket (dollhouse) kesit üst şapka şeridi
  pieces.push({
    key: `w${index}-cap`,
    pos: [0, ceilingH + 0.015, 0],
    size: [len + t * 0.4, 0.03, t + 0.02],
    kind: 'cap',
  })

  return { cx, cz, rotY, pieces }
}

/**
 * Faz 3: Daire İçi 3D Mimari Gezinti Sahnesi.
 * - Seçili dairenin `layout` (1+1 / 2+1 / 3+1), `facing` (gerçek pusula dönüşü) ve `hasBalcony` verisine göre kurulur.
 * - NOAA güneş ışığı gerçek cepheden panoramik camlardan içeri vurur; akşam tavan spotları ve lambalar yanar.
 */
export function InteriorScene() {
  const unit = useSelectedUnit()
  const activeRoomId = useSimulatorStore((s) => s.activeRoomId)
  const interiorCameraMode = useSimulatorStore((s) => s.interiorCameraMode)
  const timeOfDay = useSimulatorStore((s) => s.timeOfDay)
  const season = useSimulatorStore((s) => s.season)
  const selectRoom = useSimulatorStore((s) => s.selectRoom)

  const textures = useMemo(() => createInteriorTextures(), [])
  useEffect(() => () => textures.dispose(), [textures])

  const plan = useMemo(() => (unit ? getFloorPlanForLayout(unit.layout) : null), [unit])
  const builtWalls = useMemo(
    () => (plan ? plan.walls.map((w, i) => buildWallPieces(w, plan.ceilingHeight, i)) : []),
    [plan],
  )

  if (!unit || !plan) return null

  const rotY = facingToRotationY(unit.facing)
  const solar = evaluateSolarState(timeOfDay, season)
  const lampIntensity = solar.interiorGlowFactor
  const visibleRooms = unit.hasBalcony ? plan.rooms : plan.rooms.filter((r) => r.id !== 'balkon')
  const visibleFurniture = unit.hasBalcony
    ? plan.furniture
    : plan.furniture.filter((f) => f.kind !== 'balcony_lounge')
  const balconyRoom = unit.hasBalcony ? plan.rooms.find((r) => r.id === 'balkon') : null

  const floorPropsFor = (type: FloorMaterialType) => {
    if (type === 'oak') return { map: textures.oakMap, bumpMap: textures.oakBump, bumpScale: 0.025, roughness: 0.56 }
    if (type === 'marble') return { map: textures.marbleMap, roughness: 0.28, metalness: 0.04 }
    if (type === 'ceramic') return { map: textures.ceramicMap, roughness: 0.48 }
    return { map: textures.deckMap, roughness: 0.72 }
  }

  return (
    <group rotation={[0, rotY, 0]}>
      {/* Alt mimari podyum plakası */}
      <mesh position={[0, -0.22, 0]} receiveShadow>
        <boxGeometry args={[plan.width + 0.8, 0.4, plan.depth + 0.8]} />
        <meshStandardMaterial color="#d8d3c9" roughness={0.85} />
      </mesh>

      {/* Odaların gerçek PBR döşemeleri (tıklanabilir) */}
      {visibleRooms.map((room) => {
        const isCurrent = room.id === activeRoomId
        return (
          <group key={room.id} position={[room.x, 0, room.z]}>
            <mesh
              position={[0, 0.005, 0]}
              receiveShadow
              onClick={(e) => {
                e.stopPropagation()
                selectRoom(room.id)
              }}
              onDoubleClick={(e) => {
                e.stopPropagation()
                selectRoom(room.id, true)
              }}
            >
              <boxGeometry args={[room.w, 0.02, room.d]} />
              <meshStandardMaterial {...floorPropsFor(room.floor)} />
            </mesh>

            {/* 1. şahıs ve maket modunda oda zemini ışınlanma halkası */}
            <mesh
              position={[room.viewFrom[0] - room.x, 0.022, room.viewFrom[1] - room.z]}
              rotation={[-Math.PI / 2, 0, 0]}
              onClick={(e) => {
                e.stopPropagation()
                selectRoom(room.id, interiorCameraMode === 'walk')
              }}
            >
              <ringGeometry args={[0.18, 0.26, 28]} />
              <meshBasicMaterial
                color={isCurrent ? '#2262e3' : '#ffffff'}
                transparent
                opacity={isCurrent ? 0.85 : 0.45}
              />
            </mesh>
          </group>
        )
      })}

      {/* Balkon cam korkuluğu ve antrasit küpeşte */}
      {balconyRoom && (
        <group position={[balconyRoom.x, 0, balconyRoom.z]}>
          <mesh position={[0, -0.14, 0]} receiveShadow castShadow>
            <boxGeometry args={[balconyRoom.w + 0.16, 0.28, balconyRoom.d + 0.12]} />
            <meshStandardMaterial color="#ece8e0" roughness={0.8} />
          </mesh>
          {/* Ön & yan cam korkuluk */}
          <mesh position={[0, 0.56, balconyRoom.d / 2 - 0.04]}>
            <boxGeometry args={[balconyRoom.w - 0.08, 1.04, 0.035]} />
            <meshStandardMaterial color="#9fc3d9" transparent opacity={0.32} roughness={0.06} depthWrite={false} />
          </mesh>
          <mesh position={[-balconyRoom.w / 2 + 0.04, 0.56, 0]}>
            <boxGeometry args={[0.035, 1.04, balconyRoom.d - 0.08]} />
            <meshStandardMaterial color="#9fc3d9" transparent opacity={0.32} roughness={0.06} depthWrite={false} />
          </mesh>
          <mesh position={[balconyRoom.w / 2 - 0.04, 0.56, 0]}>
            <boxGeometry args={[0.035, 1.04, balconyRoom.d - 0.08]} />
            <meshStandardMaterial color="#9fc3d9" transparent opacity={0.32} roughness={0.06} depthWrite={false} />
          </mesh>
          {/* Üst antrasit küpeşte */}
          <mesh position={[0, 1.1, balconyRoom.d / 2 - 0.04]} castShadow>
            <boxGeometry args={[balconyRoom.w, 0.055, 0.065]} />
            <meshStandardMaterial color="#1c2026" roughness={0.35} metalness={0.7} />
          </mesh>
          <mesh position={[-balconyRoom.w / 2 + 0.04, 1.1, 0]} castShadow>
            <boxGeometry args={[0.065, 0.055, balconyRoom.d]} />
            <meshStandardMaterial color="#1c2026" roughness={0.35} metalness={0.7} />
          </mesh>
          <mesh position={[balconyRoom.w / 2 - 0.04, 1.1, 0]} castShadow>
            <boxGeometry args={[0.065, 0.055, balconyRoom.d]} />
            <meshStandardMaterial color="#1c2026" roughness={0.35} metalness={0.7} />
          </mesh>
        </group>
      )}

      {/* Duvarlar, söveler, panoramik camlar ve kapı kasaları */}
      {builtWalls.map((w, wi) => (
        <group key={wi} position={[w.cx, 0, w.cz]} rotation={[0, w.rotY, 0]}>
          {w.pieces.map((p) => {
            if (p.kind === 'wall') {
              return (
                <mesh key={p.key} position={p.pos} castShadow receiveShadow>
                  <boxGeometry args={p.size} />
                  <meshStandardMaterial color="#f5f2ec" roughness={0.86} />
                </mesh>
              )
            }
            if (p.kind === 'frame') {
              return (
                <mesh key={p.key} position={p.pos} castShadow receiveShadow>
                  <boxGeometry args={p.size} />
                  <meshStandardMaterial color="#1c2026" roughness={0.36} metalness={0.72} />
                </mesh>
              )
            }
            if (p.kind === 'door_frame') {
              return (
                <mesh key={p.key} position={p.pos} castShadow receiveShadow>
                  <boxGeometry args={p.size} />
                  <meshStandardMaterial color="#7a5638" roughness={0.6} />
                </mesh>
              )
            }
            if (p.kind === 'cap') {
              if (interiorCameraMode === 'walk') return null
              return (
                <mesh key={p.key} position={p.pos}>
                  <boxGeometry args={p.size} />
                  <meshStandardMaterial color="#252930" roughness={0.7} />
                </mesh>
              )
            }
            return (
              <mesh key={p.key} position={p.pos}>
                <boxGeometry args={p.size} />
                <meshStandardMaterial color="#8cb4cc" transparent opacity={0.18} roughness={0.04} depthWrite={false} />
              </mesh>
            )
          })}
        </group>
      ))}

      {/* Mobilyalar ve sıcak abajur/LED ışıkları */}
      {visibleFurniture.map((item) => (
        <FurnitureItem key={item.id} spec={item} lampIntensity={lampIntensity} rugMap={textures.rugMap} />
      ))}

      {/* 1. şahıs yürüyüş modunda gerçek tavan + gömme sıcak mimari tavan spotları */}
      {interiorCameraMode === 'walk' && (
        <group>
          <mesh position={[0, plan.ceilingHeight + 0.08, 0]} receiveShadow castShadow>
            <boxGeometry args={[plan.width + 0.28, 0.16, plan.depth + 0.28]} />
            <meshStandardMaterial
              color="#f7f5f0"
              roughness={0.92}
              emissive="#f5f0e7"
              emissiveIntensity={solar.isDaylight ? 0.16 : 0.02}
            />
          </mesh>
          {visibleRooms
            .filter((r) => r.id !== 'balkon')
            .map((room) => (
              <mesh key={`spot-${room.id}`} position={[room.x, plan.ceilingHeight - 0.01, room.z]}>
                <cylinderGeometry args={[0.11, 0.11, 0.025, 16]} />
                <meshStandardMaterial
                  color="#fff5df"
                  emissive="#ffca78"
                  emissiveIntensity={0.45 + lampIntensity * 3.0}
                />
              </mesh>
            ))}
        </group>
      )}

      {/* İç mekân sıcak akşam/alacakaranlık noktasal aydınlatmaları */}
      <pointLight
        position={[-2.2, 2.55, 1.2]}
        color="#ffcf8c"
        intensity={1.6 + lampIntensity * 14}
        distance={14}
        decay={1.8}
      />
      <pointLight
        position={[2.8, 2.55, 1.4]}
        color="#ffcf8c"
        intensity={1.1 + lampIntensity * 11}
        distance={12}
        decay={1.8}
      />
      <pointLight
        position={[-2.0, 2.5, -2.8]}
        color="#ffd9a0"
        intensity={1.0 + lampIntensity * 10}
        distance={11}
        decay={1.8}
      />

      {/* Dış ufuk zemini (kat yüksekliğine göre aşağıda konumlanır ve gece kararır) */}
      <mesh position={[0, -(unit.floor * 3.1 + 3.2), 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[320, 40]} />
        <meshStandardMaterial color={solar.isDaylight ? '#cfc9bd' : '#1b2333'} roughness={0.96} />
      </mesh>
    </group>
  )
}
