import { useMemo } from 'react'
import { BackSide, Color, ShaderMaterial, Vector3 } from 'three'
import type { SolarFrameState } from './solar'

const VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const FRAG = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uStarFactor;
  varying vec3 vWorldDir;

  float hash31(vec3 p) {
    p = fract(p * vec3(443.8975, 397.2973, 491.1871));
    p += dot(p.zxy, p.yxz + 19.19);
    return fract(p.x * p.y * p.z);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, 0.0, 1.0);

    // Rayleigh benzeri ufuktan tepeye yumuşak geçiş
    float grad = pow(h, 0.52);
    vec3 col = mix(uHorizon, uZenith, grad);

    // Güneş ufuk saçılması (Mie halesi) + güneş diski
    float sunVis = smoothstep(-0.08, 0.08, uSunDir.y);
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float glow = pow(sunDot, 7.0) * 0.32 * sunVis;
    float tightGlow = pow(sunDot, 96.0) * 0.55 * sunVis;
    float disc = smoothstep(0.9986, 0.9995, sunDot) * 2.2 * sunVis;
    col += uSunColor * (glow + tightGlow + disc);

    // Gece ince yıldız alanı (yalnızca ufkun üstünde)
    if (uStarFactor > 0.02 && dir.y > 0.06) {
      vec3 cell = floor(dir * 165.0);
      float rnd = hash31(cell);
      if (rnd > 0.9955) {
        float star = smoothstep(0.9955, 0.9998, rnd) * smoothstep(0.06, 0.32, dir.y);
        col += vec3(0.85, 0.91, 1.0) * star * uStarFactor * 0.85;
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`

export function syncSkyMaterial(material: ShaderMaterial, solar: SolarFrameState): void {
  ;(material.uniforms.uZenith.value as Color).set(solar.skyZenith)
  ;(material.uniforms.uHorizon.value as Color).set(solar.skyHorizon)
  ;(material.uniforms.uSunDir.value as Vector3).set(
    solar.sunDirection[0],
    solar.sunDirection[1],
    solar.sunDirection[2],
  )
  ;(material.uniforms.uSunColor.value as Color).set(solar.lightColor)
  material.uniforms.uStarFactor.value = solar.starFactor
}

export function createSkyMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new Color('#5689c7') },
      uHorizon: { value: new Color('#ede9e2') },
      uSunDir: { value: new Vector3(0.4, 0.8, 0.4) },
      uSunColor: { value: new Color('#fffaf0') },
      uStarFactor: { value: 0 },
    },
  })
}

export function useSkyMaterial(): ShaderMaterial {
  return useMemo(() => createSkyMaterial(), [])
}
