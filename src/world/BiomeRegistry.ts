import type { BiomeId } from '../store/trainStore'
import type { TreeSpeciesId } from './FoliageLibrary'
export type { BiomeId }

export const STATION_SPACING_M = 2400
export const BIOME_TRANSITION_M = 350

export type BridgeVariant = 'stone-viaduct' | 'steel-truss'

export interface BiomeSpec {
  id: BiomeId
  index: number
  name: string
  shortLabel: string
  regionSubtitle: string
  stationName: string
  stationSubtitle: string
  snowCover: number
  fjordWater: number
  autumnWeight: number
  auroraBoost: number
  frozenLake: number
  baseTrackElevationM: number
  hillAmplitudeM: number
  bridgeVariant: BridgeVariant
  viaductRangeInSegment: [number, number]
  tunnelRangeInSegment: [number, number] | null
  snowShedRangeInSegment: [number, number] | null
  levelCrossingLocalS: number | null
  treeSpecies: readonly [TreeSpeciesId, number][]
  treeDensity: number
  stationHouseColorHex: string
}

export const BIOME_REGISTRY: readonly BiomeSpec[] = [
  {
    id: 'nordic-alpine',
    index: 0,
    name: 'Nordic Alpine Glacier',
    shortLabel: 'Alpine Glacier',
    regionSubtitle: 'Highland Pass',
    stationName: 'Nordlys Glacier',
    stationSubtitle: 'Alpine Summit Halt · 1,140 m',
    snowCover: 0.94,
    fjordWater: 0.0,
    autumnWeight: 0.0,
    auroraBoost: 0.35,
    frozenLake: 0.0,
    baseTrackElevationM: 22.0,
    hillAmplitudeM: 76.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInSegment: [820, 1180],
    tunnelRangeInSegment: null,
    snowShedRangeInSegment: null,
    levelCrossingLocalS: null,
    treeSpecies: [
      ['nordic-spruce', 0.82],
      ['tundra-pine', 0.18]
    ],
    treeDensity: 1.0,
    stationHouseColorHex: '#843428' // Classic Nordic Falu red
  },
  {
    id: 'fjord-coast',
    index: 1,
    name: 'Fjord Coast & Sea Cliffs',
    shortLabel: 'Fjord Coast',
    regionSubtitle: 'Emerald Sound',
    stationName: 'Fjordhaven Pier',
    stationSubtitle: 'Coastal Ferry Quay · 6 m',
    snowCover: 0.16,
    fjordWater: 1.0,
    autumnWeight: 0.06,
    auroraBoost: 0.25,
    frozenLake: 0.0,
    baseTrackElevationM: 9.8,
    hillAmplitudeM: 64.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInSegment: [740, 1260],
    tunnelRangeInSegment: null,
    snowShedRangeInSegment: null,
    levelCrossingLocalS: null,
    treeSpecies: [
      ['scots-pine', 0.56],
      ['nordic-spruce', 0.32],
      ['silver-birch', 0.12]
    ],
    treeDensity: 0.92,
    stationHouseColorHex: '#334d5e' // Coastal Nordic slate blue
  },
  {
    id: 'autumn-valley',
    index: 2,
    name: 'Autumn Maple & Pine Valley',
    shortLabel: 'Autumn Valley',
    regionSubtitle: 'Karelia Timberlands',
    stationName: 'Karelia Valley',
    stationSubtitle: 'Maple River Crossing · 240 m',
    snowCover: 0.02,
    fjordWater: 0.58, // Valley river below steel truss bridge!
    autumnWeight: 1.0,
    auroraBoost: 0.15,
    frozenLake: 0.0,
    baseTrackElevationM: 12.5,
    hillAmplitudeM: 56.0,
    bridgeVariant: 'steel-truss',
    viaductRangeInSegment: [840, 1140],
    tunnelRangeInSegment: null,
    snowShedRangeInSegment: null,
    levelCrossingLocalS: 1620,
    treeSpecies: [
      ['autumn-maple', 0.58],
      ['scots-pine', 0.24],
      ['silver-birch', 0.18]
    ],
    treeDensity: 1.05,
    stationHouseColorHex: '#b37a3c' // Warm harvest ochre
  },
  {
    id: 'lantern-towns',
    index: 3,
    name: 'Lantern Mountain Towns',
    shortLabel: 'Lantern Towns',
    regionSubtitle: 'Aurelia Ridge & Tunnels',
    stationName: 'Aurelia Terrace',
    stationSubtitle: 'Lantern Pass · 680 m',
    snowCover: 0.58,
    fjordWater: 0.0,
    autumnWeight: 0.28,
    auroraBoost: 0.40,
    frozenLake: 0.0,
    baseTrackElevationM: 18.0,
    hillAmplitudeM: 80.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInSegment: [1480, 1740],
    tunnelRangeInSegment: [720, 910],
    snowShedRangeInSegment: [1100, 1220],
    levelCrossingLocalS: 1920,
    treeSpecies: [
      ['nordic-spruce', 0.54],
      ['autumn-maple', 0.28],
      ['silver-birch', 0.18]
    ],
    treeDensity: 0.94,
    stationHouseColorHex: '#7d3a30' // Warm mountain terracotta-red
  },
  {
    id: 'aurora-tundra',
    index: 4,
    name: 'Aurora Tundra & Solstice Steppe',
    shortLabel: 'Aurora Tundra',
    regionSubtitle: 'Arctic Circle',
    stationName: 'Solstice Summit',
    stationSubtitle: 'Arctic Observatory · 890 m',
    snowCover: 0.96,
    fjordWater: 0.72, // Frozen arctic mirror lake basin!
    autumnWeight: 0.0,
    auroraBoost: 1.0,
    frozenLake: 1.0,
    baseTrackElevationM: 14.5,
    hillAmplitudeM: 48.0,
    bridgeVariant: 'stone-viaduct',
    viaductRangeInSegment: [880, 1180],
    tunnelRangeInSegment: null,
    snowShedRangeInSegment: null,
    levelCrossingLocalS: null,
    treeSpecies: [
      ['silver-birch', 0.46],
      ['tundra-pine', 0.54]
    ],
    treeDensity: 0.74,
    stationHouseColorHex: '#2f3d4b' // Deep solstice observatory navy
  }
] as const

