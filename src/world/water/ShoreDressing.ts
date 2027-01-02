import * as THREE from 'three/webgpu'
import { attribute, color, float, mix, normalWorld, positionGeometry, positionLocal, positionWorld, sin, smoothstep, texture, uv, vec3 } from 'three/tsl'
import { getActiveSharedTextureCache } from '../../core/Assets'
import { withAssetVersion } from '../../core/assetVersion'
import { loadKtx2Texture } from '../../core/ktx2Loader'
import { tslTriplanarFbm } from '../../core/tslNoise'
import { worldXZ } from '../../core/worldAnchor'
import { legLineAt, legWaterY } from '../legScape'
import { aboveTreeLine, getLegAtDistance } from '../GlobalRailNetwork'
import { davisTundra } from '../polar/davisRoute'
import { crossingAt, crossingsOf, crossingSkew } from '../crossings'
import { riverSpot } from '../rivers'
import type { SplineSample } from '../WorldSpline'
import { SEASON_UNIFORMS } from '../SeasonUniforms'
import { stationKitBanks } from '../stations/stationKits'
import { roadBlocksGreenery } from '../roadClearance'
import { shoreAt } from './ShoreMap'
import { WATER_ENV, measuredLineWaterKind } from './waterMaterial'

interface ShoreLine { sampleCorridor(s: number): SplineSample }
interface ShoreLand {
  sampleRing0TriangleHeight(s: number, lateralM: number, memo?: Map<number, number>): { y: number }
  riverY(river: NonNullable<ReturnType<typeof riverSpot>>['river'], at: number, baseS: number): number
}

const PIECE_M = 30
const AHEAD_M = 660
const BEHIND_M = 240
const ROW_M = 3
const NEAR_LAT_M = 13
const FAR_LAT_M = 150
const STEP_M = 5
const MAX_STONES = 3_600
/** One piece takes 2 to 3 ms. */
const FRAMES_PER_PIECE = 4

/** Where stones lie, their radius, and how many for each row of 3 m. */
const KINDS = {
  river: { each: 3.4, minM: 0.12, maxM: 0.62, spreadM: 2.2, tone: 0x8f918c },
  lake: { each: 3, minM: 0.1, maxM: 0.42, spreadM: 1.7, tone: 0x85878a },
  brook: { each: 0.7, minM: 0.1, maxM: 0.4, spreadM: 1.4, tone: 0x777468 },
  /** Rounded granite of the New England coast, in groups. */
  sea: { each: 1.1, minM: 0.2, maxM: 1.1, spreadM: 3.4, tone: 0x9a8f84 }
} as const

/** Plants at the edge: reeds stand in the shallow water in beds, bushes on the land behind them. */
const REEDS = 0, BUSHES = 1
const MAX_PLANTS = [1400, 1000]
const REED_BED_M = 26
const REED_BED_SHARE = 0.62
const COASTAL_REED_BED_SHARE = 0.42
const PLANT_REACH_M = 280
const PLANT_MOVE_M = 60

const REED_TINTS = [0x9aa462, 0xb2ad6a, 0x7c8f4c, 0xc0b072, 0x899a58]
const BUSH_TINTS = [0x6f8d4e, 0x5c7c42, 0x829954, 0x526e3c, 0x7a8a4c]

const roll = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v) }

function stoneMaterial(): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), shore = shoreAt(positionWorld.xz, 1)
  const grain = tslTriplanarFbm(positionWorld, normalWorld, 1.9), wide = tslTriplanarFbm(positionWorld, normalWorld, 0.5)
  const wet = smoothstep(0.16, 0.02, positionWorld.y.sub(shore.level)).mul(smoothstep(0.02, 0.2, shore.cover))
  mat.name = 'ShoreStones'
  mat.colorNode = vec3(grain.mul(0.55).add(wide.mul(0.4)).add(0.42)).mul(mix(float(1), float(0.42), wet))
  mat.roughnessNode = mix(float(0.92), float(0.28), wet)
  return mat
}

