import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { BIOME_REGISTRY } from '../../world/BiomeRegistry'
import { getGlobalStationById, getStationIndexById } from '../../world/GlobalRailNetwork'
import { isStationOpen } from '../../world/openStations'
import { TOWN_LOOKS } from '../../world/stations/townLooks'
import {
  GREENLAND_CLAPBOARD_HEX,
  GREENLAND_EAST_STATIONS,
  GREENLAND_STATION_KIT_URL
} from '../../world/polar/greenlandStationConfig'
import { BRIDGES, CM, TUNNELS } from '../../generated/lines/skjoldungen-tasiilaq/profile'
import { SCAPE } from '../../generated/lines/skjoldungen-tasiilaq/scape'

describe('Skjoldungen -> Tasiilaq East Greenland corridor', () => {
  it('locks staged dry-land Skjoldungen anchor and preserves main Tasiilaq anchor (GlobalRailNetwork activation deferred to post-Batch-1 PR)', () => {
    const sk = GREENLAND_EAST_STATIONS['skjoldungen-halt']
    const ta = getGlobalStationById('tasiilaq')
    const taIdx = getStationIndexById('tasiilaq')
    expect(isStationOpen(taIdx)).toBe(false)

    // Locked dry-land Saqqisikuik south coastal terrace (not offshore Issue #611 point 63.2333, -41.4833)
    expect(sk.lat).toBeCloseTo(63.22, 4)
    expect(sk.lon).toBeCloseTo(-41.4, 4)
    expect(sk.padElevM).toBeCloseTo(60.1, 1)
    expect(sk.railElevM).toBeCloseTo(70.1, 1)
    expect(sk.padElevMslM).toBeCloseTo(19.6, 1)
    expect(sk.railElevMslM).toBeCloseTo(29.6, 1)

    // Preserved existing main Tasiilaq compatibility
    expect(ta.latDeg).toBeCloseTo(65.61, 4)
    expect(ta.lonDeg).toBeCloseTo(-37.64, 4)
    expect(ta.elevationM).toBe(18)
    expect(ta.ianaTimeZone).toBe('America/Nuuk')
    expect(ta.utcOffsetHours).toBe(-2)
    expect(ta.region).toBe('north-atlantic')
  })

  it('enforces high-Arctic climate with zero trees and zero temperate broadleaf species', () => {
    const biome = BIOME_REGISTRY.find((b) => b.stationId === 'tasiilaq')!
    expect(biome.treeDensity).toBe(0)
    expect(biome.treeSpecies.some(([sp]) => sp === 'silver-birch' || sp === 'autumn-maple')).toBe(false)
    expect(biome.snowCover).toBeGreaterThanOrEqual(0.88)
    expect(biome.frozenLake).toBeGreaterThanOrEqual(0.72)

    const skCfg = GREENLAND_EAST_STATIONS['skjoldungen-halt']
    expect(skCfg.treeDensity).toBe(0)
    expect(skCfg.broadleafTreesAllowed).toBe(false)
    expect(GREENLAND_EAST_STATIONS.tasiilaq.treeDensity).toBe(0)
    expect(GREENLAND_EAST_STATIONS.tasiilaq.broadleafTreesAllowed).toBe(false)
  })

  it('reuses greenland_station_kit.glb read-only and connects Tasiilaq to Ujuaap Aqq.', () => {
    expect(existsSync(`public${GREENLAND_STATION_KIT_URL}`)).toBe(true)
    const sk = GREENLAND_EAST_STATIONS['skjoldungen-halt']
    const ta = GREENLAND_EAST_STATIONS.tasiilaq
    expect(sk.dryLandVerified).toBe(true)
    expect(sk.coastSetbackM).toBeGreaterThanOrEqual(150)
    expect(sk.kitRoots).toEqual(['PolarStation', 'PolarSpan', 'PolarForecourt'])
    expect(ta.coastalEnamelHex).toBe('#287F99')
    expect(ta.roadLink.osmWayId).toBe('way/879479954')
    expect(ta.roadLink.streetName).toBe('Ujuaap Aqq.')
    expect(ta.roadLink.targetKind).toBe('town_street')
    expect(ta.railElevM).toBeCloseTo(137.2, 1)
    expect(ta.padElevMslM).toBeCloseTo(76.4, 1)
    expect(ta.railElevMslM).toBeCloseTo(86.4, 1)
    expect(ta.approachRamp?.maxWinterGradePct).toBeLessThanOrEqual(8.0)

    // Verify greenland_clapboard Nordic clapboard hues exist (red/ochre/cobalt/teal/white)
    expect(TOWN_LOOKS.greenland_clapboard.walls.length).toBeGreaterThanOrEqual(6)
    expect(TOWN_LOOKS.greenland_clapboard.clapboardWalls.length).toBeGreaterThanOrEqual(6)
    expect(GREENLAND_CLAPBOARD_HEX).toHaveLength(6)
  })

  it('ships staged lazy-loaded line modules with <= 18‰ peak grade, smooth vertical curves, non-overlapping structures, and zero forest cover', () => {
    expect(CM.length).toBeGreaterThan(3500)
    let peakPm = 0
    let maxD2Cm = 0
    for (let i = 1; i < CM.length; i++) {
      const pm = Math.abs(CM[i] - CM[i - 1]) / 100 / 100 * 1000
      if (pm > peakPm) peakPm = pm
      if (i >= 2) {
        const d2 = Math.abs(CM[i] - 2 * CM[i - 1] + CM[i - 2])
        if (d2 > maxD2Cm) maxD2Cm = d2
      }
    }
    expect(peakPm).toBeLessThanOrEqual(18.0)
    expect(maxD2Cm).toBeLessThanOrEqual(20)
    // Level departure and arrival platform pads
    expect(CM.slice(0, 5).every((v) => v === 0)).toBe(true)
    const endCm = CM.at(-1)!
    expect(CM.slice(-7).every((v) => v === endCm)).toBe(true)
    // Matches Tasiilaq elevated PolarStation pad relative to Skjoldungen MSL datum (+56.83 m)
    expect(endCm).toBeCloseTo(5683, -1)

    // Zero overlaps between tunnels and bridges/viaducts
    for (const [ta, tb] of TUNNELS) {
      for (const [ba, bb] of BRIDGES) {
        expect(Math.max(ta, ba) < Math.min(tb, bb)).toBe(false)
      }
    }

    const cover = Uint8Array.from(atob(SCAPE.cover), (c) => c.charCodeAt(0))
    const hasForest = cover.some((b) => (b & 7) > 0)
    const hasWater = cover.some((b) => (b & 32) !== 0)
    expect(hasForest).toBe(false)
    expect(hasWater).toBe(true)

    const cfg = JSON.parse(readFileSync('tools/station-refs/lines/skjoldungen-tasiilaq.json', 'utf8'))
    expect(cfg.from).toBe('skjoldungen-halt')
    expect(cfg.to).toBe('tasiilaq')
    expect(cfg.legM).toBeGreaterThan(350_000)
    expect(cfg.legM).toBeLessThan(420_000)
    expect(cfg.anchors.from.latLon).toEqual([63.22, -41.4])
    expect(cfg.anchors.to.railElevationM).toBe(137.2)
    expect(cfg.anchors.to.roadConnection.wayId).toBe('way/879479954')
    expect(cfg.scape.lakes[0].overStopM).toBeCloseTo(-29.6, 1)
  })
})
