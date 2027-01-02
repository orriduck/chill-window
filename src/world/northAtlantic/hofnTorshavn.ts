/**
 * North Atlantic Corridor — Item 214 NA-3: Höfn (Iceland) → Tórshavn (Faroe Islands).
 *
 * Strictly additive CPU-only package kept completely disjoint from
 * GlobalRailNetwork.ts, WorldStreamer.ts, ConcentricTerrainSystem.ts, Water,
 * package.json, existing GLBs, Boston, and NA-1/NA-2 files.
 *
 * Surveyed against © OpenStreetMap contributors (ODbL 1.0) via Geofabrik
 * Iceland & Faroe Islands extracts (2027-01-01T21:22:00Z) and AWS Terrain Tiles
 * (Terrarium z10 orthometric MSL + bathymetry; z12 cross-checked against
 * Open-Meteo Copernicus GLO-90/30 DEM).
 */

import {
  DEFAULT_OCEAN_APPROACH_BRIDGE_M,
  planGenericOceanCrossing,
  planOceanCrossingDive,
  type OceanCrossingDivePlan
} from '../oceanCrossingPacing'
import { photo } from '../stations/townLooks'

export interface NorthAtlanticStationAnchor {
  readonly id: 'hofn' | 'torshavn'
  readonly name: string
  readonly country: 'Iceland' | 'Faroe Islands'
  /** Locked dry-land WGS84 [lat, lon] verified clear of harbor water & buildings. */
  readonly lat: number
  readonly lon: number
  /** Preserved table coordinate from GlobalRailNetwork.ts before dry-land relocation. */
  readonly previousTableLatLon: readonly [number, number]
  /** Rail-head elevation in metres above mean sea level (orthometric MSL). */
  readonly railElevMslM: number
  /** Graded station apron / forecourt elevation in metres MSL (rail - 0.58 m). */
  readonly padElevMslM: number
  /** Raw AWS Terrarium z10 terrain elevation (MSL) at anchor centre. */
  readonly rawGroundZ10M: number
  /** Measured ArcticDEM z12-minus-MSL ellipsoidal geoid offset at this town (m). */
  readonly terrariumZ12GeoidOffsetM: number
  /** Forward true heading (degrees) in increasing network distance (reciprocal on return). */
  readonly travelBearingDeg: number
  readonly returnBearingDeg: number
  readonly platformSide: 'left' | 'right'
  readonly forecourtSide: 'left' | 'right'
  readonly ianaTimeZone: 'Atlantic/Reykjavik' | 'Atlantic/Faroe'
  readonly utcOffsetHours: 0
  readonly profile: 'north-atlantic'
  readonly region: 'north-atlantic'
  readonly tier: 'halt' | 'regional'
  readonly coastalEnamelHex: string
  readonly dryLandVerified: true
  readonly status: 'locked-provisional'
}

export const HOFN_ANCHOR: NorthAtlanticStationAnchor = {
  id: 'hofn',
  name: 'Höfn',
  country: 'Iceland',
  lat: 64.248027,
  lon: -15.205868,
  previousTableLatLon: [64.25, -15.21], // fell in Hornafjörður harbor water
  railElevMslM: 8.0,
  padElevMslM: 7.42,
  rawGroundZ10M: 1.0,
  terrariumZ12GeoidOffsetM: 63.88,
  travelBearingDeg: 120.0,
  returnBearingDeg: 300.0,
  platformSide: 'right',
  forecourtSide: 'left',
  ianaTimeZone: 'Atlantic/Reykjavik',
  utcOffsetHours: 0,
  profile: 'north-atlantic',
  region: 'north-atlantic',
  tier: 'halt',
  coastalEnamelHex: '#2F363D',
  dryLandVerified: true,
  status: 'locked-provisional'
}

export const TORSHAVN_ANCHOR: NorthAtlanticStationAnchor = {
  id: 'torshavn',
  name: 'Tórshavn',
  country: 'Faroe Islands',
  lat: 62.011256,
  lon: -6.758143,
  previousTableLatLon: [62.008459, -6.767485], // node/596797404 fell in Eystaravág harbor water
  railElevMslM: 16.0,
  padElevMslM: 15.42,
  rawGroundZ10M: 10.8,
  terrariumZ12GeoidOffsetM: 49.66,
  travelBearingDeg: 165.0,
  returnBearingDeg: 345.0,
  platformSide: 'left',
  forecourtSide: 'right',
  ianaTimeZone: 'Atlantic/Faroe',
  utcOffsetHours: 0,
  profile: 'north-atlantic',
  region: 'north-atlantic',
  tier: 'regional',
  coastalEnamelHex: '#B9382D',
  dryLandVerified: true,
  status: 'locked-provisional'
}

