import { DEFAULT_PLAYER_TRAIN_ID, type PlayerTrainId } from '../rolling-stock/playerFleet'
import { BRUNSWICK_S, PORTLAND, PORTLAND_S, retiredBostonDistance, SOUTH_S } from '../world/boston/BostonService'
import { isRideOpen, isStationOpen } from '../world/openStations'
import { FIXED_SPEED_MAX_KMH, keepSaveUntouched, rideStorage } from '../debug/localDebugSession'
import { create } from 'zustand'
import { CABIN_PROP_CATALOG, type CabinPropId } from '../train/cabinThemes'
import { cabinMemory } from '../train-interior/cabinState'
import { resolveRadioChannelId, type RadioChannelId } from '../audio/radioChannels'
import { GLOBAL_LOOP_LENGTH_M, getGlobalStationById, routeS, sceneryS, sceneryShift, type StationStyle } from '../world/GlobalRailNetwork'
import type { RegionId } from '../world/regions/RegionSpec'
import type { SettlementZone } from '../world/TerrainPatchField'
import type { ViewpointProfileId } from '../core/viewpointProfiles'

export interface HoveredInteractableState {
  label: string
  stateText?: string
  screenX: number
  screenY: number
}

export type CameraMode = 'window' | 'exterior'
export type CarriageId = 'lounge' | 'sleeper' | 'deluxe' | 'bistro' | 'couchette' | 'quiet' | 'second' | 'family'

const ACTIVE_CARRIAGE_STORAGE_KEY = 'chill-window:active-carriage:v1'
const CAMERA_MODE_STORAGE_KEY = 'chill-window:camera-mode:v1'
const JOURNEY_PROGRESS_STORAGE_KEY = 'chill-window:journey-progress:v2'

/**
 * Safely resolve any persisted or programmatic camera mode into `window` or `exterior`,
 * migrating legacy `'cabin'` and the retired `'platform'` view -> `'window'`.
 */
export function resolveCameraMode(raw: unknown): CameraMode {
  if (raw === 'exterior') return 'exterior'
  return 'window'
}

export function loadPersistedCameraMode(
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): CameraMode {
  const store = storage ?? rideStorage()
  if (!store) return 'window'
  try {
    const raw = store.getItem(CAMERA_MODE_STORAGE_KEY)
    if (!raw) return 'window'
    const resolved = resolveCameraMode(raw)
    if (raw !== resolved) {
      store.setItem(CAMERA_MODE_STORAGE_KEY, resolved)
    }
    return resolved
  } catch {
    return 'window'
  }
}

export function savePersistedCameraMode(
  mode: CameraMode,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const store = storage ?? rideStorage()
  if (!store) return
  try {
    store.setItem(CAMERA_MODE_STORAGE_KEY, resolveCameraMode(mode))
  } catch {
    // Ignore privacy/quota storage errors
  }
}

export function appendUniqueStationStamp(
  visitedIds: readonly string[],
  stationId: string
): string[] {
  if (!stationId || visitedIds.includes(stationId)) return [...visitedIds]
  return [...visitedIds, stationId]
}

export const PORTLAND_ROUTE_ID = 'allston-reading-ptc-v1'
/** Rides by Worcester. Their line is the line of today from Lowell Junction on, and was this much longer up to there. */
const WORCESTER_ROUTE_ID = 'worcester-barber-ptc-v1', LOWELL_JUNCTION_D = -13_593, WORCESTER_LONGER_M = 15_994.1
export type PortlandStage = 'launch' | 'west' | 'secured' | 'changed' | 'north' | 'end' | 'spur' | 'coastTurn' | 'coast' | 'freeport' | 'extension' | 'brunswick' | 'freBack' | 'ptcBack'

interface BostonMotionProgress {
  next: number
  phase: StationPhase
  speedMs: number
  dwell: number
  hold: boolean
}

export type BostonProgress = BostonMotionProgress & (
  | { route: 'south-nec-v1' }
  | { route: typeof PORTLAND_ROUTE_ID; stage: PortlandStage; d: number; direction: 1 | -1; carry: number }
)

export interface PersistedJourneyProgress {
  /** Transient only. Browsing and cancelling at entry must not rewrite storage. */
  restoredAtBoston?: true
  boston?: BostonProgress
  routeDistanceM: number
  /** The train ran back along the route. */
  goesBack?: true
  visitedStationIds: string[]
  /** Background track the rider left on, or `null` for train sound only. */
  backgroundTrack?: RadioChannelId | null
}

