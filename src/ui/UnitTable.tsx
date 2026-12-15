import { LayoutGrid, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useMemo, useState } from 'react'
import { matchesFilter, STATUS_LABEL } from '../domain/filters'
import type { Unit } from '../domain/types'
import { floorLabel } from '../domain/units'
import { useSimulatorStore } from '../store/useSimulatorStore'
import { MobileSheet, ViewportSwitch } from './MobileSheet'

/**
 * Mimari kat & daire seçici. Satış sunumunda ekranı açmak için tek tıkla sol kenara daraltılabilir.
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
  const [mobileOpen, setMobileOpen] = useState(false)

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
      reserved: units.filter((u) => u.status === 'reserved').length,
      total: units.length,
    }
  }, [project, activeBlockId])

  if (!project || !block) return null

  const renderMatrixBody = (onUnitPicked?: () => void) => (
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

      <div className="table-stats">
        <span>{block.floorCount} kat</span>
        <span className="stat-sep" aria-hidden="true">
          ·
        </span>
        <span className="stat-avail">{stats.available} satılık</span>
        <span className="stat-sep" aria-hidden="true">
          ·
        </span>
        <span>{stats.reserved} opsiyon</span>
      </div>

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
                  onClick={() => {
                    selectUnit(u.id)
                    onUnitPicked?.()
                  }}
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
  )

  return (
    <ViewportSwitch
      mobile={() => (
        <>
          <div className="table-collapsed-anchor">
            <button
              type="button"
              className="expand-table-btn mobile-sheet-trigger"
              onClick={() => setMobileOpen(true)}
              aria-expanded={mobileOpen}
              aria-haspopup="dialog"
              aria-label="Daire listesini aç"
            >
              <LayoutGrid size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Daireler</span>
              <span className="expand-badge">{block.id}</span>
            </button>
          </div>

          <MobileSheet
            open={mobileOpen}
            onClose={() => setMobileOpen(false)}
            kicker="Kat Matrisi"
            title={block.name}
            ariaLabel="Blok ve kat seçici"
            className="mobile-sheet-units"
          >
            {renderMatrixBody(() => setMobileOpen(false))}
          </MobileSheet>
        </>
      )}
      desktop={() =>
        collapsed ? (
          <div className="table-collapsed-anchor">
            <button
              type="button"
              className="expand-table-btn"
              onClick={() => setCollapsed(false)}
              aria-expanded={false}
            >
              <PanelLeftOpen size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Kat Planı</span>
              <span className="expand-badge">{block.id}</span>
            </button>
          </div>
        ) : (
          <aside className="unit-table arch-card" aria-label="Blok ve kat seçici">
            <div className="card-head">
              <div>
                <p className="mono-kicker">Kat Matrisi</p>
                <h2>{block.name}</h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setCollapsed(true)}
                title="Paneli gizle"
                aria-label="Kat matrisini gizle"
                aria-expanded={true}
              >
                <PanelLeftClose size={15} strokeWidth={1.75} />
              </button>
            </div>

            {renderMatrixBody()}
          </aside>
        )
      }
    />
  )
}
