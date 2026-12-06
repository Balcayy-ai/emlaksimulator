import { Edges, useGLTF } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo } from 'react'
import { Color, Mesh, MeshStandardMaterial, type Object3D, Vector3 } from 'three'
import { matchesFilter } from '../domain/filters'
import type { UnitId } from '../domain/types'
import { findBlock } from '../domain/units'
import { type LightingMode, useSimulatorStore, visibleFloorCountFor } from '../store/useSimulatorStore'
import { unitHeight, unitWorldCenter } from './layout'
import {
  coreBlockFromMeshName,
  exactBalconyNodeId,
  exactUnitNodeId,
  roofBlockFromMeshName,
  slabInfoFromMeshName,
  unitIdFromMeshName,
} from './meshNames'
import { BUILDING_DIMENSIONS as D, SCENE_COLORS } from './sceneConfig'

export const DEFAULT_GLB_PATH = '/models/vadi-rezidans.glb'

/** Mimari GLB için dengeli sıva durum renkleri (doğrama, cam ve ahşap çıtalar gerçek PBR kalır). */
const GLB_STATUS_TINT = {
  available: '#63a683',
  reserved: '#d9ae5e',
  sold: '#b67b7d',
  selected: '#2665e6',
  hovered: '#ffffff',
  filteredOut: '#e5e2dc',
} as const

const NO_CAST_MATS = new Set([
  'Mat_BalconyGlass',
  'Mat_PoolWater',
  'Mat_RoadStripe',
  'Mat_Ground',
  'Mat_SitePad',
  'Mat_Paving',
  'Mat_Grass',
  'Mat_ParkGrass',
  'Mat_Asphalt',
])

const tmpColor = new Color()
const warmEmissive = new Color('#ffbe6b')
const selectedEmissive = new Color('#2262e3')
const zeroColor = new Color('#000000')

interface UnitBindings {
  root: Object3D
  plasterMats: MeshStandardMaterial[]
  glassMats: MeshStandardMaterial[]
}

interface IndexedScene {
  root: Object3D
  units: Map<UnitId, UnitBindings>
  balconies: Map<UnitId, Object3D>
  slabsByBlock: Map<string, Array<{ floor: number; obj: Object3D }>>
  roofsByBlock: Map<string, Object3D>
  coresByBlock: Map<string, Object3D>
  lampMats: MeshStandardMaterial[]
  lobbyMats: MeshStandardMaterial[]
  clonedMaterials: MeshStandardMaterial[]
}

function resolveUnitIdFromHit(obj: Object3D | null): UnitId | null {
  let cur: Object3D | null = obj
  while (cur) {
    const id = unitIdFromMeshName(cur.name)
    if (id) return id
    cur = cur.parent
  }
  return null
}

function prepareIndexedScene(source: Object3D): IndexedScene {
  const root = source.clone(true)
  const units = new Map<UnitId, UnitBindings>()
  const balconies = new Map<UnitId, Object3D>()
  const slabsByBlock = new Map<string, Array<{ floor: number; obj: Object3D }>>()
  const roofsByBlock = new Map<string, Object3D>()
  const coresByBlock = new Map<string, Object3D>()
  const lampMats: MeshStandardMaterial[] = []
  const lobbyMats: MeshStandardMaterial[] = []
  const clonedMaterials: MeshStandardMaterial[] = []

  // Paylaşılan sahne ışık materyallerini tek kopya olarak ayır (StrictMode güvenli)
  const sharedClones = new Map<MeshStandardMaterial, MeshStandardMaterial>()
  const getSharedClone = (mat: MeshStandardMaterial, bucket: MeshStandardMaterial[]) => {
    let clone = sharedClones.get(mat)
    if (!clone) {
      clone = mat.clone()
      sharedClones.set(mat, clone)
      clonedMaterials.push(clone)
      bucket.push(clone)
    }
    return clone
  }

  // 1) Yapısal düğümleri sözleşme adlarına göre indeksle
  root.traverse((obj) => {
    const uId = exactUnitNodeId(obj.name)
    if (uId && !units.has(uId)) {
      const plasterMats: MeshStandardMaterial[] = []
      const glassMats: MeshStandardMaterial[] = []
      obj.traverse((child) => {
        if (!(child instanceof Mesh) || !(child.material instanceof MeshStandardMaterial)) return
        const matName = child.material.name
        if (matName.startsWith('Mat_UnitPlaster')) {
          const clone = child.material.clone()
          child.material = clone
          plasterMats.push(clone)
          clonedMaterials.push(clone)
        } else if (matName.startsWith('Mat_WindowGlass')) {
          const clone = child.material.clone()
          child.material = clone
          glassMats.push(clone)
          clonedMaterials.push(clone)
        }
      })
      units.set(uId, { root: obj, plasterMats, glassMats })
      return
    }

    const bId = exactBalconyNodeId(obj.name)
    if (bId && !balconies.has(bId)) {
      balconies.set(bId, obj)
      return
    }

    const slab = slabInfoFromMeshName(obj.name)
    if (slab) {
      const list = slabsByBlock.get(slab.blockId) ?? []
      list.push({ floor: slab.floor, obj })
      slabsByBlock.set(slab.blockId, list)
      return
    }

    const roofBlock = roofBlockFromMeshName(obj.name)
    if (roofBlock) {
      roofsByBlock.set(roofBlock, obj)
      return
    }

    const coreBlock = coreBlockFromMeshName(obj.name)
    if (coreBlock) {
      coresByBlock.set(coreBlock, obj)
    }
  })

  // 2) Gölgeler, şeffaf camlar ve gece/gün batımı ışık materyalleri
  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return
    const mat = obj.material
    if (!(mat instanceof MeshStandardMaterial)) return

    const mName = mat.name
    obj.receiveShadow = mName !== 'Mat_BalconyGlass' && mName !== 'Mat_LampGlow'
    obj.castShadow = !NO_CAST_MATS.has(mName)

    if (mName.startsWith('Mat_BalconyGlass')) {
      mat.transparent = true
      mat.opacity = 0.36
      mat.depthWrite = false
    } else if (mName.startsWith('Mat_LampGlow')) {
      obj.material = getSharedClone(mat, lampMats)
    } else if (mName.startsWith('Mat_LobbyGlow')) {
      obj.material = getSharedClone(mat, lobbyMats)
    }
  })

  return {
    root,
    units,
    balconies,
    slabsByBlock,
    roofsByBlock,
    coresByBlock,
    lampMats,
    lobbyMats,
    clonedMaterials,
  }
}

