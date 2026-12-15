import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, color, exp, float, floor, fract, positionWorld, smoothstep, step, vec2 } from 'three/tsl'
import { GLOBAL_LOOP_LENGTH_M, getStationIndexById, getStationStopS } from '../../GlobalRailNetwork'

type Node = any
type V3 = [number, number, number]

/**
 * Shanghai skyline for the Jiangnan hub approach (docs/LANDSCAPE_PLAN.md decision 5: real landmark
 * shapes mixed with generic ones). Lujiazui towers come from OpenStreetMap (© OpenStreetMap
 * contributors, ODbL 1.0; docs/landscape/jiangnan/osm-skylines.json) and stand, compressed, about
 * 3 km out of the left window on the final approach to Shanghai Hongqiao; generic residential slabs and offices stand on the other side,
 * so nothing hides the landmarks from the hub-approach window. One
 * merged mesh, no shadows. Loaded lazily with the water-town kit.
 */

const HUB_ID = 'shanghai-hongqiao'
const BUILD_RANGE_M = 22_000
/** Lujiazui cluster: seen from the approach point, at this distance and bearing forward of the left window. */
const CBD_VIEW_BEFORE_HUB_M = 1500
const CBD_DISTANCE_M = 3100
const CBD_BEARING_DEG = 40
const CBD_SIDE = -1
const MIN_TRACK_CLEARANCE_M = 600
const CBD_SCALE = 0.75
const SKYLINE_HAZE_DENSITY = 0.00042
const SKYLINE_HAZE_MAX = 0.55

/** [east m, north m, height m] of Lujiazui towers ≥ 160 m (osm-skylines.json, site shanghai-lujiazui). */
const LUJIAZUI: readonly V3[] = [
  [-589, -218, 632], [-428, -101, 492], [-402, -76, 470], [-1164, 488, 468], [-581, -26, 420.5],
  [-95, -6, 288], [-766, 427, 265], [-927, 176, 259.9], [-189, 592, 256], [-689, 482, 252],
  [-1013, 118, 249.9], [-812, -150, 238], [-88, 583, 238], [1579, -1287, 232], [-529, 756, 230],
  [-811, 330, 226], [-433, 675, 220], [-309, 750, 216], [-216, 767, 216], [-323, 327, 212],
  [-128, 12, 211], [-193, -124, 210], [-429, 527, 203.4], [-797, -256, 200], [-920, -157, 197.7],
  [-237, 91, 196], [-192, 37, 191], [-346, 415, 188], [-1162, -109, 185], [-3, -31, 185],
  [-1127, -25, 180], [-1106, -181, 180], [-46, 38, 180], [-97, 128, 180], [-355, 573, 177],
  [-132, 164, 175], [-903, 449, 170], [-274, 235, 168], [-235, 381, 168], [-66, 91, 160]
]
const SHANGHAI_TOWER = 0
const SWFC = 1
const SWFC_PART = 2
const PEARL = 3
const JIN_MAO = 4

const GLASS: V3 = [0.58, 0.66, 0.72]
const GLASS_DARK: V3 = [0.42, 0.5, 0.56]
const CONCRETE: V3 = [0.8, 0.79, 0.76]
const PEARL_PINK: V3 = [0.74, 0.32, 0.45]

interface Acc {
  positions: number[]
  normals: number[]
  tints: number[]
  indices: number[]
}

function fract1(v: number): number {
  return v - Math.floor(v)
}

function hash(a: number, b: number): number {
  return fract1(Math.sin(a * 127.1 + b * 311.7) * 43758.5453)
}

function face(acc: Acc, pts: V3[], tint: V3): void {
  const [a, b, c] = pts
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
  let nx = uy * vz - uz * vy
  let ny = uz * vx - ux * vz
  let nz = ux * vy - uy * vx
  const l = Math.hypot(nx, ny, nz) || 1
  nx /= l
  ny /= l
  nz /= l
  const base = acc.positions.length / 3
  for (const p of pts) {
    acc.positions.push(p[0], p[1], p[2])
    acc.normals.push(nx, ny, nz)
    acc.tints.push(tint[0], tint[1], tint[2])
  }
  for (let i = 1; i < pts.length - 1; i++) acc.indices.push(base, base + i, base + i + 1)
}

