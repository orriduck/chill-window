import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { GLOBAL_LEGS, getGlobalStationById, getStationPlatformSide, legRunSeconds } from '../../world/GlobalRailNetwork'
import { computeTunnelFactor, computeTunnelStyle, evaluateElevation } from '../../world/WorldSpline'
import { legLineAt, legScapeCover, legWaterY, loadScapes } from '../../world/legScape'
import { isStationOpen } from '../../world/openStations'
import { bridgesWithoutOpening, legStructures } from '../../world/regions/LegStructures'
import { kitWater } from '../../world/stations/StationKitGeometry'
import { WORLD_LEG_WAYPOINTS } from '../../ui/worldMapData'

const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'quaqtaq-portal')!
beforeAll(loadScapes)

it('keeps the two closed through platforms at their shared Hudson Strait heights', () => {
  const west = getGlobalStationById(leg.fromStationId)
  const east = getGlobalStationById(leg.toStationId)
  expect(west).toMatchObject({ latDeg: 61.071, lonDeg: -69.594, ianaTimeZone: 'America/Toronto' })
  expect(east).toMatchObject({ id: 'kimmirut', latDeg: 62.8495, lonDeg: -69.855, ianaTimeZone: 'America/Iqaluit' })
  for (const stop of [west, east]) {
    expect(isStationOpen(stop.index)).toBe(false)
    expect(getStationPlatformSide(stop.stationNumber)).toBe(1)
  }
  expect(evaluateElevation(leg.startS)).toBeCloseTo(32, 1)
  expect(evaluateElevation(leg.endS)).toBeCloseTo(35, 1)
  expect(WORLD_LEG_WAYPOINTS[leg.index].at(-1)).toEqual([east.lonDeg, east.latDeg])
})

it('lands on rock on the far side of the inlet at Kimmirut', () => {
  const kit = JSON.parse(readFileSync('public/stations/kimmirut.json', 'utf8'))
  const water = kitWater(kit)
  expect(kit.travelBearingDeg).toBe(20)
  for (let m = -200; m <= 200; m += 10) expect(water.contains(m, 0)).toBe(false)
  // On the final approach the station kit owns the near shore.
  expect(water.contains(-938, 0)).toBe(true)
})

it('keeps the 320 second subsea enclosure aligned with the portals, distinct from the rock tunnels', () => {
  const { toGame } = legLineAt(leg.startS + 1000, 0)!
  const a = toGame(48000), b = toGame(64000)
  expect(leg.tunnelRangeInLeg?.[0]).toBeCloseTo(a, 5)
  expect(leg.tunnelRangeInLeg?.[1]).toBeCloseTo(b, 5)
  expect(legRunSeconds(leg.lengthM, a, b, 180)).toBeCloseTo(320, 2)
  for (const m of [600, 209000]) expect(computeTunnelStyle(leg.startS + toGame(m))).toBe('mountain')
  for (const m of [a - 100, b + 100]) expect(computeTunnelFactor(leg.startS + m)).toBe(0)
  for (const m of [a + 100, (a + b) / 2, b - 100]) {
    expect(computeTunnelStyle(leg.startS + m)).toBe('subsea')
    expect(computeTunnelFactor(leg.startS + m)).toBe(1)
  }
  const low = leg.startS + (a + b) / 2
  expect(legWaterY(low)).toBeCloseTo(0, 1)
  expect(evaluateElevation(low)).toBeCloseTo(-87, 1)
})

it('carries both exposed approaches and the inlet on continuous open decks', () => {
  const { toGame } = legLineAt(leg.startS + 1000, 0)!
  expect(bridgesWithoutOpening(leg)).toEqual([])
  const decks = legStructures(leg).filter(x => x.kind === 'bridge')
  for (const [start, end] of [[1100, 47900], [64100, 202600], [211920, 213110]]) {
    let next = toGame(start)
    for (const d of decks.filter(d => d.startM >= toGame(start) - 0.01 && d.startM < toGame(end))) {
      expect(d.startM).toBeCloseTo(next, 2)
      next = d.endM
    }
    expect(next).toBeCloseTo(toGame(end), 2)
    const mid = leg.startS + toGame((start + end) / 2)
    if (start < 200000) expect(legScapeCover(mid, 16)?.lake).toBe(true)
    expect(legWaterY(mid)).toBeCloseTo(0, 1)
    expect(evaluateElevation(mid)).toBeGreaterThan(start < 200000 ? 50 : 25)
  }
})

it('limits the dive and both eased station approaches to 15 per mille', () => {
  let peak = 0
  for (let s = leg.startS + 10; s <= leg.endS; s += 10) {
    peak = Math.max(peak, Math.abs(evaluateElevation(s) - evaluateElevation(s - 10)) * 100)
  }
  expect(peak).toBeLessThanOrEqual(15)
})
