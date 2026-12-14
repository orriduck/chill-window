import { describe, expect, it } from 'vitest'
import {
  DOUBLE_TRACK_CENTER_LAT_M,
  DOUBLE_TRACK_SPACING_M,
  GLOBAL_STATIONS,
  GLOBAL_STATION_SPACING_M,
  ISLAND_PLATFORM_TRACK2_LAT_M,
  getStationPlatformSide,
  sampleGlobalLocation
} from '../world/GlobalRailNetwork'
import {
  STATION_TIER_SCENERY_RADII,
  sampleSettlementDensity
} from '../world/TerrainPatchField'
import {
  WorldSpline,
  evaluateTrack2LateralOffset
} from '../world/WorldSpline'
import {
  computeStationYardLayout
} from '../stations/StationYardArchitect'
import { StationManager } from '../stations/StationBuilder'
import {
  PASSING_TRAIN_CAR_COUNT,
  PASSING_TRAIN_SPEED_KMH,
  PassingTrainSystem
} from '../train/PassingTrainSystem'
import { TrainMaterialPalette } from '../train/TrainMaterials'

describe('True European Double-Track & Passing Oncoming Trains', () => {
  it('maintains 4.20m mainline double-track spacing and C2-smoothly fans around even-station island platforms', () => {
    expect(DOUBLE_TRACK_SPACING_M).toBeCloseTo(4.2, 4)
    expect(DOUBLE_TRACK_CENTER_LAT_M).toBeCloseTo(2.1, 4)

    // Open mainline away from stations -> exact 4.20 m
    expect(evaluateTrack2LateralOffset(18000)).toBeCloseTo(4.2, 4)
    expect(evaluateTrack2LateralOffset(GLOBAL_STATION_SPACING_M + 24000)).toBeCloseTo(4.2, 4)

    // Odd station (Station 1 Zurich, platformSide = +1): Track 2 stays dead-straight at 4.20 m
    expect(getStationPlatformSide(1)).toBe(1)
    expect(evaluateTrack2LateralOffset(GLOBAL_STATION_SPACING_M)).toBeCloseTo(4.2, 4)
    expect(evaluateTrack2LateralOffset(GLOBAL_STATION_SPACING_M - 150)).toBeCloseTo(4.2, 4)

    // Even station (Station 2 Bergen, platformSide = -1): Track 2 widens to 8.76 m across full 310m island platform!
    const bergenS = 2 * GLOBAL_STATION_SPACING_M
    expect(getStationPlatformSide(2)).toBe(-1)
    expect(evaluateTrack2LateralOffset(bergenS)).toBeCloseTo(ISLAND_PLATFORM_TRACK2_LAT_M, 4)
    expect(evaluateTrack2LateralOffset(bergenS - 260)).toBeCloseTo(ISLAND_PLATFORM_TRACK2_LAT_M, 4)
    expect(evaluateTrack2LateralOffset(bergenS + 40)).toBeCloseTo(ISLAND_PLATFORM_TRACK2_LAT_M, 4)

    // C1 continuity across turnout transition (1:20 turnout -> max step <= 0.16m per 4m!)
    let prev = evaluateTrack2LateralOffset(bergenS - 540)
    for (let dz = -536; dz <= 300; dz += 4) {
      const cur = evaluateTrack2LateralOffset(bergenS + dz)
      expect(Math.abs(cur - prev)).toBeLessThan(0.16)
      prev = cur
    }
    expect(evaluateTrack2LateralOffset(bergenS - 540)).toBeCloseTo(4.2, 4)
    expect(evaluateTrack2LateralOffset(bergenS + 300)).toBeCloseTo(4.2, 4)
  })

  it('spawns oncoming 9-car SBB Giruno on Track 2 with <= 8 draw calls and fires Doppler passing whoosh on passage', () => {
    const spline = new WorldSpline()
    const palette = new TrainMaterialPalette()
    const passing = new PassingTrainSystem(palette, null)

    expect(PASSING_TRAIN_CAR_COUNT).toBe(9)
    expect(PASSING_TRAIN_SPEED_KMH).toBeGreaterThanOrEqual(160)
    expect(passing.getDrawCallCount()).toBeLessThanOrEqual(8)
    expect(passing.getSnapshot().active).toBe(false)
    expect(passing.getSnapshot().drawCallCount).toBe(0)

    const trainStartS = 18000
    const playerSpeedMs = 190 / 3.6
    // Spawn ahead on Track 2 and step smoothly until it passes the player
    passing.spawnNow(spline, trainStartS, 140)
    expect(passing.getSnapshot().active).toBe(true)
    expect(passing.getSnapshot().drawCallCount).toBeLessThanOrEqual(8)

    let trainS = trainStartS
    let whooshCount = 0
    let maxIntensity = 0
    for (let step = 0; step < 300; step++) {
      const dt = 0.05
      trainS += playerSpeedMs * dt
      const res = passing.update(spline, trainS, dt, playerSpeedMs, 'cruising')
      if (res.triggeredWhoosh) {
        whooshCount += 1
        maxIntensity = Math.max(maxIntensity, res.whooshIntensity)
      }
      if (!res.active) break
    }

    expect(whooshCount).toBe(1)
    expect(maxIntensity).toBeGreaterThan(0.85)
    expect(passing.getSnapshot().encountersCompleted).toBe(1)
    expect(passing.getSnapshot().whooshesTriggered).toBe(1)
    expect(passing.getSnapshot().active).toBe(false)

    passing.dispose()
  })
})

