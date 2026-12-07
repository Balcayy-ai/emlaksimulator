import { Color, MathUtils } from 'three'
import type { Facing } from '../domain/types'

/**
 * Fiziksel 24 saatlik güneş ve atmosfer motoru (Kuzey Yarımküre ~40°N — Ankara/İstanbul).
 *
 * Koordinat eksenleri (docs/BLENDER_CONTRACT.md):
 *   +X = Doğu  (güneş doğuşu ~05:45)
 *   +Z = Güney (öğle tepesi ~12:45, ~64° yükseklik)
 *   -X = Batı  (güneş batışı ~19:45)
 *   -Z = Kuzey
 *   +Y = Yukarı
 */

export type SolarPresetId = 'morning' | 'noon' | 'lateAfternoon' | 'evening'

export interface SolarPreset {
  id: SolarPresetId
  label: string
  hour: number
  shortTime: string
}

export const SOLAR_PRESETS: readonly SolarPreset[] = [
  { id: 'morning', label: 'Sabah', hour: 8.25, shortTime: '08:15' },
  { id: 'noon', label: 'Öğle', hour: 13.0, shortTime: '13:00' },
  { id: 'lateAfternoon', label: 'Akşama Doğru', hour: 17.75, shortTime: '17:45' },
  { id: 'evening', label: 'Akşam', hour: 21.5, shortTime: '21:30' },
] as const

/** 1 dakikada (60 sn) tam 24 saat geçer = 0.4 saat / saniye. */
export const HOURS_PER_SECOND = 24 / 60

export const SUNRISE_HOUR = 5.75
export const SUNSET_HOUR = 19.75
export const SOLAR_NOON_HOUR = (SUNRISE_HOUR + SUNSET_HOUR) / 2 // 12.75

export interface SolarFrameState {
  hour: number
  /** Gündüz ilerleyişi: -1..+1 (gece), 0..1 (gündoğumundan günbatımına). */
  sunElevationRad: number
  /** Güneş pusula açısı (derece, 0=Kuzey, 90=Doğu, 180=Güney, 270=Batı). */
  sunAzimuthDeg: number
  isDaylight: boolean
  /** Ana gölge atan ışık konumu (gündüz güneş, gece ay). */
  lightPosition: [number, number, number]
  /** Gökyüzü kubbesi için normalize güneş yönü. */
  sunDirection: [number, number, number]
  lightColor: string
  lightIntensity: number
  hemiSkyColor: string
  hemiGroundColor: string
  hemiIntensity: number
  bounceColor: string
  bounceIntensity: number
  skyZenith: string
  skyHorizon: string
  fogColor: string
  /** Sahne IBL yansıma/ortam yoğunluğu (gündüz 0.95, gece 0.14). */
  envIntensity: number
  /** 0 = gündüz kapalı, 1 = gece tam sıcak iç pencere ışığı. */
  interiorGlowFactor: number
  /** 0 = gündüz kapalı, 1 = gece tam sokak/havuz/lobi ışığı. */
  exteriorLampFactor: number
  exposure: number
  /** Yıldız görünürlüğü (0..1). */
  starFactor: number
}

interface ColorKeyframe {
  h: number
  zenith: string
  horizon: string
  fog: string
  light: string
  hemiSky: string
  hemiGround: string
  bounce: string
  lightIntensity: number
  hemiIntensity: number
  bounceIntensity: number
  exposure: number
}

