import { create } from 'zustand'
import { EMPTY_FILTER, type UnitFilter } from '../domain/filters'
import type { Project, Unit, UnitId } from '../domain/types'
import { indexUnits } from '../domain/units'

export type LoadState = 'idle' | 'loading' | 'ready' | 'error'

/** İleride 'interior' (daire içi gezinti) eklenecek. */
export type ViewMode = 'exterior'

/** Sahne gün saati / aydınlatma modu. */
export type LightingMode = 'day' | 'golden' | 'evening'

interface SimulatorState {
  loadState: LoadState
  loadError: string | null
  project: Project | null
  unitsById: Map<UnitId, Unit>

  viewMode: ViewMode
  lightingMode: LightingMode
  /** Tabloda açık olan / kameranın odaklandığı blok. */
  activeBlockId: string | null
  hoveredUnitId: UnitId | null
  selectedUnitId: UnitId | null
  /** Seçili dairenin üstündeki katları gizle (isteğe bağlı kat kesiti, varsayılan kapalı). */
  cutawayEnabled: boolean
  filter: UnitFilter
  /** Artan sayaçlar: aynı hedefe tekrar odaklanabilmeyi sağlar. */
  blockFocusRequest: number
  overviewRequest: number

  startLoading: () => void
  setProject: (project: Project) => void
  setLoadError: (message: string) => void
  hoverUnit: (id: UnitId | null) => void
  selectUnit: (id: UnitId | null) => void
  focusBlock: (blockId: string) => void
  setCutaway: (enabled: boolean) => void
  setLightingMode: (mode: LightingMode) => void
  setFilter: (patch: Partial<UnitFilter>) => void
  resetFilter: () => void
  requestOverview: () => void
}

export const useSimulatorStore = create<SimulatorState>()((set, get) => ({
  loadState: 'idle',
  loadError: null,
  project: null,
  unitsById: new Map(),
  viewMode: 'exterior',
  lightingMode: 'day',
  activeBlockId: null,
  hoveredUnitId: null,
  selectedUnitId: null,
  cutawayEnabled: false,
  filter: EMPTY_FILTER,
  blockFocusRequest: 0,
  overviewRequest: 0,

  startLoading: () => set({ loadState: 'loading', loadError: null }),
  setProject: (project) =>
    set({
      project,
      unitsById: indexUnits(project),
      activeBlockId: project.blocks[0]?.id ?? null,
      loadState: 'ready',
      loadError: null,
    }),
  setLoadError: (message) => set({ loadState: 'error', loadError: message }),

  hoverUnit: (id) => {
    if (get().hoveredUnitId !== id) set({ hoveredUnitId: id })
  },
  selectUnit: (id) => {
    if (id === null) {
      set({ selectedUnitId: null })
      return
    }
    const unit = get().unitsById.get(id)
    if (!unit) return
    set({ selectedUnitId: id, activeBlockId: unit.blockId })
  },
  focusBlock: (blockId) => {
    const exists = get().project?.blocks.some((b) => b.id === blockId)
    if (!exists) return
    set((s) => ({
      activeBlockId: blockId,
      selectedUnitId: null,
      blockFocusRequest: s.blockFocusRequest + 1,
    }))
  },
  setCutaway: (enabled) => set({ cutawayEnabled: enabled }),
  setLightingMode: (lightingMode) => set({ lightingMode }),
  setFilter: (patch) => set((s) => ({ filter: { ...s.filter, ...patch } })),
  resetFilter: () => set({ filter: EMPTY_FILTER }),
  requestOverview: () => set((s) => ({ selectedUnitId: null, overviewRequest: s.overviewRequest + 1 })),
}))

/** Seçili daire nesnesi (yoksa null). */
export function useSelectedUnit(): Unit | null {
  return useSimulatorStore((s) => (s.selectedUnitId ? (s.unitsById.get(s.selectedUnitId) ?? null) : null))
}

export function useHoveredUnit(): Unit | null {
  return useSimulatorStore((s) => (s.hoveredUnitId ? (s.unitsById.get(s.hoveredUnitId) ?? null) : null))
}

/**
 * Bu blokta kaç kat görünür olmalı?
 * Kat kesiti aktifse ve bu blokta bir daire seçiliyse, seçili kattan yukarıdaki katlar kesilir.
 */
export function visibleFloorCountFor(
  state: Pick<SimulatorState, 'cutawayEnabled' | 'selectedUnitId' | 'unitsById'>,
  blockId: string,
  totalFloors: number,
): number {
  if (!state.cutawayEnabled || !state.selectedUnitId) return totalFloors
  const selected = state.unitsById.get(state.selectedUnitId)
  if (!selected || selected.blockId !== blockId) return totalFloors
  return Math.min(totalFloors, selected.floor + 1)
}
