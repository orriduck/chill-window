import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  GLOBAL_LEGS,
  getGlobalStationById,
  getStationIndexById,
  getStationPlatformSide
} from '../../world/GlobalRailNetwork'
import { getBorderCrossingForLeg } from '../../world/borderCrossing'
import { GREENLAND_EAST_STATIONS } from '../../world/polar/greenlandStationConfig'
import { planGenericOceanCrossing } from '../../world/oceanCrossingPacing'
import {
  DENMARK_STRAIT_BORDER_SEAM,
  DENMARK_STRAIT_DIVE_PLAN,
  DENMARK_STRAIT_GENERIC_CROSSING,
  DENMARK_STRAIT_LEG_LENGTH_M,
  DENMARK_STRAIT_ROAD_CONNECTIONS,
  DENMARK_STRAIT_SAFE_PAD_M,
  DENMARK_STRAIT_SILL_DEPTH_M,
  EAST_GREENLAND_ARCTIC_BIOME,
  ICELAND_BASALT_TUNDRA_BIOME,
  ICELAND_CORRUGATED_PALETTE,
  REYKJAVIK_CLEARANCES_M,
  REYKJAVIK_LOCKED_ANCHOR,
  TASIILAQ_LOCKED_ANCHOR,
  TASIILAQ_REYKJAVIK_META,
  TASIILAQ_REYKJAVIK_SEGMENTS,
  isValidSegmentPartition
} from '../../world/north-atlantic/tasiilaqReykjavik'

const lineJson = JSON.parse(
  readFileSync('tools/station-refs/lines/tasiilaq-reykjavik.json', 'utf8')
)

