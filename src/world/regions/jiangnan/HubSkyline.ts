import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, color, exp, float, floor, fract, positionWorld, smoothstep, step, vec2 } from 'three/tsl'
import { GLOBAL_LOOP_LENGTH_M, getStationIndexById, getStationStopS } from '../../GlobalRailNetwork'

type Node = any
type V3 = [number, number, number]

/**
 * Generic Hongqiao towers for the Jiangnan hub approach: residential slab rows and offices 0.7–2.6 km
 * from the track, all on the right side so the far Shanghai skyline band (issue #224, `skyline-shanghai`
 * in HorizonCatalog) shows unhidden from the left window. One merged mesh, no shadows. Loaded lazily
 * with the water-town kit.
 */

const HUB_ID = 'shanghai-hongqiao'
const BUILD_RANGE_M = 22_000
const SKYLINE_SIDE = -1
const MIN_TRACK_CLEARANCE_M = 600
const SKYLINE_HAZE_DENSITY = 0.00042
const SKYLINE_HAZE_MAX = 0.55

const GLASS: V3 = [0.58, 0.66, 0.72]
const GLASS_DARK: V3 = [0.42, 0.5, 0.56]
const CONCRETE: V3 = [0.8, 0.79, 0.76]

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
        if (side === SKYLINE_SIDE) continue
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

/** Tower facade with its own aerial haze in place of the scene fog: it matches the fog up to ~1.5 km, then caps at SKYLINE_HAZE_MAX. */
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

/** Builds the Hongqiao towers while the train is within ~22 km of Shanghai Hongqiao. */
export class HubSkylineSystem {
  public readonly group = new THREE.Group()
  private readonly spline: HubSkylineSpline
  private readonly surface: HubSkylineSurface
  private readonly mesh: THREE.Mesh
  private readonly mat: THREE.MeshStandardNodeMaterial
  private hubS = Number.NaN
  private readonly anchorWorld = new THREE.Vector3(Number.NaN, 0, 0)
  private readonly anchorTangent = new THREE.Vector3()
  private stats: HubSkylineStats = { built: false, towers: 0, nearestTrackM: Infinity }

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
    this.stats = { built: false, towers: 0, nearestTrackM: Infinity }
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

    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3))
    g.setAttribute('tint', new THREE.Float32BufferAttribute(acc.tints, 3))
    g.setIndex(acc.indices)
    g.computeBoundingSphere()
    this.mesh.geometry.dispose()
    this.mesh.geometry = g
    this.mesh.visible = true
    this.stats = { built: true, towers, nearestTrackM: Math.round(nearest) }
  }
}
