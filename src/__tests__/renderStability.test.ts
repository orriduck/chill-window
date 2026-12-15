import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { WorldSpline } from '../world/WorldSpline'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { ConcentricTerrainSystem } from '../world/ConcentricTerrainSystem'
import { ForestLodSystem } from '../world/ForestLodSystem'
import { GroundCoverRing } from '../world/GroundCoverRing'
import { setTerrainSessionSeed } from '../world/TerrainPatchField'
import { getGlobalStationById } from '../world/GlobalRailNetwork'
import { StationManager } from '../stations/StationBuilder'
import { TrainConsist } from '../train/TrainConsist'
import {
  computeCsmCascadeBreaks,
  evaluateCsmBlendWeights,
  snapCascadeCenterToTexelGrid
} from '../atmosphere/RailCSMShadowNode'
import { computeLodState } from '../engine/RenderFoundation'
import { resolveCarExteriorLodTier } from '../train-exterior/ExteriorLodPolicy'
import type { CameraMode, CarriageId } from '../store/trainStore'

const SEED = 20261213
const SKY = new THREE.Color('#9fc3e4')
const RING0_CHUNK_M = 60
const TREE_HANDOFF_RANGE_M = 420

interface Placed {
  key: string
  kind: string
  tiers: Set<string>
  world: THREE.Vector3
  basis: number[]
}

/** Read every packed instance of an instanced vegetation system back into world space. */
function snapshotInstances(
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

function basisDistance(a: number[], b: number[]): number {
  let m = 0
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]))
  return m
}

/** Spatial hash lookup that tolerates float32 jitter from re-packing around a new floating origin. */
function indexPlaced(items: Placed[]) {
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

function classifyTree(name: string) {
  const m = /^Forest(NearShadCanopy|NearCanopy|MidCanopy|FarImp)_(.+)$/.exec(name)
  if (!m) return null
  const tier = m[1] === 'MidCanopy' ? 'mid' : m[1] === 'FarImp' ? 'far' : 'near'
  return { kind: m[2], tier }
}

function classifyCover(name: string) {
  if (name === 'NearFieldGrassTufts') return { kind: 'grass', tier: 'cover' }
  if (name === 'TracksideHeatherShrubs') return { kind: 'shrub', tier: 'cover' }
  if (name === 'WetlandMarshReeds') return { kind: 'reed', tier: 'cover' }
  return null
}

function makeCamera(): THREE.PerspectiveCamera {
  return new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 6000)
}

/** Window seat: eye inside the car, looking out of the right-hand window, slightly forward. */
function placeWindowCamera(cam: THREE.PerspectiveCamera, spline: WorldSpline, s: number): void {
  const smp = spline.sampleLocal(s)
  cam.position.copy(smp.pos).addScaledVector(smp.up, 2.1)
  const look = cam.position.clone().addScaledVector(smp.flatRight, 100).addScaledVector(smp.tangent, 35)
  cam.lookAt(look)
  cam.updateMatrixWorld(true)
}

/** Exterior chase: smooth orbit around the train while it cruises. */
function placeOrbitCamera(cam: THREE.PerspectiveCamera, spline: WorldSpline, s: number, azimuthRad: number): void {
  const smp = spline.sampleLocal(s)
  const target = smp.pos.clone().addScaledVector(smp.up, 3)
  const dir = smp.flatRight.clone().multiplyScalar(Math.cos(azimuthRad)).addScaledVector(smp.tangent, Math.sin(azimuthRad))
  cam.position.copy(target).addScaledVector(dir, 70).addScaledVector(smp.up, 18)
  cam.lookAt(target)
  cam.updateMatrixWorld(true)
}

function onScreen(cam: THREE.PerspectiveCamera, worldPos: THREE.Vector3, spline: WorldSpline): boolean {
  const p = worldPos.clone().sub(spline.originOffset).add(new THREE.Vector3(0, 1.5, 0)).project(cam)
  return p.z > -1 && p.z < 1 && Math.abs(p.x) < 0.9 && Math.abs(p.y) < 0.9
}

