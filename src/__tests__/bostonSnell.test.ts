import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import * as T from 'three/webgpu'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { SOUTH_S } from '../world/boston/BostonDeparture'
import { BOGIE_OFFSET_Z, CARRIAGE_FLOOR_Y } from '../train/CarriageBuilder'
import { StationManager } from '../stations/StationBuilder'
import { WorldSpline } from '../world/WorldSpline'

async function campusScene() {
  const bytes = await readFile(new URL('../world/boston/boston-corridor.glb', import.meta.url))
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

async function loungeWindow(spline: WorldSpline, distance: number) {
  const cabBytes = await readFile(new URL('../../public/models/train/coach-lounge.glb', import.meta.url))
  const { scene: cab } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
    Uint8Array.from(cabBytes).buffer, ''
  )
  const s = SOUTH_S - distance
  const a = spline.sampleLocal(s - BOGIE_OFFSET_Z).worldPos
  const b = spline.sampleLocal(s + BOGIE_OFFSET_Z).worldPos
  cab.position.lerpVectors(a, b, .5)
  cab.lookAt(b)
  cab.updateMatrixWorld(true)
  const camera = new T.PerspectiveCamera(54, 1.6, .1, 10000)
  const seat = (x: number, y: number, z: number) => cab.localToWorld(new T.Vector3(x, CARRIAGE_FLOOR_Y + y, z))
  camera.position.copy(seat(.75, 1.39, -.8))
  camera.lookAt(seat(1.93, .77, 1.02))
  camera.updateMatrixWorld(true)
  const glass = ['window_left', 'window_right'].map(k => cab.getObjectByName(k)!)
  return { camera, glass }
}

it('keeps 40 Terrace Street outside the cut and aligned with the rear-facing lounge window', async () => {
  const { spline, scene } = await campusScene()
  const house = scene.getObjectByName('NEC_Terrace_40') as T.Mesh
  expect(house.material).toMatchObject({ name: 'sandstone_warm', vertexColors: true })
  const bounds = new T.Box3().setFromObject(house, true)
  // The lowest of 288 perimeter samples on the existing corridor terrain was +5.21 m.
  expect(bounds.min.y - scene.position.y).toBeLessThan(5.2)
  expect(bounds.max.y - scene.position.y).toBeCloseTo(23.36, 2)
  const ray = new T.Raycaster()
  for (let d = 4566; d <= 4581; d++) {
    const f = spline.sampleLocal(SOUTH_S - d)
    ray.set(f.worldPos.clone().addScaledVector(f.up, 10), f.flatLeft)
    const face = ray.intersectObject(house)[0]
    expect(face).toBeDefined()
    expect(face.distance).toBeGreaterThan(36)
    expect(face.distance).toBeLessThan(43)
  }
  // Release +500.01 s. Test two rays through the actual coach glass, without
  // claiming that geometry alone resolves foliage, alpha tests or lighting.
  const { camera, glass } = await loungeWindow(spline, 4606.9)
  for (const [x, y, distance] of [[256, 20, 48.12], [358, 20, 46.83]]) {
    ray.setFromCamera(new T.Vector2((x + .5) / 640 - 1, 1 - (y + .5) / 400), camera)
    const pane = ray.intersectObjects(glass)[0]
    expect(pane).toBeDefined()
    expect(pane.distance).toBeLessThan(1.3)
    const wall = ray.intersectObject(house)[0]
    expect(wall).toBeDefined()
    expect(Math.abs(wall.distance - distance)).toBeLessThan(.5)
    expect(wall.face!.normal.clone().transformDirection(house.matrixWorld).dot(ray.ray.direction)).toBeLessThan(-.5)
  }
})

it('keeps the Lamartine park wall between the window and the shared path, clear of both rail corridors', async () => {
  const { spline, scene } = await campusScene()
  const edge = scene.getObjectByName('NEC_Lamartine_edge') as T.Mesh
  expect(edge.material).toMatchObject({ name: 'concrete_arch', vertexColors: true })
  const ray = new T.Raycaster()
  let previous = 0
  for (let d = 5680.25; d < 5745; d += .25) {
    const f = spline.sampleLocal(SOUTH_S - d)
    ray.set(f.worldPos.clone().addScaledVector(f.up, 2.5), f.flatLeft)
    const wall = ray.intersectObject(edge)[0]
    expect(wall.distance).toBeGreaterThan(11.7)
    expect(wall.distance).toBeLessThan(13)
    expect(wall.face!.normal.clone().transformDirection(edge.matrixWorld).dot(f.flatLeft)).toBeLessThan(-.98)
    if (previous) expect(Math.abs(wall.distance - previous)).toBeLessThan(.04)
    previous = wall.distance
    // Vertical rays across the cap, bank and pavement must see one continuous
    // upper skin. The line-side track and the Orange Line remain open above.
    const height = (offset: number) => {
      ray.set(f.worldPos.clone().addScaledVector(f.flatLeft, offset).addScaledVector(f.up, 10), f.up.clone().negate())
      return ray.intersectObject(edge).map(hit => 10 - hit.distance)
    }
    for (const x of [0, 6, 10.4]) expect(height(x)).toHaveLength(0)
    const cap = height(wall.distance + .2)
    expect(cap).toHaveLength(1)
    expect(cap[0]).toBeGreaterThan(5.6)
    for (const x of [15, 18.9, 19.8]) {
      const path = height(x)
      expect(path).toHaveLength(1)
      expect(path[0]).toBeGreaterThan(4.9)
      expect(path[0]).toBeLessThan(cap[0])
    }
  }
  // Same seat as Terrace. These are optical geometry checks, not GPU visibility.
  for (const d of [5700.18, 5712.77, 5725.35, 5737.91]) {
    const { camera, glass } = await loungeWindow(spline, d)
    for (const x of [256, 358]) {
      ray.setFromCamera(new T.Vector2((x + .5) / 640 - 1, 1 - 120.5 / 400), camera)
      expect(ray.intersectObjects(glass)[0].distance).toBeLessThan(1)
      const wall = ray.intersectObject(edge)[0]
      expect(wall.distance).toBeGreaterThan(13)
      expect(wall.distance).toBeLessThan(16)
    }
  }
})

