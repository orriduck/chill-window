export {
  CAR_INTERIOR_REGISTRY,
  SELECTABLE_CAR_INTERIOR_SPECS,
  getCarInteriorSpec,
  type CarInteriorSpec
} from './CarInteriorSpec'

export {
  CARRIAGE_FLOOR_Y,
  WINDOW_BAY_CENTERS,
  buildDiningBistroCar,
  buildDiningCafeCar,
  buildPanoramaLoungeCar,
  buildSleeperBerthCar,
  type BuiltCarriage,
  type CarriageSeatPose
} from '../train/CarriageBuilder'

export {
  TrainMaterialPalette,
  applyCutawayOpacityState,
  createCutawayStandardMaterial,
  createWindowGlazingMaterial,
  type CutawayPartUniforms,
  type TrainSharedUniforms
} from '../train/TrainMaterials'

export {
  CABIN_THEMES,
  CABIN_THEME_LIST,
  DEFAULT_CABIN_THEME_ID,
  DEFAULT_ENABLED_PROPS,
  loadPersistedCabinPrefs,
  resolveCabinThemeId,
  savePersistedCabinPrefs,
  type CabinPropId,
  type CabinThemeId,
  type CabinThemeSpec,
  type PersistedCabinPrefs
} from '../train/cabinThemes'

export {
  CABIN_PROP_CATALOG,
  buildCarriageCabinProps,
  updateCabinPropsAnimation,
  type CabinPropCatalogItem,
  type MountedCabinProp
} from '../train/cabinProps'

export {
  CabinInteraction,
  type CabinHitResult,
  type CabinInteractionCallbacks,
  type HoveredInteractable,
  type InteractiveCabinKind
} from '../train/CabinInteraction'

export { SbbPidDisplay, type SbbPidRouteState } from '../train/SbbPidDisplay'