describe('3-Tier Real-Photo Multi-Track Stations & Station-Scale-Adaptive Scenery', () => {
  it('assigns explicit halt / regional / hub tiers across all 23 stations with authentic multi-track yard layouts', () => {
    const byId = new Map(GLOBAL_STATIONS.map((s) => [s.id, s]))

    // Tier 3 Hubs
    for (const id of [
      'zurich-hb',
      'wien-hbf',
      'budapest-keleti',
      'istanbul-marmaray',
      'almaty-2',
      'lanzhou-west',
      'shanghai-hongqiao',
      'beijing-south',
      'harbin-west',
      'sapporo-station',
      'vancouver-pacific',
      'seattle-king-street',
      'san-francisco-bay',
      'chicago-union',
      'new-york-penn',
      'boston-south',
      'edinburgh-waverley',
      'paris-gare-de-lyon'
    ]) {
      expect(byId.get(id)?.stationTier).toBe('hub')
    }
    // Tier 2 Regionals
    for (const id of ['tbilisi-central', 'khabarovsk-1', 'anchorage-depot']) {
      expect(byId.get(id)?.stationTier).toBe('regional')
    }
    // Tier 1 Rural Halts
    for (const id of ['anadyr-boreal', 'truckee-sierra']) {
      expect(byId.get(id)?.stationTier).toBe('halt')
    }

    // Verify exact track/platform/shed/parked-train invariants across all 3 tiers & both sides
    const haltOdd = computeStationYardLayout('halt', 1)
    expect(haltOdd.totalTrackCount).toBe(2)
    expect(haltOdd.extraTrackLocalXs).toHaveLength(0)
    expect(haltOdd.totalPlatformCount).toBe(1)
    expect(haltOdd.hasGrandTrainShed).toBe(false)
    expect(haltOdd.parkedTrainTrackLocalX).toBeNull()

    const regionalEven = computeStationYardLayout('regional', -1)
    expect(regionalEven.totalTrackCount).toBe(4)
    expect(regionalEven.totalPlatformCount).toBe(2)
    expect(regionalEven.hasGrandTrainShed).toBe(false)
    expect(regionalEven.parkedTrainTrackLocalX).toBeNull()
    expect(regionalEven.houseLocalX).toBeLessThan(-24) // Cleanly behind Platform 2 (zero Track 2 clipping!)

    const hubOdd = computeStationYardLayout('hub', 1)
    expect(hubOdd.totalTrackCount).toBe(6)
    expect(hubOdd.totalPlatformCount).toBe(3)
    expect(hubOdd.hasGrandTrainShed).toBe(true)
    expect(hubOdd.parkedTrainTrackLocalX).not.toBeNull()

    const hubEven = computeStationYardLayout('hub', -1)
    expect(hubEven.totalTrackCount).toBe(6)
    expect(hubEven.totalPlatformCount).toBe(3)
    expect(hubEven.hasGrandTrainShed).toBe(true)
    expect(hubEven.parkedTrainTrackLocalX).not.toBeNull()
    expect(hubEven.houseLocalX).toBeLessThan(-34)
  })

  it('scales surrounding settlement radii cleanly by stationTier (hub 4.5 km > regional 2.2 km > halt 0.6 km)', () => {
    expect(STATION_TIER_SCENERY_RADII.hub.outskirtsM).toBe(4500)
    expect(STATION_TIER_SCENERY_RADII.regional.outskirtsM).toBe(2200)
    expect(STATION_TIER_SCENERY_RADII.halt.outskirtsM).toBe(600)

    // Zürich HB (hub, stop 1): still in urban outskirts at 3.2 km, dense approach at 1.0 km
    const zurichS = 1 * GLOBAL_STATION_SPACING_M
    expect(sampleSettlementDensity(zurichS - 1000).zone).toBe('approach')
    expect(sampleSettlementDensity(zurichS - 3200).zone).toBe('outskirts')
    expect(sampleSettlementDensity(zurichS - 5000).zone).toBe('wilderness')

    // Tbilisi Central (regional, stop 5): town outskirts at 1.6 km, wilderness at 3.0 km
    const tbilisiS = 5 * GLOBAL_STATION_SPACING_M
    expect(sampleGlobalLocation(tbilisiS).stationTier).toBe('regional')
    expect(sampleSettlementDensity(tbilisiS - 800).zone).toBe('approach')
    expect(sampleSettlementDensity(tbilisiS - 1600).zone).toBe('outskirts')
    expect(sampleSettlementDensity(tbilisiS - 3000).zone).toBe('wilderness')

    // Truckee Sierra Halt (halt, stop 18): wilderness already at 800 m (ZERO city sprawl!)
    const truckeeS = 18 * GLOBAL_STATION_SPACING_M
    expect(sampleGlobalLocation(truckeeS).stationTier).toBe('halt')
    expect(sampleSettlementDensity(truckeeS - 800).zone).toBe('wilderness')
    expect(sampleSettlementDensity(truckeeS - 800).density).toBe(0)
  })

  it('builds and cleanly disposes all 8 regional station styles (Zürich, Shanghai, Sapporo, Boston, Edinburgh, Paris, Tbilisi, Anadyr) with zero errors', () => {
    const spline = new WorldSpline()
    const sm = new StationManager(spline, null)
    for (const stationIdx of [1, 5, 8, 12, 13, 21, 22, 23]) {
      const stopS = stationIdx * GLOBAL_STATION_SPACING_M
      sm.rebuildAround(stopS)
      sm.update(stopS, 2.0, 0.85, 'dwelling', stationIdx, 0.1, 0.4, 10.5)
      const camPose = sm.getNearestPlatformCameraPose(stopS)
      expect(camPose).not.toBeNull()
    }
    sm.dispose()
  })
})
