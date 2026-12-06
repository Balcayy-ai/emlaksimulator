import type { Block, Facing, Project, RoomLayout, Unit, UnitSlot, UnitStatus } from '../domain/types'
import { makeUnitId, unitNumberFor } from '../domain/units'

/**
 * Deterministik örnek site üretici. Aynı seed her zaman aynı satış durumlarını verir,
 * böylece ekran görüntüleri / testler / paylaşılan linkler tutarlı kalır.
 */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface SlotSpec {
  layout: RoomLayout
  grossArea: number
  /** Blok dönüşü 0 iken cephe. Ön (+Z) = güney. */
  facing: Facing
  hasBalcony: boolean
}

const SLOT_SPECS: Record<UnitSlot, SlotSpec> = {
  0: { layout: '3+1', grossArea: 145, facing: 'south', hasBalcony: true },
  1: { layout: '2+1', grossArea: 110, facing: 'south', hasBalcony: true },
  2: { layout: '3+1', grossArea: 140, facing: 'north', hasBalcony: true },
  3: { layout: '1+1', grossArea: 72, facing: 'north', hasBalcony: false },
}

const BASE_PRICE_PER_M2 = 48_000
const FLOOR_PREMIUM = 0.012 // her kat için +%1.2
const SOUTH_PREMIUM = 0.06

const BLOCK_DEFS: Array<Omit<Block, 'unitsPerFloor' | 'name'>> = [
  { id: 'A', floorCount: 8, position: { x: -18, z: 16 }, rotationY: 0 },
  { id: 'B', floorCount: 8, position: { x: 18, z: 16 }, rotationY: 0 },
  { id: 'C', floorCount: 10, position: { x: -18, z: -22 }, rotationY: 0 },
  { id: 'D', floorCount: 12, position: { x: 18, z: -22 }, rotationY: 0 },
]

function pickStatus(rand: () => number, floor: number): UnitStatus {
  // Alt katlar daha önce satılmış olsun — gerçekçi dağılım.
  const soldChance = 0.45 - floor * 0.025
  const r = rand()
  if (r < soldChance) return 'sold'
  if (r < soldChance + 0.15) return 'reserved'
  return 'available'
}

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step
}

export function createSampleProject(seed = 2026): Project {
  const rand = mulberry32(seed)
  const blocks: Block[] = BLOCK_DEFS.map((b) => ({ ...b, name: `${b.id} Blok`, unitsPerFloor: 4 }))
  const units: Unit[] = []

  for (const block of blocks) {
    for (let floor = 0; floor < block.floorCount; floor++) {
      for (let s = 0; s < block.unitsPerFloor; s++) {
        const slot = s as UnitSlot
        const spec = SLOT_SPECS[slot]
        const number = unitNumberFor(floor, slot, block.unitsPerFloor)
        const facingPremium = spec.facing === 'south' ? SOUTH_PREMIUM : 0
        const price =
          spec.grossArea * BASE_PRICE_PER_M2 * (1 + floor * FLOOR_PREMIUM + facingPremium)

        units.push({
          id: makeUnitId(block.id, number),
          blockId: block.id,
          number,
          floor,
          slot,
          layout: spec.layout,
          grossArea: spec.grossArea,
          netArea: Math.round(spec.grossArea * 0.82),
          facing: spec.facing,
          // Zemin katta bahçe katı varsayımı: balkon yok.
          hasBalcony: spec.hasBalcony && floor > 0,
          price: roundTo(price, 50_000),
          status: pickStatus(rand, floor),
        })
      }
    }
  }

  return {
    id: 'bi-yasam-evleri',
    name: 'Bi Yaşam Evleri',
    developer: 'Bi Gayrimenkul',
    location: 'Örnek Mah. · İstanbul',
    deliveryDate: '2027-09',
    currency: 'TRY',
    blocks,
    units,
  }
}
