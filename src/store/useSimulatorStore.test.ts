import { beforeEach, describe, expect, it } from 'vitest'
import { createSampleProject } from '../data/sampleProject'
import { useSimulatorStore, visibleFloorCountFor } from './useSimulatorStore'

describe('useSimulatorStore', () => {
  beforeEach(() => {
    useSimulatorStore.setState({
      loadState: 'idle',
      loadError: null,
      project: null,
      unitsById: new Map(),
      activeBlockId: null,
      hoveredUnitId: null,
      selectedUnitId: null,
      cutawayEnabled: false,
      blockFocusRequest: 0,
      overviewRequest: 0,
    })
    useSimulatorStore.getState().setProject(createSampleProject())
  })

  it('seçilen daire aktif bloğu da senkronize eder', () => {
    useSimulatorStore.getState().selectUnit('D-20')
    const state = useSimulatorStore.getState()
    expect(state.selectedUnitId).toBe('D-20')
    expect(state.activeBlockId).toBe('D')
  })

  it('geçersiz daire kimliğini reddeder', () => {
    useSimulatorStore.getState().selectUnit('Z-999')
    expect(useSimulatorStore.getState().selectedUnitId).toBeNull()
  })

  it('focusBlock seçili daireyi temizler ve odak sayacını artırır', () => {
    useSimulatorStore.getState().selectUnit('D-20')
    useSimulatorStore.getState().focusBlock('B')
    const state = useSimulatorStore.getState()
    expect(state.activeBlockId).toBe('B')
    expect(state.selectedUnitId).toBeNull()
    expect(state.blockFocusRequest).toBe(1)
  })

  it('visibleFloorCountFor varsayılan olarak tüm katları korur, kat kesiti açılınca yalnızca seçili bloğu keser', () => {
    useSimulatorStore.getState().selectUnit('D-20') // 4. kat
    // Varsayılan (cutawayEnabled: false): bina tam kalır
    expect(visibleFloorCountFor(useSimulatorStore.getState(), 'D', 12)).toBe(12)

    useSimulatorStore.getState().setCutaway(true)
    const s = useSimulatorStore.getState()
    expect(visibleFloorCountFor(s, 'D', 12)).toBe(5) // 0..4. kat görünür
    expect(visibleFloorCountFor(s, 'A', 8)).toBe(8) // diğer bloklar tam
  })

  it('enterInterior ve exitInterior iç gezinti durumunu ve aktif odayı yönetir', () => {
    useSimulatorStore.getState().enterInterior('B-29')
    let s = useSimulatorStore.getState()
    expect(s.viewMode).toBe('interior')
    expect(s.interiorLoading).toBe(true)
    expect(s.selectedUnitId).toBe('B-29')
    expect(s.activeRoomId).toBe('salon')
    expect(s.interiorCameraMode).toBe('dollhouse')

    useSimulatorStore.getState().setInteriorReady()
    expect(useSimulatorStore.getState().interiorLoading).toBe(false)

    useSimulatorStore.getState().selectRoom('ebeveyn', true)
    s = useSimulatorStore.getState()
    expect(s.activeRoomId).toBe('ebeveyn')
    expect(s.interiorCameraMode).toBe('walk')

    useSimulatorStore.getState().exitInterior()
    s = useSimulatorStore.getState()
    expect(s.viewMode).toBe('exterior')
    expect(s.interiorLoading).toBe(false)
    expect(s.selectedUnitId).toBe('B-29')
  })
})
