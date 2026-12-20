import * as THREE from 'three/webgpu'
import {
  abs,
  attribute,
  color,
  float,
  floor,
  fract,
  mix,
  normalGeometry,
  positionGeometry,
  positionWorld,
  cameraPosition,
  sin,
  smoothstep,
  step,
  vec2,
  vec3,
  dot
} from 'three/tsl'
import { tslNoise2D } from '../../../core/tslNoise'
import {
  CANAL_HALF_WIDTH_M,
  HOUSE_SIZES,
  townBridges,
  townCanalSlope,
  townHouseSlots,
  townIsActive,
  townLatAt,
  townQuays,
  townsNearS,
  type HouseVariant,
  type TownSite
} from '../WaterTownLayout'
import { worldXZ } from '../../../core/worldAnchor'

type Node = any

/** Jiangnan water-town kit: whitewashed houses with dark tile roofs and stone quays along town canals. Loaded lazily. */

interface HouseStyle {
  floors: 1 | 2
  eaveY: number
  ridgeY: number
  firewall: boolean
  balcony: boolean
}

const STYLES: readonly HouseStyle[] = [
  { floors: 2, eaveY: 5.9, ridgeY: 7.35, firewall: false, balcony: true },
  { floors: 1, eaveY: 3.3, ridgeY: 4.6, firewall: false, balcony: false },
  { floors: 2, eaveY: 6.1, ridgeY: 7.85, firewall: true, balcony: true }
]

const EAVE_OVERHANG_M = 0.8
const EAVE_LIFT_M = 0.42
const RIDGE_LIFT_M = 0.55
const BALCONY_DEPTH_M = 1.3
const BALCONY_FLOOR_Y = 2.95

const VIEW_RADIUS_M = 1250
const REBUILD_STEP_M = 140
const MAX_HOUSES_PER_VARIANT = 1600
export const WATER_TOWN_NEAR_LOD_M = 180
const NEAR_LOD_M = WATER_TOWN_NEAR_LOD_M
const MAX_QUAYS = 700
const MAX_BRIDGES = 48
const MIN_TRACK_CLEARANCE_M = 45
const SINK_M = 1.2

export interface WaterTownSurface {
  evaluateWorldSurface(wx: number, wz: number): { nearestS: number; lateralM: number; height: number }
  sampleTerrainHeight(wx: number, wz: number): number
}

export interface WaterTownStats {
  towns: number
  houses: number
  quays: number
  bridges: number
  /** Distance from the train to the nearest built house, metres (Infinity when none). */
  nearestHouseM: number
}

interface Acc {
  positions: number[]
  normals: number[]
  uvs: number[]
  indices: number[]
}

type V3 = [number, number, number]

function newAcc(): Acc {
  return { positions: [], normals: [], uvs: [], indices: [] }
}

function pushQuad(acc: Acc, a: V3, b: V3, c: V3, d: V3, n: V3): void {
  const base = acc.positions.length / 3
  for (const p of [a, b, c, d]) {
    acc.positions.push(p[0], p[1], p[2])
    acc.normals.push(n[0], n[1], n[2])
    acc.uvs.push(p[0], p[1])
  }
  acc.indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
}

function pushTri(acc: Acc, a: V3, b: V3, c: V3, n: V3): void {
  const base = acc.positions.length / 3
  for (const p of [a, b, c]) {
    acc.positions.push(p[0], p[1], p[2])
    acc.normals.push(n[0], n[1], n[2])
    acc.uvs.push(p[2], p[1])
  }
  acc.indices.push(base, base + 1, base + 2)
}

function sub(a: V3, b: V3): V3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

/** Quad whose winding is flipped when needed so its front face points along `n`. */
function pushQuadFacing(acc: Acc, a: V3, b: V3, c: V3, d: V3, n: V3): void {
  const u = sub(b, a)
  const v = sub(c, a)
  const cx = u[1] * v[2] - u[2] * v[1]
  const cy = u[2] * v[0] - u[0] * v[2]
  const cz = u[0] * v[1] - u[1] * v[0]
  if (cx * n[0] + cy * n[1] + cz * n[2] < 0) pushQuad(acc, d, c, b, a, n)
  else pushQuad(acc, a, b, c, d, n)
}

/** Axis-aligned box without its bottom face. */
function pushBox(acc: Acc, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
  pushQuad(acc, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1])
  pushQuad(acc, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1])
  pushQuad(acc, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0])
  pushQuad(acc, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0])
  pushQuad(acc, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0])
}

