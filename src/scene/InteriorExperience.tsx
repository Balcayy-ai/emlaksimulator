import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import type { Camera, Scene, WebGLRenderer } from 'three'
import { useSimulatorStore } from '../store/useSimulatorStore'
import { InteriorCameraRig } from './InteriorCameraRig'
import { InteriorScene } from './InteriorScene'

function prepareInteriorFrame(gl: WebGLRenderer, scene: Scene, camera: Camera): void {
  // İlk bakış dönüşünde ani shader derleme takılmasını önlemek için tüm programları önceden derle.
  gl.compile(scene, camera)
  gl.shadowMap.needsUpdate = true
}

interface InteriorExperienceProps {
  liveHourRef: React.MutableRefObject<number>
}

/**
 * Lazy-loaded (talep üzerine yüklenen) daire içi 3D paket girişi.
 * Shader derleme + gölge haritası + ilk kare tamamlandığında yükleme perdesini kapatır.
 */
export default function InteriorExperience({ liveHourRef }: InteriorExperienceProps) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const selectedUnitId = useSimulatorStore((s) => s.selectedUnitId)
  const setInteriorReady = useSimulatorStore((s) => s.setInteriorReady)

  useEffect(() => {
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      prepareInteriorFrame(gl, scene, camera)
      raf2 = requestAnimationFrame(() => {
        setInteriorReady()
      })
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
    }
  }, [gl, scene, camera, selectedUnitId, setInteriorReady])

  return (
    <>
      <InteriorScene liveHourRef={liveHourRef} />
      <InteriorCameraRig />
    </>
  )
}
