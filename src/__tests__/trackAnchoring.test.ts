import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { getStationStopS, GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { canonicalCorridorS, terminusFoldForStop } from '../world/terminus'
import { WorldSpline, evaluateTrack2LateralOffset } from '../world/WorldSpline'
import { CHUNK_LENGTH_M, HALF_GAUGE_M, WorldStreamer, visibleSleeperChunks } from '../world/WorldStreamer'
import { sharedSleeperGeometry } from '../world/trackBedPattern'
import { PassingTrainSystem } from '../train/PassingTrainSystem'

// Exercise the production buffer builders without the renderer, asset loader or scenery pools.
function pool(s: number) {
  const spline = new WorldSpline(s)
  spline.recenterOriginImmediate(s)
  const w = Object.assign(Object.create(WorldStreamer.prototype), {
    arms: [], liveRibbonEndS: Infinity,
    spline, pooledRailRibbonGroup: new THREE.Group(), sleeperChunkCache: new Map(),
    sleeperMesh: new THREE.InstancedMesh(sharedSleeperGeometry(), undefined, 3400),
    concreteSleeperMesh: new THREE.InstancedMesh(sharedSleeperGeometry(), undefined, 3400)
  })
  w.pooledRailsMesh = w.allocatePooledRailsMesh()
  w.pooledBallastMesh = w.allocatePooledBallastMesh()
  return { w, spline }
}

describe('Physical track anchoring', () => {
  it.each([378290, 351340])('banks about each track centre at %i m and carries both sleeper rows through a recenter', s => {
    const { w, spline } = pool(s)
    const center = Math.floor(s / CHUNK_LENGTH_M)
    for (const chunk of [center, center + 1]) {
      const a = spline.sampleLocal(s)
      const spacing = evaluateTrack2LateralOffset(s)
      expect(Math.abs(a.right.y)).toBeGreaterThan(0.04)
      w.updateTrackRibbons([a, spline.sampleLocal(s + 2)], s)
      const rails = w.pooledRailsMesh.geometry.getAttribute('position')
      for (let rail = 0; rail < 4; rail++) {
        const target = a.pos.clone().addScaledVector(a.flatRight, rail >= 2 ? spacing : 0)
          .addScaledVector(a.right, (rail % 2 ? 1 : -1) * HALF_GAUGE_M)
        const p = new THREE.Vector3().fromBufferAttribute(rails, rail * 8 + 1)
        const q = new THREE.Vector3().fromBufferAttribute(rails, rail * 8 + 2)
        expect(Math.min(p.y, q.y)).toBeGreaterThan(a.pos.y - 0.22)
        expect(p.lerp(q, 0.5).distanceTo(target)).toBeLessThan(0.0001)
      }
      const passing = Object.create(PassingTrainSystem.prototype)
      const bogie = passing.sampleTrack2Bogie(spline, s, new THREE.Vector3())
      expect(bogie.distanceTo(a.pos.clone().addScaledVector(a.flatRight, spacing))).toBeLessThan(0.0001)
      w.rebuildSleepers(chunk)
      const seat = spline.sampleLocal(Math.round(s / 0.6) * 0.6)
      const targets = [0, spacing].map(lat => seat.pos.clone().addScaledVector(seat.flatRight, lat).addScaledVector(seat.up, -0.17))
      const hits = [0, 0]
      for (const mesh of [w.sleeperMesh, w.concreteSleeperMesh]) {
        const m = new THREE.Matrix4()
        const pos = new THREE.Vector3()
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, m)
          pos.setFromMatrixPosition(m)
          targets.forEach((target, j) => { if (pos.distanceTo(target) < 0.0001) hits[j]++ })
        }
      }
      expect(hits).toEqual([1, 1])
      spline.recenterOriginImmediate(s + 417)
    }
  })

  it('keeps both textured sleeper bands over the bridge after the near boxes fade', () => {
    const { w, spline } = pool(141020)
    const samples = [141020, 141022].map(s => spline.sampleLocal(s))
    expect(samples.every(p => p.viaductFactor > 0.42)).toBe(true)
    w.updateTrackRibbons(samples, 141020)
    const bed = w.pooledBallastMesh
    expect(bed.visible).toBe(true)
    for (const lat of [0, 4.2]) {
      const sample = spline.sampleLocal(141021)
      const ray = new THREE.Raycaster(sample.pos.clone().addScaledVector(sample.flatRight, lat), new THREE.Vector3(0, -1, 0))
      const hit = ray.intersectObject(bed)[0]
      expect(hit.distance).toBeCloseTo(0.2, 2)
    }
  })

  it('keeps the mirrored physical sleepers across every reversing stop within pool capacity', () => {
    for (const st of GLOBAL_STATIONS.filter(x => x.reversal)) {
      const f = terminusFoldForStop(st.stationNumber, getStationStopS(st.stationNumber))!
      for (let i = Math.floor(f.foldS / 60) - 8; i <= Math.ceil(f.throatS / 60) + 8; i++) {
        const chunks = visibleSleeperChunks(i)
        expect(chunks.size).toBeLessThanOrEqual(17)
        for (let m = i * 60 - 420; m < i * 60 + 480; m += 2) {
          if (!chunks.has(Math.floor(canonicalCorridorS(m) / 60))) throw Error('missing bed at ' + m)
        }
      }
    }
  })

  it('never draws a spurious strip from a buffer to the crossover or a back-facing running surface', () => {
    const { w } = pool(480)
    for (const center of [0, 8, 18, 26]) {
      w.rebuildPooledRailRibbonOnly(center)
      for (const mesh of [w.pooledRailsMesh, w.pooledBallastMesh]) {
        const g = mesh.geometry
        const position = g.attributes.position
        const v = (i: number) => new THREE.Vector3().fromBufferAttribute(position, g.index.array[i])
        let maxSpan = 0, minTop = 0
        for (let i = 0; i < g.drawRange.count; i += 3) {
          const a = v(i), b = v(i + 1), c = v(i + 2)
          maxSpan = Math.max(maxSpan, a.distanceTo(c), b.distanceTo(c))
          if (mesh === w.pooledBallastMesh || i % 18 === 6) minTop = Math.min(minTop, b.sub(a).cross(c.sub(a)).y)
        }
        expect(maxSpan).toBeLessThan(20)
        expect(minTop).toBeGreaterThan(-0.001)
      }
    }
  })
})
