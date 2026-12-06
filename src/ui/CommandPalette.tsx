import { ArrowRight, Building2, Command, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FACING_LABEL, formatPrice, STATUS_LABEL } from '../domain/filters'
import type { Unit } from '../domain/types'
import { floorLabel, parseUnitQuery, unitLabel } from '../domain/units'
import { useSimulatorStore } from '../store/useSimulatorStore'

interface CommandPaletteProps {
  onClose: () => void
}

function searchUnits(units: Unit[], raw: string): Unit[] {
  const q = raw.trim()
  if (!q) {
    // Boşken satılık öne çıkan birkaç örnek göster
    return units.filter((u) => u.status === 'available').slice(0, 7)
  }

  const exactId = parseUnitQuery(q)
  if (exactId) {
    const exact = units.find((u) => u.id === exactId)
    if (exact) return [exact]
  }

  const tokens = q.toLocaleLowerCase('tr-TR').split(/\s+/).filter(Boolean)
  const scored: Array<{ unit: Unit; score: number }> = []

  for (const u of units) {
    const haystack = [
      u.id,
      `${u.blockId} blok`,
      `daire ${u.number}`,
      floorLabel(u.floor),
      u.layout,
      STATUS_LABEL[u.status],
      FACING_LABEL[u.facing],
      `${u.grossArea}m2`,
    ]
      .join(' ')
      .toLocaleLowerCase('tr-TR')

    if (!tokens.every((t) => haystack.includes(t))) continue
    const score = (u.status === 'available' ? 2 : 0) + (u.id.toLowerCase().startsWith(tokens[0]) ? 4 : 0)
    scored.push({ unit: u, score })
  }

  scored.sort((a, b) => b.score - a.score || a.unit.number - b.unit.number)
  return scored.slice(0, 8).map((s) => s.unit)
}

/**
 * 21st.dev tarzı anlık komut & daire arama paleti (⌘K).
 * Klavye kısayolu ile açılıp kapandığı için gecikmesiz çalışır.
 */
export function CommandPalette({ onClose }: CommandPaletteProps) {
  const project = useSimulatorStore((s) => s.project)
  const selectUnit = useSimulatorStore((s) => s.selectUnit)
  const focusBlock = useSimulatorStore((s) => s.focusBlock)

  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)

  const results = useMemo(() => searchUnits(project?.units ?? [], query), [project, query])
  const clampedCursor = results.length === 0 ? 0 : Math.min(cursor, results.length - 1)

  if (!project) return null

  const choose = (unit: Unit) => {
    selectUnit(unit.id)
    onClose()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (results.length > 0) setCursor((c) => (c + 1) % results.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (results.length > 0) setCursor((c) => (c - 1 + results.length) % results.length)
    } else if (e.key === 'Enter' && results[clampedCursor]) {
      e.preventDefault()
      choose(results[clampedCursor])
    }
  }

  return (
    <div
      className="cmd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Hızlı daire arama"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      onKeyDown={onKeyDown}
    >
      <div className="cmd-modal">
        <div className="cmd-input-row">
          <Search size={17} strokeWidth={1.75} className="cmd-icon" aria-hidden="true" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setCursor(0)
            }}
            placeholder="Daire no, oda tipi veya cephe yazın… (örn. D 20, 3+1, güney)"
            autoComplete="off"
          />
          <button type="button" className="icon-btn-dark" onClick={onClose} aria-label="Kapat">
            <X size={15} strokeWidth={1.75} />
          </button>
        </div>

        {/* Hızlı blok atlama */}
        {!query.trim() && (
          <div className="cmd-section">
            <p className="cmd-section-label">Bloklara odaklan</p>
            <div className="cmd-blocks">
              {project.blocks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className="cmd-block-pill"
                  onClick={() => {
                    focusBlock(b.id)
                    onClose()
                  }}
                >
                  <Building2 size={13} strokeWidth={1.75} aria-hidden="true" />
                  <span>{b.name}</span>
                  <span className="cmd-block-meta">{b.floorCount} kat</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="cmd-section">
          <p className="cmd-section-label">
            {query.trim() ? `Eşleşen daireler (${results.length})` : 'Öne çıkan satılık daireler'}
          </p>
          {results.length === 0 ? (
            <p className="cmd-empty">Eşleşen daire bulunamadı. Örnek: D 20, C 14 veya 3+1 satılık.</p>
          ) : (
            <ul className="cmd-list" role="listbox">
              {results.map((u, idx) => (
                <li key={u.id} role="option" aria-selected={idx === clampedCursor}>
                  <button
                    type="button"
                    className={`cmd-item ${idx === clampedCursor ? 'is-active' : ''}`}
                    onMouseEnter={() => setCursor(idx)}
                    onClick={() => choose(u)}
                  >
                    <span className={`dot dot-${u.status}`} aria-hidden="true" />
                    <span className="cmd-item-main">
                      <strong>{unitLabel(u)}</strong>
                      <span>
                        {floorLabel(u.floor)} · {u.layout} · {u.grossArea} m² · {FACING_LABEL[u.facing]}
                      </span>
                    </span>
                    <span className="cmd-item-right">
                      <span className="cmd-item-price">
                        {u.status === 'sold' ? STATUS_LABEL.sold : formatPrice(u.price)}
                      </span>
                      <ArrowRight size={14} strokeWidth={1.75} className="cmd-arrow" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="cmd-footer">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> gezin · <kbd>↵</kbd> seç
          </span>
          <span className="cmd-footer-kbd">
            <Command size={11} strokeWidth={1.8} aria-hidden="true" />K · <kbd>ESC</kbd> kapat
          </span>
        </div>
      </div>
    </div>
  )
}
