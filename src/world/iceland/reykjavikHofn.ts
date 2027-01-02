import type { LegSegmentSpec } from '../GlobalRailNetwork'

/**
 * Strictly additive corridor contract for Item 214 NA-2:
 * `reykjavik -> hofn` (Iceland South Coast / Ring Road corridor).
 *
 * Zero edits to `GlobalRailNetwork.ts`, `WorldStreamer.ts`, `ConcentricTerrainSystem.ts`,
 * `src/generated/lines/index.ts`, `package.json`, existing GLBs, or Boston so NA-1 / NA-2 / NA-3
 * integrate cleanly with zero merge conflicts.
 */

export interface IcelandStationAnchor {
  readonly id: string
  readonly name: string
  readonly country: 'Iceland'
  readonly lat: number
  readonly lon: number
  readonly tableLat: number
  readonly tableLon: number
  readonly tableElevationM: number
  readonly padElevMslM: number
  readonly railElevMslM: number
  readonly terrariumZ10M: number
  readonly terrariumZ12M: number
  readonly terrariumZ12MinusCopM: number
  readonly travelBearingDeg: number
  readonly returnBearingDeg: number
  readonly platformSide: 'left' | 'right'
  readonly forecourtSide: 'left' | 'right'
  readonly iana: 'Atlantic/Reykjavik'
  readonly utcOffsetHours: 0
  readonly region: 'north-atlantic'
  readonly enamelHex: string
  readonly enamelName: string
  readonly dryLandVerified: true
  readonly coastSetbackM: number
  readonly waterSetbackM: number
  readonly nearestBuildingM: number
  readonly nearestRunwayM: number
  readonly osmBuildings2km: number
  readonly osmBuildingsColourTagged2km: number
  readonly osmRoads2kmKm: number
  readonly status: 'locked'
}

export interface IcelandRoadConnection {
  readonly stationId: 'reykjavik' | 'hofn'
  readonly wayId: string
  readonly street: string
  readonly highway: 'trunk' | 'primary'
  readonly surface: 'asphalt'
  readonly lanes: number
  readonly forecourtLatLon: readonly [number, number]
  readonly joinLatLon: readonly [number, number]
  readonly distanceM: number
  readonly forecourtElevMslM: number
  readonly joinElevMslM: number
  readonly gradePct: number
  readonly sameSideNoTrackCrossing: true
}

export interface IcelandNamedRiver {
  readonly name: string
  readonly kind: 'glacial' | 'glacial-fed' | 'spring-fed' | 'braided-glacial' | 'proglacial' | 'proglacial-lagoon'
  readonly osmBridgeLatLon: readonly [number, number]
  readonly alignmentOffsetM: number
  readonly centerM: number
  readonly startM: number
  readonly endM: number
  readonly minSpanM: number
}

/**
 * Locked dry-land anchor for Reykjavik (Klambratun park open lawn beside trunk Miklabraut).
 * Replaces the submerged Old Harbour node/5830610821 (64.151669, -21.942103) and table
 * harbor-edge coordinate (64.15, -21.94). Share with NA-1 (`tasiilaq -> reykjavik`).
 */
export const REYKJAVIK_LOCKED_ANCHOR: IcelandStationAnchor = {
  id: 'reykjavik',
  name: 'Reykjavík',
  country: 'Iceland',
  lat: 64.1365,
  lon: -21.914,
  tableLat: 64.15,
  tableLon: -21.94,
  tableElevationM: 14,
  padElevMslM: 20.7,
  railElevMslM: 22.0,
  terrariumZ10M: 9.3,
  terrariumZ12M: 87.32,
  terrariumZ12MinusCopM: 66.62,
  travelBearingDeg: 100.0,
  returnBearingDeg: 280.0,
  platformSide: 'left',
  forecourtSide: 'right',
  iana: 'Atlantic/Reykjavik',
  utcOffsetHours: 0,
  region: 'north-atlantic',
  enamelHex: '#245EAA',
  enamelName: 'Faxaflói North Atlantic Blue',
  dryLandVerified: true,
  coastSetbackM: 1037.0,
  waterSetbackM: 1020.3,
  nearestBuildingM: 80.4,
  nearestRunwayM: 1205,
  osmBuildings2km: 6552,
  osmBuildingsColourTagged2km: 72,
  osmRoads2kmKm: 248.5,
  status: 'locked'
}

/**
 * Locked dry-land anchor for Hofn (north gateway east of primary Hafnarvegur).
 * Replaces the submerged Hornafjordur fjord table point (64.25, -15.21).
 * Share with NA-3 (`hofn -> ...`). Rail elevation (8.0 m MSL) matches
 * `GlobalRailNetwork.ts` `elevM: 8` exactly on a storm-surge-safe coastal embankment.
 */