const REED_BLADES = 40
const REED_HEADS = 7
const REED_HIGH_M = 1.85

/** A clump of reeds: tall narrow blades that lean out, and a few brown heads (shade 1). */
function reedGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], normal: number[] = [], shade: number[] = [], idx: number[] = []
  for (let i = 0; i < REED_BLADES + REED_HEADS; i++) {
    const head = i >= REED_BLADES, a = i * 2.399963, r = 0.08 + 0.5 * Math.sqrt(roll(i, 1.1)), high = REED_HIGH_M * (head ? 1 : 0.55 + 0.45 * roll(i, 2.7)), lean = head ? 0.06 : 0.12 + 0.4 * roll(i, 3.9) ** 2
    const dx = Math.cos(a), dz = Math.sin(a), turn = a + roll(i, 8.3) * 3, wx = Math.cos(turn), wz = Math.sin(turn), first = pos.length / 3
    for (const [t, w, dark] of head ? [[0, 0.007, 0], [0.82, 0.007, 0], [0.83, 0.024, 1], [0.97, 0.024, 1], [1, 0.004, 1]] : [[0, 0.016, 0], [0.4, 0.02, 0], [0.75, 0.014, 0], [1, 0.002, 0]]) {
      const out = r + lean * t * t * high, y = high * t * (1 - 0.12 * lean * t)
      for (const q of [-1, 1]) {
        pos.push(dx * out + wx * w * q, y, dz * out + wz * w * q)
        normal.push(dx * 0.4, 0.9, dz * 0.4)
        shade.push(dark)
      }
    }
    for (let k = first; k + 3 < pos.length / 3; k += 2) idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1))
  g.setIndex(idx)
  return g
}

/** Twigs of about eighteen leaves on one card (the birch map of the forest). */
const TWIGS = 260
const TWIG_M = 0.17
const BUSH_WIDE_M = 0.55, BUSH_HIGH_M = 0.85

/** A round bush, about one metre high: twigs all over a dome, darker inside and near the ground. */
function bushGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], normal: number[] = [], shade: number[] = [], uv: number[] = [], idx: number[] = []
  const out = new THREE.Vector3(), side = new THREE.Vector3(), tip = new THREE.Vector3()
  for (let i = 0; i < TWIGS; i++) {
    const up = roll(i, 1.7), a = i * 2.399963, r = Math.sqrt(1 - up * up), deep = 0.62 + 0.38 * roll(i, 4.1), lobe = 1 + 0.22 * Math.sin(a * 3 + 1) * r
    out.set(Math.cos(a) * r, up, Math.sin(a) * r)
    side.set(roll(i, 2.3) - 0.5, roll(i, 5.9) - 0.5, roll(i, 7.7) - 0.5).cross(out).normalize()
    tip.crossVectors(out, side).addScaledVector(out, 0.5 * roll(i, 9.1)).normalize()
    const c = [out.x * BUSH_WIDE_M * deep * lobe, 0.05 + out.y * BUSH_HIGH_M * deep, out.z * BUSH_WIDE_M * deep * lobe], long = TWIG_M * (0.8 + 0.5 * roll(i, 3.3)), n = pos.length / 3
    for (const [u, w] of [[-0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0.5, -0.5]]) {
      pos.push(c[0] + (tip.x * u + side.x * w) * long, Math.max(0, c[1] + (tip.y * u + side.y * w) * long), c[2] + (tip.z * u + side.z * w) * long)
      uv.push(w + 0.5, u + 0.5)
      normal.push(out.x + side.x * 0.5, out.y * 0.8 + 0.35 + side.y * 0.5, out.z + side.z * 0.5)
      shade.push((0.48 + 0.52 * up) * (0.58 + 0.42 * deep) * (0.72 + 0.48 * roll(i, 6.1)))
    }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1))
  g.setIndex(idx)
  return g
}

