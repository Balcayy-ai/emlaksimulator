import { Color, MathUtils } from 'three'
import type { Block, Facing } from '../domain/types'
import { BLOCK_DEPTH, BLOCK_WIDTH, BUILDING_DIMENSIONS as D } from './sceneConfig'

/**
 * Fiziksel ve optik tabanlı 24 saatlik güneş motoru.
 *
 * Kullanılan fiziksel yasalar:
 *  1. NOAA / Küresel Astronomi (Ankara 39.93°K):
 *       sin(α) = sin(φ)sin(δ) + cos(φ)cos(δ)cos(H)
 *     Mevsim eğimi δ: Yaz (+23.44°), Ekinoks (0°), Kış (-23.44°).
 *  2. Kasten–Young (1989) Optik Hava Kütlesi (Air Mass):
 *       AM(z) = 1 / (cos(z) + 0.50572 · (96.07995 - z)^(-1.6364))
 *  3. Beer–Lambert Atmosferik Geçirgenlik (Rayleigh λ^-4 + Mie aerosol sönümlemesi):
 *       T(λ) = exp(-τ(λ) · AM),  τ_R = 0.095, τ_G = 0.175, τ_B = 0.365
 *  4. Purkinje Gece Ay Işığı: 4100 K ay albedosu insan gece görüşünde serin gümüşi-mavi okunur;
 *     iç ve dış pratik ışıklar 2700–3000 K sıcak tungsten/LED kontrastı üretir.
 *
 * Eksen sözleşmesi (docs/BLENDER_CONTRACT.md):
 *   +X = Doğu,  +Z = Güney,  -X = Batı,  -Z = Kuzey,  +Y = Yukarı.
 */

export type SolarSeason = 'summer' | 'equinox' | 'winter'

export interface SeasonConfig {
  id: SolarSeason
  label: string
  dateLabel: string
  declinationDeg: number
}

export const SOLAR_SEASONS: readonly SeasonConfig[] = [
  { id: 'summer', label: 'Yaz', dateLabel: '21 Haz', declinationDeg: 23.44 },
  { id: 'equinox', label: 'Bahar', dateLabel: '21 Mar', declinationDeg: 0.0 },
  { id: 'winter', label: 'Kış', dateLabel: '21 Ara', declinationDeg: -23.44 },
] as const

export const SEASON_MAP: Record<SolarSeason, SeasonConfig> = {
  summer: SOLAR_SEASONS[0],
  equinox: SOLAR_SEASONS[1],
  winter: SOLAR_SEASONS[2],
}

export type SolarPresetId = 'morning' | 'noon' | 'lateAfternoon' | 'evening'

export interface SolarPreset {
  id: SolarPresetId
  label: string
  hour: number
  shortTime: string
}

/** 4 ana sunum vakti — mevsim ne olursa olsun sabah/öğle/akşama doğru/akşam net ayrılır. */
export function presetsForSeason(season: SolarSeason): readonly SolarPreset[] {
  if (season === 'winter') {
    return [
      { id: 'morning', label: 'Sabah', hour: 9.0, shortTime: '09:00' },
      { id: 'noon', label: 'Öğle', hour: 12.8, shortTime: '12:48' },
      { id: 'lateAfternoon', label: 'Akşama Doğru', hour: 16.25, shortTime: '16:15' },
      { id: 'evening', label: 'Akşam', hour: 20.5, shortTime: '20:30' },
    ]
  }
  if (season === 'equinox') {
    return [
      { id: 'morning', label: 'Sabah', hour: 8.25, shortTime: '08:15' },
      { id: 'noon', label: 'Öğle', hour: 12.8, shortTime: '12:48' },
      { id: 'lateAfternoon', label: 'Akşama Doğru', hour: 17.5, shortTime: '17:30' },
      { id: 'evening', label: 'Akşam', hour: 21.0, shortTime: '21:00' },
    ]
  }
  return [
    { id: 'morning', label: 'Sabah', hour: 7.5, shortTime: '07:30' },
    { id: 'noon', label: 'Öğle', hour: 12.8, shortTime: '12:48' },
    { id: 'lateAfternoon', label: 'Akşama Doğru', hour: 19.08, shortTime: '19:05' },
    { id: 'evening', label: 'Akşam', hour: 21.5, shortTime: '21:30' },
  ]
}

