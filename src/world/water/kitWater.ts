import { arrayMax } from '../../core/stackSafe'
import * as THREE from 'three/webgpu'
import { EDGE_STONE_CODE, SURF_GLASS, SURF_PLAIN, accToGeometry, newAcc, pushVert, rgb, upTri, type Acc } from '../stations/StationKitGeometry'
import { attribute, float, mix, modelWorldMatrix, positionLocal, positionWorld, smoothstep, vec3, vec4 } from 'three/tsl'
import { tslFbm3 } from '../../core/tslNoise'
import { worldXZ } from '../../core/worldAnchor'
import { QUAY_DROP_M, shoreNear } from './ShoreMap'
import { waterGeometry } from './waterMaterial'

/** The mapped water of a station lies in its street mesh, on the ground. Here it leaves that mesh and gets walls. */
export interface KitWater {
  water: THREE.BufferGeometry
  /** Stone walls around it, for the street material, or null where the land has a real bed. */
  walls: THREE.BufferGeometry | null
  /** Banks up to the land where that has a bed, in their own mesh. */
  slopes: THREE.Mesh | null
  contains: (x: number, z: number) => boolean
  /** Points on the water line of the natural banks: x, y, z and the way to the land in x and z. */
  banks: number[]
}

/** Wider than one texel of the shore map: the land is open that far behind the water line. */
const COPING_M = 1.8
const COPING_UP_M = 0.14
const COPING_BACK_M = 1.2
const FOOT_M = 1.3
/** Farther from the stop than this, and outside dense blocks, a river has banks of earth and grass and no walls. */
const CITY_M = 850
const BANK_PIECE_M = 5
/** Section of such a bank: metres into the water, height against the land, and its ground. */
const BANK_M = [[-1.8, 0.05], [0, 0.03], [1.6, -0.3], [3.9, -QUAY_DROP_M - 0.04], [4.9, -QUAY_DROP_M - 0.28], [7, -QUAY_DROP_M - FOOT_M]] as const
const BANK_UNEVEN = 0.45
const CELL_M = 40
/** Water this far beyond an edge belongs to the same river. */
const JOIN_STEPS_M = [0.8, 2, 3.5, 5]
const JOIN_PIECE_M = 2.5
/** The two sides of a sliver run together: the cosine between them. */
const SLIVER_COS = 0.8
const STONE = rgb(0x8c867a), COPING = rgb(0xa39d90)
let bankGroundCache: [number, number, number][] | null = null
const bankGround = () => (bankGroundCache ??= [rgb(0x6c6556), rgb(0x61594a), rgb(0x574f41), rgb(0x4d4537), rgb(0x3d372b), rgb(0x2b2820)])

// Use the street material's crushed-stone range throughout the slope.
// Greyer tints identify parking lots and would paint bays on the rocks.
const graniteBank = [0x69645f, 0x66605a, 0x57534d, 0x48443f, 0x393731, 0x2c2924].map(c => rgb(c))

type BankGrade = (x: number, z: number) => number | undefined
type KeepShoreEdge = (x: number, z: number, ox: number, oz: number, y: number, len: number) => boolean

type P = readonly [x: number, y: number, z: number]

