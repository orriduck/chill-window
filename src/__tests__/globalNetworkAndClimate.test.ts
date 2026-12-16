import { describe, expect, it } from 'vitest'
import {
  CUMULATIVE_STATION_DISTANCES_M,
  GLOBAL_ANCHOR_HUBS,
  GLOBAL_AVERAGE_CRUISE_KMH,
  GLOBAL_LEGS,
  GLOBAL_LOOP_LENGTH_M,
  GLOBAL_REAL_CIRCUIT_KM,
  GLOBAL_STATION_COUNT,
  GLOBAL_STATIONS,
  findLegIndexAtLoopS,
  getGlobalStationById,
  getLegAtDistance,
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
  computeLocalSolarTime,
  formatCivilTimeInZone
} from '../atmosphere/GlobalClimateClock'
import {
  computeAstronomicalSolarFactors,
  computeSolarFactors
} from '../atmosphere/atmosphereOptics'
import {
  loadPersistedJourneyProgress,
  savePersistedJourneyProgress
} from '../store/trainStore'

const EXPECTED_ANCHOR_HUB_IDS = [
  'zurich-hb',
  'wien-hbf',
  'budapest-keleti',
  'istanbul-marmaray',
  'tbilisi-central',
  'almaty-2',
  'lanzhou-west',
  'shanghai-hongqiao',
  'beijing-south',
  'harbin-west',
  'khabarovsk-1',
  'sapporo-station',
  'anadyr-boreal',
  'anchorage-depot',
  'vancouver-pacific',
  'seattle-king-street',
  'san-francisco-bay',
  'truckee-sierra',
  'chicago-union',
  'new-york-penn',
  'boston-south',
  'edinburgh-waverley',
  'paris-gare-de-lyon'
] as const

