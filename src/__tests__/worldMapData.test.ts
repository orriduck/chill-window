import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { GLOBAL_STATION_COUNT, GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import {
  MAJOR_HUB_LABELS,
  NATURAL_EARTH_LAND_PATHS,
  WORLD_LEG_WAYPOINTS,
  WORLD_MAP_HEIGHT,
  WORLD_MAP_WIDTH,
  WORLD_RENDERED_LEGS,
  WORLD_SUBSEA_OVERLAYS,
  interpolateLegGeoPosition,
  projectLonLat,
  splitAntimeridianPolyline
} from '../ui/worldMapData'
import { RouteAtlasModal } from '../ui/RouteAtlasModal'

const ROOT = resolve(process.cwd())

describe('Natural Earth 110m Vector Global Rail Atlas (worldMapData & RouteAtlasModal)', () => {
  it('projects all 23 stations inside the 1200x580 SVG viewport and includes all 120 Natural Earth land paths', () => {
    expect(GLOBAL_STATIONS).toHaveLength(23)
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

    // Verify all 15 curated major world hub labels resolve to real stations
    const ids = new Set(GLOBAL_STATIONS.map((s) => s.id))
    expect(MAJOR_HUB_LABELS).toHaveLength(15)
    for (const spec of MAJOR_HUB_LABELS) {
      expect(ids.has(spec.stationId)).toBe(true)
    }
  })

  it('guarantees |lon2 - lon1| <= 180 on every split leg sub-segment with clean Bering Strait antimeridian split', () => {
    expect(WORLD_LEG_WAYPOINTS).toHaveLength(GLOBAL_STATION_COUNT)
    expect(WORLD_RENDERED_LEGS).toHaveLength(GLOBAL_STATION_COUNT)

    for (const leg of WORLD_RENDERED_LEGS) {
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

    // Leg 13 (Anadyr +177.50°E -> Anchorage -149.89°W) MUST split into exactly 2 clean pieces across ±180°
    const beringLeg = WORLD_RENDERED_LEGS[13]
    expect(beringLeg.fromStationId).toBe('anadyr-boreal')
    expect(beringLeg.toStationId).toBe('anchorage-depot')
    expect(beringLeg.legKind).toBe('subsea-tunnel')
    expect(beringLeg.segments).toHaveLength(2)
    expect(beringLeg.segments[0][beringLeg.segments[0].length - 1][0]).toBe(180)
    expect(beringLeg.segments[1][0][0]).toBe(-180)
    // Crossing latitude must match on both sides of the antimeridian seam
    expect(beringLeg.segments[0][beringLeg.segments[0].length - 1][1]).toBeCloseTo(
      beringLeg.segments[1][0][1],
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

    // Verify embedded Bosphorus & Eurostar subsea overlays
    expect(WORLD_SUBSEA_OVERLAYS).toHaveLength(2)
  })

  it('interpolates live train coordinates cleanly for t = 0, 0.25, 0.5, 0.75, 1.0 on all 23 legs including Bering Strait (Leg 13)', () => {
    const sampleTs = [0, 0.25, 0.5, 0.75, 1.0]

    for (let legIdx = 0; legIdx < GLOBAL_STATION_COUNT; legIdx++) {
      const prevStation = GLOBAL_STATIONS[(legIdx + GLOBAL_STATION_COUNT - 1) % GLOBAL_STATION_COUNT]
      const nextStation = GLOBAL_STATIONS[legIdx]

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
      expect(start.lon).toBeCloseTo(prevStation.lonDeg, 2)
      expect(start.lat).toBeCloseTo(prevStation.latDeg, 2)
      expect(end.lon).toBeCloseTo(nextStation.lonDeg, 2)
      expect(end.lat).toBeCloseTo(nextStation.latDeg, 2)
    }

    // Bering Strait (Leg 13) midpoints must stay in the North Pacific / Bering latitude band (60°N..67°N)
    const beringMid = interpolateLegGeoPosition(13, 0.25)
    expect(beringMid.lat).toBeGreaterThan(60)
    expect(beringMid.lat).toBeLessThan(67)
    expect(Math.abs(beringMid.lon)).toBeGreaterThan(145)
  })

  it('renders Natural Earth map, bilingual Asian/Eurasian stop names, legend, and keeps worldMapData strictly isolated to RouteAtlasModal', () => {
    const html = renderToStaticMarkup(React.createElement(RouteAtlasModal, { onClose: () => {} }))
    expect(html).toContain('viewBox="0 0 1200 580"')
    expect(html).toContain('Shanghai Hongqiao')
    expect(html).toContain('上海虹桥站')
    expect(html).toContain('Beijing South')
    expect(html).toContain('北京南站')
    expect(html).toContain('Lanzhou West')
    expect(html).toContain('兰州西站')
    expect(html).toContain('Harbin West')
    expect(html).toContain('哈尔滨西站')
    expect(html).toContain('Sapporo Station')
    expect(html).toContain('札幌駅')
    expect(html).toContain('Real OSM Trunk')
    expect(html).toContain('Subsea Tunnel (6)')
    expect(html).toContain('Wilderness (2)')
    expect(html).toContain('SUBSEA TUNNEL')
    expect(html).toContain('WILDERNESS')
    expect(html).toContain('OSM TRUNK')

    // Ensure App.tsx does NOT import worldMapData directly (0 KB added to initial boot chunk)
    const appSrc = readFileSync(resolve(ROOT, 'src/ui/App.tsx'), 'utf8')
    expect(appSrc).not.toMatch(/worldMapData/)
  })
})
