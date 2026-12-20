import * as THREE from 'three/webgpu'
import { WorldSpline } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { ConcentricTerrainSystem } from '../../world/ConcentricTerrainSystem'
import { ForestLodSystem } from '../../world/ForestLodSystem'
import { GroundCoverRing } from '../../world/GroundCoverRing'
import { setTerrainSessionSeed } from '../../world/TerrainPatchField'
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type { AssetRegistry } from '../../core/Assets'

export const SEED = 20261213
export const SKY = new THREE.Color('#9fc3e4')
export const RING0_CHUNK_M = 60
export const TREE_HANDOFF_RANGE_M = 420

export interface Placed {
  key: string
  kind: string
  tiers: Set<string>
  world: THREE.Vector3
  basis: number[]
}

/** Read every packed instance of an instanced vegetation system back into world space. */
export function snapshotInstances(
  group: THREE.Group,
  spline: WorldSpline,
  classify: (meshName: string) => { kind: string; tier: string } | null
): Placed[] {
  group.updateMatrixWorld(true)
  const byKey = new Map<string, Placed[]>()
  const local = new THREE.Vector3()
  for (const child of group.children) {
    if (!(child instanceof THREE.InstancedMesh)) continue
    const cls = classify(child.name)
    if (!cls) continue
    const arr = child.instanceMatrix.array as Float32Array
    for (let i = 0; i < child.count; i++) {
      const o = i * 16
      local.set(arr[o + 12], arr[o + 13], arr[o + 14]).add(group.position)
      const world = local.clone().add(spline.originOffset)
      const key = `${cls.kind}:${Math.round(world.x * 10)}:${Math.round(world.z * 10)}`
      const basis = [arr[o], arr[o + 1], arr[o + 2], arr[o + 4], arr[o + 5], arr[o + 6], arr[o + 8], arr[o + 9], arr[o + 10]]
      const list = byKey.get(key) ?? []
      const sameInstance = list.find((e) => !e.tiers.has(cls.tier) && basisDistance(e.basis, basis) < 1e-4)
      if (sameInstance) {
        sameInstance.tiers.add(cls.tier)
        continue
      }
      list.push({ key, kind: cls.kind, tiers: new Set([cls.tier]), world, basis })
      byKey.set(key, list)
    }
  }
  return [...byKey.values()].flat()
}

export function basisDistance(a: number[], b: number[]): number {
  let m = 0
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]))
  return m
}

/** Spatial hash lookup that tolerates float32 jitter from re-packing around a new floating origin. */
export function indexPlaced(items: Placed[]) {
  const cells = new Map<string, Placed[]>()
  const cellOf = (x: number, z: number) => `${Math.floor(x)}:${Math.floor(z)}`
  for (const p of items) {
    const c = cellOf(p.world.x, p.world.z)
    const list = cells.get(c)
    if (list) list.push(p)
    else cells.set(c, [p])
  }
  return (q: Placed, tolM = 0.05): Placed | null => {
    const cx = Math.floor(q.world.x)
    const cz = Math.floor(q.world.z)
    let best: Placed | null = null
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (const p of cells.get(`${cx + dx}:${cz + dz}`) ?? []) {
          if (p.kind !== q.kind || p.world.distanceTo(q.world) > tolM) continue
          if (!best || basisDistance(p.basis, q.basis) < basisDistance(best.basis, q.basis)) best = p
        }
      }
    }
    return best
  }
}

export function classifyTree(name: string) {
  const m = /^Forest(NearShadCanopy|NearCanopy|MidCanopy|FarImp)_(.+)$/.exec(name)
  if (!m) return null
  const tier = m[1] === 'MidCanopy' ? 'mid' : m[1] === 'FarImp' ? 'far' : 'near'
  return { kind: m[2], tier }
}

