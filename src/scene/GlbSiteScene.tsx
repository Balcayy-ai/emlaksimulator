import { Edges, useGLTF } from '@react-three/drei'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo } from 'react'
import { Color, Mesh, MeshStandardMaterial, type Object3D, Vector3 } from 'three'
import { matchesFilter } from '../domain/filters'
import type { UnitId } from '../domain/types'
import { findBlock } from '../domain/units'
import { useSimulatorStore, visibleFloorCountFor } from '../store/useSimulatorStore'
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
import { evaluateSolarState, type SolarSeason } from './solar'
import { createProceduralTextures, type ProceduralTextureSet } from './textures'

export const DEFAULT_GLB_PATH = '/models/vadi-rezidans.glb'

/** Mimari GLB için dengeli sıva durum renkleri (doğrama, söve, cam ve ahşap çıtalar gerçek PBR kalır). */
const GLB_STATUS_TINT = {
  available: '#63a683',
  reserved: '#d9ae5e',
  sold: '#b67b7d',
  layoutMatch: '#7a9ec9',
  selected: '#2665e6',
  hovered: '#ffffff',
  filteredOut: '#cfcbc3',
} as const

const NO_CAST_MATS = new Set([
  'Mat_BalconyGlass',
  'Mat_PoolWater',
  'Mat_PoolLight',
  'Mat_BalconyLight',
  'Mat_Fountain',
  'Mat_RoadStripe',
  'Mat_Ground',
  'Mat_SitePad',
  'Mat_Paving',
  'Mat_Grass',
  'Mat_ParkGrass',
  'Mat_ValleyHill',
  'Mat_Asphalt',
  'Mat_PlayCourt',
])

const tmpColor = new Color()
const warmEmissive = new Color('#ffbc66')
const poolEmissive = new Color('#36dbff')
const selectedEmissive = new Color('#2262e3')
const headlightEmissive = new Color('#fff3cf')
const taillightEmissive = new Color('#ff241c')
const zeroColor = new Color('#000000')

