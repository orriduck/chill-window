export {
  ENVIRONMENT_LAYER_META,
  type EnvironmentLayerContract,
  type EnvironmentLayerDescriptor,
  type SoundscapeContract
} from './EnvironmentLayerContract'

export {
  Atmosphere,
  IBL_PRESET_IDS,
  computeIblBlendState,
  type IblBlendState,
  type IblPresetId
} from '../atmosphere/Atmosphere'

export {
  GlobalClimateClock,
  WEATHER_TRANSITION_DURATION_SEC,
  computeLocalSolarTime,
  formatCivilTimeInZone,
  getRealUtcTimeInfo,
  type CivilClockSample,
  type ClimateTestOverride,
  type PlanetaryClimateSnapshot,
  type WeatherMix
} from '../atmosphere/GlobalClimateClock'

export {
  computeAstronomicalSolarFactors,
  computeAtmosphereLightingProfile,
  computeSolarDeclinationRad,
  computeSolarFactors,
  computeEquationOfTimeMinutes,
  getUtcDayOfYear,
  type AtmosphereLightingProfile,
  type SolarFactors
} from '../atmosphere/atmosphereOptics'

export {
  CSM_CASCADE_COUNT,
  CSM_CASCADE_MAP_SIZE,
  CSM_CASCADE_SPLITS_M,
  CSM_MAX_FAR,
  RailCSMShadowNode,
  computeCsmCascadeBreaks,
  evaluateCsmBlendWeights,
  snapCascadeCenterToTexelGrid,
  type CsmDiagnostics
} from '../atmosphere/RailCSMShadowNode'

export {
  Soundscape,
  type CabinFoleyKind,
  type DoorFoleyKind,
  type PassingWhooshKind
} from '../audio/Soundscape'