/** Clearances around the full 210 m × 28 m dual-track station footprint (metres). */
export const HOFN_CLEARANCES_M = {
  coastWay: 'way/1226171274',
  coastM: 53.6,
  buildingWay: 'way/193118264',
  buildingM: 67.8,
  inlandWaterWay: 'relation/5490070',
  inlandWaterM: 439.4,
  roadWay: 'way/511244571',
  roadM: 6.7,
  helipadWay: 'way/193119088',
  helipadM: 1247.8
} as const

export const TORSHAVN_CLEARANCES_M = {
  coastWay: 'way/1576213423',
  coastM: 32.8,
  buildingWay: 'way/802291709',
  buildingM: 31.6,
  inlandWaterWay: 'relation/8452394',
  inlandWaterM: 537.5,
  roadWay: 'way/144188853',
  roadM: 3.8,
  helipadWay: 'way/494477618',
  helipadName: 'Boðanes Heliport',
  helipadM: 1050.2
} as const

export interface StationStreetAccess {
  readonly accessWayId: string
  readonly targetOsmWayId: string
  readonly targetStreetName: string
  readonly targetClass: string
  readonly targetLat: number
  readonly targetLon: number
  readonly targetElevMslM: number
  readonly directDistanceM: number
  readonly elevDropM: number
  readonly directGradePct: number
  readonly curvedRampLengthM: number
  readonly maxGradePct: number
  readonly isolatedParkingIsland: false
  readonly onwardChain: readonly string[]
}

/** Real mapped street connectors — no isolated station parking islands. */
export const HOFN_ROAD_ACCESS: StationStreetAccess = {
  accessWayId: 'virtual/hofn-station-access',
  targetOsmWayId: 'way/511244571',
  targetStreetName: 'Óslandsvegur',
  targetClass: 'tertiary',
  targetLat: 64.2482072,
  targetLon: -15.2067998,
  targetElevMslM: 1.0,
  directDistanceM: 56.1,
  elevDropM: 6.42,
  directGradePct: 11.44,
  curvedRampLengthM: 116.7,
  maxGradePct: 5.5,
  isolatedParkingIsland: false,
  onwardChain: [
    'virtual/hofn-station-access',
    'way/511244571 (Óslandsvegur, tertiary)',
    'Hafnarbraut (main town collector)',
    'Víkurbraut (primary coastal highway)'
  ]
}

export const TORSHAVN_ROAD_ACCESS: StationStreetAccess = {
  accessWayId: 'virtual/torshavn-station-access',
  targetOsmWayId: 'way/144188853',
  targetStreetName: 'Yviri við Strond',
  targetClass: 'secondary',
  targetLat: 62.0116462,
  targetLon: -6.7590928,
  targetElevMslM: 14.61,
  directDistanceM: 56.8,
  elevDropM: 0.81,
  directGradePct: 1.42,
  curvedRampLengthM: 56.8,
  maxGradePct: 1.42,
  isolatedParkingIsland: false,
  onwardChain: [
    'virtual/torshavn-station-access',
    'way/144188853 (Yviri við Strond, secondary)',
    'Eystari Ringvegur (ring arterial)',
    'Tinghúsvegur / Havnargøta (central Tórshavn)'
  ]
}

/** Corridor geometry & early-dive subsea tunnel pacing (519.9 km marine-aligned route). */
export const HOFN_TORSHAVN_LENGTH_M = 519_900
export const HOFN_TORSHAVN_GEODESIC_M = 491_489
export const HOFN_TORSHAVN_SAFE_PAD_M = 2_000
export const HOFN_TORSHAVN_BORDER_LOCAL_S = 259_950
export const HOFN_TORSHAVN_BORDER_LAT_LON = [63.060539, -10.671017] as const
export const HOFN_TORSHAVN_DEEPEST_BATHYMETRY_M = -996.5
export const HOFN_TORSHAVN_PEAK_GRADE_PER_MILLE = 14.0

/**
 * Early-dive plan from the shared `planGenericOceanCrossing` helper used by
 * `GlobalRailNetwork.ts` for all non-surveyed `legKind === 'subsea-tunnel'` legs.
 */
export const HOFN_TORSHAVN_GENERIC_PACING = planGenericOceanCrossing(
  HOFN_TORSHAVN_LENGTH_M,
  HOFN_TORSHAVN_SAFE_PAD_M,
  DEFAULT_OCEAN_APPROACH_BRIDGE_M
)

/**
 * Detailed Davis-parity island / vault / 6 m segmental ring layout inside the same
 * early-dive envelope (~10 km scenic Iceland bridge + artificial island + subsea bore +
 * symmetric ~10 km Nólsoyarfjørður Faroe arrival viaduct).
 */
