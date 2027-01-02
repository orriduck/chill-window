/**
 * UK First Landing — Lerwick (Border Customs & Immigration) and Thurso
 * (First Ground-Level Real UK Station) · Item 208, Issue #611.
 *
 * Provisional, closed additive package kept strictly disjoint from
 * GlobalRailNetwork.ts, borderCrossing.ts, manifest.json, openStations.ts,
 * StationKitGeometry.ts, overrides.json, assetHashes.ts, and all existing
 * GLB/texture assets (PR #953, #954, #967) plus open PR #969 / Greenland Wave PRs.
 */

import { withAssetVersion } from '../../core/assetVersion'

export interface UkStationAnchor {
  readonly id: string
  readonly name: string
  readonly localName?: string
  readonly country: 'Scotland, UK'
  /** WGS84 [latitude, longitude] of the station datum point. */
  readonly lat: number
  readonly lon: number
  /** Rail head elevation in metres above approximate sea baseline (Terrarium z12). */
  readonly railElevationM: number
  /** Graded station apron / forecourt elevation in metres. */
  readonly padElevationM: number
  /** Forward true bearing (degrees) in increasing network distance (reciprocal on return). */
  readonly travelBearingDeg: number
  readonly returnBearingDeg: number
  readonly iana: 'Europe/London'
  readonly utcOffsetHours: 0
  readonly profile: 'scotland-uk'
  readonly region: 'britain'
  readonly tier: 'regional'
  readonly stationForm: 'customs-checkpoint' | 'ground-level-terminus'
  readonly status: 'locked-provisional'
}

/**
 * First UK landing station after the 25 km Wyville–Thomson Ridge subsea tunnel
 * from Tvøroyri (Faroe Islands). Surveyed against live OpenStreetMap data
 * (2027-01-02T01:52:58Z) and AWS Terrain Tiles (Terrarium z12/z14) on a flat
 * dry Shetland moorland shelf above Holmsgarth harbour.
 */
export const LERWICK_LOCKED_ANCHOR: UkStationAnchor = {
  id: 'lerwick',
  name: 'Lerwick',
  country: 'Scotland, UK',
  lat: 60.162,
  lon: -1.174,
  railElevationM: 39.42,
  padElevationM: 38.84,
  travelBearingDeg: 200.0,
  returnBearingDeg: 20.0,
  iana: 'Europe/London',
  utcOffsetHours: 0,
  profile: 'scotland-uk',
  region: 'britain',
  tier: 'regional',
  stationForm: 'customs-checkpoint',
  status: 'locked-provisional'
}

/** Surveyed clearances around the full 210 m × 28 m Lerwick dual-track customs footprint (metres). */
export const LERWICK_CLEARANCES_M = {
  nearestBuildingWay153703450: 56.7,
  nearestRoadLadiesDriveWay1124870808: 48.2,
  nearestInlandWaterWay822833351: 55.1,
  coastlineWay10219195: 637.8,
  gilbertBainHelipadWay333575809: 1408.6,
  holmsgarthFerryTerminalNode1838595161: 963.0,
  lerwickTownHallWay71005667: 1753.0
} as const

/**
 * Read-only reuse of the merged polar crossing kit (PR #953 / #967).
 * Never mutate these GLBs or their textures on disk. The Canada/Greenland
 * ensigns, country lettering, and maple/sun ceramics baked inside
 * polar-checkpoint.glb and polar-border.glb belong to the Davis Strait study
 * and must be overridden via localized overlays/variant assets before opening.
 */
export const LERWICK_CUSTOMS_KIT = {
  readOnlyAssets: {
    checkpoint: {
      manifestKey: 'polar-checkpoint',
      url: withAssetVersion('/models/world/polar-checkpoint.glb'),
      sha256Prefix: 'c853a734'
    },
    perimeter: {
      manifestKey: 'polar-perimeter',
      url: withAssetVersion('/models/world/polar-perimeter.glb'),
      sha256Prefix: '8530ce9b'
    },
    liningA: {
      manifestKey: 'polar-lining',
      url: withAssetVersion('/models/world/polar-lining.glb'),
      sha256Prefix: 'e6cde734'
    },
    liningB: {
      manifestKey: 'polar-lining-b',
      url: withAssetVersion('/models/world/polar-lining-b.glb'),
      sha256Prefix: 'd4c29ae5'
    }
  },
  /** Davis Strait seam asset tracked as variant-needed (not mounted verbatim on FO ↔ UK). */
  borderSeamReference: {
    manifestKey: 'polar-border',
    url: withAssetVersion('/models/world/polar-border.glb'),
    sha256Prefix: '14d0660a',
    requiresLocalization: true,
    note: 'Replace Canada/Greenland aurora transition artwork with FO/DK ↔ UK maritime palette before opening.'
  },
  /** Civil geometry invariants from docs/landscape/polar-crossing-kit.md. */
  platformLengthM: 204,
  platformWidthM: 8.4,
  railAboveCivilDeckM: 0.58,
  gantryUndersideClearanceM: 6.237,
  trackCenterOffsetM: 2.1,
  fenceLateralM: 5.4,
  /** Parts inside polar-checkpoint.glb requiring runtime/variant swap for FO ↔ UK. */
  partsRequiringLocalization: ['CanadaFlag', 'GreenlandFlag', 'BorderNames', 'CustomsGantry'] as const,
  /** Existing GLB files must remain byte-for-byte untouched. */
  mutatesSharedGlbs: false
} as const