function toGeometry(acc: Acc): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uvs, 2))
  g.setIndex(acc.indices)
  g.computeBoundingSphere()
  return g
}

/** Walls (with gables or stepped firewalls) and roof of one house variant. Front (+Z) faces the canal. */
/** One house variant as a single mesh; the `part` attribute is 0 on walls and 1 on roof tiles. `detailed` adds upturned eaves, ridge ends, horse-head caps and the balcony. */
export function buildHouseGeometry(variant: HouseVariant, detailed = true): THREE.BufferGeometry {
  const { w, d } = HOUSE_SIZES[variant]
  const st = STYLES[variant]
  const walls = newAcc()
  const roof = newAcc()
  const hw = w / 2
  const hd = d / 2
  pushBox(walls, -hw, hw, -SINK_M, st.eaveY, -hd, hd)

  const overhang = EAVE_OVERHANG_M
  const slope = (st.ridgeY - st.eaveY) / hd
  const eaveLow = st.eaveY - overhang * slope
  const side = st.firewall ? hw - 0.02 : hw + 0.2
  const stations = detailed ? [-1, -0.8, -0.52, 0.52, 0.8, 1] : [-1, 1]
  const segs = stations.length - 1
  const eaveLift = (x: number): number => (st.firewall || !detailed ? 0 : EAVE_LIFT_M * Math.pow(Math.abs(x) / side, 4))
  const ridgeLift = (x: number): number => (detailed ? RIDGE_LIFT_M * Math.pow(Math.abs(x) / side, 6) : 0)
  const ez = hd + overhang
  for (const f of [1, -1]) {
    const len = Math.hypot(ez, st.ridgeY - eaveLow)
    const n: V3 = [0, ez / len, (f * (st.ridgeY - eaveLow)) / len]
    for (let i = 0; i < segs; i++) {
      const x0 = side * stations[i]
      const x1 = side * stations[i + 1]
      const e0 = eaveLow + eaveLift(x0)
      const e1 = eaveLow + eaveLift(x1)
      pushQuadFacing(roof, [x0, e0, f * ez], [x1, e1, f * ez], [x1, st.ridgeY + ridgeLift(x1) * 0.4, 0], [x0, st.ridgeY + ridgeLift(x0) * 0.4, 0], n)
      pushQuadFacing(roof, [x0, e0 - 0.16, f * ez], [x1, e1 - 0.16, f * ez], [x1, e1, f * ez], [x0, e0, f * ez], [0, 0, f])
    }
  }
  for (let i = 0; i < segs; i++) {
    const x0 = (side + 0.25) * stations[i]
    const x1 = (side + 0.25) * stations[i + 1]
    const y0 = st.ridgeY - 0.05
    const t0 = st.ridgeY + 0.3 + ridgeLift(Math.min(side, Math.abs(x0)) * Math.sign(x0)) + (Math.abs(x0) > side ? 0.2 : 0)
    const t1 = st.ridgeY + 0.3 + ridgeLift(Math.min(side, Math.abs(x1)) * Math.sign(x1)) + (Math.abs(x1) > side ? 0.2 : 0)
    pushQuadFacing(roof, [x0, t0, -0.22], [x1, t1, -0.22], [x1, t1, 0.22], [x0, t0, 0.22], [0, 1, 0])
    for (const zf of [1, -1]) pushQuadFacing(roof, [x0, y0, zf * 0.22], [x1, y0, zf * 0.22], [x1, t1, zf * 0.22], [x0, t0, zf * 0.22], [0, 0, zf])
  }
  if (!st.firewall) {
    for (const sx of [1, -1]) {
      const x = sx * hw
      pushTri(walls, [x, st.eaveY, sx > 0 ? hd : -hd], [x, st.eaveY, sx > 0 ? -hd : hd], [x, st.ridgeY, 0], [sx, 0, 0])
    }
  } else {
    const rise = st.ridgeY - st.eaveY
    const steps: [number, number][] = [
      [hd + 0.3, st.eaveY + 0.95],
      [hd * 0.62, st.eaveY + rise * 0.55 + 1.05],
      [hd * 0.26, st.ridgeY + 1.35]
    ]
    for (const sx of [1, -1]) {
      const xIn = sx > 0 ? hw - 0.36 : -hw - 0.08
      const xOut = sx > 0 ? hw + 0.08 : -hw + 0.36
      let prevTop = st.eaveY - 0.3
      for (const [zh, top] of detailed ? steps : [steps[0], steps[2]]) {
        pushBox(walls, xIn, xOut, prevTop - 0.4, top, -zh, zh)
        if (detailed || zh === steps[steps.length - 1][0]) pushBox(roof, xIn - 0.16, xOut + 0.16, top, top + 0.22, -zh - 0.22, zh + 0.22)
        if (detailed && zh !== steps[0][0]) for (const zf of [1, -1]) pushBox(roof, xIn - 0.16, xOut + 0.16, top + 0.22, top + 0.5, zf * (zh + 0.22) - 0.3, zf * (zh + 0.22) + 0.3)
        prevTop = top
      }
    }
  }
  if (st.balcony && detailed) {
    const bx = hw - 0.45
    const z0 = hd
    const z1 = hd + BALCONY_DEPTH_M
    pushBox(walls, -bx, bx, BALCONY_FLOOR_Y - 0.22, BALCONY_FLOOR_Y, z0, z1)
    pushBox(walls, -bx, bx, BALCONY_FLOOR_Y, BALCONY_FLOOR_Y + 0.95, z1 - 0.08, z1)
    for (const sx of [1, -1]) pushBox(walls, sx * bx - 0.07, sx * bx + 0.07, BALCONY_FLOOR_Y, st.eaveY - 0.1, z1 - 0.12, z1 + 0.02)
  }
  const wallVerts = walls.positions.length / 3
  for (const i of roof.indices) walls.indices.push(i + wallVerts)
  walls.positions.push(...roof.positions)
  walls.normals.push(...roof.normals)
  walls.uvs.push(...roof.uvs)
  const g = toGeometry(walls)
  const part = new Float32Array(wallVerts + roof.positions.length / 3)
  part.fill(1, wallVerts)
  g.setAttribute('part', new THREE.BufferAttribute(part, 1))
  return g
}

