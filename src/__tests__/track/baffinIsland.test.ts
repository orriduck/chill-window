import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { GLOBAL_LEGS, getGlobalStationById, getStationPlatformSide } from '../../world/GlobalRailNetwork'
import { computeTunnelStyle, evaluateElevation } from '../../world/WorldSpline'
import { legLineAt, legScapeCover, legWaterY, loadScapes } from '../../world/legScape'
import { isStationOpen } from '../../world/openStations'
import { bridgesWithoutOpening, legStructures } from '../../world/regions/LegStructures'
import { kitWater } from '../../world/stations/StationKitGeometry'
import { WORLD_LEG_WAYPOINTS } from '../../ui/worldMapData'

const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'kimmirut')!
beforeAll(loadScapes)

it('joins the closed Baffin through stops at their shared rail levels and platform sides', () => {
  const west = getGlobalStationById(leg.fromStationId)
  const east = getGlobalStationById(leg.toStationId)
  expect(west).toMatchObject({ latDeg: 62.8495, lonDeg: -69.855, ianaTimeZone: 'America/Iqaluit' })
  expect(east).toMatchObject({ id: 'iqaluit', latDeg: 63.7645, lonDeg: -68.601, ianaTimeZone: 'America/Iqaluit' })
  for (const stop of [west, east]) expect(isStationOpen(stop.index)).toBe(false)
  expect(getStationPlatformSide(west.stationNumber)).toBe(1)
  expect(getStationPlatformSide(east.stationNumber)).toBe(-1)
  expect(evaluateElevation(leg.startS)).toBeCloseTo(35, 1)
  expect(evaluateElevation(leg.endS)).toBeCloseTo(34, 1)
  expect(WORLD_LEG_WAYPOINTS[leg.index].at(-1)).toEqual([east.lonDeg, east.latDeg])
})

it('keeps the Iqaluit platform and both tracks above the dry bank beyond the approach ponds', () => {
  const kit = JSON.parse(readFileSync('public/stations/iqaluit.json', 'utf8'))
  const water = kitWater(kit)
  expect(kit.travelBearingDeg).toBe(25)
  for (let m = -200; m <= 200; m += 10) {
    for (const left of [-12, -4.2, 0, 8]) expect(water.contains(m, left)).toBe(false)
  }
  expect(water.contains(-350, 0)).toBe(true)
  expect(water.contains(-620, 0)).toBe(true)
})

it('crosses the Kimmirut lake and Frobisher Bay on open decks, with rock bores in the uplands', () => {
  const { toGame } = legLineAt(leg.startS + 1000, 0)!
  expect(bridgesWithoutOpening(leg)).toEqual([])
  const decks = legStructures(leg).filter(s => s.kind === 'bridge')
  for (const m of [2100, 2700, 73053, 84742, 134000, 138490, 138770]) {
    expect(decks.some(d => d.startM <= toGame(m) && d.endM >= toGame(m)), String(m)).toBe(true)
  }
  const bay = leg.startS + toGame(134000)
  expect(legWaterY(bay)).toBeCloseTo(0, 1)
  expect(legScapeCover(bay, 16)?.lake).toBe(true)
  expect(evaluateElevation(bay)).toBeGreaterThan(30)
  expect(computeTunnelStyle(leg.startS + toGame(96000))).toBe('mountain')
})

it('keeps the upland lakes at their own levels above the tide', () => {
  const { toGame } = legLineAt(leg.startS + 1000, 0)!
  for (const [m, level] of [[26300, 308.6], [28900, 309.3]]) {
    const s = leg.startS + toGame(m)
    expect(legWaterY(s)).toBeCloseTo(level, 1)
    expect(legScapeCover(s, 16)?.lake).toBe(true)
    expect(evaluateElevation(s)).toBeGreaterThan(level + 4)
  }
})

it('reaches the upland crest without a grade step on either station approach', () => {
  let grade = 0, crest = 0
  for (let s = leg.startS + 10; s <= leg.endS; s += 10) {
    const y = evaluateElevation(s), slope = Math.abs(y - evaluateElevation(s - 10)) * 100
    crest = Math.max(crest, y)
    grade = Math.max(grade, slope)
  }
  expect(crest).toBeGreaterThan(550)
  expect(crest).toBeLessThanOrEqual(610)
  expect(grade).toBeLessThanOrEqual(18)
})
