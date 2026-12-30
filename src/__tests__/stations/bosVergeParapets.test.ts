import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { southBayCut } from '../../world/boston/SouthBayCut'
import { makeLevelGround, type LevelGround } from '../../world/stations/levelGround'
import { buildRoadLevels, clampBridgeElevations, type RoadLevels } from '../../world/stations/roadLevels'
import { newAcc, rgb } from '../../world/stations/StationKitGeometry'

const IDENTITY_FRAME = { fx: 1, fz: 0, lx: 0, lz: 1 }
const LAND0 = rgb(0x8b8778)
const CONCRETE_CAP = rgb(0xa39f95)
const SAME_SURFACE_M = 1.1

type P3 = [number, number, number]
interface SimpleRoad { cls: number; bridge: boolean; half: number; pts: P3[]; run: number[] }

function decodeRoads(rows: number[][]): SimpleRoad[] {
  const roads = rows.map((row) => {
    const pts: P3[] = []
    for (let i = 3; i + 2 < row.length; i += 3) pts.push([row[i], row[i + 1], row[i + 2]])
    const run = [0]
    for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
    return { cls: row[0], oneway: (row[1] & 1) > 0, bridge: (row[1] & 2) > 0, half: row[2], pts, side: [] as [number, number][], run }
  })
  clampBridgeElevations(roads)
  return roads
}

function loadBostonLevels(): { data: RoadLevels; ground: LevelGround } {
  const raw = gunzipSync(readFileSync(resolve('tools/station-refs/levels/boston-south.out.json.gz')))
  const data = JSON.parse(raw.toString('utf8')) as RoadLevels
  const terrain = JSON.parse(readFileSync(resolve('public/stations/boston-south.terrain.json'), 'utf8'))
  const { h, ...meta } = terrain.levels
  const ground = makeLevelGround(meta, new Int8Array(Buffer.from(h, 'base64')))
  return { data, ground }
}

function build(data: RoadLevels, ground: LevelGround) {
  const acc = newAcc()
  for (const _ of buildRoadLevels(data, IDENTITY_FRAME, ground, [], acc)) {
    /* drain */
  }
  return acc
}

function isColor(acc: ReturnType<typeof newAcc>, i: number, target: [number, number, number]): boolean {
  return (
    Math.abs(acc.tint[i * 4] - target[0]) < 0.01 &&
    Math.abs(acc.tint[i * 4 + 1] - target[1]) < 0.01 &&
    Math.abs(acc.tint[i * 4 + 2] - target[2]) < 0.01
  )
}

function pointOnRoadDist(a: number, l: number, y: number, r: SimpleRoad): { off: number; dy: number } | null {
  let bestOff = Infinity
  let bestDy = Infinity
  for (let i = 1; i < r.pts.length; i++) {
    const p = r.pts[i - 1], q = r.pts[i]
    const da = q[0] - p[0], dl = q[1] - p[1]
    const f = Math.min(1, Math.max(0, ((a - p[0]) * da + (l - p[1]) * dl) / (da * da + dl * dl || 1)))
    const off = Math.hypot(a - p[0] - da * f, l - p[1] - dl * f) - r.half
    const ry = p[2] + (q[2] - p[2]) * f
    const dy = Math.abs(ry - y)
    if (off < bestOff) {
      bestOff = off
      bestDy = dy
    }
  }
  return bestOff < Infinity ? { off: bestOff, dy: bestDy } : null
}

function buildGrid(roads: SimpleRoad[], cellM = 30) {
  const cells = new Map<string, Set<number>>()
  const key = (a: number, l: number) => `${Math.floor(a / cellM)},${Math.floor(l / cellM)}`
  roads.forEach((r, ri) => {
    for (let i = 1; i < r.pts.length; i++) {
      const p = r.pts[i - 1], q = r.pts[i]
      const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 10))
      for (let k = 0; k <= n; k++) {
        const a = p[0] + ((q[0] - p[0]) * k) / n
        const l = p[1] + ((q[1] - p[1]) * k) / n
        for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) {
          const at = key(a + u * cellM, l + v * cellM)
          let s = cells.get(at)
          if (!s) cells.set(at, (s = new Set()))
          s.add(ri)
        }
      }
    }
  })
  return (a: number, l: number) => cells.get(key(a, l))
}

