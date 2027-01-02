import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GLOBAL_STATIONS } from '../../world/GlobalRailNetwork'
import {
  HOFN_LOCKED_ANCHOR,
  HOFN_ROAD_CONNECTION,
  ICELAND_CORRUGATED_HOUSE_PALETTE,
  ICELAND_NAMED_RIVERS,
  ICELAND_SOUTH_COAST_CLIMATE,
  REYKJAVIK_HOFN_META,
  REYKJAVIK_LOCKED_ANCHOR,
  REYKJAVIK_ROAD_CONNECTION,
  isValidSegmentPartition
} from '../../world/iceland/reykjavikHofn'
import { CM, BRIDGES, TUNNELS } from '../../generated/lines/reykjavik-hofn/profile'
import { BENDS, STEP_M } from '../../generated/lines/reykjavik-hofn/bends'
import { SCAPE } from '../../generated/lines/reykjavik-hofn/scape'
import { APPROACH_STREETS, ROADS } from '../../generated/lines/reykjavik-hofn/roads'

const line = JSON.parse(readFileSync('tools/station-refs/lines/reykjavik-hofn.json', 'utf8'))

describe('Reykjavik -> Hofn Iceland South Coast corridor (Item 214 NA-2)', () => {
  it('locks verified dry-land Reykjavik and Hofn anchors clear of water, runways, and buildings', () => {
    expect(REYKJAVIK_LOCKED_ANCHOR).toMatchObject({
      id: 'reykjavik',
      lat: 64.1365,
      lon: -21.914,
      padElevMslM: 20.7,
      railElevMslM: 22.0,
      travelBearingDeg: 100.0,
      platformSide: 'left',
      forecourtSide: 'right',
      iana: 'Atlantic/Reykjavik',
      utcOffsetHours: 0,
      region: 'north-atlantic',
      dryLandVerified: true,
      status: 'locked'
    })
    expect(HOFN_LOCKED_ANCHOR).toMatchObject({
      id: 'hofn',
      lat: 64.2665,
      lon: -15.2006,
      padElevMslM: 3.2,
      railElevMslM: 8.0,
      travelBearingDeg: 165.0,
      platformSide: 'right',
      forecourtSide: 'right',
      iana: 'Atlantic/Reykjavik',
      utcOffsetHours: 0,
      region: 'north-atlantic',
      dryLandVerified: true,
      status: 'locked'
    })

    for (const anchor of [REYKJAVIK_LOCKED_ANCHOR, HOFN_LOCKED_ANCHOR]) {
      expect(anchor.coastSetbackM).toBeGreaterThanOrEqual(400)
      expect(anchor.waterSetbackM).toBeGreaterThanOrEqual(500)
      expect(anchor.nearestBuildingM).toBeGreaterThanOrEqual(50)
      expect(anchor.nearestRunwayM).toBeGreaterThanOrEqual(1000)
      const st = GLOBAL_STATIONS.find((s) => s.id === anchor.id)
      expect(st, anchor.id).toBeDefined()
      expect(st!.ianaTimeZone).toBe('Atlantic/Reykjavik')
      expect(st!.region).toBe('north-atlantic')
    }

    // Confirm station anchors match line config JSON exactly
    expect(line.anchors.from.latLon).toEqual([REYKJAVIK_LOCKED_ANCHOR.lat, REYKJAVIK_LOCKED_ANCHOR.lon])
    expect(line.anchors.to.latLon).toEqual([HOFN_LOCKED_ANCHOR.lat, HOFN_LOCKED_ANCHOR.lon])
    expect(line.anchors.from.railElevMslM).toBe(REYKJAVIK_LOCKED_ANCHOR.railElevMslM)
    expect(line.anchors.to.railElevMslM).toBe(HOFN_LOCKED_ANCHOR.railElevMslM)
  })

  it('connects both station forecourts directly to real mapped OSM streets without track crossings', () => {
    expect(REYKJAVIK_ROAD_CONNECTION).toMatchObject({
      wayId: 'way/517407227',
      street: 'Miklabraut',
      highway: 'trunk',
      surface: 'asphalt',
      sameSideNoTrackCrossing: true
    })
    expect(HOFN_ROAD_CONNECTION).toMatchObject({
      wayId: 'way/723269525',
      street: 'Hafnarvegur',
      highway: 'primary',
      surface: 'asphalt',
      sameSideNoTrackCrossing: true
    })
    expect(REYKJAVIK_ROAD_CONNECTION.distanceM).toBeLessThan(100)
    expect(HOFN_ROAD_CONNECTION.distanceM).toBeLessThan(50)
    expect(REYKJAVIK_ROAD_CONNECTION.gradePct).toBeLessThanOrEqual(5)
    expect(HOFN_ROAD_CONNECTION.gradePct).toBeLessThanOrEqual(5)
    expect(APPROACH_STREETS.reykjavik.wayId).toBe(REYKJAVIK_ROAD_CONNECTION.wayId)
    expect(APPROACH_STREETS.hofn.wayId).toBe(HOFN_ROAD_CONNECTION.wayId)
    expect(ROADS.alongM).toBe(0.5)
  })

  it('maintains <= 17‰ peak grade, smooth vertical curves, level pads, zero structure overlaps, and all 16 named glacial rivers bridged', () => {
    expect(line.legM).toBe(REYKJAVIK_HOFN_META.legM)
    expect(isValidSegmentPartition(line.segments, line.legM)).toBe(true)
    expect(CM.length).toBeGreaterThan(4300)
    expect(BENDS.length).toBe(CM.length)
    expect(STEP_M).toBe(100)

    let peakPm = 0
    let maxD2Cm = 0
    for (let i = 1; i < CM.length; i++) {
      const pm = (Math.abs(CM[i] - CM[i - 1]) / 100 / 100) * 1000
      if (pm > peakPm) peakPm = pm
      if (i >= 2) {
        const d2 = Math.abs(CM[i] - 2 * CM[i - 1] + CM[i - 2])
        if (d2 > maxD2Cm) maxD2Cm = d2
      }
    }
    expect(peakPm).toBeLessThanOrEqual(17.0)
    expect(maxD2Cm).toBeLessThanOrEqual(16)

    // Level departure (0..400 m) and arrival (last ~600 m) pads
    expect(CM.slice(0, 5).every((v) => v === 0)).toBe(true)
    const endCm = CM.at(-1)!
    expect(endCm).toBe(Math.round((HOFN_LOCKED_ANCHOR.railElevMslM - REYKJAVIK_LOCKED_ANCHOR.railElevMslM) * 100))
    expect(CM.slice(-7).every((v) => v === endCm)).toBe(true)

    // Zero tunnel-bridge overlaps
    for (const [ta, tb] of TUNNELS) {
      for (const [ba, bb] of BRIDGES) {
        expect(Math.max(ta, ba) < Math.min(tb, bb)).toBe(false)
      }
    }

    // All 16 real named glacial/coastal rivers must be spanned by a bridge
    expect(ICELAND_NAMED_RIVERS).toHaveLength(16)
    for (const name of ['Markarfljót', 'Skeiðará', 'Jökulsá á Breiðamerkursandi', 'Hornafjarðarfljót']) {
      expect(ICELAND_NAMED_RIVERS.some((r) => r.name === name)).toBe(true)
    }
    for (const river of ICELAND_NAMED_RIVERS) {
      expect(river.alignmentOffsetM, river.name).toBeLessThan(60)
      const bridged = BRIDGES.some(([ba, bb]) => ba <= river.centerM && river.centerM <= bb)
      expect(bridged, `${river.name} @ ${river.centerM} m`).toBe(true)
    }

    // Clean lazy generated files present on disk
    for (const f of ['profile.ts', 'bends.ts', 'scape.ts', 'roads.ts', 'crossings.ts', 'towns.ts']) {
      expect(existsSync(`src/generated/lines/reykjavik-hofn/${f}`)).toBe(true)
    }
  })

  it('enforces Iceland volcanic south coast biome (treeless sandur, zero forest, bright corrugated palette)', () => {
    expect(ICELAND_SOUTH_COAST_CLIMATE.treeDensity).toBe(0)
    expect(ICELAND_SOUTH_COAST_CLIMATE.broadleafTreesAllowed).toBe(false)
    expect(ICELAND_SOUTH_COAST_CLIMATE.landscapeFeatures).toContain('black-sand-sandur')
    expect(ICELAND_SOUTH_COAST_CLIMATE.landscapeFeatures).toContain('mossy-basalt-cliffs')
    expect(ICELAND_SOUTH_COAST_CLIMATE.landscapeFeatures).toContain('distant-vatnajokull-glaciers')
    expect(ICELAND_CORRUGATED_HOUSE_PALETTE.length).toBeGreaterThanOrEqual(6)

    expect(line.scape.lakes[0].overStopM).toBeCloseTo(-22.0, 1)
    const cover = Uint8Array.from(atob(SCAPE.cover), (c) => c.charCodeAt(0))
    expect(cover.some((b) => (b & 7) > 0)).toBe(false) // zero forest cover
    expect(cover.some((b) => (b & 32) !== 0)).toBe(true) // coastal sea / lagoon water present
  })
})
