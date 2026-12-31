import { describe, expect, it } from 'vitest'
import {
  auditScene,
  checkCrossings,
  checkGradesAndSpans,
  checkIntersections,
  checkJunctionShapes,
  generateCurbAnchors,
  type AuditRoad,
} from '../../world/audit/sceneInvariants'

describe('sceneInvariants: grades, dead-ends & long spans', () => {
  it('passes a smooth, grounded, well-supported bridge ramp', () => {
    const roads: AuditRoad[] = [
      {
        id: 'approach-a',
        cls: 2,
        halfWidthM: 4,
        pts: [
          { x: 0, z: 0, y: 0 },
          { x: 50, z: 0, y: 2.5 }, // 5.0% grade
        ],
      },
      {
        id: 'deck',
        cls: 2,
        bridge: true,
        halfWidthM: 4,
        pts: [
          { x: 50, z: 0, y: 2.5 },
          { x: 80, z: 0, y: 2.5 }, // 30m span, flat
          { x: 110, z: 0, y: 2.5 },
        ],
      },
      {
        id: 'approach-b',
        cls: 2,
        halfWidthM: 4,
        pts: [
          { x: 110, z: 0, y: 2.5 },
          { x: 160, z: 0, y: 0 }, // 5.0% grade
        ],
      },
    ]
    const res = checkGradesAndSpans(roads, undefined, () => 0)
    expect(res.steepSpans).toHaveLength(0)
    expect(res.danglingEnds).toHaveLength(0)
    expect(res.longSpans).toHaveLength(0)
  })

  it('flags steep spans (>8%), dangling elevated endpoints (>0.5m), and long spans (>40m)', () => {
    const roads: AuditRoad[] = [
      {
        id: 'steep-ramp',
        cls: 5,
        bridge: true,
        halfWidthM: 3.5,
        pts: [
          { x: 0, z: 0, y: 0 },
          { x: 20, z: 0, y: 3.0 }, // 15% slope -> steep, AND end is dangling 3m above ground
        ],
      },
      {
        id: 'long-bridge',
        cls: 0,
        bridge: true,
        halfWidthM: 6,
        pts: [
          { x: 100, z: 0, y: 0 },
          { x: 155, z: 0, y: 0 }, // 55m span -> long
        ],
      },
      {
        id: 'tunnel-end',
        cls: 0,
        halfWidthM: 6,
        pts: [
          { x: 200, z: 0, y: 0 },
          { x: 230, z: 0, y: 2.0 }, // ends inside tunnel mouth -> NOT dangling
        ],
      },
    ]
    const res = checkGradesAndSpans(roads, undefined, () => 0, [{ x: 230, z: 0, radiusM: 8 }])
    expect(res.steepSpans).toHaveLength(1)
    expect(res.steepSpans[0].roadId).toBe('steep-ramp')
    expect(res.steepSpans[0].gradePct).toBeCloseTo(15, 1)

    expect(res.danglingEnds).toHaveLength(1)
    expect(res.danglingEnds[0].roadId).toBe('steep-ramp')
    expect(res.danglingEnds[0].heightAboveGroundM).toBeCloseTo(3, 1)

    expect(res.longSpans).toHaveLength(1)
    expect(res.longSpans[0].roadId).toBe('long-bridge')
    expect(res.longSpans[0].lenM).toBeCloseTo(55, 1)
  })
})

