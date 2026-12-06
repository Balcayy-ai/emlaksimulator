import { Vector3 } from 'three'

export interface ProjectedLabelEntry {
  el: HTMLElement
  world: Vector3
}

/**
 * 3D dünya noktalarını DOM katmanına izdüşüren hafif kayıt defteri.
 * drei <Html> yerine kullanılır: ek React root açmaz (React 19 StrictMode hatasız),
 * z-index'i sahne katmanı içinde tutar ve frame içinde sıfır tahsis yapar.
 */
const entries = new Map<string, ProjectedLabelEntry>()

export function registerProjectedLabel(id: string, el: HTMLElement, x: number, y: number, z: number): void {
  const existing = entries.get(id)
  if (existing) {
    existing.el = el
    existing.world.set(x, y, z)
  } else {
    entries.set(id, { el, world: new Vector3(x, y, z) })
  }
}

export function unregisterProjectedLabel(id: string): void {
  entries.delete(id)
}

export function getProjectedLabels(): IterableIterator<ProjectedLabelEntry> {
  return entries.values()
}
