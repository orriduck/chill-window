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
  it('follows the surveyed rail from the end of the shared yard', () => {
    for (let d = profile.sharedM + profile.partM; d < 75_500; d += 250) {
      expect(evaluateElevation(fold + d) - evaluateElevation(stopS)).toBeCloseTo(departureProfileHeight(profile, d), 3)
    }
  })

  it('covers the line under the city and leaves the shared yard open', () => {
    for (const d of [3000, 3300, 4000, 4600]) expect(computeTunnelFactor(fold + d)).toBeGreaterThan(0.99)
    for (const d of [1100, 2300, 3650, 5200]) expect(computeTunnelFactor(fold + d)).toBe(0)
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
    const at = (d: number, lat: number) => applyTrackside(side, -0.6, d, lat, departureProfileHeight(profile, d), departureProfileHeight(profile, d), 0) - departureProfileHeight(profile, d)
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
    for (const _ of buildRoads(kit, placer, ex, acc, 2000, { roadGraph, surveyedCutting: (along) => along > 1300 })) void _
    const over: number[] = []
    for (let i = 0; i < acc.pos.length; i += 3) if (Math.abs(acc.pos[i]) < 13) over.push(acc.pos[i + 1])
    return over
  }

  it('carries the deck level from rim to rim with room for the contact line', () => {
    const y = heights()
    expect(Math.min(...y)).toBeGreaterThan(5.8)
    expect(Math.max(...y)).toBeLessThan(8.3)
  })

  it('joins the deck to the street behind it over a wide yard bed, and paves the roof of a covered stretch', () => {
    const wide: KitExclusion = { ...ex, ballast: [{ along0: -900, along1: 900, left0: -40, left1: 40 }] }
    const reach = (flags: number, over: Partial<KitPlacer> = {}) => {
      const acc = newAcc(), own = { ...roadGraph, edges: [row(flags, 100, -14, 100, 14), ...roadGraph.edges.slice(1)], bridges: flags ? roadGraph.bridges : [] }
      for (const _ of buildRoads(kit, { ...placer, ...over }, wide, acc, 2000, { roadGraph: own, surveyedCutting: (along) => along > 1300 })) void _
      return new Set(acc.pos.filter((_, i) => i % 3 === 0).map((x) => Math.round(x)).filter((x) => x > 0 && x <= 35))
    }
    expect(reach(1).size).toBeGreaterThan(2)
    expect(reach(0).size).toBe(0)
    expect(reach(0, { surveyed: () => ({ railY: 0, left: 0, over: 7, cover: true }) }).size).toBeGreaterThan(2)
  })

  it('spans an opening under the line', () => {
    const acc = newAcc()
    buildLineBridges(placer, acc, [[100, 120, -5]])
    const y = acc.pos.filter((_, i) => i % 3 === 1)
    expect(Math.min(...y)).toBeLessThan(-5)
    expect(Math.max(...y)).toBeGreaterThan(0.8)
  })
})
