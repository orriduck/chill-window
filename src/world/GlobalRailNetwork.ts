import { DAVIS_WAY, DAVIS_BORDER, DAVIS_LENGTH, WEST_RAIL, EAST_RAIL, davisLocation, davisStructures } from './polar/davisDesign'
import { planGenericOceanCrossing } from './oceanCrossingPacing'
import type { WeatherPreset } from '../store/trainStore'
import type { TreeSpeciesId } from './FoliageLibrary'
import type { RegionId } from './regions/RegionSpec'
import { hasDepartureProfile, measuredLegM } from './railProfile'
import { getBorderCrossingForLeg } from './borderCrossing'

export const CORRIDOR_TRANSITION_M = 3600
export const STATION_CORRIDOR_HOLD_M = 480
export const GLOBAL_AVERAGE_CRUISE_KMH = 180

/** Station speed zone: every stop is approached and left at 60 km/h within 5 km, blending to line speed by 10 km. */
export const STATION_ZONE_KMH = 60
export const STATION_ZONE_INNER_M = 5_000
export const STATION_ZONE_OUTER_M = 10_000
/** Line speed the zone blends to; the driver's own cruise target caps it further. */
export const STATION_ZONE_LINE_KMH = 200
/** The approach curve starts this much earlier, so the train (which trails its target) is at 60 km/h by 5 km. */
export const STATION_ZONE_LEAD_M = 1_200
/** Time lost to the final stop from 60 km/h and the launch back to it, per station. */
export const STATION_STOP_START_SEC = 30

/** Authentic European main-line double-track spacing (`双线轨`, 4.20 m track centers). */
export const DOUBLE_TRACK_SPACING_M = 4.2
/** Midpoint lateral offset (+flatRight) of the open double-track mainline between Track 1 (0) and Track 2 (+4.20 m). */
export const DOUBLE_TRACK_CENTER_LAT_M = DOUBLE_TRACK_SPACING_M * 0.5
/** Lateral offset (+flatRight) of Track 2 when fanning around an even-station 5.4 m island platform (`1.68 + 5.4 + 1.68 = 8.76 m`). */
export const ISLAND_PLATFORM_TRACK2_LAT_M = 8.76

export type StationTier = 'halt' | 'regional' | 'hub'
export type LegKind = 'real-osm' | 'subsea-tunnel' | 'wilderness-overland'
export type LegSegmentKind = 'rail' | 'viaduct' | 'tunnel' | 'bridge' | 'subsea'
export type TunnelStyle = 'mountain' | 'subsea'
export type SettlementScale = 'village' | 'town' | 'city' | 'arctic-hub'

export interface LegSegmentSpec {
  kind: LegSegmentKind
  startM: number
  endM: number
  elevationHintM?: number
  bathymetryDepthM?: number
  subseaBoreKm?: number
  gorgeCarve: boolean
}

export interface CompactLegSegmentInput {
  kind: LegSegmentKind
  share: number
  elevationHintM?: number
  bathymetryDepthM?: number
  subseaBoreKm?: number
  gorgeCarve?: boolean
}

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
export type BridgeVariant = 'stone-viaduct' | 'steel-truss' | 'cable-stayed' | 'box-girder'

export interface CorridorClimateSpec {
  /** Real monthly mean air temperature (°C) in January and July at `normalsElevM`, from a reference station's climate normals. */
  janMeanC: number
  julMeanC: number
  normalsElevM: number
  snowTendency: number
  wetTendency: number
  autumnWeight: number
  frozenWater: number
  auroraFactor: number
  weatherWeights: Record<WeatherPreset, number>
}

/**
 * Reversal mode at a station:
 * - `'terminus'`: dead-end terminal with buffer stops ahead of `stopS` (e.g. Zürich HB, future Budapest-Keleti);
 *   the track/platform terminates at `foldS`, yard tracks have one throat, and the atlas draws a terminus spur.
 * - `'through-reverse'`: Keilbahnhof / wedge or through-platform reversal (e.g. Sargans);
 *   the train reverses on the platform (`foldS`, `TERMINUS_STUB_M` return retrace, consist flip),
 *   while tracks and platforms continue past the stop with no buffer wall and no corridor truncation.
 *
 * Orientation note (east-end vs west-end reversals):
 * Route arc-length `s` always increases in the direction of inbound travel and every station's local frame
 * aligns `+along` (`+Z`) with its inbound travel bearing (`travelBearingDeg`). Both east-end termini
 * (e.g. Zürich HB, arriving eastbound) and west-end termini (e.g. Budapest-Keleti, arriving westbound)
 * therefore fold at `+TERMINUS_BUFFER_AHEAD_M` ahead of `stopS` and depart back out along `-along`
 * without any station-specific sign flips.
 */
export type ReversalMode = 'terminus' | 'through-reverse'

export interface GlobalStationSpec {
  id: string
  index: number // 0 .. N-1
  stationNumber: number // 1 .. N
  isAnchorHub: boolean
  isWildernessHalt: boolean
  /** Dead-end terminus (`reversal === 'terminus'`, buffers ahead of `stopS` and spur on the atlas). */
  isTerminus: boolean
  /** Reversal mode when trains change direction at this stop (`null` for standard through stops). */
  reversal: ReversalMode | null
  name: string
  localName: string
  signTitle: string
  country: string
  operator: string
  trunkName: string
  legKind: LegKind
  /** Cumulative 1:1 railway distance from Station 01 (Zürich HB = 0 m). */
  stationDistanceM: number
  /** Exact 1:1 railway length (m) of the inbound leg arriving at this station. */
  inboundLegLengthM: number
  /** Exact 1:1 railway length (m) of the outbound leg departing this station. */
  legLengthM: number
  /** Rounded inbound real-world railway distance in km. */
  realDistanceKm: number
  /** Estimated inbound leg duration in real minutes at ~180 km/h, 60 km/h near both stops. */
  estimatedMinutes: number
  /** Estimated outbound leg duration in real minutes at ~180 km/h, 60 km/h near both stops. */
  outboundEstimatedMinutes: number
  climateZone: string
  regionName: string
  corridorSubtitle: string
  continentBand: string
  latDeg: number
  lonDeg: number
  ianaTimeZone: string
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
  segments: readonly LegSegmentSpec[]
  snowShedRangeInLeg: [number, number] | null
  levelCrossingLocalS: number | null
  landformAffinity: LandformWeights
  treeSpecies: readonly [TreeSpeciesId, number][]
  treeDensity: number
  climate: CorridorClimateSpec
  region: RegionId
}

export interface GlobalLegSpec {
  index: number
  fromStationIndex: number
  toStationIndex: number
  fromStationId: string
  toStationId: string
  startS: number
  endS: number
  lengthM: number
  /** Start and length of the leg in the scenery distance, see `sceneryS`. */
  sceneryStartS: number
  sceneryM: number
  realDistanceKm: number
  estimatedMinutes: number
  sinuosity: number
  legKind: LegKind
  specialLinkLabel: string | null
  isMegaBridgeLeg: boolean
  bridgeVariant: BridgeVariant
  viaductRangeInLeg: [number, number]
  tunnelRangeInLeg: [number, number] | null
  tunnelStyle: TunnelStyle | null
  segments: readonly LegSegmentSpec[]
  snowShedRangeInLeg: [number, number] | null
  levelCrossingLocalS: number | null
}

/**
 * Deterministic alternating station platform side across the global loop:
 * - `+1` (+X left side, matching Car 02 Lounge default Window Armchair on Station 01 Zürich HB boot!)
 * - `-1` (-X right side, matching Car 02 Opposite Bay & Car 04 Sleeper Berths, island platform!)
 */
export function getStationPlatformSide(stationIndex1Based: number): 1 | -1 {
  const safe = (Math.max(1, Math.floor(stationIndex1Based)) - 1) % COMPACT_STATIONS.length + 1
  // The port service road runs along the south (right) rail shoulder.
  if (COMPACT_STATIONS[safe - 1].id === 'baie-comeau') return 1
  // The Northern Land branch and freight sidings fan out west of the junction.
  if (COMPACT_STATIONS[safe - 1].id === 'emeril-junction') return -1
  // The Chemin de la Gare passenger hall stands east (right) of the inbound railway.
  if (COMPACT_STATIONS[safe - 1].id === 'schefferville') return -1
  // Use the platform side in each polar station’s survey frame.
  if (['quaqtaq-portal', 'kimmirut', 'pangnirtung', 'qikiqtarjuaq', 'sisimiut', 'kangerlussuaq', 'maniitsoq', 'skjoldungen-halt', 'tasiilaq'].includes(COMPACT_STATIONS[safe - 1].id)) return 1
  if (['kangirsuk', 'iqaluit', 'paamiut', 'qaqortoq', 'prins-christian-sund'].includes(COMPACT_STATIONS[safe - 1].id)) return -1
  if (COMPACT_STATIONS[safe - 1].id === 'kuujjuaq') return 1
  // Keep the surveyed platform sides of Nuuk through Basel SBB fixed as
  // North Atlantic corridor stops change ahead of Nuuk.
  return (safe >= NUUK_INDEX ? safe + NUUK_PARITY_SHIFT : safe) % 2 === 1 ? 1 : -1
}

const EARTH_MEAN_RADIUS_KM = 6371.0088

/**
 * Real geodesic great-circle distance in kilometers via Haversine formula.
 */
export function haversineDistanceKm(
  lat1Deg: number,
  lon1Deg: number,
  lat2Deg: number,
  lon2Deg: number
): number {
  const toRad = Math.PI / 180
  const dLat = (lat2Deg - lat1Deg) * toRad
  const dLon = (lon2Deg - lon1Deg) * toRad
  const sinDLat = Math.sin(dLat * 0.5)
  const sinDLon = Math.sin(dLon * 0.5)
  const a =
    sinDLat * sinDLat +
    Math.cos(lat1Deg * toRad) * Math.cos(lat2Deg * toRad) * sinDLon * sinDLon
  return 2 * EARTH_MEAN_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(Math.max(0, a))))
}

type ProfileId =
  | 'swiss-alps'
  | 'austria-danube'
  | 'balkan-orient'
  | 'anatolia-highland'
  | 'caucasus'
  | 'caspian-steppe'
  | 'lanxin-hsr'
  | 'yangtze-hsr'
  | 'jinghu-hsr'
  | 'northeast-hsr'
  | 'amur-sakhalin'
  | 'hokkaido-jp'
  | 'kolyma-wilderness'
  | 'bering-arctic'
  | 'alaska-interior'
  | 'yukon-wilderness'
  | 'bc-rockies'
  | 'pacific-coast'
  | 'sierra-zephyr'
  | 'rockies-plains'
  | 'great-lakes-nec'
  | 'maritime-atlantic'
  | 'nunavik'
  | 'baffin-island'
  | 'greenland-arctic'
  | 'north-atlantic'
  | 'shetland-moorland'
  | 'caithness-highland'
  | 'scotland-uk'
  | 'eurostar-france'

interface CorridorProfile {
  region: RegionId
  operator: string
  trunkName: string
  climateZone: string
  regionName: string
  corridorSubtitle: string
  continentBand: string
  stationStyle: StationStyle
  houseColorHex: string
  baseTrackElevationM: number
  hillAmplitudeM: number
  bridgeVariant: BridgeVariant
  mountainTunnel: boolean
  snowShed: boolean
  sinuosity: number
  landformAffinity: LandformWeights
  treeSpecies: readonly [TreeSpeciesId, number][]
  treeDensity: number
  climate: CorridorClimateSpec
}

