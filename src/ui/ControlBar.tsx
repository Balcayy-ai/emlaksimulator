import { Compass, Layers, RotateCcw } from 'lucide-react'
import { useMemo } from 'react'
import { isFilterActive, matchesFilter, STATUS_LABEL } from '../domain/filters'
import type { RoomLayout, UnitStatus } from '../domain/types'
import { useSimulatorStore } from '../store/useSimulatorStore'

const STATUSES: UnitStatus[] = ['available', 'reserved', 'sold']
const LAYOUTS: RoomLayout[] = ['1+1', '2+1', '3+1']

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

/**
 * 21st.dev tarzı ortalanmış mimari kontrol dock'u.
 * Alt köşeleri açık bırakarak 3D sahneyi boğmadan hızlı filtre ve görünüm kontrolü sunar.
 */
export function ControlBar() {
  const project = useSimulatorStore((s) => s.project)
  const filter = useSimulatorStore((s) => s.filter)
  const setFilter = useSimulatorStore((s) => s.setFilter)
  const resetFilter = useSimulatorStore((s) => s.resetFilter)
  const cutawayEnabled = useSimulatorStore((s) => s.cutawayEnabled)
  const setCutaway = useSimulatorStore((s) => s.setCutaway)
  const requestOverview = useSimulatorStore((s) => s.requestOverview)

  const filterActive = isFilterActive(filter)
  const matchCount = useMemo(() => {
    const units = project?.units ?? []
    if (!filterActive) return units.length
    return units.filter((u) => matchesFilter(u, filter)).length
  }, [project, filter, filterActive])

  return (
    <footer className="dock-wrap" aria-label="Filtreler ve görünüm araçları">
      <div className="arch-dock">
        <div className="dock-group" role="group" aria-label="Satış durumu">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              className={`dock-pill ${filter.statuses.includes(s) ? 'is-on' : ''}`}
              aria-pressed={filter.statuses.includes(s)}
              onClick={() => setFilter({ statuses: toggle(filter.statuses, s) })}
            >
              <i className={`dot dot-${s}`} aria-hidden="true" />
              <span>{STATUS_LABEL[s]}</span>
            </button>
          ))}
        </div>

        <span className="dock-sep" aria-hidden="true" />

        <div className="dock-group" role="group" aria-label="Oda sayısı">
          {LAYOUTS.map((l) => (
            <button
              key={l}
              type="button"
              className={`dock-pill is-mono ${filter.layouts.includes(l) ? 'is-on' : ''}`}
              aria-pressed={filter.layouts.includes(l)}
              onClick={() => setFilter({ layouts: toggle(filter.layouts, l) })}
            >
              {l}
            </button>
          ))}
        </div>

        {filterActive && (
          <>
            <span className="dock-count" aria-live="polite">
              {matchCount} daire
            </span>
            <button
              type="button"
              className="dock-icon-btn"
              onClick={resetFilter}
              title="Filtreleri sıfırla"
              aria-label="Filtreleri sıfırla"
            >
              <RotateCcw size={14} strokeWidth={1.8} />
            </button>
          </>
        )}

        <span className="dock-sep" aria-hidden="true" />

        <div className="dock-group" role="group" aria-label="Sahne görünümü">
          <button
            type="button"
            className={`dock-pill ${cutawayEnabled ? 'is-on' : ''}`}
            aria-pressed={cutawayEnabled}
            onClick={() => setCutaway(!cutawayEnabled)}
            title="Seçili dairenin üstündeki katları kesit olarak gizle"
          >
            <Layers size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Kat Kesiti</span>
          </button>

          <button
            type="button"
            className="dock-pill"
            onClick={requestOverview}
            title="Tüm siteyi gösteren genel bakışa dön"
          >
            <Compass size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Genel Bakış</span>
          </button>
        </div>
      </div>
    </footer>
  )
}
