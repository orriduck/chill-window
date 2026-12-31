import { describe, expect, it } from 'vitest'
import {
  buildRoads,
  buildStreetProps,
  newAcc,
  synthesizeVergeStreetTrees,
  type KitExclusion,
  type KitPlacer,
  type SerializedRoadGraph,
  type StationKitData,
  type StreetProps
} from '../../world/stations/StationKitGeometry'
// @ts-expect-error JS tool module without declaration file
import { compileRoadGraph } from '../../../tools/station-refs/lib/roadGraph.mjs'

function flatPlacer(groundFn: (x: number, z: number) => number = () => 0): KitPlacer {
  return {
    fx: 0, fz: 1, lx: 1, lz: 0,
    track: (x, z) => [z, x],
    ground: (x, z) => {
      const y = groundFn(x, z)
      return { low: y, mid: y, high: y }
    },
    line: (along) => ({ x: 0, z: along, lx: 1, lz: 0, y: 0 }),
    railY: () => 0
  }
}

function emptyKit(): StationKitData {
  return {
    v: 1, id: 'lakeshore-test', name: '', attribution: '', license: '',
    travelBearingDeg: 0, platformSideInGame: 'left', tileM: 100,
    station: null, canopies: [], a: [], b: [], c: [], d: [],
    roads: [], rails: [], tram: [],
    skyline: { far: [], outer: [], terrain: [] }
  }
}

const emptyEx: KitExclusion = {
  trackMinLeft: 0, trackMaxLeft: 0, trackEndAlong: Infinity,
  boxes: [], rails: [], ballast: []
}

