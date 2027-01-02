import {
  planGenericOceanCrossing,
  planOceanCrossingDive
} from '../oceanCrossingPacing'
import type { LegSegmentSpec } from '../GlobalRailNetwork'

/**
 * Strictly additive corridor contract for Item 214 NA-1:
 * `tasiilaq (Greenland) -> reykjavik (Iceland)` across the Denmark Strait.
 *
 * ZERO edits to GlobalRailNetwork.ts, WorldStreamer.ts, Water, ConcentricTerrainSystem.ts,
 * package.json, existing GLBs, or Boston so NA-1 / NA-2 / NA-3 integrate cleanly with zero conflicts.
 */

export interface NorthAtlanticStationAnchor {
  readonly id: string
  readonly name: string
  readonly country: 'Greenland' | 'Iceland'
  readonly lat: number
  readonly lon: number
  readonly tableElevM: number
  readonly padElevMslM: number
  readonly railElevMslM: number
  readonly demPadElevM?: number
  readonly demRailElevM?: number
  readonly geoidOffsetM?: number
  readonly travelBearingDeg: number
  readonly returnBearingDeg: number
  readonly platformSide: 1 | -1
  readonly iana: 'America/Nuuk' | 'Atlantic/Reykjavik'
  readonly utcOffsetHours: number
  readonly region: 'north-atlantic'
  readonly status: 'locked'
}

/**
 * Locked East Greenland western anchor preserved from `origin/main` `GlobalRailNetwork.ts`
 * and Greenland PR #979 (`skjoldungen-tasiilaq` / `GREENLAND_EAST_STATIONS.tasiilaq`).
 */
export const TASIILAQ_LOCKED_ANCHOR: NorthAtlanticStationAnchor = {
  id: 'tasiilaq',
  name: 'Tasiilaq',
  country: 'Greenland',
  lat: 65.61,
  lon: -37.64,
  tableElevM: 18,
  padElevMslM: 76.4,
  railElevMslM: 86.4,
  demPadElevM: 127.2,
  demRailElevM: 137.2,
  geoidOffsetM: 50.8,
  travelBearingDeg: 82.7,
  returnBearingDeg: 262.7,
  platformSide: 1,
  iana: 'America/Nuuk',
  utcOffsetHours: -2,
  region: 'north-atlantic',
  status: 'locked'
}

/**
 * Verified dry-land eastern anchor for Reykjavík (`reykjavik`), on the Sæbraut north waterfront
 * coastal esplanade east of Höfði House. Shared identically with NA-2 (`reykjavik -> hofn`).
 *
 * Clearances verified against Geofabrik Iceland OSM (2027-01-02) & Copernicus GLO-30 (EGM2008 MSL):
 * - 100% dry land across the full 240 m × 20 m platform box (`minInland = 10.2 m`, 0/39 wet points).
 * - Nearest building: `81.9 m` from center (`57.2 m` clear of full 240 m × 20 m box, `way/174416196`).
 * - Reykjavík Airport (RKV) runway 19/01 (`way/917210349`): `2,226 m` clear.
 * - Copernicus GLO-30 ground elevation: `4.18 m` MSL center (`[3.32..6.52] m` over 240 m box).
 * - Rail datum: `14.0 m` MSL (matches `GlobalRailNetwork.ts` `elevM = 14`, `+9.8 m` coastal viaduct deck).
 * - Forward bearing `86.0°` true aligns within `1.0°` of geodesic to Höfn (`84.97°`).
 * - Platform side `+1` matches `getStationPlatformSide(196)` in `GlobalRailNetwork.ts`.
 */
export const REYKJAVIK_LOCKED_ANCHOR: NorthAtlanticStationAnchor = {
  id: 'reykjavik',
  name: 'Reykjavík',
  country: 'Iceland',
  lat: 64.1474,
  lon: -21.901,
  tableElevM: 14,
  padElevMslM: 4.2,
  railElevMslM: 14.0,
  travelBearingDeg: 86.0,
  returnBearingDeg: 266.0,
  platformSide: 1,
  iana: 'Atlantic/Reykjavik',
  utcOffsetHours: 0,
  region: 'north-atlantic',
  status: 'locked'
}

