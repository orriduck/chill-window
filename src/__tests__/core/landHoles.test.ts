import { expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { ConcentricTerrainSystem } from '../../world/ConcentricTerrainSystem'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { terminusFoldForStop } from '../../world/terminus'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'

it('has land under the return of a terminus when the train has left it', () => {
  const idx = getStationIndexById('zurich-hb'), stop = getStationStopS(idx), fold = terminusFoldForStop(idx, stop)!
  for (const past of [300, 420, 540, 720]) {
    const s = stop + past, chunk = Math.floor(s / 60), min = (chunk - 12) * 60, max = (chunk + 24) * 60
    const spline = new WorldSpline(s), surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(s)
    const rings = new ConcentricTerrainSystem(spline, surface, new THREE.MeshStandardMaterial())
    rings.rebuildAround(s, spline.sampleLocal(s).worldPos, min, max)
    rings.group.updateMatrixWorld(true)
    const ring1 = rings.group.children[0] as THREE.Mesh, down = new THREE.Vector3(0, -1, 0)
    // Ring 0 draws the inbound line from `min` on and the outbound line from the end of the return.
    for (let at = fold.foldS + 8; at < fold.throatS; at += 12) {
      if (2 * fold.foldS - at > min) continue
      const { pos, flatRight } = spline.sampleLocal(at)
      for (const lat of [-120, -60, 0, 60, 120]) {
        const ray = new THREE.Raycaster(new THREE.Vector3(pos.x + flatRight.x * lat, pos.y + 200, pos.z + flatRight.z * lat), down)
        expect(ray.intersectObject(ring1).length, `train ${past} m, land ${at - stop} m, ${lat} m beside`).toBeGreaterThan(0)
      }
    }
    rings.dispose()
  }
}, 60_000)

it('has land on the line before and behind the near ground', () => {
  for (const s of [60_000, 2_000_040, 20_000_040]) {
    const min = s - 720, max = s + 1440, spline = new WorldSpline(s), surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(s)
    const rings = new ConcentricTerrainSystem(spline, surface, new THREE.MeshStandardMaterial())
    rings.rebuildAround(s, spline.sampleLocal(s).worldPos, min, max)
    rings.group.updateMatrixWorld(true)
    const down = new THREE.Vector3(0, -1, 0)
    for (const at of [min - 300, min - 30, max + 30, max + 300, max + 900]) for (const lat of [-120, 0, 120]) {
      const { pos, flatRight } = spline.sampleLocal(at)
      const ray = new THREE.Raycaster(new THREE.Vector3(pos.x + flatRight.x * lat, pos.y + 3000, pos.z + flatRight.z * lat), down)
      expect(ray.intersectObject(rings.group, true).length, `train ${s} m, land ${at - s} m, ${lat} m beside`).toBeGreaterThan(0)
    }
    rings.dispose()
  }
}, 60_000)

it('keeps land under the headhouse and forecourt beyond the buffers at Gare du Palais', () => {
  const stop = getStationStopS(getStationIndexById('quebec-city'))
  const spline = new WorldSpline(stop), surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(stop)
  const rings = new ConcentricTerrainSystem(spline, surface, new THREE.MeshStandardMaterial())
  const { worldPos, pos, tangent, flatRight } = spline.sampleLocal(stop)
  rings.rebuildAround(stop, worldPos, stop - 720, stop + 1440)
  rings.group.updateMatrixWorld(true)
  const ring = rings.group.children[0] as THREE.Mesh
  for (const along of [26, 32, 40, 48, 60, 90, 150, 230, 470]) {
    for (const side of [-60, 0, 60]) {
      const eye = pos.clone().addScaledVector(tangent, along).addScaledVector(flatRight, side)
      eye.y += 200
      const ray = new THREE.Raycaster(eye, new THREE.Vector3(0, -1, 0))
      const hits = ray.intersectObject(ring)
      expect(hits.length, `ground at ${along}, ${side}`).toBeGreaterThan(0)
      // The terminal apron is level. A recessed triangle still registers a hit.
      if (along <= 60) expect(hits[0].point.y).toBeGreaterThan(pos.y - 1)
    }
  }
  rings.dispose()
})
