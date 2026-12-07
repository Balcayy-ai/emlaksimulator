import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { MeshStandardMaterial, PointLight } from 'three'
import { facingToRotationY, type FloorMaterialType, getFloorPlanForLayout, type WallSpec } from '../domain/floorPlans'
import { useSelectedUnit, useSimulatorStore } from '../store/useSimulatorStore'
import { createInteriorPalette, SHARED_INTERIOR_GEOM, syncInteriorPaletteLighting } from './interiorAssets'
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
    addSolid(op.start, op.end, op.bottom + op.height, ceilingH, `lintel-${oi}`)
    if (op.bottom > 0.02) addSolid(op.start, op.end, 0, op.bottom, `sill-${oi}`)

    const lx = (op.start + op.end) / 2 - len / 2
    const cy = op.bottom + op.height / 2

    if (op.kind === 'window' || op.kind === 'balcony_door') {
      pieces.push({
        key: `w${index}-glass-${oi}`,
        pos: [lx, cy, 0],
        size: [op.w - 0.1, op.height - 0.1, 0.03],
        kind: 'glass',
      })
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

  pieces.push({
    key: `w${index}-cap`,
    pos: [0, ceilingH + 0.015, 0],
    size: [len + t * 0.4, 0.03, t + 0.02],
    kind: 'cap',
  })

  return { cx, cz, rotY, pieces }
}

function syncInteriorPointLights(
  lampIntensity: number,
  l1: PointLight | null,
  l2: PointLight | null,
  l3: PointLight | null,
): void {
  if (l1) l1.intensity = 1.6 + lampIntensity * 14
  if (l2) l2.intensity = 1.1 + lampIntensity * 11
  if (l3) l3.intensity = 1.0 + lampIntensity * 10
}

interface InteriorSceneProps {
  liveHourRef: React.MutableRefObject<number>
}

/**
 * Faz 3 (Optimize): Yalnızca seçilen tek daire için lazy olarak kurulan 3D iç mekân sahnesi.
 * Paylaşımlı birim geometriler + havuzlanmış PBR materyaller + imperatif güneş/lamba güncellemesi
 * sayesinde 24s döngüde sıfır React yeniden çizimi yapar.
 */
