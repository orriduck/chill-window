import { expectEmbeddedFinish } from '../support/embeddedWebp'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Box3, Mesh, MeshStandardMaterial, type Object3D, Triangle, Vector3 } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { describe, expect, it } from 'vitest'
import { ASSET_MANIFEST, BOOT_MODEL_KEYS, dequantizeLoadedScene } from '../../core/Assets'

const file = '/models/world/greenland_station_kit.glb'
const bytes = readFileSync('public' + file)
const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString())
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
dequantizeLoadedScene(scene)
scene.updateMatrixWorld(true)

const station = scene.getObjectByName('PolarStation')!
const lot = scene.getObjectByName('PolarForecourt')!
const span = scene.getObjectByName('PolarSpan')!
const bounds = (name: string) => new Box3().setFromObject(scene.getObjectByName(name)!, true)
const finish = (name: string) => (scene.getObjectByName(name) as Mesh).material as MeshStandardMaterial

// Clearance boxes use transverse offsets from the midpoint of the two tracks.
function lane(side: number, inner: number, outer: number, start: number, end: number, low: number, high: number) {
  return new Box3().setFromPoints([
    new Vector3(side * inner - 2.1, low, start), new Vector3(side * outer - 2.1, high, end),
  ])
}

function expectClear(volumes: Box3[], root: Object3D = scene, parts = /.*/) {
  // A face may cross an entire lane even if all three corners are outside it.
  const tri = new Triangle()
  root.traverse(o => {
    if (!(o instanceof Mesh) || !parts.test(o.name)) return
    const pos = o.geometry.getAttribute('position'), index = o.geometry.index
    const at = (i: number) => index ? index.getX(i) : i
    for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
      tri.a.fromBufferAttribute(pos, at(i)).applyMatrix4(o.matrixWorld)
      tri.b.fromBufferAttribute(pos, at(i + 1)).applyMatrix4(o.matrixWorld)
      tri.c.fromBufferAttribute(pos, at(i + 2)).applyMatrix4(o.matrixWorld)
      const hit = volumes.findIndex(box => box.intersectsTriangle(tri))
      if (hit >= 0) throw new Error(`${o.name} crosses lane ${hit} at triangle ${i / 3}`)
    }
  })
}