function interiorIntensityFor(mode: LightingMode, unitNumber: number, isSelected: boolean): number {
  if (isSelected) return mode === 'evening' ? 1.55 : mode === 'golden' ? 0.65 : 0.2
  if (mode === 'day') return 0.0
  // Gün batımı ve akşamda dairelerin ~%65'inde sıcak ev içi ışığı (gerçekçi mimari ritim)
  const hash = (unitNumber * 17 + 5) % 10
  if (mode === 'golden') return hash < 4 ? 0.42 : 0.06
  if (hash < 3) return 0.05 // sönük daire
  return 0.72 + (hash % 4) * 0.22
}

function SelectedUnitFrame() {
  const project = useSimulatorStore((s) => s.project)
  const selectedUnitId = useSimulatorStore((s) => s.selectedUnitId)

  const transform = useMemo(() => {
    if (!project || !selectedUnitId) return null
    const unit = project.units.find((u) => u.id === selectedUnitId)
    const block = unit ? findBlock(project, unit.blockId) : undefined
    if (!unit || !block) return null
    const pos = unitWorldCenter(block, unit, new Vector3())
    return { pos: [pos.x, pos.y, pos.z] as [number, number, number], rotY: block.rotationY }
  }, [project, selectedUnitId])

  if (!transform) return null

  return (
    <mesh position={transform.pos} rotation={[0, transform.rotY, 0]} raycast={() => null}>
      <boxGeometry args={[D.unitWidth + 0.16, unitHeight() + 0.12, D.unitDepth + 0.16]} />
      <meshBasicMaterial color={SCENE_COLORS.selected} transparent opacity={0.12} depthWrite={false} />
      <Edges scale={1.004} color="#ffffff" lineWidth={2} />
    </mesh>
  )
}

