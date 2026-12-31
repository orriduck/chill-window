import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { Mesh, Ray, Vector3 } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { southBayCut } from '../../world/boston/SouthBayCut'
import { makeLevelGround, type LevelGround } from '../../world/stations/levelGround'
import { buildRoadLevels, clampBridgeElevations, type RoadLevels } from '../../world/stations/roadLevels'
import { bostonRoad } from './bostonRoads'
import { newAcc, rgb, ROAD_MARK_CODE, ROAD_ZEBRA_CODE } from '../../world/stations/StationKitGeometry'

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

type Face = { a: Vector3; b: Vector3; c: Vector3; minZ: number; maxZ: number; width: number; painted: boolean }

async function decodeSurfaces(name: 'district' | 'terminal') {
  const bytes = Uint8Array.from(readFileSync(`src/world/boston/boston-${name}.glb`))
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer, '')
  scene.updateMatrixWorld(true)
  const pavement: Face[] = [], concrete: Face[] = [], crosswalks: Vector3[][] = []
  scene.traverse(node => {
    if (!(node instanceof Mesh)) return
    if (name === 'district' && !node.name.includes('_roads_')) return
    const { index, attributes: { position, _tint: tint } } = node.geometry
    const vertex = (i: number) => new Vector3().fromBufferAttribute(position, index.getX(i)).applyMatrix4(node.matrixWorld)
    for (let i = 0; i < index.count; i += 3) {
      const j = index.getX(i)
      if (tint && Math.round(tint.getW(j) * 255) === ROAD_ZEBRA_CODE) {
        const p = vertex(i)
        if (Math.hypot(p.x - 129, p.z + 815.1) < 25) {
          const span = node.geometry.attributes._span
          for (let k = i; k < i + 3; k++) {
            const v = vertex(k), id = index.getX(k)
            const across = span.getX(id) * node.userData.spanScale, along = span.getY(id) * node.userData.spanScale
            expect(Math.abs(across)).toBeCloseTo(8)
            expect(along).toBeCloseTo(along > 1 ? 3.2 : 0)
            const band = crosswalks[v.x < 129 ? 0 : 1] ??= []
            band[(along > 1 ? 2 : 0) + (across > 0 ? 1 : 0)] = v
          }
        }
      }
      const road = tint && Math.round(tint.getW(j) * 255) >= ROAD_MARK_CODE
      const slit = road && tint.getZ(j) > 0.5 && tint.getX(j) * 16 < 1.0
      if (tint && !road && !CONCRETE.every((v, k) => Math.abs(tint.getComponent(j, k) - v) < 0.001)) continue
      const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2)
      const face = { a, b, c, minZ: Math.min(a.z, b.z, c.z), maxZ: Math.max(a.z, b.z, c.z), width: road ? Math.round(tint.getX(j) * 255) : 0, painted: road && tint.getZ(j) < 0.5 }
      if (slit) concrete.push(face)
      else (road ? pavement : concrete).push(face)
    }
  })
  return { pavement, concrete, crosswalks }
}

function heights(faces: Face[], p: Vector3, width?: number) {
  const ray = new Ray(new Vector3(p.x, 250, p.z), new Vector3(0, -1, 0)), hit = new Vector3()
  const result: number[] = []
  for (const face of faces) {
    if (p.z < face.minZ || p.z > face.maxZ || (width !== undefined && face.width !== width)) continue
    if (ray.intersectTriangle(face.a, face.b, face.c, false, hit)) result.push(hit.y)
  }
  return result
}

// Use the survey only to identify the two rows. All distances and heights below
// come from the compressed vertices, including the closing edge of each slab.
function decodedEdge(road: SimpleRoad, sign: number, vertices: Vector3[]) {
  return road.pts.map(([a, l, y], i) => {
    const [sa, sl] = road.side[i]
    const target = new Vector3(l + sl * sign * road.half, y + road.cls * 0.003 + (road.bridge ? 0.012 : 0), a + sa * sign * road.half)
    const nearest = vertices.reduce((v, p) => p.distanceToSquared(target) < v.distanceToSquared(target) ? p : v)
    expect(nearest.distanceTo(target)).toBeLessThan(0.05)
    return nearest
  })
}

