import * as THREE from 'three/webgpu'
import {
  abs,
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
  dot
} from 'three/tsl'
import { tslNoise2D } from '../../../core/tslNoise'
import { HOUSE_SIZES, townHouseSlots, townIsActive, townQuays, townsNearS, type HouseVariant, type TownSite } from '../WaterTownLayout'

type Node = any

/** Jiangnan water-town kit: whitewashed houses with dark tile roofs and stone quays along town canals. Loaded lazily. */

interface HouseStyle {
  floors: 1 | 2
  eaveY: number
  ridgeY: number
  firewall: boolean
}

const STYLES: readonly HouseStyle[] = [
  { floors: 2, eaveY: 5.9, ridgeY: 7.7, firewall: false },
  { floors: 1, eaveY: 3.3, ridgeY: 4.9, firewall: false },
  { floors: 2, eaveY: 6.1, ridgeY: 8.0, firewall: true }
]

const VIEW_RADIUS_M = 1500
const REBUILD_STEP_M = 140
const MAX_HOUSES_PER_VARIANT = 1600
const MAX_QUAYS = 160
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
export function buildHouseGeometry(variant: HouseVariant): { walls: THREE.BufferGeometry; roof: THREE.BufferGeometry } {
  const { w, d } = HOUSE_SIZES[variant]
  const st = STYLES[variant]
  const walls = newAcc()
  const roof = newAcc()
  const hw = w / 2
  const hd = d / 2
  pushBox(walls, -hw, hw, -SINK_M, st.eaveY, -hd, hd)

  const overhang = 0.55
  const slope = (st.ridgeY - st.eaveY) / hd
  const eaveLow = st.eaveY - overhang * slope
  const side = st.firewall ? hw - 0.02 : hw + 0.35
  for (const f of [1, -1]) {
    const len = Math.hypot(hd + overhang, st.ridgeY - eaveLow)
    const n: V3 = [0, (hd + overhang) / len, (f * (st.ridgeY - eaveLow)) / len]
    const a: V3 = [-side, eaveLow, f * (hd + overhang)]
    const b: V3 = [side, eaveLow, f * (hd + overhang)]
    const c: V3 = [side, st.ridgeY, 0]
    const dd: V3 = [-side, st.ridgeY, 0]
    if (f === 1) pushQuad(roof, a, b, c, dd, n)
    else pushQuad(roof, b, a, dd, c, n)
    pushQuad(
      roof,
      [-side, eaveLow - 0.16, f * (hd + overhang)],
      [side, eaveLow - 0.16, f * (hd + overhang)],
      [side, eaveLow, f * (hd + overhang)],
      [-side, eaveLow, f * (hd + overhang)],
      [0, 0, f]
    )
  }
  pushBox(roof, -side, side, st.ridgeY - 0.05, st.ridgeY + 0.26, -0.2, 0.2)
  if (!st.firewall) {
    for (const sx of [1, -1]) {
      const x = sx * hw
      pushTri(walls, [x, st.eaveY, sx > 0 ? hd : -hd], [x, st.eaveY, sx > 0 ? -hd : hd], [x, st.ridgeY, 0], [sx, 0, 0])
    }
  } else {
    const steps: [number, number][] = [
      [hd + 0.25, st.eaveY + 0.55],
      [hd * 0.58, st.eaveY + (st.ridgeY - st.eaveY) * 0.62 + 0.55],
      [hd * 0.22, st.ridgeY + 0.75]
    ]
    for (const sx of [1, -1]) {
      const xIn = sx > 0 ? hw - 0.3 : -hw - 0.08
      const xOut = sx > 0 ? hw + 0.08 : -hw + 0.3
      let prevTop = st.eaveY - 0.3
      for (const [zh, top] of steps) {
        pushBox(walls, xIn, xOut, prevTop - 0.4, top, -zh, zh)
        pushBox(roof, xIn - 0.14, xOut + 0.14, top, top + 0.2, -zh - 0.18, zh + 0.18)
        prevTop = top
      }
    }
  }
  return { walls: toGeometry(walls), roof: toGeometry(roof) }
}

function hash2(p: Node): Node {
  return fract(sin(dot(p, vec2(12.9898, 78.233))).mul(43758.5453))
}

