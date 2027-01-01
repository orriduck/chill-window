import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { GLOBAL_LEGS, getGlobalStationById, getStationPlatformSide, LEG_GRID_M } from '../../world/GlobalRailNetwork'
import { isStationOpen } from '../../world/openStations'
import { loadScapes } from '../../world/legScape'
import { departureProfile, departureProfileHeight } from '../../world/railProfile'
import { WORLD_LEG_WAYPOINTS } from '../../ui/worldMapData'

it('arrives at the mapped Schefferville passenger stop with the hall on the right, pending opening', async () => {
  await loadScapes()
  const station = getGlobalStationById('schefferville')
  const start = getGlobalStationById('menihek')
  const leg = GLOBAL_LEGS.find(l => l.fromStationId === start.id)!
  expect([start.latDeg, start.lonDeg]).toEqual([54.4585735, -66.5985922])
  expect([station.latDeg, station.lonDeg]).toEqual([54.8152016, -66.8352623])
  expect(leg.toStationId).toBe(station.id)
  expect(Math.abs(leg.lengthM - 46862)).toBeLessThanOrEqual(LEG_GRID_M / 2)
  expect(isStationOpen(start.stationNumber)).toBe(false)
  expect(isStationOpen(station.stationNumber)).toBe(false)
  expect(getStationPlatformSide(station.stationNumber)).toBe(-1)
  const kit = JSON.parse(readFileSync('public/stations/schefferville.json', 'utf8'))
  expect(Math.max(...kit.station.pts.filter((_: number, i: number) => i % 2))).toBeLessThan(0)
  const [lon, lat] = WORLD_LEG_WAYPOINTS[leg.index].at(-1)!
  expect(lon).toBeCloseTo(station.lonDeg, 3)
  expect(lat).toBeCloseTo(station.latDeg, 3)
  const profile = departureProfile(start.id)!
  expect(departureProfileHeight(profile, 46862) + 495).toBeCloseTo(521, 1)
  expect(profile.tunnels).toEqual([])
  expect(profile.bridges).toHaveLength(2)
})
