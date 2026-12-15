export {
  TERRAIN_LAYER_META,
  isGroundContactInvariantSatisfied,
  type TerrainLayerContract,
  type TerrainLayerDescriptor
} from './TerrainLayerContract'

export {
  CORRIDOR_BLEND_INNER_M,
  CORRIDOR_BLEND_OUTER_M,
  RING0_MAX_LATERAL_M,
  RING0_ROW_STEP_S_M,
  RING1_GRID_STEP_M,
  RING1_HALF_EXTENT_M,
  RING2_GRID_STEP_M,
  RING2_HALF_EXTENT_M,
  WATER_LEVEL_Y,
  UnifiedWorldSurface,
  evaluateMacroWorldHeight,
  type RenderedTerrainSample,
  type WorldSurfaceSample
} from '../world/UnifiedWorldSurface'

export {
  RING1_INNER_RECESS_M,
  ConcentricTerrainSystem,
  type ConcentricTerrainStats
} from '../world/ConcentricTerrainSystem'

export {
  TERRAIN_LATERAL_OFFSETS,
  WorldSpline,
  computeIsMegaBridge,
  computeStationFactor,
  computeTunnelFactor,
  computeViaductFactor,
  evaluateElevation,
  getSegmentLevelCrossingS,
  sampleCorridorTerrainHeight,
  type SplineSample
} from '../world/WorldSpline'

export {
  sampleLandformWeights,
  sampleLandformWeightsInto,
  sampleSettlementDensity,
  type SettlementZone
} from '../world/TerrainPatchField'

export {
  buildBiomeLandmark,
  buildCableStayedBridge,
  buildLevelCrossing,
  buildMountainTunnelSegment,
  buildSettlementApproachCluster,
  buildSnowShedSegment,
  buildSteelTrussBridge,
  buildSubseaTunnelSegment,
  createStructureMaterials,
  type AnimatedBeacon,
  type AnimatedCrossing,
  type StructureSharedMaterials
} from '../world/WorldStructures'

export {
  ADAPTIVE_RAIL_AHEAD_M,
  ADAPTIVE_RAIL_BACK_M,
  ADAPTIVE_RAIL_TOTAL_SPAN_M,
  CHUNK_AHEAD_COUNT,
  CHUNK_BACK_COUNT,
  CHUNK_LENGTH_M,
  HALF_GAUGE_M,
  RAIL_GAUGE_M,
  RING0_AHEAD_CHUNKS,
  RING0_BACK_CHUNKS,
  WorldStreamer,
  buildAdaptiveRailOffsets,
  isLevelCrossingActiveForConsist
} from '../world/WorldStreamer'

export {
  FOREST_LOD_THRESHOLDS,
  FOREST_SPAWN_MAX_RADIUS_M,
  ForestLodSystem,
  tslScreenIgn,
  type ForestLodStats,
  type GroundContactAudit
} from '../world/ForestLodSystem'
