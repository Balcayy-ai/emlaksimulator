import type { RoomLayout, Unit, UnitStatus } from './types'

export interface UnitFilter {
  /** Boş dizi = filtre yok. */
  statuses: UnitStatus[]
  layouts: RoomLayout[]
  maxPrice: number | null
}

export const EMPTY_FILTER: UnitFilter = { statuses: [], layouts: [], maxPrice: null }

export function matchesFilter(unit: Unit, filter: UnitFilter): boolean {
  if (filter.statuses.length > 0 && !filter.statuses.includes(unit.status)) return false
  if (filter.layouts.length > 0 && !filter.layouts.includes(unit.layout)) return false
  if (filter.maxPrice !== null && unit.price > filter.maxPrice) return false
  return true
}

export function isFilterActive(filter: UnitFilter): boolean {
  return filter.statuses.length > 0 || filter.layouts.length > 0 || filter.maxPrice !== null
}

export const STATUS_LABEL: Record<UnitStatus, string> = {
  available: 'Satılık',
  reserved: 'Opsiyonlu',
  sold: 'Satıldı',
}

export const FACING_LABEL = {
  north: 'Kuzey',
  south: 'Güney',
  east: 'Doğu',
  west: 'Batı',
} as const

const priceFormatter = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
})

export function formatPrice(value: number): string {
  return priceFormatter.format(value)
}