export const SOLAR_PRESETS = presetsForSeason('summer')

/** 1 dakikada (60 sn) tam 24 saat geçer = 0.4 saat / saniye. */
export const HOURS_PER_SECOND = 24 / 60

/** Ankara Çayyolu enlemi (39.93° K) ve yerel güneş öğlesi (~12:48, UTC+3). */
export const SITE_LATITUDE_DEG = 39.93
export const SOLAR_NOON_HOUR = 12.8

export interface SolarFrameState {
  hour: number
  season: SolarSeason
  /** Güneşin ufuktan yüksekliği (derece, negatif = ufkun altında). */
  sunElevationDeg: number
  /** Güneş pusula açısı (derece: 0=Kuzey, 90=Doğu, 180=Güney, 270=Batı). */
  sunAzimuthDeg: number
  /** Kasten-Young atmosferik optik hava kütlesi (öğlede ~1.05, günbatımında ~10+). */
  airMass: number
  /** Yaklaşık doğrudan ışık renk sıcaklığı (Kelvin). */
  colorTempK: number
  isDaylight: boolean
  /** Ana gölge atan ışık konumu (gündüz güneş, gece yüksek ay). */
  lightPosition: [number, number, number]
  /** Birim güneş vektörü (Three.js +X Doğu, +Y Yukarı, +Z Güney). */
  sunDirection: [number, number, number]
  /** Doğrudan ışık (Beer-Lambert ile süzülmüş güneş veya Purkinje ay ışığı). */
  lightColor: string
  lightIntensity: number
  /** Rayleigh gökyüzü dolgu ışığı (sıcak anahtara karşı soğuk gölge kontrastı). */
  hemiSkyColor: string
  hemiGroundColor: string
  hemiIntensity: number
  /** Karşı cephe atmosferik sekme dolgu ışığı. */
  bounceColor: string
  bounceIntensity: number
  /** GLSL gökyüzü kubbesi ve sis renkleri. */
  skyZenith: string
  skyHorizon: string
  fogColor: string
  /** Sahne IBL yansıma yoğunluğu (gece ~0.12, gündüz ~0.90). */
  envIntensity: number
  /** 0 = gündüz kapalı, 1 = gece tam sıcak iç pencere ışığı. */
  interiorGlowFactor: number
  /** 0 = gündüz kapalı, 1 = gece tam sokak/havuz/lobi ışığı. */
  exteriorLampFactor: number
  /** Optik bloom şiddeti (gece pencereler & lambalar hafif hare verir, gündüz 0). */
  bloomIntensity: number
  exposure: number
  /** Gece yıldız görünürlüğü (0..1). */
  starFactor: number
}

const cA = new Color()
const cB = new Color()
const cOut = new Color()

