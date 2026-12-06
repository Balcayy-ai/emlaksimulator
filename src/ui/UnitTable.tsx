import { useMemo, useState } from 'react'
import { matchesFilter, STATUS_LABEL } from '../domain/filters'
import type { Unit } from '../domain/types'
import { floorLabel } from '../domain/units'
import { useSimulatorStore } from '../store/useSimulatorStore'

/**
 * Satış ofislerinin klasik "kat tablosu": satırlar katlar (üstte en yüksek),
 * sütunlar daire slotları. 3D sahneyle aynı store'u paylaşır.
 */
export function UnitTable() {
  const project = useSimulatorStore((s) => s.project)
  const selectedUnitId = useSimulatorStore((s) => s.selectedUnitId)
  const hoveredUnitId = useSimulatorStore((s) => s.hoveredUnitId)
  const filter = useSimulatorStore((s) => s.filter)
  const selectUnit = useSimulatorStore((s) => s.selectUnit)
  const focusBlock = useSimulatorStore((s) => s.focusBlock)
  const hoverUnit = useSimulatorStore((s) => s.hoverUnit)
  const activeBlockId = useSimulatorStore((s) => s.activeBlockId ?? s.project?.blocks[0]?.id)
  const [collapsed, setCollapsed] = useState(false)

  const block = project?.blocks.find((b) => b.id === activeBlockId)

  const rows = useMemo(() => {
    if (!project || !block) return []
    const byFloor = new Map<number, Unit[]>()
    for (const u of project.units) {
      if (u.blockId !== block.id) continue
      const list = byFloor.get(u.floor) ?? []
      list[u.slot] = u
      byFloor.set(u.floor, list)
    }
    return Array.from({ length: block.floorCount }, (_, i) => block.floorCount - 1 - i).map((floor) => ({
      floor,
      units: byFloor.get(floor) ?? [],
    }))
  }, [project, block])

  const stats = useMemo(() => {
    const units = project?.units.filter((u) => u.blockId === activeBlockId) ?? []
    return {
      available: units.filter((u) => u.status === 'available').length,
      total: units.length,
    }
  }, [project, activeBlockId])

  if (!project || !block) return null

  return (
    <aside className={`unit-table panel ${collapsed ? 'is-collapsed' : ''}`} aria-label="Daire tablosu">
      <div className="panel-head">
        <h2>Daire Tablosu</h2>
        <button
          type="button"
          className="ghost-btn"
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
        >
          {collapsed ? 'Aç' : 'Gizle'}
        </button>
      </div>

      {!collapsed && (
        <>
          <div className="block-tabs" role="tablist" aria-label="Bloklar">
            {project.blocks.map((b) => (
              <button
                key={b.id}
                type="button"
                role="tab"
                aria-selected={b.id === activeBlockId}
                className={b.id === activeBlockId ? 'is-active' : ''}
                onClick={() => focusBlock(b.id)}
              >
                {b.id}
              </button>
            ))}
          </div>
          <p className="table-meta">
            {block.name} · {block.floorCount} kat · {stats.available}/{stats.total} satılık
          </p>

          <div className="floor-grid" role="grid" aria-label={`${block.name} katları`}>
            {rows.map(({ floor, units }) => (
              <div key={floor} className="floor-row" role="row">
                <span className="floor-name" role="rowheader">
                  {floor === 0 ? 'Z' : floor}
                </span>
                {units.map((u) => {
                  const dim = !matchesFilter(u, filter)
                  const classes = [
                    'unit-cell',
                    `status-${u.status}`,
                    dim ? 'is-dim' : '',
                    u.id === selectedUnitId ? 'is-selected' : '',
                    u.id === hoveredUnitId ? 'is-hovered' : '',
                  ].join(' ')
                  return (
                    <button
                      key={u.id}
                      type="button"
                      role="gridcell"
                      className={classes}
                      title={`Daire ${u.number} · ${floorLabel(u.floor)} · ${u.layout} · ${STATUS_LABEL[u.status]}`}
                      aria-label={`Daire ${u.number}, ${floorLabel(u.floor)}, ${u.layout}, ${STATUS_LABEL[u.status]}`}
                      aria-pressed={u.id === selectedUnitId}
                      onClick={() => selectUnit(u.id)}
                      onMouseEnter={() => hoverUnit(u.id)}
                      onMouseLeave={() => hoverUnit(null)}
                    >
                      {u.number}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </>
      )}
    </aside>
  )
}
