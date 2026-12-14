import { describe, expect, it } from 'vitest'
import {
  GLOBAL_LOOP_LENGTH_M,
  GLOBAL_STATION_COUNT,
  GLOBAL_STATION_SPACING_M,
  GLOBAL_STATIONS,
  getStationPlatformSide,
  interpolateLongitude,
  sampleGlobalLocation
} from '../world/GlobalRailNetwork'
import {
  LANDFORM_IDS,
  formatActiveLandformLabel,
  sampleLandformWeights,
  sampleSettlementDensity,
  setTerrainSessionSeed
} from '../world/TerrainPatchField'
import {
  GlobalClimateClock,
  WEATHER_TRANSITION_DURATION_SEC,
  computeLocalSolarTime
} from '../atmosphere/GlobalClimateClock'
import { computeSolarFactors } from '../atmosphere/atmosphereOptics'

describe('GlobalRailNetwork 12-station planetary loop', () => {
  it('defines 12 continuous global stations with alternating platform sides and closes cleanly over 864 km (72 km/leg)', () => {
    expect(GLOBAL_STATIONS).toHaveLength(12)
    expect(GLOBAL_STATION_COUNT).toBe(12)
    expect(GLOBAL_STATION_SPACING_M).toBe(72000)
    expect(GLOBAL_LOOP_LENGTH_M).toBe(864000)
    expect(getStationPlatformSide(1)).toBe(1) // Zurich Station 1 faces default +X Window Armchair!
    expect(getStationPlatformSide(2)).toBe(-1) // Bergen Station 2 alternates cleanly to -X!
    expect(getStationPlatformSide(3)).toBe(1)

    const bering = GLOBAL_STATIONS[5]
    expect(bering.stationStyle).toBe('arctic-modern')
    expect(bering.bridgeVariant).toBe('cable-stayed')
    expect(bering.latDeg).toBeCloseTo(65.7, 1)

    // Loop closure: s = 0 and s = 420000 resolve to the exact same planetary coordinates!
    const locStart = sampleGlobalLocation(0)
    const locEnd = sampleGlobalLocation(GLOBAL_LOOP_LENGTH_M)
    expect(locStart.lat).toBeCloseTo(locEnd.lat, 5)
    expect(locStart.lon).toBeCloseTo(locEnd.lon, 5)
    expect(locStart.timezoneOffsetHours).toBe(locEnd.timezoneOffsetHours)
  })

  it('interpolates longitude continuously across the 180° antimeridian (Bering -168.5° -> Kamchatka +158.0°)', () => {
    const midLon = interpolateLongitude(-168.5, 158.0, 0.5)
    // Shortest arc crosses 180° westward: -168.5 - 16.75 = -185.25 -> +174.75°E
    expect(midLon).toBeCloseTo(174.75, 2)

    // Check continuity across the entire 420 km loop (no step jump > 1.5° per 500m!)
    let prev = sampleGlobalLocation(0)
    for (let s = 500; s <= GLOBAL_LOOP_LENGTH_M; s += 500) {
      const cur = sampleGlobalLocation(s)
      const dLat = Math.abs(cur.lat - prev.lat)
      const rawDLon = Math.abs(cur.lon - prev.lon)
      const dLon = Math.min(rawDLon, 360 - rawDLon)
      expect(dLat).toBeLessThan(1.5)
      expect(dLon).toBeLessThan(2.0)
      prev = cur
    }
  })
})

