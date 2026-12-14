import { describe, expect, it } from 'vitest'
import {
  GLOBAL_LOOP_LENGTH_M,
  GLOBAL_REAL_CIRCUIT_KM,
  GLOBAL_STATION_COUNT,
  GLOBAL_STATION_SPACING_M,
  GLOBAL_STATIONS,
  getStationPlatformSide,
  interpolateLongitude,
  sampleGlobalLocation
} from '../world/GlobalRailNetwork'
import { computeTrainSoundMix } from '../audio/Soundscape'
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

describe('GlobalRailNetwork 23-station real-world OSM planetary loop', () => {
  it('defines 23 continuous global stations with Zürich HB at index 0, closes cleanly over 1,656 km (37,343 km real-world), and tags all 6 subsea tunnels + 2 uninhabited wilderness corridors', () => {
    expect(GLOBAL_STATIONS).toHaveLength(23)
    expect(GLOBAL_STATION_COUNT).toBe(23)
    expect(GLOBAL_STATION_SPACING_M).toBe(72000)
    expect(GLOBAL_LOOP_LENGTH_M).toBe(1656000)
    expect(GLOBAL_STATIONS.reduce((sum, st) => sum + st.realDistanceKm, 0)).toBe(GLOBAL_REAL_CIRCUIT_KM)

    // Cold-boot station MUST remain Zürich HB at index 0 with +1 platform side
    expect(GLOBAL_STATIONS[0].id).toBe('zurich-hb')
    expect(GLOBAL_STATIONS[0].name).toBe('Zürich HB')
    expect(GLOBAL_STATIONS[0].stationStyle).toBe('swiss-gleishalle')
    expect(getStationPlatformSide(1)).toBe(1) // Zürich HB faces default +X Window Armchair!
    expect(getStationPlatformSide(2)).toBe(-1) // Wien Hbf alternates cleanly to -X!
    expect(getStationPlatformSide(3)).toBe(1)

    // All 6 subsea tunnel legs tagged tunnelStyle === 'subsea'
    const subseaLegs = GLOBAL_STATIONS.filter((st) => st.tunnelStyle === 'subsea')
    expect(subseaLegs.map((st) => st.id)).toEqual([
      'tbilisi-central', // Leg 4: Bosphorus Subsea Tunnel (Marmaray)
      'almaty-2', // Leg 5: Subsea Tunnel #1 (Caspian Sea)
      'sapporo-station', // Leg 11: Subsea Tunnel #2 (Tartary & Soya Straits)
      'anchorage-depot', // Leg 13: Subsea Tunnel #3 (Bering Strait)
      'edinburgh-waverley', // Leg 21: Subsea Tunnel #4 (North Atlantic)
      'paris-gare-de-lyon' // Leg 22: Eurostar Channel Tunnel
    ])
    for (const st of subseaLegs) {
      expect(st.tunnelRangeInLeg).not.toBeNull()
      expect(st.isMegaBridgeLeg).toBe(false)
    }

    // Bering Strait (Leg 13: Anadyr -> Anchorage) sits above 61°N with full Arctic aurora and subsea tunnel
    const beringLeg = GLOBAL_STATIONS[13]
    expect(beringLeg.id).toBe('anchorage-depot')
    expect(beringLeg.legKind).toBe('subsea-tunnel')
    expect(beringLeg.tunnelStyle).toBe('subsea')
    const [bT0, bT1] = beringLeg.tunnelRangeInLeg!
    const beringMidLoc = sampleGlobalLocation(13 * GLOBAL_STATION_SPACING_M + (bT0 + bT1) * 0.5)
    expect(beringMidLoc.lat).toBeGreaterThanOrEqual(61.0)
    expect(beringMidLoc.isTunnelZone).toBe(true)
    expect(beringMidLoc.tunnelStyle).toBe('subsea')
    expect(beringMidLoc.corridorClimate.auroraFactor).toBeGreaterThanOrEqual(0.85)

    // Bilingual / regional station-style mapping across key global hubs & halts
    const byId = new Map(GLOBAL_STATIONS.map((st) => [st.id, st]))
    expect(byId.get('shanghai-hongqiao')?.stationStyle).toBe('cn-hsr-canopy')
    expect(byId.get('shanghai-hongqiao')?.localName).toBe('上海虹桥站')
    expect(byId.get('shanghai-hongqiao')?.signTitle).toContain('上海虹桥')
    expect(byId.get('beijing-south')?.stationStyle).toBe('cn-hsr-canopy')
    expect(byId.get('beijing-south')?.localName).toBe('北京南站')
    expect(byId.get('lanzhou-west')?.stationStyle).toBe('cn-hsr-canopy')
    expect(byId.get('harbin-west')?.stationStyle).toBe('cn-hsr-canopy')
    expect(byId.get('sapporo-station')?.stationStyle).toBe('jp-concourse')
    expect(byId.get('sapporo-station')?.localName).toBe('札幌駅')
    expect(byId.get('paris-gare-de-lyon')?.stationStyle).toBe('paris-vault')
    expect(byId.get('edinburgh-waverley')?.stationStyle).toBe('victorian-iron')
    expect(byId.get('boston-south')?.stationStyle).toBe('na-brick-hub')
    expect(byId.get('seattle-king-street')?.stationStyle).toBe('na-brick-hub')
    expect(byId.get('anadyr-boreal')?.stationStyle).toBe('alpine-halt')
    expect(byId.get('truckee-sierra')?.stationStyle).toBe('alpine-halt')

    // Loop closure: s = 0 and s = 1,656,000 resolve to the exact same planetary coordinates!
    const locStart = sampleGlobalLocation(0)
    const locEnd = sampleGlobalLocation(GLOBAL_LOOP_LENGTH_M)
    expect(locStart.lat).toBeCloseTo(locEnd.lat, 5)
    expect(locStart.lon).toBeCloseTo(locEnd.lon, 5)
    expect(locStart.timezoneOffsetHours).toBe(locEnd.timezoneOffsetHours)
  })

  it('enforces settlementDensity === 0 across both uninhabited wilderness corridors (Leg 12 Kolyma/Chukotka & Leg 14 Yukon–BC Rockies)', () => {
    const leg12 = GLOBAL_STATIONS[12] // Sapporo -> Anadyr
    const leg14 = GLOBAL_STATIONS[14] // Anchorage -> Vancouver
    expect(leg12.legKind).toBe('wilderness-overland')
    expect(leg14.legKind).toBe('wilderness-overland')
    expect(leg12.levelCrossingLocalS).toBeNull()
    expect(leg14.levelCrossingLocalS).toBeNull()

    for (const legIdx of [12, 14]) {
      const legStart = legIdx * GLOBAL_STATION_SPACING_M
      for (let localS = 2000; localS <= GLOBAL_STATION_SPACING_M - 2000; localS += 2000) {
        const settle = sampleSettlementDensity(legStart + localS)
        expect(settle.isWildernessCorridor).toBe(true)
        expect(settle.density).toBe(0)
        expect(settle.zone).toBe('wilderness')
      }
    }
  })

  it('differentiates pressurized subsea tunnel acoustics from mountain tunnels in Soundscape', () => {
    const mountainMix = computeTrainSoundMix({
      speedRatio: 0.85,
      speedKmh: 165,
      acceleration: 0,
      weather: 'rain',
      cameraMode: 'window',
      tunnelFactor: 1.0,
      tunnelStyle: 'mountain'
    })
    const subseaMix = computeTrainSoundMix({
      speedRatio: 0.85,
      speedKmh: 165,
      acceleration: 0,
      weather: 'rain',
      cameraMode: 'window',
      tunnelFactor: 1.0,
      tunnelStyle: 'subsea'
    })
    expect(subseaMix.exteriorCutoffHz).toBeLessThan(mountainMix.exteriorCutoffHz)
    expect(subseaMix.windGain).toBeLessThan(mountainMix.windGain)
    expect(subseaMix.tunnelCavityHz).toBeLessThan(mountainMix.tunnelCavityHz)
    expect(subseaMix.tunnelCavityGain).toBeGreaterThan(mountainMix.tunnelCavityGain)
  })

  it('interpolates longitude continuously across the 180° antimeridian (Anadyr +177.50°E -> Anchorage -149.89°W)', () => {
    const midLon = interpolateLongitude(177.5, -149.89, 0.5)
    // Shortest eastbound arc crosses 180°: +177.5 + 16.305 = +193.805 -> -166.195°W
    expect(midLon).toBeCloseTo(-166.195, 2)

    // Check continuity across the entire 1,656 km loop (no step jump > 1.5° per 1000m!)
    let prev = sampleGlobalLocation(0)
    for (let s = 1000; s <= GLOBAL_LOOP_LENGTH_M; s += 1000) {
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

    // Enter warm dry Almaty steppe (leg 5 -> s = 5*72000 + 15000)
    const steppeLoc = sampleGlobalLocation(5 * GLOBAL_STATION_SPACING_M + 15000)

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
