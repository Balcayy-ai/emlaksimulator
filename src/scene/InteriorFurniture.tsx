import type { FurnitureSpec } from '../domain/floorPlans'
import { type InteriorMaterialPalette, SHARED_INTERIOR_GEOM } from './interiorAssets'

interface FurnitureItemProps {
  spec: FurnitureSpec
  palette: InteriorMaterialPalette
}

/**
 * Paylaşımlı geometri & materyal havuzu kullanan çağdaş mimari mobilya seti.
 * Yalnızca ana kütleler gölge atar; küçük dekoratif parçalar shadow-pass yükünü şişirmez.
 */
export function FurnitureItem({ spec, palette: P }: FurnitureItemProps) {
  const s = spec.scale ?? 1
  return (
    <group position={[spec.x, 0, spec.z]} rotation={[0, spec.rotY, 0]} scale={s}>
      {renderPiece(spec.kind, P)}
    </group>
  )
}

function renderPiece(kind: FurnitureSpec['kind'], P: InteriorMaterialPalette) {
  const G = SHARED_INTERIOR_GEOM

  switch (kind) {
    case 'rug':
      return <mesh position={[0, 0.015, 0]} scale={[3.3, 0.025, 2.4]} geometry={G.box} material={P.rug} receiveShadow />

    case 'l_sofa':
      return (
        <group>
          <mesh position={[0, 0.24, 0]} scale={[2.75, 0.36, 0.96]} geometry={G.box} material={P.boucle} castShadow receiveShadow />
          <mesh position={[-0.9, 0.24, 0.92]} scale={[0.96, 0.36, 1.0]} geometry={G.box} material={P.boucle} castShadow receiveShadow />
          <mesh position={[0, 0.58, -0.38]} scale={[2.75, 0.44, 0.22]} geometry={G.box} material={P.boucleAlt} castShadow receiveShadow />
          <mesh position={[1.28, 0.44, 0]} scale={[0.18, 0.32, 0.96]} geometry={G.box} material={P.boucleAlt} receiveShadow />
          <mesh position={[-1.28, 0.44, 0.46]} scale={[0.18, 0.32, 1.9]} geometry={G.box} material={P.boucleAlt} receiveShadow />
          <mesh position={[-0.95, 0.56, -0.18]} rotation={[-0.2, 0.25, 0]} scale={[0.42, 0.36, 0.14]} geometry={G.box} material={P.terracotta} />
          <mesh position={[0.92, 0.56, -0.18]} rotation={[-0.18, -0.22, 0]} scale={[0.42, 0.36, 0.14]} geometry={G.box} material={P.olive} />
          <mesh position={[0, 0.05, 0]} scale={[2.65, 0.08, 0.86]} geometry={G.box} material={P.woodDark} />
        </group>
      )

    case 'sofa':
      return (
        <group>
          <mesh position={[0, 0.24, 0]} scale={[2.2, 0.36, 0.9]} geometry={G.box} material={P.boucle} castShadow receiveShadow />
          <mesh position={[0, 0.56, -0.35]} scale={[2.2, 0.42, 0.2]} geometry={G.box} material={P.boucleAlt} castShadow receiveShadow />
        </group>
      )

    case 'coffee_table':
      return (
        <group>
          <mesh position={[0, 0.36, 0]} scale={[1.15, 0.07, 0.72]} geometry={G.box} material={P.stone} castShadow receiveShadow />
          <mesh position={[-0.36, 0.17, 0]} scale={[0.12, 0.34, 0.12]} geometry={G.cyl} material={P.stoneDark} />
          <mesh position={[0.36, 0.17, 0]} scale={[0.12, 0.34, 0.12]} geometry={G.cyl} material={P.stoneDark} />
          <mesh position={[-0.22, 0.42, 0.05]} rotation={[0, 0.14, 0]} scale={[0.28, 0.04, 0.22]} geometry={G.box} material={P.charcoal} />
          <mesh position={[0.22, 0.44, -0.04]} scale={[0.095, 0.09, 0.095]} geometry={G.cyl} material={P.ceramicPot} />
        </group>
      )

    case 'tv_unit':
      return (
        <group>
          <mesh position={[0, 0.26, 0]} scale={[2.35, 0.42, 0.46]} geometry={G.box} material={P.walnut} castShadow receiveShadow />
          <mesh position={[0, 1.32, -0.18]} scale={[2.45, 1.75, 0.06]} geometry={G.box} material={P.woodMid} receiveShadow />
          <mesh position={[0, 1.28, -0.11]} scale={[1.55, 0.88, 0.045]} geometry={G.box} material={P.screenDark} />
        </group>
      )

    case 'dining_set':
      return (
        <group>
          <mesh position={[0, 0.75, 0]} scale={[1.75, 0.06, 0.92]} geometry={G.box} material={P.woodMid} castShadow receiveShadow />
          {[
            [-0.72, -0.34],
            [0.72, -0.34],
            [-0.72, 0.34],
            [0.72, 0.34],
          ].map(([lx, lz], i) => (
            <mesh key={i} position={[lx, 0.37, lz]} scale={[0.07, 0.74, 0.07]} geometry={G.box} material={P.metalDark} />
          ))}
          {[
            [-0.45, -0.58, 0],
            [0.45, -0.58, 0],
            [-0.45, 0.58, Math.PI],
            [0.45, 0.58, Math.PI],
          ].map(([cx, cz, rot], i) => (
            <group key={i} position={[cx, 0, cz]} rotation={[0, rot, 0]}>
              <mesh position={[0, 0.45, 0]} scale={[0.46, 0.06, 0.44]} geometry={G.box} material={P.boucleAlt} receiveShadow />
              <mesh position={[0, 0.68, -0.2]} scale={[0.46, 0.42, 0.06]} geometry={G.box} material={P.boucleAlt} castShadow />
              <mesh position={[0, 0.22, 0]} scale={[0.4, 0.44, 0.36]} geometry={G.box} material={P.woodDark} />
            </group>
          ))}
        </group>
      )

    case 'kitchen_counter':
      return (
        <group>
          <mesh position={[0, 0.44, 0]} scale={[3.4, 0.88, 0.64]} geometry={G.box} material={P.charcoal} castShadow receiveShadow />
          <mesh position={[0, 0.9, 0.01]} scale={[3.44, 0.05, 0.68]} geometry={G.box} material={P.stone} receiveShadow />
          <mesh position={[-0.75, 0.93, 0.02]} scale={[0.68, 0.015, 0.48]} geometry={G.box} material={P.screenDark} />
          <mesh position={[0.72, 0.93, 0.02]} scale={[0.62, 0.015, 0.44]} geometry={G.box} material={P.metalChrome} />
          <mesh position={[0, 1.98, -0.12]} scale={[3.4, 0.78, 0.38]} geometry={G.box} material={P.woodMid} castShadow receiveShadow />
          <mesh position={[0, 1.58, -0.05]} scale={[3.1, 0.025, 0.06]} geometry={G.box} material={P.kitchenLed} />
        </group>
      )

    case 'kitchen_island':
      return (
        <group>
          <mesh position={[0, 0.45, 0]} scale={[2.1, 0.9, 0.88]} geometry={G.box} material={P.anthracite} castShadow receiveShadow />
          <mesh position={[0, 0.92, 0]} scale={[2.18, 0.05, 0.96]} geometry={G.box} material={P.stone} receiveShadow />
          {[-0.55, 0.55].map((bx, i) => (
            <group key={i} position={[bx, 0, 0.62]}>
              <mesh position={[0, 0.64, 0]} scale={[0.19, 0.07, 0.19]} geometry={G.cyl} material={P.boucleAlt} />
              <mesh position={[0, 0.31, 0]} scale={[0.04, 0.62, 0.04]} geometry={G.cyl} material={P.metalDark} />
            </group>
          ))}
        </group>
      )

    case 'double_bed':
      return (
        <group>
          <mesh position={[0, 0.22, 0]} scale={[1.95, 0.34, 2.15]} geometry={G.box} material={P.stoneDark} castShadow receiveShadow />
          <mesh position={[0, 0.72, -1.04]} scale={[2.25, 1.05, 0.14]} geometry={G.box} material={P.ceramicPot} castShadow receiveShadow />
          <mesh position={[0, 0.45, 0.16]} scale={[1.86, 0.2, 1.72]} geometry={G.box} material={P.linen} receiveShadow />
          <mesh position={[0, 0.52, 0.65]} scale={[1.88, 0.12, 0.58]} geometry={G.box} material={P.linenAccent} />
          {[-0.46, 0.46].map((px, i) => (
            <mesh key={i} position={[px, 0.56, -0.74]} rotation={[0.25, 0, 0]} scale={[0.68, 0.16, 0.42]} geometry={G.box} material={P.whiteFabric} />
          ))}
          {[-1.28, 1.28].map((nx, i) => (
            <group key={i} position={[nx, 0, -0.75]}>
              <mesh position={[0, 0.24, 0]} scale={[0.48, 0.46, 0.42]} geometry={G.box} material={P.walnut} receiveShadow />
              <mesh position={[0, 0.62, 0]} scale={[0.115, 0.24, 0.115]} geometry={G.cyl} material={P.lampShade} />
            </group>
          ))}
        </group>
      )

    case 'single_bed':
      return (
        <group>
          <mesh position={[0, 0.22, 0]} scale={[1.15, 0.34, 2.05]} geometry={G.box} material={P.stoneDark} castShadow receiveShadow />
          <mesh position={[0, 0.64, -0.98]} scale={[1.2, 0.88, 0.12]} geometry={G.box} material={P.woodMid} castShadow />
          <mesh position={[0, 0.44, 0.15]} scale={[1.08, 0.18, 1.6]} geometry={G.box} material={P.linen} receiveShadow />
          <mesh position={[0, 0.54, -0.72]} rotation={[0.22, 0, 0]} scale={[0.66, 0.14, 0.38]} geometry={G.box} material={P.whiteFabric} />
        </group>
      )

    case 'wardrobe':
      return (
        <group>
          <mesh position={[0, 1.22, 0]} scale={[2.1, 2.42, 0.62]} geometry={G.box} material={P.wardrobeCream} castShadow receiveShadow />
          {[-0.52, 0, 0.52].map((dx, i) => (
            <mesh key={i} position={[dx, 1.22, 0.32]} scale={[0.02, 2.32, 0.02]} geometry={G.box} material={P.linenAccent} />
          ))}
        </group>
      )

    case 'desk_set':
      return (
        <group>
          <mesh position={[0, 0.74, 0]} scale={[1.4, 0.05, 0.68]} geometry={G.box} material={P.woodMid} castShadow receiveShadow />
          {[-0.62, 0.62].map((lx, i) => (
            <mesh key={i} position={[lx, 0.37, 0]} scale={[0.06, 0.74, 0.6]} geometry={G.box} material={P.metalDark} />
          ))}
          <mesh position={[0, 1.02, -0.18]} scale={[0.62, 0.36, 0.035]} geometry={G.box} material={P.screenDark} />
          <mesh position={[0, 0.44, 0.52]} scale={[0.48, 0.08, 0.46]} geometry={G.box} material={P.charcoal} />
          <mesh position={[0, 0.72, 0.72]} scale={[0.46, 0.52, 0.07]} geometry={G.box} material={P.charcoal} />
        </group>
      )

    case 'vanity':
      return (
        <group>
          <mesh position={[0, 0.68, 0]} scale={[1.25, 0.48, 0.52]} geometry={G.box} material={P.walnut} castShadow receiveShadow />
          <mesh position={[0, 0.94, 0]} scale={[1.28, 0.06, 0.54]} geometry={G.box} material={P.stone} />
          <mesh position={[0, 1.56, -0.22]} scale={[1.05, 0.85, 0.04]} geometry={G.box} material={P.mirror} />
          <mesh position={[0, 1.56, -0.25]} scale={[1.12, 0.92, 0.02]} geometry={G.box} material={P.mirrorGlow} />
        </group>
      )

    case 'shower':
      return (
        <group>
          <mesh position={[0, 0.04, 0]} scale={[1.15, 0.08, 1.15]} geometry={G.box} material={P.wardrobeCream} receiveShadow />
          <mesh position={[-0.56, 1.1, 0]} scale={[0.03, 2.1, 1.15]} geometry={G.box} material={P.balconyGlass} />
        </group>
      )

    case 'floor_lamp':
      return (
        <group>
          <mesh position={[0, 0.03, 0]} scale={[0.21, 0.05, 0.21]} geometry={G.cyl} material={P.metalDark} />
          <mesh position={[0, 0.92, 0]} scale={[0.022, 1.8, 0.022]} geometry={G.cyl} material={P.metalDark} />
          <mesh position={[0, 1.82, 0]} scale={[0.21, 0.3, 0.21]} geometry={G.cyl} material={P.lampShade} />
        </group>
      )

    case 'plant':
      return (
        <group>
          <mesh position={[0, 0.24, 0]} scale={[0.19, 0.46, 0.19]} geometry={G.cyl} material={P.ceramicPot} castShadow receiveShadow />
          <mesh position={[0, 0.65, 0]} scale={[0.035, 0.5, 0.035]} geometry={G.cyl} material={P.woodDark} />
          <mesh position={[0, 1.05, 0]} scale={[0.38, 0.38, 0.38]} geometry={G.ico} material={P.foliageDark} castShadow />
          <mesh position={[0.16, 1.28, -0.1]} scale={[0.25, 0.25, 0.25]} geometry={G.ico} material={P.foliageLight} />
        </group>
      )

    case 'balcony_lounge':
      return (
        <group>
          {[-1.15, 1.15].map((cx, i) => (
            <group key={i} position={[cx, 0, 0]} rotation={[0, i === 0 ? 0.35 : -0.35, 0]}>
              <mesh position={[0, 0.25, 0]} scale={[0.78, 0.26, 0.76]} geometry={G.box} material={P.boucle} castShadow receiveShadow />
              <mesh position={[0, 0.52, -0.32]} scale={[0.78, 0.38, 0.14]} geometry={G.box} material={P.walnut} />
            </group>
          ))}
          <mesh position={[0, 0.36, 0.05]} scale={[0.36, 0.06, 0.36]} geometry={G.cyl} material={P.walnut} castShadow receiveShadow />
          <mesh position={[0, 0.18, 0.05]} scale={[0.1, 0.36, 0.1]} geometry={G.cyl} material={P.metalDark} />
        </group>
      )
  }
}