interface StreamRig {
  spline: WorldSpline
  surface: UnifiedWorldSurface
  rings: ConcentricTerrainSystem
  terrainMat: THREE.MeshStandardNodeMaterial
  dispose: () => void
}

function makeStreamRig(seed = SEED): StreamRig {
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

function ring0Window(s: number): [number, number] {
  const c = Math.floor(s / RING0_CHUNK_M)
  return [(c - 12) * RING0_CHUNK_M, (c + 24) * RING0_CHUNK_M]
}

function settleAt(rig: StreamRig, s: number): void {
  rig.spline.rebaseToS(s)
  rig.spline.recenterOriginImmediate(s)
  const smp = rig.spline.sampleLocal(s)
  const [a, b] = ring0Window(s)
  rig.rings.rebuildAround(s, smp.worldPos, a, b)
}

interface StepReport {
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
function driveAndCompare(
  rig: StreamRig,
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

describe('Rendering stability baseline: on-screen vegetation never jumps, pops or hard-swaps LOD', () => {
  it('keeps every on-screen tree out to the mid/far handoff fixed and cross-fading between LOD tiers from a window seat at cruise speed, across origin shifts', () => {
    const rig = makeStreamRig()
    const forest = new ForestLodSystem(rig.spline, null, rig.surface)
    const report = driveAndCompare(rig, forest, classifyTree, {
      startS: 4200,
      distanceM: 900,
      stepM: 2,
      maxFocusDistM: TREE_HANDOFF_RANGE_M,
      camera: (cam, s) => placeWindowCamera(cam, rig.spline, s)
    })
    expect(report.originShifts).toBeGreaterThan(0)
    expect(report.onScreenChecked).toBeGreaterThan(10_000)
    expect(report.popped, 'on-screen trees vanished').toEqual([])
    expect(report.moved, 'on-screen trees moved').toEqual([])
    expect(report.hardSwaps, 'on-screen trees swapped LOD tier without a cross-fade frame').toEqual([])
    forest.dispose()
    rig.dispose()
  }, 60_000)

  it('keeps every on-screen tree out to the mid/far handoff fixed while the exterior camera orbits the moving train', () => {
    const rig = makeStreamRig()
    const forest = new ForestLodSystem(rig.spline, null, rig.surface)
    const report = driveAndCompare(rig, forest, classifyTree, {
      startS: 11_200,
      distanceM: 500,
      stepM: 2,
      maxFocusDistM: TREE_HANDOFF_RANGE_M,
      camera: (cam, s, step) => placeOrbitCamera(cam, rig.spline, s, THREE.MathUtils.degToRad(step * 0.8))
    })
    expect(report.onScreenChecked).toBeGreaterThan(10_000)
    expect(report.popped, 'on-screen trees vanished').toEqual([])
    expect(report.moved, 'on-screen trees moved').toEqual([])
    expect(report.hardSwaps, 'on-screen trees swapped LOD tier without a cross-fade frame').toEqual([])
    forest.dispose()
    rig.dispose()
  }, 60_000)

  it('keeps on-screen far impostors out to 1 km in place on curves after their tree slice falls behind the train', () => {
    const rig = makeStreamRig()
    const forest = new ForestLodSystem(rig.spline, null, rig.surface)
    const report = driveAndCompare(rig, forest, classifyTree, {
      startS: 4200,
      distanceM: 900,
      stepM: 2,
      maxFocusDistM: 1050,
      camera: (cam, s) => placeWindowCamera(cam, rig.spline, s)
    })
    expect(report.onScreenChecked).toBeGreaterThan(100_000)
    expect(report.popped, 'on-screen far trees vanished').toEqual([])
    expect(report.moved, 'on-screen far trees moved').toEqual([])
    expect(report.hardSwaps, 'on-screen far trees swapped LOD tier without a cross-fade frame').toEqual([])
    forest.dispose()
    rig.dispose()
  }, 60_000)

  it('keeps every on-screen grass tuft, shrub and reed fixed near the track', () => {
    const rig = makeStreamRig()
    const cover = new GroundCoverRing(rig.spline, null, rig.surface)
    const budapestS = getGlobalStationById('budapest-keleti').stationDistanceM + 17_800
    for (const startS of [4200, budapestS]) {
      const report = driveAndCompare(rig, cover, classifyCover, {
        startS,
        distanceM: 400,
        stepM: 1,
        maxFocusDistM: 60,
        camera: (cam, s) => placeWindowCamera(cam, rig.spline, s)
      })
      expect(report.onScreenChecked).toBeGreaterThan(5_000)
      expect(report.popped, `ground cover vanished on screen (s0=${startS})`).toEqual([])
      expect(report.moved, `ground cover moved on screen (s0=${startS})`).toEqual([])
    }
    cover.dispose()
    rig.dispose()
  }, 60_000)
})

describe('Rendering stability baseline: same seed, same world after re-streaming and recentering', () => {
  const s0 = 6100

  function placementsAt(rig: StreamRig, forest: ForestLodSystem, cover: GroundCoverRing, s: number) {
    settleAt(rig, s)
    const cam = makeCamera()
    placeWindowCamera(cam, rig.spline, s)
    const focus = rig.spline.sampleLocal(s).pos
    forest.rebuildAround(s, focus, cam)
    cover.rebuildAround(s, focus, cam)
    return {
      trees: snapshotInstances(forest.group, rig.spline, classifyTree),
      cover: snapshotInstances(cover.group, rig.spline, classifyCover)
    }
  }

  function expectSamePlacements(a: Placed[], b: Placed[], label: string) {
    expect(b.length, `${label}: instance count`).toBe(a.length)
    const findB = indexPlaced(b)
    const missing = a.filter((p) => {
      const q = findB(p)
      return !q || Math.abs(q.world.y - p.world.y) > 0.01 || [...p.tiers].join() !== [...q.tiers].join()
    })
    expect(missing.slice(0, 5).map((p) => p.key), `${label}: placements differ`).toEqual([])
  }

  it('rebuilds identical trees and ground cover after streaming away 2 km with origin shifts and coming back', () => {
    const rig = makeStreamRig()
    const forest = new ForestLodSystem(rig.spline, null, rig.surface)
    const cover = new GroundCoverRing(rig.spline, null, rig.surface)
    const before = placementsAt(rig, forest, cover, s0)
    expect(before.trees.length).toBeGreaterThan(500)
    expect(before.cover.length).toBeGreaterThan(200)

    const cam = makeCamera()
    for (let s = s0; s <= s0 + 2000; s += 6) {
      const delta = rig.spline.recenterOriginIfNeeded(s, 240)
      if (delta) {
        rig.rings.applyOriginShift(delta)
        forest.applyOriginShift(delta)
        cover.applyOriginShift(delta)
      }
      const smp = rig.spline.sampleLocal(s)
      const [a, b] = ring0Window(s)
      rig.rings.update(s, smp.worldPos, a, b)
      placeWindowCamera(cam, rig.spline, s)
      forest.update(s, s * 0.02, 0.2, smp.pos, SKY, undefined, undefined, 0.85, cam)
      cover.update(s, s * 0.02, 0.2, 0, smp.pos, cam)
    }
    expect(rig.spline.originShiftCount).toBeGreaterThan(3)

    const after = placementsAt(rig, forest, cover, s0)
    expectSamePlacements(before.trees, after.trees, 'trees')
    expectSamePlacements(before.cover, after.cover, 'ground cover')
    const audit = forest.auditGroundContact()
    expect(audit.floatingTreeCount).toBe(0)
    expect(audit.outOfTerrainBoundsTrees).toBe(0)

    const fresh = makeStreamRig()
    const forest2 = new ForestLodSystem(fresh.spline, null, fresh.surface)
    const cover2 = new GroundCoverRing(fresh.spline, null, fresh.surface)
    const again = placementsAt(fresh, forest2, cover2, s0)
    expectSamePlacements(before.trees, again.trees, 'trees (fresh session)')
    expectSamePlacements(before.cover, again.cover, 'ground cover (fresh session)')

    const other = makeStreamRig(SEED + 1)
    const forest3 = new ForestLodSystem(other.spline, null, other.surface)
    const cover3 = new GroundCoverRing(other.spline, null, other.surface)
    const different = placementsAt(other, forest3, cover3, s0)
    const findDiff = indexPlaced(different.trees)
    const shared = before.trees.filter((p) => findDiff(p)).length
    expect(shared / before.trees.length, 'a different seed must change the forest').toBeLessThan(0.9)

    for (const sys of [forest, cover, forest2, cover2, forest3, cover3]) sys.dispose()
    for (const r of [rig, fresh, other]) r.dispose()
    setTerrainSessionSeed(SEED)
  }, 60_000)

  it('keeps terrain vertices fixed in world space across a floating-origin shift and returns the same ground after re-streaming', () => {
    const rig = makeStreamRig()
    settleAt(rig, s0)
    const probeSmp = rig.spline.sampleLocal(s0)
    const probes = [80, 420, 900, 2400].map((lat) => probeSmp.worldPos.clone().addScaledVector(probeSmp.flatRight, lat))
    const heightsBefore = probes.map((p) => rig.surface.sampleRenderedTerrainHeight(p.x, p.z).y)

    const meshes: THREE.Mesh[] = []
    rig.rings.group.traverse((o) => {
      if (o instanceof THREE.Mesh) meshes.push(o)
    })
    expect(meshes.length).toBeGreaterThan(0)
    const worldVerts = (m: THREE.Mesh) => {
      m.updateMatrixWorld(true)
      const pos = m.geometry.getAttribute('position')
      return [0, Math.floor(pos.count / 3), Math.floor(pos.count / 2), pos.count - 1].map((i) =>
        new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).add(rig.spline.originOffset)
      )
    }
    const vertsBefore = meshes.map(worldVerts)
    const delta = rig.spline.recenterOriginImmediate(s0 + 310)
    rig.rings.applyOriginShift(delta)
    const vertsAfter = meshes.map(worldVerts)
    for (let m = 0; m < meshes.length; m++) {
      for (let i = 0; i < vertsBefore[m].length; i++) {
        expect(vertsAfter[m][i].distanceTo(vertsBefore[m][i])).toBeLessThan(1e-3)
      }
    }

    for (let s = s0; s <= s0 + 3000; s += 30) {
      const d = rig.spline.recenterOriginIfNeeded(s, 240)
      if (d) rig.rings.applyOriginShift(d)
      const smp = rig.spline.sampleLocal(s)
      const [a, b] = ring0Window(s)
      rig.rings.update(s, smp.worldPos, a, b)
    }
    settleAt(rig, s0)
    const heightsAfter = probes.map((p) => rig.surface.sampleRenderedTerrainHeight(p.x, p.z).y)
    for (let i = 0; i < probes.length; i++) expect(heightsAfter[i]).toBeCloseTo(heightsBefore[i], 4)
    rig.dispose()
  }, 30_000)
})

describe('Rendering stability baseline: permanent light pool', () => {
  function pointLights(roots: THREE.Object3D[]): THREE.PointLight[] {
    const out: THREE.PointLight[] = []
    for (const r of roots) {
      r.traverse((o) => {
        if (o instanceof THREE.PointLight) out.push(o)
      })
    }
    return out
  }

  function shown(o: THREE.Object3D): boolean {
    for (let cur: THREE.Object3D | null = o; cur; cur = cur.parent) if (!cur.visible) return false
    return true
  }

  it('keeps the same visible PointLights mounted through carriage switches, camera modes, stations, day and night', () => {
    setTerrainSessionSeed(SEED)
    const spline = new WorldSpline()
    const consist = new TrainConsist(null)
    const stations = new StationManager(spline, null)
    const baseline = pointLights([consist.group, stations.group])
    const ids = baseline.map((l) => l.uuid).sort()
    expect(baseline.length).toBeGreaterThan(0)

    const cars: CarriageId[] = ['lounge', 'sleeper', 'deluxe', 'bistro']
    const modes: CameraMode[] = ['window', 'exterior', 'platform']
    const spots = [0, 11_450, getGlobalStationById('shanghai-hongqiao').stationDistanceM, getGlobalStationById('boston-south').stationDistanceM]
    let frames = 0
    for (const s of spots) {
      spline.rebaseToS(s)
      spline.recenterOriginImmediate(s)
      stations.rebuildAround(s)
      for (const daylight of [0.95, 0.05]) {
        for (const mode of modes) {
          for (const car of cars) {
            consist.update(spline, s, {
              dt: 1 / 60,
              elapsed: frames / 60,
              speedMs: 0,
              accelerationMs2: 0,
              daylightFactor: daylight,
              weather: 'clear',
              skyHorizon: SKY,
              cameraMode: mode,
              cameraWorldPos: spline.sampleLocal(s).pos.clone().add(new THREE.Vector3(30, 12, 30)),
              activeCarriage: car,
              cabinLampsOn: daylight < 0.5,
              stoveLit: true,
              curtainsClosed: false
            })
            stations.update(s, frames / 60, daylight, 'dwelling', 1, 0.1, 0.4, daylight > 0.5 ? 11 : 22)
            frames++
            const now = pointLights([consist.group, stations.group])
            expect(now.map((l) => l.uuid).sort(), `${mode}/${car} at s=${s}`).toEqual(ids)
            expect(now.every(shown), `${mode}/${car} at s=${s}: every pooled light stays visible`).toBe(true)
          }
        }
      }
    }

    const rig = consist.group.getObjectByName('ActiveCarriageInteriorLightRig')
    expect(rig).toBeDefined()
    for (const car of cars) {
      consist.update(spline, 0, {
        dt: 1 / 60,
        elapsed: 0,
        speedMs: 0,
        accelerationMs2: 0,
        daylightFactor: 0.05,
        weather: 'clear',
        skyHorizon: SKY,
        cameraMode: 'window',
        cameraWorldPos: new THREE.Vector3(),
        activeCarriage: car,
        cabinLampsOn: true,
        stoveLit: true,
        curtainsClosed: false
      })
      for (const l of pointLights([rig!])) {
        if (l.intensity <= 0) continue
        expect(l.position.y - l.distance, `${car}: ${l.name || 'rig light'} reaches below the floor`).toBeGreaterThan(0)
      }
    }
    consist.dispose()
    stations.dispose()
  }, 30_000)
})

describe('Rendering stability baseline: shadows and LOD fades change smoothly', () => {
  it('moves cascade centres only in whole shadow texels and never further than half a texel from the camera', () => {
    const texel = 0.29
    let last = snapCascadeCenterToTexelGrid(new THREE.Vector3(0, 0, 5), texel, texel, new THREE.Vector3())
    for (let i = 1; i <= 4000; i++) {
      const raw = new THREE.Vector3(i * 0.0137, i * -0.0091, 5)
      const snapped = snapCascadeCenterToTexelGrid(raw, texel, texel, new THREE.Vector3())
      const jumpX = (snapped.x - last.x) / texel
      const jumpY = (snapped.y - last.y) / texel
      expect(Math.abs(jumpX - Math.round(jumpX))).toBeLessThan(1e-6)
      expect(Math.abs(jumpY - Math.round(jumpY))).toBeLessThan(1e-6)
      expect(Math.abs(Math.round(jumpX))).toBeLessThanOrEqual(1)
      expect(Math.abs(snapped.x - raw.x)).toBeLessThanOrEqual(texel / 2 + 1e-9)
      expect(Math.abs(snapped.y - raw.y)).toBeLessThanOrEqual(texel / 2 + 1e-9)
      expect(snapped.z).toBe(raw.z)
      last = snapped
    }
  })

  it('blends shadow cascades without seams: weights sum to one and change gradually with distance', () => {
    const near = 0.1
    for (const far of [600, 1800, 5200]) {
      const breaks = computeCsmCascadeBreaks(near, far)
      for (let i = 1; i < breaks.length; i++) expect(breaks[i]).toBeGreaterThan(breaks[i - 1])
      expect(breaks[breaks.length - 1]).toBe(1)
    }
    let prev = evaluateCsmBlendWeights(0)
    let fadeStarted = false
    for (let d = 0.05; d < 400; d += 0.05) {
      const w = evaluateCsmBlendWeights(d)
      const sum = w[0] + w[1] + w[2]
      const step = Math.max(...w.map((v, i) => Math.abs(v - prev[i])))
      expect(step, `cascade weight jump at ${d.toFixed(2)} m`).toBeLessThan(0.02)
      if (sum < 1 - 1e-6) fadeStarted = true
      if (!fadeStarted) expect(sum).toBeCloseTo(1, 6)
      else expect(sum).toBeLessThanOrEqual(1 + 1e-6)
      prev = w
    }
    expect(fadeStarted).toBe(true)
    expect(evaluateCsmBlendWeights(1000)).toEqual([0, 0, 0])
  })

  it('fades wires, trims, foliage softness and haze continuously and monotonically while zooming', () => {
    let prev = computeLodState(2, 44, 'exterior')
    for (let d = 2.1; d < 600; d += 0.1) {
      const s = computeLodState(d, 44, 'exterior')
      for (const k of ['wireFade', 'trimDetailFade', 'foliageSoftness', 'aerialHazeBoost'] as const) {
        expect(Math.abs(s[k] - prev[k]), `${k} jumps at ${d.toFixed(1)} m`).toBeLessThan(0.01)
      }
      expect(s.wireFade).toBeLessThanOrEqual(prev.wireFade)
      expect(s.trimDetailFade).toBeLessThanOrEqual(prev.trimDetailFade)
      expect(s.foliageSoftness).toBeGreaterThanOrEqual(prev.foliageSoftness)
      expect(s.aerialHazeBoost).toBeGreaterThanOrEqual(prev.aerialHazeBoost)
      prev = s
    }
  })

  it('only steps exterior car LOD outward while zooming out, at any field of view', () => {
    const rank = { LOD0: 0, LOD1: 1, LOD2: 2 } as const
    for (const fovDeg of [30, 44, 60, 75]) {
      let last = 0
      for (let d = 0; d < 500; d += 0.25) {
        const tier = rank[resolveCarExteriorLodTier(d, { fovDeg, band: 'mid' })]
        expect(tier).toBeGreaterThanOrEqual(last)
        last = tier
      }
      expect(last).toBe(2)
    }
  })
})

describe('Rendering stability baseline: exterior lens stays out of tree canopies', () => {
  it('pulls an orbit lens placed inside a trackside canopy toward the train until it clears every tree', () => {
    const rig = makeStreamRig()
    const s = 6100
    settleAt(rig, s)
    const forest = new ForestLodSystem(rig.spline, null, rig.surface)
    const focus = rig.spline.sampleLocal(s).pos
    forest.rebuildAround(s, focus)
    const placed = snapshotInstances(forest.group, rig.spline, classifyTree)
      .filter((p) => p.tiers.has('near'))
      .map((p) => p.world.clone().sub(rig.spline.originOffset))
      .sort((a, b) => a.distanceTo(focus) - b.distanceTo(focus))
    expect(placed.length).toBeGreaterThan(20)

    let checked = 0
    for (const tree of placed.slice(0, 40)) {
      const target = focus.clone().add(new THREE.Vector3(0, 2.6, 0))
      const eye = tree.clone().add(new THREE.Vector3(0, 7, 0))
      if (eye.distanceTo(target) < 8) continue
      const f = forest.clearBoomFraction(eye, target, 1, 1.6, 3)
      expect(f, `lens inside the canopy at ${tree.toArray().map((v) => v.toFixed(1))}`).toBeLessThan(1)
      const pulled = target.clone().lerp(eye, f)
      expect(forest.clearBoomFraction(pulled, target, 1, 1.6, 3), 'pulled lens is clear').toBe(1)
      checked++
    }
    expect(checked).toBeGreaterThan(10)
    forest.dispose()
    rig.dispose()
  }, 30_000)
})