const KEYFRAMES: readonly ColorKeyframe[] = [
  {
    h: 0.0,
    zenith: '#0a101d',
    horizon: '#172236',
    fog: '#141d2e',
    light: '#94b5e8',
    hemiSky: '#4e6890',
    hemiGround: '#151b26',
    bounce: '#293954',
    lightIntensity: 0.72,
    hemiIntensity: 0.48,
    bounceIntensity: 0.2,
    exposure: 1.08,
  },
  {
    h: 4.8,
    zenith: '#131d33',
    horizon: '#313d59',
    fog: '#28334a',
    light: '#9db8e0',
    hemiSky: '#60769c',
    hemiGround: '#1f2633',
    bounce: '#3c4c6b',
    lightIntensity: 0.68,
    hemiIntensity: 0.5,
    bounceIntensity: 0.22,
    exposure: 1.06,
  },
  {
    h: 6.2,
    zenith: '#4f73a6',
    horizon: '#f2b88a',
    fog: '#ebd0b9',
    light: '#ffad69',
    hemiSky: '#ffd9b8',
    hemiGround: '#82776c',
    bounce: '#8eb2e0',
    lightIntensity: 1.75,
    hemiIntensity: 0.62,
    bounceIntensity: 0.35,
    exposure: 1.0,
  },
  {
    h: 8.25,
    zenith: '#6492c9',
    horizon: '#ebe5db',
    fog: '#ece6dc',
    light: '#ffebd0',
    hemiSky: '#fff4e3',
    hemiGround: '#a8a296',
    bounce: '#b6d0ed',
    lightIntensity: 2.35,
    hemiIntensity: 0.72,
    bounceIntensity: 0.42,
    exposure: 1.0,
  },
  {
    h: 13.0,
    zenith: '#5689c7',
    horizon: '#ede9e2',
    fog: '#eeeae2',
    light: '#fffaf0',
    hemiSky: '#ffffff',
    hemiGround: '#beb9ad',
    bounce: '#c8def5',
    lightIntensity: 2.65,
    hemiIntensity: 0.78,
    bounceIntensity: 0.45,
    exposure: 0.98,
  },
  {
    h: 16.5,
    zenith: '#5d88bf',
    horizon: '#efe3d3',
    fog: '#ece1d2',
    light: '#ffe1b8',
    hemiSky: '#ffeed9',
    hemiGround: '#a69c8f',
    bounce: '#aec8e8',
    lightIntensity: 2.45,
    hemiIntensity: 0.7,
    bounceIntensity: 0.4,
    exposure: 1.0,
  },
  {
    h: 18.0,
    zenith: '#3e5d8f',
    horizon: '#eda774',
    fog: '#e2bfa2',
    light: '#ff9c54',
    hemiSky: '#ffc799',
    hemiGround: '#75685f',
    bounce: '#7898c9',
    lightIntensity: 2.2,
    hemiIntensity: 0.58,
    bounceIntensity: 0.34,
    exposure: 1.02,
  },
  {
    h: 19.6,
    zenith: '#1e2c4a',
    horizon: '#8a5d58',
    fog: '#494252',
    light: '#ff8a5c',
    hemiSky: '#7d6e87',
    hemiGround: '#2f2c36',
    bounce: '#4c5c82',
    lightIntensity: 0.95,
    hemiIntensity: 0.48,
    bounceIntensity: 0.25,
    exposure: 1.05,
  },
  {
    h: 21.0,
    zenith: '#0d1424',
    horizon: '#1b273d',
    fog: '#172133',
    light: '#94b5e8',
    hemiSky: '#526c94',
    hemiGround: '#161d29',
    bounce: '#2b3b57',
    lightIntensity: 0.74,
    hemiIntensity: 0.48,
    bounceIntensity: 0.22,
    exposure: 1.08,
  },
  {
    h: 24.0,
    zenith: '#0a101d',
    horizon: '#172236',
    fog: '#141d2e',
    light: '#94b5e8',
    hemiSky: '#4e6890',
    hemiGround: '#151b26',
    bounce: '#293954',
    lightIntensity: 0.72,
    hemiIntensity: 0.48,
    bounceIntensity: 0.2,
    exposure: 1.08,
  },
]

const cA = new Color()
const cB = new Color()

function lerpHex(hexA: string, hexB: string, t: number): string {
  cA.set(hexA)
  cB.set(hexB)
  return `#${cA.lerp(cB, t).getHexString()}`
}

export function normalizeHour(hour: number): number {
  const m = hour % 24
  return m < 0 ? m + 24 : m
}