const CORRIDOR_PROFILES: Record<ProfileId, CorridorProfile> = {
  'swiss-alps': {
    region: 'alps',
    operator: 'SBB / ÖBB Railjet',
    trunkName: 'Arlberg–Alpine Mainline',
    climateZone: 'Alpine Temperate',
    regionName: 'Swiss & Tyrolean Alps',
    corridorSubtitle: 'Alpine Mainline · Spruce Peaks & Stone Viaducts',
    continentBand: 'Europe',
    stationStyle: 'swiss-gleishalle',
    houseColorHex: '#843428',
    baseTrackElevationM: 21.0,
    hillAmplitudeM: 76.0,
    bridgeVariant: 'stone-viaduct',
    mountainTunnel: true,
    snowShed: true,
    sinuosity: 1.18,
    landformAffinity: { woodland: 0.34, mountain: 0.44, marsh: 0.03, riverForest: 0.14, steppe: 0.05, coast: 0.0 },
    treeSpecies: [['nordic-spruce', 0.74], ['tundra-pine', 0.14], ['silver-birch', 0.12]],
    treeDensity: 1.04,
    climate: {
      janMeanC: 0.9,
      julMeanC: 19.0,
      normalsElevM: 556,
      snowTendency: 0.86,
      wetTendency: 0.32,
      autumnWeight: 0.06,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.34, mist: 0.16, rain: 0.06, snow: 0.44 }
    }
  },
  'austria-danube': {
    region: 'danube',
    operator: 'ÖBB / MÁV',
    trunkName: 'Westbahn–Danube Mainline',
    climateZone: 'Pannonian Basin',
    regionName: 'Danube Valley & Pannonian Basin',
    corridorSubtitle: 'Westbahn–Danube · Riparian Reed Plains',
    continentBand: 'Central Europe',
    stationStyle: 'swiss-gleishalle',
    houseColorHex: '#8f5d40',
    baseTrackElevationM: 12.2,
    hillAmplitudeM: 46.0,
    bridgeVariant: 'steel-truss',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.12,
    landformAffinity: { woodland: 0.22, mountain: 0.12, marsh: 0.24, riverForest: 0.32, steppe: 0.10, coast: 0.0 },
    treeSpecies: [['silver-birch', 0.36], ['autumn-maple', 0.34], ['scots-pine', 0.30]],
    treeDensity: 0.94,
    climate: {
      janMeanC: 1.2,
      julMeanC: 21.3,
      normalsElevM: 198,
      snowTendency: 0.14,
      wetTendency: 0.48,
      autumnWeight: 0.52,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.40, mist: 0.28, rain: 0.24, snow: 0.08 }
    }
  },
  'balkan-orient': {
    region: 'balkans',
    operator: 'MÁV / BDŽ / TCDD',
    trunkName: 'Balkan Orient Mainline',
    climateZone: 'Balkan Continental',
    regionName: 'Balkan Valleys & Thracian Plain',
    corridorSubtitle: 'Orient Mainline · River Gorges & Hills',
    continentBand: 'Southeast Europe',
    stationStyle: 'granite-terminal',
    houseColorHex: '#9d7452',
    baseTrackElevationM: 13.4,
    hillAmplitudeM: 54.0,
    bridgeVariant: 'stone-viaduct',
    mountainTunnel: true,
    snowShed: false,
    sinuosity: 1.12,
    landformAffinity: { woodland: 0.26, mountain: 0.24, marsh: 0.08, riverForest: 0.22, steppe: 0.14, coast: 0.06 },
    treeSpecies: [['autumn-maple', 0.38], ['scots-pine', 0.34], ['silver-birch', 0.28]],
    treeDensity: 0.88,
    climate: {
      janMeanC: 1.4,
      julMeanC: 23.0,
      normalsElevM: 132,
      snowTendency: 0.04,
      wetTendency: 0.38,
      autumnWeight: 0.48,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.52, mist: 0.24, rain: 0.22, snow: 0.02 }
    }
  },
  'anatolia-highland': {
    region: 'anatolia',
    operator: 'TCDD YHT',
    trunkName: 'Anatolian High-Speed & Eastern Express',
    climateZone: 'Anatolian Plateau',
    regionName: 'Anatolian Plateau & Taurus Passes',
    corridorSubtitle: 'Eastern Express · High Steppe & Red Gorges',
    continentBand: 'Western Asia',
    stationStyle: 'granite-terminal',
    houseColorHex: '#a47958',
    baseTrackElevationM: 17.5,
    hillAmplitudeM: 68.0,
    bridgeVariant: 'stone-viaduct',
    mountainTunnel: true,
    snowShed: false,
    sinuosity: 1.17,
    landformAffinity: { woodland: 0.12, mountain: 0.42, marsh: 0.02, riverForest: 0.08, steppe: 0.36, coast: 0.0 },
    treeSpecies: [['scots-pine', 0.52], ['tundra-pine', 0.26], ['silver-birch', 0.22]],
    treeDensity: 0.58,
    climate: {
      janMeanC: 0.3,
      julMeanC: 23.6,
      normalsElevM: 891,
      snowTendency: 0.24,
      wetTendency: 0.24,
      autumnWeight: 0.32,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.58, mist: 0.18, rain: 0.12, snow: 0.12 }
    }
  },
  caucasus: {
    region: 'caucasus',
    operator: 'GR / ADY',
    trunkName: 'Baku–Tbilisi–Kars Corridor',
    climateZone: 'Transcaucasian Mountain',
    regionName: 'Caucasus Foothills & Kura Valley',
    corridorSubtitle: 'BTK Mainline · Alpine Passes to Caspian Shore',
    continentBand: 'Caucasus',
    stationStyle: 'granite-terminal',
    houseColorHex: '#8d6c53',
    baseTrackElevationM: 15.8,
    hillAmplitudeM: 66.0,
    bridgeVariant: 'stone-viaduct',
    mountainTunnel: true,
    snowShed: false,
    sinuosity: 1.15,
    landformAffinity: { woodland: 0.24, mountain: 0.38, marsh: 0.04, riverForest: 0.16, steppe: 0.12, coast: 0.06 },
    treeSpecies: [['scots-pine', 0.44], ['autumn-maple', 0.32], ['silver-birch', 0.24]],
    treeDensity: 0.78,
    climate: {
      janMeanC: 2.4,
      julMeanC: 25.1,
      normalsElevM: 490,
      snowTendency: 0.14,
      wetTendency: 0.34,
      autumnWeight: 0.42,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.52, mist: 0.22, rain: 0.18, snow: 0.08 }
    }
  },
  'caspian-steppe': {
    region: 'kazakh-steppe',
    operator: 'KTZ Silk Road',
    trunkName: 'Trans-Kazakhstan Silk Road Mainline',
    climateZone: 'Eurasian Steppe',
    regionName: 'Caspian Shore & Kazakh Silk Road Steppe',
    corridorSubtitle: 'Silk Road Trunk · Vast Horizons & Tian Shan',
    continentBand: 'Central Asia',
    stationStyle: 'granite-terminal',
    houseColorHex: '#a3825c',
    baseTrackElevationM: 12.0,
    hillAmplitudeM: 38.0,
    bridgeVariant: 'steel-truss',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.12,
    landformAffinity: { woodland: 0.08, mountain: 0.14, marsh: 0.04, riverForest: 0.08, steppe: 0.62, coast: 0.04 },
    treeSpecies: [['tundra-pine', 0.44], ['silver-birch', 0.34], ['scots-pine', 0.22]],
    treeDensity: 0.34,
    climate: {
      janMeanC: -6.5,
      julMeanC: 27.5,
      normalsElevM: 130,
      snowTendency: 0.06,
      wetTendency: 0.16,
      autumnWeight: 0.42,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.72, mist: 0.14, rain: 0.10, snow: 0.04 }
    }
  },
  'lanxin-hsr': {
    region: 'hexi-desert',
    operator: 'China Railway HSR',
    trunkName: 'Lanxin High-Speed Railway (兰新高铁)',
    climateZone: 'Hexi Desert & Qilian Highland',
    regionName: 'Tian Shan & Hexi Corridor',
    corridorSubtitle: 'Lanxin HSR · Oasis Steppe & Qilian Peaks',
    continentBand: 'East Asia',
    stationStyle: 'cn-hsr-canopy',
    houseColorHex: '#9c8669',
    baseTrackElevationM: 18.6,
    hillAmplitudeM: 64.0,
    bridgeVariant: 'cable-stayed',
    mountainTunnel: true,
    snowShed: false,
    sinuosity: 1.14,
    landformAffinity: { woodland: 0.06, mountain: 0.38, marsh: 0.02, riverForest: 0.06, steppe: 0.48, coast: 0.0 },
    treeSpecies: [['tundra-pine', 0.48], ['scots-pine', 0.32], ['silver-birch', 0.20]],
    treeDensity: 0.32,
    climate: {
      janMeanC: -12.6,
      julMeanC: 23.7,
      normalsElevM: 935,
      snowTendency: 0.16,
      wetTendency: 0.14,
      autumnWeight: 0.34,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.74, mist: 0.12, rain: 0.06, snow: 0.08 }
    }
  },
  'yangtze-hsr': {
    region: 'central-china',
    operator: 'China Railway HSR',
    trunkName: 'Xulan–Yangtze High-Speed Corridor',
    climateZone: 'Subtropical Monsoon',
    regionName: 'Qinling Foothills & Yangtze Delta',
    corridorSubtitle: 'Yangtze HSR · River Bridges & Misty Hills',
    continentBand: 'East Asia',
    stationStyle: 'cn-hsr-canopy',
    houseColorHex: '#7d8388',
    baseTrackElevationM: 12.4,
    hillAmplitudeM: 42.0,
    bridgeVariant: 'cable-stayed',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.12,
    landformAffinity: { woodland: 0.24, mountain: 0.16, marsh: 0.18, riverForest: 0.32, steppe: 0.06, coast: 0.04 },
    treeSpecies: [['autumn-maple', 0.38], ['silver-birch', 0.34], ['scots-pine', 0.28]],
    treeDensity: 0.90,
    climate: {
      janMeanC: 4.0,
      julMeanC: 29.7,
      normalsElevM: 23,
      snowTendency: 0.0,
      wetTendency: 0.56,
      autumnWeight: 0.36,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.42, mist: 0.32, rain: 0.26, snow: 0.0 }
    }
  },
  'jinghu-hsr': {
    region: 'north-china-plain',
    operator: 'China Railway HSR',
    trunkName: 'Beijing–Shanghai HSR (京沪高铁)',
    climateZone: 'North China Plain',
    regionName: 'Jiangnan Canals & North China Plain',
    corridorSubtitle: 'Jinghu HSR · Elevated Viaducts & River Plains',
    continentBand: 'East Asia',
    stationStyle: 'cn-hsr-canopy',
    houseColorHex: '#7a8086',
    baseTrackElevationM: 11.4,
    hillAmplitudeM: 32.0,
    bridgeVariant: 'cable-stayed',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.12,
    landformAffinity: { woodland: 0.18, mountain: 0.08, marsh: 0.16, riverForest: 0.34, steppe: 0.24, coast: 0.0 },
    treeSpecies: [['silver-birch', 0.38], ['autumn-maple', 0.34], ['scots-pine', 0.28]],
    treeDensity: 0.82,
    climate: {
      janMeanC: 2.0,
      julMeanC: 28.0,
      normalsElevM: 20,
      snowTendency: 0.04,
      wetTendency: 0.38,
      autumnWeight: 0.50,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.52, mist: 0.26, rain: 0.18, snow: 0.04 }
    }
  },
  'northeast-hsr': {
    region: 'manchuria',
    operator: 'China Railway HSR',
    trunkName: 'Jingha–Heilongjiang HSR (京哈高铁)',
    climateZone: 'Manchurian Boreal',
    regionName: 'Liaodong Plains & Songhua Birch Taiga',
    corridorSubtitle: 'Jingha HSR · Snow-Dusted Birch & Steppe',
    continentBand: 'Northeast Asia',
    stationStyle: 'cn-hsr-canopy',
    houseColorHex: '#757d84',
    baseTrackElevationM: 12.6,
    hillAmplitudeM: 44.0,
    bridgeVariant: 'steel-truss',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.12,
    landformAffinity: { woodland: 0.30, mountain: 0.12, marsh: 0.12, riverForest: 0.22, steppe: 0.24, coast: 0.0 },
    treeSpecies: [['silver-birch', 0.44], ['nordic-spruce', 0.32], ['tundra-pine', 0.24]],
    treeDensity: 0.86,
    climate: {
      janMeanC: -11.0,
      julMeanC: 24.6,
      normalsElevM: 49,
      snowTendency: 0.72,
      wetTendency: 0.24,
      autumnWeight: 0.24,
      frozenWater: 0.35,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.44, mist: 0.14, rain: 0.04, snow: 0.38 }
    }
  },
  'amur-sakhalin': {
    region: 'russian-far-east',
    operator: 'RZD Far East',
    trunkName: 'Amur–Sakhalin Strait Line',
    climateZone: 'Far East Taiga',
    regionName: 'Amur Taiga & Sakhalin Coast',
    corridorSubtitle: 'Far East Mainline · Subsea Straits & Conifers',
    continentBand: 'Russian Far East',
    stationStyle: 'granite-terminal',
    houseColorHex: '#6a7478',
    baseTrackElevationM: 12.8,
    hillAmplitudeM: 52.0,
    bridgeVariant: 'steel-truss',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.12,
    landformAffinity: { woodland: 0.36, mountain: 0.18, marsh: 0.10, riverForest: 0.14, steppe: 0.02, coast: 0.20 },
    treeSpecies: [['nordic-spruce', 0.56], ['silver-birch', 0.26], ['tundra-pine', 0.18]],
    treeDensity: 0.96,
    climate: {
      janMeanC: -19.5,
      julMeanC: 21.0,
      normalsElevM: 72,
      snowTendency: 0.76,
      wetTendency: 0.36,
      autumnWeight: 0.14,
      frozenWater: 0.45,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.34, mist: 0.20, rain: 0.06, snow: 0.40 }
    }
  },
  'hokkaido-jp': {
    region: 'hokkaido',
    operator: 'JR Hokkaido',
    trunkName: 'Soya–Hakodate Mainline (宗谷本線)',
    climateZone: 'Hokkaido Maritime Snow',
    regionName: 'Hokkaido Volcanic Peaks & Snow Coast',
    corridorSubtitle: 'JR Hokkaido · Cedar Woods & Powder Snow',
    continentBand: 'East Asia',
    stationStyle: 'jp-concourse',
    houseColorHex: '#6c7682',
    baseTrackElevationM: 13.0,
    hillAmplitudeM: 56.0,
    bridgeVariant: 'steel-truss',
    mountainTunnel: true,
    snowShed: true,
    sinuosity: 1.12,
    landformAffinity: { woodland: 0.34, mountain: 0.26, marsh: 0.06, riverForest: 0.12, steppe: 0.02, coast: 0.20 },
    treeSpecies: [['nordic-spruce', 0.48], ['autumn-maple', 0.28], ['silver-birch', 0.24]],
    treeDensity: 0.98,
    climate: {
      janMeanC: -4.5,
      julMeanC: 19.5,
      normalsElevM: 10,
      snowTendency: 0.84,
      wetTendency: 0.44,
      autumnWeight: 0.16,
      frozenWater: 0.10,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.28, mist: 0.18, rain: 0.06, snow: 0.48 }
    }
  },
  'kolyma-wilderness': {
    region: 'subarctic-wild',
    operator: 'Trans-Bering Boreal',
    trunkName: 'Kamchatka–Chukotka Wilderness Corridor',
    climateZone: 'Subarctic Boreal Tundra',
    regionName: 'Kamchatka & Chukotka Wilderness',
    corridorSubtitle: 'Uninhabited Boreal Tundra · Volcanic Ridges',
    continentBand: 'Subarctic Siberia',
    stationStyle: 'alpine-halt',
    houseColorHex: '#5c666e',
    baseTrackElevationM: 16.0,
    hillAmplitudeM: 70.0,
    bridgeVariant: 'steel-truss',
    mountainTunnel: true,
    snowShed: true,
    sinuosity: 1.16,
    landformAffinity: { woodland: 0.22, mountain: 0.34, marsh: 0.10, riverForest: 0.08, steppe: 0.12, coast: 0.14 },
    treeSpecies: [['tundra-pine', 0.56], ['nordic-spruce', 0.30], ['silver-birch', 0.14]],
    treeDensity: 0.52,
    climate: {
      janMeanC: -16.0,
      julMeanC: 13.0,
      normalsElevM: 50,
      snowTendency: 0.94,
      wetTendency: 0.22,
      autumnWeight: 0.04,
      frozenWater: 0.85,
      auroraFactor: 0.86,
      weatherWeights: { clear: 0.46, mist: 0.14, rain: 0.0, snow: 0.40 }
    }
  },
  'bering-arctic': {
    region: 'subarctic-wild',
    operator: 'Bering Intercontinental',
    trunkName: 'Bering Strait Subsea Link',
    climateZone: 'Arctic Strait',
    regionName: 'Bering Strait & Seward Arctic Coast',
    corridorSubtitle: 'Arctic Subsea Bore · Aurora & Pack Ice',
    continentBand: 'Arctic Circle',
    stationStyle: 'alpine-halt',
    houseColorHex: '#505c68',
    baseTrackElevationM: 11.8,
    hillAmplitudeM: 52.0,
    bridgeVariant: 'steel-truss',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.05,
    landformAffinity: { woodland: 0.08, mountain: 0.24, marsh: 0.10, riverForest: 0.04, steppe: 0.14, coast: 0.40 },
    treeSpecies: [['tundra-pine', 0.64], ['nordic-spruce', 0.28], ['silver-birch', 0.08]],
    treeDensity: 0.34,
    climate: {
      janMeanC: -15.0,
      julMeanC: 7.5,
      normalsElevM: 10,
      snowTendency: 0.96,
      wetTendency: 0.20,
      autumnWeight: 0.0,
      frozenWater: 0.95,
      auroraFactor: 0.98,
      weatherWeights: { clear: 0.52, mist: 0.12, rain: 0.0, snow: 0.36 }
    }
  },
  'alaska-interior': {
    region: 'subarctic-wild',
    operator: 'Alaska Railroad',
    trunkName: 'Denali–Alaska Mainline',
    climateZone: 'Subarctic Alpine',
    regionName: 'Yukon Basin & Alaska Range',
    corridorSubtitle: 'Alaska Railroad · Denali Glaciers & Spruce',
    continentBand: 'Subarctic North America',
    stationStyle: 'alpine-halt',
    houseColorHex: '#6c4938',
    baseTrackElevationM: 16.5,
    hillAmplitudeM: 72.0,
    bridgeVariant: 'steel-truss',
    mountainTunnel: true,
    snowShed: true,
    sinuosity: 1.14,
    landformAffinity: { woodland: 0.34, mountain: 0.36, marsh: 0.08, riverForest: 0.14, steppe: 0.02, coast: 0.06 },
    treeSpecies: [['nordic-spruce', 0.62], ['tundra-pine', 0.22], ['silver-birch', 0.16]],
    treeDensity: 0.86,
    climate: {
      janMeanC: -19.0,
      julMeanC: 16.0,
      normalsElevM: 100,
      snowTendency: 0.90,
      wetTendency: 0.26,
      autumnWeight: 0.08,
      frozenWater: 0.72,
      auroraFactor: 0.92,
      weatherWeights: { clear: 0.44, mist: 0.16, rain: 0.02, snow: 0.38 }
    }
  },
  'yukon-wilderness': {
    region: 'subarctic-wild',
    operator: 'Yukon–BC Boreal',
    trunkName: 'Yukon–Stikine Coastal Rockies Corridor',
    climateZone: 'Boreal Rockies Wilderness',
    regionName: 'Yukon & Northern BC Wilderness',
    corridorSubtitle: 'Uninhabited Mountain Valleys · Glacial Rivers',
    continentBand: 'North America',
    stationStyle: 'alpine-halt',
    houseColorHex: '#694a39',
    baseTrackElevationM: 19.2,
    hillAmplitudeM: 78.0,
    bridgeVariant: 'steel-truss',
    mountainTunnel: true,
    snowShed: true,
    sinuosity: 1.16,
    landformAffinity: { woodland: 0.34, mountain: 0.44, marsh: 0.04, riverForest: 0.16, steppe: 0.02, coast: 0.0 },
    treeSpecies: [['nordic-spruce', 0.66], ['tundra-pine', 0.20], ['silver-birch', 0.14]],
    treeDensity: 0.94,
    climate: {
      janMeanC: -15.2,
      julMeanC: 14.3,
      normalsElevM: 706,
      snowTendency: 0.88,
      wetTendency: 0.28,
      autumnWeight: 0.10,
      frozenWater: 0.55,
      auroraFactor: 0.72,
      weatherWeights: { clear: 0.42, mist: 0.18, rain: 0.04, snow: 0.36 }
    }
  },
  'bc-rockies': {
    region: 'canadian-rockies',
    operator: 'VIA Rail / CN',
    trunkName: 'Canadian Rockies–Fraser Corridor',
    climateZone: 'Temperate Mountain',
    regionName: 'Canadian Rockies & Fraser Canyon',
    corridorSubtitle: 'VIA Canadian · Emerald Rivers & Cedar Peaks',
    continentBand: 'North America',
    stationStyle: 'na-brick-hub',
    houseColorHex: '#764d3b',
    baseTrackElevationM: 17.0,
    hillAmplitudeM: 74.0,
    bridgeVariant: 'steel-truss',
    mountainTunnel: true,
    snowShed: true,
    sinuosity: 1.15,
    landformAffinity: { woodland: 0.38, mountain: 0.36, marsh: 0.04, riverForest: 0.18, steppe: 0.0, coast: 0.04 },
    treeSpecies: [['nordic-spruce', 0.58], ['scots-pine', 0.26], ['silver-birch', 0.16]],
    treeDensity: 1.04,
    climate: {
      janMeanC: -7.9,
      julMeanC: 15.6,
      normalsElevM: 676,
      snowTendency: 0.46,
      wetTendency: 0.56,
      autumnWeight: 0.24,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.32, mist: 0.28, rain: 0.20, snow: 0.20 }
    }
  },
  'pacific-coast': {
    region: 'pacific-northwest',
    operator: 'Amtrak Cascades / Coast Starlight',
    trunkName: 'Pacific Northwest & Shasta Corridor',
    climateZone: 'Pacific Marine',
    regionName: 'Puget Sound, Cascades & California Coast',
    corridorSubtitle: 'Coast Starlight · Misty Pines & Bay Cliffs',
    continentBand: 'North America',
    stationStyle: 'na-brick-hub',
    houseColorHex: '#7d4b3b',
    baseTrackElevationM: 12.6,
    hillAmplitudeM: 54.0,
    bridgeVariant: 'steel-truss',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.12,
    landformAffinity: { woodland: 0.34, mountain: 0.18, marsh: 0.06, riverForest: 0.16, steppe: 0.04, coast: 0.22 },
    treeSpecies: [['nordic-spruce', 0.48], ['scots-pine', 0.32], ['autumn-maple', 0.20]],
    treeDensity: 0.98,
    climate: {
      janMeanC: 5.0,
      julMeanC: 20.5,
      normalsElevM: 10,
      snowTendency: 0.04,
      wetTendency: 0.62,
      autumnWeight: 0.22,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.38, mist: 0.32, rain: 0.28, snow: 0.02 }
    }
  },
  'sierra-zephyr': {
    region: 'great-basin-rockies',
    operator: 'Amtrak California Zephyr',
    trunkName: 'California Zephyr · Donner Pass & Rockies',
    climateZone: 'High Sierra & Great Basin',
    regionName: 'Sierra Nevada, Great Basin & Rocky Mountains',
    corridorSubtitle: 'California Zephyr · Alpine Passes & Canyons',
    continentBand: 'North America',
    stationStyle: 'alpine-halt',
    houseColorHex: '#8d5d43',
    baseTrackElevationM: 19.6,
    hillAmplitudeM: 76.0,
    bridgeVariant: 'stone-viaduct',
    mountainTunnel: true,
    snowShed: true,
    sinuosity: 1.16,
    landformAffinity: { woodland: 0.20, mountain: 0.42, marsh: 0.02, riverForest: 0.10, steppe: 0.26, coast: 0.0 },
    treeSpecies: [['scots-pine', 0.46], ['nordic-spruce', 0.34], ['autumn-maple', 0.20]],
    treeDensity: 0.72,
    climate: {
      janMeanC: 1.1,
      julMeanC: 24.0,
      normalsElevM: 1340,
      snowTendency: 0.48,
      wetTendency: 0.22,
      autumnWeight: 0.30,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.56, mist: 0.14, rain: 0.08, snow: 0.22 }
    }
  },
  'rockies-plains': {
    region: 'great-plains',
    operator: 'Amtrak California Zephyr',
    trunkName: 'California Zephyr · Great Plains',
    climateZone: 'Continental Prairie',
    regionName: 'Great Plains & Mississippi Valley',
    corridorSubtitle: 'California Zephyr · Golden Prairie & Rivers',
    continentBand: 'North America',
    stationStyle: 'na-brick-hub',
    houseColorHex: '#88563f',
    baseTrackElevationM: 11.0,
    hillAmplitudeM: 28.0,
    bridgeVariant: 'steel-truss',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.12,
    landformAffinity: { woodland: 0.14, mountain: 0.04, marsh: 0.10, riverForest: 0.24, steppe: 0.48, coast: 0.0 },
    treeSpecies: [['autumn-maple', 0.42], ['silver-birch', 0.32], ['scots-pine', 0.26]],
    treeDensity: 0.62,
    climate: {
      janMeanC: -4.5,
      julMeanC: 23.5,
      normalsElevM: 849,
      snowTendency: 0.10,
      wetTendency: 0.36,
      autumnWeight: 0.58,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.54, mist: 0.20, rain: 0.20, snow: 0.06 }
    }
  },
  'great-lakes-nec': {
    region: 'great-lakes',
    operator: 'Amtrak Lake Shore / Acela NEC',
    trunkName: 'Lake Shore Limited & Northeast Corridor',
    climateZone: 'Great Lakes & New England',
    regionName: 'Great Lakes, Hudson Valley & New England',
    corridorSubtitle: 'Northeast Corridor · Autumn Maples & Coast',
    continentBand: 'North America',
    stationStyle: 'na-brick-hub',
    houseColorHex: '#824034',
    baseTrackElevationM: 10.8,
    hillAmplitudeM: 42.0,
    bridgeVariant: 'steel-truss',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.12,
    landformAffinity: { woodland: 0.26, mountain: 0.08, marsh: 0.12, riverForest: 0.26, steppe: 0.04, coast: 0.24 },
    treeSpecies: [['autumn-maple', 0.54], ['scots-pine', 0.24], ['silver-birch', 0.22]],
    treeDensity: 0.96,
    climate: {
      janMeanC: -2.6,
      julMeanC: 23.3,
      normalsElevM: 200,
      snowTendency: 0.10,
      wetTendency: 0.48,
      autumnWeight: 0.78,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.44, mist: 0.24, rain: 0.26, snow: 0.06 }
    }
  },
  'maritime-atlantic': {
    region: 'maritimes',
    operator: 'Amtrak / VIA Ocean',
    trunkName: 'Maritime Atlantic & Newfoundland Line',
    climateZone: 'North Atlantic Maritime',
    regionName: 'Maine, Maritimes & Newfoundland Coast',
    corridorSubtitle: 'Atlantic Rail · Pine Headlands & Foggy Coves',
    continentBand: 'North America',
    stationStyle: 'na-brick-hub',
    houseColorHex: '#734a3c',
    baseTrackElevationM: 11.4,
    hillAmplitudeM: 48.0,
    bridgeVariant: 'steel-truss',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.12,
    landformAffinity: { woodland: 0.30, mountain: 0.12, marsh: 0.14, riverForest: 0.10, steppe: 0.02, coast: 0.32 },
    treeSpecies: [['nordic-spruce', 0.46], ['autumn-maple', 0.30], ['silver-birch', 0.24]],
    treeDensity: 0.92,
    climate: {
      janMeanC: -5.5,
      julMeanC: 19.5,
      normalsElevM: 50,
      snowTendency: 0.28,
      wetTendency: 0.66,
      autumnWeight: 0.44,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.28, mist: 0.36, rain: 0.24, snow: 0.12 }
    }
  },
  // Estimated subarctic transition to the exposed heath along the Koksoak.
  'nunavik': {
    region: 'north-atlantic',
    operator: 'Nunavik Rail',
    trunkName: 'Schefferville – Kuujjuaq',
    climateZone: 'Subarctic',
    regionName: 'Nunavik',
    corridorSubtitle: 'Labrador Trough · Koksoak estuary',
    continentBand: 'North America',
    stationStyle: 'alpine-halt',
    houseColorHex: '#617482',
    baseTrackElevationM: 11.8,
    hillAmplitudeM: 60,
    bridgeVariant: 'box-girder',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.16,
    landformAffinity: { woodland: 0, mountain: 0.49, marsh: 0.04, riverForest: 0, steppe: 0.09, coast: 0.38 },
    treeSpecies: [['tundra-pine', 1]],
    treeDensity: 0,
    climate: {
      janMeanC: -23, julMeanC: 12, normalsElevM: 39,
      snowTendency: 0.72, wetTendency: 0.54, autumnWeight: 0.10, frozenWater: 0.75, auroraFactor: 0.9,
      weatherWeights: { clear: 0.30, mist: 0.26, rain: 0.15, snow: 0.29 }
    }
  },
  // Estimated colder Baffin coast, using the treeless ground treatment from #974.
  'baffin-island': {
    region: 'north-atlantic',
    operator: 'Polar Corridor',
    trunkName: 'Kangirsuk – Qikiqtarjuaq',
    climateZone: 'Polar Tundra',
    regionName: 'Nunavik · Nunavut',
    corridorSubtitle: 'Akshayuk Pass · North Pangnirtung Fiord · Broughton Island',
    continentBand: 'North America',
    stationStyle: 'alpine-halt',
    houseColorHex: '#617482',
    baseTrackElevationM: 11.8,
    hillAmplitudeM: 60,
    bridgeVariant: 'box-girder',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.16,
    landformAffinity: { woodland: 0, mountain: 0.49, marsh: 0.04, riverForest: 0, steppe: 0.09, coast: 0.38 },
    treeSpecies: [['tundra-pine', 1]],
    treeDensity: 0,
    climate: {
      janMeanC: -26, julMeanC: 6, normalsElevM: 25,
      snowTendency: 0.72, wetTendency: 0.54, autumnWeight: 0.10, frozenWater: 0.75, auroraFactor: 0.9,
      weatherWeights: { clear: 0.30, mist: 0.26, rain: 0.15, snow: 0.29 }
    }
  },
  'greenland-arctic': {
    region: 'north-atlantic',
    operator: 'Polar Corridor',
    trunkName: 'Greenland Fjord & Glacier Line',
    climateZone: 'High-Arctic Maritime',
    regionName: 'North Atlantic Islands & Subsea Bores',
    corridorSubtitle: 'Glacial Fjords, Granite Scree & Aurora',
    continentBand: 'North Atlantic',
    stationStyle: 'alpine-halt',
    houseColorHex: '#b9382d',
    baseTrackElevationM: 12.0,
    hillAmplitudeM: 75.0,
    bridgeVariant: 'stone-viaduct',
    mountainTunnel: true,
    snowShed: false,
    sinuosity: 1.08,
    landformAffinity: { woodland: 0, mountain: 0.42, marsh: 0.02, riverForest: 0, steppe: 0.08, coast: 0.48 },
    treeSpecies: [['tundra-pine', 1.0]],
    treeDensity: 0,
    climate: {
      // Estimated coastal climate for the proposed Greenland line.
      janMeanC: -6.8,
      julMeanC: 6.5,
      normalsElevM: 20,
      snowTendency: 0.88,
      wetTendency: 0.65,
      autumnWeight: 0.02,
      frozenWater: 0.72,
      auroraFactor: 0.92,
      weatherWeights: { clear: 0.28, mist: 0.28, rain: 0.10, snow: 0.34 }
    }
  },
  'north-atlantic': {
    region: 'north-atlantic',
    operator: 'North Atlantic Subsea Rail',
    trunkName: 'Greenland–Iceland–Faroe Subsea Link',
    climateZone: 'Subarctic Maritime',
    regionName: 'North Atlantic Islands & Subsea Bores',
    corridorSubtitle: 'Island-Hopped Subsea Link · Basalt Cliffs & Aurora',
    continentBand: 'North Atlantic',
    stationStyle: 'granite-terminal',
    houseColorHex: '#4f5d68',
    baseTrackElevationM: 11.8,
    hillAmplitudeM: 60.0,
    bridgeVariant: 'stone-viaduct',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.05,
    landformAffinity: { woodland: 0.0, mountain: 0.36, marsh: 0.14, riverForest: 0.0, steppe: 0.10, coast: 0.40 },
    treeSpecies: [['tundra-pine', 1.0]],
    treeDensity: 0,
    climate: {
      janMeanC: 0.4,
      julMeanC: 10.6,
      normalsElevM: 20,
      snowTendency: 0.52,
      wetTendency: 0.78,
      autumnWeight: 0.10,
      frozenWater: 0.15,
      auroraFactor: 0.90,
      weatherWeights: { clear: 0.24, mist: 0.36, rain: 0.22, snow: 0.18 }
    }
  },
  'shetland-moorland': {
    region: 'britain',
    operator: 'Network Rail / ScotRail',
    trunkName: 'Faroe–Shetland Subsea Link',
    climateZone: 'North Atlantic Moorland',
    regionName: 'Shetland & Northern Isles',
    corridorSubtitle: 'UK Border Landing · Windswept Heather & Granite Cliffs',
    continentBand: 'Europe',
    stationStyle: 'granite-terminal',
    houseColorHex: '#5a6065',
    baseTrackElevationM: 11.6,
    hillAmplitudeM: 48.0,
    bridgeVariant: 'stone-viaduct',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.05,
    landformAffinity: { woodland: 0.0, mountain: 0.24, marsh: 0.30, riverForest: 0.0, steppe: 0.06, coast: 0.40 },
    treeSpecies: [['tundra-pine', 1.0]],
    treeDensity: 0,
    climate: {
      janMeanC: 3.9,
      julMeanC: 12.6,
      normalsElevM: 39,
      snowTendency: 0.12,
      wetTendency: 0.82,
      autumnWeight: 0.24,
      frozenWater: 0.0,
      auroraFactor: 0.65,
      weatherWeights: { clear: 0.22, mist: 0.42, rain: 0.32, snow: 0.04 }
    }
  },
  'caithness-highland': {
    region: 'britain',
    operator: 'ScotRail / Network Rail',
    trunkName: 'Far North Line',
    climateZone: 'Scottish Coastal Highland',
    regionName: 'Caithness & Far North Line',
    corridorSubtitle: 'Far North Line · Caithness Flagstone & Coastal Moor',
    continentBand: 'Europe',
    stationStyle: 'victorian-iron',
    houseColorHex: '#585c60',
    baseTrackElevationM: 11.6,
    hillAmplitudeM: 44.0,
    bridgeVariant: 'stone-viaduct',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.12,
    landformAffinity: { woodland: 0.04, mountain: 0.16, marsh: 0.30, riverForest: 0.06, steppe: 0.14, coast: 0.30 },
    treeSpecies: [['tundra-pine', 0.65], ['scots-pine', 0.35]],
    treeDensity: 0.25,
    climate: {
      janMeanC: 4.1,
      julMeanC: 14.0,
      normalsElevM: 25,
      snowTendency: 0.08,
      wetTendency: 0.78,
      autumnWeight: 0.28,
      frozenWater: 0.0,
      auroraFactor: 0.35,
      weatherWeights: { clear: 0.24, mist: 0.40, rain: 0.32, snow: 0.04 }
    }
  },
  'scotland-uk': {
    region: 'britain',
    operator: 'Network Rail / LNER',
    trunkName: 'Highland & East Coast Main Line',
    climateZone: 'British Maritime',
    regionName: 'Scottish Highlands & East Coast Main Line',
    corridorSubtitle: 'ECML · Misty Moors & Victorian Stone Viaducts',
    continentBand: 'Europe',
    stationStyle: 'victorian-iron',
    houseColorHex: '#4f5a63',
    baseTrackElevationM: 11.6,
    hillAmplitudeM: 50.0,
    bridgeVariant: 'stone-viaduct',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.12,
    landformAffinity: { woodland: 0.18, mountain: 0.16, marsh: 0.26, riverForest: 0.14, steppe: 0.06, coast: 0.20 },
    treeSpecies: [['scots-pine', 0.44], ['silver-birch', 0.38], ['nordic-spruce', 0.18]],
    treeDensity: 0.86,
    climate: {
      janMeanC: 4.2,
      julMeanC: 15.5,
      normalsElevM: 20,
      snowTendency: 0.06,
      wetTendency: 0.76,
      autumnWeight: 0.30,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.24, mist: 0.40, rain: 0.32, snow: 0.04 }
    }
  },
  'eurostar-france': {
    region: 'france',
    operator: 'Eurostar / SNCF TGV Lyria',
    trunkName: 'Channel Tunnel & LGV Sud-Est',
    climateZone: 'Western European Temperate',
    regionName: 'Channel Strait, Seine Plains & Burgundy',
    corridorSubtitle: 'Eurostar & TGV Lyria · Vineyards & Jura Hills',
    continentBand: 'Europe',
    stationStyle: 'paris-vault',
    houseColorHex: '#7d7870',
    baseTrackElevationM: 12.2,
    hillAmplitudeM: 44.0,
    bridgeVariant: 'stone-viaduct',
    mountainTunnel: false,
    snowShed: false,
    sinuosity: 1.12,
    landformAffinity: { woodland: 0.26, mountain: 0.12, marsh: 0.08, riverForest: 0.26, steppe: 0.10, coast: 0.18 },
    treeSpecies: [['silver-birch', 0.38], ['autumn-maple', 0.34], ['scots-pine', 0.28]],
    treeDensity: 0.94,
    climate: {
      janMeanC: 4.5,
      julMeanC: 19.5,
      normalsElevM: 50,
      snowTendency: 0.04,
      wetTendency: 0.48,
      autumnWeight: 0.46,
      frozenWater: 0.0,
      auroraFactor: 0.0,
      weatherWeights: { clear: 0.42, mist: 0.28, rain: 0.26, snow: 0.04 }
    }
  }
}

