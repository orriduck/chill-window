import * as THREE from 'three/webgpu'
import { float, mix, normalLocal, smoothstep, color } from 'three/tsl'
import { clonePbrSetWithRepeat, getLoadedPbrLibrary } from '../core/pbrLibrary'
import {
  BALLAST_SHOULDER_IN_M, BALLAST_SHOULDER_OUT_M, BALLAST_SHOULDER_RISE_M, BALLAST_TROUGH_HALF_M, SLEEPER_3D_FADE_END_M, SLEEPER_HALF_LENGTH_M, SLEEPER_PITCH_M,
  createSleeperMaterial, createTrackBedMaterial, sharedSleeperGeometry, sleeperAlongM
} from './trackBedPattern'
import { CONCRETE_SLEEPER_TINT, TIMBER_SLEEPER_TINT, type SleeperKind } from './trackside/sleepers'

/**
 * The one shape of every track beside the running lines: station yards, station kits, the stops to Portland and
 * Boston South. Heights are metres from the rail top. Nothing else may draw its own sleepers, ballast or rails
 * (`trackShape.test.ts`).
 */
export const GAUGE_HALF_M = 0.7175
export const TRACK_BED_Y = -0.2
export const TRACK_SLEEPER_TOP_Y = -0.11
/** Half width of the ballast at its foot. */
export const TRACK_FOOT_HALF_M = 2.6
const FOOT_Y = -0.55
const RAIL_HEAD_HALF_M = 0.036
const RAIL_HEIGHT_M = 0.16
const RAIL_FOOT_HALF_M = 0.075
const RAIL_FOOT_Y = TRACK_SLEEPER_TOP_Y + 0.025
const SLEEPER_BOX_H_M = 0.12

type V3 = [number, number, number]
type Four<T> = [T, T, T, T]

/** A point of a track: `y` is the rail top, (px, pz) the unit direction to positive `across`, `toeY` the foot of the ballast, `cant` the rise per metre across. */
export interface TrackNode { x: number; y: number; z: number; px: number; pz: number; along: number; toeY: number; cant?: number }
/** A rail-top point of a path, with its cant. */
export type TrackPathPoint = readonly [x: number, y: number, z: number, cant?: number]
export type TrackPart = 'bed' | 'shoulder' | 'railHead' | 'railFoot' | 'railSide'
/** Takes a face with a normal per corner; `uv` is [across, along] in metres. */
export interface TrackSink { quad(part: TrackPart, corners: Four<V3>, normals: Four<V3>, uv: Four<[number, number]>): void }

const SECTION: readonly (readonly [across: number, y: number | null])[] = [
  [BALLAST_TROUGH_HALF_M, TRACK_BED_Y],
  [BALLAST_SHOULDER_IN_M, TRACK_BED_Y + BALLAST_SHOULDER_RISE_M],
  [BALLAST_SHOULDER_OUT_M, TRACK_BED_Y + BALLAST_SHOULDER_RISE_M],
  [TRACK_FOOT_HALF_M, null]
]

function band(sink: TrackSink, part: TrackPart, p: TrackNode, q: TrackNode, a0: number, y0: number | null, a1: number, y1: number | null): void {
  const at = (n: TrackNode, a: number, y: number | null): V3 => [n.x + n.px * a, y === null ? n.toeY : n.y + y + a * (n.cant ?? 0), n.z + n.pz * a]
  const p0 = at(p, a0, y0), p1 = at(p, a1, y1), q1 = at(q, a1, y1), q0 = at(q, a0, y0)
  const up = (n: TrackNode, lo: V3, hi: V3): V3 => {
    const slope = (hi[1] - lo[1]) / (a1 - a0), l = Math.hypot(slope, 1)
    return [(-n.px * slope) / l, 1 / l, (-n.pz * slope) / l]
  }
  const np = up(p, p0, p1), nq = up(q, q0, q1)
  sink.quad(part, [p0, p1, q1, q0], [np, np, nq, nq], [[a0, p.along], [a1, p.along], [a1, q.along], [a0, q.along]])
}

/** Ballast with its trough, raised shoulders and slopes between two points. */
export function emitTrackBed(p: TrackNode, q: TrackNode, sink: TrackSink): void {
  band(sink, 'bed', p, q, -BALLAST_TROUGH_HALF_M, TRACK_BED_Y, BALLAST_TROUGH_HALF_M, TRACK_BED_Y)
  for (let k = 1; k < SECTION.length; k++) {
    const [a0, y0] = SECTION[k - 1], [a1, y1] = SECTION[k]
    band(sink, 'shoulder', p, q, a0, y0, a1, y1)
    band(sink, 'shoulder', p, q, -a1, y1, -a0, y0)
  }
}

