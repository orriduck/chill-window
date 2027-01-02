import type { WeatherPreset } from '../store/trainStore'
import {
  formatUtcOffset,
  type GlobalLocationSample,
  type LandformWeights
} from '../world/GlobalRailNetwork'
import { computeEquationOfTimeMinutes, getUtcDayOfYear } from './atmosphereOptics'
import { seasonAt, type Season } from './season'
import { davisTundra } from '../world/polar/davisRoute'
import { lyingSnowFraction, seasonalSnowLineM } from './seasonalSnow'

export const WEATHER_TRANSITION_DURATION_SEC = 16.0

export interface WeatherMix {
  clear: number
  mist: number
  rain: number
  snow: number
}

export interface CivilClockSample {
  /** Formatted 12-hour regional civil clock string, e.g. `"10:42 PM"`. */
  timeLabel: string
  /** Regional civil timezone label/offset, e.g. `"UTC+1"` or `"UTC+8"`. */
  zoneLabel: string
  /** Numeric local civil hour in [0, 24) for station clocks & PID displays. */
  civilHours: number
  /** Effective live UTC offset in hours (DST-aware via IANA zone). */
  utcOffsetHours: number
  /** Real IANA timezone identifier, e.g. `"Europe/Zurich"` or `"Asia/Shanghai"`. */
  ianaTimeZone: string
}

