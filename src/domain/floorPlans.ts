import type { Facing, RoomLayout } from './types'

/**
 * Daire içi mimari kat planı veri modeli (React/Three.js'ten bağımsız).
 * Tek kaynak olarak hem 3D iç mekân üretimini, hem 2D SVG kat planı haritasını,
 * hem de oda odaklı kamera / yürüme sınırlarını besler.
 *
 * Yerel koordinatlar (metre):
 *   Merkez (0, 0) = daire taban merkezi
 *   +Z = ana cephe (panoramik pencere / balkon tarafı)
 *   -Z = giriş kapısı (bina koridoru tarafı)
 *   +X = sağ, -X = sol
 */

export type FloorMaterialType = 'oak' | 'marble' | 'ceramic' | 'deck'

export interface RoomSpec {
  id: string
  name: string
  area: number
  /** Oda dikdörtgen sınırları (merkez x, z ve genişlik w, derinlik d — metre). */
  x: number
  z: number
  w: number
  d: number
  floor: FloorMaterialType
  /** 1. şahıs modunda bu odaya ışınlanıldığında göz konumu (x, z) ve bakış hedefi (tx, tz). */
  viewFrom: [number, number]
  viewLook: [number, number]
}

export interface WallOpening {
  /** Duvar başlangıcından orta noktasına oran (0..1). */
  offset: number
  width: number
  bottom: number
  height: number
  kind: 'window' | 'door' | 'balcony_door'
}

export interface WallSpec {
  x1: number
  z1: number
  x2: number
  z2: number
  thickness: number
  kind: 'exterior' | 'interior'
  openings?: WallOpening[]
}

export type FurnitureKind =
  | 'l_sofa'
  | 'sofa'
  | 'coffee_table'
  | 'rug'
  | 'tv_unit'
  | 'dining_set'
  | 'kitchen_counter'
  | 'kitchen_island'
  | 'double_bed'
  | 'single_bed'
  | 'wardrobe'
  | 'desk_set'
  | 'vanity'
  | 'shower'
  | 'floor_lamp'
  | 'plant'
  | 'balcony_lounge'
  | 'curtain'
  | 'accent_chair'
  | 'bookshelf'
  | 'door_leaf'
  | 'wall_sconce'
  | 'art_living'
  | 'art_bedroom'
  | 'pendant_lamp'
  | 'sheen_chair'
  | 'study_chair'
  | 'flower_vase'
  | 'ceramic_vase'

export interface FurnitureSpec {
  id: string
  kind: FurnitureKind
  x: number
  z: number
  /** Opsiyonel yerden yükseklik (metre, örn. duvar tablosu için 1.56). */
  y?: number
  /** Y ekseni etrafında dönüş (radyan). */
  rotY: number
  scale?: number
}

export interface FloorPlanSpec {
  layout: RoomLayout
  width: number
  depth: number
  ceilingHeight: number
  balconyDepth: number
  defaultRoomId: string
  rooms: RoomSpec[]
  walls: WallSpec[]
  furniture: FurnitureSpec[]
}

const CEILING_H = 2.85

