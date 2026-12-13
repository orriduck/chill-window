import type { BiomeId } from '../store/trainStore'
export type { BiomeId }

export const STATION_SPACING_M = 2400
export const BIOME_TRANSITION_M = 340

export interface BiomeSpec {
  id: BiomeId
  name: string
  regionSubtitle: string
  stationName: string
  stationSubtitle: string
  snowCover: number
  fjordWater: number
  baseTrackElevationM: number
  hillAmplitudeM: number
  viaductRangeInSegment: [number, number]
  treeDensity: number
  palette: {
    groundLow: string
    groundHigh: string
    cliffRock: string
    foliageBase: string
    foliageSnow: string
  }
}

export const BIOME_REGISTRY: readonly BiomeSpec[] = [
  {
    id: 'nordic-alpine',
    name: 'Nordic Alpine Glacier',
    regionSubtitle: 'Highland Pass',
    stationName: 'Nordlys Glacier',
    stationSubtitle: 'Alpine Summit Halt · 1,140 m',
    snowCover: 0.92,
    fjordWater: 0.0,
    baseTrackElevationM: 22.0,
    hillAmplitudeM: 72.0,
    viaductRangeInSegment: [820, 1140],
    treeDensity: 1.0,
    palette: {
      groundLow: '#cfd9e3',
      groundHigh: '#edf3f8',
      cliffRock: '#596472',
      foliageBase: '#1f3b32',
      foliageSnow: '#e5eef6'
    }
  },
  {
    id: 'fjord-coast',
    name: 'Fjord Coast & Sea Cliffs',
    regionSubtitle: 'Emerald Sound',
    stationName: 'Fjordhaven Pier',
    stationSubtitle: 'Coastal Ferry Quay · 6 m',
    snowCover: 0.24,
    fjordWater: 1.0,
    baseTrackElevationM: 9.5,
    hillAmplitudeM: 64.0,
    viaductRangeInSegment: [760, 1240],
    treeDensity: 0.92,
    palette: {
      groundLow: '#3c5243',
      groundHigh: '#8b999c',
      cliffRock: '#4a5661',
      foliageBase: '#1c3b2f',
      foliageSnow: '#c8d6df'
    }
  }
] as const

export interface BiomeSample {
  primary: BiomeSpec
  secondary: BiomeSpec
  /** Blend factor toward secondary [0..1] */
  blend: number
  snowCover: number
  fjordWeight: number
  segmentIndex: number
  localS: number
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/**
 * Resolve continuous biome parameters at any arc-length `s` along the infinite route.
 * Each station marks the transition anchor between biomes, blending smoothly across 340m.
 */
export function sampleBiomeAt(s: number): BiomeSample {
  // Keep each station stop (k * STATION_SPACING_M) firmly inside its own biome,
  // blending smoothly into the next biome 160m..500m AFTER departing the station!
  const shiftedS = Math.max(0, s - 160)
  const segIndex = Math.floor(shiftedS / STATION_SPACING_M)
  const localS = shiftedS - segIndex * STATION_SPACING_M
  const count = BIOME_REGISTRY.length
  const primary = BIOME_REGISTRY[((segIndex % count) + count) % count]
  const prev = BIOME_REGISTRY[(((segIndex - 1) % count) + count) % count]

  // When entering a new biome segment (segIndex >= 1), blend smoothly over the first BIOME_TRANSITION_M
  if (segIndex >= 1 && localS < BIOME_TRANSITION_M) {
    const t = smoothstep(0, BIOME_TRANSITION_M, localS)
    return {
      primary: t >= 0.5 ? primary : prev,
      secondary: t >= 0.5 ? prev : primary,
      blend: t >= 0.5 ? 1 - t : t,
      snowCover: prev.snowCover + (primary.snowCover - prev.snowCover) * t,
      fjordWeight: prev.fjordWater + (primary.fjordWater - prev.fjordWater) * t,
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
}

/**
 * Station k (k >= 1) sits at exact arc-length `k * STATION_SPACING_M`.
 * Station 1 (2400m) = Nordlys Glacier (Alpine), Station 2 (4800m) = Fjordhaven Pier (Fjord), cycling infinitely.
 */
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
    hasPier: biome.id === 'fjord-coast'
  }
}
