import { useEffect, useState } from 'react'
import { useKeyboardShortcuts, useProjectLoader, useUrlSync } from './app/hooks'
import { SceneOverlay } from './scene/SceneOverlay'
import { SimulatorCanvas } from './scene/SimulatorCanvas'
import { useSimulatorStore } from './store/useSimulatorStore'
import { CommandPalette } from './ui/CommandPalette'
import { ControlBar } from './ui/ControlBar'
import { SolarPanel } from './ui/SolarPanel'
import { TopBar } from './ui/TopBar'
import { UnitDetailPanel } from './ui/UnitDetailPanel'
import { UnitTable } from './ui/UnitTable'

export default function App() {
  useProjectLoader()
  useUrlSync()
  useKeyboardShortcuts()

  const [commandOpen, setCommandOpen] = useState(false)
  const loadState = useSimulatorStore((s) => s.loadState)
  const loadError = useSimulatorStore((s) => s.loadError)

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
      <div className="canvas-layer">
        <SimulatorCanvas />
      </div>
      <SceneOverlay />
      <div className="ui-layer">
        <TopBar onOpenSearch={() => setCommandOpen(true)} />
        <UnitTable />
        <UnitDetailPanel />
        <footer className="bottom-bar">
          <ControlBar />
          <SolarPanel />
        </footer>
      </div>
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
