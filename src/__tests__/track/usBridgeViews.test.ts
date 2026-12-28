import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { Mesh, Raycaster, Triangle, Vector3 } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { LANDMARKS } from '../../generated/lines/osceola-galesburg/landmarks'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { LINE_BRIDGE_ABUTMENT_M, subtractBridgeIntervals } from '../../world/stations/legCrossings'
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

it('preserves uncovered approach spans outside a hero rail-bridge landmark', () => {
  // Burlington crossing 253 spans [248997.104, 249640.102]; hero deck covers [248996.104, 249250.104].
  const segs = subtractBridgeIntervals(248997.104, 249640.102, [[248996.104, 249250.104]])
  expect(segs).toHaveLength(1)
  expect(segs[0].a).toBeCloseTo(249250.104, 3)
  expect(segs[0].b).toBeCloseTo(249640.102, 3)
  expect(segs[0].padA).toBe(0)
  expect(segs[0].padB).toBe(LINE_BRIDGE_ABUTMENT_M)

  // Des Moines crossing 100 spans [121250.654, 121685.652]; hero deck covers [121468.653, 121622.653].
  const dm = subtractBridgeIntervals(121250.654, 121685.652, [[121468.653, 121622.653]])
  expect(dm).toHaveLength(2)
  expect(dm[0].a).toBeCloseTo(121250.654, 3)
  expect(dm[0].b).toBeCloseTo(121468.653, 3)
  expect(dm[0].padA).toBe(LINE_BRIDGE_ABUTMENT_M)
  expect(dm[0].padB).toBe(0)
  expect(dm[1].a).toBeCloseTo(121622.653, 3)
  expect(dm[1].b).toBeCloseTo(121685.652, 3)
  expect(dm[1].padA).toBe(0)
  expect(dm[1].padB).toBe(LINE_BRIDGE_ABUTMENT_M)

  // Skunk crossing 174 spans [193507.343, 193824.341]; hero deck covers [193667.342, 193803.342].
  const sk = subtractBridgeIntervals(193507.343, 193824.341, [[193667.342, 193803.342]])
  expect(sk).toHaveLength(2)
  expect(sk[0].b - sk[0].a).toBeCloseTo(159.999, 2)
  expect(sk[1].b - sk[1].a).toBeCloseTo(20.999, 2)

  // Plattsmouth crossing 40 and Calumet crossing 30 keep uncovered approaches intact.
  const pl = subtractBridgeIntervals(35265.689, 35708.639, [[35290.669, 35586.669]])
  expect(pl).toHaveLength(2)
  expect(pl[1].b - pl[1].a).toBeCloseTo(121.97, 2)
  const cal = subtractBridgeIntervals(20940.725, 21046.485, [[20916.483, 21020.483]])
  expect(cal).toHaveLength(1)
  expect(cal[0].b - cal[0].a).toBeCloseTo(26.002, 2)

  // A landmark fully covering a crossing suppresses the entire generic bridge.
  expect(subtractBridgeIntervals(100, 140, [[80, 160]])).toHaveLength(0)

  // A landmark in the middle of a long crossing leaves both shore approaches intact.
  const both = subtractBridgeIntervals(0, 400, [[150, 250]])
  expect(both).toEqual([
    { a: 0, b: 150, padA: LINE_BRIDGE_ABUTMENT_M, padB: 0 },
    { a: 250, b: 400, padA: 0, padB: LINE_BRIDGE_ABUTMENT_M }
  ])
})

it('grounds every approach handrail on Haigler and Trenton Pratt truss bridges', async () => {
  for (const [id, ranges] of [
    ['haigler-republican-river-bridge', [[-78, -36], [36, 78]] as const],
    ['trenton-republican-river-bridge', [[-54, -30], [30, 54]] as const]
  ] as const) {
    const scene = await bridge('fort-morgan-mccook', id)
    let ironMesh: Mesh | undefined
    let deckMesh: Mesh | undefined
    scene.traverse(obj => {
      if (!(obj instanceof Mesh)) return
      if (obj.name.includes('bridge_iron')) ironMesh = obj
      if (obj.name.includes('bridge_deck')) deckMesh = obj
    })
    expect(ironMesh, `${id} bridge_iron`).toBeDefined()
    expect(deckMesh, `${id} bridge_deck`).toBeDefined()
    const pos = ironMesh!.geometry.attributes.position
    const v = new Vector3()
    const worldPts: Vector3[] = []
    let minY = Infinity
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(ironMesh!.matrixWorld)
      worldPts.push(v.clone())
      minY = Math.min(minY, v.y)
    }
    // Posts must embed down into the walkway slab (-0.52..-0.36 m), not float at +0.95 m.
    expect(minY, `${id} handrail post minY`).toBeLessThanOrEqual(-0.36)
    // Verify a post exists near each end and mid-span of every approach handrail.
    for (const [z0, z1] of ranges) {
      for (const rx of [-7.30, 3.10]) {
        for (const zSample of [z0 + 0.1, (z0 + z1) * 0.5, z1 - 0.1]) {
          const foundLow = worldPts.some(p => Math.abs(p.x - rx) < 0.08 && Math.abs(p.z - zSample) < 1.8 && p.y <= -0.36)
          expect(foundLow, `${id} grounded post near x=${rx}, z=${zSample}`).toBe(true)
        }
      }
    }
    // Verify walkway overhangs directly beneath both handrail lines.
    for (const [z0, z1] of ranges) {
      for (const rx of [-7.30, 3.10]) {
        const ray = new Raycaster(new Vector3(rx, 0.2, (z0 + z1) * 0.5), new Vector3(0, -1, 0), 0, 1.0)
        const hit = ray.intersectObject(deckMesh!)[0]
        expect(hit, `${id} deck walkway under x=${rx}`).toBeDefined()
        expect(hit.point.y).toBeCloseTo(-0.36, 1)
      }
    }
  }
})