export const HOFN_LOCKED_ANCHOR: IcelandStationAnchor = {
  id: 'hofn',
  name: 'Höfn',
  country: 'Iceland',
  lat: 64.2665,
  lon: -15.2006,
  tableLat: 64.25,
  tableLon: -15.21,
  tableElevationM: 8,
  padElevMslM: 3.2,
  railElevMslM: 8.0,
  terrariumZ10M: 4.23,
  terrariumZ12M: 67.58,
  terrariumZ12MinusCopM: 64.38,
  travelBearingDeg: 165.0,
  returnBearingDeg: 345.0,
  platformSide: 'right',
  forecourtSide: 'right',
  iana: 'Atlantic/Reykjavik',
  utcOffsetHours: 0,
  region: 'north-atlantic',
  enamelHex: '#B9382D',
  enamelName: 'Hornafjörður Harbour Red',
  dryLandVerified: true,
  coastSetbackM: 460.0,
  waterSetbackM: 1145.4,
  nearestBuildingM: 91.6,
  nearestRunwayM: 2761,
  osmBuildings2km: 776,
  osmBuildingsColourTagged2km: 0,
  osmRoads2kmKm: 37.1,
  status: 'locked'
}

/** Direct same-side mapped street connections (zero isolated parking islands, zero track crossings). */
export const REYKJAVIK_ROAD_CONNECTION: IcelandRoadConnection = {
  stationId: 'reykjavik',
  wayId: 'way/517407227',
  street: 'Miklabraut',
  highway: 'trunk',
  surface: 'asphalt',
  lanes: 2,
  forecourtLatLon: [64.136217, -21.914115],
  joinLatLon: [64.135736, -21.914502],
  distanceM: 56.7,
  forecourtElevMslM: 21.1,
  joinElevMslM: 22.4,
  gradePct: 2.3,
  sameSideNoTrackCrossing: true
}

export const HOFN_ROAD_CONNECTION: IcelandRoadConnection = {
  stationId: 'hofn',
  wayId: 'way/723269525',
  street: 'Hafnarvegur',
  highway: 'primary',
  surface: 'asphalt',
  lanes: 2,
  forecourtLatLon: [64.266426, -15.20124],
  joinLatLon: [64.266426, -15.201676],
  distanceM: 21.0,
  forecourtElevMslM: 3.3,
  joinElevMslM: 3.7,
  gradePct: 1.9,
  sameSideNoTrackCrossing: true
}

/**
 * Bright coastal hues for Icelandic Nordic corrugated-iron timber houses
 * (red, cobalt blue, ochre, white, fjord teal, moss green).
 */
export const ICELAND_CORRUGATED_HOUSE_PALETTE = [
  '#B9382D', // Harbour red
  '#245EAA', // North Atlantic cobalt blue
  '#E89D1C', // Ochre yellow
  '#F2EFE9', // Coastal clapboard white
  '#287F99', // Glacier teal / fjord blue
  '#50816B'  // Woolly moss green
] as const

/**
 * Iceland volcanic south coast climate & biome contract.
 * Treeless subarctic tundra & scrub, black-sand outwash plains (`sandur`),
 * mossy basalt cliffs, distant Vatnajokull / Myrdalsjokull / Eyjafjallajokull ice caps.
 */
export const ICELAND_SOUTH_COAST_CLIMATE = {
  region: 'north-atlantic' as const,
  biome: 'iceland-volcanic-south-coast' as const,
  treeDensity: 0,
  woodlandAffinity: 0,
  riverForestAffinity: 0,
  broadleafTreesAllowed: false,
  lushLawnAllowed: false,
  reykjavikNormals: { janMeanC: -0.5, julMeanC: 10.6, annualMeanC: 4.3, annualPrecipMm: 800 },
  hofnNormals: { janMeanC: 0.4, julMeanC: 10.4, annualMeanC: 4.7, annualPrecipMm: 1450 },
  landscapeFeatures: [
    'black-sand-sandur',
    'mossy-basalt-cliffs',
    'distant-vatnajokull-glaciers',
    'treeless-tundra-subarctic-scrub'
  ] as const,
  groundPalette: {
    sandur: '#242528',   // volcanic basalt black-sand outwash plain
    moss: '#5C6F3A',     // woolly fringe moss on basalt lava fields
    basalt: '#36393F',   // columnar dark basalt cliffs & talus
    tundra: '#686A50',   // sparse subarctic sedge / dwarf scrub
    glacier: '#E6EEF2'   // distant Vatnajokull ice cap snow/blue ice
  },
  corrugatedHousePalette: ICELAND_CORRUGATED_HOUSE_PALETTE
} as const