describe('sceneInvariants: intersections (十字路口)', () => {
  it('detects 4-way cls<=4 node and flags props & markings inside junction box', () => {
    const roads: AuditRoad[] = [
      { id: 'n', cls: 3, halfWidthM: 5, pts: [{ x: 0, z: 0 }, { x: 0, z: -40 }] },
      { id: 's', cls: 3, halfWidthM: 5, pts: [{ x: 0, z: 0 }, { x: 0, z: 40 }] },
      { id: 'e', cls: 4, halfWidthM: 4, pts: [{ x: 0, z: 0 }, { x: 40, z: 0 }] },
      { id: 'w', cls: 4, halfWidthM: 4, pts: [{ x: 0, z: 0 }, { x: -40, z: 0 }] },
    ]
    const props = [
      { id: 'tree-bad', kind: 'tree', x: 1.5, z: 1.5 }, // inside 5m box
      { id: 'tree-ok', kind: 'tree', x: 12, z: 12 }, // outside
    ]
    const markings = [
      { kind: 'center-dash', x: 0.5, z: 0.5 }, // inside 3.75m inner box
      { kind: 'stop-bar', x: 0, z: 8 }, // outside
    ]
    const res = checkIntersections(roads, props, markings)
    expect(res.nodes).toHaveLength(1)
    expect(res.nodes[0].armCount).toBe(4)
    expect(res.propsInJunctions).toHaveLength(1)
    expect(res.propsInJunctions[0].propId).toBe('tree-bad')
    expect(res.markingsInJunctions).toHaveLength(1)
    expect(res.markingsInJunctions[0].kind).toBe('center-dash')
  })

  it('ignores minor service roads (cls > 4) when building primary intersection nodes', () => {
    const roads: AuditRoad[] = [
      { id: 'a', cls: 9, halfWidthM: 2.5, pts: [{ x: 0, z: 0 }, { x: 10, z: 0 }] },
      { id: 'b', cls: 9, halfWidthM: 2.5, pts: [{ x: 0, z: 0 }, { x: -10, z: 0 }] },
      { id: 'c', cls: 9, halfWidthM: 2.5, pts: [{ x: 0, z: 0 }, { x: 0, z: 10 }] },
    ]
    const res = checkIntersections(roads)
    expect(res.nodes).toHaveLength(0)
  })
})

describe('sceneInvariants: rail-road crossings (公铁交叉口)', () => {
  it('passes clean finite crossings with tight edge lines and safe boom clearance', () => {
    const res = checkCrossings([
      {
        id: 'xc-ok',
        x: 10,
        z: 20,
        railY: 1.2,
        roadY: 1.195,
        boomClearanceM: 0.95,
        edgeLineGapsM: [0.01, 0.02, 0.03],
        profile: [{ y: 1.1 }, { y: 1.2 }, { y: 1.15 }],
      },
    ])
    expect(res.issues).toHaveLength(0)
  })

  it('flags NaN/Inf, isolated null profile rows, edge-line gaps > 0.05m, and low booms < 0.60m', () => {
    const res = checkCrossings([
      {
        id: 'xc-bad',
        x: 10,
        z: NaN,
        railY: Infinity,
        boomClearanceM: 0.42,
        edgeLineGapsM: [0.03, 0.12],
        profile: [{ y: 1.0 }, { y: null }, { y: 1.1 }],
      },
    ])
    const kinds = res.issues.map((i) => i.kind)
    expect(kinds).toContain('non_finite')
    expect(kinds).toContain('isolated_null')
    expect(kinds).toContain('edge_gap')
    expect(kinds).toContain('low_boom')
  })
})

