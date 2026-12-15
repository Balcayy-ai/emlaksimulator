import {
  ArrowLeft,
  Box,
  Check,
  CloudMoon,
  Footprints,
  Link2,
  Map as MapIcon,
  PanelLeftClose,
  Sun,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Vector3 } from 'three'
import { shareUrlFor } from '../app/hooks'
import { FACING_LABEL, formatPrice, STATUS_LABEL } from '../domain/filters'
import {
  facingToRotationY,
  type FloorPlanSpec,
  getFloorPlanForLayout,
  type RoomSpec,
  type WallSpec,
} from '../domain/floorPlans'
import type { Facing } from '../domain/types'
import { findBlock, floorLabel } from '../domain/units'
import { SLOT_GEOMETRY, unitFacadeAnchor } from '../scene/layout'
import { evaluateSolarState, evaluateUnitSunlight, formatClock } from '../scene/solar'
import { useSelectedUnit, useSimulatorStore } from '../store/useSimulatorStore'
import { MobileSheet, ViewportSwitch } from './MobileSheet'

function northAngleDegForFacing(facing: Facing): number {
  if (facing === 'south') return 0
  if (facing === 'east') return 90
  if (facing === 'north') return 180
  return -90
}

function worldToLocalXZ(wx: number, wz: number, rotY: number): [number, number] {
  const c = Math.cos(rotY)
  const s = Math.sin(rotY)
  return [wx * c - wz * s, wx * s + wz * c]
}

function splitWallSegments(wall: WallSpec): Array<{
  x1: number
  z1: number
  x2: number
  z2: number
  kind: 'solid' | 'window' | 'door'
}> {
  const dx = wall.x2 - wall.x1
  const dz = wall.z2 - wall.z1
  const len = Math.hypot(dx, dz)
  if (len < 0.01) return []
  const ux = dx / len
  const uz = dz / len

  const openings = [...(wall.openings ?? [])]
    .map((o) => {
      const center = o.offset * len
      const start = Math.max(0.1, center - o.width / 2)
      const end = Math.min(len - 0.1, center + o.width / 2)
      return { start, end, kind: o.kind }
    })
    .sort((a, b) => a.start - b.start)

  const pt = (d: number): [number, number] => [wall.x1 + ux * d, wall.z1 + uz * d]
  const segs: Array<{ x1: number; z1: number; x2: number; z2: number; kind: 'solid' | 'window' | 'door' }> = []
  let cursor = 0

  for (const op of openings) {
    if (op.start > cursor + 0.02) {
      const [a, b] = pt(cursor)
      const [c, d] = pt(op.start)
      segs.push({ x1: a, z1: b, x2: c, z2: d, kind: 'solid' })
    }
    const [a, b] = pt(op.start)
    const [c, d] = pt(op.end)
    segs.push({
      x1: a,
      z1: b,
      x2: c,
      z2: d,
      kind: op.kind === 'door' ? 'door' : 'window',
    })
    cursor = op.end
  }
  if (cursor < len - 0.02) {
    const [a, b] = pt(cursor)
    const [c, d] = pt(len)
    segs.push({ x1: a, z1: b, x2: c, z2: d, kind: 'solid' })
  }
  return segs
}

function roomFillColor(floor: RoomSpec['floor'], active: boolean): string {
  if (active) return 'rgba(34, 98, 227, 0.17)'
  if (floor === 'oak') return '#f2eadc'
  if (floor === 'marble') return '#eef0f2'
  if (floor === 'ceramic') return '#e3eaef'
  return '#e7dec9'
}

function compactRoomChipLabel(room: RoomSpec): string {
  const map: Record<string, string> = {
    salon: 'Salon',
    mutfak: 'Mutfak',
    ebeveyn: 'Ebeveyn',
    yatak: 'Yatak',
    oda2: '2. Oda',
    oda3: 'Çalışma',
    cocuk: '2. Oda',
    banyo: 'Banyo',
    hol: 'Antre',
    balkon: 'Balkon',
  }
  return map[room.id] ?? room.name.split(' / ')[0]
}

