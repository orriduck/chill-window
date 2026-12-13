import { create } from 'zustand'
import {
  loadPersistedCabinPrefs,
  savePersistedCabinPrefs,
  type CabinPropId,
  type CabinThemeId
} from '../train/cabinThemes'
import type { RadioChannelId } from '../audio/Soundscape'
import {
  INITIAL_FOCUS_JOURNEY,
  startFocusJourney,
  stopFocusJourney,
  type FocusJourneyState,
  type FocusPresetMinutes
} from '../systems/focusJourney'

export type CameraMode = 'window' | 'cabin' | 'exterior' | 'platform'
export type CarriageId = 'lounge' | 'cafe' | 'tail'
export type WeatherPreset = 'clear' | 'snow' | 'rain' | 'mist'
export type RenderQualityTier = 'eco' | 'high' | 'ultra'
export type StationPhase = 'cruising' | 'approaching' | 'braking' | 'dwelling' | 'departing'
export type BiomeId =
  | 'nordic-alpine'
  | 'fjord-coast'
  | 'autumn-valley'
  | 'lantern-towns'
  | 'aurora-tundra'
export type ActiveDrawer = 'none' | 'time' | 'sound' | 'route' | 'menu'

export interface TrainActions {
  setCameraMode?: (mode: CameraMode) => void
  setActiveCarriage?: (carriage: CarriageId) => void
  approachNextStation?: () => void
  toggleStationHold?: () => void
  departNow?: () => void
  jumpToBiome?: (biomeId: BiomeId) => void
  jumpToStation?: (stationIndex: number) => void
  resetCamera?: () => void
  toggleAudio?: () => void
  setRadioChannel?: (channel: RadioChannelId) => void
}

export interface TrainState {
  ready: boolean
  loadingStatus: string
  backendLabel: string

  // Camera & Carriage
  cameraMode: CameraMode
  activeCarriage: CarriageId

  // Atmosphere & Quality
  timeOfDay: number
  autoTimeCycle: boolean
  weather: WeatherPreset
  renderQuality: RenderQualityTier

  // Motion & Route
  targetCruiseKmh: number
  speedKmh: number
  distanceM: number
  stationPhase: StationPhase
  stationHold: boolean
  dwellRemainingSec: number
  currentBiomeId: BiomeId
  currentBiomeName: string
  currentRegionSubtitle: string
  nextStationName: string
  nextStationDistanceM: number
  currentStationName: string | null
  inTunnel: boolean

  // Interactive Living Cabin & Persisted Customization
  cabinLampsOn: boolean
  stoveLit: boolean
  curtainsClosed: boolean
  cabinTheme: CabinThemeId
  enabledProps: CabinPropId[]

  // Audio & Generative Cabin Radio (strictly muted on boot)
  audioMuted: boolean
  audioUnlocked: boolean
  railsVolume: number
  radioVolume: number
  radioChannel: RadioChannelId

  // Optional Focus Journey Mode (strictly off on boot)
  focusJourney: FocusJourneyState

  // UI Drawers & Modals (all strictly closed on boot)
  activeDrawer: ActiveDrawer
  toastMessage: string | null
  biomeIlluminatedUntil: number

  actions: TrainActions

  // Mutators
  setReady: (ready: boolean, backendLabel?: string) => void
  setLoadingStatus: (status: string) => void
  setCameraMode: (mode: CameraMode) => void
  setActiveCarriage: (carriage: CarriageId) => void
  setTimeOfDay: (hour: number) => void
  setAutoTimeCycle: (enabled: boolean) => void
  setWeather: (weather: WeatherPreset) => void
  setRenderQuality: (tier: RenderQualityTier) => void
  setTargetCruiseKmh: (kmh: number) => void
  updateTelemetry: (
    patch: Partial<
      Pick<
        TrainState,
        | 'speedKmh'
        | 'distanceM'
        | 'stationPhase'
        | 'stationHold'
        | 'dwellRemainingSec'
        | 'currentBiomeId'
        | 'currentBiomeName'
        | 'currentRegionSubtitle'
        | 'nextStationName'
        | 'nextStationDistanceM'
        | 'currentStationName'
        | 'inTunnel'
      >
    >
  ) => void
  setCabinLampsOn: (on: boolean) => void
  setStoveLit: (lit: boolean) => void
  setCurtainsClosed: (closed: boolean) => void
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
  setActiveDrawer: (drawer: ActiveDrawer) => void
  toggleDrawer: (drawer: Exclude<ActiveDrawer, 'none'>) => void
  showToast: (msg: string | null) => void
  illuminatePlace: (durationMs?: number) => void
  registerActions: (actions: TrainActions) => void
}

