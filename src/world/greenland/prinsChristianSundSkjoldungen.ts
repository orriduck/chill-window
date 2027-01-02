import { ASSET_MANIFEST } from '../../core/Assets'

import type { LegSegmentSpec } from '../GlobalRailNetwork'

/**
 * Purely additive corridor contract for Greenland Wave B #2:
 * `prins-christian-sund -> skjoldungen` (Item 207, Issue #611).
 *
 * Both stations remain closed and provisional in this CPU-only draft so `main`
 * runtime, tests, and PR #969/#978/#979 stay conflict-free.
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
 * Locked dry-land anchor for Prins Christian Sund (Ikerasassuaq / Bluie East One).
 * Coordinate marks the front of the stopped train on Track 1 (`PolarStation` hall
 * center sits 94 m behind at 60.0576000, -43.1647000 on the flat granite terrace
 * north of the weather station hamlet). Share with `qaqortoq -> prins-christian-sund`.
 *
 * Datum reconciliation (Reverse Refinement #2):
 * - Legacy `padElevationM: 107.7` / `railElevationM: 117.7` are preserved for
 *   backward compatibility with Draft PR #984 (calibrated to a `+3.82 m` bathymetry
 *   blend sample near the headland).
 * - Sharp ArcticDEM flat sea-level peaks read **`+44.51 m`** on `z14 (6227,4752)`
 *   (`4,785 px`, `std 0.27 m`), **`+45.18 m`** on `z12 (1556,1188)` (`3,372 px`),
 *   and **`+44.65 m`** `z11` band median (matching PR #984's `+44.62 m` to `0.03 m`).
 * - Subtracting `+44.51 m` from raw `z14` (`111.31 m`) yields **`padElevMslM: 66.8 m`**,
 *   **`railElevMslM: 76.8 m`**, and puts the 16 weather-station buildings median at
 *   **`75.14 m` MSL** vs official DMI WMO 04390 **`75 m` MSL** (`0.14 m` match).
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

/** Hall center coordinate (`PolarStation` root origin, 94 m behind stopped train front on Track 1). */
export const PRINS_CHRISTIAN_SUND_HALL_CENTER_LAT_LON = [60.0576, -43.1647] as const

/**
 * Shared eastern anchor locked on the Saqqisikuik south coastal dry-land terrace
 * by Greenland Draft PR #979 (`skjoldungen-tasiilaq`).
 */
export const SKJOLDUNGEN_LOCKED_ANCHOR: GreenlandStationAnchor = {
  id: 'skjoldungen-halt',
  name: 'Skjoldungen',
  country: 'Greenland',
  lat: 63.22,
  lon: -41.4,
  railElevationM: 70.1,
  padElevationM: 60.1,
  railElevMslM: 29.6,
  padElevMslM: 19.6,
  geoidOffsetM: 40.5,
  geoidOffsetZ12M: 43.5,
  travelBearingDeg: 45.0,
  returnBearingDeg: 225.0,
  iana: 'America/Nuuk',
  utcOffsetHours: -2,
  region: 'north-atlantic',
  enamelHex: '#B9382D',
  enamelName: 'Skjoldungen Fjord Red',
  hallOffsetAlongM: -94,
  status: 'locked'
}

/** Surveyed clearances around the full Prins Christian Sund station + right-side forecourt footprint (metres). */
export const PRINS_CHRISTIAN_SUND_CLEARANCES_M = {
  coastlineMinSetback: 64.8,
  nearestBuilding: 112.5,
  nearestBoardwalk: 148.9,
  radioMast: 192.5,
  nearestSatelliteDish: 231.7,
  fuelStorageTank: 250.2,
  lighthouse: 293.6,
  ikerasassuaqHeliport: 375.9,
  accessRoadMinBuilding: 35.0
} as const

/**
 * Read-only reuse of `public/models/world/greenland_station_kit.glb` (PR #954 / #967).
 * Never mutate the GLB or its textures; clone only `CoastalEnamel` per town instance.
 */