function FloorPlanCompass({
  facing,
  sunLocalDir,
  isDaylight,
}: {
  facing: Facing
  sunLocalDir: [number, number]
  isDaylight: boolean
}) {
  const northDeg = northAngleDegForFacing(facing)
  const sunLen = Math.hypot(sunLocalDir[0], sunLocalDir[1]) || 1
  const sunDotX = (sunLocalDir[0] / sunLen) * 14
  const sunDotY = (sunLocalDir[1] / sunLen) * 14

  return (
    <div
      className="bp-compass"
      title={`Ana cephe: ${FACING_LABEL[facing]}${isDaylight ? ' · Altın nokta anlık güneş yönünü gösterir' : ''}`}
      aria-hidden="true"
    >
      <svg viewBox="-20 -20 40 40" width="34" height="34">
        <circle cx="0" cy="0" r="17" fill="rgba(252,250,246,0.96)" stroke="rgba(20,22,26,0.14)" strokeWidth="1.2" />
        <g transform={`rotate(${northDeg})`}>
          <polygon points="0,-13 3.1,-2.5 -3.1,-2.5" fill="#c94646" />
          <polygon points="0,12 3.1,2.5 -3.1,2.5" fill="rgba(20,22,26,0.2)" />
          <g transform={`translate(0, -14.2) rotate(${-northDeg})`}>
            <text x="0" y="0" textAnchor="middle" dominantBaseline="central" fontSize="6.4" fontWeight="700" fill="#14161a">
              K
            </text>
          </g>
        </g>
        {isDaylight && <circle cx={sunDotX} cy={sunDotY} r="3.4" fill="#f5a623" stroke="#fff" strokeWidth="1.2" />}
      </svg>
    </div>
  )
}

function FloorPlanSvg({
  plan,
  rooms,
  activeRoomId,
  onSelectRoom,
}: {
  plan: FloorPlanSpec
  rooms: RoomSpec[]
  activeRoomId: string | null
  onSelectRoom: (id: string, walk?: boolean) => void
}) {
  const pad = 0.65
  const hasBalcony = rooms.some((r) => r.id === 'balkon')
  const minX = -plan.width / 2 - pad
  const maxX = plan.width / 2 + pad
  const minZ = -plan.depth / 2 - pad
  const maxZ = plan.depth / 2 + (hasBalcony ? plan.balconyDepth + pad : pad)
  const vbW = maxX - minX
  const vbH = maxZ - minZ

  const wallSegments = useMemo(() => plan.walls.flatMap((w) => splitWallSegments(w)), [plan])

  return (
    <div className="blueprint-canvas">
      <svg
        className="blueprint-svg"
        viewBox={`${minX} ${minZ} ${vbW} ${vbH}`}
        role="img"
        aria-label={`${plan.layout} interaktif kat planı`}
      >
        {/* Odalar */}
        {rooms.map((room) => {
          const isActive = room.id === activeRoomId
          const rx = room.x - room.w / 2
          const rz = room.z - room.d / 2
          const label = room.w < 3.6 ? compactRoomChipLabel(room) : room.name.split(' / ')[0]
          return (
            <g
              key={room.id}
              className={`bp-room ${isActive ? 'is-active' : ''}`}
              role="button"
              tabIndex={0}
              aria-label={`${room.name}, ${room.area} metrekare`}
              aria-pressed={isActive}
              onClick={() => onSelectRoom(room.id, false)}
              onDoubleClick={() => onSelectRoom(room.id, true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectRoom(room.id, false)
                }
              }}
            >
              <rect
                x={rx}
                y={rz}
                width={room.w}
                height={room.d}
                fill={roomFillColor(room.floor, isActive)}
                stroke={isActive ? '#2262e3' : 'rgba(20, 22, 26, 0.14)'}
                strokeWidth={isActive ? 0.14 : 0.05}
                rx={0.08}
              />
              {isActive && (
                <circle cx={room.viewFrom[0]} cy={room.viewFrom[1]} r={0.22} fill="#2262e3" opacity={0.9} />
              )}
              <text
                x={room.x}
                y={room.z - 0.12}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={room.w < 2.2 ? 0.44 : 0.5}
                fontWeight={isActive ? 700 : 600}
                fill={isActive ? '#1744a6' : '#1e2229'}
              >
                {label}
              </text>
              <text
                x={room.x}
                y={room.z + 0.48}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={0.39}
                fontFamily="var(--font-mono)"
                fill={isActive ? '#2262e3' : '#6c7079'}
              >
                {room.area} m²
              </text>
            </g>
          )
        })}

        {/* Duvarlar, pencereler ve kapılar */}
        {wallSegments.map((s, idx) => {
          if (s.kind === 'solid') {
            return (
              <line
                key={idx}
                x1={s.x1}
                y1={s.z1}
                x2={s.x2}
                y2={s.z2}
                stroke="#181c22"
                strokeWidth={0.18}
                strokeLinecap="square"
                pointerEvents="none"
              />
            )
          }
          if (s.kind === 'window') {
            return (
              <line
                key={idx}
                x1={s.x1}
                y1={s.z1}
                x2={s.x2}
                y2={s.z2}
                stroke="#3b82c4"
                strokeWidth={0.16}
                strokeLinecap="butt"
                pointerEvents="none"
              />
            )
          }
          return (
            <line
              key={idx}
              x1={s.x1}
              y1={s.z1}
              x2={s.x2}
              y2={s.z2}
              stroke="#b8844c"
              strokeWidth={0.1}
              strokeDasharray="0.22 0.14"
              pointerEvents="none"
            />
          )
        })}
      </svg>
    </div>
  )
}

