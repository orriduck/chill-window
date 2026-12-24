import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { Mesh, Raycaster, Vector3 } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

async function hero(id: string) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const bytes = readFileSync(`public/stations/${id}.hero.glb`)
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
  scene.updateMatrixWorld(true)
  return scene
}

it('shows seven separated window bays on each end of New Haven Union from the approaches', async () => {
  const building = await hero('new-haven-union')
  for (const sign of [-1, 1]) {
    const ray = new Raycaster(new Vector3(0, 9, sign * 60), new Vector3(0, 0, -sign), 0, 20)
    let bays = 0, gap = 0
    for (let x = 21; x < 51; x += .2) {
      ray.ray.origin.x = x
      const hit = ray.intersectObject(building)[0]?.object
      if (hit instanceof Mesh && hit.material.name === 'new_haven_glass') {
        if (gap > .5) bays++
        gap = 0
      } else gap += .2
    }
    expect(bays).toBe(7)
  }
})

it('meets the two New Haven drop-off crossings with lowered kerbs and glazed entrances', async () => {
  const station = await hero('new-haven-union')
  for (const [along, left, crossing, kerb] of [[-16.3, 48.3, -16.6, 54.45], [16.6, 49.1, 16.3, 55.07]]) {
    const door = new Raycaster(new Vector3(left + 2, .62, along + .45), new Vector3(-1, 0, 0), 0, 3)
    const face = door.intersectObject(station)[0]?.object
    expect(face instanceof Mesh && face.material.name).toBe('new_haven_glass')
    const down = new Raycaster(new Vector3(kerb, 1, crossing), new Vector3(0, -1, 0), 0, 2)
    const laneTop = -.217
    expect(Math.abs(down.intersectObject(station)[0].point.y - laneTop)).toBeLessThan(.04)
    down.ray.origin.x -= 1.5
    expect(down.intersectObject(station)[0].point.y).toBeCloseTo(-.1, 2)
  }
})

it('keeps the curved Providence pier inside the island with walking room on both sides', async () => {
  const station = await hero('providence')
  const mid = -4.38
  for (const side of [-1, 1]) {
    const ray = new Raycaster(new Vector3(mid + side * 2.7, 2.5, -80), new Vector3(-side, 0, 0), 0, 5.4)
    const aisle = ray.intersectObject(station)[0].distance
    expect(aisle).toBeGreaterThan(2)
    expect(aisle).toBeLessThan(2.3)
    ray.ray.origin.z += .32
    expect(ray.intersectObject(station)[0].distance).toBeGreaterThan(aisle + .07)
  }
})