interface CompactStationRow {
  id: string
  name: string
  localName?: string
  country: string
  lat: number
  lon: number
  tz: number
  iana: string
  elevM: number
  profile: ProfileId
  region?: RegionId
  tier: StationTier
  anchor?: boolean
  /** Inbound leg kind (defaults to `'real-osm'`). */
  inKind?: LegKind
  /** Optional ordered engineering segments for the inbound leg (`[0, lengthM]`). */
  inSegments?: readonly CompactLegSegmentInput[]
  /** A surveyed bore beyond the distance-fit interval, anchored to the arrival stop. */
  arrivalBore?: { exitBeforeStopM: number; subseaBoreKm: number; bathymetryDepthM: number }
  /** Inbound special link label (e.g. `'Bering Strait Subsea Tunnel'`). */
  specialLink?: string
  hasPier?: boolean
  style?: StationStyle
  operator?: string
  trunk?: string
  /** Real January and July mean temperature (°C) at this station, where the profile's reference station is far off. */
  normals?: readonly [number, number]
  /** Dead-end station shorthand (equivalent to `reversal: 'terminus'`). */
  terminus?: boolean
  /** Reversal mode at this station: dead-end `'terminus'` or `'through-reverse'` (Keilbahnhof / wedge). */
  reversal?: ReversalMode
}

/**
 * Compact real-world 1:1 Global Railway Circuit (~190 stations, ~44,600 km real 1:1 distance):
 * - Preserves ALL 23 owner-approved anchor hubs (`anchor: true`) in exact Eastbound order,
 *   with `01 Zürich HB` strictly at index 0 (`stationDistanceM = 0`).
 * - Populated overland corridors average ~30–60 minutes between stops (~100–180 km at 180 km/h).
 * - Zero backtracking across China HSR (southern Yangtze arc Lanzhou -> Shanghai, northern Jinghu
 *   Shanghai -> Beijing) and US West Coast (Davis -> SFO -> Roseville -> Truckee).
 * - Uninhabited Kolyma/Chukotka & Yukon–BC wilderness corridors keep `settlementDensity === 0`.
 */
