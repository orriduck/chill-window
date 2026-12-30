import { readFile } from 'node:fs/promises'
import { Box3, Mesh, Raycaster, Vector3 } from 'three/webgpu'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { AssetRegistry } from '../../core/Assets'
import { stripAssetQuery } from '../../core/assetVersion'
import { cabinLayout, stationTrain, PLAYER_TRAINS } from '../../rolling-stock/playerFleet'
import { getTrainModelSpec, trainModelKeys } from '../../rolling-stock/TrainModelRegistry'
import { getCarInteriorSpec } from '../../train-interior/CarInteriorSpec'
import { seatAtHit } from '../../train/seatSurfaces'
import { seatMenuIndices } from '../../train-interior/loungeSeats'
import { TrainConsist } from '../../train/TrainConsist'
import { GLOBAL_STATIONS } from '../../world/GlobalRailNetwork'

it('offers the local train at departure, with Giruno as the fallback', () => {
  const local = (id: string) => stationTrain(GLOBAL_STATIONS.find(s => s.id === id))
  for (const id of ['toledo', 'cleveland', 'erie', 'buffalo-depew', 'rochester', 'syracuse', 'albany-rensselaer', 'poughkeepsie', 'new-york-penn', 'new-haven-union', 'providence', 'boston-south']) {
    expect(local(id), id).toBe('amtrak-avelia-liberty')
  }
  for (const id of ['shanghai-hongqiao', 'suzhou-north', 'hangzhou-east', 'wuhu']) {
    expect(local(id), id).toBe('cr220j-fuxing')
  }
  expect(local('paris-gare-de-lyon')).toBe('sncf-tgv-m')
  expect(local('sapporo-station')).toBe('jr285-sunrise')
  for (const id of ['zurich-hb', 'wien-hbf', 'unknown']) expect(local(id)).toBe('sbb-giruno-rabe501')
})

it('marks imagined rooms with a star and keeps both CR220J berth classes unmarked', () => {
  const train = 'cr220j-fuxing'
  expect(getCarInteriorSpec('family', train).title).toBe('Car 08 · 家庭房*')
  for (const role of ['sleeper', 'couchette'] as const) {
    expect(getCarInteriorSpec(role, train).title).not.toContain('*')
    expect(getCarInteriorSpec(role, 'sncf-tgv-m').title).toMatch(/\*$/)
    expect(getCarInteriorSpec(role, 'amtrak-avelia-liberty').title).toMatch(/\*$/)
  }
})