/** Ring-to-ring loft: `rings[k]` lists the corner points (counter-clockwise from above) at one height; the top ring is capped. */
function loft(acc: Acc, rings: V3[][], tint: V3): void {
  for (let k = 0; k < rings.length - 1; k++) {
    const r0 = rings[k]
    const r1 = rings[k + 1]
    for (let i = 0; i < r0.length; i++) {
      const j = (i + 1) % r0.length
      face(acc, [r0[i], r0[j], r1[j], r1[i]], tint)
    }
  }
  face(acc, rings[rings.length - 1], tint)
}

function ring(cx: number, cz: number, y: number, rx: number, rz: number, n: number, rot: number): V3[] {
  const out: V3[] = []
  for (let i = 0; i < n; i++) {
    const a = rot - (i / n) * Math.PI * 2
    out.push([cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz])
  }
  return out
}

function rect(cx: number, cz: number, y: number, hx: number, hz: number, rot: number): V3[] {
  const c = Math.cos(rot)
  const s = Math.sin(rot)
  const pts: [number, number][] = [
    [hx, hz],
    [hx, -hz],
    [-hx, -hz],
    [-hx, hz]
  ]
  return pts.map(([x, z]) => [cx + x * c - z * s, y, cz + x * s + z * c] as V3)
}

function box(acc: Acc, cx: number, cz: number, y0: number, y1: number, hx: number, hz: number, rot: number, tint: V3, topScale = 1): void {
  loft(acc, [rect(cx, cz, y0, hx, hz, rot), rect(cx, cz, y1, hx * topScale, hz * topScale, rot)], tint)
}

function sphere(acc: Acc, cx: number, cy: number, cz: number, r: number, tint: V3): void {
  const lat = 6
  const lon = 10
  for (let i = 0; i < lat; i++) {
    const a0 = -Math.PI / 2 + (i / lat) * Math.PI
    const a1 = -Math.PI / 2 + ((i + 1) / lat) * Math.PI
    for (let j = 0; j < lon; j++) {
      const b0 = -(j / lon) * Math.PI * 2
      const b1 = -((j + 1) / lon) * Math.PI * 2
      const p = (a: number, b: number): V3 => [cx + Math.cos(a) * Math.cos(b) * r, cy + Math.sin(a) * r, cz + Math.cos(a) * Math.sin(b) * r]
      face(acc, [p(a0, b0), p(a0, b1), p(a1, b1), p(a1, b0)], tint)
    }
  }
}

