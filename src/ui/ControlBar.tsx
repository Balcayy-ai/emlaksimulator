import { isFilterActive, STATUS_LABEL } from '../domain/filters'
import type { RoomLayout, UnitStatus } from '../domain/types'
import { STATUS_COLOR } from '../scene/sceneConfig'
import { useSimulatorStore } from '../store/useSimulatorStore'

const STATUSES: UnitStatus[] = ['available', 'reserved', 'sold']
const LAYOUTS: RoomLayout[] = ['1+1', '2+1', '3+1']

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

export function ControlBar() {
  const filter = useSimulatorStore((s) => s.filter)
  const setFilter = useSimulatorStore((s) => s.setFilter)
  const resetFilter = useSimulatorStore((s) => s.resetFilter)
  const cutawayEnabled = useSimulatorStore((s) => s.cutawayEnabled)
  const setCutaway = useSimulatorStore((s) => s.setCutaway)
  const requestOverview = useSimulatorStore((s) => s.requestOverview)

  return (
    <footer className="controlbar panel" aria-label="Filtreler ve görünüm">
      <div className="chip-group" role="group" aria-label="Durum">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            className={`chip ${filter.statuses.includes(s) ? 'is-on' : ''}`}
            aria-pressed={filter.statuses.includes(s)}
            onClick={() => setFilter({ statuses: toggle(filter.statuses, s) })}
          >
            <i style={{ background: STATUS_COLOR[s] }} aria-hidden="true" />
            {STATUS_LABEL[s]}
          </button>
        ))}
      </div>

      <div className="chip-group" role="group" aria-label="Oda sayısı">
        {LAYOUTS.map((l) => (
          <button
            key={l}
            type="button"
            className={`chip ${filter.layouts.includes(l) ? 'is-on' : ''}`}
            aria-pressed={filter.layouts.includes(l)}
            onClick={() => setFilter({ layouts: toggle(filter.layouts, l) })}
          >
            {l}
          </button>
        ))}
      </div>

      {isFilterActive(filter) && (
        <button type="button" className="ghost-btn" onClick={resetFilter}>
          Filtreyi temizle
        </button>
      )}

      <span className="spacer" />

      <label className="switch">
        <input type="checkbox" checked={cutawayEnabled} onChange={(e) => setCutaway(e.target.checked)} />
        <span>Kat kesiti</span>
      </label>
      <button type="button" className="secondary-btn" onClick={requestOverview}>
        Genel görünüm
      </button>
    </footer>
  )
}