describe('Greenland elevated station kit', () => {
  it('ships a versioned, self-contained Meshopt kit outside the boot set', () => {
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8)
    expect(ASSET_MANIFEST['greenland-station-kit'].url).toContain(file + '?h=' + hash)
    expect(BOOT_MODEL_KEYS).not.toContain('greenland-station-kit')
    expect(json.extensionsRequired).toContain('EXT_meshopt_compression')
    expect(json.extensionsRequired).toContain('EXT_texture_webp')
    for (const image of json.images) {
      expect(image.mimeType).toBe('image/webp')
      expect(image.bufferView).toBeDefined()
      expect(image.uri).toBeUndefined()
    }
    for (const part of ['StationPiles', 'SnowRoofAndCladding', 'Platforms', 'PloughedBanks', 'SoffitAndSeats']) {
      expectEmbeddedFinish(scene, part)
    }
    expect(json.buffers.every((b: { uri?: string }) => !b.uri)).toBe(true)
    expect(json.materials.every((m: { pbrMetallicRoughness: unknown }) => m.pbrMetallicRoughness)).toBe(true)
    expect(finish('SnowRoofAndCladding').name).toBe('CoastalEnamel')
    expect(finish('WindbreakAndConcourse').transparent).toBe(true)
    expect(finish('LinearLights').emissive.r).toBeGreaterThan(finish('LinearLights').emissive.b)
  })

  it('keeps the forecourt, station and approach independently placeable', () => {
    expect(station.children.map(o => o.name).sort()).toEqual([
      'CanopyRibs', 'DepartureBoards', 'EntranceDrifts', 'HeatingPlant', 'LinearLights', 'Platforms',
      'RadiantHeaters', 'SnowRoofAndCladding', 'SoffitAndSeats', 'SortingBins', 'StairAndLift',
      'StationPiles', 'StepFreeAccess', 'TactileGuidance', 'Timetables', 'WaitingShelters', 'WindbreakAndConcourse',
    ])
    expect(span.children.map(o => o.name).sort()).toEqual(['BoxGirder', 'IceParapets', 'PierDrifts', 'TwinPiles'])
    expect(lot.children.map(o => o.name).sort()).toEqual([
      'BaysAndCrossing', 'BollardLighting', 'ChargersAndRacks', 'ParkingPad', 'PloughedBanks',
    ])
    for (const part of [station, span, lot]) expect(part.parent).toBe(scene)
  })

  it('joins the 24 m approach at either end', () => {
    const girder = bounds('BoxGirder'), platforms = bounds('Platforms')
    expect(girder.max.y).toBeCloseTo(-0.55, 3)
    expect(girder.max.z - girder.min.z).toBeCloseTo(24, 3)
    expect(platforms.max.z).toBeCloseTo(120 + girder.min.z, 3)
    expect(platforms.min.z).toBeCloseTo(-120 + girder.max.z, 3)
    expect(bounds('WaitingShelters').min.y).toBeCloseTo(0.96, 2)
    for (const part of ['TwinPiles', 'StationPiles']) expect(bounds(part).min.y).toBeLessThan(-10)
  })

  it.each([0, -4.2])('keeps the full swept envelope clear at track x = %s m', x => {
    expectClear([new Box3(new Vector3(x - 1.62, 0.05, -109), new Vector3(x + 1.62, 5.8, 109))])
  })

  it('lights the radiant strips in the waiting rooms and at the entrances', () => {
    const glow = finish('RadiantHeaters').emissive
    expect(glow.r).toBeGreaterThan(glow.g)
    expect(glow.g).toBeGreaterThan(glow.b)
    expect(bounds('RadiantHeaters').min.y).toBeLessThan(-7)
    expect(bounds('RadiantHeaters').max.y).toBeGreaterThan(3.5)
  })

  it('keeps a flush crossing and clear transfer aisle between the accessible stalls', () => {
    const pad = bounds('ParkingPad')
    expect(pad.min.x).toBeCloseTo(3.9, 2)
    expect(pad.max.x).toBeCloseTo(35.9, 2)
    expect(pad.min.z).toBeCloseTo(17.64, 2)
    expect(pad.max.z).toBeCloseTo(35, 2)
    expect(pad.max.y).toBeCloseTo(-9.94, 2)
    expect(bounds('StepFreeAccess').max.z).toBeCloseTo(20.76, 2)
    expectClear([lane(1, 10.95, 13.05, 20.76, 32.8, -9.86, -7.86)])
  })

  it.each([-1, 1])('keeps the ramp, vestibule and lift approach clear on side %s', side => {
    expectClear([
      lane(side, 11.1, 12.9, 16.23, 20.89, -9.8, -7.7),
      lane(side, 11.1, 12.9, 13.67, 15.92, -9.8, -7.7),
      lane(side, 7.4, 9.02, -13.38, 20.5, -9.8, -7.78),
      lane(side, 8.8, 9.64, -13.12, -11.6, -9.8, -7.78),
    ])
  })

  it.each([-1, 1])('keeps the boarding bay and routes to both heated rooms clear on side %s', side => {
    expectClear([
      lane(side, 5, 9.5, -13.11, -11.61, 1.04, 3.1),
      lane(side, 6, 7.5, -15.98, -14.22, 1.04, 3.1), // inside the painted border
      lane(side, 5.43, 12.95, -10.42, -9.2, 1.04, 3.1), // stair landing
      lane(side, 4.7, 6.18, -27, 27, 1.04, 3.1),
      lane(side, 5.43, 6.9, 26.25, 27.75, 1.04, 3.1),
      lane(side, 5.43, 6.9, -27.75, -26.25, 1.04, 3.1),
    ], station)
  })

  it('holds ploughed snow outside the stalls, drop-off, halls and paths', () => {
    expectClear([
      lane(1, 7.2, 37.55, 17.66, 33.2, -10, -7.1),
      ...[-1, 1].map(side => lane(side, 7.2, 14.25, -14.2, 20.76, -10, -7.1)),
    ], scene, /Drifts|Banks/)
  })

  it('keeps the pier barrel smooth around the full circumference below the cap', () => {
    const pier = scene.getObjectByName('TwinPiles') as Mesh
    const pos = pier.geometry.getAttribute('position'), normals = pier.geometry.getAttribute('normal')
    const ring = new Set<number>()
    for (let i = 0; i < pos.count; i++) {
      const p = new Vector3().fromBufferAttribute(pos, i).applyMatrix4(pier.matrixWorld)
      const radial = new Vector3(p.x - 0.38, 0, p.z)
      if (Math.abs(p.y + 8.93) > 0.005 || Math.abs(radial.length() - 0.77) > 0.005) continue
      const normal = new Vector3().fromBufferAttribute(normals, i).transformDirection(pier.matrixWorld)
      if (Math.abs(normal.y) > 0.25) continue // flat end faces
      expect(radial.normalize().dot(normal)).toBeGreaterThan(0.999)
      ring.add(Math.round(Math.atan2(p.z, p.x - 0.38) * 100))
    }
    expect(ring.size).toBeGreaterThanOrEqual(24)
  })
})

it('maps one proposed access line per Greenland stop and distinguishes the unsurveyed landing', () => {
  const map = JSON.parse(readFileSync('docs/landscape/greenland-station-access.geojson', 'utf8'))
  const stops = [
    'sisimiut', 'kangerlussuaq', 'maniitsoq', 'nuuk-greenland', 'paamiut', 'qaqortoq',
    'prins-christian-sund', 'skjoldungen-halt', 'tasiilaq',
  ]
  expect(map.type).toBe('FeatureCollection')
  expect(map.features).toHaveLength(stops.length)
  for (const [i, station] of stops.entries()) {
    const { type, properties, geometry } = map.features[i]
    expect(type).toBe('Feature')
    expect(properties).toMatchObject({
      name: expect.stringMatching(/.+ → .+/), kind: 'station_access_road', station, stationNumber: 22 + i,
      status: 'proposed', alignment: 'illustrative',
    })
    if (station === 'skjoldungen-halt') {
      expect(properties).toMatchObject({ targetKind: 'unverified_landing', osmWay: null })
    } else {
      expect(properties.osmWay).toMatch(/^https:\/\/www\.openstreetmap\.org\/way\/\d+$/)
      expect(properties.targetKind).toBe(station === 'prins-christian-sund' ? 'local_track' : 'town_street')
    }
    expect(geometry.type).toBe('LineString')
    expect(geometry.coordinates.length).toBeGreaterThanOrEqual(2)
    expect(geometry.coordinates[0]).not.toEqual(geometry.coordinates.at(-1))
    for (const [lon, lat] of [properties.corridorAnchor, ...geometry.coordinates]) {
      expect(Number.isFinite(lon) && lon >= -74 && lon <= -11).toBe(true)
      expect(Number.isFinite(lat) && lat >= 59 && lat <= 84).toBe(true)
    }
  }
})