function plantMaterial(reeds: boolean): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.88, metalness: 0 })
  const up = positionGeometry.y.div(reeds ? REED_HIGH_M : 0.9).clamp(0, 1), p = worldXZ()
  const sway = sin(WATER_ENV.uClock.mul(1.65).add(p.x.mul(0.22)).add(p.y.mul(0.18))).mul(up).mul(up)
  mat.name = reeds ? 'ShoreReeds' : 'ShoreBushes'
  mat.positionNode = positionLocal.add(vec3(sway.mul(0.1), 0, sway.mul(0.05)))
  const shade = attribute('shade', 'float')
  // Instance colors (REED_TINTS / BUSH_TINTS) multiply colorNode in Three.js, so keep these bases
  // luminance-preserving AO gradients instead of double-multiplying dark hues into coal black.
  const green = reeds
    ? mix(mix(color('#6f7a5a'), color('#d6dfb8'), up), color('#8a684a'), shade)
    : mix(color('#58684d'), color('#e4efd2'), shade.clamp(0.18, 1))
  let leaf: any = float(1)
  if (!reeds) {
    const twigUrl = withAssetVersion('/textures/foliage/foliage_birch_albedo.ktx2')
    const cache = getActiveSharedTextureCache()
    const resident = cache?.peek(twigUrl) ?? null
    const twigTex = resident ?? new THREE.Texture()
    const twig = texture(twigTex, uv())
    if (!resident && typeof window !== 'undefined') {
      const load = cache ? cache.getOrLoad(twigUrl) : loadKtx2Texture(twigUrl)
      load
        .then((loaded) => {
          loaded.colorSpace = THREE.SRGBColorSpace
          loaded.needsUpdate = true
          twig.value = loaded
          mat.needsUpdate = true
        })
        .catch(() => {})
    }
    mat.opacityNode = twig.a
    mat.alphaTest = 0.35
    // `foliage_birch_albedo.ktx2` is sRGB-decoded into linear space (~0.15-0.38 green).
    leaf = smoothstep(0.08, 0.42, twig.g).mul(0.36).add(0.76)
  }
  mat.colorNode = leaf.mul(mix(green, mix(color('#8f7a5a'), color('#c7b184'), up), SEASON_UNIFORMS.uDormant.mul(0.8)))
  return mat
}

/** Stones, reeds and bushes along the edge of every river, lake and sea beside a measured line, and on the natural banks of a station. */
export class ShoreDressing {
  readonly group = new THREE.Group()
  private readonly meshes: THREE.InstancedMesh[]
  private readonly pieces = new Map<number, { frame: string; stones: Float32Array; plants: number[] }>()
  private readonly sizes: number[]
  private readonly origin = new THREE.Vector3()
  private dirty = false
  private frames = 0
  private readonly material = stoneMaterial()
  private readonly plants: THREE.InstancedMesh[] = []
  private readonly plantedAt = new THREE.Vector3(Number.NaN, 0, 0)
  private lastFrame = ''
  private trainS = 0

  constructor(private readonly line: ShoreLine, private readonly land: ShoreLand, geometries: readonly THREE.BufferGeometry[]) {
    this.group.name = 'ShoreDressing'
    this.sizes = geometries.map((g) => { g.computeBoundingSphere(); return 1 / g.boundingSphere!.radius })
    this.meshes = geometries.map((g, i) => {
      const mesh = new THREE.InstancedMesh(g, this.material, MAX_STONES / geometries.length)
      mesh.name = `ShoreStones${i}`
      mesh.count = 0
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      mesh.setColorAt(0, new THREE.Color(1, 1, 1))
      this.group.add(mesh)
      return mesh
    })
    for (const [kind, g] of [reedGeometry(), bushGeometry()].entries()) {
      const mesh = new THREE.InstancedMesh(g, plantMaterial(kind === REEDS), MAX_PLANTS[kind])
      mesh.name = kind === REEDS ? 'ShoreReeds' : 'ShoreBushes'
      mesh.count = 0
      mesh.visible = false
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      mesh.setColorAt(0, new THREE.Color(1, 1, 1))
      this.plants.push(mesh)
      this.group.add(mesh)
    }
  }

