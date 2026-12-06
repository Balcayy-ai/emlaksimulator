import { describe, expect, it } from 'vitest'
import { createSampleProject } from '../data/sampleProject'
import { matchesFilter, EMPTY_FILTER } from './filters'
import { floorAndSlotFor, parseUnitQuery, unitNumberFor } from './units'

describe('daire numaralandırma', () => {
  it('zemin kattan başlayarak saat yönünde numaralar', () => {
    expect(unitNumberFor(0, 0, 4)).toBe(1)
    expect(unitNumberFor(0, 3, 4)).toBe(4)
    expect(unitNumberFor(1, 0, 4)).toBe(5)
  })

  it('D-20 → 4. kat, 4. slot', () => {
    expect(floorAndSlotFor(20, 4)).toEqual({ floor: 4, slot: 3 })
  })

  it('numara ↔ kat/slot dönüşümü tutarlı', () => {
    for (let n = 1; n <= 48; n++) {
      const { floor, slot } = floorAndSlotFor(n, 4)
      expect(unitNumberFor(floor, slot, 4)).toBe(n)
    }
  })
})

describe('parseUnitQuery', () => {
  it.each([
    ['D20', 'D-20'],
    ['d-20', 'D-20'],
    ['D blok 20', 'D-20'],
    ['d blok 20. daire', 'D-20'],
    ['  a / 5 ', 'A-5'],
  ])('%s → %s', (input, expected) => {
    expect(parseUnitQuery(input)).toBe(expected)
  })

  it.each(['', '20', 'DD20', 'D', 'D0'])('geçersiz: "%s"', (input) => {
    expect(parseUnitQuery(input)).toBeNull()
  })
})

describe('örnek proje', () => {
  const project = createSampleProject()

  it('deterministik', () => {
    expect(createSampleProject()).toEqual(project)
  })

  it('kimlikler benzersiz ve D-20 mevcut', () => {
    const ids = new Set(project.units.map((u) => u.id))
    expect(ids.size).toBe(project.units.length)
    expect(ids.has('D-20')).toBe(true)
  })

  it('blok kat sayısı ile daire sayısı uyumlu', () => {
    for (const block of project.blocks) {
      const count = project.units.filter((u) => u.blockId === block.id).length
      expect(count).toBe(block.floorCount * block.unitsPerFloor)
    }
  })

  it('filtre: boş filtre her şeyi eşler, durum filtresi daraltır', () => {
    expect(project.units.every((u) => matchesFilter(u, EMPTY_FILTER))).toBe(true)
    const available = project.units.filter((u) =>
      matchesFilter(u, { ...EMPTY_FILTER, statuses: ['available'] }),
    )
    expect(available.length).toBeGreaterThan(0)
    expect(available.every((u) => u.status === 'available')).toBe(true)
  })
})