/** Landmarks and the other Lujiazui towers in a local frame: x along the track, z to its right, metres. */
function buildLujiazui(acc: Acc, s: number): void {
  const at = (i: number): [number, number] => [LUJIAZUI[i][0] * s, -LUJIAZUI[i][1] * s]
  const h = (i: number) => LUJIAZUI[i][2] * s

  {
    const [x, z] = at(SHANGHAI_TOWER)
    const rings: V3[][] = []
    const n = 9
    for (let k = 0; k <= n; k++) {
      const t = k / n
      const r = 34 * s * (1 - 0.45 * t)
      rings.push(ring(x, z, h(SHANGHAI_TOWER) * 0.93 * t, r, r, 3 * 3, t * Math.PI * 0.67))
    }
    loft(acc, rings, GLASS)
    loft(acc, [ring(x, z, h(SHANGHAI_TOWER) * 0.93, 12 * s, 12 * s, 6, 0), ring(x, z, h(SHANGHAI_TOWER), 6 * s, 6 * s, 6, 0)], GLASS_DARK)
  }
  {
    const [x, z] = at(SWFC)
    const H = h(SWFC)
    const w = 29 * s
    loft(acc, [rect(x, z, 0, w, w, 0.4), rect(x, z, H * 0.82, w, w * 0.3, 0.4)], GLASS)
    const c = Math.cos(0.4)
    const sn = Math.sin(0.4)
    for (const side of [-1, 1]) {
      const ox = side * w * 0.78 * c
      const oz = side * w * 0.78 * sn
      box(acc, x + ox, z + oz, H * 0.82, H * 0.97, w * 0.22, w * 0.3, 0.4, GLASS)
    }
    box(acc, x, z, H * 0.95, H, w, w * 0.3, 0.4, GLASS)
  }
  {
    const [x, z] = at(PEARL)
    const H = h(PEARL)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2
      loft(acc, [ring(x + Math.cos(a) * 9 * s, z + Math.sin(a) * 9 * s, 0, 4 * s, 4 * s, 6, 0), ring(x + Math.cos(a) * 4 * s, z + Math.sin(a) * 4 * s, 270 * s, 3 * s, 3 * s, 6, 0)], CONCRETE)
    }
    sphere(acc, x, 95 * s, z, 25 * s, PEARL_PINK)
    sphere(acc, x, 265 * s, z, 22 * s, PEARL_PINK)
    loft(acc, [ring(x, z, 280 * s, 3 * s, 3 * s, 6, 0), ring(x, z, 350 * s, 2.4 * s, 2.4 * s, 6, 0)], CONCRETE)
    sphere(acc, x, 345 * s, z, 8 * s, PEARL_PINK)
    loft(acc, [ring(x, z, 350 * s, 1.6 * s, 1.6 * s, 5, 0), ring(x, z, H, 0.4 * s, 0.4 * s, 5, 0)], CONCRETE)
  }
  {
    const [x, z] = at(JIN_MAO)
    const H = h(JIN_MAO)
    const tiers = 12
    const weight = (k: number) => 0.16 - (0.1 * k) / tiers
    let total = 0
    for (let k = 0; k < tiers; k++) total += weight(k)
    let y = 0
    for (let k = 0; k < tiers; k++) {
      const t = k / tiers
      const hw = 27 * s * (1 - 0.6 * t)
      const th = (H * 0.82 * weight(k)) / total
      box(acc, x, z, y, y + th, hw, hw, Math.PI / 4, GLASS_DARK, 0.92)
      y += th
    }
    loft(acc, [rect(x, z, y, 6 * s, 6 * s, Math.PI / 4), rect(x, z, H, 0.5 * s, 0.5 * s, Math.PI / 4)], GLASS_DARK)
  }
  for (let i = 0; i < LUJIAZUI.length; i++) {
    if (i === SHANGHAI_TOWER || i === SWFC || i === SWFC_PART || i === PEARL || i === JIN_MAO) continue
    const [x, z] = at(i)
    const r = hash(i, 3)
    const hw = (16 + r * 14) * s
    const hd = (14 + hash(i, 4) * 12) * s
    const tint = r < 0.5 ? GLASS : r < 0.8 ? GLASS_DARK : CONCRETE
    if (r < 0.3) loft(acc, [ring(x, z, 0, hw, hw, 8, 0), ring(x, z, h(i), hw * 0.8, hw * 0.8, 8, 0)], tint)
    else box(acc, x, z, 0, h(i), hw, hd, hash(i, 5) * Math.PI, tint, 0.9 + hash(i, 6) * 0.1)
  }
}

export interface HubSkylineSpline {
  sampleLocal(s: number): { worldPos: THREE.Vector3; tangent: THREE.Vector3; flatRight: THREE.Vector3 }
  readonly originOffset: THREE.Vector3
}

export interface HubSkylineSurface {
  sampleTerrainHeight(wx: number, wz: number): number
  evaluateWorldSurface(wx: number, wz: number): { lateralM: number }
}

export interface HubSkylineStats {
  built: boolean
  towers: number
  landmarks: number
  nearestTrackM: number
}

/** Generic Hongqiao towers in track coordinates around the hub stop: residential slab rows and offices. */
export function hongqiaoTowerSites(): { along: number; lateral: number; heightM: number; kind: 'slab' | 'office'; seed: number }[] {
  const out: ReturnType<typeof hongqiaoTowerSites> = []
  let n = 0
  for (let along = -5600; along <= 2600; along += 260) {
    for (const side of [-1, 1]) {
      for (let band = 0; band < 4; band++) {
        n++
        const h0 = hash(n, 1)
        if (h0 > 0.5) continue
        if (side === CBD_SIDE) continue
        const lateral = side * (700 + band * 650 + hash(n, 2) * 380)
        const office = Math.abs(along) < 1600 && band < 2 && hash(n, 3) < 0.45
        if (office) {
          out.push({ along: along + hash(n, 4) * 120, lateral, heightM: 90 + hash(n, 5) * 110, kind: 'office', seed: n })
        } else {
          const rows = 2 + Math.floor(hash(n, 6) * 3)
          const height = 50 + Math.floor(hash(n, 7) * 4) * 12
          for (let r = 0; r < rows; r++) {
            out.push({ along: along + r * 55, lateral: lateral + (hash(n, 8 + r) - 0.5) * 30, heightM: height, kind: 'slab', seed: n * 10 + r })
          }
        }
      }
    }
  }
  return out
}

function nearestHubStopS(trainS: number): number {
  const stop = getStationStopS(getStationIndexById(HUB_ID))
  return stop + Math.round((trainS - stop) / GLOBAL_LOOP_LENGTH_M) * GLOBAL_LOOP_LENGTH_M
}

