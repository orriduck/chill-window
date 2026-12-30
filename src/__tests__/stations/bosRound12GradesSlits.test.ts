import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { southBayCut } from '../../world/boston/SouthBayCut'
import { makeLevelGround, type LevelGround } from '../../world/stations/levelGround'
import { buildRoadLevels, clampBridgeElevations, type RoadLevels } from '../../world/stations/roadLevels'
import { newAcc, rgb } from '../../world/stations/StationKitGeometry'

const IDENTITY_FRAME = { fx: 1, fz: 0, lx: 0, lz: 1 }
const CONCRETE = rgb(0x938f86)
const CONCRETE_CAP = rgb(0xa39f95)

type P3 = [number, number, number]
interface SimpleRoad { cls: number; oneway: boolean; bridge: boolean; half: number; pts: P3[]; side: [number, number][]; run: number[] }

function loadBoston(): { cut: RoadLevels; ground: LevelGround; roads: SimpleRoad[] } {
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
    const side = pts.map((_, i): [number, number] => {
      const p = pts[Math.max(0, i - 1)], q = pts[Math.min(pts.length - 1, i + 1)], d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
      return [-(q[1] - p[1]) / d, (q[0] - p[0]) / d]
    })
    return { cls: row[0], oneway: (row[1] & 1) > 0, bridge: (row[1] & 2) > 0, half: row[2], pts, side, run }
  })
  clampBridgeElevations(roads)
  return { cut, ground, roads }
}

function isColor(acc: ReturnType<typeof newAcc>, i: number, target: [number, number, number]): boolean {
  return (
    Math.abs(acc.tint[i * 4] - target[0]) < 0.01 &&
    Math.abs(acc.tint[i * 4 + 1] - target[1]) < 0.01 &&
    Math.abs(acc.tint[i * 4 + 2] - target[2]) < 0.01
  )
}

function maxSlopeOf(r: SimpleRoad): { max: number; seg: number; span: number; dy: number } {
  let max = 0, seg = -1, span = 0, dy = 0
  for (let i = 1; i < r.pts.length; i++) {
    const d = r.run[i] - r.run[i - 1]
    if (d <= 0.01) continue
    const dd = r.pts[i][2] - r.pts[i - 1][2]
    const s = Math.abs(dd) / d
    if (s > max) { max = s; seg = i; span = d; dy = dd }
  }
  return { max, seg, span, dy }
}

function buildAcc(data: RoadLevels, ground: LevelGround) {
  const acc = newAcc()
  for (const _ of buildRoadLevels(data, IDENTITY_FRAME, ground, [], acc)) {
    /* drain */
  }
  return acc
}

function heightAtTri(acc: ReturnType<typeof newAcc>, i0: number, i1: number, i2: number, a: number, l: number): number | null {
  const a0 = acc.pos[i0 * 3], l0 = acc.pos[i0 * 3 + 2], y0 = acc.pos[i0 * 3 + 1]
  const a1 = acc.pos[i1 * 3], l1 = acc.pos[i1 * 3 + 2], y1 = acc.pos[i1 * 3 + 1]
  const a2 = acc.pos[i2 * 3], l2 = acc.pos[i2 * 3 + 2], y2 = acc.pos[i2 * 3 + 1]
  const det = (l1 - l2) * (a0 - a2) + (a2 - a1) * (l0 - l2)
  if (Math.abs(det) < 1e-6) return null
  const u = ((l1 - l2) * (a - a2) + (a2 - a1) * (l - l2)) / det
  const w = ((l2 - l0) * (a - a2) + (a0 - a2) * (l - l2)) / det
  const s = 1 - u - w
  if (u >= -1e-3 && w >= -1e-3 && s >= -1e-3) return u * y0 + w * y1 + s * y2
  return null
}

