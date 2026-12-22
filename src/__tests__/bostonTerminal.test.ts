import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { BufferGeometry, Float32BufferAttribute, Mesh, Raycaster, Vector3 } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { WorldSpline } from '../world/WorldSpline'
import { BUFFER_S } from '../world/boston/BostonDeparture'
import { hasHeroStation } from '../world/stations/stationKits'

// @ts-expect-error offline ESM kit compiler
import { buildKit } from '../../tools/station-refs/lib/kit.mjs'
// @ts-expect-error offline ESM district compiler
import { buildDistrict } from '../../tools/station-refs/lib/districts.mjs'

const id = 'boston-south'
const kit = JSON.parse(readFileSync('public/stations/boston-south.json', 'utf8'))

describe('Boston South terminal and district', () => {
  it('rebuilds the same district without painting the elevated crossing on the ground', () => {
    const card = JSON.parse(readFileSync('docs/landscape/stations/osm/boston-south.json', 'utf8'))
    const mass = JSON.parse(gunzipSync(readFileSync('docs/landscape/stations/osm/boston-south.massing.json.gz')).toString())
    expect(JSON.stringify(buildDistrict(card, mass, buildKit)) === JSON.stringify(kit)).toBe(true)
    expect(kit.roads.some((r: number[]) => r[3] === -1976 && r[4] === 143 && r.at(-1) === -601)).toBe(false)
    // The independent surface lane under the south approach must survive.
    expect(kit.roads.some((r: number[]) => r[3] === -2847 && r[4] === 160 && r.at(-1) === 293)).toBe(true)
  })

  it('separates parking, bus and rail levels and closes the hall behind all thirteen buffers', async () => {
    expect(hasHeroStation(id)).toBe(true)
    const bytes = Uint8Array.from(readFileSync('src/world/boston/boston-terminal.glb'))
    const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer, '')
    scene.updateMatrixWorld(true)
    const hit = (z: number, x: number, y: number, dy = -1) =>
      new Raycaster(new Vector3(x, y, z), new Vector3(0, dy, 0)).intersectObject(scene)[0]?.point.y
    expect(hit(-243.4, 19.7, 0, 1)).toBeGreaterThan(7.5)
    expect(hit(-166, 0, 0, 1)).toBeCloseTo(8.81, 1)
    expect(hit(-166, 0, 20)).toBeCloseTo(10.05, 1)
    expect(hit(65, 0, 15)).toBeCloseTo(10.36, 1)
    expect(hit(65, 0, 25)).toBeCloseTo(18.24, 1)
    expect(hit(-66.41, 29.02, 25)).toBeCloseTo(16.17, 1)
    expect(hit(-250, -80, 40)).toBeCloseTo(17.75, 1)
    expect(hit(150, 20, 40)).toBeCloseTo(29.45, 1)
    expect(hit(225, 0, 40)).toBeCloseTo(29.45, 1)
    const buffers = scene.getObjectsByProperty('isObject3D', true).filter(n => n.name.startsWith('socket_buffer_'))
    expect(kit.rails).toEqual([])
    expect(buffers).toHaveLength(13)
    const steel = scene.getObjectByName('Mullions')!
    const plan = JSON.parse(readFileSync('docs/landscape/stations/arch/boston-south.fold.json', 'utf8'))
    for (let i = 1; i <= 13; i++) {
      const pin = scene.getObjectByName('socket_buffer_' + i)!.getWorldPosition(new Vector3())
      const points = plan.ways[plan.tracks[i-1][0]].points as number[][]
      if (Math.abs(points[0][0] - pin.z) > .01) points.reverse()
      expect(Math.hypot(points[0][0]-pin.z, points[0][1]-pin.x)).toBeLessThan(.01)
      const axis = new Vector3(points[1][1]-pin.x, 0, points[1][0]-pin.z).normalize()
      for (const side of [-1, 1]) {
        const origin = pin.clone().addScaledVector(axis, 1.5)
        origin.x += side * .7525
        origin.y = .25
        const top = new Raycaster(origin, new Vector3(0,-1,0), 0, .3).intersectObject(steel)[0]
        expect(top?.distance, 'track ' + i + ' side ' + side).toBeCloseTo(.25, 2)
      }
    }
    expect(scene.getObjectByName('socket_buffer_4')!.getWorldPosition(new Vector3()).z).toBeCloseTo(115.96, 2)
  })

  it('keeps both running heads and the model wheel flanges clear at the track 3 junction', async () => {
    const bytes = Uint8Array.from(readFileSync('src/world/boston/boston-terminal.glb'))
    const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer, '')
    const spline = new WorldSpline(BUFFER_S)
    spline.bostonDeparture = true
    scene.position.y = spline.sampleLocal(BUFFER_S).worldPos.y
    scene.updateMatrixWorld(true)
    const steel = scene.getObjectByName('Mullions') as Mesh
    // Keep complete triangles crossing the test window, including long near-horizontal spans.
    const g = steel.geometry
    const pos = Array.from({ length: g.attributes.position.count }, (_, i) =>
      new Vector3().fromBufferAttribute(g.attributes.position, i).applyMatrix4(steel.matrixWorld))
    const xyz: number[] = []
    const indices = g.index!.array
    for (let i = 0; i < indices.length; i += 3) {
      const tri = [pos[indices[i]], pos[indices[i+1]], pos[indices[i+2]]]
      if (tri.every(p => p.z < -191) || tri.every(p => p.z > -148) ||
          tri.every(p => p.x < -4) || tri.every(p => p.x > 6)) continue
      for (const p of tri) xyz.push(p.x, p.y, p.z)
    }
    const local = new Mesh(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(xyz, 3)), steel.material)
    const ray = new Raycaster()
    ray.far = .45
    let worst = 0, flange = Infinity
    for (let cm = 26500; cm <= 30500; cm++) {
      const f = spline.sampleLocal(BUFFER_S - cm / 100)
      for (const side of [-1, 1]) {
        const top = (x: number) => {
          ray.set(f.pos.clone().addScaledVector(f.left, side*x).addScaledVector(f.up, .25), f.up.clone().negate())
          return ray.intersectObject(local)[0]?.distance
        }
        for (const x of [.733, .7525, .77]) worst = Math.max(worst, Math.abs((top(x) ?? Infinity)-.25))
        // Inner flange from build_train.py. Empty space is valid here, never at a rail head.
        for (const x of [.6375, .6455, .6615, .6755]) flange = Math.min(flange, (top(x) ?? Infinity)-.25)
      }
    }
    expect(worst).toBeLessThan(.005)
    expect(flange).toBeGreaterThan(.034)
    expect(flange).toBeLessThan(.05)
  }, 20_000)
})
