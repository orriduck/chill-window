import { describe, expect, it } from 'vitest'
import { Document } from '@gltf-transform/core'
// @ts-expect-error -- untyped ESM station-pack helper
import { clearProvidenceStreets, clearStationStreets, MEQC_CLEAR_STATIONS, streetClearanceStations, ZEPHYR_CLEAR_STATIONS } from '../../../tools/station-packs/streetClearance.mjs'

const ROAD_CODE = 16

function makeMockScene() {
  const doc = new Document()
  const buf = doc.createBuffer()
  const scene = doc.createScene()

  // Drivable road quad covering x in [0, 10], z in [0, 10], y = 0 (cls 0 => tint.a = 16)
  const roadPos = new Float32Array([
    0, 0, 0,
    10, 0, 0,
    10, 0, 10,
    0, 0, 10
  ])
  const roadTint = new Float32Array([
    1, 1, 1, ROAD_CODE,
    1, 1, 1, ROAD_CODE,
    1, 1, 1, ROAD_CODE,
    1, 1, 1, ROAD_CODE
  ])
  const roadIdx = new Uint16Array([0, 2, 1, 0, 3, 2])
  const roadPrim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(roadPos).setBuffer(buf))
    .setAttribute('_TINT', doc.createAccessor().setType('VEC4').setArray(roadTint).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(roadIdx).setBuffer(buf))
  scene.addChild(doc.createNode('StationKit_test_roads_near').setMesh(doc.createMesh().addPrimitive(roadPrim)).setScale([1, 1, 1]).setTranslation([0, 0, 0]))

  // Water quad covering x in [20, 30], z in [0, 10], y = 0 with one duplicate triangle
  const waterPos = new Float32Array([
    20, 0, 0,
    30, 0, 0,
    30, 0, 10,
    20, 0, 10
  ])
  const waterTint = new Float32Array([
    0, 0, 1, 1,
    0, 0, 1, 1,
    0, 0, 1, 1,
    0, 0, 1, 1
  ])
  const waterIdx = new Uint16Array([0, 2, 1, 0, 2, 1, 0, 3, 2])
  const waterPrim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(waterPos).setBuffer(buf))
    .setAttribute('_TINT', doc.createAccessor().setType('VEC4').setArray(waterTint).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(waterIdx).setBuffer(buf))
  const waterNode = doc.createNode('StationKit_test_water').setMesh(doc.createMesh().addPrimitive(waterPrim)).setScale([1, 1, 1]).setTranslation([0, 0, 0])
  scene.addChild(waterNode)

  return { scene, waterNode }
}

describe('California Zephyr street/water pack clearing', () => {
  it('covers all 9 California Zephyr stations and the 4 open Maine/Québec pack stations', () => {
    for (const id of [
      'chicago-union',
      'galesburg',
      'osceola',
      'omaha',
      'lincoln-ne',
      'hastings-ne',
      'mccook',
      'fort-morgan',
      'denver-union'
    ]) {
      expect(ZEPHYR_CLEAR_STATIONS.has(id)).toBe(true)
    }
    for (const id of ['waterville-me', 'jackman-me', 'saint-georges-qc', 'quebec-city']) {
      expect(MEQC_CLEAR_STATIONS.has(id)).toBe(true)
      expect(streetClearanceStations.has(id)).toBe(true)
    }
  })

  it('clears in-lane/water trees and props, deduplicates water faces, and preserves curbside signals when propMargin=0', () => {
    const { scene, waterNode } = makeMockScene()
    const placer = { fx: 1, fz: 0, lx: 0, lz: 1 }
    // Trees (decimetres): [5,5] in road, [10.3,5] near edge (<0.85m), [25,5] in water, [40,5] clear
    const kit = { trees: [50, 50, 103, 50, 250, 50, 400, 50] }
    const props = {
      lamps: [5, 0, 5, 0, 40, 0, 5, 0],
      signals: [5, 0, 5, 0, 10.3, 0, 5, 0],
      signalMasts: [10.3, 0, 5, 0, 40, 0, 5, 0]
    }
    const excluded = clearStationStreets(scene, kit, placer, props, ROAD_CODE, { propMargin: 0 })
    expect(excluded).toEqual([0, 1, 2])
    expect(props.lamps.length).toBe(4)
    expect(props.signals.length).toBe(4) // strictly-in-lane removed, curbside (10.3,5) preserved
    expect(props.signalMasts.length).toBe(8) // both curbside and clear preserved
    expect(waterNode.getMesh()!.listPrimitives()[0].getIndices()!.getCount()).toBe(6) // duplicate tri dropped
  })

  it('keeps clearProvidenceStreets legacy margin (0.85m) for props unchanged', () => {
    const { scene } = makeMockScene()
    const placer = { fx: 1, fz: 0, lx: 0, lz: 1 }
    const props = { lamps: [], signals: [10.3, 0, 5, 0], signalMasts: [] }
    clearProvidenceStreets(scene, { trees: [] }, placer, props, ROAD_CODE)
    expect(props.signals.length).toBe(0)
  })

  it('preserves the 7th Street junction and clears props off the newly exposed pavement', () => {
    const { scene } = makeMockScene()
    const road = scene.listChildren()[0].setTranslation([65, -4, 295])
    const prim = road.getMesh()!.listPrimitives()[0]
    const tint = prim.getAttribute('_TINT')!.getArray()!
    for (let i = 3; i < tint.length; i += 4) tint[i] = ROAD_CODE + 4
    const props = { lamps: [70, -4, 300, 0], signals: [], signalMasts: [] }
    clearStationStreets(scene, { trees: [] }, { fx: 1, fz: 0, lx: 0, lz: 1 }, props, ROAD_CODE, { id: 'omaha' })
    expect(prim.getIndices()!.getCount()).toBe(6)
    expect(props.lamps).toHaveLength(0)
  })

  it('clears kerb-clipping lamps within lampMargin while preserving curbside signals', () => {
    const { scene } = makeMockScene()
    const placer = { fx: 1, fz: 0, lx: 0, lz: 1 }
    const props = {
      lamps: [10.3, 0, 5, 0, 40, 0, 5, 0],
      signals: [10.3, 0, 5, 0],
      signalMasts: [10.3, 0, 5, 0]
    }
    clearStationStreets(scene, { trees: [] }, placer, props, ROAD_CODE, { propMargin: 0, lampMargin: 0.85, id: 'chicago-union' })
    expect(props.lamps.length).toBe(4) // kerb-clipping lamp at x=10.3 removed
    expect(props.signals.length).toBe(4) // curbside signal preserved
    expect(props.signalMasts.length).toBe(4) // curbside signal mast preserved
  })
})