export function formatClock(hour: number): string {
  const h = normalizeHour(hour)
  const totalMinutes = Math.round(h * 60) % (24 * 60)
  const hh = Math.floor(totalMinutes / 60)
  const mm = totalMinutes % 60
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

export function timePeriodLabel(hour: number): string {
  const h = normalizeHour(hour)
  if (h >= 5.5 && h < 11.0) return 'Sabah'
  if (h >= 11.0 && h < 16.0) return 'Öğle'
  if (h >= 16.0 && h < 19.75) return 'Akşama Doğru'
  return 'Akşam'
}

export function activeSolarPreset(hour: number): SolarPresetId | null {
  const h = normalizeHour(hour)
  for (const p of SOLAR_PRESETS) {
    if (Math.abs(h - p.hour) < 0.35) return p.id
  }
  return null
}

/**
 * Verilen saat (0..24) için fiziksel güneş yönü, ışık/gökyüzü renkleri ve
 * gece aydınlatma katsayılarını kesintisiz olarak hesaplar.
 */
export function evaluateSolarState(rawHour: number): SolarFrameState {
  const hour = normalizeHour(rawHour)

  // Keyframe aralığını bul
  let k0 = KEYFRAMES[0]
  let k1 = KEYFRAMES[KEYFRAMES.length - 1]
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (hour >= KEYFRAMES[i].h && hour <= KEYFRAMES[i + 1].h) {
      k0 = KEYFRAMES[i]
      k1 = KEYFRAMES[i + 1]
      break
    }
  }
  const span = Math.max(k1.h - k0.h, 0.0001)
  const t = MathUtils.smoothstep((hour - k0.h) / span, 0, 1)

  // Fiziksel güneş yayı (Doğu +X → Güney +Z tepede ~64° → Batı -X)
  const dayDuration = SUNSET_HOUR - SUNRISE_HOUR // 14 saat
  const dayT = (hour - SUNRISE_HOUR) / dayDuration // 0 = doğuş, 0.5 = öğle, 1 = batış
  const isDaylight = hour >= SUNRISE_HOUR && hour <= SUNSET_HOUR

  const orbitAngle = dayT * Math.PI // 0..PI gündüz
  const maxElevation = MathUtils.degToRad(64)
  const sunElevationRad = Math.sin(orbitAngle) * maxElevation

  // Güneş yatay yönü: doğuşta Doğu (+X, hafif kuzeydoğu), öğlede Güney (+Z), batışta Batı (-X)
  const horiz = Math.cos(sunElevationRad)
  const sunX = Math.cos(orbitAngle) * horiz // +1 doğu → 0 öğle → -1 batı
  const sunZ = Math.sin(orbitAngle) * 0.72 * horiz + (1 - Math.sin(orbitAngle)) * -0.18 // öğlede güney (+Z)
  const sunY = Math.sin(sunElevationRad)

  const sunLen = Math.hypot(sunX, sunY, sunZ) || 1
  const sx = sunX / sunLen
  const sy = sunY / sunLen
  const sz = sunZ / sunLen

  // Pusula açısı (0=Kuzey -Z, 90=Doğu +X, 180=Güney +Z, 270=Batı -X)
  const azRad = Math.atan2(sx, -sz)
  const sunAzimuthDeg = ((MathUtils.radToDeg(azRad) % 360) + 360) % 360

  // Gölge atan ana ışık: gündüz güneş, gece yüksek ay (-X, +Y, -Z)
  const RADIUS = 138
  let lightPosition: [number, number, number]
  if (sy > 0.06) {
    lightPosition = [sx * RADIUS, Math.max(sy * RADIUS, 14), sz * RADIUS]
  } else {
    // Gece yumuşak ay ışığı konumu
    lightPosition = [-66, 86, -54]
  }

  // İç mekan pencere ışığı & sokak lambaları yumuşak geçişi
  let interiorGlowFactor = 0
  if (hour >= 17.0 && hour < 20.5) {
    interiorGlowFactor = MathUtils.smoothstep((hour - 17.0) / 3.5, 0, 1)
  } else if (hour >= 20.5 || hour < 5.0) {
    interiorGlowFactor = 1
  } else if (hour >= 5.0 && hour < 7.0) {
    interiorGlowFactor = 1 - MathUtils.smoothstep((hour - 5.0) / 2.0, 0, 1)
  }

  let exteriorLampFactor = 0
  if (hour >= 17.6 && hour < 20.0) {
    exteriorLampFactor = MathUtils.smoothstep((hour - 17.6) / 2.4, 0, 1)
  } else if (hour >= 20.0 || hour < 5.4) {
    exteriorLampFactor = 1
  } else if (hour >= 5.4 && hour < 6.8) {
    exteriorLampFactor = 1 - MathUtils.smoothstep((hour - 5.4) / 1.4, 0, 1)
  }

  const starFactor = MathUtils.clamp(1 - (sy + 0.08) / 0.25, 0, 1)
  const dayLightMix = MathUtils.smoothstep(sy, -0.05, 0.45)
  const envIntensity = MathUtils.lerp(0.14, 0.92, dayLightMix)

  return {
    hour,
    sunElevationRad,
    sunAzimuthDeg,
    isDaylight,
    lightPosition,
    sunDirection: [sx, sy, sz],
    lightColor: lerpHex(k0.light, k1.light, t),
    lightIntensity: MathUtils.lerp(k0.lightIntensity, k1.lightIntensity, t),
    hemiSkyColor: lerpHex(k0.hemiSky, k1.hemiSky, t),
    hemiGroundColor: lerpHex(k0.hemiGround, k1.hemiGround, t),
    hemiIntensity: MathUtils.lerp(k0.hemiIntensity, k1.hemiIntensity, t),
    bounceColor: lerpHex(k0.bounce, k1.bounce, t),
    bounceIntensity: MathUtils.lerp(k0.bounceIntensity, k1.bounceIntensity, t),
    skyZenith: lerpHex(k0.zenith, k1.zenith, t),
    skyHorizon: lerpHex(k0.horizon, k1.horizon, t),
    fogColor: lerpHex(k0.fog, k1.fog, t),
    envIntensity,
    interiorGlowFactor,
    exteriorLampFactor,
    exposure: MathUtils.lerp(k0.exposure, k1.exposure, t),
    starFactor,
  }
}