/**
 * Faz 3: Daire İçi Üst Başlık + İnteraktif 2D Kat Planı Haritası.
 */
export function InteriorHud() {
  const unit = useSelectedUnit()
  const project = useSimulatorStore((s) => s.project)
  const activeRoomId = useSimulatorStore((s) => s.activeRoomId)
  const timeOfDay = useSimulatorStore((s) => s.timeOfDay)
  const season = useSimulatorStore((s) => s.season)
  const exitInterior = useSimulatorStore((s) => s.exitInterior)
  const selectRoom = useSimulatorStore((s) => s.selectRoom)

  const [collapsed, setCollapsed] = useState(false)
  const [mobilePlanOpen, setMobilePlanOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const plan = useMemo(() => (unit ? getFloorPlanForLayout(unit.layout) : null), [unit])
  const visibleRooms = useMemo(() => {
    if (!plan || !unit) return []
    return unit.hasBalcony ? plan.rooms : plan.rooms.filter((r) => r.id !== 'balkon')
  }, [plan, unit])

  const facadeOrigin = useMemo<[number, number, number] | null>(() => {
    if (!unit || !project) return null
    const block = findBlock(project, unit.blockId)
    if (!block) return null
    const v = unitFacadeAnchor(block, unit, new Vector3())
    return [v.x, v.y, v.z]
  }, [unit, project])

  if (!unit || !plan) return null

  const solar = evaluateSolarState(timeOfDay, season)
  const rotY = facingToRotationY(unit.facing)
  const sunLocalDir = worldToLocalXZ(solar.lightPosition[0], solar.lightPosition[2], rotY)
  const sunlight = evaluateUnitSunlight(
    unit.facing,
    SLOT_GEOMETRY[unit.slot].side,
    timeOfDay,
    season,
    project && facadeOrigin
      ? { unitWorldOrigin: facadeOrigin, ownBlockId: unit.blockId, blocks: project.blocks }
      : undefined,
  )

  const copyInteriorLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrlFor(unit.id, true))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch (err: unknown) {
      console.warn('Pano erişimi reddedildi', err instanceof Error ? err.message : err)
    }
  }

  return (
    <>
      <header className="interior-top">
        <div className="interior-top-left">
          <button
            type="button"
            className="back-exterior-btn"
            onClick={exitInterior}
            title="Dış site görünümüne dön (ESC)"
          >
            <ArrowLeft size={15} strokeWidth={2} aria-hidden="true" />
            <span>Dış Görünüme Dön</span>
            <kbd className="cmd-kbd">ESC</kbd>
          </button>

          <div className="interior-plate">
            <div className="interior-plate-head">
              <span className="mono-kicker">
                {unit.blockId} Blok · {floorLabel(unit.floor)} · {unit.layout} · {FACING_LABEL[unit.facing]}
              </span>
              <span className={`status-pill status-${unit.status}`}>
                <i className={`dot dot-${unit.status}`} aria-hidden="true" />
                {STATUS_LABEL[unit.status]}
              </span>
            </div>
            <div className="interior-plate-title">
              <h1>Daire {unit.number}</h1>
              <span className="interior-plate-area">
                {unit.grossArea} / {unit.netArea} m²
              </span>
              {unit.status !== 'sold' && (
                <span className="interior-plate-price">{formatPrice(unit.price)}</span>
              )}
            </div>
          </div>
        </div>

        <div className="interior-top-right">
          <div className={`interior-sun-badge ${sunlight.receivingDirectSun ? 'is-sunny' : ''}`}>
            {sunlight.receivingDirectSun ? (
              <Sun size={14} strokeWidth={2} aria-hidden="true" />
            ) : (
              <CloudMoon size={14} strokeWidth={1.85} aria-hidden="true" />
            )}
            <span>{sunlight.statusText}</span>
            <span className="interior-sun-clock">{formatClock(timeOfDay)}</span>
          </div>

          <button type="button" className="interior-share-btn" onClick={copyInteriorLink}>
            {copied ? (
              <>
                <Check size={14} strokeWidth={2} aria-hidden="true" />
                <span>Kopyalandı</span>
              </>
            ) : (
              <>
                <Link2 size={14} strokeWidth={1.8} aria-hidden="true" />
                <span>İç Linki Paylaş</span>
              </>
            )}
          </button>
        </div>
      </header>

      <ViewportSwitch
        mobile={() => (
          <>
            <div className="table-collapsed-anchor">
              <button
                type="button"
                className="expand-table-btn mobile-sheet-trigger"
                onClick={() => setMobilePlanOpen(true)}
                aria-expanded={mobilePlanOpen}
                aria-haspopup="dialog"
                aria-label="Kat planını göster"
              >
                <MapIcon size={15} strokeWidth={1.8} aria-hidden="true" />
                <span>Kat Planı</span>
                <span className="expand-badge">{unit.layout}</span>
              </button>
            </div>

            <MobileSheet
              open={mobilePlanOpen}
              onClose={() => setMobilePlanOpen(false)}
              kicker="İnteraktif Kat Planı"
              title={`${unit.layout} · ${unit.netArea} m² Net`}
              headerRight={
                <FloorPlanCompass facing={unit.facing} sunLocalDir={sunLocalDir} isDaylight={solar.isDaylight} />
              }
              ariaLabel="İnteraktif 2D kat planı"
              className="mobile-sheet-blueprint"
            >
              <FloorPlanSvg
                plan={plan}
                rooms={visibleRooms}
                activeRoomId={activeRoomId}
                onSelectRoom={(id, walk) => {
                  selectRoom(id, walk)
                  setMobilePlanOpen(false)
                }}
              />
              <p className="blueprint-hint">Odaya dokun: kamerayı odakla</p>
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
                aria-label="Kat planını göster"
              >
                <MapIcon size={15} strokeWidth={1.8} aria-hidden="true" />
                <span>Kat Planı</span>
                <span className="expand-badge">{unit.layout}</span>
              </button>
            </div>
          ) : (
            <aside className="blueprint-card arch-card" aria-label="İnteraktif 2D kat planı">
              <div className="card-head">
                <div>
                  <p className="mono-kicker">İnteraktif Kat Planı</p>
                  <h2>
                    {unit.layout} · {unit.netArea} m² Net
                  </h2>
                </div>
                <div className="bp-head-actions">
                  <FloorPlanCompass facing={unit.facing} sunLocalDir={sunLocalDir} isDaylight={solar.isDaylight} />
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setCollapsed(true)}
                    aria-label="Kat planını gizle"
                    title="Gizle"
                  >
                    <PanelLeftClose size={16} strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              <FloorPlanSvg
                plan={plan}
                rooms={visibleRooms}
                activeRoomId={activeRoomId}
                onSelectRoom={(id, walk) => selectRoom(id, walk)}
              />

              <p className="blueprint-hint">Odaya tıkla: odaklan · Çift tıkla: 1. şahıs yürü</p>
            </aside>
          )
        }
      />
    </>
  )
}