const COMPACT_STATIONS: readonly CompactStationRow[] = [
  // ── 1. Central & Southeast Europe (Zürich -> Wien -> Budapest -> İstanbul) ──────────────────
  { id: 'zurich-hb', name: 'Zürich HB', country: 'Switzerland', lat: 47.38, lon: 8.54, tz: 1, iana: 'Europe/Zurich', elevM: 408, profile: 'swiss-alps', tier: 'hub', anchor: true, trunk: 'LGV Sud-Est · TGV Lyria', terminus: true, reversal: 'terminus' },
  { id: 'sargans', name: 'Sargans', country: 'Switzerland', lat: 47.05, lon: 9.44, tz: 1, iana: 'Europe/Zurich', elevM: 482, profile: 'swiss-alps', tier: 'regional' },
  { id: 'innsbruck-hbf', name: 'Innsbruck Hbf', country: 'Austria', lat: 47.26, lon: 11.40, tz: 1, iana: 'Europe/Vienna', elevM: 582, profile: 'swiss-alps', tier: 'regional' },
  { id: 'salzburg-hbf', name: 'Salzburg Hbf', country: 'Austria', lat: 47.81, lon: 13.05, tz: 1, iana: 'Europe/Vienna', elevM: 424, profile: 'swiss-alps', tier: 'regional' },
  { id: 'linz-hbf', name: 'Linz Hbf', country: 'Austria', lat: 48.29, lon: 14.29, tz: 1, iana: 'Europe/Vienna', elevM: 266, profile: 'austria-danube', tier: 'regional' },
  { id: 'wien-hbf', name: 'Wien Hauptbahnhof', localName: 'Wien Hbf', country: 'Austria', lat: 48.19, lon: 16.38, tz: 1, iana: 'Europe/Vienna', elevM: 206, profile: 'austria-danube', tier: 'hub', anchor: true, trunk: 'Arlberg–Westbahn' },
  { id: 'gyor', name: 'Győr', country: 'Hungary', lat: 47.68, lon: 17.63, tz: 1, iana: 'Europe/Budapest', elevM: 121, profile: 'austria-danube', tier: 'regional' },
  { id: 'budapest-keleti', name: 'Budapest-Keleti', country: 'Hungary', lat: 47.50, lon: 19.08, tz: 1, iana: 'Europe/Budapest', elevM: 112, profile: 'austria-danube', tier: 'hub', anchor: true, trunk: 'Danube Mainline', terminus: true, reversal: 'terminus' },
  { id: 'szeged', name: 'Szeged', country: 'Hungary', lat: 46.24, lon: 20.14, tz: 1, iana: 'Europe/Budapest', elevM: 79, profile: 'balkan-orient', tier: 'regional', terminus: true, reversal: 'terminus' },
  { id: 'belgrade-centar', name: 'Belgrade Centar', country: 'Serbia', lat: 44.79, lon: 20.45, tz: 1, iana: 'Europe/Belgrade', elevM: 117, profile: 'balkan-orient', tier: 'regional' },
  { id: 'nis', name: 'Niš', country: 'Serbia', lat: 43.31, lon: 21.88, tz: 1, iana: 'Europe/Belgrade', elevM: 195, profile: 'balkan-orient', tier: 'regional' },
  { id: 'sofia-central', name: 'Sofia Central', country: 'Bulgaria', lat: 42.71, lon: 23.32, tz: 2, iana: 'Europe/Sofia', elevM: 550, profile: 'balkan-orient', tier: 'regional' },
  { id: 'plovdiv', name: 'Plovdiv', country: 'Bulgaria', lat: 42.13, lon: 24.74, tz: 2, iana: 'Europe/Sofia', elevM: 164, profile: 'balkan-orient', tier: 'regional' },
  { id: 'edirne', name: 'Edirne', country: 'Türkiye', lat: 41.67, lon: 26.57, tz: 3, iana: 'Europe/Istanbul', elevM: 42, profile: 'balkan-orient', tier: 'regional' },
  { id: 'istanbul-marmaray', name: 'İstanbul Marmaray', country: 'Türkiye', lat: 41.01, lon: 28.98, tz: 3, iana: 'Europe/Istanbul', elevM: 12, profile: 'balkan-orient', tier: 'hub', anchor: true, hasPier: true, operator: 'TCDD Marmaray', trunk: 'Balkan Orient Mainline' },

  // ── 2. Anatolia & Caucasus (İstanbul -> Tbilisi -> Baku) ────────────────────────────────────
  { id: 'izmit', name: 'İzmit', country: 'Türkiye', lat: 40.76, lon: 29.92, tz: 3, iana: 'Europe/Istanbul', elevM: 8, profile: 'anatolia-highland', tier: 'regional', inKind: 'subsea-tunnel', specialLink: 'Bosphorus Marmaray Subsea Tunnel', hasPier: true },
  { id: 'eskisehir', name: 'Eskişehir', country: 'Türkiye', lat: 39.78, lon: 30.51, tz: 3, iana: 'Europe/Istanbul', elevM: 792, profile: 'anatolia-highland', tier: 'regional' },
  { id: 'ankara-yht', name: 'Ankara YHT', country: 'Türkiye', lat: 39.94, lon: 32.84, tz: 3, iana: 'Europe/Istanbul', elevM: 850, profile: 'anatolia-highland', tier: 'hub' },
  { id: 'yozgat', name: 'Yozgat YHT', country: 'Türkiye', lat: 39.72, lon: 34.80, tz: 3, iana: 'Europe/Istanbul', elevM: 1280, profile: 'anatolia-highland', tier: 'regional' },
  { id: 'sivas', name: 'Sivas', country: 'Türkiye', lat: 39.74, lon: 37.00, tz: 3, iana: 'Europe/Istanbul', elevM: 1285, profile: 'anatolia-highland', tier: 'regional' },
  { id: 'erzincan', name: 'Erzincan', country: 'Türkiye', lat: 39.74, lon: 39.49, tz: 3, iana: 'Europe/Istanbul', elevM: 1185, profile: 'anatolia-highland', tier: 'regional' },
  { id: 'erzurum', name: 'Erzurum', country: 'Türkiye', lat: 39.91, lon: 41.27, tz: 3, iana: 'Europe/Istanbul', elevM: 1859, profile: 'anatolia-highland', tier: 'regional' },
  { id: 'kars', name: 'Kars', country: 'Türkiye', lat: 40.60, lon: 43.09, tz: 3, iana: 'Europe/Istanbul', elevM: 1768, profile: 'caucasus', tier: 'regional' },
  { id: 'akhalkalaki', name: 'Akhalkalaki', country: 'Georgia', lat: 41.41, lon: 43.49, tz: 4, iana: 'Asia/Tbilisi', elevM: 1705, profile: 'caucasus', tier: 'halt', style: 'alpine-halt' },
  { id: 'tbilisi-central', name: 'Tbilisi Central', country: 'Georgia', lat: 41.72, lon: 44.80, tz: 4, iana: 'Asia/Tbilisi', elevM: 454, profile: 'caucasus', tier: 'hub', anchor: true },
  { id: 'ganja', name: 'Ganja', country: 'Azerbaijan', lat: 40.71, lon: 46.36, tz: 4, iana: 'Asia/Baku', elevM: 408, profile: 'caucasus', tier: 'regional' },
  { id: 'kurdamir', name: 'Kurdamir', country: 'Azerbaijan', lat: 40.34, lon: 48.16, tz: 4, iana: 'Asia/Baku', elevM: 8, profile: 'caucasus', tier: 'regional' },
  { id: 'baku-central', name: 'Baku Central', country: 'Azerbaijan', lat: 40.38, lon: 49.85, tz: 4, iana: 'Asia/Baku', elevM: -24, profile: 'caucasus', tier: 'hub', hasPier: true, terminus: true, reversal: 'terminus' },

  // ── 3. Caspian Subsea & Kazakhstan Silk Road (Baku -> Aktau -> Almaty -> Khorgos) ──────────
  { id: 'aktau-port', name: 'Aktau Port', country: 'Kazakhstan', lat: 43.65, lon: 51.16, tz: 5, iana: 'Asia/Aqtau', elevM: -22, profile: 'caspian-steppe', tier: 'regional', inKind: 'subsea-tunnel', specialLink: 'Caspian Sea Subsea Tunnel', hasPier: true },
  { id: 'beyneu', name: 'Beyneu', country: 'Kazakhstan', lat: 45.32, lon: 55.20, tz: 5, iana: 'Asia/Aqtau', elevM: 16, profile: 'caspian-steppe', tier: 'regional', reversal: 'through-reverse' },
  { id: 'shalkar', name: 'Shalkar', country: 'Kazakhstan', lat: 47.83, lon: 59.60, tz: 5, iana: 'Asia/Aqtobe', elevM: 170, profile: 'caspian-steppe', tier: 'regional' },
  { id: 'aral', name: 'Aral', country: 'Kazakhstan', lat: 46.80, lon: 61.67, tz: 5, iana: 'Asia/Qyzylorda', elevM: 58, profile: 'caspian-steppe', tier: 'regional' },
  { id: 'kazaly', name: 'Kazaly', country: 'Kazakhstan', lat: 45.85, lon: 62.15, tz: 5, iana: 'Asia/Qyzylorda', elevM: 64, profile: 'caspian-steppe', tier: 'regional' },
  { id: 'kyzylorda', name: 'Kyzylorda', country: 'Kazakhstan', lat: 44.85, lon: 65.50, tz: 5, iana: 'Asia/Qyzylorda', elevM: 126, profile: 'caspian-steppe', tier: 'regional' },
  { id: 'turkistan', name: 'Turkistan', country: 'Kazakhstan', lat: 43.30, lon: 68.25, tz: 5, iana: 'Asia/Almaty', elevM: 221, profile: 'caspian-steppe', tier: 'regional' },
  { id: 'shymkent', name: 'Shymkent', country: 'Kazakhstan', lat: 42.32, lon: 69.60, tz: 5, iana: 'Asia/Almaty', elevM: 506, profile: 'caspian-steppe', tier: 'regional' },
  { id: 'taraz', name: 'Taraz', country: 'Kazakhstan', lat: 42.90, lon: 71.37, tz: 5, iana: 'Asia/Almaty', elevM: 610, profile: 'caspian-steppe', tier: 'regional' },
  { id: 'shu', name: 'Shu', country: 'Kazakhstan', lat: 43.60, lon: 73.76, tz: 5, iana: 'Asia/Almaty', elevM: 462, profile: 'caspian-steppe', tier: 'regional' },
  { id: 'almaty-2', name: 'Almaty-2', country: 'Kazakhstan', lat: 43.27, lon: 76.94, tz: 5, iana: 'Asia/Almaty', elevM: 768, profile: 'caspian-steppe', tier: 'hub', anchor: true },
  { id: 'altynkol-khorgos', name: 'Altynkol / Khorgos', country: 'Kazakhstan', lat: 44.20, lon: 80.38, tz: 5, iana: 'Asia/Almaty', elevM: 575, profile: 'caspian-steppe', tier: 'regional' },

  // ── 4. China HSR: Lanxin (Khorgos -> Lanzhou) — All Asia/Shanghai UTC+8 ─────────────────────
  { id: 'yining', name: 'Yining', localName: '伊宁站', country: 'China', lat: 43.96, lon: 81.33, tz: 8, iana: 'Asia/Shanghai', elevM: 650, profile: 'lanxin-hsr', tier: 'regional' },
  { id: 'kuitun', name: 'Kuitun', localName: '奎屯站', country: 'China', lat: 44.43, lon: 84.90, tz: 8, iana: 'Asia/Shanghai', elevM: 465, profile: 'lanxin-hsr', tier: 'regional' },
  { id: 'shihezi', name: 'Shihezi', localName: '石河子站', country: 'China', lat: 44.30, lon: 86.08, tz: 8, iana: 'Asia/Shanghai', elevM: 452, profile: 'lanxin-hsr', tier: 'regional' },
  { id: 'urumqi', name: 'Ürümqi', localName: '乌鲁木齐站', country: 'China', lat: 43.83, lon: 87.53, tz: 8, iana: 'Asia/Shanghai', elevM: 820, profile: 'lanxin-hsr', tier: 'hub' },
  { id: 'turpan-north', name: 'Turpan North', localName: '吐鲁番北站', country: 'China', lat: 42.99, lon: 89.18, tz: 8, iana: 'Asia/Shanghai', elevM: 34, profile: 'lanxin-hsr', tier: 'regional' },
  { id: 'hami', name: 'Hami', localName: '哈密站', country: 'China', lat: 42.84, lon: 93.51, tz: 8, iana: 'Asia/Shanghai', elevM: 738, profile: 'lanxin-hsr', tier: 'regional' },
  { id: 'liuyuan-south', name: 'Liuyuan South', localName: '柳园南站', country: 'China', lat: 41.15, lon: 95.52, tz: 8, iana: 'Asia/Shanghai', elevM: 1620, profile: 'lanxin-hsr', tier: 'regional' },
  { id: 'jiayuguan-south', name: 'Jiayuguan South', localName: '嘉峪关南站', country: 'China', lat: 39.77, lon: 98.29, tz: 8, iana: 'Asia/Shanghai', elevM: 1665, profile: 'lanxin-hsr', tier: 'regional' },
  { id: 'zhangye-west', name: 'Zhangye West', localName: '张掖西站', country: 'China', lat: 38.94, lon: 100.41, tz: 8, iana: 'Asia/Shanghai', elevM: 1475, profile: 'lanxin-hsr', tier: 'regional' },
  { id: 'xining', name: 'Xining', localName: '西宁站', country: 'China', lat: 36.62, lon: 101.81, tz: 8, iana: 'Asia/Shanghai', elevM: 2261, profile: 'lanxin-hsr', tier: 'hub' },
  { id: 'lanzhou-west', name: 'Lanzhou West', localName: '兰州西站', country: 'China', lat: 36.07, lon: 103.75, tz: 8, iana: 'Asia/Shanghai', elevM: 1528, profile: 'lanxin-hsr', tier: 'hub', anchor: true },

  // ── 5. China HSR: Southern Yangtze Arc (Lanzhou -> Shanghai, zero overlap with Jinghu!) ─────
  { id: 'dingxi-north', name: 'Dingxi North', localName: '定西北站', country: 'China', lat: 35.60, lon: 104.60, tz: 8, iana: 'Asia/Shanghai', elevM: 1898, profile: 'yangtze-hsr', tier: 'regional' },
  { id: 'tianshui-south', name: 'Tianshui South', localName: '天水南站', country: 'China', lat: 34.56, lon: 105.87, tz: 8, iana: 'Asia/Shanghai', elevM: 1120, profile: 'yangtze-hsr', tier: 'regional' },
  { id: 'baoji-south', name: 'Baoji South', localName: '宝鸡南站', country: 'China', lat: 34.34, lon: 107.17, tz: 8, iana: 'Asia/Shanghai', elevM: 605, profile: 'yangtze-hsr', tier: 'regional' },
  { id: 'xian-north', name: "Xi'an North", localName: '西安北站', country: 'China', lat: 34.38, lon: 108.94, tz: 8, iana: 'Asia/Shanghai', elevM: 386, profile: 'yangtze-hsr', tier: 'hub' },
  { id: 'shiyan-east', name: 'Shiyan East', localName: '十堰东站', country: 'China', lat: 32.63, lon: 110.85, tz: 8, iana: 'Asia/Shanghai', elevM: 268, profile: 'yangtze-hsr', tier: 'regional' },
  { id: 'xiangyang-east', name: 'Xiangyang East', localName: '襄阳东站', country: 'China', lat: 32.06, lon: 112.26, tz: 8, iana: 'Asia/Shanghai', elevM: 74, profile: 'yangtze-hsr', tier: 'regional' },
  { id: 'wuhan', name: 'Wuhan', localName: '武汉站', country: 'China', lat: 30.61, lon: 114.42, tz: 8, iana: 'Asia/Shanghai', elevM: 31, profile: 'yangtze-hsr', tier: 'hub' },
  { id: 'jinzhai', name: 'Jinzhai', localName: '金寨站', country: 'China', lat: 31.73, lon: 115.94, tz: 8, iana: 'Asia/Shanghai', elevM: 112, profile: 'yangtze-hsr', tier: 'regional' },
  { id: 'hefei-south', name: 'Hefei South', localName: '合肥南站', country: 'China', lat: 31.80, lon: 117.29, tz: 8, iana: 'Asia/Shanghai', elevM: 34, profile: 'yangtze-hsr', tier: 'hub' },
  { id: 'wuhu', name: 'Wuhu', localName: '芜湖站', country: 'China', lat: 31.35, lon: 118.39, tz: 8, iana: 'Asia/Shanghai', elevM: 14, profile: 'yangtze-hsr', region: 'jiangnan', tier: 'regional' },
  { id: 'hangzhou-east', name: 'Hangzhou East', localName: '杭州东站', country: 'China', lat: 30.29, lon: 120.21, tz: 8, iana: 'Asia/Shanghai', elevM: 12, profile: 'yangtze-hsr', region: 'jiangnan', tier: 'hub' },
  { id: 'shanghai-hongqiao', name: 'Shanghai Hongqiao', localName: '上海虹桥站', country: 'China', lat: 31.19, lon: 121.32, tz: 8, iana: 'Asia/Shanghai', elevM: 8, profile: 'yangtze-hsr', region: 'jiangnan', tier: 'hub', anchor: true },

  // ── 6. China HSR: Jinghu (Shanghai -> Beijing) ──────────────────────────────────────────────
  { id: 'suzhou-north', name: 'Suzhou North', localName: '苏州北站', country: 'China', lat: 31.42, lon: 120.64, tz: 8, iana: 'Asia/Shanghai', elevM: 7, profile: 'jinghu-hsr', region: 'jiangnan', tier: 'regional' },
  { id: 'changzhou-north', name: 'Changzhou North', localName: '常州北站', country: 'China', lat: 31.86, lon: 119.95, tz: 8, iana: 'Asia/Shanghai', elevM: 10, profile: 'jinghu-hsr', region: 'jiangnan', tier: 'regional' },
  { id: 'nanjing-south', name: 'Nanjing South', localName: '南京南站', country: 'China', lat: 31.97, lon: 118.80, tz: 8, iana: 'Asia/Shanghai', elevM: 22, profile: 'jinghu-hsr', region: 'jiangnan', tier: 'hub' },
  { id: 'bengbu-south', name: 'Bengbu South', localName: '蚌埠南站', country: 'China', lat: 32.90, lon: 117.44, tz: 8, iana: 'Asia/Shanghai', elevM: 24, profile: 'jinghu-hsr', tier: 'regional' },
  { id: 'xuzhou-east', name: 'Xuzhou East', localName: '徐州东站', country: 'China', lat: 34.27, lon: 117.30, tz: 8, iana: 'Asia/Shanghai', elevM: 36, profile: 'jinghu-hsr', tier: 'regional' },
  { id: 'qufu-east', name: 'Qufu East', localName: '曲阜东站', country: 'China', lat: 35.56, lon: 117.07, tz: 8, iana: 'Asia/Shanghai', elevM: 68, profile: 'jinghu-hsr', tier: 'regional' },
  { id: 'jinan-west', name: 'Jinan West', localName: '济南西站', country: 'China', lat: 36.67, lon: 116.89, tz: 8, iana: 'Asia/Shanghai', elevM: 32, profile: 'jinghu-hsr', tier: 'hub' },
  { id: 'dezhou-east', name: 'Dezhou East', localName: '德州东站', country: 'China', lat: 37.45, lon: 116.45, tz: 8, iana: 'Asia/Shanghai', elevM: 22, profile: 'jinghu-hsr', tier: 'regional' },
  { id: 'tianjin-south', name: 'Tianjin South', localName: '天津南站', country: 'China', lat: 39.06, lon: 117.06, tz: 8, iana: 'Asia/Shanghai', elevM: 9, profile: 'jinghu-hsr', tier: 'regional' },
  { id: 'beijing-south', name: 'Beijing South', localName: '北京南站', country: 'China', lat: 39.87, lon: 116.38, tz: 8, iana: 'Asia/Shanghai', elevM: 44, profile: 'jinghu-hsr', tier: 'hub', anchor: true },

  // ── 7. China HSR: Jingha & Northeast (Beijing -> Harbin -> Khabarovsk) ──────────────────────
  { id: 'tangshan', name: 'Tangshan', localName: '唐山站', country: 'China', lat: 39.63, lon: 118.12, tz: 8, iana: 'Asia/Shanghai', elevM: 28, profile: 'northeast-hsr', region: 'north-china-plain', tier: 'regional' },
  { id: 'qinhuangdao', name: 'Qinhuangdao', localName: '秦皇岛站', country: 'China', lat: 39.96, lon: 119.59, tz: 8, iana: 'Asia/Shanghai', elevM: 16, profile: 'northeast-hsr', region: 'north-china-plain', tier: 'regional' },
  { id: 'jinzhou-south', name: 'Jinzhou South', localName: '锦州南站', country: 'China', lat: 41.05, lon: 121.14, tz: 8, iana: 'Asia/Shanghai', elevM: 34, profile: 'northeast-hsr', tier: 'regional' },
  { id: 'shenyang-north', name: 'Shenyang North', localName: '沈阳北站', country: 'China', lat: 41.82, lon: 123.43, tz: 8, iana: 'Asia/Shanghai', elevM: 52, profile: 'northeast-hsr', tier: 'hub' },
  { id: 'siping-east', name: 'Siping East', localName: '四平东站', country: 'China', lat: 43.17, lon: 124.42, tz: 8, iana: 'Asia/Shanghai', elevM: 168, profile: 'northeast-hsr', tier: 'regional' },
  { id: 'changchun-west', name: 'Changchun West', localName: '长春西站', country: 'China', lat: 43.88, lon: 125.21, tz: 8, iana: 'Asia/Shanghai', elevM: 214, profile: 'northeast-hsr', tier: 'hub' },
  { id: 'fuyu-north', name: 'Fuyu North', localName: '扶余北站', country: 'China', lat: 44.98, lon: 126.05, tz: 8, iana: 'Asia/Shanghai', elevM: 175, profile: 'northeast-hsr', tier: 'regional' },
  { id: 'harbin-west', name: 'Harbin West', localName: '哈尔滨西站', country: 'China', lat: 45.71, lon: 126.57, tz: 8, iana: 'Asia/Shanghai', elevM: 142, profile: 'northeast-hsr', tier: 'hub', anchor: true },
  { id: 'mudanjiang', name: 'Mudanjiang', localName: '牡丹江站', country: 'China', lat: 44.59, lon: 129.60, tz: 8, iana: 'Asia/Shanghai', elevM: 242, profile: 'northeast-hsr', tier: 'regional' },
  { id: 'jiamusi', name: 'Jiamusi', localName: '佳木斯站', country: 'China', lat: 46.80, lon: 130.36, tz: 8, iana: 'Asia/Shanghai', elevM: 82, profile: 'northeast-hsr', tier: 'regional' },
  { id: 'fuyuan', name: 'Fuyuan', localName: '抚远站', country: 'China', lat: 48.36, lon: 134.29, tz: 8, iana: 'Asia/Shanghai', elevM: 48, profile: 'northeast-hsr', tier: 'regional' },
  { id: 'khabarovsk-1', name: 'Khabarovsk-1', country: 'Russia', lat: 48.49, lon: 135.07, tz: 10, iana: 'Asia/Vladivostok', elevM: 76, profile: 'amur-sakhalin', tier: 'hub', anchor: true },

  // ── 8. Far East & Hokkaido (Khabarovsk -> Sapporo) ──────────────────────────────────────────
  { id: 'komsomolsk-amur', name: 'Komsomolsk-on-Amur', country: 'Russia', lat: 50.55, lon: 137.00, tz: 10, iana: 'Asia/Vladivostok', elevM: 42, profile: 'amur-sakhalin', tier: 'regional' },
  { id: 'vanino-portal', name: 'Vanino Portal', country: 'Russia', lat: 49.09, lon: 140.26, tz: 10, iana: 'Asia/Vladivostok', elevM: 28, profile: 'amur-sakhalin', tier: 'regional', hasPier: true },
  { id: 'kholmsk', name: 'Kholmsk', country: 'Russia', lat: 47.05, lon: 142.05, tz: 11, iana: 'Asia/Sakhalin', elevM: 18, profile: 'amur-sakhalin', tier: 'regional', inKind: 'subsea-tunnel', specialLink: 'Tartary Strait Subsea Tunnel', hasPier: true },
  { id: 'yuzhno-sakhalinsk', name: 'Yuzhno-Sakhalinsk', country: 'Russia', lat: 46.96, lon: 142.73, tz: 11, iana: 'Asia/Sakhalin', elevM: 64, profile: 'amur-sakhalin', tier: 'regional' },
  { id: 'wakkanai', name: 'Wakkanai', localName: '稚内駅', country: 'Japan', lat: 45.41, lon: 141.68, tz: 9, iana: 'Asia/Tokyo', elevM: 7, profile: 'hokkaido-jp', tier: 'regional', inKind: 'subsea-tunnel', specialLink: 'Soya Strait Subsea Tunnel', hasPier: true },
  { id: 'asahikawa', name: 'Asahikawa', localName: '旭川駅', country: 'Japan', lat: 43.76, lon: 142.36, tz: 9, iana: 'Asia/Tokyo', elevM: 114, profile: 'hokkaido-jp', tier: 'regional' },
  { id: 'sapporo-station', name: 'Sapporo Station', localName: '札幌駅', country: 'Japan', lat: 43.07, lon: 141.35, tz: 9, iana: 'Asia/Tokyo', elevM: 26, profile: 'hokkaido-jp', tier: 'hub', anchor: true },

  // ── 9. Uninhabited Kolyma/Chukotka Wilderness (Sapporo -> Anadyr) ───────────────────────────
  { id: 'abashiri', name: 'Abashiri', localName: '網走駅', country: 'Japan', lat: 44.02, lon: 144.25, tz: 9, iana: 'Asia/Tokyo', elevM: 12, profile: 'hokkaido-jp', tier: 'regional', hasPier: true },
  { id: 'kuril-north-portal', name: 'Kuril North Portal', country: 'Russia', lat: 45.55, lon: 148.85, tz: 11, iana: 'Asia/Sakhalin', elevM: 24, profile: 'kolyma-wilderness', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'petropavlovsk-kam', name: 'Petropavlovsk-Kamchatsky', country: 'Russia', lat: 53.02, lon: 158.65, tz: 12, iana: 'Asia/Kamchatka', elevM: 64, profile: 'kolyma-wilderness', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'milkovo-halt', name: 'Milkovo Halt', country: 'Russia', lat: 54.70, lon: 158.62, tz: 12, iana: 'Asia/Kamchatka', elevM: 162, profile: 'kolyma-wilderness', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'klyuchi-boreal', name: 'Klyuchi Boreal Halt', country: 'Russia', lat: 56.32, lon: 160.85, tz: 12, iana: 'Asia/Kamchatka', elevM: 32, profile: 'kolyma-wilderness', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'palana-halt', name: 'Palana Halt', country: 'Russia', lat: 59.09, lon: 159.95, tz: 12, iana: 'Asia/Kamchatka', elevM: 28, profile: 'kolyma-wilderness', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'tilichiki-halt', name: 'Tilichiki Halt', country: 'Russia', lat: 60.43, lon: 166.10, tz: 12, iana: 'Asia/Kamchatka', elevM: 18, profile: 'kolyma-wilderness', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'beringovsky-halt', name: 'Beringovsky Halt', country: 'Russia', lat: 63.06, lon: 179.35, tz: 12, iana: 'Asia/Anadyr', elevM: 22, profile: 'kolyma-wilderness', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'anadyr-boreal', name: 'Anadyr Boreal Halt', country: 'Russia', lat: 64.73, lon: 177.50, tz: 12, iana: 'Asia/Anadyr', elevM: 34, profile: 'kolyma-wilderness', tier: 'halt', anchor: true, inKind: 'wilderness-overland' },

  // ── 10. Bering Strait Subsea & Alaska (Anadyr -> Anchorage) ─────────────────────────────────
  { id: 'provideniya-portal', name: 'Provideniya Portal', country: 'Russia', lat: 65.58, lon: -170.95, tz: 12, iana: 'Asia/Anadyr', elevM: 18, profile: 'bering-arctic', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'wales-nome-portal', name: 'Wales / Nome Portal', country: 'USA', lat: 65.61, lon: -168.09, tz: -9, iana: 'America/Nome', elevM: 14, profile: 'bering-arctic', tier: 'halt', inKind: 'subsea-tunnel', specialLink: 'Bering Strait Subsea Tunnel' },
  { id: 'galena-halt', name: 'Galena Halt', country: 'USA', lat: 64.73, lon: -156.93, tz: -9, iana: 'America/Anchorage', elevM: 46, profile: 'alaska-interior', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'fairbanks-depot', name: 'Fairbanks Depot', country: 'USA', lat: 64.84, lon: -147.72, tz: -9, iana: 'America/Anchorage', elevM: 136, profile: 'alaska-interior', tier: 'regional' },
  { id: 'denali-park-halt', name: 'Denali Park Halt', country: 'USA', lat: 63.73, lon: -148.89, tz: -9, iana: 'America/Anchorage', elevM: 527, profile: 'alaska-interior', tier: 'halt' },
  { id: 'talkeetna-halt', name: 'Talkeetna Halt', country: 'USA', lat: 62.32, lon: -150.11, tz: -9, iana: 'America/Anchorage', elevM: 106, profile: 'alaska-interior', tier: 'halt' },
  { id: 'anchorage-depot', name: 'Anchorage Depot', country: 'USA', lat: 61.22, lon: -149.89, tz: -9, iana: 'America/Anchorage', elevM: 31, profile: 'alaska-interior', tier: 'regional', anchor: true, hasPier: true },

  // ── 11. Uninhabited Yukon–BC Coastal Rockies (Anchorage -> Vancouver) ───────────────────────
  { id: 'glennallen-halt', name: 'Glennallen Halt', country: 'USA', lat: 62.11, lon: -145.54, tz: -9, iana: 'America/Anchorage', elevM: 436, profile: 'yukon-wilderness', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'tok-junction-halt', name: 'Tok Junction Halt', country: 'USA', lat: 63.34, lon: -142.99, tz: -9, iana: 'America/Anchorage', elevM: 498, profile: 'yukon-wilderness', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'haines-junction-halt', name: 'Haines Junction Halt', country: 'Canada', lat: 60.75, lon: -137.51, tz: -7, iana: 'America/Whitehorse', elevM: 596, profile: 'yukon-wilderness', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'whitehorse-depot', name: 'Whitehorse Depot', country: 'Canada', lat: 60.72, lon: -135.05, tz: -7, iana: 'America/Whitehorse', elevM: 640, profile: 'yukon-wilderness', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'teslin-lake-halt', name: 'Teslin Lake Halt', country: 'Canada', lat: 60.17, lon: -132.72, tz: -7, iana: 'America/Whitehorse', elevM: 685, profile: 'yukon-wilderness', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'watson-lake-halt', name: 'Watson Lake Halt', country: 'Canada', lat: 60.06, lon: -128.71, tz: -7, iana: 'America/Whitehorse', elevM: 686, profile: 'yukon-wilderness', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'dease-lake-halt', name: 'Dease Lake Halt', country: 'Canada', lat: 58.44, lon: -130.00, tz: -8, iana: 'America/Vancouver', elevM: 816, profile: 'yukon-wilderness', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'smithers', name: 'Smithers', country: 'Canada', lat: 54.78, lon: -127.17, tz: -8, iana: 'America/Vancouver', elevM: 495, profile: 'yukon-wilderness', tier: 'halt', inKind: 'wilderness-overland' },
  { id: 'prince-george', name: 'Prince George', country: 'Canada', lat: 53.91, lon: -122.75, tz: -8, iana: 'America/Vancouver', elevM: 575, profile: 'bc-rockies', tier: 'regional' },
  { id: 'jasper', name: 'Jasper', country: 'Canada', lat: 52.87, lon: -118.08, tz: -7, iana: 'America/Edmonton', elevM: 1062, profile: 'bc-rockies', tier: 'regional', style: 'alpine-halt' },
  { id: 'kamloops', name: 'Kamloops', country: 'Canada', lat: 50.68, lon: -120.33, tz: -8, iana: 'America/Vancouver', elevM: 345, profile: 'bc-rockies', tier: 'regional' },
  { id: 'vancouver-pacific', name: 'Vancouver Pacific Central', country: 'Canada', lat: 49.27, lon: -123.10, tz: -8, iana: 'America/Vancouver', elevM: 14, profile: 'bc-rockies', region: 'pacific-northwest', tier: 'hub', anchor: true, hasPier: true, normals: [4.1, 18.0] },

  // ── 12. North America Pacific Coast (Vancouver -> Seattle -> SFO, zero backtracking!) ───────
  { id: 'bellingham', name: 'Bellingham', country: 'USA', lat: 48.72, lon: -122.51, tz: -8, iana: 'America/Los_Angeles', elevM: 12, profile: 'pacific-coast', tier: 'regional', hasPier: true },
  { id: 'seattle-king-street', name: 'Seattle King Street', country: 'USA', lat: 47.60, lon: -122.33, tz: -8, iana: 'America/Los_Angeles', elevM: 11, profile: 'pacific-coast', tier: 'hub', anchor: true, hasPier: true },
  { id: 'centralia', name: 'Centralia', country: 'USA', lat: 46.72, lon: -122.95, tz: -8, iana: 'America/Los_Angeles', elevM: 57, profile: 'pacific-coast', tier: 'regional' },
  { id: 'portland-union', name: 'Portland Union', country: 'USA', lat: 45.53, lon: -122.68, tz: -8, iana: 'America/Los_Angeles', elevM: 15, profile: 'pacific-coast', tier: 'hub' },
  { id: 'eugene', name: 'Eugene', country: 'USA', lat: 44.06, lon: -123.09, tz: -8, iana: 'America/Los_Angeles', elevM: 131, profile: 'pacific-coast', tier: 'regional' },
  { id: 'klamath-falls', name: 'Klamath Falls', country: 'USA', lat: 42.22, lon: -121.77, tz: -8, iana: 'America/Los_Angeles', elevM: 1249, profile: 'pacific-coast', region: 'california-sierra', tier: 'regional' },
  { id: 'dunsmuir', name: 'Dunsmuir', country: 'USA', lat: 41.21, lon: -122.27, tz: -8, iana: 'America/Los_Angeles', elevM: 698, profile: 'pacific-coast', region: 'california-sierra', tier: 'halt', style: 'alpine-halt' },
  { id: 'redding', name: 'Redding', country: 'USA', lat: 40.58, lon: -122.39, tz: -8, iana: 'America/Los_Angeles', elevM: 170, profile: 'pacific-coast', region: 'california-sierra', tier: 'regional' },
  { id: 'chico', name: 'Chico', country: 'USA', lat: 39.72, lon: -121.85, tz: -8, iana: 'America/Los_Angeles', elevM: 60, profile: 'pacific-coast', region: 'california-sierra', tier: 'regional' },
  { id: 'davis', name: 'Davis', country: 'USA', lat: 38.54, lon: -121.74, tz: -8, iana: 'America/Los_Angeles', elevM: 16, profile: 'pacific-coast', region: 'california-sierra', tier: 'regional' },
  { id: 'san-francisco-bay', name: 'San Francisco Bay (SFO)', country: 'USA', lat: 37.84, lon: -122.29, tz: -8, iana: 'America/Los_Angeles', elevM: 6, profile: 'pacific-coast', region: 'california-sierra', tier: 'hub', anchor: true, hasPier: true },

  // ── 13. California Zephyr (SFO -> Truckee -> Chicago) ───────────────────────────────────────
  { id: 'roseville', name: 'Roseville', country: 'USA', lat: 38.75, lon: -121.29, tz: -8, iana: 'America/Los_Angeles', elevM: 50, profile: 'sierra-zephyr', region: 'california-sierra', tier: 'regional', style: 'na-brick-hub' },
  { id: 'truckee-sierra', name: 'Truckee Sierra Halt', country: 'USA', lat: 39.33, lon: -120.18, tz: -8, iana: 'America/Los_Angeles', elevM: 1773, profile: 'sierra-zephyr', region: 'california-sierra', tier: 'halt', anchor: true },
  { id: 'reno', name: 'Reno', country: 'USA', lat: 39.53, lon: -119.81, tz: -8, iana: 'America/Los_Angeles', elevM: 1373, profile: 'sierra-zephyr', region: 'california-sierra', tier: 'regional', style: 'na-brick-hub' },
  { id: 'winnemucca', name: 'Winnemucca', country: 'USA', lat: 40.97, lon: -117.74, tz: -8, iana: 'America/Los_Angeles', elevM: 1310, profile: 'sierra-zephyr', tier: 'regional' },
  { id: 'elko', name: 'Elko', country: 'USA', lat: 40.83, lon: -115.76, tz: -8, iana: 'America/Los_Angeles', elevM: 1544, profile: 'sierra-zephyr', tier: 'regional' },
  { id: 'wendover', name: 'Wendover', country: 'USA', lat: 40.74, lon: -114.04, tz: -7, iana: 'America/Denver', elevM: 1291, profile: 'sierra-zephyr', tier: 'halt' },
  { id: 'salt-lake-city', name: 'Salt Lake City', country: 'USA', lat: 40.76, lon: -111.91, tz: -7, iana: 'America/Denver', elevM: 1288, profile: 'sierra-zephyr', tier: 'hub', style: 'na-brick-hub' },
  { id: 'helper', name: 'Helper', country: 'USA', lat: 39.68, lon: -110.85, tz: -7, iana: 'America/Denver', elevM: 1773, profile: 'sierra-zephyr', tier: 'halt' },
  { id: 'grand-junction', name: 'Grand Junction', country: 'USA', lat: 39.06, lon: -108.57, tz: -7, iana: 'America/Denver', elevM: 1397, profile: 'sierra-zephyr', tier: 'regional', style: 'na-brick-hub' },
  { id: 'glenwood-springs', name: 'Glenwood Springs', country: 'USA', lat: 39.55, lon: -107.32, tz: -7, iana: 'America/Denver', elevM: 1756, profile: 'sierra-zephyr', tier: 'regional' },
  { id: 'denver-union', name: 'Denver Union', country: 'USA', lat: 39.75, lon: -105.00, tz: -7, iana: 'America/Denver', elevM: 1580, profile: 'rockies-plains', region: 'great-basin-rockies', tier: 'hub', normals: [-1.0, 23.5] },
  { id: 'fort-morgan', name: 'Fort Morgan', country: 'USA', lat: 40.25, lon: -103.80, tz: -7, iana: 'America/Denver', elevM: 1318, profile: 'rockies-plains', tier: 'regional' },
  { id: 'mccook', name: 'McCook', country: 'USA', lat: 40.20, lon: -100.62, tz: -6, iana: 'America/Chicago', elevM: 764, profile: 'rockies-plains', tier: 'regional' },
  { id: 'hastings-ne', name: 'Hastings', country: 'USA', lat: 40.58, lon: -98.39, tz: -6, iana: 'America/Chicago', elevM: 587, profile: 'rockies-plains', tier: 'regional' },
  { id: 'lincoln-ne', name: 'Lincoln', country: 'USA', lat: 40.82, lon: -96.71, tz: -6, iana: 'America/Chicago', elevM: 358, profile: 'rockies-plains', tier: 'regional' },
  { id: 'omaha', name: 'Omaha', country: 'USA', lat: 41.25, lon: -95.93, tz: -6, iana: 'America/Chicago', elevM: 314, profile: 'rockies-plains', tier: 'regional' },
  { id: 'osceola', name: 'Osceola', country: 'USA', lat: 41.03, lon: -93.77, tz: -6, iana: 'America/Chicago', elevM: 345, profile: 'rockies-plains', tier: 'regional' },
  { id: 'galesburg', name: 'Galesburg', country: 'USA', lat: 40.94, lon: -90.36, tz: -6, iana: 'America/Chicago', elevM: 235, profile: 'rockies-plains', tier: 'regional' },
  { id: 'chicago-union', name: 'Chicago Union Station', country: 'USA', lat: 41.88, lon: -87.64, tz: -6, iana: 'America/Chicago', elevM: 181, profile: 'great-lakes-nec', tier: 'hub', anchor: true, normals: [-4.6, 23.3] },

  // ── 14. Lake Shore Limited & Northeast Corridor (Chicago -> NYC -> Boston) ──────────────────
  { id: 'south-bend', name: 'South Bend', country: 'USA', lat: 41.68, lon: -86.29, tz: -5, iana: 'America/New_York', elevM: 211, profile: 'great-lakes-nec', tier: 'regional' },
  { id: 'toledo', name: 'Toledo', country: 'USA', lat: 41.64, lon: -83.54, tz: -5, iana: 'America/New_York', elevM: 187, profile: 'great-lakes-nec', tier: 'regional' },
  { id: 'cleveland', name: 'Cleveland', country: 'USA', lat: 41.51, lon: -81.69, tz: -5, iana: 'America/New_York', elevM: 199, profile: 'great-lakes-nec', tier: 'regional' },
  { id: 'erie', name: 'Erie', country: 'USA', lat: 42.12, lon: -80.08, tz: -5, iana: 'America/New_York', elevM: 223, profile: 'great-lakes-nec', tier: 'regional' },
  { id: 'buffalo-depew', name: 'Buffalo-Depew', country: 'USA', lat: 42.91, lon: -78.73, tz: -5, iana: 'America/New_York', elevM: 205, profile: 'great-lakes-nec', tier: 'regional' },
  { id: 'rochester', name: 'Rochester', country: 'USA', lat: 43.16, lon: -77.61, tz: -5, iana: 'America/New_York', elevM: 154, profile: 'great-lakes-nec', tier: 'regional' },
  { id: 'syracuse', name: 'Syracuse', country: 'USA', lat: 43.08, lon: -76.17, tz: -5, iana: 'America/New_York', elevM: 121, profile: 'great-lakes-nec', tier: 'regional' },
  { id: 'albany-rensselaer', name: 'Albany-Rensselaer', country: 'USA', lat: 42.64, lon: -73.74, tz: -5, iana: 'America/New_York', elevM: 12, profile: 'great-lakes-nec', tier: 'regional' },
  { id: 'poughkeepsie', name: 'Poughkeepsie', country: 'USA', lat: 41.71, lon: -73.94, tz: -5, iana: 'America/New_York', elevM: 9, profile: 'great-lakes-nec', region: 'us-northeast', tier: 'regional' },
  { id: 'new-york-penn', name: 'New York Moynihan / Penn', country: 'USA', lat: 40.75, lon: -73.99, tz: -5, iana: 'America/New_York', elevM: 10, profile: 'great-lakes-nec', region: 'us-northeast', tier: 'hub', anchor: true },
  { id: 'new-haven-union', name: 'New Haven Union', country: 'USA', lat: 41.30, lon: -72.93, tz: -5, iana: 'America/New_York', elevM: 7, profile: 'great-lakes-nec', region: 'us-northeast', tier: 'regional' },
  { id: 'providence', name: 'Providence', country: 'USA', lat: 41.83, lon: -71.41, tz: -5, iana: 'America/New_York', elevM: 8, profile: 'great-lakes-nec', region: 'us-northeast', tier: 'regional' },
  { id: 'boston-south', name: 'Boston South Station', country: 'USA', lat: 42.35, lon: -71.06, tz: -5, iana: 'America/New_York', elevM: 6, profile: 'great-lakes-nec', region: 'us-northeast', tier: 'hub', anchor: true, hasPier: true },

  // ── 15. North Atlantic Island-Hopped Subsea Corridor (Boston -> Edinburgh) ──────────────────
  { id: 'portland-me', operator: 'Amtrak Downeaster', trunk: 'Downeaster', name: 'Portland (ME)', country: 'USA', lat: 43.6533124, lon: -70.2913568, tz: -5, iana: 'America/New_York', elevM: 12, profile: 'maritime-atlantic', tier: 'regional', hasPier: true },
  { id: 'freeport', operator: 'Amtrak Downeaster', trunk: 'Downeaster', name: 'Freeport', country: 'USA', lat: 43.8551113, lon: -70.1021295, tz: -5, iana: 'America/New_York', elevM: 39.4, profile: 'maritime-atlantic', tier: 'regional' },
  { id: 'brunswick', operator: 'Amtrak Downeaster', trunk: 'Downeaster', name: 'Brunswick', country: 'USA', lat: 43.9116329, lon: -69.9653832, tz: -5, iana: 'America/New_York', elevM: 19.8, profile: 'maritime-atlantic', tier: 'regional' },
  {
    id: 'waterville-me',
    name: 'Waterville',
    country: 'USA',
    lat: 44.552,
    lon: -69.6317,
    tz: -5,
    iana: 'America/New_York',
    elevM: 34,
    profile: 'maritime-atlantic',
    tier: 'regional',
    inSegments: [
      { kind: 'rail', share: 0.92, elevationHintM: 45 },
      { kind: 'bridge', share: 0.08, elevationHintM: 30 }
    ]
  },
  {
    id: 'jackman-me',
    name: 'Jackman',
    country: 'USA',
    lat: 45.6275,
    lon: -70.2564,
    tz: -5,
    iana: 'America/New_York',
    elevM: 365,
    profile: 'maritime-atlantic',
    tier: 'halt',
    inSegments: [
      { kind: 'rail', share: 0.65, elevationHintM: 210 },
      { kind: 'tunnel', share: 0.25, elevationHintM: 365 },
      { kind: 'viaduct', share: 0.1, elevationHintM: 280 }
    ]
  },
  {
    id: 'saint-georges-qc',
    name: 'Saint-Georges',
    country: 'Canada',
    lat: 46.1208,
    lon: -70.6697,
    tz: -5,
    iana: 'America/Toronto',
    elevM: 195,
    profile: 'maritime-atlantic',
    tier: 'regional',
    inSegments: [
      { kind: 'tunnel', share: 0.2, elevationHintM: 340 },
      { kind: 'rail', share: 0.8, elevationHintM: 220 }
    ]
  },
  {
    id: 'quebec-city', terminus: true, reversal: 'terminus',
    name: 'Québec City',
    localName: 'Gare du Palais',
    country: 'Canada',
    lat: 46.8174,
    lon: -71.2138,
    tz: -5,
    iana: 'America/Toronto',
    elevM: 12,
    profile: 'maritime-atlantic',
    tier: 'hub',
    operator: 'VIA Rail Canada',
    trunk: 'Chaudière · Québec',
    inSegments: [
      { kind: 'rail', share: 3516 / 116159 }, // Proposed connector to the Québec Central right of way
      { kind: 'rail', share: 36483 / 116159 }, // Proposed restoration to Vallée-Jonction
      { kind: 'rail', share: 54528 / 116159 },
      { kind: 'bridge', share: 988 / 116159 }, // Pont de Québec
      { kind: 'rail', share: 20644 / 116159 }
    ]
  },
  {
    id: 'la-malbaie',
    name: 'La Malbaie',
    localName: 'Pointe-au-Pic',
    country: 'Canada',
    lat: 47.6245188,
    lon: -70.1414497,
    tz: -5,
    iana: 'America/Toronto',
    elevM: 7.3,
    profile: 'maritime-atlantic',
    tier: 'halt',
    operator: 'Train de Charlevoix',
    trunk: 'Charlevoix',
    hasPier: true,
    // Major spans and cuts. The measured profile carries every mapped opening.
    inSegments: [
      { kind: 'rail', share: 249 / 137129 },
      { kind: 'bridge', share: 147 / 137129 }, // Saint-Charles
      { kind: 'rail', share: 9876 / 137129 },
      { kind: 'bridge', share: 91 / 137129 }, // Montmorency
      { kind: 'rail', share: 25516 / 137129 },
      { kind: 'tunnel', share: 44 / 137129 },
      { kind: 'rail', share: 19326 / 137129 },
      { kind: 'tunnel', share: 133 / 137129 },
      { kind: 'rail', share: 57720 / 137129 },
      { kind: 'tunnel', share: 73 / 137129 },
      { kind: 'rail', share: 23954 / 137129 }
    ]
  },
  {
    id: 'tadoussac', name: 'Tadoussac', country: 'Canada',
    lat: 48.142757, lon: -69.71142, tz: -5, iana: 'America/Toronto', elevM: 23.1,
    profile: 'maritime-atlantic', tier: 'regional', trunk: 'Charlevoix · Côte-Nord',
    inKind: 'subsea-tunnel', specialLink: 'Saguenay Fjord Tunnel',
    arrivalBore: { exitBeforeStopM: 164, subseaBoreKm: 10, bathymetryDepthM: 240 }
  },
  {
    id: 'baie-comeau', name: 'Baie-Comeau', country: 'Canada',
    lat: 49.2249801, lon: -68.1492016, elevM: 21.4, tz: -5, iana: 'America/Toronto',
    profile: 'maritime-atlantic', tier: 'regional', trunk: 'Côte-Nord',
    operator: 'Côte-Nord Rail', hasPier: true
  },
  {
    id: 'port-cartier',
    name: 'Port-Cartier',
    country: 'Canada',
    lat: 50.0332647,
    lon: -66.8274365,
    tz: -5,
    iana: 'America/Toronto',
    elevM: 18,
    profile: 'maritime-atlantic',
    region: 'maritimes',
    tier: 'regional',
    operator: 'Côte-Nord',
    trunk: 'Côte-Nord · Port-Cartier',
    inKind: 'wilderness-overland'
  },
  {
    id: 'sept-iles',
    name: 'Sept-Îles',
    country: 'Canada',
    lat: 50.2007416,
    lon: -66.3657056,
    tz: -5,
    iana: 'America/Toronto',
    elevM: 12,
    profile: 'maritime-atlantic',
    region: 'maritimes',
    tier: 'hub',
    operator: 'Transport ferroviaire Tshiuetin',
    trunk: 'Québec North Shore and Labrador',
    inKind: 'wilderness-overland'
  },
  {
    id: 'oreway',
    name: 'Oreway',
    country: 'Canada',
    lat: 52.5695570,
    lon: -65.8803277,
    tz: -4,
    iana: 'America/Goose_Bay',
    elevM: 535.0,
    profile: 'maritime-atlantic',
    region: 'maritimes',
    tier: 'halt',
    operator: 'Transport ferroviaire Tshiuetin',
    trunk: 'Québec North Shore and Labrador',
    inKind: 'wilderness-overland'
  },
  {
    id: 'emeril-junction', name: 'Emeril Junction', country: 'Canada',
    lat: 53.0498673, lon: -66.2026769, elevM: 546.5, tz: -4, iana: 'America/Goose_Bay',
    profile: 'maritime-atlantic', region: 'maritimes', tier: 'regional',
    operator: 'Transport ferroviaire Tshiuetin', trunk: 'QNS&L · Tshiuetin',
    inKind: 'wilderness-overland'
  },
  {
    id: 'menihek', name: 'Menihek', country: 'Canada',
    lat: 54.4585219, lon: -66.5987006, elevM: 489,
    tz: -4, iana: 'America/Goose_Bay', profile: 'maritime-atlantic',
    region: 'maritimes', tier: 'halt', style: 'alpine-halt',
    operator: 'Transport ferroviaire Tshiuetin', trunk: 'Menihek Subdivision',
    inKind: 'wilderness-overland'
  },
  {
    id: 'schefferville', name: 'Schefferville', country: 'Canada',
    lat: 54.8152016, lon: -66.8352623, elevM: 521,
    tz: -5, iana: 'America/Toronto', profile: 'maritime-atlantic', region: 'maritimes',
    tier: 'regional', operator: 'Transport ferroviaire Tshiuetin', trunk: 'Menihek Subdivision',
    inKind: 'real-osm'
  },
  {
    id: 'kuujjuaq', name: 'Kuujjuaq', country: 'Canada',
    lat: 58.1163, lon: -68.3696, elevM: 39,
    tz: -5, iana: 'America/Toronto', profile: 'nunavik',
    tier: 'regional', operator: 'Nunavik Rail', trunk: 'Schefferville – Kuujjuaq',
    inKind: 'wilderness-overland'
  },
  {
    id: 'kangirsuk', name: 'Kangirsuk', country: 'Canada',
    lat: 60.0244, lon: -70.042, elevM: 45,
    tz: -5, iana: 'America/Toronto', profile: 'baffin-island',
    tier: 'halt',
    inKind: 'wilderness-overland'
  },
  {
    id: 'quaqtaq-portal', name: 'Quaqtaq Portal', country: 'Canada',
    lat: 61.071, lon: -69.594, elevM: 32,
    tz: -5, iana: 'America/Toronto', profile: 'baffin-island',
    tier: 'halt',
    inKind: 'wilderness-overland'
  },
  {
    id: 'kimmirut', name: 'Kimmirut', country: 'Canada',
    lat: 62.8495, lon: -69.855, elevM: 35,
    tz: -5, iana: 'America/Iqaluit', profile: 'baffin-island', tier: 'halt',
    inKind: 'subsea-tunnel', specialLink: 'Hudson Strait Tunnel',
    arrivalBore: { exitBeforeStopM: 149453, subseaBoreKm: 16, bathymetryDepthM: 360 }
  },
  {
    id: 'iqaluit', name: 'Iqaluit', localName: 'ᐃᖃᓗᐃᑦ', country: 'Canada',
    lat: 63.7645, lon: -68.601, elevM: 34,
    tz: -5, iana: 'America/Iqaluit', profile: 'baffin-island', tier: 'hub',
    inKind: 'wilderness-overland'
  },
  {
    id: 'pangnirtung', name: 'Pangnirtung', localName: 'ᐸᖕᓂᖅᑑᖅ', country: 'Canada',
    lat: 66.1573, lon: -65.6635, elevM: 25,
    tz: -5, iana: 'America/Iqaluit', profile: 'baffin-island', tier: 'halt',
    inKind: 'wilderness-overland'
  },
  {
    id: 'qikiqtarjuaq', name: 'Qikiqtarjuaq', country: 'Canada',
    lat: DAVIS_WAY[0][1], lon: DAVIS_WAY[0][2], elevM: WEST_RAIL,
    tz: -5, iana: 'America/Iqaluit', profile: 'baffin-island', tier: 'regional',
    inKind: 'wilderness-overland'
  },
  {
    id: 'sisimiut', name: 'Sisimiut', country: 'Greenland',
    lat: DAVIS_WAY[7][1], lon: DAVIS_WAY[7][2], elevM: EAST_RAIL,
    tz: -2, iana: 'America/Nuuk', profile: 'greenland-arctic', style: 'granite-terminal', region: 'north-atlantic',
    tier: 'regional', inKind: 'subsea-tunnel', operator: 'Polar Corridor',
    specialLink: 'Davis Strait Crossing'
  },
  {
    id: 'kangerlussuaq', name: 'Kangerlussuaq', country: 'Greenland',
    lat: 67.0093174, lon: -50.6859802, elevM: 50, tz: -2, iana: 'America/Nuuk',
    profile: 'greenland-arctic', tier: 'regional', style: 'granite-terminal', inKind: 'wilderness-overland'
  },
  {
    id: 'maniitsoq', name: 'Maniitsoq', country: 'Greenland',
    lat: 65.419308, lon: -52.901297, elevM: 85, tz: -2, iana: 'America/Nuuk',
    profile: 'greenland-arctic', tier: 'regional', style: 'granite-terminal', inKind: 'wilderness-overland'
  },
  {
    id: 'nuuk-greenland', name: 'Nuuk (Greenland)', country: 'Greenland',
    lat: 64.18, lon: -51.72, elevM: 24, tz: -2, iana: 'America/Nuuk',
    profile: 'greenland-arctic', tier: 'regional', style: 'granite-terminal', inKind: 'wilderness-overland', hasPier: true
  },
  {
    id: 'paamiut', name: 'Paamiut', country: 'Greenland',
    lat: 61.9934685, lon: -49.6503634, elevM: 32, tz: -2, iana: 'America/Nuuk',
    profile: 'greenland-arctic', tier: 'regional', style: 'granite-terminal', inKind: 'wilderness-overland'
  },
  {
    id: 'qaqortoq', name: 'Qaqortoq', country: 'Greenland',
    lat: 60.7260431, lon: -46.0398853, elevM: 37.1, tz: -2, iana: 'America/Nuuk',
    profile: 'greenland-arctic', tier: 'regional', style: 'granite-terminal', inKind: 'wilderness-overland'
  },
  {
    id: 'prins-christian-sund', name: 'Prins Christian Sund', country: 'Greenland',
    lat: 60.0570577, lon: -43.1634052, elevM: 76.8, tz: -2, iana: 'America/Nuuk',
    profile: 'greenland-arctic', tier: 'halt', style: 'alpine-halt', inKind: 'wilderness-overland'
  },
  {
    id: 'skjoldungen-halt', name: 'Skjoldungen', country: 'Greenland',
    lat: 63.22, lon: -41.4, elevM: 70, tz: -2, iana: 'America/Nuuk',
    profile: 'greenland-arctic', tier: 'halt', style: 'alpine-halt', inKind: 'wilderness-overland'
  },
  {
    id: 'tasiilaq', name: 'Tasiilaq', country: 'Greenland',
    lat: 65.61, lon: -37.64, elevM: 18, tz: -2, iana: 'America/Nuuk',
    profile: 'greenland-arctic', tier: 'halt', style: 'alpine-halt', inKind: 'wilderness-overland'
  },
  { id: 'reykjavik', name: 'Reykjavík', country: 'Iceland', lat: 64.1365, lon: -21.914, tz: 0, iana: 'Atlantic/Reykjavik', elevM: 22, profile: 'north-atlantic', tier: 'regional', inKind: 'subsea-tunnel', specialLink: 'Denmark Strait Subsea Tunnel', hasPier: true },
  { id: 'hofn', name: 'Höfn', country: 'Iceland', lat: 64.2665, lon: -15.2006, tz: 0, iana: 'Atlantic/Reykjavik', elevM: 8, profile: 'north-atlantic', tier: 'halt', style: 'alpine-halt', hasPier: true },
  { id: 'torshavn', name: 'Tórshavn', country: 'Faroe Islands', lat: 62.011256, lon: -6.758143, tz: 0, iana: 'Atlantic/Faroe', elevM: 16, profile: 'north-atlantic', tier: 'regional', inKind: 'subsea-tunnel', specialLink: 'Iceland–Faroe Subsea Tunnel', hasPier: true },
  { id: 'lerwick', name: 'Lerwick', country: 'Scotland, UK', lat: 60.162, lon: -1.174, tz: 0, iana: 'Europe/London', elevM: 39.42, profile: 'shetland-moorland', tier: 'regional', inKind: 'subsea-tunnel', specialLink: 'Faroe–Shetland Subsea Tunnel', hasPier: true },
  { id: 'thurso', name: 'Thurso', localName: 'Inbhir Theòrsa', country: 'Scotland, UK', lat: 58.5901577, lon: -3.5276192, tz: 0, iana: 'Europe/London', elevM: 24.98, profile: 'caithness-highland', tier: 'regional', inKind: 'subsea-tunnel', specialLink: 'Shetland–Scotland Subsea Tunnel' },
  { id: 'inverness', name: 'Inverness', country: 'Scotland, UK', lat: 57.48, lon: -4.22, tz: 0, iana: 'Europe/London', elevM: 12, profile: 'scotland-uk', tier: 'regional' },
  { id: 'perth-uk', name: 'Perth', country: 'Scotland, UK', lat: 56.39, lon: -3.44, tz: 0, iana: 'Europe/London', elevM: 18, profile: 'scotland-uk', tier: 'regional' },
  { id: 'edinburgh-waverley', name: 'Edinburgh Waverley', country: 'Scotland, UK', lat: 55.95, lon: -3.19, tz: 0, iana: 'Europe/London', elevM: 47, profile: 'scotland-uk', tier: 'hub', anchor: true },

  // ── 16. UK & France (Edinburgh -> Paris -> Zürich) ──────────────────────────────────────────
  { id: 'newcastle', name: 'Newcastle', country: 'UK', lat: 54.97, lon: -1.62, tz: 0, iana: 'Europe/London', elevM: 42, profile: 'scotland-uk', tier: 'regional' },
  { id: 'york', name: 'York', country: 'UK', lat: 53.96, lon: -1.09, tz: 0, iana: 'Europe/London', elevM: 16, profile: 'scotland-uk', tier: 'regional' },
  { id: 'peterborough', name: 'Peterborough', country: 'UK', lat: 52.57, lon: -0.25, tz: 0, iana: 'Europe/London', elevM: 12, profile: 'scotland-uk', tier: 'regional' },
  { id: 'london-st-pancras', name: 'London St Pancras', country: 'UK', lat: 51.53, lon: -0.13, tz: 0, iana: 'Europe/London', elevM: 22, profile: 'scotland-uk', tier: 'hub' },
  { id: 'calais-frethun', name: 'Calais-Fréthun', country: 'France', lat: 50.90, lon: 1.81, tz: 1, iana: 'Europe/Paris', elevM: 16, profile: 'eurostar-france', tier: 'regional', inKind: 'subsea-tunnel', specialLink: 'Eurostar Channel Tunnel' },
  { id: 'lille-europe', name: 'Lille Europe', country: 'France', lat: 50.64, lon: 3.08, tz: 1, iana: 'Europe/Paris', elevM: 24, profile: 'eurostar-france', tier: 'regional' },
  { id: 'paris-gare-de-lyon', name: 'Paris Gare de Lyon', country: 'France', lat: 48.84, lon: 2.37, tz: 1, iana: 'Europe/Paris', elevM: 42, profile: 'eurostar-france', tier: 'hub', anchor: true },
  { id: 'sens', name: 'Sens', country: 'France', lat: 48.20, lon: 3.27, tz: 1, iana: 'Europe/Paris', elevM: 71, profile: 'eurostar-france', tier: 'regional' },
  { id: 'dijon-ville', name: 'Dijon-Ville', country: 'France', lat: 47.32, lon: 5.03, tz: 1, iana: 'Europe/Paris', elevM: 247, profile: 'eurostar-france', tier: 'regional' },
  { id: 'basel-sbb', name: 'Basel SBB', country: 'Switzerland', lat: 47.55, lon: 7.59, tz: 1, iana: 'Europe/Zurich', elevM: 277, profile: 'swiss-alps', tier: 'hub' }
] as const
const NUUK_INDEX = COMPACT_STATIONS.findIndex(row => row.id === 'nuuk-greenland') + 1
const NUUK_PARITY_SHIFT = NUUK_INDEX % 2 === 1 ? 0 : 1

