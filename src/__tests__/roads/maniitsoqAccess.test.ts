import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  MANIITSOQ_ACCESS_ROAD,
  MANIITSOQ_CLEARANCES_M,
  MANIITSOQ_LOCKED_ANCHOR,
  MANIITSOQ_STATION_KIT
} from '../../world/greenland/kangerlussuaqManiitsoq'

const osm = JSON.parse(readFileSync('docs/landscape/stations/osm/maniitsoq.json', 'utf8'))
const streets = JSON.parse(readFileSync('docs/landscape/stations/streets/maniitsoq.json', 'utf8'))
const kit = JSON.parse(readFileSync('docs/landscape/stations/provisional/maniitsoq.json', 'utf8'))
const accessGeojson = JSON.parse(readFileSync('docs/landscape/greenland-station-access.geojson', 'utf8'))

describe('Maniitsoq station access road and dry-land clearances', () => {
  it('connects the east forecourt exit directly to Savinnut (no isolated parking island)', () => {
    const start = MANIITSOQ_ACCESS_ROAD.coordinatesLatLon[0]
    const end = MANIITSOQ_ACCESS_ROAD.coordinatesLatLon.at(-1)!
    expect(MANIITSOQ_STATION_KIT.forecourtSide).toBe('east')
    expect(MANIITSOQ_STATION_KIT.forecourtYawRad).toBe(0)
    expect(MANIITSOQ_ACCESS_ROAD.targetOsmWay).toBe('way/193198613')
    expect(MANIITSOQ_ACCESS_ROAD.gradePct).toBeLessThan(3.0)
    expect(start[0]).toBeCloseTo(end[0], 6)
    expect(end[1]).toBeGreaterThan(start[1])

    const streetAccess = streets.ways.find((w: { id: string }) => w.id === 'virtual/maniitsoq-station-access')
    expect(streetAccess).toBeDefined()
    expect(streets.joins[0]).toMatchObject({
      way: 'virtual/maniitsoq-station-access',
      targetWay: 'way/193198613',
      targetName: 'Savinnut'
    })

    // Confirm Savinnut connects into Maniitsoq's Niels Lynge-p Aqqutaa arterial
    const arterial = streets.ways.find((w: { id: string }) => w.id === MANIITSOQ_ACCESS_ROAD.connectorArterialWay)
    expect(arterial?.name).toBe(MANIITSOQ_ACCESS_ROAD.connectorArterialName)

    // Stop 24 exists in the reference GeoJSON (proposal shifted ~290 m north onto dry ridge)
    const refFeature = accessGeojson.features.find((f: { properties: { station: string } }) => f.properties.station === 'maniitsoq')
    expect(refFeature).toBeDefined()
  })

  it('keeps the dry-land footprint clear of Runway 16/34, helipad, sea, lake and buildings', () => {
    expect(MANIITSOQ_CLEARANCES_M.runway1634Way181322235).toBeGreaterThanOrEqual(1000)
    expect(MANIITSOQ_CLEARANCES_M.helipadNode1997055968).toBeGreaterThanOrEqual(300)
    expect(MANIITSOQ_CLEARANCES_M.coastlineRelation10786927).toBeGreaterThanOrEqual(200)
    expect(MANIITSOQ_CLEARANCES_M.nearestLakeWay193196911).toBeGreaterThanOrEqual(50)
    expect(MANIITSOQ_CLEARANCES_M.nearestBuildingWay512875277).toBeGreaterThanOrEqual(30)
    expect(MANIITSOQ_CLEARANCES_M.nearestRoadFromPlatformWay193198613).toBeGreaterThanOrEqual(15)
    expect(osm.frame.origin).toEqual([MANIITSOQ_LOCKED_ANCHOR.lat, MANIITSOQ_LOCKED_ANCHOR.lon])
    expect(osm.frame.travelBearingDeg).toBe(MANIITSOQ_LOCKED_ANCHOR.travelBearingDeg)
    expect(kit.roads.length).toBeGreaterThan(80)
    // Verify kit.mjs v2 road row structure: [class, flags, halfWidthDm, x0, y0, ...]
    for (const row of kit.roads) {
      expect(row.length).toBeGreaterThanOrEqual(7)
      expect((row.length - 3) % 2).toBe(0)
      expect(row[2]).toBeGreaterThan(0)
    }
  })
})