describe('sceneInvariants: circular / blobbed / flattened junctions', () => {
  it('flags circular blob polygons and oversized flares, passes crisp square/diamond junctions', () => {
    const circleRing = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2
      return { x: Math.cos(a) * 14, z: Math.sin(a) * 14 }
    })
    const crispRect = [
      { x: -5, z: -4 },
      { x: 5, z: -4 },
      { x: 5, z: 4 },
      { x: -5, z: 4 },
    ]
    const res = checkJunctionShapes([], [
      { id: 'blob', x: 0, z: 0, ring: circleRing, incidentRoadWidthsM: [6, 6, 6, 6] },
      { id: 'crisp', x: 40, z: 0, ring: crispRect, incidentRoadWidthsM: [8, 8, 8, 8] },
    ])
    expect(res.circularJunctions).toHaveLength(1)
    expect(res.circularJunctions[0].id).toBe('blob')
    expect(res.circularJunctions[0].circularity).toBeGreaterThan(0.95)
    expect(res.circularJunctions[0].reasons).toContain('circular_blob')
    expect(res.circularJunctions[0].reasons).toContain('oversized_flare')
  })

  it('detects flattened highway interchanges missing layer/height separation', () => {
    const roads: AuditRoad[] = [
      {
        id: 'hwy-ns',
        cls: 0,
        halfWidthM: 6,
        layer: 0,
        pts: [
          { x: 0, z: -50, y: 0 },
          { x: 0, z: 50, y: 0 },
        ],
      },
      {
        id: 'hwy-ew-flat',
        cls: 0,
        halfWidthM: 6,
        layer: 0,
        pts: [
          { x: -50, z: 0, y: 1.0 },
          { x: 50, z: 0, y: 1.0 },
        ],
      },
      {
        id: 'hwy-ew-separated',
        cls: 0,
        halfWidthM: 6,
        layer: 1,
        bridge: true,
        pts: [
          { x: -50, z: 25, y: 6.5 },
          { x: 50, z: 25, y: 6.5 },
        ],
      },
    ]
    const res = checkJunctionShapes(roads)
    expect(res.flattenedInterchanges).toHaveLength(1)
    expect(res.flattenedInterchanges[0].roadA).toBe('hwy-ns')
    expect(res.flattenedInterchanges[0].roadB).toBe('hwy-ew-flat')
    expect(res.flattenedInterchanges[0].kind).toBe('missing_layer_separation_3d')
  })
})

describe('sceneInvariants: curb landscape anchor generator (路沿景观辅助)', () => {
  it('places curb anchors facing INTO the road with >= 0.85m tree clearance and respects exclusions', () => {
    const roads: AuditRoad[] = [
      {
        id: 'main-st',
        cls: 4,
        halfWidthM: 4.0,
        pts: [
          { x: 0, z: 0, y: 0 },
          { x: 100, z: 0, y: 0 },
        ],
      },
      {
        id: 'bridge-st',
        cls: 2,
        bridge: true,
        halfWidthM: 5.0,
        pts: [
          { x: 0, z: 60, y: 5 },
          { x: 100, z: 60, y: 5 },
        ],
      },
    ]
    const anchors = generateCurbAnchors(roads, {
      water: [
        {
          ring: [
            { x: 40, z: -20 },
            { x: 60, z: -20 },
            { x: 60, z: 20 },
            { x: 40, z: 20 },
          ],
        },
      ],
    })
    expect(anchors.length).toBeGreaterThan(0)
    // Bridge skipped
    expect(anchors.some((a) => a.roadId === 'bridge-st')).toBe(false)
    // Water excluded
    expect(anchors.some((a) => a.x > 40 && a.x < 60 && a.z > -20 && a.z < 20)).toBe(false)

    for (const a of anchors) {
      if (a.kind === 'tree') {
        expect(a.curbClearanceM).toBeGreaterThanOrEqual(0.85)
        expect(Math.abs(a.z)).toBeGreaterThanOrEqual(4.0 + 0.85 - 1e-4)
      }
      // Verify yawFacingRoad points local +Z directly INTO road centerline (z = 0)
      const dirZ = Math.cos(a.yawFacingRoad)
      const expectedInwardZ = a.z > 0 ? -1 : 1
      expect(dirZ * expectedInwardZ).toBeGreaterThan(0.999)
    }
  })

  it('produces a unified summary score via auditScene', () => {
    const report = auditScene({
      stationId: 'test-st',
      roads: [
        { id: 'r1', cls: 4, halfWidthM: 4, pts: [{ x: 0, z: 0, y: 0 }, { x: 40, z: 0, y: 0 }] },
      ],
      crossings: [{ id: 'c1', x: 10, z: 0, boomClearanceM: 0.3 }],
    })
    expect(report.summary.stationId).toBe('test-st')
    expect(report.summary.counts.crossingIssues).toBe(1)
    expect(report.summary.defectScore).toBe(6)
  })
})
