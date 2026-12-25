import { beforeAll, describe, expect, it } from 'vitest'
// @ts-expect-error offline ESM line tool
import { smoothProfile } from '../../../tools/station-refs/lib/railProfile.mjs'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { legLineAt, loadScapes } from '../../world/legScape'
import { evaluateElevation, evaluateSurveyLift, WorldSpline } from '../../world/WorldSpline'
import { hasTrackside, makeTrackside, tracksideShare } from '../../world/stations/trackside'

const stop = getStationStopS(getStationIndexById('sargans'))
beforeAll(loadScapes)

describe('surveyed rail into a through station', () => {
  it('has no step and stays under 11 per mille before the stop and under 10 after it', () => {
    let last = 0
    for (let s = stop - 15_500; s < stop + 29_000; s += 20) {
      const grade = (evaluateElevation(s + 20) - evaluateElevation(s)) / 20
      expect(Math.abs(grade)).toBeLessThan(s < stop ? 0.011 : 0.01)
      if (s > stop - 15_500) expect(Math.abs(grade - last)).toBeLessThan(0.002)
      last = grade
    }
  })

  it('puts a saved ride on the track, whichever way the line is read', () => {
    for (const at of [-15_000, -11_000, -6_000, -1_000, 0, 4_000].map((d) => stop + d)) {
      const spline = new WorldSpline(at)
      for (const d of [1500, 700, 0, -700, -1500]) expect(spline.sampleLocal(at + d).worldPos.y).toBeCloseTo(evaluateElevation(at + d), 1)
    }
  })

  it('carries the land beside the line up with the rail', () => {
    expect(evaluateSurveyLift(stop - 16_000)).toBe(0)
    expect(evaluateSurveyLift(stop)).toBeCloseTo(evaluateElevation(stop) - 21, 0)
    for (const at of [-9_000, -3_000, 3_000, 9_000].map((d) => stop + d)) {
      const spline = new WorldSpline(at), surface = new UnifiedWorldSurface(spline)
      surface.ensureCacheAround(at)
      const p = spline.sampleLocal(at)
      for (const side of [-14, 14]) {
        const over = surface.sampleTerrainHeight(p.worldPos.x + p.flatLeft.x * side, p.worldPos.z + p.flatLeft.z * side) - p.worldPos.y
        expect(Math.abs(over)).toBeLessThan(6)
      }
    }
  })
})

describe('surveyed rail through the Deutsches Eck', () => {
  it('comes down from Innsbruck to Salzburg and on towards Linz without a step', () => {
    const from = getStationStopS(getStationIndexById('innsbruck-hbf')), to = getStationStopS(getStationIndexById('salzburg-hbf'))
    let steepest = 0, lowest = Infinity
    for (let s = from, y = evaluateElevation(from); s < to + 35_000; s += 50) {
      const next = evaluateElevation(s + 50)
      steepest = Math.max(steepest, Math.abs(next - y) / 50)
      y = next
      if (s < to) lowest = Math.min(lowest, y)
    }
    expect(steepest).toBeLessThan(0.016)
    // Lower than the water of the game, no tree and no grass grows beside the line.
    expect(lowest).toBeGreaterThan(12)
    expect(evaluateElevation(from) - evaluateElevation(to)).toBeGreaterThan(150)
  })
})

describe('surveyed rail over the Arlberg', () => {
  it('climbs 800 m from Sargans, comes down to Innsbruck, and has no step', () => {
    const end = getStationStopS(getStationIndexById('innsbruck-hbf')), y0 = evaluateElevation(stop)
    let top = y0, steepest = 0
    for (let s = stop, y = y0; s < end + 500; s += 50) {
      const next = evaluateElevation(s + 50)
      steepest = Math.max(steepest, Math.abs(next - y) / 50)
      top = Math.max(top, (y = next))
    }
    expect(top - y0).toBeGreaterThan(750)
    expect(steepest).toBeLessThan(0.04)
  })

  it('crosses a deep gorge on the Trisanna bridge', async () => {
    await loadScapes()
    const leg = legLineAt(stop + 90_000, 0)!, at = stop + leg.toGame(leg.line.greatBridges![0].midM)
    const spline = new WorldSpline(at), surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(at)
    const p = spline.sampleLocal(at)
    expect(p.worldPos.y - surface.sampleTerrainHeight(p.worldPos.x, p.worldPos.z)).toBeGreaterThan(70)
  })
})

describe('ground beside a through station', () => {
  it('keeps both sides of a station in one block with a gap', () => {
    const both = makeTrackside({ startM: -2_000, stepM: 10, offsets: [4, 42], unitM: 1, gap: [-1_000, 1_000] }, new Int8Array(401 * 4).fill(5))
    expect([-1_500, 0, 1_500].map((a) => hasTrackside(both, a))).toEqual([true, false, true])
    expect([-1_500, -1_000, 0, 1_000, 1_500].map((a) => tracksideShare(both, a, 10))).toEqual([1, 0, 0, 0, 1])
  })
})

it('keeps a straight grade across a hole of the survey', () => {
  const samples = Array.from({ length: 81 }, (_, i) => [i * 25, 0, 0, 0, 0, i > 30 && i < 44 ? null : i * 0.25])
  const cm = smoothProfile(samples, { reachM: 1_800 })
  for (let i = 5; i < 16; i++) expect(cm[i] - cm[i - 1]).toBeCloseTo(100, -1)
})
