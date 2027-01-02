import { ASSET_MANIFEST } from '../../core/Assets'

import type { LegSegmentSpec } from '../GlobalRailNetwork'

/**
 * Greenland Wave B #1 — Kangerlussuaq → Maniitsoq (Item 207, Issue #611).
 *
 * Provisional, closed corridor package kept disjoint from PR #969, PR #978,
 * and PR #979 (GlobalRailNetwork.ts, manifest.json, StationKitGeometry.ts,
 * overrides.json, openStations.ts) so this Draft PR lands cleanly with zero
 * merge conflicts until integration.
 */

export interface GreenlandStationAnchor {
  readonly id: string
  readonly name: string
  readonly country: 'Greenland'
  /** WGS84 [latitude, longitude] of the front of the stopped train on Track 1. */
  readonly lat: number
  readonly lon: number
  /** Rail head elevation in metres above approximate MSL datum. */
  readonly railElevationM: number
  /** Graded station pad height in metres (10.00 m below rail head per greenland_station_kit.glb). */
  readonly padElevationM: number
  /** Forward true bearing in degrees in increasing network distance (reciprocal on return). */
  readonly travelBearingDeg: number
  readonly returnBearingDeg: number
  readonly iana: 'America/Nuuk'
  readonly utcOffsetHours: -2
  readonly region: 'north-atlantic'
  /** CoastalEnamel sRGB tint applied to a cloned material instance (GLB remains unmodified). */
  readonly enamelHex: string
  readonly enamelName: string
  readonly hallOffsetAlongM: number
  readonly status: 'locked'
  /** Optional ArcticDEM-to-MSL datum notes for downstream/upstream PR alignment. */
  readonly geoidOffsetZ12M?: number
  readonly geoidOffsetZ14M?: number
  readonly datumNote?: string
}

/** Shared west anchor locked by Greenland Draft PR #978 (sisimiut-kangerlussuaq). */
export const KANGERLUSSUAQ_LOCKED_ANCHOR: GreenlandStationAnchor = {
  id: 'kangerlussuaq',
  name: 'Kangerlussuaq',
  country: 'Greenland',
  lat: 67.0093174,
  lon: -50.6859802,
  railElevationM: 50.0,
  padElevationM: 40.0,
  travelBearingDeg: 180.0,
  returnBearingDeg: 0.0,
  iana: 'America/Nuuk',
  utcOffsetHours: -2,
  region: 'north-atlantic',
  enamelHex: '#287F99',
  enamelName: 'Kangerlussuaq Glacier Blue',
  hallOffsetAlongM: -94,
  status: 'locked',
  geoidOffsetZ12M: 28.84,
  geoidOffsetZ14M: 27.88,
  datumNote:
    'BGSF runway mid (50.0 m MSL) implies +28.01 m z14 / +28.32 m z12; fjord baseline (66.960, -50.930) reads 27.88 m z14 (0.13 m match) / 28.83 m z12 (0.51 m match).'
}

/**
 * Shared east anchor surveyed against Geofabrik Greenland OSM (2027-01-01T21:22:00Z)
 * and AWS Terrain Tiles (Terrarium z12/z14).
 *
 * Placed on the dry granite shelf immediately west of Savinnut (way/193198613)
 * on the north edge of Maniitsoq town — clear of Mittarfik Maniitsoq Runway 16/34
 * (way/181322235: 1,734.6 m), eastern helipad (node/1997055968: 517.9 m), sea
 * coastline (relation/10786927: 428.7 m), nearest lake (way/193196911: 78.8 m),
 * mapped town buildings (way/512875277: 63.9 m), and all roads at platform level
 * (22.9 m). Share this anchor with maniitsoq -> nuuk-greenland.
 */
export const MANIITSOQ_LOCKED_ANCHOR: GreenlandStationAnchor = {
  id: 'maniitsoq',
  name: 'Maniitsoq',
  country: 'Greenland',
  lat: 65.419308,
  lon: -52.901297,
  railElevationM: 85.0,
  padElevationM: 75.0,
  travelBearingDeg: 180.0,
  returnBearingDeg: 0.0,
  iana: 'America/Nuuk',
  utcOffsetHours: -2,
  region: 'north-atlantic',
  enamelHex: '#245EAA',
  enamelName: 'Maniitsoq Cobalt',
  hallOffsetAlongM: -94,
  status: 'locked',
  geoidOffsetZ12M: 26.39,
  datumNote:
    'PR #982 ocean band (lat 65.2-65.6 N z11) peaks at +26.39 m (est. anchor 42.0 m z14 / 48.5 m z12 / 56.7 m z11 MSL, Narsannguaq +4.0 m MSL). Legacy -11.45 m is open-sea bathymetry; 75/85 m lock preserved pending unified integration.'
}

/** Surveyed clearances around the full Maniitsoq station + east forecourt footprint (metres). */
export const MANIITSOQ_CLEARANCES_M = {
  runway1634Way181322235: 1734.6,
  helipadNode1997055968: 517.9,
  coastlineRelation10786927: 428.7,
  nearestLakeWay193196911: 78.8,
  nearestBuildingWay512875277: 63.9,
  nearestRoadFromPlatformWay193198613: 22.9
} as const

