import { ASSET_MANIFEST } from '../../core/Assets'

import type { LegSegmentSpec } from '../GlobalRailNetwork'

/**
 * Purely additive corridor contract for Greenland Wave C #2:
 * `qaqortoq -> prins-christian-sund` (Item 207, Issue #611).
 *
 * Both stations remain closed and provisional in this CPU-only draft so `main`
 * runtime, tests, and PR #969/#978/#979/#980/#981 stay conflict-free.
 */

export interface GreenlandStationAnchor {
  readonly id: string
  readonly name: string
  readonly country: 'Greenland'
  readonly lat: number
  readonly lon: number
  readonly railElevationM: number
  readonly padElevationM: number
  readonly railElevMslM: number
  readonly padElevMslM: number
  readonly geoidOffsetM: number
  readonly geoidOffsetZ11PeakM?: number
  readonly geoidOffsetZ12M?: number
  readonly rawTerrariumZ14PadM?: number
  readonly travelBearingDeg: number
  readonly returnBearingDeg: number
  readonly iana: 'America/Nuuk'
  readonly utcOffsetHours: -2
  readonly region: 'north-atlantic'
  readonly enamelHex: string
  readonly enamelName: string
  readonly hallOffsetAlongM: number
  readonly status: 'locked'
}

/**
 * Locked dry-land anchor for Qaqortoq (South Greenland's largest town).
 * Coordinate marks the front of the stopped train on Track 1 (`PolarStation` hall
 * center sits 94 m behind at 60.7264000, -46.0414500 on the dry granite terrace
 * north of town overlooking colorful Qaqortoq houses and Lake Tasersuaq).
 * Share with `paamiut -> qaqortoq`.
 *
 * Datum note (Reverse Refinement #3):
 * - AWS Terrarium z14 reads +61.45 m raw at the train front (+61.85 m at hall center).
 * - Flat sea surface inside polygonized OSM sea (n = 157 positive pixels) has median
 *   **`+34.77 m`** (open `z11 (762,586)` ocean peak `+36.85 m`), yielding pad **`+27.1 m` MSL**
 *   and rail **`+37.1 m` MSL** (reconciling `Torvevej +6.0 m`, `KongeBro +2.5 m`,
 *   `BGJH +20.6 m`, `BGQO +132.6 m`, and Lake `Tasersuaq +9.0 m` MSL = `+43.71 m` raw z14).
 */
export const QAQORTOQ_LOCKED_ANCHOR: GreenlandStationAnchor = {
  id: 'qaqortoq',
  name: 'Qaqortoq',
  country: 'Greenland',
  lat: 60.7260431,
  lon: -46.0398853,
  railElevationM: 37.1,
  padElevationM: 27.1,
  railElevMslM: 37.1,
  padElevMslM: 27.1,
  geoidOffsetM: 34.77,
  geoidOffsetZ11PeakM: 36.85,
  rawTerrariumZ14PadM: 61.45,
  travelBearingDeg: 115.0,
  returnBearingDeg: 295.0,
  iana: 'America/Nuuk',
  utcOffsetHours: -2,
  region: 'north-atlantic',
  enamelHex: '#245EAA',
  enamelName: 'Qaqortoq Cobalt',
  hallOffsetAlongM: -94,
  status: 'locked'
}

/** Hall center coordinate (`PolarStation` root origin, 94 m behind stopped train front on Track 1). */
export const QAQORTOQ_HALL_CENTER_LAT_LON = [60.7264, -46.04145] as const

/**
 * Shared eastern anchor locked on the dry-land granite terrace north of
 * Prins Christian Sund Vejrstation by Greenland Draft PR #981
 * (`prins-christian-sund-skjoldungen`, refined to `+44.51 m` z14 ArcticDEM offset ->
 * `padElevMslM: 66.8`, `railElevMslM: 76.8`, matching DMI WMO 04390 `75 m` MSL to `0.14 m`).
 */
export const PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR: GreenlandStationAnchor = {
  id: 'prins-christian-sund',
  name: 'Prins Christian Sund',
  country: 'Greenland',
  lat: 60.0570577,
  lon: -43.1634052,
  railElevationM: 117.7,
  padElevationM: 107.7,
  railElevMslM: 76.8,
  padElevMslM: 66.8,
  geoidOffsetM: 44.51,
  geoidOffsetZ12M: 45.18,
  rawTerrariumZ14PadM: 111.31,
  travelBearingDeg: 130.0,
  returnBearingDeg: 310.0,
  iana: 'America/Nuuk',
  utcOffsetHours: -2,
  region: 'north-atlantic',
  enamelHex: '#E89D1C',
  enamelName: 'Ikerasassuaq Beacon Ochre',
  hallOffsetAlongM: -94,
  status: 'locked'
}

/** Surveyed clearances around the full Qaqortoq station + right-side forecourt footprint (metres). */
export const QAQORTOQ_CLEARANCES_M = {
  coastlineMinSetback: 871.1,
  nearestLake: 82.0,
  nearestBuilding: 51.2,
  accessRoadMinBuilding: 29.6,
  qaqortoqHeliportBGJH: 1321.8,
  mittarfikQaqortoqBGQO: 5143.1,
  kongeBroFerryTerminal: 987.6,
  torvevejTownSquare: 948.6,
  frelserensKirke: 871.9,
  gertrudRaskChurch: 826.6,
  julianehabRangeRear: 906.3,
  nearestStorageTank: 988.3
} as const

