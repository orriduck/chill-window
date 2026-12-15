import type { BridgeVariant, LandformId } from '../GlobalRailNetwork'
import type { TreeSpeciesId } from '../FoliageLibrary'
import type { WeatherPreset } from '../../store/trainStore'

export const REGION_IDS = [
  'alps',
  'danube',
  'balkans',
  'anatolia',
  'caucasus',
  'kazakh-steppe',
  'hexi-desert',
  'central-china',
  'jiangnan',
  'north-china-plain',
  'manchuria',
  'russian-far-east',
  'hokkaido',
  'subarctic-wild',
  'canadian-rockies',
  'pacific-northwest',
  'california-sierra',
  'great-basin-rockies',
  'great-plains',
  'great-lakes',
  'us-northeast',
  'maritimes',
  'north-atlantic',
  'britain',
  'france'
] as const

export type RegionId = (typeof REGION_IDS)[number]

export type RegionWave = 'baseline' | 1 | 2 | 3 | 4 | 5

export type FieldPattern = 'none' | 'paddy-grid' | 'strip-fields' | 'prairie-grid'

export type RegionBridgeKit = BridgeVariant | 'box-girder' | 'canal-arch'

export type CatenaryStyle = 'euro-lattice' | 'cn-hsr-mast' | 'jp-pole' | 'na-pole' | 'none'

export type CrossingKit = 'nordic' | 'none'

export type BuildingZone = 'village' | 'town' | 'city' | 'hubFlank'

/** Absolute sRGB hex colours. The terrain and foliage shaders read them as tints relative to `BASE_GROUND_PALETTE`. */
export interface GroundPalette {
  grass: string
  soil: string
  rock: string
  foliage: string
}

export type PaletteChannel = keyof GroundPalette

export const PALETTE_CHANNELS: readonly PaletteChannel[] = ['grass', 'soil', 'rock', 'foliage']

/** The current (v2.2) look. A region with this palette renders exactly as today. */
export const BASE_GROUND_PALETTE: Readonly<GroundPalette> = {
  grass: '#3b5230',
  soil: '#301c12',
  rock: '#535e6b',
  foliage: '#3c5a2e'
}

export interface SkylineCardSpec {
  id: string
  /** Real landmark (OSM-referenced) or a generic region-flavoured silhouette. */
  kind: 'landmark' | 'generic'
  stationId: string
  distanceM: number
  bearingDeg: number
}

export type RegionShotId =
  | 'window-left'
  | 'window-right'
  | 'window-dusk'
  | 'exterior-bridge'
  | 'hub-approach'
  | 'hub-platform'
  | 'border-in'
  | 'border-out'
  | 'platform-wet'
  | 'bridge-low-sun'
  | 'window-glass'
  | 'cabin-night'

export interface RegionShotSpec {
  id: RegionShotId
  routeS: number
  localHours: number
  weather: WeatherPreset
  wetness: number
  camera: 'window' | 'exterior' | 'platform'
  yawDeg: number
  pitchDeg: number
  seatIndex: number
  stationNumber?: number
}

export interface RegionSpec {
  id: RegionId
  name: string
  wave: RegionWave
  /** True once the region ships its own art. Phase 0: every region renders the current look. */
  art: boolean
  /** Added to the corridor profile's landform affinities, scaled by the region weight. */
  landformBias: Partial<Record<LandformId, number>>
  /** 0 keeps today's relief. Toward 1 the land outside the track bed settles to a flat plain just above the water line. */
  plainFlatten: number
  /** Multiplies the profile's tree density (1 = unchanged). */
  treeDensityScale: number
  /** Share of granite outcrops kept beside the track (1 = unchanged, 0 = none). */
  rockDensityScale: number
  groundPalette: GroundPalette
  fieldPattern: FieldPattern
  /** `null` keeps the corridor profile's species mix. */
  treeMix: readonly (readonly [TreeSpeciesId, number])[] | null
  /** Model keys per settlement zone; `null` keeps the current chalet / city-block kit. */
  buildingKit: Record<BuildingZone, readonly string[]> | null
  /** `null` keeps the corridor profile's bridge variant. */
  bridgeKit: RegionBridgeKit | null
  catenaryStyle: CatenaryStyle
  crossingKit: CrossingKit
  skylineCards: readonly SkylineCardSpec[]
  weatherBias: Partial<Record<WeatherPreset, number>>
  /** Overrides the generated shot list in `scripts/verify-regions.mjs`. */
  verificationShots?: readonly RegionShotSpec[]
}