/** Both rails between two points: head, web and foot. */
export function emitTrackRails(p: TrackNode, q: TrackNode, sink: TrackSink): void {
  for (const c of [-GAUGE_HALF_M, GAUGE_HALF_M]) {
    band(sink, 'railHead', p, q, c - RAIL_HEAD_HALF_M, 0, c + RAIL_HEAD_HALF_M, 0)
    band(sink, 'railFoot', p, q, c - RAIL_FOOT_HALF_M, RAIL_FOOT_Y, c + RAIL_FOOT_HALF_M, RAIL_FOOT_Y)
    for (const s of [-1, 1]) {
      const at = (n: TrackNode, y: number): V3 => [n.x + n.px * (c + s * RAIL_HEAD_HALF_M), n.y + y + (c + s * RAIL_HEAD_HALF_M) * (n.cant ?? 0), n.z + n.pz * (c + s * RAIL_HEAD_HALF_M)]
      const np: V3 = [p.px * s, 0, p.pz * s], nq: V3 = [q.px * s, 0, q.pz * s]
      sink.quad('railSide', [at(p, -RAIL_HEIGHT_M), at(p, 0), at(q, 0), at(q, -RAIL_HEIGHT_M)], [np, np, nq, nq], [[c, p.along], [c, p.along], [c, q.along], [c, q.along]])
    }
  }
}

/** Points of a path with their directions and lengths. `path` holds rail-top points. */
export function trackNodes(path: readonly TrackPathPoint[]): TrackNode[] {
  let along = 0
  return path.map(([x, y, z, cant = 0], i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1
    if (i > 0) along += Math.hypot(x - a[0], z - a[2])
    return { x, y, z, px: (b[2] - a[2]) / l, pz: -(b[0] - a[0]) / l, along, toeY: y + FOOT_Y, cant }
  })
}

/** Order of the three corners that turns their front to `n`. */
export function facesNormal(a: V3, b: V3, c: V3, n: V3): boolean {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
  return (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] >= 0
}

const POSE = 8
/** Sleepers as poses: x, top y, z, sin and cos of the heading, length and height as a share of the shared box, cant. */
export class SleeperPoses {
  readonly data: number[] = []
  get count(): number { return this.data.length / POSE }

  /** (px, pz) points along the sleeper. */
  add(x: number, topY: number, z: number, px: number, pz: number, halfLengthM = SLEEPER_HALF_LENGTH_M, heightM = SLEEPER_BOX_H_M, cant = 0): void {
    this.data.push(x, topY, z, -pz, px, halfLengthM / SLEEPER_HALF_LENGTH_M, heightM / SLEEPER_BOX_H_M, cant)
  }

  /** The sleepers of one span; they stand at the same places as the bed pattern below them. */
  addSpan(p: TrackNode, q: TrackNode): void {
    const len = q.along - p.along
    if (len <= 1e-3) return
    for (let k = Math.ceil(p.along / SLEEPER_PITCH_M - 1e-6); sleeperAlongM(k) < q.along - 1e-6; k++) {
      const t = (sleeperAlongM(k) - p.along) / len, px = (q.z - p.z) / len, pz = -(q.x - p.x) / len
      this.add(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t + TRACK_SLEEPER_TOP_Y, p.z + (q.z - p.z) * t, px, pz, undefined, undefined, p.cant)
    }
  }
}

/** Camera movement (m) before the sleepers in view are packed again. */
export const SLEEPER_REPACK_STEP_M = 4
const CELL_M = 24
const CELL_REACH_M = 2

/**
 * One draw call for any number of sleepers: the cells in view and within `rangeM` of the camera are packed into the
 * instance buffer. The material fades sleepers out onto the bed pattern at `SLEEPER_3D_FADE_END_M`.
 */
