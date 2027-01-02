import { describe, expect, it } from 'vitest'
import {
  GLOBAL_ANCHOR_HUBS,
  GLOBAL_AVERAGE_CRUISE_KMH,
  GLOBAL_LEGS,
  GLOBAL_LOOP_LENGTH_M,
  GLOBAL_REAL_CIRCUIT_KM,
  GLOBAL_STATION_COUNT,
  GLOBAL_STATIONS,
  SCENERY_LOOP_M,
  buildLegSegmentsFromSpec,
  getGlobalStationById,
  getStationPlatformSide,
  interpolateLongitude,
  sampleGlobalLocation
} from '../../world/GlobalRailNetwork'
import { computeTunnelFactor, computeTunnelStyle, computeViaductFactor } from '../../world/WorldSpline'
import { mainBridge } from '../../world/regions/LegStructures'
import {
  computeLocalSolarTime,
  formatCivilTimeInZone
} from '../../atmosphere/GlobalClimateClock'
import {
  computeAstronomicalSolarFactors,
  computeSolarFactors
} from '../../atmosphere/atmosphereOptics'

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
    expect(GLOBAL_STATION_COUNT).toBeLessThanOrEqual(225)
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

    // The general length rule gives a median populated overland leg of 30–60 min at 180 km/h (80–180 km). Measured legs have their real length.
    const overlandLegs = GLOBAL_LEGS.filter((l) => l.legKind === 'real-osm')
    const sortedKm = overlandLegs.map((l) => l.sceneryM / 1000).sort((a, b) => a - b)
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
    const stJohns = formatCivilTimeInZone(winterMs, 'America/St_Johns', -3.5)
    const saintGeorges = formatCivilTimeInZone(winterMs, getGlobalStationById('saint-georges-qc').ianaTimeZone, -5)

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
    expect(saintGeorges.timeLabel).toBe('12:30 PM')
    expect(saintGeorges.zoneLabel).toBe('UTC-5')
  })

  it('builds backward-compatible ordered leg segments[] and preserves Nuuk scenery anchor and parity', () => {
    // Re-pinning moncton -> nuuk-greenland keeps SCENERY_LOOP_M and downstream sceneryStartS byte-identical
    expect(SCENERY_LOOP_M).toBe(44_770_521)
    const nuukLeg = GLOBAL_LEGS.find((l) => l.fromStationId === 'nuuk-greenland')!
    expect(nuukLeg.sceneryStartS).toBe(39_859_424)

    // Platform side parity preserved across Brunswick, the 3 Track B stops, and Nuuk..Basel SBB
    expect(getStationPlatformSide(getGlobalStationById('brunswick').stationNumber)).toBe(-1)
    expect(getStationPlatformSide(getGlobalStationById('waterville-me').stationNumber)).toBe(1)
    expect(getStationPlatformSide(getGlobalStationById('jackman-me').stationNumber)).toBe(-1)
    expect(getStationPlatformSide(getGlobalStationById('saint-georges-qc').stationNumber)).toBe(1)
    expect(getStationPlatformSide(getGlobalStationById('nuuk-greenland').stationNumber)).toBe(1)
    expect(getStationPlatformSide(getGlobalStationById('inverness').stationNumber)).toBe(-1)
    expect(getStationPlatformSide(getGlobalStationById('basel-sbb').stationNumber)).toBe(-1)

    // Every non-empty segments[] partitions [0, leg.lengthM] contiguously in order and keeps non-rail clear of station yards
    for (const leg of GLOBAL_LEGS) {
      if (leg.segments.length === 0) continue
      expect(leg.segments[0].startM).toBe(0)
      expect(leg.segments[leg.segments.length - 1].endM).toBe(leg.lengthM)
      const safePad = Math.min(5200, Math.round(leg.lengthM * 0.14))
      for (let i = 0; i < leg.segments.length; i++) {
        const seg = leg.segments[i]
        expect(seg.endM).toBeGreaterThan(seg.startM)
        if (i > 0) expect(seg.startM).toBe(leg.segments[i - 1].endM)
        if (seg.kind !== 'rail') {
          expect(seg.startM).toBeGreaterThanOrEqual(safePad)
          // The Saguenay portal has a design chainage within the usual
          // synthetic buffer, 24 m before the island begins.
          if (leg.toStationId === 'tadoussac' && seg.kind === 'subsea') {
            expect(seg.endM).toBe(leg.lengthM - 164)
            expect(seg.endM - seg.startM).toBe(10_000)
          } else expect(seg.endM).toBeLessThanOrEqual(leg.lengthM - safePad)
        }
      }
    }

    // Track B multi-segment legs: measured legs clear synthetic segments and use surveyed tunnels/bridges,
    // while closed Track B legs (jackman-me -> saint-georges-qc) and buildLegSegmentsFromSpec preserve ordered segments[].
    const jackmanLeg = GLOBAL_LEGS.find((l) => l.toStationId === 'jackman-me')!
    expect(jackmanLeg.segments).toEqual([])
    const jackmanSegs = buildLegSegmentsFromSpec(151_000, [
      { kind: 'rail', share: 0.65, elevationHintM: 210 },
      { kind: 'tunnel', share: 0.25, elevationHintM: 365 },
      { kind: 'viaduct', share: 0.1, elevationHintM: 280 }
    ])
    const tunnelSeg = jackmanSegs.find((seg) => seg.kind === 'tunnel')!
    const viaductSeg = jackmanSegs.find((seg) => seg.kind === 'viaduct')!
    expect(tunnelSeg).toBeDefined()
    expect(viaductSeg).toBeDefined()
    expect(viaductSeg.gorgeCarve).toBe(false)

    // Measured Track B leg jackman-me -> saint-georges-qc clears synthetic segments (using surveyed tunnel/bridges),
    // while buildLegSegmentsFromSpec preserves ordered segments[] (tunnel + rail).
    const saintGeorgesLeg = GLOBAL_LEGS.find((l) => l.toStationId === 'saint-georges-qc')!
    expect(saintGeorgesLeg.segments).toEqual([])
    expect(saintGeorgesLeg.tunnelStyle).toBeNull()
    const sgSegs = buildLegSegmentsFromSpec(saintGeorgesLeg.lengthM, [
      { kind: 'tunnel', share: 0.2, elevationHintM: 340 },
      { kind: 'rail', share: 0.8, elevationHintM: 220 }
    ])
    const sgTunnelSeg = sgSegs.find((seg) => seg.kind === 'tunnel')!
    expect(sgTunnelSeg).toBeDefined()

    // Closed non-surveyed mountain tunnel leg retains computeTunnelFactor & computeTunnelStyle
    const mountainTunnelLeg = GLOBAL_LEGS.find((l) => l.tunnelRangeInLeg !== null && l.tunnelStyle === 'mountain')!
    expect(mountainTunnelLeg).toBeDefined()
    const mtMidS = mountainTunnelLeg.startS + (mountainTunnelLeg.tunnelRangeInLeg![0] + mountainTunnelLeg.tunnelRangeInLeg![1]) * 0.5
    expect(computeTunnelFactor(mtMidS)).toBeGreaterThan(0.9)
    expect(computeTunnelStyle(mtMidS)).toBe('mountain')

    // Closed non-surveyed viaduct/bridge segment retains computeViaductFactor & mainBridge
    const highlands = GLOBAL_LEGS.find((l) => l.fromStationId === 'inverness')!
    expect(computeViaductFactor(highlands.startS + (highlands.viaductRangeInLeg[0] + highlands.viaductRangeInLeg[1]) * 0.5)).toBeGreaterThan(0.9)
    expect(mainBridge(highlands)).toEqual(highlands.viaductRangeInLeg)

    // Bridge segment sets gorgeCarve: true by default (measured legs clear synthetic segments and use surveyed bridges)
    const watervilleLeg = GLOBAL_LEGS.find((l) => l.toStationId === 'waterville-me')!
    expect(watervilleLeg.segments).toEqual([])
    const bridgeSegs = buildLegSegmentsFromSpec(84_874, [
      { kind: 'rail', share: 0.92 },
      { kind: 'bridge', share: 0.08 }
    ])
    expect(bridgeSegs.find((seg) => seg.kind === 'bridge')?.gorgeCarve).toBe(true)

    // Subsea bore spec honors exact subseaBoreKm * 1000 and bathymetryDepthM
    const subseaSegs = buildLegSegmentsFromSpec(71_000, [
      { kind: 'bridge', share: 0.1, elevationHintM: 18 },
      { kind: 'subsea', share: 0.2, subseaBoreKm: 10, bathymetryDepthM: -240 },
      { kind: 'rail', share: 0.7, elevationHintM: 22 }
    ])
    const subsea = subseaSegs.find((seg) => seg.kind === 'subsea')!
    expect(subsea.endM - subsea.startM).toBe(10_000)
    expect(subsea.bathymetryDepthM).toBe(-240)
    expect(subsea.gorgeCarve).toBe(false)
    expect(subseaSegs[0].startM).toBe(0)
    expect(subseaSegs[subseaSegs.length - 1].endM).toBe(71_000)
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
})
