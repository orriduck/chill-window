import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { GLOBAL_LEGS, aboveTreeLine, getGlobalStationById, getLegAtDistance, getStationPlatformSide } from '../../world/GlobalRailNetwork'
import { computeTunnelStyle, evaluateCurvature, evaluateElevation } from '../../world/WorldSpline'
import { legLineAt, legScapeCover, legWaterY, loadScapes } from '../../world/legScape'
import { isStationOpen } from '../../world/openStations'
import { bridgesWithoutOpening, legStructures } from '../../world/regions/LegStructures'
import { groundClasses, kitWater } from '../../world/stations/StationKitGeometry'
import { WORLD_LEG_WAYPOINTS } from '../../ui/worldMapData'

const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'pangnirtung')!
const kit = JSON.parse(readFileSync('public/stations/pangnirtung.json', 'utf8'))
beforeAll(loadScapes)

it('joins the two closed Baffin stops at the mapped positions, platform sides and rail levels', () => {
  const start = getGlobalStationById(leg.fromStationId)
  const end = getGlobalStationById(leg.toStationId)
  expect(start).toMatchObject({ latDeg: 66.1573, lonDeg: -65.6635 })
  expect(end).toMatchObject({ id: 'qikiqtarjuaq', latDeg: 67.56518, lonDeg: -64.0173261 })
  for (const stop of [start, end]) {
    expect(stop.ianaTimeZone).toBe('America/Iqaluit')
    expect(isStationOpen(stop.stationNumber - 1)).toBe(false)
    expect(getStationPlatformSide(stop.stationNumber)).toBe(1)
  }
  expect(evaluateElevation(leg.startS)).toBeCloseTo(25, 2)
  expect(evaluateElevation(leg.endS)).toBeCloseTo(12, 2)
  const path = WORLD_LEG_WAYPOINTS[leg.index]
  expect(path[0]).toEqual([start.lonDeg, start.latDeg])
  expect(path.at(-1)).toEqual([end.lonDeg, end.latDeg])
})

it('keeps the fjord off both tracks and the Pangnirtung platform', () => {
  const water = kitWater(kit)
  for (let m = -200; m <= 200; m += 10) {
    for (const left of [-12, -4.2, 0, 8]) expect(water.contains(m, left)).toBe(false)
  }
  expect(water.contains(0, 250)).toBe(true)
})

it('leaves granite and low heath in place of trees and lawns from coast to coast', () => {
  for (let m = 0; m < leg.lengthM; m += 1000) {
    expect(aboveTreeLine(getLegAtDistance(leg.startS + m))).toBe(true)
  }
  for (const id of [leg.fromStationId, leg.toStationId]) {
    const ground = groundClasses({ id, green: [[0, 0, 100, 0, 100, 100, 0, 100]] }, () => true)
    expect(ground(5, 5, 0, 0)).toBeNull()
  }
  expect(kit.trees).toEqual([])
})

it('takes the pass in rock and carries both the lake and tidal approaches on decks', () => {
  const { toGame } = legLineAt(leg.startS + 1000, 0)!
  expect(bridgesWithoutOpening(leg)).toEqual([])
  const decks = legStructures(leg).filter(s => s.kind === 'bridge')
  for (const [m, level] of [[10500, 0], [62000, 375], [119000, 0], [141000, 0], [184000, 0], [194000, 0]]) {
    const s = leg.startS + toGame(m)
    expect(decks.some(d => d.startM <= toGame(m) && d.endM >= toGame(m)), String(m)).toBe(true)
    expect(legWaterY(s)).toBeCloseTo(level, 1)
    expect(legScapeCover(s, 16)?.lake).toBe(true)
    expect(evaluateElevation(s)).toBeGreaterThan(level + 4)
  }
  expect(computeTunnelStyle(leg.startS + toGame(68000))).toBe('mountain')
})

it('holds the grade through the pass and eases into the northbound island platform', () => {
  let grade = 0, rate = 0
  for (let s = leg.startS + 10; s <= leg.endS; s += 10) {
    grade = Math.max(grade, Math.abs(evaluateElevation(s) - evaluateElevation(s - 10)) * 100)
  }
  for (let s = leg.endS; s > leg.endS - 1000; s -= 10) {
    rate = Math.max(rate, Math.abs(evaluateCurvature(s) - evaluateCurvature(s - 10)) / 10)
  }
  expect(grade).toBeLessThanOrEqual(18)
  expect(rate).toBeLessThan(0.00008)
})