function makeWallMaterial(style: HouseStyle, uNight: Node): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 })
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
  const upperWin = inWinX.mul(inWinY).mul(style.floors === 2 ? faceFB : back)
  const lattice = step(0.42, abs(fract(cellX.mul(3.2)).sub(0.5)).mul(2)).max(step(0.42, abs(fract(p.y.mul(3.2)).sub(0.5)).mul(2)))

  const groundBand = front.mul(smoothstep(0.42, 0.46, p.y)).mul(float(1).sub(smoothstep(groundTop - 0.03, groundTop, p.y)))
  const plank = smoothstep(0.42, 0.5, abs(fract(p.x.div(0.34)).sub(0.5)).mul(2))
  const doorCell = fract(p.x.div(3.1).add(0.13))
  const door = step(0.62, doorCell).mul(step(doorCell, 0.86)).mul(groundBand).mul(float(1).sub(smoothstep(2.3, 2.35, p.y)))

  const grime = tslNoise2D(positionWorld.xz.mul(0.21).add(vec2(p.y.mul(0.6), float(0))))
  const plaster = mix(color('#f4f1e8'), color('#e2ddd0'), grime.mul(0.5))
  const stain = smoothstep(float(0.45), float(1.8 + 0.6), p.y.add(grime.mul(0.7)))
  let col: Node = mix(color('#b3ae9f'), plaster, stain.mul(0.8).add(0.2))
  col = mix(col, color('#7a776f'), float(1).sub(step(0.45, p.y)))
  const wood = mix(color('#4b3728'), color('#3a2a1e'), plank)
  col = mix(col, wood, groundBand)
  col = mix(col, color('#211a14'), door)
  const winCol = mix(color('#1f1e1c'), color('#5a4634'), lattice)
  col = mix(col, winCol, upperWin)
  mat.colorNode = col

  const cellId = floor(positionWorld.xz.div(2.1))
  const lit = step(0.42, hash2(cellId.add(vec2(floor(positionWorld.y.div(3)), 0))))
  const glow = upperWin.mul(float(1).sub(lattice.mul(0.7))).add(groundBand.mul(door.oneMinus()).mul(0.18))
  mat.emissiveNode = color('#ffb565').mul(glow).mul(lit).mul(uNight).mul(1.6)
  return mat
}

function makeRoofMaterial(): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.86, metalness: 0, side: THREE.DoubleSide })
  const p = positionGeometry
  const camDist = positionWorld.sub(cameraPosition).length()
  const fade = float(1).sub(smoothstep(60, 260, camDist))
  const rows = smoothstep(0.2, 0.5, abs(fract(p.x.div(0.24)).sub(0.5)).mul(2))
  const courses = smoothstep(0.8, 0.95, fract(p.y.div(0.32)))
  const tone = tslNoise2D(positionWorld.xz.mul(0.11))
  const base = mix(color('#222427'), color('#33363a'), tone)
  const shade = float(1).sub(rows.mul(0.22).add(courses.mul(0.14)).mul(fade))
  mat.colorNode = base.mul(shade)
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

function buildQuayGeometry(): THREE.BufferGeometry {
  const acc = newAcc()
  pushBox(acc, -0.45, 0.45, 0, 1, -0.5, 0.5)
  return toGeometry(acc)
}

interface PlacedHouse {
  variant: HouseVariant
  s: number
  lat: number
  facing: 1 | -1
  y: number
}

interface PlacedQuay {
  s: number
  lat: number
  dir: 'along' | 'across'
  y: number
  len: number
}

interface TownBuild {
  houses: PlacedHouse[]
  quays: PlacedQuay[]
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
  private readonly houseWalls: THREE.InstancedMesh[] = []
  private readonly houseRoofs: THREE.InstancedMesh[] = []
  private readonly quays: THREE.InstancedMesh
  private readonly geoms: THREE.BufferGeometry[] = []
  private readonly mats: THREE.Material[] = []
  private readonly towns = new Map<string, TownBuild>()
  private readonly lastOrigin = new THREE.Vector3(Number.NaN, 0, Number.NaN)
  private lastS = Number.NaN
  private stats: WaterTownStats = { towns: 0, houses: 0, quays: 0, nearestHouseM: Infinity }

