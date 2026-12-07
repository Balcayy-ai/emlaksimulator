import { Line } from '@react-three/drei'
import { useMemo } from 'react'
import { useSimulatorStore } from '../store/useSimulatorStore'
import { evaluateSolarState, sampleSunPathArc } from './solar'

const ARC_RADIUS = 118

/**
 * İsteğe bağlı 3D Güneş Yayı ve Mevsim Yörüngesi görselleştiricisi.
 * Seçili mevsimin doğu → güney öğle → batı yörüngesini ve güneşin anlık konumunu 3D gösterir.
 */
export function SunPathArc() {
  const show = useSimulatorStore((s) => s.showSunPath)
  const season = useSimulatorStore((s) => s.season)
  const timeOfDay = useSimulatorStore((s) => s.timeOfDay)

  const arcPoints = useMemo(() => sampleSunPathArc(season, ARC_RADIUS), [season])
  const horizonRing = useMemo(() => {
    const pts: Array<[number, number, number]> = []
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2
      pts.push([Math.cos(a) * ARC_RADIUS, 0.6, Math.sin(a) * ARC_RADIUS])
    }
    return pts
  }, [])

  if (!show) return null

  const solar = evaluateSolarState(timeOfDay, season)
  const sunPos: [number, number, number] = [
    solar.sunDirection[0] * ARC_RADIUS,
    solar.sunDirection[1] * ARC_RADIUS,
    solar.sunDirection[2] * ARC_RADIUS,
  ]

  return (
    <group>
      {/* Ufuk pusula çemberi */}
      <Line points={horizonRing} color="#9aa4b2" transparent opacity={0.35} lineWidth={1.2} />

      {/* Seçili mevsimin güneş yayı */}
      {arcPoints.length >= 2 && (
        <Line points={arcPoints} color="#f5b952" transparent opacity={0.85} lineWidth={2.2} />
      )}

      {/* Anlık güneş küresi ve yere düşen azimut çizgisi */}
      {solar.sunElevationDeg > 0 && (
        <>
          <mesh position={sunPos} raycast={() => null}>
            <sphereGeometry args={[3.2, 20, 16]} />
            <meshBasicMaterial color={solar.lightColor} toneMapped={false} />
          </mesh>
          <Line
            points={[sunPos, [sunPos[0], 0.6, sunPos[2]]]}
            color="#f5b952"
            transparent
            opacity={0.4}
            lineWidth={1}
            dashed
            dashSize={3}
            gapSize={2}
          />
        </>
      )}
    </group>
  )
}
