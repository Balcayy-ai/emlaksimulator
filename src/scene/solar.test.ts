import { describe, expect, it } from 'vitest'
import { createSampleProject } from '../data/sampleProject'
import {
  computeAirMass,
  evaluateSolarState,
  evaluateUnitSunlight,
  formatClock,
  HOURS_PER_SECOND,
  presetsForSeason,
  sampleSunPathArc,
  timePeriodLabel,
} from './solar'

describe('NOAA astronomik güneş + Beer-Lambert optik motoru', () => {
  it('1 dakikada tam 24 saat ilerler', () => {
    expect(HOURS_PER_SECOND * 60).toBeCloseTo(24, 5)
  })

  it('4 temel vakit hazır butonu her mevsimde tanımlı', () => {
    for (const season of ['summer', 'equinox', 'winter'] as const) {
      expect(presetsForSeason(season).map((p) => p.label)).toEqual([
        'Sabah',
        'Öğle',
        'Akşama Doğru',
        'Akşam',
      ])
    }
  })

  it('Ankara 39.93°K öğle güneş yüksekliği yaz ~73.5°, ekinoks ~50.1°, kış ~26.6°', () => {
    const summer = evaluateSolarState(12.8, 'summer')
    const equinox = evaluateSolarState(12.8, 'equinox')
    const winter = evaluateSolarState(12.8, 'winter')

    expect(summer.sunElevationDeg).toBeCloseTo(73.5, 0)
    expect(equinox.sunElevationDeg).toBeCloseTo(50.1, 0)
    expect(winter.sunElevationDeg).toBeCloseTo(26.6, 0)
    expect(summer.sunDirection[2]).toBeGreaterThan(0.2) // Güney (+Z)
  })

  it('sabah doğuda (+X), akşama doğru batıda (-X) ve Beer-Lambert renk sıcaklığı düşer', () => {
    const morning = evaluateSolarState(7.2, 'summer')
    const noon = evaluateSolarState(12.8, 'summer')
    const sunset = evaluateSolarState(19.2, 'summer')
    const night = evaluateSolarState(22.0, 'summer')

    expect(morning.sunDirection[0]).toBeGreaterThan(0.6) // Doğu (+X)
    expect(sunset.sunDirection[0]).toBeLessThan(-0.6) // Batı (-X)

    // Kasten-Young hava kütlesi öğlede düşük (~1.04), günbatımında yüksek (>4)
    expect(computeAirMass(noon.sunElevationDeg)).toBeLessThan(1.15)
    expect(computeAirMass(sunset.sunElevationDeg)).toBeGreaterThan(4.0)

    // Renk sıcaklığı öğlede serin-beyaz (~5800K), günbatımında sıcak kehribar (<3600K)
    expect(noon.colorTempK).toBeGreaterThan(5400)
    expect(sunset.colorTempK).toBeLessThan(3600)

    expect(noon.interiorGlowFactor).toBe(0)
    expect(night.interiorGlowFactor).toBe(1)
    expect(night.envIntensity).toBeLessThan(0.2)
  })

  it('kış alçak güneşinde ön blok arka bloğun alt katına gölge düşürür (3D ışın-AABB)', () => {
    const project = createSampleProject()
    // D Blok (x=18, z=-22) 1. kat güney cephesi: önünde B Blok (x=18, z=16, 8 kat = ~25m) var
    const winterLow = evaluateUnitSunlight('south', 1, 12.8, 'winter', {
      unitWorldOrigin: [18, 4.5, -12.4],
      ownBlockId: 'D',
      blocks: project.blocks,
    })
    // B Blok (z=16, yükseklik 25.9m) D'nin güneyinden 28m önde; tan(26.6°)*28 ≈ 14m + 4.5m = 18.5m < 25.9m → GÖLGEDE!
    expect(winterLow.receivingDirectSun).toBe(false)
    expect(winterLow.shadedByBlockId).toBe('B')

    // Yaz yüksek güneşinde (73.5°) aynı daire doğrudan güneş alır
    const summerHigh = evaluateUnitSunlight('south', 1, 12.8, 'summer', {
      unitWorldOrigin: [18, 4.5, -12.4],
      ownBlockId: 'D',
      blocks: project.blocks,
    })
    expect(summerHigh.receivingDirectSun).toBe(true)
    expect(summerHigh.shadedByBlockId).toBeNull()
  })

  it('güneş yayı örnekleri ve saat biçimi tutarlı', () => {
    expect(formatClock(8.25)).toBe('08:15')
    expect(timePeriodLabel(8, 'summer')).toBe('Sabah')
    expect(timePeriodLabel(22, 'summer')).toBe('Akşam')
    expect(sampleSunPathArc('summer').length).toBeGreaterThan(25)
    expect(sampleSunPathArc('winter').length).toBeLessThan(sampleSunPathArc('summer').length)
  })
})