export interface PlanetaryClimateSnapshot {
  /** Real UTC hours [0, 24) derived from live wall-clock `Date.now()` (or debug override). */
  utcHour: number
  /** Real UTC day of year (1..366) for seasonal astronomical solar declination. */
  dayOfYear: number
  /** True astronomical local solar time [0, 24) from `(utcHour, lonDeg, dayOfYear)` — drives sky/sun lighting! */
  localSolarTime: number
  /** Real IANA regional civil time [0, 24) — drives HUD & Atlas clock readout! */
  localCivilTime: number
  /** Pre-formatted 12-hour IANA civil clock string (e.g. `"10:42 PM"`). */
  localTimeLabel: string
  /** Pre-formatted IANA offset/zone label (e.g. `"UTC+1"`, `"UTC+8"`, `"UTC-3:30"`). */
  localZoneLabel: string
  /** Active IANA timezone identifier (e.g. `"Europe/Zurich"`, `"Asia/Shanghai"`). */
  ianaTimeZone: string
  timezoneOffsetHours: number
  latDeg: number
  lonDeg: number
  dominantWeather: WeatherPreset
  targetWeather: WeatherPreset
  weatherBlend: number
  weatherMix: WeatherMix
  wetness: number
  snowCover: number
  /** Real elevation (m) above which snow lies today, from the corridor's climate normals and the date. */
  snowLineM: number
  /** Real ground elevation (m) of the line at the train. */
  trackElevationM: number
  /** Lying-snow fraction at the train's real elevation for today's date (0..1), before weather. */
  seasonSnow: number
  season: Season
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
  nowMs?: number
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

export function getRealUtcTimeInfo(nowMs = Date.now()): {
  utcHours: number
  dayOfYear: number
} {
  const d = new Date(nowMs)
  const utcHours =
    d.getUTCHours() +
    d.getUTCMinutes() / 60 +
    d.getUTCSeconds() / 3600 +
    d.getUTCMilliseconds() / 3600000
  return {
    utcHours: wrapHour24(utcHours),
    dayOfYear: getUtcDayOfYear(nowMs)
  }
}

/**
 * True physical local solar time [0, 24) from UTC hours and Earth longitude (`lonDeg / 15`).
 * When `dayOfYear` is provided, applies the astronomical Equation of Time correction.
 */
export function computeLocalSolarTime(
  utcHour: number,
  lonDeg: number,
  dayOfYear?: number
): number {
  const eotHours = typeof dayOfYear === 'number' ? computeEquationOfTimeMinutes(dayOfYear) / 60 : 0
  return wrapHour24(utcHour + lonDeg / 15.0 + eotHours)
}

interface CachedZoneFormatters {
  clock12: Intl.DateTimeFormat
  parts24: Intl.DateTimeFormat
  offsetFmt: Intl.DateTimeFormat
}

const zoneFormatterCache = new Map<string, CachedZoneFormatters>()

function getZoneFormatters(ianaTimeZone: string): CachedZoneFormatters | null {
  let cached = zoneFormatterCache.get(ianaTimeZone)
  if (cached) return cached
  try {
    cached = {
      clock12: new Intl.DateTimeFormat('en-US', {
        timeZone: ianaTimeZone,
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      }),
      parts24: new Intl.DateTimeFormat('en-GB', {
        timeZone: ianaTimeZone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
      }),
      offsetFmt: new Intl.DateTimeFormat('en-US', {
        timeZone: ianaTimeZone,
        timeZoneName: 'shortOffset',
        hour: '2-digit'
      })
    }
    zoneFormatterCache.set(ianaTimeZone, cached)
    return cached
  } catch {
    return null
  }
}

function parseShortOffsetHours(rawZoneName: string, fallbackOffsetHours: number): number {
  if (!rawZoneName) return fallbackOffsetHours
  if (rawZoneName === 'GMT' || rawZoneName === 'UTC') return 0
  const m = rawZoneName.match(/(?:GMT|UTC)([+-])(\d{1,2})(?::?(\d{2}))?/)
  if (!m) return fallbackOffsetHours
  const sign = m[1] === '-' ? -1 : 1
  const hrs = Number.parseInt(m[2], 10)
  const mins = m[3] ? Number.parseInt(m[3], 10) : 0
  return sign * (hrs + mins / 60)
}

function formatHour12Fallback(hourFloat: number): string {
  const norm = wrapHour24(hourFloat)
  const h24 = Math.floor(norm)
  const mins = Math.floor((norm - h24) * 60)
  const suffix = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h12}:${String(mins).padStart(2, '0')} ${suffix}`
}

/**
 * Format real-world regional civil time via `Intl.DateTimeFormat` for any IANA timezone
 * (e.g. `Europe/Zurich`, `Asia/Shanghai`, `America/New_York`, `America/St_Johns`),
 * automatically reflecting real-world DST rules and half-hour offsets.
 */
export function formatCivilTimeInZone(
  nowMs: number,
  ianaTimeZone: string,
  fallbackOffsetHours = 0
): CivilClockSample {
  const fmts = getZoneFormatters(ianaTimeZone)
  if (!fmts) {
    const { utcHours } = getRealUtcTimeInfo(nowMs)
    const civilHours = wrapHour24(utcHours + fallbackOffsetHours)
    return {
      timeLabel: formatHour12Fallback(civilHours),
      zoneLabel: formatUtcOffset(fallbackOffsetHours),
      civilHours,
      utcOffsetHours: fallbackOffsetHours,
      ianaTimeZone
    }
  }

  const date = new Date(nowMs)
  const timeLabel = fmts.clock12.format(date).replace(/\u202f/g, ' ')

  let hh = 0
  let mm = 0
  let ss = 0
  for (const part of fmts.parts24.formatToParts(date)) {
    if (part.type === 'hour') hh = Number.parseInt(part.value, 10) % 24
    else if (part.type === 'minute') mm = Number.parseInt(part.value, 10)
    else if (part.type === 'second') ss = Number.parseInt(part.value, 10)
  }
  const civilHours = wrapHour24(hh + mm / 60 + ss / 3600)

  let tzPart = ''
  for (const part of fmts.offsetFmt.formatToParts(date)) {
    if (part.type === 'timeZoneName') {
      tzPart = part.value
      break
    }
  }
  const utcOffsetHours = parseShortOffsetHours(tzPart, fallbackOffsetHours)
  const zoneLabel = formatUtcOffset(utcOffsetHours)

  return {
    timeLabel,
    zoneLabel,
    civilHours,
    utcOffsetHours,
    ianaTimeZone
  }
}

export class GlobalClimateClock {
  private rngState: number
  private clockProvider: () => number

  private fromWeather: WeatherPreset = 'snow'
  private targetWeather: WeatherPreset = 'snow'
  private transitionElapsedSec = WEATHER_TRANSITION_DURATION_SEC
  private transitionDurationSec = WEATHER_TRANSITION_DURATION_SEC
  private dwellTimerSec = 52.0

  private wetness = 0.16
  private snowCover = 0.85
  private lastDayOfYear = 172
  private primed = false
  private override: ClimateTestOverride | null = null

  // Cache IANA Intl formatting once per second / zone change (zero per-frame Intl churn!)
  private cachedCivilSec = -1
  private cachedCivilZone = ''
  private cachedCivilSample: CivilClockSample | null = null

  constructor(options?: {
    initialWeather?: WeatherPreset
    seed?: number
    clockProvider?: () => number
  }) {
    const initW = options?.initialWeather ?? 'snow'
    this.primed = Boolean(options?.initialWeather)
    this.fromWeather = initW
    this.targetWeather = initW
    this.clockProvider = options?.clockProvider ?? (() => Date.now())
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
   * Strictly programmatic debug/test override hook (NEVER exposed in normal UI).
   */
  public getOverride(): ClimateTestOverride | null {
    return this.override ? { ...this.override } : null
  }

  public setOverride(patch: ClimateTestOverride | null, _loc?: GlobalLocationSample): void {
    if (patch === null) {
      this.override = null
      this.cachedCivilSec = -1
      return
    }
    this.override = { ...(this.override ?? {}), ...patch }
    this.cachedCivilSec = -1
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

  /**
   * Convenience debug/test time override:
   * - `setDebugTimeOverride(13.5)` pins local solar & displayed clock to `1:30 PM` for deterministic testing.
   * - `setDebugTimeOverride(null)` clears the time override and restores live real-world `Date.now()` clock!
   */
  public setDebugTimeOverride(localHours: number | null): void {
    if (localHours === null) {
      if (this.override) {
        const { localSolarTime: _ignored, freezeClock: _ignoredFreeze, ...rest } = this.override
        this.override = Object.keys(rest).length > 0 ? rest : null
      }
      this.cachedCivilSec = -1
      return
    }
    this.override = {
      ...(this.override ?? {}),
      localSolarTime: wrapHour24(localHours),
      freezeClock: true
    }
    this.cachedCivilSec = -1
  }

  private pickNextWeather(loc: GlobalLocationSample): WeatherPreset {
    const weights = loc.corridorClimate.weatherWeights
    const snowfall = snowfallPossible(loc, this.lastDayOfYear)
    const scores: Record<WeatherPreset, number> = {
      clear: Math.max(0.01, weights.clear),
      mist: Math.max(0.01, weights.mist),
      rain: Math.max(0.0, weights.rain + weights.snow * (1 - snowfall)),
      snow: Math.max(0.0, weights.snow * snowfall)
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

    // 1. Real 1:1 wall-clock UTC time (zero synthetic acceleration!)
    const nowMs = typeof this.override?.nowMs === 'number' ? this.override.nowMs : this.clockProvider()
    const { utcHours: realUtcHour, dayOfYear } = getRealUtcTimeInfo(nowMs)
    this.lastDayOfYear = dayOfYear
    const season = seasonAt({ latDeg: loc.lat, elevationM: loc.elevationM, normals: loc.corridorClimate }, dayOfYear)
    // The high-Arctic Davis Strait crossing has persistent snow drifts down to sea level,
    // while Nunavik & Hudson Strait (60°–63°N) keep summer snow on upper granite ridges
    // so coastal tundra, rock shelves, and summer waterways stay open and grounded.
    const tundra = davisTundra(loc.s)
    if (tundra > 0) {
      const highArctic = Math.max(0, Math.min(1, (loc.lat - 63.1) / 0.5))
      const targetSnowLineM = -12 + (-55 - -12) * (highArctic * highArctic * (3 - 2 * highArctic))
      season.snowLineM += tundra * Math.min(0, targetSnowLineM - season.snowLineM)
      season.lyingSnow = lyingSnowFraction(loc.elevationM, season.snowLineM)
      season.grassDormant = Math.max(season.grassDormant, tundra)
    }
    const { snowLineM, lyingSnow: seasonSnow } = season
    const firstStep = !this.primed
    if (firstStep) {
      this.primed = true
      if (!this.override?.weather) {
        this.targetWeather = this.pickNextWeather(loc)
        this.fromWeather = this.targetWeather
      }
    }

    const hasTimeOverride = typeof this.override?.localSolarTime === 'number'
    const localSolarTime = hasTimeOverride
      ? wrapHour24(this.override!.localSolarTime!)
      : computeLocalSolarTime(realUtcHour, loc.lon, dayOfYear)
    const utcHour = hasTimeOverride
      ? wrapHour24(localSolarTime - loc.lon / 15.0)
      : realUtcHour

    // 1b. Real regional IANA civil clock for UI display (distinct from physical solar longitude!)
    let civilSample: CivilClockSample
    if (hasTimeOverride) {
      const overrideCivil = wrapHour24(this.override!.localSolarTime!)
      civilSample = {
        timeLabel: formatHour12Fallback(overrideCivil),
        zoneLabel: formatUtcOffset(loc.timezoneOffsetHours),
        civilHours: overrideCivil,
        utcOffsetHours: loc.timezoneOffsetHours,
        ianaTimeZone: loc.ianaTimeZone
      }
    } else {
      const wholeSec = Math.floor(nowMs / 1000)
      if (
        this.cachedCivilSample &&
        this.cachedCivilSec === wholeSec &&
        this.cachedCivilZone === loc.ianaTimeZone
      ) {
        civilSample = this.cachedCivilSample
      } else {
        civilSample = formatCivilTimeInZone(nowMs, loc.ianaTimeZone, loc.timezoneOffsetHours)
        this.cachedCivilSec = wholeSec
        this.cachedCivilZone = loc.ianaTimeZone
        this.cachedCivilSample = civilSample
      }
    }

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
    const temperatureC = Math.round((season.meanTempC + diurnalSwing + weatherCooling) * 10) / 10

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
      seasonSnow * (0.82 + coldFactor * 0.18) + weatherMix.snow * 0.28 - weatherMix.rain * 0.35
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
    } else if (this.override?.weather || firstStep) {
      this.snowCover = targetSnow
    } else {
      this.snowCover = lerp(this.snowCover, targetSnow, smoothAlpha)
    }

    // 5. High-latitude aurora brilliance boost (|lat| >= 58° intensifies aurora organically at night!)
    const latAurora = smoothstep(58.0, 65.0, Math.abs(loc.lat))
    const auroraBoost = Math.max(loc.corridorClimate.auroraFactor, latAurora)

    return {
      utcHour,
      dayOfYear,
      localSolarTime,
      localCivilTime: civilSample.civilHours,
      localTimeLabel: civilSample.timeLabel,
      localZoneLabel: civilSample.zoneLabel,
      ianaTimeZone: civilSample.ianaTimeZone,
      timezoneOffsetHours: civilSample.utcOffsetHours,
      latDeg: loc.lat,
      lonDeg: loc.lon,
      dominantWeather,
      targetWeather: this.targetWeather,
      weatherBlend,
      weatherMix,
      wetness: this.wetness,
      snowCover: this.snowCover,
      snowLineM,
      trackElevationM: loc.elevationM,
      seasonSnow,
      season,
      temperatureC,
      auroraBoost,
      marshHumidity
    }
  }
}

function snowfallPossible(loc: GlobalLocationSample, dayOfYear: number): number {
  const line = seasonalSnowLineM(loc.corridorClimate, dayOfYear)
  const t = clamp01((line - loc.elevationM) / 900)
  return 1 - t * t * (3 - 2 * t)
}
