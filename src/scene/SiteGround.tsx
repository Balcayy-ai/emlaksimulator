import { useLayoutEffect, useRef } from 'react'
import { type InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three'
import { SCENE_COLORS } from './sceneConfig'

/** Site zemini, yollar ve basit peyzaj. Etkileşimsiz; Blender aşamasında SITE_* olarak değişecek. */

const SITE = { minX: -46, maxX: 46, minZ: -50, maxZ: 42 }

interface Strip {
  x: number
  z: number
  w: number
  d: number
}

const ROADS: Strip[] = [
  { x: 0, z: 49, w: 180, d: 10 }, // ana cadde (ön)
  { x: 0, z: -3, w: 92, d: 6 }, // site içi yatay yol
  { x: 0, z: -4, w: 6, d: 92 }, // site içi dikey yol
]

const GRASS: Strip[] = [
  { x: -24, z: 19, w: 36, d: 34 },
  { x: 24, z: 19, w: 36, d: 34 },
  { x: -24, z: -27, w: 36, d: 38 },
  { x: 24, z: -27, w: 36, d: 38 },
]

function treePositions(): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (let x = -42; x <= 42; x += 7) out.push([x, 42.5])
  for (let z = -44; z <= 36; z += 8) {
    if (z > -9 && z < 3) continue
    out.push([-5, z], [5, z])
  }
  out.push([-40, 3], [40, 3], [-40, -45], [40, -45], [-10, -45], [10, -45], [-42, 36], [42, 36])
  return out
}

const TREES = treePositions()
const tmpMatrix = new Matrix4()
const tmpPos = new Vector3()
const tmpQuat = new Quaternion()
const tmpScale = new Vector3()

export function SiteGround() {
  const trunkRef = useRef<InstancedMesh>(null)
  const foliageRef = useRef<InstancedMesh>(null)

  useLayoutEffect(() => {
    const trunk = trunkRef.current
    const foliage = foliageRef.current
    if (!trunk || !foliage) return

    for (let i = 0; i < TREES.length; i++) {
      const [x, z] = TREES[i]
      tmpMatrix.makeTranslation(x, 1.2, z)
      trunk.setMatrixAt(i, tmpMatrix)

      const s = 0.85 + ((i * 37) % 10) / 25
      tmpPos.set(x, 3.6, z)
      tmpScale.setScalar(s)
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale)
      foliage.setMatrixAt(i, tmpMatrix)
    }
    trunk.instanceMatrix.needsUpdate = true
    trunk.computeBoundingSphere()
    foliage.instanceMatrix.needsUpdate = true
    foliage.computeBoundingSphere()
  }, [])

  return (
    <group name="SITE_GROUND">
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[600, 600]} />
        <meshStandardMaterial color={SCENE_COLORS.ground} roughness={1} />
      </mesh>

      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[(SITE.minX + SITE.maxX) / 2, -0.01, (SITE.minZ + SITE.maxZ) / 2]}
        receiveShadow
      >
        <planeGeometry args={[SITE.maxX - SITE.minX, SITE.maxZ - SITE.minZ]} />
        <meshStandardMaterial color={SCENE_COLORS.sitePad} roughness={1} />
      </mesh>

      {GRASS.map((g, i) => (
        <mesh key={`g${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[g.x, 0, g.z]} receiveShadow>
          <planeGeometry args={[g.w, g.d]} />
          <meshStandardMaterial color={SCENE_COLORS.grass} roughness={1} />
        </mesh>
      ))}

      {ROADS.map((r, i) => (
        <mesh key={`r${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[r.x, 0.01, r.z]} receiveShadow>
          <planeGeometry args={[r.w, r.d]} />
          <meshStandardMaterial color={SCENE_COLORS.road} roughness={0.95} />
        </mesh>
      ))}

      <instancedMesh
        ref={trunkRef}
        name="SITE_TREES_TRUNK"
        args={[undefined, undefined, TREES.length]}
        castShadow
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.18, 0.25, 2.4, 6]} />
        <meshStandardMaterial color={SCENE_COLORS.trunk} roughness={1} />
      </instancedMesh>
      <instancedMesh
        ref={foliageRef}
        name="SITE_TREES_FOLIAGE"
        args={[undefined, undefined, TREES.length]}
        castShadow
        frustumCulled={false}
      >
        <icosahedronGeometry args={[1.7, 0]} />
        <meshStandardMaterial color={SCENE_COLORS.foliage} roughness={0.9} flatShading />
      </instancedMesh>
    </group>
  )
}
