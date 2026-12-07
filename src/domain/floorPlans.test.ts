import { describe, expect, it } from 'vitest'
import { facingToRotationY, getFloorPlanForLayout } from './floorPlans'
import type { RoomLayout } from './types'

describe('daire içi kat planı şablonları', () => {
  const layouts: RoomLayout[] = ['1+1', '2+1', '3+1']

  it.each(layouts)('%s planı geçerli odalar, varsayılan oda ve duvarlara sahip', (layout) => {
    const plan = getFloorPlanForLayout(layout)
    expect(plan.rooms.length).toBeGreaterThanOrEqual(4)
    expect(plan.walls.length).toBeGreaterThanOrEqual(5)
    expect(plan.furniture.length).toBeGreaterThanOrEqual(8)
    expect(plan.rooms.some((r) => r.id === plan.defaultRoomId)).toBe(true)

    for (const room of plan.rooms) {
      expect(room.area).toBeGreaterThan(0)
      const [vx, vz] = room.viewFrom
      // Kamera başlangıç noktası kendi odasının içinde olmalı
      expect(vx).toBeGreaterThanOrEqual(room.x - room.w / 2 - 0.5)
      expect(vx).toBeLessThanOrEqual(room.x + room.w / 2 + 0.5)
      expect(vz).toBeGreaterThanOrEqual(room.z - room.d / 2 - 0.5)
      expect(vz).toBeLessThanOrEqual(room.z + room.d / 2 + 0.5)
    }

    // Hiçbir iki oda dikdörtgeni üst üste binmemeli (temiz CAD kat planı)
    const eps = 1e-4
    for (let i = 0; i < plan.rooms.length; i++) {
      const a = plan.rooms[i]
      for (let j = i + 1; j < plan.rooms.length; j++) {
        const b = plan.rooms[j]
        const overlapX = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2)
        const overlapZ = Math.min(a.z + a.d / 2, b.z + b.d / 2) - Math.max(a.z - a.d / 2, b.z - b.d / 2)
        expect(overlapX > eps && overlapZ > eps).toBe(false)
      }
    }
  })

  it('cephe dönüş açıları gerçek dünya pusulasıyla tutarlı', () => {
    expect(facingToRotationY('south')).toBe(0)
    expect(facingToRotationY('north')).toBeCloseTo(Math.PI)
    expect(facingToRotationY('east')).toBeCloseTo(Math.PI / 2)
    expect(facingToRotationY('west')).toBeCloseTo(-Math.PI / 2)
  })
})