describe('Tasiilaq -> Reykjavik Denmark Strait corridor (Item 214 NA-1)', () => {
  it('reuses locked Tasiilaq anchor from main/PR #979 and locks dry-land Reykjavik anchor', () => {
    const ta = getGlobalStationById('tasiilaq')
    const rk = getGlobalStationById('reykjavik')
    const taIdx = getStationIndexById('tasiilaq')
    const rkIdx = getStationIndexById('reykjavik')

    expect(rkIdx).toBe(taIdx + 1)

    // Exact match to GlobalRailNetwork.ts & PR #979 GREENLAND_EAST_STATIONS.tasiilaq
    expect(TASIILAQ_LOCKED_ANCHOR.lat).toBeCloseTo(ta.latDeg, 4)
    expect(TASIILAQ_LOCKED_ANCHOR.lon).toBeCloseTo(ta.lonDeg, 4)
    expect(TASIILAQ_LOCKED_ANCHOR.tableElevM).toBe(ta.elevationM)
    expect(TASIILAQ_LOCKED_ANCHOR.iana).toBe(ta.ianaTimeZone)
    expect(TASIILAQ_LOCKED_ANCHOR.platformSide).toBe(getStationPlatformSide(ta.stationNumber))
    expect(TASIILAQ_LOCKED_ANCHOR.padElevMslM).toBeCloseTo(GREENLAND_EAST_STATIONS.tasiilaq.padElevMslM, 1)
    expect(TASIILAQ_LOCKED_ANCHOR.railElevMslM).toBeCloseTo(GREENLAND_EAST_STATIONS.tasiilaq.railElevMslM, 1)

    // Locked dry-land Reykjavik anchor for NA-2 handoff
    expect(REYKJAVIK_LOCKED_ANCHOR).toMatchObject({
      id: 'reykjavik',
      country: 'Iceland',
      lat: 64.1474,
      lon: -21.901,
      tableElevM: 14,
      padElevMslM: 4.2,
      railElevMslM: 14.0,
      travelBearingDeg: 86.0,
      returnBearingDeg: 266.0,
      platformSide: 1,
      iana: 'Atlantic/Reykjavik',
      utcOffsetHours: 0,
      region: 'north-atlantic',
      status: 'locked'
    })
    expect(REYKJAVIK_LOCKED_ANCHOR.platformSide).toBe(getStationPlatformSide(rk.stationNumber))
    expect(REYKJAVIK_LOCKED_ANCHOR.iana).toBe(rk.ianaTimeZone)
    expect(REYKJAVIK_LOCKED_ANCHOR.railElevMslM).toBe(rk.elevationM)

    // Dry-land, building, and RKV runway clearances
    expect(REYKJAVIK_CLEARANCES_M.minCoastInlandBoxM).toBeGreaterThanOrEqual(10)
    expect(REYKJAVIK_CLEARANCES_M.minBuildingBoxM).toBeGreaterThanOrEqual(50)
    expect(REYKJAVIK_CLEARANCES_M.nearestRkvRunwayM).toBeGreaterThanOrEqual(2000)
    expect(REYKJAVIK_CLEARANCES_M.glo30BoxSpanM).toBeLessThanOrEqual(4.0)
  })

  it('applies early-dive ocean crossing pacing with GL<->IS border pinned inside subsea tube', () => {
    const leg = GLOBAL_LEGS.find(
      (l) => l.fromStationId === 'tasiilaq' && l.toStationId === 'reykjavik'
    )!
    expect(leg.lengthM).toBe(DENMARK_STRAIT_LEG_LENGTH_M)
    expect(leg.legKind).toBe('subsea-tunnel')

    const generic = planGenericOceanCrossing(leg.lengthM, DENMARK_STRAIT_SAFE_PAD_M)
    expect(DENMARK_STRAIT_GENERIC_CROSSING).toEqual(generic)
    expect(leg.viaductRangeInLeg).toEqual(generic.viaductRangeInLeg)
    expect(leg.tunnelRangeInLeg).toEqual(generic.tunnelRangeInLeg)

    // Detailed dive plan matches generic portal bounds within 60 m
    expect(Math.abs(DENMARK_STRAIT_DIVE_PLAN.westMouthM - generic.tunnelRangeInLeg[0])).toBeLessThanOrEqual(60)
    expect(Math.abs(DENMARK_STRAIT_DIVE_PLAN.eastMouthM - generic.tunnelRangeInLeg[1])).toBeLessThanOrEqual(60)
    expect(DENMARK_STRAIT_SILL_DEPTH_M).toBeGreaterThanOrEqual(600)
    expect(DENMARK_STRAIT_SILL_DEPTH_M).toBeLessThanOrEqual(650)

    // Border seam matches GlobalRailNetwork border registry and sits strictly inside subsea tube
    const border = getBorderCrossingForLeg(leg.index)!
    expect(border.fromCountry).toBe('Greenland')
    expect(border.toCountry).toBe('Iceland')
    expect(DENMARK_STRAIT_BORDER_SEAM.borderLocalS).toBe(border.borderLocalS)
    expect(DENMARK_STRAIT_BORDER_SEAM.borderS).toBe(border.borderS)
    expect(border.borderLocalS).toBeGreaterThan(generic.tunnelRangeInLeg[0] + 10_000)
    expect(border.borderLocalS).toBeLessThan(generic.tunnelRangeInLeg[1] - 10_000)

    // Valid contiguous non-overlapping segment partition
    expect(isValidSegmentPartition(TASIILAQ_REYKJAVIK_SEGMENTS, DENMARK_STRAIT_LEG_LENGTH_M)).toBe(true)
    const subsea = TASIILAQ_REYKJAVIK_SEGMENTS.filter((s) => s.kind === 'subsea')
    expect(subsea).toHaveLength(1)
    expect(subsea[0].startM).toBe(generic.tunnelRangeInLeg[0])
    expect(subsea[0].endM).toBe(generic.tunnelRangeInLeg[1])
  })

  it('connects both station forecourts cleanly to real mapped OSM streets (no isolated parking island)', () => {
    expect(DENMARK_STRAIT_ROAD_CONNECTIONS.tasiilaq.isolatedParkingIsland).toBe(false)
    expect(DENMARK_STRAIT_ROAD_CONNECTIONS.tasiilaq.primary.osmWayId).toBe('way/879479954')
    expect(DENMARK_STRAIT_ROAD_CONNECTIONS.tasiilaq.primary.streetName).toBe('Ujuaap Aqq.')

    expect(DENMARK_STRAIT_ROAD_CONNECTIONS.reykjavik.isolatedParkingIsland).toBe(false)
    expect(DENMARK_STRAIT_ROAD_CONNECTIONS.reykjavik.primaryWestbound.osmWayId).toBe('way/32720330')
    expect(DENMARK_STRAIT_ROAD_CONNECTIONS.reykjavik.primaryWestbound.streetName).toBe('Sæbraut')
    expect(DENMARK_STRAIT_ROAD_CONNECTIONS.reykjavik.primaryWestbound.distanceM).toBeLessThan(30)
    expect(DENMARK_STRAIT_ROAD_CONNECTIONS.reykjavik.primaryEastbound.osmWayId).toBe('way/677961183')
    expect(DENMARK_STRAIT_ROAD_CONNECTIONS.reykjavik.serviceAccess.osmWayId).toBe('way/680983272')
    expect(DENMARK_STRAIT_ROAD_CONNECTIONS.reykjavik.collector.streetName).toBe('Borgartún')
    expect(DENMARK_STRAIT_ROAD_CONNECTIONS.reykjavik.forecourtElevationDeltaM).toBeLessThan(1.5)
  })

  it('enforces Arctic Greenland and volcanic basalt Iceland biomes with zero lush jungle', () => {
    expect(EAST_GREENLAND_ARCTIC_BIOME.treeDensity).toBe(0)
    expect(EAST_GREENLAND_ARCTIC_BIOME.broadleafTreesAllowed).toBe(false)
    expect(EAST_GREENLAND_ARCTIC_BIOME.lushJungleAllowed).toBe(false)
    expect(EAST_GREENLAND_ARCTIC_BIOME.icebergsPresent).toBe(true)

    expect(ICELAND_BASALT_TUNDRA_BIOME.treeDensity).toBeLessThanOrEqual(0.05)
    expect(ICELAND_BASALT_TUNDRA_BIOME.broadleafTreesAllowed).toBe(false)
    expect(ICELAND_BASALT_TUNDRA_BIOME.lushJungleAllowed).toBe(false)
    expect(ICELAND_BASALT_TUNDRA_BIOME.janMeanC).toBeCloseTo(0.6, 1)
    expect(ICELAND_BASALT_TUNDRA_BIOME.julMeanC).toBeCloseTo(12.0, 1)
    expect(ICELAND_CORRUGATED_PALETTE.length).toBeGreaterThanOrEqual(6)
    expect(ICELAND_CORRUGATED_PALETTE).toContain('#333333')
    expect(ICELAND_CORRUGATED_PALETTE).toContain('#D1D8E3')
    expect(ICELAND_CORRUGATED_PALETTE).toContain('#8D0C0C')
  })

  it('ships valid lazy-loaded profile, smooth bends, and treeless ocean/coastal scape', async () => {
    expect(lineJson.from).toBe('tasiilaq')
    expect(lineJson.to).toBe('reykjavik')
    expect(lineJson.legM).toBe(DENMARK_STRAIT_LEG_LENGTH_M)
    expect(lineJson.anchors.to.latLon).toEqual([REYKJAVIK_LOCKED_ANCHOR.lat, REYKJAVIK_LOCKED_ANCHOR.lon])

    const profile = await import('../../generated/lines/tasiilaq-reykjavik/profile')
    expect(profile.CM.length).toBe(7945)
    expect(profile.CM[0]).toBe(0)
    // Exact delta from Tasiilaq 86.4 m MSL to Reykjavik 14.0 m MSL (-72.4 m = -7240 cm)
    expect(profile.CM.at(-1)).toBeCloseTo(-7240, -1)
    // Level station pads
    expect(profile.CM.slice(0, 7).every((v) => v === 0)).toBe(true)
    const endCm = profile.CM.at(-1)!
    expect(profile.CM.slice(-7).every((v) => v === endCm)).toBe(true)

    let peakPm = 0
    for (let i = 1; i < profile.CM.length; i++) {
      const pm = (Math.abs(profile.CM[i] - profile.CM[i - 1]) / 100 / 100) * 1000
      if (pm > peakPm) peakPm = pm
    }
    expect(peakPm).toBeLessThanOrEqual(15.0)
    expect(profile.TUNNELS).toEqual([[12_000, 782_359]])
    for (const [ta, tb] of profile.TUNNELS) {
      for (const [ba, bb] of profile.BRIDGES) {
        expect(Math.max(ta, ba) < Math.min(tb, bb)).toBe(false)
      }
    }

    const bends = await import('../../generated/lines/tasiilaq-reykjavik/bends')
    expect(bends.STEP_M).toBe(100)
    expect(bends.BENDS.length).toBe(7945)
    expect(bends.BENDS.slice(0, 8).every((v) => v === 0)).toBe(true)
    expect(bends.BENDS.slice(-8).every((v) => v === 0)).toBe(true)
    const subseaMaxK = Math.max(...bends.BENDS.slice(120, 7824).map(Math.abs))
    expect(subseaMaxK).toBeLessThanOrEqual(100) // R >= 10 km for 320 km/h subsea cruise

    const scape = await import('../../generated/lines/tasiilaq-reykjavik/scape')
    expect(scape.SCAPE.stepM).toBe(200)
    const cover = Uint8Array.from(atob(scape.SCAPE.cover), (c) => c.charCodeAt(0))
    const hasForest = cover.some((b) => (b & 7) > 0)
    const waterPct = (cover.filter((b) => (b & 32) !== 0).length / cover.length) * 100
    expect(hasForest).toBe(false)
    expect(waterPct).toBeGreaterThan(95)
    expect(TASIILAQ_REYKJAVIK_META.forestSharePct).toBe(0)
  })
})
