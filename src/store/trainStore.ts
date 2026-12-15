import { create } from 'zustand'
import {
  loadPersistedCabinPrefs,
  savePersistedCabinPrefs,
  type CabinPropId,
  type CabinThemeId
} from '../train/cabinThemes'
import {
  DEFAULT_RADIO_CHANNEL,
  resolveRadioChannelId,
  type RadioChannelId
} from '../audio/radioChannels'
import {
  INITIAL_FOCUS_JOURNEY,
  appendUniqueStationStamp,
  startFocusJourney,
  stopFocusJourney,
  type FocusJourneyState,
  type FocusPresetMinutes
} from '../systems/focusJourney'
import type { StationStyle } from '../world/GlobalRailNetwork'
import type { SettlementZone } from '../world/TerrainPatchField'

export interface HoveredInteractableState {
  label: string
  stateText?: string
  screenX: number
  screenY: number
}

export type CameraMode = 'window' | 'exterior' | 'platform'
export type CarriageId = 'lounge' | 'sleeper' | 'deluxe' | 'bistro'

const ACTIVE_CARRIAGE_STORAGE_KEY = 'chill-window:active-carriage:v1'
const CAMERA_MODE_STORAGE_KEY = 'chill-window:camera-mode:v1'
const RADIO_CHANNEL_STORAGE_KEY = 'chill-window:radio-channel:v1'
const JOURNEY_PROGRESS_STORAGE_KEY = 'chill-window:journey-progress:v2'

/**
 * Safely resolve any persisted or programmatic camera mode into one of the 3 immersive
 * perspectives (`window`, `exterior`, `platform`), migrating legacy `'cabin'` cutaway -> `'window'`.
 */
export function resolveCameraMode(raw: unknown): CameraMode {
  if (raw === 'exterior') return 'exterior'
  if (raw === 'platform') return 'platform'
  return 'window'
}

export function loadPersistedCameraMode(
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): CameraMode {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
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
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
  if (!store) return
  try {
    store.setItem(CAMERA_MODE_STORAGE_KEY, resolveCameraMode(mode))
  } catch {
    // Ignore privacy/quota storage errors
  }
}

export interface PersistedJourneyProgress {
  routeDistanceM: number
  visitedStationIds: string[]
}

