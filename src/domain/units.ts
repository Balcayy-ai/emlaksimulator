import type { Block, Project, Unit, UnitId, UnitSlot } from './types'

export function makeUnitId(blockId: string, number: number): UnitId {
  return `${blockId.toUpperCase()}-${number}`
}

/** Türkiye'deki yaygın numaralandırma: zemin kat 1..n, sonraki kat n+1.. */
export function unitNumberFor(floor: number, slot: UnitSlot, unitsPerFloor: number): number {
  return floor * unitsPerFloor + slot + 1
}

export function floorAndSlotFor(
  number: number,
  unitsPerFloor: number,
): { floor: number; slot: UnitSlot } {
  const index = number - 1
  return {
    floor: Math.floor(index / unitsPerFloor),
    slot: (index % unitsPerFloor) as UnitSlot,
  }
}

export function floorLabel(floor: number): string {
  return floor === 0 ? 'Zemin Kat' : `${floor}. Kat`
}

export function unitLabel(unit: Pick<Unit, 'blockId' | 'number'>): string {
  return `${unit.blockId} Blok · Daire ${unit.number}`
}

/**
 * Serbest metin aramasını daire kimliğine çevirir.
 * Desteklenenler: "D20", "D-20", "d 20", "D Blok 20", "D blok 20. daire", "d/20".
 */
export function parseUnitQuery(query: string): UnitId | null {
  const normalized = query
    .toLocaleUpperCase('tr-TR')
    .replace(/BLOK|DAİRE|DAIRE|NO|NUMARA/g, ' ')
    .replace(/[^A-ZÇĞİÖŞÜ0-9]+/g, ' ')
    .trim()
  const match = /^([A-ZÇĞİÖŞÜ])\s*(\d{1,3})$/.exec(normalized)
  if (!match) return null
  const number = Number(match[2])
  if (number < 1) return null
  return makeUnitId(match[1], number)
}

export function indexUnits(project: Project): Map<UnitId, Unit> {
  return new Map(project.units.map((u) => [u.id, u]))
}

export function unitsOfBlock(project: Project, blockId: string): Unit[] {
  return project.units.filter((u) => u.blockId === blockId)
}

export function findBlock(project: Project, blockId: string): Block | undefined {
  return project.blocks.find((b) => b.id === blockId)
}