export const DENMARK_STRAIT_LEG_LENGTH_M = 794_359
export const DENMARK_STRAIT_START_S = 41_759_665
export const DENMARK_STRAIT_END_S = 42_554_024
export const DENMARK_STRAIT_SAFE_PAD_M = 5_200
export const DENMARK_STRAIT_SILL_DEPTH_M = 620
export const DENMARK_STRAIT_SUBSEA_CRUISE_MSL_M = -80.57

/** Early-dive ocean crossing bounds from `planGenericOceanCrossing` (matches `GlobalRailNetwork.ts`). */
export const DENMARK_STRAIT_GENERIC_CROSSING = planGenericOceanCrossing(
  DENMARK_STRAIT_LEG_LENGTH_M,
  DENMARK_STRAIT_SAFE_PAD_M
)

/** Detailed artificial-island, portal-vault, and 6 m ring layout keeping GL<->IS seam centered. */
export const DENMARK_STRAIT_DIVE_PLAN = planOceanCrossingDive({
  legLengthM: DENMARK_STRAIT_LEG_LENGTH_M,
  borderLocalS: DENMARK_STRAIT_LEG_LENGTH_M * 0.5,
  islandLengthM: 1950,
  vaultLengthM: 690,
  ringPitchM: 6,
  borderSpanM: 24,
  approachBridgeM: 10_000,
  minPadM: DENMARK_STRAIT_SAFE_PAD_M
})

/** International border seam (`GL <-> IS`) pinned strictly inside the Denmark Strait subsea tube. */
export const DENMARK_STRAIT_BORDER_SEAM = {
  id: 'tasiilaq--reykjavik',
  fromStationId: 'tasiilaq',
  toStationId: 'reykjavik',
  legIndex: 194,
  fromCountry: 'Greenland',
  toCountry: 'Iceland',
  borderLocalS: DENMARK_STRAIT_LEG_LENGTH_M * 0.5,
  borderS: DENMARK_STRAIT_START_S + DENMARK_STRAIT_LEG_LENGTH_M * 0.5,
  style: 'subsea-tunnel' as const,
  targetSpeedKmh: 45,
  approachLeadM: 1800,
  neutralHalfSpanM: 120,
  neutralSection: true
} as const

/** Contiguous non-overlapping leg segment partition for the Denmark Strait crossing. */
export const TASIILAQ_REYKJAVIK_SEGMENTS: readonly LegSegmentSpec[] = [
  { kind: 'rail', startM: 0, endM: DENMARK_STRAIT_SAFE_PAD_M, gorgeCarve: false },
  {
    kind: 'bridge',
    startM: DENMARK_STRAIT_SAFE_PAD_M,
    endM: 10_000,
    elevationHintM: 16.63,
    gorgeCarve: false
  },
  {
    kind: 'rail',
    startM: 10_000,
    endM: DENMARK_STRAIT_GENERIC_CROSSING.tunnelRangeInLeg[0],
    elevationHintM: 16.63,
    gorgeCarve: false
  },
  {
    kind: 'subsea',
    startM: DENMARK_STRAIT_GENERIC_CROSSING.tunnelRangeInLeg[0],
    endM: DENMARK_STRAIT_GENERIC_CROSSING.tunnelRangeInLeg[1],
    subseaBoreKm:
      (DENMARK_STRAIT_GENERIC_CROSSING.tunnelRangeInLeg[1] -
        DENMARK_STRAIT_GENERIC_CROSSING.tunnelRangeInLeg[0]) /
      1000,
    bathymetryDepthM: DENMARK_STRAIT_SILL_DEPTH_M,
    gorgeCarve: false
  },
  {
    kind: 'rail',
    startM: DENMARK_STRAIT_GENERIC_CROSSING.tunnelRangeInLeg[1],
    endM: 784_359,
    elevationHintM: 16.63,
    gorgeCarve: false
  },
  {
    kind: 'bridge',
    startM: 784_359,
    endM: DENMARK_STRAIT_LEG_LENGTH_M - DENMARK_STRAIT_SAFE_PAD_M,
    elevationHintM: 16.63,
    gorgeCarve: false
  },
  {
    kind: 'rail',
    startM: DENMARK_STRAIT_LEG_LENGTH_M - DENMARK_STRAIT_SAFE_PAD_M,
    endM: DENMARK_STRAIT_LEG_LENGTH_M,
    gorgeCarve: false
  }
] as const