const RETIRED_STATION_IDS: ReadonlySet<string> = new Set([
  'bangor',
  'moncton',
  'halifax',
  'sydney-ns',
  'port-aux-basques',
  'deer-lake',
  'gander',
  'st-johns'
])

/** Saves count in the scenery distance, so they stay at their place when a leg gets another length. The Boston lines count from Boston South. */
const toSavedM = (s: number, boston: boolean): number => (boston ? s - sceneryShift(SOUTH_S) : sceneryS(s))
const fromSavedM = (m: number, boston: boolean): number => (boston ? m + sceneryShift(SOUTH_S) : routeS(m))

export function loadPersistedJourneyProgress(
  storage?: Pick<Storage, 'getItem'> | null
): PersistedJourneyProgress | null {
  const store = storage ?? rideStorage()
  if (!store) return null
  try {
    const raw = store.getItem(JOURNEY_PROGRESS_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PersistedJourneyProgress> | null
    if (!parsed || typeof parsed.routeDistanceM !== 'number' || !Number.isFinite(parsed.routeDistanceM) || parsed.routeDistanceM < 0) {
      return null
    }
    const visited = Array.isArray(parsed.visitedStationIds)
      ? parsed.visitedStationIds.filter((id): id is string => typeof id === 'string' && id.length > 0 && !RETIRED_STATION_IDS.has(id))
      : ['zurich-hb']
    const byWorcester = (parsed.boston?.route as string | undefined) === WORCESTER_ROUTE_ID
    if (byWorcester) parsed.boston!.route = PORTLAND_ROUTE_ID
    const boston = parsed.boston?.route === 'south-nec-v1' || parsed.boston?.route === PORTLAND_ROUTE_ID
      ? parsed.boston
      : undefined
    let routeDistanceM = Math.round(fromSavedM(parsed.routeDistanceM, boston !== undefined) * 10) / 10
    let onRetiredLine = false
    if (byWorcester && boston?.route === PORTLAND_ROUTE_ID) {
      if (boston.d < LOWELL_JUNCTION_D) {
        boston.d -= WORCESTER_LONGER_M
        routeDistanceM = Math.round((routeDistanceM + WORCESTER_LONGER_M) * 10) / 10
      } else onRetiredLine = boston.stage !== 'launch'
    }
    const oldBostonPastSharedApproach = boston?.route === 'south-nec-v1' &&
      (routeDistanceM > SOUTH_S || SOUTH_S - routeDistanceM >= 850)
    const restore = oldBostonPastSharedApproach || onRetiredLine || (!boston && retiredBostonDistance(routeDistanceM))
    return {
      ...(restore ? { restoredAtBoston: true } : {}),
      ...(boston && !restore ? { boston } : {}),
      ...(parsed.goesBack === true && !restore ? { goesBack: true } : {}),
      routeDistanceM: restore ? SOUTH_S : routeDistanceM,
      visitedStationIds: visited.length > 0 ? Array.from(new Set(visited)) : ['zurich-hb'],
      backgroundTrack: typeof parsed.backgroundTrack === 'string' ? resolveRadioChannelId(parsed.backgroundTrack) : null
    }
  } catch {
    return null
  }
}

/** A saved ride at a closed station starts again at the first station, with its stamps. */
export function openJourney(saved: PersistedJourneyProgress | null): PersistedJourneyProgress | null {
  // Untagged rides past Portland ran on the retired, closed line. The
  // distance alone cannot identify either traversal of the switch.
  if (saved && !saved.boston && isStationOpen(PORTLAND - 1)) {
    const offset = saved.routeDistanceM % GLOBAL_LOOP_LENGTH_M
    if (offset > PORTLAND_S && offset < BRUNSWICK_S)
      return { ...saved, routeDistanceM: PORTLAND_S }
  }
  // Opening a second section does not move the first station for new riders.
  if (saved && (saved.boston || saved.restoredAtBoston ? isStationOpen(PORTLAND - 1) : isRideOpen(saved.routeDistanceM))) return saved
  return { routeDistanceM: 0, visitedStationIds: saved?.visitedStationIds ?? ['zurich-hb'], backgroundTrack: saved?.backgroundTrack ?? null }
}

export function savePersistedJourneyProgress(
  progress: PersistedJourneyProgress,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const store = storage ?? rideStorage()
  if (!store) return
  if (!Number.isFinite(progress.routeDistanceM) || progress.routeDistanceM < 0) return
  try {
    store.setItem(
      JOURNEY_PROGRESS_STORAGE_KEY,
      JSON.stringify({
        ...(progress.boston ? { boston: progress.boston } : {}),
        ...(progress.goesBack ? { goesBack: true } : {}),
        routeDistanceM: Math.round(toSavedM(progress.routeDistanceM, progress.boston !== undefined) * 10) / 10,
        visitedStationIds: Array.from(new Set(progress.visitedStationIds)),
        backgroundTrack: progress.backgroundTrack ?? null
      })
    )
  } catch {
    // Ignore privacy/quota storage errors
  }
}

/**
 * Safely resolve any persisted or programmatic carriage ID into one of the eight
 * selectable carriages, cleanly migrating legacy `'tail'` -> `'lounge'`
 * and `'cafe'` -> `'bistro'`.
 */
export function resolveCarriageId(raw: unknown): CarriageId {
  if (raw === 'quiet' || raw === 'family' || raw === 'second' || raw === 'couchette') return raw
  if (raw === 'sleeper') return 'sleeper'
  if (raw === 'deluxe') return 'deluxe'
  if (raw === 'bistro' || raw === 'cafe') return 'bistro'
  return 'lounge'
}

export function loadPersistedCarriageId(
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): CarriageId {
  const store = storage ?? rideStorage()
  if (!store) return 'lounge'
  try {
    const raw = store.getItem(ACTIVE_CARRIAGE_STORAGE_KEY)
    if (!raw) return 'lounge'
    const resolved = resolveCarriageId(raw)
    if (raw !== resolved) {
      store.setItem(ACTIVE_CARRIAGE_STORAGE_KEY, resolved)
    }
    return resolved
  } catch {
    return 'lounge'
  }
}

export function savePersistedCarriageId(
  carriage: CarriageId,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const store = storage ?? rideStorage()
  if (!store) return
  try {
    store.setItem(ACTIVE_CARRIAGE_STORAGE_KEY, resolveCarriageId(carriage))
  } catch {
    // Ignore privacy/quota storage errors
  }
}
export function resolveInitialDebugMode(search?: string): boolean {
  const query =
    typeof search === 'string'
      ? search
      : typeof window !== 'undefined' && window.location
        ? window.location.search
        : ''
  if (!query) return false
  return new URLSearchParams(query).get('debug') === '1'
}

export function resolveMutedPreviewMode(search?: string): boolean {
  const query =
    typeof search === 'string'
      ? search
      : typeof window !== 'undefined' && window.location
        ? window.location.search
        : ''
  if (!query) return false
  const val = new URLSearchParams(query).get('mute')
  return val === '1' || val === 'true'
}

export type WeatherPreset = 'clear' | 'snow' | 'rain' | 'mist'
export type RenderQualityTier = 'eco' | 'high' | 'ultra'
export type StationPhase = 'cruising' | 'approaching' | 'braking' | 'dwelling' | 'departing'
export type BiomeId =
  | 'nordic-alpine'
  | 'fjord-coast'
  | 'autumn-valley'
  | 'lantern-towns'
  | 'aurora-tundra'
export type ActiveDrawer = 'none' | 'view' | 'time' | 'sound' | 'route' | 'menu' | 'journal'

export interface StreamingStatus {
  active: boolean
  label: string
}

export interface TrainActions {
  setCameraMode?: (mode: CameraMode) => void
  setActiveCarriage?: (carriage: CarriageId) => void
  cycleSeat?: (delta?: 1 | -1) => void
  setSeatIndex?: (seatIndex: number) => void
  toggleStationHold?: () => void
  departNow?: () => void
  prepareStation?: (stationZeroIndex: number, heading?: 1 | -1) => void
  boardStation?: (request: number) => boolean
  cancelStation?: (request: number) => boolean
  resetCamera?: () => void
  toggleBackgroundTrack?: (channel: RadioChannelId) => void
  /** Opens the audio device, silent, inside the click that will enter a ride still loading. */
  primeAudio?: (opts?: { muted?: boolean }) => void
  enterRide?: (opts?: { muted?: boolean }) => void
  enterStandby?: () => void
  resumeFromStandby?: () => void
  toggleBackgroundAudio?: () => void
}

export interface JumpLoading {
  toward?: string
  request: number
  stationName: string
  progress: number
  stage: string
  detail?: string
}

export interface TrainState {
  ready: boolean
  bootError: string | null
  loadingStatus: string
  loadingStage: string
  loadingProgress: number
  bootStationName?: string
  /** The ride that Continue opens is resolved. Its world may still load. */
  entryKnown: boolean
  /** The player is on the train. From here on nothing may restart the page. */
  riding: boolean
  jumpLoading: JumpLoading | null
  backendLabel: string
  debugMode: boolean
  debugCabinHidden: boolean
  /** The speed that the debug switch holds, or null in normal driving. Never saved. */
  fixedSpeedKmh: number | null

  // Camera, Carriage & In-Seat Posture
  cameraMode: CameraMode
  playerTrain: PlayerTrainId
  /** False while the models of the chosen train load */
  trainReady: boolean
  activeCarriage: CarriageId
  activeSeatIndex: number
  activeSeatLabel: string
  seatCount: number
  seatLabels: readonly string[]
  seatMenuIndices: readonly number[]
  cameraPannedAway: boolean

  // Live Read-Only Planetary Atmosphere & Quality
  timeOfDay: number
  localTimeLabel: string
  localZoneLabel: string
  ianaTimeZone: string
  timezoneOffsetHours: number
  daylightFactor: number
  weather: WeatherPreset
  temperatureC: number
  wetness: number
  snowCover: number
  renderQuality: RenderQualityTier

  // Motion, Global Coordinates & Route Telemetry
  targetCruiseKmh: number
  speedKmh: number
  distanceM: number
  totalJourneyKm: number
  stationPhase: StationPhase
  serviceEnded: boolean
  stationHold: boolean
  /** How much of the next leg is here while the train waits for it, else null. */
  legLoadingPercent: number | null
  dwellRemainingSec: number
  currentBiomeId: BiomeId
  currentRegionSubtitle: string
  currentCountry: string
  hasSavedRide: boolean
  bostonDeparture: boolean
  currentRegionId: RegionId
  currentLegIndex: number
  currentStationStyle: StationStyle
  latitudeDeg: number
  longitudeDeg: number
  activeLandformLabel: string
  settlementZone: SettlementZone
  nextStationName: string
  nextStationDistanceM: number
  nextStationEtaSec: number
  currentStationName: string | null
  inTunnel: boolean

  // Interactive Living Cabin & Persisted Customization
  cabinLampsOn: boolean
  stoveLit: boolean
  curtainsClosed: boolean
  berthCurtainsClosed: boolean
  compartmentDoorOpen: boolean
  enabledProps: CabinPropId[]

  // Audio & Generative Cabin Radio (strictly muted on boot)
  audioMuted: boolean
  audioUnlocked: boolean
  railsVolume: number
  radioVolume: number
  radioChannel: RadioChannelId | null

  // Read-Only Visited Station Passport Stamps
  visitedStationIds: string[]

  // UI Drawers, Spatial Micro-Cue & Editorial Transitions (all strictly closed on boot)
  activeDrawer: ActiveDrawer
  toastMessage: string | null
  biomeIlluminatedUntil: number
  hoveredInteractable: HoveredInteractableState | null
  carriageTransitionActive: boolean
  viewpointFadeActive: boolean
  activeViewpointProfile: ViewpointProfileId
  backgroundPaused: boolean
  backgroundAudioEnabled: boolean
  streamingStatus: StreamingStatus | null

  actions: TrainActions

  // Mutators
  setReady: (ready: boolean, backendLabel?: string) => void
  setBootError: (message: string | null) => void
  setLoadingStatus: (status: string) => void
  setLoadingProgress: (progress: number, status?: string, stage?: string) => void
  setJumpLoading: (jumpLoading: JumpLoading | null) => void
  setDebugMode: (enabled: boolean) => void
  toggleDebugMode: () => void
  setFixedSpeedKmh: (kmh: number | null) => void
  setCameraMode: (mode: CameraMode) => void
  setActiveCarriage: (carriage: CarriageId) => void
  setActiveSeat: (index: number, labels: readonly string[], menu?: readonly number[]) => void
  setRenderQuality: (tier: RenderQualityTier) => void
  setTargetCruiseKmh: (kmh: number) => void
  updateTelemetry: (
    patch: Partial<
      Pick<
        TrainState,
        | 'timeOfDay'
        | 'localTimeLabel'
        | 'localZoneLabel'
        | 'ianaTimeZone'
        | 'timezoneOffsetHours'
        | 'daylightFactor'
        | 'weather'
        | 'temperatureC'
        | 'wetness'
        | 'snowCover'
        | 'speedKmh'
        | 'distanceM'
        | 'totalJourneyKm'
        | 'stationPhase'
        | 'serviceEnded'
        | 'stationHold'
        | 'legLoadingPercent'
        | 'dwellRemainingSec'
        | 'currentBiomeId'
        | 'currentRegionSubtitle'
        | 'currentCountry'
        | 'currentRegionId'
        | 'currentLegIndex'
        | 'currentStationStyle'
        | 'latitudeDeg'
        | 'longitudeDeg'
        | 'activeLandformLabel'
        | 'settlementZone'
        | 'nextStationName'
        | 'nextStationDistanceM'
        | 'nextStationEtaSec'
        | 'currentStationName'
        | 'inTunnel'
        | 'cameraPannedAway'
      >
    >
  ) => void
  setCabinLampsOn: (on: boolean) => void
  setStoveLit: (lit: boolean) => void
  setCurtainsClosed: (closed: boolean) => void
  setBerthCurtainsClosed: (closed: boolean) => void
  setCompartmentDoorOpen: (open: boolean) => void
  setEnabledProps: (props: CabinPropId[]) => void
  setAudioMuted: (muted: boolean) => void
  setAudioUnlocked: (unlocked: boolean) => void
  setRailsVolume: (vol: number) => void
  setRadioVolume: (vol: number) => void
  setRadioChannel: (channel: RadioChannelId | null) => void
  recordVisitedStation: (stationId: string) => void
  setVisitedStationIds: (stationIds: string[]) => void
  setActiveDrawer: (drawer: ActiveDrawer) => void
  toggleDrawer: (drawer: Exclude<ActiveDrawer, 'none'>) => void
  showToast: (msg: string | null) => void
  illuminatePlace: (durationMs?: number) => void
  setHoveredInteractable: (hover: HoveredInteractableState | null) => void
  setCarriageTransitionActive: (active: boolean) => void
  setViewpointFadeActive: (active: boolean) => void
  setActiveViewpointProfile: (profile: ViewpointProfileId) => void
  setBackgroundPaused: (paused: boolean) => void
  setBackgroundAudioEnabled: (enabled: boolean) => void
  setStreamingStatus: (status: StreamingStatus | null) => void
  registerActions: (actions: TrainActions) => void
}

const cabins = cabinMemory()
const persistedCarriage = loadPersistedCarriageId()
const persistedJourney = openJourney(loadPersistedJourneyProgress())
const persistedRadioChannel = persistedJourney?.backgroundTrack ?? null
// Before the async engine boot, even the first loading frame must identify the
// right place. Leave the existing saved-ride path in control of legacy data.
const freshOrigin = !persistedJourney || persistedJourney.restoredAtBoston || persistedJourney.boston ? getGlobalStationById('boston-south') : null
// Migrate any legacy persisted `'cabin'` cutaway mode cleanly to `'window'` on boot
loadPersistedCameraMode()

export const INITIAL_TRAIN_STATE = {
  ready: false,
  bootError: null as string | null,
  loadingStatus: 'Initializing WebGPU renderer…',
  loadingStage: 'GRAPHICS ENGINE',
  loadingProgress: 4,
  entryKnown: false,
  riding: false,
  jumpLoading: null as JumpLoading | null,
  backendLabel: 'WebGPU',
  debugMode: false,
  debugCabinHidden: false,
  fixedSpeedKmh: null as number | null,
  cameraMode: 'window' as CameraMode,
  playerTrain: DEFAULT_PLAYER_TRAIN_ID as PlayerTrainId,
  trainReady: true,
  activeCarriage: persistedCarriage,
  ...cabins.read(persistedCarriage),
  activeSeatLabel: '',
  seatLabels: [] as string[],
  seatMenuIndices: [] as number[],
  seatCount: 0,
  cameraPannedAway: false,
  timeOfDay: 16.48,
  localTimeLabel: '',
  localZoneLabel: 'UTC+1',
  ianaTimeZone: freshOrigin?.ianaTimeZone ?? 'Europe/Zurich',
  timezoneOffsetHours: freshOrigin?.timezoneOffsetHours ?? 1,
  daylightFactor: 0.72,
  weather: 'snow' as WeatherPreset,
  temperatureC: -3,
  wetness: 0.16,
  snowCover: 0.85,
  renderQuality: 'high' as RenderQualityTier,
  targetCruiseKmh: 192,
  speedKmh: 0,
  distanceM: freshOrigin?.stationDistanceM ?? 0,
  totalJourneyKm: 0,
  stationPhase: 'dwelling' as StationPhase,
  serviceEnded: false,
  stationHold: false,
  legLoadingPercent: null,
  dwellRemainingSec: 120,
  currentBiomeId: 'nordic-alpine' as BiomeId,
  currentRegionSubtitle: freshOrigin?.corridorSubtitle ?? 'TGV Lyria · Alpine Spruce Valleys',
  currentCountry: freshOrigin?.country ?? 'Switzerland',
  hasSavedRide: false,
  bostonDeparture: !!freshOrigin,
  bootStationName: freshOrigin?.name,
  currentRegionId: freshOrigin?.region ?? 'alps' as RegionId,
  currentLegIndex: freshOrigin?.index ?? 0,
  currentStationStyle: freshOrigin?.stationStyle ?? 'swiss-gleishalle' as StationStyle,
  latitudeDeg: freshOrigin?.latDeg ?? 47.38,
  longitudeDeg: freshOrigin?.lonDeg ?? 8.54,
  activeLandformLabel: 'Alpine Mountain · Woodland',
  settlementZone: 'station-core' as SettlementZone,
  nextStationName: freshOrigin?.name ?? 'Zürich HB',
  nextStationDistanceM: 0,
  nextStationEtaSec: 0,
  currentStationName: freshOrigin?.name ?? 'Zürich HB' as string | null,
  inTunnel: false,
  enabledProps: CABIN_PROP_CATALOG.map(prop => prop.id),
  audioMuted: true,
  audioUnlocked: false,
  railsVolume: 0.76,
  radioVolume: 0.56,
  radioChannel: persistedRadioChannel,
  visitedStationIds: [freshOrigin?.id ?? 'zurich-hb'],
  activeDrawer: 'none' as ActiveDrawer,
  toastMessage: null as string | null,
  biomeIlluminatedUntil: 0,
  hoveredInteractable: null as HoveredInteractableState | null,
  carriageTransitionActive: false,
  viewpointFadeActive: false,
  activeViewpointProfile: 'window' as ViewpointProfileId,
  backgroundPaused: false,
  backgroundAudioEnabled: true,
  streamingStatus: null as StreamingStatus | null
}

export const useTrainStore = create<TrainState>((set) => ({
  ...INITIAL_TRAIN_STATE,
  debugMode: resolveInitialDebugMode(),
  actions: {},

  setReady: (ready, backendLabel) =>
    set((s) => ({
      ready,
      loadingProgress: ready ? 100 : s.loadingProgress,
      bootError: ready ? null : s.bootError,
      backendLabel: backendLabel ?? s.backendLabel
    })),
  setBootError: (bootError) => set({ bootError }),
  setLoadingStatus: (loadingStatus) => set({ loadingStatus }),
  setLoadingProgress: (progress, status, stage) =>
    set((s) => ({
      loadingProgress: Math.max(0, Math.min(100, Math.round(progress))),
      loadingStatus: status ?? s.loadingStatus,
      loadingStage: stage ?? s.loadingStage,
      // A station chosen during the start waits for the same work.
      jumpLoading: s.jumpLoading && !s.ready
        ? { ...s.jumpLoading, progress: Math.max(s.jumpLoading.progress, Math.min(70, Math.round(progress * 0.7))) }
        : s.jumpLoading
    })),
  setJumpLoading: (jumpLoading) => set({ jumpLoading }),
  setDebugMode: (debugMode) =>
    set((s) => ({
      debugMode,
      debugCabinHidden: debugMode && s.debugCabinHidden,
      fixedSpeedKmh: debugMode ? s.fixedSpeedKmh : null,
      activeDrawer: !debugMode && s.activeDrawer === 'time' ? 'none' : s.activeDrawer
    })),
  toggleDebugMode: () =>
    set((s) => {
      const next = !s.debugMode
      return {
        debugMode: next,
        debugCabinHidden: next && s.debugCabinHidden,
        fixedSpeedKmh: next ? s.fixedSpeedKmh : null,
        activeDrawer: !next && s.activeDrawer === 'time' ? 'none' : s.activeDrawer
      }
    }),
  setFixedSpeedKmh: (kmh) => {
    if (kmh !== null) keepSaveUntouched()
    set({ fixedSpeedKmh: kmh === null ? null : Math.max(0, Math.min(FIXED_SPEED_MAX_KMH, kmh)) })
  },
  setCameraMode: (cameraMode) => {
    const resolved = resolveCameraMode(cameraMode)
    savePersistedCameraMode(resolved)
    set({ cameraMode: resolved })
  },
  setActiveCarriage: (activeCarriage) => {
    const resolved = resolveCarriageId(activeCarriage)
    savePersistedCarriageId(resolved)
    set({ activeCarriage: resolved, ...cabins.read(resolved), toastMessage: null })
  },
  setActiveSeat: (activeSeatIndex, seatLabels, seatMenuIndices = seatLabels.map((_, i) => i)) =>
    set((s) => {
      if (s.activeSeatIndex !== activeSeatIndex) cabins.write(s.activeCarriage, { activeSeatIndex }, seatLabels.length)
      return { activeSeatIndex, activeSeatLabel: seatLabels[activeSeatIndex], seatCount: seatLabels.length, seatLabels, seatMenuIndices }
    }),
  setRenderQuality: (renderQuality) => set({ renderQuality }),
  setTargetCruiseKmh: (kmh) =>
    set({ targetCruiseKmh: Math.max(60, Math.min(200, Math.round(kmh))) }),
  updateTelemetry: (patch) => set((s) => ({ ...s, ...patch })),
  setCabinLampsOn: (cabinLampsOn) => set((s) => cabins.write(s.activeCarriage, { cabinLampsOn })),
  setStoveLit: (stoveLit) => set((s) => cabins.write(s.activeCarriage, { stoveLit })),
  setCurtainsClosed: (curtainsClosed) => set((s) => cabins.write(s.activeCarriage, { curtainsClosed })),
  setBerthCurtainsClosed: (berthCurtainsClosed) => set((s) => cabins.write(s.activeCarriage, { berthCurtainsClosed })),
  setCompartmentDoorOpen: (compartmentDoorOpen) => set((s) => cabins.write(s.activeCarriage, { compartmentDoorOpen })),
  // Compatibility for the offline inspection interface. No visibility setting is persisted.
  setEnabledProps: (enabledProps) => set({ enabledProps }),
  setAudioMuted: (audioMuted) => set({ audioMuted }),
  setAudioUnlocked: (audioUnlocked) => set({ audioUnlocked }),
  setRailsVolume: (vol) => set({ railsVolume: Math.max(0, Math.min(1, vol)) }),
  setRadioVolume: (vol) => set({ radioVolume: Math.max(0, Math.min(1, vol)) }),
  setRadioChannel: (radioChannel) =>
    set({ radioChannel: radioChannel === null ? null : resolveRadioChannelId(radioChannel) }),
  recordVisitedStation: (stationId) =>
    set((s) => ({ visitedStationIds: appendUniqueStationStamp(s.visitedStationIds, stationId) })),
  setVisitedStationIds: (stationIds) =>
    set({ visitedStationIds: Array.from(new Set(stationIds.length > 0 ? stationIds : ['zurich-hb'])) }),
  setActiveDrawer: (activeDrawer) => set({ activeDrawer }),
  toggleDrawer: (drawer) =>
    set((s) => ({ activeDrawer: s.activeDrawer === drawer ? 'none' : drawer })),
  showToast: (toastMessage) => set({ toastMessage }),
  illuminatePlace: (durationMs = 4500) =>
    set({ biomeIlluminatedUntil: Date.now() + durationMs }),
  setHoveredInteractable: (hoveredInteractable) => set({ hoveredInteractable }),
  setCarriageTransitionActive: (carriageTransitionActive) => set({ carriageTransitionActive }),
  setViewpointFadeActive: (viewpointFadeActive) => set({ viewpointFadeActive }),
  setActiveViewpointProfile: (activeViewpointProfile) => set({ activeViewpointProfile }),
  setBackgroundPaused: (backgroundPaused) => set({ backgroundPaused }),
  setBackgroundAudioEnabled: (backgroundAudioEnabled) => set({ backgroundAudioEnabled }),
  setStreamingStatus: (streamingStatus) => set({ streamingStatus }),
  registerActions: (actions) => set((s) => ({ actions: { ...s.actions, ...actions } }))
}))
