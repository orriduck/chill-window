import { ASSET_MANIFEST } from '../../core/Assets'

/**
 * Read-only placement, road-access, and high-Arctic climate metadata for the East Greenland
 * corridor (`skjoldungen-halt` -> `tasiilaq`).
 *
 * Reuses `public/models/world/greenland_station_kit.glb` (PR #954 / #967) without modifying
 * any existing GLB or texture.
 */

export const GREENLAND_STATION_KIT_KEY = 'greenland-station-kit' as const
export const GREENLAND_STATION_KIT_URL = ASSET_MANIFEST[GREENLAND_STATION_KIT_KEY].url

export interface GreenlandRoadLink {
  readonly osmWayId: string
  readonly streetName: string
  readonly targetKind: 'town_street' | 'dry_land_terrace'
  readonly lat: number
  readonly lon: number
  readonly note: string
}

export interface GreenlandApproachRamp {
  readonly directDistanceM: number
  readonly elevationDropM: number
  readonly directGradePct: number
  readonly curvedRampLengthM: number
  readonly maxWinterGradePct: number
  readonly forecourtLat: number
  readonly forecourtLon: number
  readonly forecourtDemZ12M: number
  readonly forecourtElevMslM: number
  readonly targetDemZ12M: number
  readonly targetElevMslM: number
}

export interface GreenlandStationConfig {
  readonly id: string
  readonly name: string
  readonly lat: number
  readonly lon: number
  readonly padElevM: number
  readonly railElevM: number
  readonly padElevMslM: number
  readonly railElevMslM: number
  readonly geoidOffsetM: number
  readonly tableElevM: number
  readonly travelBearingDeg: number
  readonly ianaTimeZone: 'America/Nuuk'
  readonly tzOffsetHours: -2
  readonly region: 'north-atlantic'
  readonly kitRoots: readonly ['PolarStation', 'PolarSpan', 'PolarForecourt']
  readonly coastalEnamelHex: string
  readonly townLook: 'greenland_clapboard'
  readonly treeDensity: 0
  readonly broadleafTreesAllowed: false
  readonly roadLink: GreenlandRoadLink
  readonly approachRamp?: GreenlandApproachRamp
  readonly dryLandVerified: true
  readonly coastSetbackM: number
}

/**
 * Locked East Greenland anchors for `skjoldungen-halt -> tasiilaq` (Item 207, Issue #611).
 * `skjoldungen-halt` is shifted from the offshore Issue #611 coordinate (63.2333, -41.4833,
 * 567 m into fjord water) onto the verified dry-land Saqqisikuik south coastal terrace.
 *
 * `padElevM` / `railElevM` retain AWS Terrarium z12 ellipsoidal values for anchor parity
 * with `prins-christian-sund-skjoldungen`; `padElevMslM` / `railElevMslM` subtract the
 * fitted ArcticDEM fjord sea-level geoid offset (`+40.5 m` at Skjoldungen, `+50.8 m` at
 * Tasiilaq) so `profile.ts` and `scape.ts` agree on exact orthometric sea level (`0.0 m`).
 */
export const GREENLAND_EAST_STATIONS: Readonly<Record<'skjoldungen-halt' | 'tasiilaq', GreenlandStationConfig>> = {
  'skjoldungen-halt': {
    id: 'skjoldungen-halt',
    name: 'Skjoldungen',
    lat: 63.22,
    lon: -41.4,
    padElevM: 60.1,
    railElevM: 70.1,
    padElevMslM: 19.6,
    railElevMslM: 29.6,
    geoidOffsetM: 40.5,
    tableElevM: 70,
    travelBearingDeg: 45.0,
    ianaTimeZone: 'America/Nuuk',
    tzOffsetHours: -2,
    region: 'north-atlantic',
    kitRoots: ['PolarStation', 'PolarSpan', 'PolarForecourt'],
    coastalEnamelHex: '#B9382D', // fjord red high-visibility unmanned coastal halt
    townLook: 'greenland_clapboard',
    treeDensity: 0,
    broadleafTreesAllowed: false,
    dryLandVerified: true,
    coastSetbackM: 177,
    roadLink: {
      osmWayId: 'none',
      streetName: 'Uninhabited Saqqisikuik coastal terrace (no mapped roads)',
      targetKind: 'dry_land_terrace',
      lat: 63.22,
      lon: -41.4,
      note: 'Verified dry land in both OSM coastline water-polygon and L/R normal tests (177 m inland, ice-free, 97.2 m clear of mapped ruins).'
    }
  },
  tasiilaq: {
    id: 'tasiilaq',
    name: 'Tasiilaq',
    lat: 65.61,
    lon: -37.64,
    padElevM: 127.2,
    railElevM: 137.2,
    padElevMslM: 76.4,
    railElevMslM: 86.4,
    geoidOffsetM: 50.8,
    tableElevM: 18, // preserved existing main GlobalRailNetwork elevM (harbor-level approximation)
    travelBearingDeg: 82.7,
    ianaTimeZone: 'America/Nuuk',
    tzOffsetHours: -2,
    region: 'north-atlantic',
    kitRoots: ['PolarStation', 'PolarSpan', 'PolarForecourt'],
    coastalEnamelHex: '#287F99', // fjord blue per docs/landscape/greenland-elevated-station.md
    townLook: 'greenland_clapboard',
    treeDensity: 0,
    broadleafTreesAllowed: false,
    dryLandVerified: true,
    coastSetbackM: 501.6,
    roadLink: {
      osmWayId: 'way/879479954',
      streetName: 'Ujuaap Aqq.',
      targetKind: 'town_street',
      lat: 65.6134687,
      lon: -37.6333927,
      note: 'Paved asphalt secondary town street beside Kong Oscar Havn; 490.7 m NE of preserved route anchor (65.61, -37.64).'
    },
    approachRamp: {
      directDistanceM: 490.7,
      elevationDropM: 49.7,
      directGradePct: 10.1,
      curvedRampLengthM: 629,
      maxWinterGradePct: 7.9,
      forecourtLat: 65.6135,
      forecourtLon: -37.6336,
      forecourtDemZ12M: 79.1,
      forecourtElevMslM: 28.3,
      targetDemZ12M: 77.5,
      targetElevMslM: 26.7
    }
  }
}

export const GREENLAND_CLAPBOARD_HEX = [
  '#B9382D', // fjord red
  '#E89D1C', // ochre
  '#245EAA', // cobalt
  '#287F99', // fjord blue / teal
  '#50816B', // moss green
  '#F2EFE9'  // weathered white
] as const
