import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { GLOBAL_LEGS, aboveTreeLine, getGlobalStationById, getLegAtDistance, getStationPlatformSide } from '../../world/GlobalRailNetwork'
import { computeTunnelStyle, evaluateElevation } from '../../world/WorldSpline'
import { legLineAt, legScapeCover, legWaterY, loadScapes } from '../../world/legScape'
import { isStationOpen } from '../../world/openStations'
import { bridgesWithoutOpening, legStructures } from '../../world/regions/LegStructures'
import { groundClasses, kitWater } from '../../world/stations/StationKitGeometry'
import { WORLD_LEG_WAYPOINTS } from '../../ui/worldMapData'

const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'iqaluit')!
const kit = JSON.parse(readFileSync('public/stations/pangnirtung.json', 'utf8'))
beforeAll(loadScapes)

it('meets the closed through stops on the correct side at their shared rail heights', () => {
  const west = getGlobalStationById(leg.fromStationId)
  const east = getGlobalStationById(leg.toStationId)
  expect(west).toMatchObject({ latDeg: 63.7645, lonDeg: -68.601, ianaTimeZone: 'America/Iqaluit' })
  expect(east).toMatchObject({ id: 'pangnirtung', latDeg: 66.1573, lonDeg: -65.6635, ianaTimeZone: 'America/Iqaluit' })
  for (const st of [west, east]) expect(isStationOpen(st.index)).toBe(false)
  expect(getStationPlatformSide(west.stationNumber)).toBe(-1)
  expect(getStationPlatformSide(east.stationNumber)).toBe(1)
  expect(evaluateElevation(leg.startS)).toBeCloseTo(34, 1)
  expect(evaluateElevation(leg.endS)).toBeCloseTo(25, 1)
  expect(WORLD_LEG_WAYPOINTS[leg.index].at(-1)).toEqual([east.lonDeg, east.latDeg])
})

it('keeps the Pangnirtung platform and both running tracks on the dry side of the fjord', () => {
  const water = kitWater(kit)
  expect(kit.travelBearingDeg).toBe(55)
  for (let m = -200; m <= 200; m += 10) {
    for (const left of [-12, -4.2, 0, 8]) expect(water.contains(m, left)).toBe(false)
  }
  expect(water.contains(0, 250)).toBe(true)
})

it('keeps the tundra above the tree line and leaves exposed ground in place of garden lawns', () => {
  for (const m of [0, 64000, 180000, 340000, leg.lengthM]) {
    expect(aboveTreeLine(getLegAtDistance(leg.startS + m))).toBe(true)
  }
  const ground = groundClasses({ id: kit.id, green: [[0, 0, 100, 0, 100, 100, 0, 100]] }, () => true)
  expect(ground(5, 5, 0, 0)).toBeNull()
  expect(kit.trees).toEqual([])
})

it('carries the railway above inland channels and the tidal sound, then through the granite ridge', () => {
  const { toGame } = legLineAt(leg.startS + 1000, 0)!
  expect(bridgesWithoutOpening(leg)).toEqual([])
  const decks = legStructures(leg).filter(s => s.kind === 'bridge')
  for (const [m, level] of [[1040, 14], [190600, 3], [215300, 25], [225000, 0], [300000, 0], [330000, 0]]) {
    const s = leg.startS + toGame(m)
    expect(decks.some(d => d.startM <= toGame(m) && d.endM >= toGame(m)), String(m)).toBe(true)
    expect(legWaterY(s)).toBeCloseTo(level, 1)
    expect(legScapeCover(s, 16)?.lake).toBe(true)
    expect(evaluateElevation(s)).toBeGreaterThan(level + 4)
  }
  expect(computeTunnelStyle(leg.startS + toGame(340000))).toBe('mountain')
})

it('climbs the plateau without a grade spike where the level station apron ends', () => {
  let peak = 0, grade = 0
  for (let s = leg.startS + 10; s <= leg.endS; s += 10) {
    const y = evaluateElevation(s)
    peak = Math.max(peak, y)
    grade = Math.max(grade, Math.abs(y - evaluateElevation(s - 10)) * 100)
  }
  expect(peak).toBeGreaterThan(590)
  expect(peak).toBeLessThanOrEqual(610)
  expect(grade).toBeLessThanOrEqual(18)
})