export function InteriorScene({ liveHourRef }: InteriorSceneProps) {
  const unit = useSelectedUnit()
  const activeRoomId = useSimulatorStore((s) => s.activeRoomId)
  const interiorCameraMode = useSimulatorStore((s) => s.interiorCameraMode)
  const selectRoom = useSimulatorStore((s) => s.selectRoom)

  const resources = useMemo(() => {
    const textures = createInteriorTextures()
    const palette = createInteriorPalette(textures)
    return { textures, palette }
  }, [])

  useEffect(() => {
    return () => {
      resources.palette.dispose()
      resources.textures.dispose()
    }
  }, [resources])

  const l1Ref = useRef<PointLight>(null)
  const l2Ref = useRef<PointLight>(null)
  const l3Ref = useRef<PointLight>(null)
  const lastLightKey = useRef('')

  // Güneş / akşam lamba parlaklığını React re-render tetiklemeden yalnızca değiştiğinde uygula.
  useFrame(() => {
    const st = useSimulatorStore.getState()
    const hour = st.cyclePlaying ? liveHourRef.current : st.timeOfDay
    const key = `${Math.round(hour * 50)}-${st.season}`
    if (key === lastLightKey.current) return
    lastLightKey.current = key
    const solar = evaluateSolarState(hour, st.season)
    syncInteriorPaletteLighting(resources.palette, solar.interiorGlowFactor, solar.isDaylight)
    syncInteriorPointLights(solar.interiorGlowFactor, l1Ref.current, l2Ref.current, l3Ref.current)
  })

  const plan = useMemo(() => (unit ? getFloorPlanForLayout(unit.layout) : null), [unit])
  const builtWalls = useMemo(
    () => (plan ? plan.walls.map((w, i) => buildWallPieces(w, plan.ceilingHeight, i)) : []),
    [plan],
  )

  if (!unit || !plan) return null

  const P = resources.palette
  const G = SHARED_INTERIOR_GEOM
  const rotY = facingToRotationY(unit.facing)
  const visibleRooms = unit.hasBalcony ? plan.rooms : plan.rooms.filter((r) => r.id !== 'balkon')
  const visibleFurniture = unit.hasBalcony
    ? plan.furniture
    : plan.furniture.filter((f) => f.kind !== 'balcony_lounge')
  const balconyRoom = unit.hasBalcony ? plan.rooms.find((r) => r.id === 'balkon') : null

  const floorMaterialFor = (type: FloorMaterialType): MeshStandardMaterial => {
    if (type === 'oak') return P.oak
    if (type === 'marble') return P.marble
    if (type === 'ceramic') return P.ceramic
    return P.deck
  }

  return (
    <group rotation={[0, rotY, 0]}>
      {/* Alt mimari podyum plakası */}
      <mesh position={[0, -0.22, 0]} scale={[plan.width + 0.8, 0.4, plan.depth + 0.8]} geometry={G.box} material={P.podium} receiveShadow />

      {/* Odaların gerçek PBR döşemeleri (tıklanabilir) */}
      {visibleRooms.map((room) => {
        const isCurrent = room.id === activeRoomId
        return (
          <group key={room.id} position={[room.x, 0, room.z]}>
            <mesh
              position={[0, 0.005, 0]}
              scale={[room.w, 0.02, room.d]}
              geometry={G.box}
              material={floorMaterialFor(room.floor)}
              receiveShadow
              onClick={(e) => {
                e.stopPropagation()
                selectRoom(room.id)
              }}
              onDoubleClick={(e) => {
                e.stopPropagation()
                selectRoom(room.id, true)
              }}
            />

            {/* Oda zemini ışınlanma halkası */}
            <mesh
              position={[room.viewFrom[0] - room.x, 0.022, room.viewFrom[1] - room.z]}
              rotation={[-Math.PI / 2, 0, 0]}
              geometry={G.ring}
              onClick={(e) => {
                e.stopPropagation()
                selectRoom(room.id, interiorCameraMode === 'walk')
              }}
            >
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
          <mesh
            position={[0, -0.14, 0]}
            scale={[balconyRoom.w + 0.16, 0.28, balconyRoom.d + 0.12]}
            geometry={G.box}
            material={P.balconySlab}
            receiveShadow
            castShadow
          />
          <mesh position={[0, 0.56, balconyRoom.d / 2 - 0.04]} scale={[balconyRoom.w - 0.08, 1.04, 0.035]} geometry={G.box} material={P.balconyGlass} />
          <mesh position={[-balconyRoom.w / 2 + 0.04, 0.56, 0]} scale={[0.035, 1.04, balconyRoom.d - 0.08]} geometry={G.box} material={P.balconyGlass} />
          <mesh position={[balconyRoom.w / 2 - 0.04, 0.56, 0]} scale={[0.035, 1.04, balconyRoom.d - 0.08]} geometry={G.box} material={P.balconyGlass} />
          <mesh position={[0, 1.1, balconyRoom.d / 2 - 0.04]} scale={[balconyRoom.w, 0.055, 0.065]} geometry={G.box} material={P.frame} castShadow />
          <mesh position={[-balconyRoom.w / 2 + 0.04, 1.1, 0]} scale={[0.065, 0.055, balconyRoom.d]} geometry={G.box} material={P.frame} />
          <mesh position={[balconyRoom.w / 2 - 0.04, 1.1, 0]} scale={[0.065, 0.055, balconyRoom.d]} geometry={G.box} material={P.frame} />
        </group>
      )}

      {/* Duvarlar, söveler, panoramik camlar ve kapı kasaları */}
      {builtWalls.map((w, wi) => (
        <group key={wi} position={[w.cx, 0, w.cz]} rotation={[0, w.rotY, 0]}>
          {w.pieces.map((p) => {
            if (p.kind === 'wall') {
              return (
                <mesh
                  key={p.key}
                  position={p.pos}
                  scale={p.size}
                  geometry={G.box}
                  material={P.wall}
                  castShadow
                  receiveShadow
                />
              )
            }
            if (p.kind === 'frame') {
              return (
                <mesh
                  key={p.key}
                  position={p.pos}
                  scale={p.size}
                  geometry={G.box}
                  material={P.frame}
                  castShadow
                  receiveShadow
                />
              )
            }
            if (p.kind === 'door_frame') {
              return (
                <mesh
                  key={p.key}
                  position={p.pos}
                  scale={p.size}
                  geometry={G.box}
                  material={P.doorFrame}
                  receiveShadow
                />
              )
            }
            if (p.kind === 'cap') {
              if (interiorCameraMode === 'walk') return null
              return <mesh key={p.key} position={p.pos} scale={p.size} geometry={G.box} material={P.wallCap} />
            }
            return <mesh key={p.key} position={p.pos} scale={p.size} geometry={G.box} material={P.windowGlass} />
          })}
        </group>
      ))}

      {/* Mobilyalar (havuzlanmış geometri + materyal) */}
      {visibleFurniture.map((item) => (
        <FurnitureItem key={item.id} spec={item} palette={P} />
      ))}

      {/* 1. şahıs yürüyüş modunda gerçek tavan + gömme sıcak mimari tavan spotları */}
      {interiorCameraMode === 'walk' && (
        <group>
          <mesh
            position={[0, plan.ceilingHeight + 0.08, 0]}
            scale={[plan.width + 0.28, 0.16, plan.depth + 0.28]}
            geometry={G.box}
            material={P.ceiling}
            receiveShadow
            castShadow
          />
          {visibleRooms
            .filter((r) => r.id !== 'balkon')
            .map((room) => (
              <mesh
                key={`spot-${room.id}`}
                position={[room.x, plan.ceilingHeight - 0.01, room.z]}
                scale={[0.11, 0.025, 0.11]}
                geometry={G.cyl}
                material={P.ceilingSpot}
              />
            ))}
        </group>
      )}

      {/* İç mekân sıcak akşam/alacakaranlık noktasal aydınlatmaları */}
      <pointLight ref={l1Ref} position={[-2.2, 2.55, 1.2]} color="#ffcf8c" intensity={1.6} distance={14} decay={1.8} />
      <pointLight ref={l2Ref} position={[2.8, 2.55, 1.4]} color="#ffcf8c" intensity={1.1} distance={12} decay={1.8} />
      <pointLight ref={l3Ref} position={[-2.0, 2.5, -2.8]} color="#ffd9a0" intensity={1.0} distance={11} decay={1.8} />

      {/* Dış ufuk zemini */}
      <mesh
        position={[0, -(unit.floor * 3.1 + 3.2), 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={G.horizon}
        material={P.horizon}
      />
    </group>
  )
}
