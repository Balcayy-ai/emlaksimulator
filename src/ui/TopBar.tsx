import { useState, type FormEvent } from 'react'
import { parseUnitQuery } from '../domain/units'
import { useSimulatorStore } from '../store/useSimulatorStore'

export function TopBar() {
  const project = useSimulatorStore((s) => s.project)
  const selectUnit = useSimulatorStore((s) => s.selectUnit)
  const unitsById = useSimulatorStore((s) => s.unitsById)
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const id = parseUnitQuery(query)
    if (!id) {
      setError('Örnek: D 20 veya D Blok 20')
      return
    }
    if (!unitsById.has(id)) {
      setError(`${id.replace('-', ' Blok · Daire ')} bulunamadı`)
      return
    }
    setError(null)
    selectUnit(id)
  }

  return (
    <header className="topbar panel">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          Bi
        </span>
        <div>
          <h1>{project?.name ?? 'Emlak Simülatörü'}</h1>
          <p>{project ? `${project.location} · Teslim ${project.deliveryDate}` : 'Yükleniyor…'}</p>
        </div>
      </div>

      <form className="search" onSubmit={onSubmit} role="search">
        <label htmlFor="unit-search" className="sr-only">
          Daire ara
        </label>
        <input
          id="unit-search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setError(null)
          }}
          placeholder="Daire ara: D 20"
          autoComplete="off"
          aria-invalid={error !== null}
          aria-describedby={error ? 'unit-search-error' : undefined}
        />
        <button type="submit">Git</button>
        {error && (
          <span id="unit-search-error" className="search-error" role="alert">
            {error}
          </span>
        )}
      </form>
    </header>
  )
}
