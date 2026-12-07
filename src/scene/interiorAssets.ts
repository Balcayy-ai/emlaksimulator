import {
  BackSide,
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from 'three'
import type { FurnitureKind } from '../domain/floorPlans'
import type { InteriorTextureSet } from './textures'

export const INTERIOR_KIT_GLB = '/models/interior-kit.glb'

const NO_CAST_MATS = new Set([
  'MatInt_Rug',
  'MatInt_Glass',
  'MatInt_SheerCurtain',
  'MatInt_LampGlow',
  'MatInt_LedWarm',
  'MatInt_MirrorGlow',
  'MatInt_FlameGlow',
])

/** Paylaşımlı birim geometriler (duvar, döşeme, süpürgelik, spot, zemin halkası ve 360° dış manzara). */
export const SHARED_INTERIOR_GEOM = {
  box: new BoxGeometry(1, 1, 1),
  cyl: new CylinderGeometry(1, 1, 1, 12),
  ring: new RingGeometry(0.18, 0.26, 24),
  horizon: new CircleGeometry(320, 36),
  vistaOuter: new CylinderGeometry(74, 74, 48, 44, 1, true),
  vistaInner: new CylinderGeometry(72, 72, 48, 44, 1, true),
} as const

export interface FlowInteriorTextures {
  oakHerringbone: Texture
  calacattaMarble: Texture
  walnutGrain: Texture
  boucleRug: Texture
  boucleUpholstery: Texture
  artLiving: Texture
  artBedroom: Texture
  vistaDay: Texture
  vistaNight: Texture
  dispose: () => void
}

function loadFlowTexture(
  loader: TextureLoader,
  url: string,
  repeat: [number, number] | null,
  flipY: boolean,
): Texture {
  const tex = loader.load(url)
  tex.colorSpace = SRGBColorSpace
  tex.flipY = flipY
  tex.anisotropy = 4
  if (repeat) {
    tex.wrapS = RepeatWrapping
    tex.wrapT = RepeatWrapping
    tex.repeat.set(repeat[0], repeat[1])
  }
  return tex
}

/**
 * Google Flow (Nano Banana 2.1) ile üretilen 8 fotogerçekçi iç mekân PBR dokusu,
 * galeri tabloları ve gündüz/gece Çayyolu vadi panoramaları (~540 KB).
 */
export function loadFlowInteriorTextures(): FlowInteriorTextures {
  const loader = new TextureLoader()
  const oakHerringbone = loadFlowTexture(loader, '/textures/interior/oak-herringbone.jpg', [3.2, 3.2], true)
  const calacattaMarble = loadFlowTexture(loader, '/textures/interior/calacatta-marble.jpg', [2.2, 2.2], false)
  const walnutGrain = loadFlowTexture(loader, '/textures/interior/walnut-grain.jpg', [1.8, 1.8], false)
  const boucleRug = loadFlowTexture(loader, '/textures/interior/boucle-rug.jpg', [2.4, 2.0], false)
  const boucleUpholstery = loadFlowTexture(loader, '/textures/interior/boucle-rug.jpg', [5.2, 5.2], false)
  const artLiving = loadFlowTexture(loader, '/textures/interior/living-art.jpg', null, false)
  const artBedroom = loadFlowTexture(loader, '/textures/interior/bedroom-art.jpg', null, false)
  const vistaDay = loadFlowTexture(loader, '/textures/interior/vista-day.jpg', [3, 1], true)
  const vistaNight = loadFlowTexture(loader, '/textures/interior/vista-night.jpg', [3, 1], true)

  const all = [
    oakHerringbone,
    calacattaMarble,
    walnutGrain,
    boucleRug,
    boucleUpholstery,
    artLiving,
    artBedroom,
    vistaDay,
    vistaNight,
  ]
  return {
    oakHerringbone,
    calacattaMarble,
    walnutGrain,
    boucleRug,
    boucleUpholstery,
    artLiving,
    artBedroom,
    vistaDay,
    vistaNight,
    dispose: () => {
      for (const t of all) t.dispose()
    },
  }
}

export interface InteriorMaterialPalette {
  podium: MeshStandardMaterial
  wall: MeshStandardMaterial
  baseboard: MeshStandardMaterial
  frame: MeshStandardMaterial
  doorFrame: MeshStandardMaterial
  wallCap: MeshStandardMaterial
  windowGlass: MeshStandardMaterial
  balconyGlass: MeshStandardMaterial
  balconySlab: MeshStandardMaterial
  ceiling: MeshStandardMaterial
  bulkhead: MeshStandardMaterial
  coveLed: MeshStandardMaterial
  spotTrim: MeshStandardMaterial
  horizon: MeshStandardMaterial
  oak: MeshStandardMaterial
  marble: MeshStandardMaterial
  ceramic: MeshStandardMaterial
  deck: MeshStandardMaterial
  ceilingSpot: MeshStandardMaterial
  vistaDay: MeshBasicMaterial
  vistaNight: MeshBasicMaterial
  dispose: () => void
}

const DAY_HORIZON = new Color('#cfc9bd')
const NIGHT_HORIZON = new Color('#131926')
const VISTA_NOON_TINT = new Color('#ffffff')
const VISTA_GOLDEN_TINT = new Color('#f6cfa3')
const VISTA_DUSK_TINT = new Color('#586a8c')

export function createInteriorPalette(
  procedural: InteriorTextureSet,
  flow: FlowInteriorTextures,
): InteriorMaterialPalette {
  const mat = (params: ConstructorParameters<typeof MeshStandardMaterial>[0]) => new MeshStandardMaterial(params)

  const palette = {
    podium: mat({ color: '#d8d3c9', roughness: 0.85 }),
    wall: mat({
      color: '#f4f0e8',
      bumpMap: procedural.wallPlasterBump,
      bumpScale: 0.011,
      roughness: 0.87,
    }),
    baseboard: mat({ color: '#ede9e0', roughness: 0.54 }),
    frame: mat({ color: '#1b1f25', roughness: 0.32, metalness: 0.76 }),
    doorFrame: mat({ map: flow.walnutGrain, color: '#9c7858', roughness: 0.54 }),
    wallCap: mat({ color: '#252930', roughness: 0.7 }),
    windowGlass: mat({ color: '#8cb4cc', transparent: true, opacity: 0.14, roughness: 0.04, depthWrite: false }),
    balconyGlass: mat({ color: '#9fc3d9', transparent: true, opacity: 0.28, roughness: 0.05, depthWrite: false }),
    balconySlab: mat({ color: '#ece8e0', roughness: 0.8 }),
    ceiling: mat({
      color: '#f7f5f0',
      bumpMap: procedural.wallPlasterBump,
      bumpScale: 0.008,
      roughness: 0.92,
      emissive: '#f5f0e7',
      emissiveIntensity: 0.16,
    }),
    bulkhead: mat({ color: '#f3efe8', roughness: 0.88, emissive: '#f5efe4', emissiveIntensity: 0.1 }),
    coveLed: mat({ color: '#fff4dc', emissive: '#ffc46e', emissiveIntensity: 0.35 }),
    spotTrim: mat({ color: '#1a1d22', roughness: 0.42, metalness: 0.5 }),
    horizon: mat({ color: '#cfc9bd', roughness: 0.96 }),

    oak: mat({
      map: flow.oakHerringbone,
      bumpMap: procedural.oakBump,
      bumpScale: 0.018,
      roughness: 0.50,
    }),
    marble: mat({
      map: flow.calacattaMarble,
      roughness: 0.22,
      metalness: 0.04,
    }),
    ceramic: mat({ map: procedural.ceramicMap, roughness: 0.46 }),
    deck: mat({ map: procedural.deckMap, roughness: 0.68 }),
    ceilingSpot: mat({ color: '#fff5df', emissive: '#ffca78', emissiveIntensity: 0.45 }),

    vistaDay: new MeshBasicMaterial({
      map: flow.vistaDay,
      side: BackSide,
      fog: false,
      depthWrite: false,
    }),
    vistaNight: new MeshBasicMaterial({
      map: flow.vistaNight,
      side: BackSide,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    }),
  }

  const allMats = Object.values(palette)
  return {
    ...palette,
    dispose: () => {
      for (const m of allMats) m.dispose()
    },
  }
}

export function syncInteriorPaletteLighting(
  palette: InteriorMaterialPalette,
  lampIntensity: number,
  isDaylight: boolean,
  sunElevationDeg: number,
): void {
  palette.ceilingSpot.emissiveIntensity = 0.45 + lampIntensity * 3.1
  palette.coveLed.emissiveIntensity = 0.24 + lampIntensity * 2.3
  palette.ceiling.emissiveIntensity = isDaylight ? 0.16 : 0.02
  palette.bulkhead.emissiveIntensity = isDaylight ? 0.1 : 0.015
  palette.horizon.color.copy(isDaylight ? DAY_HORIZON : NIGHT_HORIZON)

  // Dış pencere panoraması: öğlen parlak -> gün batımında altın -> gece ışıklı Ankara silueti
  const goldenMix = isDaylight ? Math.max(0, Math.min(1, 1 - (sunElevationDeg - 6) / 24)) : 0
  if (!isDaylight) {
    palette.vistaDay.color.copy(VISTA_DUSK_TINT)
  } else {
    palette.vistaDay.color.copy(VISTA_NOON_TINT).lerp(VISTA_GOLDEN_TINT, goldenMix * 0.72)
  }
  palette.vistaNight.opacity = Math.max(0, Math.min(1, lampIntensity * 1.15))
}

export interface PreparedInteriorKit {
  assets: Map<FurnitureKind, Object3D>
  lampMats: MeshStandardMaterial[]
  ledMats: MeshStandardMaterial[]
  mirrorGlowMats: MeshStandardMaterial[]
  flameMats: MeshStandardMaterial[]
  clonedMaterials: MeshStandardMaterial[]
}

export function prepareInteriorKit(source: Object3D, flow: FlowInteriorTextures): PreparedInteriorKit {
  const assets = new Map<FurnitureKind, Object3D>()
  const lampMats: MeshStandardMaterial[] = []
  const ledMats: MeshStandardMaterial[] = []
  const mirrorGlowMats: MeshStandardMaterial[] = []
  const flameMats: MeshStandardMaterial[] = []
  const clonedMaterials: MeshStandardMaterial[] = []
  const matCache = new Map<MeshStandardMaterial, MeshStandardMaterial>()

  const getMaterial = (orig: MeshStandardMaterial): MeshStandardMaterial => {
    const cached = matCache.get(orig)
    if (cached) return cached
    const m = orig.clone()
    const n = m.name

    if (n.startsWith('MatInt_Marble')) {
      m.map = flow.calacattaMarble
      m.roughness = 0.20
      m.needsUpdate = true
    } else if (n.startsWith('MatInt_Rug')) {
      m.map = flow.boucleRug
      m.roughness = 0.95
      m.needsUpdate = true
    } else if (n.startsWith('MatInt_Boucle')) {
      m.map = flow.boucleUpholstery
      m.bumpMap = flow.boucleUpholstery
      m.bumpScale = 0.012
      m.roughness = 0.92
      m.needsUpdate = true
    } else if (
      n.startsWith('MatInt_Walnut') ||
      n.startsWith('MatInt_Oak') ||
      n.startsWith('MatInt_Teak')
    ) {
      m.map = flow.walnutGrain
      m.bumpMap = flow.walnutGrain
      m.bumpScale = 0.014
      m.needsUpdate = true
    } else if (n.startsWith('MatInt_ArtLiving')) {
      m.map = flow.artLiving
      m.roughness = 0.68
      m.needsUpdate = true
    } else if (n.startsWith('MatInt_ArtBedroom')) {
      m.map = flow.artBedroom
      m.roughness = 0.68
      m.needsUpdate = true
    } else if (n.startsWith('MatInt_Foliage')) {
      m.side = DoubleSide
    } else if (n.startsWith('MatInt_Glass')) {
      m.transparent = true
      m.opacity = 0.24
      m.depthWrite = false
      m.side = DoubleSide
    } else if (n.startsWith('MatInt_SheerCurtain')) {
      m.transparent = true
      m.opacity = 0.62
      m.depthWrite = false
      m.side = DoubleSide
    } else if (n.startsWith('MatInt_BlackoutDrape')) {
      m.side = DoubleSide
    } else if (n.startsWith('MatInt_LampGlow')) {
      lampMats.push(m)
    } else if (n.startsWith('MatInt_LedWarm')) {
      ledMats.push(m)
    } else if (n.startsWith('MatInt_MirrorGlow')) {
      mirrorGlowMats.push(m)
    } else if (n.startsWith('MatInt_FlameGlow')) {
      flameMats.push(m)
    }

    matCache.set(orig, m)
    clonedMaterials.push(m)
    return m
  }

  for (const child of source.children) {
    if (!child.name.startsWith('ASSET_')) continue
    const kind = child.name.slice('ASSET_'.length) as FurnitureKind
    const clone = child.clone(true)
    clone.position.set(0, 0, 0)
    clone.rotation.set(0, 0, 0)
    clone.scale.set(1, 1, 1)

    clone.traverse((node) => {
      if (!(node instanceof Mesh)) return
      if (Array.isArray(node.material)) {
        const mapped = node.material.map((mat) =>
          mat instanceof MeshStandardMaterial ? getMaterial(mat) : mat,
        )
        node.material = mapped
        const names: string[] = mapped.map((m) => (m instanceof MeshStandardMaterial ? m.name : ''))
        node.castShadow = names.some((n) => !NO_CAST_MATS.has(n))
        node.receiveShadow = !names.every((n) => n.startsWith('MatInt_Glass') || n.startsWith('MatInt_SheerCurtain'))
      } else if (node.material instanceof MeshStandardMaterial) {
        const mat = getMaterial(node.material)
        node.material = mat
        node.castShadow = !NO_CAST_MATS.has(mat.name)
        node.receiveShadow = !mat.name.startsWith('MatInt_Glass') && !mat.name.startsWith('MatInt_SheerCurtain')
      }
    })
    assets.set(kind, clone)
  }

  return { assets, lampMats, ledMats, mirrorGlowMats, flameMats, clonedMaterials }
}

export function syncKitEmissives(kit: PreparedInteriorKit, lampIntensity: number, elapsedSec: number): void {
  for (const m of kit.lampMats) m.emissiveIntensity = 0.30 + lampIntensity * 3.0
  for (const m of kit.ledMats) m.emissiveIntensity = 0.55 + lampIntensity * 2.6
  for (const m of kit.mirrorGlowMats) m.emissiveIntensity = 0.45 + lampIntensity * 2.1
  // Bio-etanol şömine ve yemek masası mumlarında hafif doğal alev titremesi
  const flicker = Math.sin(elapsedSec * 6.8) * 0.35 + Math.sin(elapsedSec * 12.7) * 0.2
  for (const m of kit.flameMats) m.emissiveIntensity = 1.9 + lampIntensity * 3.6 + flicker
}
