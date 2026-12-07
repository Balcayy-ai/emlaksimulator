import { Moon, Orbit, Pause, Play, Sun, Sunrise, Sunset } from 'lucide-react'
import {
  activeSolarPreset,
  evaluateSolarState,
  formatClock,
  presetsForSeason,
  SOLAR_SEASONS,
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
 * Fiziksel Güneş & 24 Saat Zaman Döngüsü Paneli:
 * - Mevsim seçimi (Yaz 21 Haz / Bahar 21 Mar / Kış 21 Ara — gerçek Ankara 39.93°K güneş açısı)
 * - Optik telemetri: saat, yükseklik açısı (α°), pusula yönü, Kelvin renk sıcaklığı
 * - 4 vakit hazır butonu (Sabah / Öğle / Akşama Doğru / Akşam)
 * - 1 dakikada 24 saatlik canlı zaman döngüsü + 3D güneş yayı aç/kapa
 */
export function SolarPanel() {
  const timeOfDay = useSimulatorStore((s) => s.timeOfDay)
  const season = useSimulatorStore((s) => s.season)
  const viewMode = useSimulatorStore((s) => s.viewMode)
  const showSunPath = useSimulatorStore((s) => s.showSunPath)
  const cyclePlaying = useSimulatorStore((s) => s.cyclePlaying)
  const setTimeOfDay = useSimulatorStore((s) => s.setTimeOfDay)
  const setSeason = useSimulatorStore((s) => s.setSeason)
  const setShowSunPath = useSimulatorStore((s) => s.setShowSunPath)
  const setCyclePlaying = useSimulatorStore((s) => s.setCyclePlaying)
  const toggleCyclePlaying = useSimulatorStore((s) => s.toggleCyclePlaying)

  const presets = presetsForSeason(season)
  const activePreset = activeSolarPreset(timeOfDay, season)
  const solar = evaluateSolarState(timeOfDay, season)
  const clock = formatClock(timeOfDay)
  const period = timePeriodLabel(timeOfDay, season)

  const selectPreset = (hour: number) => {
    setCyclePlaying(false)
    setTimeOfDay(hour)
  }

  return (
    <section className="solar-panel" aria-label="Fiziksel güneş ve 24 saat zaman simülasyonu">
      <div className="solar-head">
        <div className="solar-readout">
          <span className="solar-clock">{clock}</span>
          {solar.isDaylight ? (
            <span
              className="solar-az"
              title={`${period} · Güneş açısı: ${Math.round(solar.sunElevationDeg)}° yükseklik, ${Math.round(solar.sunAzimuthDeg)}° azimut, ${solar.colorTempK}K, AM ${solar.airMass}`}
            >
              {compassDirection(solar.sunAzimuthDeg)} {Math.round(solar.sunElevationDeg)}° · {solar.colorTempK}K
            </span>
          ) : (
            <span className="solar-az" title="Ay ışığı · Purkinje gece modu">
              Ay · 4100K
            </span>
          )}
        </div>

        <div className="solar-head-actions">
          {viewMode === 'exterior' && (
            <button
              type="button"
              className={`solar-mini-btn ${showSunPath ? 'is-on' : ''}`}
              aria-pressed={showSunPath}
              onClick={() => setShowSunPath(!showSunPath)}
              title="3D güneş yörüngesini göster / gizle"
              aria-label="3D güneş yörüngesini göster"
            >
              <Orbit size={13} strokeWidth={1.85} />
            </button>
          )}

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
      </div>

      {/* Mevsim seçimi (Yaz / Bahar / Kış güneş eğimi) */}
      <div className="solar-season-row" role="group" aria-label="Mevsim güneş açısı">
        {SOLAR_SEASONS.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`season-pill ${season === s.id ? 'is-on' : ''}`}
            aria-pressed={season === s.id}
            onClick={() => setSeason(s.id)}
          >
            <span>{s.label}</span>
            <span className="season-date">{s.dateLabel}</span>
          </button>
        ))}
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
        {presets.map((p) => (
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
