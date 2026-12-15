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
  NoColorSpace,
  type Object3D,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector2,
} from 'three'
import type { FurnitureKind } from '../domain/floorPlans'
import type { InteriorTextureSet } from './textures'

export const INTERIOR_KIT_GLB = '/models/interior-kit.glb'
export const INTERIOR_HERO_GLB = '/models/interior-hero.glb'

const HERO_NODE_TO_KIND: Partial<Record<string, FurnitureKind>> = {
  HERO_lounge_chair: 'accent_chair',
  HERO_coffee_table: 'coffee_table',
  HERO_pendant_lamp: 'pendant_lamp',
  HERO_study_chair: 'study_chair',
  HERO_sheen_chair: 'sheen_chair',
  HERO_plant: 'plant',
  HERO_flower_vase: 'flower_vase',
  HERO_ceramic_vase: 'ceramic_vase',
}

const NO_CAST_MATS = new Set([
  'MatInt_Rug',
  'MatInt_Glass',
  'MatInt_SheerCurtain',
  'MatInt_LampGlow',
  'MatInt_LedWarm',
  'MatInt_MirrorGlow',
  'MatInt_FlameGlow',
  'MatInt_TvScreen',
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
  oakHerringboneNormal: Texture
  calacattaMarble: Texture
  calacattaMarbleNormal: Texture
  walnutGrain: Texture
  walnutGrainNormal: Texture
  boucleRug: Texture
  boucleUpholstery: Texture
  artLiving: Texture
  artBedroom: Texture
  tvAmbient: Texture
  vistaDay: Texture
  vistaNight: Texture
  travertineTile: Texture
  travertineTileNormal: Texture
  travertineTileRough: Texture
  teakDeck: Texture
  teakDeckNormal: Texture
  teakDeckRough: Texture
  limewashPlaster: Texture
  limewashPlasterNormal: Texture
  limewashPlasterRough: Texture
  dispose: () => void
}

function loadInteriorTexture(
  loader: TextureLoader,
  url: string,
  repeat: [number, number] | null,
  flipY: boolean,
  isColor: boolean,
): Texture {
  const tex = loader.load(url)
  tex.colorSpace = isColor ? SRGBColorSpace : NoColorSpace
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
 * Google Flow AI dokuları + Blender Sobel Normal haritaları + Poly Haven CC0 taramalı
 * traverten/tik/sıva PBR setleri (Diffuse + Normal + Roughness).
 */
export function loadFlowInteriorTextures(): FlowInteriorTextures {
  const loader = new TextureLoader()
  const oakHerringbone = loadInteriorTexture(loader, '/textures/interior/oak-herringbone.jpg', [3.2, 3.2], true, true)
  const oakHerringboneNormal = loadInteriorTexture(
    loader,
    '/textures/interior/oak-herringbone-normal.jpg',
    [3.2, 3.2],
    true,
    false,
  )
  const calacattaMarble = loadInteriorTexture(loader, '/textures/interior/calacatta-marble.jpg', [2.2, 2.2], false, true)
  const calacattaMarbleNormal = loadInteriorTexture(
    loader,
    '/textures/interior/calacatta-marble-normal.jpg',
    [2.2, 2.2],
    false,
    false,
  )
  const walnutGrain = loadInteriorTexture(loader, '/textures/interior/walnut-grain.jpg', [1.8, 1.8], false, true)
  const walnutGrainNormal = loadInteriorTexture(
    loader,
    '/textures/interior/walnut-grain-normal.jpg',
    [1.8, 1.8],
    false,
    false,
  )
  const boucleRug = loadInteriorTexture(loader, '/textures/interior/boucle-rug.jpg', [2.4, 2.0], false, true)
  const boucleUpholstery = loadInteriorTexture(loader, '/textures/interior/boucle-rug.jpg', [5.2, 5.2], false, true)
  const artLiving = loadInteriorTexture(loader, '/textures/interior/living-art.jpg', null, false, true)
  const artBedroom = loadInteriorTexture(loader, '/textures/interior/bedroom-art.jpg', null, false, true)
  const tvAmbient = loadInteriorTexture(loader, '/textures/interior/vista-day.jpg', null, false, true)
  const vistaDay = loadInteriorTexture(loader, '/textures/interior/vista-day.jpg', [3, 1], true, true)
  const vistaNight = loadInteriorTexture(loader, '/textures/interior/vista-night.jpg', [3, 1], true, true)

  const travertineTile = loadInteriorTexture(loader, '/textures/interior/travertine-tile.jpg', [2.2, 2.2], true, true)
  const travertineTileNormal = loadInteriorTexture(
    loader,
    '/textures/interior/travertine-tile-normal.jpg',
    [2.2, 2.2],
    true,
    false,
  )
  const travertineTileRough = loadInteriorTexture(
    loader,
    '/textures/interior/travertine-tile-rough.jpg',
    [2.2, 2.2],
    true,
    false,
  )

  const teakDeck = loadInteriorTexture(loader, '/textures/interior/teak-deck.jpg', [2.8, 2.0], true, true)
  const teakDeckNormal = loadInteriorTexture(loader, '/textures/interior/teak-deck-normal.jpg', [2.8, 2.0], true, false)
  const teakDeckRough = loadInteriorTexture(loader, '/textures/interior/teak-deck-rough.jpg', [2.8, 2.0], true, false)

  const limewashPlaster = loadInteriorTexture(loader, '/textures/interior/limewash-plaster.jpg', [3.0, 3.0], true, true)
  const limewashPlasterNormal = loadInteriorTexture(
    loader,
    '/textures/interior/limewash-plaster-normal.jpg',
    [3.0, 3.0],
    true,
    false,
  )
  const limewashPlasterRough = loadInteriorTexture(
    loader,
    '/textures/interior/limewash-plaster-rough.jpg',
    [3.0, 3.0],
    true,
    false,
  )

  const all = [
    oakHerringbone,
    oakHerringboneNormal,
    calacattaMarble,
    calacattaMarbleNormal,
    walnutGrain,
    walnutGrainNormal,
    boucleRug,
    boucleUpholstery,
    artLiving,
    artBedroom,
    tvAmbient,
    vistaDay,
    vistaNight,
    travertineTile,
    travertineTileNormal,
    travertineTileRough,
    teakDeck,
    teakDeckNormal,
    teakDeckRough,
    limewashPlaster,
    limewashPlasterNormal,
    limewashPlasterRough,
  ]
  return {
    oakHerringbone,
    oakHerringboneNormal,
    calacattaMarble,
    calacattaMarbleNormal,
    walnutGrain,
    walnutGrainNormal,
    boucleRug,
    boucleUpholstery,
    artLiving,
    artBedroom,
    tvAmbient,
    vistaDay,
    vistaNight,
    travertineTile,
    travertineTileNormal,
    travertineTileRough,
    teakDeck,
    teakDeckNormal,
    teakDeckRough,
    limewashPlaster,
    limewashPlasterNormal,
    limewashPlasterRough,
    dispose: () => {
      for (const t of all) t.dispose()
    },
  }
}

export interface InteriorMaterialPalette {
  podium: MeshStandardMaterial
  wall: MeshStandardMaterial
  bathWall: MeshStandardMaterial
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
  _procedural: InteriorTextureSet,
  flow: FlowInteriorTextures,
): InteriorMaterialPalette {
  const mat = (params: ConstructorParameters<typeof MeshStandardMaterial>[0]) => new MeshStandardMaterial(params)

  const palette = {
    podium: mat({ color: '#d8d3c9', roughness: 0.85 }),
    wall: mat({
      map: flow.limewashPlaster,
      normalMap: flow.limewashPlasterNormal,
      normalScale: new Vector2(0.2, 0.2),
      roughnessMap: flow.limewashPlasterRough,
      color: '#ffffff',
      emissive: '#f7f1e6',
      emissiveIntensity: 0.14,
      roughness: 0.9,
    }),
    bathWall: mat({
      map: flow.calacattaMarble,
      normalMap: flow.calacattaMarbleNormal,
      normalScale: new Vector2(0.24, 0.24),
      color: '#faf7f2',
      roughness: 0.28,
      metalness: 0.04,
      envMapIntensity: 1.15,
    }),
    baseboard: mat({ color: '#ede9e0', roughness: 0.54 }),
    frame: mat({ color: '#1b1f25', roughness: 0.32, metalness: 0.76 }),
    doorFrame: mat({
      map: flow.walnutGrain,
      normalMap: flow.walnutGrainNormal,
      normalScale: new Vector2(0.4, 0.4),
      color: '#9c7858',
      roughness: 0.52,
    }),
    wallCap: mat({ color: '#252930', roughness: 0.7 }),
    windowGlass: mat({ color: '#8cb4cc', transparent: true, opacity: 0.14, roughness: 0.04, depthWrite: false }),
    balconyGlass: mat({ color: '#9fc3d9', transparent: true, opacity: 0.28, roughness: 0.05, depthWrite: false }),
    balconySlab: mat({ color: '#ece8e0', roughness: 0.8 }),
    ceiling: mat({
      map: flow.limewashPlaster,
      normalMap: flow.limewashPlasterNormal,
      normalScale: new Vector2(0.18, 0.18),
      color: '#f9f7f2',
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
      normalMap: flow.oakHerringboneNormal,
      normalScale: new Vector2(0.55, 0.55),
      roughness: 0.46,
      envMapIntensity: 1.05,
    }),
    marble: mat({
      map: flow.calacattaMarble,
      normalMap: flow.calacattaMarbleNormal,
      normalScale: new Vector2(0.22, 0.22),
      roughness: 0.2,
      metalness: 0.04,
      envMapIntensity: 1.25,
    }),
    ceramic: mat({
      map: flow.travertineTile,
      normalMap: flow.travertineTileNormal,
      normalScale: new Vector2(0.52, 0.52),
      roughnessMap: flow.travertineTileRough,
      color: '#eee9e0',
      roughness: 0.52,
    }),
    deck: mat({
      map: flow.teakDeck,
      normalMap: flow.teakDeckNormal,
      normalScale: new Vector2(0.55, 0.55),
      roughnessMap: flow.teakDeckRough,
      roughness: 0.72,
    }),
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
  palette.wall.emissiveIntensity = isDaylight ? 0.14 : 0.02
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
  screenMats: MeshStandardMaterial[]
  clonedMaterials: MeshStandardMaterial[]
}

export function prepareInteriorKit(
  source: Object3D,
  heroSource: Object3D,
  flow: FlowInteriorTextures,
): PreparedInteriorKit {
  const assets = new Map<FurnitureKind, Object3D>()
  const lampMats: MeshStandardMaterial[] = []
  const ledMats: MeshStandardMaterial[] = []
  const mirrorGlowMats: MeshStandardMaterial[] = []
  const flameMats: MeshStandardMaterial[] = []
  const screenMats: MeshStandardMaterial[] = []
  const clonedMaterials: MeshStandardMaterial[] = []
  const matCache = new Map<MeshStandardMaterial, MeshStandardMaterial>()

  const getKitMaterial = (orig: MeshStandardMaterial): MeshStandardMaterial => {
    const cached = matCache.get(orig)
    if (cached) return cached
    const m = orig.clone()
    const n = m.name

    if (n.startsWith('MatInt_Marble')) {
      m.map = flow.calacattaMarble
      m.normalMap = flow.calacattaMarbleNormal
      m.normalScale = new Vector2(0.22, 0.22)
      m.roughness = 0.2
      m.envMapIntensity = 1.25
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
      m.normalMap = flow.walnutGrainNormal
      m.normalScale = new Vector2(0.42, 0.42)
      m.needsUpdate = true
    } else if (n.startsWith('MatInt_ArtLiving')) {
      m.map = flow.artLiving
      m.roughness = 0.68
      m.needsUpdate = true
    } else if (n.startsWith('MatInt_ArtBedroom')) {
      m.map = flow.artBedroom
      m.roughness = 0.68
      m.needsUpdate = true
    } else if (n.startsWith('MatInt_TvScreen')) {
      m.map = flow.tvAmbient
      m.emissive = new Color('#ffffff')
      m.emissiveMap = flow.tvAmbient
      m.emissiveIntensity = 0.26
      m.roughness = 0.14
      m.metalness = 0.06
      m.needsUpdate = true
      screenMats.push(m)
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
          mat instanceof MeshStandardMaterial ? getKitMaterial(mat) : mat,
        )
        node.material = mapped
        const names: string[] = mapped.map((m) => (m instanceof MeshStandardMaterial ? m.name : ''))
        node.castShadow = names.some((n) => !NO_CAST_MATS.has(n))
        node.receiveShadow = !names.every((n) => n.startsWith('MatInt_Glass') || n.startsWith('MatInt_SheerCurtain'))
      } else if (node.material instanceof MeshStandardMaterial) {
        const mat = getKitMaterial(node.material)
        node.material = mat
        node.castShadow = !NO_CAST_MATS.has(mat.name)
        node.receiveShadow = !mat.name.startsWith('MatInt_Glass') && !mat.name.startsWith('MatInt_SheerCurtain')
      }
    })
    assets.set(kind, clone)
  }

  // Khronos & Poly Haven CC0 stüdyo taranmış hero mobilyaları (mevcut prototiplerin üzerine biner)
  const getHeroMaterial = (orig: MeshStandardMaterial): MeshStandardMaterial => {
    const cached = matCache.get(orig)
    if (cached) return cached
    const m = orig.clone()
    const n = m.name
    m.envMapIntensity = 1.22

    if (n.includes('leaves')) {
      m.side = DoubleSide
      m.alphaTest = 0.35
    } else if (n.includes('GlassAlpha')) {
      m.depthWrite = false
      m.side = DoubleSide
    } else if (n.includes('ceiling_globe') || n.includes('ceiling_lamp_01_glass')) {
      m.emissive = new Color('#ffd086')
      m.emissiveIntensity = 0.32
      lampMats.push(m)
    }

    matCache.set(orig, m)
    clonedMaterials.push(m)
    return m
  }

  for (const child of heroSource.children) {
    const kind = HERO_NODE_TO_KIND[child.name]
    if (!kind) continue
    const clone = child.clone(true)
    clone.position.set(0, 0, 0)
    clone.rotation.set(0, 0, 0)
    clone.scale.set(1, 1, 1)

    const isDelicateDecor = kind === 'flower_vase' || kind === 'ceramic_vase' || kind === 'pendant_lamp'
    clone.traverse((node) => {
      if (!(node instanceof Mesh)) return
      if (Array.isArray(node.material)) {
        node.material = node.material.map((mat) =>
          mat instanceof MeshStandardMaterial ? getHeroMaterial(mat) : mat,
        )
      } else if (node.material instanceof MeshStandardMaterial) {
        node.material = getHeroMaterial(node.material)
      }
      node.castShadow = !isDelicateDecor
      node.receiveShadow = kind !== 'pendant_lamp'
    })
    assets.set(kind, clone)
  }

  return { assets, lampMats, ledMats, mirrorGlowMats, flameMats, screenMats, clonedMaterials }
}

export function syncKitEmissives(kit: PreparedInteriorKit, lampIntensity: number, elapsedSec: number): void {
  for (const m of kit.lampMats) m.emissiveIntensity = 0.3 + lampIntensity * 2.8
  for (const m of kit.ledMats) m.emissiveIntensity = 0.55 + lampIntensity * 2.6
  for (const m of kit.mirrorGlowMats) m.emissiveIntensity = 0.45 + lampIntensity * 2.1
  for (const m of kit.screenMats) m.emissiveIntensity = 0.24 + lampIntensity * 0.42
  // Bio-etanol şömine ve yemek masası mumlarında hafif doğal alev titremesi
  const flicker = Math.sin(elapsedSec * 6.8) * 0.35 + Math.sin(elapsedSec * 12.7) * 0.2
  for (const m of kit.flameMats) m.emissiveIntensity = 1.9 + lampIntensity * 3.6 + flicker
}