/** Takes every water triangle out of a street geometry. `matrix` leads from the geometry to metres around the stop. */
export function takeKitWater(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, quays: boolean, dense: (x: number, z: number) => boolean = () => false, bankGrade?: BankGrade, polar = false, keepEdge?: KeepShoreEdge): KitWater | null {
  const tint = geometry.getAttribute('tint'), pos = geometry.getAttribute('position'), index = geometry.index
  if (!tint || !index) return null
  const wet = (i: number) => Math.round(tint.getW(i) * 255) === SURF_GLASS, dry: number[] = [], tris: number[] = []
  for (let k = 0; k < index.count; k += 3) {
    const a = index.getX(k), b = index.getX(k + 1), c = index.getX(k + 2)
    ;(wet(a) && wet(b) && wet(c) ? tris : dry).push(a, b, c)
  }
  if (tris.length === 0) return null
  geometry.setIndex(dry)
  const at = new Map<string, number>(), points: P[] = [], v = new THREE.Vector3(), of = new Map<number, number>()
  const weld = (i: number) => {
    let k = of.get(i)
    if (k !== undefined) return k
    v.fromBufferAttribute(pos, i).applyMatrix4(matrix)
    const key = `${Math.round(v.x * 10)},${Math.round(v.z * 10)}`
    k = at.get(key)
    if (k === undefined) { k = points.length; at.set(key, k); points.push([v.x, v.y, v.z]) }
    of.set(i, k)
    return k
  }
  const idx = tris.map(weld), contains = testOf(points, idx), open = joinAreas(points, idx, contains)
  const banks: number[] = []
  return { water: waterGeometry(points.flat(), idx), walls: quays ? wallsAround(open, dense, banks, bankGrade, polar, keepEdge) : null, slopes: quays ? null : slopesAround(open, dense), contains: idx.length === tris.length ? contains : testOf(points, idx), banks }
}

function testOf(points: readonly P[], idx: readonly number[]): KitWater['contains'] {
  const cells = new Map<string, number[]>()
  for (let k = 0; k < idx.length; k += 3) {
    const t = [idx[k], idx[k + 1], idx[k + 2]], xs = t.map((i) => points[i][0] / CELL_M), zs = t.map((i) => points[i][2] / CELL_M)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.floor(Math.max(...xs)); x++) for (let z = Math.floor(Math.min(...zs)); z <= Math.floor(Math.max(...zs)); z++) {
      const key = `${x},${z}`, list = cells.get(key)
      if (list) list.push(k)
      else cells.set(key, [k])
    }
  }
  return (x, z) => cells.get(`${Math.floor(x / CELL_M)},${Math.floor(z / CELL_M)}`)?.some((k) => {
    const [a, b, c] = [points[idx[k]], points[idx[k + 1]], points[idx[k + 2]]]
    const side = (p: P, q: P) => (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0])
    const s = [side(a, b), side(b, c), side(c, a)]
    return s.every((d) => d >= 0) || s.every((d) => d <= 0)
  }) ?? false
}

interface Shore { a: P; b: P; out: [number, number]; len: number }