export interface MappedStreetLink {
  readonly osmWayId: string
  readonly streetName: string
  readonly highway: string
  readonly surface: string
  readonly lanes?: number
  readonly oneway?: boolean
  readonly distanceM: number
  readonly joinLatLon: readonly [number, number]
  readonly elevMslM?: number
}

/**
 * Verified mapped town street connections at both endpoints (NO isolated parking island).
 * - Tasiilaq preserves PR #979 `Ujuaap Aqq.` (`way/879479954`).
 * - Reykjavík connects straight south (`20.1 m`, `+0.78 m` grade) into primary coastal arterial
 *   `Sæbraut` (EB & WB carriageways), service street `way/680983272`, `Borgartún`, and `Katrínartún`.
 */
export const DENMARK_STRAIT_ROAD_CONNECTIONS = {
  tasiilaq: {
    targetKind: 'town_street' as const,
    isolatedParkingIsland: false as const,
    primary: {
      osmWayId: 'way/879479954',
      streetName: 'Ujuaap Aqq.',
      highway: 'secondary',
      surface: 'asphalt',
      distanceM: 490.7,
      joinLatLon: [65.6134687, -37.6333927] as const,
      elevMslM: 26.7
    } satisfies MappedStreetLink,
    curvedRampLengthM: 629,
    maxWinterGradePct: 7.9
  },
  reykjavik: {
    targetKind: 'town_street' as const,
    isolatedParkingIsland: false as const,
    primaryWestbound: {
      osmWayId: 'way/32720330',
      streetName: 'Sæbraut',
      highway: 'primary',
      surface: 'asphalt',
      lanes: 2,
      oneway: true,
      distanceM: 20.1,
      joinLatLon: [64.1472198, -21.9009684] as const,
      elevMslM: 4.96
    } satisfies MappedStreetLink,
    primaryEastbound: {
      osmWayId: 'way/677961183',
      streetName: 'Sæbraut',
      highway: 'primary',
      surface: 'asphalt',
      lanes: 2,
      oneway: true,
      distanceM: 38.9,
      joinLatLon: [64.1470512, -21.9009414] as const,
      elevMslM: 4.97
    } satisfies MappedStreetLink,
    serviceAccess: {
      osmWayId: 'way/680983272',
      streetName: 'Sæbraut waterfront service road',
      highway: 'service',
      surface: 'asphalt',
      oneway: false,
      distanceM: 59.9,
      joinLatLon: [64.1468658, -21.9008393] as const,
      elevMslM: 4.97
    } satisfies MappedStreetLink,
    collector: {
      osmWayId: 'way/580175456',
      streetName: 'Borgartún',
      highway: 'tertiary',
      surface: 'asphalt',
      lanes: 1,
      distanceM: 170.4,
      joinLatLon: [64.1458724, -21.9007147] as const
    } satisfies MappedStreetLink,
    crossArterial: {
      osmWayId: 'way/677961182',
      streetName: 'Katrínartún',
      highway: 'secondary',
      surface: 'asphalt',
      lanes: 3,
      oneway: false,
      distanceM: 318.4,
      joinLatLon: [64.1468064, -21.9074247] as const
    } satisfies MappedStreetLink,
    forecourtElevationDeltaM: 0.78
  }
} as const

/** Surveyed clearances around Reykjavík Sæbraut anchor (metres). */
export const REYKJAVIK_CLEARANCES_M = {
  minCoastInlandBoxM: 10.2,
  minBuildingBoxM: 57.2,
  nearestBuildingCenterM: 81.9,
  nearestBuildingWayId: 'way/174416196',
  nearestRkvRunwayM: 2226.0,
  rkvRunwayRef: '19/01 (way/917210349)',
  glo30BoxMinM: 3.32,
  glo30BoxMaxM: 6.52,
  glo30BoxSpanM: 3.2,
  offsetFromTableAnchorM: 1913.0
} as const

/** East Greenland high-Arctic coastal biome (west side of Denmark Strait). */
export const EAST_GREENLAND_ARCTIC_BIOME = {
  profile: 'greenland-arctic' as const,
  region: 'north-atlantic' as const,
  biome: 'east-greenland-arctic-coast' as const,
  treeDensity: 0,
  woodlandAffinity: 0,
  riverForestAffinity: 0,
  broadleafTreesAllowed: false,
  lushJungleAllowed: false,
  icebergsPresent: true,
  janMeanC: -6.8,
  julMeanC: 6.5,
  snowTendency: 0.88,
  frozenWater: 0.72,
  auroraFactor: 0.92,
  townLook: 'greenland_clapboard' as const,
  groundPalette: {
    grass: '#6B6E59', // sparse Arctic sedge/lichen
    soil: '#4E4A45',  // frozen glacial till
    rock: '#5E6670',  // Precambrian granite
    foliage: '#5C624F'
  }
} as const

