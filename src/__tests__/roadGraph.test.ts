import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_DP_TOL_M,
  MAX_RAMP_GRADE,
  RAIL_CLEARANCE_M,
  WATER_CLEARANCE_M,
  benchmarkStationRoadGraph,
  compileRoadGraph,
  encodeRoadGraphBinary,
  estimateGraphSize,
  mergeDegree2Chains,
  pairDualCarriageways,
  polygonHasSelfIntersection,
  polygonSignedArea,
  serializeRoadGraph,
  simplifyPolylinePinned
  // @ts-expect-error -- ESM Node script without TypeScript declaration file
} from '../../tools/station-refs/lib/roadGraph.mjs'

describe('Road Stage B1 — offline topology-preserving road-graph compiler', () => {
  it('merges degree-2 chains sharing attributes and splits on bridge, layer, oneway, lanes, or width changes', () => {
    const base = {
      cls: 'primary',
      oneway: 0,
      lanes: 2,
      width: null,
      bridge: false,
      layer: 0,
      name: 'Bahnhofstrasse',
      halfWidthM: 3.3
    }

    // Two identical bidirectional segments meeting at (50, 0) merge into one continuous edge.
    const mergedBi = mergeDegree2Chains([
      { ...base, osmId: 1, pts: [[0, 0], [50, 0]] },
      { ...base, osmId: 2, pts: [[100, 0], [50, 0]] } // reversed orientation still joins cleanly
    ])
    expect(mergedBi.edges).toHaveLength(1)
    expect(mergedBi.mergedCount).toBe(1)
    expect(mergedBi.edges[0].pts).toHaveLength(3)

    // Directed oneway chain merges when tail meets head, but does NOT merge head-to-head.
    const mergedOw = mergeDegree2Chains([
      { ...base, oneway: 1, osmId: 3, pts: [[0, 0], [50, 0]] },
      { ...base, oneway: 1, osmId: 4, pts: [[50, 0], [100, 0]] }
    ])
    expect(mergedOw.edges).toHaveLength(1)

    const opposingOw = mergeDegree2Chains([
      { ...base, oneway: 1, osmId: 5, pts: [[0, 0], [50, 0]] },
      { ...base, oneway: 1, osmId: 6, pts: [[100, 0], [50, 0]] }
    ])
    expect(opposingOw.edges).toHaveLength(2)

    // Attribute changes (bridge, layer, oneway, lanes, width, cls) must preserve the split node.
    const variants = [
      { bridge: true },
      { layer: 1 },
      { oneway: 1 },
      { lanes: 4 },
      { width: 12 },
      { cls: 'secondary' }
    ]
    for (const diff of variants) {
      const res = mergeDegree2Chains([
        { ...base, osmId: 10, pts: [[0, 0], [40, 0]] },
        { ...base, ...diff, osmId: 11, pts: [[40, 0], [80, 0]] }
      ])
      expect(res.edges, `should split on ${JSON.stringify(diff)}`).toHaveLength(2)
    }
  })

  it('pins all junction nodes (0.0 m drift) while simplifying interior edge chains within 0.8 m tolerance', () => {
    const graph = compileRoadGraph({
      ways: [
        // Slightly wiggly east-west road passing through a T-junction at (50, 0)
        {
          cls: 'primary',
          pts: [
            [0, 0],
            [15, 0.3],
            [30, -0.25],
            [50, 0], // junction node
            [70, 0.2],
            [85, 5.0], // big bend (> 0.8 m), must be kept
            [100, 0]
          ]
        },
        // Side street joining at (50, 0)
        {
          cls: 'residential',
          pts: [
            [50, 0],
            [50, 20],
            [50.2, 40],
            [50, 60]
          ]
        }
      ]
    })

    expect(graph.junctions).toHaveLength(1)
    expect(graph.junctions[0].x).toBe(50)
    expect(graph.junctions[0].y).toBe(0)

    // Interior small wobbles (<= 0.8 m) simplified away, while large bend (5 m) preserved
    const eastEdge = graph.edges.find((e: { pts: [number, number][] }) => e.pts.some(([x]) => x === 100))
    expect(eastEdge).toBeDefined()
    expect(eastEdge.pts[0]).toEqual([50, 0])
    expect(eastEdge.pts[eastEdge.pts.length - 1]).toEqual([100, 0])
    expect(eastEdge.pts.some(([, y]: [number, number]) => Math.abs(y - 5.0) < 0.01)).toBe(true)

    const westEdge = graph.edges.find((e: { pts: [number, number][] }) => e.pts.some(([x]) => x === 0))
    expect(westEdge.pts).toEqual([[0, 0], [50, 0]])

    const simp = simplifyPolylinePinned([[0, 0], [10, 0.4], [20, -0.3], [30, 0]], DEFAULT_DP_TOL_M)
    expect(simp).toEqual([[0, 0], [30, 0]])
  })

  it('prunes isolated < 8 m micro-stubs and snaps dangling ends within 1.5 m of a same-level road', () => {
    const graph = compileRoadGraph({
      ways: [
        // Main east-west road with shared vertices at (20, 0) and (100, 0)
        { cls: 'secondary', pts: [[0, 0], [20, 0], [100, 0], [120, 0]] },
        // Dangling side street ending 1.1 m short of the main road -> must snap to (40, 0) creating a junction!
        { cls: 'residential', pts: [[40, 1.1], [40, 40]] },
        // Too-far side street ending 2.5 m short -> must NOT snap
        { cls: 'residential', pts: [[70, 2.5], [70, 40]] },
        // Different-layer overpass ending 0.8 m from surface road -> must NOT snap across layers
        { cls: 'primary', bridge: true, layer: 1, pts: [[90, 0.8], [90, 45]] },
        // Micro-stub spur of length 5 m (< 8 m) off the main road -> must be pruned
        { cls: 'service', pts: [[20, 0], [20, -5]] },
        // Legitimate 15 m cul-de-sac (>= 8 m) -> must be kept
        { cls: 'residential', pts: [[100, 0], [100, -15]] }
      ]
    })

    expect(graph.stats.snappedEnds).toBe(1)
    expect(graph.stats.prunedStubs).toBe(1)

    // Junction at (40, 0) formed by snapping, and junction at (100, 0) from cul-de-sac; NO junction at (20, 0) or (70, 0) or (90, 0)
    const jCoords = graph.junctions.map((j: { x: number; y: number }) => [j.x, j.y])
    expect(jCoords).toContainEqual([40, 0])
    expect(jCoords).toContainEqual([100, 0])
    expect(jCoords).not.toContainEqual([20, 0])
    expect(jCoords).not.toContainEqual([70, 0])
    expect(jCoords).not.toContainEqual([90, 0])
  })

  it('pairs parallel opposite-direction oneway boulevards (same name, < 18 m apart) and rejects non-pairs', () => {
    const edges = [
      // Valid pair: same name, opposite oneway, 10 m apart
      { id: 0, cls: 'primary', oneway: 1, bridge: false, layer: 0, name: 'Bahnhofquai', halfWidthM: 3.3, pts: [[0, 0], [120, 0]] },
      { id: 1, cls: 'primary', oneway: 1, bridge: false, layer: 0, name: 'Bahnhofquai', halfWidthM: 3.3, pts: [[120, 10], [0, 10]] },
      // Same direction -> NOT opposite, must not pair
      { id: 2, cls: 'primary', oneway: 1, bridge: false, layer: 0, name: 'SameDirAve', halfWidthM: 3.3, pts: [[0, 50], [100, 50]] },
      { id: 3, cls: 'primary', oneway: 1, bridge: false, layer: 0, name: 'SameDirAve', halfWidthM: 3.3, pts: [[0, 60], [100, 60]] },
      // Different names -> must not pair
      { id: 4, cls: 'primary', oneway: 1, bridge: false, layer: 0, name: 'AlphaSt', halfWidthM: 3.3, pts: [[0, 100], [100, 100]] },
      { id: 5, cls: 'primary', oneway: 1, bridge: false, layer: 0, name: 'BetaSt', halfWidthM: 3.3, pts: [[100, 110], [0, 110]] },
      // Too far apart (24 m > 18 m) -> must not pair
      { id: 6, cls: 'primary', oneway: 1, bridge: false, layer: 0, name: 'WideBoulevard', halfWidthM: 3.3, pts: [[0, 200], [100, 200]] },
      { id: 7, cls: 'primary', oneway: 1, bridge: false, layer: 0, name: 'WideBoulevard', halfWidthM: 3.3, pts: [[100, 224], [0, 224]] }
    ]

    const res = pairDualCarriageways(edges)
    expect(res.pairs).toHaveLength(1)
    expect(res.boulevardNames).toEqual(['Bahnhofquai'])
    expect(res.pairs[0].separationM).toBeCloseTo(10, 1)
    expect(res.pairs[0].medianWidthM).toBeCloseTo(3.4, 1)
  })

  it('builds valid CCW non-overlapping junction polygons, non-negative setbacks, and prefers OSM crossings at setback lines', () => {
    const graph = compileRoadGraph({
      ways: [
        // 4-way asymmetric intersection + diagonal 5th arm at (0, 0)
        { cls: 'primary', lanes: 4, pts: [[-100, 0], [0, 0], [100, 0]] },
        { cls: 'secondary', lanes: 2, pts: [[0, -80], [0, 0], [0, 80]] },
        { cls: 'residential', pts: [[0, 0], [60, 45]] }
      ],
      crossings: [
        // OSM zebra crossing near the north arm setback
        { x: 0.4, y: 9.2, kind: 'zebra' },
        // Mid-block OSM crossing far from junction
        { x: 60, y: 0.2, kind: 'traffic_signals' }
      ]
    })

    expect(graph.junctions).toHaveLength(1)
    const j = graph.junctions[0]
    expect(j.degree).toBe(5)
    expect(j.polygon.length).toBeGreaterThanOrEqual(5)
    expect(j.polygon.every(([x, y]: [number, number]) => Number.isFinite(x) && Number.isFinite(y))).toBe(true)
    expect(polygonSignedArea(j.polygon)).toBeGreaterThan(20)
    expect(polygonHasSelfIntersection(j.polygon)).toBe(false)

    // Every arm has non-negative setback and trimmed edge remains valid & shorter than original
    for (const arm of j.arms) {
      expect(arm.setbackM).toBeGreaterThanOrEqual(0)
    }
    for (const e of graph.edges) {
      expect(e.setbackStartM).toBeGreaterThanOrEqual(0)
      expect(e.setbackEndM).toBeGreaterThanOrEqual(0)
      expect(e.trimmedLengthM).toBeGreaterThan(0)
    }

    // OSM crossings anchored at exact setback line & mid-block
    const osmSetback = graph.crossings.filter((c: { source: string }) => c.source === 'osm-setback')
    const osmMid = graph.crossings.filter((c: { source: string }) => c.source === 'osm-midblock')
    expect(osmSetback).toHaveLength(1)
    expect(osmSetback[0].kind).toBe('zebra')
    expect(osmMid).toHaveLength(1)
    expect(osmMid[0].kind).toBe('traffic_signals')
  })

  it('computes deterministic bridge ramp/deck clearance profiles (>= 6.5 m rail, >= 3.0 m water, <= 6% grade) and tunnel portal cutoffs', () => {
    const graph = compileRoadGraph({
      ways: [
        // 300 m rail overpass bridge crossing rail at x = 150
        { cls: 'primary', bridge: true, layer: 1, pts: [[0, 0], [300, 0]] },
        // 200 m river bridge crossing water polygon at x in [85, 115]
        { cls: 'secondary', bridge: true, layer: 1, pts: [[0, 100], [200, 100]] },
        // Surface road entering a tunnel at (50, -100)
        { cls: 'tertiary', pts: [[0, -100], [50, -100]] },
        { cls: 'tertiary', tunnel: true, layer: -1, pts: [[50, -100], [150, -100]] }
      ],
      rails: [
        [[150, -40], [150, 40]]
      ],
      water: [
        [[85, 80], [115, 80], [115, 120], [85, 120]]
      ]
    })

    // Rail bridge
    const railBridge = graph.bridges.find((b: { crossesRail: boolean }) => b.crossesRail)
    expect(railBridge).toBeDefined()
    expect(railBridge.noBallastCut).toBe(true)
    expect(railBridge.clearanceM).toBeGreaterThanOrEqual(RAIL_CLEARANCE_M)
    expect(railBridge.maxGrade).toBeLessThanOrEqual(MAX_RAMP_GRADE)
    // Verify deck peak and exact ramp slope on every segment
    const peakRail = Math.max(...railBridge.profile.map((p: { dy: number }) => p.dy))
    expect(peakRail).toBeCloseTo(RAIL_CLEARANCE_M, 2)
    for (let i = 0; i + 1 < railBridge.profile.length; i++) {
      const ds = railBridge.profile[i + 1].s - railBridge.profile[i].s
      const dy = Math.abs(railBridge.profile[i + 1].dy - railBridge.profile[i].dy)
      if (ds > 0.01) expect(dy / ds).toBeLessThanOrEqual(MAX_RAMP_GRADE + 1e-6)
    }

    // Water bridge
    const waterBridge = graph.bridges.find((b: { crossesWater: boolean }) => b.crossesWater)
    expect(waterBridge).toBeDefined()
    expect(waterBridge.clearanceM).toBeGreaterThanOrEqual(WATER_CLEARANCE_M)
    expect(waterBridge.maxGrade).toBeLessThanOrEqual(MAX_RAMP_GRADE)

    // Tunnel excluded from surface edges, and portal marker emitted right at (50, -100)
    expect(graph.edges.every((e: { tunnel: boolean; layer: number }) => !e.tunnel && e.layer >= 0)).toBe(true)
    expect(graph.portals).toHaveLength(1)
    expect(graph.portals[0]).toMatchObject({ x: 50, y: -100, edgeEnd: 'end' })
    expect(graph.portals[0].ux).toBeCloseTo(1, 2) // points into tunnel (+x)
  })

  it('compiles zurich-hb, basel-sbb, and plovdiv cleanly with zero seams/stubs/bad junctions and compact serialization', () => {
    for (const id of ['zurich-hb', 'basel-sbb', 'plovdiv']) {
      const sPath = resolve('docs/landscape/stations/streets', `${id}.json`)
      const oPath = resolve('docs/landscape/stations/osm', `${id}.json`)
      const kPath = resolve('public/stations', `${id}.json`)
      if (!existsSync(sPath) || !existsSync(oPath)) continue

      const streets = JSON.parse(readFileSync(sPath, 'utf8'))
      const osm = JSON.parse(readFileSync(oPath, 'utf8'))
      const kit = existsSync(kPath) ? JSON.parse(readFileSync(kPath, 'utf8')) : null
      const report = benchmarkStationRoadGraph({ id, streets, osm, kit })

      expect(report.runtimeMs, `${id} runtime`).toBeLessThan(5_000)
      expect(report.after.seams, `${id} remaining seams`).toBe(0)
      expect(report.after.microStubs, `${id} remaining micro-stubs`).toBe(0)
      expect(report.after.badJunctions, `${id} bad junction polygons`).toBe(0)
      expect(report.after.pinnedJunctionMaxDriftM, `${id} pinned junction drift`).toBe(0)
      expect(report.after.centrelineDriftP90M, `${id} p90 drift`).toBeLessThanOrEqual(0.5)
      expect(report.after.maxRampGrade, `${id} max ramp grade`).toBeLessThanOrEqual(MAX_RAMP_GRADE)
      expect(report.after.pairedDualCarriageways, `${id} paired dual carriageways`).toBeGreaterThan(0)
      expect(report.after.railBridgesPreserved, `${id} rail bridges`).toBeGreaterThan(0)
      expect(report.after.tunnelPortals, `${id} tunnel portals`).toBeGreaterThan(0)

      // Compact serialization & binary size estimator sanity
      const graph = compileRoadGraph({ streets, osm })
      const ser = serializeRoadGraph(graph)
      const bin = encodeRoadGraphBinary(ser)
      const est = estimateGraphSize(graph, kit?.roads ?? null)
      expect(bin.length).toBeLessThan(est.compiledJson.rawBytes)
      expect(est.compiledBinary.gzipBytes).toBeLessThan(est.compiledJson.gzipBytes)
      expect(est.estimatedPackImpact.estimatedGlbGzipDeltaBytes).toBeLessThanOrEqual(0)
    }
  }, 30_000)
})