  /** `frame` changes when the drawn line moves in the world, `origin` is the offset of the scene. */
  update(trainS: number, frame: string, origin: THREE.Vector3): void {
    this.trainS = trainS
    if (frame !== this.lastFrame) {
      this.lastFrame = frame
      this.pieces.clear()
      this.clearInstances()
      this.origin.copy(origin)
      this.dirty = true
    }
    const here = Math.floor(trainS / PIECE_M), from = here - BEHIND_M / PIECE_M, to = here + AHEAD_M / PIECE_M
    let evicted = false
    for (const k of this.pieces.keys()) if (k < from || k > to) { this.pieces.delete(k); this.dirty = true; evicted = true }
    let built = ++this.frames % FRAMES_PER_PIECE, waiting = false
    for (let d = 0; d <= to - here; d++) for (const k of d > 0 && here - d >= from ? [here + d, here - d] : [here + d]) {
      if (this.pieces.get(k)?.frame === frame) continue
      if (built > 0) { waiting = true; break }
      this.pieces.set(k, { frame, ...this.build(k) })
      this.dirty = true
      built++
    }
    if (evicted && waiting) this.clearInstances()
    const at = this.line.sampleCorridor(trainS).worldPos
    if (this.dirty && !waiting) this.fill(origin)
    else if (evicted || !(this.plantedAt.distanceTo(at) < PLANT_MOVE_M)) this.plant(at)
    this.group.position.copy(this.origin).sub(origin)
  }

  private clearInstances(): void {
    for (const mesh of this.meshes) {
      mesh.count = 0
      mesh.visible = false
      mesh.instanceMatrix.needsUpdate = true
    }
    for (const mesh of this.plants) {
      mesh.count = 0
      mesh.visible = false
      mesh.instanceMatrix.needsUpdate = true
    }
    this.plantedAt.x = Number.NaN
  }

  dispose(): void {
    for (const m of this.meshes) m.dispose()
    this.material.dispose()
    for (const m of this.plants) { (m.material as THREE.Material).dispose(); m.geometry.dispose(); m.dispose() }
    this.group.removeFromParent()
  }

  private build(piece: number): { stones: Float32Array; plants: number[] } {
    const out: number[] = [], plants: number[] = [], memo = new Map<number, number>()
    const s0 = piece * PIECE_M, leg = legLineAt(s0, 1)
    if (!leg) return { stones: new Float32Array(), plants }
    const { line, past } = leg
    // Boulevard Champlain and the road beside the Elkhart share river
    // banks with the railway. Keep the whole clump off the carriageways.
    const roadside = line.id === 'saint-georges-qc-quebec-city' || line.id === 'south-bend-toledo'
    const roads = roadside ? crossingsOf(line.crossings).filter(c =>
      (c.kind === 'under' || c.kind === 'level') && c.to >= past - 10 && c.from <= past + PIECE_M + 10
    ) : []
    for (let s = s0; s < s0 + PIECE_M; s += ROW_M) {
      const lake = legWaterY(s)
      if (lake === -Infinity && !line.rivers) break
      for (const side of [-1, 1]) {
        let before: number | null = null
        for (let lat = NEAR_LAT_M; lat <= FAR_LAT_M; lat += STEP_M) {
          const river = riverSpot(s, lat * side), waterY = river && river.out < 8 ? this.land.riverY(river.river, river.i + river.t, river.baseS) : lake
          const over = waterY === -Infinity ? null : this.land.sampleRing0TriangleHeight(s, lat * side, memo).y - waterY
          if (over !== null && before !== null && over * before < 0) {
            const at = lat - STEP_M * (Math.abs(over) / (Math.abs(over) + Math.abs(before)))
            if (river && roads.some(c => Math.abs(crossingAt(c, at * side).past - (past + s - s0)) <= (c.halfM + 6) * crossingSkew(c))) {
              before = over
              continue
            }
            const kind = river && river.out < 8 ? (river.river.alpine ? 'river' : 'brook') : measuredLineWaterKind(line) === 'lake' ? 'lake' : measuredLineWaterKind(line) === 'river' ? 'river' : 'sea'
            this.scatter(out, s, at * side, kind, memo)
            if (kind === 'brook' || kind === 'lake' || kind === 'sea' || kind === 'river') {
              const p = this.line.sampleCorridor(s), land = before > 0 ? -side : side
              const arctic = aboveTreeLine(getLegAtDistance(s)) || davisTundra(s) > 0.35
              if (!arctic && p.viaductFactor <= 0.22) {
                const coastal = kind === 'sea' || kind === 'river'
                grow(plants, p.worldPos.x + p.flatRight.x * at * side, waterY, p.worldPos.z + p.flatRight.z * at * side, p.flatRight.x * land, p.flatRight.z * land, (dl) => this.land.sampleRing0TriangleHeight(s, at * side + dl * land, memo).y, coastal)
              }
            }
          }
          before = over
        }
      }
    }
    return { stones: Float32Array.from(out), plants }
  }