describe('boarding the compressed fleet in sequence', () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const assets = new AssetRegistry(undefined, { customModelLoadFn: async (_, entry) => {
    const bytes = await readFile('public' + stripAssetQuery(entry.url))
    return (await loader.parseAsync(Uint8Array.from(bytes).buffer, '')).scene
  } })
  let train: TrainConsist
  beforeAll(async () => {
    await assets.loadWave1()
    await assets.loadModels(PLAYER_TRAINS.flatMap(({ id }) => trainModelKeys(getTrainModelSpec(id))))
    train = new TrainConsist(assets)
  }, 30000)
  afterAll(() => {
    train?.dispose()
    assets.dispose()
  })

  it.each(PLAYER_TRAINS)('can board all eight coaches of $id', ({ id }) => {
    train.changeTrain(id, assets)
    expect(train.getConsistMetrics().modelId).toBe(id)
    expect(train.isUsingBlenderAssets()).toBe(true)
    const coaches = ['deluxe', 'sleeper', 'couchette', 'quiet', 'bistro', 'lounge', 'second', 'family'] as const
    for (const [index, car] of coaches.entries()) {
      expect(train.getCarriageIndex(car)).toBe(index + 1)
      expect(train.getCarriageSeats(car).length).toBeGreaterThan(0)
      const doors = train.carriages[index + 1].slidingDoors
      expect(doors.filter(door => door.pane).map(door => door.side).sort(), id + ' ' + car).toEqual([-1, 1])
      expect(train.getCutawayDiagnostics(car).minLightFloorClearanceM).toBeGreaterThan(0)
    }
    // Exercise the real Meshopt batches, including both TGV decks and cloned reading rooms.
    const night = id === 'jr285-sunrise' || id === 'crh2e-longitudinal'
    const roles = night ? ['sleeper'] as const
      : ['sbb-giruno-rabe501', 'sncf-tgv-m', 'cr220j-fuxing'].includes(id)
        ? ['sleeper', 'couchette', 'deluxe', 'second', 'bistro'] as const : []
    for (const role of roles) {
      const car = train.carriages[train.getCarriageIndex(role)]
      const seats = car.seatPoses
      if (night) expect(seats).toHaveLength(id === 'jr285-sunrise' ? 22 : 30)
      if (id === 'sncf-tgv-m' && role === 'second') {
        expect(seats).toHaveLength(40 + 52)
        expect(seatMenuIndices(seats)).toEqual([0, 1, 2, 3, 40, 41, 42, 43])
      }
      car.root.updateMatrixWorld(true)
      for (const [index, seat] of seats.entries()) {
        if (!seat.aim) continue
        const origin = car.root.localToWorld(seat.aim.clone().add(new Vector3(0, .3, 0)))
        const ray = new Raycaster(origin, new Vector3(0, -1, 0), 0, 1.5)
        const first = ray.intersectObject(car.interiorGroup!).find(({ object }) =>
          object instanceof Mesh && object.visible && object.material.visible && !object.material.transparent)
        expect(first && seatAtHit(first), id + ' ' + role + ' ' + seat.label).toBe(index)
      }
    }
    // In second class the aisle is wide enough to walk in, and it ends at the door.
    const { interiorGroup } = train.carriages[train.getCarriageIndex('second')]
    interiorGroup!.updateMatrixWorld(true)
    const ahead = (x: number, far: number) => new Raycaster(
      interiorGroup!.localToWorld(new Vector3(x, .7, 1.4)), new Vector3(0, 0, 1), 0, far).intersectObject(interiorGroup!)[0]
    const clear = Array.from({ length: 31 }, (_, i) => i * .04 - .6).filter(x => !ahead(x, 5.4))
    expect(clear.at(-1)! - clear[0], id).toBeGreaterThan(.46)
    for (const x of id === 'sbb-giruno-rabe501' ? [] : [clear[0], clear.at(-1)!]) {
      const { material } = ahead(x, 7).object as Mesh
      expect((material as { name: string }).name, id).toMatch(/^(endwall_door|endwall_frame|glass_clear)$/)
    }
    if (cabinLayout(id) === 'duplex') {
      for (const car of coaches) {
        const coach = train.carriages[train.getCarriageIndex(car)]
        coach.root.updateMatrixWorld(true)
        const wall = new Box3().setFromObject(coach.cutawayNodes.wallLeft!, true)
        expect(wall.min.y, car).toBeCloseTo(.30, 2)
        for (const door of coach.slidingDoors) {
          expect(new Box3().setFromObject(door.leaf, true).min.y, car).toBeCloseTo(.617, 2)
        }
        const heights = train.getCarriageSeats(car).map(seat => seat.eye.y)
        // A reclining bed and a seated reader have different eye heights.
        expect(heights.some(y => y > .30 + .65 && y < .30 + 1.65), car).toBe(true)
        expect(heights.some(y => y > 2.25 + .65 && y < 2.25 + 1.65), car).toBe(true)
        if (train.getCarriageIndex(car) >= 4) expect(Math.max(...heights) - Math.min(...heights), car).toBeGreaterThanOrEqual(1.94)
      }
      expect(train.getCarriageSeats('lounge')[0].eye.y - train.getCarriageSeats('second')[0].eye.y).toBeCloseTo(1.95)
    }
    if (id === 'cr220j-fuxing') {
      expect(train.getCarriageSeats('sleeper')[2].label).toBe('Opposite Berth')
      expect(train.getCarriageSeats('couchette')[2].label).toBe('Middle Berth')
      expect(train.carriages[0].wheelPivots).toHaveLength(6)
      expect(train.carriages.at(-1)!.wheelPivots).toHaveLength(4)
      const coaches = train.carriages.slice(1, -1)
      const roofHeights = coaches.map(car => new Box3().setFromObject(car.cutawayNodes.roof!, true).max.y)
      expect(Math.max(...roofHeights) - Math.min(...roofHeights)).toBeLessThan(.01)
    }
    if (id === 'jr285-sunrise' || id === 'crh2e-longitudinal') {
      const car = train.carriages[train.getCarriageIndex('sleeper')]
      const japan = id === 'jr285-sunrise'
      expect(car.compartmentDoors).toHaveLength(japan ? 20 : 0)
      expect(car.berthCurtainPanels).toHaveLength(japan ? 0 : 28)
      expect(car.mountedProps.every(prop => prop.group.userData.socketSource === 'glb-socket')).toBe(true)
      expect(car.seatPoses[3].eye.x).toBeCloseTo(0)
      expect(car.seatPoses.slice(0, 2).map(pose => pose.eye.y)).toEqual(japan ? [3.12, 1.39] : [1.875, 3.05])
      car.root.updateMatrixWorld(true)
      for (const { eye, look, label } of car.seatPoses) {
        for (const yaw of [0, Math.PI]) {
          const dir = look.clone().sub(eye).normalize().applyAxisAngle(new Vector3(0, 1, 0), yaw)
          const ray = new Raycaster(car.root.localToWorld(eye.clone()), dir.transformDirection(car.root.matrixWorld), 0, .55)
          const hit = ray.intersectObject(car.interiorGroup!).find(({ object }) => {
            if (!(object instanceof Mesh) || object.userData.interactiveSeatIndex !== undefined) return false
            return object.visible && object.material.visible && !object.material.transparent
          })
          expect(hit?.object.name, id + ' ' + label + ' yaw ' + yaw).toBeUndefined()
        }
      }
      for (const panel of car.berthCurtainPanels) {
        const bounds = new Box3().setFromObject(panel.mesh, true)
        expect(bounds.min.y).toBeGreaterThan(0)
        expect(Math.abs(panel.mesh.position.x)).toBeCloseTo(.397)
        expect(panel.mesh.userData.socketSource).toEqual('glb-socket')
      }
    }
  }, 30000)
})

