import { useState } from 'react'
import { shareUrlFor } from '../app/hooks'
import { FACING_LABEL, formatPrice, STATUS_LABEL } from '../domain/filters'
import { floorLabel, unitLabel } from '../domain/units'
import { useSelectedUnit, useSimulatorStore } from '../store/useSimulatorStore'

export function UnitDetailPanel() {
  const unit = useSelectedUnit()
  const selectUnit = useSimulatorStore((s) => s.selectUnit)
  const [copied, setCopied] = useState(false)

  if (!unit) return null

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrlFor(unit.id))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch (err: unknown) {
      console.warn('Pano erişimi reddedildi', err instanceof Error ? err.message : err)
    }
  }

  const rows: Array<[string, string]> = [
    ['Kat', floorLabel(unit.floor)],
    ['Oda', unit.layout],
    ['Brüt / Net', `${unit.grossArea} m² / ${unit.netArea} m²`],
    ['Cephe', FACING_LABEL[unit.facing]],
    ['Balkon', unit.hasBalcony ? 'Var' : unit.floor === 0 ? 'Yok (bahçe katı)' : 'Yok'],
  ]

  return (
    <aside className="detail panel" aria-label="Daire detayı" aria-live="polite">
      <div className="panel-head">
        <div>
          <p className="eyebrow">Seçili daire</p>
          <h2>{unitLabel(unit)}</h2>
        </div>
        <button type="button" className="ghost-btn" onClick={() => selectUnit(null)} aria-label="Kapat">
          ✕
        </button>
      </div>

      <span className={`status-badge status-${unit.status}`}>{STATUS_LABEL[unit.status]}</span>

      <dl className="detail-list">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>

      <div className="price">
        <span>Liste fiyatı</span>
        <strong>{unit.status === 'sold' ? '—' : formatPrice(unit.price)}</strong>
      </div>

      <div className="detail-actions">
        <button type="button" className="primary-btn" disabled title="Bir sonraki aşamada">
          İç Gezinti · yakında
        </button>
        <button type="button" className="secondary-btn" onClick={copyLink}>
          {copied ? 'Link kopyalandı ✓' : 'Paylaşım linki'}
        </button>
      </div>
    </aside>
  )
}
