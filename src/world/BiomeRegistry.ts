import type { BiomeId } from '../store/trainStore'
import type { TreeSpeciesId } from './FoliageLibrary'
import {
  GLOBAL_LEGS,
  GLOBAL_STATION_COUNT,
  GLOBAL_STATIONS,
  getLegAtDistance,
  getStationPlatformSide,
  getStationSpecByIndex,
  getStationStopS,
  sampleGlobalLocation,
  type BridgeVariant,
  type GlobalStationSpec,
  type LegKind,
  type SettlementScale,
  type StationStyle,
  type StationTier,
  type TunnelStyle
} from './GlobalRailNetwork'
export type { BiomeId, BridgeVariant, LegKind, StationTier, TunnelStyle }

export interface BiomeSpec {
  id: BiomeId
  stationId: string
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
  tunnelStyle: TunnelStyle | null
  snowShedRangeInSegment: [number, number] | null
  levelCrossingLocalS: number | null
  legKind: LegKind
  treeSpecies: readonly [TreeSpeciesId, number][]
  treeDensity: number
  stationHouseColorHex: string
  stationTier: StationTier
  settlementScale: SettlementScale
  stationStyle: StationStyle
}

function stationToLegacyBiomeId(st: GlobalStationSpec): BiomeId {
  if (st.climate.auroraFactor >= 0.8) return 'aurora-tundra'
  if (st.landformAffinity.coast >= 0.28) return 'fjord-coast'
  if (st.climate.autumnWeight >= 0.45) return 'autumn-valley'
  if (
    st.stationStyle === 'cn-hsr-canopy' ||
    st.stationStyle === 'jp-concourse' ||
    st.stationStyle === 'paris-vault' ||
    st.stationStyle === 'na-brick-hub'
  ) {
    return 'lantern-towns'
  }
  return 'nordic-alpine'
}

function toBiomeSpec(st: GlobalStationSpec): BiomeSpec {
  const isGreenland = st.country === 'Greenland'
  const waterAffinity = Math.min(
    1,
    st.landformAffinity.coast * 1.45 +
      st.landformAffinity.riverForest * 1.15 +
      st.landformAffinity.marsh * 0.95
  )
  return {
    id: stationToLegacyBiomeId(st),
    stationId: st.id,
    index: st.index,
    name: st.regionName,
    shortLabel: st.name,
    regionSubtitle: st.corridorSubtitle,
    stationName: st.name,
    stationSubtitle: `${st.continentBand} · ${st.elevationDisplayM.toLocaleString('en-US')} m`,
    snowCover: isGreenland ? Math.max(st.climate.snowTendency, 0.88) : st.climate.snowTendency,
    fjordWater: waterAffinity,
    autumnWeight: isGreenland ? 0.02 : st.climate.autumnWeight,
    auroraBoost: st.climate.auroraFactor,
    frozenLake: isGreenland ? Math.max(st.climate.frozenWater, 0.72) : st.climate.frozenWater,
    baseTrackElevationM: st.baseTrackElevationM,
    hillAmplitudeM: st.hillAmplitudeM,
    bridgeVariant: st.bridgeVariant,
    viaductRangeInSegment: st.viaductRangeInLeg,
    tunnelRangeInSegment: st.tunnelRangeInLeg,
    tunnelStyle: st.tunnelStyle,
    snowShedRangeInSegment: st.snowShedRangeInLeg,
    levelCrossingLocalS: st.levelCrossingLocalS,
    legKind: st.legKind,
    // SW Greenland coast is treeless high-Arctic granite scree & tundra (no broadleaf trees or lush woodland).
    treeSpecies: isGreenland ? [['tundra-pine', 1]] : st.treeSpecies,
    treeDensity: isGreenland ? 0 : st.treeDensity,
    stationHouseColorHex: st.houseColorHex,
    stationTier: st.stationTier,
    settlementScale: st.settlementScale,
    stationStyle: st.stationStyle
  }
}