it.each(['avelia', 'cr220j', 'inoui', 'crh2e', 'jr285', 'lyria', 'acela'])('keeps the view clear through the edges of each passenger window, including offset bed bays on %s', async model => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const bytes = await readFile('public/models/train/' + model + '-coach.glb')
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
  scene.updateMatrixWorld(true)
  let checked = 0
  scene.traverse(pane => {
    if (!(pane instanceof Mesh) || !pane.name.startsWith('pane_win_')) return
    const wall = scene.getObjectByName(pane.parent!.name.replace('window_', 'wall_'))!
    const bounds = new Box3().setFromObject(pane, true)
    const center = bounds.getCenter(new Vector3())
    const size = bounds.getSize(new Vector3())
    for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
      const origin = new Vector3(1.25, center.y + y * size.y / 3, center.z + z * size.z / 3)
      const ray = new Raycaster(origin, new Vector3(1, 0, 0), 0, .5)
      const obstruction = ray.intersectObject(wall)[0]
      expect(obstruction?.object.name, model + ' ' + pane.name).toBeUndefined()
    }
    checked++
  })
  expect(checked, model).toBeGreaterThan(0)
})

it.each(['avelia', 'inoui', 'crh2e', 'jr285', 'lyria', 'acela'])('keeps the cab skin closed across paint and skirt boundaries after compression on %s', async model => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const bytes = await readFile('public/models/train/' + model + '-power.glb')
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
  scene.updateMatrixWorld(true)
  // Different paint primitives duplicate seam vertices. Compare their actual
  // locations to 0.01 mm instead of comparing vertex indices across meshes.
  const edges = new Map<string, number>()
  scene.traverse(mesh => {
    if (!(mesh instanceof Mesh) || !mesh.name.includes('monocoque')) return
    const { position } = mesh.geometry.attributes
    const indices = mesh.geometry.index
    const p = new Vector3()
    const points = Array.from({ length: position.count }, (_, i) =>
      p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray()
        .map(value => Math.round(value * 1e5)).join(','))
    const vertex = (i: number) => points[indices ? indices.getX(i) : i]
    for (let i = 0; i < (indices?.count ?? position.count); i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = vertex(i + j)
        const b = vertex(i + (j + 1) % 3)
        const key = a < b ? a + '|' + b : b + '|' + a
        edges.set(key, (edges.get(key) ?? 0) + 1)
      }
    }
  })
  expect(edges.size, model).toBeGreaterThan(0)
  expect([...edges].filter(([, count]) => count !== 2), model).toEqual([])
})
