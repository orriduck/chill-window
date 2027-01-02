import { readFileSync } from 'node:fs'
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
import { MEASURED_LINES } from '../../generated/lines'
import { OPEN_SECTIONS } from '../../world/openStations'
import { portlandGeometry as rail } from '../../world/boston/portland/geometry'
import { PortlandRoute } from '../../world/boston/portland/route'

const at = (id: string) => GLOBAL_STATIONS.findIndex((st) => st.id === id)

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
  it('shows the leg to the next station, and the arriving leg where the route ends', () => {
    expect(LEG_TOWNS).toHaveLength(GLOBAL_STATION_COUNT)
    expect(LEG_COUNTRIES).toHaveLength(GLOBAL_STATION_COUNT)
    expect(legShownFor(at('sargans'))).toBe(at('sargans'))
    expect(legShownFor(at('providence'))).toBe(at('providence'))
    expect(legShownFor(at('boston-south'))).toBe(at('boston-south'))
    expect(legShownFor(at('portland-me'))).toBe(at('portland-me'))
    expect(legShownFor(at('freeport'))).toBe(at('freeport'))
    expect(legShownFor(at('brunswick'))).toBe(at('brunswick'))
    expect(legShownFor(at('saint-georges-qc'))).toBe(at('saint-georges-qc'))
    expect(legShownFor(at('quebec-city'))).toBe(at('quebec-city'))
    expect(legShownFor(at('la-malbaie'))).toBe(at('la-malbaie'))
    expect(legShownFor(at('tadoussac'))).toBe(at('tadoussac'))
    expect(legShownFor(at('baie-comeau'))).toBe(at('baie-comeau'))
    expect(legShownFor(at('port-cartier'))).toBe(at('port-cartier'))
    expect(legShownFor(at('sept-iles'))).toBe(at('sept-iles'))
    expect(legShownFor(at('oreway'))).toBe(at('oreway'))
    expect(legShownFor(at('emeril-junction'))).toBe(at('emeril-junction'))
    expect(legShownFor(at('menihek'))).toBe(at('menihek'))
    expect(legShownFor(at('schefferville'))).toBe(at('schefferville'))
    expect(legShownFor(at('kuujjuaq'))).toBe(at('kuujjuaq'))
    expect(legShownFor(at('sisimiut'))).toBe(at('sisimiut'))
    expect(legShownFor(at('tasiilaq'))).toBe(at('tasiilaq'))
    expect(legShownFor(at('reykjavik'))).toBe(at('reykjavik'))
    expect(legShownFor(at('hofn'))).toBe(at('hofn'))
    expect(legShownFor(at('torshavn'))).toBe(at('torshavn'))
    expect(legShownFor(at('lerwick'))).toBe(at('lerwick'))
    expect(legShownFor(at('thurso'))).toBe(at('lerwick'))
    for (const leg of GLOBAL_LEGS) {
      const { w, h, turn } = legView(leg.index), whole = routeView(turn)
      expect(Math.max(w, h), leg.fromStationId).toBeLessThan(Math.max(whole.w, whole.h) / 3)
    }
  })

  it('shows Boston to Portland by Reading as real', () => {
    const boston = at('boston-south'), way = WORLD_LEG_WAYPOINTS[boston], { real, generated } = legWays(boston)
    expect(real).not.toBe('')
    expect(generated).toBe('')
    expect(Math.min(...way.map(([lon]) => lon))).toBeCloseTo(-71.17, 1)
  })

  it('draws a leg as real only as far as its measured land reaches', () => {
    for (const id of ['zurich-hb', 'sargans', 'innsbruck-hbf', 'portland-me']) expect(realPart(at(id)).share).toBe(1)
    expect(legWays(at('innsbruck-hbf')).generated).toBe('')
    expect(legWays(at('qikiqtarjuaq')).generated).toBe('')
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
  it('takes the same line as the ride on every open leg', () => {
    const metres = (a: readonly number[], b: readonly number[]) => 111_195 * Math.hypot(a[1] - b[1], (a[0] - b[0]) * Math.cos((a[1] * Math.PI) / 180))
    const boston: Record<string, [from: number, to: number, leg: 'north' | 'west']> = {
      'boston-south': [rail.toe, rail.end, 'north'], 'portland-me': [rail.junction, rail.freeport, 'west'], freeport: [rail.freeport, rail.brunswick, 'west']
    }
    const read = (file: string) => JSON.parse(readFileSync(`tools/station-refs/${file}`, 'utf8')), ways = read('rideWays.json')
    const ridden = (id: string) => {
      if (!boston[id]) {
        const line = MEASURED_LINES.find((l) => l.from === id)!.id
        return (ways[line] ?? read(`lines/${line}.json`).trace?.via ?? []).map(([lat, lon]: number[]) => [lon, lat])
      }
      const [from, to, leg] = boston[id], route = new PortlandRoute(), out: number[][] = []
      for (route.distance = from, route.leg = leg; route.distance > to; route.distance -= 2_000) {
        const { lat, lon } = route.place({ x: 0, z: 0 })
        out.push([lon, lat])
      }
      return out
    }
    for (const id of OPEN_SECTIONS.flatMap((section) => section.slice(0, -1))) {
      const leg = GLOBAL_LEGS[at(id)], way = WORLD_LEG_WAYPOINTS[leg.index]
      const mapM = way.slice(1).reduce((sum, p, i) => sum + metres(p, way[i]), 0)
      expect(Math.abs(mapM / leg.lengthM - 1), `${id}: length`).toBeLessThan(0.02)
      for (const p of ridden(id)) {
        const off = Math.min(...way.slice(1).map((b, i) => {
          const a = way[i], k = Math.cos((p[1] * Math.PI) / 180) ** 2, dx = b[0] - a[0], dy = b[1] - a[1]
          const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx * k + (p[1] - a[1]) * dy) / (dx * dx * k + dy * dy || 1)))
          return metres(p, [a[0] + dx * u, a[1] + dy * u])
        }))
        expect(off, `${id}: the ride passes ${p[1].toFixed(3)}, ${p[0].toFixed(3)}`).toBeLessThan(400)
      }
    }
  })

  it('never draws a leg as one straight line', () => {
    for (const leg of GLOBAL_LEGS) {
      const way = WORLD_LEG_WAYPOINTS[leg.index]
      expect(way.length, leg.fromStationId).toBeGreaterThan(2)
    }
  })
})
