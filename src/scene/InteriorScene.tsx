import { ContactShadows } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { memo, useCallback, useEffect, useMemo, useRef } from 'react'
import type { MeshStandardMaterial, PointLight } from 'three'
import {
  facingToRotationY,
  type FloorMaterialType,
  getFloorPlanForLayout,
  type RoomSpec,
  type WallSpec,
} from '../domain/floorPlans'
import { useSelectedUnit, useSimulatorStore } from '../store/useSimulatorStore'
import {
  createInteriorPalette,
  loadFlowInteriorTextures,
  type PreparedInteriorKit,
  SHARED_INTERIOR_GEOM,
  syncInteriorPaletteLighting,
  syncKitEmissives,
} from './interiorAssets'
import { BlenderFurnitureLayer } from './InteriorFurniture'
import { evaluateSolarState } from './solar'
import { createInteriorTextures } from './textures'

interface WallBoxPiece {
  key: string
  pos: [number, number, number]
  size: [number, number, number]
  kind: 'wall' | 'baseboard' | 'frame' | 'glass' | 'door_frame' | 'cap'
}

/**
 * Bir duvarı üzerindeki pencere/kapı boşluklarına göre gerçek 3D duvar parçalarına,
 * süpürgelik (baseboard) profillerine, söve/lento kirişlerine ve antrasit cam doğramalara ayırır.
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
    // Zemin hizasındaki duvarlara mimari süpürgelik (9.5 cm) ekle
    if (yBottom < 0.02 && h > 0.25 && w > 0.16) {
      pieces.push({
        key: `w${index}-bb-${tag}`,
        pos: [lx, 0.048, 0],
        size: [w, 0.095, t + 0.022],
        kind: 'baseboard',
      })
    }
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
      const ft = 0.055
      const sideH = op.height - ft
      pieces.push(
        // Üst kasa + her iki yan kasa (köşe Z-fighting'siz birleşim)
        { key: `w${index}-dt-${oi}`, pos: [lx, op.height - ft / 2, 0], size: [op.w + 0.06, ft, t + 0.036], kind: 'door_frame' },
        { key: `w${index}-dl-${oi}`, pos: [lx - op.w / 2 + ft / 2, sideH / 2, 0], size: [ft, sideH, t + 0.032], kind: 'door_frame' },
        { key: `w${index}-dr-${oi}`, pos: [lx + op.w / 2 - ft / 2, sideH / 2, 0], size: [ft, sideH, t + 0.032], kind: 'door_frame' },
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
  flicker: number,
  l1: PointLight | null,
  l2: PointLight | null,
  l3: PointLight | null,
  hearth: PointLight | null,
): void {
  if (l1) l1.intensity = 1.6 + lampIntensity * 14
  if (l2) l2.intensity = 1.1 + lampIntensity * 11
  if (l3) l3.intensity = 1.0 + lampIntensity * 10
  if (hearth) hearth.intensity = 1.2 + lampIntensity * 8.5 + flicker * 0.8
}

/**
 * Yürürken oda değiştiğinde yalnızca bu küçük zemin halkaları güncellenir;
 * duvarlar ve Blender mobilyaları yeniden çizilmez (sıfır oda geçiş drop'u).
 */
const RoomTeleportRings = memo(function RoomTeleportRings({ rooms }: { rooms: RoomSpec[] }) {
  const activeRoomId = useSimulatorStore((s) => s.activeRoomId)
  const interiorCameraMode = useSimulatorStore((s) => s.interiorCameraMode)
  const selectRoom = useSimulatorStore((s) => s.selectRoom)

  return (
    <>
      {rooms.map((room) => {
        const isCurrent = room.id === activeRoomId
        return (
          <mesh
            key={`ring-${room.id}`}
            position={[room.viewFrom[0], 0.022, room.viewFrom[1]]}
            rotation={[-Math.PI / 2, 0, 0]}
            geometry={SHARED_INTERIOR_GEOM.ring}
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
        )
      })}
    </>
  )
})

