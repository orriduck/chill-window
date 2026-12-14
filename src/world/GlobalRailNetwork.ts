import type { WeatherPreset } from '../store/trainStore'
import type { TreeSpeciesId } from './FoliageLibrary'

export const GLOBAL_STATION_SPACING_M = 72000
export const GLOBAL_STATION_COUNT = 12
export const GLOBAL_LOOP_LENGTH_M = GLOBAL_STATION_SPACING_M * GLOBAL_STATION_COUNT // 864,000 m (864 km)
export const CORRIDOR_TRANSITION_M = 3600
export const STATION_CORRIDOR_HOLD_M = 480

/** Authentic European main-line double-track spacing (`双线轨`, 4.20 m track centers). */
export const DOUBLE_TRACK_SPACING_M = 4.2
/** Midpoint lateral offset (+flatRight) of the open double-track mainline between Track 1 (0) and Track 2 (+4.20 m). */
export const DOUBLE_TRACK_CENTER_LAT_M = DOUBLE_TRACK_SPACING_M * 0.5
/** Lateral offset (+flatRight) of Track 2 when fanning around an even-station 5.4 m island platform (`1.68 + 5.4 + 1.68 = 8.76 m`). */
export const ISLAND_PLATFORM_TRACK2_LAT_M = 8.76

export type StationTier = 'halt' | 'regional' | 'hub'

/**
 * Deterministic alternating station platform side across the 12-station global loop:
 * - `+1` (+X left side, matching Car 02 Lounge default Window Armchair on Station 1 Zurich boot!)
 * - `-1` (-X right side, matching Car 02 Fireside Seat & Car 04 Sleeper Berths, and landward on coastal piers!)
 */
export function getStationPlatformSide(stationIndex1Based: number): 1 | -1 {
  const safe = Math.max(1, Math.floor(stationIndex1Based))
  return safe % 2 === 1 ? 1 : -1
}

export function getStationPlatformSideAtS(s: number): 1 | -1 {
  const nearestIdx = Math.max(1, Math.round(Math.max(0, s) / GLOBAL_STATION_SPACING_M))
  return getStationPlatformSide(nearestIdx)
}

export type SettlementScale = 'village' | 'town' | 'city' | 'arctic-hub'
export type StationStyle =
  | 'nordic-timber'
  | 'european-grand'
  | 'metropolitan-artdeco'
  | 'arctic-modern'
  | 'east-asian-modern'

export type LandformId =
  | 'woodland'
  | 'mountain'
  | 'marsh'
  | 'riverForest'
  | 'steppe'
  | 'coast'

export type LandformWeights = Record<LandformId, number>

export type BridgeVariant = 'stone-viaduct' | 'steel-truss' | 'cable-stayed'

export interface CorridorClimateSpec {
  baseTempC: number
  snowTendency: number
  wetTendency: number
  autumnWeight: number
  frozenWater: number
  auroraFactor: number
  weatherWeights: Record<WeatherPreset, number>
}

export interface GlobalStationSpec {
  id: string
  index: number // 0..11
  stationNumber: number // 1..12
  name: string
  regionName: string
  corridorSubtitle: string
  continentBand: string
  latDeg: number
  lonDeg: number
  timezoneOffsetHours: number
  elevationDisplayM: number
  stationTier: StationTier
  settlementScale: SettlementScale
  stationStyle: StationStyle
  houseColorHex: string
  hasPier: boolean
  specialLinkLabel: string | null
  isMegaBridgeLeg: boolean
  baseTrackElevationM: number
  hillAmplitudeM: number
  bridgeVariant: BridgeVariant
  viaductRangeInLeg: [number, number]
  tunnelRangeInLeg: [number, number] | null
  snowShedRangeInLeg: [number, number] | null
  levelCrossingLocalS: number | null
  landformAffinity: LandformWeights
  treeSpecies: readonly [TreeSpeciesId, number][]
  treeDensity: number
  climate: CorridorClimateSpec
}

