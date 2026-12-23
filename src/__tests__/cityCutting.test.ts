import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { computeTunnelFactor, evaluateElevation, isBelowWaterPlane, WorldSpline } from '../world/WorldSpline'
import { departureProfile, departureProfileHeight } from '../world/railProfile'
import { terminusFoldForStop } from '../world/terminus'
import { buildLineBridges, buildRoads, newAcc, type KitExclusion, type KitPlacer, type StationKitData } from '../world/stations/StationKitGeometry'
import { applyTrackside, openingDepth, tracksideFromJson, tracksideHeight } from '../world/stations/trackside'

const stopS = getStationStopS(getStationIndexById('zurich-hb'))
const fold = terminusFoldForStop(1, stopS)!.foldS
const profile = departureProfile('zurich-hb')!
const side = tracksideFromJson(JSON.parse(readFileSync('public/stations/zurich-hb.terrain.json', 'utf8')).trackside)

describe('surveyed departure line', () => {
  it('follows the surveyed rail from the end of the shared yard to the release', () => {
    for (let d = profile.sharedM + profile.partM; d < profile.releaseM[0]; d += 250) {
      expect(evaluateElevation(fold + d) - evaluateElevation(stopS)).toBeCloseTo(departureProfileHeight(profile, d), 3)
    }
    for (let d = profile.releaseM[0]; d < profile.releaseM[1]; d += 50) {
      expect(Math.abs(evaluateElevation(fold + d + 50) - evaluateElevation(fold + d)) / 50).toBeLessThan(0.01)
    }
  })

  it('covers the line under the city and leaves the shared yard open', () => {
    for (const d of [3000, 3300, 4000, 4600]) expect(computeTunnelFactor(fold + d)).toBeGreaterThan(0.99)
    for (const d of [1220, 2300, 3650, 5200]) expect(computeTunnelFactor(fold + d)).toBe(0)
    expect(isBelowWaterPlane(fold + 1900)).toBe(true)
    expect(isBelowWaterPlane(fold + 7800)).toBe(false)
  })

  it('puts a ride saved at 5 km on the track', () => {
    const spline = new WorldSpline(fold + 5000)
    const p = spline.sampleLocal(fold + 5000)
    expect(p.worldPos.y).toBeCloseTo(evaluateElevation(fold + 5000), 1)
  })
})

describe('ground beside the line', () => {
  it('stays below the bed, rises at the cutting and opens under bridges', () => {
    const at = (d: number, lat: number) => applyTrackside(side, profile, -0.6, d, lat, departureProfileHeight(profile, d), 0, 0) - departureProfileHeight(profile, d)
    expect(at(2200, 28)).toBeGreaterThan(5)
    expect(at(2200, 28)).toBeCloseTo(tracksideHeight(side, 2200, 28), 5)
    const [a, b, depth] = side.openings![0]
    expect(openingDepth(side, (a + b) / 2)).toBe(depth)
    expect(at((a + b) / 2, 0)).toBeCloseTo(depth, 5)
    expect(openingDepth(side, a - 5)).toBeNull()
  })
})

describe('bridges of a surveyed cutting', () => {
  /** Line along z at height 0 in a cutting whose rims stand 7 m over the rail beyond 20 m. */
  const rim = (x: number) => Math.min(7, Math.max(-0.5, (Math.abs(x) - 8) * 0.6))
  const placer: KitPlacer = {
    fx: 0, fz: 1, lx: 1, lz: 0,
    track: (x, z) => [z, x],
    ground: (x) => ({ low: rim(x), mid: rim(x), high: rim(x) }),
    line: (a) => ({ x: 0, z: a, lx: 1, lz: 0, y: 0 }),
    departure: (a) => ({ x: 0, z: a, lx: 1, lz: 0, y: 0 }),
    railY: () => 0
  }
  const ex: KitExclusion = { trackMinLeft: -5, trackMaxLeft: 5, trackEndAlong: Infinity, boxes: [], rails: [], ballast: [{ along0: -900, along1: 900, left0: -5, left1: 5 }] }
  const kit = { roads: [] } as unknown as StationKitData
  const row = (flags: number, ...pts: number[]) => [4, flags, 40, ...pts.map((v) => v * 10)]
  const roadGraph = { v: 1, edges: [row(1, 100, -14, 100, 14), row(0, 100, 14, 100, 60), row(0, 100, -60, 100, -14)], junctions: [], crossings: [], bridges: [[0, 1, 65, 0, 280, -1083, 1363]], portals: [], duals: [] }
  const heights = () => {
    const acc = newAcc()
    for (const _ of buildRoads(kit, placer, ex, acc, 2000, { roadGraph, surveyedCutting: true })) void _
    const over: number[] = []
    for (let i = 0; i < acc.pos.length; i += 3) if (Math.abs(acc.pos[i]) < 13) over.push(acc.pos[i + 1])
    return over
  }

  it('carries the deck level from rim to rim with room for the contact line', () => {
    const y = heights()
    expect(Math.min(...y)).toBeGreaterThan(5.8)
    expect(Math.max(...y)).toBeLessThan(8.3)
  })

  it('spans an opening under the line', () => {
    const acc = newAcc()
    buildLineBridges(placer, acc, [[100, 120, -5]])
    const y = acc.pos.filter((_, i) => i % 3 === 1)
    expect(Math.min(...y)).toBeLessThan(-5)
    expect(Math.max(...y)).toBeGreaterThan(0.8)
  })
})
