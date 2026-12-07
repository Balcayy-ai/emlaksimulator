import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import type { WebGLRenderer } from 'three'
import { useSimulatorStore } from '../store/useSimulatorStore'
import { InteriorCameraRig } from './InteriorCameraRig'
import { InteriorScene } from './InteriorScene'

function invalidateShadowMap(gl: WebGLRenderer): void {
  gl.shadowMap.needsUpdate = true
}

interface InteriorExperienceProps {
  liveHourRef: React.MutableRefObject<number>
}

/**
 * Lazy-loaded (talep üzerine yüklenen) daire içi 3D paket girişi.
 * İlk kare + gölge haritası hazır olduğunda yükleme perdesini (interiorLoading) kapatır.
 */
export default function InteriorExperience({ liveHourRef }: InteriorExperienceProps) {
  const gl = useThree((s) => s.gl)
  const selectedUnitId = useSimulatorStore((s) => s.selectedUnitId)
  const setInteriorReady = useSimulatorStore((s) => s.setInteriorReady)

  useEffect(() => {
    invalidateShadowMap(gl)
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      invalidateShadowMap(gl)
      raf2 = requestAnimationFrame(() => {
        setInteriorReady()
      })
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
    }
  }, [gl, selectedUnitId, setInteriorReady])

  return (
    <>
      <InteriorScene liveHourRef={liveHourRef} />
      <InteriorCameraRig />
    </>
  )
}