it('carries the authored Terrace and Lamartine tints through the two hero color factors', async () => {
  const { spline, scene } = await campusScene()
  const manager = new StationManager(spline)
  const release = manager.bindHeroStationGlb('boston-south', scene)
  const ray = new T.Raycaster()
  try {
    const part = (name: string) => {
      const mesh = scene.getObjectByName(name) as T.Mesh<T.BufferGeometry, T.MeshStandardNodeMaterial>
      const mat = mesh.material
      expect(mat).toMatchObject({ vertexColors: true, transparent: false, depthWrite: true })
      // The hero's explicit colorNode and Three's vertexColors both apply COLOR_0.
      const colors = new Set<T.Node>()
      mat.colorNode!.traverse(node => { if ('isVertexColorNode' in node) colors.add(node) })
      expect(colors.size).toBe(1)
      return mesh
    }
    const house = part('NEC_Terrace_40')
    const edge = part('NEC_Lamartine_edge')
    const faceColors = (mesh: T.Mesh) => {
      const { a, b, c } = ray.intersectObject(mesh)[0].face!
      return [a, b, c].map(i => {
        const color = new T.Color().fromBufferAttribute(mesh.geometry.getAttribute('color'), i)
        return color.multiply(color).convertLinearToSRGB().toArray()
      })
    }
    const expectTint = (mesh: T.Mesh, target: number[]) => {
      for (const rgb of faceColors(mesh)) {
        rgb.forEach((v, i) => expect(Math.abs(v - target[i])).toBeLessThan(.008))
      }
    }
    const side = spline.sampleLocal(SOUTH_S - 4573)
    ray.set(side.worldPos.clone().addScaledVector(side.up, 9.5), side.flatLeft)
    expectTint(house, [.43, .235, .17])
    ray.set(scene.localToWorld(new T.Vector3(2372, 30, -3216)), new T.Vector3(0, -1, 0))
    expectTint(house, [.30, .30, .29])

    const cut = spline.sampleLocal(SOUTH_S - 5712.5)
    ray.set(cut.worldPos.clone().addScaledVector(cut.up, 2.5), cut.flatLeft)
    const reds = faceColors(edge).map(([red]) => red)
    expect(Math.min(...reds)).toBeCloseTo(.68, 2)
    expect(Math.max(...reds)).toBeCloseTo(.75, 2)
    const above = cut.worldPos.clone().addScaledVector(cut.up, 10)
    ray.set(above.clone().addScaledVector(cut.flatLeft, 15), cut.up.clone().negate())
    expectTint(edge, [.37, .41, .26])
    ray.set(above.clone().addScaledVector(cut.flatLeft, 19), cut.up.clone().negate())
    expectTint(edge, [.31, .32, .33])
  } finally {
    release()
    manager.dispose()
  }
})

it('puts the Broadway ramp and I-93 NB behind the rear lounge glass at successive South Bay positions', async () => {
  const { spline, scene } = await campusScene()
  const road = scene.getObjectByName('Frontage_Road') as T.Mesh
  expect(road.material).toMatchObject({ name: 'concrete_arch', vertexColors: true })
  const ray = new T.Raycaster()
  // Approximate release +150, +156 and +162 seconds. Geometry only, without
  // vegetation alpha tests, wet reflections or a claim about rendered pixels.
  for (const [d, x, y, depth] of [[639.79, 256, 120, 53.69], [666.62, 256, 120, 63.29], [693.44, 358, 140, 86.29]]) {
    const { camera, glass } = await loungeWindow(spline, d)
    ray.setFromCamera(new T.Vector2((x + .5) / 640 - 1, 1 - (y + .5) / 400), camera)
    const pane = ray.intersectObjects(glass)[0]
    expect(pane.distance).toBeLessThan(1)
    const hit = ray.intersectObject(road)[0]
    expect(hit).toBeDefined()
    expect(Math.abs(hit.distance - depth)).toBeLessThan(1)
  }
})

it('puts the exposed eastbound connector edge behind the default lounge pane across the curve', async () => {
  const { spline, scene } = await campusScene()
  const road = scene.getObjectByName('Frontage_Road')!
  const ray = new T.Raycaster()
  // Distances after release at +169, +170, +171 and +175 s. The road below
  // the lip is not a sight target. These are geometry checks only.
  for (const [d, x, y, depth] of [
    [724.73, 204, 208, 28.36], [729.20, 300, 196, 31.12],
    [733.67, 372, 214, 34.35], [751.55, 580, 190, 47.73],
  ]) {
    const { camera, glass } = await loungeWindow(spline, d)
    ray.setFromCamera(new T.Vector2((x + .5) / 640 - 1, 1 - (y + .5) / 400), camera)
    expect(ray.intersectObjects(glass)[0].distance).toBeLessThan(1.3)
    const hit = ray.intersectObject(road)[0]
    expect(Math.abs(hit.distance - depth)).toBeLessThan(.75)
    const p = scene.worldToLocal(hit.point)
    expect(p.y).toBeGreaterThan(.5)
    expect(p.y).toBeLessThan(2.4)
    expect(.97041582 * (p.x - 146.04861) - .24143971 * (p.z + 536.038)).toBeCloseTo(-1, 0)
  }
})
