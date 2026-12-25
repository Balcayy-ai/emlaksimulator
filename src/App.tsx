import { lazy, Suspense, useEffect, useState } from 'react'
import { useKeyboardShortcuts, useProjectLoader, useUrlSync } from './app/hooks'
import { floorLabel } from './domain/units'
import { SceneOverlay } from './scene/SceneOverlay'
import { SimulatorCanvas } from './scene/SimulatorCanvas'
import { useSelectedUnit, useSimulatorStore } from './store/useSimulatorStore'
import { CommandPalette } from './ui/CommandPalette'
import { ControlBar } from './ui/ControlBar'
import { SolarPanel } from './ui/SolarPanel'
import { TopBar } from './ui/TopBar'
import { UnitDetailPanel } from './ui/UnitDetailPanel'
import { UnitTable } from './ui/UnitTable'

const LazyInteriorHud = lazy(() =>
  import('./ui/InteriorHud').then((m) => ({ default: m.InteriorHud })),
)
const LazyInteriorControlDock = lazy(() =>
  import('./ui/InteriorHud').then((m) => ({ default: m.InteriorControlDock })),
)

function InteriorLoadingOverlay() {
  const unit = useSelectedUnit()
  const interiorLoading = useSimulatorStore((s) => s.interiorLoading)
  const viewMode = useSimulatorStore((s) => s.viewMode)

  if (viewMode !== 'interior' || !interiorLoading) return null

  return (
    <div className="interior-loader" role="status" aria-live="polite">
      <div className="interior-loader-card">
        <div className="interior-spinner" aria-hidden="true" />
        <div className="interior-loader-copy">
          {unit && (
            <span className="mono-kicker">
              {unit.blockId} Blok · {floorLabel(unit.floor)} · {unit.layout}
            </span>
          )}
          <strong>{unit ? `Daire ${unit.number} hazırlanıyor…` : 'İç mekân hazırlanıyor…'}</strong>
          <span>3D oda geometrisi ve güneş ışığı tek daire için yükleniyor</span>
        </div>
      </div>
    </div>
  )
}

function UrlSyncBridge() {
  useUrlSync()
  return null
}

export default function App() {
  useProjectLoader()
  useKeyboardShortcuts()

  const [commandOpen, setCommandOpen] = useState(false)
  const loadState = useSimulatorStore((s) => s.loadState)
  const loadError = useSimulatorStore((s) => s.loadError)
  const viewMode = useSimulatorStore((s) => s.viewMode)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="app">
      <UrlSyncBridge />
      <div className="canvas-layer">
        <SimulatorCanvas />
      </div>
      <SceneOverlay />
      <div className={`ui-layer ${viewMode === 'interior' ? 'is-interior' : ''}`}>
        {viewMode === 'exterior' ? (
          <>
            <TopBar onOpenSearch={() => setCommandOpen(true)} />
            <UnitTable />
            <UnitDetailPanel />
          </>
        ) : (
          <Suspense fallback={null}>
            <LazyInteriorHud />
          </Suspense>
        )}
        <footer className="bottom-bar">
          {viewMode === 'exterior' ? (
            <ControlBar />
          ) : (
            <Suspense fallback={null}>
              <LazyInteriorControlDock />
            </Suspense>
          )}
          <SolarPanel />
        </footer>
      </div>
      <InteriorLoadingOverlay />
      {commandOpen && <CommandPalette onClose={() => setCommandOpen(false)} />}
      {loadState === 'loading' && <div className="overlay-msg">Proje hazırlanıyor…</div>}
      {loadState === 'error' && (
        <div className="overlay-msg is-error" role="alert">
          {loadError}
        </div>
      )}
    </div>
  )
}