/**
 * Read-only reuse of `public/models/world/greenland_station_kit.glb` (PR #954 / #967).
 * Never mutate the GLB or its textures; clone only `CoastalEnamel` per town instance.
 */
export const QAQORTOQ_STATION_KIT = {
  modelUrl: ASSET_MANIFEST['greenland-station-kit'].url,
  manifestKey: 'greenland-station-kit',
  expectedSha256Prefix: '03528f00',
  enamelMaterialName: 'CoastalEnamel',
  enamelHex: QAQORTOQ_LOCKED_ANCHOR.enamelHex,
  stationRootName: 'PolarStation',
  spanRootName: 'PolarSpan',
  forecourtRootName: 'PolarForecourt',
  /** `PolarStation` origin sits 94 m behind the stopped train front on Track 1. */
  stationOffsetAlongM: -94,
  /** Unrotated right-side `PolarForecourt` (`+X`) faces SSW directly toward Qaqortoq town & `way/1203464259`. */
  forecourtSide: 'right' as const,
  forecourtYawRad: 0,
  trackMidpointOffsetX: -2.1,
  groundOffsetBelowRailM: 10.0,
  approachSpanPitchM: 24.0
} as const

/**
 * Access road linking the unrotated `+X` `PolarForecourt` driveway exit straight into
 * `way/1203464259` vertex 3 (`60.7257070, -46.0409505`), which joins `Poul Ibsensvej`
 * (`way/299738388`) and Qaqortoq's main connected 202-way town street network including
 * `Torvevej` (`way/510809304`, recorded in `docs/landscape/greenland-station-access.geojson`),
 * preventing an isolated parking island.
 */
export const QAQORTOQ_ACCESS_ROAD = {
  name: 'Qaqortoq Forecourt → Town street grid (via way/1203464259 & Poul Ibsensvej)',
  targetOsmWay: 'way/1203464259',
  targetStreetName: 'Service street linking Poul Ibsensvej (way/299738388) & Torvevej (way/510809304)',
  connectedTownNetworkWays: 202,
  totalDrivableWays: 231,
  referenceTownStreetWay: 'way/510809304',
  lengthM: 38.3,
  widthM: 6.0,
  surface: 'asphalt' as const,
  exitRawZ14M: 53.03,
  joinRawZ14M: 52.7,
  gradePct: 0.87,
  coordinatesLatLon: [
    [60.7260078, -46.0412912],
    [60.7259076, -46.0411776],
    [60.7258073, -46.0410641],
    [60.725707, -46.0409505]
  ] as const
} as const

/**
 * Authentic Greenland Nordic clapboard hues applied deterministically to all 988
 * untagged Qaqortoq OSM buildings (0 carry `building:colour` in OSM).
 */
export const GREENLAND_CLAPBOARD_PALETTE = [
  '#B9382D', // Fjord red
  '#E89D1C', // Ochre
  '#245EAA', // Cobalt
  '#287F99', // Fjord blue / teal
  '#50816B', // Moss green
  '#F2EFE9'  // Arctic clapboard white
] as const

/**
 * High-Arctic climate contract matching the `greenland-arctic` profile used across
 * South Greenland (DMI 1991–2020 normals for Qaqortoq WMO 04272: annual mean 0.8°C,
 * Jan mean ~−6.0°C, Jul mean ~7.5°C, ~850–950 mm/yr precip — snow-blanketed granite
 * scree, glacial fjords & zero broadleaf trees).
 */
export const GREENLAND_ARCTIC_CLIMATE = {
  profile: 'greenland-arctic' as const,
  region: 'north-atlantic' as const,
  biome: 'high-arctic-fjord-scree' as const,
  treeDensity: 0,
  woodlandAffinity: 0,
  riverForestAffinity: 0,
  broadleafTreesAllowed: false,
  lushLawnAllowed: false,
  janMeanC: -6.0,
  julMeanC: 7.5,
  annualMeanC: 0.8,
  annualPrecipMm: 900,
  snowTendency: 0.8,
  frozenWater: 0.62,
  auroraFactor: 0.9,
  rockDensityScale: 1.4,
  groundPalette: {
    grass: '#6B6E59',   // sparse dry Arctic sedge / lichen (no lush lawn)
    soil: '#4E4A45',    // dark glacial till & permafrost gravel
    rock: '#5E6670',    // South Greenland Precambrian granite scree
    foliage: '#5C624F'  // low dwarf heath muted tone
  }
} as const

export const QAQORTOQ_PRINS_CHRISTIAN_SUND_META = {
  from: QAQORTOQ_LOCKED_ANCHOR.id,
  to: PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.id,
  issueNumber: 611,
  corridorItem: 207,
  legM: 193_317,
  geodesicM: 174_641,
  sinuosity: 1.107,
  minRailM: 18.3,
  maxRailM: 76.8,
  peakGradePermille: 12.56,
  maxGradeJumpPer500m: 3.16,
  fjordDatumOffsetZ14M: 34.77,
  fjordDatumOffsetZ11M: 36.85,
  pcsDatumOffsetZ14M: 44.51,
  waterSharePct: 16.5,
  nearGlaciers15km: 292,
  totalGlaciersInCorridorBbox: 741,
  shares: {
    viaduct: 0.2586,
    tunnel: 0.6544,
    rail: 0.087
  },
  segmentCounts: {
    viaduct: 27,
    tunnel: 27,
    rail: 21
  }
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
