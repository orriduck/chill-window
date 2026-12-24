import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { Box3, BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { SOUTH_S } from '../../world/boston/BostonService'
import { portlandGeometry as alignment } from '../../world/boston/portland/geometry'
import { PortlandRoute, portlandStationSites } from '../../world/boston/portland/route'
import { loadScapes } from '../../world/legScape'
import { southOrigin } from '../../world/boston/ProvidenceApproach'
import { levelAt } from '../../world/stations/levelGround'
import tracks from '../../world/boston/terminalTracks.json'
import { PortlandStationScenes, stationRail } from '../../world/boston/portland/StationScenes'
import { legHousesVersion, stopGroundNear } from '../../world/stations/houseFootprints'
import { corridorSteps, stationSteps } from '../../world/boston/portland/stationPlan'
import tiles from '../../world/boston/portland/westCorridor.json'
import { WorldSpline } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { decodeStationKitTerrain, sampleStationKitTerrain, setStationKitTerrain, stationKitTerrain } from '../../world/stations/stationKits'

const district = async () => {
  const data = Uint8Array.from(readFileSync('src/world/boston/boston-district.glb'))
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer, '')
  scene.updateMatrixWorld(true)
  scene.traverse(obj => { if (obj instanceof Mesh) for (const m of [obj.material].flat()) m.side = DoubleSide })
  return scene as unknown as Group
}

/** The triangles that touch the box of each track: a ray through the whole city is slow. */
const nearTracks = (scene: Group, fan: number[][][]) => {
  const boxes = fan.map(rows => new Box3().setFromPoints(rows.map(row => new Vector3().fromArray(row))).expandByScalar(2))
  const found: Mesh[] = []
  scene.traverse(obj => {
    if (!(obj instanceof Mesh)) return
    const { position } = obj.geometry.attributes, index = obj.geometry.getIndex()
    const corners = [new Vector3(), new Vector3(), new Vector3()], kept: number[][] = boxes.map(() => [])
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      corners.forEach((corner, k) => corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(obj.matrixWorld))
      const box = new Box3().setFromPoints(corners)
      boxes.forEach((b, j) => { if (b.intersectsBox(box)) kept[j].push(...corners.flatMap(c => c.toArray())) })
    }
    for (const points of kept) if (points.length) {
      found.push(new Mesh(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3)), new MeshBasicMaterial({ side: DoubleSide })))
    }
  })
  return found
}

it('puts the two Pike decks above the train, the sidings beside it and neither on the stopping plan', async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const point = (d: number) => alignment.position('worcester', d)
  const meshes = await Promise.all(tiles.map(async ({ pack, d }) => {
    expect(portlandStationSites.some(site => site.pack === pack)).toBe(false)
    const folder = 'src/world/boston/portland/'
    const load = async () => {
      if (pack === 'r2-allston-viaduct') {
        const data = readFileSync(folder + 'stationModels/' + pack + '.hero.glb')
        return (await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer, '')).scene
      }
      const plan = JSON.parse(readFileSync(folder + 'stationPlans/' + pack + '.json', 'utf8'))
      const steps = corridorSteps(pack, plan)
      let step = steps.next()
      while (!step.done) step = steps.next()
      return step.value
    }
    const scene = await load()
    scene.position.copy(point(d))
    scene.rotation.y = 20.321733 * Math.PI / 180
    scene.updateMatrixWorld(true)
    scene.traverse(obj => {
      if (obj instanceof Mesh) {
        expect(obj.geometry.getAttribute('color')).toBeDefined()
      }
    })
    return scene
  }))
  // Up to Back Bay the district of South Station draws the surveyed bridges for both lines.
  const city = await district()
  city.position.y = point(0).y
  city.updateMatrixWorld(true)
  meshes.push(city)
  const ray = new Raycaster(undefined, new Vector3(0, 1, 0), 0, 16)
  function cast(d: number, side = 0, down = false) {
    ray.ray.direction.y = down ? -1 : 1
    const p = point(d), f = point(d + 1).sub(point(d - 1)).normalize()
    ray.ray.origin.copy(p).addScaledVector(new Vector3(-f.z, 0, f.x), side)
    ray.ray.origin.y += .2
    return ray.intersectObjects(meshes).map(h => h.point.y - p.y)
  }
  for (const d of [989, 1217, 1677, 3030, 3410, 3882, 4127, 4617, 4837, 5029, 5595, 5629, 6823, 8213]) {
    expect(cast(d)[0], String(d)).toBeGreaterThan(6.25)
  }
  for (const d of [900, 3500, 4470, 6100, 6600, 7600]) expect(cast(d), String(d)).toEqual([])
  // Four discrete ballast strips visible on the Pike side of Beacon Park.
  for (const side of [7.6, 11.7, 19.8, 23.7]) {
    expect(cast(6100, side, true).some(y => Math.abs(y + .105) < .02)).toBe(true)
  }
  for (let d = 5220; d <= 5730; d += 5) for (const side of [-1.55, 0, 1.55]) {
    expect(cast(d, side).some(y => y < 6.25), String(d)).toBe(false)
  }
})

