import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RouteAtlasModal } from '../ui/RouteAtlasModal'
import {
  interpolateLegGeoPosition,
  MAJOR_HUB_LABELS,
  NATURAL_EARTH_LAND_PATHS,
  projectLonLat,
  splitAntimeridianPolyline,
  TERMINUS_SPUR_DEG,
  terminusJunction,
  WORLD_LEG_WAYPOINTS,
  WORLD_MAP_HEIGHT,
  WORLD_MAP_WIDTH,
  WORLD_RENDERED_LEGS,
  WORLD_SUBSEA_OVERLAYS
} from '../ui/worldMapData'
import { GLOBAL_ANCHOR_HUBS, GLOBAL_LEGS, GLOBAL_STATION_COUNT, GLOBAL_STATIONS } from '../world/GlobalRailNetwork'

describe('Natural Earth 110m Vector Global Rail Atlas (worldMapData & RouteAtlasModal)', () => {
  it('projects all ~190 stations inside the 1200x580 SVG viewport and includes all 120 Natural Earth land paths', () => {
    expect(GLOBAL_STATIONS.length).toBe(GLOBAL_STATION_COUNT)
    expect(GLOBAL_STATION_COUNT).toBeGreaterThanOrEqual(160)
    expect(GLOBAL_ANCHOR_HUBS).toHaveLength(23)
    expect(NATURAL_EARTH_LAND_PATHS).toHaveLength(120)
    for (const d of NATURAL_EARTH_LAND_PATHS) {
      expect(d.startsWith('M')).toBe(true)
      expect(d.length).toBeGreaterThan(8)
    }

    for (const st of GLOBAL_STATIONS) {
      const pt = projectLonLat(st.lonDeg, st.latDeg)
      expect(Number.isFinite(pt.x)).toBe(true)
      expect(Number.isFinite(pt.y)).toBe(true)
      expect(pt.x).toBeGreaterThanOrEqual(0)
      expect(pt.x).toBeLessThanOrEqual(WORLD_MAP_WIDTH)
      expect(pt.y).toBeGreaterThanOrEqual(0)
      expect(pt.y).toBeLessThanOrEqual(WORLD_MAP_HEIGHT)
    }

    // Verify all 15 curated major world hub labels resolve to real anchor stations
    const ids = new Set(GLOBAL_STATIONS.map((s) => s.id))
    expect(MAJOR_HUB_LABELS).toHaveLength(15)
    for (const spec of MAJOR_HUB_LABELS) {
      expect(ids.has(spec.stationId)).toBe(true)
    }
  })

  it('guarantees |lon2 - lon1| <= 180 on every split leg sub-segment with clean ±180° antimeridian split', () => {
    expect(WORLD_LEG_WAYPOINTS).toHaveLength(GLOBAL_STATION_COUNT)
    expect(WORLD_RENDERED_LEGS).toHaveLength(GLOBAL_STATION_COUNT)

    expect(WORLD_RENDERED_LEGS.filter(l => !l.segments.length).map(l => [l.fromStationId, l.toStationId]))
      .toEqual([['providence', 'boston-south'], ['boston-south', 'portland-me']])
    for (const leg of WORLD_RENDERED_LEGS) {
      if (leg.fromStationId === 'boston-south' || leg.toStationId === 'boston-south') {
        expect(leg.svgPaths).toEqual([])
        expect(WORLD_LEG_WAYPOINTS[leg.legIndex]).toEqual([])
        continue
      }
      expect(leg.segments.length).toBeGreaterThanOrEqual(1)
      expect(leg.svgPaths).toHaveLength(leg.segments.length)

      for (const seg of leg.segments) {
        expect(seg.length).toBeGreaterThanOrEqual(2)
        for (let i = 1; i < seg.length; i++) {
          const dlon = Math.abs(seg[i][0] - seg[i - 1][0])
          expect(
            dlon,
            `Leg ${leg.legIndex} (${leg.fromStationId} -> ${leg.toStationId}) must never wrap horizontally across 180°`
          ).toBeLessThanOrEqual(180)
        }
      }
    }

    // Antimeridian leg (Anadyr +177.50°E -> Provideniya Portal -170.95°W) MUST split into exactly 2 clean pieces across ±180°
    const antiLeg = WORLD_RENDERED_LEGS.find((l) => l.fromStationId === 'anadyr-boreal')!
    expect(antiLeg).toBeDefined()
    expect(antiLeg.toStationId).toBe('provideniya-portal')
    expect(antiLeg.segments).toHaveLength(2)
    expect(antiLeg.segments[0][antiLeg.segments[0].length - 1][0]).toBe(180)
    expect(antiLeg.segments[1][0][0]).toBe(-180)
    expect(antiLeg.segments[0][antiLeg.segments[0].length - 1][1]).toBeCloseTo(
      antiLeg.segments[1][0][1],
      4
    )

    // Also verify westbound antimeridian splitting works symmetrically
    const westSplit = splitAntimeridianPolyline([
      [-170, 65],
      [175, 64]
    ])
    expect(westSplit).toHaveLength(2)
    expect(westSplit[0][westSplit[0].length - 1][0]).toBe(-180)
    expect(westSplit[1][0][0]).toBe(180)

    expect(WORLD_SUBSEA_OVERLAYS.length).toBeGreaterThanOrEqual(10)
  })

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
        expect(pos.x).toBeGreaterThanOrEqual(0)
        expect(pos.x).toBeLessThanOrEqual(WORLD_MAP_WIDTH)
        expect(pos.y).toBeGreaterThanOrEqual(0)
        expect(pos.y).toBeLessThanOrEqual(WORLD_MAP_HEIGHT)
      }

      const start = interpolateLegGeoPosition(legIdx, 0)
      const end = interpolateLegGeoPosition(legIdx, 1)
      expect(start.lon).toBeCloseTo(fromStation.lonDeg, 2)
      expect(start.lat).toBeCloseTo(fromStation.latDeg, 2)
      if (fromStation.id === 'boston-south' || toStation.id === 'boston-south') {
        expect(end).toEqual(start)
        continue
      }
      expect(end.lon).toBeCloseTo(toStation.lonDeg, 2)
      expect(end.lat).toBeCloseTo(toStation.latDeg, 2)
    }

    const antiLegIdx = GLOBAL_LEGS.findIndex((l) => l.fromStationId === 'anadyr-boreal')
    const antiMid = interpolateLegGeoPosition(antiLegIdx, 0.5)
    expect(antiMid.lat).toBeGreaterThan(64)
    expect(antiMid.lat).toBeLessThan(67)
    expect(Math.abs(antiMid.lon)).toBeGreaterThan(170)
  })

  it('makes local station names and route context available in the atlas', () => {
    const html = renderToStaticMarkup(React.createElement(RouteAtlasModal, { onClose: () => {} }))
    expect(html).not.toContain('From Boston South')
    expect(html).toContain('Separate departure · Board here')
    expect(html).toContain('Track 4 · Worcester → Portland')
    expect(html).toContain('Real 1:1 Rail')
    expect(html).toContain('Real Local Time')
    expect(html).toContain('Local Time')
    expect(html).not.toContain('Scaled Loop')
    expect(html).not.toContain('Local Solar')
    expect(html).toContain('Shanghai Hongqiao')
    expect(html).toContain('上海虹桥站')
    expect(html).toContain('Suzhou North')
    expect(html).toContain('苏州北站')
    expect(html).toContain('Beijing South')
    expect(html).toContain('北京南站')
    expect(html).toContain('Lanzhou West')
    expect(html).toContain('兰州西站')
    expect(html).toContain('Harbin West')
    expect(html).toContain('哈尔滨西站')
    expect(html).toContain('Sapporo Station')
    expect(html).toContain('札幌駅')
    expect(html).toContain('Real OSM Trunk')
    expect(html).toMatch(/Subsea Tunnel/i)
    expect(html).toMatch(/Wilderness/i)
    expect(html).toMatch(/OSM Trunk/i)
    expect(html).toMatch(/Anchor Hub/i)

  })
})

