import { Vector3 } from 'three'
import type { Block, Unit, UnitSlot } from '../domain/types'
import { BLOCK_DEPTH, BUILDING_DIMENSIONS as D } from './sceneConfig'

/**
 * Saf yerleşim hesapları (React'siz, test edilebilir).
 * Blok yerel koordinatları: orijin = blok taban merkezi, +Z = ön cephe.
 */

export interface SlotGeometry {
  /** -1 sol, +1 sağ */
  side: -1 | 1
  /** +1 ön, -1 arka */
  front: -1 | 1
}

export const SLOT_GEOMETRY: Record<UnitSlot, SlotGeometry> = {
  0: { side: -1, front: 1 },
  1: { side: 1, front: 1 },
  2: { side: 1, front: -1 },
  3: { side: -1, front: -1 },
}

export function floorBaseY(floor: number): number {
  return floor * D.floorHeight
}

export function unitHeight(): number {
  return D.floorHeight - D.slabThickness
}

/** Dairenin blok-yerel merkez noktası. */
export function unitLocalCenter(floor: number, slot: UnitSlot): [number, number, number] {
  const g = SLOT_GEOMETRY[slot]
  const x = (g.side * D.unitWidth) / 2
  const z = g.front * (D.corridorDepth / 2 + D.unitDepth / 2)
  const y = floorBaseY(floor) + D.slabThickness + unitHeight() / 2
  return [x, y, z]
}

/** Dairenin dış cephe yüzeyinin blok-yerel Z konumu. */
export function facadeLocalZ(slot: UnitSlot): number {
  return (SLOT_GEOMETRY[slot].front * BLOCK_DEPTH) / 2
}

export function blockHeight(block: Pick<Block, 'floorCount'>): number {
  return block.floorCount * D.floorHeight
}

function rotateY(x: number, z: number, angle: number): [number, number] {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return [x * c + z * s, -x * s + z * c]
}

/** Blok-yerel noktayı dünya koordinatına çevirir (out'a yazar, tahsis yapmaz). */
export function blockLocalToWorld(
  block: Pick<Block, 'position' | 'rotationY'>,
  local: readonly [number, number, number],
  out: Vector3,
): Vector3 {
  const [rx, rz] = rotateY(local[0], local[2], block.rotationY)
  return out.set(block.position.x + rx, local[1], block.position.z + rz)
}

export function unitWorldCenter(block: Block, unit: Pick<Unit, 'floor' | 'slot'>, out: Vector3): Vector3 {
  return blockLocalToWorld(block, unitLocalCenter(unit.floor, unit.slot), out)
}

/**
 * Daire etiketi (pin/tooltip) için dış cephe önü dünya konumu.
 * Bina tam dururken bir üst katın içine gömülmeden doğrudan dairenin cephesinde görünür.
 */
export function unitFacadeAnchor(
  block: Block,
  unit: Pick<Unit, 'floor' | 'slot' | 'hasBalcony'>,
  out: Vector3,
): Vector3 {
  const [x, y] = unitLocalCenter(unit.floor, unit.slot)
  const front = SLOT_GEOMETRY[unit.slot].front
  const offset = unit.hasBalcony ? D.balconyDepth + 0.8 : 1.0
  const z = facadeLocalZ(unit.slot) + front * offset
  return blockLocalToWorld(block, [x, y, z], out)
}

/** Bloğun görsel orta noktası (blok odaklama kamerası için). */
export function blockWorldCenter(block: Block, out: Vector3): Vector3 {
  return out.set(block.position.x, blockHeight(block) * 0.48, block.position.z)
}

/**
 * Daireye bakan kamera yönü: dairenin dış cephesinden dışarı, hafif yandan.
 * Dünya koordinatında birim vektör döner (out'a yazar).
 */
export function unitViewDirection(block: Block, slot: UnitSlot, out: Vector3): Vector3 {
  const g = SLOT_GEOMETRY[slot]
  const [x, z] = rotateY(g.side * 0.55, g.front, block.rotationY)
  return out.set(x, 0, z).normalize()
}
