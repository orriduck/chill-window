import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import {
  GLOBAL_LEGS,
  getGlobalStationById,
  getStationIndexById
} from '../../world/GlobalRailNetwork'
import { isStationOpen } from '../../world/openStations'
import { TOWN_LOOKS } from '../../world/stations/townLooks'
import { MEASURED_LINES } from '../../generated/lines'
import {
  GREENLAND_CLAPBOARD_HEX,
  GREENLAND_EAST_STATIONS,
  GREENLAND_STATION_KIT_URL
} from '../../world/polar/greenlandStationConfig'

describe('Skjoldungen -> Tasiilaq East Greenland corridor', () => {
  it('locks verified dry-land Skjoldungen anchor and preserves main Tasiilaq anchor', () => {
    const sk = getGlobalStationById('skjoldungen-halt')
    const ta = getGlobalStationById('tasiilaq')
    const skIdx = getStationIndexById('skjoldungen-halt')
    const taIdx = getStationIndexById('tasiilaq')

    expect(taIdx).toBe(skIdx + 1)
    expect(isStationOpen(sk.index)).toBe(true)
    expect(isStationOpen(ta.index)).toBe(true)

    // Locked dry-land Saqqisikuik south coastal terrace (not offshore Issue #611 point 63.2333, -41.4833)
    expect(sk.latDeg).toBeCloseTo(63.22, 4)
    expect(sk.lonDeg).toBeCloseTo(-41.4, 4)
    expect(sk.elevationM).toBe(70)
    expect(sk.ianaTimeZone).toBe('America/Nuuk')
    expect(sk.utcOffsetHours).toBe(-2)
    expect(sk.region).toBe('north-atlantic')

    // Preserved existing main Tasiilaq compatibility
    expect(ta.latDeg).toBeCloseTo(65.61, 4)
    expect(ta.lonDeg).toBeCloseTo(-37.64, 4)
    expect(ta.elevationM).toBe(18)
    expect(ta.ianaTimeZone).toBe('America/Nuuk')
    expect(ta.utcOffsetHours).toBe(-2)
    expect(ta.region).toBe('north-atlantic')
  })

  it('enforces high-Arctic climate with zero trees and zero temperate broadleaf species', () => {
    for (const id of ['skjoldungen-halt', 'tasiilaq'] as const) {
      const st = getGlobalStationById(id)
      expect(st.treeDensity, id).toBe(0)
      expect(st.landformAffinity.woodland, id).toBe(0)
      expect(st.landformAffinity.riverForest, id).toBe(0)
      expect(st.treeSpecies.some(([sp]) => sp === 'silver-birch' || sp === 'autumn-maple'), id).toBe(false)
      expect(st.climate.janMeanC, id).toBeLessThan(0)
      expect(st.climate.julMeanC, id).toBeLessThan(8)
      expect(st.climate.snowTendency, id).toBeGreaterThanOrEqual(0.8)
      expect(st.climate.frozenWater, id).toBeGreaterThanOrEqual(0.7)
    }
  })

  it('reuses greenland_station_kit.glb read-only and connects Tasiilaq to Ujuaap Aqq.', () => {
    expect(existsSync(`public${GREENLAND_STATION_KIT_URL.split('?')[0]}`)).toBe(true)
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

  it('ships lazy-loaded measured line data with <= 18‰ peak grade, smooth vertical curves, non-overlapping structures, and zero forest cover', async () => {
    const line = MEASURED_LINES.find((l) => l.id === 'skjoldungen-tasiilaq')
    expect(line).toBeDefined()
    expect(line!.from).toBe('skjoldungen-halt')
    expect(line!.to).toBe('tasiilaq')
    expect(line!.legM).toBeGreaterThan(350_000)
    expect(line!.legM).toBeLessThan(420_000)
    expect(line!.looks).toEqual([[0, 'greenland_clapboard']])

    const leg = GLOBAL_LEGS.find((l) => l.fromStationId === 'skjoldungen-halt' && l.toStationId === 'tasiilaq')
    expect(leg).toBeDefined()

    const profile = await line!.loadProfile!()
    expect(profile.cm.length).toBeGreaterThan(3500)
    let peakPm = 0
    let maxD2Cm = 0
    for (let i = 1; i < profile.cm.length; i++) {
      const pm = Math.abs(profile.cm[i] - profile.cm[i - 1]) / 100 / 100 * 1000
      if (pm > peakPm) peakPm = pm
      if (i >= 2) {
        const d2 = Math.abs(profile.cm[i] - 2 * profile.cm[i - 1] + profile.cm[i - 2])
        if (d2 > maxD2Cm) maxD2Cm = d2
      }
    }
    expect(peakPm).toBeLessThanOrEqual(18.0)
    expect(maxD2Cm).toBeLessThanOrEqual(20)
    // Level departure and arrival platform pads
    expect(profile.cm.slice(0, 5).every((v) => v === 0)).toBe(true)
    const endCm = profile.cm.at(-1)!
    expect(profile.cm.slice(-7).every((v) => v === endCm)).toBe(true)
    // Matches Tasiilaq elevated PolarStation pad relative to Skjoldungen MSL datum (+56.83 m)
    expect(endCm).toBeCloseTo(5683, -1)

    // Zero overlaps between tunnels and bridges/viaducts
    for (const [ta, tb] of profile.tunnels) {
      for (const [ba, bb] of profile.bridges) {
        expect(Math.max(ta, ba) < Math.min(tb, bb)).toBe(false)
      }
    }

    const scape = await line!.loadScape!()
    expect(scape.lakes[0][2]).toBeCloseTo(-29.6, 1)
    const cover = Uint8Array.from(atob(scape.cover), (c) => c.charCodeAt(0))
    const hasForest = cover.some((b) => (b & 7) > 0)
    const hasWater = cover.some((b) => (b & 32) !== 0)
    expect(hasForest).toBe(false)
    expect(hasWater).toBe(true)

    const cfg = JSON.parse(readFileSync('tools/station-refs/lines/skjoldungen-tasiilaq.json', 'utf8'))
    expect(cfg.anchors.from.latLon).toEqual([63.22, -41.4])
    expect(cfg.anchors.to.railElevationM).toBe(137.2)
    expect(cfg.anchors.to.roadConnection.wayId).toBe('way/879479954')
    expect(cfg.scape.lakes[0].overStopM).toBeCloseTo(-29.6, 1)
  })
})
