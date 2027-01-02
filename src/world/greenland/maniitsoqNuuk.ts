import { ASSET_MANIFEST } from '../../core/Assets'

import type { LegSegmentSpec } from '../GlobalRailNetwork'

/**
 * Greenland Wave C #1 — Maniitsoq → Nuuk (Item 207, Issue #611).
 *
 * Provisional, closed corridor package kept strictly additive and disjoint from
 * PR #969, Wave A, and Wave B PRs (#978, #979, #980): zero edits to
 * GlobalRailNetwork.ts, manifest.json, StationKitGeometry.ts, overrides.json,
 * openStations.ts, docs/landscape/greenland-station-access.geojson, existing
 * Nuuk OSM cards, or any existing GLB/texture.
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
}

/** Shared west anchor locked by Greenland Draft PR #980 (kangerlussuaq-maniitsoq). */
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
  status: 'locked'
}

/**
 * Shared east anchor preserved from existing `main` (`GlobalRailNetwork.ts`:
 * nuuk-greenland, 64.18, -51.72, elevM: 24, tz: -2, America/Nuuk, north-atlantic).
 * Oriented true 180°/000° to align cleanly with the West Greenland mainline while
 * keeping the north approach throat building-free and avoiding west/SW dense blocks.
 */
export const NUUK_LOCKED_ANCHOR: GreenlandStationAnchor = {
  id: 'nuuk-greenland',
  name: 'Nuuk (Greenland)',
  country: 'Greenland',
  lat: 64.18,
  lon: -51.72,
  railElevationM: 24.0,
  padElevationM: 14.0,
  travelBearingDeg: 180.0,
  returnBearingDeg: 0.0,
  iana: 'America/Nuuk',
  utcOffsetHours: -2,
  region: 'north-atlantic',
  enamelHex: '#B9382D',
  enamelName: 'Nuuk Fjord Red',
  hallOffsetAlongM: -94,
  status: 'locked'
}

/**
 * Surveyed clearances around the full Nuuk station + west forecourt footprint
 * (along [-210, +18] m, left [-18, +18] m, plus west forecourt [-116, -72] x [-38, -18] m).
 * Two low-rise industrial footprints sit under the elevated viaduct deck at the
 * locked `main` anchor and are flagged transparently for integration review.
 */
export const NUUK_CLEARANCES_M = {
  runway0422Way1123194200: 1600.9,
  nearestLakeQallussuaqWay42406405: 307.0,
  coastlineWay1034048006: 127.4,
  underDeckBuildingCount: 2,
  underDeckBuildingIds: ['way/504333172', 'way/2077788132'] as const,
  forecourtBuildingOverlapCount: 0,
  accessRoadBuildingCrossingCount: 0
} as const

/**
 * Read-only reuse of public/models/world/greenland_station_kit.glb (PR #954 / #967).
 * Never mutate the GLB or its textures; clone only CoastalEnamel for town tinting.
 * Nuuk Fjord Red (#B9382D) is the kit default documented in greenland-elevated-station.md.
 */
export const NUUK_STATION_KIT = {
  modelUrl: ASSET_MANIFEST['greenland-station-kit'].url,
  manifestKey: 'greenland-station-kit',
  enamelMaterialName: 'CoastalEnamel',
  enamelHex: NUUK_LOCKED_ANCHOR.enamelHex,
  stationRootName: 'PolarStation',
  spanRootName: 'PolarSpan',
  forecourtRootName: 'PolarForecourt',
  /** PolarStation origin sits 94 m behind the stopped train front on Track 1. */
  stationOffsetAlongM: -94,
  /** Orient PolarForecourt westward (-left when heading 180° south) onto building-free ground toward 400-rtalik. */
  forecourtSide: 'west' as const,
  forecourtYawRad: Math.PI,
  trackMidpointOffsetX: -2.1,
  groundOffsetBelowRailM: 10.0,
  approachSpanPitchM: 24.0
} as const

/**
 * In-game access road linking the Nuuk PolarForecourt west exit directly onto
 * 400-rtalik (OSM way/425154246, secondary arterial, 60 km/h), connecting into
 * Nuuk's broader street grid (Sipisaq Kangilleq / Industrivej / Imaneq).
 * Zero building crossings along the 76.5 m approach.
 */
export const NUUK_ACCESS_ROAD = {
  name: 'Nuuk Forecourt → 400-rtalik',
  targetOsmWay: 'way/425154246',
  targetStreetName: '400-rtalik',
  targetHighwayClass: 'secondary' as const,
  connectorArterialWay: 'way/257828736',
  connectorArterialName: 'Sipisaq Kangilleq',
  lengthM: 76.5,
  widthM: 6.0,
  surface: 'asphalt' as const,
  apronTopElevationM: 14.06,
  /** West gneiss knob raw z14 transect: 72.0 m (forecourt exit) -> 46.5 m (400-rtalik), ~25.5 m drop (33.3% ungraded). Needs rock-cut retaining wall / graded ramp during pack bake. */
  westKnobRawZ14ExitM: 72.0,
  westKnobRawZ14JoinM: 46.5,
  westKnobCutRequiredM: 25.5,
  /** Distance from existing `main` anchor (64.18, -51.72) to stop 25 in greenland-station-access.geojson (Imaneq, way/85628068). */
  referenceStop25OffsetM: 1071.0,
  /** WGS84 [lat, lon] polyline from west forecourt exit to the exact OSM centerline T-junction (0.014 m). */
  coordinatesLatLon: [
    [64.1808454, -51.7207846],
    [64.1808257, -51.7213091],
    [64.1808063, -51.7218337],
    [64.180787, -51.7223582]
  ] as const
} as const

/**
 * Authentic Greenland Nordic clapboard palette applied deterministically to
 * Nuuk OSM houses (0 of 2,451 Ring A+B footprints carry building:colour in OSM).
 */
export const GREENLAND_HOUSE_PALETTE = [
  '#B9382D', // Fjord red
  '#E89D1C', // Sisimiut ochre
  '#245EAA', // Qaqortoq cobalt
  '#287F99', // Glacier teal / fjord blue
  '#EDEAE2'  // Arctic clapboard white
] as const

/**
 * High-Arctic climate contract enforced across the full Maniitsoq → Nuuk corridor:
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

export const MANIITSOQ_NUUK_META = {
  from: MANIITSOQ_LOCKED_ANCHOR.id,
  to: NUUK_LOCKED_ANCHOR.id,
  issueNumber: 611,
  corridorItem: 207,
  legM: 164_536,
  geodesicM: 148_715,
  sinuosity: 1.106,
  minRailM: 24.0,
  maxRailM: 85.0,
  peakGradePermille: 14.9,
  maxGradeJumpPer500m: 3.46,
  maniitsoqZ11BandMedM: 26.39,
  maniitsoqHarbourOffsetZ12M: -11.45,
  maniitsoqEstPadMslM: 42.0,
  nuukZ11Z12PeakM: 25.69,
  nuukLandDatumOffsetZ12M: 12.0,
  waterSharePct: 32.3,
  shares: {
    rail: 0.3375,
    viaduct: 0.4042,
    tunnel: 0.2583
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