/**
 * Read-only reuse of public/models/world/greenland_station_kit.glb (PR #954 / #967).
 * Never mutate the GLB or its textures; clone only CoastalEnamel for town tinting.
 */
export const MANIITSOQ_STATION_KIT = {
  modelUrl: ASSET_MANIFEST['greenland-station-kit'].url,
  manifestKey: 'greenland-station-kit',
  enamelMaterialName: 'CoastalEnamel',
  enamelHex: MANIITSOQ_LOCKED_ANCHOR.enamelHex,
  stationRootName: 'PolarStation',
  spanRootName: 'PolarSpan',
  forecourtRootName: 'PolarForecourt',
  /** PolarStation origin sits 94 m behind the stopped train front on Track 1. */
  stationOffsetAlongM: -94,
  /** Orient PolarForecourt eastward (+left when heading 180° south) so its drive exits toward Savinnut. */
  forecourtSide: 'east' as const,
  forecourtYawRad: 0,
  trackMidpointOffsetX: -2.1,
  groundOffsetBelowRailM: 10.0,
  approachSpanPitchM: 24.0
} as const

/**
 * In-game access road linking the Maniitsoq PolarForecourt east exit directly
 * to Savinnut (OSM way/193198613), which connects straight into Niels Lynge-p
 * Aqqutaa (way/181324107, secondary arterial). Prevents an isolated parking lot island.
 */
export const MANIITSOQ_ACCESS_ROAD = {
  name: 'Maniitsoq Forecourt → Savinnut',
  targetOsmWay: 'way/193198613',
  targetStreetName: 'Savinnut',
  connectorArterialWay: 'way/181324107',
  connectorArterialName: 'Niels Lynge-p Aqqutaa',
  lengthM: 20.1,
  widthM: 6.0,
  surface: 'gravel' as const,
  apronTopElevationM: 75.06,
  streetJoinElevationM: 74.8,
  gradePct: 1.29,
  /** WGS84 [lat, lon] polyline from forecourt exit to the exact OSM centerline T-junction. */
  coordinatesLatLon: [
    [65.4201534, -52.9005187],
    [65.4201534, -52.9003739],
    [65.4201534, -52.9002291],
    [65.4201534, -52.9000852]
  ] as const
} as const

/**
 * Authentic Greenland Nordic clapboard palette applied deterministically to
 * Maniitsoq OSM houses (only 1 of 725 footprints carries building:colour in OSM).
 */
export const GREENLAND_HOUSE_PALETTE = [
  '#B9382D', // Fjord red
  '#E89D1C', // Sisimiut ochre
  '#245EAA', // Qaqortoq cobalt
  '#287F99', // Glacier teal / fjord blue
  '#EDEAE2'  // Arctic clapboard white
] as const

/**
 * High-Arctic climate contract enforced across the full Kangerlussuaq → Maniitsoq corridor:
 * snow-blanketed / rocky granite scree and muted tundra, zero lush temperate lawns,
 * zero temperate broadleaf trees.
 */
export const GREENLAND_HIGH_ARCTIC_CLIMATE = {
  region: 'north-atlantic' as const,
  biome: 'high-arctic-tundra-scree' as const,
  snowLineOffsetM: -300,
  treeDensityScale: 0,
  rockDensityScale: 1.4,
  broadleafTreesAllowed: false,
  lushLawnAllowed: false,
  groundPalette: {
    grass: '#6F725D',   // muted dry Arctic sedge / lichen (never lush green)
    soil: '#524E49',    // dark glacial till & permafrost gravel
    rock: '#636A73',    // West Greenland Precambrian gneiss / granite scree
    foliage: '#626854'  // low dwarf-willow / crowberry heath muted tone
  }
} as const

export const KANGERLUSSUAQ_MANIITSOQ_META = {
  from: KANGERLUSSUAQ_LOCKED_ANCHOR.id,
  to: MANIITSOQ_LOCKED_ANCHOR.id,
  issueNumber: 611,
  corridorItem: 207,
  legM: 228_819,
  geodesicM: 202_775,
  sinuosity: 1.128,
  minRailM: 28.0,
  maxRailM: 120.0,
  peakGradePermille: 11.88,
  maxGradeJumpPer500m: 2.38,
  waterSharePct: 9.2,
  kangerlussuaqFjordOffsetZ12M: 28.84,
  kangerlussuaqBgsfImpliedZ14M: 28.01,
  kangerlussuaqBgsfImpliedZ12M: 28.32,
  maniitsoqZ11BandMedM: 26.39,
  maniitsoqEstPadMslM: 42.0,
  maniitsoqHarbourOffsetZ12M: -11.45,
  maniitsoqHarbourOffsetZ14M: -11.55,
  shares: {
    rail: 0.056,
    viaduct: 0.3234,
    tunnel: 0.6206
  }
} as const

/** Summary segment helper matching GlobalRailNetwork.ts LegSegmentSpec contract. */
export function isValidSegmentPartition(segments: readonly LegSegmentSpec[], legM: number): boolean {
  if (segments.length === 0 || segments[0].startM !== 0 || segments[segments.length - 1].endM !== legM) {
    return false
  }
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].endM <= segments[i].startM) return false
    if (i > 0 && segments[i].startM !== segments[i - 1].endM) return false
  }
  return true
}
