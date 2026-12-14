import type { WeatherPreset } from '../store/trainStore'
import type { TreeSpeciesId } from './FoliageLibrary'

export const GLOBAL_STATION_SPACING_M = 72000
export const GLOBAL_STATION_COUNT = 23
export const GLOBAL_LOOP_LENGTH_M = GLOBAL_STATION_SPACING_M * GLOBAL_STATION_COUNT // 1,656,000 m (1,656 km)
export const GLOBAL_REAL_CIRCUIT_KM = 37343
export const CORRIDOR_TRANSITION_M = 3600
export const STATION_CORRIDOR_HOLD_M = 480

/** Authentic European main-line double-track spacing (`双线轨`, 4.20 m track centers). */
export const DOUBLE_TRACK_SPACING_M = 4.2
/** Midpoint lateral offset (+flatRight) of the open double-track mainline between Track 1 (0) and Track 2 (+4.20 m). */
export const DOUBLE_TRACK_CENTER_LAT_M = DOUBLE_TRACK_SPACING_M * 0.5
/** Lateral offset (+flatRight) of Track 2 when fanning around an even-station 5.4 m island platform (`1.68 + 5.4 + 1.68 = 8.76 m`). */
export const ISLAND_PLATFORM_TRACK2_LAT_M = 8.76

export type StationTier = 'halt' | 'regional' | 'hub'
export type LegKind = 'real-osm' | 'subsea-tunnel' | 'wilderness-overland'
export type TunnelStyle = 'mountain' | 'subsea'

/**
 * Deterministic alternating station platform side across the 23-station global loop:
 * - `+1` (+X left side, matching Car 02 Lounge default Window Armchair on Station 1 Zürich HB boot!)
 * - `-1` (-X right side, matching Car 02 Opposite Bay & Car 04 Sleeper Berths, island platform!)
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
  | 'swiss-gleishalle'
  | 'cn-hsr-canopy'
  | 'jp-concourse'
  | 'na-brick-hub'
  | 'victorian-iron'
  | 'paris-vault'
  | 'granite-terminal'
  | 'alpine-halt'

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
  index: number // 0..22
  stationNumber: number // 1..23
  name: string
  localName: string
  signTitle: string
  country: string
  operator: string
  trunkName: string
  legKind: LegKind
  realDistanceKm: number
  climateZone: string
  regionName: string
  corridorSubtitle: string
  continentBand: string
  latDeg: number
  lonDeg: number
  timezoneOffsetHours: number
  utcOffsetHours: number
  elevationDisplayM: number
  elevationM: number
  stationTier: StationTier
  tier: StationTier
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
  tunnelStyle: TunnelStyle | null
  snowShedRangeInLeg: [number, number] | null
  levelCrossingLocalS: number | null
  landformAffinity: LandformWeights
  treeSpecies: readonly [TreeSpeciesId, number][]
  treeDensity: number
  climate: CorridorClimateSpec
}

interface RawStationInput extends Omit<GlobalStationSpec, 'utcOffsetHours' | 'elevationM' | 'tier'> {}

function defineStation(raw: RawStationInput): GlobalStationSpec {
  return {
    ...raw,
    utcOffsetHours: raw.timezoneOffsetHours,
    elevationM: raw.elevationDisplayM,
    tier: raw.stationTier
  }
}

/**
 * Owner-approved 23-Station Eastbound Real-World OSM Global Rail Circumnavigation Circuit:
 * - Leg `k` (`s in [k*72km .. (k+1)*72km)`) departs station `(k-1)` and arrives at `GLOBAL_STATIONS[k]`.
 * - Station 01 (`Zürich HB`, index 0) sits at `stopS = 72,000 m` and remains the cold-boot station.
 * - 6 pressurized double-track subsea rail tunnels (`tunnelStyle: 'subsea'`):
 *   Leg 4 (Bosphorus Marmaray), Leg 5 (Caspian Sea), Leg 11 (Tartary & Soya Straits),
 *   Leg 13 (Bering Strait), Leg 21 (North Atlantic), Leg 22 (Eurostar Channel Tunnel).
 * - 2 uninhabited wilderness overland corridors (`legKind: 'wilderness-overland'`, `settlementDensity = 0`):
 *   Leg 12 (Sapporo -> Anadyr: Kolyma/Chukotka Tundra),
 *   Leg 14 (Anchorage -> Vancouver: Yukon–BC Coastal Rockies).
 */