export const HOFN_TORSHAVN_DIVE_PLAN: OceanCrossingDivePlan = planOceanCrossingDive({
  legLengthM: HOFN_TORSHAVN_LENGTH_M,
  borderLocalS: HOFN_TORSHAVN_BORDER_LOCAL_S,
  islandLengthM: 1950,
  vaultLengthM: 690,
  ringPitchM: 6,
  borderSpanM: 24,
  approachBridgeM: DEFAULT_OCEAN_APPROACH_BRIDGE_M,
  minPadM: HOFN_TORSHAVN_SAFE_PAD_M
})

/** International IS ↔ FO maritime border changeover pinned strictly inside the subsea tube. */
export const HOFN_TORSHAVN_BORDER_CROSSING = {
  id: 'is-fo-iceland-faroe-ridge',
  fromStationId: 'hofn',
  toStationId: 'torshavn',
  fromCountry: 'Iceland',
  toCountry: 'Faroe Islands',
  fromJurisdiction: 'Republic of Iceland (EEA / Schengen / Nordic Passport Union)',
  toJurisdiction: 'Faroe Islands (Kingdom of Denmark / non-EU / Nordic Passport Union)',
  borderLocalS: HOFN_TORSHAVN_BORDER_LOCAL_S,
  borderLatLon: HOFN_TORSHAVN_BORDER_LAT_LON,
  style: 'subsea-tunnel' as const,
  neutralSection: true,
  targetSpeedKmh: 45,
  approachLeadM: 1800,
  neutralHalfSpanM: 120,
  powerSystem: '25 kV 50 Hz AC (North Atlantic subsea catenary)',
  uiPopup: false,
  signage: {
    westLabel: 'ÍSLAND · ICELAND',
    eastLabel: 'FØROYAR · FAROE ISLANDS'
  }
} as const

/** Climate & biome profile: Iceland basalt/glacier coast → Faroe stepped green basalt sea cliffs. */
export const HOFN_TORSHAVN_BIOMES = {
  icelandCoast: {
    name: 'Southeast Iceland Basalt & Glacier Coast',
    terrain: ['black volcanic basalt shoreline', 'sandur outwash flats', 'Vatnajökull outlet glaciers'],
    treeDensity: 0.02,
    broadleafTreesAllowed: false,
    mistWeight: 0.34,
    snowTendency: 0.62,
    auroraFactor: 0.92
  },
  faroeIslands: {
    name: 'Faroe Islands Stepped Basalt Cliffs & Wind-Swept Moorland',
    terrain: ['stepped green basalt sea cliffs', 'treeless wind-swept moorland', 'Nólsoyarfjørður marine shelf'],
    treeDensity: 0,
    broadleafTreesAllowed: false,
    mistWeight: 0.48,
    rainWeight: 0.28,
    snowTendency: 0.38,
    auroraFactor: 0.84
  }
} as const

/** Traditional Faroese dark-timber / turf-roof and bright painted clapboard house palette (linear light). */
export const FAROESE_HOUSE_SRGB = [
  '#232629', // dark tarred timber
  '#B9382D', // Faroese oxide red
  '#245EAA', // Atlantic blue
  '#D99B26', // coastal ochre
  '#F2EFE9', // lime white
  '#3B6E5C'  // turf / moss roof accent
] as const

export const FAROESE_HOUSE_LOOK = {
  walls: photo(0x232629, 0xb9382d, 0x245eaa, 0xd99b26, 0xf2efe9, 0x2f343a, 0x9c3227, 0x3b6fa0),
  clapboardWalls: photo(0x232629, 0xb9382d, 0x245eaa, 0xd99b26, 0xf2efe9),
  industrialWalls: photo(0x3a4046, 0x5c636a, 0x8f9499, 0x245eaa, 0xb9382d),
  roofs: photo(0x3b5e3c, 0x486942, 0x26292e, 0x343940, 0x4a5248), // turf green + dark slate/corrugated
  hipped: 0.02,
  flat: 0.04,
  flatRoofs: photo(0x3b5e3c, 0x44494f, 0x2c3035),
  timber: photo(0x2a2420, 0x3b3129, 0x1f1b18)
} as const

/** Downstream handoff into existing Draft PR #983 (`feat/uk-first-landing-lerwick-thurso`). */
export const LERWICK_HANDOFF_REF = {
  draftPr: 983,
  id: 'lerwick',
  name: 'Lerwick',
  country: 'Scotland, UK',
  lat: 60.162,
  lon: -1.174,
  travelBearingDeg: 200.0,
  railElevMslM: 39.42,
  intermediateStop: 'tvoroyri',
  note: 'Tórshavn continues south-southeast across the Faroe Islands via Tvøroyri into the Wyville–Thomson Ridge subsea tunnel to Lerwick (Draft PR #983).'
} as const