/**
 * Tower facade with its own aerial haze in place of the scene fog: it matches the fog up to ~1.5 km and
 * then caps at SKYLINE_HAZE_MAX, so the landmarks still read through the delta haze 3 km out.
 */
function makeSkylineMaterial(uNight: Node, uHorizon: Node): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0.1, fog: false })
  const tint = attribute('tint', 'vec3')
  const y = positionWorld.y
  const u = positionWorld.x.add(positionWorld.z)
  const dist = positionWorld.sub(cameraPosition).length()
  const near = float(1).sub(smoothstep(900, 2600, dist))
  const floorBand = smoothstep(0.62, 0.72, fract(y.div(3.4)))
  const mullion = smoothstep(0.8, 0.9, fract(u.div(2.6)))
  const grid = floorBand.max(mullion).mul(near)
  const base = float(0.86).add(smoothstep(0, 120, y).mul(0.14))
  const haze = float(1).sub(exp(dist.sub(22).max(0).mul(SKYLINE_HAZE_DENSITY).negate())).min(SKYLINE_HAZE_MAX)
  mat.colorNode = tint.mul(base).mul(float(1).sub(grid.mul(0.22))).mul(haze.oneMinus())
  const cell = floor(vec2(u.div(2.6), y.div(3.4)))
  const lit = step(0.62, fract(cell.x.mul(12.9898).add(cell.y.mul(78.233)).sin().mul(43758.5453)))
  mat.emissiveNode = color('#ffcf8a').mul(lit.mul(0.75).add(0.08)).mul(uNight).mul(0.9).mul(haze.oneMinus()).add(uHorizon.mul(haze))
  return mat
}

/** Builds the Shanghai skyline while the train is within ~22 km of Shanghai Hongqiao. */
export class HubSkylineSystem {
  public readonly group = new THREE.Group()
  private readonly spline: HubSkylineSpline
  private readonly surface: HubSkylineSurface
  private readonly mesh: THREE.Mesh
  private readonly mat: THREE.MeshStandardNodeMaterial
  private hubS = Number.NaN
  private readonly anchorWorld = new THREE.Vector3(Number.NaN, 0, 0)
  private readonly anchorTangent = new THREE.Vector3()
  private stats: HubSkylineStats = { built: false, towers: 0, landmarks: 0, nearestTrackM: Infinity }

