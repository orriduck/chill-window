import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error offline ESM line tool
import { smoothProfile } from '../../tools/station-refs/lib/railProfile.mjs'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { evaluateElevation, evaluateSurveyLift, isSurveyedCorridor, WorldSpline } from '../world/WorldSpline'
import { departureProfileHeight } from '../world/railProfile'
import { arrivalAt, gamePast, surveyPast } from '../world/surveyedRail'
import { applyTrackside, hasTrackside, makeTrackside, tracksideFromJson, tracksideShare } from '../world/stations/trackside'

const stop = getStationStopS(getStationIndexById('sargans'))
const line = arrivalAt('sargans')!
const home = evaluateElevation(line.stopS)
const survey = (s: number) => home + departureProfileHeight(line.profile!, surveyPast(line, s - line.startS))

describe('surveyed rail into a through station', () => {
  it('stretches the survey from stop to stop and back again', () => {
    expect(surveyPast(line, line.lengthM)).toBeCloseTo(line.line.arrive!.surveyM + line.line.leadM, 3)
    for (let past = 70_000; past <= line.lengthM; past += 370) {
      expect(surveyPast(line, past + 10)).toBeGreaterThan(surveyPast(line, past))
      expect(gamePast(line, surveyPast(line, past))).toBeCloseTo(past, 3)
    }
  })

  it('climbs with the survey and is level along the platform', () => {
    for (let s = 60_000; s < stop - 2_200; s += 330) expect(evaluateElevation(s)).toBeCloseTo(survey(s), 3)
    expect(evaluateElevation(stop) - home).toBeCloseTo(survey(stop) - home, 3)
    expect(evaluateElevation(stop) - evaluateElevation(76_000)).toBeGreaterThan(50)
    for (let d = -300; d <= 300; d += 50) expect(evaluateElevation(stop + d)).toBeCloseTo(evaluateElevation(stop), 3)
  })

  it('has no step and stays under 11 per mille before the stop and under 10 after it', () => {
    let last = 0
    for (let s = 75_500; s < 120_000; s += 20) {
      const grade = (evaluateElevation(s + 20) - evaluateElevation(s)) / 20
      expect(Math.abs(grade)).toBeLessThan(s < stop ? 0.011 : 0.01)
      if (s > 75_500) expect(Math.abs(grade - last)).toBeLessThan(0.002)
      last = grade
    }
  })

  it('puts a saved ride on the track, whichever way the line is read', () => {
    for (const at of [76_000, 80_000, 85_000, 90_000, stop, 95_000]) {
      const spline = new WorldSpline(at)
      for (const d of [1500, 700, 0, -700, -1500]) expect(spline.sampleLocal(at + d).worldPos.y).toBeCloseTo(evaluateElevation(at + d), 1)
    }
  })

  it('carries the land beside the line up with the rail', () => {
    expect(evaluateSurveyLift(75_000)).toBe(0)
    expect(evaluateSurveyLift(stop)).toBeCloseTo(evaluateElevation(stop) - 21, 0)
    expect(evaluateSurveyLift(stop + 25_000)).toBe(0)
    for (const at of [82_000, 88_000, stop + 3_000, stop + 9_000]) {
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

describe('ground beside a through station', () => {
  const side = tracksideFromJson(JSON.parse(readFileSync('public/stations/sargans.terrain.json', 'utf8')).trackside)

  it('is measured before the kit ground and leaves the yard alone', () => {
    const { fromM, toM } = line.line.arrive!.trackside!
    expect(side.startM).toBe(fromM)
    expect(tracksideShare(side, -5_000, 20)).toBe(1)
    expect(applyTrackside(side, 3, -1_900, 20, 0, 0, 0)).toBe(3)
    expect(toM).toBeLessThan(-2_000)
    expect(isSurveyedCorridor(stop - 5_000)).toBe(true)
    expect(isSurveyedCorridor(stop - 1_000)).toBe(false)
  })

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