  constructor(surface: WaterTownSurface, spline: WaterTownSpline, uDaylight: Node) {
    this.surface = surface
    this.spline = spline
    this.group.name = 'JiangnanWaterTowns'
    const uNight = float(1).sub(smoothstep(0.22, 0.62, uDaylight))
    const roofMat = makeRoofMaterial()
    this.mats.push(roofMat)
    for (let v = 0; v < STYLES.length; v++) {
      const g = buildHouseGeometry(v as HouseVariant)
      const wallMat = makeWallMaterial(STYLES[v], uNight)
      this.geoms.push(g.walls, g.roof)
      this.mats.push(wallMat)
      const walls = new THREE.InstancedMesh(g.walls, wallMat, MAX_HOUSES_PER_VARIANT)
      const roof = new THREE.InstancedMesh(g.roof, roofMat, MAX_HOUSES_PER_VARIANT)
      for (const m of [walls, roof]) {
        m.name = `WaterTown_${v}_${m === walls ? 'walls' : 'roof'}`
        m.count = 0
        m.frustumCulled = false
        m.castShadow = true
        m.receiveShadow = true
        this.group.add(m)
      }
      this.houseWalls.push(walls)
      this.houseRoofs.push(roof)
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
    for (const m of [...this.houseWalls, ...this.houseRoofs, this.quays]) m.dispose()
    this.group.removeFromParent()
    this.towns.clear()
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
      const fx = p.right.x * slot.facing
      const fz = p.right.z * slot.facing
      let lo = Infinity
      let hi = -Infinity
      for (const [lx, lz] of [[0, 0], [-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]) {
        const h = this.surface.sampleTerrainHeight(p.x + lz * fx + lx * fz, p.z + lz * fz - lx * fx)
        lo = Math.min(lo, h)
        hi = Math.max(hi, h)
      }
      if (lo < 0.9 || hi > 5 || hi - lo > SINK_M) continue
      houses.push({ variant: slot.variant, s: slot.s, lat: slot.lat, facing: slot.facing, y: hi - 0.05 })
    }
    const quays: PlacedQuay[] = []
    if (houses.length > 0) {
      const bankY = houses.reduce((a, h) => a + h.y, 0) / houses.length - 0.15
      for (const q of townQuays(t)) {
        if (Math.abs(q.lat) < MIN_TRACK_CLEARANCE_M - 8) continue
        quays.push({ s: q.s, lat: q.lat, dir: q.dir, y: bankY, len: q.halfLengthM * 2 })
      }
    }
    return { houses, quays }
  }

  private rebuild(trainS: number): void {
    const near = townsNearS(trainS, VIEW_RADIUS_M).filter((t) => townIsActive(t))
    const keep = new Set(near.map((t) => t.key))
    for (const k of [...this.towns.keys()]) if (!keep.has(k)) this.towns.delete(k)
    for (const t of near) if (!this.towns.has(t.key)) this.towns.set(t.key, this.buildTown(t))

    const origin = this.spline.originOffset
    const train = this.spline.sampleLocal(trainS).pos
    const counts = [0, 0, 0]
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const pos = new THREE.Vector3()
    const scl = new THREE.Vector3()
    const up = new THREE.Vector3(0, 1, 0)
    let houses = 0
    let quayCount = 0
    let nearest = Infinity
    for (const town of this.towns.values()) {
      for (const h of town.houses) {
        const i = counts[h.variant]
        if (i >= MAX_HOUSES_PER_VARIANT) continue
        const p = this.worldAt(h.s, h.lat)
        q.setFromAxisAngle(up, Math.atan2(p.right.x * h.facing, p.right.z * h.facing))
        pos.set(p.x - origin.x, h.y, p.z - origin.z)
        m.compose(pos, q, scl.set(1, 1, 1))
        this.houseWalls[h.variant].setMatrixAt(i, m)
        this.houseRoofs[h.variant].setMatrixAt(i, m)
        counts[h.variant] = i + 1
        houses++
        nearest = Math.min(nearest, Math.hypot(pos.x - train.x, pos.z - train.z))
      }
      for (const qd of town.quays) {
        if (quayCount >= MAX_QUAYS) break
        const p = this.worldAt(qd.s, qd.lat)
        const dir = qd.dir === 'along' ? p.tangent : p.right
        q.setFromAxisAngle(up, Math.atan2(dir.x, dir.z))
        m.compose(pos.set(p.x - origin.x, -1, p.z - origin.z), q, scl.set(1, qd.y + 1, qd.len))
        this.quays.setMatrixAt(quayCount++, m)
      }
    }
    for (let v = 0; v < 3; v++) {
      this.houseWalls[v].count = counts[v]
      this.houseRoofs[v].count = counts[v]
      this.houseWalls[v].instanceMatrix.needsUpdate = true
      this.houseRoofs[v].instanceMatrix.needsUpdate = true
    }
    this.quays.count = quayCount
    this.quays.instanceMatrix.needsUpdate = true
    this.stats = {
      towns: [...this.towns.values()].filter((t) => t.houses.length > 0).length,
      houses,
      quays: quayCount,
      nearestHouseM: Math.round(nearest)
    }
  }
}