const NON_ASCII_RE = /[^\x00-\x7F]/

function formatSignTitle(name: string, localName: string): string {
  const upper = name.toUpperCase()
  if (localName && localName !== name && NON_ASCII_RE.test(localName)) {
    return `${localName} · ${upper}`
  }
  return upper
}

/**
 * Partition `[0, lengthM]` into ordered engineering segments, keeping every non-`'rail'`
 * structure inside `[safePad, lengthM - safePad]` and honoring `subseaBoreKm * 1000` for `'subsea'`.
 */
export function buildLegSegmentsFromSpec(
  lengthM: number,
  inSegments: readonly CompactLegSegmentInput[]
): readonly LegSegmentSpec[] {
  const safePad = Math.min(5200, Math.round(lengthM * 0.14))
  const interiorStart = safePad
  const interiorEnd = Math.max(interiorStart, lengthM - safePad)
  const interiorLen = interiorEnd - interiorStart

  const fixedLengths: (number | null)[] = inSegments.map((seg) =>
    seg.kind === 'subsea' && seg.subseaBoreKm !== undefined && seg.subseaBoreKm > 0
      ? Math.round(seg.subseaBoreKm * 1000)
      : null
  )
  const totalFixedRaw = fixedLengths.reduce<number>((acc, len) => acc + (len ?? 0), 0)
  const fixedScale = totalFixedRaw > interiorLen && totalFixedRaw > 0 ? interiorLen / totalFixedRaw : 1
  const resolvedFixed = fixedLengths.map((len) => (len !== null ? Math.round(len * fixedScale) : null))
  const totalFixed = resolvedFixed.reduce<number>((acc, len) => acc + (len ?? 0), 0)
  const remainingInterior = Math.max(0, interiorLen - totalFixed)
  const flexShareSum = inSegments.reduce(
    (acc, seg, idx) => (resolvedFixed[idx] === null ? acc + Math.max(0, seg.share) : acc),
    0
  )
  const lastFlexIdx = inSegments.reduce((last, _seg, idx) => (resolvedFixed[idx] === null ? idx : last), -1)

  const raw: LegSegmentSpec[] = []
  if (interiorStart > 0) {
    raw.push({ kind: 'rail', startM: 0, endM: interiorStart, gorgeCarve: false })
  }

  let flexUsed = 0
  let cursor = interiorStart
  for (let i = 0; i < inSegments.length; i++) {
    const seg = inSegments[i]
    let span: number
    if (resolvedFixed[i] !== null) {
      span = Math.min(interiorEnd - cursor, resolvedFixed[i]!)
    } else if (i === lastFlexIdx) {
      span = Math.min(interiorEnd - cursor, Math.max(0, remainingInterior - flexUsed))
    } else {
      span = flexShareSum > 0
        ? Math.min(interiorEnd - cursor, Math.round((Math.max(0, seg.share) / flexShareSum) * remainingInterior))
        : 0
      flexUsed += span
    }
    const startM = cursor
    const endM = cursor + Math.max(0, span)
    cursor = endM
    if (endM <= startM) continue
    raw.push({
      kind: seg.kind,
      startM,
      endM,
      gorgeCarve: seg.gorgeCarve ?? (seg.kind === 'bridge'),
      ...(seg.elevationHintM !== undefined ? { elevationHintM: seg.elevationHintM } : {}),
      ...(seg.bathymetryDepthM !== undefined ? { bathymetryDepthM: seg.bathymetryDepthM } : {}),
      ...(seg.subseaBoreKm !== undefined ? { subseaBoreKm: seg.subseaBoreKm } : {})
    })
  }

  if (cursor < lengthM) {
    raw.push({ kind: 'rail', startM: cursor, endM: lengthM, gorgeCarve: false })
  }

  const merged: LegSegmentSpec[] = []
  for (const seg of raw) {
    const prev = merged[merged.length - 1]
    if (
      prev &&
      prev.kind === 'rail' &&
      seg.kind === 'rail' &&
      prev.gorgeCarve === seg.gorgeCarve &&
      (prev.elevationHintM === undefined || seg.elevationHintM === undefined || prev.elevationHintM === seg.elevationHintM)
    ) {
      merged[merged.length - 1] = {
        ...prev,
        ...(seg.elevationHintM !== undefined ? { elevationHintM: seg.elevationHintM } : {}),
        endM: seg.endM
      }
    } else {
      merged.push(seg)
    }
  }
  return merged
}

