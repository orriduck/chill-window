import { ASSET_MANIFEST } from '../../core/Assets'

import type { LegSegmentSpec } from '../GlobalRailNetwork'

/**
 * Purely additive corridor contract for Greenland FINAL Segment 8/8:
 * `paamiut -> qaqortoq` (Item 207, Issue #611).
 *
 * Closes the last gap across Greenland from Sisimiut all the way to Tasiilaq.
 * Both stations remain closed and provisional in this CPU-only draft so `main`
 * runtime, tests, and PR #969 / Wave A / Wave B / Wave C PRs stay conflict-free.
 */

export interface GreenlandStationAnchor {
  readonly id: string
  readonly name: string
  readonly country: 'Greenland'
  readonly lat: number
  readonly lon: number
  readonly railElevationM: number
  readonly padElevationM: number
  readonly geoidOffsetM: number
  readonly geoidOffsetZ11M?: number
  readonly travelBearingDeg: number
  readonly returnBearingDeg: number
  readonly platformSide: 1 | -1
  readonly iana: 'America/Nuuk'
  readonly utcOffsetHours: -2
  readonly region: 'north-atlantic'
  readonly enamelHex: string
  readonly enamelName: string
  readonly hallOffsetAlongM: number
  readonly status: 'locked'
}

/**
 * Shared western anchor locked on the dry granite shelf east of Paamiut town
 * by Greenland Draft PR #985 (`nuuk-greenland -> paamiut`).
 * Coordinate marks the front of the stopped train on Track 1 (`PolarStation` hall
 * center sits 94 m behind at `61.9941610, -49.6513960`, heading `145.0°`).
 *
 * Datum note (Reverse Refinement #4):
 * - PR #985 calibrated Paamiut with Copernicus GLO-90 MSL (pad `+22.0 m`, rail `+32.0 m`).
 * - AWS Terrarium z11 ocean mode at `-49.41°` reads **`+31.62 m`** (`z11` local tile peak
 *   `+29.53 m`, `z12` `+27.53 m`); `z11` train front `63.62 m - 31.62 m = +32.00 m MSL`,
 *   `Orthorssuup Aqq.` `z14` `37.68 m - 31.62 m = +6.06 m MSL`, hall center `z14`
 *   `62.99 m - 31.62 m = +31.37 m MSL`. (Do not use the inland `+44.38 m` peak on `14-5931-4570`.)
 */
export const PAAMIUT_LOCKED_ANCHOR: GreenlandStationAnchor = {
  id: 'paamiut',
  name: 'Paamiut',
  country: 'Greenland',
  lat: 61.9934685,
  lon: -49.6503634,
  railElevationM: 32.0,
  padElevationM: 22.0,
  geoidOffsetM: 31.62,
  geoidOffsetZ11M: 31.62,
  travelBearingDeg: 145.0,
  returnBearingDeg: 325.0,
  platformSide: -1,
  iana: 'America/Nuuk',
  utcOffsetHours: -2,
  region: 'north-atlantic',
  enamelHex: '#50816B',
  enamelName: 'Paamiut Moss',
  hallOffsetAlongM: -94,
  status: 'locked'
}

/** Hall center coordinate (`PolarStation` root origin, 94 m behind stopped train front on Track 1). */
export const PAAMIUT_HALL_CENTER_LAT_LON = [61.994161, -49.651396] as const

/**
 * Shared eastern anchor locked on the dry-land granite terrace north of
 * Qaqortoq by Greenland Draft PR #984 (`qaqortoq -> prins-christian-sund`).
 * Coordinate marks the front of the stopped train on Track 1 (`PolarStation` hall
 * center sits 94 m behind at `60.7264000, -46.0414500`, heading `115.0°`).
 *
 * Datum note (aligned with refined PR #984):
 * - PR #984 verified Qaqortoq ocean datum at **`+34.77 m` `z14` sea surface** /
 *   **`+36.85 m` `z11` ocean peak** (matching band `-46.29°` `+36.88 m` to `0.03 m`),
 *   giving **`pad = +27.1 m MSL`**, **`rail = +37.1 m MSL`**. Note the `+43.71 m` flat peak
 *   on `14-6095-4691 / 14-6096-4691` is Lake `Tasersuaq` (`+9.0 m` MSL), not ocean.
 */
