export {
  CAR_INTERIOR_REGISTRY,
  SELECTABLE_CAR_INTERIOR_SPECS,
  getCarInteriorSpec,
  type CarInteriorSpec,
  type InteriorInteractableCapabilities
} from './CarInteriorSpec'

export {
  MAX_TRAVEL_JOURNAL_ENTRIES,
  TRAVEL_JOURNAL_STORAGE_KEY,
  addTravelJournalEntry,
  createTravelJournalEntry,
  deleteTravelJournalEntry,
  loadTravelJournalEntries,
  saveTravelJournalEntries,
  type CreateTravelJournalInput,
  type TravelJournalEntry
} from './travelJournal'

export {
  CARRIAGE_FLOOR_Y,
  WINDOW_BAY_CENTERS,
  buildDeluxeSuiteCar,
  buildDiningBistroCar,
  buildDiningCafeCar,
  buildPanoramaLoungeCar,
  buildSleeperBerthCar,
  type BerthCurtainPanel,
  type BuiltCarriage,
  type CarriageSeatPose,
  type CompartmentSlidingDoor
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
  CANONICAL_CABIN_STYLE,
  DEFAULT_ENABLED_PROPS,
  loadPersistedCabinPrefs,
  savePersistedCabinPrefs,
  type CabinPropId,
  type CabinStyleSpec,
  type PersistedCabinPrefs
} from '../train/cabinThemes'

export {
  CABIN_PROP_CATALOG,
  CARRIAGE_PROP_PLACEMENTS,
  CARRIAGE_TEA_PLACEMENTS,
  auditAllCarriagePropBounds,
  buildCarriageCabinProps,
  updateCabinPropsAnimation,
  type CabinPropCatalogItem,
  type MountedCabinProp,
  type PropBoundsAuditViolation
} from '../train/cabinProps'

export {
  CabinInteraction,
  type CabinHitResult,
  type CabinInteractionCallbacks,
  type HoveredInteractable,
  type InteractiveCabinKind
} from '../train/CabinInteraction'

export { SbbPidDisplay, type SbbPidRouteState } from '../train/SbbPidDisplay'
