import { Edges } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, type InstancedMesh, Matrix4 } from 'three'
import { matchesFilter } from '../domain/filters'
import type { Block, Unit } from '../domain/types'
import { useSimulatorStore, visibleFloorCountFor } from '../store/useSimulatorStore'
import { facadeLocalZ, SLOT_GEOMETRY, unitHeight, unitLocalCenter } from './layout'
import { coreMeshName } from './meshNames'
import { BLOCK_DEPTH, BLOCK_WIDTH, BUILDING_DIMENSIONS as D, SCENE_COLORS, STATUS_COLOR } from './sceneConfig'

// Geçici nesneler: efektlerde sıfır yeni nesne tahsisi.
const tmpMatrix = new Matrix4()
const tmpColor = new Color()

interface BlockModelProps {
  block: Block
  units: Unit[]
}

/**
 * Prosedürel blok (Faz 1). Her yapı elemanı için yerel `THREE.InstancedMesh` kullanır:
 * - Boştayken sıfır frame-içi yükleme (yalnızca state değiştiğinde güncellenir)
 * - Kat kesitinde üst katlar gerçek olarak gizlenir (raycast ve gölge üretmez)
 * - Faz 2'de Blender GLB yükleyicisi aynı store ve `meshNames` sözleşmesiyle devreye girer.
 */