function synthesizeLegacySegments(
  lengthM: number,
  viaductRangeInLeg: [number, number],
  tunnelRangeInLeg: [number, number] | null,
  tunnelStyle: TunnelStyle | null
): readonly LegSegmentSpec[] {
  const structures: LegSegmentSpec[] = []
  const [v0, v1] = viaductRangeInLeg
  if (v0 < v1 && v0 >= 0 && v0 < lengthM) {
    structures.push({
      kind: 'bridge',
      startM: v0,
      endM: Math.min(v1, lengthM),
      gorgeCarve: true
    })
  }
  if (tunnelRangeInLeg && tunnelRangeInLeg[0] < tunnelRangeInLeg[1]) {
    const t0 = Math.max(0, tunnelRangeInLeg[0])
    const t1 = Math.min(lengthM, tunnelRangeInLeg[1])
    if (t1 > t0) {
      structures.push({
        kind: tunnelStyle === 'subsea' ? 'subsea' : 'tunnel',
        startM: t0,
        endM: t1,
        gorgeCarve: false
      })
    }
  }
  structures.sort((a, b) => a.startM - b.startM)

  const segments: LegSegmentSpec[] = []
  let cursor = 0
  for (const st of structures) {
    if (st.startM > cursor) {
      segments.push({ kind: 'rail', startM: cursor, endM: st.startM, gorgeCarve: false })
    }
    const clampedStart = Math.max(cursor, st.startM)
    if (st.endM > clampedStart) {
      segments.push({ ...st, startM: clampedStart })
      cursor = st.endM
    }
  }
  if (cursor < lengthM) {
    segments.push({ kind: 'rail', startM: cursor, endM: lengthM, gorgeCarve: false })
  }
  return segments
}