export function createSleeperField(name: string, poses: SleeperPoses, material: THREE.Material, rangeM = SLEEPER_3D_FADE_END_M + SLEEPER_REPACK_STEP_M): THREE.InstancedMesh {
  const total = poses.count, src = new Float32Array(total * POSE)
  const cells = new Map<string, number[]>()
  for (let k = 0; k < total; k++) {
    const key = `${Math.floor(poses.data[k * POSE] / CELL_M)},${Math.floor(poses.data[k * POSE + 2] / CELL_M)}`
    const list = cells.get(key)
    if (list) list.push(k)
    else cells.set(key, [k])
  }
  const grid: { from: number; to: number; box: THREE.Box3 }[] = []
  let at = 0
  for (const list of cells.values()) {
    const from = at, box = new THREE.Box3(), v = new THREE.Vector3()
    for (const k of list) {
      for (let e = 0; e < POSE; e++) src[at * POSE + e] = poses.data[k * POSE + e]
      box.expandByPoint(v.set(src[at * POSE], src[at * POSE + 1], src[at * POSE + 2]))
      at++
    }
    grid.push({ from, to: at, box: box.expandByScalar(CELL_REACH_M) })
  }
  let capacity = total
  if (Number.isFinite(rangeM)) {
    capacity = 0
    const reach = Math.ceil(rangeM / CELL_M) + 1
    for (const key of cells.keys()) {
      const [i, j] = key.split(',').map(Number)
      let n = 0
      for (let di = -reach; di <= reach; di++) for (let dj = -reach; dj <= reach; dj++) {
        if (Math.hypot(di, dj) <= reach + 1) n += cells.get(`${i + di},${j + dj}`)?.length ?? 0
      }
      capacity = Math.max(capacity, n)
    }
  }
  const mesh = new THREE.InstancedMesh(sharedSleeperGeometry(), material, Math.max(1, capacity))
  const dst = mesh.instanceMatrix.array as Float32Array
  mesh.name = name
  mesh.receiveShadow = true
  mesh.userData.totalSleepers = total
  const write = (from: number, slot: number) => {
    const o = from * POSE, d = slot * 16, s = src[o + 3], c = src[o + 4], len = src[o + 5], h = src[o + 6]
    dst[d] = c * len; dst[d + 1] = src[o + 7] * len; dst[d + 2] = -s * len; dst[d + 3] = 0
    dst[d + 4] = 0; dst[d + 5] = h; dst[d + 6] = 0; dst[d + 7] = 0
    dst[d + 8] = s; dst[d + 9] = 0; dst[d + 10] = c; dst[d + 11] = 0
    dst[d + 12] = src[o]; dst[d + 13] = src[o + 1] - (h * SLEEPER_BOX_H_M) / 2; dst[d + 14] = src[o + 2]; dst[d + 15] = 1
  }
  for (let k = 0; k < Math.min(total, capacity); k++) write(k, k)
  mesh.count = Math.min(total, capacity)
  const bounds = new THREE.Box3()
  for (const g of grid) bounds.union(g.box)
  mesh.boundingBox = bounds
  mesh.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere())

  const inv = new THREE.Matrix4(), project = new THREE.Matrix4(), frustum = new THREE.Frustum()
  const cam = new THREE.Vector3(), dir = new THREE.Vector3(), lastCam = new THREE.Vector3(Infinity, 0, 0), lastDir = new THREE.Vector3()
  const lod = new THREE.LOD()
  lod.name = `${name}LodController`
  lod.update = (camera: THREE.Camera) => {
    if ((camera as THREE.OrthographicCamera).isOrthographicCamera) return
    inv.copy(mesh.matrixWorld).invert()
    cam.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv)
    dir.setFromMatrixColumn(camera.matrixWorld, 2).transformDirection(inv)
    if (cam.distanceToSquared(lastCam) < SLEEPER_REPACK_STEP_M ** 2 && dir.dot(lastDir) > 0.996) return
    lastCam.copy(cam)
    lastDir.copy(dir)
    frustum.setFromProjectionMatrix(project.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld))
    let n = 0
    for (const { from, to, box } of grid) {
      if (box.distanceToPoint(cam) > rangeM || !frustum.intersectsBox(box)) continue
      for (let k = from; k < to && n < capacity; k++) write(k, n++)
    }
    mesh.count = n
    if (!n) return
    mesh.instanceMatrix.clearUpdateRanges()
    mesh.instanceMatrix.addUpdateRange(0, n * 16)
    mesh.instanceMatrix.needsUpdate = true
  }
  mesh.add(lod)
  return mesh
}

export interface TrackMaterials { bed: THREE.Material; ballast: THREE.Material; rail: THREE.Material; sleeper: THREE.Material }
/** Flat colour of a sleeper in the bed pattern. */
export const SLEEPER_PATTERN_COLOUR: Record<SleeperKind, string> = { timber: '#3a2c22', concrete: '#85817a' }
const materials = new Map<SleeperKind, TrackMaterials>()

