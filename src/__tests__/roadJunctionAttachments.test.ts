import { expect, it } from 'vitest'
import { buildRoads, newAcc, type KitExclusion, type KitPlacer, type SerializedRoadGraph, type StationKitData } from '../world/stations/StationKitGeometry'

// Exact serialized ce60 production junctions: Aral 413 and unchanged Shalkar 440 (ODbL source fixtures).
const fixtures = [{"id":"aral","junctionId":413,"junction":[6,0,-8781,-9646,-8734,-9683,-8730,-9680,-8726,-9683,-8679,-9646,-8734,-9575,-8781,-9612,-8775,-9629],"edges":[[6,0,30,-9443,-10568,-9385,-10480,-8757,-9665],[6,0,30,-8702,-9665,-8411,-10040,-8241,-10106],[6,0,30,-9091,-8636,-9038,-8876,-8805,-9533,-8758,-9594]]},{"id":"shalkar","junctionId":440,"junction":[9,0,-7336,-1856,-7296,-1855,-7292,-1842,-7279,-1836,-7284,-1796,-7302,-1794,-7315,-1780,-7350,-1799,-7340,-1827],"edges":[[9,0,20,-7304,-2371,-7316,-1856],[9,0,20,-5478,-1436,-6545,-1399,-7082,-1492,-7119,-1794,-7282,-1816],[9,0,20,-7333,-1790,-7410,-1643,-7543,-1548,-8852,-1543]]}]

const kit: StationKitData = { v: 1, id: 'junction-regression', name: 'Junction regression', attribution: 'OpenStreetMap', license: 'ODbL 1.0', travelBearingDeg: 0, platformSideInGame: 'left', tileM: 250, station: null, canopies: [], a: [], b: [], c: [], d: [], roads: [], skyline: { far: [], outer: [], terrain: [] } }
const flat: KitPlacer = { fx: 0, fz: 1, lx: 1, lz: 0, track: (x, z) => [z, x], ground: () => ({ low: 0, mid: 0, high: 0 }), line: a => ({ x: 0, z: a, lx: 1, lz: 0 }) }
const ex: KitExclusion = { trackMinLeft: -10, trackMaxLeft: 6, trackEndAlong: Infinity, boxes: [], rails: [], ballast: [] }

it('retains both outer production junction boundaries and their incoming ribbon attachment edges', () => {
  for (const f of fixtures) {
    const graph: SerializedRoadGraph = { v: 1, edges: f.edges, junctions: [f.junction], crossings: [], bridges: [], portals: [], duals: [] }
    const acc = newAcc()
    for (const _ of buildRoads(kit, flat, ex, acc, 2000, { roadGraph: graph })) void _
    const poly: [number, number][] = []
    for (let i = 2; i < f.junction.length; i += 2) poly.push([f.junction[i] / 10, f.junction[i + 1] / 10])
    const expected = Math.abs(poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0)) / 2
    let drawn = 0
    const vertices = new Set<string>()
    for (let i = 0; i < acc.idx.length; i += 3) {
      const ids = acc.idx.slice(i, i + 3)
      if (!ids.every(v => acc.tint[v * 4 + 2] > 0.99)) continue
      const [a, b, c] = ids.map(v => [acc.pos[v * 3], acc.pos[v * 3 + 2]])
      const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])
      expect(up, `${f.id} upward triangle`).toBeGreaterThan(0)
      drawn += up / 2
      for (const [left, along] of [a, b, c]) vertices.add(`${along.toFixed(6)},${left.toFixed(6)}`)
    }
    expect(drawn, `${f.id} original junction area`).toBeCloseTo(expected, 5)
    for (const p of poly) expect(vertices.has(p.map(n => n.toFixed(6)).join(',')), `${f.id} original attachment boundary ${p}`).toBe(true)
  }
})

it('removes only redundant points when the outer vertex target would otherwise cut the boundary', () => {
  const acc = newAcc()
  const graph: SerializedRoadGraph = { v: 1, edges: [], junctions: [[6, 0, -10000, -10000, -9900, -10000, -9800, -10000, -9800, -9900, -10000, -9900]], crossings: [], bridges: [], portals: [], duals: [] }
  for (const _ of buildRoads(kit, flat, ex, acc, 2000, { roadGraph: graph })) void _
  expect(acc.pos.length / 3).toBe(4)
  expect(acc.idx.length / 3).toBe(2)
})
