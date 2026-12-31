import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { southBayCut } from '../../world/boston/SouthBayCut'
import { makeLevelGround, type LevelGround } from '../../world/stations/levelGround'
import { buildRoadLevels, clampBridgeElevations, type RoadLevels } from '../../world/stations/roadLevels'
import { newAcc, rgb, ROAD_MARK_CODE } from '../../world/stations/StationKitGeometry'

const IDENTITY_FRAME = { fx: 1, fz: 0, lx: 0, lz: 1 }
const PIER = rgb(0x88847c)
const VERTS_OF_BOX = 20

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

function buildAcc(data: RoadLevels, ground: LevelGround) {
  const acc = newAcc()
  for (const _ of buildRoadLevels(data, IDENTITY_FRAME, ground, [], acc)) {
    /* drain */
  }
  return acc
}

function meshHeightAt(groundData: RoadLevels['ground'], a: number, l: number): number | null {
  const { v, t } = groundData
  let best = -Infinity
  for (let i = 0; i < t.length; i += 3) {
    const a0 = v[t[i] * 3], l0 = v[t[i] * 3 + 1], y0 = v[t[i] * 3 + 2]
    const a1 = v[t[i + 1] * 3], l1 = v[t[i + 1] * 3 + 1], y1 = v[t[i + 1] * 3 + 2]
    const a2 = v[t[i + 2] * 3], l2 = v[t[i + 2] * 3 + 1], y2 = v[t[i + 2] * 3 + 2]
    const det = (l1 - l2) * (a0 - a2) + (a2 - a1) * (l0 - l2)
    if (Math.abs(det) < 1e-6) continue
    const u = ((l1 - l2) * (a - a2) + (a2 - a1) * (l - l2)) / det
    const w = ((l2 - l0) * (a - a2) + (a0 - a2) * (l - l2)) / det
    const s = 1 - u - w
    if (u >= -1e-4 && w >= -1e-4 && s >= -1e-4) {
      const y = u * y0 + w * y1 + s * y2
      if (y > best) best = y
    }
  }
  return best > -Infinity ? best : null
}

describe('Boston Round 10: dead-ends, shared nodes, pier footings & slits', () => {
  it('converges shared-node jumps (#3/#63/#78, #131/#132, #142/#241/#143, #243/#242) to <= 0.05 m spread', () => {
    const { roads } = loadBoston()
    const groups = [
      { label: '#3/#63/#78', a: -750.87, l: 130.94, minCount: 3 },
      { label: '#131/#132', a: -251.89, l: 58.95, minCount: 2 },
      { label: '#142/#241/#143', a: -381.37, l: 184.89, minCount: 3 },
      { label: '#243/#242', a: -818.66, l: 193.59, minCount: 2 }
    ]
    for (const g of groups) {
      const ys: number[] = []
      for (const r of roads) {
        for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) {
          if (Math.hypot(p[0] - g.a, p[1] - g.l) < 0.5) ys.push(p[2])
        }
      }
      expect(ys.length, g.label).toBeGreaterThanOrEqual(g.minCount)
      const spread = Math.max(...ys) - Math.min(...ys)
      expect(spread, `${g.label} spread ${ys.join(',')}`).toBeLessThanOrEqual(0.05)
    }
  })

  it('stands every bridge column on the land', () => {
    const { cut, ground } = loadBoston()
    // Without walls, covers and mouths, every PIER box belongs to a bridge.
    const acc = buildAcc({ ...cut, walls: [], covers: [], mouths: [] }, ground)
    const boxes: { a: number; l: number; low: number; high: number; wide: number }[] = []
    for (let i = 0; i + VERTS_OF_BOX <= acc.pos.length / 3;) {
      if (!isColor(acc, i, PIER)) { i++; continue }
      const at = (axis: number) => Array.from({ length: VERTS_OF_BOX }, (_, k) => acc.pos[(i + k) * 3 + axis])
      const a = at(0), y = at(1), l = at(2)
      const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2
      boxes.push({ a: mid(a), l: mid(l), low: Math.min(...y), high: Math.max(...y), wide: Math.hypot(Math.max(...a) - Math.min(...a), Math.max(...l) - Math.min(...l)) })
      i += VERTS_OF_BOX
    }
    const columns = boxes.filter(b => b.high - b.low > 2)
    expect(columns.length).toBeGreaterThan(100)
    const hanging = columns.filter(c => {
      const low = Math.min(...boxes.filter(b => Math.hypot(b.a - c.a, b.l - c.l) < 1.6).map(b => b.low))
      const land = meshHeightAt(cut.ground, c.a, c.l)
      return land !== null && low > land + 0.05
    })
    expect(hanging.map(c => `${c.a.toFixed(1)}, ${c.l.toFixed(1)}: foot ${c.low.toFixed(2)}, land ${meshHeightAt(cut.ground, c.a, c.l)!.toFixed(2)}`)).toEqual([])
  })

  it('emits flush asphalt slit-sealing deck slabs along parallel elevated gaps (#108/#125, #139/#141, #139/#182, #35/#108)', () => {
    const { cut, ground } = loadBoston()
    const acc = buildAcc({ ...cut, ground: { v: [], t: [], k: '' }, walls: [], covers: [], mouths: [] }, ground)
    const isSlitCap = (i: number) =>
      Math.round(acc.tint[i * 4 + 3] * 255) >= ROAD_MARK_CODE &&
      acc.tint[i * 4 + 2] > 0.5 &&
      acc.tint[i * 4] * 16 < 1.0
    const slitFoci = [
      { label: '#108/#125', a: -1243.096, l: 189.281, y: 10.506 },
      { label: '#139/#182', a: -644.708, l: 198.071, y: 10.256 },
      { label: '#35/#108', a: -890.498, l: 188.506, y: 11.664 },
      { label: '#139/#141', a: -644.4, l: 191.196, y: 9.681 }
    ]
    for (const sf of slitFoci) {
      let found = false
      for (let i = 0; i < acc.idx.length; i += 3) {
        const ia = acc.idx[i], ib = acc.idx[i + 1], ic = acc.idx[i + 2]
        if (acc.nrm[ia * 3 + 1] < 0.99 || !isSlitCap(ia)) continue
        const ca = (acc.pos[ia * 3] + acc.pos[ib * 3] + acc.pos[ic * 3]) / 3
        const cl = (acc.pos[ia * 3 + 2] + acc.pos[ib * 3 + 2] + acc.pos[ic * 3 + 2]) / 3
        const cy = (acc.pos[ia * 3 + 1] + acc.pos[ib * 3 + 1] + acc.pos[ic * 3 + 1]) / 3
        if (Math.hypot(ca - sf.a, cl - sf.l) < 12 && Math.abs(cy - sf.y) < 1.5) {
          found = true
          break
        }
      }
      expect(found, `${sf.label} slit cap emitted near (${sf.a}, ${sf.l})`).toBe(true)
    }
  })
})
