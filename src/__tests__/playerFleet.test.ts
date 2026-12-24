import { readFile } from 'node:fs/promises'
import { Box3 } from 'three/webgpu'
import { expect, it } from 'vitest'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { AssetRegistry } from '../core/Assets'
import { stripAssetQuery } from '../core/assetVersion'
import { stationTrain, PLAYER_TRAINS } from '../rolling-stock/playerFleet'
import { getCarInteriorSpec } from '../train-interior/CarInteriorSpec'
import { TrainConsist } from '../train/TrainConsist'
import { GLOBAL_STATIONS } from '../world/GlobalRailNetwork'

it('offers the local train at departure, with Giruno as the fallback', () => {
  const local = (id: string) => stationTrain(GLOBAL_STATIONS.find(s => s.id === id))
  for (const id of ['new-york-penn', 'new-haven-union', 'providence', 'boston-south']) {
    expect(local(id), id).toBe('amtrak-avelia-liberty')
  }
  for (const id of ['shanghai-hongqiao', 'suzhou-north', 'hangzhou-east', 'wuhu']) {
    expect(local(id), id).toBe('cr220j-fuxing')
  }
  expect(local('paris-gare-de-lyon')).toBe('sncf-tgv-m')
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

it('can board all eight coaches after changing trains with the real compressed assets', async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const assets = new AssetRegistry(undefined, { customModelLoadFn: async (_, entry) => {
    const bytes = await readFile('public' + stripAssetQuery(entry.url))
    return (await loader.parseAsync(Uint8Array.from(bytes).buffer, '')).scene
  } })
  await assets.loadWave1()
  const train = new TrainConsist(assets)
  try {
    for (const { id } of PLAYER_TRAINS) {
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
      if (id === 'sncf-tgv-m') {
        for (const car of ['lounge', 'second', 'family', 'quiet', 'bistro'] as const) {
          const heights = train.getCarriageSeats(car).map(seat => seat.eye.y)
          expect(Math.max(...heights) - Math.min(...heights), car).toBeGreaterThanOrEqual(1.87)
        }
        expect(train.getCarriageSeats('lounge')[0].eye.y - train.getCarriageSeats('second')[0].eye.y).toBeCloseTo(1.88)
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
    }
  } finally {
    train.dispose()
    assets.dispose()
  }
}, 30000)