interface UnitBindings {
  root: Object3D
  plasterMats: MeshStandardMaterial[]
  originalPlasterColors: Color[]
  glassMats: MeshStandardMaterial[]
  /** 0..1 arası eşik: akşam kararırken daire ışıklarının kademeli yanması için. */
  duskThreshold: number
  /** Gece tam parlaklık katsayısı (0.04 = sönük daire, 0.7..1.35 = sıcak ışık). */
  nightBrightness: number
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
  balconyLightMats: MeshStandardMaterial[]
  poolLightMats: MeshStandardMaterial[]
  poolWaterMats: MeshStandardMaterial[]
  contextLitMats: MeshStandardMaterial[]
  cafeGlowMats: MeshStandardMaterial[]
  headlightMats: MeshStandardMaterial[]
  taillightMats: MeshStandardMaterial[]
  clonedMaterials: MeshStandardMaterial[]
  textures: ProceduralTextureSet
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

function applyMicroPbrTexture(mat: MeshStandardMaterial, textures: ProceduralTextureSet): void {
  const n = mat.name
  if (
    n.startsWith('Mat_UnitPlaster') ||
    n.startsWith('Mat_Slab') ||
    n.startsWith('Mat_Core') ||
    n.startsWith('Mat_WallStone') ||
    n.startsWith('Mat_StoneSill') ||
    n.startsWith('Mat_ContextBuilding') ||
    n.startsWith('Mat_ContextBuildingAlt')
  ) {
    mat.bumpMap = textures.plasterBump
    mat.bumpScale = 0.045
  } else if (n.startsWith('Mat_WoodAccent') || n.startsWith('Mat_TimberDeck')) {
    mat.bumpMap = textures.woodBump
    mat.bumpScale = 0.08
  } else if (
    n.startsWith('Mat_Paving') ||
    n.startsWith('Mat_Sidewalk') ||
    n.startsWith('Mat_PoolCoping') ||
    n.startsWith('Mat_Plinth') ||
    n.startsWith('Mat_SitePad')
  ) {
    mat.bumpMap = textures.stoneTileBump
    mat.bumpScale = 0.06
  } else if (n.startsWith('Mat_Asphalt')) {
    mat.bumpMap = textures.asphaltBump
    mat.bumpScale = 0.075
  } else if (n.startsWith('Mat_Grass') || n.startsWith('Mat_ParkGrass') || n.startsWith('Mat_ValleyHill')) {
    mat.bumpMap = textures.grassBump
    mat.bumpScale = 0.09
  } else if (n.startsWith('Mat_PoolWater')) {
    mat.bumpMap = textures.waterBump
    mat.bumpScale = 0.14
    mat.roughness = 0.06
    mat.metalness = 0.18
  }
}

function prepareIndexedScene(source: Object3D): IndexedScene {
  const root = source.clone(true)
  const textures = createProceduralTextures()
  const units = new Map<UnitId, UnitBindings>()
  const balconies = new Map<UnitId, Object3D>()
  const slabsByBlock = new Map<string, Array<{ floor: number; obj: Object3D }>>()
  const roofsByBlock = new Map<string, Object3D>()
  const coresByBlock = new Map<string, Object3D>()
  const lampMats: MeshStandardMaterial[] = []
  const lobbyMats: MeshStandardMaterial[] = []
  const balconyLightMats: MeshStandardMaterial[] = []
  const poolLightMats: MeshStandardMaterial[] = []
  const poolWaterMats: MeshStandardMaterial[] = []
  const contextLitMats: MeshStandardMaterial[] = []
  const cafeGlowMats: MeshStandardMaterial[] = []
  const headlightMats: MeshStandardMaterial[] = []
  const taillightMats: MeshStandardMaterial[] = []
  const clonedMaterials: MeshStandardMaterial[] = []

  const sharedClones = new Map<MeshStandardMaterial, MeshStandardMaterial>()
  const getSharedClone = (mat: MeshStandardMaterial, bucket?: MeshStandardMaterial[]) => {
    let clone = sharedClones.get(mat)
    if (!clone) {
      clone = mat.clone()
      applyMicroPbrTexture(clone, textures)
      sharedClones.set(mat, clone)
      clonedMaterials.push(clone)
      if (bucket) bucket.push(clone)
    }
    return clone
  }

  // 1) Yapısal düğümleri sözleşme adlarına göre indeksle
  root.traverse((obj) => {
    const uId = exactUnitNodeId(obj.name)
    if (uId && !units.has(uId)) {
      const plasterMats: MeshStandardMaterial[] = []
      const originalPlasterColors: Color[] = []
      const glassMats: MeshStandardMaterial[] = []
      obj.traverse((child) => {
        if (!(child instanceof Mesh) || !(child.material instanceof MeshStandardMaterial)) return
        const matName = child.material.name
        if (matName.startsWith('Mat_UnitPlaster')) {
          const clone = child.material.clone()
          applyMicroPbrTexture(clone, textures)
          child.material = clone
          plasterMats.push(clone)
          originalPlasterColors.push(clone.color.clone())
          clonedMaterials.push(clone)
        } else if (matName.startsWith('Mat_WindowGlass')) {
          const clone = child.material.clone()
          child.material = clone
          glassMats.push(clone)
          clonedMaterials.push(clone)
        }
      })
      const num = Number(uId.split('-')[1]) || 1
      const hash = (num * 17 + uId.charCodeAt(0) * 7) % 10
      const duskThreshold = (hash % 5) * 0.16
      const nightBrightness = hash < 3 ? 0.05 : 0.72 + (hash % 4) * 0.22
      units.set(uId, { root: obj, plasterMats, originalPlasterColors, glassMats, duskThreshold, nightBrightness })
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

  // 2) Gölgeler, PBR mikro dokular, şeffaf camlar ve dinamik gece ışık materyalleri
  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return
    const mat = obj.material
    if (!(mat instanceof MeshStandardMaterial)) return

    const mName = mat.name
    obj.receiveShadow = mName !== 'Mat_BalconyGlass' && mName !== 'Mat_LampGlow' && mName !== 'Mat_PoolLight'
    obj.castShadow = !NO_CAST_MATS.has(mName)

    if (mName.startsWith('Mat_UnitPlaster') || mName.startsWith('Mat_WindowGlass')) {
      return
    }

    if (mName.startsWith('Mat_BalconyGlass') || mName.startsWith('Mat_Fountain')) {
      const clone = getSharedClone(mat)
      clone.transparent = true
      clone.opacity = mName.startsWith('Mat_Fountain') ? 0.65 : 0.34
      clone.depthWrite = false
      obj.material = clone
    } else if (mName.startsWith('Mat_LampGlow')) {
      obj.material = getSharedClone(mat, lampMats)
    } else if (mName.startsWith('Mat_LobbyGlow')) {
      obj.material = getSharedClone(mat, lobbyMats)
    } else if (mName.startsWith('Mat_BalconyLight')) {
      obj.material = getSharedClone(mat, balconyLightMats)
    } else if (mName.startsWith('Mat_PoolLight')) {
      obj.material = getSharedClone(mat, poolLightMats)
    } else if (mName.startsWith('Mat_PoolWater')) {
      obj.material = getSharedClone(mat, poolWaterMats)
    } else if (mName.startsWith('Mat_ContextLitWindow')) {
      obj.material = getSharedClone(mat, contextLitMats)
    } else if (mName.startsWith('Mat_CafeGlow')) {
      obj.material = getSharedClone(mat, cafeGlowMats)
    } else if (mName.startsWith('Mat_CarHeadlight')) {
      obj.material = getSharedClone(mat, headlightMats)
    } else if (mName.startsWith('Mat_CarTaillight')) {
      obj.material = getSharedClone(mat, taillightMats)
    } else {
      // Diğer tüm mimari materyaller (traverten, ahşap, asfalt, çim, kaldırım...)
      obj.material = getSharedClone(mat)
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
    balconyLightMats,
    poolLightMats,
    poolWaterMats,
    contextLitMats,
    cafeGlowMats,
    headlightMats,
    taillightMats,
    clonedMaterials,
    textures,
  }
}

function applyStructureAndSelection(
  indexed: IndexedScene,
  project: NonNullable<ReturnType<typeof useSimulatorStore.getState>['project']>,
  selectedUnitId: UnitId | null,
  hoveredUnitId: UnitId | null,
  filter: ReturnType<typeof useSimulatorStore.getState>['filter'],
  cutawayEnabled: boolean,
): void {
  const state = useSimulatorStore.getState()

  const visibleFloorsByBlock = new Map<string, number>()
  for (const block of project.blocks) {
    const visibleFloors = visibleFloorCountFor(state, block.id, block.floorCount)
    visibleFloorsByBlock.set(block.id, visibleFloors)
    const isSliced =
      cutawayEnabled && selectedUnitId !== null && state.unitsById.get(selectedUnitId)?.blockId === block.id

    const slabs = indexed.slabsByBlock.get(block.id) ?? []
    for (const s of slabs) s.obj.visible = isSliced ? s.floor < visibleFloors : true

    const roof = indexed.roofsByBlock.get(block.id)
    if (roof) roof.visible = !isSliced

    const core = indexed.coresByBlock.get(block.id)
    if (core) core.scale.y = visibleFloors / block.floorCount
  }

  const hasStatusFilter = filter.statuses.length > 0
  const hasOtherFilter = filter.layouts.length > 0 || filter.maxPrice !== null

  for (const unit of project.units) {
    const visibleFloors = visibleFloorsByBlock.get(unit.blockId) ?? 99
    const visible = unit.floor < visibleFloors

    const binding = indexed.units.get(unit.id)
    if (binding) {
      binding.root.visible = visible
      const isSelected = selectedUnitId === unit.id
      const isHovered = hoveredUnitId === unit.id
      const matches = matchesFilter(unit, filter)
      const useOriginalPlaster = !isSelected && !isHovered && matches && !hasStatusFilter && !hasOtherFilter

      if (!useOriginalPlaster) {
        if (isSelected) tmpColor.set(GLB_STATUS_TINT.selected)
        else if (!matches) tmpColor.set(GLB_STATUS_TINT.filteredOut)
        else if (isHovered) tmpColor.set(GLB_STATUS_TINT.hovered)
        else if (hasStatusFilter) tmpColor.set(GLB_STATUS_TINT[unit.status])
        else tmpColor.set(GLB_STATUS_TINT.layoutMatch)
      }

      for (let i = 0; i < binding.plasterMats.length; i++) {
        const pm = binding.plasterMats[i]
        if (useOriginalPlaster) {
          pm.color.copy(binding.originalPlasterColors[i])
        } else {
          pm.color.copy(tmpColor)
        }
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
    }

    const bal = indexed.balconies.get(unit.id)
    if (bal) bal.visible = visible
  }
}

function applySolarEmissives(
  indexed: IndexedScene,
  hour: number,
  season: SolarSeason,
  selectedUnitId: UnitId | null,
): void {
  const solar = evaluateSolarState(hour, season)
  const gFactor = solar.interiorGlowFactor
  const lFactor = solar.exteriorLampFactor

  for (const [id, binding] of indexed.units) {
    const isSelected = id === selectedUnitId
    let intensity: number
    if (isSelected) {
      intensity = 0.16 + gFactor * 1.65
    } else if (gFactor <= 0.01) {
      intensity = 0
    } else {
      const localRamp = Math.max(0, Math.min(1, (gFactor - binding.duskThreshold) / (1 - binding.duskThreshold)))
      intensity = localRamp * binding.nightBrightness * 1.18
    }
    for (const gm of binding.glassMats) {
      gm.emissive.copy(warmEmissive)
      gm.emissiveIntensity = intensity
    }
  }

  for (const m of indexed.lampMats) {
    m.emissive.copy(warmEmissive)
    m.emissiveIntensity = 0.12 + lFactor * 4.6
  }
  for (const m of indexed.lobbyMats) {
    m.emissive.copy(warmEmissive)
    m.emissiveIntensity = 0.35 + lFactor * 2.6
  }
  for (const m of indexed.balconyLightMats) {
    m.emissive.copy(warmEmissive)
    m.emissiveIntensity = lFactor * 2.8
  }
  for (const m of indexed.poolLightMats) {
    m.emissive.copy(poolEmissive)
    m.emissiveIntensity = 0.15 + lFactor * 4.2
  }
  for (const m of indexed.poolWaterMats) {
    m.emissive.copy(poolEmissive)
    m.emissiveIntensity = lFactor * 0.32
  }
  for (const m of indexed.contextLitMats) {
    m.emissive.copy(warmEmissive)
    m.emissiveIntensity = gFactor * 0.85
  }
  for (const m of indexed.cafeGlowMats) {
    m.emissive.copy(warmEmissive)
    m.emissiveIntensity = 0.2 + lFactor * 2.4
  }
  for (const m of indexed.headlightMats) {
    m.emissive.copy(headlightEmissive)
    m.emissiveIntensity = lFactor * 4.0
  }
  for (const m of indexed.taillightMats) {
    m.emissive.copy(taillightEmissive)
    m.emissiveIntensity = lFactor * 3.6
  }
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
      <boxGeometry args={[D.unitWidth + 0.18, unitHeight() + 0.12, D.unitDepth + 0.18]} />
      <meshBasicMaterial color={SCENE_COLORS.selected} transparent opacity={0.11} depthWrite={false} />
      <Edges scale={1.004} color="#ffffff" lineWidth={2} />
    </mesh>
  )
}

function advanceWaterRipples(indexed: IndexedScene, dt: number): void {
  indexed.textures.waterBump.offset.x = (indexed.textures.waterBump.offset.x + dt * 0.032) % 1
  indexed.textures.waterBump.offset.y = (indexed.textures.waterBump.offset.y + dt * 0.021) % 1
}

interface GlbSiteSceneProps {
  url?: string
  visible?: boolean
  liveHourRef: React.MutableRefObject<number>
}

/**
 * Blender 5.3'ten üretilen mimari + çevre `.glb` sahnesini yükler, prosedürel PBR mikro dokuları
 * uygular, havuz suyunu canlandırır ve 24 saatlik güneş motoruyla gece/gündüz ışıklarını sürer.
 * İç mekân moduna geçildiğinde `visible={false}` ile bellekte sıcak tutulur (dönüş 0 ms).
 */
export function GlbSiteScene({ url = DEFAULT_GLB_PATH, visible = true, liveHourRef }: GlbSiteSceneProps) {
  const gltf = useGLTF(url)
  const indexed = useMemo(() => prepareIndexedScene(gltf.scene), [gltf.scene])

  const project = useSimulatorStore((s) => s.project)
  const selectedUnitId = useSimulatorStore((s) => s.selectedUnitId)
  const hoveredUnitId = useSimulatorStore((s) => s.hoveredUnitId)
  const filter = useSimulatorStore((s) => s.filter)
  const cutawayEnabled = useSimulatorStore((s) => s.cutawayEnabled)
  const timeOfDay = useSimulatorStore((s) => s.timeOfDay)
  const season = useSimulatorStore((s) => s.season)
  const hoverUnit = useSimulatorStore((s) => s.hoverUnit)
  const selectUnit = useSimulatorStore((s) => s.selectUnit)

  useEffect(() => {
    return () => {
      for (const m of indexed.clonedMaterials) m.dispose()
      indexed.textures.dispose()
    }
  }, [indexed])

  useLayoutEffect(() => {
    if (!project) return
    applyStructureAndSelection(indexed, project, selectedUnitId, hoveredUnitId, filter, cutawayEnabled)
  }, [indexed, project, selectedUnitId, hoveredUnitId, filter, cutawayEnabled])

  useLayoutEffect(() => {
    applySolarEmissives(indexed, timeOfDay, season, selectedUnitId)
  }, [indexed, timeOfDay, season, selectedUnitId])

  // Havuz suyu dalga kaydırması + zaman döngüsü açıkken anlık akıcı pencere/lamba geçişi
  useFrame((_, delta) => {
    if (!visible) return
    const dt = Math.min(delta, 0.1)
    advanceWaterRipples(indexed, dt)
    const st = useSimulatorStore.getState()
    if (st.cyclePlaying) {
      applySolarEmissives(indexed, liveHourRef.current, st.season, st.selectedUnitId)
    }
  })

  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!visible) return
    const id = resolveUnitIdFromHit(e.object)
    if (!id) {
      if (useSimulatorStore.getState().hoveredUnitId !== null) hoverUnit(null)
      return
    }
    e.stopPropagation()
    hoverUnit(id)
  }

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (!visible) return
    const id = resolveUnitIdFromHit(e.object)
    if (!id) return
    e.stopPropagation()
    selectUnit(id)
  }

  return (
    <group visible={visible}>
      <primitive
        object={indexed.root}
        onPointerMove={visible ? onPointerMove : undefined}
        onPointerOut={visible ? () => hoverUnit(null) : undefined}
        onClick={visible ? onClick : undefined}
      />
      {visible && <SelectedUnitFrame />}
    </group>
  )
}

useGLTF.preload(DEFAULT_GLB_PATH)