/** The materials of all tracks with this kind of sleeper; they live as long as the page. */
export function trackMaterials(kind: SleeperKind): TrackMaterials {
  const known = materials.get(kind)
  if (known) return known
  const library = getLoadedPbrLibrary(), set = clonePbrSetWithRepeat(kind === 'timber' ? library?.smokedWalnut : library?.archConcrete, 0.8, 0.8)
  const rail = new THREE.MeshStandardNodeMaterial({ roughness: 0.4, metalness: 0.7 })
  const head = smoothstep(float(0.5), float(0.9), normalLocal.y)
  rail.name = 'TrackRail'
  rail.colorNode = mix(color('#5b4334'), color('#b4bec9'), head)
  rail.roughnessNode = mix(float(0.85), float(0.24), head)
  rail.metalnessNode = mix(float(0.2), float(0.9), head)
  const made: TrackMaterials = {
    bed: createTrackBedMaterial(SLEEPER_PATTERN_COLOUR[kind]),
    ballast: createTrackBedMaterial(null),
    rail,
    sleeper: createSleeperMaterial({ color: kind === 'timber' ? TIMBER_SLEEPER_TINT : CONCRETE_SLEEPER_TINT, map: set.albedo, normalMap: set.normal })
  }
  for (const m of Object.values(made)) m.userData.shared = true
  materials.set(kind, made)
  return made
}

interface Buf { pos: number[]; nrm: number[]; uv: number[]; idx: number[] }
export interface TrackMeshes { ballast: THREE.Mesh; bed: THREE.Mesh; rail: THREE.Mesh | null; sleepers: THREE.InstancedMesh | null }

export interface TrackMeshOptions { rails?: boolean; rangeM?: number; sleepersFromM?: number; more?: (sink: TrackSink) => void }

/** Meshes of all `paths` (rail-top points in the frame of the parent). `more` adds faces to the rails, such as switches. */
export function buildTrackMeshes(name: string, paths: readonly (readonly TrackPathPoint[])[], mats: TrackMaterials, options?: TrackMeshOptions): TrackMeshes {
  const steps = trackMeshSteps(name, paths, mats, options)
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
  }
}

/** The same work in small steps, so that a moving train keeps its frame rate. */
export function* trackMeshSteps(name: string, paths: readonly (readonly TrackPathPoint[])[], mats: TrackMaterials, options: TrackMeshOptions = {}): Generator<void, TrackMeshes, void> {
  const bufs: Record<'ballast' | 'bed' | 'rail', Buf> = { ballast: { pos: [], nrm: [], uv: [], idx: [] }, bed: { pos: [], nrm: [], uv: [], idx: [] }, rail: { pos: [], nrm: [], uv: [], idx: [] } }
  const sink: TrackSink = {
    quad(part, v, n, uv) {
      const g = bufs[part === 'bed' ? 'bed' : part === 'shoulder' ? 'ballast' : 'rail'], base = g.pos.length / 3
      for (let i = 0; i < 4; i++) { g.pos.push(...v[i]); g.nrm.push(...n[i]); g.uv.push(...uv[i]) }
      if (facesNormal(v[0], v[1], v[2], n[0])) g.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
      else g.idx.push(base, base + 2, base + 1, base, base + 3, base + 2)
    }
  }
  const poses = new SleeperPoses(), skip = options.sleepersFromM ?? 0
  for (const path of paths) {
    const nodes = trackNodes(path), end = (nodes.at(-1)?.along ?? 0) - skip
    for (let i = 1; i < nodes.length; i++) {
      if (i % 32 === 0) yield
      const p = nodes[i - 1], q = nodes[i]
      emitTrackBed(p, q, sink)
      if (options.rails !== false) emitTrackRails(p, q, sink)
      if (q.along > skip && p.along < end) poses.addSpan(p, q)
    }
  }
  options.more?.(sink)
  yield
  const mesh = (g: Buf, material: THREE.Material, suffix: string): THREE.Mesh => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(g.nrm, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2))
    geometry.setIndex(g.idx)
    const out = new THREE.Mesh(geometry, material)
    out.name = `${name}${suffix}`
    out.receiveShadow = true
    out.userData.track = true
    return out
  }
  return {
    ballast: mesh(bufs.ballast, mats.ballast, 'TrackShoulders'),
    bed: mesh(bufs.bed, mats.bed, 'TrackBeds'),
    rail: bufs.rail.pos.length ? mesh(bufs.rail, mats.rail, 'TrackRails') : null,
    sleepers: poses.count ? createSleeperField(`${name}Sleepers`, poses, mats.sleeper, options.rangeM) : null
  }
}

/** Frees the buffers of the tracks below `root`. The materials and the sleeper shape are shared. */
export function disposeTracks(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (o instanceof THREE.InstancedMesh && o.geometry === sharedSleeperGeometry()) o.dispose()
    else if (o instanceof THREE.Mesh && o.userData.track) o.geometry.dispose()
  })
}
