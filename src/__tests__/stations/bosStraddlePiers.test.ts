import { bostonRoad } from './bostonRoads'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { southBayCut } from '../../world/boston/SouthBayCut'
import { levelAt, makeLevelGround, type LevelGround } from '../../world/stations/levelGround'
import { buildRoadLevels, clampBridgeElevations, type RoadLevels } from '../../world/stations/roadLevels'
import { newAcc, rgb } from '../../world/stations/StationKitGeometry'

const IDENTITY_FRAME = { fx: 1, fz: 0, lx: 0, lz: 1 }
const PIER = rgb(0x88847c)
const SOFFIT = rgb(0x63625e)
const COL_HALF_CLEAR_M = 0.75

type P3 = [number, number, number]
interface SimpleRoad { cls: number; oneway: boolean; bridge: boolean; half: number; pts: P3[]; side: [number, number][]; run: number[] }

function loadBoston(): { raw: RoadLevels; cut: RoadLevels; ground: LevelGround; roads: SimpleRoad[] } {
  const buf = gunzipSync(readFileSync(resolve('tools/station-refs/levels/boston-south.out.json.gz')))
  const raw = JSON.parse(buf.toString('utf8')) as RoadLevels
  const terrain = JSON.parse(readFileSync(resolve('public/stations/boston-south.terrain.json'), 'utf8'))
  const { h, ...meta } = terrain.levels
  const ground = makeLevelGround(meta, new Int8Array(Buffer.from(h, 'base64')))
  const cut = southBayCut(raw, [])
  const roads = cut.roads.map((row) => {
    const pts: P3[] = []
    for (let i = 3; i + 2 < row.length; i += 3) pts.push([row[i], row[i + 1], row[i + 2]])
    const run = [0]
    for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
    return { cls: row[0], oneway: (row[1] & 1) > 0, bridge: (row[1] & 2) > 0, half: row[2], pts, side: [] as [number, number][], run }
  })
  clampBridgeElevations(roads)
  return { raw, cut, ground, roads }
}

function isColor(acc: ReturnType<typeof newAcc>, i: number, target: [number, number, number]): boolean {
  return (
    Math.abs(acc.tint[i * 4] - target[0]) < 0.01 &&
    Math.abs(acc.tint[i * 4 + 1] - target[1]) < 0.01 &&
    Math.abs(acc.tint[i * 4 + 2] - target[2]) < 0.01
  )
}

function buildPiersOnly(data: RoadLevels, ground: LevelGround) {
  const acc = newAcc()
  for (const _ of buildRoadLevels({ ...data, walls: [], covers: [], mouths: [] }, IDENTITY_FRAME, ground, [], acc)) {
    /* drain */
  }
  return acc
}

function spot(r: SimpleRoad, run: number): { a: number; l: number; y: number } {
  let i = 1
  while (i + 1 < r.pts.length && r.run[i] < run) i++
  const p = r.pts[i - 1], q = r.pts[i], len = r.run[i] - r.run[i - 1] || 1
  const f = (run - r.run[i - 1]) / len
  return { a: p[0] + (q[0] - p[0]) * f, l: p[1] + (q[1] - p[1]) * f, y: p[2] + (q[2] - p[2]) * f }
}

function pointInTri(a: number, l: number, tri: number[]): boolean {
  const a0 = tri[0], l0 = tri[1], a1 = tri[3], l1 = tri[4], a2 = tri[6], l2 = tri[7]
  const det = (l1 - l2) * (a0 - a2) + (a2 - a1) * (l0 - l2)
  if (Math.abs(det) < 1e-6) return false
  const u = ((l1 - l2) * (a - a2) + (a2 - a1) * (l - l2)) / det
  const w = ((l2 - l0) * (a - a2) + (a0 - a2) * (l - l2)) / det
  const s = 1 - u - w
  return u >= -0.05 && w >= -0.05 && s >= -0.05
}