  private scatter(out: number[], s: number, lat: number, kind: keyof typeof KINDS, memo: Map<number, number>): void {
    const k = KINDS[kind], group = 0.25 + 1.5 * roll(Math.floor(s / 21), Math.sign(lat) * 3.1), n = Math.floor(k.each * group + roll(s, lat))
    for (let i = 0; i < n; i++) {
      const a = roll(s + i * 7.3, lat), b = roll(lat + i * 3.7, s), c = roll(s * 0.7 + i, lat * 1.3)
      const size = k.minM + (k.maxM - k.minM) * a ** 3, ds = (b - 0.5) * ROW_M * 1.6, dl = (c + roll(c, i) - 1) * k.spreadM
      if (Math.abs(lat + dl) < NEAR_LAT_M - 1) continue
      const p = this.line.sampleCorridor(s + ds), y = this.land.sampleRing0TriangleHeight(s + ds, lat + dl, memo).y
      out.push(p.worldPos.x + p.flatRight.x * (lat + dl), y + size * 0.12, p.worldPos.z + p.flatRight.z * (lat + dl), size, a * 40 + b * 7, 0.45 + 0.35 * c, k.tone, roll(i, s))
    }
  }

  private fill(origin: THREE.Vector3): void {
    this.dirty = false
    this.plantedAt.x = Number.NaN
    this.origin.copy(origin)
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), v = new THREE.Vector3(), tone = new THREE.Color(), counts = this.meshes.map(() => 0)
    for (const { stones } of this.pieces.values()) for (let i = 0; i < stones.length; i += 8) {
      const which = stones[i + 7] < 0.5 ? 0 : this.meshes.length - 1, mesh = this.meshes[which], n = counts[which], size = stones[i + 3] * this.sizes[which]
      if (n >= mesh.instanceMatrix.count) continue
      e.set((stones[i + 7] - 0.5) * 0.7, stones[i + 4], (stones[i + 5] - 0.6) * 0.8)
      m.compose(p.set(stones[i] - origin.x, stones[i + 1] - origin.y, stones[i + 2] - origin.z), q.setFromEuler(e), v.set(size, size * stones[i + 5] * 1.2, size * (0.75 + stones[i + 5] * 0.4)))
      mesh.setMatrixAt(n, m)
      mesh.setColorAt(n, tone.setHex(stones[i + 6]).multiplyScalar(0.72 + stones[i + 7] * 0.5))
      counts[which]++
    }
    this.meshes.forEach((mesh, i) => {
      mesh.count = counts[i]
      mesh.visible = counts[i] > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    })
  }

  private plant(at: THREE.Vector3): void {
    this.plantedAt.copy(at)
    const near = PLANT_REACH_M + PLANT_MOVE_M, counts = this.plants.map(() => 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), v = new THREE.Vector3(), tint = new THREE.Color()
    const railPts: number[] = []
    for (let s = this.trainS - near; s <= this.trainS + near; s += 10) {
      const rp = this.line.sampleCorridor(s).worldPos
      railPts.push(rp.x, rp.z)
    }
    const nearRail = (x: number, z: number): boolean => {
      for (let i = 0; i < railPts.length; i += 2) {
        if (Math.hypot(x - railPts[i], z - railPts[i + 1]) < 9.5) return true
      }
      return false
    }
    const put = (rows: readonly number[]) => {
      for (let i = 0; i < rows.length; i += 6) {
        const kind = rows[i + 5], mesh = this.plants[kind]
        if (counts[kind] >= mesh.instanceMatrix.count || Math.hypot(rows[i] - at.x, rows[i + 2] - at.z) > near) continue
        if (nearRail(rows[i], rows[i + 2])) continue
        const size = rows[i + 3]
        const idx = counts[kind]++
        mesh.setMatrixAt(idx, m.compose(p.set(rows[i] - this.origin.x, rows[i + 1] - this.origin.y, rows[i + 2] - this.origin.z), q.setFromAxisAngle(up, rows[i + 4]), v.set(size, size, size)))
        const pal = kind === REEDS ? REED_TINTS : BUSH_TINTS
        const h = roll(rows[i] * 0.37, rows[i + 2] * 0.53)
        mesh.setColorAt(idx, tint.setHex(pal[Math.floor(h * pal.length) % pal.length]).multiplyScalar(0.84 + roll(rows[i + 2], rows[i]) * 0.30))
      }
    }
    for (const { plants } of this.pieces.values()) put(plants)
    const arcticHere = aboveTreeLine(getLegAtDistance(this.trainS)) || davisTundra(this.trainS) > 0.35
    if (!arcticHere) {
      const beds: number[] = []
      for (const [x, y, z, ox, oz] of stationKitBanks()) if (Math.hypot(x - at.x, z - at.z) < near) grow(beds, x, y, z, ox, oz, (d) => y + Math.max(-0.4, Math.min(1.1, d * 0.28)), false)
      put(beds)
    }
    this.plants.forEach((mesh, i) => {
      mesh.count = counts[i]
      mesh.visible = counts[i] > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    })
  }
}

