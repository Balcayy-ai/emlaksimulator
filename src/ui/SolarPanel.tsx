import { Moon, Pause, Play, Sun, Sunrise, Sunset } from 'lucide-react'
import {
  activeSolarPreset,
  evaluateSolarState,
  formatClock,
  SOLAR_PRESETS,
  type SolarPresetId,
  timePeriodLabel,
} from '../scene/solar'
import { useSimulatorStore } from '../store/useSimulatorStore'

function compassDirection(deg: number): string {
  const dirs = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB']
  return dirs[Math.round(deg / 45) % 8]
}

function PresetIcon({ id }: { id: SolarPresetId }) {
  if (id === 'morning') return <Sunrise size={13} strokeWidth={1.85} aria-hidden="true" />
  if (id === 'noon') return <Sun size={13} strokeWidth={1.85} aria-hidden="true" />
  if (id === 'lateAfternoon') return <Sunset size={13} strokeWidth={1.85} aria-hidden="true" />
  return <Moon size={13} strokeWidth={1.85} aria-hidden="true" />
}

/**
 * Güneş & 24 Saat Zaman Döngüsü Simülasyon Paneli.
 * - 4 vakit hazır butonu: Sabah / Öğle / Akşama Doğru / Akşam
 * - 1 dakikada 24 saat geçen canlı zaman döngüsü (Play / Pause)
 * - 00:00–24:00 anlık kaydırıcı ve güneş yönü (pusula) göstergesi
 */
export function SolarPanel() {
  const timeOfDay = useSimulatorStore((s) => s.timeOfDay)
  const cyclePlaying = useSimulatorStore((s) => s.cyclePlaying)
  const setTimeOfDay = useSimulatorStore((s) => s.setTimeOfDay)
  const setCyclePlaying = useSimulatorStore((s) => s.setCyclePlaying)
  const toggleCyclePlaying = useSimulatorStore((s) => s.toggleCyclePlaying)

  const activePreset = activeSolarPreset(timeOfDay)
  const solar = evaluateSolarState(timeOfDay)
  const clock = formatClock(timeOfDay)
  const period = timePeriodLabel(timeOfDay)

  const selectPreset = (hour: number) => {
    setCyclePlaying(false)
    setTimeOfDay(hour)
  }

  return (
    <section className="solar-panel" aria-label="Güneş ve 24 saat zaman simülasyonu">
      <div className="solar-head">
        <div className="solar-readout">
          <span className="solar-clock">{clock}</span>
          <span className="solar-period">{period}</span>
          {solar.isDaylight ? (
            <span className="solar-az" title="Güneş yönü (K: Kuzey, D: Doğu, G: Güney, B: Batı)">
              {compassDirection(solar.sunAzimuthDeg)} · {Math.round(solar.sunAzimuthDeg)}°
            </span>
          ) : (
            <span className="solar-az">Gece</span>
          )}
        </div>

        <button
          type="button"
          className={`cycle-btn ${cyclePlaying ? 'is-playing' : ''}`}
          aria-pressed={cyclePlaying}
          onClick={toggleCyclePlaying}
          title="1 dakikada 24 saatlik güneş döngüsünü oynat / duraklat"
        >
          {cyclePlaying ? (
            <>
              <Pause size={12} strokeWidth={2.2} aria-hidden="true" />
              <span>Durdur</span>
            </>
          ) : (
            <>
              <Play size={12} strokeWidth={2.2} aria-hidden="true" />
              <span>24s Döngü</span>
              <span className="cycle-speed">1 dk</span>
            </>
          )}
        </button>
      </div>

      <div className="solar-slider-row">
        <label htmlFor="solar-range" className="sr-only">
          Günün saati
        </label>
        <input
          id="solar-range"
          type="range"
          min={0}
          max={23.98}
          step={0.05}
          value={timeOfDay}
          className="solar-range"
          onChange={(e) => {
            if (cyclePlaying) setCyclePlaying(false)
            setTimeOfDay(Number(e.target.value))
          }}
        />
        <div className="solar-ticks" aria-hidden="true">
          <span>00</span>
          <span>06</span>
          <span>12</span>
          <span>18</span>
          <span>24</span>
        </div>
      </div>

      <div className="solar-presets" role="group" aria-label="Günün vakitleri">
        {SOLAR_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`solar-preset-btn ${activePreset === p.id ? 'is-on' : ''}`}
            aria-pressed={activePreset === p.id}
            onClick={() => selectPreset(p.hour)}
            title={`${p.label} (${p.shortTime})`}
          >
            <PresetIcon id={p.id} />
            <span>{p.label}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
