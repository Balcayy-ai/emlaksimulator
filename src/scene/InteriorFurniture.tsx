import type { Texture } from 'three'
import type { FurnitureSpec } from '../domain/floorPlans'

interface FurnitureItemProps {
  spec: FurnitureSpec
  lampIntensity: number
  rugMap: Texture
}

/**
 * Çağdaş İskandinav / lüks rezidans mimari mobilya seti.
 * Her parça gerçek insan ölçeğinde (metre) ve gölge atacak/alacak şekilde tasarlanmıştır.
 */
export function FurnitureItem({ spec, lampIntensity, rugMap }: FurnitureItemProps) {
  const s = spec.scale ?? 1
  return (
    <group position={[spec.x, 0, spec.z]} rotation={[0, spec.rotY, 0]} scale={s}>
      {renderPiece(spec.kind, lampIntensity, rugMap)}
    </group>
  )
}

function renderPiece(kind: FurnitureSpec['kind'], lampIntensity: number, rugMap: Texture) {
  switch (kind) {
    case 'rug':
      return (
        <mesh position={[0, 0.015, 0]} receiveShadow>
          <boxGeometry args={[3.3, 0.025, 2.4]} />
          <meshStandardMaterial map={rugMap} roughness={0.96} />
        </mesh>
      )

    case 'l_sofa':
      return (
        <group>
          {/* Ana oturma kütlesi (bukle krem) */}
          <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.75, 0.36, 0.96]} />
            <meshStandardMaterial color="#e6dfd4" roughness={0.9} />
          </mesh>
          {/* L uzanma köşesi */}
          <mesh position={[-0.9, 0.24, 0.92]} castShadow receiveShadow>
            <boxGeometry args={[0.96, 0.36, 1.0]} />
            <meshStandardMaterial color="#e6dfd4" roughness={0.9} />
          </mesh>
          {/* Sırt dayama */}
          <mesh position={[0, 0.58, -0.38]} castShadow receiveShadow>
            <boxGeometry args={[2.75, 0.44, 0.22]} />
            <meshStandardMaterial color="#ddd4c6" roughness={0.92} />
          </mesh>
          {/* Kolçaklar */}
          <mesh position={[1.28, 0.44, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.18, 0.32, 0.96]} />
            <meshStandardMaterial color="#ddd4c6" roughness={0.92} />
          </mesh>
          <mesh position={[-1.28, 0.44, 0.46]} castShadow receiveShadow>
            <boxGeometry args={[0.18, 0.32, 1.9]} />
            <meshStandardMaterial color="#ddd4c6" roughness={0.92} />
          </mesh>
          {/* Vurgu kırlentler (terakota & zeytin yeşili) */}
          <mesh position={[-0.95, 0.56, -0.18]} rotation={[-0.2, 0.25, 0]} castShadow>
            <boxGeometry args={[0.42, 0.36, 0.14]} />
            <meshStandardMaterial color="#b26b54" roughness={0.88} />
          </mesh>
          <mesh position={[0.92, 0.56, -0.18]} rotation={[-0.18, -0.22, 0]} castShadow>
            <boxGeometry args={[0.42, 0.36, 0.14]} />
            <meshStandardMaterial color="#5c765c" roughness={0.88} />
          </mesh>
          {/* Ceviz ahşap baza */}
          <mesh position={[0, 0.05, 0]} castShadow>
            <boxGeometry args={[2.65, 0.08, 0.86]} />
            <meshStandardMaterial color="#5c4028" roughness={0.65} />
          </mesh>
        </group>
      )

    case 'sofa':
      return (
        <group>
          <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.2, 0.36, 0.9]} />
            <meshStandardMaterial color="#e6dfd4" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.56, -0.35]} castShadow receiveShadow>
            <boxGeometry args={[2.2, 0.42, 0.2]} />
            <meshStandardMaterial color="#ddd4c6" roughness={0.92} />
          </mesh>
        </group>
      )

    case 'coffee_table':
      return (
        <group>
          {/* Traverten orta sehpa tablası */}
          <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.15, 0.07, 0.72]} />
            <meshStandardMaterial color="#efeae0" roughness={0.52} />
          </mesh>
          <mesh position={[-0.36, 0.17, 0]} castShadow>
            <cylinderGeometry args={[0.11, 0.13, 0.34, 12]} />
            <meshStandardMaterial color="#dcd5c9" roughness={0.68} />
          </mesh>
          <mesh position={[0.36, 0.17, 0]} castShadow>
            <cylinderGeometry args={[0.11, 0.13, 0.34, 12]} />
            <meshStandardMaterial color="#dcd5c9" roughness={0.68} />
          </mesh>
          {/* Dekoratif kitap & seramik kase */}
          <mesh position={[-0.22, 0.42, 0.05]} rotation={[0, 0.14, 0]} castShadow>
            <boxGeometry args={[0.28, 0.04, 0.22]} />
            <meshStandardMaterial color="#272c35" roughness={0.6} />
          </mesh>
          <mesh position={[0.22, 0.44, -0.04]} castShadow>
            <cylinderGeometry args={[0.11, 0.07, 0.09, 12]} />
            <meshStandardMaterial color="#c9b89d" roughness={0.5} />
          </mesh>
        </group>
      )

    case 'tv_unit':
      return (
        <group>
          {/* Ceviz TV konsolu */}
          <mesh position={[0, 0.26, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.35, 0.42, 0.46]} />
            <meshStandardMaterial color="#6e4b30" roughness={0.62} />
          </mesh>
          {/* Ahşap çıtalı arka duvar paneli */}
          <mesh position={[0, 1.32, -0.18]} castShadow receiveShadow>
            <boxGeometry args={[2.45, 1.75, 0.06]} />
            <meshStandardMaterial color="#865d3b" roughness={0.65} />
          </mesh>
          {/* 65" minimalist koyu TV ekranı */}
          <mesh position={[0, 1.28, -0.11]} castShadow>
            <boxGeometry args={[1.55, 0.88, 0.045]} />
            <meshStandardMaterial color="#14171c" roughness={0.14} metalness={0.55} />
          </mesh>
        </group>
      )

    case 'dining_set':
      return (
        <group>
          {/* Meşe yemek masası */}
          <mesh position={[0, 0.75, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.75, 0.06, 0.92]} />
            <meshStandardMaterial color="#7e5838" roughness={0.55} />
          </mesh>
          {[
            [-0.72, -0.34],
            [0.72, -0.34],
            [-0.72, 0.34],
            [0.72, 0.34],
          ].map(([lx, lz], i) => (
            <mesh key={i} position={[lx, 0.37, lz]} castShadow>
              <boxGeometry args={[0.07, 0.74, 0.07]} />
              <meshStandardMaterial color="#25282e" roughness={0.45} metalness={0.5} />
            </mesh>
          ))}
          {/* 4 sandalye */}
          {[
            [-0.45, -0.58, 0],
            [0.45, -0.58, 0],
            [-0.45, 0.58, Math.PI],
            [0.45, 0.58, Math.PI],
          ].map(([cx, cz, rot], i) => (
            <group key={i} position={[cx, 0, cz]} rotation={[0, rot, 0]}>
              <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.46, 0.06, 0.44]} />
                <meshStandardMaterial color="#dfd8cb" roughness={0.85} />
              </mesh>
              <mesh position={[0, 0.68, -0.2]} castShadow>
                <boxGeometry args={[0.46, 0.42, 0.06]} />
                <meshStandardMaterial color="#dfd8cb" roughness={0.85} />
              </mesh>
              <mesh position={[0, 0.22, 0]} castShadow>
                <boxGeometry args={[0.4, 0.44, 0.36]} />
                <meshStandardMaterial color="#4e3824" roughness={0.7} />
              </mesh>
            </group>
          ))}
        </group>
      )

    case 'kitchen_counter':
      return (
        <group>
          {/* Alt mat antrasit mutfak dolapları */}
          <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
            <boxGeometry args={[3.4, 0.88, 0.64]} />
            <meshStandardMaterial color="#2a2d33" roughness={0.52} />
          </mesh>
          {/* Mermer tezgah */}
          <mesh position={[0, 0.9, 0.01]} castShadow receiveShadow>
            <boxGeometry args={[3.44, 0.05, 0.68]} />
            <meshStandardMaterial color="#f2eee6" roughness={0.28} />
          </mesh>
          {/* İndüksiyon ocak & eviye */}
          <mesh position={[-0.75, 0.93, 0.02]}>
            <boxGeometry args={[0.68, 0.015, 0.48]} />
            <meshStandardMaterial color="#111317" roughness={0.1} metalness={0.6} />
          </mesh>
          <mesh position={[0.72, 0.93, 0.02]}>
            <boxGeometry args={[0.62, 0.015, 0.44]} />
            <meshStandardMaterial color="#a6adb6" roughness={0.25} metalness={0.8} />
          </mesh>
          {/* Üst ahşap kapaklı dolaplar */}
          <mesh position={[0, 1.98, -0.12]} castShadow receiveShadow>
            <boxGeometry args={[3.4, 0.78, 0.38]} />
            <meshStandardMaterial color="#8d6541" roughness={0.58} />
          </mesh>
          {/* Tezgah altı sıcak LED şerit */}
          <mesh position={[0, 1.58, -0.05]}>
            <boxGeometry args={[3.1, 0.025, 0.06]} />
            <meshStandardMaterial
              color="#fff1d2"
              emissive="#ffbe66"
              emissiveIntensity={0.6 + lampIntensity * 2.4}
            />
          </mesh>
        </group>
      )

    case 'kitchen_island':
      return (
        <group>
          <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.1, 0.9, 0.88]} />
            <meshStandardMaterial color="#343840" roughness={0.52} />
          </mesh>
          <mesh position={[0, 0.92, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.18, 0.05, 0.96]} />
            <meshStandardMaterial color="#f2eee6" roughness={0.25} />
          </mesh>
          {/* 2 bar taburesi */}
          {[-0.55, 0.55].map((bx, i) => (
            <group key={i} position={[bx, 0, 0.62]}>
              <mesh position={[0, 0.64, 0]} castShadow>
                <cylinderGeometry args={[0.19, 0.18, 0.07, 14]} />
                <meshStandardMaterial color="#d9cfc0" roughness={0.82} />
              </mesh>
              <mesh position={[0, 0.31, 0]} castShadow>
                <cylinderGeometry args={[0.04, 0.04, 0.62, 8]} />
                <meshStandardMaterial color="#1f2228" roughness={0.4} metalness={0.7} />
              </mesh>
            </group>
          ))}
        </group>
      )

    case 'double_bed':
      return (
        <group>
          {/* Döşemeli karyola & yatak başlığı */}
          <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.95, 0.34, 2.15]} />
            <meshStandardMaterial color="#cdc4b6" roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.72, -1.04]} castShadow receiveShadow>
            <boxGeometry args={[2.25, 1.05, 0.14]} />
            <meshStandardMaterial color="#beb4a4" roughness={0.9} />
          </mesh>
          {/* Keten yorgan ve yastıklar */}
          <mesh position={[0, 0.45, 0.16]} castShadow receiveShadow>
            <boxGeometry args={[1.86, 0.2, 1.72]} />
            <meshStandardMaterial color="#f6f3ee" roughness={0.92} />
          </mesh>
          <mesh position={[0, 0.52, 0.65]} castShadow>
            <boxGeometry args={[1.88, 0.12, 0.58]} />
            <meshStandardMaterial color="#9e876e" roughness={0.9} />
          </mesh>
          {[-0.46, 0.46].map((px, i) => (
            <mesh key={i} position={[px, 0.56, -0.74]} rotation={[0.25, 0, 0]} castShadow>
              <boxGeometry args={[0.68, 0.16, 0.42]} />
              <meshStandardMaterial color="#ffffff" roughness={0.9} />
            </mesh>
          ))}
          {/* 2 ceviz komodin + sıcak başucu abajuru */}
          {[-1.28, 1.28].map((nx, i) => (
            <group key={i} position={[nx, 0, -0.75]}>
              <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.48, 0.46, 0.42]} />
                <meshStandardMaterial color="#6e4b30" roughness={0.62} />
              </mesh>
              <mesh position={[0, 0.62, 0]} castShadow>
                <cylinderGeometry args={[0.1, 0.13, 0.24, 12]} />
                <meshStandardMaterial
                  color="#fff3db"
                  emissive="#ffbd63"
                  emissiveIntensity={0.25 + lampIntensity * 2.2}
                />
              </mesh>
            </group>
          ))}
        </group>
      )

    case 'single_bed':
      return (
        <group>
          <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.15, 0.34, 2.05]} />
            <meshStandardMaterial color="#cfc8bc" roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.64, -0.98]} castShadow>
            <boxGeometry args={[1.2, 0.88, 0.12]} />
            <meshStandardMaterial color="#87613f" roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.44, 0.15]} castShadow receiveShadow>
            <boxGeometry args={[1.08, 0.18, 1.6]} />
            <meshStandardMaterial color="#eef0f2" roughness={0.92} />
          </mesh>
          <mesh position={[0, 0.54, -0.72]} rotation={[0.22, 0, 0]} castShadow>
            <boxGeometry args={[0.66, 0.14, 0.38]} />
            <meshStandardMaterial color="#ffffff" roughness={0.9} />
          </mesh>
        </group>
      )

    case 'wardrobe':
      return (
        <group>
          <mesh position={[0, 1.22, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.1, 2.42, 0.62]} />
            <meshStandardMaterial color="#eae4da" roughness={0.64} />
          </mesh>
          {[-0.52, 0, 0.52].map((dx, i) => (
            <mesh key={i} position={[dx, 1.22, 0.32]}>
              <boxGeometry args={[0.02, 2.32, 0.02]} />
              <meshStandardMaterial color="#8a8174" roughness={0.5} />
            </mesh>
          ))}
        </group>
      )

    case 'desk_set':
      return (
        <group>
          <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.4, 0.05, 0.68]} />
            <meshStandardMaterial color="#86603e" roughness={0.56} />
          </mesh>
          {[-0.62, 0.62].map((lx, i) => (
            <mesh key={i} position={[lx, 0.37, 0]} castShadow>
              <boxGeometry args={[0.06, 0.74, 0.6]} />
              <meshStandardMaterial color="#23262d" roughness={0.45} metalness={0.55} />
            </mesh>
          ))}
          {/* Monitör + ofis sandalyesi */}
          <mesh position={[0, 1.02, -0.18]} castShadow>
            <boxGeometry args={[0.62, 0.36, 0.035]} />
            <meshStandardMaterial color="#181c24" roughness={0.2} metalness={0.5} />
          </mesh>
          <mesh position={[0, 0.44, 0.52]} castShadow>
            <boxGeometry args={[0.48, 0.08, 0.46]} />
            <meshStandardMaterial color="#2e333c" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.72, 0.72]} castShadow>
            <boxGeometry args={[0.46, 0.52, 0.07]} />
            <meshStandardMaterial color="#2e333c" roughness={0.8} />
          </mesh>
        </group>
      )

    case 'vanity':
      return (
        <group>
          {/* Banyo mermer lavabo dolabı + arka aydınlatmalı ayna */}
          <mesh position={[0, 0.68, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.25, 0.48, 0.52]} />
            <meshStandardMaterial color="#7b583a" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.94, 0]} castShadow>
            <boxGeometry args={[1.28, 0.06, 0.54]} />
            <meshStandardMaterial color="#f5f2eb" roughness={0.22} />
          </mesh>
          <mesh position={[0, 1.56, -0.22]}>
            <boxGeometry args={[1.05, 0.85, 0.04]} />
            <meshStandardMaterial color="#d4e1ec" roughness={0.05} metalness={0.85} />
          </mesh>
          <mesh position={[0, 1.56, -0.25]}>
            <boxGeometry args={[1.12, 0.92, 0.02]} />
            <meshStandardMaterial
              color="#fff4db"
              emissive="#ffca7a"
              emissiveIntensity={0.45 + lampIntensity * 1.8}
            />
          </mesh>
        </group>
      )

    case 'shower':
      return (
        <group>
          <mesh position={[0, 0.04, 0]} receiveShadow>
            <boxGeometry args={[1.15, 0.08, 1.15]} />
            <meshStandardMaterial color="#e8e5de" roughness={0.35} />
          </mesh>
          <mesh position={[-0.56, 1.1, 0]}>
            <boxGeometry args={[0.03, 2.1, 1.15]} />
            <meshStandardMaterial color="#9fc3d9" transparent opacity={0.32} roughness={0.06} depthWrite={false} />
          </mesh>
        </group>
      )

    case 'floor_lamp':
      return (
        <group>
          <mesh position={[0, 0.03, 0]} castShadow>
            <cylinderGeometry args={[0.2, 0.22, 0.05, 16]} />
            <meshStandardMaterial color="#1f2228" roughness={0.35} metalness={0.75} />
          </mesh>
          <mesh position={[0, 0.92, 0]} castShadow>
            <cylinderGeometry args={[0.02, 0.025, 1.8, 10]} />
            <meshStandardMaterial color="#1f2228" roughness={0.35} metalness={0.75} />
          </mesh>
          <mesh position={[0, 1.82, 0]}>
            <cylinderGeometry args={[0.18, 0.24, 0.3, 16]} />
            <meshStandardMaterial
              color="#fff5e0"
              emissive="#ffbf66"
              emissiveIntensity={0.3 + lampIntensity * 3.0}
            />
          </mesh>
        </group>
      )

    case 'plant':
      return (
        <group>
          <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.22, 0.16, 0.46, 14]} />
            <meshStandardMaterial color="#c9c0b2" roughness={0.78} />
          </mesh>
          <mesh position={[0, 0.65, 0]} castShadow>
            <cylinderGeometry args={[0.03, 0.04, 0.5, 6]} />
            <meshStandardMaterial color="#5c422c" roughness={0.9} />
          </mesh>
          <mesh position={[0, 1.05, 0]} castShadow>
            <icosahedronGeometry args={[0.38, 1]} />
            <meshStandardMaterial color="#497044" roughness={0.86} flatShading />
          </mesh>
          <mesh position={[0.16, 1.28, -0.1]} castShadow>
            <icosahedronGeometry args={[0.25, 1]} />
            <meshStandardMaterial color="#588250" roughness={0.86} flatShading />
          </mesh>
        </group>
      )

    case 'balcony_lounge':
      return (
        <group>
          {[-1.15, 1.15].map((cx, i) => (
            <group key={i} position={[cx, 0, 0]} rotation={[0, i === 0 ? 0.35 : -0.35, 0]}>
              <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.78, 0.26, 0.76]} />
                <meshStandardMaterial color="#e6dfd2" roughness={0.88} />
              </mesh>
              <mesh position={[0, 0.52, -0.32]} castShadow>
                <boxGeometry args={[0.78, 0.38, 0.14]} />
                <meshStandardMaterial color="#6e4b30" roughness={0.68} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.36, 0.05]} castShadow receiveShadow>
            <cylinderGeometry args={[0.38, 0.32, 0.06, 16]} />
            <meshStandardMaterial color="#7a5436" roughness={0.62} />
          </mesh>
          <mesh position={[0, 0.18, 0.05]} castShadow>
            <cylinderGeometry args={[0.06, 0.14, 0.36, 10]} />
            <meshStandardMaterial color="#23272e" roughness={0.45} metalness={0.6} />
          </mesh>
        </group>
      )
  }
}
