import type { WeatherPreset } from '../store/trainStore'

export interface SolarFactors {
  sunElev: number
  sunAzimuth: number
  daylightFactor: number
  goldenFactor: number
  twilightFactor: number
  nightFactor: number
}

export interface AtmosphereLightingProfile extends SolarFactors {
  sunIntensity: number
  hemiIntensity: number
  envIntensity: number
  recommendedExposure: number
  fogDensity: number
  heightFogDensity: number
  fogHeightFalloff: number
  mieG: number
  mieScatterStrength: number
  rayleighCoolStrength: number
  weatherMistFactor: number
  maxFogOpacity: number
  bloomThreshold: number
  bloomStrength: number
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

function clamp01(v: number): number {
  return clamp(v, 0, 1)
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/**
 * Compute UTC day-of-year (1..366) from a Unix epoch timestamp in milliseconds.
 */
export function getUtcDayOfYear(nowMs = Date.now()): number {
  const d = new Date(nowMs)
  const startOfYear = Date.UTC(d.getUTCFullYear(), 0, 1)
  return Math.max(1, Math.min(366, Math.floor((nowMs - startOfYear) / 86_400_000) + 1))
}

/**
 * Real Earth astronomical solar declination (radians) for UTC day-of-year (1..366).
 * Matches equinoxes (~0° on day 81 / 265) and solstices (+23.44° June, -23.44° December).
 */
export function computeSolarDeclinationRad(dayOfYear: number): number {
  const clampedDay = clamp(dayOfYear, 1, 366)
  return ((23.44 * Math.PI) / 180) * Math.sin(((2 * Math.PI) / 365) * (clampedDay - 81))
}

/**
 * Astronomical Equation of Time correction in minutes for UTC day-of-year (1..366).
 */
export function computeEquationOfTimeMinutes(dayOfYear: number): number {
  const clampedDay = clamp(dayOfYear, 1, 366)
  const b = ((2 * Math.PI) / 365) * (clampedDay - 81)
  return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)
}

/**
 * True astronomical solar factors driven by `(dayOfYear, latDeg, lonDeg, utcHours)`
 * so environmental lighting strictly obeys physical Earth longitude and seasonal solar declination.
 */
export function computeAstronomicalSolarFactors(params: {
  utcHours: number
  latDeg: number
  lonDeg: number
  dayOfYear: number
}): SolarFactors {
  const eotHours = computeEquationOfTimeMinutes(params.dayOfYear) / 60
  const trueSolarTime = (((params.utcHours + params.lonDeg / 15.0 + eotHours) % 24) + 24) % 24
  return computeSolarFactors(trueSolarTime, params.latDeg, params.dayOfYear)
}

/**
 * Latitude- and season-aware planetary solar elevation & azimuth arc:
 * - Uses real astronomical solar declination when `dayOfYear` is supplied (defaults to current UTC day-of-year).
 * - Mid-latitudes (31–48°N) experience full bright solar arcs while high Arctic latitudes (60–66°N)
 *   experience dramatic low-angle twilight & deep starry aurora nights!
 */
export function computeSolarFactors(
  timeOfDay: number,
  latDeg = 46.8,
  dayOfYear?: number
): SolarFactors {
  const hourAngle = ((timeOfDay - 12.0) / 24.0) * Math.PI * 2
  const latRad = (clamp(latDeg, -72, 72) * Math.PI) / 180
  const decRad =
    typeof dayOfYear === 'number'
      ? computeSolarDeclinationRad(dayOfYear)
      : (-9.5 * Math.PI) / 180

  const sinAlt =
    Math.sin(latRad) * Math.sin(decRad) +
    Math.cos(latRad) * Math.cos(decRad) * Math.cos(hourAngle)
  const sunElev = clamp(sinAlt, -1, 1)

  const cosAlt = Math.sqrt(Math.max(1e-6, 1 - sunElev * sunElev))
  const sinAz = clamp((-Math.cos(decRad) * Math.sin(hourAngle)) / cosAlt, -1, 1)
  const sunAzimuth = Number.isFinite(sinAz) ? sinAz : -Math.sin(hourAngle)

  const daylightFactor = clamp01((sunElev + 0.14) / 0.44)
  const goldenFactor = Math.exp(-((sunElev - 0.12) ** 2) / (2 * 0.19 * 0.19))
  const twilightFactor = Math.exp(-((sunElev + 0.04) ** 2) / (2 * 0.14 * 0.14))
  const nightFactor = 1 - clamp01((sunElev + 0.07) / 0.22)

  return {
    sunElev,
    sunAzimuth,
    daylightFactor,
    goldenFactor,
    twilightFactor,
    nightFactor
  }
}

export function computeAtmosphereLightingProfile(params: {
  timeOfDay: number
  weather: WeatherPreset
  latDeg?: number
  marshHumidity?: number
  dayOfYear?: number
}): AtmosphereLightingProfile {
  const solar = computeSolarFactors(params.timeOfDay, params.latDeg ?? 46.8, params.dayOfYear)
  const { daylightFactor, goldenFactor, twilightFactor, nightFactor } = solar
  const marshBoost = clamp01(params.marshHumidity ?? 0)

  // Clear-air extinction is an estimate, separate from the shallow humid layer.
  // Keep city-scale paths transparent; distant ridges accumulate depth naturally.
  let fogDensity = lerp(0.000060, 0.000040, daylightFactor) + goldenFactor * 0.000024 + marshBoost * 0.00011
  let heightFogDensity =
    lerp(0.00028, 0.00014, daylightFactor) + goldenFactor * 0.00020 + marshBoost * 0.00115
  let fogHeightFalloff = lerp(0.036, 0.044, daylightFactor) - marshBoost * 0.004
  let weatherMistFactor = marshBoost * 0.20
  let maxFogOpacity = 0.86

  // Directional Mie warm sun-forward scattering concentrated toward the sun, preserving crisp cool shadows elsewhere
  let mieG = lerp(0.62, 0.80, goldenFactor)
  let mieScatterStrength =
    lerp(0.18, 0.54, goldenFactor) * daylightFactor + twilightFactor * 0.16 * (1 - nightFactor * 0.55)
  let rayleighCoolStrength = lerp(0.74, 0.66, goldenFactor)

  // Sculptural sunlit contrast with crisp sky fill and clean AgX luminance.
  // Night keeps restrained directional moonlight (no curved-roof specular hotspot) with readable diffuse sky ambient.
  let sunIntensity =
    lerp(0.26, 4.55, daylightFactor) + goldenFactor * 0.55 * daylightFactor
  let hemiIntensity = Math.max(
    0.56,
    lerp(0.62, 0.72, daylightFactor) - goldenFactor * 0.10 + twilightFactor * 0.08
  )
  let envIntensity = lerp(0.56, 0.62, daylightFactor) + goldenFactor * 0.06 * (1 - nightFactor)
  // Calibrated for AgX: crisp sunlit midday without grey desaturation, warm luminous golden hour, readable night floor
  let recommendedExposure =
    lerp(1.12, 0.97, daylightFactor) + goldenFactor * 0.05 * (1 - nightFactor * 0.5)

  // Dynamic Bloom: crisp AgX highlight roll-off at noon/dusk, restrained warm halation at night (no blown-out bloom)
  const bloomThreshold = lerp(0.94, 1.24, daylightFactor) - goldenFactor * 0.05
  const bloomStrength = lerp(0.18, 0.08, daylightFactor) + goldenFactor * 0.035

  if (params.weather === 'snow') {
    fogDensity = lerp(0.00064, 0.00078, daylightFactor) + marshBoost * 0.00010
    heightFogDensity = lerp(0.0019, 0.0023, daylightFactor) + marshBoost * 0.0008
    fogHeightFalloff = 0.030
    weatherMistFactor = Math.max(weatherMistFactor, 0.38)
    maxFogOpacity = 0.88
    mieScatterStrength *= 0.82
    sunIntensity *= 0.84
    hemiIntensity = lerp(0.46, 0.92, daylightFactor)
    recommendedExposure = lerp(1.04, 0.94, daylightFactor) + goldenFactor * 0.05
  } else if (params.weather === 'mist') {
    fogDensity = lerp(0.00138, 0.00166, daylightFactor) + marshBoost * 0.00018
    heightFogDensity = lerp(0.0044, 0.0056, daylightFactor) + marshBoost * 0.0012
    fogHeightFalloff = 0.025
    weatherMistFactor = 0.86
    maxFogOpacity = 0.90
    mieG = 0.54
    mieScatterStrength = lerp(0.16, 0.48, goldenFactor) * daylightFactor
    rayleighCoolStrength = 0.48
    sunIntensity *= 0.52
    hemiIntensity = lerp(0.46, 1.02, daylightFactor)
    envIntensity = lerp(0.40, 0.62, daylightFactor)
    recommendedExposure = lerp(1.02, 0.95, daylightFactor)
  } else if (params.weather === 'rain') {
    fogDensity = lerp(0.00104, 0.00128, daylightFactor) + marshBoost * 0.00012
    heightFogDensity = lerp(0.0031, 0.0039, daylightFactor) + marshBoost * 0.0009
    fogHeightFalloff = 0.031
    weatherMistFactor = 0.66
    maxFogOpacity = 0.87
    mieG = 0.48
    mieScatterStrength *= 0.34
    rayleighCoolStrength = 0.56
    sunIntensity *= 0.42
    hemiIntensity = lerp(0.44, 0.92, daylightFactor)
    envIntensity = lerp(0.42, 0.64, daylightFactor)
    recommendedExposure = lerp(1.05, 1.00, daylightFactor)
  }

  return {
    ...solar,
    sunIntensity,
    hemiIntensity,
    envIntensity,
    recommendedExposure,
    fogDensity,
    heightFogDensity,
    fogHeightFalloff,
    mieG,
    mieScatterStrength,
    rayleighCoolStrength,
    weatherMistFactor,
    maxFogOpacity,
    bloomThreshold,
    bloomStrength
  }
}

export const WEATHER_EASE_TAU_SEC = 2.5

export function easeToward(current: number, target: number, dt: number, tau = WEATHER_EASE_TAU_SEC): number {
  return dt > 0 ? target + (current - target) * Math.exp(-dt / tau) : current
}

export type WeatherWeights = Record<WeatherPreset, number>

const PROFILE_WEATHERS: readonly WeatherPreset[] = ['clear', 'mist', 'rain', 'snow']
const BLEND_KEYS = [
  'sunIntensity',
  'hemiIntensity',
  'envIntensity',
  'recommendedExposure',
  'fogDensity',
  'heightFogDensity',
  'fogHeightFalloff',
  'mieG',
  'mieScatterStrength',
  'rayleighCoolStrength',
  'weatherMistFactor',
  'maxFogOpacity'
] as const

export function computeBlendedAtmosphereProfile(params: {
  timeOfDay: number
  mix: WeatherWeights
  latDeg?: number
  marshHumidity?: number
  dayOfYear?: number
}): AtmosphereLightingProfile {
  let out: AtmosphereLightingProfile | null = null
  let total = 0
  for (const weather of PROFILE_WEATHERS) {
    const w = params.mix[weather]
    if (!(w > 1e-4)) continue
    const p = computeAtmosphereLightingProfile({ ...params, weather })
    if (!out) {
      out = p
      for (const k of BLEND_KEYS) out[k] *= w
    } else {
      for (const k of BLEND_KEYS) out[k] += p[k] * w
    }
    total += w
  }
  if (!out) return computeAtmosphereLightingProfile({ ...params, weather: 'clear' })
  for (const k of BLEND_KEYS) out[k] /= total
  return out
}
