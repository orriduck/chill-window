import { create } from 'zustand'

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
export type ActiveDrawer = 'none' | 'time' | 'menu'

export interface TrainActions {
  setCameraMode?: (mode: CameraMode) => void
  setActiveCarriage?: (carriage: CarriageId) => void
  approachNextStation?: () => void
  toggleStationHold?: () => void
  departNow?: () => void
  jumpToBiome?: (biomeId: BiomeId) => void
  resetCamera?: () => void
  toggleAudio?: () => void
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

  // Interactive Living Cabin
  cabinLampsOn: boolean
  stoveLit: boolean
  curtainsClosed: boolean

  // Audio (strictly muted on boot)
  audioMuted: boolean
  audioUnlocked: boolean
  masterVolume: number

  // UI Drawers (all strictly closed on boot)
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
  setAudioMuted: (muted: boolean) => void
  setAudioUnlocked: (unlocked: boolean) => void
  setMasterVolume: (vol: number) => void
  setActiveDrawer: (drawer: ActiveDrawer) => void
  toggleDrawer: (drawer: Exclude<ActiveDrawer, 'none'>) => void
  showToast: (msg: string | null) => void
  illuminatePlace: (durationMs?: number) => void
  registerActions: (actions: TrainActions) => void
}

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
  audioMuted: true,
  audioUnlocked: false,
  masterVolume: 0.72,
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
  setAudioMuted: (audioMuted) => set({ audioMuted }),
  setAudioUnlocked: (audioUnlocked) => set({ audioUnlocked }),
  setMasterVolume: (vol) => set({ masterVolume: Math.max(0, Math.min(1, vol)) }),
  setActiveDrawer: (activeDrawer) => set({ activeDrawer }),
  toggleDrawer: (drawer) =>
    set((s) => ({ activeDrawer: s.activeDrawer === drawer ? 'none' : drawer })),
  showToast: (toastMessage) => set({ toastMessage }),
  illuminatePlace: (durationMs = 4500) =>
    set({ biomeIlluminatedUntil: Date.now() + durationMs }),
  registerActions: (actions) => set((s) => ({ actions: { ...s.actions, ...actions } }))
}))