const persistedCabin = loadPersistedCabinPrefs()

export const INITIAL_TRAIN_STATE = {
  ready: false,
  loadingStatus: 'Preparing scenic railway…',
  backendLabel: 'WebGPU',
  cameraMode: 'window' as CameraMode,
  activeCarriage: 'lounge' as CarriageId,
  timeOfDay: 16.67,
  autoTimeCycle: false,
  weather: 'snow' as WeatherPreset,
  renderQuality: 'high' as RenderQualityTier,
  targetCruiseKmh: 85,
  speedKmh: 85,
  distanceM: 0,
  stationPhase: 'cruising' as StationPhase,
  stationHold: false,
  dwellRemainingSec: 0,
  currentBiomeId: 'nordic-alpine' as BiomeId,
  currentBiomeName: 'Nordic Alpine Glacier',
  currentRegionSubtitle: 'Highland Pass',
  nextStationName: 'Nordlys Glacier',
  nextStationDistanceM: 2400,
  currentStationName: null as string | null,
  inTunnel: false,
  cabinLampsOn: true,
  stoveLit: true,
  curtainsClosed: false,
  cabinTheme: persistedCabin.theme,
  enabledProps: persistedCabin.enabledProps,
  audioMuted: true,
  audioUnlocked: false,
  railsVolume: 0.76,
  radioVolume: 0.56,
  radioChannel: 'rails-only' as RadioChannelId,
  focusJourney: INITIAL_FOCUS_JOURNEY,
  activeDrawer: 'none' as ActiveDrawer,
  toastMessage: null as string | null,
  biomeIlluminatedUntil: 0
}

export const useTrainStore = create<TrainState>((set) => ({
  ...INITIAL_TRAIN_STATE,
  actions: {},

  setReady: (ready, backendLabel) =>
    set((s) => ({ ready, backendLabel: backendLabel ?? s.backendLabel })),
  setLoadingStatus: (loadingStatus) => set({ loadingStatus }),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  setActiveCarriage: (activeCarriage) => set({ activeCarriage }),
  setTimeOfDay: (hour) => set({ timeOfDay: ((hour % 24) + 24) % 24 }),
  setAutoTimeCycle: (autoTimeCycle) => set({ autoTimeCycle }),
  setWeather: (weather) => set({ weather }),
  setRenderQuality: (renderQuality) => set({ renderQuality }),
  setTargetCruiseKmh: (kmh) =>
    set({ targetCruiseKmh: Math.max(30, Math.min(140, Math.round(kmh))) }),
  updateTelemetry: (patch) => set((s) => ({ ...s, ...patch })),
  setCabinLampsOn: (cabinLampsOn) => set({ cabinLampsOn }),
  setStoveLit: (stoveLit) => set({ stoveLit }),
  setCurtainsClosed: (curtainsClosed) => set({ curtainsClosed }),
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
  setRadioChannel: (radioChannel) => set({ radioChannel }),
  startFocus: (minutes) =>
    set((s) => ({ focusJourney: startFocusJourney(s.focusJourney, minutes) })),
  stopFocus: () => set((s) => ({ focusJourney: stopFocusJourney(s.focusJourney) })),
  setFocusJourney: (focusJourney) => set({ focusJourney }),
  setActiveDrawer: (activeDrawer) => set({ activeDrawer }),
  toggleDrawer: (drawer) =>
    set((s) => ({ activeDrawer: s.activeDrawer === drawer ? 'none' : drawer })),
  showToast: (toastMessage) => set({ toastMessage }),
  illuminatePlace: (durationMs = 4500) =>
    set({ biomeIlluminatedUntil: Date.now() + durationMs }),
  registerActions: (actions) => set((s) => ({ actions: { ...s.actions, ...actions } }))
}))