function buildLegStructures(
  lengthM: number,
  legKind: LegKind,
  profile: CorridorProfile,
  toIsReversal: boolean,
  inSegments?: readonly CompactLegSegmentInput[]
): {
  viaductRangeInLeg: [number, number]
  tunnelRangeInLeg: [number, number] | null
  tunnelStyle: TunnelStyle | null
  segments: readonly LegSegmentSpec[]
  snowShedRangeInLeg: [number, number] | null
  levelCrossingLocalS: number | null
} {
  // Keep every structure strictly clear of station yards & approach ramps (>= 5,000 m from ends)
  const safePad = Math.min(5200, Math.round(lengthM * 0.14))

  if (inSegments && inSegments.length > 0) {
    const segments = buildLegSegmentsFromSpec(lengthM, inSegments)
    let bestBridge: [number, number] | null = null
    let bestTunnel: [number, number] | null = null
    let hasSubsea = false
    let hasTunnel = false
    for (const seg of segments) {
      if (seg.kind === 'viaduct' || seg.kind === 'bridge') {
        if (!bestBridge || seg.endM - seg.startM > bestBridge[1] - bestBridge[0]) {
          bestBridge = [seg.startM, seg.endM]
        }
      } else if (seg.kind === 'subsea' || seg.kind === 'tunnel') {
        if (seg.kind === 'subsea') hasSubsea = true
        else hasTunnel = true
        if (!bestTunnel || seg.endM - seg.startM > bestTunnel[1] - bestTunnel[0]) {
          bestTunnel = [seg.startM, seg.endM]
        }
      }
    }
    const viaductRangeInLeg: [number, number] = bestBridge ?? [lengthM + 2000, lengthM + 2000]
    const tunnelRangeInLeg = bestTunnel
    const tunnelStyle: TunnelStyle | null = hasSubsea ? 'subsea' : hasTunnel ? 'mountain' : null
    const snowShedRangeInLeg: [number, number] | null =
      profile.snowShed && tunnelRangeInLeg && tunnelRangeInLeg[1] + 3600 < lengthM - safePad
        ? [tunnelRangeInLeg[1] + 2200, tunnelRangeInLeg[1] + 2520]
        : null
    const levelCrossingLocalS =
      legKind === 'real-osm' && !profile.mountainTunnel && !toIsReversal && lengthM >= 16000
        ? Math.round(lengthM - 2220)
        : null
    return {
      viaductRangeInLeg,
      tunnelRangeInLeg,
      tunnelStyle,
      segments,
      snowShedRangeInLeg,
      levelCrossingLocalS
    }
  }

  const vStart = Math.max(safePad, Math.round(lengthM * 0.28))
  const vLen = Math.min(820, Math.max(460, Math.round(lengthM * 0.006)))
  let viaductRangeInLeg: [number, number] = [vStart, vStart + vLen]

  let tunnelRangeInLeg: [number, number] | null = null
  let tunnelStyle: TunnelStyle | null = null
  let snowShedRangeInLeg: [number, number] | null = null

  if (legKind === 'subsea-tunnel') {
    const plan = planGenericOceanCrossing(lengthM, safePad)
    viaductRangeInLeg = plan.viaductRangeInLeg
    tunnelRangeInLeg = plan.tunnelRangeInLeg
    tunnelStyle = 'subsea'
  } else if (profile.mountainTunnel && lengthM >= 18000) {
    const boreLen = Math.min(1100, Math.max(680, Math.round(lengthM * 0.008)))
    const t0 = Math.max(vStart + vLen + 2400, Math.round(lengthM * 0.54))
    const t1 = Math.min(lengthM - safePad - 1800, t0 + boreLen)
    if (t1 - t0 >= 520) {
      tunnelRangeInLeg = [t0, t1]
      tunnelStyle = 'mountain'
    }
    if (profile.snowShed && tunnelRangeInLeg && tunnelRangeInLeg[1] + 3600 < lengthM - safePad) {
      const s0 = tunnelRangeInLeg[1] + 2200
      snowShedRangeInLeg = [s0, s0 + 320]
    }
  }

  const levelCrossingLocalS =
    legKind === 'real-osm' && !profile.mountainTunnel && !toIsReversal && lengthM >= 16000
      ? Math.round(lengthM - 2220)
      : null

  return {
    viaductRangeInLeg,
    tunnelRangeInLeg,
    tunnelStyle,
    segments: synthesizeLegacySegments(lengthM, viaductRangeInLeg, tunnelRangeInLeg, tunnelStyle),
    snowShedRangeInLeg,
    levelCrossingLocalS
  }
}

/**
 * A measured leg differs from the formula by a whole number of these. The chunks, tree slices, masts, signals and fence
 * posts of all later stops then keep their place beside their station: their steps divide it.
 */
export const LEG_GRID_M = 120

interface BuiltGlobalNetwork {
  stations: readonly GlobalStationSpec[]
  legs: readonly GlobalLegSpec[]
  cumulativeDistancesM: Float64Array
  totalLoopLengthM: number
  totalRealCircuitKm: number
  anchorHubs: readonly GlobalStationSpec[]
}

function buildGlobalNetwork(): BuiltGlobalNetwork {
  const n = COMPACT_STATIONS.length
  const legs: GlobalLegSpec[] = new Array(n)
  const cumulativeDistancesM = new Float64Array(n + 1)
  cumulativeDistancesM[0] = 0
  let sceneryStartS = 0

  for (let i = 0; i < n; i++) {
    const fromRow = COMPACT_STATIONS[i]
    const toIdx = (i + 1) % n
    const toRow = COMPACT_STATIONS[toIdx]
    const toProfile = CORRIDOR_PROFILES[toRow.profile]
    const legKind: LegKind = toRow.inKind ?? 'real-osm'
    const sinuosity =
      legKind === 'subsea-tunnel'
        ? 1.05
        : legKind === 'wilderness-overland'
          ? 1.16
          : toProfile.sinuosity

    const rawKm = haversineDistanceKm(fromRow.lat, fromRow.lon, toRow.lat, toRow.lon)
    // Divide the old Sisimiut–Nuuk, Nuuk–Tasiilaq, and Tasiilaq–Inverness scenery spans
    // so SCENERY_LOOP_M and every downstream station seed (Inverness..Basel SBB) stay invariant.
    const sceneryM = fromRow.id === 'boston-south' ? 176435
      : toRow.id === 'nuuk-greenland' ? 39_859_424 - sceneryStartS
      : toRow.id === 'tasiilaq' ? 40_649_905 - sceneryStartS
      : fromRow.id === 'tasiilaq' && toRow.id === 'reykjavik' ? 794_359
      : fromRow.id === 'reykjavik' && toRow.id === 'hofn' ? 342_079
      : fromRow.id === 'hofn' && toRow.id === 'torshavn' ? 515_980
      : fromRow.id === 'torshavn' && toRow.id === 'lerwick' ? 276_800
      : fromRow.id === 'lerwick' && toRow.id === 'thurso' ? 166_800
      : toRow.id === 'inverness' ? 42_851_843 - sceneryStartS
      : fromRow.country === 'Greenland' && toRow.country === 'Greenland'
        ? Math.round(measuredLegM(fromRow.id, toRow.id)! * (i < NUUK_INDEX - 1 ? 127_507 / 538_773 : 790_481 / 1_567_073))
      : Math.max(12_000, Math.round(rawKm * sinuosity * 1000))
    const davis = fromRow.id === 'qikiqtarjuaq' && toRow.id === 'sisimiut'
    const legM = davis ? DAVIS_LENGTH : measuredLegM(fromRow.id, toRow.id)
    const lengthM = legM === null ? sceneryM : sceneryM + Math.round((legM - sceneryM) / LEG_GRID_M) * LEG_GRID_M
    const startS = cumulativeDistancesM[i]
    const endS = startS + lengthM
    cumulativeDistancesM[i + 1] = endS

    const toIsReversal = Boolean(toRow.reversal ?? toRow.terminus)
    const generic = buildLegStructures(lengthM, legKind, toProfile, toIsReversal, toRow.inSegments)
    // A surveyed or measured line brings its own tunnels, bridges and crossings; never inject procedural crossings or generic viaducts.
    // Measured cross-ocean subsea crossings retain their early-dive subsea bore metadata (`tunnelStyle: 'subsea'`).
    const structs = davis ? davisStructures(lengthM, DAVIS_BORDER) : hasDepartureProfile(fromRow.id)
      ? legKind === 'subsea-tunnel'
        ? { ...generic, levelCrossingLocalS: null }
        : { ...generic, viaductRangeInLeg: [lengthM + 2_000, lengthM + 2_000] as [number, number], tunnelRangeInLeg: null, tunnelStyle: null, segments: [] as readonly LegSegmentSpec[], snowShedRangeInLeg: null, levelCrossingLocalS: null }
      : legM !== null
        ? { ...generic, levelCrossingLocalS: null }
        : generic
    // The profile owns the grades and cover. Keep the lining and location metadata
    // on those same portals even when the route grid changes the leg length.
    if (toRow.arrivalBore) {
      const { exitBeforeStopM, subseaBoreKm, bathymetryDepthM } = toRow.arrivalBore
      const endM = lengthM - exitBeforeStopM, startM = endM - subseaBoreKm * 1000
      structs.tunnelStyle = 'subsea'
      structs.tunnelRangeInLeg = [startM, endM]
      structs.segments = [
        { kind: 'rail', startM: 0, endM: startM, gorgeCarve: false },
        { kind: 'subsea', startM, endM, subseaBoreKm, bathymetryDepthM, gorgeCarve: false },
        { kind: 'rail', startM: endM, endM: lengthM, gorgeCarve: false }
      ]
    }
    const realDistanceKm = Math.round(lengthM / 1000)
    const estimatedMinutes = Math.max(1, Math.round((legRunSeconds(lengthM, 0, lengthM, GLOBAL_AVERAGE_CRUISE_KMH) + STATION_STOP_START_SEC) / 60))

    legs[i] = {
      index: i,
      fromStationIndex: i,
      toStationIndex: toIdx,
      fromStationId: fromRow.id,
      toStationId: toRow.id,
      startS,
      endS,
      lengthM,
      sceneryStartS,
      sceneryM,
      realDistanceKm,
      estimatedMinutes,
      sinuosity,
      legKind,
      specialLinkLabel: toRow.specialLink ?? null,
      isMegaBridgeLeg: false,
      bridgeVariant: toProfile.bridgeVariant,
      ...structs
    }
    sceneryStartS += sceneryM
  }

  const totalLoopLengthM = cumulativeDistancesM[n]
  const stations: GlobalStationSpec[] = new Array(n)

  for (let i = 0; i < n; i++) {
    const row = COMPACT_STATIONS[i]
    const profile = CORRIDOR_PROFILES[row.profile]
    const inboundLeg = legs[(i - 1 + n) % n]
    const outboundLeg = legs[i]
    const localName = row.localName ?? row.name
    const isWildernessHalt =
      row.tier === 'halt' &&
      (inboundLeg.legKind === 'wilderness-overland' || outboundLeg.legKind === 'wilderness-overland')
    const settlementScale: SettlementScale =
      row.tier === 'hub'
        ? 'city'
        : Math.abs(row.lat) >= 60.0 && row.tier === 'regional'
          ? 'arctic-hub'
          : row.tier === 'regional'
            ? 'town'
            : 'village'

    const reversal: ReversalMode | null = row.reversal ?? (row.terminus ? 'terminus' : null)
    stations[i] = {
      id: row.id,
      index: i,
      stationNumber: i + 1,
      isAnchorHub: Boolean(row.anchor),
      isTerminus: reversal === 'terminus',
      reversal,
      isWildernessHalt,
      name: row.name,
      localName,
      signTitle: formatSignTitle(row.name, localName),
      country: row.country,
      operator: row.operator ?? profile.operator,
      trunkName: row.trunk ?? profile.trunkName,
      legKind: inboundLeg.legKind,
      stationDistanceM: cumulativeDistancesM[i],
      inboundLegLengthM: inboundLeg.lengthM,
      legLengthM: outboundLeg.lengthM,
      realDistanceKm: inboundLeg.realDistanceKm,
      estimatedMinutes: inboundLeg.estimatedMinutes,
      outboundEstimatedMinutes: outboundLeg.estimatedMinutes,
      climateZone: profile.climateZone,
      regionName: profile.regionName,
      corridorSubtitle: profile.corridorSubtitle,
      continentBand: profile.continentBand,
      latDeg: row.lat,
      lonDeg: row.lon,
      ianaTimeZone: row.iana,
      timezoneOffsetHours: row.tz,
      utcOffsetHours: row.tz,
      elevationDisplayM: row.elevM,
      elevationM: row.elevM,
      stationTier: row.tier,
      tier: row.tier,
      settlementScale,
      stationStyle: row.style ?? profile.stationStyle,
      houseColorHex: profile.houseColorHex,
      hasPier: Boolean(row.hasPier),
      specialLinkLabel: inboundLeg.specialLinkLabel,
      isMegaBridgeLeg: false,
      baseTrackElevationM: profile.baseTrackElevationM,
      hillAmplitudeM: profile.hillAmplitudeM,
      bridgeVariant: profile.bridgeVariant,
      viaductRangeInLeg: outboundLeg.viaductRangeInLeg,
      tunnelRangeInLeg: outboundLeg.tunnelRangeInLeg,
      tunnelStyle: inboundLeg.tunnelStyle,
      segments: outboundLeg.segments,
      snowShedRangeInLeg: outboundLeg.snowShedRangeInLeg,
      levelCrossingLocalS: outboundLeg.levelCrossingLocalS,
      landformAffinity: profile.landformAffinity,
      treeSpecies: profile.treeSpecies,
      treeDensity: profile.treeDensity,
      climate: row.normals
        ? { ...profile.climate, janMeanC: row.normals[0], julMeanC: row.normals[1], normalsElevM: row.elevM }
        : profile.climate,
      region: row.region ?? profile.region
    }
  }

  const anchorHubs = stations.filter((st) => st.isAnchorHub)
  return {
    stations,
    legs,
    cumulativeDistancesM,
    totalLoopLengthM,
    totalRealCircuitKm: Math.round(totalLoopLengthM / 1000),
    anchorHubs
  }
}

const BUILT_NETWORK = buildGlobalNetwork()

export const GLOBAL_STATIONS: readonly GlobalStationSpec[] = BUILT_NETWORK.stations
export const GLOBAL_LEGS: readonly GlobalLegSpec[] = BUILT_NETWORK.legs
export const GLOBAL_ANCHOR_HUBS: readonly GlobalStationSpec[] = BUILT_NETWORK.anchorHubs
export const CUMULATIVE_STATION_DISTANCES_M: Float64Array = BUILT_NETWORK.cumulativeDistancesM
export const GLOBAL_STATION_COUNT = GLOBAL_STATIONS.length
export const GLOBAL_LOOP_LENGTH_M = BUILT_NETWORK.totalLoopLengthM
export const GLOBAL_REAL_CIRCUIT_KM = BUILT_NETWORK.totalRealCircuitKm

const STATION_BY_ID = new Map<string, GlobalStationSpec>(GLOBAL_STATIONS.map((st) => [st.id, st]))

/**
 * O(log N) binary search mapping any `loopS in [0, GLOBAL_LOOP_LENGTH_M)` to its leg index `0 .. N-1`,
 * where `CUMULATIVE_STATION_DISTANCES_M[leg] <= loopS < CUMULATIVE_STATION_DISTANCES_M[leg + 1]`.
 */