  constructor(surface: HubSkylineSurface, spline: HubSkylineSpline, uDaylight: Node, uHorizon: Node = color('#c2dcf0')) {
    this.surface = surface
    this.spline = spline
    this.group.name = 'JiangnanHubSkyline'
    this.mat = makeSkylineMaterial(float(1).sub(smoothstep(0.22, 0.62, uDaylight)), uHorizon)
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat)
    this.mesh.name = 'HubSkyline_shanghai'
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.group.add(this.mesh)
  }

  update(trainS: number): void {
    const hubS = nearestHubStopS(trainS)
    const inRange = Math.abs(trainS - hubS) < BUILD_RANGE_M
    if (!inRange) {
      if (this.mesh.visible) this.clear()
      return
    }
    const a = this.spline.sampleLocal(hubS)
    const moved = hubS !== this.hubS || a.worldPos.distanceTo(this.anchorWorld) > 1 || a.tangent.distanceTo(this.anchorTangent) > 1e-3
    if (moved) this.rebuild(hubS)
    const o = this.spline.originOffset
    this.mesh.position.set(this.anchorWorld.x - o.x, 0, this.anchorWorld.z - o.z)
  }

  getStats(): HubSkylineStats {
    return { ...this.stats }
  }

  dispose(): void {
    this.mesh.geometry.dispose()
    this.mat.dispose()
    this.group.removeFromParent()
  }

  private clear(): void {
    this.mesh.visible = false
    this.mesh.geometry.dispose()
    this.mesh.geometry = new THREE.BufferGeometry()
    this.hubS = Number.NaN
    this.stats = { built: false, towers: 0, landmarks: 0, nearestTrackM: Infinity }
  }

  private rebuild(hubS: number): void {
    const a = this.spline.sampleLocal(hubS)
    this.hubS = hubS
    this.anchorWorld.copy(a.worldPos)
    this.anchorTangent.copy(a.tangent)
    const acc: Acc = { positions: [], normals: [], tints: [], indices: [] }
    let towers = 0
    let nearest = Infinity

    const place = (along: number, lateral: number): { x: number; z: number; ground: number; tx: number; tz: number } => {
      const smp = this.spline.sampleLocal(hubS + along)
      const wx = smp.worldPos.x + smp.flatRight.x * lateral
      const wz = smp.worldPos.z + smp.flatRight.z * lateral
      const t = new THREE.Vector2(smp.tangent.x, smp.tangent.z).normalize()
      return { x: wx - a.worldPos.x, z: wz - a.worldPos.z, ground: this.surface.sampleTerrainHeight(wx, wz), tx: t.x, tz: t.y }
    }

    for (const site of hongqiaoTowerSites()) {
      const p = place(site.along, site.lateral)
      if (p.ground < 0.6) continue
      const clearance = Math.abs(this.surface.evaluateWorldSurface(p.x + a.worldPos.x, p.z + a.worldPos.z).lateralM)
      if (clearance < MIN_TRACK_CLEARANCE_M) continue
      const rot = Math.atan2(p.tz, p.tx)
      const r = hash(site.seed, 9)
      if (site.kind === 'slab') {
        box(acc, p.x, p.z, p.ground - 2, p.ground + site.heightM, 26 + r * 14, 8, rot, r < 0.5 ? CONCRETE : [0.86, 0.83, 0.78])
      } else {
        const tint = r < 0.6 ? GLASS : GLASS_DARK
        box(acc, p.x, p.z, p.ground - 2, p.ground + site.heightM * 0.7, 24, 20, rot + r, tint)
        box(acc, p.x, p.z, p.ground + site.heightM * 0.7, p.ground + site.heightM, 17, 14, rot + r, tint, 0.85)
      }
      towers++
      nearest = Math.min(nearest, clearance)
    }

    const vp = this.spline.sampleLocal(hubS - CBD_VIEW_BEFORE_HUB_M)
    const fwd = new THREE.Vector2(vp.tangent.x, vp.tangent.z).normalize()
    const left = new THREE.Vector2(vp.flatRight.x, vp.flatRight.z).normalize().multiplyScalar(CBD_SIDE)
    const bearing = THREE.MathUtils.degToRad(CBD_BEARING_DEG)
    const cwx = vp.worldPos.x + (left.x * Math.cos(bearing) + fwd.x * Math.sin(bearing)) * CBD_DISTANCE_M
    const cwz = vp.worldPos.z + (left.y * Math.cos(bearing) + fwd.y * Math.sin(bearing)) * CBD_DISTANCE_M
    const cbd = { x: cwx - a.worldPos.x, z: cwz - a.worldPos.z, ground: this.surface.sampleTerrainHeight(cwx, cwz), tx: fwd.x, tz: fwd.y }
    const cbdAcc: Acc = { positions: [], normals: [], tints: [], indices: [] }
    buildLujiazui(cbdAcc, CBD_SCALE)
    const rot = Math.atan2(cbd.tz, cbd.tx)
    const c = Math.cos(rot)
    const s = Math.sin(rot)
    const base = acc.positions.length / 3
    for (let i = 0; i < cbdAcc.positions.length; i += 3) {
      const lx = cbdAcc.positions[i]
      const lz = cbdAcc.positions[i + 2]
      acc.positions.push(cbd.x + lx * c - lz * s, cbd.ground - 2 + cbdAcc.positions[i + 1], cbd.z + lx * s + lz * c)
      const nx = cbdAcc.normals[i]
      const nz = cbdAcc.normals[i + 2]
      acc.normals.push(nx * c - nz * s, cbdAcc.normals[i + 1], nx * s + nz * c)
    }
    acc.tints.push(...cbdAcc.tints)
    for (const i of cbdAcc.indices) acc.indices.push(i + base)
    towers += LUJIAZUI.length - 1
    for (const [e, n] of LUJIAZUI) {
      const lx = e * CBD_SCALE
      const lz = -n * CBD_SCALE
      const lat = this.surface.evaluateWorldSurface(cwx + lx * c - lz * s, cwz + lx * s + lz * c).lateralM
      nearest = Math.min(nearest, Math.abs(lat))
    }

    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3))
    g.setAttribute('tint', new THREE.Float32BufferAttribute(acc.tints, 3))
    g.setIndex(acc.indices)
    g.computeBoundingSphere()
    this.mesh.geometry.dispose()
    this.mesh.geometry = g
    this.mesh.visible = true
    this.stats = { built: true, towers, landmarks: 4, nearestTrackM: Math.round(nearest) }
  }
}
