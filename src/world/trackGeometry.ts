import * as THREE from 'three/webgpu'
import { attribute, float, mix, normalLocal, smoothstep, color } from 'three/tsl'
import { tslNoise2D } from '../core/tslNoise'
import { worldXZ } from '../core/worldAnchor'
import { clonePbrSetWithRepeat, getLoadedPbrLibrary } from '../core/pbrLibrary'
import { SLEEPER_3D_FADE_END_M, createSleeperMaterial, createTrackBedMaterial, sharedSleeperGeometry, uTrackWet } from './trackBedPattern'
import { SLEEPER_BOX_H_M, SLEEPER_POSE as POSE, SLEEPER_CELL_M, sleeperGrid, type SleeperGrid, type SleeperPoses } from './trackSection'
import { trainWindowSpillNode } from './trainWindowSpill'
import { CONCRETE_SLEEPER_TINT, TIMBER_SLEEPER_TINT, type SleeperKind } from './trackside/sleepers'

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
 * One draw call for any number of sleepers: the cells in view and within `rangeM` of the camera are packed into the
 * instance buffer. The material fades sleepers out onto the bed pattern at `SLEEPER_3D_FADE_END_M`.
 */
export function createSleeperField(name: string, poses: SleeperPoses | SleeperGrid, material: THREE.Material, rangeM = SLEEPER_3D_FADE_END_M + SLEEPER_REPACK_STEP_M): THREE.InstancedMesh {
  const { src, cells } = 'src' in poses ? poses : sleeperGrid(poses.data), total = src.length / POSE
  const grid = cells.map(({ from, to, min, max }) => ({ from, to, box: new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)).expandByScalar(CELL_REACH_M) }))
  let capacity = total
  if (Number.isFinite(rangeM)) {
    capacity = 0
    const reach = Math.ceil(rangeM / SLEEPER_CELL_M) + 1, at = new Map(cells.map((c) => [`${c.i},${c.j}`, c.to - c.from]))
    for (const { i, j } of cells) {
      let n = 0
      for (let di = -reach; di <= reach; di++) for (let dj = -reach; dj <= reach; dj++) {
        if (Math.hypot(di, dj) <= reach + 1) n += at.get(`${i + di},${j + dj}`) ?? 0
      }
      capacity = Math.max(capacity, n)
    }
  }
  const mesh = new THREE.InstancedMesh(sharedSleeperGeometry(), material, Math.max(1, capacity))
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
export const SLEEPER_PATTERN_COLOUR: Record<SleeperKind, string> = { timber: '#3a2c22', concrete: '#85817a' }
const materials = new Map<SleeperKind, TrackMaterials>()

function createRailMaterial(): THREE.MeshStandardNodeMaterial {
  const rail = new THREE.MeshStandardNodeMaterial({ roughness: 0.4, metalness: 0.7 })
  const head = smoothstep(float(0.54), float(0.88), normalLocal.y)
  const rustStreak = tslNoise2D(worldXZ().mul(1.35))
  const webRust = mix(color('#422a1e'), color('#664230'), rustStreak)
  const polishedBand = mix(color('#c6d0da'), color('#dde5ee'), rustStreak.mul(0.35))
  rail.name = 'TrackRail'
  rail.colorNode = mix(webRust, polishedBand, head)
  rail.roughnessNode = mix(mix(float(0.84), float(0.94), rustStreak), mix(float(0.15), float(0.05), uTrackWet.mul(0.88)), head)
  rail.metalnessNode = mix(float(0.16), float(0.95), head)
  return rail
}

/** The materials of the running lines: one bed for both kinds of sleeper, and the light of the train windows on it. */
export function lineMaterials(): { bed: THREE.Material; rail: THREE.Material; timber: THREE.Material; concrete: THREE.Material } {
  const bed = createTrackBedMaterial(mix(color(SLEEPER_PATTERN_COLOUR.timber), color(SLEEPER_PATTERN_COLOUR.concrete), attribute('aConcrete', 'float')), true), rail = createRailMaterial()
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
  const library = getLoadedPbrLibrary(), set = clonePbrSetWithRepeat(kind === 'timber' ? library?.smokedWalnut : library?.archConcrete, 0.8, 0.8)
  const rail = createRailMaterial()
  const bed = createTrackBedMaterial(SLEEPER_PATTERN_COLOUR[kind])
  const ballast = createTrackBedMaterial(null)
  const sleeper = createSleeperMaterial({ color: kind === 'timber' ? TIMBER_SLEEPER_TINT : CONCRETE_SLEEPER_TINT, map: set.albedo, normalMap: set.normal })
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
    if (o instanceof THREE.InstancedMesh && o.geometry === sharedSleeperGeometry()) o.dispose()
    else if (o instanceof THREE.Mesh && o.userData.track) o.geometry.dispose()
  })
}