/**
 * Faz 3: Alt Sol Yüzen İç Mekân Kontrol Dock'u (Maket / 1. Şahıs geçişi + hızlı oda kısayolları).
 */
export function InteriorControlDock() {
  const unit = useSelectedUnit()
  const mode = useSimulatorStore((s) => s.interiorCameraMode)
  const activeRoomId = useSimulatorStore((s) => s.activeRoomId)
  const setInteriorCameraMode = useSimulatorStore((s) => s.setInteriorCameraMode)
  const selectRoom = useSimulatorStore((s) => s.selectRoom)

  const plan = useMemo(() => (unit ? getFloorPlanForLayout(unit.layout) : null), [unit])
  const visibleRooms = useMemo(() => {
    if (!plan || !unit) return []
    return unit.hasBalcony ? plan.rooms : plan.rooms.filter((r) => r.id !== 'balkon')
  }, [plan, unit])

  if (!unit || !plan) return null

  return (
    <div className="interior-dock-wrap">
      {mode === 'walk' && (
        <div className="walk-hint" role="note">
          <span>WASD / Oklar: Yürü</span>
          <span>·</span>
          <span>Sürükle: Etrafa Bak</span>
          <span>·</span>
          <span>Zemine Tıkla: Oda Değiştir</span>
        </div>
      )}

      <div className="arch-dock interior-dock" role="toolbar" aria-label="İç mekân gezinti kontrolleri">
        <div className="dock-group" role="group" aria-label="Kamera modu">
          <button
            type="button"
            className={`dock-pill ${mode === 'dollhouse' ? 'is-on' : ''}`}
            aria-pressed={mode === 'dollhouse'}
            onClick={() => setInteriorCameraMode('dollhouse')}
          >
            <Box size={14} strokeWidth={1.85} aria-hidden="true" />
            <span>Maket Bakışı</span>
          </button>
          <button
            type="button"
            className={`dock-pill ${mode === 'walk' ? 'is-on' : ''}`}
            aria-pressed={mode === 'walk'}
            onClick={() => setInteriorCameraMode('walk')}
          >
            <Footprints size={14} strokeWidth={1.85} aria-hidden="true" />
            <span>İçeride Yürü</span>
          </button>
        </div>

        <span className="dock-sep" aria-hidden="true" />

        <div className="dock-group room-chips" role="group" aria-label="Odalar">
          {visibleRooms.map((room) => (
            <button
              key={room.id}
              type="button"
              className={`dock-pill ${activeRoomId === room.id ? 'is-on' : ''}`}
              aria-pressed={activeRoomId === room.id}
              onClick={() => selectRoom(room.id)}
              title={`${room.name} (${room.area} m²)`}
            >
              {compactRoomChipLabel(room)}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