export const GLOBAL_STATIONS: readonly GlobalStationSpec[] = [
  {
    id: 'zurich-alpen',
    index: 0,
    stationNumber: 1,
    name: 'Zurich Alpenbahnhof',
    regionName: 'Swiss Alps Corridor',
    corridorSubtitle: 'Alpine Passes · Spruce Woodland',
    continentBand: 'Europe',
    latDeg: 46.8,
    lonDeg: 9.5,
    timezoneOffsetHours: 1,
    elevationDisplayM: 1140,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'european-grand',
    houseColorHex: '#843428',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 21.5,
    hillAmplitudeM: 76.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInLeg: [23040, 23680],
    tunnelRangeInLeg: [39900, 40580],
    snowShedRangeInLeg: [43600, 43920],
    levelCrossingLocalS: null,
    landformAffinity: {
      woodland: 0.34,
      mountain: 0.44,
      marsh: 0.03,
      riverForest: 0.14,
      steppe: 0.05,
      coast: 0.0
    },
    treeSpecies: [
      ['nordic-spruce', 0.76],
      ['tundra-pine', 0.14],
      ['silver-birch', 0.10]
    ],
    treeDensity: 1.04,
    climate: {
      baseTempC: -2.5,
      snowTendency: 0.88,
      wetTendency: 0.32,
      autumnWeight: 0.04,
      frozenWater: 0.0,
      auroraFactor: 0.22,
      weatherWeights: { clear: 0.34, mist: 0.16, rain: 0.06, snow: 0.44 }
    }
  },
  {
    id: 'bergen-fjord',
    index: 1,
    stationNumber: 2,
    name: 'Bergen Fjordterminal',
    regionName: 'Norwegian Fjord Coast',
    corridorSubtitle: 'Granite Cliffs · Sea Fjords',
    continentBand: 'Nordic',
    latDeg: 60.4,
    lonDeg: 5.3,
    timezoneOffsetHours: 1,
    elevationDisplayM: 8,
    stationTier: 'regional',
    settlementScale: 'town',
    stationStyle: 'european-grand',
    houseColorHex: '#334d5e',
    hasPier: true,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 9.8,
    hillAmplitudeM: 64.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInLeg: [19740, 20460],
    tunnelRangeInLeg: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: null,
    landformAffinity: {
      woodland: 0.22,
      mountain: 0.24,
      marsh: 0.05,
      riverForest: 0.07,
      steppe: 0.02,
      coast: 0.40
    },
    treeSpecies: [
      ['scots-pine', 0.54],
      ['nordic-spruce', 0.32],
      ['silver-birch', 0.14]
    ],
    treeDensity: 0.94,
    climate: {
      baseTempC: 3.5,
      snowTendency: 0.22,
      wetTendency: 0.72,
      autumnWeight: 0.08,
      frozenWater: 0.0,
      auroraFactor: 0.62,
      weatherWeights: { clear: 0.22, mist: 0.34, rain: 0.32, snow: 0.12 }
    }
  },
  {
    id: 'edinburgh-waverley',
    index: 2,
    stationNumber: 3,
    name: 'Edinburgh Waverley North',
    regionName: 'Scottish Highlands & Peat Marshes',
    corridorSubtitle: 'Misty Peat Bog · Highland Viaducts',
    continentBand: 'North Atlantic',
    latDeg: 55.9,
    lonDeg: -3.2,
    timezoneOffsetHours: 0,
    elevationDisplayM: 64,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'european-grand',
    houseColorHex: '#4f5a63',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 10.6,
    hillAmplitudeM: 52.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInLeg: [27560, 28160],
    tunnelRangeInLeg: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: 69720,
    landformAffinity: {
      woodland: 0.16,
      mountain: 0.18,
      marsh: 0.42,
      riverForest: 0.12,
      steppe: 0.08,
      coast: 0.04
    },
    treeSpecies: [
      ['scots-pine', 0.44],
      ['silver-birch', 0.38],
      ['nordic-spruce', 0.18]
    ],
    treeDensity: 0.86,
    climate: {
      baseTempC: 6.0,
      snowTendency: 0.06,
      wetTendency: 0.82,
      autumnWeight: 0.24,
      frozenWater: 0.0,
      auroraFactor: 0.45,
      weatherWeights: { clear: 0.16, mist: 0.44, rain: 0.36, snow: 0.04 }
    }
  },
  {
    id: 'new-york-hudson',
    index: 3,
    stationNumber: 4,
    name: 'New York Hudson Central',
    regionName: 'Hudson Valley & Atlantic Portal',
    corridorSubtitle: 'Subsea Portal · Riparian Autumn Maples',
    continentBand: 'North America',
    latDeg: 40.7,
    lonDeg: -74.0,
    timezoneOffsetHours: -5,
    elevationDisplayM: 18,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'metropolitan-artdeco',
    houseColorHex: '#7e4a38',
    hasPier: false,
    specialLinkLabel: 'North Atlantic Tunnel',
    isMegaBridgeLeg: false,
    baseTrackElevationM: 11.4,
    hillAmplitudeM: 48.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [30440, 31100],
    tunnelRangeInLeg: [16040, 16740], // North Atlantic Subsea Tunnel emergence
    snowShedRangeInLeg: null,
    levelCrossingLocalS: 69640,
    landformAffinity: {
      woodland: 0.26,
      mountain: 0.08,
      marsh: 0.14,
      riverForest: 0.40,
      steppe: 0.04,
      coast: 0.08
    },
    treeSpecies: [
      ['autumn-maple', 0.56],
      ['silver-birch', 0.22],
      ['scots-pine', 0.22]
    ],
    treeDensity: 1.06,
    climate: {
      baseTempC: 11.5,
      snowTendency: 0.0,
      wetTendency: 0.46,
      autumnWeight: 0.94,
      frozenWater: 0.0,
      auroraFactor: 0.04,
      weatherWeights: { clear: 0.44, mist: 0.24, rain: 0.32, snow: 0.0 }
    }
  },
  {
    id: 'banff-rockies',
    index: 4,
    stationNumber: 5,
    name: 'Banff Rockies Summit',
    regionName: 'Canadian Rockies Divide',
    corridorSubtitle: 'Glacial Rivers · Steel Truss Gorges',
    continentBand: 'North America',
    latDeg: 51.2,
    lonDeg: -115.6,
    timezoneOffsetHours: -7,
    elevationDisplayM: 1383,
    stationTier: 'halt',
    settlementScale: 'village',
    stationStyle: 'nordic-timber',
    houseColorHex: '#6c4230',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 20.0,
    hillAmplitudeM: 82.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [24280, 24920],
    tunnelRangeInLeg: [44440, 45120],
    snowShedRangeInLeg: [47720, 48040],
    levelCrossingLocalS: null,
    landformAffinity: {
      woodland: 0.28,
      mountain: 0.42,
      marsh: 0.02,
      riverForest: 0.24,
      steppe: 0.04,
      coast: 0.0
    },
    treeSpecies: [
      ['nordic-spruce', 0.62],
      ['scots-pine', 0.24],
      ['silver-birch', 0.14]
    ],
    treeDensity: 1.02,
    climate: {
      baseTempC: -4.0,
      snowTendency: 0.84,
      wetTendency: 0.28,
      autumnWeight: 0.14,
      frozenWater: 0.18,
      auroraFactor: 0.42,
      weatherWeights: { clear: 0.42, mist: 0.14, rain: 0.04, snow: 0.40 }
    }
  },
  {
    id: 'bering-skybridge',
    index: 5,
    stationNumber: 6,
    name: 'Bering Strait Terminal',
    regionName: 'Bering Strait Arctic Span',
    corridorSubtitle: 'Cable-Stayed Crossing · Sea-Ice Aurora',
    continentBand: 'Arctic Circle',
    latDeg: 65.7,
    lonDeg: -168.5,
    timezoneOffsetHours: -11,
    elevationDisplayM: 48,
    stationTier: 'regional',
    settlementScale: 'arctic-hub',
    stationStyle: 'arctic-modern',
    houseColorHex: '#2b3e50',
    hasPier: false,
    specialLinkLabel: 'Bering Strait Bridge',
    isMegaBridgeLeg: true,
    baseTrackElevationM: 15.8,
    hillAmplitudeM: 46.0,
    bridgeVariant: 'cable-stayed',
    viaductRangeInLeg: [50600, 52400],
    tunnelRangeInLeg: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: null,
    landformAffinity: {
      woodland: 0.06,
      mountain: 0.16,
      marsh: 0.04,
      riverForest: 0.02,
      steppe: 0.20,
      coast: 0.52
    },
    treeSpecies: [
      ['tundra-pine', 0.64],
      ['silver-birch', 0.36]
    ],
    treeDensity: 0.52,
    climate: {
      baseTempC: -14.0,
      snowTendency: 0.96,
      wetTendency: 0.18,
      autumnWeight: 0.0,
      frozenWater: 0.96,
      auroraFactor: 1.0,
      weatherWeights: { clear: 0.46, mist: 0.12, rain: 0.0, snow: 0.42 }
    }
  },
  {
    id: 'kamchatka-boreal',
    index: 6,
    stationNumber: 7,
    name: 'Kamchatka Boreal Halt',
    regionName: 'Siberian Taiga & Boreal Bogs',
    corridorSubtitle: 'Boreal Marsh · Silver Birch Taiga',
    continentBand: 'Far East',
    latDeg: 56.0,
    lonDeg: 158.0,
    timezoneOffsetHours: 11,
    elevationDisplayM: 210,
    stationTier: 'halt',
    settlementScale: 'village',
    stationStyle: 'nordic-timber',
    houseColorHex: '#5e4532',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 10.8,
    hillAmplitudeM: 56.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInLeg: [27160, 27720],
    tunnelRangeInLeg: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: 69820,
    landformAffinity: {
      woodland: 0.34,
      mountain: 0.16,
      marsh: 0.34,
      riverForest: 0.12,
      steppe: 0.04,
      coast: 0.0
    },
    treeSpecies: [
      ['silver-birch', 0.46],
      ['tundra-pine', 0.32],
      ['nordic-spruce', 0.22]
    ],
    treeDensity: 0.92,
    climate: {
      baseTempC: -5.5,
      snowTendency: 0.72,
      wetTendency: 0.44,
      autumnWeight: 0.18,
      frozenWater: 0.35,
      auroraFactor: 0.68,
      weatherWeights: { clear: 0.28, mist: 0.28, rain: 0.06, snow: 0.38 }
    }
  },
  {
    id: 'sapporo-kita',
    index: 7,
    stationNumber: 8,
    name: 'Sapporo Kita-Terminal',
    regionName: 'Hokkaido Cedar Hills & Causeway',
    corridorSubtitle: 'Sakhalin Sea-Wall · Lantern Crossings',
    continentBand: 'East Asia',
    latDeg: 43.1,
    lonDeg: 141.3,
    timezoneOffsetHours: 9,
    elevationDisplayM: 28,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'east-asian-modern',
    houseColorHex: '#7d3a30',
    hasPier: true,
    specialLinkLabel: 'Sakhalin Causeway',
    isMegaBridgeLeg: false,
    baseTrackElevationM: 12.0,
    hillAmplitudeM: 64.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInLeg: [18920, 19640],
    tunnelRangeInLeg: [37440, 38080],
    snowShedRangeInLeg: [40720, 41020],
    levelCrossingLocalS: 69940,
    landformAffinity: {
      woodland: 0.30,
      mountain: 0.24,
      marsh: 0.06,
      riverForest: 0.14,
      steppe: 0.02,
      coast: 0.24
    },
    treeSpecies: [
      ['nordic-spruce', 0.48],
      ['autumn-maple', 0.32],
      ['silver-birch', 0.20]
    ],
    treeDensity: 0.98,
    climate: {
      baseTempC: -1.5,
      snowTendency: 0.66,
      wetTendency: 0.40,
      autumnWeight: 0.30,
      frozenWater: 0.08,
      auroraFactor: 0.14,
      weatherWeights: { clear: 0.34, mist: 0.18, rain: 0.10, snow: 0.38 }
    }
  },
  {
    id: 'lanzhou-silkroad',
    index: 8,
    stationNumber: 9,
    name: 'Lanzhou Silk-Road Hub',
    regionName: 'Yellow River & Ochre Canyons',
    corridorSubtitle: 'Highland Steppe · Riparian Oases',
    continentBand: 'East Asia',
    latDeg: 36.1,
    lonDeg: 103.8,
    timezoneOffsetHours: 8,
    elevationDisplayM: 1518,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'east-asian-modern',
    houseColorHex: '#9d683b',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 15.6,
    hillAmplitudeM: 62.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [25920, 26520],
    tunnelRangeInLeg: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: null,
    landformAffinity: {
      woodland: 0.10,
      mountain: 0.22,
      marsh: 0.04,
      riverForest: 0.30,
      steppe: 0.34,
      coast: 0.0
    },
    treeSpecies: [
      ['silver-birch', 0.44],
      ['scots-pine', 0.34],
      ['autumn-maple', 0.22]
    ],
    treeDensity: 0.66,
    climate: {
      baseTempC: 13.5,
      snowTendency: 0.02,
      wetTendency: 0.16,
      autumnWeight: 0.58,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.72, mist: 0.16, rain: 0.10, snow: 0.02 }
    }
  },
  {
    id: 'samarkand-steppe',
    index: 9,
    stationNumber: 10,
    name: 'Samarkand Steppe Crossing',
    regionName: 'Trans-Caspian Golden Steppe',
    corridorSubtitle: 'Open Steppe · Distant Snow Peaks',
    continentBand: 'Central Asia',
    latDeg: 39.7,
    lonDeg: 67.0,
    timezoneOffsetHours: 5,
    elevationDisplayM: 705,
    stationTier: 'regional',
    settlementScale: 'town',
    stationStyle: 'european-grand',
    houseColorHex: '#b37a3c',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 14.0,
    hillAmplitudeM: 44.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInLeg: [29200, 29760],
    tunnelRangeInLeg: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: 69780,
    landformAffinity: {
      woodland: 0.08,
      mountain: 0.18,
      marsh: 0.02,
      riverForest: 0.12,
      steppe: 0.60,
      coast: 0.0
    },
    treeSpecies: [
      ['scots-pine', 0.44],
      ['silver-birch', 0.36],
      ['autumn-maple', 0.20]
    ],
    treeDensity: 0.46,
    climate: {
      baseTempC: 16.0,
      snowTendency: 0.0,
      wetTendency: 0.12,
      autumnWeight: 0.46,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.78, mist: 0.14, rain: 0.08, snow: 0.0 }
    }
  },
  {
    id: 'istanbul-bosphorus',
    index: 10,
    stationNumber: 11,
    name: 'Istanbul Bosphorus Arch',
    regionName: 'Bosphorus Maritime Strait',
    corridorSubtitle: 'Coastal Cypress · Maritime Arch Bridge',
    continentBand: 'Eurasia',
    latDeg: 41.0,
    lonDeg: 29.0,
    timezoneOffsetHours: 3,
    elevationDisplayM: 32,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'european-grand',
    houseColorHex: '#94483a',
    hasPier: true,
    specialLinkLabel: 'Bosphorus Bridge',
    isMegaBridgeLeg: true,
    baseTrackElevationM: 12.8,
    hillAmplitudeM: 50.0,
    bridgeVariant: 'cable-stayed',
    viaductRangeInLeg: [27160, 28660],
    tunnelRangeInLeg: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: null,
    landformAffinity: {
      woodland: 0.24,
      mountain: 0.14,
      marsh: 0.04,
      riverForest: 0.10,
      steppe: 0.10,
      coast: 0.38
    },
    treeSpecies: [
      ['scots-pine', 0.56],
      ['autumn-maple', 0.26],
      ['nordic-spruce', 0.18]
    ],
    treeDensity: 0.84,
    climate: {
      baseTempC: 14.5,
      snowTendency: 0.0,
      wetTendency: 0.38,
      autumnWeight: 0.36,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.54, mist: 0.22, rain: 0.24, snow: 0.0 }
    }
  },
  {
    id: 'vienna-danube',
    index: 11,
    stationNumber: 12,
    name: 'Vienna Danube West',
    regionName: 'Danube Floodplains & Reed Marshes',
    corridorSubtitle: 'River-Forest · Wetland Reed Marshes',
    continentBand: 'Central Europe',
    latDeg: 48.2,
    lonDeg: 16.4,
    timezoneOffsetHours: 1,
    elevationDisplayM: 171,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'european-grand',
    houseColorHex: '#8d5b3e',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 10.4,
    hillAmplitudeM: 46.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [24280, 24880],
    tunnelRangeInLeg: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: 69880,
    landformAffinity: {
      woodland: 0.20,
      mountain: 0.08,
      marsh: 0.30,
      riverForest: 0.34,
      steppe: 0.08,
      coast: 0.0
    },
    treeSpecies: [
      ['silver-birch', 0.36],
      ['autumn-maple', 0.34],
      ['scots-pine', 0.30]
    ],
    treeDensity: 0.98,
    climate: {
      baseTempC: 8.5,
      snowTendency: 0.16,
      wetTendency: 0.56,
      autumnWeight: 0.52,
      frozenWater: 0.0,
      auroraFactor: 0.10,
      weatherWeights: { clear: 0.34, mist: 0.34, rain: 0.26, snow: 0.06 }
    }
  }
] as const

