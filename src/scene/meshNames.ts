import type { UnitId } from '../domain/types'
import { makeUnitId } from '../domain/units'

/**
 * Three.js ↔ Blender isimlendirme sözleşmesi.
 * Blender'da modellenen/aydınlatılan GLB'deki her nesne bu isimlerle adlandırılmalı;
 * web tarafı etkileşimi (seçim, renk, kat kesiti) yalnızca bu isimlerden kurar.
 *
 *   UNIT_D_020      → D Blok, 20 numaralı daire (gövde + doğrama + cam + ahşap + iç ışık)
 *   BALCONY_D_020   → aynı dairenin balkonu
 *   SLAB_D_05       → D Blok, 5. kat döşemesi (00 = zemin, son değer = çatı)
 *   CORE_D          → D Blok çekirdek / merdiven-asansör kulesi
 *   ROOF_D          → D Blok çatı parapeti, kule ve pergola
 *   PLINTH_D        → D Blok taban kaidesi ve giriş saçağı
 *   SITE_*          → zemin, havuz, yollar, peyzaj, çevre yapılar (etkileşimsiz)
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

const UNIT_LIKE = /^(?:UNIT|BALCONY)_([A-Z])_(\d{3})(?:[._]\d+)?$/
const UNIT_ONLY = /^UNIT_([A-Z])_(\d{3})(?:\.\d+)?$/
const BALCONY_ONLY = /^BALCONY_([A-Z])_(\d{3})(?:\.\d+)?$/
const SLAB_LIKE = /^SLAB_([A-Z])_(\d{2})(?:\.\d+)?$/
const ROOF_LIKE = /^ROOF_([A-Z])(?:\.\d+)?$/
const CORE_LIKE = /^CORE_([A-Z])(?:\.\d+)?$/

/** GLB nesne adından (UNIT veya BALCONY) daire kimliği çıkarır. Blender ".001" ve glTF "_1" eklerini tolere eder. */
export function unitIdFromMeshName(name: string): UnitId | null {
  const m = UNIT_LIKE.exec(name)
  if (!m) return null
  return makeUnitId(m[1], Number(m[2]))
}

export function exactUnitNodeId(name: string): UnitId | null {
  const m = UNIT_ONLY.exec(name)
  return m ? makeUnitId(m[1], Number(m[2])) : null
}

export function exactBalconyNodeId(name: string): UnitId | null {
  const m = BALCONY_ONLY.exec(name)
  return m ? makeUnitId(m[1], Number(m[2])) : null
}

export function slabInfoFromMeshName(name: string): { blockId: string; floor: number } | null {
  const m = SLAB_LIKE.exec(name)
  return m ? { blockId: m[1], floor: Number(m[2]) } : null
}

export function roofBlockFromMeshName(name: string): string | null {
  const m = ROOF_LIKE.exec(name)
  return m ? m[1] : null
}

export function coreBlockFromMeshName(name: string): string | null {
  const m = CORE_LIKE.exec(name)
  return m ? m[1] : null
}