describe('TerrainPatchField organic 6-landform collage & distance-to-station gradient', () => {
  it('blends all 6 landform weights smoothly to sum=1.0 with zero abrupt seams and left/right complementarity', () => {
    setTerrainSessionSeed(104729)

    let prev = sampleLandformWeights(0, -40)
    for (let s = 0; s <= 18000; s += 20) {
      const cur = sampleLandformWeights(s, -40)
      let sum = 0
      for (const id of LANDFORM_IDS) {
        expect(cur[id]).toBeGreaterThanOrEqual(0)
        expect(cur[id]).toBeLessThanOrEqual(1)
        sum += cur[id]
        // C1 continuity: no sudden jump over 20m!
        expect(Math.abs(cur[id] - prev[id])).toBeLessThan(0.18)
      }
      expect(sum).toBeCloseTo(1.0, 5)
      prev = cur
    }

    // Left valley side vs right uphill side in Scottish marsh / Danube corridor differ organically
    const leftFlank = sampleLandformWeights(2 * GLOBAL_STATION_SPACING_M + 14000, -55)
    const rightFlank = sampleLandformWeights(2 * GLOBAL_STATION_SPACING_M + 14000, 55)
    expect(Math.abs(leftFlank.marsh - rightFlank.marsh)).toBeGreaterThan(0.08)
    const leftValley = leftFlank.marsh >= rightFlank.marsh ? leftFlank : rightFlank

    // Deterministic for identical seed, varies cleanly for different seeds
    const sampleA = sampleLandformWeights(4200, -35, 111)
    const sampleA2 = sampleLandformWeights(4200, -35, 111)
    const sampleB = sampleLandformWeights(4200, -35, 999)
    expect(sampleA.woodland).toBeCloseTo(sampleA2.woodland, 8)
    const seedDiff = LANDFORM_IDS.reduce((acc, id) => acc + Math.abs(sampleA[id] - sampleB[id]), 0)
    expect(seedDiff).toBeGreaterThan(0.02)

    const label = formatActiveLandformLabel(leftValley)
    expect(label.length).toBeGreaterThan(3)
  }, 15_000)

  it('produces exact scaled distance-to-station settlement progression zones (350 / 1400 / 3200 m)', () => {
    // Station 1 sits at s = GLOBAL_STATION_SPACING_M (72,000m)
    const wild = sampleSettlementDensity(GLOBAL_STATION_SPACING_M - 17000) // d = 17,000m > 3,200m
    expect(wild.zone).toBe('wilderness')
    expect(wild.density).toBe(0)

    const outskirts = sampleSettlementDensity(GLOBAL_STATION_SPACING_M - 2200) // d = 2,200m (1,400..3,200m)
    expect(outskirts.zone).toBe('outskirts')
    expect(outskirts.density).toBeGreaterThan(0)
    expect(outskirts.density).toBeLessThan(0.36)

    const approach = sampleSettlementDensity(GLOBAL_STATION_SPACING_M - 900) // d = 900m (350..1,400m)
    expect(approach.zone).toBe('approach')
    expect(approach.density).toBeGreaterThan(0.35)
    expect(approach.density).toBeLessThan(1.0)

    const core = sampleSettlementDensity(GLOBAL_STATION_SPACING_M - 200) // d = 200m <= 350m
    expect(core.zone).toBe('station-core')
    expect(core.density).toBe(1.0)
  })
})

describe('GlobalClimateClock planetary solar time, latitude arc & Markov weather transitions', () => {
  it('computes real longitude-driven local solar time and latitude-aware solar elevation', () => {
    expect(computeLocalSolarTime(12.0, 15.0)).toBeCloseTo(13.0, 5)
    expect(computeLocalSolarTime(12.0, -75.0)).toBeCloseTo(7.0, 5)
    expect(computeLocalSolarTime(22.0, 90.0)).toBeCloseTo(4.0, 5)

    // Mid-latitude noon (Lanzhou 36.1°N) climbs much higher than high Arctic noon (Bering 65.7°N)!
    const lanzhouNoon = computeSolarFactors(12.0, 36.1)
    const beringNoon = computeSolarFactors(12.0, 65.7)
    expect(lanzhouNoon.sunElev).toBeGreaterThan(beringNoon.sunElev + 0.3)
    expect(beringNoon.goldenFactor).toBeGreaterThan(lanzhouNoon.goldenFactor)
  })

  it('evolves regional stochastic weather smoothly over time and adapts wetness/snowCover to climate', () => {
    const clock = new GlobalClimateClock({ initialUtcHour: 12.0, initialWeather: 'snow', seed: 777 })
    // Start in snowy Zurich Alps (leg 0)
    const alpineLoc = sampleGlobalLocation(1200)
    let snap = clock.step(0, alpineLoc)
    expect(snap.snowCover).toBeGreaterThan(0.7)

    // Enter warm dry Samarkand steppe (leg 9 -> s = 9*3000 + 1500)
    const steppeLoc = sampleGlobalLocation(9 * GLOBAL_STATION_SPACING_M + 1500)

    // Advance 90 seconds in small steps -> snow should smoothly transition to warm clear/dry steppe!
    let prevMixClear = snap.weatherMix.clear
    for (let i = 0; i < 900; i++) {
      snap = clock.step(0.1, steppeLoc)
      // Smooth transition: single 0.1s step never pops > 0.05!
      expect(Math.abs(snap.weatherMix.clear - prevMixClear)).toBeLessThan(0.05)
      prevMixClear = snap.weatherMix.clear
    }
    expect(snap.dominantWeather).not.toBe('snow')
    expect(snap.snowCover).toBeLessThan(0.2)
    expect(WEATHER_TRANSITION_DURATION_SEC).toBeGreaterThanOrEqual(12)
  })
})
