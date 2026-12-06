/**
 * Domain modeli — 3D'den ve veri kaynağından (örnek veri / Supabase) bağımsızdır.
 * Sahne, UI ve repository katmanları yalnızca bu tiplere bağımlıdır.
 */

export type UnitStatus = 'available' | 'reserved' | 'sold'

export type RoomLayout = '1+1' | '2+1' | '3+1' | '4+1'

export type Facing = 'north' | 'south' | 'east' | 'west'

/** Blok içindeki kat planı slotu. 0: ön-sol, 1: ön-sağ, 2: arka-sağ, 3: arka-sol (saat yönü). */
export type UnitSlot = 0 | 1 | 2 | 3

/** "D-20" biçiminde, proje içinde benzersiz daire kimliği. */
export type UnitId = `${string}-${number}`

export interface Unit {
  id: UnitId
  blockId: string
  /** Blok içindeki daire numarası (1'den başlar, zeminden yukarı doğru artar). */
  number: number
  /** 0 = zemin kat. */
  floor: number
  slot: UnitSlot
  layout: RoomLayout
  grossArea: number
  netArea: number
  facing: Facing
  hasBalcony: boolean
  price: number
  status: UnitStatus
}

export interface Block {
  /** Tek harfli blok kodu: "A", "B", "C", "D"... */
  id: string
  name: string
  floorCount: number
  unitsPerFloor: 4
  /** Site planındaki konum (metre, XZ düzlemi). */
  position: { x: number; z: number }
  /** Y ekseni etrafında dönüş (radyan). */
  rotationY: number
}

export interface Project {
  id: string
  name: string
  developer: string
  location: string
  deliveryDate: string
  currency: 'TRY'
  blocks: Block[]
  units: Unit[]
}