const PLAN_1_PLUS_1: FloorPlanSpec = {
  layout: '1+1',
  width: 9.0,
  depth: 8.0,
  ceilingHeight: CEILING_H,
  balconyDepth: 1.5,
  defaultRoomId: 'salon',
  rooms: [
    {
      id: 'salon',
      name: 'Salon & Mutfak',
      area: 31,
      x: -1.75,
      z: 0.4,
      w: 5.5,
      d: 7.2,
      floor: 'oak',
      viewFrom: [-3.2, -1.6],
      viewLook: [-1.0, 2.6],
    },
    {
      id: 'yatak',
      name: 'Yatak Odası',
      area: 15,
      x: 2.75,
      z: 1.4,
      w: 3.5,
      d: 5.2,
      floor: 'oak',
      viewFrom: [1.6, -0.3],
      viewLook: [3.1, 2.6],
    },
    {
      id: 'banyo',
      name: 'Banyo',
      area: 6,
      x: 2.75,
      z: -2.6,
      w: 3.5,
      d: 2.8,
      floor: 'ceramic',
      viewFrom: [1.55, -2.5],
      viewLook: [3.5, -2.6],
    },
    {
      id: 'hol',
      name: 'Antre',
      area: 5,
      x: -1.75,
      z: -3.6,
      w: 5.5,
      d: 0.8,
      floor: 'marble',
      viewFrom: [-0.2, -3.55],
      viewLook: [-1.8, 1.5],
    },
  ],
  walls: [
    // Dış duvarlar
    {
      x1: -4.5,
      z1: 4.0,
      x2: 4.5,
      z2: 4.0,
      thickness: 0.24,
      kind: 'exterior',
      openings: [
        { offset: 0.30, width: 3.8, bottom: 0.15, height: 2.35, kind: 'balcony_door' },
        { offset: 0.80, width: 2.3, bottom: 0.65, height: 1.85, kind: 'window' },
      ],
    },
    { x1: -4.5, z1: -4.0, x2: 4.5, z2: -4.0, thickness: 0.24, kind: 'exterior', openings: [{ offset: 0.45, width: 1.05, bottom: 0, height: 2.2, kind: 'door' }] },
    {
      x1: -4.5,
      z1: -4.0,
      x2: -4.5,
      z2: 4.0,
      thickness: 0.24,
      kind: 'exterior',
      openings: [{ offset: 0.72, width: 2.2, bottom: 0.65, height: 1.85, kind: 'window' }],
    },
    { x1: 4.5, z1: -4.0, x2: 4.5, z2: 4.0, thickness: 0.24, kind: 'exterior' },
    // İç bölme duvarları
    {
      x1: 1.0,
      z1: -4.0,
      x2: 1.0,
      z2: 4.0,
      thickness: 0.14,
      kind: 'interior',
      openings: [
        { offset: 0.18, width: 0.9, bottom: 0, height: 2.15, kind: 'door' },
        { offset: 0.44, width: 0.95, bottom: 0, height: 2.15, kind: 'door' },
      ],
    },
    { x1: 1.0, z1: -1.2, x2: 4.5, z2: -1.2, thickness: 0.14, kind: 'interior' },
  ],
  furniture: [
    { id: 'rug1', kind: 'rug', x: -1.8, z: 1.6, rotY: 0 },
    { id: 'sofa1', kind: 'l_sofa', x: -2.4, z: 1.4, rotY: Math.PI / 2 },
    { id: 'ct1', kind: 'coffee_table', x: -1.4, z: 1.6, rotY: 0 },
    { id: 'tv1', kind: 'tv_unit', x: 0.52, z: 1.7, rotY: -Math.PI / 2 },
    { id: 'lamp1', kind: 'floor_lamp', x: -3.7, z: 3.1, rotY: 0 },
    { id: 'plant1', kind: 'plant', x: 0.4, z: 3.3, rotY: 0 },
    { id: 'kit1', kind: 'kitchen_counter', x: -2.6, z: -2.55, rotY: 0 },
    { id: 'din1', kind: 'dining_set', x: -1.8, z: -0.75, rotY: 0, scale: 0.88 },
    { id: 'bed1', kind: 'double_bed', x: 3.05, z: 1.5, rotY: -Math.PI / 2 },
    { id: 'ward1', kind: 'wardrobe', x: 2.75, z: -0.78, rotY: 0 },
    { id: 'van1', kind: 'vanity', x: 2.55, z: -3.58, rotY: 0 },
    { id: 'shw1', kind: 'shower', x: 3.78, z: -1.86, rotY: -Math.PI / 2 },
    { id: 'dr1b', kind: 'door_leaf', x: 1.07, z: -2.14, rotY: -0.25 },
    { id: 'cur1', kind: 'curtain', x: -1.8, z: 3.76, rotY: 0, scale: 0.92 },
    { id: 'bk1', kind: 'bookshelf', x: -4.2, z: -0.75, rotY: Math.PI / 2, scale: 0.85 },
    { id: 'dr1', kind: 'door_leaf', x: 1.0, z: -0.96, rotY: -0.85 },
    { id: 'art1a', kind: 'art_living', x: -4.34, y: 1.56, z: -0.75, rotY: Math.PI / 2, scale: 0.84 },
    { id: 'sc1a', kind: 'wall_sconce', x: -4.36, y: 1.58, z: -1.78, rotY: Math.PI / 2 },
    { id: 'art1b', kind: 'art_bedroom', x: 4.34, y: 1.72, z: 1.5, rotY: -Math.PI / 2, scale: 0.78 },
    // Stüdyo CC0 / Khronos Hero mobilya ve dekoratif parçalar
    { id: 'fv1a', kind: 'flower_vase', x: -1.35, y: 0.406, z: 1.6, rotY: 0.4, scale: 0.9 },
    { id: 'cv1a', kind: 'ceramic_vase', x: -3.28, y: 0.923, z: -2.65, rotY: 0.2, scale: 0.84 },
    { id: 'sh1a', kind: 'sheen_chair', x: 1.78, z: 3.18, rotY: 2.45, scale: 0.84 },
    { id: 'pend1a', kind: 'pendant_lamp', x: -2.6, y: CEILING_H, z: -2.55, rotY: 0, scale: 0.76 },
  ],
}