export const GLOBAL_STATIONS: readonly GlobalStationSpec[] = [
  // 01 · Zürich HB (Inbound Leg 0: Paris Gare de Lyon -> Zürich HB via LGV Sud-Est / TGV Lyria & Jura Alps)
  defineStation({
    id: 'zurich-hb',
    index: 0,
    stationNumber: 1,
    name: 'Zürich HB',
    localName: 'Zürich HB',
    signTitle: 'ZÜRICH HB',
    country: 'Switzerland',
    operator: 'SBB / ÖBB Railjet',
    trunkName: 'LGV Sud-Est · TGV Lyria',
    legKind: 'real-osm',
    realDistanceKm: 615,
    climateZone: 'Alpine Temperate',
    regionName: 'Swiss Alps & Jura Corridor',
    corridorSubtitle: 'TGV Lyria · Alpine Spruce Valleys',
    continentBand: 'Europe',
    latDeg: 47.38,
    lonDeg: 8.54,
    timezoneOffsetHours: 1,
    elevationDisplayM: 408,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'swiss-gleishalle',
    houseColorHex: '#843428',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 21.0,
    hillAmplitudeM: 76.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInLeg: [23040, 23680],
    tunnelRangeInLeg: [39900, 40580],
    tunnelStyle: 'mountain',
    snowShedRangeInLeg: [43600, 43920],
    levelCrossingLocalS: null,
    landformAffinity: { woodland: 0.34, mountain: 0.44, marsh: 0.03, riverForest: 0.14, steppe: 0.05, coast: 0.0 },
    treeSpecies: [['nordic-spruce', 0.74], ['tundra-pine', 0.14], ['silver-birch', 0.12]],
    treeDensity: 1.04,
    climate: {
      baseTempC: -2.5,
      snowTendency: 0.88,
      wetTendency: 0.32,
      autumnWeight: 0.04,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.34, mist: 0.16, rain: 0.06, snow: 0.44 }
    }
  }),

  // 02 · Wien Hauptbahnhof (Inbound Leg 1: Zürich HB -> Wien Hbf via Arlberg–Westbahn)
  defineStation({
    id: 'wien-hbf',
    index: 1,
    stationNumber: 2,
    name: 'Wien Hauptbahnhof',
    localName: 'Wien Hbf',
    signTitle: 'WIEN HAUPTBAHNHOF',
    country: 'Austria',
    operator: 'ÖBB / MÁV',
    trunkName: 'Arlberg–Westbahn',
    legKind: 'real-osm',
    realDistanceKm: 785,
    climateZone: 'Central Alpine',
    regionName: 'Arlberg Pass & Tyrolean Valleys',
    corridorSubtitle: 'Arlberg–Westbahn · Alpine Viaducts',
    continentBand: 'Central Europe',
    latDeg: 48.19,
    lonDeg: 16.38,
    timezoneOffsetHours: 1,
    elevationDisplayM: 206,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'swiss-gleishalle',
    houseColorHex: '#8d5b3e',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 18.4,
    hillAmplitudeM: 72.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInLeg: [19800, 20460],
    tunnelRangeInLeg: [31400, 32120],
    tunnelStyle: 'mountain',
    snowShedRangeInLeg: [34800, 35120],
    levelCrossingLocalS: null,
    landformAffinity: { woodland: 0.32, mountain: 0.38, marsh: 0.04, riverForest: 0.22, steppe: 0.04, coast: 0.0 },
    treeSpecies: [['nordic-spruce', 0.62], ['silver-birch', 0.22], ['autumn-maple', 0.16]],
    treeDensity: 1.0,
    climate: {
      baseTempC: 2.0,
      snowTendency: 0.56,
      wetTendency: 0.42,
      autumnWeight: 0.28,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.36, mist: 0.22, rain: 0.14, snow: 0.28 }
    }
  }),

  // 03 · Budapest-Keleti (Inbound Leg 2: Wien Hbf -> Budapest-Keleti via Danube Mainline)
  defineStation({
    id: 'budapest-keleti',
    index: 2,
    stationNumber: 3,
    name: 'Budapest-Keleti',
    localName: 'Budapest-Keleti',
    signTitle: 'BUDAPEST-KELETI',
    country: 'Hungary',
    operator: 'MÁV / Orient',
    trunkName: 'Danube Mainline',
    legKind: 'real-osm',
    realDistanceKm: 243,
    climateZone: 'Pannonian Basin',
    regionName: 'Danube Floodplains & Pannonian Marshes',
    corridorSubtitle: 'Danube Mainline · Riparian Reed Plains',
    continentBand: 'Central Europe',
    latDeg: 47.50,
    lonDeg: 19.08,
    timezoneOffsetHours: 1,
    elevationDisplayM: 112,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'swiss-gleishalle',
    houseColorHex: '#946244',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 10.6,
    hillAmplitudeM: 42.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [24200, 24860],
    tunnelRangeInLeg: null,
    tunnelStyle: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: 69780,
    landformAffinity: { woodland: 0.18, mountain: 0.08, marsh: 0.28, riverForest: 0.36, steppe: 0.10, coast: 0.0 },
    treeSpecies: [['silver-birch', 0.36], ['autumn-maple', 0.34], ['scots-pine', 0.30]],
    treeDensity: 0.92,
    climate: {
      baseTempC: 9.0,
      snowTendency: 0.10,
      wetTendency: 0.50,
      autumnWeight: 0.56,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.40, mist: 0.30, rain: 0.24, snow: 0.06 }
    }
  }),

  // 04 · İstanbul Marmaray (Inbound Leg 3: Budapest-Keleti -> İstanbul via Balkan Orient)
  defineStation({
    id: 'istanbul-marmaray',
    index: 3,
    stationNumber: 4,
    name: 'İstanbul Marmaray',
    localName: 'İstanbul Marmaray',
    signTitle: 'İSTANBUL MARMARAY',
    country: 'Türkiye',
    operator: 'TCDD Marmaray',
    trunkName: 'Balkan Orient Mainline',
    legKind: 'real-osm',
    realDistanceKm: 1295,
    climateZone: 'Mediterranean Maritime',
    regionName: 'Thracian Hills & Marmara Strait',
    corridorSubtitle: 'Balkan Orient · Marmara Sea Approaches',
    continentBand: 'Eurasia',
    latDeg: 41.02,
    lonDeg: 28.98,
    timezoneOffsetHours: 3,
    elevationDisplayM: 18,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'granite-terminal',
    houseColorHex: '#94483a',
    hasPier: true,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 12.2,
    hillAmplitudeM: 48.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInLeg: [26400, 27080],
    tunnelRangeInLeg: null,
    tunnelStyle: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: 69640,
    landformAffinity: { woodland: 0.24, mountain: 0.14, marsh: 0.04, riverForest: 0.12, steppe: 0.14, coast: 0.32 },
    treeSpecies: [['scots-pine', 0.54], ['autumn-maple', 0.28], ['nordic-spruce', 0.18]],
    treeDensity: 0.84,
    climate: {
      baseTempC: 14.5,
      snowTendency: 0.0,
      wetTendency: 0.36,
      autumnWeight: 0.38,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.56, mist: 0.20, rain: 0.24, snow: 0.0 }
    }
  }),

  // 05 · Tbilisi Central (Inbound Leg 4: İstanbul -> Tbilisi via Bosphorus Subsea Tunnel + Ankara–Kars)
  defineStation({
    id: 'tbilisi-central',
    index: 4,
    stationNumber: 5,
    name: 'Tbilisi Central',
    localName: 'თბილისი ცენტრალური',
    signTitle: 'TBILISI CENTRAL · თბილისი',
    country: 'Georgia',
    operator: 'GR / BTK',
    trunkName: 'Bosphorus Marmaray & Ankara–Kars',
    legKind: 'real-osm',
    realDistanceKm: 1540,
    climateZone: 'Anatolian–Caucasus',
    regionName: 'Bosphorus Subsea & Anatolian Highlands',
    corridorSubtitle: 'Marmaray Subsea Bore · Caucasus Foothills',
    continentBand: 'Eurasia',
    latDeg: 41.72,
    lonDeg: 44.80,
    timezoneOffsetHours: 4,
    elevationDisplayM: 451,
    stationTier: 'regional',
    settlementScale: 'town',
    stationStyle: 'granite-terminal',
    houseColorHex: '#a36440',
    hasPier: false,
    specialLinkLabel: 'Bosphorus Subsea Tunnel',
    isMegaBridgeLeg: false,
    baseTrackElevationM: 12.8,
    hillAmplitudeM: 64.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInLeg: [42600, 43260],
    tunnelRangeInLeg: [14800, 16600],
    tunnelStyle: 'subsea',
    snowShedRangeInLeg: null,
    levelCrossingLocalS: null,
    landformAffinity: { woodland: 0.16, mountain: 0.30, marsh: 0.02, riverForest: 0.10, steppe: 0.16, coast: 0.26 },
    treeSpecies: [['scots-pine', 0.48], ['silver-birch', 0.30], ['autumn-maple', 0.22]],
    treeDensity: 0.72,
    climate: {
      baseTempC: 12.5,
      snowTendency: 0.08,
      wetTendency: 0.28,
      autumnWeight: 0.48,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.62, mist: 0.20, rain: 0.16, snow: 0.02 }
    }
  }),

  // 06 · Almaty-2 (Inbound Leg 5: Tbilisi -> Almaty-2 via Subsea Tunnel #1 Caspian Sea Baku–Aktau)
  defineStation({
    id: 'almaty-2',
    index: 5,
    stationNumber: 6,
    name: 'Almaty-2',
    localName: 'Алматы-2',
    signTitle: 'ALMATY-2 · АЛМАТЫ-2',
    country: 'Kazakhstan',
    operator: 'KTZ Silk Road',
    trunkName: 'Caspian Subsea & Trans-Kazakhstan',
    legKind: 'subsea-tunnel',
    realDistanceKm: 2850,
    climateZone: 'Trans-Caspian Steppe',
    regionName: 'Caspian Subsea Bore & Kazakh Steppe',
    corridorSubtitle: 'Subsea Tunnel #1 · Tian Shan Horizon',
    continentBand: 'Central Asia',
    latDeg: 43.27,
    lonDeg: 76.94,
    timezoneOffsetHours: 5,
    elevationDisplayM: 780,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'granite-terminal',
    houseColorHex: '#b37a3c',
    hasPier: false,
    specialLinkLabel: 'Caspian Subsea Tunnel',
    isMegaBridgeLeg: false,
    baseTrackElevationM: 12.6,
    hillAmplitudeM: 46.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInLeg: [48400, 49040],
    tunnelRangeInLeg: [28400, 30400],
    tunnelStyle: 'subsea',
    snowShedRangeInLeg: null,
    levelCrossingLocalS: null,
    landformAffinity: { woodland: 0.08, mountain: 0.18, marsh: 0.02, riverForest: 0.08, steppe: 0.36, coast: 0.28 },
    treeSpecies: [['scots-pine', 0.44], ['silver-birch', 0.36], ['autumn-maple', 0.20]],
    treeDensity: 0.50,
    climate: {
      baseTempC: 14.0,
      snowTendency: 0.04,
      wetTendency: 0.14,
      autumnWeight: 0.48,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.76, mist: 0.14, rain: 0.08, snow: 0.02 }
    }
  }),

  // 07 · Lanzhou West (Inbound Leg 6: Almaty-2 -> Lanzhou West via Khorgos + China Lanxin HSR)
  defineStation({
    id: 'lanzhou-west',
    index: 6,
    stationNumber: 7,
    name: 'Lanzhou West',
    localName: '兰州西站',
    signTitle: 'LANZHOU WEST · 兰州西',
    country: 'China',
    operator: 'China Railway',
    trunkName: 'Khorgos & Lanxin HSR 兰新高铁',
    legKind: 'real-osm',
    realDistanceKm: 2420,
    climateZone: 'Loess Highland Steppe',
    regionName: 'Hexi Corridor & Yellow River Canyons',
    corridorSubtitle: 'Lanxin HSR · Ochre Highland Steppe',
    continentBand: 'East Asia',
    latDeg: 36.07,
    lonDeg: 103.75,
    timezoneOffsetHours: 8,
    elevationDisplayM: 1518,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'cn-hsr-canopy',
    houseColorHex: '#9d683b',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 15.8,
    hillAmplitudeM: 64.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [21600, 22240],
    tunnelRangeInLeg: [34200, 34900],
    tunnelStyle: 'mountain',
    snowShedRangeInLeg: null,
    levelCrossingLocalS: null,
    landformAffinity: { woodland: 0.10, mountain: 0.24, marsh: 0.02, riverForest: 0.28, steppe: 0.36, coast: 0.0 },
    treeSpecies: [['silver-birch', 0.44], ['scots-pine', 0.34], ['autumn-maple', 0.22]],
    treeDensity: 0.64,
    climate: {
      baseTempC: 13.5,
      snowTendency: 0.02,
      wetTendency: 0.16,
      autumnWeight: 0.56,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.72, mist: 0.16, rain: 0.10, snow: 0.02 }
    }
  }),

  // 08 · Shanghai Hongqiao (Inbound Leg 7: Lanzhou West -> Shanghai Hongqiao via Xulan & Yangtze HSR)
  defineStation({
    id: 'shanghai-hongqiao',
    index: 7,
    stationNumber: 8,
    name: 'Shanghai Hongqiao',
    localName: '上海虹桥站',
    signTitle: 'SHANGHAI HONGQIAO · 上海虹桥',
    country: 'China',
    operator: 'China Railway',
    trunkName: 'Xulan & Yangtze HSR 徐兰/京沪高铁',
    legKind: 'real-osm',
    realDistanceKm: 1960,
    climateZone: 'Yangtze Delta Humid',
    regionName: 'Yangtze River Delta & Jiangnan Canals',
    corridorSubtitle: 'China Railway HSR · Misty River Plains',
    continentBand: 'East Asia',
    latDeg: 31.19,
    lonDeg: 121.32,
    timezoneOffsetHours: 8,
    elevationDisplayM: 8,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'cn-hsr-canopy',
    houseColorHex: '#5e6e7e',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 10.4,
    hillAmplitudeM: 38.0,
    bridgeVariant: 'cable-stayed',
    viaductRangeInLeg: [27200, 28100],
    tunnelRangeInLeg: null,
    tunnelStyle: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: null,
    landformAffinity: { woodland: 0.22, mountain: 0.08, marsh: 0.24, riverForest: 0.38, steppe: 0.04, coast: 0.04 },
    treeSpecies: [['autumn-maple', 0.42], ['silver-birch', 0.34], ['scots-pine', 0.24]],
    treeDensity: 0.90,
    climate: {
      baseTempC: 17.5,
      snowTendency: 0.0,
      wetTendency: 0.58,
      autumnWeight: 0.42,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.38, mist: 0.32, rain: 0.30, snow: 0.0 }
    }
  }),

  // 09 · Beijing South (Inbound Leg 8: Shanghai Hongqiao -> Beijing South via 京沪高铁)
  defineStation({
    id: 'beijing-south',
    index: 8,
    stationNumber: 9,
    name: 'Beijing South',
    localName: '北京南站',
    signTitle: 'BEIJING SOUTH · 北京南',
    country: 'China',
    operator: 'China Railway',
    trunkName: 'Beijing–Shanghai HSR 京沪高铁',
    legKind: 'real-osm',
    realDistanceKm: 1318,
    climateZone: 'North China Plain',
    regionName: 'North China Plain & Grand Canal',
    corridorSubtitle: 'Beijing–Shanghai HSR · Golden Autumn Plains',
    continentBand: 'East Asia',
    latDeg: 39.87,
    lonDeg: 116.38,
    timezoneOffsetHours: 8,
    elevationDisplayM: 44,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'cn-hsr-canopy',
    houseColorHex: '#636c78',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 11.4,
    hillAmplitudeM: 44.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [25600, 26300],
    tunnelRangeInLeg: null,
    tunnelStyle: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: null,
    landformAffinity: { woodland: 0.20, mountain: 0.16, marsh: 0.06, riverForest: 0.26, steppe: 0.32, coast: 0.0 },
    treeSpecies: [['autumn-maple', 0.46], ['silver-birch', 0.32], ['scots-pine', 0.22]],
    treeDensity: 0.78,
    climate: {
      baseTempC: 11.0,
      snowTendency: 0.06,
      wetTendency: 0.22,
      autumnWeight: 0.74,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.64, mist: 0.22, rain: 0.12, snow: 0.02 }
    }
  }),

  // 10 · Harbin West (Inbound Leg 9: Beijing South -> Harbin West via 京哈高铁)
  defineStation({
    id: 'harbin-west',
    index: 9,
    stationNumber: 10,
    name: 'Harbin West',
    localName: '哈尔滨西站',
    signTitle: 'HARBIN WEST · 哈尔滨西',
    country: 'China',
    operator: 'China Railway',
    trunkName: 'Jingha HSR 京哈高铁',
    legKind: 'real-osm',
    realDistanceKm: 1241,
    climateZone: 'Manchurian Boreal',
    regionName: 'Songnen Snow Plains & Manchurian Taiga',
    corridorSubtitle: 'Jingha HSR · Silver Birch Frost Plains',
    continentBand: 'East Asia',
    latDeg: 45.71,
    lonDeg: 126.57,
    timezoneOffsetHours: 8,
    elevationDisplayM: 146,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'cn-hsr-canopy',
    houseColorHex: '#5b6674',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 11.8,
    hillAmplitudeM: 48.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [24800, 25460],
    tunnelRangeInLeg: null,
    tunnelStyle: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: null,
    landformAffinity: { woodland: 0.34, mountain: 0.14, marsh: 0.12, riverForest: 0.24, steppe: 0.16, coast: 0.0 },
    treeSpecies: [['silver-birch', 0.44], ['nordic-spruce', 0.36], ['tundra-pine', 0.20]],
    treeDensity: 0.90,
    climate: {
      baseTempC: -7.5,
      snowTendency: 0.86,
      wetTendency: 0.22,
      autumnWeight: 0.10,
      frozenWater: 0.48,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.44, mist: 0.14, rain: 0.0, snow: 0.42 }
    }
  }),

  // 11 · Khabarovsk-1 (Inbound Leg 10: Harbin West -> Khabarovsk-1 via Northeast Corridor -> RZD)
  defineStation({
    id: 'khabarovsk-1',
    index: 10,
    stationNumber: 11,
    name: 'Khabarovsk-1',
    localName: 'Хабаровск-1',
    signTitle: 'KHABAROVSK-1 · ХАБАРОВСК-1',
    country: 'Russia Far East',
    operator: 'RZD Trans-Siberian / BAM',
    trunkName: 'Amur & Trans-Siberian East',
    legKind: 'real-osm',
    realDistanceKm: 860,
    climateZone: 'Amur Taiga',
    regionName: 'Amur River Basin & Ussuri Taiga',
    corridorSubtitle: 'Trans-Siberian East · Boreal River Taiga',
    continentBand: 'Far East',
    latDeg: 48.49,
    lonDeg: 135.07,
    timezoneOffsetHours: 10,
    elevationDisplayM: 72,
    stationTier: 'regional',
    settlementScale: 'town',
    stationStyle: 'granite-terminal',
    houseColorHex: '#5e4532',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 11.2,
    hillAmplitudeM: 54.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [27160, 27840],
    tunnelRangeInLeg: null,
    tunnelStyle: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: 69820,
    landformAffinity: { woodland: 0.38, mountain: 0.16, marsh: 0.20, riverForest: 0.22, steppe: 0.04, coast: 0.0 },
    treeSpecies: [['silver-birch', 0.46], ['nordic-spruce', 0.34], ['tundra-pine', 0.20]],
    treeDensity: 0.96,
    climate: {
      baseTempC: -6.5,
      snowTendency: 0.78,
      wetTendency: 0.34,
      autumnWeight: 0.18,
      frozenWater: 0.38,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.34, mist: 0.24, rain: 0.04, snow: 0.38 }
    }
  }),

  // 12 · Sapporo Station (Inbound Leg 11: Khabarovsk-1 -> Sapporo via Subsea Tunnel #2 Tartary & Soya Straits)
  defineStation({
    id: 'sapporo-station',
    index: 11,
    stationNumber: 12,
    name: 'Sapporo Station',
    localName: '札幌駅',
    signTitle: 'SAPPORO · 札幌駅',
    country: 'Japan',
    operator: 'JR Hokkaido',
    trunkName: 'Tartary & Soya Subsea Straits',
    legKind: 'subsea-tunnel',
    realDistanceKm: 1280,
    climateZone: 'Hokkaido Maritime Snow',
    regionName: 'Soya Subsea Bore & Hokkaido Cedar Hills',
    corridorSubtitle: 'Subsea Tunnel #2 · JR Hokkaido Snow Line',
    continentBand: 'East Asia',
    latDeg: 43.07,
    lonDeg: 141.35,
    timezoneOffsetHours: 9,
    elevationDisplayM: 26,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'jp-concourse',
    houseColorHex: '#7d3a30',
    hasPier: true,
    specialLinkLabel: 'Tartary & Soya Subsea Tunnel',
    isMegaBridgeLeg: false,
    baseTrackElevationM: 12.2,
    hillAmplitudeM: 64.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInLeg: [18920, 19640],
    tunnelRangeInLeg: [31200, 33200],
    tunnelStyle: 'subsea',
    snowShedRangeInLeg: [40720, 41020],
    levelCrossingLocalS: 69940,
    landformAffinity: { woodland: 0.28, mountain: 0.22, marsh: 0.04, riverForest: 0.12, steppe: 0.02, coast: 0.32 },
    treeSpecies: [['nordic-spruce', 0.48], ['autumn-maple', 0.32], ['silver-birch', 0.20]],
    treeDensity: 0.98,
    climate: {
      baseTempC: -1.5,
      snowTendency: 0.68,
      wetTendency: 0.40,
      autumnWeight: 0.28,
      frozenWater: 0.08,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.32, mist: 0.18, rain: 0.10, snow: 0.40 }
    }
  }),

  // 13 · Anadyr Boreal Halt (Inbound Leg 12: Sapporo -> Anadyr — UNINHABITED Kolyma/Chukotka Tundra!)
  defineStation({
    id: 'anadyr-boreal',
    index: 12,
    stationNumber: 13,
    name: 'Anadyr Boreal Halt',
    localName: 'Анадырь',
    signTitle: 'ANADYR BOREAL HALT',
    country: 'Chukotka',
    operator: 'Arctic Rail',
    trunkName: 'Kolyma–Chukotka Wilderness Line',
    legKind: 'wilderness-overland',
    realDistanceKm: 3080,
    climateZone: 'Subarctic Tundra',
    regionName: 'Uninhabited Kolyma & Chukotka Tundra',
    corridorSubtitle: 'Untamed Boreal Wilderness · Glacier Valleys',
    continentBand: 'Arctic Circle',
    latDeg: 64.73,
    lonDeg: 177.50,
    timezoneOffsetHours: 12,
    elevationDisplayM: 42,
    stationTier: 'halt',
    settlementScale: 'village',
    stationStyle: 'alpine-halt',
    houseColorHex: '#5e4532',
    hasPier: false,
    specialLinkLabel: 'Kolyma–Chukotka Wilderness',
    isMegaBridgeLeg: false,
    baseTrackElevationM: 14.4,
    hillAmplitudeM: 68.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [24400, 25080],
    tunnelRangeInLeg: null,
    tunnelStyle: null,
    snowShedRangeInLeg: [41800, 42180],
    levelCrossingLocalS: null, // Strictly uninhabited wilderness: ZERO road crossings!
    landformAffinity: { woodland: 0.24, mountain: 0.34, marsh: 0.14, riverForest: 0.16, steppe: 0.12, coast: 0.0 },
    treeSpecies: [['tundra-pine', 0.56], ['silver-birch', 0.26], ['nordic-spruce', 0.18]],
    treeDensity: 0.72,
    climate: {
      baseTempC: -13.0,
      snowTendency: 0.94,
      wetTendency: 0.18,
      autumnWeight: 0.0,
      frozenWater: 0.88,
      auroraFactor: 0.96,
      weatherWeights: { clear: 0.44, mist: 0.14, rain: 0.0, snow: 0.42 }
    }
  }),

  // 14 · Anchorage Depot (Inbound Leg 13: Anadyr -> Anchorage via Subsea Tunnel #3 Bering Strait!)
  defineStation({
    id: 'anchorage-depot',
    index: 13,
    stationNumber: 14,
    name: 'Anchorage Depot',
    localName: 'Anchorage Depot',
    signTitle: 'ANCHORAGE DEPOT',
    country: 'Alaska, USA',
    operator: 'Alaska Railroad',
    trunkName: 'Bering Strait Subsea Tunnel',
    legKind: 'subsea-tunnel',
    realDistanceKm: 1890,
    climateZone: 'Arctic Strait Aurora',
    regionName: 'Bering Strait Subsea Bore & Sea-Ice Coast',
    corridorSubtitle: 'Subsea Tunnel #3 · Arctic Sea-Ice Aurora',
    continentBand: 'Arctic Circle',
    latDeg: 61.22,
    lonDeg: -149.89,
    timezoneOffsetHours: -9,
    elevationDisplayM: 31,
    stationTier: 'regional',
    settlementScale: 'arctic-hub',
    stationStyle: 'granite-terminal',
    houseColorHex: '#2b3e50',
    hasPier: true,
    specialLinkLabel: 'Bering Strait Subsea Tunnel',
    isMegaBridgeLeg: false, // Replaced cable-stayed mega-bridge with pressurized Bering Strait Subsea Tunnel!
    baseTrackElevationM: 12.6,
    hillAmplitudeM: 58.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [16400, 17120],
    tunnelRangeInLeg: [30200, 32400],
    tunnelStyle: 'subsea',
    snowShedRangeInLeg: null,
    levelCrossingLocalS: null,
    landformAffinity: { woodland: 0.08, mountain: 0.22, marsh: 0.04, riverForest: 0.04, steppe: 0.12, coast: 0.50 },
    treeSpecies: [['tundra-pine', 0.58], ['nordic-spruce', 0.26], ['silver-birch', 0.16]],
    treeDensity: 0.58,
    climate: {
      baseTempC: -12.5,
      snowTendency: 0.96,
      wetTendency: 0.18,
      autumnWeight: 0.0,
      frozenWater: 0.96,
      auroraFactor: 1.0,
      weatherWeights: { clear: 0.48, mist: 0.12, rain: 0.0, snow: 0.40 }
    }
  }),

  // 15 · Vancouver Pacific Central (Inbound Leg 14: Anchorage -> Vancouver — UNINHABITED Yukon–BC Coastal Rockies!)
  defineStation({
    id: 'vancouver-pacific',
    index: 14,
    stationNumber: 15,
    name: 'Vancouver Pacific Central',
    localName: 'Vancouver Pacific Central',
    signTitle: 'VANCOUVER PACIFIC CENTRAL',
    country: 'Canada',
    operator: 'VIA Rail / Amtrak',
    trunkName: 'Yukon–BC Coastal Rockies Wilderness',
    legKind: 'wilderness-overland',
    realDistanceKm: 2460,
    climateZone: 'Pacific Coastal Rockies',
    regionName: 'Uninhabited Yukon & BC Coastal Rockies',
    corridorSubtitle: 'Untamed Glacial Valleys · Avalanche Galleries',
    continentBand: 'North America',
    latDeg: 49.27,
    lonDeg: -123.10,
    timezoneOffsetHours: -8,
    elevationDisplayM: 12,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'na-brick-hub',
    houseColorHex: '#7d4436',
    hasPier: false,
    specialLinkLabel: 'Yukon–BC Wilderness',
    isMegaBridgeLeg: false,
    baseTrackElevationM: 18.6,
    hillAmplitudeM: 84.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInLeg: [23600, 24280],
    tunnelRangeInLeg: null,
    tunnelStyle: null,
    snowShedRangeInLeg: [38400, 38780],
    levelCrossingLocalS: null, // Strictly uninhabited wilderness: ZERO road crossings!
    landformAffinity: { woodland: 0.30, mountain: 0.44, marsh: 0.02, riverForest: 0.22, steppe: 0.02, coast: 0.0 },
    treeSpecies: [['nordic-spruce', 0.64], ['scots-pine', 0.22], ['silver-birch', 0.14]],
    treeDensity: 1.06,
    climate: {
      baseTempC: 1.5,
      snowTendency: 0.64,
      wetTendency: 0.56,
      autumnWeight: 0.14,
      frozenWater: 0.14,
      auroraFactor: 0.35,
      weatherWeights: { clear: 0.34, mist: 0.24, rain: 0.14, snow: 0.28 }
    }
  }),

  // 16 · Seattle King Street (Inbound Leg 15: Vancouver -> Seattle via Amtrak Cascades)
  defineStation({
    id: 'seattle-king-street',
    index: 15,
    stationNumber: 16,
    name: 'Seattle King Street',
    localName: 'Seattle King Street',
    signTitle: 'SEATTLE KING STREET',
    country: 'Washington, USA',
    operator: 'Amtrak / Sounder',
    trunkName: 'Amtrak Cascades',
    legKind: 'real-osm',
    realDistanceKm: 252,
    climateZone: 'Puget Sound Temperate',
    regionName: 'Puget Sound & Cascade Evergreen Coast',
    corridorSubtitle: 'Amtrak Cascades · Misty Sea Inlets',
    continentBand: 'North America',
    latDeg: 47.60,
    lonDeg: -122.33,
    timezoneOffsetHours: -8,
    elevationDisplayM: 6,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'na-brick-hub',
    houseColorHex: '#844234',
    hasPier: true,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 10.2,
    hillAmplitudeM: 58.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [22400, 23060],
    tunnelRangeInLeg: null,
    tunnelStyle: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: 69680,
    landformAffinity: { woodland: 0.34, mountain: 0.18, marsh: 0.04, riverForest: 0.10, steppe: 0.0, coast: 0.34 },
    treeSpecies: [['nordic-spruce', 0.56], ['scots-pine', 0.30], ['silver-birch', 0.14]],
    treeDensity: 1.04,
    climate: {
      baseTempC: 8.5,
      snowTendency: 0.04,
      wetTendency: 0.78,
      autumnWeight: 0.24,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.22, mist: 0.40, rain: 0.36, snow: 0.02 }
    }
  }),

  // 17 · San Francisco Bay (SFO) (Inbound Leg 16: Seattle -> SFO via Amtrak Coast Starlight)
  defineStation({
    id: 'san-francisco-bay',
    index: 16,
    stationNumber: 17,
    name: 'San Francisco Bay (SFO)',
    localName: 'San Francisco Bay',
    signTitle: 'SAN FRANCISCO BAY · SFO',
    country: 'California, USA',
    operator: 'Amtrak / Caltrain',
    trunkName: 'Amtrak Coast Starlight',
    legKind: 'real-osm',
    realDistanceKm: 1320,
    climateZone: 'Pacific Coastal',
    regionName: 'Pacific Coast & Redwood Headlands',
    corridorSubtitle: 'Coast Starlight · Golden Pacific Cliffs',
    continentBand: 'North America',
    latDeg: 37.84,
    lonDeg: -122.29,
    timezoneOffsetHours: -8,
    elevationDisplayM: 5,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'na-brick-hub',
    houseColorHex: '#8d533d',
    hasPier: true,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 11.4,
    hillAmplitudeM: 52.0,
    bridgeVariant: 'cable-stayed',
    viaductRangeInLeg: [28400, 29200],
    tunnelRangeInLeg: null,
    tunnelStyle: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: null,
    landformAffinity: { woodland: 0.24, mountain: 0.18, marsh: 0.04, riverForest: 0.08, steppe: 0.12, coast: 0.34 },
    treeSpecies: [['scots-pine', 0.56], ['nordic-spruce', 0.26], ['autumn-maple', 0.18]],
    treeDensity: 0.88,
    climate: {
      baseTempC: 15.0,
      snowTendency: 0.0,
      wetTendency: 0.34,
      autumnWeight: 0.32,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.58, mist: 0.30, rain: 0.12, snow: 0.0 }
    }
  }),

  // 18 · Truckee Sierra Halt (Inbound Leg 17: SFO -> Truckee via Donner Pass California Zephyr)
  defineStation({
    id: 'truckee-sierra',
    index: 17,
    stationNumber: 18,
    name: 'Truckee Sierra Halt',
    localName: 'Truckee Sierra Halt',
    signTitle: 'TRUCKEE SIERRA HALT',
    country: 'California, USA',
    operator: 'Amtrak California Zephyr',
    trunkName: 'Donner Pass Sierra Mainline',
    legKind: 'real-osm',
    realDistanceKm: 335,
    climateZone: 'Sierra Nevada Alpine',
    regionName: 'Sierra Nevada & Donner Pass Summit',
    corridorSubtitle: 'California Zephyr · Alpine Snow Sheds',
    continentBand: 'North America',
    latDeg: 39.33,
    lonDeg: -120.18,
    timezoneOffsetHours: -8,
    elevationDisplayM: 1773,
    stationTier: 'halt',
    settlementScale: 'village',
    stationStyle: 'alpine-halt',
    houseColorHex: '#6c4230',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 20.6,
    hillAmplitudeM: 82.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [24280, 24920],
    tunnelRangeInLeg: [41200, 41920],
    tunnelStyle: 'mountain',
    snowShedRangeInLeg: [44600, 44960],
    levelCrossingLocalS: null,
    landformAffinity: { woodland: 0.30, mountain: 0.46, marsh: 0.02, riverForest: 0.18, steppe: 0.04, coast: 0.0 },
    treeSpecies: [['nordic-spruce', 0.58], ['scots-pine', 0.30], ['silver-birch', 0.12]],
    treeDensity: 1.02,
    climate: {
      baseTempC: -3.5,
      snowTendency: 0.86,
      wetTendency: 0.26,
      autumnWeight: 0.10,
      frozenWater: 0.16,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.46, mist: 0.12, rain: 0.02, snow: 0.40 }
    }
  }),

  // 19 · Chicago Union Station (Inbound Leg 18: Truckee -> Chicago via Rockies -> Great Plains)
  defineStation({
    id: 'chicago-union',
    index: 18,
    stationNumber: 19,
    name: 'Chicago Union Station',
    localName: 'Chicago Union Station',
    signTitle: 'CHICAGO UNION STATION',
    country: 'Illinois, USA',
    operator: 'Amtrak',
    trunkName: 'California Zephyr Rockies–Plains',
    legKind: 'real-osm',
    realDistanceKm: 3390,
    climateZone: 'Rockies & Great Plains',
    regionName: 'Colorado Rockies & Prairie Rivers',
    corridorSubtitle: 'California Zephyr · Canyons to Plains',
    continentBand: 'North America',
    latDeg: 41.88,
    lonDeg: -87.64,
    timezoneOffsetHours: -6,
    elevationDisplayM: 182,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'na-brick-hub',
    houseColorHex: '#7d5340',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 14.2,
    hillAmplitudeM: 60.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [34200, 34880],
    tunnelRangeInLeg: [22400, 23140],
    tunnelStyle: 'mountain',
    snowShedRangeInLeg: [25800, 26120],
    levelCrossingLocalS: 69740,
    landformAffinity: { woodland: 0.14, mountain: 0.24, marsh: 0.04, riverForest: 0.18, steppe: 0.40, coast: 0.0 },
    treeSpecies: [['autumn-maple', 0.38], ['scots-pine', 0.34], ['silver-birch', 0.28]],
    treeDensity: 0.72,
    climate: {
      baseTempC: 9.5,
      snowTendency: 0.16,
      wetTendency: 0.30,
      autumnWeight: 0.62,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.56, mist: 0.18, rain: 0.18, snow: 0.08 }
    }
  }),

  // 20 · New York Moynihan / Penn (Inbound Leg 19: Chicago -> NYC via Lake Shore Limited / Hudson Valley)
  defineStation({
    id: 'new-york-penn',
    index: 19,
    stationNumber: 20,
    name: 'New York Moynihan / Penn',
    localName: 'New York Penn',
    signTitle: 'NEW YORK MOYNIHAN / PENN',
    country: 'New York, USA',
    operator: 'Amtrak NEC',
    trunkName: 'Lake Shore Limited · Hudson Line',
    legKind: 'real-osm',
    realDistanceKm: 1545,
    climateZone: 'Hudson Valley Autumn',
    regionName: 'Hudson River Valley & Catskill Maples',
    corridorSubtitle: 'Lake Shore Limited · Crimson Autumn Maples',
    continentBand: 'North America',
    latDeg: 40.75,
    lonDeg: -73.99,
    timezoneOffsetHours: -5,
    elevationDisplayM: 14,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'na-brick-hub',
    houseColorHex: '#7e4a38',
    hasPier: false,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 11.4,
    hillAmplitudeM: 48.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [30440, 31100],
    tunnelRangeInLeg: null,
    tunnelStyle: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: 69640,
    landformAffinity: { woodland: 0.26, mountain: 0.08, marsh: 0.14, riverForest: 0.44, steppe: 0.02, coast: 0.06 },
    treeSpecies: [['autumn-maple', 0.58], ['silver-birch', 0.22], ['scots-pine', 0.20]],
    treeDensity: 1.06,
    climate: {
      baseTempC: 11.5,
      snowTendency: 0.0,
      wetTendency: 0.44,
      autumnWeight: 0.94,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.46, mist: 0.24, rain: 0.30, snow: 0.0 }
    }
  }),

  // 21 · Boston South Station (Inbound Leg 20: NYC -> Boston via Amtrak Acela NEC)
  defineStation({
    id: 'boston-south',
    index: 20,
    stationNumber: 21,
    name: 'Boston South Station',
    localName: 'Boston South Station',
    signTitle: 'BOSTON SOUTH STATION',
    country: 'Massachusetts, USA',
    operator: 'Amtrak / MBTA',
    trunkName: 'Amtrak Acela Northeast Corridor',
    legKind: 'real-osm',
    realDistanceKm: 372,
    climateZone: 'New England Coast',
    regionName: 'New England Coast & Long Island Sound',
    corridorSubtitle: 'Northeast Corridor · Coastal Maple Coves',
    continentBand: 'North America',
    latDeg: 42.35,
    lonDeg: -71.06,
    timezoneOffsetHours: -5,
    elevationDisplayM: 6,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'na-brick-hub',
    houseColorHex: '#824034',
    hasPier: true,
    specialLinkLabel: null,
    isMegaBridgeLeg: false,
    baseTrackElevationM: 10.6,
    hillAmplitudeM: 42.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInLeg: [25200, 25880],
    tunnelRangeInLeg: null,
    tunnelStyle: null,
    snowShedRangeInLeg: null,
    levelCrossingLocalS: null,
    landformAffinity: { woodland: 0.26, mountain: 0.06, marsh: 0.14, riverForest: 0.20, steppe: 0.02, coast: 0.32 },
    treeSpecies: [['autumn-maple', 0.52], ['scots-pine', 0.26], ['silver-birch', 0.22]],
    treeDensity: 0.96,
    climate: {
      baseTempC: 9.5,
      snowTendency: 0.06,
      wetTendency: 0.50,
      autumnWeight: 0.78,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.42, mist: 0.26, rain: 0.28, snow: 0.04 }
    }
  }),

  // 22 · Edinburgh Waverley (Inbound Leg 21: Boston -> Edinburgh via Subsea Tunnel #4 North Atlantic!)
  defineStation({
    id: 'edinburgh-waverley',
    index: 21,
    stationNumber: 22,
    name: 'Edinburgh Waverley',
    localName: 'Edinburgh Waverley',
    signTitle: 'EDINBURGH WAVERLEY',
    country: 'Scotland, UK',
    operator: 'Network Rail',
    trunkName: 'North Atlantic Subsea Link',
    legKind: 'subsea-tunnel',
    realDistanceKm: 5180,
    climateZone: 'North Atlantic Highland',
    regionName: 'North Atlantic Subsea & Scottish Highlands',
    corridorSubtitle: 'Subsea Tunnel #4 · Misty Peat & Viaducts',
    continentBand: 'North Atlantic',
    latDeg: 55.95,
    lonDeg: -3.19,
    timezoneOffsetHours: 0,
    elevationDisplayM: 47,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'victorian-iron',
    houseColorHex: '#4f5a63',
    hasPier: false,
    specialLinkLabel: 'North Atlantic Subsea Tunnel',
    isMegaBridgeLeg: false,
    baseTrackElevationM: 11.4,
    hillAmplitudeM: 54.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInLeg: [45200, 45840],
    tunnelRangeInLeg: [26800, 29000],
    tunnelStyle: 'subsea',
    snowShedRangeInLeg: null,
    levelCrossingLocalS: 69720,
    landformAffinity: { woodland: 0.14, mountain: 0.16, marsh: 0.30, riverForest: 0.10, steppe: 0.04, coast: 0.26 },
    treeSpecies: [['scots-pine', 0.44], ['silver-birch', 0.38], ['nordic-spruce', 0.18]],
    treeDensity: 0.86,
    climate: {
      baseTempC: 6.0,
      snowTendency: 0.06,
      wetTendency: 0.82,
      autumnWeight: 0.24,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.18, mist: 0.44, rain: 0.34, snow: 0.04 }
    }
  }),

  // 23 · Paris Gare de Lyon (Inbound Leg 22: Edinburgh -> Paris via ECML + Eurostar Channel Tunnel!)
  defineStation({
    id: 'paris-gare-de-lyon',
    index: 22,
    stationNumber: 23,
    name: 'Paris Gare de Lyon',
    localName: 'Paris Gare de Lyon',
    signTitle: 'PARIS GARE DE LYON',
    country: 'France',
    operator: 'SNCF / TGV Lyria',
    trunkName: 'ECML & Eurostar Channel Tunnel',
    legKind: 'real-osm',
    realDistanceKm: 1112,
    climateZone: 'Western European Temperate',
    regionName: 'Channel Subsea Tunnel & Seine Plains',
    corridorSubtitle: 'Eurostar Channel Tunnel · Parisian Rail',
    continentBand: 'Europe',
    latDeg: 48.84,
    lonDeg: 2.37,
    timezoneOffsetHours: 1,
    elevationDisplayM: 42,
    stationTier: 'hub',
    settlementScale: 'city',
    stationStyle: 'paris-vault',
    houseColorHex: '#7d7870',
    hasPier: false,
    specialLinkLabel: 'Eurostar Channel Tunnel',
    isMegaBridgeLeg: false,
    baseTrackElevationM: 11.6,
    hillAmplitudeM: 44.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInLeg: [18800, 19460],
    tunnelRangeInLeg: [33600, 35600],
    tunnelStyle: 'subsea',
    snowShedRangeInLeg: null,
    levelCrossingLocalS: null,
    landformAffinity: { woodland: 0.26, mountain: 0.08, marsh: 0.08, riverForest: 0.26, steppe: 0.08, coast: 0.24 },
    treeSpecies: [['silver-birch', 0.38], ['autumn-maple', 0.34], ['scots-pine', 0.28]],
    treeDensity: 0.94,
    climate: {
      baseTempC: 11.0,
      snowTendency: 0.02,
      wetTendency: 0.48,
      autumnWeight: 0.46,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.42, mist: 0.28, rain: 0.28, snow: 0.02 }
    }
  })
] as const

