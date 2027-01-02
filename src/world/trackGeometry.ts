import * as THREE from 'three/webgpu'
import { Fn, abs, attribute, color, float, mix, positionWorld, smoothstep, step, uv, vec3 } from 'three/tsl'
import { tslNoise2D } from '../core/tslNoise'
import { worldXZ } from '../core/worldAnchor'
import { RAIL_FAR_SIDE_COLOUR, SLEEPER_3D_FADE_END_M, createSleeperMaterial, createTrackBedMaterial, farRailTop, guardRailSink, uTrackWet } from './trackBedPattern'
import { isLongSleeper, sleeperGeometry } from './sleeperGeometry'
import { SLEEPER_BOX_H_M, STEEL_FOOT, STEEL_GAP, STEEL_GUARD, STEEL_PAINTED, STEEL_PLATE, STEEL_RED, STEEL_WHITE, SLEEPER_POSE as POSE, SLEEPER_CELL_M, sleeperGrid, type SleeperGrid, type SleeperPoses } from './trackSection'
import { trainWindowSpillNode } from './trainWindowSpill'
import type { SleeperKind } from './trackside/sleepers'

export * from './trackSection'

/** Camera movement (m) before the sleepers in view are packed again. */
export const SLEEPER_REPACK_STEP_M = 4
const CELL_REACH_M = 2

/** Matrix of the sleeper pose at `o` of `src`, moved by (x, y, z). */
export function writeSleeper(src: ArrayLike<number>, o: number, dst: Float32Array, d: number, x = 0, y = 0, z = 0): void {
  const s = src[o + 3], c = src[o + 4], len = src[o + 5], h = src[o + 6]
  dst[d] = c * len; dst[d + 1] = src[o + 7] * len; dst[d + 2] = -s * len; dst[d + 3] = 0
  dst[d + 4] = 0; dst[d + 5] = h; dst[d + 6] = 0; dst[d + 7] = 0
  dst[d + 8] = s; dst[d + 9] = 0; dst[d + 10] = c; dst[d + 11] = 0
  dst[d + 12] = src[o] + x; dst[d + 13] = src[o + 1] - (h * SLEEPER_BOX_H_M) / 2 + y; dst[d + 14] = src[o + 2] + z; dst[d + 15] = 1
}

/**
 * One draw call for any number of sleepers, and one more for the long ones of the switches (a child of the first): the cells in view and within `rangeM` of the camera are packed into the
 * instance buffer. The material fades sleepers out onto the bed pattern at `SLEEPER_3D_FADE_END_M`.
 */
export function createSleeperField(name: string, poses: SleeperPoses | SleeperGrid, material: THREE.Material, rangeM = SLEEPER_3D_FADE_END_M + SLEEPER_REPACK_STEP_M): THREE.InstancedMesh {
  const all = 'src' in poses ? poses.src : poses.data, normal: number[] = [], long: number[] = []
  for (let o = 0; o < all.length; o += POSE) { const to = isLongSleeper(all, o) ? long : normal; for (let e = 0; e < POSE; e++) to.push(all[o + e]) }
  const kind: SleeperKind = material.userData.sleeperKind ?? 'concrete'
  if (!long.length) return sleeperField(name, 'src' in poses ? poses : sleeperGrid(normal), material, sleeperGeometry(kind), rangeM)
  const field = sleeperField(name, sleeperGrid(normal), material, sleeperGeometry(kind), rangeM)
  field.add(sleeperField(`${name}Long`, sleeperGrid(long), material, sleeperGeometry(kind, true), rangeM))
  return field
}

function sleeperField(name: string, sleepers: SleeperGrid, material: THREE.Material, geometry: THREE.BufferGeometry, rangeM: number): THREE.InstancedMesh {
  const { src, cells } = sleepers, total = src.length / POSE
  const grid = cells.map(({ from, to, min, max }) => ({ from, to, box: new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)).expandByScalar(CELL_REACH_M) }))
  let capacity = total
  if (Number.isFinite(rangeM)) {
    capacity = 0
    const reach = Math.ceil(rangeM / SLEEPER_CELL_M) + 1, columns = new Map<number, { j: number; n: number }[]>()
    for (const { i, j, from, to } of cells) {
      const column = columns.get(i)
      if (column) column.push({ j, n: to - from })
      else columns.set(i, [{ j, n: to - from }])
    }
    for (const { i, j } of cells) {
      let n = 0
      for (let di = -reach; di <= reach; di++) for (const c of columns.get(i + di) ?? []) {
        if (Math.abs(c.j - j) <= reach && Math.hypot(di, c.j - j) <= reach + 1) n += c.n
      }
      capacity = Math.max(capacity, n)
    }
  }
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, capacity))
  const dst = mesh.instanceMatrix.array as Float32Array
  mesh.name = name
  mesh.receiveShadow = true
  mesh.userData.totalSleepers = total
  const write = (from: number, slot: number) => writeSleeper(src, from * POSE, dst, slot * 16)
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
export const SLEEPER_PATTERN_COLOUR: Record<SleeperKind, string> = { timber: '#4a4039', concrete: '#8d8980' }
const materials = new Map<SleeperKind, TrackMaterials>()

