import {
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Mesh,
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
])

/** Paylaşımlı birim geometriler (duvar, döşeme, süpürgelik, spot ve zemin halkaları). */
export const SHARED_INTERIOR_GEOM = {
  box: new BoxGeometry(1, 1, 1),
  cyl: new CylinderGeometry(1, 1, 1, 12),
  ring: new RingGeometry(0.18, 0.26, 24),
  horizon: new CircleGeometry(320, 36),
} as const

export interface FlowInteriorTextures {
  oakHerringbone: Texture
  calacattaMarble: Texture
  boucleRug: Texture
  artLiving: Texture
  artBedroom: Texture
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
 * Google Flow (Nano Banana 2.1) ile üretilen fotogerçekçi iç mekân dokuları & galeri tabloları.
 * Tarayıcı önbelleğinden tüm 1+1 / 2+1 / 3+1 dairelerde tek seferde paylaşılır (~260 KB).
 */
export function loadFlowInteriorTextures(): FlowInteriorTextures {
  const loader = new TextureLoader()
  const oakHerringbone = loadFlowTexture(loader, '/textures/interior/oak-herringbone.jpg', [3.2, 3.2], true)
  const calacattaMarble = loadFlowTexture(loader, '/textures/interior/calacatta-marble.jpg', [2.2, 2.2], false)
  const boucleRug = loadFlowTexture(loader, '/textures/interior/boucle-rug.jpg', [2.4, 2.0], false)
  const artLiving = loadFlowTexture(loader, '/textures/interior/living-art.jpg', null, false)
  const artBedroom = loadFlowTexture(loader, '/textures/interior/bedroom-art.jpg', null, false)

  const all = [oakHerringbone, calacattaMarble, boucleRug, artLiving, artBedroom]
  return {
    oakHerringbone,
    calacattaMarble,
    boucleRug,
    artLiving,
    artBedroom,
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
  coveLed: MeshStandardMaterial
  horizon: MeshStandardMaterial
  oak: MeshStandardMaterial
  marble: MeshStandardMaterial
  ceramic: MeshStandardMaterial
  deck: MeshStandardMaterial
  ceilingSpot: MeshStandardMaterial
  dispose: () => void
}

const DAY_HORIZON = new Color('#cfc9bd')
const NIGHT_HORIZON = new Color('#1b2333')

export function createInteriorPalette(
  procedural: InteriorTextureSet,
  flow: FlowInteriorTextures,
): InteriorMaterialPalette {
  const mat = (params: ConstructorParameters<typeof MeshStandardMaterial>[0]) => new MeshStandardMaterial(params)

  const palette = {
    podium: mat({ color: '#d8d3c9', roughness: 0.85 }),
    wall: mat({ color: '#f5f2ec', roughness: 0.86 }),
    baseboard: mat({ color: '#ece8e0', roughness: 0.58 }),
    frame: mat({ color: '#1c2026', roughness: 0.34, metalness: 0.74 }),
    doorFrame: mat({ color: '#6b492d', roughness: 0.56 }),
    wallCap: mat({ color: '#252930', roughness: 0.7 }),
    windowGlass: mat({ color: '#8cb4cc', transparent: true, opacity: 0.16, roughness: 0.04, depthWrite: false }),
    balconyGlass: mat({ color: '#9fc3d9', transparent: true, opacity: 0.3, roughness: 0.06, depthWrite: false }),
    balconySlab: mat({ color: '#ece8e0', roughness: 0.8 }),
    ceiling: mat({ color: '#f7f5f0', roughness: 0.92, emissive: '#f5f0e7', emissiveIntensity: 0.16 }),
    coveLed: mat({ color: '#fff4dc', emissive: '#ffc778', emissiveIntensity: 0.35 }),
    horizon: mat({ color: '#cfc9bd', roughness: 0.96 }),

    oak: mat({
      map: flow.oakHerringbone,
      bumpMap: procedural.oakBump,
      bumpScale: 0.018,
      roughness: 0.52,
    }),
    marble: mat({
      map: flow.calacattaMarble,
      roughness: 0.24,
      metalness: 0.04,
    }),
    ceramic: mat({ map: procedural.ceramicMap, roughness: 0.48 }),
    deck: mat({ map: procedural.deckMap, roughness: 0.7 }),
    ceilingSpot: mat({ color: '#fff5df', emissive: '#ffca78', emissiveIntensity: 0.45 }),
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
): void {
  palette.ceilingSpot.emissiveIntensity = 0.42 + lampIntensity * 3.0
  palette.coveLed.emissiveIntensity = 0.22 + lampIntensity * 2.2
  palette.ceiling.emissiveIntensity = isDaylight ? 0.16 : 0.02
  palette.horizon.color.copy(isDaylight ? DAY_HORIZON : NIGHT_HORIZON)
}

export interface PreparedInteriorKit {
  assets: Map<FurnitureKind, Object3D>
  lampMats: MeshStandardMaterial[]
  ledMats: MeshStandardMaterial[]
  mirrorGlowMats: MeshStandardMaterial[]
  clonedMaterials: MeshStandardMaterial[]
}

export function prepareInteriorKit(source: Object3D, flow: FlowInteriorTextures): PreparedInteriorKit {
  const assets = new Map<FurnitureKind, Object3D>()
  const lampMats: MeshStandardMaterial[] = []
  const ledMats: MeshStandardMaterial[] = []
  const mirrorGlowMats: MeshStandardMaterial[] = []
  const clonedMaterials: MeshStandardMaterial[] = []
  const matCache = new Map<MeshStandardMaterial, MeshStandardMaterial>()

  const getMaterial = (orig: MeshStandardMaterial): MeshStandardMaterial => {
    const cached = matCache.get(orig)
    if (cached) return cached
    const m = orig.clone()
    const n = m.name

    if (n.startsWith('MatInt_Marble')) {
      m.map = flow.calacattaMarble
      m.roughness = 0.22
      m.needsUpdate = true
    } else if (n.startsWith('MatInt_Rug')) {
      m.map = flow.boucleRug
      m.roughness = 0.95
      m.needsUpdate = true
    } else if (n.startsWith('MatInt_ArtLiving')) {
      m.map = flow.artLiving
      m.roughness = 0.72
      m.needsUpdate = true
    } else if (n.startsWith('MatInt_ArtBedroom')) {
      m.map = flow.artBedroom
      m.roughness = 0.72
      m.needsUpdate = true
    } else if (n.startsWith('MatInt_Glass')) {
      m.transparent = true
      m.opacity = 0.26
      m.depthWrite = false
      m.side = DoubleSide
    } else if (n.startsWith('MatInt_SheerCurtain')) {
      m.transparent = true
      m.opacity = 0.74
      m.depthWrite = false
      m.side = DoubleSide
    } else if (n.startsWith('MatInt_LampGlow')) {
      lampMats.push(m)
    } else if (n.startsWith('MatInt_LedWarm')) {
      ledMats.push(m)
    } else if (n.startsWith('MatInt_MirrorGlow')) {
      mirrorGlowMats.push(m)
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

  return { assets, lampMats, ledMats, mirrorGlowMats, clonedMaterials }
}

export function syncKitEmissives(kit: PreparedInteriorKit, lampIntensity: number): void {
  for (const m of kit.lampMats) m.emissiveIntensity = 0.28 + lampIntensity * 2.9
  for (const m of kit.ledMats) m.emissiveIntensity = 0.52 + lampIntensity * 2.5
  for (const m of kit.mirrorGlowMats) m.emissiveIntensity = 0.42 + lampIntensity * 2.0
}
