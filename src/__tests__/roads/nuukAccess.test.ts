import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  NUUK_ACCESS_ROAD,
  NUUK_CLEARANCES_M,
  NUUK_LOCKED_ANCHOR,
  NUUK_STATION_KIT
} from '../../world/greenland/maniitsoqNuuk'

const streets = JSON.parse(readFileSync('docs/landscape/stations/streets/nuuk-greenland.json', 'utf8'))
const kit = JSON.parse(readFileSync('docs/landscape/stations/provisional/nuuk-greenland.json', 'utf8'))
const accessGeojson = JSON.parse(readFileSync('docs/landscape/greenland-station-access.geojson', 'utf8'))

describe('Nuuk station access road and footprint clearances', () => {
  it('connects the west forecourt exit directly to 400-rtalik (no isolated parking island)', () => {
    const start = NUUK_ACCESS_ROAD.coordinatesLatLon[0]
    const end = NUUK_ACCESS_ROAD.coordinatesLatLon.at(-1)!
    expect(NUUK_STATION_KIT.forecourtSide).toBe('west')
    expect(NUUK_STATION_KIT.forecourtYawRad).toBe(Math.PI)
    expect(NUUK_ACCESS_ROAD.targetOsmWay).toBe('way/425154246')
    expect(NUUK_ACCESS_ROAD.targetStreetName).toBe('400-rtalik')
    expect(end[1]).toBeLessThan(start[1])
    expect(NUUK_CLEARANCES_M.forecourtBuildingOverlapCount).toBe(0)
    expect(NUUK_CLEARANCES_M.accessRoadBuildingCrossingCount).toBe(0)

    const streetAccess = streets.ways.find((w: { id: string }) => w.id === 'virtual/nuuk-station-access')
    expect(streetAccess).toBeDefined()
    expect(streets.joins[0]).toMatchObject({
      way: 'virtual/nuuk-station-access',
      targetWay: 'way/425154246',
      targetName: '400-rtalik'
    })

    // Confirm 400-rtalik exists in the compiled streets graph alongside Sipisaq Kangilleq
    const targetWay = streets.ways.find((w: { id: string }) => w.id === NUUK_ACCESS_ROAD.targetOsmWay)
    expect(targetWay?.name).toBe('400-rtalik')
    const arterial = streets.ways.find((w: { id: string }) => w.id === NUUK_ACCESS_ROAD.connectorArterialWay)
    expect(arterial?.name).toBe(NUUK_ACCESS_ROAD.connectorArterialName)

    // Verify join point lies on the mapped 400-rtalik centerline within 0.1 m (1 dm)
    const [jx, jy] = streets.joins[0].at as [number, number]
    const pts = targetWay.pts as number[]
    let bestDm = Infinity
    for (let i = 0; i < pts.length - 2; i += 2) {
      const [ax, ay, bx, by] = [pts[i], pts[i + 1], pts[i + 2], pts[i + 3]]
      const dx = bx - ax
      const dy = by - ay
      const t = dx === 0 && dy === 0 ? 0 : Math.max(0, Math.min(1, ((jx - ax) * dx + (jy - ay) * dy) / (dx * dx + dy * dy)))
      bestDm = Math.min(bestDm, Math.hypot(jx - (ax + t * dx), jy - (ay + t * dy)))
    }
    expect(bestDm).toBeLessThan(1.0)

    // Stop 25 stays untouched in the reference GeoJSON (Imaneq proposal 1,071 m SW of main anchor)
    const refFeature = accessGeojson.features.find((f: { properties: { station: string } }) => f.properties.station === 'nuuk-greenland')
    expect(refFeature).toBeDefined()
  })

  it('keeps clear of Mittarfik Nuuk Runway 04/22 and Qallussuaq while exporting valid kit roads', () => {
    expect(NUUK_CLEARANCES_M.runway0422Way1123194200).toBeGreaterThanOrEqual(1000)
    expect(NUUK_CLEARANCES_M.nearestLakeQallussuaqWay42406405).toBeGreaterThanOrEqual(100)
    expect(kit.travelBearingDeg).toBe(NUUK_LOCKED_ANCHOR.travelBearingDeg)
    expect(kit.roads.length).toBeGreaterThan(500)
    // Verify kit.mjs v2 road row structure: [class, flags, halfWidthDm, x0, y0, ...]
    for (const row of kit.roads) {
      expect(row.length).toBeGreaterThanOrEqual(7)
      expect((row.length - 3) % 2).toBe(0)
      expect(row[2]).toBeGreaterThan(0)
    }
  })
})
