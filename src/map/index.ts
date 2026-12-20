export {
  MAP_LAYER_META,
  createLazyRouteAtlasLoader,
  type MapLayerContract,
  type MapLayerDescriptor,
  type RouteAtlasModalComponent,
  type RouteAtlasModalLoader
} from './MapLayerContract'

export {
  CORRIDOR_TRANSITION_M,
  DOUBLE_TRACK_CENTER_LAT_M,
  DOUBLE_TRACK_SPACING_M,
  GLOBAL_ANCHOR_HUBS,
  GLOBAL_AVERAGE_CRUISE_KMH,
  GLOBAL_LEGS,
  GLOBAL_LOOP_LENGTH_M,
  GLOBAL_REAL_CIRCUIT_KM,
  GLOBAL_STATIONS,
  GLOBAL_STATION_COUNT,
  ISLAND_PLATFORM_TRACK2_LAT_M,
  STATION_CORRIDOR_HOLD_M,
  formatLatLon,
  formatUtcOffset,
  getLegAtDistance,
  getNearestStationAtDistance,
  getStationPlatformSideAtS,
  sampleGlobalLocation,
  type BridgeVariant,
  type CorridorClimateSpec,
  type GlobalStationSpec,
  type LandformId,
  type LandformWeights,
  type LegKind,
  type SettlementScale,
  type StationStyle,
  type StationTier,
  type TunnelStyle
} from '../world/GlobalRailNetwork'

export {
  PLATFORM_CENTER_Z,
  PLATFORM_INNER_EDGE_ABS_X,
  PLATFORM_INNER_EDGE_X,
  PLATFORM_LENGTH_M,
  PLATFORM_TOP_Y,
  PLATFORM_WIDTH_M,
  StationManager
} from '../stations/StationBuilder'

export {
  YARD_PLATFORM_TOP_Y,
  YARD_RAIL_HALF_GAUGE,
  buildBergenGraniteTerminal,
  buildExtraPlatforms,
  buildGrandTrainShed,
  buildStationYardTracksAndGantries,
  computeStationYardLayout,
  createSapporoDepartureBoardTexture,
  type CanopyBaySlot,
  type ExtraPlatformSpec,
  type StationYardLayout,
  type YardArchitectMaterials
} from '../stations/StationYardArchitect'

export {
  PARKED_TRAIN_CAR_COUNT,
  PARKED_TRAIN_PITCH_M,
  PARKED_TRAIN_START_Z,
  buildParkedNeighborTrain,
  type ParkedNeighborTrainResult
} from '../stations/ParkedTrainBuilder'

export {
  APPROACH_TRIGGER_M,
  BRAKING_TRIGGER_M,
  DEFAULT_CRUISE_KMH,
  DEFAULT_DWELL_SEC,
  DEPARTURE_CHIME_LEAD_SEC,
  INITIAL_BOOT_DWELL_SEC,
  MAX_CRUISE_KMH,
  MIN_CRUISE_KMH,
  StationMotion,
  computeDavisDragMps2,
  type StationMotionEvents,
  type StationMotionSnapshot
} from '../stations/StationMotion'