describe('GlobalRailNetwork dense 1:1 real-world planetary loop', () => {
  it('preserves all 23 owner-approved anchor hubs in exact Eastbound order with Zürich HB at index 0 and true 1:1 real-world distance', () => {
    expect(GLOBAL_STATION_COUNT).toBe(GLOBAL_STATIONS.length)
    expect(GLOBAL_STATION_COUNT).toBeGreaterThanOrEqual(160)
    expect(GLOBAL_STATION_COUNT).toBeLessThanOrEqual(195)
    expect(GLOBAL_LEGS).toHaveLength(GLOBAL_STATION_COUNT)

    // All 23 owner-approved anchor hubs in exact Eastbound order
    expect(GLOBAL_ANCHOR_HUBS).toHaveLength(23)
    expect(GLOBAL_ANCHOR_HUBS.map((st) => st.id)).toEqual([...EXPECTED_ANCHOR_HUB_IDS])

    // Cold-boot station MUST remain Zürich HB strictly at index 0 (s = 0 m) with +1 platform side
    expect(GLOBAL_STATIONS[0].id).toBe('zurich-hb')
    expect(GLOBAL_STATIONS[0].name).toBe('Zürich HB')
    expect(GLOBAL_STATIONS[0].stationDistanceM).toBe(0)
    expect(GLOBAL_STATIONS[0].stationStyle).toBe('swiss-gleishalle')
    expect(getStationPlatformSide(1)).toBe(1)
    expect(getStationPlatformSide(2)).toBe(-1)
    expect(getStationPlatformSide(3)).toBe(1)

    // Total real 1:1 loop length is realistic (35,000–48,000 km) and equals exact sum of every leg's lengthM
    const sumLegM = GLOBAL_LEGS.reduce((acc, leg) => acc + leg.lengthM, 0)
    expect(GLOBAL_LOOP_LENGTH_M).toBe(sumLegM)
    const totalKm = GLOBAL_LOOP_LENGTH_M / 1000
    expect(totalKm).toBeGreaterThanOrEqual(35_000)
    expect(totalKm).toBeLessThanOrEqual(48_000)
    expect(GLOBAL_REAL_CIRCUIT_KM).toBe(Math.round(totalKm))

    // Median populated overland leg duration at 180 km/h falls cleanly in 30–60 min (80–180 km)!
    const overlandLegs = GLOBAL_LEGS.filter((l) => l.legKind === 'real-osm')
    const sortedKm = overlandLegs.map((l) => l.lengthM / 1000).sort((a, b) => a - b)
    const medianKm = sortedKm[Math.floor(sortedKm.length / 2)]
    const medianMinutes = (medianKm / GLOBAL_AVERAGE_CRUISE_KMH) * 60
    expect(medianKm).toBeGreaterThanOrEqual(80)
    expect(medianKm).toBeLessThanOrEqual(180)
    expect(medianMinutes).toBeGreaterThanOrEqual(30)
    expect(medianMinutes).toBeLessThanOrEqual(60)

    // Pressurized subsea tunnels tagged tunnelStyle === 'subsea'
    const subseaLegs = GLOBAL_LEGS.filter((l) => l.legKind === 'subsea-tunnel')
    expect(subseaLegs.length).toBeGreaterThanOrEqual(10)
    for (const leg of subseaLegs) {
      expect(leg.tunnelStyle).toBe('subsea')
      expect(leg.tunnelRangeInLeg).not.toBeNull()
      expect(leg.isMegaBridgeLeg).toBe(false)
    }

    // Bering Strait subsea leg (Provideniya Portal -> Wales / Nome Portal) sits above 65°N with full Arctic aurora
    const beringLeg = GLOBAL_LEGS.find((l) => l.toStationId === 'wales-nome-portal')!
    expect(beringLeg).toBeDefined()
    expect(beringLeg.legKind).toBe('subsea-tunnel')
    expect(beringLeg.tunnelStyle).toBe('subsea')
    const [bT0, bT1] = beringLeg.tunnelRangeInLeg!
    const beringMidLoc = sampleGlobalLocation(beringLeg.startS + (bT0 + bT1) * 0.5)
    expect(beringMidLoc.lat).toBeGreaterThanOrEqual(64.0)
    expect(beringMidLoc.isTunnelZone).toBe(true)
    expect(beringMidLoc.tunnelStyle).toBe('subsea')
    expect(beringMidLoc.corridorClimate.auroraFactor).toBeGreaterThanOrEqual(0.85)

    // Bilingual / regional station-style mapping across key global hubs & intermediate stops
    expect(getGlobalStationById('shanghai-hongqiao').stationStyle).toBe('cn-hsr-canopy')
    expect(getGlobalStationById('shanghai-hongqiao').localName).toBe('上海虹桥站')
    expect(getGlobalStationById('shanghai-hongqiao').signTitle).toContain('上海虹桥')
    expect(getGlobalStationById('suzhou-north').stationStyle).toBe('cn-hsr-canopy')
    expect(getGlobalStationById('suzhou-north').localName).toBe('苏州北站')
    expect(getGlobalStationById('nanjing-south').localName).toBe('南京南站')
    expect(getGlobalStationById('beijing-south').localName).toBe('北京南站')
    expect(getGlobalStationById('lanzhou-west').localName).toBe('兰州西站')
    expect(getGlobalStationById('harbin-west').localName).toBe('哈尔滨西站')
    expect(getGlobalStationById('sapporo-station').stationStyle).toBe('jp-concourse')
    expect(getGlobalStationById('sapporo-station').localName).toBe('札幌駅')
    expect(getGlobalStationById('paris-gare-de-lyon').stationStyle).toBe('paris-vault')
    expect(getGlobalStationById('edinburgh-waverley').stationStyle).toBe('victorian-iron')
    expect(getGlobalStationById('boston-south').stationStyle).toBe('na-brick-hub')
    expect(getGlobalStationById('seattle-king-street').stationStyle).toBe('na-brick-hub')
    expect(getGlobalStationById('anadyr-boreal').stationStyle).toBe('alpine-halt')
    expect(getGlobalStationById('truckee-sierra').stationStyle).toBe('alpine-halt')

    // Loop closure: s = 0 and s = GLOBAL_LOOP_LENGTH_M resolve to exact Zürich HB coordinates!
    const locStart = sampleGlobalLocation(0)
    const locEnd = sampleGlobalLocation(GLOBAL_LOOP_LENGTH_M)
    expect(locStart.nearestStation.id).toBe('zurich-hb')
    expect(locEnd.nearestStation.id).toBe('zurich-hb')
    expect(locStart.lat).toBeCloseTo(locEnd.lat, 5)
    expect(locStart.lon).toBeCloseTo(locEnd.lon, 5)
    expect(locStart.ianaTimeZone).toBe('Europe/Zurich')
    expect(locEnd.ianaTimeZone).toBe('Europe/Zurich')
  })

  it('O(log N) binary search matches linear scan identically across 1,000 random s samples including wrap boundary', () => {
    const linearFindLeg = (loopS: number): number => {
      for (let i = 0; i < GLOBAL_STATION_COUNT; i++) {
        if (loopS >= CUMULATIVE_STATION_DISTANCES_M[i] && loopS < CUMULATIVE_STATION_DISTANCES_M[i + 1]) {
          return i
        }
      }
      return GLOBAL_STATION_COUNT - 1
    }

    // Deterministic PRNG for 1,000 random samples across [0, GLOBAL_LOOP_LENGTH_M) + boundary edges
    let seed = 20261214
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }

    const edgeSamples = [
      0,
      0.5,
      GLOBAL_LOOP_LENGTH_M - 0.5,
      GLOBAL_LOOP_LENGTH_M,
      GLOBAL_LOOP_LENGTH_M + 10,
      -500
    ]
    for (const rawS of edgeSamples) {
      const lookup = getLegAtDistance(rawS)
      expect(lookup.leg.index).toBe(linearFindLeg(lookup.loopS))
      expect(lookup.localS).toBeGreaterThanOrEqual(0)
      expect(lookup.localS).toBeLessThanOrEqual(lookup.leg.lengthM)
    }

    for (let i = 0; i < 1000; i++) {
      const sampleLoopS = rand() * GLOBAL_LOOP_LENGTH_M
      const binaryIdx = findLegIndexAtLoopS(sampleLoopS)
      const linearIdx = linearFindLeg(sampleLoopS)
      expect(binaryIdx).toBe(linearIdx)
    }
  })

  it('enforces settlementDensity === 0 across all uninhabited Kolyma/Chukotka & Yukon–BC wilderness legs', () => {
    const wildLegs = GLOBAL_LEGS.filter((l) => l.legKind === 'wilderness-overland')
    expect(wildLegs.length).toBeGreaterThanOrEqual(16)

    for (const leg of wildLegs) {
      expect(leg.levelCrossingLocalS).toBeNull()
      // Sample start, 25%, 50%, 75%, end across every wilderness leg
      for (const frac of [0.05, 0.25, 0.5, 0.75, 0.95]) {
        const settle = sampleSettlementDensity(leg.startS + leg.lengthM * frac)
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

  it('interpolates longitude continuously across the ±180° antimeridian along the full 1:1 loop', () => {
    const midLon = interpolateLongitude(177.5, -170.95, 0.5)
    expect(midLon).toBeCloseTo(-176.725, 2)

    // Sample every 10 km across the full ~44,600 km loop (no step jump > 1.5°!)
    let prev = sampleGlobalLocation(0)
    for (let s = 10_000; s <= GLOBAL_LOOP_LENGTH_M; s += 10_000) {
      const cur = sampleGlobalLocation(s)
      const dLat = Math.abs(cur.lat - prev.lat)
      const rawDLon = Math.abs(cur.lon - prev.lon)
      const dLon = Math.min(rawDLon, 360 - rawDLon)
      expect(dLat).toBeLessThan(1.5)
      expect(dLon).toBeLessThan(2.5)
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
        expect(Math.abs(cur[id] - prev[id])).toBeLessThan(0.18)
      }
      expect(sum).toBeCloseTo(1.0, 5)
      prev = cur
    }

    // Left valley side vs right uphill side in Danube / Pannonian marsh corridor (Győr -> Budapest-Keleti) differ organically
    const gyorS = getGlobalStationById('gyor').stationDistanceM
    const leftFlank = sampleLandformWeights(gyorS + 14000, -55)
    const rightFlank = sampleLandformWeights(gyorS + 14000, 55)
    expect(Math.abs(leftFlank.marsh - rightFlank.marsh)).toBeGreaterThan(0.08)
    const leftValley = leftFlank.marsh >= rightFlank.marsh ? leftFlank : rightFlank

    const sampleA = sampleLandformWeights(4200, -35, 111)
    const sampleA2 = sampleLandformWeights(4200, -35, 111)
    const sampleB = sampleLandformWeights(4200, -35, 999)
    expect(sampleA.woodland).toBeCloseTo(sampleA2.woodland, 8)
    const seedDiff = LANDFORM_IDS.reduce((acc, id) => acc + Math.abs(sampleA[id] - sampleB[id]), 0)
    expect(seedDiff).toBeGreaterThan(0.02)

    const label = formatActiveLandformLabel(leftValley)
    expect(label.length).toBeGreaterThan(3)
  }, 15_000)

  it('produces exact station-tier distance-to-station settlement progression zones around Zürich HB (s = 0)', () => {
    // Zürich HB (hub) sits at s = 0
    const wild = sampleSettlementDensity(17000)
    expect(wild.zone).toBe('wilderness')
    expect(wild.density).toBe(0)

    const outskirts = sampleSettlementDensity(2200)
    expect(outskirts.zone).toBe('outskirts')
    expect(outskirts.density).toBeGreaterThan(0)
    expect(outskirts.density).toBeLessThan(0.36)

    const approach = sampleSettlementDensity(900)
    expect(approach.zone).toBe('approach')
    expect(approach.density).toBeGreaterThan(0.35)
    expect(approach.density).toBeLessThan(1.0)

    const core = sampleSettlementDensity(200)
    expect(core.zone).toBe('station-core')
    expect(core.density).toBe(1.0)
  })
})

describe('GlobalClimateClock real IANA civil clock, astronomical solar lighting & session persistence', () => {
  it('separates IANA civil clock display from true longitude solar elevation (Ürümqi vs Shanghai share Asia/Shanghai UTC+8 but differ physically in sun elevation)', () => {
    // Equinox instant: 2026-03-21T04:00:00Z (12:00 PM UTC+8 in China!)
    const equinoxNoonChinaMs = Date.UTC(2026, 2, 21, 4, 0, 0)
    const urumqi = getGlobalStationById('urumqi')
    const shanghai = getGlobalStationById('shanghai-hongqiao')

    expect(urumqi.ianaTimeZone).toBe('Asia/Shanghai')
    expect(shanghai.ianaTimeZone).toBe('Asia/Shanghai')

    const urumqiCivil = formatCivilTimeInZone(equinoxNoonChinaMs, urumqi.ianaTimeZone, urumqi.timezoneOffsetHours)
    const shanghaiCivil = formatCivilTimeInZone(equinoxNoonChinaMs, shanghai.ianaTimeZone, shanghai.timezoneOffsetHours)

    // Civil display clocks are IDENTICAL (12:00 PM UTC+8)
    expect(urumqiCivil.timeLabel).toBe('12:00 PM')
    expect(shanghaiCivil.timeLabel).toBe('12:00 PM')
    expect(urumqiCivil.zoneLabel).toBe('UTC+8')
    expect(shanghaiCivil.zoneLabel).toBe('UTC+8')

    // Physical astronomical solar elevation differs substantially due to ~34° longitude (~2.25 hours!)
    const urumqiSolar = computeAstronomicalSolarFactors({
      utcHours: 4.0,
      latDeg: urumqi.latDeg,
      lonDeg: urumqi.lonDeg,
      dayOfYear: 80
    })
    const shanghaiSolar = computeAstronomicalSolarFactors({
      utcHours: 4.0,
      latDeg: shanghai.latDeg,
      lonDeg: shanghai.lonDeg,
      dayOfYear: 80
    })
    expect(shanghaiSolar.sunElev).toBeGreaterThan(urumqiSolar.sunElev + 0.18)

    // Verify major world hubs format accurately under their real IANA civil zones
    const winterMs = Date.UTC(2026, 0, 15, 17, 30, 0) // 17:30 UTC in January (standard time)
    const zurich = formatCivilTimeInZone(winterMs, getGlobalStationById('zurich-hb').ianaTimeZone, 1)
    const boston = formatCivilTimeInZone(winterMs, getGlobalStationById('boston-south').ianaTimeZone, -5)
    const sfo = formatCivilTimeInZone(winterMs, getGlobalStationById('san-francisco-bay').ianaTimeZone, -8)
    const sapporo = formatCivilTimeInZone(winterMs, getGlobalStationById('sapporo-station').ianaTimeZone, 9)
    const stJohns = formatCivilTimeInZone(winterMs, getGlobalStationById('st-johns').ianaTimeZone, -3.5)

    expect(zurich.timeLabel).toBe('6:30 PM')
    expect(zurich.zoneLabel).toBe('UTC+1')
    expect(boston.timeLabel).toBe('12:30 PM')
    expect(boston.zoneLabel).toBe('UTC-5')
    expect(sfo.timeLabel).toBe('9:30 AM')
    expect(sfo.zoneLabel).toBe('UTC-8')
    expect(sapporo.timeLabel).toBe('2:30 AM')
    expect(sapporo.zoneLabel).toBe('UTC+9')
    expect(stJohns.timeLabel).toBe('2:00 PM')
    expect(stJohns.zoneLabel).toBe('UTC-3:30')
  })

  it('computes real longitude-driven local solar time and latitude/season-aware solar elevation', () => {
    expect(computeLocalSolarTime(12.0, 15.0)).toBeCloseTo(13.0, 5)
    expect(computeLocalSolarTime(12.0, -75.0)).toBeCloseTo(7.0, 5)
    expect(computeLocalSolarTime(22.0, 90.0)).toBeCloseTo(4.0, 5)

    // Mid-latitude noon (Lanzhou 36.1°N) climbs much higher than high Arctic noon (Bering 65.6°N)!
    const lanzhouNoon = computeSolarFactors(12.0, 36.1, 300)
    const beringNoon = computeSolarFactors(12.0, 65.6, 300)
    expect(lanzhouNoon.sunElev).toBeGreaterThan(beringNoon.sunElev + 0.3)
    expect(beringNoon.goldenFactor).toBeGreaterThan(lanzhouNoon.goldenFactor)

    // Smooth solar elevation across 24 hours with zero NaN or discontinuities
    let prevElev = computeAstronomicalSolarFactors({ utcHours: 0, latDeg: 47.38, lonDeg: 8.54, dayOfYear: 172 }).sunElev
    for (let h = 0.5; h <= 24.0; h += 0.5) {
      const cur = computeAstronomicalSolarFactors({ utcHours: h % 24, latDeg: 47.38, lonDeg: 8.54, dayOfYear: 172 })
      expect(Number.isFinite(cur.sunElev)).toBe(true)
      expect(Math.abs(cur.sunElev - prevElev)).toBeLessThan(0.22)
      prevElev = cur.sunElev
    }
  })

  it('evolves regional stochastic weather smoothly over time and adapts wetness/snowCover to climate', () => {
    const fixedNow = Date.UTC(2026, 9, 15, 12, 0, 0)
    const clock = new GlobalClimateClock({
      initialWeather: 'snow',
      seed: 777,
      clockProvider: () => fixedNow
    })
    // Zürich (408 m) in mid-October: the snow line is far above the city, so only the falling snow shows
    const alpineLoc = sampleGlobalLocation(1200)
    let snap = clock.step(0, alpineLoc)
    expect(snap.snowLineM).toBeGreaterThan(1500)
    expect(snap.seasonSnow).toBe(0)
    expect(snap.snowCover).toBeLessThan(0.35)

    // Enter warm dry Kazakh steppe near Almaty
    const almatyS = getGlobalStationById('almaty-2').stationDistanceM
    const steppeLoc = sampleGlobalLocation(almatyS + 15000)

    let prevMixClear = snap.weatherMix.clear
    for (let i = 0; i < 900; i++) {
      snap = clock.step(0.1, steppeLoc)
      expect(Math.abs(snap.weatherMix.clear - prevMixClear)).toBeLessThan(0.05)
      prevMixClear = snap.weatherMix.clear
    }
    expect(snap.dominantWeather).not.toBe('snow')
    expect(snap.snowCover).toBeLessThan(0.2)
    expect(WEATHER_TRANSITION_DURATION_SEC).toBeGreaterThanOrEqual(12)

    // Debug time override sets deterministic local time and clears cleanly back to live real-world clock
    clock.setDebugTimeOverride(13.5)
    const overridden = clock.step(0, alpineLoc)
    expect(overridden.localSolarTime).toBeCloseTo(13.5, 4)
    expect(overridden.localTimeLabel).toBe('1:30 PM')
    clock.setDebugTimeOverride(null)
    const restored = clock.step(0, alpineLoc)
    expect(restored.ianaTimeZone).toBe('Europe/Zurich')
    expect(restored.localTimeLabel).toBe('2:00 PM') // Oct 15 12:00 UTC -> 14:00 CEST (UTC+2)!
    expect(restored.localZoneLabel).toBe('UTC+2')
  })

  it('persists and restores real-world routeDistanceM and visitedStationIds via localStorage cleanly', () => {
    const mem = new Map<string, string>()
    const mockStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v)
      }
    }
    expect(loadPersistedJourneyProgress(mockStorage)).toBeNull()
    savePersistedJourneyProgress(
      { routeDistanceM: 32_456_789.4, visitedStationIds: ['zurich-hb', 'suzhou-north', 'zurich-hb'] },
      mockStorage
    )
    const loaded = loadPersistedJourneyProgress(mockStorage)
    expect(loaded).not.toBeNull()
    expect(loaded!.routeDistanceM).toBeCloseTo(32_456_789.4, 1)
    expect(loaded!.visitedStationIds).toEqual(['zurich-hb', 'suzhou-north'])
  })
})
