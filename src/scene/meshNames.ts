import type { UnitId } from '../domain/types'
import { makeUnitId } from '../domain/units'

/**
 * Three.js ↔ Blender isimlendirme sözleşmesi.
 * Blender'da modellenen/aydınlatılan GLB'deki her nesne bu isimlerle adlandırılmalı;
 * web tarafı etkileşimi (seçim, renk, kat kesiti) yalnızca bu isimlerden kurar.
 *
 *   UNIT_D_020      → D Blok, 20 numaralı daire (gövde)
 *   BALCONY_D_020   → aynı dairenin balkonu
 *   SLAB_D_05       → D Blok, 5. kat döşemesi (00 = zemin, son değer = çatı)
 *   CORE_D          → D Blok çekirdek / merdiven-asansör kulesi
 *   SITE_*          → zemin, peyzaj, yollar (etkileşimsiz)
 */

const pad = (n: number, len: number) => String(n).padStart(len, '0')

export function unitMeshName(blockId: string, number: number): string {
  return `UNIT_${blockId}_${pad(number, 3)}`
}

export function balconyMeshName(blockId: string, number: number): string {
  return `BALCONY_${blockId}_${pad(number, 3)}`
}

export function slabMeshName(blockId: string, floor: number): string {
  return `SLAB_${blockId}_${pad(floor, 2)}`
}

export function coreMeshName(blockId: string): string {
  return `CORE_${blockId}`
}

const UNIT_LIKE = /^(?:UNIT|BALCONY)_([A-Z])_(\d{3})(?:\.\d+)?$/

/** GLB nesne adından daire kimliği çıkarır. Blender'ın ".001" eklerini tolere eder. */
export function unitIdFromMeshName(name: string): UnitId | null {
  const m = UNIT_LIKE.exec(name)
  if (!m) return null
  return makeUnitId(m[1], Number(m[2]))
}
