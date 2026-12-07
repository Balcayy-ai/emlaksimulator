import { useEffect } from 'react'
import { projectRepository } from '../data/projectRepository'
import type { UnitId } from '../domain/types'
import { parseUnitQuery } from '../domain/units'
import { useSimulatorStore } from '../store/useSimulatorStore'

const DEFAULT_PROJECT_ID = 'vadi-rezidans'
const UNIT_PARAM = 'daire'
const MODE_PARAM = 'mod'

/** Projeyi repository'den yükler; URL'deki ?daire=D-20(&mod=ic) parametrelerini uygular. */
export function useProjectLoader() {
  useEffect(() => {
    let cancelled = false
    const { startLoading, setProject, setLoadError, selectUnit, enterInterior } = useSimulatorStore.getState()
    startLoading()
    projectRepository
      .getProject(DEFAULT_PROJECT_ID)
      .then((project) => {
        if (cancelled) return
        setProject(project)
        const params = new URLSearchParams(window.location.search)
        const fromUrl = params.get(UNIT_PARAM)
        const id = fromUrl ? parseUnitQuery(fromUrl) : null
        if (id) {
          selectUnit(id)
          if (params.get(MODE_PARAM) === 'ic') enterInterior(id)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Proje yüklenemedi')
      })
    return () => {
      cancelled = true
    }
  }, [])
}

export function shareUrlFor(id: UnitId, interior = false): string {
  const url = new URL(window.location.href)
  url.searchParams.set(UNIT_PARAM, id)
  if (interior) url.searchParams.set(MODE_PARAM, 'ic')
  else url.searchParams.delete(MODE_PARAM)
  return url.toString()
}

/** Seçim ve görünüm modu değiştikçe adres çubuğunu günceller. */
export function useUrlSync() {
  const selectedUnitId = useSimulatorStore((s) => s.selectedUnitId)
  const viewMode = useSimulatorStore((s) => s.viewMode)
  const ready = useSimulatorStore((s) => s.loadState === 'ready')
  useEffect(() => {
    if (!ready) return
    const url = new URL(window.location.href)
    if (selectedUnitId) {
      url.searchParams.set(UNIT_PARAM, selectedUnitId)
      if (viewMode === 'interior') url.searchParams.set(MODE_PARAM, 'ic')
      else url.searchParams.delete(MODE_PARAM)
    } else {
      url.searchParams.delete(UNIT_PARAM)
      url.searchParams.delete(MODE_PARAM)
    }
    window.history.replaceState(null, '', url)
  }, [selectedUnitId, viewMode, ready])
}

export function useKeyboardShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (e.key === 'Escape') {
        const st = useSimulatorStore.getState()
        if (st.viewMode === 'interior') st.exitInterior()
        else st.selectUnit(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
