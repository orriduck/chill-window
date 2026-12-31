import { describe, expect, it } from 'vitest'
import {
  buildRoads,
  buildStreetProps,
  newAcc,
  type KitExclusion,
  type KitPlacer,
  type SerializedRoadGraph,
  type StationKitData,
  type StreetProps
} from '../../world/stations/StationKitGeometry'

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
})
