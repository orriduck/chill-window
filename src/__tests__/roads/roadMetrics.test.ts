import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { MAJOR, expectedWidthM, kitJunctions, matchPoints, measureTile, readWay, sampleWays, wayGaps } from '../../../scripts/lib/roadMetrics.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { deriveStreets } from '../../../tools/station-refs/lib/streets.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { KIT_ROAD_FLAG_BRIDGE, KIT_ROAD_FLAG_ONEWAY, buildKit, encodeRoadFlags, isSubsurfaceRoad, roadHalfWidthDm } from '../../../tools/station-refs/lib/kit.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { makeFrame } from '../../../tools/station-refs/lib/geo.mjs'
import { decodeKitRoad, roadGraphCrossingPaths } from '../../world/stations/StationKitGeometry'

describe('road metrics', () => {
  it('encodes and decodes v2 kit roads (flags + halfWidthDm) and keeps legacy v1 backward compatibility', () => {
    const flags = encodeRoadFlags({ bridge: true, oneway: true, layer: 2 })
    expect(flags & KIT_ROAD_FLAG_BRIDGE).toBe(KIT_ROAD_FLAG_BRIDGE)
    expect(flags & KIT_ROAD_FLAG_ONEWAY).toBe(KIT_ROAD_FLAG_ONEWAY)
    const v2 = decodeKitRoad([2, flags, roadHalfWidthDm('primary', { lanes: 2, oneway: 1 }), 0, 0, 100, 0])
    expect(v2).toMatchObject({ cls: 2, bridge: true, oneway: true, layer: 2, halfWidthM: 3.3, coordOffset: 3 })

    const negFlags = encodeRoadFlags({ layer: -1 })
    expect(decodeKitRoad([4, negFlags, 40, 0, 0, 50, 0]).layer).toBe(-1)

    const v1 = decodeKitRoad([2, 1, 0, 0, 100, 0])
    expect(v1).toMatchObject({ cls: 2, bridge: true, oneway: false, layer: 0, halfWidthM: 5.5, coordOffset: 2 })

    const over = [4, encodeRoadFlags({ bridge: true, layer: 1 }), 33, -1000, 0, 1000, 0]
    const under = [6, encodeRoadFlags({ layer: 0 }), 30, 0, 0, 0, 800]
    expect(kitJunctions([over, under], 500)).toHaveLength(0)
  })

  it('deduplicates opposite-facing overlapping crosswalks on short connector stubs and prefers OSM-tagged crossings', () => {
    const crossings = roadGraphCrossingPaths({
      v: 1,
      edges: [],
      junctions: [],
      bridges: [],
      portals: [],
      duals: [],
      crossings: [
        [-1232, -2539, 71, 50, 4],
        [-1231, -2533, -109, 50, 1],
        [-1192, -2420, 71, 65, 4]
      ]
    }, 600)
    expect(crossings).toHaveLength(2)
    // Kept the OSM-tagged crossing (-109 deg) over the synthetic setback (71 deg) on the overlapping stub.
    expect(crossings[0].pts[1][1]).toBeLessThan(crossings[0].pts[0][1])
  })
})