export function loadPersistedJourneyProgress(
  storage?: Pick<Storage, 'getItem'> | null
): PersistedJourneyProgress | null {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
  if (!store) return null
  try {
    const raw = store.getItem(JOURNEY_PROGRESS_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PersistedJourneyProgress> | null
    if (!parsed || typeof parsed.routeDistanceM !== 'number' || !Number.isFinite(parsed.routeDistanceM) || parsed.routeDistanceM < 0) {
      return null
    }
    const visited = Array.isArray(parsed.visitedStationIds)
      ? parsed.visitedStationIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : ['zurich-hb']
    return {
      routeDistanceM: parsed.routeDistanceM,
      visitedStationIds: visited.length > 0 ? Array.from(new Set(visited)) : ['zurich-hb']
    }
  } catch {
    return null
  }
}

export function savePersistedJourneyProgress(
  progress: PersistedJourneyProgress,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
  if (!store) return
  if (!Number.isFinite(progress.routeDistanceM) || progress.routeDistanceM < 0) return
  try {
    store.setItem(
      JOURNEY_PROGRESS_STORAGE_KEY,
      JSON.stringify({
        routeDistanceM: Math.round(progress.routeDistanceM * 10) / 10,
        visitedStationIds: Array.from(new Set(progress.visitedStationIds))
      })
    )
  } catch {
    // Ignore privacy/quota storage errors
  }
}

export function loadPersistedRadioChannel(
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): RadioChannelId {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
  if (!store) return DEFAULT_RADIO_CHANNEL
  try {
    const raw = store.getItem(RADIO_CHANNEL_STORAGE_KEY)
    if (!raw) return DEFAULT_RADIO_CHANNEL
    const resolved = resolveRadioChannelId(raw)
    if (raw !== resolved) {
      store.setItem(RADIO_CHANNEL_STORAGE_KEY, resolved)
    }
    return resolved
  } catch {
    return DEFAULT_RADIO_CHANNEL
  }
}

export function savePersistedRadioChannel(
  channel: RadioChannelId,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
  if (!store) return
  try {
    store.setItem(RADIO_CHANNEL_STORAGE_KEY, resolveRadioChannelId(channel))
  } catch {
    // Ignore privacy/quota storage errors
  }
}

/**
 * Safely resolve any persisted or programmatic carriage ID into one of the 4 authentic SBB/Nightjet
 * selectable carriages (`lounge`, `sleeper`, `deluxe`, `bistro`), cleanly migrating legacy `'tail'` -> `'lounge'`
 * and `'cafe'` -> `'bistro'`.
 */
export function resolveCarriageId(raw: unknown): CarriageId {
  if (raw === 'sleeper') return 'sleeper'
  if (raw === 'deluxe') return 'deluxe'
  if (raw === 'bistro' || raw === 'cafe') return 'bistro'
  return 'lounge'
}

export function loadPersistedCarriageId(
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): CarriageId {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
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
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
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

export type WeatherPreset = 'clear' | 'snow' | 'rain' | 'mist'
export type RenderQualityTier = 'eco' | 'high' | 'ultra'
export type StationPhase = 'cruising' | 'approaching' | 'braking' | 'dwelling' | 'departing'
export type BiomeId =
  | 'nordic-alpine'
  | 'fjord-coast'
  | 'autumn-valley'
  | 'lantern-towns'
  | 'aurora-tundra'
export type ActiveDrawer = 'none' | 'time' | 'sound' | 'route' | 'menu' | 'journal'

export interface TrainActions {
  setCameraMode?: (mode: CameraMode) => void
  setActiveCarriage?: (carriage: CarriageId) => void
  cycleSeat?: (delta?: 1 | -1) => void
  setSeatIndex?: (seatIndex: number) => void
  toggleStationHold?: () => void
  departNow?: () => void
  resetCamera?: () => void
  toggleAudio?: () => void
  setRadioChannel?: (channel: RadioChannelId) => void
}

export interface TrainState {
  ready: boolean
  bootError: string | null
  loadingStatus: string
  loadingStage: string
  loadingProgress: number
  backendLabel: string
  debugMode: boolean

  // Camera, Carriage & In-Seat Posture
  cameraMode: CameraMode
  activeCarriage: CarriageId
  activeSeatIndex: number
  activeSeatLabel: string
  seatCount: number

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
  stationHold: boolean
  dwellRemainingSec: number
  currentBiomeId: BiomeId
  currentBiomeName: string
  currentRegionSubtitle: string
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
  cabinTheme: CabinThemeId
  enabledProps: CabinPropId[]

  // Audio & Generative Cabin Radio (strictly muted on boot)
  audioMuted: boolean
  audioUnlocked: boolean
  railsVolume: number
  radioVolume: number
  radioChannel: RadioChannelId

  // Optional Focus Journey Mode & Read-Only Visited Station Passport Stamps (strictly off on boot)
  focusJourney: FocusJourneyState
  visitedStationIds: string[]

  // UI Drawers, Spatial Micro-Cue & Editorial Transitions (all strictly closed on boot)
  activeDrawer: ActiveDrawer
  toastMessage: string | null
  biomeIlluminatedUntil: number
  hoveredInteractable: HoveredInteractableState | null
  carriageTransitionActive: boolean

  actions: TrainActions

  // Mutators
  setReady: (ready: boolean, backendLabel?: string) => void
  setBootError: (message: string | null) => void
  setLoadingStatus: (status: string) => void
  setLoadingProgress: (progress: number, status?: string, stage?: string) => void
  setDebugMode: (enabled: boolean) => void
  toggleDebugMode: () => void
  setCameraMode: (mode: CameraMode) => void
  setActiveCarriage: (carriage: CarriageId) => void
  setActiveSeat: (index: number, label: string, count: number) => void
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
        | 'stationHold'
        | 'dwellRemainingSec'
        | 'currentBiomeId'
        | 'currentBiomeName'
        | 'currentRegionSubtitle'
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
      >
    >
  ) => void
  setCabinLampsOn: (on: boolean) => void
  setStoveLit: (lit: boolean) => void
  setCurtainsClosed: (closed: boolean) => void
  setBerthCurtainsClosed: (closed: boolean) => void
  setCompartmentDoorOpen: (open: boolean) => void
  setCabinTheme: (theme: CabinThemeId) => void
  toggleCabinProp: (prop: CabinPropId) => void
  setEnabledProps: (props: CabinPropId[]) => void
  setAudioMuted: (muted: boolean) => void
  setAudioUnlocked: (unlocked: boolean) => void
  setRailsVolume: (vol: number) => void
  setRadioVolume: (vol: number) => void
  setRadioChannel: (channel: RadioChannelId) => void
  startFocus: (minutes: FocusPresetMinutes) => void
  stopFocus: () => void
  setFocusJourney: (state: FocusJourneyState) => void
  recordVisitedStation: (stationId: string) => void
  setVisitedStationIds: (stationIds: string[]) => void
  setActiveDrawer: (drawer: ActiveDrawer) => void
  toggleDrawer: (drawer: Exclude<ActiveDrawer, 'none'>) => void
  showToast: (msg: string | null) => void
  illuminatePlace: (durationMs?: number) => void
  setHoveredInteractable: (hover: HoveredInteractableState | null) => void
  setCarriageTransitionActive: (active: boolean) => void
  registerActions: (actions: TrainActions) => void
}

const persistedCabin = loadPersistedCabinPrefs()
const persistedCarriage = loadPersistedCarriageId()
const persistedRadioChannel = loadPersistedRadioChannel()
// Migrate any legacy persisted `'cabin'` cutaway mode cleanly to `'window'` on boot
loadPersistedCameraMode()

export const INITIAL_TRAIN_STATE = {
  ready: false,
  bootError: null as string | null,
  loadingStatus: 'Initializing WebGPU renderer…',
  loadingStage: 'GRAPHICS ENGINE',
  loadingProgress: 4,
  backendLabel: 'WebGPU',
  debugMode: false,
  cameraMode: 'window' as CameraMode,
  activeCarriage: persistedCarriage,
  activeSeatIndex: 0,
  activeSeatLabel: 'Platform Window Seat',
  seatCount: 2,
  timeOfDay: 16.48,
  localTimeLabel: '',
  localZoneLabel: 'UTC+1',
  ianaTimeZone: 'Europe/Zurich',
  timezoneOffsetHours: 1,
  daylightFactor: 0.72,
  weather: 'snow' as WeatherPreset,
  temperatureC: -3,
  wetness: 0.16,
  snowCover: 0.85,
  renderQuality: 'high' as RenderQualityTier,
  targetCruiseKmh: 192,
  speedKmh: 0,
  distanceM: 0,
  totalJourneyKm: 0,
  stationPhase: 'dwelling' as StationPhase,
  stationHold: false,
  dwellRemainingSec: 16,
  currentBiomeId: 'nordic-alpine' as BiomeId,
  currentBiomeName: 'Swiss Alps & Jura Corridor',
  currentRegionSubtitle: 'TGV Lyria · Alpine Spruce Valleys',
  currentLegIndex: 0,
  currentStationStyle: 'swiss-gleishalle' as StationStyle,
  latitudeDeg: 47.38,
  longitudeDeg: 8.54,
  activeLandformLabel: 'Alpine Mountain · Woodland',
  settlementZone: 'station-core' as SettlementZone,
  nextStationName: 'Zürich HB',
  nextStationDistanceM: 0,
  nextStationEtaSec: 0,
  currentStationName: 'Zürich HB' as string | null,
  inTunnel: false,
  cabinLampsOn: true,
  stoveLit: true,
  curtainsClosed: false,
  berthCurtainsClosed: false,
  compartmentDoorOpen: false,
  cabinTheme: persistedCabin.theme,
  enabledProps: persistedCabin.enabledProps,
  audioMuted: true,
  audioUnlocked: false,
  railsVolume: 0.76,
  radioVolume: 0.56,
  radioChannel: persistedRadioChannel,
  focusJourney: INITIAL_FOCUS_JOURNEY,
  visitedStationIds: ['zurich-hb'] as string[],
  activeDrawer: 'none' as ActiveDrawer,
  toastMessage: null as string | null,
  biomeIlluminatedUntil: 0,
  hoveredInteractable: null as HoveredInteractableState | null,
  carriageTransitionActive: false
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
      loadingStage: stage ?? s.loadingStage
    })),
  setDebugMode: (debugMode) =>
    set((s) => ({
      debugMode,
      activeDrawer: !debugMode && s.activeDrawer === 'time' ? 'none' : s.activeDrawer
    })),
  toggleDebugMode: () =>
    set((s) => {
      const next = !s.debugMode
      return {
        debugMode: next,
        activeDrawer: !next && s.activeDrawer === 'time' ? 'none' : s.activeDrawer
      }
    }),
  setCameraMode: (cameraMode) => {
    const resolved = resolveCameraMode(cameraMode)
    savePersistedCameraMode(resolved)
    set({ cameraMode: resolved })
  },
  setActiveCarriage: (activeCarriage) => {
    const resolved = resolveCarriageId(activeCarriage)
    savePersistedCarriageId(resolved)
    set({ activeCarriage: resolved, activeSeatIndex: 0, toastMessage: null })
  },
  setActiveSeat: (activeSeatIndex, activeSeatLabel, seatCount) =>
    set({ activeSeatIndex, activeSeatLabel, seatCount }),
  setRenderQuality: (renderQuality) => set({ renderQuality }),
  setTargetCruiseKmh: (kmh) =>
    set({ targetCruiseKmh: Math.max(60, Math.min(200, Math.round(kmh))) }),
  updateTelemetry: (patch) => set((s) => ({ ...s, ...patch })),
  setCabinLampsOn: (cabinLampsOn) => set({ cabinLampsOn }),
  setStoveLit: (stoveLit) => set({ stoveLit }),
  setCurtainsClosed: (curtainsClosed) => set({ curtainsClosed }),
  setBerthCurtainsClosed: (berthCurtainsClosed) => set({ berthCurtainsClosed }),
  setCompartmentDoorOpen: (compartmentDoorOpen) => set({ compartmentDoorOpen }),
  setCabinTheme: (cabinTheme) =>
    set((s) => {
      savePersistedCabinPrefs({ theme: cabinTheme, enabledProps: s.enabledProps })
      return { cabinTheme }
    }),
  toggleCabinProp: (prop) =>
    set((s) => {
      const exists = s.enabledProps.includes(prop)
      const next = exists
        ? s.enabledProps.filter((p) => p !== prop)
        : [...s.enabledProps, prop]
      savePersistedCabinPrefs({ theme: s.cabinTheme, enabledProps: next })
      return { enabledProps: next }
    }),
  setEnabledProps: (enabledProps) =>
    set((s) => {
      savePersistedCabinPrefs({ theme: s.cabinTheme, enabledProps })
      return { enabledProps }
    }),
  setAudioMuted: (audioMuted) => set({ audioMuted }),
  setAudioUnlocked: (audioUnlocked) => set({ audioUnlocked }),
  setRailsVolume: (vol) => set({ railsVolume: Math.max(0, Math.min(1, vol)) }),
  setRadioVolume: (vol) => set({ radioVolume: Math.max(0, Math.min(1, vol)) }),
  setRadioChannel: (radioChannel) => {
    const resolved = resolveRadioChannelId(radioChannel)
    savePersistedRadioChannel(resolved)
    set({ radioChannel: resolved })
  },
  startFocus: (minutes) =>
    set((s) => ({ focusJourney: startFocusJourney(s.focusJourney, minutes) })),
  stopFocus: () => set((s) => ({ focusJourney: stopFocusJourney(s.focusJourney) })),
  setFocusJourney: (focusJourney) => set({ focusJourney }),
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
  registerActions: (actions) => set((s) => ({ actions: { ...s.actions, ...actions } }))
}))