function hash2(p: Node): Node {
  return fract(sin(dot(p, vec2(12.9898, 78.233))).mul(43758.5453))
}

function roofColor(): Node {
  const p = positionGeometry
  const camDist = positionWorld.sub(cameraPosition).length()
  const fade = float(1).sub(smoothstep(60, 260, camDist))
  const rows = smoothstep(0.2, 0.5, abs(fract(p.x.div(0.24)).sub(0.5)).mul(2))
  const courses = smoothstep(0.8, 0.95, fract(p.y.div(0.32)))
  const tone = tslNoise2D(worldXZ().mul(0.11))
  const base = mix(color('#222427'), color('#33363a'), tone)
  return base.mul(float(1).sub(rows.mul(0.22).add(courses.mul(0.14)).mul(fade)))
}

/** Walls and tile roof of one house variant in one material, split by the geometry's `part` attribute. */
function makeHouseMaterial(variant: HouseVariant, uNight: Node, uDusk: Node): THREE.MeshStandardNodeMaterial {
  const style = STYLES[variant]
  const hd = HOUSE_SIZES[variant].d / 2
  const hw = HOUSE_SIZES[variant].w / 2
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0, side: THREE.DoubleSide })
  const roof = attribute('part', 'float')
  const p = positionGeometry
  const n = normalGeometry
  const front = step(0.5, n.z)
  const back = step(0.5, n.z.negate())
  const faceFB = front.add(back)
  const groundTop = style.floors === 2 ? 2.9 : style.eaveY - 0.2

  const cellX = fract(p.x.div(2.1).add(0.5)).sub(0.5).mul(2.1)
  const winHalf = style.floors === 2 ? 0.58 : 0.5
  const inWinX = float(1).sub(smoothstep(winHalf, winHalf + 0.04, abs(cellX)))
  const upperY0 = style.floors === 2 ? 3.5 : 1.3
  const upperY1 = style.floors === 2 ? 4.8 : 2.35
  const inWinY = smoothstep(upperY0, upperY0 + 0.03, p.y).mul(float(1).sub(smoothstep(upperY1, upperY1 + 0.03, p.y)))
  const balc = style.balcony ? step(hd + 0.03, p.z).mul(step(abs(p.x), hw - 0.3)) : float(0)
  const upperWin = inWinX.mul(inWinY).mul(style.floors === 2 ? faceFB : back).mul(balc.oneMinus())
  const lattice = step(0.42, abs(fract(cellX.mul(3.2)).sub(0.5)).mul(2)).max(step(0.42, abs(fract(p.y.mul(3.2)).sub(0.5)).mul(2)))

  const groundBand = front.mul(smoothstep(0.42, 0.46, p.y)).mul(float(1).sub(smoothstep(groundTop - 0.03, groundTop, p.y)))
  const plank = smoothstep(0.42, 0.5, abs(fract(p.x.div(0.34)).sub(0.5)).mul(2))
  const doorCell = fract(p.x.div(3.1).add(0.13))
  const door = step(0.62, doorCell).mul(step(doorCell, 0.86)).mul(groundBand).mul(float(1).sub(smoothstep(2.3, 2.35, p.y)))

  const grime = tslNoise2D(worldXZ().mul(0.21).add(vec2(p.y.mul(0.6), float(0))))
  const plaster = mix(color('#f4f1e8'), color('#e2ddd0'), grime.mul(0.5))
  const stain = smoothstep(float(0.45), float(1.8 + 0.6), p.y.add(grime.mul(0.7)))
  let col: Node = mix(color('#b3ae9f'), plaster, stain.mul(0.8).add(0.2))
  col = mix(col, color('#7a776f'), float(1).sub(step(0.45, p.y)))
  const wood = mix(color('#6e523b'), color('#5a432f'), plank)
  col = mix(col, wood, groundBand)
  col = mix(col, color('#2e231a'), door)
  const winCol = mix(color('#1f1e1c'), color('#5a4634'), lattice)
  col = mix(col, winCol, upperWin)
  const rail = step(0.5, abs(fract(p.x.div(0.18)).sub(0.5)).mul(2))
  col = mix(col, mix(color('#5d4431'), color('#93724f'), rail.mul(step(BALCONY_FLOOR_Y + 0.08, p.y))), balc)
  const limeCool = mix(vec3(1, 1, 1), vec3(0.6, 0.73, 1.0), uDusk)
  mat.colorNode = mix(col.mul(limeCool), roofColor(), roof)

  const cellId = floor(worldXZ().div(2.1))
  const lit = step(0.42, hash2(cellId.add(vec2(floor(positionWorld.y.div(3)), 0))))
  const glow = upperWin.mul(float(1).sub(lattice.mul(0.7))).add(groundBand.mul(door.oneMinus()).mul(0.18))
  const skyBounce = color('#9fb2d0').mul(uDusk).mul(0.1).mul(float(1).sub(upperWin).mul(float(1).sub(groundBand)))
  mat.emissiveNode = color('#ffb565').mul(glow).mul(lit).mul(uNight).mul(1.6).add(skyBounce).mul(roof.oneMinus())
  return mat
}

