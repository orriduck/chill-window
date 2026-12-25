import { describe, expect, it } from 'vitest'
import {
  interpolateLegGeoPosition,
  legShownFor,
  legView,
  legWays,
  realPart,
  routeView,
  WORLD_LEG_WAYPOINTS
} from '../../ui/worldMapData'
import { LEG_COUNTRIES, LEG_TOWNS } from '../../generated/mapNames'
import { mapRadius, parallelNear } from '../../ui/worldProjection'
import { GLOBAL_LEGS, GLOBAL_STATION_COUNT, GLOBAL_STATIONS } from '../../world/GlobalRailNetwork'

describe('the train on the map', () => {
  it('interpolates live train coordinates cleanly for t = 0, 0.25, 0.5, 0.75, 1.0 on ALL dense legs including ±180° crossing', () => {
    const sampleTs = [0, 0.25, 0.5, 0.75, 1.0]

    for (let legIdx = 0; legIdx < GLOBAL_STATION_COUNT; legIdx++) {
      const leg = GLOBAL_LEGS[legIdx]
      const fromStation = GLOBAL_STATIONS[leg.fromStationIndex]
      const toStation = GLOBAL_STATIONS[leg.toStationIndex]

      for (const t of sampleTs) {
        const pos = interpolateLegGeoPosition(legIdx, t)
        expect(Number.isFinite(pos.lon)).toBe(true)
        expect(Number.isFinite(pos.lat)).toBe(true)
        expect(Number.isFinite(pos.x)).toBe(true)
        expect(Number.isFinite(pos.y)).toBe(true)
        expect(pos.lon).toBeGreaterThanOrEqual(-180)
        expect(pos.lon).toBeLessThanOrEqual(180)
      }

      const start = interpolateLegGeoPosition(legIdx, 0)
      const end = interpolateLegGeoPosition(legIdx, 1)
      expect(start.lon).toBeCloseTo(fromStation.lonDeg, 2)
      expect(start.lat).toBeCloseTo(fromStation.latDeg, 2)
      expect(end.lon).toBeCloseTo(toStation.lonDeg, 2)
      expect(end.lat).toBeCloseTo(toStation.latDeg, 2)
    }

    const antiLegIdx = GLOBAL_LEGS.findIndex((l) => l.fromStationId === 'anadyr-boreal')
    const antiMid = interpolateLegGeoPosition(antiLegIdx, 0.5)
    expect(antiMid.lat).toBeGreaterThan(64)
    expect(antiMid.lat).toBeLessThan(67)
    expect(Math.abs(antiMid.lon)).toBeGreaterThan(170)
  })
})

describe('the leg in view', () => {
  const at = (id: string) => GLOBAL_STATIONS.findIndex((st) => st.id === id)

  it('shows the leg to the next station, and the arriving leg where the route ends', () => {
    expect(LEG_TOWNS).toHaveLength(GLOBAL_STATION_COUNT)
    expect(LEG_COUNTRIES).toHaveLength(GLOBAL_STATION_COUNT)
    expect(legShownFor(at('sargans'))).toBe(at('sargans'))
    expect(legShownFor(at('providence'))).toBe(at('providence'))
    expect(legShownFor(at('boston-south'))).toBe(at('boston-south'))
    expect(legShownFor(at('portland-me'))).toBe(at('portland-me'))
    expect(legShownFor(at('freeport'))).toBe(at('freeport'))
    expect(legShownFor(at('brunswick'))).toBe(at('freeport'))
    for (const leg of GLOBAL_LEGS) {
      const { w, h, turn } = legView(leg.index), whole = routeView(turn)
      expect(Math.max(w, h), leg.fromStationId).toBeLessThan(Math.max(whole.w, whole.h) / 3)
    }
  })

  it('shows Boston to Portland by Worcester as real, on the length that the train rides', () => {
    const boston = at('boston-south'), way = WORLD_LEG_WAYPOINTS[boston], { real, generated } = legWays(boston)
    expect(real).not.toBe('')
    expect(generated).toBe('')
    expect(Math.min(...way.map(([lon]) => lon))).toBeCloseTo(-71.8, 1)
    const km = way.slice(1).reduce((sum, [lon, lat], i) =>
      sum + 111.195 * Math.hypot(lat - way[i][1], (lon - way[i][0]) * Math.cos((lat * Math.PI) / 180)), 0)
    expect(Math.abs(km / (GLOBAL_LEGS[boston].lengthM / 1000) - 1)).toBeLessThan(0.02)
  })

  it('draws a leg as real only as far as its measured land reaches', () => {
    for (const id of ['zurich-hb', 'sargans', 'innsbruck-hbf', 'portland-me']) expect(realPart(at(id)).share).toBe(1)
    expect(legWays(at('innsbruck-hbf')).generated).toBe('')
    expect(legWays(at('salzburg-hbf')).real).toBe('')
  })
})

describe('the parallels on the map', () => {
  it('are drawn only near the view, so that the map does not stutter close to a short leg', () => {
    let arcs = 0
    for (const leg of GLOBAL_LEGS) {
      const view = legView(leg.index), reach = Math.hypot(view.w, view.h) / 2
      for (const lat of [66.5, 60, 30, 0]) {
        const r = mapRadius(lat), path = parallelNear(r, view, reach)
        const inView = Math.abs(Math.hypot(view.x, view.y) - r) <= reach
        expect(path !== '', `${leg.fromStationId} ${lat}°`).toBe(inView)
        const ends = [...path.matchAll(/(-?[\d.e-]+),(-?[\d.e-]+)(?=A|$)/g)].map(([, x, y]) => Math.hypot(Number(x) - view.x, Number(y) - view.y))
        for (const end of ends) expect(end, `${leg.fromStationId} ${lat}°`).toBeLessThan(2 * reach)
        arcs += ends.length / 2
      }
    }
    expect(arcs).toBeGreaterThan(0)
  })
})

describe('the way of the rails', () => {
  it('never draws a leg as one straight line', () => {
    for (const leg of GLOBAL_LEGS) {
      const way = WORLD_LEG_WAYPOINTS[leg.index]
      expect(way.length, leg.fromStationId).toBeGreaterThan(2)
    }
  })
})
