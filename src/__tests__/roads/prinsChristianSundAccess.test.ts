import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  PRINS_CHRISTIAN_SUND_ACCESS_ROAD,
  PRINS_CHRISTIAN_SUND_CLEARANCES_M,
  PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR,
  PRINS_CHRISTIAN_SUND_STATION_KIT
} from '../../world/greenland/prinsChristianSundSkjoldungen'

const osm = JSON.parse(readFileSync('docs/landscape/stations/osm/prins-christian-sund.json', 'utf8'))
const streets = JSON.parse(readFileSync('docs/landscape/stations/streets/prins-christian-sund.json', 'utf8'))
const kit = JSON.parse(readFileSync('docs/landscape/stations/provisional/prins-christian-sund.json', 'utf8'))
const accessGeojson = JSON.parse(readFileSync('docs/landscape/greenland-station-access.geojson', 'utf8'))

describe('Prins Christian Sund station access road and dry-land clearances', () => {
  it('connects the right-side forecourt exit directly to OSM way/1302562015 (no isolated parking island)', () => {
    const start = PRINS_CHRISTIAN_SUND_ACCESS_ROAD.coordinatesLatLon[0]
    const end = PRINS_CHRISTIAN_SUND_ACCESS_ROAD.coordinatesLatLon.at(-1)!
    expect(PRINS_CHRISTIAN_SUND_STATION_KIT.forecourtSide).toBe('right')
    expect(PRINS_CHRISTIAN_SUND_ACCESS_ROAD.targetOsmWay).toBe('way/1302562015')
    expect(PRINS_CHRISTIAN_SUND_ACCESS_ROAD.gradePct).toBeLessThan(2.0)
    expect(start).not.toEqual(end)

    const streetAccess = streets.ways.find((w: { id: string }) => w.id === 'virtual/prins-christian-sund-station-access')
    expect(streetAccess).toBeDefined()
    expect(streets.joins[0]).toMatchObject({
      way: 'virtual/prins-christian-sund-station-access',
      targetWay: 'way/1302562015',
      targetLatLon: end
    })

    // Joins the exact east vertex of way/1302562015 recorded in greenland-station-access.geojson
    const refFeature = accessGeojson.features.find((f: { properties: { station: string } }) => f.properties.station === 'prins-christian-sund')
    expect(refFeature.properties.osmWay).toBe('https://www.openstreetmap.org/way/1302562015')
    const [refLon, refLat] = refFeature.geometry.coordinates.at(-1)
    expect(end[0]).toBeCloseTo(refLat, 6)
    expect(end[1]).toBeCloseTo(refLon, 6)
  })

  it('keeps the dry-land footprint clear of sea water, buildings, heliport and lighthouse', () => {
    expect(PRINS_CHRISTIAN_SUND_CLEARANCES_M.coastlineMinSetback).toBeGreaterThanOrEqual(50)
    expect(PRINS_CHRISTIAN_SUND_CLEARANCES_M.nearestBuilding).toBeGreaterThanOrEqual(80)
    expect(PRINS_CHRISTIAN_SUND_CLEARANCES_M.ikerasassuaqHeliport).toBeGreaterThanOrEqual(250)
    expect(PRINS_CHRISTIAN_SUND_CLEARANCES_M.lighthouse).toBeGreaterThanOrEqual(200)
    expect(PRINS_CHRISTIAN_SUND_CLEARANCES_M.accessRoadMinBuilding).toBeGreaterThanOrEqual(25)

    expect(osm.frame.origin).toEqual([PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.lat, PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.lon])
    expect(osm.frame.travelBearingDeg).toBe(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.travelBearingDeg)
    expect(kit.roads.length).toBeGreaterThanOrEqual(3)
    for (const row of kit.roads) {
      expect(row.length).toBeGreaterThanOrEqual(7)
      expect((row.length - 3) % 2).toBe(0)
      expect(row[2]).toBeGreaterThan(0)
    }
  })
})
