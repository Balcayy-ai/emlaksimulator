import { describe, expect, it } from 'vitest'
import {
  evaluateSolarState,
  evaluateUnitSunlight,
  formatClock,
  HOURS_PER_SECOND,
  SOLAR_PRESETS,
  timePeriodLabel,
} from './solar'

describe('solar 24 saat motoru', () => {
  it('1 dakikada tam 24 saat ilerler', () => {
    expect(HOURS_PER_SECOND * 60).toBeCloseTo(24, 5)
  })

  it('4 temel vakit hazır butonu tanımlı', () => {
    expect(SOLAR_PRESETS.map((p) => p.label)).toEqual(['Sabah', 'Öğle', 'Akşama Doğru', 'Akşam'])
  })

  it('güneş sabah doğuda (+X), öğle güneyde (+Z) yüksekte, akşama doğru batıda (-X)', () => {
    const morning = evaluateSolarState(8.0)
    const noon = evaluateSolarState(12.75)
    const late = evaluateSolarState(17.75)
    const night = evaluateSolarState(22.0)

    expect(morning.sunDirection[0]).toBeGreaterThan(0.5) // Doğu (+X)
    expect(noon.sunDirection[1]).toBeGreaterThan(0.8) // Tepede (+Y)
    expect(noon.sunDirection[2]).toBeGreaterThan(0.3) // Güney (+Z)
    expect(late.sunDirection[0]).toBeLessThan(-0.5) // Batı (-X)

    expect(noon.interiorGlowFactor).toBe(0)
    expect(night.interiorGlowFactor).toBe(1)
    expect(night.exteriorLampFactor).toBe(1)
    expect(night.isDaylight).toBe(false)
  })

  it('saat biçimleme ve vakit etiketleri tutarlı', () => {
    expect(formatClock(8.25)).toBe('08:15')
    expect(formatClock(13)).toBe('13:00')
    expect(formatClock(24)).toBe('00:00')
    expect(timePeriodLabel(8)).toBe('Sabah')
    expect(timePeriodLabel(13)).toBe('Öğle')
    expect(timePeriodLabel(17.5)).toBe('Akşama Doğru')
    expect(timePeriodLabel(22)).toBe('Akşam')
  })

  it('daire güneş alma analizi öğle güney cephede pozitif, gece negatif', () => {
    expect(evaluateUnitSunlight('south', 1, 13.0).receivingDirectSun).toBe(true)
    expect(evaluateUnitSunlight('south', 1, 22.0).receivingDirectSun).toBe(false)
    // Sabah doğu yan cepheli köşe daire (side=+1) doğrudan güneş alır
    expect(evaluateUnitSunlight('north', 1, 8.0).receivingDirectSun).toBe(true)
  })
})
