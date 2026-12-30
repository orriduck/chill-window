import { expect, test } from 'vitest'
import { computeIblBlendState, IBL_PRESET_IDS } from '../../atmosphere/iblBlend'

function weights(night: number, golden = 0.998, weather: 'mist' | 'rain' | 'clear' | 'snow' = 'mist') {
  const s = computeIblBlendState({ daylightFactor: 0.619, goldenFactor: golden, nightFactor: night, weather })
  return IBL_PRESET_IDS.map(id => (s.primary === id ? 1 - s.blend : 0) + (s.secondary === id ? s.blend : 0))
}
const distance = (a: number[], b: number[]) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0)

test('mist reaches the same overcast radiance before swapping two maps in either direction', () => {
  expect(weights(0.08)).toEqual([0, 0, 1, 0])
  for (const g of [0, 0.449999, 0.45, 0.998, 1]) {
    for (const boundary of [0.06, 0.08, 0.10]) for (const eps of [1e-4, 1e-6, 1e-9]) {
      const before = weights(boundary - eps, g), after = weights(boundary + eps, g)
      expect(distance(before, after)).toBeLessThan(25 * eps)
      expect(distance(after, before)).toBeLessThan(25 * eps)
    }
    for (let i = 0; i <= 1000; i++) {
      const w = weights(i / 1000, g)
      expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12)
      expect(w.every(v => v >= 0 && v <= 1)).toBe(true)
      expect(w.filter(v => v > 0).length).toBeLessThanOrEqual(2)
    }
  }
  // Unchanged endpoints and neighbouring schedules: no new noon/golden,
  // weather or night transition is introduced outside the local mist interval.
  expect(weights(0.06)).toEqual([0, 0.21999999999999997, 0.78, 0])
  expect(weights(0.10)).toEqual([0, 0, 0.9, 0.1])
  expect(weights(0.08, 0.998, 'rain')).toEqual([0, 0, 0.92, 0.08])
  expect(weights(0.08, 0.998, 'clear')).toEqual([0, 0.92, 0, 0.08])
  expect(weights(0.08, 0.998, 'snow')).toEqual([0, 0.92, 0, 0.08])
  expect(weights(0, 0.2, 'clear')).toEqual([0.77, 0.22999999999999998, 0, 0])
  expect(weights(0.04, 0.44)).toEqual([0.21999999999999997, 0, 0.78, 0])
  expect(weights(0.04, 0.45)).toEqual([0, 0.21999999999999997, 0.78, 0])
})
