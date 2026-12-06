import type { UnitStatus } from '../domain/types'

/**
 * Bina ölçüleri (metre). Blender üretim script'i de ileride bu değerleri kullanacak;
 * bu yüzden düz, serileştirilebilir bir nesne olarak tutuluyor.
 */
export const BUILDING_DIMENSIONS = {
  unitWidth: 9,
  unitDepth: 8,
  corridorDepth: 3,
  floorHeight: 3.1,
  slabThickness: 0.3,
  slabOverhang: 0.35,
  plinthHeight: 0.45,
  plinthOverhang: 1.1,
  balconyDepth: 1.6,
  balconyWidthRatio: 0.7,
  railingHeight: 1.1,
  windowWidthRatio: 0.72,
  windowHeightRatio: 0.62,
  coreRoofHeight: 2.8,
} as const

export const BLOCK_WIDTH = BUILDING_DIMENSIONS.unitWidth * 2
export const BLOCK_DEPTH = BUILDING_DIMENSIONS.unitDepth * 2 + BUILDING_DIMENSIONS.corridorDepth

export const STATUS_COLOR: Record<UnitStatus, string> = {
  available: '#57b884',
  reserved: '#e6b447',
  sold: '#cf686c',
}

export const SCENE_COLORS = {
  background: '#e5ebf2',
  ground: '#dce3da',
  sitePad: '#ebeae4',
  grass: '#b6cca2',
  road: '#a4aab1',
  plinth: '#d6d4cd',
  slab: '#f5f4f0',
  core: '#cfd3d8',
  glass: '#4c6d8a',
  railing: '#9bc4dc',
  selected: '#2f7cf6',
  hoverTint: '#ffffff',
  filteredOut: '#dfe3e8',
  trunk: '#7a5c45',
  foliage: '#6c985a',
} as const

export const CAMERA_OVERVIEW = {
  position: [74, 58, 88] as const,
  target: [0, 12, -3] as const,
}
