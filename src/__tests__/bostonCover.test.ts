import { expect, it } from 'vitest'
import * as T from 'three/webgpu'
import { SOUTH_S } from '../world/boston/BostonDeparture'
import { WorldSpline } from '../world/WorldSpline'
import { buildMountainTunnelSegment, createStructureMaterials } from '../world/WorldStructures'
import { BOGIE_OFFSET_Z, CARRIAGE_FLOOR_Y } from '../train/CarriageBuilder'

it('keeps the NEC right wall visible from the lounge and the street without closing the uncovered gap', () => {
  const spline = new WorldSpline(SOUTH_S)
  spline.bostonDeparture = true
  const mats = createStructureMaterials(null, new T.MeshStandardNodeMaterial(), new T.MeshStandardNodeMaterial())
  expect(mats.concreteMat.side).toBe(T.FrontSide)
  const camera = new T.PerspectiveCamera(54, 1.6, .1, 10000)
  const ray = new T.Raycaster()
  // Distances measured from release, not from the track 4 buffer.
  for (const distance of [1779.46, 1973, 2040.09, 2438.07, 2835.5, 4122.86, 5208, 3348]) {
    const s = SOUTH_S - distance
    const sample = spline.sampleLocal(s)
    const covered = distance !== 3348
    expect(sample.tunnelFactor).toBe(covered ? 1 : 0)
    const root = new T.Group()
    for (let chunk = Math.floor(s / 60); chunk <= Math.floor(s / 60) + 1; chunk++) {
      const samples = Array.from({ length: 21 }, (_, i) => spline.sampleLocal(chunk * 60 + i * 3))
      root.add(buildMountainTunnelSegment(samples, mats, null, true))
    }
    // Include a scene rebase. Transform face normals before comparing with the camera.
    root.position.copy(sample.pos).negate()
    root.updateMatrixWorld(true)
    const walls: T.Mesh[] = []
    root.traverse(o => { if (o instanceof T.Mesh && o.material === mats.concreteMat) walls.push(o) })
    const a = spline.sampleLocal(s - BOGIE_OFFSET_Z).pos
    const b = spline.sampleLocal(s + BOGIE_OFFSET_Z).pos
    const center = b.clone().add(a).multiplyScalar(.5).add(root.position)
    const forward = b.clone().sub(a).normalize()
    const right = new T.Vector3().crossVectors(sample.up, forward).normalize()
    // The unpanned lounge faces car 01, opposite the direction of travel.
    const seat = (x: number, y: number, z: number) =>
      center.clone().addScaledVector(right, x).addScaledVector(sample.up, CARRIAGE_FLOOR_Y + y).addScaledVector(forward, z)
    camera.position.copy(seat(.75, 1.39, -.8))
    camera.lookAt(seat(1.93, .77, 1.02))
    camera.updateMatrixWorld(true)
    for (const x of [-.6, -.3, 0]) {
      ray.setFromCamera(new T.Vector2(x, 0), camera)
      const hit = ray.intersectObjects(walls, false)[0]
      if (!covered) {
        expect(hit).toBeUndefined()
        continue
      }
      expect(hit.distance).toBeGreaterThan(3)
      expect(hit.distance).toBeLessThan(5.4)
      expect(hit.face!.normal.clone().transformDirection(hit.object.matrixWorld).dot(right)).toBeLessThan(-.98)
    }
    ray.set(seat(7, 1.39, 0), right.clone().negate())
    const outer = ray.intersectObjects(walls, false)[0]
    if (covered) {
      expect(outer.distance).toBeCloseTo(3.55, 0)
      expect(outer.face!.normal.clone().transformDirection(outer.object.matrixWorld).dot(right)).toBeGreaterThan(.98)
    } else expect(outer).toBeUndefined()
  }
})

it('carries Frontage Road over the local train envelope and leaves the I-90 crossing underneath', async () => {
  const { readFile } = await import('node:fs/promises')
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js')
  const bytes = await readFile(new URL('../world/boston/boston-terminal.glb', import.meta.url))
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
    Uint8Array.from(bytes).buffer, ''
  )
  const spline = new WorldSpline(SOUTH_S)
  spline.bostonDeparture = true
  scene.position.y = spline.sampleLocal(SOUTH_S).worldPos.y
  scene.updateMatrixWorld(true)
  const bridge = scene.getObjectByName('Frontage_Road')!
  expect(bridge).toBeDefined()
  const ray = new T.Raycaster()
  for (const x of [-2, -1, 0, 1, 2]) {
    let minimum = Infinity
    for (let d = 580; d <= 650; d += .25) {
      const f = spline.sampleLocal(SOUTH_S - d)
      ray.set(f.pos.clone().addScaledVector(f.flatLeft, x), f.up)
      const hit = ray.intersectObject(bridge)[0]
      if (d === 586.5) expect(hit).toBeUndefined()
      if (d === 623) expect(hit).toBeDefined()
      if (hit) minimum = Math.min(minimum, hit.distance)
    }
    // Inventory clearance is the lower bound across the whole structure.
    // The unmeasured local rail grade must not be inferred from that value.
    expect(minimum).toBeGreaterThan(6.27)
    expect(minimum).toBeLessThan(8.5)
  }
})