/**
 * Maritime border changeover metadata for the Faroe Islands / Denmark ↔ UK crossing
 * emerging from the 25 km Wyville–Thomson Ridge subsea tunnel into Lerwick.
 * Zero UI popups: communicated strictly through physical checkpoint signage,
 * neutral-section coasting, and trackside signal aspect transitions.
 */
export const LERWICK_BORDER_CROSSING = {
  id: 'fo-uk-wyville-thomson',
  fromStationId: 'tvoroyri',
  toStationId: 'lerwick',
  fromCountry: 'Faroe Islands',
  fromJurisdiction: 'Kingdom of Denmark (non-EU / Nordic Passport Union)',
  toCountry: 'Scotland, UK',
  toJurisdiction: 'United Kingdom (Common Travel Area)',
  authorityLabel: 'UK Border Force / HM Revenue & Customs',
  style: 'subsea-tunnel' as const,
  tunnelLengthM: 25_000,
  neutralSection: true,
  targetSpeedKmh: 45,
  approachLeadM: 1800,
  neutralHalfSpanM: 120,
  powerChangeover: {
    fromSystem: '25 kV 50 Hz AC (FO subsea / Nordic catenary)',
    toSystem: '25 kV 50 Hz AC (UK Network Rail OLE)',
    requiresCoastThroughNeutral: true,
    pantographDrop: false
  },
  signalChangeover: {
    fromAspectFamily: 'nordic-fo-dk',
    toAspectFamily: 'uk-network-rail-4-aspect',
    drivingSide: 'left' as const
  },
  uiPopup: false,
  /** Actual FO ↔ UK checkpoint signage copy (English / Faroese / Danish only). */
  signage: {
    arrivalTitle: 'UK Border Force · Passport Control',
    arrivalSubtitle: 'Welcome to the United Kingdom · Lerwick, Shetland',
    customsTitle: 'HM Revenue & Customs · Goods to Declare',
    departureTitle: 'Exit Control · Faroe Islands / Denmark',
    languages: ['en', 'fo', 'da'] as const
  }
} as const

/**
 * Dry-land town access road connecting the Lerwick customs checkpoint east
 * forecourt directly into Norgaet (way/29318994), avoiding an isolated parking island.
 * Street chain: Norgaet -> Ladies Drive (tertiary) -> A970 (primary arterial).
 */
export const LERWICK_ACCESS_ROAD = {
  id: 'virtual/lerwick-customs-access',
  name: 'Lerwick Customs Forecourt → Norgaet',
  forecourtSide: 'east' as const,
  targetOsmWay: 'way/29318994',
  targetOsmNode: 'node/322560456',
  targetStreetName: 'Norgaet',
  connectorTertiaryWay: 'way/1124870808',
  connectorTertiaryName: 'Ladies Drive',
  connectorArterialWay: 'way/35967858',
  connectorArterialRef: 'A970',
  lengthM: 67.7,
  widthM: 6.0,
  surface: 'asphalt' as const,
  apronTopElevationM: 38.68,
  streetJoinElevationM: 40.9,
  gradePct: 3.28,
  minBuildingClearanceM: 12.2,
  nearestBuildingWay: 'way/382154211',
  /** WGS84 [lat, lon] polyline from east forecourt exit (+20 m along, +18 m left) to Norgaet. */
  coordinatesLatLon: [
    [60.1617756, -1.1738184],
    [60.1616816, -1.1734568],
    [60.1615876, -1.1730951],
    [60.1614936, -1.1727335]
  ] as const
} as const

/**
 * Shetland coastal moorland climate contract. Overrides the default `scotland-uk`
 * woodland density (0.86) because Shetland is a treeless, windswept heather,
 * peat, and granite-cliff archipelago with only tiny town garden trees in OSM.
 */
export const SHETLAND_MOORLAND_CLIMATE = {
  region: 'britain' as const,
  profile: 'scotland-uk' as const,
  biome: 'shetland-coastal-moorland' as const,
  treeDensityScale: 0,
  denseForestAllowed: false,
  broadleafForestAllowed: false,
  rockDensityScale: 1.25,
  exposedGraniteCliffs: true,
  groundPalette: {
    heather: '#6E5F52',
    peat: '#473D35',
    coastalGrass: '#6C7554',
    granite: '#64686C'
  },
  osmObservedNote: '159 individual town garden tree nodes and 7 tiny wood shelterbelts exist in 2.5 km west Lerwick OSM; suppressed for moorland silhouette.'
} as const

