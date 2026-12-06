import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import type { Block } from '../domain/types'
import { blockLocalToWorld, blockWorldCenter, unitLocalCenter, unitViewDirection } from './layout'
import {
  coreBlockFromMeshName,
  exactBalconyNodeId,
  exactUnitNodeId,
  roofBlockFromMeshName,
  slabInfoFromMeshName,
  slabMeshName,
  unitIdFromMeshName,
  unitMeshName,
} from './meshNames'

const block: Block = {
  id: 'D',
  name: 'D Blok',
  floorCount: 12,
  unitsPerFloor: 4,
  position: { x: 10, z: -5 },
  rotationY: 0,
}

describe('layout', () => {
  it('ön daireler +Z, arka daireler -Z tarafında', () => {
    expect(unitLocalCenter(0, 0)[2]).toBeGreaterThan(0)
    expect(unitLocalCenter(0, 2)[2]).toBeLessThan(0)
  })

  it('üst kat daha yüksekte', () => {
    expect(unitLocalCenter(4, 0)[1]).toBeGreaterThan(unitLocalCenter(3, 0)[1])
  })

  it('blok konumu dünya koordinatına eklenir', () => {
    const out = blockLocalToWorld(block, [1, 2, 3], new Vector3())
    expect(out.toArray()).toEqual([11, 2, -2])
  })

  it('90° dönüşte +Z yönü +X olur', () => {
    const rotated = { ...block, position: { x: 0, z: 0 }, rotationY: Math.PI / 2 }
    const out = blockLocalToWorld(rotated, [0, 0, 1], new Vector3())
    expect(out.x).toBeCloseTo(1)
    expect(out.z).toBeCloseTo(0)
  })

  it('görüş yönü birim vektör ve cepheden dışarı', () => {
    const dir = unitViewDirection(block, 0, new Vector3())
    expect(dir.length()).toBeCloseTo(1)
    expect(dir.z).toBeGreaterThan(0)
  })

  it('blok merkezi bloğun XZ konumunda ve orta yüksekliğinde', () => {
    const c = blockWorldCenter(block, new Vector3())
    expect(c.x).toBe(10)
    expect(c.z).toBe(-5)
    expect(c.y).toBeGreaterThan(10)
    expect(c.y).toBeLessThan(30)
  })
})

describe('Blender isimlendirme sözleşmesi', () => {
  it('daire mesh adı gidiş-dönüş', () => {
    expect(unitMeshName('D', 20)).toBe('UNIT_D_020')
    expect(unitIdFromMeshName('UNIT_D_020')).toBe('D-20')
    expect(unitIdFromMeshName('BALCONY_A_007')).toBe('A-7')
  })

  it('Blender ".001" eklerini tolere eder, alakasız adları reddeder', () => {
    expect(unitIdFromMeshName('UNIT_B_012.001')).toBe('B-12')
    expect(unitIdFromMeshName('SLAB_D_05')).toBeNull()
    expect(unitIdFromMeshName('Cube')).toBeNull()
  })

  it('döşeme, çatı ve çekirdek adlarını çözümler', () => {
    expect(slabMeshName('C', 0)).toBe('SLAB_C_00')
    expect(slabInfoFromMeshName('SLAB_D_05')).toEqual({ blockId: 'D', floor: 5 })
    expect(roofBlockFromMeshName('ROOF_B')).toBe('B')
    expect(coreBlockFromMeshName('CORE_A')).toBe('A')
    expect(exactUnitNodeId('UNIT_D_020')).toBe('D-20')
    expect(exactUnitNodeId('UNIT_D_020_1')).toBeNull()
    expect(unitIdFromMeshName('UNIT_D_020_1')).toBe('D-20')
    expect(exactBalconyNodeId('BALCONY_C_014')).toBe('C-14')
  })
})