export function findLegIndexAtLoopS(loopS: number): number {
  const n = GLOBAL_STATION_COUNT
  if (loopS <= 0) return 0
  if (loopS >= GLOBAL_LOOP_LENGTH_M) return n - 1
  let lo = 0
  let hi = n - 1
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1
    if (CUMULATIVE_STATION_DISTANCES_M[mid] <= loopS) {
      if (loopS < CUMULATIVE_STATION_DISTANCES_M[mid + 1]) {
        return mid
      }
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return Math.max(0, Math.min(n - 1, lo))
}

export const SCENERY_LOOP_M = GLOBAL_LEGS.reduce((sum, leg) => sum + leg.sceneryM, 0)
/** Out to here from both stops of a measured leg the scenery is not stretched. */
const SCENERY_HOLD_M = 20_000
function sceneryHoldM(leg: GlobalLegSpec): number {
  const hold = Math.min(SCENERY_HOLD_M, leg.lengthM * 0.3)
  return GLOBAL_STATIONS[leg.fromStationIndex].country === 'Greenland' ? Math.min(hold, leg.sceneryM * 0.25) : hold
}

/**
 * Route distance as if no leg had a measured length. Everything that is made up from a distance (hills, trees, bends,
 * marks at even distances, saved rides) reads this one, so a leg can get its real length and the scenery of all other
 * legs stays. The difference goes over the middle of the measured leg.
 */
export function sceneryS(s: number): number {
  const lap = Math.floor(s / GLOBAL_LOOP_LENGTH_M), loopS = s - lap * GLOBAL_LOOP_LENGTH_M, leg = GLOBAL_LEGS[findLegIndexAtLoopS(loopS)]
  const longer = leg.lengthM - leg.sceneryM, hold = sceneryHoldM(leg)
  const base = s - lap * (GLOBAL_LOOP_LENGTH_M - SCENERY_LOOP_M) - (leg.startS - leg.sceneryStartS)
  // A quintic blend would run backwards in the middle of a greatly
  // extended leg. Keep the mapping invertible for saved rides on those legs.
  if (longer * 1.875 >= leg.lengthM - 2 * hold) {
    const span = leg.lengthM - 2 * hold
    return base - longer * Math.max(0, Math.min(1, (loopS - leg.startS - hold) / span))
  }
  return longer === 0 ? base : base - longer * smootherstep((loopS - leg.startS - hold) / (leg.lengthM - 2 * hold))
}

/** Metres of scenery distance per metre of route. A bend made from `sceneryS` takes this factor, or a longer leg turns too far and folds onto itself. */
export function sceneryRate(s: number): number {
  const loopS = s - Math.floor(s / GLOBAL_LOOP_LENGTH_M) * GLOBAL_LOOP_LENGTH_M, leg = GLOBAL_LEGS[findLegIndexAtLoopS(loopS)]
  const longer = leg.lengthM - leg.sceneryM, hold = sceneryHoldM(leg), span = leg.lengthM - 2 * hold
  const t = Math.min(1, Math.max(0, (loopS - leg.startS - hold) / span))
  if (longer * 1.875 >= span && t > 0 && t < 1) return 1 - longer / span
  return 1 - (longer / span) * 30 * t * t * (1 - t) * (1 - t)
}

/** The inverse of `sceneryS`. */
export function routeS(scenery: number): number {
  const lap = Math.floor(scenery / SCENERY_LOOP_M), d = scenery - lap * SCENERY_LOOP_M
  const leg = GLOBAL_LEGS.find((l) => d < l.sceneryStartS + l.sceneryM) ?? GLOBAL_LEGS[GLOBAL_LEGS.length - 1]
  const longer = leg.lengthM - leg.sceneryM, hold = sceneryHoldM(leg), past = d - leg.sceneryStartS
  const from = scenery + lap * (GLOBAL_LOOP_LENGTH_M - SCENERY_LOOP_M) + leg.startS - leg.sceneryStartS
  if (past <= hold || longer === 0) return from
  if (leg.sceneryM - past <= hold) return from + longer
  let lo = Math.min(from, from + longer), hi = Math.max(from, from + longer)
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (sceneryS(mid) < scenery) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** Whole metres between route and scenery distance: the measured legs before `s`, a leg counts from its middle on. Things on a grid use it. */
export function sceneryShift(s: number): number {
  const lap = Math.floor(s / GLOBAL_LOOP_LENGTH_M), loopS = s - lap * GLOBAL_LOOP_LENGTH_M, leg = GLOBAL_LEGS[findLegIndexAtLoopS(loopS)]
  const past = loopS - leg.startS > leg.lengthM / 2 ? leg.lengthM - leg.sceneryM : 0
  return lap * (GLOBAL_LOOP_LENGTH_M - SCENERY_LOOP_M) + leg.startS - leg.sceneryStartS + past
}

/** The last grid point at or before `s`, on a grid of `stepM` that stays with the stations. */
export function sceneryFloor(s: number, stepM: number): number {
  const shift = sceneryShift(s)
  return Math.floor((s - shift) / stepM) * stepM + shift
}

/** Number of the piece `index` of a route cut into `stepM` (a divisor of `LEG_GRID_M`) that stays with the stations: a seed. */
export const sceneryIndex = (index: number, stepM: number): number => index - sceneryShift((index + 0.5) * stepM) / stepM

/** Marks every `stepM` within [minS, maxS] that stay with the stations: route distance and number. */
export function* sceneryMarks(minS: number, maxS: number, stepM: number, phaseM = 0): Generator<{ s: number; k: number }, void, void> {
  for (const shift of new Set([sceneryShift(minS), sceneryShift(maxS)])) {
    for (let k = Math.ceil((minS - shift - phaseM) / stepM), s; (s = k * stepM + phaseM + shift) <= maxS; k++) if (sceneryShift(s) === shift) yield { s, k }
  }
}

export interface LegDistanceLookup {
  leg: GlobalLegSpec
  lap: number
  loopS: number
  localS: number
  legProgress: number
  segIndex: number
}

/**
 * O(log N) lookup returning the active leg, lap, wrapped `loopS`, `localS`, and continuous `segIndex`
 * for any signed world arc-length `s`.
 */
export function getLegAtDistance(s: number): LegDistanceLookup {
  const safeS = Number.isFinite(s) ? s : 0
  const lap = Math.floor(safeS / GLOBAL_LOOP_LENGTH_M)
  const loopS = safeS - lap * GLOBAL_LOOP_LENGTH_M
  const legIdx = findLegIndexAtLoopS(loopS)
  const leg = GLOBAL_LEGS[legIdx]
  const localS = loopS - leg.startS
  const legProgress = leg.lengthM > 0 ? Math.max(0, Math.min(1, localS / leg.lengthM)) : 0
  return {
    leg,
    lap,
    loopS,
    localS,
    legProgress,
    segIndex: lap * GLOBAL_STATION_COUNT + legIdx
  }
}

function corridorTransitionSpan(lengthM: number): number {
  return Math.min(CORRIDOR_TRANSITION_M, Math.max(1200, lengthM - STATION_CORRIDOR_HOLD_M * 2))
}

/** Match the primary corridor climate without sampling the whole landscape per blade. */
export function aboveTreeLine({ leg, localS }: LegDistanceLookup): boolean {
  const span = corridorTransitionSpan(leg.lengthM)
  const index = localS < STATION_CORRIDOR_HOLD_M + span / 2 ? leg.fromStationIndex : leg.toStationIndex
  return GLOBAL_STATIONS[index].treeDensity === 0
}

/** Speed limit (km/h) of the station zone, `distBehindM` after the last stop and `distAheadM` before the next one. */
export function stationZoneCapKmh(
  distBehindM: number,
  distAheadM: number,
  lineSpeedKmh = STATION_ZONE_LINE_KMH
): number {
  const d = Math.min(distBehindM, distAheadM - STATION_ZONE_LEAD_M)
  const t = smoothstep(STATION_ZONE_INNER_M, STATION_ZONE_OUTER_M, d)
  const v0 = STATION_ZONE_KMH
  const v1 = Math.max(v0, lineSpeedKmh)
  return Math.sqrt(v0 * v0 + (v1 * v1 - v0 * v0) * t)
}

export function stationZoneCapAtS(s: number, lineSpeedKmh = STATION_ZONE_LINE_KMH): number {
  const { leg, localS } = getLegAtDistance(s)
  return stationZoneCapKmh(localS, leg.lengthM - localS, lineSpeedKmh)
}

/** Seconds to run leg-local metres `fromM..toM` of a `lengthM` leg at `cruiseKmh`, slowed by the station zones at both ends (stop and launch not included). */
export function legRunSeconds(lengthM: number, fromM: number, toM: number, cruiseKmh: number): number {
  const a = Math.max(0, Math.min(lengthM, fromM))
  const b = Math.max(a, Math.min(lengthM, toM))
  const cruiseMs = Math.max(1, cruiseKmh) / 3.6
  const zoneIn = STATION_ZONE_OUTER_M
  const zoneOut = lengthM - STATION_ZONE_OUTER_M - STATION_ZONE_LEAD_M
  const speedAt = (x: number) => Math.min(cruiseMs, stationZoneCapKmh(x, lengthM - x) / 3.6)
  const integrate = (x0: number, x1: number) => {
    if (x1 <= x0) return 0
    const n = Math.max(1, Math.ceil((x1 - x0) / 50))
    const h = (x1 - x0) / n
    let t = 0
    for (let i = 0; i < n; i++) t += h / speedAt(x0 + (i + 0.5) * h)
    return t
  }
  if (zoneOut <= zoneIn) return integrate(a, b)
  const mid0 = Math.max(a, zoneIn)
  const mid1 = Math.min(b, zoneOut)
  return integrate(a, Math.min(b, zoneIn)) + Math.max(0, mid1 - mid0) / cruiseMs + integrate(Math.max(a, zoneOut), b)
}

/**
 * Exact continuous world arc-length `stopS` for any 1-based `stationIndex` (`1` = Zürich HB at `s = 0`).
 */
export function getStationStopS(stationIndex1Based: number): number {
  const safe = Math.max(1, Math.floor(stationIndex1Based))
  const zeroIdx = safe - 1
  const lap = Math.floor(zeroIdx / GLOBAL_STATION_COUNT)
  const inLap = zeroIdx % GLOBAL_STATION_COUNT
  return lap * GLOBAL_LOOP_LENGTH_M + CUMULATIVE_STATION_DISTANCES_M[inLap]
}

export interface NearestStationLookup {
  station: GlobalStationSpec
  stationIndex1Based: number
  stopS: number
  distanceM: number
}

/**
 * O(log N) nearest station stop lookup at any signed world arc-length `s`.
 * At `s = 0` (and across `[-300..+300]`), cleanly resolves to Station 01 (`Zürich HB`, `stopS = 0`).
 */
export function getNearestStationAtDistance(s: number): NearestStationLookup {
  const safeS = Number.isFinite(s) ? s : 0
  const { leg, lap, localS } = getLegAtDistance(safeS)
  const distToPrev = localS
  const distToNext = leg.lengthM - localS

  if (distToPrev <= distToNext) {
    const rawIdx = lap * GLOBAL_STATION_COUNT + leg.fromStationIndex + 1
    const stopS = lap * GLOBAL_LOOP_LENGTH_M + leg.startS
    return {
      station: GLOBAL_STATIONS[leg.fromStationIndex],
      stationIndex1Based: Math.max(1, rawIdx),
      stopS,
      distanceM: Math.abs(safeS - stopS)
    }
  }

  const nextZeroGlobal = lap * GLOBAL_STATION_COUNT + leg.index + 1
  const nextLap = Math.floor(nextZeroGlobal / GLOBAL_STATION_COUNT)
  const nextInLap = ((nextZeroGlobal % GLOBAL_STATION_COUNT) + GLOBAL_STATION_COUNT) % GLOBAL_STATION_COUNT
  const stopS = nextLap * GLOBAL_LOOP_LENGTH_M + CUMULATIVE_STATION_DISTANCES_M[nextInLap]
  return {
    station: GLOBAL_STATIONS[nextInLap],
    stationIndex1Based: Math.max(1, nextZeroGlobal + 1),
    stopS,
    distanceM: Math.abs(safeS - stopS)
  }
}

/**
 * O(log N) lookup returning the 1-based `stationIndex` of the next upcoming station strictly ahead of `s`
 * (used when initializing or jumping `StationMotion` to any cruising `s`).
 */
export function findNextStationIndexAtS(s: number): number {
  const safeS = Math.max(0, Number.isFinite(s) ? s : 0)
  const { leg, lap } = getLegAtDistance(safeS)
  return lap * GLOBAL_STATION_COUNT + leg.index + 2
}

export function getStationPlatformSideAtS(s: number): 1 | -1 {
  return getStationPlatformSide(getNearestStationAtDistance(s).stationIndex1Based)
}

export function getStationSpecByIndex(stationIndex1Based: number): GlobalStationSpec {
  const safe = Math.max(1, Math.floor(stationIndex1Based))
  return GLOBAL_STATIONS[(safe - 1) % GLOBAL_STATION_COUNT]
}

export function getGlobalStationById(id: string): GlobalStationSpec {
  return STATION_BY_ID.get(id) ?? GLOBAL_STATIONS[0]
}

export function getStationIndexById(id: string): number {
  return getGlobalStationById(id).stationNumber
}

/**
 * Active country at continuous world arc-length `s`, snapped strictly to `borderS`
 * on international legs so HUD, timezone, and trackside signage transition together.
 */
export function countryAtS(s: number): string {
  const { leg, localS } = getLegAtDistance(s)
  return countryOnLeg(leg, localS)
}

function countryOnLeg(leg: GlobalLegSpec, localS: number): string {
  const border = getBorderCrossingForLeg(leg.index, localS)
  if (!border) return GLOBAL_STATIONS[leg.fromStationIndex].country
  return localS < border.borderLocalS ? border.fromCountry : border.toCountry
}

export interface GlobalLocationSample {
  s: number
  loopS: number
  lat: number
  lon: number
  /** Active country strictly snapped to `borderS` on international legs. */
  activeCountry: string
  ianaTimeZone: string
  timezoneOffsetHours: number
  currentLeg: number // 0 .. N-1
  legLengthM: number
  estimatedLegMinutes: number
  legProgress: number // 0 .. 1
  localS: number // 0 .. legLengthM
  legKind: LegKind
  prevStation: GlobalStationSpec
  nextStation: GlobalStationSpec
  nearestStation: GlobalStationSpec
  distToNearestStation: number
  corridorStation: GlobalStationSpec
  blendStation: GlobalStationSpec
  corridorBlend: number
  corridorClimate: CorridorClimateSpec
  /** Real ground elevation (m) of the line here, interpolated between the two stations. */
  elevationM: number
  isMegaBridge: boolean
  isTunnelZone: boolean
  tunnelStyle: TunnelStyle | null
  legTunnelStyle: TunnelStyle | null
  stationTier: StationTier
  settlementScale: SettlementScale
}

function smootherstep(x: number): number {
  const t = Math.max(0, Math.min(1, x))
  return t * t * t * (t * (t * 6 - 15) + 10)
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
 * Properly bridges Anadyr (+177.50°E) -> Provideniya (-170.95°W) eastbound across ±180°!
 */
export function interpolateLongitude(lonA: number, lonB: number, t: number): number {
  const delta = ((((lonB - lonA) % 360) + 540) % 360) - 180
  let out = lonA + delta * t
  out = ((((out + 180) % 360) + 360) % 360) - 180
  return out
}

function blendClimate(a: CorridorClimateSpec, b: CorridorClimateSpec, t: number): CorridorClimateSpec {
  return {
    ...a,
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

/**
 * Sample continuous real-Earth coordinates, real IANA timezone, active corridor climate,
 * subsea/mountain tunnel metadata, wilderness corridor flags, and distance-to-station metadata
 * at any signed world arc-length `s` in O(log N) time.
 */
export function sampleGlobalLocation(s: number): GlobalLocationSample {
  const { leg, loopS, localS, legProgress } = getLegAtDistance(s)

  const prevStation = GLOBAL_STATIONS[leg.fromStationIndex]
  const nextStation = GLOBAL_STATIONS[leg.toStationIndex]

  const point = leg.fromStationId === 'qikiqtarjuaq' ? davisLocation(localS, leg.lengthM) : null
  const lat = point?.lat ?? lerp(prevStation.latDeg, nextStation.latDeg, legProgress)
  const lon = point?.lon ?? interpolateLongitude(prevStation.lonDeg, nextStation.lonDeg, legProgress)

  const distToPrev = localS
  const distToNext = leg.lengthM - localS
  const isCloserToPrev = distToPrev <= distToNext
  const nearestStation = isCloserToPrev ? prevStation : nextStation
  const distToNearestStation = Math.min(distToPrev, distToNext)

  // Snap country & international timezone strictly to the physical border line on cross-country legs,
  // while keeping domestic timezone flips at the midpoint between stations.
  const activeCountry = countryOnLeg(leg, localS)
  const tzStation = prevStation.country === nextStation.country
    ? nearestStation
    : activeCountry === prevStation.country ? prevStation : nextStation
  const ianaTimeZone = activeCountry === 'Liechtenstein' ? 'Europe/Vaduz' : tzStation.ianaTimeZone
  const timezoneOffsetHours = tzStation.timezoneOffsetHours

  // Corridor climate transitions smoothly over [480 m .. 480 + 3,600 m] after leaving `prevStation`
  // so every station stop + 310 m platform sits 100% anchored inside its native corridor!
  const holdM = STATION_CORRIDOR_HOLD_M
  const transSpan = corridorTransitionSpan(leg.lengthM)

  let corridorStation = nextStation
  let blendStation = nextStation
  let corridorBlend = 0
  let corridorClimate = nextStation.climate

  if (localS <= holdM) {
    corridorStation = prevStation
    blendStation = prevStation
    corridorBlend = 0
    corridorClimate = prevStation.climate
  } else if (localS < holdM + transSpan) {
    const t = smoothstep(holdM, holdM + transSpan, localS)
    corridorStation = t >= 0.5 ? nextStation : prevStation
    blendStation = t >= 0.5 ? prevStation : nextStation
    corridorBlend = t >= 0.5 ? 1 - t : t
    corridorClimate = blendClimate(prevStation.climate, nextStation.climate, t)
  }

  // Strict Arctic aurora latitude gate (|lat| >= 58° -> Yukon, Alaska, Bering, Chukotka, Greenland, Iceland)
  const latAurora = Math.abs(lat) < 58.0 ? 0.0 : smoothstep(58.0, 64.0, Math.abs(lat))
  const [from, to] = [prevStation.climate, nextStation.climate]
  const effectiveClimate: CorridorClimateSpec = {
    ...corridorClimate,
    // Air temperature changes over the whole leg, so that snow never starts within a few kilometres.
    janMeanC: lerp(from.janMeanC, to.janMeanC, legProgress),
    julMeanC: lerp(from.julMeanC, to.julMeanC, legProgress),
    normalsElevM: lerp(from.normalsElevM, to.normalsElevM, legProgress),
    auroraFactor: Math.abs(lat) < 58.0 ? 0.0 : Math.max(corridorClimate.auroraFactor, latAurora * 0.95)
  }

  const [v0, v1] = leg.viaductRangeInLeg
  const isMegaBridge = leg.isMegaBridgeLeg && localS >= v0 - 20 && localS <= v1 + 20
  let isTunnelZone = false
  let activeTunnelStyle: TunnelStyle | null = null
  if (leg.segments.length > 0) {
    for (const seg of leg.segments) {
      if ((seg.kind === 'tunnel' || seg.kind === 'subsea') && localS >= seg.startM - 12 && localS <= seg.endM + 12) {
        isTunnelZone = true
        activeTunnelStyle = seg.kind === 'subsea' ? 'subsea' : 'mountain'
        if (activeTunnelStyle === 'subsea') break
      }
    }
  } else if (
    leg.tunnelRangeInLeg &&
    localS >= leg.tunnelRangeInLeg[0] - 12 &&
    localS <= leg.tunnelRangeInLeg[1] + 12
  ) {
    isTunnelZone = true
    activeTunnelStyle = leg.tunnelStyle
  }

  return {
    s,
    loopS,
    lat,
    lon,
    activeCountry,
    ianaTimeZone,
    timezoneOffsetHours,
    currentLeg: leg.index,
    legLengthM: leg.lengthM,
    estimatedLegMinutes: leg.estimatedMinutes,
    legProgress,
    localS,
    legKind: leg.legKind,
    prevStation,
    nextStation,
    nearestStation,
    distToNearestStation,
    corridorStation,
    blendStation,
    corridorBlend,
    corridorClimate: effectiveClimate,
    elevationM: lerp(prevStation.elevationM, nextStation.elevationM, legProgress),
    isMegaBridge,
    isTunnelZone,
    tunnelStyle: isTunnelZone ? activeTunnelStyle : null,
    legTunnelStyle: leg.tunnelStyle,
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
  const totalMins = Math.round(offsetHours * 60)
  if (totalMins === 0) return 'UTC+0'
  const sign = totalMins > 0 ? '+' : '-'
  const absMins = Math.abs(totalMins)
  const hrs = Math.floor(absMins / 60)
  const rem = absMins % 60
  return rem === 0 ? `UTC${sign}${hrs}` : `UTC${sign}${hrs}:${String(rem).padStart(2, '0')}`
}