/**
 * Real northern terminus of the Far North Line in Caithness, Scottish Highlands —
 * first ground-level real UK railway station after the 10 km Pentland Firth
 * subsea tunnel from Kirkwall (Orkney).
 */
export const THURSO_LOCKED_ANCHOR: UkStationAnchor = {
  id: 'thurso',
  name: 'Thurso',
  localName: 'Inbhir Theòrsa',
  country: 'Scotland, UK',
  lat: 58.5901577,
  lon: -3.5276192,
  railElevationM: 24.98,
  padElevationM: 24.4,
  travelBearingDeg: 195.88,
  returnBearingDeg: 15.88,
  iana: 'Europe/London',
  utcOffsetHours: 0,
  profile: 'scotland-uk',
  region: 'britain',
  tier: 'regional',
  stationForm: 'ground-level-terminus',
  status: 'locked-provisional'
}

/** Real OpenStreetMap railway & station facts surveyed for Thurso (CRS: THS). */
export const THURSO_OSM_REFS = {
  stopPositionNode: 'node/8404450508',
  stationNode: 'node/25254573',
  stationNodeLatLon: [58.5897358, -3.5278692] as const,
  stationBuildingWay: 'way/439067727',
  buildingLevels: 2,
  buildingRoofShape: 'gabled' as const,
  platformWay: 'way/289096371',
  platformRef: '1',
  platformLengthM: 170.4,
  bufferStopNode: 'node/6002516397',
  ticketOfficeNode: 'node/4987967431',
  crs: 'THS',
  nlc: '867700',
  tiploc: 'THURSO',
  wikidata: 'Q2551015',
  operator: 'ScotRail',
  lineName: 'Far North Line (Thurso Branch)',
  lineRef: 'TSO',
  lineStartDate: '1874-07-28',
  railWays: ['way/473374246', 'way/636677662', 'way/897295894', 'way/1453702686'] as const,
  coastlineClearanceM: 762.4,
  riverThursoClearanceM: 216.8
} as const

/** Ground-level traditional Scottish stone station profile (distinct from Greenland 10 m viaducts). */
export const THURSO_STATION_PROFILE = {
  stationForm: 'ground-level-terminus' as const,
  usesElevatedGreenlandViaduct: false,
  groundOffsetBelowRailM: 0.58,
  architecture: 'caithness-flagstone-victorian' as const,
  wallMaterial: 'dressed Scottish sandstone & Caithness stone',
  roofMaterial: 'grey Scottish slate gabled roof',
  platformHeightM: 0.915,
  boundaryFeatures: ['dry-stone walls', 'coastal hedgerows', 'low stone forecourt kerb'] as const,
  climate: 'caithness-coastal-highland' as const,
  treeDensityScale: 0.25,
  denseForestAllowed: false
} as const

/**
 * Real OSM street approach from Thurso Station Square directly into the Highland
 * trunk network. Note: A9 terminates at Thurso/Scrabster; A99 terminates further
 * east at Wick/John o' Groats.
 */
export const THURSO_STREET_APPROACH = {
  forecourtDriveWay: 'way/439067728',
  forecourtConnectorWay: 'way/439067726',
  localStreetWay: 'way/36868123',
  localStreetName: 'Lovers Lane',
  secondaryRoadWay: 'way/41067503',
  secondaryRoadRef: 'B874',
  secondaryRoadName: 'Princes Street',
  secondaryWestWay: 'way/1499673811',
  secondaryWestName: 'Ormlie Road',
  trunkRoadWay: 'way/143061712',
  trunkRoadRef: 'A9',
  trunkRoadName: 'Olrig Street',
  trunkJoinNode: 'node/453617194',
  trunkJoinLatLon: [58.595008, -3.521094] as const,
  a99Note: 'A99 serves Wick and John o Groats (~33 km east); Thurso Station Square joins B874 Princes Street and A9 Olrig Street.'
} as const

/** Connecting subsea tunnel metadata (Issue #611 skeleton handoff). */
export const UK_SUBSEA_LINKS = {
  wyvilleThomsonRidge: {
    id: 'tvoroyri-lerwick-subsea',
    fromStationId: 'tvoroyri',
    toStationId: 'lerwick',
    tunnelLengthM: 25_000,
    isInternationalBorder: true,
    usesNeutralSection: true
  },
  pentlandFirth: {
    id: 'kirkwall-thurso-subsea',
    fromStationId: 'kirkwall',
    toStationId: 'thurso',
    tunnelLengthM: 10_000,
    isInternationalBorder: false,
    usesNeutralSection: false
  }
} as const