interface InteriorSceneProps {
  liveHourRef: React.MutableRefObject<number>
}

/**
 * Faz 3.5: Blender 5.3 heykelsi mobilya kiti + Google Flow AI PBR dokuları & galeri tabloları.
 * Yalnızca seçilen tek daire için talep üzerine kurulur; yürüyüş sırasında sıfır React yeniden çizimi yapar.
 */
export function InteriorScene({ liveHourRef }: InteriorSceneProps) {
  const unit = useSelectedUnit()
  const interiorCameraMode = useSimulatorStore((s) => s.interiorCameraMode)
  const selectRoom = useSimulatorStore((s) => s.selectRoom)

  const resources = useMemo(() => {
    const procedural = createInteriorTextures()
    const flow = loadFlowInteriorTextures()
    const palette = createInteriorPalette(procedural, flow)
    return { procedural, flow, palette }
  }, [])

  useEffect(() => {
    return () => {
      resources.palette.dispose()
      resources.flow.dispose()
      resources.procedural.dispose()
    }
  }, [resources])

  const kitRef = useRef<PreparedInteriorKit | null>(null)
  const l1Ref = useRef<PointLight>(null)
  const l2Ref = useRef<PointLight>(null)
  const l3Ref = useRef<PointLight>(null)
  const hearthRef = useRef<PointLight>(null)
  const lastLightKey = useRef('')
  const flameTimeRef = useRef(0)

  const handleKitReady = useCallback((kit: PreparedInteriorKit | null) => {
    kitRef.current = kit
    lastLightKey.current = ''
  }, [])

  // Güneş, dış manzara geçişi ve şömine alevini React re-render tetiklemeden güncelle.
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1)
    flameTimeRef.current += dt
    const st = useSimulatorStore.getState()
    const hour = st.cyclePlaying ? liveHourRef.current : st.timeOfDay
    const solar = evaluateSolarState(hour, st.season)
    const key = `${Math.round(hour * 50)}-${st.season}`
    if (key !== lastLightKey.current) {
      lastLightKey.current = key
      syncInteriorPaletteLighting(
        resources.palette,
        solar.interiorGlowFactor,
        solar.isDaylight,
        solar.sunElevationDeg,
      )
    }
    const flicker = Math.sin(flameTimeRef.current * 6.8) * 0.35 + Math.sin(flameTimeRef.current * 12.7) * 0.2
    syncInteriorPointLights(
      solar.interiorGlowFactor,
      flicker,
      l1Ref.current,
      l2Ref.current,
      l3Ref.current,
      hearthRef.current,
    )
    if (kitRef.current) syncKitEmissives(kitRef.current, solar.interiorGlowFactor, flameTimeRef.current)
  })

  const plan = useMemo(() => (unit ? getFloorPlanForLayout(unit.layout) : null), [unit])
  const builtWalls = useMemo(
    () => (plan ? plan.walls.map((w, i) => buildWallPieces(w, plan.ceilingHeight, i)) : []),
    [plan],
  )
  const visibleRooms = useMemo(() => {
    if (!plan || !unit) return []
    return unit.hasBalcony ? plan.rooms : plan.rooms.filter((r) => r.id !== 'balkon')
  }, [plan, unit])
  const visibleFurniture = useMemo(() => {
    if (!plan || !unit) return []
    return plan.furniture.filter((f) => {
      if (!unit.hasBalcony && (f.kind === 'balcony_lounge' || f.z > plan.depth / 2 + 0.1)) return false
      if (interiorCameraMode === 'dollhouse' && f.kind === 'pendant_lamp') return false
      return true
    })
  }, [plan, unit, interiorCameraMode])

  if (!unit || !plan) return null

  const P = resources.palette
  const G = SHARED_INTERIOR_GEOM
  const rotY = facingToRotationY(unit.facing)
  const balconyRoom = unit.hasBalcony ? plan.rooms.find((r) => r.id === 'balkon') : null
  const salonRoom = visibleRooms.find((r) => r.id === 'salon')
  const bathRoom = visibleRooms.find((r) => r.id === 'banyo')
  const tvSpec = visibleFurniture.find((f) => f.kind === 'tv_unit')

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

      {/* Odaların Google Flow balıksırtı meşe & Calacatta mermer PBR döşemeleri */}
      {visibleRooms.map((room) => (
        <mesh
          key={room.id}
          position={[room.x, 0.005, room.z]}
          scale={[room.w, 0.02, room.d]}
          geometry={G.box}
          material={floorMaterialFor(room.floor)}
          receiveShadow
          onClick={
            interiorCameraMode === 'dollhouse'
              ? (e) => {
                  e.stopPropagation()
                  selectRoom(room.id)
                }
              : undefined
          }
          onDoubleClick={(e) => {
            e.stopPropagation()
            selectRoom(room.id, true)
          }}
        />
      ))}

      {/* Oda zemini ışınlanma halkaları (izole abonelik) */}
      <RoomTeleportRings rooms={visibleRooms} />

      {/* Tek seferlik pişirilmiş temas gölgeleri (0/kare GPU maliyeti, stüdyo derinliği) */}
      <ContactShadows
        key={`cs-${unit.id}-${plan.layout}`}
        frames={1}
        position={[0, 0.017, 0]}
        opacity={0.42}
        scale={16}
        blur={2.0}
        far={2.4}
        resolution={512}
      />

      {/* Banyo ıslak hacim traverten taş duvar kaplamaları */}
      {bathRoom && (
        <group>
          <mesh
            position={[bathRoom.x, plan.ceilingHeight / 2, bathRoom.z - bathRoom.d / 2 + 0.132]}
            scale={[bathRoom.w - 0.14, plan.ceilingHeight - 0.04, 0.014]}
            geometry={G.box}
            material={P.bathWall}
            receiveShadow
          />
          <mesh
            position={[
              bathRoom.x + bathRoom.w / 2 - (plan.layout === '1+1' ? 0.132 : 0.082),
              plan.ceilingHeight / 2,
              bathRoom.z,
            ]}
            scale={[0.014, plan.ceilingHeight - 0.04, bathRoom.d - 0.2]}
            geometry={G.box}
            material={P.bathWall}
            receiveShadow
          />
          {plan.layout !== '1+1' ? (
            <mesh
              position={[bathRoom.x - bathRoom.w / 2 + 0.082, plan.ceilingHeight / 2, bathRoom.z]}
              scale={[0.014, plan.ceilingHeight - 0.04, bathRoom.d - 0.2]}
              geometry={G.box}
              material={P.bathWall}
              receiveShadow
            />
          ) : (
            <mesh
              position={[bathRoom.x, plan.ceilingHeight / 2, bathRoom.z + bathRoom.d / 2 - 0.082]}
              scale={[bathRoom.w - 0.16, plan.ceilingHeight - 0.04, 0.014]}
              geometry={G.box}
              material={P.bathWall}
              receiveShadow
            />
          )}
        </group>
      )}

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

      {/* Duvarlar, süpürgelikler, söveler, panoramik camlar ve kapı kasaları */}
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
            if (p.kind === 'baseboard') {
              return <mesh key={p.key} position={p.pos} scale={p.size} geometry={G.box} material={P.baseboard} receiveShadow />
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

      {/* Blender 5.3 Heykelsi Mobilyalar, Tül Perdeler ve Google Flow Galeri Tabloları */}
      <BlenderFurnitureLayer items={visibleFurniture} flowTextures={resources.flow} onKitReady={handleKitReady} />

      {/* 1. şahıs yürüyüş modunda 2 kademeli asma tavan + gizli LED havuzu + siyah baffle gömme spotlar */}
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
          {/* Salon kademeli asma tavan çerçevesi + sıcak gizli LED bandı */}
          {salonRoom && (
            <group position={[salonRoom.x, plan.ceilingHeight - 0.055, salonRoom.z]}>
              <mesh position={[0, 0.015, -(salonRoom.d / 2 - 0.28)]} scale={[salonRoom.w - 0.24, 0.09, 0.42]} geometry={G.box} material={P.bulkhead} />
              <mesh position={[0, 0.015, salonRoom.d / 2 - 0.28]} scale={[salonRoom.w - 0.24, 0.09, 0.42]} geometry={G.box} material={P.bulkhead} />
              <mesh position={[-(salonRoom.w / 2 - 0.28), 0.015, 0]} scale={[0.42, 0.09, salonRoom.d - 0.96]} geometry={G.box} material={P.bulkhead} />
              <mesh position={[salonRoom.w / 2 - 0.28, 0.015, 0]} scale={[0.42, 0.09, salonRoom.d - 0.96]} geometry={G.box} material={P.bulkhead} />

              <mesh position={[0, 0.02, -(salonRoom.d / 2 - 0.50)]} scale={[salonRoom.w - 0.98, 0.024, 0.036]} geometry={G.box} material={P.coveLed} />
              <mesh position={[0, 0.02, salonRoom.d / 2 - 0.50]} scale={[salonRoom.w - 0.98, 0.024, 0.036]} geometry={G.box} material={P.coveLed} />
              <mesh position={[-(salonRoom.w / 2 - 0.50), 0.02, 0]} scale={[0.036, 0.024, salonRoom.d - 0.98]} geometry={G.box} material={P.coveLed} />
              <mesh position={[salonRoom.w / 2 - 0.50, 0.02, 0]} scale={[0.036, 0.024, salonRoom.d - 0.98]} geometry={G.box} material={P.coveLed} />
            </group>
          )}
          {/* Her odada siyah baffle çerçeveli gömme mimari tavan spotları */}
          {visibleRooms
            .filter((r) => r.id !== 'balkon')
            .map((room) => (
              <group key={`spot-${room.id}`} position={[room.x, plan.ceilingHeight - 0.01, room.z]}>
                <mesh scale={[0.125, 0.018, 0.125]} geometry={G.cyl} material={P.spotTrim} />
                <mesh position={[0, -0.005, 0]} scale={[0.095, 0.016, 0.095]} geometry={G.cyl} material={P.ceilingSpot} />
              </group>
            ))}

          {/* 360° Fotogerçekçi Çayyolu / Ankara Gündüz & Gece Pencere Manzarası (Google Flow) */}
          <mesh position={[0, 2.8, 0]} geometry={G.vistaOuter} material={P.vistaDay} raycast={() => null} />
          <mesh position={[0, 2.8, 0]} geometry={G.vistaInner} material={P.vistaNight} raycast={() => null} />
        </group>
      )}

      {/* İç mekân sıcak akşam/alacakaranlık noktasal aydınlatmaları + bio-etanol şömine ışığı */}
      <pointLight ref={l1Ref} position={[-2.2, 2.55, 1.2]} color="#ffcf8c" intensity={1.6} distance={14} decay={1.8} />
      <pointLight ref={l2Ref} position={[2.8, 2.55, 1.4]} color="#ffcf8c" intensity={1.1} distance={12} decay={1.8} />
      <pointLight ref={l3Ref} position={[-2.0, 2.5, -2.8]} color="#ffd9a0" intensity={1.0} distance={11} decay={1.8} />
      {tvSpec && (
        <pointLight
          ref={hearthRef}
          position={[tvSpec.x - 0.45, 0.52, tvSpec.z]}
          color="#ff923b"
          intensity={1.5}
          distance={6.5}
          decay={2}
        />
      )}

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
