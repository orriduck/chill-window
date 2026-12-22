import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import * as T from 'three/webgpu'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { SOUTH_S } from '../world/boston/BostonDeparture'
import { WorldSpline } from '../world/WorldSpline'

async function campusScene() {
  const bytes = await readFile(new URL('../world/boston/boston-terminal.glb', import.meta.url))
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
    Uint8Array.from(bytes).buffer, ''
  )
  const spline = new WorldSpline(SOUTH_S)
  spline.bostonDeparture = true
  scene.position.y = spline.sampleLocal(SOUTH_S).worldPos.y
  scene.updateMatrixWorld(true)
  return { spline, scene }
}

it('keeps the Snell cut edge outside the ballast and the two unsurveyed spans clear', async () => {
  const { spline, scene } = await campusScene()
  const screen = scene.getObjectByName('NEC_Snell_screen')!
  const ray = new T.Raycaster()
  for (let d = 3392; d <= 3498; d++) {
    const f = spline.sampleLocal(SOUTH_S - d)
    ray.set(f.worldPos.clone().addScaledVector(f.up, 2.5), f.flatLeft)
    const hit = ray.intersectObject(screen)[0]
    expect(hit.distance).toBeGreaterThan(11.4)
    expect(hit.distance).toBeLessThan(13)
    expect(hit.face!.normal.clone().transformDirection(hit.object.matrixWorld).dot(f.flatLeft)).toBeLessThan(-.98)
    ray.set(hit.point.clone().addScaledVector(f.flatLeft, .2).addScaledVector(f.up, 5), f.up.clone().negate())
    const cap = ray.intersectObject(screen)[0]
    expect(cap.point.y - f.worldPos.y).toBeGreaterThan(5.4)
    expect(cap.point.y - f.worldPos.y).toBeLessThan(6)
  }
  for (const d of [3516.5, 3534.5]) {
    const f = spline.sampleLocal(SOUTH_S - d)
    for (const x of [-4.45, 0, 4.45]) {
      ray.set(f.worldPos.clone().addScaledVector(f.flatLeft, x), f.up)
      expect(ray.intersectObject(scene)).toHaveLength(0)
    }
  }
})

it('joins the campus approach to Snell outside the tracks and preserves both switchback levels', async () => {
  const { spline, scene } = await campusScene()
  const edge = scene.getObjectByName('NEC_Campus_edge')!
  const wall = scene.getObjectByName('NEC_Snell_screen')!
  const ray = new T.Raycaster()
  let last = 0
  for (let d = 3292; d <= 3392; d += .25) {
    const f = spline.sampleLocal(SOUTH_S - d)
    ray.set(f.worldPos.clone().addScaledVector(f.up, 2.5), f.flatLeft)
    const hit = ray.intersectObjects([edge, wall])[0]
    expect(hit.distance).toBeGreaterThan(10.9)
    expect(hit.distance).toBeLessThan(12.1)
    if (last) expect(Math.abs(hit.distance - last)).toBeLessThan(.05)
    last = hit.distance
    expect(hit.face!.normal.clone().transformDirection(hit.object.matrixWorld).dot(f.flatLeft)).toBeLessThan(-.98)
  }
  function height(d: number, offset: number) {
    const f = spline.sampleLocal(SOUTH_S - d)
    ray.set(f.worldPos.clone().addScaledVector(f.flatLeft, offset).addScaledVector(f.up, 10), f.up.clone().negate())
    const hit = ray.intersectObjects([edge, wall])[0]
    return hit ? 10 - hit.distance : undefined
  }
  expect(height(3361, 0)).toBeUndefined()
  expect(height(3361, 10)).toBeUndefined()
  expect(height(3326.5, 13.2)).toBeCloseTo(height(3326.5, 15.8)!, 1)
  expect(height(3356, 13.2)).toBeCloseTo(5.52, 1)
  expect(height(3356, 15.8)).toBeCloseTo(1.43, 1)
  expect(height(3361, 23)).toBeCloseTo(.93, 1)
  for (const x of [14.5, 17, 18.5]) {
    expect(height(3389.9, x)).toBeCloseTo(height(3390.1, x)!, 1)
  }
})
