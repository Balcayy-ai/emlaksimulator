import { ArrowRight, BedDouble, Check, CloudMoon, Compass, DoorOpen, Layers, Link2, Maximize2, Sun, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Vector3 } from 'three'
import { shareUrlFor } from '../app/hooks'
import { FACING_LABEL, formatPrice, STATUS_LABEL } from '../domain/filters'
import { findBlock, floorLabel } from '../domain/units'
import { SLOT_GEOMETRY, unitFacadeAnchor } from '../scene/layout'
import { evaluateUnitSunlight, formatClock, SEASON_MAP } from '../scene/solar'
import { useSelectedUnit, useSimulatorStore } from '../store/useSimulatorStore'
import { MobileSheet, ViewportSwitch } from './MobileSheet'

export function UnitDetailPanel() {
  const unit = useSelectedUnit()
  const selectUnit = useSimulatorStore((s) => s.selectUnit)
  const enterInterior = useSimulatorStore((s) => s.enterInterior)
  const project = useSimulatorStore((s) => s.project)
  const cutawayEnabled = useSimulatorStore((s) => s.cutawayEnabled)
  const setCutaway = useSimulatorStore((s) => s.setCutaway)
  const timeOfDay = useSimulatorStore((s) => s.timeOfDay)
  const season = useSimulatorStore((s) => s.season)
  const [copied, setCopied] = useState(false)

  const facadeOrigin = useMemo<[number, number, number] | null>(() => {
    if (!unit || !project) return null
    const block = findBlock(project, unit.blockId)
    if (!block) return null
    const v = unitFacadeAnchor(block, unit, new Vector3())
    return [v.x, v.y, v.z]
  }, [unit, project])

  if (!unit) return null

  const sunlight = evaluateUnitSunlight(
    unit.facing,
    SLOT_GEOMETRY[unit.slot].side,
    timeOfDay,
    season,
    project && facadeOrigin
      ? { unitWorldOrigin: facadeOrigin, ownBlockId: unit.blockId, blocks: project.blocks }
      : undefined,
  )

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrlFor(unit.id))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch (err: unknown) {
      console.warn('Pano erişimi reddedildi', err instanceof Error ? err.message : err)
    }
  }

  const pricePerSqm = Math.round(unit.price / unit.grossArea)
  const balconyText = unit.hasBalcony ? 'Geniş Balkon' : unit.floor === 0 ? 'Bahçe Katı' : 'Fransız Balkon'
  const statusPill = (
    <span className={`status-pill status-${unit.status}`}>
      <i className={`dot dot-${unit.status}`} aria-hidden="true" />
      {STATUS_LABEL[unit.status]}
    </span>
  )

  const detailBody = (
    <>
      <div className="spec-grid">
        <div className="spec-tile">
          <span className="spec-label">
            <BedDouble size={13} strokeWidth={1.75} aria-hidden="true" /> Oda Tipi
          </span>
          <strong>{unit.layout}</strong>
        </div>
        <div className="spec-tile">
          <span className="spec-label">
            <Maximize2 size={13} strokeWidth={1.75} aria-hidden="true" /> Brüt / Net
          </span>
          <strong>
            {unit.grossArea} / {unit.netArea} m²
          </strong>
        </div>
        <div className="spec-tile">
          <span className="spec-label">
            <Compass size={13} strokeWidth={1.75} aria-hidden="true" /> Cephe
          </span>
          <strong>{FACING_LABEL[unit.facing]}</strong>
        </div>
        <div className="spec-tile">
          <span className="spec-label">
            <Sun size={13} strokeWidth={1.75} aria-hidden="true" /> Dış Alan
          </span>
          <strong>{balconyText}</strong>
        </div>
      </div>

      <div className={`sunlight-strip ${sunlight.receivingDirectSun ? 'is-sunny' : ''}`}>
        <span className="sunlight-icon" aria-hidden="true">
          {sunlight.receivingDirectSun ? <Sun size={14} strokeWidth={2} /> : <CloudMoon size={14} strokeWidth={1.8} />}
        </span>
        <div className="sunlight-copy">
          <strong>
            {sunlight.statusText} · <span>{formatClock(timeOfDay)}</span>
          </strong>
          <span>
            {SEASON_MAP[season].label} ({SEASON_MAP[season].dateLabel}) · {sunlight.sunWindow}
          </span>
        </div>
      </div>

      <div className="price-box">
        <div>
          <span className="price-label">Liste Fiyatı</span>
          <strong className="price-value">
            {unit.status === 'sold' ? 'Satışı Tamamlandı' : formatPrice(unit.price)}
          </strong>
        </div>
        {unit.status !== 'sold' && <span className="price-sqm">{formatPrice(pricePerSqm)} / m²</span>}
      </div>

      <div className="detail-actions">
        <button type="button" className="primary-cta" onClick={() => enterInterior(unit.id)}>
          <DoorOpen size={15} strokeWidth={1.85} aria-hidden="true" />
          <span>Daire İçini Keşfet</span>
          <ArrowRight size={14} strokeWidth={2} className="cta-arrow" aria-hidden="true" />
        </button>

        <div className="detail-secondary-row">
          <button
            type="button"
            className={`secondary-cta ${cutawayEnabled ? 'is-active' : ''}`}
            aria-pressed={cutawayEnabled}
            onClick={() => setCutaway(!cutawayEnabled)}
          >
            <Layers size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Kat Kesiti</span>
          </button>

          <button type="button" className="secondary-cta" onClick={copyLink}>
            {copied ? (
              <>
                <Check size={14} strokeWidth={2} aria-hidden="true" />
                <span>Kopyalandı</span>
              </>
            ) : (
              <>
                <Link2 size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Linki Paylaş</span>
              </>
            )}
          </button>
        </div>
      </div>
    </>
  )

  return (
    <ViewportSwitch
      mobile={() => (
        <MobileSheet
          open
          modal={false}
          onClose={() => selectUnit(null)}
          kicker={`${unit.blockId} Blok · ${floorLabel(unit.floor)}`}
          title={`Daire ${unit.number}`}
          titleBadge={statusPill}
          ariaLabel="Daire detayı"
          ariaLive="polite"
          className="mobile-sheet-detail"
        >
          {detailBody}
        </MobileSheet>
      )}
      desktop={() => (
        <aside className="detail arch-card" aria-label="Daire detayı" aria-live="polite">
          <div className="card-head">
            <div>
              <p className="mono-kicker">
                {unit.blockId} Blok · {floorLabel(unit.floor)}
              </p>
              <div className="detail-title-row">
                <h2>Daire {unit.number}</h2>
                {statusPill}
              </div>
            </div>
            <button type="button" className="icon-btn" onClick={() => selectUnit(null)} aria-label="Kapat">
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>

          {detailBody}
        </aside>
      )}
    />
  )
}
