import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { GLOBAL_LEGS, getGlobalStationById, getStationPlatformSide } from '../../world/GlobalRailNetwork'
import { isStationOpen } from '../../world/openStations'
import { evaluateElevation } from '../../world/WorldSpline'
import { legLineAt, legScapeCover, legWaterY, loadScapes } from '../../world/legScape'
import { bridgesWithoutOpening, legStructures } from '../../world/regions/LegStructures'
import { crossingsOf } from '../../world/crossings'
import { kitWater } from '../../world/stations/StationKitGeometry'
import { WORLD_LEG_WAYPOINTS } from '../../ui/worldMapData'

const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'kangirsuk')!
beforeAll(loadScapes)

it('keeps the two closed through stops on their shared platforms at +45 and +32 m', () => {
  const west = getGlobalStationById(leg.fromStationId)
  const east = getGlobalStationById(leg.toStationId)
  expect(west).toMatchObject({ latDeg: 60.0244, lonDeg: -70.042, region: 'north-atlantic' })
  expect(east).toMatchObject({ id: 'quaqtaq-portal', latDeg: 61.071, lonDeg: -69.594, region: 'north-atlantic', ianaTimeZone: 'America/Toronto' })
  expect(isStationOpen(west.index)).toBe(false)
  expect(isStationOpen(east.index)).toBe(false)
  expect(getStationPlatformSide(west.stationNumber)).toBe(-1)
  expect(getStationPlatformSide(east.stationNumber)).toBe(1)
  expect(WORLD_LEG_WAYPOINTS[leg.index].at(-1)).toEqual([east.lonDeg, east.latDeg])
  expect(evaluateElevation(leg.startS)).toBeCloseTo(45, 1)
  expect(evaluateElevation(leg.endS)).toBeCloseTo(32, 1)
})

it('faces the strait across dry rock at Quaqtaq Portal', () => {
  const kit = JSON.parse(readFileSync('public/stations/quaqtaq-portal.json', 'utf8'))
  const water = kitWater(kit)
  expect(kit.travelBearingDeg).toBe(356)
  for (let m = -180; m <= 180; m += 10) expect(water.contains(m, 0)).toBe(false)
  expect(water.contains(1600, 0)).toBe(true)
})

it('bores below the plateau lakes and carries the tidal inlet on an open deck', () => {
  const route = legLineAt(leg.startS + 1000, 0)!
  const structures = legStructures(leg)
  const at = (m: number) => structures.find(b => b.startM <= route.toGame(m) && route.toGame(m) <= b.endM)
  expect(bridgesWithoutOpening(leg)).toEqual([])
  expect(at(4200)?.kind).toBe('tunnel')
  expect(at(57295)?.kind).toBe('bridge')
  const s = leg.startS + route.toGame(57295)
  for (const side of [-16, 16]) expect(legScapeCover(s, side)?.lake).toBe(true)
  expect(legWaterY(s)).toBeCloseTo(0, 1)
  expect(evaluateElevation(s)).toBeGreaterThan(25)
  const crossings = crossingsOf(route.line.crossings)
  const inlet = crossings.find(c => c.kind === 'water' && Math.abs(c.points[c.mid].past - route.toGame(57295)) < 1)!
  const centre = inlet.points[inlet.mid]
  expect(evaluateElevation(leg.startS + centre.past) + centre.h).toBeCloseTo(0, 1)
})

it('holds the designed 18‰ limit through the platform transitions', () => {
  let peak = 0
  for (let s = leg.startS + 10; s <= leg.endS; s += 10) {
    peak = Math.max(peak, Math.abs(evaluateElevation(s) - evaluateElevation(s - 10)) * 100)
  }
  expect(peak).toBeLessThanOrEqual(18)
})
