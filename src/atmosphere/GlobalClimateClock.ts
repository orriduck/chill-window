import type { WeatherPreset } from '../store/trainStore'
import type { GlobalLocationSample } from '../world/GlobalRailNetwork'
import type { LandformWeights } from '../world/GlobalRailNetwork'

export const SOLAR_DAY_DURATION_SEC = 20 * 60 // 20 real minutes per 24h UTC planetary cycle
export const SOLAR_HOURS_PER_SEC = 24 / SOLAR_DAY_DURATION_SEC // 0.02 hr/s
export const WEATHER_TRANSITION_DURATION_SEC = 16.0

export interface WeatherMix {
  clear: number
  mist: number
  rain: number
  snow: number
}

export interface PlanetaryClimateSnapshot {
  utcHour: number
  localSolarTime: number
  timezoneOffsetHours: number
  latDeg: number
  lonDeg: number
  dominantWeather: WeatherPreset
  targetWeather: WeatherPreset
  weatherBlend: number
  weatherMix: WeatherMix
  wetness: number
  snowCover: number
  temperatureC: number
  auroraBoost: number
  marshHumidity: number
}

export interface ClimateTestOverride {
  localSolarTime?: number
  weather?: WeatherPreset
  wetness?: number
  snowCover?: number
  freezeClock?: boolean
}

const WEATHER_ORDER: readonly WeatherPreset[] = ['clear', 'mist', 'rain', 'snow']

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