function makeQuayMaterial(): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0 })
  const y = positionWorld.y
  const blocks = tslNoise2D(vec2(floor(positionWorld.x.add(positionWorld.z).div(0.9)), floor(y.div(0.45))).mul(0.71))
  const stone = mix(color('#8c877c'), color('#a29c8f'), blocks)
  const wet = float(1).sub(smoothstep(0.05, 0.55, y))
  mat.colorNode = mix(stone, color('#45423c'), wet.mul(0.8))
  mat.roughnessNode = mix(float(0.88), float(0.32), wet)
  return mat
}

const BRIDGE_HALF_LENGTH_M = 10
const BRIDGE_HALF_WIDTH_M = 1.7
const BRIDGE_ARCH_R = 3.9
const BRIDGE_ARCH_CY = -1.2
const BRIDGE_CROWN_Y = 3.3
const BRIDGE_FOOT_Y = -1.6
const QUAY_RISE_M = 0.35
const WATER_LIFT_M = 0.05
const CANAL_STEP_M = 6

/** Hump-back stone footbridge with one round arch; local Z spans the canal, y = 0 is the water line, the quays QUAY_RISE_M above it. */
export function buildArchBridgeGeometry(): THREE.BufferGeometry {
  const acc = newAcc()
  const hl = BRIDGE_HALF_LENGTH_M
  const hw = BRIDGE_HALF_WIDTH_M
  const r = BRIDGE_ARCH_R
  const par = 0.5
  const pin = hw - 0.22
  const top = (z: number): number => QUAY_RISE_M + (BRIDGE_CROWN_Y - QUAY_RISE_M) * 0.5 * (1 + Math.cos((Math.PI * z) / hl))
  const arch = (z: number): number => BRIDGE_ARCH_CY + Math.sqrt(Math.max(0, r * r - z * z))
  const zs = new Set<number>([-r, r])
  for (let i = 0; i <= 20; i++) zs.add(-hl + (2 * hl * i) / 20)
  for (let i = 0; i <= 14; i++) zs.add(-r + (2 * r * i) / 14)
  const z = [...zs].sort((a, b) => a - b)
  for (let i = 0; i < z.length - 1; i++) {
    const z0 = z[i]
    const z1 = z[i + 1]
    if (z1 - z0 < 1e-4) continue
    const inside = Math.abs((z0 + z1) / 2) < r
    const b0 = inside ? arch(z0) : BRIDGE_FOOT_Y
    const b1 = inside ? arch(z1) : BRIDGE_FOOT_Y
    const t0 = top(z0)
    const t1 = top(z1)
    for (const sx of [1, -1]) {
      pushQuadFacing(acc, [sx * hw, b0, z0], [sx * hw, b1, z1], [sx * hw, t1 + par, z1], [sx * hw, t0 + par, z0], [sx, 0, 0])
      pushQuadFacing(acc, [sx * pin, t0, z0], [sx * pin, t1, z1], [sx * pin, t1 + par, z1], [sx * pin, t0 + par, z0], [-sx, 0, 0])
      pushQuadFacing(acc, [sx * pin, t0 + par, z0], [sx * hw, t0 + par, z0], [sx * hw, t1 + par, z1], [sx * pin, t1 + par, z1], [0, 1, 0])
    }
    const dz = z1 - z0
    const dy = t1 - t0
    const l = Math.hypot(dz, dy)
    pushQuadFacing(acc, [-pin, t0, z0], [pin, t0, z0], [pin, t1, z1], [-pin, t1, z1], [0, dz / l, -dy / l])
    if (inside) {
      const zm = (z0 + z1) / 2
      const ym = arch(zm) - BRIDGE_ARCH_CY
      pushQuadFacing(acc, [-hw, b0, z0], [hw, b0, z0], [hw, b1, z1], [-hw, b1, z1], [0, -ym / r, -zm / r])
    }
  }
  return toGeometry(acc)
}

