import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { StationManager } from '../../stations/StationBuilder'
import type { CameraMode, CarriageId } from '../../store/trainStore'
import { TrainConsist } from '../../train/TrainConsist'
import { ForestLodSystem } from '../../world/ForestLodSystem'
import { getGlobalStationById } from '../../world/GlobalRailNetwork'
import { setTerrainSessionSeed } from '../../world/TerrainPatchField'
import { WorldSpline } from '../../world/WorldSpline'
import {
  SEED,
  SKY,
  TREE_HANDOFF_RANGE_M,
  classifyTree,
  driveAndCompare,
  makeStreamRig,
  placeOrbitCamera,
  placeWindowCamera,
  ring0Window,
  settleAt,
  snapshotInstances
} from '../support/vegetationRig'
describe('Rendering stability baseline: on-screen vegetation never jumps, pops or hard-swaps LOD', () => {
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
})

describe('Rendering stability baseline: same seed, same world after re-streaming and recentering', () => {
  const s0 = 6100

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
