import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { GLOBAL_LEGS, getGlobalStationById, getStationPlatformSide, LEG_GRID_M } from '../../world/GlobalRailNetwork'
import { legLineAt, legScapeCover, legWaterY, loadScapes } from '../../world/legScape'
import { isStationOpen, sectionAhead } from '../../world/openStations'
import { departureProfile, departureProfileHeight } from '../../world/railProfile'
import { WORLD_LEG_WAYPOINTS } from '../../ui/worldMapData'

const station = getGlobalStationById('sept-iles')
const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'port-cartier')!

it('boards at the Sept-Îles hub on the same side as the Rue Retty hall in either direction', () => {
  const kit = JSON.parse(readFileSync('public/stations/sept-iles.json', 'utf8'))
  expect(station).toMatchObject({ name: 'Sept-Îles', country: 'Canada', tier: 'hub', region: 'maritimes' })
  expect(leg.toStationId).toBe(station.id)
  expect(isStationOpen(leg.toStationIndex)).toBe(true)
  expect(sectionAhead(leg.fromStationIndex, 1)?.[1]).toBe(leg.toStationIndex)
  expect(sectionAhead(leg.toStationIndex, -1)?.[1]).toBe(leg.fromStationIndex)
  const side = getStationPlatformSide(station.stationNumber)
  const edges = kit.station.pts.filter((_: number, i: number) => i % 2).map((dm: number) => side * dm / 10)
  expect(Math.min(...edges)).toBeGreaterThan(10)
  expect(kit.travelBearingDeg).toBeCloseTo(51.3, 1)
  const [lon, lat] = WORLD_LEG_WAYPOINTS[leg.index].at(-1)!
  expect(lon).toBeCloseTo(station.lonDeg, 3)
  expect(lat).toBeCloseTo(station.latDeg, 3)
})

it('carries the rails above open water at Sainte-Marguerite and across the bay, with dry ground at Pointe-Noire', async () => {
  await loadScapes()
  const route = legLineAt(leg.startS + 22000, 1)!
  expect(route.line.id).toBe('port-cartier-sept-iles')
  expect(Math.abs(leg.lengthM - route.line.legM!)).toBeLessThanOrEqual(LEG_GRID_M / 2)
  const profile = departureProfile('port-cartier')!
  for (const m of [21600, 33000]) {
    const s = leg.startS + route.toGame(m)
    expect(profile.bridges.some(([a, b]) => a < m && m < b)).toBe(true)
    expect(Number.isFinite(legWaterY(s))).toBe(true)
    expect(departureProfileHeight(profile, m) + 18).toBeGreaterThan(10)
    for (const left of [-55, 55]) expect(legScapeCover(s, left)?.lake).toBe(true)
  }
  expect(legScapeCover(leg.startS + route.toGame(26000), 55)?.lake).toBe(false)
})
