import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { Mesh, Raycaster, Triangle, Vector3 } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { LANDMARKS } from '../../generated/lines/osceola-galesburg/landmarks'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { curveLandmarkAlongSpline } from '../../world/stations/LegTowns'
import { WorldSpline } from '../../world/WorldSpline'

async function bridge(leg: string, id: string) {
  const bytes = readFileSync(`src/generated/lines/${leg}/landmarks/${id}.glb`)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
  scene.updateMatrixWorld(true)
  return scene
}

it('leaves cross-river views through both Hell Gate portals at seated eye height', async () => {
  const scene = await bridge('penn-new-haven', 'hell-gate-bridge')
  for (const z of [-163.5, 163.5]) {
    for (const side of [-1, 1]) {
      const ray = new Raycaster(new Vector3(0, 2, z), new Vector3(side, 0, 0), 0, 25)
      expect(ray.intersectObject(scene)).toHaveLength(0)
    }
  }
})

it('carries the Bear Mountain roadway beyond the river tile edge to the west tower', async () => {
  const scene = await bridge('poughkeepsie-penn', 'bear-mountain-bridge')
  for (let x = -224; x >= -507; x -= 3) {
    const ray = new Raycaster(new Vector3(x, 53, 0), new Vector3(0, -1, 0), 0, 3)
    expect(ray.intersectObject(scene)[0]?.point.y, `road at ${x} m`).toBeCloseTo(51, 0)
  }
})

async function burlington() {
  await loadScapes()
  const lift = LANDMARKS.find(l => l.id === 'burlington-mississippi-lift-bridge')!
  const stop = getStationStopS(getStationIndexById('osceola'))
  const s = stop + legLineAt(stop + lift.pastM, 0)!.toGame(lift.pastM)
  const spline = new WorldSpline(s)
  const scene = await bridge('osceola-galesburg', lift.id)
  const mid = spline.sampleLocal(s)
  if (lift.followTrack) curveLandmarkAlongSpline(scene, spline, s, new Vector3())
  else {
    scene.position.copy(mid.worldPos)
    scene.rotation.y = Math.atan2(mid.tangent.x, mid.tangent.z)
  }
  scene.updateMatrixWorld(true)
  return { scene, spline, s }
}

it('keeps the Burlington lift tower outside the passenger car on the Iowa bend', async () => {
  const { scene, spline, s } = await burlington()
  const p = spline.sampleLocal(s - 103)
  const ray = new Raycaster(p.worldPos.clone().add(new Vector3(0, 2, 0)), p.flatLeft, 0, 8)
  const post = ray.intersectObject(scene)[0]
  expect(post?.distance).toBeGreaterThan(3)
})

it('preserves slender handrails and stair treads when the Burlington steelwork bends', async () => {
  const { scene } = await burlington()
  const face = new Triangle()
  let flat = 0
  scene.traverse(obj => {
    if (!(obj instanceof Mesh)) return
    const { index, attributes } = obj.geometry
    for (let i = 0; i < index.count; i += 3) {
      face.a.fromBufferAttribute(attributes.position, index.getX(i))
      face.b.fromBufferAttribute(attributes.position, index.getX(i + 1))
      face.c.fromBufferAttribute(attributes.position, index.getX(i + 2))
      if (face.getArea() < 1e-7) flat++
    }
  })
  expect(flat).toBe(0)
})