export interface BiomeSample {
  primary: BiomeSpec
  secondary: BiomeSpec
  blend: number
  snowCover: number
  fjordWeight: number
  autumnWeight: number
  auroraBoost: number
  frozenLake: number
  segmentIndex: number
  localS: number
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export function getBiomeById(id: BiomeId): BiomeSpec {
  return BIOME_REGISTRY.find((b) => b.id === id) ?? BIOME_REGISTRY[0]
}

/**
 * Resolve continuous blended biome parameters across the 5-biome endless global loop.
 * Transitions happen smoothly over 350m after leaving each station (+160m..+510m),
 * keeping every station stop 100% anchored inside its native biome!
 */
export function sampleBiomeAt(s: number): BiomeSample {
  const shiftedS = Math.max(0, s - 160)
  const segIndex = Math.floor(shiftedS / STATION_SPACING_M)
  const localS = shiftedS - segIndex * STATION_SPACING_M
  const count = BIOME_REGISTRY.length
  const primary = BIOME_REGISTRY[((segIndex % count) + count) % count]
  const prev = BIOME_REGISTRY[(((segIndex - 1) % count) + count) % count]

  if (segIndex >= 1 && localS < BIOME_TRANSITION_M) {
    const t = smoothstep(0, BIOME_TRANSITION_M, localS)
    const lerpV = (a: number, b: number) => a + (b - a) * t
    return {
      primary: t >= 0.5 ? primary : prev,
      secondary: t >= 0.5 ? prev : primary,
      blend: t >= 0.5 ? 1 - t : t,
      snowCover: lerpV(prev.snowCover, primary.snowCover),
      fjordWeight: lerpV(prev.fjordWater, primary.fjordWater),
      autumnWeight: lerpV(prev.autumnWeight, primary.autumnWeight),
      auroraBoost: lerpV(prev.auroraBoost, primary.auroraBoost),
      frozenLake: lerpV(prev.frozenLake, primary.frozenLake),
      segmentIndex: segIndex,
      localS
    }
  }

  return {
    primary,
    secondary: primary,
    blend: 0,
    snowCover: primary.snowCover,
    fjordWeight: primary.fjordWater,
    autumnWeight: primary.autumnWeight,
    auroraBoost: primary.auroraBoost,
    frozenLake: primary.frozenLake,
    segmentIndex: segIndex,
    localS
  }
}

export interface StationDescriptor {
  index: number
  stopS: number
  name: string
  subtitle: string
  biomeId: BiomeId
  biomeName: string
  hasPier: boolean
  houseColorHex: string
  snowCover: number
  autumnWeight: number
}

export function getStationDescriptor(stationIndex: number): StationDescriptor {
  const safeIdx = Math.max(1, Math.floor(stationIndex))
  const biomeIdx = (safeIdx - 1) % BIOME_REGISTRY.length
  const biome = BIOME_REGISTRY[biomeIdx]
  return {
    index: safeIdx,
    stopS: safeIdx * STATION_SPACING_M,
    name: biome.stationName,
    subtitle: biome.stationSubtitle,
    biomeId: biome.id,
    biomeName: biome.name,
    hasPier: biome.id === 'fjord-coast',
    houseColorHex: biome.stationHouseColorHex,
    snowCover: biome.snowCover,
    autumnWeight: biome.autumnWeight
  }
}

/**
 * Canonical scenic showcase arc-length `s` for jumping cleanly into any of the 5 biomes.
 */
export function getBiomeShowcaseS(biomeId: BiomeId, landmark = false): number {
  const spec = getBiomeById(biomeId)
  const segBase = spec.index * STATION_SPACING_M
  if (landmark) {
    if (spec.id === 'lantern-towns') return segBase + 1880
    const [v0, v1] = spec.viaductRangeInSegment
    return segBase + (v0 + v1) * 0.5
  }
  return segBase + (spec.index === 0 ? 332 : 620)
}