function applySceneVisuals(
  indexed: IndexedScene,
  project: NonNullable<ReturnType<typeof useSimulatorStore.getState>['project']>,
  selectedUnitId: UnitId | null,
  hoveredUnitId: UnitId | null,
  filter: ReturnType<typeof useSimulatorStore.getState>['filter'],
  cutawayEnabled: boolean,
  lightingMode: LightingMode,
): void {
  const state = useSimulatorStore.getState()

  // 1) Blok bazlı kat kesiti (döşemeler, çatı, çekirdek)
  const visibleFloorsByBlock = new Map<string, number>()
  for (const block of project.blocks) {
    const visibleFloors = visibleFloorCountFor(state, block.id, block.floorCount)
    visibleFloorsByBlock.set(block.id, visibleFloors)
    const isSliced =
      cutawayEnabled && selectedUnitId !== null && state.unitsById.get(selectedUnitId)?.blockId === block.id

    const slabs = indexed.slabsByBlock.get(block.id) ?? []
    for (const s of slabs) {
      s.obj.visible = isSliced ? s.floor < visibleFloors : true
    }

    const roof = indexed.roofsByBlock.get(block.id)
    if (roof) roof.visible = !isSliced

    const core = indexed.coresByBlock.get(block.id)
    if (core) core.scale.y = visibleFloors / block.floorCount
  }

  // 2) Daire durum renkleri, seçim/hover vurgusu ve iç pencere parıltısı
  for (const unit of project.units) {
    const visibleFloors = visibleFloorsByBlock.get(unit.blockId) ?? 99
    const visible = unit.floor < visibleFloors

    const binding = indexed.units.get(unit.id)
    if (binding) {
      binding.root.visible = visible
      const isSelected = selectedUnitId === unit.id
      const isHovered = hoveredUnitId === unit.id
      const matches = matchesFilter(unit, filter)

      if (isSelected) tmpColor.set(GLB_STATUS_TINT.selected)
      else if (!matches) tmpColor.set(GLB_STATUS_TINT.filteredOut)
      else if (isHovered) tmpColor.set(GLB_STATUS_TINT.hovered)
      else tmpColor.set(GLB_STATUS_TINT[unit.status])

      for (const pm of binding.plasterMats) {
        pm.color.copy(tmpColor)
        if (isSelected) {
          pm.emissive.copy(selectedEmissive)
          pm.emissiveIntensity = 0.24
        } else if (isHovered) {
          pm.emissive.copy(warmEmissive)
          pm.emissiveIntensity = 0.12
        } else {
          pm.emissive.copy(zeroColor)
          pm.emissiveIntensity = 0
        }
      }

      const glowIntensity = interiorIntensityFor(lightingMode, unit.number, isSelected)
      for (const gm of binding.glassMats) {
        gm.emissive.copy(warmEmissive)
        gm.emissiveIntensity = glowIntensity
      }
    }

    const bal = indexed.balconies.get(unit.id)
    if (bal) bal.visible = visible
  }

  // 3) Sokak lambaları & lobi giriş ışıkları gün saatine göre yanar
  const lampStrength = lightingMode === 'evening' ? 3.8 : lightingMode === 'golden' ? 1.8 : 0.35
  const lobbyStrength = lightingMode === 'evening' ? 2.4 : lightingMode === 'golden' ? 1.3 : 0.55
  for (const lm of indexed.lampMats) lm.emissiveIntensity = lampStrength
  for (const lb of indexed.lobbyMats) lb.emissiveIntensity = lobbyStrength
}

interface GlbSiteSceneProps {
  url?: string
}

/**
 * Blender 5.3'ten üretilen mimari + çevre `.glb` sahnesini yükler ve
 * mevcut Zustand store (seçim, hover, filtre, kat kesiti, gün saati aydınlatması) ile sürer.
 */
export function GlbSiteScene({ url = DEFAULT_GLB_PATH }: GlbSiteSceneProps) {
  const gltf = useGLTF(url)
  const indexed = useMemo(() => prepareIndexedScene(gltf.scene), [gltf.scene])

  const project = useSimulatorStore((s) => s.project)
  const selectedUnitId = useSimulatorStore((s) => s.selectedUnitId)
  const hoveredUnitId = useSimulatorStore((s) => s.hoveredUnitId)
  const filter = useSimulatorStore((s) => s.filter)
  const cutawayEnabled = useSimulatorStore((s) => s.cutawayEnabled)
  const lightingMode = useSimulatorStore((s) => s.lightingMode)
  const hoverUnit = useSimulatorStore((s) => s.hoverUnit)
  const selectUnit = useSimulatorStore((s) => s.selectUnit)

  // Klonlanmış materyalleri unmount sırasında GPU'dan temizle
  useEffect(() => {
    return () => {
      for (const m of indexed.clonedMaterials) m.dispose()
    }
  }, [indexed])

  // Daire renkleri, iç parıltılar ve kat kesiti görünürlüğü
  useLayoutEffect(() => {
    if (!project) return
    applySceneVisuals(indexed, project, selectedUnitId, hoveredUnitId, filter, cutawayEnabled, lightingMode)
  }, [indexed, project, selectedUnitId, hoveredUnitId, filter, cutawayEnabled, lightingMode])

  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    const id = resolveUnitIdFromHit(e.object)
    if (!id) {
      if (useSimulatorStore.getState().hoveredUnitId !== null) hoverUnit(null)
      return
    }
    e.stopPropagation()
    hoverUnit(id)
  }

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const id = resolveUnitIdFromHit(e.object)
    if (!id) return
    e.stopPropagation()
    selectUnit(id)
  }

  return (
    <>
      <primitive
        object={indexed.root}
        onPointerMove={onPointerMove}
        onPointerOut={() => hoverUnit(null)}
        onClick={onClick}
      />
      <SelectedUnitFrame />
    </>
  )
}

useGLTF.preload(DEFAULT_GLB_PATH)