/** Two mapped areas of one river often leave a sliver between them: it fills up here. Returns the edges that are left. */
function joinAreas(points: P[], idx: number[], inWater: KitWater['contains']): Shore[] {
  const edges = new Map<number, [number, number] | null>(), n = points.length, shores: Shore[] = []
  for (let k = 0; k < idx.length; k += 3) for (let e = 0; e < 3; e++) {
    const a = idx[k + e], b = idx[k + ((e + 1) % 3)], key = Math.min(a, b) * n + Math.max(a, b)
    edges.set(key, edges.has(key) ? null : [a, b])
  }
  const open = [...edges.values()].filter((e) => e !== null)
  // The tip of a headland is as narrow as a sliver, but its other side runs another way.
  const headland = (own: [number, number], x: number, z: number, out: [number, number], reach: number) => open.some((e) => {
    if (e === own) return false
    const p = points[e[0]], q = points[e[1]], ux = q[0] - p[0], uz = q[2] - p[2], cross = out[0] * uz - out[1] * ux
    if (Math.abs(cross) < 1e-6) return false
    const d = ((p[0] - x) * uz - (p[2] - z) * ux) / cross, t = ((p[0] - x) * out[1] - (p[2] - z) * out[0]) / cross
    return d > 0.01 && d <= reach && t >= 0 && t <= 1 && Math.abs(cross) < SLIVER_COS * Math.hypot(ux, uz)
  })
  for (const e of open) {
    const [a, b] = [points[e[0]], points[e[1]]], len = Math.hypot(b[0] - a[0], b[2] - a[2])
    if (len < 0.3) continue
    const out: [number, number] = [-(b[2] - a[2]) / len, (b[0] - a[0]) / len], n = Math.max(1, Math.round(len / JOIN_PIECE_M))
    // One edge can be a sliver for a part of its length and a shore for the rest.
    // Overlapping water polygons (e.g. split OSM river ways) also leave open edges
    // whose outward side lies solidly inside another polygon: drop those interior seams.
    const gaps = Array.from({ length: n }, (_, i) => {
      const t = (i + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t
      if (inWater(x + out[0] * 0.25, z + out[1] * 0.25) && inWater(x + out[0] * 1.5, z + out[1] * 1.5)) return JOIN_STEPS_M[0]
      const gap = JOIN_STEPS_M.find((d) => inWater(x + out[0] * d, z + out[1] * d))
      return gap === undefined || headland(e, x, z, out, gap) ? 0 : gap
    })
    const on = (i: number): P => i === 0 ? a : i === n ? b : [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, a[2] + ((b[2] - a[2]) * i) / n]
    for (let from = 0, to = 0; from < n; from = to) {
      while (to < n && gaps[to] > 0 === gaps[from] > 0) to++
      const p = on(from), q = on(to), gap = arrayMax(gaps, from, to)
      if (gap === 0) { shores.push({ a: p, b: q, out, len: (len * (to - from)) / n }); continue }
      if (gap === JOIN_STEPS_M[0]) continue
      const k = points.push(p, q, [p[0] + out[0] * gap, p[1], p[2] + out[1] * gap], [q[0] + out[0] * gap, q[1], q[2] + out[1] * gap]) - 4
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
    }
  }
  return shores
}

/** Metres from the water's edge to the land, and the share of the height of the land there. */
const SLOPE_M = [[-1.2, 0], [0.2, 0.04], [1.6, 0.6], [3.4, 1]] as const
/** The same for the wall of a harbour or a city river. */
const WALL_M = [[-0.4, 0], [0, 0.02], [0.1, 1], [2.4, 1]] as const
const SLOPE_FROM_M = [0.35, 0.8]

/** Far from the line the land is too coarse for a narrow river: this bank rises from the water to whatever land is drawn there. */
function slopesAround(shores: readonly Shore[], dense: (x: number, z: number) => boolean): THREE.Mesh | null {
  if (shores.length === 0) return null
  const pos: number[] = [], edge: number[] = [], up: number[] = [], stone: number[] = [], idx: number[] = [], turn = corners(shores)
  for (const { a, b, len } of shores) {
    const wall = dense((a[0] + b[0]) / 2, (a[2] + b[2]) / 2), rows = wall ? WALL_M : SLOPE_M
    const n = Math.max(1, Math.round(len / BANK_PIECE_M)), [oa, ob] = [turn.get(a)!, turn.get(b)!]
    for (let k = 0; k <= n; k++) {
      const t = k / n, [x, y, z] = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t), ox = oa[0] + (ob[0] - oa[0]) * t, oz = oa[1] + (ob[1] - oa[1]) * t
      for (const [d, share] of rows) {
        pos.push(x + ox * d, y, z + oz * d)
        edge.push(x + ox * (wall ? 2.4 : 1.2), z + oz * (wall ? 2.4 : 1.2))
        up.push(share)
        stone.push(wall ? 1 : 0)
      }
      const v = pos.length / 3 - 2 * SLOPE_M.length
      if (k > 0) for (let i = 0; i + 1 < SLOPE_M.length; i++) idx.push(v + i, v + i + 1, v + i + SLOPE_M.length, v + i + 1, v + i + 1 + SLOPE_M.length, v + i + SLOPE_M.length)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 2))
  g.setAttribute('aStone', new THREE.Float32BufferAttribute(stone, 1))
  g.setAttribute('aUp', new THREE.Float32BufferAttribute(up, 1))
  g.setIndex(idx)
  const mesh = new THREE.Mesh(g, slopeMaterial())
  mesh.name = 'KitRiverSlopes'
  mesh.receiveShadow = true
  return mesh
}