const PLAN_2_PLUS_1: FloorPlanSpec = {
  layout: '2+1',
  width: 10.8,
  depth: 8.6,
  ceilingHeight: CEILING_H,
  balconyDepth: 1.7,
  defaultRoomId: 'salon',
  rooms: [
    {
      id: 'salon',
      name: 'Salon',
      area: 32,
      x: -2.4,
      z: 1.35,
      w: 6.0,
      d: 5.9,
      floor: 'oak',
      viewFrom: [-4.1, -0.6],
      viewLook: [-1.4, 3.2],
    },
    {
      id: 'mutfak',
      name: 'Mutfak',
      area: 13,
      x: -3.1,
      z: -2.95,
      w: 4.6,
      d: 2.7,
      floor: 'marble',
      viewFrom: [-1.5, -2.85],
      viewLook: [-4.4, -3.0],
    },
    {
      id: 'ebeveyn',
      name: 'Ebeveyn Odası',
      area: 18,
      x: 3.0,
      z: 1.9,
      w: 4.8,
      d: 4.8,
      floor: 'oak',
      viewFrom: [1.4, 0.4],
      viewLook: [3.6, 2.7],
    },
    {
      id: 'cocuk',
      name: 'Çalışma / 2. Oda',
      area: 15,
      x: 3.0,
      z: -2.4,
      w: 4.8,
      d: 3.8,
      floor: 'oak',
      viewFrom: [1.6, -1.6],
      viewLook: [4.2, -3.0],
    },
    {
      id: 'banyo',
      name: 'Banyo',
      area: 5,
      x: -0.1,
      z: -2.95,
      w: 1.4,
      d: 2.7,
      floor: 'ceramic',
      viewFrom: [-0.1, -1.95],
      viewLook: [-0.05, -3.75],
    },
    {
      id: 'balkon',
      name: 'Geniş Balkon',
      area: 10,
      x: -2.2,
      z: 5.15,
      w: 6.2,
      d: 1.7,
      floor: 'deck',
      viewFrom: [-4.2, 5.1],
      viewLook: [0.8, 5.1],
    },
  ],
  walls: [
    // Dış duvarlar
    {
      x1: -5.4,
      z1: 4.3,
      x2: 5.4,
      z2: 4.3,
      thickness: 0.24,
      kind: 'exterior',
      openings: [
        { offset: 0.28, width: 4.2, bottom: 0.05, height: 2.45, kind: 'balcony_door' },
        { offset: 0.78, width: 2.6, bottom: 0.65, height: 1.85, kind: 'window' },
      ],
    },
    {
      x1: -5.4,
      z1: -4.3,
      x2: 5.4,
      z2: -4.3,
      thickness: 0.24,
      kind: 'exterior',
      openings: [{ offset: 0.50, width: 1.1, bottom: 0, height: 2.2, kind: 'door' }],
    },
    {
      x1: -5.4,
      z1: -4.3,
      x2: -5.4,
      z2: 4.3,
      thickness: 0.24,
      kind: 'exterior',
      openings: [
        { offset: 0.72, width: 2.4, bottom: 0.65, height: 1.85, kind: 'window' },
        { offset: 0.18, width: 1.6, bottom: 0.95, height: 1.45, kind: 'window' },
      ],
    },
    {
      x1: 5.4,
      z1: -4.3,
      x2: 5.4,
      z2: 4.3,
      thickness: 0.24,
      kind: 'exterior',
      openings: [{ offset: 0.24, width: 1.9, bottom: 0.65, height: 1.85, kind: 'window' }],
    },
    // İç bölme duvarları (odalarla birebir hizalı, sıfır çakışma)
    {
      x1: 0.6,
      z1: -4.3,
      x2: 0.6,
      z2: 4.3,
      thickness: 0.14,
      kind: 'interior',
      openings: [
        { offset: 0.34, width: 0.9, bottom: 0, height: 2.15, kind: 'door' },
        { offset: 0.57, width: 0.95, bottom: 0, height: 2.15, kind: 'door' },
      ],
    },
    {
      x1: -5.4,
      z1: -1.6,
      x2: 0.6,
      z2: -1.6,
      thickness: 0.14,
      kind: 'interior',
      openings: [
        { offset: 0.62, width: 1.25, bottom: 0, height: 2.25, kind: 'door' },
        { offset: 0.883, width: 0.82, bottom: 0, height: 2.15, kind: 'door' },
      ],
    },
    { x1: 0.6, z1: -0.5, x2: 5.4, z2: -0.5, thickness: 0.14, kind: 'interior' },
    { x1: -0.8, z1: -4.3, x2: -0.8, z2: -1.6, thickness: 0.14, kind: 'interior' },
  ],
  furniture: [
    { id: 'rug2', kind: 'rug', x: -2.6, z: 1.85, rotY: 0 },
    { id: 'sofa2', kind: 'l_sofa', x: -3.2, z: 1.65, rotY: Math.PI / 2 },
    { id: 'ct2', kind: 'coffee_table', x: -2.1, z: 1.85, rotY: 0 },
    { id: 'tv2', kind: 'tv_unit', x: 0.12, z: 2.0, rotY: -Math.PI / 2 },
    { id: 'din2', kind: 'dining_set', x: -2.4, z: -0.55, rotY: 0 },
    { id: 'lamp2', kind: 'floor_lamp', x: -4.75, z: 3.45, rotY: 0 },
    { id: 'plant2', kind: 'plant', x: -0.05, z: 3.65, rotY: 0 },
    { id: 'kit2', kind: 'kitchen_counter', x: -3.2, z: -3.82, rotY: 0 },
    { id: 'isl2', kind: 'kitchen_island', x: -3.2, z: -2.4, rotY: 0, scale: 0.85 },
    { id: 'bed2', kind: 'double_bed', x: 3.6, z: 2.1, rotY: -Math.PI / 2 },
    { id: 'ward2', kind: 'wardrobe', x: 3.0, z: -0.08, rotY: 0 },
    { id: 'bed2b', kind: 'single_bed', x: 3.9, z: -3.25, rotY: -Math.PI / 2 },
    { id: 'desk2', kind: 'desk_set', x: 2.8, z: -1.15, rotY: Math.PI },
    { id: 'van2', kind: 'vanity', x: 0.31, z: -2.55, rotY: -Math.PI / 2, scale: 0.78 },
    { id: 'shw2', kind: 'shower', x: -0.16, z: -3.60, rotY: Math.PI / 2, scale: 0.94 },
    { id: 'dr2b', kind: 'door_leaf', x: -0.46, z: -1.67, rotY: 1.66 },
    { id: 'bal2', kind: 'balcony_lounge', x: -2.2, z: 5.15, rotY: 0 },
    { id: 'cur2a', kind: 'curtain', x: -2.38, z: 4.06, rotY: 0, scale: 1.02 },
    { id: 'cur2b', kind: 'curtain', x: 3.05, z: 4.06, rotY: 0, scale: 0.68 },
    { id: 'ch2', kind: 'accent_chair', x: -1.15, z: 3.15, rotY: -2.35 },
    { id: 'bk2', kind: 'bookshelf', x: -5.1, z: -0.45, rotY: Math.PI / 2, scale: 0.92 },
    { id: 'dr2', kind: 'door_leaf', x: 0.6, z: 0.08, rotY: -0.78 },
    { id: 'art2a', kind: 'art_living', x: -5.24, y: 1.56, z: -0.5, rotY: Math.PI / 2, scale: 0.88 },
    { id: 'sc2a', kind: 'wall_sconce', x: -5.26, y: 1.58, z: 0.58, rotY: Math.PI / 2 },
    { id: 'art2b', kind: 'art_bedroom', x: 5.24, y: 1.72, z: 2.1, rotY: -Math.PI / 2, scale: 0.8 },
    // Stüdyo CC0 / Khronos Hero mobilya ve dekoratif parçalar
    { id: 'fv2a', kind: 'flower_vase', x: -2.06, y: 0.406, z: 1.85, rotY: 0.32, scale: 0.92 },
    { id: 'cv2a', kind: 'ceramic_vase', x: -3.68, y: 0.799, z: -2.4, rotY: 0.25, scale: 0.88 },
    { id: 'sh2a', kind: 'sheen_chair', x: 1.58, z: 3.45, rotY: 2.48, scale: 0.88 },
    { id: 'st2a', kind: 'study_chair', x: 1.65, z: -3.25, rotY: 0.85, scale: 0.86 },
    { id: 'pend2a', kind: 'pendant_lamp', x: -3.65, y: CEILING_H, z: -2.4, rotY: 0, scale: 0.78 },
    { id: 'pend2b', kind: 'pendant_lamp', x: -2.75, y: CEILING_H, z: -2.4, rotY: 0, scale: 0.78 },
  ],
}

