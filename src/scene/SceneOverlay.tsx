import { type ReactNode, useEffect, useMemo, useRef } from 'react'
import { Vector3 } from 'three'
import { formatPrice, STATUS_LABEL } from '../domain/filters'
import type { Block, Unit } from '../domain/types'
import { findBlock, floorLabel, unitLabel } from '../domain/units'
import { useHoveredUnit, useSelectedUnit, useSimulatorStore } from '../store/useSimulatorStore'
import { registerProjectedLabel, unregisterProjectedLabel } from './labelRegistry'
import { blockHeight, blockLocalToWorld, unitFacadeAnchor } from './layout'
import { BUILDING_DIMENSIONS as D } from './sceneConfig'

function ProjectedItem({
  id,
  position,
  children,
}: {
  id: string
  position: readonly [number, number, number]
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [x, y, z] = position

  useEffect(() => {
    const el = ref.current
    if (!el) return
    registerProjectedLabel(id, el, x, y, z)
    return () => unregisterProjectedLabel(id)
  }, [id, x, y, z])

  return (
    <div ref={ref} className="projected-item">
      {children}
    </div>
  )
}

function useUnitAnchor(unit: Unit | null): [number, number, number] | null {
  const project = useSimulatorStore((s) => s.project)
  return useMemo(() => {
    if (!unit || !project) return null
    const block = findBlock(project, unit.blockId)
    if (!block) return null
    const v = unitFacadeAnchor(block, unit, new Vector3())
    return [v.x, v.y, v.z]
  }, [unit, project])
}

function BlockBadge({ block }: { block: Block }) {
  const focusBlock = useSimulatorStore((s) => s.focusBlock)
  const activeBlockId = useSimulatorStore((s) => s.activeBlockId)
  const isSliced = useSimulatorStore((s) => {
    if (!s.cutawayEnabled || !s.selectedUnitId) return false
    return s.unitsById.get(s.selectedUnitId)?.blockId === block.id
  })

  const position = useMemo(() => {
    const v = blockLocalToWorld(block, [0, blockHeight(block) + D.coreRoofHeight + 2.6, 0], new Vector3())
    return [v.x, v.y, v.z] as [number, number, number]
  }, [block])

  if (isSliced) return null

  return (
    <ProjectedItem id={`block-${block.id}`} position={position}>
      <button
        type="button"
        className={`block-label ${activeBlockId === block.id ? 'is-active' : ''}`}
        onClick={() => focusBlock(block.id)}
        aria-label={`${block.name} odağına git`}
      >
        {block.id}
      </button>
    </ProjectedItem>
  )
}

function HoverTooltip() {
  const hovered = useHoveredUnit()
  const selectedId = useSimulatorStore((s) => s.selectedUnitId)
  const anchor = useUnitAnchor(hovered)
  if (!hovered || !anchor || hovered.id === selectedId) return null

  return (
    <ProjectedItem id="hover-tooltip" position={anchor}>
      <div className="scene-tooltip">
        <strong>{unitLabel(hovered)}</strong>
        <span>
          {floorLabel(hovered.floor)} · {hovered.layout} · {hovered.grossArea} m²
        </span>
        <span className={`status-text status-${hovered.status}`}>
          {hovered.status === 'available' ? formatPrice(hovered.price) : STATUS_LABEL[hovered.status]}
        </span>
      </div>
    </ProjectedItem>
  )
}

function SelectedPin() {
  const selected = useSelectedUnit()
  const anchor = useUnitAnchor(selected)
  if (!selected || !anchor) return null

  return (
    <ProjectedItem id="selected-pin" position={anchor}>
      <div className="scene-pin">
        <span>{selected.blockId}</span>
        {selected.number}
      </div>
    </ProjectedItem>
  )
}

/**
 * 3D sahnenin hemen üstünde, UI panellerinin altında (z-index: 2) duran etiket katmanı.
 * Canvas içindeki `LabelProjector` her frame koordinatları bu elemanlara yazar.
 */
export function SceneOverlay() {
  const viewMode = useSimulatorStore((s) => s.viewMode)
  const blocks = useSimulatorStore((s) => s.project?.blocks)
  if (viewMode !== 'exterior') return null
  return (
    <div className="scene-overlay" aria-hidden={false}>
      {blocks?.map((b) => <BlockBadge key={b.id} block={b} />)}
      <HoverTooltip />
      <SelectedPin />
    </div>
  )
}