function clamp01(v: number): number {
  return clamp(v, 0, 1)
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function wrapHour24(h: number): number {
  return ((h % 24) + 24) % 24
}

export function computeLocalSolarTime(utcHour: number, lonDeg: number): number {
  return wrapHour24(utcHour + lonDeg / 15.0)
}

export class GlobalClimateClock {
  private utcHour: number
  private rngState: number

  private fromWeather: WeatherPreset = 'snow'
  private targetWeather: WeatherPreset = 'snow'
  private transitionElapsedSec = WEATHER_TRANSITION_DURATION_SEC
  private transitionDurationSec = WEATHER_TRANSITION_DURATION_SEC
  private dwellTimerSec = 52.0

  private wetness = 0.16
  private snowCover = 0.85
  private override: ClimateTestOverride | null = null

  constructor(options?: { initialUtcHour?: number; initialWeather?: WeatherPreset; seed?: number }) {
    // 15.85 UTC at Zurich (9.5°E) -> 16:29 local solar time (rich late-afternoon golden light!)
    this.utcHour = wrapHour24(options?.initialUtcHour ?? 15.85)
    const initW = options?.initialWeather ?? 'snow'
    this.fromWeather = initW
    this.targetWeather = initW
    this.rngState =
      ((options?.seed ??
        (typeof window !== 'undefined' ? Math.floor(Math.random() * 0x7fffffff) : 20261213)) >>>
        0) || 424242
  }

  private nextRand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0
    return this.rngState / 4294967296
  }

  public setSeed(seed: number): void {
    this.rngState = (Math.floor(seed) >>> 0) || 1
  }

  /**
   * Strictly programmatic test override hook (NEVER exposed in UI).
   */
  public setOverride(patch: ClimateTestOverride | null, loc?: GlobalLocationSample): void {
    if (patch === null) {
      this.override = null
      return
    }
    this.override = { ...(this.override ?? {}), ...patch }
    if (typeof patch.localSolarTime === 'number' && loc) {
      this.utcHour = wrapHour24(patch.localSolarTime - loc.lon / 15.0)
    }
    if (patch.weather) {
      this.fromWeather = patch.weather
      this.targetWeather = patch.weather
      this.transitionElapsedSec = this.transitionDurationSec
    }
    if (typeof patch.wetness === 'number') {
      this.wetness = clamp01(patch.wetness)
    }
    if (typeof patch.snowCover === 'number') {
      this.snowCover = clamp01(patch.snowCover)
    }
  }

  private pickNextWeather(loc: GlobalLocationSample): WeatherPreset {
    const weights = loc.corridorClimate.weatherWeights
    const scores: Record<WeatherPreset, number> = {
      clear: Math.max(0.01, weights.clear),
      mist: Math.max(0.01, weights.mist),
      rain: Math.max(0.0, weights.rain),
      snow: Math.max(0.0, weights.snow)
    }

    // Markov persistence: favor staying in current weather when it's still regionally valid
    if (scores[this.targetWeather] > 0.08) {
      scores[this.targetWeather] *= 1.55
    }

    const total = scores.clear + scores.mist + scores.rain + scores.snow
    let r = this.nextRand() * total
    for (const w of WEATHER_ORDER) {
      r -= scores[w]
      if (r <= 0) return w
    }
    return 'clear'
  }

  public step(
    rawDt: number,
    loc: GlobalLocationSample,
    landform?: LandformWeights
  ): PlanetaryClimateSnapshot {
    const dt = Math.max(0, Math.min(0.25, rawDt))

    // 1. Advance planetary UTC clock (unless frozen by deterministic test override)
    if (!this.override?.freezeClock) {
      this.utcHour = wrapHour24(this.utcHour + dt * SOLAR_HOURS_PER_SEC)
    }

    const localSolarTime =
      typeof this.override?.localSolarTime === 'number'
        ? wrapHour24(this.override.localSolarTime)
        : computeLocalSolarTime(this.utcHour, loc.lon)

    // 2. Smooth Markov regional weather evolution (12-20s smooth cross-transitions, zero popping!)
    if (!this.override?.weather) {
      if (this.transitionElapsedSec < this.transitionDurationSec) {
        this.transitionElapsedSec = Math.min(
          this.transitionDurationSec,
          this.transitionElapsedSec + dt
        )
      } else {
        this.dwellTimerSec -= dt
        const curWeight = loc.corridorClimate.weatherWeights[this.targetWeather]
        // Gently accelerate transition when entering an incompatible climate (e.g. snow -> dry warm steppe)
        if (curWeight < 0.03) {
          this.dwellTimerSec = Math.min(this.dwellTimerSec, 2.5)
        }
        if (this.dwellTimerSec <= 0) {
          const nextW = this.pickNextWeather(loc)
          if (nextW !== this.targetWeather) {
            this.fromWeather = this.targetWeather
            this.targetWeather = nextW
            this.transitionDurationSec = 12.0 + this.nextRand() * 8.0
            this.transitionElapsedSec = 0
          }
          this.dwellTimerSec = 42.0 + this.nextRand() * 34.0
        }
      }
    }

    const rawBlend =
      this.transitionDurationSec > 1e-4
        ? clamp01(this.transitionElapsedSec / this.transitionDurationSec)
        : 1.0
    const weatherBlend = smoothstep(0, 1, rawBlend)

    const weatherMix: WeatherMix = { clear: 0, mist: 0, rain: 0, snow: 0 }
    if (this.fromWeather === this.targetWeather) {
      weatherMix[this.targetWeather] = 1.0
    } else {
      weatherMix[this.fromWeather] = 1.0 - weatherBlend
      weatherMix[this.targetWeather] = weatherBlend
    }

    const dominantWeather: WeatherPreset =
      weatherBlend >= 0.5 ? this.targetWeather : this.fromWeather

    // 3. Regional temperature (°C) with diurnal solar curve & weather cooling
    const diurnalPhase = Math.cos(((localSolarTime - 14.5) / 24.0) * Math.PI * 2)
    const diurnalSwing = diurnalPhase * 3.8
    const weatherCooling = weatherMix.snow * -2.8 + weatherMix.rain * -1.4 + weatherMix.mist * -0.8
    const temperatureC = Math.round((loc.corridorClimate.baseTempC + diurnalSwing + weatherCooling) * 10) / 10

    // 4. Smooth weather-reactive surface wetness & snow blanket uniforms
    const marshHumidity = landform ? clamp01(landform.marsh * 0.9 + landform.riverForest * 0.45) : 0
    const targetWetness = clamp01(
      weatherMix.rain * 0.92 +
        weatherMix.mist * 0.44 +
        weatherMix.snow * 0.22 +
        weatherMix.clear * 0.04 +
        marshHumidity * 0.14
    )
    const coldFactor = smoothstep(5.5, -1.5, temperatureC)
    const targetSnow = clamp01(
      loc.corridorClimate.snowTendency * (0.72 + coldFactor * 0.28) + weatherMix.snow * 0.28 - weatherMix.rain * 0.35
    )

    const smoothAlpha = dt > 0 ? 1 - Math.exp(-dt * 0.35) : 1.0
    if (typeof this.override?.wetness === 'number') {
      this.wetness = clamp01(this.override.wetness)
    } else if (this.override?.weather) {
      this.wetness = targetWetness
    } else {
      this.wetness = lerp(this.wetness, targetWetness, smoothAlpha)
    }

    if (typeof this.override?.snowCover === 'number') {
      this.snowCover = clamp01(this.override.snowCover)
    } else if (this.override?.weather) {
      this.snowCover = targetSnow
    } else {
      this.snowCover = lerp(this.snowCover, targetSnow, smoothAlpha)
    }

    // 5. High-latitude aurora brilliance boost (|lat| >= 52° intensifies aurora organically at night!)
    const latAurora = smoothstep(50.0, 65.0, Math.abs(loc.lat))
    const auroraBoost = Math.max(loc.corridorClimate.auroraFactor, latAurora)

    return {
      utcHour: this.utcHour,
      localSolarTime,
      timezoneOffsetHours: loc.timezoneOffsetHours,
      latDeg: loc.lat,
      lonDeg: loc.lon,
      dominantWeather,
      targetWeather: this.targetWeather,
      weatherBlend,
      weatherMix,
      wetness: this.wetness,
      snowCover: this.snowCover,
      temperatureC,
      auroraBoost,
      marshHumidity
    }
  }
}