function buildQuayGeometry(): THREE.BufferGeometry {
  const acc = newAcc()
  pushBox(acc, -0.45, 0.45, 0, 1, -0.5, 0.5)
  return toGeometry(acc)
}

interface PlacedHouse {
  variant: HouseVariant
  s: number
  lat: number
  dirS: number
  dirLat: number
  y: number
}

interface PlacedQuay {
  s: number
  lat: number
  dir: 'along' | 'across'
  slope: number
  y: number
  len: number
}

interface PlacedBridge {
  s: number
  lat: number
  slope: number
  y: number
}

/** A canal centreline point in track coordinates with its water height; `alongS` marks the side canal. */
interface CanalPoint {
  s: number
  lat: number
  slope: number
  y: number
}

interface CanalStrip {
  alongS: boolean
  halfWidthM: number
  points: CanalPoint[]
}

interface TownBuild {
  houses: PlacedHouse[]
  quays: PlacedQuay[]
  bridges: PlacedBridge[]
  canals: CanalStrip[]
}

/** Spline subset the kit needs (WorldSpline satisfies it). */
export interface WaterTownSpline {
  sampleLocal(s: number): { pos: THREE.Vector3; worldPos: THREE.Vector3; tangent: THREE.Vector3; flatRight: THREE.Vector3 }
  readonly originOffset: THREE.Vector3
}

/** Streams the houses and quays of built towns within ~1.5 km (route distance) of the train. */
export class WaterTownSystem {
  public readonly group = new THREE.Group()
  private readonly surface: WaterTownSurface
  private readonly spline: WaterTownSpline
  private readonly housesNear: THREE.InstancedMesh[] = []
  private readonly housesFar: THREE.InstancedMesh[] = []
  private readonly quays: THREE.InstancedMesh
  private readonly bridges: THREE.InstancedMesh
  private readonly water: THREE.Mesh
  private readonly geoms: THREE.BufferGeometry[] = []
  private readonly mats: THREE.Material[] = []
  private readonly towns = new Map<string, TownBuild>()
  private readonly lastOrigin = new THREE.Vector3(Number.NaN, 0, Number.NaN)
  private lastS = Number.NaN
  private stats: WaterTownStats = { towns: 0, houses: 0, quays: 0, bridges: 0, nearestHouseM: Infinity }

