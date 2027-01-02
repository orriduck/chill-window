import { ASSET_MANIFEST } from '../../core/Assets'

import type { LegSegmentSpec } from '../GlobalRailNetwork'

/**
 * Greenland Wave A #1 — Sisimiut → Kangerlussuaq (Item 207, Issue #611).
 *
 * Provisional, closed corridor package kept disjoint from PR #969
 * (GlobalRailNetwork.ts, manifest.json, StationKitGeometry.ts, overrides.json)
 * so this PR lands cleanly with zero merge conflicts until PR #969 integrates.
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
  /** Optional ArcticDEM-to-MSL datum notes for upstream/downstream PR alignment. */
  readonly geoidOffsetZ12M?: number
  readonly geoidOffsetZ14M?: number
  readonly datumNote?: string
}

/** Shared west anchor locked by PR #969 (qikiqtarjuaq-sisimiut). */
export const SISIMIUT_LOCKED_ANCHOR: GreenlandStationAnchor = {
  id: 'sisimiut',
  name: 'Sisimiut',
  country: 'Greenland',
  lat: 66.9366488,
  lon: -53.6769466,
  railElevationM: 26.0,
  padElevationM: 16.0,
  travelBearingDeg: 80.0,
  returnBearingDeg: 260.0,
  iana: 'America/Nuuk',
  utcOffsetHours: -2,
  region: 'north-atlantic',
  enamelHex: '#E89D1C',
  enamelName: 'Sisimiut Ochre',
  hallOffsetAlongM: -94,
  status: 'locked',
  geoidOffsetZ12M: 22.92,
  geoidOffsetZ14M: 22.8,
  datumNote:
    'z11 ocean mode (11-718-505 / 11-719-505) peaks at +26.20 m; BGSS runway mid (10.0 m MSL) reads 32.80 z14 / 32.92 z12 / 33.48 z11. Raw anchor reads 22.20 z14 / 22.07 z12 / 22.17 z11; PR #969 16/26 m lock preserved.'
}

/**
 * Shared east anchor surveyed against Geofabrik Greenland OSM (2027-01-01T21:22:00Z)
 * and AWS Terrain Tiles (Terrarium z12/z14).
 *
 * Clear of Mittarfik Kangerlussuaq Runway 09/27 (way/213122804: 625 m),
 * aerodrome boundary (way/181241264: 281 m), Watson River centerline (217.8 m),
 * Watson River multipolygon shoreline (relation/2418264: 35.5 m), and mapped
 * town buildings (28.4 m). Share this anchor with kangerlussuaq -> maniitsoq.
 */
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
    'Aligned with PR #980: BGSF runway mid (50.0 m MSL) reads 78.29 z14 / 78.36 z12 / 78.26 z11 (implied +28.29/+28.36/+28.26 m), matching fjord baseline (66.960, -50.930) at 27.88 z14 / 28.83 z12 / 29.64 z11.'
}

/** Surveyed clearances around the full Kangerlussuaq station + west forecourt footprint (metres). */
export const KANGERLUSSUAQ_CLEARANCES_M = {
  runway0927Way213122804: 625.0,
  aerodromeWay181241264: 281.0,
  watsonRiverCenterline: 217.8,
  watsonRiverWaterPolyRel2418264: 35.5,
  nearestBuilding: 28.4,
  accessRoadMinBuilding: 18.8
} as const

/**
 * Read-only reuse of public/models/world/greenland_station_kit.glb (PR #954 / #967).
 * Never mutate the GLB or its textures; clone only CoastalEnamel for town tinting.
 */
export const KANGERLUSSUAQ_STATION_KIT = {
  modelUrl: ASSET_MANIFEST['greenland-station-kit'].url,
  manifestKey: 'greenland-station-kit',
  enamelMaterialName: 'CoastalEnamel',
  enamelHex: KANGERLUSSUAQ_LOCKED_ANCHOR.enamelHex,
  stationRootName: 'PolarStation',
  spanRootName: 'PolarSpan',
  forecourtRootName: 'PolarForecourt',
  /** PolarStation origin sits 94 m behind the stopped train front on Track 1. */
  stationOffsetAlongM: -94,
  /** Rotate PolarForecourt 180 deg around track midpoint (x = -2.1 m) so its drive exits west toward town. */
  forecourtSide: 'west' as const,
  forecourtYawRad: Math.PI,
  trackMidpointOffsetX: -2.1,
  groundOffsetBelowRailM: 10.0,
  approachSpanPitchM: 24.0
} as const

/**
 * In-game access road linking the Kangerlussuaq PolarForecourt west exit directly
 * to Marius Olsen-ip Aqq. (OSM way/355250455), preventing an isolated parking lot island.
 */
export const KANGERLUSSUAQ_ACCESS_ROAD = {
  name: 'Kangerlussuaq Forecourt → Marius Olsen-ip Aqq.',
  targetOsmWay: 'way/355250455',
  targetStreetName: 'Marius Olsen-ip Aqq.',
  lengthM: 133.1,
  widthM: 6.0,
  surface: 'gravel' as const,
  apronTopElevationM: 40.06,
  streetJoinElevationM: 41.5,
  gradePct: 1.09,
  /** WGS84 [lat, lon] polyline from forecourt exit to the exact OSM centerline T-junction. */
  coordinatesLatLon: [
    [67.0103755, -50.6868059],
    [67.0103755, -50.68785],
    [67.0103755, -50.6889],
    [67.0103755, -50.6898667]
  ] as const
} as const

/**
 * Authentic Greenland Nordic clapboard palette applied deterministically to untagged
 * Kangerlussuaq OSM houses (0 of 586 footprints carry building:colour in OSM).
 */
export const GREENLAND_HOUSE_PALETTE = [
  '#B9382D', // Fjord red
  '#E89D1C', // Sisimiut ochre
  '#245EAA', // Qaqortoq cobalt
  '#287F99', // Glacier teal / fjord blue
  '#EDEAE2'  // Arctic clapboard white
] as const

/**
 * High-Arctic climate contract enforced across the full Sisimiut → Kangerlussuaq corridor:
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

export const SISIMIUT_KANGERLUSSUAQ_META = {
  from: SISIMIUT_LOCKED_ANCHOR.id,
  to: KANGERLUSSUAQ_LOCKED_ANCHOR.id,
  issueNumber: 611,
  corridorItem: 207,
  legM: 145_418,
  geodesicM: 130_332,
  sinuosity: 1.116,
  minRailM: 26.0,
  maxRailM: 355.58,
  peakGradePermille: 16.5,
  maxGradeJumpPer500m: 4.5,
  sisimiutOceanOffsetZ11M: 26.2,
  fjordDatumOffsetZ12M: 28.84,
  fjordDatumOffsetZ14M: 27.88,
  shares: {
    viaduct: 0.3817,
    tunnel: 0.5398,
    rail: 0.0785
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