it('keeps the surveyed Boston ground outside the rail cut and the storage tracks above their apron', () => {
  const id = 'boston-south', previous = stationKitTerrain(id)
  const dem = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/boston-south.terrain.json', 'utf8')))
  setStationKitTerrain(id, dem)
  try {
    const spline = new WorldSpline(SOUTH_S - 5500)
    spline.bostonDeparture = true
    spline.portland = new PortlandRoute()
    const surface = new UnifiedWorldSurface(spline)
    const datum = spline.sampleLocal(SOUTH_S).worldPos.y - .4
    for (const d of [3280, 4400, 5400, 6100, 7450, 8210]) {
      const s = SOUTH_S - d
      surface.ensureCacheAround(s)
      const q = spline.sampleLocal(s)
      for (const side of [-195, 195]) {
        const p = q.worldPos.clone().addScaledVector(q.flatRight, side)
        expect(surface.evaluateCorridorPoint(q, side).height).toBeCloseTo(datum + sampleStationKitTerrain(dem, p.z, p.x), 3)
      }
      if (d === 6100) for (const side of [-7.6, -11.7, -19.8, -23.7]) {
        expect(surface.evaluateCorridorPoint(q, side).height - q.worldPos.y).toBeCloseTo(-.22, 3)
      }
    }
  } finally {
    setStationKitTerrain(id, previous)
  }
})

it('keeps the South Station fan on the apron on both approaches', async () => {
  await loadScapes()
  const id = 'boston-south', previous = stationKitTerrain(id)
  const dem = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/boston-south.terrain.json', 'utf8')))
  setStationKitTerrain(id, dem)
  try {
    const fan = tracks.slice(13), ray = new Raycaster()
    expect(fan).toHaveLength(24)
    const city = nearTracks(await district(), fan)
    for (const west of [false, true]) {
      const spline = new WorldSpline(SOUTH_S - 700)
      if (west) {
        spline.bostonDeparture = true
        spline.portland = new PortlandRoute()
      }
      const at = spline.sampleLocal(SOUTH_S)
      const origin = west ? new Vector3(0, at.worldPos.y, 0) : southOrigin(at.worldPos, at.flatLeft)
      const surface = new UnifiedWorldSurface(spline)
      surface.ensureCacheAround(SOUTH_S - 700)
      const ground = (local: Vector3, p: Vector3) => {
        const land = surface.sampleTerrainHeight(p.x, p.z)
        if (levelAt(dem.levels!, local.z, local.x) === null) return land
        ray.set(local.clone().setY(local.y + .1), new Vector3(0, -1, 0))
        return Math.max(land, origin.y + (ray.intersectObjects(city)[0]?.point.y ?? -Infinity))
      }
      for (const rows of fan) {
        let lowest = Infinity, highest = -Infinity
        for (let i = 1; i < rows.length; i++) {
          const a = new Vector3().fromArray(rows[i - 1]), b = new Vector3().fromArray(rows[i])
          const count = Math.ceil(a.distanceTo(b) / 4)
          for (let j = 0; j <= count; j++) {
            const local = a.clone().lerp(b, j / count)
            const p = west ? origin.clone().add(local)
              : origin.clone().addScaledVector(at.tangent, local.z).addScaledVector(at.flatLeft, local.x)
            const clearance = origin.y + local.y - ground(local, p)
            lowest = Math.min(lowest, clearance)
            highest = Math.max(highest, clearance)
          }
        }
        expect(lowest).toBeGreaterThan(.17)
        expect(highest).toBeLessThan(.45)
      }
    }
  } finally {
    setStationKitTerrain(id, previous)
  }
})

it('leaves the passage below 100 Guest Street open with a continuous glazed office above it', async () => {
  const id = 'r2-boston-landing', site = portlandStationSites.find(s => s.pack === id)!
  const { rows, first } = stationRail(site)
  const folder = 'src/world/boston/portland/'
  const plan = JSON.parse(readFileSync(folder + 'stationPlans/' + id + '.json', 'utf8'))
  const data = readFileSync(folder + 'stationModels/' + id + '.frontage.glb')
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer, '')
  const steps = stationSteps(id, plan, rows, first, SOUTH_S - site.d, scene)
  let step = steps.next()
  while (!step.done) step = steps.next()
  const station = step.value
  station.updateMatrixWorld(true)
  // Looking south from the railway at the gap between the two low podiums.
  const ray = new Raycaster(new Vector3(235, 2, 22), new Vector3(.2, 0, -1).normalize(), 0, 47)
  expect(ray.intersectObject(station)).toHaveLength(0)
  for (const y of [12, 16, 20, 23]) {
    ray.ray.origin.y = y
    const front = ray.intersectObject(station)[0]
    expect(front?.distance).toBeGreaterThan(9)
    expect(front?.distance).toBeLessThan(12)
  }
})

it('keeps the same vegetation exclusions when the two road tiles change at Boston Landing', async () => {
  const spline = new WorldSpline(SOUTH_S - 7300)
  spline.bostonDeparture = true
  const route = spline.portland = new PortlandRoute()
  const parent = new Group(), scenes = new PortlandStationScenes()
  const move = (d: number) => {
    route.distance = d
    scenes.update(parent, spline, () => () => {})
  }
  try {
    move(7300)
    await vi.waitFor(() => expect(parent.children.map(c => c.name)).toEqual(expect.arrayContaining([
      'StationHero_r2-boston-landing', 'StationHero_r2-pike-6560', 'StationHero_r2-pike-7140'
    ])), { timeout: 3000 })
    const before = legHousesVersion()
    const at = SOUTH_S - 6100, q = spline.sampleLocal(at)
    const ballast = q.worldPos.clone().addScaledVector(q.flatRight, -19.8)
    const covered = () => stopGroundNear(at - 1, at + 1)?.near(ballast.x, ballast.z, 0)
    expect(covered()).toBe(true)
    move(7435)
    expect(parent.getObjectByName('StationHero_r2-pike-6560')).toBeUndefined()
    move(7460)
    await vi.waitFor(() => expect(parent.getObjectByName('StationHero_r2-pike-8210')).toBeDefined())
    expect(legHousesVersion()).toBe(before)
    expect(covered()).toBe(true)
  } finally {
    scenes.dispose()
  }
  expect(stopGroundNear(SOUTH_S - 6110, SOUTH_S - 6090)).toBeNull()
})
