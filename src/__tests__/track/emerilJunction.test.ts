import { expect, it } from 'vitest'
import { GLOBAL_LEGS, LEG_GRID_M, getGlobalStationById } from '../../world/GlobalRailNetwork'
import { isStationOpen } from '../../world/openStations'
import { WORLD_LEG_WAYPOINTS } from '../../ui/worldMapData'
import { MEASURED_LINES } from '../../generated/lines'

it('keeps the Polar drafts closed while the map follows the connected Oreway main line to the real Emeril switch', () => {
  const from = getGlobalStationById('oreway'), to = getGlobalStationById('emeril-junction')
  expect([from.latDeg, from.lonDeg, from.elevationM]).toEqual([52.569557, -65.8803277, 535])
  expect([to.latDeg, to.lonDeg, to.elevationM]).toEqual([53.0498673, -66.2026769, 546.5])
  expect(isStationOpen(from.stationNumber - 1)).toBe(false)
  expect(isStationOpen(to.stationNumber - 1)).toBe(false)
  const line = MEASURED_LINES.find(l => l.id === 'oreway-emeril-junction')!
  const leg = GLOBAL_LEGS.find(l => l.fromStationId === from.id)!
  expect(leg.toStationId).toBe(to.id)
  expect(line.legM).toBe(61739)
  expect(Math.abs(leg.lengthM - line.legM!)).toBeLessThanOrEqual(LEG_GRID_M / 2)
  const points = WORLD_LEG_WAYPOINTS[leg.index]
  expect(points.length).toBeGreaterThan(20)
  expect(points[0][0]).toBeCloseTo(from.lonDeg, 3)
  expect(points[0][1]).toBeCloseTo(from.latDeg, 3)
  expect(points.at(-1)![0]).toBeCloseTo(to.lonDeg, 3)
  expect(points.at(-1)![1]).toBeCloseTo(to.latDeg, 3)
})