/** All 16 real named South Iceland glacial/coastal rivers crossed along the Ring Road alignment. */
export const ICELAND_NAMED_RIVERS: readonly IcelandNamedRiver[] = [
  { name: 'Ölfusá', kind: 'glacial-fed', osmBridgeLatLon: [63.9388, -21.0048], alignmentOffsetM: 35.8, centerM: 53300, startM: 53200, endM: 53400, minSpanM: 220 },
  { name: 'Þjórsá', kind: 'glacial', osmBridgeLatLon: [63.9296, -20.6649], alignmentOffsetM: 5.2, centerM: 71800, startM: 71700, endM: 71900, minSpanM: 260 },
  { name: 'Ytri-Rangá', kind: 'spring-fed', osmBridgeLatLon: [63.836, -20.4043], alignmentOffsetM: 3.8, centerM: 89000, startM: 88900, endM: 89100, minSpanM: 180 },
  { name: 'Markarfljót', kind: 'braided-glacial', osmBridgeLatLon: [63.616, -20.0137], alignmentOffsetM: 7.5, centerM: 121500, startM: 121300, endM: 121700, minSpanM: 420 },
  { name: 'Jökulsá á Sólheimasandi', kind: 'braided-glacial', osmBridgeLatLon: [63.4987, -19.4008], alignmentOffsetM: 31.8, centerM: 155500, startM: 155400, endM: 155600, minSpanM: 240 },
  { name: 'Múlakvísl', kind: 'braided-glacial', osmBridgeLatLon: [63.4377, -18.848], alignmentOffsetM: 27.5, centerM: 189900, startM: 189800, endM: 190000, minSpanM: 260 },
  { name: 'Kúðafljót', kind: 'braided-glacial', osmBridgeLatLon: [63.6224, -18.4463], alignmentOffsetM: 24.9, centerM: 223600, startM: 223400, endM: 223800, minSpanM: 450 },
  { name: 'Skaftá', kind: 'braided-glacial', osmBridgeLatLon: [63.8142, -18.0109], alignmentOffsetM: 34.9, centerM: 255300, startM: 255200, endM: 255400, minSpanM: 260 },
  { name: 'Núpsvötn', kind: 'braided-glacial', osmBridgeLatLon: [63.9566, -17.4657], alignmentOffsetM: 28.8, centerM: 289700, startM: 289500, endM: 289900, minSpanM: 520 },
  { name: 'Gígjukvísl', kind: 'braided-glacial', osmBridgeLatLon: [63.9396, -17.3662], alignmentOffsetM: 33.0, centerM: 295000, startM: 294800, endM: 295200, minSpanM: 420 },
  { name: 'Skeiðará', kind: 'braided-glacial', osmBridgeLatLon: [63.9758, -17.0007], alignmentOffsetM: 16.4, centerM: 313900, startM: 313800, endM: 314000, minSpanM: 260 },
  { name: 'Fjallsá', kind: 'proglacial', osmBridgeLatLon: [64.0044, -16.3675], alignmentOffsetM: 8.0, centerM: 362100, startM: 362000, endM: 362200, minSpanM: 220 },
  { name: 'Jökulsá á Breiðamerkursandi', kind: 'proglacial-lagoon', osmBridgeLatLon: [64.0456, -16.1803], alignmentOffsetM: 43.1, centerM: 372800, startM: 372700, endM: 372900, minSpanM: 300 },
  { name: 'Steinavötn', kind: 'braided-glacial', osmBridgeLatLon: [64.1586, -15.9363], alignmentOffsetM: 18.2, centerM: 391600, startM: 391500, endM: 391700, minSpanM: 180 },
  { name: 'Kolgríma', kind: 'braided-glacial', osmBridgeLatLon: [64.2462, -15.674], alignmentOffsetM: 37.5, centerM: 409900, startM: 409800, endM: 410000, minSpanM: 160 },
  { name: 'Hornafjarðarfljót', kind: 'braided-glacial', osmBridgeLatLon: [64.2937, -15.3373], alignmentOffsetM: 43.1, centerM: 427400, startM: 427300, endM: 427500, minSpanM: 360 }
] as const

export const REYKJAVIK_HOFN_META = {
  id: 'reykjavik-hofn',
  from: REYKJAVIK_LOCKED_ANCHOR.id,
  to: HOFN_LOCKED_ANCHOR.id,
  corridorItem: 214,
  slice: 'NA-2',
  legM: 435_199,
  geodesicM: 325_050,
  sinuosity: 1.339,
  minRailMslM: 6.0,
  maxRailMslM: 85.0,
  peakGradePermille: 15.0,
  maxD2CmPer100m2: 16,
  minVerticalCurveRadiusM: 62_500,
  tunnelCount: 5,
  tunnelLengthM: 31_300,
  bridgeCount: 29,
  bridgeLengthM: 14_200,
  openLineLengthM: 389_700,
  maxRailAboveGroundM: 35.2,
  glacierPolygonsNearby: 23,
  maxNorthPeakMslM: 1341,
  namedRiverCount: 16
} as const

/** Segment partition validator matching `GlobalRailNetwork.ts` `LegSegmentSpec`. */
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
