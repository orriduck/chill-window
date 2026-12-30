import { describe, expect, it } from 'vitest'
import {
  buildRingB,
  buildRingBFar,
  takeKitTracks,
  type Acc,
  type KitExclusion,
  type KitPlacement,
  type KitPlacer,
  type KitTracks,
  type StationKitData
} from '../../world/stations/StationKitGeometry'
import type { KitTrackResult } from '../../world/stations/kitTrackLay'
import { RAIL_STACK_M, type KitTrackGraph } from '../../world/stations/kitTrackGraph'

function flatPlacer(farBlocked?: (x: number, z: number, radiusM: number) => boolean): KitPlacer {
  return {
    fx: 1,
    fz: 0,
    lx: 0,
    lz: 1,
    ground: () => ({ low: 0, mid: 0, high: 0 }),
    track: (x, z) => [x, z],
    line: (along) => ({ x: along, z: 0, lx: 0, lz: 1, y: 0 }),
    farBlocked
  }
}

const emptyEx: KitExclusion = {
  trackMinLeft: -8,
  trackMaxLeft: 8,
  trackEndAlong: Infinity,
  boxes: [],
  rails: [],
  ballast: []
}

function makeKit(b: number[][]): StationKitData {
  return {
    v: 1,
    id: 'test',
    name: 'Test',
    travelBearingDeg: 0,
    platformSideInGame: 1,
    tileM: 250,
    station: null,
    canopies: [],
    platforms: [],
    a: [],
    b,
    bf: b,
    bt: [],
    lc: [],
    water: [],
    green: [],
    trees: [],
    rails: [],
    tram: [],
    signals: [],
    c: [],
    d: [],
    roads: []
  } as unknown as StationKitData
}

function drain(gen: Generator<void, void, void>): void {
  while (!gen.next().done) {
    // step generator
  }
}

describe('P1 Batch 2 yard & boundary fixes', () => {
  it('takeKitTracks syncs dead-end buffer stop heights to resolved track endpoints', () => {
    const graph: KitTrackGraph = {
      runs: [
        {
          way: 0,
          ends: ['dead-end', 'junction'],
          pts: [
            { x: 100, z: 20, y: 4.5, toe: -0.1, along: 0, ga: 100, gl: 20 },
            { x: 110, z: 20, y: 4.0, toe: -0.1, along: 10, ga: 110, gl: 20 },
            { x: 120, z: 20, y: 3.5, toe: -0.1, along: 20, ga: 120, gl: 20 }
          ]
        },
        {
          way: 1,
          ends: ['junction', 'dead-end'],
          pts: [
            { x: 200, z: -15, y: 2.0, toe: -0.1, along: 0, ga: 200, gl: -15 },
            { x: 210, z: -15, y: 2.5, toe: -0.1, along: 10, ga: 210, gl: -15 }
          ]
        }
      ],
      buffers: [
        // Stale pre-resolution heights (e.g. sloped terrain before TrackNetwork.resolveHeights)
        { x: 100, z: 20, y: 4.5, dx: -1, dz: 0, run: 0, end: 0 },
        { x: 210, z: -15, y: 2.5, dx: 1, dz: 0, run: 1, end: 1 },
        // Legacy buffer without run/end linkage stays unchanged
        { x: 300, z: 30, y: 1.25, dx: 1, dz: 0 }
      ],
      stats: {
        ways: 2,
        runs: 2,
        snapped: 0,
        droppedSlivers: 0,
        blockedBuffers: 0,
        ends: { 'dead-end': 2, junction: 2, turnout: 0, crossing: 0, cut: 0, 'kit-edge': 0 },
        maxTurnoutErrM: 0,
        ballastOverlaps: 0
      }
    }

    // Heights returned by TrackNetwork.resolveHeights() are rail-top heights.
    const resolvedRailTops = Float64Array.from([1.62, 1.42, 1.22, 0.82, 0.62])
    const stubTracks = { lines: [] } as unknown as KitTracks
    takeKitTracks(graph, stubTracks, { heights: resolvedRailTops, joins: new Float64Array(), switches: new Float64Array() } as unknown as KitTrackResult)

    expect(graph.runs[0].pts[0].y).toBeCloseTo(1.62 - RAIL_STACK_M, 4)
    expect(graph.runs[1].pts[1].y).toBeCloseTo(0.62 - RAIL_STACK_M, 4)
    expect(graph.buffers[0].y).toBeCloseTo(1.62 - RAIL_STACK_M, 4)
    expect(graph.buffers[1].y).toBeCloseTo(0.62 - RAIL_STACK_M, 4)
    expect(graph.buffers[2].y).toBeCloseTo(1.25, 4)
  })

  it('buildRingB skips buildings blocked by placer.farBlocked past 2 km', () => {
    const inside = [80, 1950, 40, 1970, 40, 1970, 60, 1950, 60]
    const beyond = [80, 2050, 40, 2070, 40, 2070, 60, 2050, 60]
    const kit = makeKit([inside, beyond])
    const placer = flatPlacer((x) => x > 2000)
    const accs = new Map<string, Acc>()
    const out: KitPlacement[] = []

    drain(buildRingB(kit, placer, emptyEx, 500, accs, out))

    expect(out).toHaveLength(1)
    expect(out[0].index).toBe(0)
  })

  it('buildRingBFar skips buildings blocked by placer.farBlocked past 2 km', () => {
    const inside = [80, 1950, 40, 1970, 40, 1970, 60, 1950, 60]
    const beyond = [80, 2050, 40, 2070, 40, 2070, 60, 2050, 60]
    const kit = makeKit([inside, beyond])
    const placer = flatPlacer((x) => x > 2000)
    const accs = new Map<string, Acc>()

    drain(buildRingBFar(kit, placer, emptyEx, 500, accs, kit.bf, 0, kit.b))

    const totalIdx = [...accs.values()].reduce((sum, a) => sum + a.idx.length, 0)
    expect(accs.size).toBe(1)
    expect(totalIdx).toBeGreaterThan(0)
    expect([...accs.keys()][0]).toBe('4,0')
  })
})
