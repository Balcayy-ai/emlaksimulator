import { useEffect } from 'react'
import { projectRepository } from '../data/projectRepository'
import type { UnitId } from '../domain/types'
import { parseUnitQuery } from '../domain/units'
import { useSimulatorStore } from '../store/useSimulatorStore'

const DEFAULT_PROJECT_ID = 'bi-yasam-evleri'
const UNIT_PARAM = 'daire'

/** Projeyi repository'den yükler; URL'deki ?daire=D-20 parametresini seçime uygular. */
export function useProjectLoader() {
  useEffect(() => {
    let cancelled = false
    const { startLoading, setProject, setLoadError, selectUnit } = useSimulatorStore.getState()
    startLoading()
    projectRepository
      .getProject(DEFAULT_PROJECT_ID)
      .then((project) => {
        if (cancelled) return
        setProject(project)
        const fromUrl = new URLSearchParams(window.location.search).get(UNIT_PARAM)
        const id = fromUrl ? parseUnitQuery(fromUrl) : null
        if (id) selectUnit(id)
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Proje yüklenemedi')
      })
    return () => {
      cancelled = true
    }
  }, [])
}

export function shareUrlFor(id: UnitId): string {
  const url = new URL(window.location.href)
  url.searchParams.set(UNIT_PARAM, id)
  return url.toString()
}

/** Seçim değiştikçe adres çubuğunu günceller (sayfa geçmişi şişirmeden). */
export function useUrlSync() {
  const selectedUnitId = useSimulatorStore((s) => s.selectedUnitId)
  const ready = useSimulatorStore((s) => s.loadState === 'ready')
  useEffect(() => {
    if (!ready) return
    const url = new URL(window.location.href)
    if (selectedUnitId) url.searchParams.set(UNIT_PARAM, selectedUnitId)
    else url.searchParams.delete(UNIT_PARAM)
    window.history.replaceState(null, '', url)
  }, [selectedUnitId, ready])
}

export function useKeyboardShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (e.key === 'Escape') useSimulatorStore.getState().selectUnit(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
