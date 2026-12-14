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
 * Latitude-aware planetary solar elevation & azimuth arc:
 * - Mid-latitudes (36–48°N) reach high bright sculptural noon sun
 * - High Arctic latitudes (60–66°N, e.g. Bering Strait) stay low-angled golden twilight & deep starry aurora night!
 */
export function computeSolarFactors(timeOfDay: number, latDeg = 46.8): SolarFactors {
  const hourAngle = ((timeOfDay - 12.0) / 24.0) * Math.PI * 2
  const latRad = (clamp(latDeg, -72, 72) * Math.PI) / 180
  // Gentle late-autumn declination (-9.5°) gives dramatic low Arctic light while keeping mid-latitudes bright!
  const decRad = (-9.5 * Math.PI) / 180

  const sinAlt = Math.sin(latRad) * Math.sin(decRad) + Math.cos(latRad) * Math.cos(decRad) * Math.cos(hourAngle)
  const sunElev = clamp(sinAlt, -1, 1)
  const sunAzimuth = -Math.sin(hourAngle)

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
}): AtmosphereLightingProfile {
  const solar = computeSolarFactors(params.timeOfDay, params.latDeg ?? 46.8)
  const { daylightFactor, goldenFactor, twilightFactor, nightFactor } = solar
  const marshBoost = clamp01(params.marshHumidity ?? 0)

  let fogDensity = lerp(0.00018, 0.00012, daylightFactor) + goldenFactor * 0.000045 + marshBoost * 0.00011
  let heightFogDensity =
    lerp(0.00072, 0.00048, daylightFactor) + goldenFactor * 0.00038 + marshBoost * 0.00115
  let fogHeightFalloff = lerp(0.034, 0.040, daylightFactor) - marshBoost * 0.004
  let weatherMistFactor = marshBoost * 0.20
  let maxFogOpacity = 0.88

  // Boosted Henyey-Greenstein warm sun-forward scattering during dawn/golden/mist/marsh scenes
  let mieG = lerp(0.60, 0.76, goldenFactor)
  let mieScatterStrength =
    lerp(0.22, 0.76, goldenFactor) * daylightFactor + twilightFactor * 0.18 * (1 - nightFactor * 0.55)
  let rayleighCoolStrength = lerp(0.70, 0.60, goldenFactor)

  // Dramatic sculptural Sun-vs-Shadow contrast (4.2-4.8 key sun vs rich cool-indigo shadow fill!)
  let sunIntensity =
    lerp(0.44, 4.35, daylightFactor) + goldenFactor * 0.45 * daylightFactor
  let hemiIntensity = Math.max(
    0.36,
    lerp(0.40, 0.78, daylightFactor) - goldenFactor * 0.12 + twilightFactor * 0.08
  )
  let envIntensity = lerp(0.38, 0.64, daylightFactor) + goldenFactor * 0.05 * (1 - nightFactor)
  let recommendedExposure =
    lerp(1.06, 0.96, daylightFactor) + goldenFactor * 0.05 * (1 - nightFactor * 0.5)

  // Dynamic Bloom: crisp highlight roll-off at noon, luminous warm halo for lamps & windows at dusk/night
  const bloomThreshold = lerp(0.82, 1.18, daylightFactor) - goldenFactor * 0.08
  const bloomStrength = lerp(0.25, 0.10, daylightFactor) + goldenFactor * 0.05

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
