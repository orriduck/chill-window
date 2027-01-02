import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  KANGERLUSSUAQ_ACCESS_ROAD,
  KANGERLUSSUAQ_CLEARANCES_M,
  KANGERLUSSUAQ_LOCKED_ANCHOR,
  KANGERLUSSUAQ_STATION_KIT
} from '../../world/greenland/sisimiutKangerlussuaq'

const osm = JSON.parse(readFileSync('docs/landscape/stations/osm/kangerlussuaq.json', 'utf8'))
const streets = JSON.parse(readFileSync('docs/landscape/stations/streets/kangerlussuaq.json', 'utf8'))
const kit = JSON.parse(readFileSync('docs/landscape/stations/provisional/kangerlussuaq.json', 'utf8'))
const accessGeojson = JSON.parse(readFileSync('docs/landscape/greenland-station-access.geojson', 'utf8'))

describe('Kangerlussuaq station access road and dry-land clearances', () => {
  it('connects the west forecourt exit directly to Marius Olsen-ip Aqq. (no isolated parking island)', () => {
    const start = KANGERLUSSUAQ_ACCESS_ROAD.coordinatesLatLon[0]
    const end = KANGERLUSSUAQ_ACCESS_ROAD.coordinatesLatLon.at(-1)!
    expect(KANGERLUSSUAQ_STATION_KIT.forecourtSide).toBe('west')
    expect(KANGERLUSSUAQ_ACCESS_ROAD.targetOsmWay).toBe('way/355250455')
    expect(KANGERLUSSUAQ_ACCESS_ROAD.gradePct).toBeLessThan(3.0)
    expect(start[0]).toBeCloseTo(end[0], 6)
    expect(end[1]).toBeLessThan(start[1])

    const streetAccess = streets.ways.find((w: { id: string }) => w.id === 'virtual/kangerlussuaq-station-access')
    expect(streetAccess).toBeDefined()
    expect(streets.joins[0]).toMatchObject({
      way: 'virtual/kangerlussuaq-station-access',
      targetWay: 'way/355250455',
      targetName: 'Marius Olsen-ip Aqq.'
    })

    // Matches the proposed town street named in greenland-station-access.geojson
    const refFeature = accessGeojson.features.find((f: { properties: { station: string } }) => f.properties.station === 'kangerlussuaq')
    expect(refFeature.properties.osmWay).toBe('https://www.openstreetmap.org/way/355250455')
    expect(refFeature.properties.connection).toBe('Marius Olsen-ip Aqq.')
  })

  it('keeps the dry-land footprint clear of Runway 09/27, Watson River and buildings', () => {
    expect(KANGERLUSSUAQ_CLEARANCES_M.runway0927Way213122804).toBeGreaterThanOrEqual(400)
    expect(KANGERLUSSUAQ_CLEARANCES_M.aerodromeWay181241264).toBeGreaterThanOrEqual(150)
    expect(KANGERLUSSUAQ_CLEARANCES_M.watsonRiverCenterline).toBeGreaterThanOrEqual(150)
    expect(KANGERLUSSUAQ_CLEARANCES_M.watsonRiverWaterPolyRel2418264).toBeGreaterThanOrEqual(25)
    expect(KANGERLUSSUAQ_CLEARANCES_M.nearestBuilding).toBeGreaterThanOrEqual(20)
    expect(osm.frame.origin).toEqual([KANGERLUSSUAQ_LOCKED_ANCHOR.lat, KANGERLUSSUAQ_LOCKED_ANCHOR.lon])
    expect(osm.frame.travelBearingDeg).toBe(KANGERLUSSUAQ_LOCKED_ANCHOR.travelBearingDeg)
    expect(kit.roads.length).toBeGreaterThan(50)
    // Verify kit.mjs v2 road row structure: [class, flags, halfWidthDm, x0, y0, ...]
    for (const row of kit.roads) {
      expect(row.length).toBeGreaterThanOrEqual(7)
      expect((row.length - 3) % 2).toBe(0)
      expect(row[2]).toBeGreaterThan(0)
    }
  })
})