describe('terminus spur on the atlas', () => {
  it('runs both legs of every dead-end terminus through one junction beside the station, so the station hangs off the line as a spur', () => {
    const termini = GLOBAL_STATIONS.filter((s) => s.isTerminus)
    expect(termini.map((s) => s.id)).toEqual(['zurich-hb', 'budapest-keleti', 'szeged', 'baku-central'])
    for (const st of termini) {
      const idx = st.index
      const inLeg = WORLD_LEG_WAYPOINTS[GLOBAL_LEGS.findIndex((l) => l.toStationIndex === idx)]
      const outLeg = WORLD_LEG_WAYPOINTS[GLOBAL_LEGS.findIndex((l) => l.fromStationIndex === idx)]
      expect(inLeg.length).toBeGreaterThanOrEqual(3)
      expect(outLeg.length).toBeGreaterThanOrEqual(3)
      expect(inLeg[inLeg.length - 2]).toEqual(outLeg[1])
      expect(inLeg[inLeg.length - 1]).toEqual([st.lonDeg, st.latDeg])
      const j = terminusJunction(idx)
      const k = Math.cos((st.latDeg * Math.PI) / 180)
      expect(Math.hypot((j[0] - st.lonDeg) * k, j[1] - st.latDeg)).toBeCloseTo(TERMINUS_SPUR_DEG, 6)
    }
    const totalSpurPoints = WORLD_LEG_WAYPOINTS.reduce((sum, w) => sum + Math.max(0, w.length - 2), 0)
    expect(totalSpurPoints).toBe(termini.length * 2)
  })
})