let slopeMat: THREE.MeshStandardNodeMaterial | null = null
function slopeMaterial(): THREE.MeshStandardNodeMaterial {
  if (slopeMat) return slopeMat
  const mat = slopeMat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.95, metalness: 0 }), up = attribute('aUp', 'float') as any, edge = attribute('aEdge', 'vec2') as any
  const world = (x: any, z: any) => (modelWorldMatrix.mul(vec4(x, positionLocal.y, z, 1)) as any).xyz
  const here = world(positionLocal.x, positionLocal.z), at = world(edge.x, edge.y)
  const rise = (xz: any) => shoreNear(xz).bed.sub(here.y).clamp(0, 9)
  const need = smoothstep(SLOPE_FROM_M[0], SLOPE_FROM_M[1], rise(at.xz))
  mat.name = 'KitRiverSlope'
  mat.positionNode = positionLocal.add(vec3(0, mix(float(-30), rise(here.xz).add(0.04).mul(up).sub(up.lessThan(0.01).select(float(0.5), float(0))), need.greaterThan(0.5).select(float(1), float(0))), 0))
  const p = worldXZ(), rough = tslFbm3(p.mul(0.35)), fine = tslFbm3(p.mul(2.1))
  const stone = mix(vec3(0.1, 0.098, 0.088), vec3(0.24, 0.235, 0.215), fine), grass = mix(vec3(0.035, 0.05, 0.018), vec3(0.075, 0.095, 0.036), rough.mul(0.6).add(fine.mul(0.4)))
  const wall = attribute('aStone', 'float') as any, course = smoothstep(0.42, 0.5, positionWorld.y.mul(1.6).fract().sub(0.5).abs())
  const block = mix(vec3(0.2, 0.19, 0.17), vec3(0.34, 0.325, 0.295), fine.mul(0.6).add(rough.mul(0.4))).mul(course.mul(-0.35).add(1))
  mat.colorNode = mix(mix(stone, grass, smoothstep(0.35, 0.75, up.add(rough.sub(0.5).mul(0.7)))), block, wall)
  return mat
}

function corners(shores: readonly Shore[]): Map<P, [number, number]> {
  const turn = new Map<P, [number, number]>()
  for (const { a, b, out } of shores) for (const p of [a, b]) {
    const t = turn.get(p) ?? [0, 0]
    turn.set(p, [t[0] + out[0], t[1] + out[1]])
  }
  // At a corner both banks meet on the line between them.
  for (const t of turn.values()) {
    const len = Math.max(0.6, Math.hypot(t[0], t[1]))
    t[0] /= len
    t[1] /= len
  }
  return turn
}

function wallsAround(shores: readonly Shore[], dense: (x: number, z: number) => boolean, banks: number[], bankGrade?: BankGrade, polar = false, keepEdge?: KeepShoreEdge): THREE.BufferGeometry | null {
  const acc = newAcc(), turn = corners(shores)
  for (const { a, b, out, len } of shores) {
    const x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2
    if (keepEdge && !keepEdge(x, z, out[0], out[1], (a[1] + b[1]) / 2, len)) continue
    const grade = bankGrade?.(x, z)
    const highBank = grade !== undefined && grade > (a[1] + b[1]) / 2 + COPING_UP_M
    if (!highBank && (Math.hypot(x, z) < CITY_M || dense(x, z))) wall(acc, a, b, out, len, turn.get(a)!, turn.get(b)!)
    else bank(acc, a, b, turn.get(a)!, turn.get(b)!, len, banks, bankGrade, polar)
  }
  return acc.idx.length > 0 ? accToGeometry(acc) : null
}

const roll = (x: number, z: number) => { const v = Math.sin(Math.round(x) * 12.9898 + Math.round(z) * 78.233) * 43758.5453; return v - Math.floor(v) }

