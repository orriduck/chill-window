import { describe, expect, it } from 'vitest'
import { buildServiceBuildingGuard, newAcc } from '../../world/stations/StationKitGeometry'
import { buildYardCatenary, newYardWires } from '../../world/stations/yardCatenary'
import {
  DENVER_20TH_TERRAIN_MARGIN_A_M,
  DENVER_20TH_TERRAIN_MARGIN_L_M,
  DENVER_20TH_TERRAIN_TAPER_A_M,
  DENVER_20TH_UNDERPASS_A_MAX,
  DENVER_20TH_UNDERPASS_A_MIN,
  DENVER_20TH_UNDERPASS_CENTER_L,
  DENVER_20TH_UNDERPASS_DROP_M,
  DENVER_20TH_UNDERPASS_RAMP_END_L,
  DENVER_20TH_UNDERPASS_TROUGH_HALF_L,
  denver20thTerrainDrop,
  denver20thUnderpassDrop
} from '../../world/stations/stationKits'
import type { KitExclusion, KitPlacer } from '../../world/stations/StationKitGeometry'
import type { KitTrackGraph } from '../../world/stations/kitTrackGraph'

function makeDenverLikePlacer(): KitPlacer {
  return {
    fx: 1,
    fz: 0,
    lx: 0,
    lz: 1,
    ground: () => ({ low: 0, mid: 0, high: 0 }),
    track: (x, z) => [x, z],
    line: (along) => ({ x: along, z: 0, lx: 0, lz: 1, y: 0 }),
    rows: (first, pitch) => {
      const out = []
      for (let s = first; s <= 120; s += pitch) {
        out.push({ s, x: s, z: 0, fx: 1, fz: 0, lx: 0, lz: 1, railY: 0, branch: 0 })
      }
      return out
    }
  }
}

function makeThreeTrackGraph(): KitTrackGraph {
  const makeRun = (z: number, way: number) => ({
    way,
    ends: ['end', 'end'] as unknown as KitTrackGraph['runs'][number]['ends'],
    pts: Array.from({ length: 13 }, (_, i) => ({ x: i * 10, y: 0, z, along: i * 10, ga: i * 10, gl: z, toe: 0 }))
  })
  return {
    runs: [makeRun(-6, 0), makeRun(0, 1), makeRun(6, 2)],
    buffers: [],
    stats: { ways: 3, runs: 3, snapped: 0, switches: 0, joins: 0, buffers: 0, dropped: 0 } as unknown as KitTrackGraph['stats']
  }
}

const emptyEx: KitExclusion = { ballast: [], rails: [], yards: [] } as unknown as KitExclusion

