import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { WorldSpline } from '../world/WorldSpline'
import { FOREST_LOD_THRESHOLDS, ForestLodSystem } from '../world/ForestLodSystem'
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
import {
  SEED,
  SKY,
  TREE_HANDOFF_RANGE_M,
  classifyCover,
  classifyTree,
  driveAndCompare,
  indexPlaced,
  loadMarshReedAssets,
  makeCamera,
  makeStreamRig,
  placeOrbitCamera,
  placeWindowCamera,
  ring0Window,
  settleAt,
  snapshotInstances,
  type Placed,
  type StreamRig
} from './support/vegetationRig'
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

  it('keeps every on-screen marsh reed fixed and on one detail level for its whole life', async () => {
    const rig = makeStreamRig()
    const cover = new GroundCoverRing(rig.spline, await loadMarshReedAssets(), rig.surface)
    const reeds = (n: string) => (n.startsWith('WetlandMarshReeds') ? classifyCover(n) : null)
    const lookLeft = (cam: THREE.PerspectiveCamera, s: number) => {
      const smp = rig.spline.sampleLocal(s)
      cam.position.copy(smp.pos).addScaledVector(smp.up, 2.1)
      cam.lookAt(cam.position.clone().addScaledVector(smp.flatRight, -100).addScaledVector(smp.tangent, 35))
      cam.updateMatrixWorld(true)
    }
    const counts = { near: 0, far: 0 }
    for (const [startS, camera] of [
      [12_995_243, (cam: THREE.PerspectiveCamera, s: number) => placeWindowCamera(cam, rig.spline, s)],
      [12_948_551, lookLeft]
    ] as const) {
      const report = driveAndCompare(rig, cover, reeds, { startS, distanceM: 400, stepM: 1, maxFocusDistM: 60, camera })
      counts.near += (cover.group.getObjectByName('WetlandMarshReeds') as THREE.InstancedMesh).count
      counts.far += (cover.group.getObjectByName('WetlandMarshReedsFar') as THREE.InstancedMesh).count
      expect(report.onScreenChecked).toBeGreaterThan(5_000)
      expect(report.popped, `reeds vanished on screen (s0=${startS})`).toEqual([])
      expect(report.moved, `reeds moved on screen (s0=${startS})`).toEqual([])
      expect(report.hardSwaps, `reeds switched detail level on screen (s0=${startS})`).toEqual([])
    }
    expect(counts.near).toBeGreaterThan(20)
    expect(counts.far).toBeGreaterThan(counts.near)
    cover.dispose()
    rig.dispose()
  }, 60_000)
})

