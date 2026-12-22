import { readFileSync } from 'node:fs'
import { afterEach, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { WorldSpline } from '../world/WorldSpline'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { makePlacer, stationExclusion } from '../world/stations/StationSurroundings'
import { decodeStationKitTerrain, setBakePreviewKitId, setStationKitTerrain } from '../world/stations/stationKits'
import * as geom from '../world/stations/StationKitGeometry'
// @ts-expect-error Offline pack module has no TypeScript declaration
import { addShenlanApproach } from '../../tools/station-packs/shenlanRoad.mjs'

const id = 'shanghai-hongqiao'
const read = (file: string) => JSON.parse(readFileSync(`public/stations/${file}.json`, 'utf8'))
const kit: geom.StationKitData = read(id)
const stop = getStationStopS(getStationIndexById(id))
const ex = stationExclusion(id, stop)

afterEach(() => {
  setBakePreviewKitId(null)
  setStationKitTerrain(id, null)
})

function roads() {
  setBakePreviewKitId(id)
  setStationKitTerrain(id, decodeStationKitTerrain(read(id + '.terrain')))
  const spline = new WorldSpline(stop)
  const placer = makePlacer(spline, new UnifiedWorldSurface(spline), stop, spline.sampleLocal(stop).worldPos)
  const acc = geom.newAcc()
  // Include every road whose width-expanded bounds can touch the approach.
  const nearby = kit.roads.filter(([, , half, ...xy]) => {
    const a = xy.filter((_, i) => i % 2 === 0), l = xy.filter((_, i) => i % 2 === 1)
    return Math.min(...a) - half < 8100 && Math.max(...a) + half > 7900 &&
      Math.min(...l) - half < -1600 && Math.max(...l) + half > -1800
  })
  for (const _ of geom.buildRoads({ ...kit, roads: nearby }, placer, ex, acc, geom.ROAD_NEAR_MAX_M)) void _
  return { acc, placer }
}

it('joins the original outer edge to OSM node 5085112480 and stops 2.8 m along way 228190808', () => {
  const { acc, placer } = roads()
  const first = acc.pos.length / 3, start = acc.idx.length
  addShenlanApproach({ ...kit, roads: [...kit.roads].reverse() }, placer, ex, geom, acc)
  const added = acc.idx.slice(start)
  expect(added).toHaveLength(12)
  const seam = [...new Set(added.filter(v => v < first))]
  expect(seam).toHaveLength(2)
  const faces: number[][] = []
  for (let i = 0; i < start; i += 3) faces.push(acc.idx.slice(i, i + 3))
  expect(faces.filter(t => seam.every(v => t.includes(v)))).toHaveLength(1)
  const a = (v: number) => acc.pos[3 * v + 2], l = (v: number) => acc.pos[3 * v]
  const center = (i: number) => [(a(i) + a(i + 1)) / 2, (l(i) + l(i + 1)) / 2]
  const [x, y] = center(first), [u, v] = center(first + 2)
  expect(x).toBeCloseTo(801.10567, 4)
  expect(y).toBeCloseTo(-170.63024, 4)
  expect(Math.hypot(u - x, v - y)).toBeCloseTo(2.8, 5)
  expect((v - y) / (u - x)).toBeCloseTo((-157.06 - y) / (825.84 - x), 3)

  // Positive-area intersection requires overlapping projections on every edge normal.
  const separated = (t: number[], other: number[]) => t.some((p, i) => {
    const q = t[(i + 1) % 3]
    const project = (r: number) => (a(q) - a(p)) * (l(r) - l(p)) - (l(q) - l(p)) * (a(r) - a(p))
    const lhs = t.map(project), rhs = other.map(project)
    return Math.max(...rhs) <= Math.min(...lhs) + 1e-7 || Math.min(...rhs) >= Math.max(...lhs) - 1e-7
  })
  for (let i = 0; i < added.length; i += 3) {
    const t = added.slice(i, i + 3)
    const [p, q, r] = t
    expect((a(q) - a(p)) * (l(r) - l(p)) - (l(q) - l(p)) * (a(r) - a(p))).toBeGreaterThan(0)
    for (const vertex of t) expect(placer.track(l(vertex), a(vertex))[1]).toBeLessThan(-14.3)
    expect(faces.some(f => !separated(t, f) && !separated(f, t))).toBe(false)
    faces.push(t)
  }
})

it('leaves the road alone without the mapped connector and rejects changed ballast before writing', () => {
  const { acc, placer } = roads()
  const start = acc.idx.length
  const roadsWithoutLink = kit.roads.filter(r => !(r[3] === 8011 && r[4] === -1706))
  addShenlanApproach({ ...kit, roads: roadsWithoutLink }, placer, ex, geom, acc)
  const wider = { ...ex, ballast: ex.ballast.map(b => ({ ...b, left0: b.left0 - 1 })) }
  expect(() => addShenlanApproach(kit, placer, wider, geom, acc)).toThrow(/Shenlan/)
  expect(acc.idx).toHaveLength(start)
})