export function classifyCover(name: string) {
  if (name === 'NearFieldGrassTufts') return { kind: 'grass', tier: 'near' }
  if (name === 'NearFieldGrassTuftsFar') return { kind: 'grass', tier: 'far' }
  if (name === 'TracksideHeatherShrubs') return { kind: 'shrub', tier: 'cover' }
  if (name === 'WetlandMarshReeds') return { kind: 'reed', tier: 'near' }
  if (name === 'WetlandMarshReedsFar') return { kind: 'reed', tier: 'far' }
  return null
}

/** The shipped marsh-reeds GLB behind the two AssetRegistry calls GroundCoverRing makes. */
export async function loadMarshReedAssets(): Promise<AssetRegistry> {
  const buf = readFileSync('public/models/world/marsh-reeds.glb')
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, '')
  return {
    hasModel: (key: string) => key === 'marsh-reeds',
    cloneModel: () => gltf.scene.clone(true)
  } as unknown as AssetRegistry
}

export function makeCamera(): THREE.PerspectiveCamera {
  return new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 6000)
}

/** Window seat: eye inside the car, looking out of the right-hand window, slightly forward. */
export function placeWindowCamera(cam: THREE.PerspectiveCamera, spline: WorldSpline, s: number): void {
  const smp = spline.sampleLocal(s)
  cam.position.copy(smp.pos).addScaledVector(smp.up, 2.1)
  const look = cam.position.clone().addScaledVector(smp.flatRight, 100).addScaledVector(smp.tangent, 35)
  cam.lookAt(look)
  cam.updateMatrixWorld(true)
}

/** Exterior chase: smooth orbit around the train while it cruises. */
export function placeOrbitCamera(cam: THREE.PerspectiveCamera, spline: WorldSpline, s: number, azimuthRad: number): void {
  const smp = spline.sampleLocal(s)
  const target = smp.pos.clone().addScaledVector(smp.up, 3)
  const dir = smp.flatRight.clone().multiplyScalar(Math.cos(azimuthRad)).addScaledVector(smp.tangent, Math.sin(azimuthRad))
  cam.position.copy(target).addScaledVector(dir, 70).addScaledVector(smp.up, 18)
  cam.lookAt(target)
  cam.updateMatrixWorld(true)
}

export function onScreen(cam: THREE.PerspectiveCamera, worldPos: THREE.Vector3, spline: WorldSpline): boolean {
  const p = worldPos.clone().sub(spline.originOffset).add(new THREE.Vector3(0, 1.5, 0)).project(cam)
  return p.z > -1 && p.z < 1 && Math.abs(p.x) < 0.9 && Math.abs(p.y) < 0.9
}

export interface StreamRig {
  spline: WorldSpline
  surface: UnifiedWorldSurface
  rings: ConcentricTerrainSystem
  terrainMat: THREE.MeshStandardNodeMaterial
  dispose: () => void
}

export function makeStreamRig(seed = SEED): StreamRig {
  setTerrainSessionSeed(seed)
  const spline = new WorldSpline()
  const surface = new UnifiedWorldSurface(spline)
  const terrainMat = new THREE.MeshStandardNodeMaterial()
  const rings = new ConcentricTerrainSystem(spline, surface, terrainMat)
  return {
    spline,
    surface,
    rings,
    terrainMat,
    dispose: () => {
      rings.dispose()
      terrainMat.dispose()
    }
  }
}

export function ring0Window(s: number): [number, number] {
  const c = Math.floor(s / RING0_CHUNK_M)
  return [(c - 12) * RING0_CHUNK_M, (c + 24) * RING0_CHUNK_M]
}

export function settleAt(rig: Pick<StreamRig, 'spline' | 'rings'>, s: number): void {
  rig.spline.rebaseToS(s)
  rig.spline.recenterOriginImmediate(s)
  const smp = rig.spline.sampleLocal(s)
  const [a, b] = ring0Window(s)
  rig.rings.rebuildAround(s, smp.worldPos, a, b)
}

export interface StepReport {
  steps: number
  onScreenChecked: number
  popped: string[]
  moved: string[]
  hardSwaps: string[]
  originShifts: number
}