/** Iceland volcanic basalt/tundra biome (east side of Denmark Strait & Reykjavík). */
export const ICELAND_BASALT_TUNDRA_BIOME = {
  profile: 'iceland-basalt-tundra' as const,
  region: 'north-atlantic' as const,
  biome: 'iceland-volcanic-basalt-tundra' as const,
  treeDensity: 0.04, // sparse dwarf birch/willow shelterbelts in urban parks only
  woodlandAffinity: 0.02,
  riverForestAffinity: 0,
  broadleafTreesAllowed: false, // no temperate broadleaf forests or lush jungle
  lushJungleAllowed: false,
  icebergsPresent: false,
  // IMO Veðurstofa Íslands 1991-2020 Reykjavík normals
  janMeanC: 0.6,
  julMeanC: 12.0,
  snowTendency: 0.52,
  wetTendency: 0.78,
  frozenWater: 0.15,
  auroraFactor: 0.9,
  townLook: 'iceland_corrugated' as const,
  groundPalette: {
    grass: '#5E6A4A',  // wind-scoured mossy volcanic turf
    soil: '#2F2E2C',   // dark volcanic ash & basalt gravel
    rock: '#2B2F34',   // dark columnar basalt cliffs
    foliage: '#4E5840' // dwarf moss & crowberry heath
  }
} as const

/**
 * Authentic Reykjavík corrugated iron (`bárujárn`) & Nordic timber house palette,
 * informed by Geofabrik Iceland OSM tags within 2 km of `(64.1474, -21.9010)`
 * (`metal` #1 material, `gabled` 70% roofs, top colours `#333333`, `#D1D8E3`, `#FFFFFF`, `#FFFF00`, `#E5C895`, `#8D0C0C`, `#BDD4C6`).
 */
export const ICELAND_CORRUGATED_PALETTE = [
  '#333333', // basalt charcoal corrugated iron
  '#D1D8E3', // pale glacial steel grey
  '#F4F3EE', // crisp Nordic white
  '#D9A536', // Reykjavik ochre / mustard
  '#8D0C0C', // oxide / barn red
  '#3D6B7D', // Faxafloi slate teal
  '#BDD4C6', // coastal seafoam sage
  '#E5C895'  // warm cream timber/iron
] as const

export const TASIILAQ_REYKJAVIK_META = {
  from: TASIILAQ_LOCKED_ANCHOR.id,
  to: REYKJAVIK_LOCKED_ANCHOR.id,
  corridorItem: '214-NA-1',
  legLengthM: DENMARK_STRAIT_LEG_LENGTH_M,
  rawGeodesicAlignmentKm: 758.661,
  geodesicBetweenLockedAnchorsKm: 758.412,
  maxGradePermille: 13.49,
  maxD2Cm: 19,
  minCurveRadiusM: 34_483,
  minSubseaCurveRadiusM: 62_500,
  waterSharePct: 97.9,
  forestSharePct: 0.0,
  reykjavikOsmCounts: {
    buildings500m: 202,
    buildings2km: 5859,
    roads500m: 503,
    topMaterial: 'metal',
    topRoofShape: 'gabled'
  },
  nearbyReykjavikLandmarks: [
    'Samstarf (82 m)',
    'Einar Benediktsson og ljóðharpan (127 m)',
    'Berlínarmúrinn (216 m)',
    'Bjartsýni (393 m)',
    'Sólfar / Sun Voyager (695 m)'
  ]
} as const

/** Segment partition validator matching `GlobalRailNetwork.ts` `LegSegmentSpec`. */
export function isValidSegmentPartition(
  segments: readonly LegSegmentSpec[],
  legM: number
): boolean {
  if (segments.length === 0 || segments[0].startM !== 0 || segments[segments.length - 1].endM !== legM) {
    return false
  }
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].endM <= segments[i].startM) return false
    if (i > 0 && segments[i].startM !== segments[i - 1].endM) return false
  }
  return true
}