export interface UnitSunlightSummary {
  receivingDirectSun: boolean
  statusText: string
  sunWindow: string
}

const FACING_NORMALS: Record<Facing, [number, number]> = {
  north: [0, -1],
  south: [0, 1],
  east: [1, 0],
  west: [-1, 0],
}

const FACING_SUN_WINDOW: Record<Facing, string> = {
  south: '08:30 – 17:00 gün boyu güneş',
  east: '06:00 – 12:30 sabah güneşi',
  west: '13:00 – 19:15 ikindi / akşam güneşi',
  north: '06:00–08:30 ve 17:30–19:15 eğik güneş',
}

/** Seçili dairenin verilen saatte doğrudan güneş alıp almadığını cephe + yan köşe penceresiyle hesaplar. */
export function evaluateUnitSunlight(
  facing: Facing,
  side: -1 | 1,
  hour: number,
): UnitSunlightSummary {
  const solar = evaluateSolarState(hour)
  const [sx, sy, sz] = solar.sunDirection
  const sunWindow = FACING_SUN_WINDOW[facing]

  if (sy <= 0.05) {
    return { receivingDirectSun: false, statusText: 'Gece · güneş yok', sunWindow }
  }

  const [fx, fz] = FACING_NORMALS[facing]
  const mainDot = sx * fx + sz * fz
  // Köşe dairelerde yan pencere (side: +1 doğu, -1 batı) de güneş alır
  const sideDot = sx * side

  if (mainDot > 0.22) {
    return { receivingDirectSun: true, statusText: 'Ana cepheden direkt güneş alıyor', sunWindow }
  }
  if (sideDot > 0.35) {
    return { receivingDirectSun: true, statusText: 'Yan cepheden güneş alıyor', sunWindow }
  }
  return { receivingDirectSun: false, statusText: 'Şu an dolaylı gün ışığında', sunWindow }
}
