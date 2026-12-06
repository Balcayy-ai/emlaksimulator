import { useKeyboardShortcuts, useProjectLoader, useUrlSync } from './app/hooks'
import { SceneOverlay } from './scene/SceneOverlay'
import { SimulatorCanvas } from './scene/SimulatorCanvas'
import { useSimulatorStore } from './store/useSimulatorStore'
import { ControlBar } from './ui/ControlBar'
import { TopBar } from './ui/TopBar'
import { UnitDetailPanel } from './ui/UnitDetailPanel'
import { UnitTable } from './ui/UnitTable'

export default function App() {
  useProjectLoader()
  useUrlSync()
  useKeyboardShortcuts()
  const loadState = useSimulatorStore((s) => s.loadState)
  const loadError = useSimulatorStore((s) => s.loadError)

  return (
    <div className="app">
      <div className="canvas-layer">
        <SimulatorCanvas />
      </div>
      <SceneOverlay />
      <div className="ui-layer">
        <TopBar />
        <UnitTable />
        <UnitDetailPanel />
        <ControlBar />
      </div>
      {loadState === 'loading' && <div className="overlay-msg">Proje yükleniyor…</div>}
      {loadState === 'error' && (
        <div className="overlay-msg is-error" role="alert">
          {loadError}
        </div>
      )}
    </div>
  )
}