/** One stand of plants at a point of the water line: rows of x, y, z, size, turn, kind. `ground` is the height so far toward the land. */
function grow(out: number[], x: number, waterY: number, z: number, ox: number, oz: number, ground: (landM: number) => number, coastal = false): void {
  const bed = roll(Math.floor(x / REED_BED_M), Math.floor(z / REED_BED_M)), a = roll(x, z), b = roll(z, x)
  const share = coastal ? COASTAL_REED_BED_SHARE : REED_BED_SHARE
  if (bed < share) {
    const clumps = coastal ? (a > 0.5 ? 2 : 1) : (a > 0.42 ? 3 : 2)
    for (let i = 0; i < clumps; i++) {
      const d = -0.8 + 1.65 * roll(x + i * 5.3, z), side = (roll(z + i * 3.1, x) - 0.5) * 4.2
      const gy = ground(d)
      if (gy - waterY > 2.2) continue
      out.push(x + ox * d - oz * side, Math.max(waterY - 0.35, gy - 0.04), z + oz * d + ox * side, 0.78 + 0.58 * roll(a + i * 1.7, b), b * 40 + i * 2.1, REEDS)
    }
  }
  const bushThresh = coastal ? 0.58 : 0.38
  if (a > bushThresh) {
    const count = !coastal && b > 0.62 ? 2 : 1
    for (let j = 0; j < count; j++) {
      const d = 2.1 + 2.8 * roll(b + j * 3.7, a)
      const side = (roll(x + j * 7.1, z) - 0.5) * 3.2
      const gy = ground(d)
      if (gy < waterY + 0.08 || gy - waterY > 3.6) continue
      const bx = x + ox * d - oz * side, bz = z + oz * d + ox * side
      if (roadBlocksGreenery(bx, bz, gy)) continue
      out.push(bx, gy - 0.08, bz, 1.35 + 1.75 * roll(b, a + j * 2.3), a * 40 + j * 1.9, BUSHES)
    }
  }
}