export interface GlobalLocationSample {
  s: number
  loopS: number
  lat: number
  lon: number
  timezoneOffsetHours: number
  currentLeg: number // 0..11
  legProgress: number // 0..1
  localS: number // 0..3000
  prevStation: GlobalStationSpec
  nextStation: GlobalStationSpec
  nearestStation: GlobalStationSpec
  distToNearestStation: number
  corridorStation: GlobalStationSpec
  blendStation: GlobalStationSpec
  corridorBlend: number
  corridorClimate: CorridorClimateSpec
  isMegaBridge: boolean
  isTunnelZone: boolean
  stationTier: StationTier
  settlementScale: SettlementScale
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/**
 * Antimeridian-safe shortest-arc longitude interpolation across [-180, +180].
 * Properly bridges Bering (-168.5°) -> Kamchatka (+158.0°) without jumping 326° eastward!
 */
export function interpolateLongitude(lonA: number, lonB: number, t: number): number {
  const delta = ((((lonB - lonA) % 360) + 540) % 360) - 180
  let out = lonA + delta * t
  out = ((((out + 180) % 360) + 360) % 360) - 180
  return out
}

function blendClimate(a: CorridorClimateSpec, b: CorridorClimateSpec, t: number): CorridorClimateSpec {
  return {
    baseTempC: lerp(a.baseTempC, b.baseTempC, t),
    snowTendency: lerp(a.snowTendency, b.snowTendency, t),
    wetTendency: lerp(a.wetTendency, b.wetTendency, t),
    autumnWeight: lerp(a.autumnWeight, b.autumnWeight, t),
    frozenWater: lerp(a.frozenWater, b.frozenWater, t),
    auroraFactor: lerp(a.auroraFactor, b.auroraFactor, t),
    weatherWeights: {
      clear: lerp(a.weatherWeights.clear, b.weatherWeights.clear, t),
      mist: lerp(a.weatherWeights.mist, b.weatherWeights.mist, t),
      rain: lerp(a.weatherWeights.rain, b.weatherWeights.rain, t),
      snow: lerp(a.weatherWeights.snow, b.weatherWeights.snow, t)
    }
  }
}

export function getStationSpecByIndex(stationIndex1Based: number): GlobalStationSpec {
  const safe = Math.max(1, Math.floor(stationIndex1Based))
  return GLOBAL_STATIONS[(safe - 1) % GLOBAL_STATION_COUNT]
}

export function getGlobalStationById(id: string): GlobalStationSpec {
  return GLOBAL_STATIONS.find((st) => st.id === id) ?? GLOBAL_STATIONS[0]
}

/**
 * Sample continuous real-Earth coordinates, solar timezone offset, active corridor climate,
 * mega-bridge / tunnel flags, and distance-to-station metadata at any world arc-length `s`.
 */
export function sampleGlobalLocation(s: number): GlobalLocationSample {
  const safeS = Math.max(0, s)
  const loopS = ((safeS % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M
  const currentLeg = Math.floor(loopS / GLOBAL_STATION_SPACING_M) % GLOBAL_STATION_COUNT
  const localS = loopS - currentLeg * GLOBAL_STATION_SPACING_M
  const legProgress = localS / GLOBAL_STATION_SPACING_M

  // Leg `currentLeg` departs from station (currentLeg - 1) and arrives at station `currentLeg`.
  // At s = 0 -> Vienna (index 11); at s = 3000 -> Zurich (index 0); at s = 36000 -> Vienna (index 11).
  const prevStation = GLOBAL_STATIONS[(currentLeg + GLOBAL_STATION_COUNT - 1) % GLOBAL_STATION_COUNT]
  const nextStation = GLOBAL_STATIONS[currentLeg]

  const lat = lerp(prevStation.latDeg, nextStation.latDeg, legProgress)
  const lon = interpolateLongitude(prevStation.lonDeg, nextStation.lonDeg, legProgress)
  const tzDelta = ((((nextStation.timezoneOffsetHours - prevStation.timezoneOffsetHours) % 24) + 36) % 24) - 12
  let tzRaw = Math.round(prevStation.timezoneOffsetHours + tzDelta * legProgress)
  if (tzRaw > 12) tzRaw -= 24
  if (tzRaw < -12) tzRaw += 24
  const timezoneOffsetHours = Math.max(-12, Math.min(12, tzRaw))

  // Distance to nearest station stop (stops sit at 1*72000, 2*72000, ..., 12*72000)
  const distToNext = GLOBAL_STATION_SPACING_M - localS
  const distToPrev = localS
  const isCloserToNext = safeS < GLOBAL_STATION_SPACING_M * 0.5 ? true : distToNext <= distToPrev
  const nearestStation = isCloserToNext ? nextStation : prevStation
  const distToNearestStation =
    safeS < GLOBAL_STATION_SPACING_M * 0.5
      ? Math.abs(safeS - GLOBAL_STATION_SPACING_M)
      : Math.min(distToNext, distToPrev)

  // Corridor climate transitions smoothly over [420m .. 420 + 2400m] after leaving `prevStation`
  // so every station stop + 310m platform sits 100% anchored inside its native corridor!
  const shiftedS = Math.max(0, safeS - STATION_CORRIDOR_HOLD_M)
  const shiftedSeg = Math.floor(shiftedS / GLOBAL_STATION_SPACING_M)
  const shiftedLocal = shiftedS - shiftedSeg * GLOBAL_STATION_SPACING_M
  const activeCorridor = GLOBAL_STATIONS[shiftedSeg % GLOBAL_STATION_COUNT]
  const prevCorridor = GLOBAL_STATIONS[(shiftedSeg + GLOBAL_STATION_COUNT - 1) % GLOBAL_STATION_COUNT]

  let corridorStation = activeCorridor
  let blendStation = activeCorridor
  let corridorBlend = 0
  let corridorClimate = activeCorridor.climate

  if (shiftedSeg >= 1 && shiftedLocal < CORRIDOR_TRANSITION_M) {
    const t = smoothstep(0, CORRIDOR_TRANSITION_M, shiftedLocal)
    corridorStation = t >= 0.5 ? activeCorridor : prevCorridor
    blendStation = t >= 0.5 ? prevCorridor : activeCorridor
    corridorBlend = t >= 0.5 ? 1 - t : t
    corridorClimate = blendClimate(prevCorridor.climate, activeCorridor.climate, t)
  }

  // Strict Arctic aurora latitude gate (|lat| >= 58° -> Bergen, Bering Strait & Kamchatka; zero below 58°!)
  const latAurora = Math.abs(lat) < 58.0 ? 0.0 : smoothstep(58.0, 65.0, Math.abs(lat))
  const effectiveClimate: CorridorClimateSpec = {
    ...corridorClimate,
    auroraFactor: Math.abs(lat) < 58.0 ? 0.0 : Math.max(corridorClimate.auroraFactor, latAurora * 0.95)
  }

  const [v0, v1] = nextStation.viaductRangeInLeg
  const isMegaBridge = nextStation.isMegaBridgeLeg && localS >= v0 - 20 && localS <= v1 + 20
  const isTunnelZone = Boolean(
    nextStation.tunnelRangeInLeg &&
      localS >= nextStation.tunnelRangeInLeg[0] - 12 &&
      localS <= nextStation.tunnelRangeInLeg[1] + 12
  )

  return {
    s: safeS,
    loopS,
    lat,
    lon,
    timezoneOffsetHours,
    currentLeg,
    legProgress,
    localS,
    prevStation,
    nextStation,
    nearestStation,
    distToNearestStation,
    corridorStation,
    blendStation,
    corridorBlend,
    corridorClimate: effectiveClimate,
    isMegaBridge,
    isTunnelZone,
    stationTier: nearestStation.stationTier,
    settlementScale: nearestStation.settlementScale
  }
}

export function formatLatLon(lat: number, lon: number): string {
  const latH = lat >= 0 ? 'N' : 'S'
  const lonH = lon >= 0 ? 'E' : 'W'
  return `${Math.abs(lat).toFixed(1)}°${latH} · ${Math.abs(lon).toFixed(1)}°${lonH}`
}

export function formatUtcOffset(offsetHours: number): string {
  const rounded = Math.round(offsetHours)
  if (rounded === 0) return 'UTC+0'
  return rounded > 0 ? `UTC+${rounded}` : `UTC${rounded}`
}
