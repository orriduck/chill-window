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

export function computeSolarFactors(timeOfDay: number): SolarFactors {
  const phase = ((timeOfDay - 6.0) / 24.0) * Math.PI * 2
  const sunElev = Math.sin(phase)
  const sunAzimuth = Math.cos(phase)

  const daylightFactor = clamp01((sunElev + 0.16) / 0.46)
  const goldenFactor = Math.exp(-((sunElev - 0.11) ** 2) / (2 * 0.20 * 0.20))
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
}): AtmosphereLightingProfile {
  const solar = computeSolarFactors(params.timeOfDay)
  const { daylightFactor, goldenFactor, twilightFactor, nightFactor } = solar

  let fogDensity = lerp(0.00024, 0.00018, daylightFactor) + goldenFactor * 0.00005
  let heightFogDensity = lerp(0.00095, 0.00072, daylightFactor) + goldenFactor * 0.00046
  let fogHeightFalloff = lerp(0.032, 0.038, daylightFactor)
  let weatherMistFactor = 0.0
  let maxFogOpacity = 0.90

  let mieG = lerp(0.56, 0.72, goldenFactor)
  let mieScatterStrength =
    lerp(0.18, 0.64, goldenFactor) * daylightFactor + twilightFactor * 0.14 * (1 - nightFactor * 0.6)
  let rayleighCoolStrength = lerp(0.66, 0.58, goldenFactor)

  let sunIntensity =
    lerp(0.45, 3.65, daylightFactor) + goldenFactor * 0.58 * daylightFactor
  let hemiIntensity = Math.max(
    0.44,
    lerp(0.48, 1.02, daylightFactor) - goldenFactor * 0.14 + twilightFactor * 0.10
  )
  let envIntensity = lerp(0.46, 0.76, daylightFactor) + goldenFactor * 0.06 * (1 - nightFactor)
  let recommendedExposure =
    lerp(1.06, 0.98, daylightFactor) + goldenFactor * 0.06 * (1 - nightFactor * 0.5)

  // Dynamic Bloom: tight threshold at noon, luminous warm halo for lamps & windows at dusk/night
  const bloomThreshold = lerp(0.84, 1.18, daylightFactor) - goldenFactor * 0.08
  const bloomStrength = lerp(0.24, 0.09, daylightFactor) + goldenFactor * 0.04

  if (params.weather === 'snow') {
    fogDensity = lerp(0.00062, 0.00076, daylightFactor)
    heightFogDensity = lerp(0.0018, 0.0022, daylightFactor)
    fogHeightFalloff = 0.030
    weatherMistFactor = 0.36
    maxFogOpacity = 0.88
    mieScatterStrength *= 0.78
    sunIntensity *= 0.84
    hemiIntensity = lerp(0.54, 1.12, daylightFactor)
    recommendedExposure = lerp(1.04, 0.96, daylightFactor) + goldenFactor * 0.05
  } else if (params.weather === 'mist') {
    fogDensity = lerp(0.00135, 0.00162, daylightFactor)
    heightFogDensity = lerp(0.0042, 0.0052, daylightFactor)
    fogHeightFalloff = 0.026
    weatherMistFactor = 0.84
    maxFogOpacity = 0.89
    mieG = 0.48
    mieScatterStrength = lerp(0.10, 0.34, goldenFactor) * daylightFactor
    rayleighCoolStrength = 0.46
    sunIntensity *= 0.48
    hemiIntensity = lerp(0.52, 1.20, daylightFactor)
    envIntensity = lerp(0.42, 0.68, daylightFactor)
    recommendedExposure = lerp(1.02, 0.95, daylightFactor)
  } else if (params.weather === 'rain') {
    fogDensity = lerp(0.0010, 0.00124, daylightFactor)
    heightFogDensity = lerp(0.0030, 0.0038, daylightFactor)
    fogHeightFalloff = 0.032
    weatherMistFactor = 0.64
    maxFogOpacity = 0.86
    mieG = 0.44
    mieScatterStrength *= 0.28
    rayleighCoolStrength = 0.52
    sunIntensity *= 0.38
    hemiIntensity = lerp(0.48, 1.08, daylightFactor)
    envIntensity = lerp(0.42, 0.64, daylightFactor)
    recommendedExposure = lerp(1.05, 1.01, daylightFactor)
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