  constructor(surface: WaterTownSurface, spline: WaterTownSpline, uDaylight: Node, waterMaterial?: THREE.Material) {
    this.surface = surface
    this.spline = spline
    this.group.name = 'JiangnanWaterTowns'
    const uNight = float(1).sub(smoothstep(0.22, 0.62, uDaylight))
    const uDusk = float(1).sub(smoothstep(0.3, 0.95, uDaylight))
    for (let v = 0; v < STYLES.length; v++) {
      const mat = makeHouseMaterial(v as HouseVariant, uNight, uDusk)
      this.mats.push(mat)
      for (const detailed of [true, false]) {
        const g = buildHouseGeometry(v as HouseVariant, detailed)
        this.geoms.push(g)
        const m = new THREE.InstancedMesh(g, mat, MAX_HOUSES_PER_VARIANT)
        m.name = `WaterTown_${v}_${detailed ? 'near' : 'far'}`
        m.count = 0
        m.frustumCulled = false
        m.castShadow = detailed
        m.receiveShadow = true
        this.group.add(m)
        ;(detailed ? this.housesNear : this.housesFar).push(m)
      }
    }
    const quayGeom = buildQuayGeometry()
    const quayMat = makeQuayMaterial()
    this.geoms.push(quayGeom)
    this.mats.push(quayMat)
    this.quays = new THREE.InstancedMesh(quayGeom, quayMat, MAX_QUAYS)
    this.quays.name = 'WaterTown_quays'
    this.quays.count = 0
    this.quays.frustumCulled = false
    this.quays.receiveShadow = true
    this.group.add(this.quays)
    const bridgeGeom = buildArchBridgeGeometry()
    this.geoms.push(bridgeGeom)
    this.bridges = new THREE.InstancedMesh(bridgeGeom, quayMat, MAX_BRIDGES)
    this.bridges.name = 'WaterTown_bridges'
    this.bridges.count = 0
    this.bridges.frustumCulled = false
    this.bridges.castShadow = true
    this.bridges.receiveShadow = true
    this.group.add(this.bridges)
    const waterMat = waterMaterial ?? new THREE.MeshStandardNodeMaterial({ color: '#4f5f58', roughness: 0.12, metalness: 0 })
    if (!waterMaterial) this.mats.push(waterMat)
    this.water = new THREE.Mesh(new THREE.BufferGeometry(), waterMat)
    this.water.name = 'WaterTown_canals'
    this.water.frustumCulled = false
    this.group.add(this.water)
  }

  update(trainS: number, force = false): void {
    const shifted = !this.lastOrigin.equals(this.spline.originOffset)
    if (!force && !shifted && Math.abs(trainS - this.lastS) < REBUILD_STEP_M) return
    this.lastS = trainS
    this.lastOrigin.copy(this.spline.originOffset)
    this.rebuild(trainS)
  }

  getStats(): WaterTownStats {
    return { ...this.stats }
  }

  /** Built houses in track coordinates with their base height, for audits. */
  listHouses(): readonly PlacedHouse[] {
    return [...this.towns.values()].flatMap((t) => t.houses)
  }

  dispose(): void {
    for (const g of this.geoms) g.dispose()
    for (const m of this.mats) m.dispose()
    for (const m of [...this.housesNear, ...this.housesFar, this.quays, this.bridges]) m.dispose()
    this.water.geometry.dispose()
    this.group.removeFromParent()
    this.towns.clear()
  }

  /** Water height at a canal point: just above the highest ground under the strip. */
  private canalPoint(s: number, t: TownSite, du: number, v: number, slope: number, alongS: boolean): CanalPoint {
    const lat = townLatAt(t, du, v)
    const p = this.worldAt(s, lat)
    const halfW = alongS ? CANAL_HALF_WIDTH_M * 0.8 : CANAL_HALF_WIDTH_M
    const across = alongS ? p.tangent : this.facingAt(p, -slope, 1)
    let hi = -Infinity
    for (const k of [-1, 0, 1]) hi = Math.max(hi, this.surface.sampleTerrainHeight(p.x + across.x * halfW * k, p.z + across.z * halfW * k))
    return { s, lat, slope, y: hi + WATER_LIFT_M }
  }

  /** Flat unit vector `dirS` along the track plus `dirLat` across it at a placed point. */
  private facingAt(p: { right: THREE.Vector3; tangent: THREE.Vector3 }, dirS: number, dirLat: number): THREE.Vector3 {
    const v = new THREE.Vector3(p.tangent.x * dirS + p.right.x * dirLat, 0, p.tangent.z * dirS + p.right.z * dirLat)
    return v.normalize()
  }