export interface GlobalLocationSample {
  s: number
  loopS: number
  lat: number
  lon: number
  timezoneOffsetHours: number
  currentLeg: number // 0..22
  legProgress: number // 0..1
  localS: number // 0..72000
  legKind: LegKind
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
  tunnelStyle: TunnelStyle | null
  legTunnelStyle: TunnelStyle | null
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
 * Properly bridges Anadyr (+177.50°E) -> Anchorage (-149.89°W) eastbound across 180°!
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
 * subsea/mountain tunnel metadata, wilderness corridor flags, and distance-to-station metadata
 * at any world arc-length `s`.
 */
export function sampleGlobalLocation(s: number): GlobalLocationSample {
  const safeS = Math.max(0, s)
  const loopS = ((safeS % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M
  const currentLeg = Math.floor(loopS / GLOBAL_STATION_SPACING_M) % GLOBAL_STATION_COUNT
  const localS = loopS - currentLeg * GLOBAL_STATION_SPACING_M
  const legProgress = localS / GLOBAL_STATION_SPACING_M

  // Leg `currentLeg` departs from station (currentLeg - 1) and arrives at station `currentLeg`.
  // At s = 0 -> Paris Gare de Lyon (index 22); at s = 72000 -> Zürich HB (index 0); wraps cleanly at 1,656,000 m.
  const prevStation = GLOBAL_STATIONS[(currentLeg + GLOBAL_STATION_COUNT - 1) % GLOBAL_STATION_COUNT]
  const nextStation = GLOBAL_STATIONS[currentLeg]

  const lat = lerp(prevStation.latDeg, nextStation.latDeg, legProgress)
  const lon = interpolateLongitude(prevStation.lonDeg, nextStation.lonDeg, legProgress)
  const tzDelta = ((((nextStation.timezoneOffsetHours - prevStation.timezoneOffsetHours) % 24) + 36) % 24) - 12
  let tzRaw = Math.round(prevStation.timezoneOffsetHours + tzDelta * legProgress)
  if (tzRaw > 12) tzRaw -= 24
  if (tzRaw < -12) tzRaw += 24
  const timezoneOffsetHours = Math.max(-12, Math.min(12, tzRaw))

  // Distance to nearest station stop (stops sit at 1*72000, 2*72000, ..., 23*72000)
  const distToNext = GLOBAL_STATION_SPACING_M - localS
  const distToPrev = localS
  const isCloserToNext = safeS < GLOBAL_STATION_SPACING_M * 0.5 ? true : distToNext <= distToPrev
  const nearestStation = isCloserToNext ? nextStation : prevStation
  const distToNearestStation =
    safeS < GLOBAL_STATION_SPACING_M * 0.5
      ? Math.abs(safeS - GLOBAL_STATION_SPACING_M)
      : Math.min(distToNext, distToPrev)

  // Corridor climate transitions smoothly over [480m .. 480 + 3600m] after leaving `prevStation`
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

  // Strict Arctic aurora latitude gate (|lat| >= 58° -> Anadyr & Bering Strait; zero below 58°!)
  const latAurora = Math.abs(lat) < 58.0 ? 0.0 : smoothstep(58.0, 64.0, Math.abs(lat))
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
    legKind: nextStation.legKind,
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
    tunnelStyle: isTunnelZone ? nextStation.tunnelStyle : null,
    legTunnelStyle: nextStation.tunnelStyle,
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