function bank(acc: Acc, a: P, b: P, outA: readonly [number, number], outB: readonly [number, number], len: number, banks: number[], bankGrade?: BankGrade, polar = false): void {
  const n = Math.max(1, Math.round(len / BANK_PIECE_M))
  let before: number[] | null = null
  for (let k = 0; k <= n; k++) {
    const t = k / n, at = (i: 0 | 1 | 2) => a[i] + (b[i] - a[i]) * t, ox = outA[0] + (outB[0] - outA[0]) * t, oz = outA[1] + (outB[1] - outA[1]) * t
    const wide = 1 + (roll(at(0), at(2)) - 0.5) * 2 * BANK_UNEVEN
    // Carry a high landward edge over the crest, then slope down to the
    // fixed waterline. The ungraded profile is for low natural banks.
    const grade = bankGrade?.(at(0), at(2))
    const rise = grade === undefined ? 0 : grade - at(1)
    // High polar pads need a talus slope instead of a nearly vertical quay.
    // Keep a level lip under the gravel shoulder (up to 0.7 m past the
    // mapped edge) and taper it away as the pad descends to sea level.
    const run = polar ? Math.min(18, Math.max(0, rise - 1) * 1.2) : 0
    const lip = Math.min(1, run / 8) * (1 + wide)
    const ground = polar ? graniteBank : bankGround()
    const row = BANK_M.map(([into, up], i) => {
      const depth = Math.min(1, Math.max(0, into) / BANK_M[3][0])
      const d = into < 0 ? into : into * wide + lip + (run - lip) * depth
      const x = at(0) - ox * d, z = at(2) - oz * d
      // Break the fall with an uneven rock shelf, keeping both end levels.
      const shelf = i === 2 ? run * (wide - 0.7) * 0.17 : 0
      const lift = rise * (1 - depth) + shelf
      return pushVert(acc, x, at(1) + lift + up, z, -ox * 0.3, 0.95, -oz * 0.3, ground[i], SURF_PLAIN)
    })
    // ShoreDressing roots shrubs at most 1.1 m above water. Steep banks and polar granite
    // shorelines should not carry temperate river reeds or interior water-polygon seams.
    if (k < n && !polar && (grade === undefined || rise + QUAY_DROP_M <= 2.2)) banks.push(at(0) - ox * BANK_M[3][0] * wide, at(1) - QUAY_DROP_M, at(2) - oz * BANK_M[3][0] * wide, ox, oz)
    if (before) for (let i = 0; i + 1 < row.length; i++) {
      upTri(acc, before[i], row[i], row[i + 1])
      upTri(acc, before[i], row[i + 1], before[i + 1])
    }
    before = row
  }
}

function wall(acc: Acc, a: P, b: P, out: readonly [number, number], len: number, outA: readonly [number, number], outB: readonly [number, number]): void {
  const foot = -QUAY_DROP_M - FOOT_M, face = (p: P, up: number, along: number) => pushVert(acc, p[0], p[1] + up, p[2], -out[0], 0, -out[1], STONE, EDGE_STONE_CODE, along, up - foot)
  const v = [face(a, foot, 0), face(b, foot, len), face(b, COPING_UP_M, len), face(a, COPING_UP_M, 0)]
  // Seen from the water, with the land behind the wall.
  acc.idx.push(v[0], v[2], v[1], v[0], v[3], v[2])
  // Mitred at the corners, so that no gap opens behind them.
  const top = (p: P, side: number, along: number, n: readonly [number, number] = out, down = 0) => pushVert(acc, p[0] + (n[0] * side) / Math.max(0.5, n[0] * out[0] + n[1] * out[1]), p[1] + COPING_UP_M - down, p[2] + (n[1] * side) / Math.max(0.5, n[0] * out[0] + n[1] * out[1]), 0, 1, 0, COPING, EDGE_STONE_CODE, along, side)
  const c = [top(a, 0, 0), top(b, 0, len), top(b, COPING_M, len, outB), top(a, COPING_M, 0, outA)]
  upTri(acc, c[0], c[1], c[2])
  upTri(acc, c[0], c[2], c[3])
  // Land that falls away behind the wall must not show the gap under the coping.
  const d = [top(b, COPING_M, len, outB, COPING_BACK_M), top(a, COPING_M, 0, outA, COPING_BACK_M)]
  acc.idx.push(c[3], c[2], d[0], c[3], d[0], d[1], c[3], d[0], c[2], c[3], d[1], d[0])
}
