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

async function roadScene(file: 'district' | 'corridor') {
  const { readFile } = await import('node:fs/promises')
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js')
  const bytes = await readFile(new URL('../world/boston/boston-' + file + '.glb', import.meta.url))
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
    Uint8Array.from(bytes).buffer, ''
  )
  scene.updateMatrixWorld(true)
  return scene
}

it('keeps three distinct South Bay decks above the train and the buried I-90 crossing clear', async () => {
  const scene = await roadScene('corridor')
  const spline = new WorldSpline(SOUTH_S)
  spline.bostonDeparture = true
  scene.position.y = spline.sampleLocal(SOUTH_S).worldPos.y
  scene.updateMatrixWorld(true)
  const bridge = scene.getObjectByName('Frontage_Road')!
  expect(bridge).toBeDefined()
  const ray = new T.Raycaster()
  for (const x of [-2, -1, 0, 1, 2]) {
    let minimum = Infinity
    for (let d = 580; d <= 700; d += .25) {
      const f = spline.sampleLocal(SOUTH_S - d)
      ray.set(f.pos.clone().addScaledVector(f.flatLeft, x), f.up)
      const hit = ray.intersectObject(bridge)[0]
      if ([586.5, 643, 667, 698].includes(d)) expect(hit).toBeUndefined()
      if ([623, 656, 680].includes(d)) expect(hit).toBeDefined()
      if (hit && d > 643) expect(hit.distance).toBeGreaterThan(8)
      if (hit) minimum = Math.min(minimum, hit.distance)
    }
    // Inventory clearance is the lower bound across the whole structure.
    // The unmeasured local rail grade must not be inferred from that value.
    expect(minimum).toBeGreaterThan(6.27)
    expect(minimum).toBeLessThan(8.5)
  }
})

it('joins the South Bay decks to the skewed district ribbons with paint facing the road user', async () => {
  const [corridor, district] = await Promise.all([roadScene('corridor'), roadScene('district')])
  const bridge = corridor.getObjectByName('Frontage_Road') as T.Mesh
  const roads = [bridge]
  district.traverse(o => { if (o instanceof T.Mesh && o.name.includes('_roads')) roads.push(o) })
  // Look below I-93 where Broadway opens onto two ramps. The upper roadway
  // would otherwise mask even a missing section of the lower one.
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, 1.22)
  for (const [x, z, skew] of [[148.4, -800, .267], [178.5, -1410, .022], [65.5, -312.4, .107]]) {
    for (const u of [-4, 0, 4]) {
      let previous = 0
      for (const dz of [-.16, -.06, -.02, 0, .02, .06, .16]) {
        ray.ray.origin.set(x + u, 1, z + u * skew + dz)
        const hit = ray.intersectObjects(roads, false)[0]
        expect(hit).toBeDefined()
        if (previous) expect(Math.abs(hit.distance - previous)).toBeLessThan(.06)
        previous = hit.distance
      }
    }
  }
  const { color, normal } = bridge.geometry.attributes
  const n = new T.Vector3()
  let paint = 0
  for (let i = 0; i < color.count; i++) {
    if (color.getX(i) < .92 || color.getZ(i) > .90) continue
    n.fromBufferAttribute(normal, i).transformDirection(bridge.matrixWorld)
    expect(n.y).toBeGreaterThan(.9)
    paint++
  }
  expect(paint).toBeGreaterThan(0)
})

it('keeps the eastbound I-90 rim grounded without painting the recessed approach over the surface', async () => {
  const [corridor, district] = await Promise.all([roadScene('corridor'), roadScene('district')])
  const roads: T.Mesh[] = []
  district.traverse(o => { if (o instanceof T.Mesh && o.name.includes('_roads')) roads.push(o) })
  const edge = corridor.getObjectByName('Frontage_Road')!
  const ray = new T.Raycaster()
  const down = new T.Vector3(0, -1, 0)
  const at = (s: number, t: number) =>
    new T.Vector3(146.04861 + .97041582 * s + .24143971 * t, 4, -536.038 - .24143971 * s + .97041582 * t)
  for (let t = -9.4; t < 6.85; t += .25) {
    const p = at(-1.4 + .029 * t, t)
    ray.set(p, down)
    const crest = ray.intersectObject(edge)[0].point.y
    expect(crest).toBeGreaterThan(2.43)
    expect(crest).toBeLessThan(2.53)
    ray.set(p.setY(-1), new T.Vector3(0, 1, 0))
    expect(ray.intersectObject(edge)[0].point.y).toBeLessThan(-.30)
    // Ramp ends about 0.16 m behind the rim. The strip between the two
    // may have plain ground but must have no road-level asphalt or paint.
    ray.set(at(-3.32 + .029 * t, t), down)
    expect(ray.intersectObjects(roads, false)[0].point.y).toBeCloseTo(-.077, 2)
    ray.set(at(-3.16 + .029 * t, t), down)
    const gap = ray.intersectObjects(roads, false)[0]
    if (gap) expect(gap.point.y).toBeLessThan(-.18)
  }
  for (const s of [0, 2, 4]) {
    ray.set(at(s, 0), down)
    expect(ray.intersectObjects([...roads, edge])).toHaveLength(0)
  }
  // Preserve the adjacent ramp, the trackside ground and the other arm's
  // crossing setback at the split. Dropping the whole row shifts it 2.5 m.
  for (const [p, height] of [
    [at(-7, 0), -.077], [new T.Vector3(149.27, 4, -557.4), -.115],
    [new T.Vector3(310, 4, -557.6), -.077], [new T.Vector3(346, 4, -564), -.069],
  ] as const) {
    ray.set(p, down)
    expect(ray.intersectObjects(roads, false)[0].point.y).toBeCloseTo(height, 3)
  }
})