  private worldAt(s: number, lat: number): { x: number; z: number; right: THREE.Vector3; tangent: THREE.Vector3 } {
    const smp = this.spline.sampleLocal(s)
    return { x: smp.worldPos.x + smp.flatRight.x * lat, z: smp.worldPos.z + smp.flatRight.z * lat, right: smp.flatRight, tangent: smp.tangent }
  }

  private buildTown(t: TownSite): TownBuild {
    const houses: PlacedHouse[] = []
    for (const slot of townHouseSlots(t)) {
      if (Math.abs(slot.lat) < MIN_TRACK_CLEARANCE_M) continue
      const p = this.worldAt(slot.s, slot.lat)
      const e = this.surface.evaluateWorldSurface(p.x, p.z)
      if (Math.abs(e.lateralM) < MIN_TRACK_CLEARANCE_M - 5) continue
      const { w, d } = HOUSE_SIZES[slot.variant]
      const f = this.facingAt(p, slot.dirS, slot.dirLat)
      const fx = f.x
      const fz = f.z
      let lo = Infinity
      let hi = -Infinity
      for (const [lx, lz] of [[0, 0], [-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]) {
        const h = this.surface.sampleTerrainHeight(p.x + lz * fx + lx * fz, p.z + lz * fz - lx * fx)
        lo = Math.min(lo, h)
        hi = Math.max(hi, h)
      }
      if (lo < 0.9 || hi > 5 || hi - lo > SINK_M) continue
      houses.push({ variant: slot.variant, s: slot.s, lat: slot.lat, dirS: slot.dirS, dirLat: slot.dirLat, y: hi - 0.05 })
    }
    const quays: PlacedQuay[] = []
    const bridges: PlacedBridge[] = []
    const canals: CanalStrip[] = []
    if (houses.length > 0) {
      const main: CanalPoint[] = []
      const n = Math.max(2, Math.ceil((t.halfLengthM * 2) / CANAL_STEP_M))
      for (let i = 0; i <= n; i++) {
        const du = -t.halfLengthM + (t.halfLengthM * 2 * i) / n
        main.push(this.canalPoint(t.s0 + du, t, du, 0, townCanalSlope(t, du), false))
      }
      canals.push({ alongS: false, halfWidthM: CANAL_HALF_WIDTH_M + 0.1, points: main })
      if (t.sideLengthM > 0) {
        const side: CanalPoint[] = []
        const m = Math.max(2, Math.ceil(t.sideLengthM / CANAL_STEP_M))
        for (let i = 0; i <= m; i++) side.push(this.canalPoint(t.s0 + t.sideU, t, t.sideU, (t.sideLengthM * i) / m, 0, true))
        canals.push({ alongS: true, halfWidthM: CANAL_HALF_WIDTH_M * 0.8 + 0.1, points: side })
      }
      for (const q of townQuays(t)) {
        if (Math.abs(q.lat) < MIN_TRACK_CLEARANCE_M - 8) continue
        const p = this.worldAt(q.s, q.lat)
        quays.push({ s: q.s, lat: q.lat, dir: q.dir, slope: q.slope, y: this.surface.sampleTerrainHeight(p.x, p.z) + QUAY_RISE_M, len: q.halfLengthM * 2 })
      }
      for (const b of townBridges(t)) {
        if (Math.abs(b.lat) < MIN_TRACK_CLEARANCE_M) continue
        const du = b.s - t.s0
        bridges.push({ s: b.s, lat: b.lat, slope: b.slope, y: this.canalPoint(b.s, t, du, 0, b.slope, false).y })
      }
    }
    return { houses, quays, bridges, canals }
  }

  private rebuildWater(origin: THREE.Vector3): void {
    const pos: number[] = []
    const idx: number[] = []
    for (const town of this.towns.values()) {
      for (const strip of town.canals) {
        const base = pos.length / 3
        for (const c of strip.points) {
          const p = this.worldAt(c.s, c.lat)
          const a = strip.alongS ? p.tangent : this.facingAt(p, -c.slope, 1)
          const ax = a.x * strip.halfWidthM
          const az = a.z * strip.halfWidthM
          pos.push(p.x - ax - origin.x, c.y, p.z - az - origin.z, p.x + ax - origin.x, c.y, p.z + az - origin.z)
        }
        const o = base * 3
        const up = (pos[o + 3] - pos[o]) * (pos[o + 8] - pos[o + 2]) - (pos[o + 5] - pos[o + 2]) * (pos[o + 6] - pos[o])
        for (let i = 0; i < strip.points.length - 1; i++) {
          const v = base + i * 2
          if (up < 0) idx.push(v, v + 1, v + 3, v, v + 3, v + 2)
          else idx.push(v, v + 3, v + 1, v, v + 2, v + 3)
        }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    g.setIndex(idx)
    const old = this.water.geometry
    this.water.geometry = g
    old.dispose()
  }

  private rebuild(trainS: number): void {
    const near = townsNearS(trainS, VIEW_RADIUS_M).filter((t) => townIsActive(t))
    const keep = new Set(near.map((t) => t.key))
    for (const k of [...this.towns.keys()]) if (!keep.has(k)) this.towns.delete(k)
    for (const t of near) if (!this.towns.has(t.key)) this.towns.set(t.key, this.buildTown(t))

    const origin = this.spline.originOffset
    const train = this.spline.sampleLocal(trainS).pos
    const counts = [0, 0, 0, 0, 0, 0]
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const pos = new THREE.Vector3()
    const scl = new THREE.Vector3()
    const up = new THREE.Vector3(0, 1, 0)
    let houses = 0
    let quayCount = 0
    let bridgeCount = 0
    let nearest = Infinity
    for (const town of this.towns.values()) {
      for (const h of town.houses) {
        const p = this.worldAt(h.s, h.lat)
        const dist = Math.hypot(p.x - origin.x - train.x, p.z - origin.z - train.z)
        const near = dist < NEAR_LOD_M
        const slot = h.variant + (near ? 0 : 3)
        const i = counts[slot]
        if (i >= MAX_HOUSES_PER_VARIANT) continue
        const f = this.facingAt(p, h.dirS, h.dirLat)
        q.setFromAxisAngle(up, Math.atan2(f.x, f.z))
        pos.set(p.x - origin.x, h.y, p.z - origin.z)
        m.compose(pos, q, scl.set(1, 1, 1))
        ;(near ? this.housesNear : this.housesFar)[h.variant].setMatrixAt(i, m)
        counts[slot] = i + 1
        houses++
        nearest = Math.min(nearest, dist)
      }
      for (const qd of town.quays) {
        if (quayCount >= MAX_QUAYS) break
        const p = this.worldAt(qd.s, qd.lat)
        const dir = qd.dir === 'along' ? this.facingAt(p, 1, qd.slope) : p.right
        q.setFromAxisAngle(up, Math.atan2(dir.x, dir.z))
        m.compose(pos.set(p.x - origin.x, -1, p.z - origin.z), q, scl.set(1, qd.y + 1, qd.len))
        this.quays.setMatrixAt(quayCount++, m)
      }
      for (const b of town.bridges) {
        if (bridgeCount >= MAX_BRIDGES) break
        const p = this.worldAt(b.s, b.lat)
        const dir = this.facingAt(p, -b.slope, 1)
        q.setFromAxisAngle(up, Math.atan2(dir.x, dir.z))
        m.compose(pos.set(p.x - origin.x, b.y, p.z - origin.z), q, scl.set(1, 1, 1))
        this.bridges.setMatrixAt(bridgeCount++, m)
      }
    }
    for (let v = 0; v < 3; v++) {
      this.housesNear[v].count = counts[v]
      this.housesNear[v].visible = counts[v] > 0
      this.housesFar[v].count = counts[v + 3]
      this.housesFar[v].visible = counts[v + 3] > 0
      if (counts[v] > 0) this.housesNear[v].instanceMatrix.needsUpdate = true
      if (counts[v + 3] > 0) this.housesFar[v].instanceMatrix.needsUpdate = true
    }
    this.quays.count = quayCount
    this.quays.visible = quayCount > 0
    if (quayCount > 0) this.quays.instanceMatrix.needsUpdate = true
    this.rebuildWater(origin)
    this.bridges.count = bridgeCount
    this.bridges.visible = bridgeCount > 0
    if (bridgeCount > 0) this.bridges.instanceMatrix.needsUpdate = true
    this.stats = {
      towns: [...this.towns.values()].filter((t) => t.houses.length > 0).length,
      houses,
      quays: quayCount,
      bridges: bridgeCount,
      nearestHouseM: Math.round(nearest)
    }
  }
}

export { HubSkylineSystem, type HubSkylineStats } from './HubSkyline'