/**
 * Rail steel. `steel` is `uv[0]` of the track tool: the share of the half head on the running surface, then the codes from
 * `STEEL_HEAD_SIDE`. The wheels keep a band in the middle of the head bright; the rest is brown with brake dust.
 */
function createRailMaterial(steel: any): THREE.MeshStandardNodeMaterial {
  const rail = new THREE.MeshStandardNodeMaterial()
  rail.name = 'TrackRail'
  const from = (code: number) => step(float(code - 0.25), steel)
  const wear = tslNoise2D(worldXZ().mul(0.9)), grain = tslNoise2D(worldXZ().mul(5.3).add(positionWorld.y.mul(9)))
  const head = float(1).sub(step(float(1.25), steel))
  const top = farRailTop(steel, head)
  const guard = step(float(STEEL_GUARD - 0.1), steel).mul(step(steel, float(STEEL_GUARD + 0.1)))
  rail.positionNode = top.position.sub(vec3(0, guardRailSink(guard), 0))
  const band = head.mul(smoothstep(mix(float(0.92), float(1.02), wear), float(0.66), abs(top.across)))
  const painted = from(STEEL_PAINTED), plate = from(STEEL_PLATE).mul(float(1).sub(painted)), foot = from(STEEL_FOOT).mul(float(1).sub(from(STEEL_PLATE)))
  rail.colorNode = Fn(() => {
    const rust = mix(color('#3f3029'), color('#6d5443'), grain.mul(0.65).add(wear.mul(0.35))).toVar()
    rust.assign(mix(rust, color('#6a5f54'), foot.mul(0.45)))
    rust.assign(mix(rust, color('#3a332e'), plate.mul(0.7)))
    rust.assign(mix(rust, mix(color('#5b5049'), color(RAIL_FAR_SIDE_COLOUR), top.far), head))
    rust.assign(mix(rust, color('#d3d4d1').mul(mix(float(0.88), float(1.03), wear)), band))
    rust.assign(mix(rust, color('#8b9090').mul(mix(float(0.82), float(1.02), grain)), painted))
    rust.assign(mix(rust, color('#0d0b0a'), from(STEEL_GAP)))
    rust.assign(mix(rust, color('#a3271d'), from(STEEL_RED)))
    rust.assign(mix(rust, color('#e2e0d8'), from(STEEL_WHITE)))
    return rust
  })()
  rail.roughnessNode = mix(mix(mix(float(0.78), float(0.92), grain), float(0.55), painted), mix(float(0.3), float(0.1), uTrackWet.mul(0.88)), band)
  rail.metalnessNode = mix(mix(float(0.12), float(0.05), painted), float(0.5), band)
  return rail
}

/** The materials of the running lines: one bed for both kinds of sleeper, and the light of the train windows on it. */
export function lineMaterials(): { bed: THREE.Material; rail: THREE.Material; timber: THREE.Material; concrete: THREE.Material } {
  const bed = createTrackBedMaterial(mix(color(SLEEPER_PATTERN_COLOUR.timber), color(SLEEPER_PATTERN_COLOUR.concrete), attribute('aConcrete', 'float')), true), rail = createRailMaterial(attribute('aSteel', 'float'))
  bed.name = 'LineTrackBed'
  rail.name = 'LineTrackRail'
  bed.emissiveNode = trainWindowSpillNode(8.0, 0.44)
  rail.emissiveNode = trainWindowSpillNode(5.6, 0.52)
  return { bed, rail, timber: trackMaterials('timber').sleeper, concrete: trackMaterials('concrete').sleeper }
}

/** The materials of all tracks with this kind of sleeper; they live as long as the page. */
export function trackMaterials(kind: SleeperKind): TrackMaterials {
  const known = materials.get(kind)
  if (known) return known
  const rail = createRailMaterial(uv().x)
  const bed = createTrackBedMaterial(SLEEPER_PATTERN_COLOUR[kind])
  const ballast = createTrackBedMaterial(null)
  const sleeper = createSleeperMaterial(kind)
  bed.emissiveNode = trainWindowSpillNode(8.0, 0.44)
  ballast.emissiveNode = trainWindowSpillNode(8.0, 0.44)
  rail.emissiveNode = trainWindowSpillNode(5.6, 0.52)
  sleeper.emissiveNode = trainWindowSpillNode(8.0, 0.36)
  const made: TrackMaterials = { bed, ballast, rail, sleeper }
  for (const m of Object.values(made)) m.userData.shared = true
  materials.set(kind, made)
  return made
}

/** Frees the buffers of the tracks below `root`. The materials and the sleeper shape are shared. */
export function disposeTracks(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (o instanceof THREE.InstancedMesh && o.geometry.userData.shared) o.dispose()
    else if (o instanceof THREE.Mesh && o.userData.track) o.geometry.dispose()
  })
}