describe('Lake Shore Line streetlamp orientation and flat-grade tunnel portals', () => {
  it('points lamp local +x arm toward the roadway so -x sidewalk planters/benches stay off the lane', () => {
    const placer = flatPlacer()
    const kit = emptyKit()
    // Straight road along +z (along 100..220 m), left offset = +100 m, halfWidth = 6 m (>= 5 so lamps appear on both kerbs).
    const graph: SerializedRoadGraph = {
      v: 1,
      edges: [[3, 0, 60, 1000, 1000, 2200, 1000]],
      junctions: [], crossings: [], bridges: [], portals: [], duals: []
    }
    const props: StreetProps = { lamps: [], cars: [], bollards: [], signals: [], signalMasts: [] }
    for (const _ of buildStreetProps(kit, placer, emptyEx, props, { roadGraph: graph })) { /* drain */ }
    expect(props.lamps.length).toBeGreaterThanOrEqual(8)

    for (let i = 0; i < props.lamps.length; i += 4) {
      const lx = props.lamps[i]
      const rotY = props.lamps[i + 3]
      // In Three.js Y-up right-handed coords, Ry(rotY) maps local +x to (cos(rotY), 0, -sin(rotY)).
      const armDirX = Math.cos(rotY)
      const roadCenterX = 100
      const toRoadX = roadCenterX - lx
      // Luminaire arm (+x) must point toward the roadway center.
      expect(armDirX * toRoadX).toBeGreaterThan(0)
      // Sidewalk furniture offset (-1.55 along local +x) must move AWAY from the roadway center.
      const planterX = lx - 1.55 * armDirX
      expect(Math.abs(planterX - roadCenterX)).toBeGreaterThan(Math.abs(lx - roadCenterX))
    }
  })

  it('skips freestanding tunnel portals on flat ground but keeps portals entering a hillside', () => {
    const graph: SerializedRoadGraph = {
      v: 1,
      edges: [],
      junctions: [], crossings: [], bridges: [], duals: [],
      // Portal at (along=100, left=-200), pointing into tunnel along +along (angleDeg=0), halfWidth=6.5 m, cls=1.
      portals: [[1000, -2000, 0, 65, 1]]
    }
    const flatAcc = newAcc()
    for (const _ of buildRoads(emptyKit(), flatPlacer(() => 0), emptyEx, flatAcc, 1000, { roadGraph: graph })) { /* drain */ }
    expect(flatAcc.pos.length).toBe(0)

    const hillAcc = newAcc()
    const hillGround = (_x: number, z: number) => (z > 105 ? 6 : 0)
    for (const _ of buildRoads(emptyKit(), flatPlacer(hillGround), emptyEx, hillAcc, 1000, { roadGraph: graph })) { /* drain */ }
    expect(hillAcc.pos.length).toBeGreaterThan(0)
  })

  it('connects paired flat-grade portals with a continuous asphalt ribbon instead of dead-end stubs', () => {
    const graph: SerializedRoadGraph = {
      v: 1,
      edges: [],
      junctions: [], crossings: [], bridges: [], duals: [],
      // Opposite-facing portals across flat ground (matching Buffalo-Depew / Erie / Rochester rail underpasses).
      portals: [
        [590, -2705, -31, 65, 1],
        [2163, -3781, 151, 65, 1]
      ]
    }
    const acc = newAcc()
    for (const _ of buildRoads(emptyKit(), flatPlacer(() => 0), emptyEx, acc, 1000, { roadGraph: graph })) { /* drain */ }
    // Must emit upward-facing asphalt triangles spanning from near along=59 m to along=216 m.
    let minZ = Infinity, maxZ = -Infinity, upVerts = 0
    for (let i = 0; i < acc.pos.length / 3; i++) {
      if (acc.nrm[i * 3 + 1] > 0.9) {
        upVerts++
        const z = acc.pos[i * 3 + 2]
        if (z < minZ) minZ = z
        if (z > maxZ) maxZ = z
      }
    }
    expect(upVerts).toBeGreaterThanOrEqual(4)
    expect(minZ).toBeLessThan(65)
    expect(maxZ).toBeGreaterThan(210)
  })

  it('emits grade-crossing deck panels, curb trims, and stop lines where a flat portal connector crosses ballast', () => {
    const graph: SerializedRoadGraph = {
      v: 1,
      edges: [],
      junctions: [], crossings: [], bridges: [], duals: [],
      portals: [
        [1000, -400, 90, 65, 1],
        [1000, 400, -90, 65, 1]
      ]
    }
    const exWithTrack: KitExclusion = {
      ...emptyEx,
      ballast: [{ along0: 0, along1: 200, left0: -6, left1: 6 }],
      rails: [{ along0: 0, along1: 200, left: -2 }, { along0: 0, along1: 200, left: 2 }]
    }
    const acc = newAcc()
    for (const _ of buildRoads(emptyKit(), flatPlacer(() => 0), exWithTrack, acc, 1000, { roadGraph: graph })) { /* drain */ }
    // Verify concrete crossing deck panels & white stop lines sit above the bare asphalt ribbon (y = roadLiftM(1) = ~0.04m).
    let panelVerts = 0, stripeVerts = 0
    for (let i = 0; i < acc.pos.length / 3; i++) {
      const y = acc.pos[i * 3 + 1]
      const r = acc.tint[i * 4]
      if (acc.nrm[i * 3 + 1] > 0.9 && y > 0.04 && r > 0.4 && r < 0.55) panelVerts++
      if (acc.nrm[i * 3 + 1] > 0.9 && y > 0.05 && r > 0.85) stripeVerts++
    }
    expect(panelVerts).toBeGreaterThanOrEqual(4)
    expect(stripeVerts).toBeGreaterThanOrEqual(8)
  })

  it('keeps pure cls=9 service parking-aisle junctions tight without bulbous Bezier flares', () => {
    const graph = compileRoadGraph({
      ways: [
        { id: 1, cls: 'service', pts: [[100, 0], [100, 20], [100, 40]] },
        { id: 2, cls: 'service', pts: [[80, 20], [100, 20], [120, 20]] }
      ],
      radiusM: 500
    })
    expect(graph.junctions.length).toBe(1)
    const j = graph.junctions[0]
    expect(j.dominantCls).toBe('service')
    // 4-way 2m half-width service aisles should have crisp 8-point corners (no 12-point Bezier fillet bloat) and tight 2.25m setbacks.
    expect(j.polygon.length).toBeLessThanOrEqual(8)
    for (const a of j.arms) expect(a.setbackM).toBeCloseTo(2.25, 1)
  })

  it('keeps park infill off the widened street and junction apron after graph compilation', () => {
    const kit = emptyKit(), placer = flatPlacer()
    kit.green = [[1000, 1000, 2400, 1000, 2400, 2400, 1000, 2400]]
    const graph: SerializedRoadGraph = {
      v: 1, edges: [[4, 0, 85, 1000, 1500, 2400, 1500]],
      junctions: [[4, 0, 1350, 1450, 1950, 1450, 1950, 2000, 1350, 2000]],
      crossings: [], bridges: [], portals: [], duals: []
    }
    const props: StreetProps = { lamps: [], cars: [], bollards: [], signals: [], signalMasts: [] }
    for (const _ of buildStreetProps(kit, placer, emptyEx, props, { roadGraph: graph })) { /* drain */ }
    const trees = synthesizeVergeStreetTrees(kit, placer, emptyEx)
    expect(trees.length).toBeGreaterThan(50)
    for (let i = 0; i < trees.length; i += 2) {
      const a = trees[i], l = trees[i + 1]
      expect(Math.abs(l - 1500)).toBeGreaterThan(85)
      expect(a >= 1350 && a <= 1950 && l >= 1450 && l <= 2000).toBe(false)
    }
  })

  it('synthesizes denser park trees inside green class=0 polygons while keeping pitches and playgrounds clear', () => {
    const placer = flatPlacer(() => 0)
    const kit = emptyKit()
    kit.trees = [200, 200] // < 40 OSM trees -> triggers synthesis
    // Two 80m x 80m squares: index 0 is park (class 0), index 1 is pitch (class 1).
    kit.green = [
      [1000, 1000, 1800, 1000, 1800, 1800, 1000, 1800],
      [-1800, 1000, -1000, 1000, -1000, 1800, -1800, 1800]
    ]
    kit.greenClasses = [0, 1]
    const synth = synthesizeVergeStreetTrees(kit, placer, emptyEx)
    let parkTrees = 0, pitchTrees = 0
    for (let i = 0; i < synth.length; i += 2) {
      const a = synth[i] / 10, l = synth[i + 1] / 10
      if (a >= 100 && a <= 180 && l >= 100 && l <= 180) parkTrees++
      if (a >= -180 && a <= -100 && l >= 100 && l <= 180) pitchTrees++
    }
    expect(parkTrees).toBeGreaterThanOrEqual(20)
    expect(pitchTrees).toBe(0)
  })

  it('skips cul-de-sac turnaround pads at roadGraph junction-connected service endpoints', () => {
    const graph: SerializedRoadGraph = {
      v: 1,
      edges: [
        // Two perpendicular arterial/service edges meeting a shared junction at (100, 100) with setback gap.
        [4, 0, 40, 800, 1000, 940, 1000],
        [9, 0, 20, 1000, 1060, 1000, 1400]
      ],
      junctions: [[4, 0, 940, 960, 1040, 960, 1040, 1060, 940, 1060]],
      crossings: [], bridges: [], portals: [], duals: []
    }
    const acc = newAcc()
    for (const _ of buildRoads(emptyKit(), flatPlacer(() => 0), emptyEx, acc, 1000, { roadGraph: graph })) { /* drain */ }
    // The junction-connected end at (100, 106) must not grow a circular turnaround pad inside/over the junction (l < 105.5).
    let padInsideJunction = 0
    for (let i = 0; i < acc.pos.length / 3; i++) {
      const a = acc.pos[i * 3], l = acc.pos[i * 3 + 2]
      if (Math.hypot(a - 100, l - 106) < 4.5 && l < 105.0 && acc.nrm[i * 3 + 1] > 0.9) padInsideJunction++
    }
    // Note: junction fill itself exists inside the box, while a true stub disc would protrude past (100 +/- 6, 106).
    expect(padInsideJunction).toBeLessThanOrEqual(12)
  })
})
