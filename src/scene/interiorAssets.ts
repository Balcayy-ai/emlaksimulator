import {
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
  MeshStandardMaterial,
  RingGeometry,
} from 'three'
import type { InteriorTextureSet } from './textures'

/** Paylaşımlı birim geometriler (400+ ayrı GPU buffer yerine yalnızca 5 paylaşımlı buffer). */
export const SHARED_INTERIOR_GEOM = {
  box: new BoxGeometry(1, 1, 1),
  cyl: new CylinderGeometry(1, 1, 1, 12),
  ico: new IcosahedronGeometry(1, 1),
  ring: new RingGeometry(0.18, 0.26, 24),
  horizon: new CircleGeometry(320, 36),
} as const

export interface InteriorMaterialPalette {
  podium: MeshStandardMaterial
  wall: MeshStandardMaterial
  frame: MeshStandardMaterial
  doorFrame: MeshStandardMaterial
  wallCap: MeshStandardMaterial
  windowGlass: MeshStandardMaterial
  balconyGlass: MeshStandardMaterial
  balconySlab: MeshStandardMaterial
  ceiling: MeshStandardMaterial
  horizon: MeshStandardMaterial
  oak: MeshStandardMaterial
  marble: MeshStandardMaterial
  ceramic: MeshStandardMaterial
  deck: MeshStandardMaterial
  rug: MeshStandardMaterial
  boucle: MeshStandardMaterial
  boucleAlt: MeshStandardMaterial
  terracotta: MeshStandardMaterial
  olive: MeshStandardMaterial
  walnut: MeshStandardMaterial
  woodMid: MeshStandardMaterial
  woodDark: MeshStandardMaterial
  stone: MeshStandardMaterial
  stoneDark: MeshStandardMaterial
  charcoal: MeshStandardMaterial
  anthracite: MeshStandardMaterial
  metalDark: MeshStandardMaterial
  metalChrome: MeshStandardMaterial
  linen: MeshStandardMaterial
  linenAccent: MeshStandardMaterial
  whiteFabric: MeshStandardMaterial
  wardrobeCream: MeshStandardMaterial
  mirror: MeshStandardMaterial
  foliageDark: MeshStandardMaterial
  foliageLight: MeshStandardMaterial
  ceramicPot: MeshStandardMaterial
  screenDark: MeshStandardMaterial
  lampShade: MeshStandardMaterial
  kitchenLed: MeshStandardMaterial
  mirrorGlow: MeshStandardMaterial
  ceilingSpot: MeshStandardMaterial
  dispose: () => void
}

const DAY_HORIZON = new Color('#cfc9bd')
const NIGHT_HORIZON = new Color('#1b2333')

export function createInteriorPalette(textures: InteriorTextureSet): InteriorMaterialPalette {
  const mat = (params: ConstructorParameters<typeof MeshStandardMaterial>[0]) => new MeshStandardMaterial(params)

  const palette = {
    podium: mat({ color: '#d8d3c9', roughness: 0.85 }),
    wall: mat({ color: '#f5f2ec', roughness: 0.86 }),
    frame: mat({ color: '#1c2026', roughness: 0.36, metalness: 0.72 }),
    doorFrame: mat({ color: '#7a5638', roughness: 0.6 }),
    wallCap: mat({ color: '#252930', roughness: 0.7 }),
    windowGlass: mat({ color: '#8cb4cc', transparent: true, opacity: 0.18, roughness: 0.04, depthWrite: false }),
    balconyGlass: mat({ color: '#9fc3d9', transparent: true, opacity: 0.32, roughness: 0.06, depthWrite: false }),
    balconySlab: mat({ color: '#ece8e0', roughness: 0.8 }),
    ceiling: mat({ color: '#f7f5f0', roughness: 0.92, emissive: '#f5f0e7', emissiveIntensity: 0.16 }),
    horizon: mat({ color: '#cfc9bd', roughness: 0.96 }),

    oak: mat({ map: textures.oakMap, bumpMap: textures.oakBump, bumpScale: 0.025, roughness: 0.56 }),
    marble: mat({ map: textures.marbleMap, roughness: 0.28, metalness: 0.04 }),
    ceramic: mat({ map: textures.ceramicMap, roughness: 0.48 }),
    deck: mat({ map: textures.deckMap, roughness: 0.72 }),
    rug: mat({ map: textures.rugMap, roughness: 0.96 }),

    boucle: mat({ color: '#e6dfd4', roughness: 0.9 }),
    boucleAlt: mat({ color: '#ddd4c6', roughness: 0.92 }),
    terracotta: mat({ color: '#b26b54', roughness: 0.88 }),
    olive: mat({ color: '#5c765c', roughness: 0.88 }),
    walnut: mat({ color: '#6e4b30', roughness: 0.62 }),
    woodMid: mat({ color: '#865d3b', roughness: 0.62 }),
    woodDark: mat({ color: '#563c26', roughness: 0.68 }),
    stone: mat({ color: '#f2eee6', roughness: 0.32 }),
    stoneDark: mat({ color: '#dcd5c9', roughness: 0.68 }),
    charcoal: mat({ color: '#2c3037', roughness: 0.56 }),
    anthracite: mat({ color: '#343840', roughness: 0.52 }),
    metalDark: mat({ color: '#21252c', roughness: 0.4, metalness: 0.65 }),
    metalChrome: mat({ color: '#a6adb6', roughness: 0.25, metalness: 0.8 }),
    linen: mat({ color: '#f6f3ee', roughness: 0.92 }),
    linenAccent: mat({ color: '#9e876e', roughness: 0.9 }),
    whiteFabric: mat({ color: '#ffffff', roughness: 0.9 }),
    wardrobeCream: mat({ color: '#eae4da', roughness: 0.64 }),
    mirror: mat({ color: '#d4e1ec', roughness: 0.05, metalness: 0.85 }),
    foliageDark: mat({ color: '#497044', roughness: 0.86, flatShading: true }),
    foliageLight: mat({ color: '#588250', roughness: 0.86, flatShading: true }),
    ceramicPot: mat({ color: '#c9c0b2', roughness: 0.78 }),
    screenDark: mat({ color: '#14171c', roughness: 0.14, metalness: 0.55 }),

    lampShade: mat({ color: '#fff5e0', emissive: '#ffbf66', emissiveIntensity: 0.3 }),
    kitchenLed: mat({ color: '#fff1d2', emissive: '#ffbe66', emissiveIntensity: 0.6 }),
    mirrorGlow: mat({ color: '#fff4db', emissive: '#ffca7a', emissiveIntensity: 0.45 }),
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
  palette.lampShade.emissiveIntensity = 0.28 + lampIntensity * 2.8
  palette.kitchenLed.emissiveIntensity = 0.55 + lampIntensity * 2.3
  palette.mirrorGlow.emissiveIntensity = 0.42 + lampIntensity * 1.8
  palette.ceilingSpot.emissiveIntensity = 0.42 + lampIntensity * 3.0
  palette.ceiling.emissiveIntensity = isDaylight ? 0.16 : 0.02
  palette.horizon.color.copy(isDaylight ? DAY_HORIZON : NIGHT_HORIZON)
}