export function BlockModel({ block, units }: BlockModelProps) {
  const selectedUnitId = useSimulatorStore((s) => s.selectedUnitId)
  const hoveredUnitId = useSimulatorStore((s) => s.hoveredUnitId)
  const filter = useSimulatorStore((s) => s.filter)
  const cutawayEnabled = useSimulatorStore((s) => s.cutawayEnabled)
  const hoverUnit = useSimulatorStore((s) => s.hoverUnit)
  const selectUnit = useSimulatorStore((s) => s.selectUnit)

  const visibleFloors = useSimulatorStore((s) => visibleFloorCountFor(s, block.id, block.floorCount))
  const isSliced = useSimulatorStore((s) => {
    if (!s.cutawayEnabled || !s.selectedUnitId) return false
    return s.unitsById.get(s.selectedUnitId)?.blockId === block.id
  })

  const maxBalconies = useMemo(() => units.filter((u) => u.hasBalcony).length, [units])

  const visibleUnits = useMemo(
    () => units.filter((u) => u.floor < visibleFloors),
    [units, visibleFloors],
  )
  const visibleBalconies = useMemo(
    () => visibleUnits.filter((u) => u.hasBalcony),
    [visibleUnits],
  )
  // Kesit açıkken seçili katın tavan döşemesi kaldırılır; kapalıyken çatı dahil tüm döşemeler görünür.
  const visibleSlabs = isSliced ? visibleFloors : block.floorCount + 1

  const bodyRef = useRef<InstancedMesh>(null)
  const windowRef = useRef<InstancedMesh>(null)
  const slabRef = useRef<InstancedMesh>(null)
  const balconyFloorRef = useRef<InstancedMesh>(null)
  const balconyRailRef = useRef<InstancedMesh>(null)

  // Geometri matrisleri: yalnızca görünür kat sayısı değiştiğinde güncellenir.
  useLayoutEffect(() => {
    const body = bodyRef.current
    const win = windowRef.current
    if (body && win) {
      body.count = visibleUnits.length
      win.count = visibleUnits.length
      for (let i = 0; i < visibleUnits.length; i++) {
        const u = visibleUnits[i]
        const [x, y, z] = unitLocalCenter(u.floor, u.slot)
        tmpMatrix.makeTranslation(x, y, z)
        body.setMatrixAt(i, tmpMatrix)

        const wz = facadeLocalZ(u.slot) + SLOT_GEOMETRY[u.slot].front * 0.03
        tmpMatrix.makeTranslation(x, y + 0.14, wz)
        win.setMatrixAt(i, tmpMatrix)
      }
      body.instanceMatrix.needsUpdate = true
      body.computeBoundingSphere()
      win.instanceMatrix.needsUpdate = true
      win.computeBoundingSphere()
    }

    const slab = slabRef.current
    if (slab) {
      slab.count = visibleSlabs
      for (let level = 0; level < visibleSlabs; level++) {
        tmpMatrix.makeTranslation(0, level * D.floorHeight + D.slabThickness / 2, 0)
        slab.setMatrixAt(level, tmpMatrix)
      }
      slab.instanceMatrix.needsUpdate = true
      slab.computeBoundingSphere()
    }

    const bFloor = balconyFloorRef.current
    const bRail = balconyRailRef.current
    if (bFloor && bRail) {
      bFloor.count = visibleBalconies.length
      bRail.count = visibleBalconies.length
      for (let i = 0; i < visibleBalconies.length; i++) {
        const u = visibleBalconies[i]
        const g = SLOT_GEOMETRY[u.slot]
        const [x, unitY] = unitLocalCenter(u.floor, u.slot)
        const baseY = unitY - unitHeight() / 2
        const outward = facadeLocalZ(u.slot) + (g.front * D.balconyDepth) / 2

        tmpMatrix.makeTranslation(x, baseY - D.slabThickness / 2, outward)
        bFloor.setMatrixAt(i, tmpMatrix)

        tmpMatrix.makeTranslation(x, baseY + D.railingHeight / 2, outward + (g.front * D.balconyDepth) / 2)
        bRail.setMatrixAt(i, tmpMatrix)
      }
      bFloor.instanceMatrix.needsUpdate = true
      bFloor.computeBoundingSphere()
      bRail.instanceMatrix.needsUpdate = true
      bRail.computeBoundingSphere()
    }
  }, [visibleUnits, visibleBalconies, visibleSlabs])

  // Renkler: seçim, hover, filtre veya kesit değiştiğinde güncellenir.
  // Satılık/Opsiyonlu/Satıldı işaretli değilse daireler orijinal cephe sıvasıyla kalır.
  useLayoutEffect(() => {
    const body = bodyRef.current
    if (!body) return
    const hasStatusFilter = filter.statuses.length > 0
    const hasOtherFilter = filter.layouts.length > 0 || filter.maxPrice !== null
    for (let i = 0; i < visibleUnits.length; i++) {
      const u = visibleUnits[i]
      if (selectedUnitId === u.id) tmpColor.set(SCENE_COLORS.selected)
      else if (!matchesFilter(u, filter)) tmpColor.set(SCENE_COLORS.filteredOut)
      else if (hoveredUnitId === u.id) tmpColor.set(SCENE_COLORS.hoverTint)
      else if (hasStatusFilter) tmpColor.set(STATUS_COLOR[u.status])
      else if (hasOtherFilter) tmpColor.set(SCENE_COLORS.layoutMatch)
      else tmpColor.set(SCENE_COLORS.originalPlaster)
      body.setColorAt(i, tmpColor)
    }
    if (body.instanceColor) body.instanceColor.needsUpdate = true
  }, [visibleUnits, selectedUnitId, hoveredUnitId, filter, cutawayEnabled])

  const pickUnit = (list: Unit[], e: ThreeEvent<PointerEvent | MouseEvent>): Unit | undefined => {
    if (e.instanceId === undefined) return undefined
    return list[e.instanceId]
  }

  const makeHandlers = (list: Unit[]) => ({
    onPointerMove: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      const unit = pickUnit(list, e)
      if (unit) hoverUnit(unit.id)
    },
    onPointerOut: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      const current = useSimulatorStore.getState().hoveredUnitId
      if (current && list.some((u) => u.id === current)) hoverUnit(null)
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation()
      const unit = pickUnit(list, e)
      if (unit) selectUnit(unit.id)
    },
  })

  const bodyHandlers = makeHandlers(visibleUnits)
  const balconyHandlers = makeHandlers(visibleBalconies)
  const coreHeight = visibleFloors * D.floorHeight
  const selectedUnitInBlock = useMemo(
    () => (selectedUnitId ? visibleUnits.find((u) => u.id === selectedUnitId) ?? null : null),
    [selectedUnitId, visibleUnits],
  )

  return (
    <group
      name={`BLOCK_${block.id}`}
      position={[block.position.x, 0, block.position.z]}
      rotation={[0, block.rotationY, 0]}
    >
      {/* Taban platformu (kaide) */}
      <mesh position={[0, -D.plinthHeight / 2 + 0.02, 0]} receiveShadow>
        <boxGeometry args={[BLOCK_WIDTH + D.plinthOverhang * 2, D.plinthHeight, BLOCK_DEPTH + D.plinthOverhang * 2]} />
        <meshStandardMaterial color={SCENE_COLORS.plinth} roughness={0.92} />
      </mesh>

      {/* Daire gövdeleri */}
      <instancedMesh
        ref={bodyRef}
        name={`UNITS_${block.id}`}
        args={[undefined, undefined, units.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
        {...bodyHandlers}
      >
        <boxGeometry args={[D.unitWidth - 0.14, unitHeight(), D.unitDepth - 0.14]} />
        <meshStandardMaterial roughness={0.58} metalness={0.04} />
      </instancedMesh>

      {/* Cephe camları */}
      <instancedMesh
        ref={windowRef}
        name={`WINDOWS_${block.id}`}
        args={[undefined, undefined, units.length]}
        frustumCulled={false}
      >
        <boxGeometry args={[D.unitWidth * D.windowWidthRatio, unitHeight() * D.windowHeightRatio, 0.06]} />
        <meshStandardMaterial
          color={SCENE_COLORS.glass}
          roughness={0.14}
          metalness={0.42}
          envMapIntensity={1.6}
        />
      </instancedMesh>

      {/* Kat döşemeleri */}
      <instancedMesh
        ref={slabRef}
        name={`SLABS_${block.id}`}
        args={[undefined, undefined, block.floorCount + 1]}
        castShadow
        receiveShadow
        frustumCulled={false}
      >
        <boxGeometry args={[BLOCK_WIDTH + D.slabOverhang * 2, D.slabThickness, BLOCK_DEPTH + D.slabOverhang * 2]} />
        <meshStandardMaterial color={SCENE_COLORS.slab} roughness={0.82} />
      </instancedMesh>

      {/* Balkonlar */}
      {maxBalconies > 0 && (
        <>
          <instancedMesh
            ref={balconyFloorRef}
            name={`BALCONIES_${block.id}`}
            args={[undefined, undefined, maxBalconies]}
            castShadow
            receiveShadow
            frustumCulled={false}
            {...balconyHandlers}
          >
            <boxGeometry args={[D.unitWidth * D.balconyWidthRatio, D.slabThickness, D.balconyDepth]} />
            <meshStandardMaterial color={SCENE_COLORS.slab} roughness={0.82} />
          </instancedMesh>
          <instancedMesh
            ref={balconyRailRef}
            name={`RAILINGS_${block.id}`}
            args={[undefined, undefined, maxBalconies]}
            frustumCulled={false}
            {...balconyHandlers}
          >
            <boxGeometry args={[D.unitWidth * D.balconyWidthRatio, D.railingHeight, 0.05]} />
            <meshStandardMaterial
              color={SCENE_COLORS.railing}
              transparent
              opacity={0.38}
              roughness={0.08}
              metalness={0.18}
              depthWrite={false}
            />
          </instancedMesh>
        </>
      )}

      {/* Seçili daire vurgusu (bina tam dururken kat içinde net ayrım için) */}
      {selectedUnitInBlock && (
        <mesh position={unitLocalCenter(selectedUnitInBlock.floor, selectedUnitInBlock.slot)}>
          <boxGeometry args={[D.unitWidth + 0.08, unitHeight() + 0.08, D.unitDepth + 0.08]} />
          <meshBasicMaterial
            color={SCENE_COLORS.selected}
            transparent
            opacity={0.18}
            depthWrite={false}
          />
          <Edges scale={1.005} color="#ffffff" lineWidth={2} />
        </mesh>
      )}

      {/* Çekirdek: koridor + merdiven/asansör kulesi */}
      <mesh
        name={coreMeshName(block.id)}
        position={[0, coreHeight / 2, 0]}
        scale={[1, coreHeight, 1]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[BLOCK_WIDTH - 0.4, 1, D.corridorDepth - 0.2]} />
        <meshStandardMaterial color={SCENE_COLORS.core} roughness={0.88} />
      </mesh>
      {!isSliced && (
        <mesh position={[0, coreHeight + D.coreRoofHeight / 2, 0]} castShadow>
          <boxGeometry args={[5.2, D.coreRoofHeight, D.corridorDepth + 1.4]} />
          <meshStandardMaterial color={SCENE_COLORS.core} roughness={0.88} />
        </mesh>
      )}
    </group>
  )
}