describe('Rendering stability baseline: tree shadows never pop on or off', () => {
  const T = FOREST_LOD_THRESHOLDS
  const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b)

  /** Size of each caster's shadow (1 = full, 0 = gone) in the current shadow box, keyed by world position. */
  function casterScales(forest: ForestLodSystem, spline: WorldSpline, at?: Map<string, THREE.Vector3>) {
    const box = forest.getShadowBox()
    const scaleAt = (world: THREE.Vector3) => {
      const dx = world.x - spline.originOffset.x - box.x
      const dz = world.z - spline.originOffset.z - box.z
      const along = Math.abs(dx * box.dirX + dz * box.dirZ)
      const side = Math.abs(dx * box.dirZ - dz * box.dirX)
      return (
        (1 - smooth(T.shadowSideFadeStartM, T.shadowSideFadeEndM, side)) *
        (1 - smooth(T.shadowAlongFadeStartM, T.shadowAlongFadeEndM, along))
      )
    }
    const out = new Map<string, { world: THREE.Vector3; scale: number }>()
    if (at) {
      for (const [key, world] of at) out.set(key, { world, scale: scaleAt(world) })
      return out
    }
    for (const child of forest.group.children) {
      if (!(child instanceof THREE.InstancedMesh) || !child.name.startsWith('ForestShadowProxy_')) continue
      const arr = child.instanceMatrix.array as Float32Array
      for (let i = 0; i < child.count; i++) {
        const world = new THREE.Vector3(arr[i * 16 + 12], arr[i * 16 + 13], arr[i * 16 + 14])
          .add(forest.group.position)
          .add(spline.originOffset)
        out.set(`${child.name}:${Math.round(world.x * 10)}:${Math.round(world.z * 10)}`, { world, scale: scaleAt(world) })
      }
    }
    return out
  }

  it.each([
    ['a window seat', (cam: THREE.PerspectiveCamera, rig: StreamRig, s: number) => placeWindowCamera(cam, rig.spline, s)],
    [
      'the orbiting exterior camera',
      (cam: THREE.PerspectiveCamera, rig: StreamRig, s: number, step: number) =>
        placeOrbitCamera(cam, rig.spline, s, 0.6 + step * 0.004)
    ]
  ])('adds and drops canopy shadow casters only where their shadow has shrunk to nothing, from %s', (_label, place) => {
    const rig = makeStreamRig()
    const forest = new ForestLodSystem(rig.spline, null, rig.surface)
    const cam = makeCamera()
    const s0 = 4200
    settleAt(rig, s0)
    place(cam, rig, s0, 0)
    forest.rebuildAround(s0, rig.spline.sampleLocal(s0).pos, cam)

    let prev = casterScales(forest, rig.spline)
    let peak = 0
    let changed = 0
    const popped: string[] = []
    let step = 0
    for (let s = s0 + 1.2; s < s0 + 700; s += 1.2) {
      step++
      const delta = rig.spline.recenterOriginIfNeeded(s, 240)
      if (delta) {
        rig.rings.applyOriginShift(delta)
        forest.applyOriginShift(delta)
      }
      const smp = rig.spline.sampleLocal(s)
      const [a, b] = ring0Window(s)
      rig.rings.update(s, smp.worldPos, a, b)
      place(cam, rig, s, step)
      forest.update(s, s * 0.02, 0.2, smp.pos, SKY, undefined, undefined, 0.85, cam)

      const next = casterScales(forest, rig.spline)
      const dropped = new Map<string, THREE.Vector3>()
      for (const [key, p] of prev) if (!next.has(key)) dropped.set(key, p.world)
      for (const [key, p] of casterScales(forest, rig.spline, dropped)) {
        changed++
        if (p.scale > 0.06) popped.push(`${key} dropped at scale ${p.scale.toFixed(2)}, s=${s.toFixed(0)}`)
      }
      for (const [key, p] of next) {
        peak = Math.max(peak, p.scale)
        if (prev.has(key)) continue
        changed++
        if (p.scale > 0.06) popped.push(`${key} added at scale ${p.scale.toFixed(2)}, s=${s.toFixed(0)}`)
      }
      prev = next
    }
    expect(peak, 'no tree ever cast a full shadow').toBeGreaterThan(0.99)
    expect(changed, 'the caster set never changed').toBeGreaterThan(40)
    expect(popped.slice(0, 5)).toEqual([])
    forest.dispose()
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

    // Open-line point outside every kit station's 10.5–12 km deterministic seed-lock band.
    const sOpenLine = 18_500
    const openRef = placementsAt(rig, forest, cover, sOpenLine)
    const other = makeStreamRig(SEED + 1)
    const forest3 = new ForestLodSystem(other.spline, null, other.surface)
    const cover3 = new GroundCoverRing(other.spline, null, other.surface)
    const different = placementsAt(other, forest3, cover3, sOpenLine)
    const findDiff = indexPlaced(different.trees)
    const shared = openRef.trees.filter((p) => findDiff(p)).length
    expect(shared / openRef.trees.length, 'a different seed must change the forest').toBeLessThan(0.9)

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
    const modes: CameraMode[] = ['window', 'exterior']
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

describe("Rendering stability baseline: the player's train never reduces detail", () => {
  it('draws every coach in view with the full model and keeps every part, from 15 m to 1.6 km, day and night', () => {
    setTerrainSessionSeed(SEED)
    const spline = new WorldSpline()
    const consist = new TrainConsist(null)
    const s = 1500
    const coachPool = consist.group.getObjectByName('InstancedPassengerCoaches')!
    const lead = consist.carriages[0].root
    const shownMeshNames = (root: THREE.Object3D) => {
      const names: string[] = []
      const walk = (o: THREE.Object3D) => {
        if (!o.visible) return
        if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh && o.count === 0)) names.push(o.name)
        o.children.forEach(walk)
      }
      walk(root)
      return names.sort()
    }
    const camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 8000)
    const frustum = new THREE.Frustum()
    const sphere = new THREE.Sphere(new THREE.Vector3(), 12.5)
    const frame = (daylight: number, distanceM: number, withCamera: boolean) =>
      consist.update(spline, s, {
        dt: 1 / 45,
        elapsed: 1,
        speedMs: 0,
        accelerationMs2: 0,
        daylightFactor: daylight,
        weather: 'clear',
        skyHorizon: SKY,
        cameraMode: 'exterior',
        cameraWorldPos: camera.position,
        camera: withCamera ? camera : undefined,
        lodState: computeLodState(distanceM, 50, 'exterior'),
        activeCarriage: 'lounge',
        cabinLampsOn: daylight < 0.5,
        stoveLit: false,
        curtainsClosed: false
      })
    frame(0.95, 15, false)
    let coachParts: string[] | null = null
    for (const daylight of [0.95, 0.05]) {
      let leadParts: string[] | null = null
      for (const distanceM of [15, 40, 60, 100, 200, 400, 800, 1600]) {
        const target = consist.getCarWorldPose(distanceM < 100 ? 0 : 7).position
        camera.position.copy(target).add(new THREE.Vector3(distanceM * 0.6, 2 + distanceM * 0.2, distanceM * 0.77))
        camera.lookAt(target)
        camera.updateMatrixWorld()
        frame(daylight, distanceM, true)
        frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
        let inView = 0
        for (let i = 1; i <= 14; i++) {
          const p = consist.getCarWorldPose(i).position
          sphere.center.set(p.x, p.y + 2.1, p.z)
          if (frustum.intersectsSphere(sphere) || sphere.center.distanceTo(camera.position) <= 34) inView++
        }
        const label = `${daylight > 0.5 ? 'day' : 'night'} at ${distanceM} m`
        const pools = (coachPool.children as THREE.InstancedMesh[]).filter((m) => m.visible)
        expect(pools.length, `${label}: coaches drawn`).toBeGreaterThan(0)
        for (const pool of pools) expect(pool.count, `${label}: ${pool.name} draws every coach in view`).toBe(inView)
        const parts = shownMeshNames(coachPool)
        coachParts ??= parts
        expect(parts, `${label}: same coach parts as up close`).toEqual(coachParts)
        expect(lead.visible, `${label}: lead power car drawn`).toBe(true)
        const leadNow = shownMeshNames(lead)
        leadParts ??= leadNow
        expect(leadNow, `${label}: same lead power car parts as up close`).toEqual(leadParts)
      }
    }
    consist.dispose()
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