function lerpHex(hexA: string, hexB: string, t: number): string {
  cA.set(hexA)
  cB.set(hexB)
  return `#${cA.lerp(cB, MathUtils.clamp(t, 0, 1)).getHexString()}`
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

/** Kasten–Young (1989) optik hava kütlesi formülü. */
export function computeAirMass(elevationDeg: number): number {
  const elev = MathUtils.clamp(elevationDeg, 0.5, 90)
  const zenithDeg = 90 - elev
  const denom = Math.cos(MathUtils.degToRad(zenithDeg)) + 0.50572 * Math.pow(96.07995 - zenithDeg, -1.6364)
  return 1 / Math.max(denom, 0.025)
}

/**
 * Küresel astronomi ile birim güneş yönü (Three.js eksenleri: +X Doğu, +Y Yukarı, +Z Güney).
 */
export function computeSunVector(hour: number, season: SolarSeason): {
  dir: [number, number, number]
  elevationDeg: number
  azimuthDeg: number
} {
  const phi = MathUtils.degToRad(SITE_LATITUDE_DEG)
  const delta = MathUtils.degToRad(SEASON_MAP[season].declinationDeg)
  const hourAngle = MathUtils.degToRad(15 * (normalizeHour(hour) - SOLAR_NOON_HOUR))

  const sinPhi = Math.sin(phi)
  const cosPhi = Math.cos(phi)
  const sinDelta = Math.sin(delta)
  const cosDelta = Math.cos(delta)
  const cosH = Math.cos(hourAngle)
  const sinH = Math.sin(hourAngle)

  const up = sinPhi * sinDelta + cosPhi * cosDelta * cosH
  const east = -cosDelta * sinH
  const south = cosDelta * sinPhi * cosH - sinDelta * cosPhi

  const len = Math.hypot(east, up, south) || 1
  const sx = east / len
  const sy = up / len
  const sz = south / len

  const elevationDeg = MathUtils.radToDeg(Math.asin(MathUtils.clamp(sy, -1, 1)))
  // 0°=Kuzey (-Z), 90°=Doğu (+X), 180°=Güney (+Z), 270°=Batı (-X)
  const azimuthDeg = ((MathUtils.radToDeg(Math.atan2(sx, -sz)) % 360) + 360) % 360
  return { dir: [sx, sy, sz], elevationDeg, azimuthDeg }
}

/** Beer–Lambert atmosferik geçirgenlikle doğrudan güneş ışığı rengi ve renk sıcaklığı. */
function beerLambertSunLight(elevationDeg: number, airMass: number): { color: string; kelvin: number } {
  // Rayleigh (λ^-4) + hafif kentsel Mie aerosol optik derinliği
  const tR = Math.exp(-0.095 * airMass)
  const tG = Math.exp(-0.185 * airMass)
  const tB = Math.exp(-0.375 * airMass)

  // Renk oranını koruyarak parlaklığı normalize et (şiddeti irradiance eğrisi belirler)
  const maxC = Math.max(tR, tG, tB, 0.001)
  const r = Math.pow(tR / maxC, 0.85)
  const g = Math.pow(tG / maxC, 0.85)
  const b = Math.pow(tB / maxC, 0.85)
  cOut.setRGB(r, g, b)

  const elevFactor = MathUtils.smoothstep(elevationDeg, 0, 58)
  const kelvin = Math.round(MathUtils.lerp(2450, 5850, elevFactor))
  return { color: `#${cOut.getHexString()}`, kelvin }
}

export function timePeriodLabel(hour: number, season: SolarSeason = 'summer'): string {
  const { elevationDeg } = computeSunVector(hour, season)
  const h = normalizeHour(hour)
  if (elevationDeg <= -1.5) return 'Akşam'
  if (h < 10.75) return 'Sabah'
  if (h < 15.25) return 'Öğle'
  return 'Akşama Doğru'
}

export function activeSolarPreset(hour: number, season: SolarSeason = 'summer'): SolarPresetId | null {
  const h = normalizeHour(hour)
  for (const p of presetsForSeason(season)) {
    if (Math.abs(h - p.hour) < 0.35) return p.id
  }
  return null
}

/**
 * Verilen saat (0..24) ve mevsim için astronomik güneş konumu, Beer-Lambert ışık rengi,
 * Rayleigh gökyüzü, Purkinje gece ay ışığı ve pratik ışık yoğunluklarını hesaplar.
 */
export function evaluateSolarState(rawHour: number, season: SolarSeason = 'summer'): SolarFrameState {
  const hour = normalizeHour(rawHour)
  const { dir, elevationDeg, azimuthDeg } = computeSunVector(hour, season)
  const [sx, sy, sz] = dir

  const isDaylight = elevationDeg > 0.5
  const airMass = elevationDeg > 0 ? computeAirMass(elevationDeg) : 38

  // Gündüz / alacakaranlık / gece yumuşak optik faktörleri (güneş yüksekliğine bağlı!)
  const sunAbove = MathUtils.smoothstep(elevationDeg, -1.5, 6.0) // 0 gece → 1 ufuk üstü
  const highDay = MathUtils.smoothstep(elevationDeg, 6.0, 38.0) // 0 altın saat → 1 tam öğle
  const twilightBand = MathUtils.smoothstep(elevationDeg, -10.0, -1.0) * (1 - MathUtils.smoothstep(elevationDeg, 4.0, 18.0))
  const starFactor = 1 - MathUtils.smoothstep(elevationDeg, -9.0, -1.0)

  // Beer-Lambert güneş rengi vs Purkinje serin ay ışığı (#94b4e6)
  const bl = beerLambertSunLight(Math.max(elevationDeg, 0.5), airMass)
  const lightColor = sunAbove > 0.05 ? lerpHex('#94b4e6', bl.color, sunAbove) : '#8eb0e6'

  // Fiziksel ışınım: sin(α) kosinüs yasası × Beer-Lambert sönümlemesi
  const cosIncidence = Math.max(sy, 0)
  const sunTransmittance = Math.exp(-0.16 * Math.min(airMass, 18))
  const daySunIntensity = (0.85 + 2.45 * Math.pow(cosIncidence, 0.55) * sunTransmittance) * sunAbove
  // Gece ay ışığı: kontrastlı ay gölgeleri için kontrollü 0.68 yoğunluk
  const moonIntensity = 0.68 * (1 - sunAbove)
  const lightIntensity = daySunIntensity + moonIntensity

  const colorTempK = sunAbove > 0.2 ? bl.kelvin : 4100

  // Gölge atan ana ışık konumu (gündüz gerçek güneş, gece 35° yüksekliğinde gümüşi ay)
  const RADIUS = 148
  const lightPosition: [number, number, number] =
    elevationDeg > 2.2
      ? [sx * RADIUS, Math.max(sy * RADIUS, 12), sz * RADIUS]
      : [-72, 88, -62]

  // Gökyüzü tepe (Rayleigh) & ufuk renkleri — doğrudan güneş yüksekliğinden türetilir
  const nightZenith = '#080e1c'
  const twilightZenith = '#23365c'
  const goldenZenith = '#3c6299'
  const noonZenith = '#467ec4'

  const nightHorizon = '#162033'
  const twilightHorizon = '#8f5954'
  const goldenHorizon = '#eb9f64'
  const noonHorizon = '#ebe7df'

  const dayZenith = lerpHex(goldenZenith, noonZenith, highDay)
  const skyZenith = lerpHex(lerpHex(nightZenith, twilightZenith, twilightBand), dayZenith, sunAbove)

  const dayHorizon = lerpHex(goldenHorizon, noonHorizon, highDay)
  const skyHorizon = lerpHex(lerpHex(nightHorizon, twilightHorizon, twilightBand), dayHorizon, sunAbove)
  const fogColor = lerpHex('#121a29', lerpHex('#dcbaa0', '#ebe6dd', highDay), sunAbove)

  // Sıcak anahtar / serin Rayleigh gölge kontrastı (optik olarak en gerçekçi mimari ışık!)
  const hemiSkyColor = lerpHex('#3d5478', lerpHex('#ffd1a6', '#e8f1ff', highDay), sunAbove)
  const hemiGroundColor = lerpHex('#131822', lerpHex('#7c6e64', '#b8b2a6', highDay), sunAbove)
  const hemiIntensity = MathUtils.lerp(0.36, MathUtils.lerp(0.56, 0.72, highDay), sunAbove)

  const bounceColor = lerpHex('#24334d', lerpHex('#7ea1d4', '#bdd6f2', highDay), sunAbove)
  const bounceIntensity = MathUtils.lerp(0.18, MathUtils.lerp(0.34, 0.44, highDay), sunAbove)

  // Dinamik IBL yoğunluğu: gece karanlık + kontrastlı, öğle parlak yansımalı
  const envIntensity = MathUtils.lerp(0.12, MathUtils.lerp(0.46, 0.88, highDay), sunAbove)

  // Pratik ışıklar (pencere iç ışığı + sokak/havuz/lobi/araç) güneş 14° altına indikçe doğal yanar
  const interiorGlowFactor = 1 - MathUtils.smoothstep(elevationDeg, -2.0, 14.0)
  const exteriorLampFactor = 1 - MathUtils.smoothstep(elevationDeg, -3.0, 9.0)
  const bloomIntensity = MathUtils.lerp(0.0, 0.52, exteriorLampFactor)
  const exposure = MathUtils.lerp(1.06, MathUtils.lerp(1.02, 0.96, highDay), sunAbove)

  return {
    hour,
    season,
    sunElevationDeg: elevationDeg,
    sunAzimuthDeg: azimuthDeg,
    airMass: Number(airMass.toFixed(2)),
    colorTempK,
    isDaylight,
    lightPosition,
    sunDirection: dir,
    lightColor,
    lightIntensity,
    hemiSkyColor,
    hemiGroundColor,
    hemiIntensity,
    bounceColor,
    bounceIntensity,
    skyZenith,
    skyHorizon,
    fogColor,
    envIntensity,
    interiorGlowFactor,
    exteriorLampFactor,
    bloomIntensity,
    exposure,
    starFactor,
  }
}

/**
 * 3D güneş yayını (doğu → öğle → batı) gökyüzünde çizmek için gün içi örnek noktalar üretir.
 */
export function sampleSunPathArc(season: SolarSeason, radius = 132): Array<[number, number, number]> {
  const pts: Array<[number, number, number]> = []
  for (let h = 4.5; h <= 21.0; h += 0.25) {
    const { dir, elevationDeg } = computeSunVector(h, season)
    if (elevationDeg > 0.8) {
      pts.push([dir[0] * radius, dir[1] * radius, dir[2] * radius])
    }
  }
  return pts
}

/** Işın – eksen hizalı kutu (AABB) kesişimi: başka bir bloğun gölge düşürüp düşürmediğini test eder. */
function rayIntersectsAabb(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): boolean {
  let tmin = 0.5
  let tmax = 400
  const checkAxis = (o: number, d: number, mn: number, mx: number): boolean => {
    if (Math.abs(d) < 1e-6) return o >= mn && o <= mx
    let t1 = (mn - o) / d
    let t2 = (mx - o) / d
    if (t1 > t2) {
      const tmp = t1
      t1 = t2
      t2 = tmp
    }
    tmin = Math.max(tmin, t1)
    tmax = Math.min(tmax, t2)
    return tmin <= tmax
  }
  return (
    checkAxis(ox, dx, minX, maxX) &&
    checkAxis(oy, dy, minY, maxY) &&
    checkAxis(oz, dz, minZ, maxZ)
  )
}

export interface UnitSunlightSummary {
  receivingDirectSun: boolean
  shadedByBlockId: string | null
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

/**
 * Seçili dairenin verilen saat ve mevsimde:
 *  1) Güneşin cephe açısına (cos θ) göre güneş alıp almadığını,
 *  2) Karşı bloklardan birinin fiziksel gölgesinde kalıp kalmadığını (3D ışın-AABB testi)
 * gerçek geometriyle hesaplar.
 */
export function evaluateUnitSunlight(
  facing: Facing,
  side: -1 | 1,
  hour: number,
  season: SolarSeason = 'summer',
  context?: {
    unitWorldOrigin: readonly [number, number, number]
    ownBlockId: string
    blocks: readonly Block[]
  },
): UnitSunlightSummary {
  const solar = evaluateSolarState(hour, season)
  const [sx, sy, sz] = solar.sunDirection
  const sunWindow = FACING_SUN_WINDOW[facing]

  if (solar.sunElevationDeg <= 2.0) {
    return { receivingDirectSun: false, shadedByBlockId: null, statusText: 'Gece · doğrudan güneş yok', sunWindow }
  }

  const [fx, fz] = FACING_NORMALS[facing]
  const mainDot = sx * fx + sz * fz
  const sideDot = sx * side

  // Karşı blok gölge testi (raycast AABB)
  if (context && (mainDot > 0.14 || sideDot > 0.28)) {
    const [ox, oy, oz] = context.unitWorldOrigin
    for (const b of context.blocks) {
      if (b.id === context.ownBlockId) continue
      const halfW = BLOCK_WIDTH / 2
      const halfD = BLOCK_DEPTH / 2
      const topY = b.floorCount * D.floorHeight + D.slabThickness + 0.9
      if (
        rayIntersectsAabb(
          ox,
          oy,
          oz,
          sx,
          sy,
          sz,
          b.position.x - halfW,
          0,
          b.position.z - halfD,
          b.position.x + halfW,
          topY,
          b.position.z + halfD,
        )
      ) {
        return {
          receivingDirectSun: false,
          shadedByBlockId: b.id,
          statusText: `${b.name} gölgesinde`,
          sunWindow,
        }
      }
    }
  }

  if (mainDot > 0.16) {
    return {
      receivingDirectSun: true,
      shadedByBlockId: null,
      statusText: 'Ana cepheden direkt güneş alıyor',
      sunWindow,
    }
  }
  if (sideDot > 0.28) {
    return {
      receivingDirectSun: true,
      shadedByBlockId: null,
      statusText: 'Köşe yan cepheden güneş alıyor',
      sunWindow,
    }
  }
  return {
    receivingDirectSun: false,
    shadedByBlockId: null,
    statusText: 'Dolaylı gökyüzü ışığında',
    sunWindow,
  }
}