/**
 * Drive a vegetation system along the track with a smoothly moving camera and compare every
 * consecutive pair of frames for instances that stay on screen in both.
 */
export function driveAndCompare(
  rig: Pick<StreamRig, 'spline' | 'rings'>,
  system: ForestLodSystem | GroundCoverRing,
  classify: (n: string) => { kind: string; tier: string } | null,
  opts: {
    startS: number
    distanceM: number
    stepM: number
    maxFocusDistM: number
    camera: (cam: THREE.PerspectiveCamera, s: number, step: number) => void
  }
): StepReport {
  const cam = makeCamera()
  const { spline, rings } = rig
  settleAt(rig, opts.startS)
  opts.camera(cam, opts.startS, 0)
  const focus0 = spline.sampleLocal(opts.startS).pos
  system.rebuildAround(opts.startS, focus0, cam)

  const report: StepReport = { steps: 0, onScreenChecked: 0, popped: [], moved: [], hardSwaps: [], originShifts: 0 }
  let prev = snapshotInstances(system.group, spline, classify)
  let prevFocusWorld = focus0.clone().add(spline.originOffset)
  let prevCam = cam.clone()

  const end = opts.startS + opts.distanceM
  let step = 0
  for (let s = opts.startS + opts.stepM; s <= end; s += opts.stepM) {
    step++
    const delta = spline.recenterOriginIfNeeded(s, 240)
    if (delta) {
      rings.applyOriginShift(delta)
      system.applyOriginShift(delta)
      report.originShifts++
    }
    const smp = spline.sampleLocal(s)
    const [a, b] = ring0Window(s)
    rings.update(s, smp.worldPos, a, b)
    opts.camera(cam, s, step)
    if (system instanceof ForestLodSystem) {
      system.update(s, s * 0.02, 0.2, smp.pos, SKY, undefined, undefined, 0.85, cam)
    } else {
      system.update(s, s * 0.02, 0.2, 0, smp.pos, cam)
    }

    const next = snapshotInstances(system.group, spline, classify)
    const findNext = indexPlaced(next)
    const focusWorld = smp.pos.clone().add(spline.originOffset)
    const camNow = cam.clone()
    for (const p of prev) {
      const inRange =
        p.world.distanceTo(prevFocusWorld) < opts.maxFocusDistM && p.world.distanceTo(focusWorld) < opts.maxFocusDistM
      if (!inRange) continue
      const prevOnScreen = onScreenAt(prevCam, p.world, spline, delta)
      if (!prevOnScreen || !onScreen(camNow, p.world, spline)) continue
      report.onScreenChecked++
      const q = findNext(p)
      if (!q) {
        if (report.popped.length < 5) report.popped.push(`${p.key} [${[...p.tiers]}] at s=${s.toFixed(0)}`)
        continue
      }
      const basisDrift = basisDistance(p.basis, q.basis)
      if (Math.abs(p.world.y - q.world.y) > 0.01 || basisDrift > 1e-4) {
        if (report.moved.length < 5) report.moved.push(`${p.key} dy=${(q.world.y - p.world.y).toFixed(3)} basis=${basisDrift.toExponential(1)}`)
      }
      const shared = [...p.tiers].some((t) => q.tiers.has(t))
      if (!shared && report.hardSwaps.length < 5) {
        report.hardSwaps.push(`${p.key} ${[...p.tiers]} -> ${[...q.tiers]} at s=${s.toFixed(0)}`)
      }
    }
    prev = next
    prevFocusWorld = focusWorld
    prevCam = camNow
    report.steps++
  }
  return report

  function onScreenAt(c: THREE.PerspectiveCamera, world: THREE.Vector3, sp: WorldSpline, shift: THREE.Vector3 | null) {
    if (!shift) return onScreen(c, world, sp)
    const shiftedBack = world.clone().add(shift)
    return onScreen(c, shiftedBack, sp)
  }
}