export const BIOME_REGISTRY: readonly BiomeSpec[] = GLOBAL_STATIONS.map(toBiomeSpec)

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

export function getBiomeById(id: BiomeId): BiomeSpec {
  return BIOME_REGISTRY.find((b) => b.id === id) ?? BIOME_REGISTRY[0]
}

/**
 * Sample smoothly blended corridor parameters across the 1:1 global rail network in O(log N).
 */
export function sampleBiomeAt(s: number): BiomeSample {
  const loc = sampleGlobalLocation(s)
  const legLookup = getLegAtDistance(s)
  const primary = BIOME_REGISTRY[loc.corridorStation.index]
  const secondary = BIOME_REGISTRY[loc.blendStation.index]
  const t = loc.corridorBlend
  const lerpV = (a: number, b: number) => a + (b - a) * t

  return {
    primary,
    secondary,
    blend: t,
    snowCover: loc.corridorClimate.snowTendency,
    fjordWeight: lerpV(primary.fjordWater, secondary.fjordWater),
    autumnWeight: loc.corridorClimate.autumnWeight,
    auroraBoost: loc.corridorClimate.auroraFactor,
    frozenLake: loc.corridorClimate.frozenWater,
    segmentIndex: legLookup.segIndex,
    localS: loc.localS
  }
}

export interface StationDescriptor {
  index: number
  stationId: string
  stopS: number
  name: string
  localName: string
  signTitle: string
  country: string
  operator: string
  trunkName: string
  continentBand: string
  subtitle: string
  biomeId: BiomeId
  biomeName: string
  hasPier: boolean
  houseColorHex: string
  snowCover: number
  autumnWeight: number
  stationTier: StationTier
  settlementScale: SettlementScale
  stationStyle: StationStyle
  isAnchorHub: boolean
  isWildernessHalt: boolean
  legKind: LegKind
  ianaTimeZone: string
  latDeg: number
  lonDeg: number
  timezoneOffsetHours: number
  platformSide: 1 | -1
}

export function getStationDescriptor(stationIndex: number): StationDescriptor {
  const safeIdx = Math.max(1, Math.floor(stationIndex))
  const st = getStationSpecByIndex(safeIdx)
  const spec = BIOME_REGISTRY[(safeIdx - 1) % GLOBAL_STATION_COUNT]
  return {
    index: safeIdx,
    stationId: st.id,
    stopS: getStationStopS(safeIdx),
    name: st.name,
    localName: st.localName,
    signTitle: st.signTitle,
    country: st.country,
    operator: st.operator,
    trunkName: st.trunkName,
    continentBand: st.continentBand,
    subtitle: spec.stationSubtitle,
    biomeId: spec.id,
    biomeName: st.regionName,
    hasPier: st.hasPier,
    houseColorHex: st.houseColorHex,
    snowCover: st.climate.snowTendency,
    autumnWeight: st.climate.autumnWeight,
    stationTier: st.stationTier,
    settlementScale: st.settlementScale,
    stationStyle: st.stationStyle,
    isAnchorHub: st.isAnchorHub,
    isWildernessHalt: st.isWildernessHalt,
    legKind: st.legKind,
    ianaTimeZone: st.ianaTimeZone,
    latDeg: st.latDeg,
    lonDeg: st.lonDeg,
    timezoneOffsetHours: st.timezoneOffsetHours,
    platformSide: getStationPlatformSide(safeIdx)
  }
}

/**
 * Programmatic showcase arc-length helper for automated headless visual tests ONLY.
 */
export function getBiomeShowcaseS(biomeId: BiomeId, landmark = false): number {
  const spec = getBiomeById(biomeId)
  const leg = GLOBAL_LEGS[spec.index]
  if (landmark) {
    const [v0, v1] = leg.viaductRangeInLeg
    return leg.startS + (v0 + v1) * 0.5
  }
  const offset = Math.min(leg.lengthM * 0.35, spec.index === 0 ? 11200 : 12800)
  return leg.startS + offset
}