describe('Denver closeup fixes', () => {
  it('buildServiceBuildingGuard detects buildings within turnaround pad radius', () => {
    const kit = {
      // Ring A shed (offset 5, decimetres): a=[396.9, 406.8], l=[-1.2, 4.7]
      a: [[30, 0, -1, 0, 0, 3969, -12, 4068, -12, 4068, 47, 3969, 47]],
      // Ring B building (offset 1, metres): a=[100, 110], l=[20, 30]
      b: [[10, 100, 20, 110, 20, 110, 30, 100, 30]]
    }
    const guard = buildServiceBuildingGuard(kit)
    // road 3627 stub end (410.4, 4.1) with curbR=6.95 + 0.35 = 7.30 hits shed a[194]
    expect(guard(410.4, 4.1, 7.3)).toBe(true)
    // Far from any building
    expect(guard(450, 40, 7.3)).toBe(false)
    // Ring B building check
    expect(guard(114, 25, 5)).toBe(true)
  })

  it('buildYardCatenary skips gantry rows whose beam spans across an overpass deck', () => {
    const graph = makeThreeTrackGraph()
    const placer = makeDenverLikePlacer()

    const unblocked = newAcc()
    const gen0 = buildYardCatenary(graph, placer, emptyEx, unblocked, newYardWires(), new Set())
    while (!gen0.next().done) {}
    expect(unblocked.idx.length).toBeGreaterThan(0)

    // Overpass running diagonally across the yard near x = 15..17, between masts at z = ±9.
    const blocked = newAcc()
    const overpass = (x: number, z: number) => Math.abs(x - 16) < 2 && Math.abs(z) < 5
    const gen1 = buildYardCatenary(graph, placer, emptyEx, blocked, newYardWires(), new Set(), undefined, undefined, overpass)
    while (!gen1.next().done) {}
    expect(blocked.idx.length).toBeLessThan(unblocked.idx.length)
  })

  it('denver20thUnderpassDrop stays <= 8.0% grade and provides >= 4.6 m clearance under bridge soffit', () => {
    const rampLen = DENVER_20TH_UNDERPASS_RAMP_END_L - DENVER_20TH_UNDERPASS_TROUGH_HALF_L
    expect(DENVER_20TH_UNDERPASS_DROP_M / rampLen).toBeLessThanOrEqual(0.08)
    // Trough floor under the rail corridor (centered at l = DENVER_20TH_UNDERPASS_CENTER_L)
    expect(denver20thUnderpassDrop(446, DENVER_20TH_UNDERPASS_CENTER_L)).toBe(-DENVER_20TH_UNDERPASS_DROP_M)
    // Road clearance below railway deck soffit (-1.25 m vs rail top; ground is -0.35 m below rail top)
    expect(DENVER_20TH_UNDERPASS_DROP_M - 0.9).toBeGreaterThanOrEqual(4.6)
    // Street level smoothly restored at ramp ends
    expect(denver20thUnderpassDrop(446, DENVER_20TH_UNDERPASS_CENTER_L + DENVER_20TH_UNDERPASS_RAMP_END_L)).toBeCloseTo(0, 6)
    expect(denver20thUnderpassDrop(446, DENVER_20TH_UNDERPASS_CENTER_L - DENVER_20TH_UNDERPASS_RAMP_END_L)).toBeCloseTo(0, 6)
    expect(denver20thUnderpassDrop(446, DENVER_20TH_UNDERPASS_CENTER_L + DENVER_20TH_UNDERPASS_RAMP_END_L + 1)).toBeNull()
    expect(denver20thUnderpassDrop(430, DENVER_20TH_UNDERPASS_CENTER_L)).toBeNull()
  })

  it('denver20thTerrainDrop preserves the depressed floor while tapering smoothly without 6 m cliffs', () => {
    const aStart = DENVER_20TH_UNDERPASS_A_MIN - DENVER_20TH_TERRAIN_MARGIN_A_M - DENVER_20TH_TERRAIN_TAPER_A_M
    const aEnd = DENVER_20TH_UNDERPASS_A_MAX + DENVER_20TH_TERRAIN_MARGIN_A_M + DENVER_20TH_TERRAIN_TAPER_A_M
    const lOuter = DENVER_20TH_UNDERPASS_RAMP_END_L + DENVER_20TH_TERRAIN_MARGIN_L_M

    expect(denver20thTerrainDrop(446, -18)).toBeCloseTo(-DENVER_20TH_UNDERPASS_DROP_M - 0.65, 6)
    expect(denver20thTerrainDrop(DENVER_20TH_UNDERPASS_A_MAX + DENVER_20TH_TERRAIN_MARGIN_A_M, -18)).toBeCloseTo(-DENVER_20TH_UNDERPASS_DROP_M - 0.65, 6)
    expect(denver20thTerrainDrop(aEnd, -18)).toBeCloseTo(0, 6)
    expect(denver20thTerrainDrop(aEnd + 0.1, -18)).toBeNull()
    expect(denver20thTerrainDrop(aStart - 0.1, -18)).toBeNull()
    expect(denver20thTerrainDrop(446, DENVER_20TH_UNDERPASS_CENTER_L + lOuter)).toBeCloseTo(0, 6)
    expect(denver20thTerrainDrop(446, DENVER_20TH_UNDERPASS_CENTER_L + lOuter + 0.1)).toBeNull()

    // No 6 m step anywhere across the terrain depression footprint (matches LAND_STEP_M = 6 m in openLine.mjs).
    for (let l = DENVER_20TH_UNDERPASS_CENTER_L - lOuter; l <= DENVER_20TH_UNDERPASS_CENTER_L + lOuter; l += 6) {
      let prev = 0
      for (let a = aStart - 6; a <= aEnd + 6; a += 6) {
        const y = denver20thTerrainDrop(a, l) ?? 0
        expect(Math.abs(y - prev), `step along at a=${a}, l=${l}`).toBeLessThan(6.0)
        prev = y
      }
    }
    for (let a = aStart; a <= aEnd; a += 6) {
      let prev = 0
      for (let l = DENVER_20TH_UNDERPASS_CENTER_L - lOuter - 6; l <= DENVER_20TH_UNDERPASS_CENTER_L + lOuter + 6; l += 6) {
        const y = denver20thTerrainDrop(a, l) ?? 0
        expect(Math.abs(y - prev), `step left at a=${a}, l=${l}`).toBeLessThan(6.0)
        prev = y
      }
    }
  })
})
