import { useGLTF } from '@react-three/drei'
import { useEffect, useMemo } from 'react'
import type { Object3D } from 'three'
import type { FurnitureSpec } from '../domain/floorPlans'
import {
  type FlowInteriorTextures,
  INTERIOR_KIT_GLB,
  type PreparedInteriorKit,
  prepareInteriorKit,
} from './interiorAssets'

interface BlenderFurnitureLayerProps {
  items: FurnitureSpec[]
  flowTextures: FlowInteriorTextures
  onKitReady: (kit: PreparedInteriorKit | null) => void
}

/**
 * Blender 5.3 ile üretilen heykelsi iç mekân mobilya & galeri kiti (`interior-kit.glb`).
 * Yalnızca kullanıcı bir dairenin içine girdiğinde talep üzerine yüklenir.
 */
export function BlenderFurnitureLayer({ items, flowTextures, onKitReady }: BlenderFurnitureLayerProps) {
  const gltf = useGLTF(INTERIOR_KIT_GLB)
  const kit = useMemo(() => prepareInteriorKit(gltf.scene, flowTextures), [gltf.scene, flowTextures])

  useEffect(() => {
    onKitReady(kit)
    return () => {
      onKitReady(null)
      for (const m of kit.clonedMaterials) m.dispose()
    }
  }, [kit, onKitReady])

  const instances = useMemo(() => {
    const out: Array<{ spec: FurnitureSpec; object: Object3D }> = []
    for (const spec of items) {
      const proto = kit.assets.get(spec.kind)
      if (!proto) continue
      out.push({ spec, object: proto.clone(true) })
    }
    return out
  }, [items, kit])

  return (
    <group>
      {instances.map(({ spec, object }) => {
        const s = spec.scale ?? 1
        return (
          <primitive
            key={spec.id}
            object={object}
            position={[spec.x, spec.y ?? 0, spec.z]}
            rotation={[0, spec.rotY, 0]}
            scale={s}
          />
        )
      })}
    </group>
  )
}