const PLAN_3_PLUS_1: FloorPlanSpec = {
  layout: '3+1',
  width: 12.4,
  depth: 9.4,
  ceilingHeight: CEILING_H,
  balconyDepth: 1.8,
  defaultRoomId: 'salon',
  rooms: [
    {
      id: 'salon',
      name: 'Geniş Salon',
      area: 38,
      x: -2.9,
      z: 1.6,
      w: 6.6,
      d: 6.2,
      floor: 'oak',
      viewFrom: [-4.9, -0.4],
      viewLook: [-1.5, 3.6],
    },
    {
      id: 'mutfak',
      name: 'Mutfak & Yemek',
      area: 16,
      x: -3.8,
      z: -3.1,
      w: 4.8,
      d: 3.2,
      floor: 'marble',
      viewFrom: [-2.0, -2.9],
      viewLook: [-5.1, -3.2],
    },
    {
      id: 'ebeveyn',
      name: 'Ebeveyn Süiti',
      area: 22,
      x: 3.3,
      z: 2.2,
      w: 5.8,
      d: 5.0,
      floor: 'oak',
      viewFrom: [1.3, 0.7],
      viewLook: [4.2, 3.0],
    },
    {
      id: 'oda2',
      name: '2. Yatak Odası',
      area: 15,
      x: 4.5,
      z: -2.5,
      w: 3.4,
      d: 4.4,
      floor: 'oak',
      viewFrom: [3.4, -1.2],
      viewLook: [5.2, -3.5],
    },
    {
      id: 'oda3',
      name: 'Çalışma / 3. Oda',
      area: 11,
      x: 1.6,
      z: -2.5,
      w: 2.4,
      d: 4.4,
      floor: 'oak',
      viewFrom: [1.6, -1.2],
      viewLook: [1.6, -4.0],
    },
    {
      id: 'banyo',
      name: 'Ana Banyo',
      area: 6,
      x: -0.5,
      z: -3.1,
      w: 1.8,
      d: 3.2,
      floor: 'ceramic',
      viewFrom: [-0.5, -1.85],
      viewLook: [-0.5, -3.9],
    },
    {
      id: 'balkon',
      name: 'Panoramik Balkon',
      area: 12,
      x: -2.6,
      z: 5.6,
      w: 7.0,
      d: 1.8,
      floor: 'deck',
      viewFrom: [-5.0, 5.55],
      viewLook: [1.2, 5.55],
    },
  ],
  walls: [
    // Dış duvarlar
    {
      x1: -6.2,
      z1: 4.7,
      x2: 6.2,
      z2: 4.7,
      thickness: 0.24,
      kind: 'exterior',
      openings: [
        { offset: 0.28, width: 4.8, bottom: 0.05, height: 2.45, kind: 'balcony_door' },
        { offset: 0.78, width: 3.0, bottom: 0.65, height: 1.85, kind: 'window' },
      ],
    },
    {
      x1: -6.2,
      z1: -4.7,
      x2: 6.2,
      z2: -4.7,
      thickness: 0.24,
      kind: 'exterior',
      openings: [{ offset: 0.45, width: 1.15, bottom: 0, height: 2.2, kind: 'door' }],
    },
    {
      x1: -6.2,
      z1: -4.7,
      x2: -6.2,
      z2: 4.7,
      thickness: 0.24,
      kind: 'exterior',
      openings: [
        { offset: 0.72, width: 2.8, bottom: 0.65, height: 1.85, kind: 'window' },
        { offset: 0.18, width: 1.8, bottom: 0.95, height: 1.45, kind: 'window' },
      ],
    },
    {
      x1: 6.2,
      z1: -4.7,
      x2: 6.2,
      z2: 4.7,
      thickness: 0.24,
      kind: 'exterior',
      openings: [
        { offset: 0.74, width: 2.2, bottom: 0.65, height: 1.85, kind: 'window' },
        { offset: 0.24, width: 2.0, bottom: 0.65, height: 1.85, kind: 'window' },
      ],
    },
    // İç bölme duvarları (odalarla birebir hizalı, sıfır çakışma)
    {
      x1: 0.4,
      z1: -4.7,
      x2: 0.4,
      z2: 4.7,
      thickness: 0.14,
      kind: 'interior',
      openings: [
        { offset: 0.40, width: 0.95, bottom: 0, height: 2.15, kind: 'door' },
        { offset: 0.56, width: 1.0, bottom: 0, height: 2.15, kind: 'door' },
      ],
    },
    {
      x1: -6.2,
      z1: -1.5,
      x2: 0.4,
      z2: -1.5,
      thickness: 0.14,
      kind: 'interior',
      openings: [
        { offset: 0.55, width: 1.4, bottom: 0, height: 2.25, kind: 'door' },
        { offset: 0.864, width: 0.85, bottom: 0, height: 2.15, kind: 'door' },
      ],
    },
    { x1: 0.4, z1: -0.3, x2: 6.2, z2: -0.3, thickness: 0.14, kind: 'interior' },
    {
      x1: 2.8,
      z1: -4.7,
      x2: 2.8,
      z2: -0.3,
      thickness: 0.14,
      kind: 'interior',
      openings: [{ offset: 0.82, width: 0.92, bottom: 0, height: 2.15, kind: 'door' }],
    },
    { x1: -1.4, z1: -4.7, x2: -1.4, z2: -1.5, thickness: 0.14, kind: 'interior' },
  ],
  furniture: [
    { id: 'rug3', kind: 'rug', x: -3.2, z: 2.15, rotY: 0, scale: 1.15 },
    { id: 'sofa3', kind: 'l_sofa', x: -3.9, z: 1.9, rotY: Math.PI / 2, scale: 1.08 },
    { id: 'ct3', kind: 'coffee_table', x: -2.6, z: 2.1, rotY: 0, scale: 1.05 },
    { id: 'tv3', kind: 'tv_unit', x: -0.08, z: 2.2, rotY: -Math.PI / 2, scale: 1.08 },
    { id: 'din3', kind: 'dining_set', x: -2.9, z: -0.35, rotY: 0, scale: 1.06 },
    { id: 'lamp3', kind: 'floor_lamp', x: -5.45, z: 3.85, rotY: 0 },
    { id: 'plant3', kind: 'plant', x: -0.3, z: 4.05, rotY: 0 },
    { id: 'kit3', kind: 'kitchen_counter', x: -3.9, z: -4.2, rotY: 0, scale: 1.02 },
    { id: 'isl3', kind: 'kitchen_island', x: -3.9, z: -2.7, rotY: 0, scale: 0.95 },
    { id: 'bed3', kind: 'double_bed', x: 4.2, z: 2.5, rotY: -Math.PI / 2, scale: 1.06 },
    { id: 'ward3', kind: 'wardrobe', x: 3.4, z: 0.14, rotY: 0, scale: 1.15 },
    { id: 'lamp3b', kind: 'floor_lamp', x: 5.5, z: 3.9, rotY: 0 },
    { id: 'bed3b', kind: 'single_bed', x: 4.85, z: -3.4, rotY: -Math.PI / 2 },
    { id: 'ward3b', kind: 'wardrobe', x: 4.5, z: -0.75, rotY: 0, scale: 0.85 },
    { id: 'desk3', kind: 'desk_set', x: 1.6, z: -3.55, rotY: 0 },
    { id: 'van3', kind: 'vanity', x: 0.08, z: -2.55, rotY: -Math.PI / 2, scale: 0.88 },
    { id: 'shw3', kind: 'shower', x: -0.71, z: -3.96, rotY: Math.PI / 2, scale: 1.02 },
    { id: 'dr3c', kind: 'door_leaf', x: -0.88, z: -1.57, rotY: 1.68 },
    { id: 'bal3', kind: 'balcony_lounge', x: -2.6, z: 5.6, rotY: 0, scale: 1.1 },
    { id: 'cur3a', kind: 'curtain', x: -2.75, z: 4.46, rotY: 0, scale: 1.14 },
    { id: 'cur3b', kind: 'curtain', x: 3.48, z: 4.46, rotY: 0, scale: 0.76 },
    { id: 'ch3', kind: 'accent_chair', x: -1.15, z: 3.45, rotY: -2.42 },
    { id: 'bk3', kind: 'bookshelf', x: -5.88, z: -0.25, rotY: Math.PI / 2 },
    { id: 'dr3a', kind: 'door_leaf', x: 0.4, z: 0.08, rotY: -0.78 },
    { id: 'dr3b', kind: 'door_leaf', x: 0.4, z: -1.42, rotY: -2.35 },
    { id: 'art3a', kind: 'art_living', x: -3.55, y: 1.58, z: -1.36, rotY: 0, scale: 0.94 },
    { id: 'sc3a', kind: 'wall_sconce', x: -4.72, y: 1.6, z: -1.4, rotY: 0 },
    { id: 'sc3b', kind: 'wall_sconce', x: -2.38, y: 1.6, z: -1.4, rotY: 0 },
    { id: 'art3b', kind: 'art_bedroom', x: 0.56, y: 1.62, z: 2.55, rotY: Math.PI / 2, scale: 0.85 },
    { id: 'sc3c', kind: 'wall_sconce', x: 0.52, y: 1.62, z: 1.48, rotY: Math.PI / 2 },
    { id: 'sc3d', kind: 'wall_sconce', x: 0.52, y: 1.62, z: 3.62, rotY: Math.PI / 2 },
    // Stüdyo CC0 / Khronos Hero mobilya ve dekoratif parçalar
    { id: 'fv3a', kind: 'flower_vase', x: -2.55, y: 0.426, z: 2.08, rotY: 0.4, scale: 0.96 },
    { id: 'cv3a', kind: 'ceramic_vase', x: -4.45, y: 0.893, z: -2.72, rotY: 0.25, scale: 0.95 },
    { id: 'sh3a', kind: 'sheen_chair', x: 1.65, z: 3.85, rotY: 2.55, scale: 0.92 },
    { id: 'st3a', kind: 'study_chair', x: 3.58, z: -2.65, rotY: 0.95, scale: 0.9 },
    { id: 'plant3b', kind: 'plant', x: -5.45, z: 5.75, rotY: 0.8, scale: 0.78 },
    { id: 'pend3a', kind: 'pendant_lamp', x: -4.42, y: CEILING_H, z: -2.7, rotY: 0, scale: 0.82 },
    { id: 'pend3b', kind: 'pendant_lamp', x: -3.38, y: CEILING_H, z: -2.7, rotY: 0, scale: 0.82 },
  ],
}

export function getFloorPlanForLayout(layout: RoomLayout): FloorPlanSpec {
  if (layout === '1+1') return PLAN_1_PLUS_1
  if (layout === '2+1') return PLAN_2_PLUS_1
  return PLAN_3_PLUS_1
}

/**
 * Daire cephesine göre iç mekânın dünya Y dönüşü (radyan).
 * Lokal +Z (panoramik pencere) yönünü gerçek pusula cephesine çevirir:
 *   south (+Z) = 0,  east (+X) = +PI/2,  north (-Z) = PI,  west (-X) = -PI/2
 */
export function facingToRotationY(facing: Facing): number {
  if (facing === 'south') return 0
  if (facing === 'east') return Math.PI / 2
  if (facing === 'north') return Math.PI
  return -Math.PI / 2
}