describe('Boston decoded bridge surfaces', () => {
  const { roads } = loadBoston()
  let pavement: Face[], concrete: Face[], vertices: Vector3[], crosswalks: Vector3[][]
  beforeAll(async () => {
    const decoded = await decodeSurfaces('district')
    crosswalks = decoded.crosswalks
    pavement = decoded.pavement
    concrete = decoded.concrete
    vertices = pavement.flatMap(t => [t.a, t.b, t.c])
  })

  it.each([[108, 125, 580], [139, 182, 360], [35, 108, 210], [139, 141, 120]])(
    'fills every sampled gap between #%i and #%i within 5 cm of both decoded edges', (first, second, minimum) => {
      let samples = 0
      const edges = (id: number) => [1, -1].map(sign => ({ sign, points: decodedEdge(roads[bostonRoad(roads, id)], sign, vertices) }))
      const firstEdges = edges(first), secondEdges = edges(second)
      for (const { sign: f, points: left } of firstEdges) for (const { sign: g, points: right } of secondEdges) {
        for (let i = 1; i < left.length; i++) for (let j = 1; j < right.length; j++) {
          const a = left[i - 1], b = left[i], c = right[j - 1], d = right[j]
          const u = b.clone().sub(a), v = d.clone().sub(c)
          const length = Math.hypot(u.x, u.z), span = Math.hypot(v.x, v.z)
          u.divideScalar(length)
          v.divideScalar(span)
          if (f * g * (u.x * v.x + u.z * v.z) > -0.98) continue
          const steps = Math.ceil(length / 0.5)
          for (let k = 0; k < steps; k++) {
            const p = a.clone().lerp(b, (k + 0.5) / steps)
            const t = (p.x - c.x) * v.x + (p.z - c.z) * v.z
            if (t < 0 || t > span) continue
            const q = c.clone().addScaledVector(v, t)
            const gap = f * ((q.x - p.x) * u.z - (q.z - p.z) * u.x)
            if (gap <= 0.065 || gap >= 1.5 || Math.abs(q.y - p.y) > 1.1) continue
            samples++
            for (const fraction of [0.15, 0.5, 0.85]) {
              const ref = p.clone().lerp(q, fraction)
              const top = Math.max(...heights(concrete, ref).filter(y => Math.abs(y - ref.y) < 1.1))
              const deviation = Math.abs(top - ref.y)
              if (deviation > 0.05) throw new Error(`Slit at ${ref.toArray()} has concrete height ${top}`)
            }
          }
        }
      }
      expect(samples).toBeGreaterThanOrEqual(minimum)
    })

  it('leaves plain pavement at the centres of busy district and South Bay junctions', () => {
    // Local x,z at the ten busiest kit junctions and four survey junctions.
    const centres = [
      [241.9, 165], [400.7, 876.4], [1563, 689.6], [574.2, -130.9], [-173.7, 600.8],
      [791.9, 1224], [-244.2, -935.2], [-191.8, -803], [664.6, 1202.4], [128.6, 270],
      [161.7, -816.9], [1138.3, -323.1], [161.4, -1251.4], [1371.5, -659.2]
    ]
    for (const [x, z] of centres) {
      const local = pavement.filter(f => f.minZ <= z + 1 && f.maxZ >= z - 1)
      const marked = local.filter(f => f.painted), plain = local.filter(f => !f.painted)
      for (const dx of [-0.8, 0.8]) for (const dz of [-0.8, 0.8]) {
        const p = new Vector3(x + dx, 0, z + dz)
        const top = (faces: Face[]) => Math.max(...heights(faces, p).filter(y => y < 4))
        expect(top(plain), p.toArray().join(',')).toBeGreaterThan(top(marked))
      }
    }
  })

  it('keeps both #117S crossings visible across the full 16 m carriageway on the grade', () => {
    expect(crosswalks).toHaveLength(2)
    const local = [...pavement, ...concrete].filter(f => f.minZ < -800 && f.maxZ > -830)
    for (const [a, b, c, d] of crosswalks) {
      for (const [p, q] of [[a, b], [c, d]]) expect(Math.abs(p.distanceTo(q) - 16)).toBeLessThan(0.08)
      for (const [p, q] of [[a, c], [b, d]]) expect(Math.abs(p.distanceTo(q) - 3.2)).toBeLessThan(0.08)
      for (let i = 0; i < 32; i++) {
        const u = (i + 0.5) / 32
        const start = a.clone().lerp(b, u), end = c.clone().lerp(d, u)
        for (const t of [0.05, 0.5, 0.95]) {
          const p = start.clone().lerp(end, t)
          expect(heights(local, p).some(y => y >= p.y && y < p.y + 4.6), p.toArray().join(',')).toBe(false)
        }
      }
    }
  })

  it.each([[124, 5.2, 0.03], [117, 8, 0.03]])('lands #%iS on its receiving pavement', (id, half, tolerance) => {
    const p = decodedEdge(roads[bostonRoad(roads, id)], 1, vertices), q = decodedEdge(roads[bostonRoad(roads, id)], -1, vertices)
    const end = p[0].clone().lerp(q[0], 0.5)
    const outward = end.clone().sub(p[1].clone().lerp(q[1], 0.5)).setY(0).normalize()
    // Both shoulders must land too, including the widened #124S approach.
    for (const u of [0.03, 0.5, 0.97]) {
      const ahead = p[0].clone().lerp(q[0], u).addScaledVector(outward, 0.001)
      const levels = heights(pavement, ahead, Math.round(half / 16 * 255))
      expect(Math.min(...levels.map(y => Math.abs(y - end.y)))).toBeLessThanOrEqual(tolerance)
    }
  })

  it('leaves the three approaches clear and continues across the terminal landing', async () => {
    const terminal = (await decodeSurfaces('terminal')).concrete
    for (const id of [91, 150, 192]) {
      const a = decodedEdge(roads[bostonRoad(roads, id)], 1, vertices), b = decodedEdge(roads[bostonRoad(roads, id)], -1, vertices)
      if (id !== 91) { a.reverse(); b.reverse() }
      for (let i = 1; i < a.length; i++) {
        const z = a[i - 1].z
        for (let s = z; s < a[i].z; s += 0.5) {
          const u = (s - z) / (a[i].z - z)
          const left = a[i - 1].clone().lerp(a[i], u), right = b[i - 1].clone().lerp(b[i], u)
          for (const f of [0.15, 0.5, 0.85]) {
            const p = left.clone().lerp(right, f)
            expect(heights(terminal, p).some(y => y > p.y + 0.05 && y < p.y + 4.6), `#${id} at ${p.toArray()}`).toBe(false)
          }
        }
      }
      for (let k = -5; k <= 5; k++) {
        const p = a.at(-1)!.clone().lerp(b.at(-1)!, 0.5 + 0.095 * k)
        p.z += 0.1
        expect(heights(terminal, p).some(y => Math.abs(y - p.y) < 0.03), `#${id} landing ${k}`).toBe(true)
      }
    }
  })
})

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
      const idx = bostonRoad(roads, t.rawIdx)
      const ms = maxSlopeOf(roads[idx])
      expect(ms.max, `${t.label} seg=${ms.seg} span=${ms.span.toFixed(2)} dy=${ms.dy.toFixed(3)} slope=${(ms.max * 100).toFixed(2)}%`).toBeLessThanOrEqual(0.08)
    }
    // #143 meets #142/#241 at their surveyed height, 4.6 m, before it goes down into its bore.
    const r143 = roads[bostonRoad(roads, 143)]
    for (let i = 1; i <= 4; i++) {
      const d = r143.run[i] - r143.run[i - 1]
      const s = Math.abs(r143.pts[i][2] - r143.pts[i - 1][2]) / d
      expect(s, `#143 seg=${i} slope=${(s * 100).toFixed(2)}%`).toBeLessThanOrEqual(0.09)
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
      const ra = roads[bostonRoad(roads, pair.a)], rb = roads[bostonRoad(roads, pair.b)]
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
