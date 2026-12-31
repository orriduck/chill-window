import { describe, expect, it } from 'vitest'
import {
  WEATHER_EASE_TAU_SEC,
  computeAtmosphereLightingProfile,
  computeBlendedAtmosphereProfile,
  easeToward
} from '../../atmosphere/atmosphereOptics'

function run(seconds: number, dt = 1 / 45): number {
  let v = 0
  for (let t = 0; t < seconds - 1e-9; t += dt) v = easeToward(v, 1, dt)
  return v
}

describe('weather easing', () => {
  it('eases a step change over several seconds with no instant jump', () => {
    expect(run(1 / 45)).toBeLessThan(0.02)
    expect(run(WEATHER_EASE_TAU_SEC)).toBeCloseTo(1 - Math.exp(-1), 2)
    expect(run(WEATHER_EASE_TAU_SEC * 5)).toBeGreaterThan(0.99)
    expect(WEATHER_EASE_TAU_SEC * 3).toBeGreaterThanOrEqual(6)
    expect(easeToward(0.3, 1, 0)).toBe(0.3)
  })

  it('is frame-rate independent', () => {
    expect(run(4, 1 / 45)).toBeCloseTo(run(4, 1 / 120), 6)
  })

  it('blends fog continuously across a weather mix', () => {
    const base = { timeOfDay: 13, latDeg: 46.8 }
    const clear = computeAtmosphereLightingProfile({ ...base, weather: 'clear' }).fogDensity
    const mist = computeAtmosphereLightingProfile({ ...base, weather: 'mist' }).fogDensity
    const at = (m: number) =>
      computeBlendedAtmosphereProfile({ ...base, mix: { clear: 1 - m, mist: m, rain: 0, snow: 0 } }).fogDensity
    expect(at(0)).toBeCloseTo(clear, 9)
    expect(at(1)).toBeCloseTo(mist, 9)
    expect(at(0.5)).toBeCloseTo((clear + mist) / 2, 9)
    expect(Math.abs(at(0.51) - at(0.49))).toBeLessThan((mist - clear) * 0.05)
  })

  it('preserves nearby city contrast in clear air while distant paths accumulate haze', () => {
    const clear = computeAtmosphereLightingProfile({ timeOfDay: 12.5, latDeg: 47.4, weather: 'clear' })
    // Conservative ground-level ray: the humid layer is at its densest here.
    const extinction = clear.fogDensity + clear.heightFogDensity
    expect(Math.exp(-extinction * 500)).toBeGreaterThan(0.90)
    expect(1 - Math.exp(-clear.fogDensity * 5_000)).toBeGreaterThan(0.15)
    const mist = computeAtmosphereLightingProfile({ timeOfDay: 12.5, latDeg: 47.4, weather: 'mist' })
    expect(mist.fogDensity).toBeGreaterThan(clear.fogDensity * 10)
  })
})
