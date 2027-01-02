import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { GLOBAL_LEGS, getGlobalStationById } from '../../world/GlobalRailNetwork'
import { isStationOpen } from '../../world/openStations'
import { legLineAt, legWaterY, loadScapes } from '../../world/legScape'
import { crossingsOf } from '../../world/crossings'
import { decodeStationKitTerrain } from '../../world/stations/stationKits'
import { stationPanoramaShapes } from '../../world/stations/StationPanorama'
import { kitWater } from '../../world/stations/StationKitGeometry'
import { evaluateElevation } from '../../world/WorldSpline'
import { bridgesWithoutOpening } from '../../world/regions/LegStructures'
import { WORLD_LEG_WAYPOINTS } from '../../ui/worldMapData'

const kit = JSON.parse(readFileSync('public/stations/kuujjuaq.json', 'utf8'))
const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'schefferville')!
beforeAll(loadScapes)

it('opens the Nunavik line and meets the Kuujjuaq handoff on the map and at the platform', () => {
  const east = getGlobalStationById('kuujjuaq')
  expect(leg.toStationId).toBe(east.id)
  expect(isStationOpen(leg.fromStationIndex)).toBe(true)
  expect(isStationOpen(leg.toStationIndex)).toBe(true)
  expect(east).toMatchObject({ latDeg: 58.1163, lonDeg: -68.3696, ianaTimeZone: 'America/Toronto', region: 'north-atlantic', treeDensity: 0 })
  expect(kit.travelBearingDeg).toBe(350)
  expect(WORLD_LEG_WAYPOINTS[leg.index].at(-1)).toEqual([east.lonDeg, east.latDeg])
  expect(evaluateElevation(leg.startS)).toBeCloseTo(521, 1)
  expect(evaluateElevation(leg.endS)).toBeCloseTo(39, 1)
})

it('keeps the Koksoak deck above both tidal channels on the approach to the west bank', () => {
  const route = legLineAt(leg.endS - 2500, 1)!
  const estuary = kitWater(kit)
  expect(bridgesWithoutOpening(leg)).toEqual([])
  const tidal = crossingsOf(route.line.crossings).find(c => c.kind === 'water' && c.points[c.mid].past > 384560)!
  const centre = tidal.points[tidal.mid]
  expect(evaluateElevation(leg.startS + centre.past) + centre.h).toBeCloseTo(0, 0)
  for (const past of [385300, 387200]) {
    const s = leg.startS + route.toGame(past)
    expect(legWaterY(s)).toBeCloseTo(0, 1)
    expect(evaluateElevation(s) - legWaterY(s)).toBeGreaterThan(25)
    for (const side of [-55, 55]) expect(estuary.contains(s - leg.endS, side)).toBe(true)
  }
  expect(estuary.contains(-190, 16)).toBe(false)
})

it('holds the 18‰ grade limit including both station transitions', () => {
  let peak = 0
  for (let s = leg.startS + 10; s <= leg.endS; s += 10) {
    peak = Math.max(peak, Math.abs(evaluateElevation(s) - evaluateElevation(s - 10)) * 100)
  }
  expect(peak).toBeLessThanOrEqual(18)
})

it('keeps the distant Koksoak skyline low and rolling across north', () => {
  const dem = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/kuujjuaq.terrain.json', 'utf8')))
  const { terrain } = stationPanoramaShapes(kit, { fx: 0, fz: 1, lx: 1, lz: 0, travelBearingDeg: 350 }, dem)
  const step = Math.round(terrain.length * 2 / 360)
  const change = terrain.map((v, i) => Math.abs(v - terrain[(i + step) % terrain.length]))
  expect(Math.max(...terrain)).toBeGreaterThan(0.5)
  expect(Math.max(...terrain)).toBeLessThan(2)
  expect(Math.max(...change)).toBeLessThan(0.3)
})
