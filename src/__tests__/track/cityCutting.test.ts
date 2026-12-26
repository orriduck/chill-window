import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { MEASURED_LINES } from '../../generated/lines'
import { legWaterY, loadScapes } from '../../world/legScape'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { computeTunnelFactor, evaluateElevation, isBelowWaterPlane, WorldSpline } from '../../world/WorldSpline'
import { departureProfile, departureProfileHeight, type DepartureProfile } from '../../world/railProfile'
import { terminusFoldForStop } from '../../world/terminus'
import { buildLineBridges, newAcc, type KitPlacer } from '../../world/stations/StationKitGeometry'
import { decodeStationKitTerrain, setStationKitTerrain } from '../../world/stations/stationKits'
import { applyTrackside, groundOfLine, openingDepth, tracksideFromJson, tracksideHeight } from '../../world/stations/trackside'

const stopS = getStationStopS(getStationIndexById('zurich-hb'))
const fold = terminusFoldForStop(1, stopS)!.foldS
let profile: DepartureProfile
const terrain = JSON.parse(readFileSync('public/stations/zurich-hb.terrain.json', 'utf8'))
const side = tracksideFromJson(terrain.trackside)

beforeAll(async () => {
  await loadScapes()
  profile = departureProfile('zurich-hb')!
})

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

  it('is the drawn land to the end of the strip, past the disk of the station too', () => {
    setStationKitTerrain('zurich-hb', decodeStationKitTerrain(terrain))
    const spline = new WorldSpline(fold + 1), surface = new UnifiedWorldSurface(spline)
    for (const d of [7000, 13_200, 14_600, 19_300]) {
      const s = fold + d
      spline.rebaseToS(s)
      spline.recenterOriginImmediate(s)
      surface.ensureCacheAround(s)
      const p = spline.sampleLocal(s)
      const drawn = surface.evaluateWorldSurface(p.worldPos.x - p.flatLeft.x * 28, p.worldPos.z - p.flatLeft.z * 28).height - p.worldPos.y
      expect(Math.abs(drawn - tracksideHeight(side, d, 28)), `${d} m`).toBeLessThan(0.6)
    }
    setStationKitTerrain('zurich-hb', null)
  })
})

it('stands on measured ground between 20 and 60 km too, with the lake beside it free of islands', () => {
  const ground = MEASURED_LINES.find((line) => line.id === 'zurich-sargans')!.ground!, strip = groundOfLine(ground)
  const spline = new WorldSpline(fold + 1), surface = new UnifiedWorldSurface(spline)
  const over = (d: number, lat: number) => {
    const s = fold + d
    spline.rebaseToS(s)
    spline.recenterOriginImmediate(s)
    surface.ensureCacheAround(s)
    const p = spline.sampleLocal(s)
    return surface.evaluateWorldSurface(p.worldPos.x - p.flatLeft.x * lat, p.worldPos.z - p.flatLeft.z * lat).height - p.worldPos.y
  }
  for (const d of [21_000, 26_000, 33_500, 38_500, 44_000, 52_000, 59_000]) for (const lat of [28, 100]) expect(Math.abs(over(d, lat) - tracksideHeight(strip, d, lat)), `${d} m`).toBeLessThan(0.6)
  for (const d of [24_500, 25_500, 28_000]) for (const lat of [-60, -100, -150]) expect(over(d, lat) + spline.sampleLocal(fold + d).worldPos.y, `${d} m`).toBeLessThan(legWaterY(fold + d) - 1)
  // The tunnel at Ziegelbrücke: the hill over the bore runs into the measured slopes, with no cliff between them.
  const hill = [-65, -42, -28, -14, 0, 14, 28, 42, 65].map((lat) => over(57_600, lat))
  expect(Math.min(...hill.slice(0, 6))).toBeGreaterThan(8)
  for (let i = 1; i < hill.length; i++) expect(Math.abs(hill[i] - hill[i - 1])).toBeLessThan(26)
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

  it('spans an opening under the line', () => {
    const acc = newAcc()
    buildLineBridges(placer, acc, [[100, 120, -5]])
    const y = acc.pos.filter((_, i) => i % 3 === 1)
    expect(Math.min(...y)).toBeLessThan(-5)
    expect(Math.max(...y)).toBeGreaterThan(0.8)
  })
})
