import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { GLOBAL_LEGS, getGlobalStationById, getStationPlatformSide } from '../../world/GlobalRailNetwork'
import { isStationOpen } from '../../world/openStations'
import { evaluateElevation } from '../../world/WorldSpline'
import { legLineAt, legScapeCover, legWaterY, loadScapes } from '../../world/legScape'
import { bridgesWithoutOpening, legStructures } from '../../world/regions/LegStructures'
import { crossingsOf } from '../../world/crossings'
import { kitWater } from '../../world/stations/StationKitGeometry'
import { decodeRoads } from '../../world/stations/legRoads'
import { WORLD_LEG_WAYPOINTS } from '../../ui/worldMapData'

const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'kuujjuaq')!
const kit = JSON.parse(readFileSync('public/stations/kangirsuk.json', 'utf8'))
beforeAll(loadScapes)

it('keeps the proposed stops closed and meets both shared platforms at their design datum', () => {
  const west = getGlobalStationById(leg.fromStationId)
  const east = getGlobalStationById(leg.toStationId)
  expect(west).toMatchObject({ latDeg: 58.1163, lonDeg: -68.3696, region: 'north-atlantic' })
  expect(east).toMatchObject({ id: 'kangirsuk', latDeg: 60.0244, lonDeg: -70.042, region: 'north-atlantic', ianaTimeZone: 'America/Toronto' })
  expect(isStationOpen(west.index)).toBe(false)
  expect(isStationOpen(east.index)).toBe(false)
  expect(getStationPlatformSide(west.stationNumber)).toBe(1)
  expect(getStationPlatformSide(east.stationNumber)).toBe(-1)
  expect(kit.travelBearingDeg).toBe(10)
  expect(WORLD_LEG_WAYPOINTS[leg.index].at(-1)).toEqual([east.lonDeg, east.latDeg])
  expect(evaluateElevation(leg.startS)).toBeCloseTo(39, 1)
  expect(evaluateElevation(leg.endS)).toBeCloseTo(45, 1)
  for (const offset of [-180, 0, 180]) expect(kitWater(kit).contains(offset, 0)).toBe(false)
})

it('carries both tidal reaches on decks above the project sea plane', () => {
  const route = legLineAt(leg.startS + 1000, 0)!
  expect(bridgesWithoutOpening(leg)).toEqual([])
  for (const m of [128000, 272000]) {
    const past = route.toGame(m)
    const s = leg.startS + past
    expect(legStructures(leg).some(b => b.kind === 'bridge' && b.startM <= past && past <= b.endM)).toBe(true)
    expect(legWaterY(s)).toBeCloseTo(0, 1)
    expect(evaluateElevation(s)).toBeGreaterThan(25)
    for (const side of [-55, 55]) expect(legScapeCover(s, side)?.lake).toBe(true)
    const river = crossingsOf(route.line.crossings).find(c => c.kind === 'water' && c.span &&
      c.points[c.mid].past + c.span[0] <= past && c.points[c.mid].past + c.span[1] >= past)!
    const centre = river.points[river.mid]
    expect(evaluateElevation(leg.startS + centre.past) + centre.h).toBeCloseTo(0, 1)
  }
  expect(kitWater(kit).contains(-2500, 0)).toBe(true)
})

it('keeps the road approaches after the long gap north of Kuujjuaq', async () => {
  const route = legLineAt(leg.startS + 1000, 0)!
  const { roads } = decodeRoads(await route.line.roads!(), route.toGame)
  expect(roads.some(r => r.from < 2500)).toBe(true)
  expect(roads.some(r => r.from > 113000 && r.to < 120000)).toBe(true)
  expect(roads.some(r => r.from < 10000 && r.to > 110000)).toBe(false)
})

it('stays below 18‰ including the platform transitions', () => {
  let peak = 0
  for (let s = leg.startS + 10; s <= leg.endS; s += 10) {
    peak = Math.max(peak, Math.abs(evaluateElevation(s) - evaluateElevation(s - 10)) * 100)
  }
  expect(peak).toBeLessThanOrEqual(18)
})
