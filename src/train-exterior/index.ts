export {
  EXTERIOR_LOD0_MAX_M,
  EXTERIOR_LOD1_MAX_M,
  resolveCarExteriorLodTier,
  resolveExteriorLodDecision,
  type ExteriorLodDecision,
  type ExteriorLodTier
} from './ExteriorLodPolicy'

export {
  applyPassingTrainLivery,
  createPassingLiveryMaterials,
  disposePassingLiveryMaterials,
  type PassingLiveryMaterials
} from './PassingTrainLivery'

export {
  CAR_COUNT,
  CONSIST_MANIFEST,
  CONSIST_TOTAL_LENGTH_M,
  SELECTABLE_CAR_INDICES,
  TrainConsist,
  type ConsistCarKind,
  type ConsistCarSpec,
  type ConsistMetrics,
  type ConsistVisualOptions
} from '../train/TrainConsist'

export {
  PASSING_TRAIN_CAR_COUNT,
  PASSING_TRAIN_DESPAWN_BEHIND_M,
  PASSING_TRAIN_MAX_INTERVAL_SEC,
  PASSING_TRAIN_MIN_INTERVAL_SEC,
  PASSING_TRAIN_SPAWN_AHEAD_M,
  PASSING_TRAIN_SPEED_KMH,
  PASSING_TRAIN_SPEED_MS,
  PassingTrainSystem,
  type PassingTrainStateSnapshot,
  type PassingTrainUpdateResult
} from '../train/PassingTrainSystem'

export {
  BOGIE_OFFSET_Z,
  CARRIAGE_GAP_M,
  CARRIAGE_HALF_W,
  CARRIAGE_LENGTH_M,
  CARRIAGE_PITCH_M,
  CARRIAGE_WIDTH_M,
  WHEEL_RADIUS_M,
  buildFarInstancedCoachParts,
  buildLocomotive,
  buildRearLocomotive,
  buildRestaurantFarExteriorGroup,
  extractInstancedCoachExteriorParts,
  type InstancedCoachExteriorPart,
  type SlidingDoorPanel,
  type TrainCarRole
} from '../train/CarriageBuilder'