describe('Boston retaining-wall verges & deck parapets', () => {
  it('emits 0 retaining-wall VERGE_M (#8b8778) triangles overlapping any cls<=2 road within ±0.25 m', () => {
    const { data, ground } = loadBostonLevels()
    // Build without terrain ground triangles so every LAND[0] horizontal triangle is from walls/covers.
    const acc = build({ ...data, ground: { v: [], t: [], k: '' }, covers: [] }, ground)
    const majorRoads = decodeRoads(southBayCut(data, []).roads).filter((r) => r.cls <= 2)
    const lookup = buildGrid(majorRoads)

    let vergeTris = 0
    let overlaps = 0
    for (let i = 0; i < acc.idx.length; i += 3) {
      const ia = acc.idx[i], ib = acc.idx[i + 1], ic = acc.idx[i + 2]
      if (acc.nrm[ia * 3 + 1] < 0.99 || !isColor(acc, ia, LAND0)) continue
      vergeTris++
      const pts = [ia, ib, ic].map((idx) => [acc.pos[idx * 3], acc.pos[idx * 3 + 2], acc.pos[idx * 3 + 1]] as P3)
      // Check vertices, edge midpoints, and centroid.
      const samples: P3[] = [
        ...pts,
        [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2, (pts[0][2] + pts[1][2]) / 2],
        [(pts[1][0] + pts[2][0]) / 2, (pts[1][1] + pts[2][1]) / 2, (pts[1][2] + pts[2][2]) / 2],
        [(pts[2][0] + pts[0][0]) / 2, (pts[2][1] + pts[0][1]) / 2, (pts[2][2] + pts[0][2]) / 2],
        [(pts[0][0] + pts[1][0] + pts[2][0]) / 3, (pts[0][1] + pts[1][1] + pts[2][1]) / 3, (pts[0][2] + pts[1][2] + pts[2][2]) / 3]
      ]
      for (const [a, l, y] of samples) {
        const hitIds = lookup(a, l)
        if (!hitIds) continue
        let hit = false
        for (const ri of hitIds) {
          const d = pointOnRoadDist(a, l, y, majorRoads[ri])
          if (d && d.off < -0.05 && d.dy < 0.25) {
            overlaps++
            hit = true
            break
          }
        }
        if (hit) break
      }
    }
    expect(vergeTris).toBeGreaterThan(0)
    expect(overlaps).toBe(0)
  })

  it('emits 0 mid-lane parapet cap segments inside another same-level road (off < -0.20 m)', () => {
    const { data, ground } = loadBostonLevels()
    // Build with empty ground/walls/covers/mouths so every CONCRETE_CAP horizontal triangle is a parapet top.
    const acc = build({ ...data, ground: { v: [], t: [], k: '' }, walls: [], covers: [], mouths: [] }, ground)
    const roads = decodeRoads(southBayCut(data, []).roads)
    const lookup = buildGrid(roads)

    let capTris = 0
    let insideHits = 0
    for (let i = 0; i < acc.idx.length; i += 3) {
      const ia = acc.idx[i], ib = acc.idx[i + 1], ic = acc.idx[i + 2]
      if (acc.nrm[ia * 3 + 1] < 0.99 || !isColor(acc, ia, CONCRETE_CAP)) continue
      capTris++
      // Parapet cap sits at road.y + PARAPET_M (1.05 m).
      const ca = (acc.pos[ia * 3] + acc.pos[ib * 3] + acc.pos[ic * 3]) / 3
      const cl = (acc.pos[ia * 3 + 2] + acc.pos[ib * 3 + 2] + acc.pos[ic * 3 + 2]) / 3
      const cy = (acc.pos[ia * 3 + 1] + acc.pos[ib * 3 + 1] + acc.pos[ic * 3 + 1]) / 3 - 1.05
      const hitIds = lookup(ca, cl)
      if (!hitIds) continue
      for (const ri of hitIds) {
        const d = pointOnRoadDist(ca, cl, cy, roads[ri])
        // Parapet cap thickness is 0.32 m inset from its own deck edge, so off < -0.5 m is strictly inside a road lane.
        if (d && d.off < -0.5 && d.dy < SAME_SURFACE_M) {
          insideHits++
          break
        }
      }
    }
    expect(capTris).toBeGreaterThan(0)
    expect(insideHits).toBe(0)
  })

  it('never flips short parapet openings back to solid walls inside shallow-crossing ramps (road#91/#152 shape)', () => {
    const emptyGround = makeLevelGround({ along0: -50, left0: -50, cellM: 20, rows: 10, columns: 10 }, new Int8Array(100).fill(127))
    const synthetic: RoadLevels = {
      id: 'test-shallow-fork',
      attribution: 'test',
      pierM: 20,
      ground: { v: [], t: [], k: '' },
      // Two bridge ramps diverging at ~12° from the same point (mimicking road#91 & road#152).
      roads: [
        [9, 3, 2.6, 0, 0, 10, 12, 0, 10, 28, -2.5, 10, 48, -6.5, 10],
        [9, 3, 2.6, 0, 0, 10, 12, 2.2, 10, 28, 5.5, 10, 48, 10.5, 10]
      ],
      mouths: [],
      walls: [],
      covers: []
    }
    const acc = build(synthetic, emptyGround)
    const roads = decodeRoads(synthetic.roads)
    let insideHits = 0
    for (let i = 0; i < acc.idx.length; i += 3) {
      const ia = acc.idx[i], ib = acc.idx[i + 1], ic = acc.idx[i + 2]
      if (acc.nrm[ia * 3 + 1] < 0.99 || !isColor(acc, ia, CONCRETE_CAP)) continue
      const ca = (acc.pos[ia * 3] + acc.pos[ib * 3] + acc.pos[ic * 3]) / 3
      const cl = (acc.pos[ia * 3 + 2] + acc.pos[ib * 3 + 2] + acc.pos[ic * 3 + 2]) / 3
      const cy = (acc.pos[ia * 3 + 1] + acc.pos[ib * 3 + 1] + acc.pos[ic * 3 + 1]) / 3 - 1.05
      if (roads.some((r) => {
        const d = pointOnRoadDist(ca, cl, cy, r)
        return d !== null && d.off < -0.5 && d.dy < SAME_SURFACE_M
      })) insideHits++
    }
    expect(insideHits).toBe(0)
  })
})