describe('Boston South straddle bents & unsupported elevated spans', () => {
  it('supports the pier25-1 overhead viaducts (#3, #63) and long spans (#137, #151, #78) with max span <= 45 m', () => {
    const { cut, ground, roads } = loadBoston()
    const acc = buildPiersOnly(cut, ground)

    const cellM = 12
    const capGrid = new Map<string, number[]>()
    const capTris: number[][] = []
    let straddleSoffitTris = 0

    for (let i = 0; i < acc.idx.length; i += 3) {
      const ia = acc.idx[i], ib = acc.idx[i + 1], ic = acc.idx[i + 2]
      if (acc.nrm[ia * 3 + 1] < -0.99 && isColor(acc, ia, SOFFIT)) {
        const ax = acc.pos[ia * 3], az = acc.pos[ia * 3 + 2]
        const bx = acc.pos[ib * 3], bz = acc.pos[ib * 3 + 2]
        if (Math.hypot(bx - ax, bz - az) > 2.0) straddleSoffitTris++
      }
      if (acc.nrm[ia * 3 + 1] < 0.99 || !isColor(acc, ia, PIER)) continue
      const tri = [
        acc.pos[ia * 3], acc.pos[ia * 3 + 2], acc.pos[ia * 3 + 1],
        acc.pos[ib * 3], acc.pos[ib * 3 + 2], acc.pos[ib * 3 + 1],
        acc.pos[ic * 3], acc.pos[ic * 3 + 2], acc.pos[ic * 3 + 1]
      ]
      const tid = capTris.push(tri) - 1
      const x0 = Math.floor(Math.min(tri[0], tri[3], tri[6]) / cellM)
      const x1 = Math.floor(Math.max(tri[0], tri[3], tri[6]) / cellM)
      const z0 = Math.floor(Math.min(tri[1], tri[4], tri[7]) / cellM)
      const z1 = Math.floor(Math.max(tri[1], tri[4], tri[7]) / cellM)
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const k = `${x},${z}`
        let arr = capGrid.get(k)
        if (!arr) capGrid.set(k, (arr = []))
        arr.push(tid)
      }
    }

    expect(straddleSoffitTris).toBeGreaterThan(20)

    const hasCapUnder = (a: number, l: number, yDeck: number): boolean => {
      const list = capGrid.get(`${Math.floor(a / cellM)},${Math.floor(l / cellM)}`)
      if (!list) return false
      for (const tid of list) {
        const tri = capTris[tid]
        if (tri[2] < yDeck - 0.02 && tri[2] > yDeck - 3.0 && pointInTri(a, l, tri)) return true
      }
      return false
    }

    const mustSupport = [
      { id: 3, label: '#3 (overhead at pier25-1)', maxGapM: 45 },
      { id: 63, label: '#63 (overhead at pier25-1)', maxGapM: 45 },
      { id: 78, label: '#78 (missing-cell ground fallback)', maxGapM: 45 },
      { id: 137, label: '#137 (ramp over road)', maxGapM: 45 },
      { id: 151, label: '#151 (bus/ramp viaduct)', maxGapM: 45 }
    ]

    for (const target of mustSupport) {
      const r = roads[bostonRoad(roads, target.id)]
      expect(r.bridge, target.label).toBe(true)
      const total = r.run[r.run.length - 1]
      const supports = [0]
      for (let s = 3; s <= total - 3; s += 1) {
        const c = spot(r, s)
        if (hasCapUnder(c.a, c.l, c.y)) supports.push(s)
      }
      supports.push(total)
      const merged = [supports[0]]
      for (let i = 1; i < supports.length; i++) {
        if (supports[i] - merged[merged.length - 1] > 4) merged.push(supports[i])
        else merged[merged.length - 1] = supports[i]
      }
      let worstGap = 0
      for (let i = 1; i < merged.length; i++) {
        const s0 = merged[i - 1], s1 = merged[i], gap = s1 - s0
        if (gap <= worstGap) continue
        let elevated = false
        for (let s = s0 + 4; s <= s1 - 4; s += 4) {
          const c = spot(r, s), g = levelAt(ground, c.a, c.l)
          if (g !== null && c.y - g > 3.0) { elevated = true; break }
        }
        if (elevated) worstGap = gap
      }
      expect(worstGap, `${target.label} worst elevated gap=${worstGap.toFixed(1)} m`).toBeLessThanOrEqual(target.maxGapM)
    }
  })

  it('places 0 straddle columns inside any lower carriageway (clearance >= 0.75 m outside road edge)', () => {
    const emptyGround = makeLevelGround({ along0: -100, left0: -100, cellM: 20, rows: 12, columns: 12 }, new Int8Array(144).fill(0))
    const synthetic: RoadLevels = {
      id: 'test-straddle-clear',
      attribution: 'test',
      pierM: 32,
      ground: { v: [], t: [], k: '' },
      // Elevated highway viaduct (y=12) crossing over a wide surface carriageway (y=0, half=8)
      roads: [
        [0, 3, 5.2, -60, 0, 12, 0, 0, 12, 60, 0, 12],
        [0, 1, 8.0, -60, 0, 0, 0, 0, 0, 60, 0, 0]
      ],
      mouths: [],
      walls: [],
      covers: []
    }
    const acc = buildPiersOnly(synthetic, emptyGround)
    let columnVerts = 0
    let intrudingVerts = 0
    for (let i = 0; i < acc.pos.length / 3; i++) {
      if (!isColor(acc, i, PIER)) continue
      const y = acc.pos[i * 3 + 1]
      const l = acc.pos[i * 3 + 2]
      // Sample column side-wall vertices (vertical face, below the bent cap, above ground)
      if (y > 0.5 && y < 9.5 && Math.abs(acc.nrm[i * 3 + 1]) < 0.1) {
        columnVerts++
        if (Math.abs(l) < 8.0 + COL_HALF_CLEAR_M) intrudingVerts++
      }
    }
    expect(columnVerts).toBeGreaterThan(0)
    expect(intrudingVerts).toBe(0)
  })
})
