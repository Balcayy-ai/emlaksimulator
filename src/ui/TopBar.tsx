import { Maximize2, Minimize2, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSimulatorStore } from '../store/useSimulatorStore'

interface TopBarProps {
  onOpenSearch: () => void
}

/**
 * Editoryal, parçalı üst katman: ağır tam-genişlik bar yerine sol üstte proje künyesi,
 * sağ üstte 21st.dev tarzı hızlı arama tetikleyicisi ve sunum tam-ekran tuşu durur.
 */
export function TopBar({ onOpenSearch }: TopBarProps) {
  const project = useSimulatorStore((s) => s.project)
  const [isFullscreen, setIsFullscreen] = useState(false)

  const summary = useMemo(() => {
    const units = project?.units ?? []
    return {
      available: units.filter((u) => u.status === 'available').length,
      total: units.length,
    }
  }, [project])

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch (err: unknown) {
      console.warn('Tam ekran geçişi desteklenmiyor', err instanceof Error ? err.message : err)
    }
  }

  return (
    <header className="topbar">
      <div className="residence-plate">
        <div className="residence-kicker">
          <span className="live-dot" aria-hidden="true" />
          <span>{summary.available} Müsait Konut</span>
          <span className="kicker-sep" aria-hidden="true">
            /
          </span>
          <span>{project?.deliveryDate ?? '2027'}</span>
        </div>
        <h1 className="residence-title">{project?.name ?? 'Vadi Rezidans'}</h1>
        <p className="residence-meta">
          {project ? `${project.location} · ${project.blocks.length} Blok · ${summary.total} Konut` : 'Yükleniyor…'}
        </p>
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className="cmd-trigger"
          onClick={onOpenSearch}
          aria-label="Hızlı daire ara (Komut + K)"
        >
          <Search size={15} strokeWidth={1.8} aria-hidden="true" />
          <span className="cmd-trigger-text">Daire ara · D 20</span>
          <kbd className="cmd-kbd">⌘K</kbd>
        </button>

        <button
          type="button"
          className="surface-icon-btn"
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Tam ekrandan çık' : 'Ofis sunumu: Tam ekran'}
          aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
        >
          {isFullscreen ? <Minimize2 size={15} strokeWidth={1.75} /> : <Maximize2 size={15} strokeWidth={1.75} />}
        </button>
      </div>
    </header>
  )
}
