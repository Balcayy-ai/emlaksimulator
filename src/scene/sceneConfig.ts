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

/** Mimari maket uyumlu durum renkleri (ACES Filmic altında dengeli doygunluk). */
export const STATUS_COLOR: Record<UnitStatus, string> = {
  available: '#4c9973',
  reserved: '#d4a34a',
  sold: '#b0696c',
}

export const SCENE_COLORS = {
  background: '#ece8e0',
  ground: '#e2dfd7',
  sitePad: '#efece5',
  grass: '#bcc9ad',
  road: '#aba9a3',
  plinth: '#d6d2c9',
  slab: '#f7f5f0',
  core: '#d2cfc7',
  glass: '#3b5368',
  railing: '#9eb8c9',
  selected: '#2262e3',
  hoverTint: '#ffffff',
  originalPlaster: '#f0ebe0',
  layoutMatch: '#7a9ec9',
  filteredOut: '#cfcbc3',
  trunk: '#755c47',
  foliage: '#6e8c60',
} as const

export const CAMERA_OVERVIEW = {
  position: [74, 58, 88] as const,
  target: [0, 12, -3] as const,
}