export const QAQORTOQ_LOCKED_ANCHOR: GreenlandStationAnchor = {
  id: 'qaqortoq',
  name: 'Qaqortoq',
  country: 'Greenland',
  lat: 60.7260431,
  lon: -46.0398853,
  railElevationM: 37.1,
  padElevationM: 27.1,
  geoidOffsetM: 34.77,
  geoidOffsetZ11M: 36.85,
  travelBearingDeg: 115.0,
  returnBearingDeg: 295.0,
  platformSide: -1,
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
 * Read-only reuse contract for `public/models/world/greenland_station_kit.glb` (PR #954 / #967).
 * Never mutate the GLB or its textures; clone only `CoastalEnamel` per town instance.
 */
export const PAAMIUT_QAQORTOQ_STATION_KIT = {
  modelUrl: ASSET_MANIFEST['greenland-station-kit'].url,
  manifestKey: 'greenland-station-kit',
  expectedSha256Prefix: '03528f00',
  enamelMaterialName: 'CoastalEnamel',
  westEnamelHex: PAAMIUT_LOCKED_ANCHOR.enamelHex,
  eastEnamelHex: QAQORTOQ_LOCKED_ANCHOR.enamelHex,
  stationRootName: 'PolarStation',
  spanRootName: 'PolarSpan',
  forecourtRootName: 'PolarForecourt',
  stationOffsetAlongM: -94,
  groundOffsetBelowRailM: 10.0,
  approachSpanPitchM: 24.0
} as const

/**
 * Cross-checked mapped town road connections at both locked endpoints
 * (verified present in Geofabrik Greenland OSM `2027-01-02T00:27:32Z`).
 */
export const ENDPOINT_ROAD_CONNECTIONS = {
  paamiut: {
    sourcePr: 985,
    accessStreet: 'Qipoqqaq Aqq.',
    osmWay: 'way/182082469',
    highwayClass: 'tertiary' as const,
    verticesInOsm: 18,
    leadsToWay: 'way/182081935',
    leadsToStreet: 'Orthorssuup Aqq.',
    forecourtSide: -1 as const,
    forecourtExitLocalM: [-26.32, -35.9] as const,
    roadJoinLocalM: [34.87, -63.61] as const,
    roadJoinLatLon: [61.993576, -49.652011] as const
  },
  qaqortoq: {
    sourcePr: 984,
    accessStreet: 'Service street linking Poul Ibsensvej & Torvevej',
    osmWay: 'way/1203464259',
    highwayClass: 'service' as const,
    verticesInOsm: 8,
    collectorWay: 'way/299738388',
    collectorStreet: 'Poul Ibsensvej',
    leadsToWay: 'way/510809304',
    leadsToStreet: 'Torvevej',
    forecourtSide: -1 as const,
    connectorLengthM: 38.3,
    connectorGradePct: 0.87,
    roadJoinLatLon: [60.725707, -46.0409505] as const
  }
} as const

/**
 * Authentic Greenland Nordic clapboard hues for Paamiut, Qaqortoq, and coastal
 * settlements along the SW Greenland fjord corridor (red/ochre/cobalt/teal/white/moss).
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
 * High-Arctic SW Greenland climate contract matching the `greenland-arctic` profile:
 * snow-blanketed Precambrian granite scree, glacial fjords, and zero broadleaf trees.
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
  snowTendency: 0.84,
  frozenWater: 0.68,
  auroraFactor: 0.9,
  rockDensityScale: 1.4,
  groundPalette: {
    grass: '#6B6E59',   // sparse dry Arctic sedge / lichen (no lush lawn)
    soil: '#4E4A45',    // dark glacial till & permafrost gravel
    rock: '#5E6670',    // SW Greenland Precambrian granite scree
    foliage: '#5C624F'  // low dwarf heath muted tone
  }
} as const

/** Named real OSM glaciers within 15 km of the inner-fjord alignment. */
export const NAMED_GLACIERS_15KM = [
  'Nordre Qipisaqqu Bræ',
  'Nordre Qoornoq Bræ',
  'Sermeq',
  'Sermersuaq',
  'Sermilik Bræ',
  'Søndre Qipisaqqu Bræ',
  'Søndre Qoornoq Bræ'
] as const

export const PAAMIUT_QAQORTOQ_META = {
  from: PAAMIUT_LOCKED_ANCHOR.id,
  to: QAQORTOQ_LOCKED_ANCHOR.id,
  issueNumber: 611,
  corridorItem: 207,
  legM: 266_959,
  geodesicM: 238_461,
  sinuosity: 1.12,
  minRailM: 18.0,
  maxRailM: 58.0,
  peakGradePermille: 10.22,
  maxGradeJumpPer500m: 3.82,
  waterSharePct: 21.1,
  nearGlaciers15km: 12,
  totalGlaciersInCorridorBbox: 35,
  coastlineWaysInCorridorBbox: 7736,
  osmTagCountsInBbox: {
    bareRock: 317,
    scree: 0,
    wood: 0,
    forest: 0
  },
  datumBandLongitudes: [-49.41, -48.63, -47.85, -47.07, -46.29] as const,
  datumBandOffsetsZ11M: [31.62, 29.12, 31.88, 33.88, 36.88] as const,
  shares: {
    viaduct: 0.3165,
    tunnel: 0.5132,
    rail: 0.1703
  },
  segmentCounts: {
    rail: 40,
    viaduct: 35,
    tunnel: 38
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
