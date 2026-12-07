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
  uniform float uNightGlow;
  varying vec3 vWorldDir;

  const float PI = 3.14159265;

  float hash31(vec3 p) {
    p = fract(p * vec3(443.8975, 397.2973, 491.1871));
    p += dot(p.zxy, p.yxz + 19.19);
    return fract(p.x * p.y * p.z);
  }

  // Rayleigh faz fonksiyonu: 3 / (16 * pi) * (1 + cos^2(theta))
  float rayleighPhase(float cosTheta) {
    return 0.0596831 * (1.0 + cosTheta * cosTheta);
  }

  // Cornette-Shanks Mie ileri saçılım faz fonksiyonu (g = 0.78)
  float miePhase(float cosTheta, float g) {
    float g2 = g * g;
    float num = 3.0 * (1.0 - g2) * (1.0 + cosTheta * cosTheta);
    float den = 8.0 * PI * (2.0 + g2) * pow(max(1.0 + g2 - 2.0 * g * cosTheta, 0.001), 1.5);
    return num / den;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    vec3 sunDir = normalize(uSunDir);
    float h = clamp(dir.y, 0.0, 1.0);

    // Rayleigh ufuktan tepeye atmosferik derinlik gradyanı
    float opticalGrad = pow(h, 0.48);
    vec3 col = mix(uHorizon, uZenith, opticalGrad);

    // Güneş ufuk üstündeyken Rayleigh + Mie ileri saçılım + kenar kararmalı güneş diski
    float sunVis = smoothstep(-0.06, 0.07, sunDir.y);
    float cosTheta = dot(dir, sunDir);
    float rScatter = rayleighPhase(cosTheta) * 1.45 * (1.0 - opticalGrad * 0.55);
    float mHalo = min(miePhase(cosTheta, 0.78), 4.5) * 0.28;
    float disc = smoothstep(0.9987, 0.9995, cosTheta) * 2.8;
    col += uSunColor * (rScatter * 0.14 + mHalo + disc) * sunVis;

    // Alçak güneşte batı/doğu ufkunda sıcak atmosfer kemeri
    float lowSun = smoothstep(-0.08, 0.05, sunDir.y) * (1.0 - smoothstep(0.10, 0.42, sunDir.y));
    float horizonBand = exp(-abs(dir.y) * 9.5) * pow(max(cosTheta, 0.0), 2.0);
    col += uSunColor * horizonBand * lowSun * 0.45;

    // Gece ufukta hafif sodyum şehir parıltısı (blender-time-of-day fizik kuralı)
    float cityGlow = exp(-max(dir.y, 0.0) * 12.0) * uNightGlow;
    col += vec3(0.24, 0.15, 0.09) * cityGlow * 0.42;

    // Gece yıldız alanı
    if (uStarFactor > 0.02 && dir.y > 0.06) {
      vec3 cell = floor(dir * 175.0);
      float rnd = hash31(cell);
      if (rnd > 0.995) {
        float star = smoothstep(0.995, 0.9998, rnd) * smoothstep(0.06, 0.30, dir.y);
        col += vec3(0.84, 0.91, 1.0) * star * uStarFactor * 0.9;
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
  material.uniforms.uNightGlow.value = solar.exteriorLampFactor
}

export function createSkyMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new Color('#467ec4') },
      uHorizon: { value: new Color('#ebe7df') },
      uSunDir: { value: new Vector3(0.3, 0.9, 0.3) },
      uSunColor: { value: new Color('#fffaf0') },
      uStarFactor: { value: 0 },
      uNightGlow: { value: 0 },
    },
  })
}

export function useSkyMaterial(): ShaderMaterial {
  return useMemo(() => createSkyMaterial(), [])
}