export const PRINS_CHRISTIAN_SUND_STATION_KIT = {
  modelUrl: ASSET_MANIFEST['greenland-station-kit'].url,
  manifestKey: 'greenland-station-kit',
  expectedSha256Prefix: '03528f00',
  enamelMaterialName: 'CoastalEnamel',
  enamelHex: PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.enamelHex,
  stationRootName: 'PolarStation',
  spanRootName: 'PolarSpan',
  forecourtRootName: 'PolarForecourt',
  /** `PolarStation` origin sits 94 m behind the stopped train front on Track 1. */
  stationOffsetAlongM: -94,
  /** Unrotated right-side `PolarForecourt` (`+X`) faces SW directly toward the weather station & `way/1302562015`. */
  forecourtSide: 'right' as const,
  forecourtYawRad: 0,
  trackMidpointOffsetX: -2.1,
  groundOffsetBelowRailM: 10.0,
  approachSpanPitchM: 24.0
} as const

/**
 * Access road linking the unrotated `+X` `PolarForecourt` driveway exit straight into
 * the mapped east endpoint of local service track `way/1302562015` (same vertex listed
 * in `docs/landscape/greenland-station-access.geojson`), preventing an isolated parking island.
 */
export const PRINS_CHRISTIAN_SUND_ACCESS_ROAD = {
  name: 'Prins Christian Sund Forecourt → Local service track',
  targetOsmWay: 'way/1302562015',
  targetStreetName: 'Local service track (grade3)',
  lengthM: 142.1,
  widthM: 6.0,
  surface: 'gravel' as const,
  exitRawZ14M: 114.54,
  joinRawZ14M: 113.21,
  gradePct: 0.94,
  coordinatesLatLon: [
    [60.0572013, -43.1647524],
    [60.0568565, -43.1652505],
    [60.0565116, -43.1657487],
    [60.0561667, -43.1662468]
  ] as const
} as const

/**
 * Authentic Greenland Nordic clapboard hues applied deterministically to all 16
 * untagged Prins Christian Sund OSM buildings (0 carry `building:colour` in OSM).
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
 * SE Greenland (DMI 1991–2020 normals for Ikerasassuaq WMO 04390: annual mean 1.3°C,
 * Jan mean ~−3.8°C, Jul mean ~7.1°C, ~2,000–2,500 mm/yr precip — snow-blanketed
 * granite scree, calving glaciers & fjords, zero broadleaf trees).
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
  janMeanC: -3.8,
  julMeanC: 7.1,
  annualMeanC: 1.3,
  annualPrecipMm: 2250,
  snowTendency: 0.84,
  frozenWater: 0.68,
  auroraFactor: 0.92,
  rockDensityScale: 1.45,
  groundPalette: {
    grass: '#6B6E59',   // sparse dry Arctic sedge / lichen (no lush lawn)
    soil: '#4E4A45',    // dark glacial till & permafrost gravel
    rock: '#5E6670',    // SE Greenland Precambrian granite scree
    foliage: '#5C624F'  // low dwarf heath muted tone
  }
} as const

export const PRINS_CHRISTIAN_SUND_SKJOLDUNGEN_META = {
  from: PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.id,
  to: SKJOLDUNGEN_LOCKED_ANCHOR.id,
  issueNumber: 611,
  corridorItem: 207,
  legM: 396_857,
  geodesicM: 363_786,
  sinuosity: 1.091,
  minRailM: 18.0,
  maxRailM: 76.8,
  peakGradePermille: 15.74,
  maxGradeJumpPer500m: 3.9,
  fjordDatumOffsetZ14M: 44.51,
  fjordDatumOffsetZ12M: 45.18,
  legacyBlendOffsetZ14M: 3.82,
  waterSharePct: 29.1,
  nearGlaciers15km: 235,
  totalGlaciersInCorridorBbox: 446,
  shares: {
    viaduct: 0.3503,
    tunnel: 0.5594,
    rail: 0.0904
  },
  segmentCounts: {
    viaduct: 55,
    tunnel: 56,
    rail: 39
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