function closestEdgePoint(r: SimpleRoad, a: number, l: number): { off: number; y: number; ea: number; el: number } {
  let bestOff = Infinity, bestY = 0, bestEa = 0, bestEl = 0
  for (let i = 1; i < r.pts.length; i++) {
    const p = r.pts[i - 1], q = r.pts[i]
    const da = q[0] - p[0], dl = q[1] - p[1]
    const f = Math.min(1, Math.max(0, ((a - p[0]) * da + (l - p[1]) * dl) / (da * da + dl * dl || 1)))
    const ca = p[0] + da * f, cl = p[1] + dl * f
    const d = Math.hypot(a - ca, l - cl)
    const off = d - r.half
    if (off < bestOff) {
      bestOff = off
      bestY = p[2] + (q[2] - p[2]) * f
      const k = d > 1e-6 ? r.half / d : 0
      bestEa = ca + (a - ca) * k
      bestEl = cl + (l - cl) * k
    }
  }
  return { off: bestOff, y: bestY, ea: bestEa, el: bestEl }
}

describe('Boston Round 12 Batch A: grades <= 8%, interpolated slits & double parapets', () => {
  it('keeps every adjacent vertex span <= 8.0% on #91, #150, #192, #117, #124, #142, #241', () => {
    const { roads } = loadBoston()
    const rawIndices = [
      { label: '#91', rawIdx: 91 },
      { label: '#150', rawIdx: 150 },
      { label: '#192', rawIdx: 192 },
      { label: '#117', rawIdx: 117 },
      { label: '#124', rawIdx: 124 },
      { label: '#142', rawIdx: 142 },
      { label: '#241', rawIdx: 241 }
    ]
    for (const t of rawIndices) {
      const idx = t.rawIdx > 340 ? t.rawIdx - 1 : t.rawIdx
      const ms = maxSlopeOf(roads[idx])
      expect(ms.max, `${t.label} seg=${ms.seg} span=${ms.span.toFixed(2)} dy=${ms.dy.toFixed(3)} slope=${(ms.max * 100).toFixed(2)}%`).toBeLessThanOrEqual(0.08)
    }
    // Also verify #143 start approach stays <= 8.0% after meeting #142/#241 at 2.35 m.
    const r143 = roads[143]
    for (let i = 1; i <= 4; i++) {
      const d = r143.run[i] - r143.run[i - 1]
      const s = Math.abs(r143.pts[i][2] - r143.pts[i - 1][2]) / d
      expect(s, `#143 seg=${i} slope=${(s * 100).toFixed(2)}%`).toBeLessThanOrEqual(0.08)
    }
  })

  it('interpolates slit-sealing deck slabs flush (<= 0.05 m deviation) across #108/#125, #139/#182, #35/#108, #139/#141', () => {
    const { cut, ground, roads } = loadBoston()
    const acc = buildAcc({ ...cut, ground: { v: [], t: [], k: '' }, walls: [], covers: [], mouths: [] }, ground)
    const pairs = [
      { label: '#108/#125', a: 108, b: 125 },
      { label: '#139/#182', a: 139, b: 182 },
      { label: '#35/#108', a: 35, b: 108 },
      { label: '#139/#141', a: 139, b: 141 }
    ]
    const concreteTris: [number, number, number][] = []
    for (let i = 0; i < acc.idx.length; i += 3) {
      const ia = acc.idx[i], ib = acc.idx[i + 1], ic = acc.idx[i + 2]
      if (acc.nrm[ia * 3 + 1] > 0.99 && isColor(acc, ia, CONCRETE)) {
        concreteTris.push([ia, ib, ic])
      }
    }
    for (const pair of pairs) {
      const ra = roads[pair.a], rb = roads[pair.b]
      let checked = 0, covered = 0, maxDev = 0
      for (let i = 1; i < ra.pts.length; i++) {
        const len = ra.run[i] - ra.run[i - 1]
        const steps = Math.max(1, Math.ceil(len / 2))
        for (let k = 0; k < steps; k++) {
          const u = (k + 0.5) / steps
          const a = ra.pts[i - 1][0] + (ra.pts[i][0] - ra.pts[i - 1][0]) * u
          const l = ra.pts[i - 1][1] + (ra.pts[i][1] - ra.pts[i - 1][1]) * u
          const yA = ra.pts[i - 1][2] + (ra.pts[i][2] - ra.pts[i - 1][2]) * u
          const sa = ra.side[i - 1][0] * (1 - u) + ra.side[i][0] * u
          const sl = ra.side[i - 1][1] * (1 - u) + ra.side[i][1] * u
          for (const f of [1, -1]) {
            const ea = a + sa * ra.half * f, el = l + sl * ra.half * f
            const c = closestEdgePoint(rb, ea, el)
            if (c.off < 0.07 || c.off > 1.50 || Math.abs(c.y - yA) >= 1.1) continue
            checked++
            let allHit = true
            for (const frac of [0.15, 0.5, 0.85]) {
              const pa = ea + (c.ea - ea) * frac, pl = el + (c.el - el) * frac
              const refY = yA + (c.y - yA) * frac
              let bestY: number | null = null
              for (const [ia, ib, ic] of concreteTris) {
                const hy = heightAtTri(acc, ia, ib, ic, pa, pl)
                if (hy !== null && Math.abs(hy - refY) < 1.1) {
                  if (bestY === null || Math.abs(hy - refY) < Math.abs(bestY - refY)) bestY = hy
                }
              }
              if (bestY === null) allHit = false
              else maxDev = Math.max(maxDev, Math.abs(bestY - refY))
            }
            if (allHit) covered++
          }
        }
      }
      expect(checked, `${pair.label} had samples`).toBeGreaterThan(0)
      expect(covered / checked, `${pair.label} coverage ${covered}/${checked}`).toBeGreaterThanOrEqual(0.85)
      expect(maxDev, `${pair.label} maxDev=${maxDev.toFixed(4)}`).toBeLessThanOrEqual(0.05)
    }
  })

  it('eliminates double-parapet canyons along #16/#125 and #108/#125', () => {
    const { cut, ground, roads } = loadBoston()
    const acc = buildAcc({ ...cut, ground: { v: [], t: [], k: '' }, walls: [], covers: [], mouths: [] }, ground)
    const capPts: P3[] = []
    for (let i = 0; i < acc.idx.length; i += 3) {
      const ia = acc.idx[i], ib = acc.idx[i + 1], ic = acc.idx[i + 2]
      if (acc.nrm[ia * 3 + 1] > 0.99 && isColor(acc, ia, CONCRETE_CAP)) {
        capPts.push([
          (acc.pos[ia * 3] + acc.pos[ib * 3] + acc.pos[ic * 3]) / 3,
          (acc.pos[ia * 3 + 2] + acc.pos[ib * 3 + 2] + acc.pos[ic * 3 + 2]) / 3,
          (acc.pos[ia * 3 + 1] + acc.pos[ib * 3 + 1] + acc.pos[ic * 3 + 1]) / 3 - 1.05
        ])
      }
    }
    for (const pair of [{ label: '#16/#125', a: 16, b: 125 }, { label: '#108/#125', a: 108, b: 125 }]) {
      const ra = roads[pair.a], rb = roads[pair.b]
      let bothCount = 0
      for (let i = 1; i < ra.pts.length; i++) {
        const len = ra.run[i] - ra.run[i - 1]
        const steps = Math.max(1, Math.ceil(len / 2))
        for (let k = 0; k < steps; k++) {
          const u = (k + 0.5) / steps
          const a = ra.pts[i - 1][0] + (ra.pts[i][0] - ra.pts[i - 1][0]) * u
          const l = ra.pts[i - 1][1] + (ra.pts[i][1] - ra.pts[i - 1][1]) * u
          const yA = ra.pts[i - 1][2] + (ra.pts[i][2] - ra.pts[i - 1][2]) * u
          const sa = ra.side[i - 1][0] * (1 - u) + ra.side[i][0] * u
          const sl = ra.side[i - 1][1] * (1 - u) + ra.side[i][1] * u
          for (const f of [1, -1]) {
            const ea = a + sa * ra.half * f, el = l + sl * ra.half * f
            const c = closestEdgePoint(rb, ea, el)
            if (c.off < 0.05 || c.off > 1.50 || Math.abs(c.y - yA) >= 1.1) continue
            const hasA = capPts.some((p) => Math.hypot(p[0] - ea, p[1] - el) < 0.6 && Math.abs(p[2] - yA) < 0.8)
            const hasB = capPts.some((p) => Math.hypot(p[0] - c.ea, p[1] - c.el) < 0.6 && Math.abs(p[2] - c.y) < 0.8)
            if (hasA && hasB) bothCount++
          }
        }
      }
      expect(bothCount, `${pair.label} double-parapet hits`).toBe(0)
    }
  })
})
