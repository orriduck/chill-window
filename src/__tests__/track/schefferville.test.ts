import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { GLOBAL_LEGS, getGlobalStationById, getStationPlatformSide, getStationStopS, LEG_GRID_M } from '../../world/GlobalRailNetwork'
import { evaluateElevation } from '../../world/WorldSpline'
import { terminusFoldForStop } from '../../world/terminus'
import { isStationOpen } from '../../world/openStations'
import { loadScapes } from '../../world/legScape'
import { departureProfile, departureProfileHeight } from '../../world/railProfile'
import { WORLD_LEG_WAYPOINTS } from '../../ui/worldMapData'

it('arrives at the mapped Schefferville passenger stop with the hall on the right', async () => {
  await loadScapes()
  const station = getGlobalStationById('schefferville')
  const start = getGlobalStationById('menihek')
  const leg = GLOBAL_LEGS.find(l => l.fromStationId === start.id)!
  expect([start.latDeg, start.lonDeg]).toEqual([54.4585219, -66.5987006])
  expect([station.latDeg, station.lonDeg]).toEqual([54.8152016, -66.8352623])
  expect(leg.toStationId).toBe(station.id)
  expect(Math.abs(leg.lengthM - 46863)).toBeLessThanOrEqual(LEG_GRID_M / 2)
  expect(isStationOpen(start.stationNumber - 1)).toBe(true)
  expect(isStationOpen(station.stationNumber - 1)).toBe(true)
  expect(getStationPlatformSide(station.stationNumber)).toBe(-1)
  const kit = JSON.parse(readFileSync('public/stations/schefferville.json', 'utf8'))
  expect(Math.max(...kit.station.pts.filter((_: number, i: number) => i % 2))).toBeLessThan(0)
  const [lon, lat] = WORLD_LEG_WAYPOINTS[leg.index].at(-1)!
  expect(lon).toBeCloseTo(station.lonDeg, 3)
  expect(lat).toBeCloseTo(station.latDeg, 3)
  const profile = departureProfile(start.id)!
  expect(departureProfileHeight(profile, 46863) + 489).toBeCloseTo(521, 1)
  expect(profile.tunnels).toEqual([])
  expect(profile.bridges).toHaveLength(2)
})

it('returns through the Schefferville yard at the inbound rail height', async () => {
  await loadScapes()
  const index = getGlobalStationById('schefferville').stationNumber
  const stop = getStationStopS(index)
  const { foldS } = terminusFoldForStop(index, stop)!
  expect(evaluateElevation(foldS)).toBeCloseTo(evaluateElevation(stop), 2)
  for (const metres of [34, 768, 2200, 3958, 4922, 9600]) {
    expect(evaluateElevation(foldS + metres)).toBeCloseTo(evaluateElevation(foldS - metres), 2)
  }
})

it('keeps the departure above Menihek Lakes past the north end of the dam', async () => {
  await loadScapes()
  const station = getGlobalStationById('menihek')
  const stop = getStationStopS(station.stationNumber)
  const datum = evaluateElevation(stop) - 489
  for (let d = 0; d <= 3260; d += 2) {
    expect(evaluateElevation(stop + d) - datum).toBeGreaterThanOrEqual(484.5 + 3)
  }
})
