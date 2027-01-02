import { stationEtaSeconds } from './travelDirection'
import { DEFAULT_PLAYER_TRAIN_ID, stationTrain, type PlayerTrainId } from '../rolling-stock/playerFleet'
import { getTrainModelSpec, trainModelKeys } from '../rolling-stock/TrainModelRegistry'
import type { BladeGrassField, NearGrassSeason } from '../world/BladeGrassField'
import * as THREE from 'three/webgpu'
import type { FleetModelId } from '../rolling-stock/TrainModelSpec'
import { resolveShortcutAction } from '../ui/keyboardShortcuts'
import {
  Fn,
  convertToTexture,
  dot,
  float,
  fract,
  isBackgroundDepth,
  mix,
  mrt,
  normalFlat,
  normalView,
  output,
  pass,
  perspectiveDepthToViewZ,
  reference,
  renderOutput,
  screenCoordinate,
  screenSize,
  screenUV,
  sin,
  smoothstep,
  uniform,
  vec2,
  vec3,
  vec4
} from 'three/tsl'
import type { bloom as BloomFn } from 'three/addons/tsl/display/BloomNode.js'
import type BloomNode from 'three/addons/tsl/display/BloomNode.js'
import type { fxaa as FxaaFn } from 'three/addons/tsl/display/FXAANode.js'
import type { ao as AoFn } from 'three/addons/tsl/display/GTAONode.js'
import type GTAONode from 'three/addons/tsl/display/GTAONode.js'
import type { depthAwareBlur as DepthAwareBlurFn } from 'three/addons/tsl/display/depthAwareBlur.js'
import { FrameLimiter } from './FrameLimiter'
import { setFrameMs } from './slicedWork'
import { computeOptimalDpr } from './renderQuality'
import {
  resolveAnisotropyCap,
  resolveKtx2WorkerLimit,
  resolveTerrainArraySize,
  resolveViewportSize,
  shouldRunFullBootPipelineWarmup,
  shouldUseCanvasAntialias,
  shouldUseMsaaPostProcess,
  shouldUseScreenSpaceAo
} from './mobileCompat'
import { AssetRegistry } from './Assets'
import type { ScenePipelineWarmupReport } from './bootPipelineWarmup'
import { stripAssetQuery } from './assetVersion'
import type { ClassMaskResult } from './frameClassMask'
import { loadSharedPbrLibrary, type PbrMaterialLibrary } from './pbrLibrary'
import { loadGroundPbrLibrary } from './groundPbr'
import { setSharedTslNoiseAnisotropy } from './tslNoise'
import {
  RenderFoundation,
  type RenderFoundationDiagnostics
} from '../engine/RenderFoundation'
import { useReachLights } from '../engine/reachLights'
import {
  queryRendererMaxAnisotropy,
  type AssetLayerStats
} from '../assets/AssetFoundation'
import type { Atmosphere } from '../atmosphere/Atmosphere'
import {
  GlobalClimateClock,
  type ClimateTestOverride,
  type PlanetaryClimateSnapshot
} from '../atmosphere/GlobalClimateClock'
import type { ValleyMistSystem } from '../atmosphere/ValleyMist'
import { uOutsideView } from '../world/trackBedPattern'
import { WorldSpline, getSegmentLevelCrossingS, type SplineSample } from '../world/WorldSpline'
import { bridgeUnderLine, crossingsOf, PATH_CLS, type Crossing } from '../world/crossings'
import { surveyedLines, surveyPast } from '../world/surveyedRail'
import type { bellForRoad, bellReach } from '../audio/stationSignals'
import { inPhaseBreak } from '../world/phaseBreaks'
import type { trackBed } from '../audio/railAcoustics'
import { REAL_TRACK_BLEND_END_M } from '../generated/realTrack'
import { legScapeShare, loadScapes } from '../world/legScape'
import { hasRealTrackLine, realTrackVersion } from '../world/realTrack'
import { setConsistForwardForTest, TERMINUS_BUFFER_AHEAD_M } from '../world/terminus'
import type { WorldStreamer } from '../world/WorldStreamer'
import type { ForestLodStats, GroundContactAudit } from '../world/ForestLodSystem'
import type { ConcentricTerrainStats } from '../world/ConcentricTerrainSystem'
import type { TrainConsist, ConsistMetrics } from '../train/TrainConsist'
import type { PassingTrainSystem, PassingTrainStateSnapshot } from '../train/PassingTrainSystem'
import type { TrainExteriors } from '../train/TrainExteriors'
import type { SbbPidRouteState } from '../train/SbbPidDisplay'
import { SOUTH_S, SOUTH, bostonGeo, bostonEta } from '../world/boston/BostonDeparture'
import { portlandStops } from '../world/boston/portlandStops'
import { PORTLAND, retiredBostonDistance } from '../world/boston/BostonService'
import { isStationOpen } from '../world/openStations'
import type { PortlandMotion } from '../stations/PortlandMotion'
import { INITIAL_BOOT_DWELL_SEC, StationMotion, type StationMotionEvents, type StationMotionSnapshot } from '../stations/StationMotion'
import type { StationManager } from '../stations/StationBuilder'
import type { CameraRig, CameraRigDiagnostics } from '../camera/CameraRig'
import { getRadioChannelLabel, type RadioChannelId } from '../audio/radioChannels'
import { createEngineAudioController, type EngineAudioController } from '../audio/audioEntryControl'
import { advanceMotionInBackground } from './backgroundAdvance'
import type {
  PassingWhooshKind,
  Soundscape,
  SoundscapeTopologyDiagnostics,
  TrainAudioMotion
} from '../audio/Soundscape'
import type {
  CabinInteraction,
  CabinHitResult,
  InteractiveCabinKind
} from '../train/CabinInteraction'
import { seatLabel, seatMenuIndices } from '../train-interior/loungeSeats'
import { CABIN_PROP_CATALOG } from '../train/cabinThemes'
import type { CabinPropId } from '../train/cabinThemes'
import { getBiomeShowcaseS, getStationDescriptor, sampleBiomeAt } from '../world/BiomeRegistry'
import { updateSeasonUniforms } from '../world/SeasonUniforms'
import { LoadingGate, type LoadingWork } from './loadingGate'
import { breathe } from './slicedWork'
import { ensureStationPacksAt, hasStationKit, setStationKitCurtainActive, stationKitPanorama, stationKitsInRange, stationPacksIfReady } from '../world/stations/stationKits'
import type { StationPackDiagnostics } from '../world/stations/StationPackLoader'
import {
  GLOBAL_LOOP_LENGTH_M,
  getLegAtDistance,
  getNearestStationAtDistance,
  getStationSpecByIndex,
  getStationStopS,
  sampleGlobalLocation,
  type GlobalLocationSample
} from '../world/GlobalRailNetwork'
import {
  createBorderCrossingSample,
  getBorderCrossingById,
  getBorderCrossings,
  sampleBorderCrossingAtS,
  type BorderCrossingPhase,
  type BorderCrossingStyle
} from '../world/borderCrossing'
import {
  formatActiveLandformLabel,
  sampleLandformWeights,
  sampleSettlementDensity,
  setTerrainSessionSeed
} from '../world/TerrainPatchField'
import {
  loadPersistedJourneyProgress,
  openJourney,
  resolveCameraMode,
  savePersistedJourneyProgress,
  useTrainStore,
  type ActiveDrawer,
  type BiomeId,
  type CameraMode,
  type CarriageId,
  type TrainActions,
  type WeatherPreset
} from '../store/trainStore'
import { setWorldAnchor } from './worldAnchor'
import {
  detectPrefersReducedMotion,
  getViewpointProfile,
  isCrossModeTransition,
  resolveCameraModeForProfile,
  resolveEffectiveFadeTimings,
  resolveViewpointProfileId,
  type ViewpointFadeTimings,
  type ViewpointLodHints,
  type ViewpointProfile,
  type ViewpointProfileId,
  type ViewpointVisibilityFlags
} from './viewpointProfiles'
import type { createDebugCamera } from '../debug/debugCamera'
import { LOCAL_DEBUG_SESSION } from '../debug/localDebugSession'
import type { createDebugControls, DebugDisplays } from '../debug/debugControls'
import { withoutCabin } from '../debug/cabinVisibility'

export interface VisualDiagnostics {
  backend: 'WebGPU' | 'WebGL 2'
  dpr: number
  viewport: [number, number]
  msaaSamples: number
  fxaaActive: boolean
  bloomActive: boolean
  gtaoActive: boolean
  envBakeDurationMs: number
  iblState: { primary: string; secondary: string; blend: number; dominant: string }
  csmDiagnostics: ReturnType<Atmosphere['getCsmDiagnostics']>
  cameraMode: CameraMode
  activeCarriage: CarriageId
  trainS: number
  speedKmh: number
  stationPhase: string
  biomeId: BiomeId
  biomeName: string
  nextStationName: string
  nextStationDistanceM: number
  activeChunks: number
  originShiftCount: number
  cutaway: ReturnType<TrainConsist['getCutawayDiagnostics']>
  audioMuted: boolean
  radioChannel: RadioChannelId | null
  enabledProps: CabinPropId[]
  timeOfDay: number
  weather: WeatherPreset
  latDeg: number
  lonDeg: number
  temperatureC: number
  wetness: number
  snowCover: number
  activeLandformLabel: string
  cabinLampsOn: boolean
  stoveLit: boolean
  curtainsClosed: boolean
  berthCurtainsClosed: boolean
  compartmentDoorOpen: boolean
  interiorInteractables: ReturnType<TrainConsist['getInteriorInteractableState']>
  loadedModelsCount: number
  blenderAssetsActive: boolean
  drawCalls: number
  triangles: number
  geometries: number
  textures: number
  shadowCasterCount: number
  forestInstances: ForestLodStats
  groundContactAudit: GroundContactAudit
  concentricTerrain: ConcentricTerrainStats
  consistMetrics: ConsistMetrics
  groundCoverInstances: number
  totalModelBudgetMb: number
  webglFallback: boolean
  renderFoundation: RenderFoundationDiagnostics
  assetFoundation: AssetLayerStats
  region: ReturnType<WorldStreamer['getRegionDiagnostics']>
}

export interface FrameTimingSample {
  timestampMs: number
  frameDeltaMs: number
  cpuTotalMs: number
  motionMs: number
  atmosphereMs: number
  trainMs: number
  cameraMs: number
  worldStreamMs: number
  concentricTerrainMs: number
  forestLodMs: number
  groundCoverMs: number
  chunkRebuildMs: number
  stationMs: number
  valleyMistMs: number
  reactStoreMs: number
  renderSubmitMs: number
  trainS: number
  cameraMode: CameraMode
  geometries: number
  textures: number
  triangles: number
  drawCalls: number
}

export interface PipelineTraceEntry {
  t: number
  ms: number
  async: boolean
  object: string
  material: string
  shadow: boolean
  key: string
  trainS: number
}

export interface PerfPhaseStats {
  avg: number
  p50: number
  p95: number
  max: number
}

export interface PerfProfileReport {
  frameCount: number
  elapsedSec: number
  realFps: number
  phases: Record<string, PerfPhaseStats>
  worstSpikes: FrameTimingSample[]
  memStart: { geometries: number; textures: number }
  memEnd: { geometries: number; textures: number }
}

/** Upper bound on the loading screen waiting for the start station; past it the ride opens anyway. */
const JUMP_MIN_CURTAIN_MS = 900
/** Without a picture the ride steps this often. After a longer gap it only catches up, without sounds. */
const BACKGROUND_TICK_MS = 200
const TEST_STEP_S = 1 / 45
const GPU_SAMPLE_FRAMES = 12
const BACKGROUND_LIVE_GAP_SEC = 2
/** Loading-bar share of the start station kit: the heaviest boot step, so it gets the widest band. */
const BOOT_STATION_PROGRESS_FROM = 70
const BOOT_STATION_PROGRESS_TO = 96

const PERF_PHASE_KEYS = [
  'frameDeltaMs',
  'cpuTotalMs',
  'motionMs',
  'atmosphereMs',
  'trainMs',
  'cameraMs',
  'worldStreamMs',
  'concentricTerrainMs',
  'forestLodMs',
  'groundCoverMs',
  'chunkRebuildMs',
  'stationMs',
  'valleyMistMs',
  'reactStoreMs',
  'renderSubmitMs',
  'triangles',
  'drawCalls'
] as const

/**
 * Pure rolling-window profiler aggregation (`computePerfProfileReport`):
 * Computes `elapsedSec` and `realFps` strictly across `[samples[0].timestampMs .. samples[n-1].timestampMs]`
 * so FPS remains exact even after 10+ hours of continuous riding past the 600-sample ring cap!
 */
export function computePerfProfileReport(
  samples: readonly FrameTimingSample[],
  memStart: { geometries: number; textures: number },
  memEnd: { geometries: number; textures: number }
): PerfProfileReport {
  const n = samples.length
  const elapsedSec =
    n > 1
      ? Math.max(0.001, (samples[n - 1].timestampMs - samples[0].timestampMs) / 1000)
      : 0
  const phases: Record<string, PerfPhaseStats> = {}
  const round2 = (v: number) => Math.round(v * 100) / 100
  for (const k of PERF_PHASE_KEYS) {
    if (n === 0) {
      phases[k] = { avg: 0, p50: 0, p95: 0, max: 0 }
      continue
    }
    const arr = samples.map((s) => s[k]).sort((a, b) => a - b)
    const sum = arr.reduce((a, b) => a + b, 0)
    phases[k] = {
      avg: round2(sum / n),
      p50: round2(arr[Math.floor(n * 0.5)]),
      p95: round2(arr[Math.min(n - 1, Math.floor(n * 0.95))]),
      max: round2(arr[n - 1])
    }
  }
  const worstSpikes = [...samples]
    .sort((a, b) => b.frameDeltaMs - a.frameDeltaMs)
    .slice(0, 8)
    .map((s) => ({
      ...s,
      frameDeltaMs: round2(s.frameDeltaMs),
      cpuTotalMs: round2(s.cpuTotalMs),
      concentricTerrainMs: round2(s.concentricTerrainMs),
      forestLodMs: round2(s.forestLodMs),
      groundCoverMs: round2(s.groundCoverMs),
      chunkRebuildMs: round2(s.chunkRebuildMs),
      renderSubmitMs: round2(s.renderSubmitMs),
      trainMs: round2(s.trainMs),
      stationMs: round2(s.stationMs)
    }))
  return {
    frameCount: n,
    elapsedSec: round2(elapsedSec),
    realFps: elapsedSec > 0 ? round2((n - 1) / elapsedSec) : 0,
    phases,
    worstSpikes,
    memStart: { ...memStart },
    memEnd: { ...memEnd }
  }
}

export interface SceneTriangleEntry {
  name: string
  type: string
  count: number
  trisPerUnit: number
  totalTris: number
  castShadow: boolean
  hasUv: boolean
  materialType: string
}

export interface BorderCrossingDiagnostics {
  crossingId: string | null
  style: BorderCrossingStyle | null
  fromCountry: string | null
  toCountry: string | null
  activeCountry: string
  phase: BorderCrossingPhase
  distanceToBorderM: number | null
  speedKmh: number
  speedCapKmh: number | null
  effectiveTargetKmh: number
  tractionEffort: number
  isCoasting: boolean
  inNeutralSection: boolean
  powerFactor: number
  borderS: number | null
  totalCrossings: number
}

export interface ChillWindowEngineHandle {
  getVisualDiagnostics: () => VisualDiagnostics
  getPipelineWarmupDiagnostics: () => ScenePipelineWarmupReport | null
  getAudioDiagnostics: () => SoundscapeTopologyDiagnostics
  getPassingTrainDiagnostics: () => PassingTrainStateSnapshot
  spawnPassingTrainForTest: (leadAheadM?: number, modelId?: FleetModelId) => PassingTrainStateSnapshot
  setPassingTrainEnabledForTest: (enabled: boolean) => void
  triggerPassingWhoosh: (kind: PassingWhooshKind, intensity?: number) => boolean
  getCameraDiagnostics: () => CameraRigDiagnostics
  getViewpointProfileDiagnostics: () => {
    profileId: ViewpointProfileId
    cameraMode: CameraMode
    fadeActive: boolean
    transitionCount: number
    lastTransitionKind: 'none' | 'fade' | 'instant' | 'smooth-intra'
    fadeTimings: Readonly<ViewpointFadeTimings>
    visibility: Readonly<ViewpointVisibilityFlags>
    lod: Readonly<ViewpointLodHints>
  }
  setViewpointProfileForTest: (profileId: ViewpointProfileId, immediate?: boolean) => void
  getMotionDiagnostics: () => StationMotionSnapshot
  getBorderCrossingDiagnostics: () => BorderCrossingDiagnostics
  getPerfProfile: () => PerfProfileReport
  departNow: () => void
  findInteractiveFixtureScreenPoint: (
    kind: InteractiveCabinKind
  ) => { x: number; y: number; label: string } | null
  resetPerfProfile: () => void
  takeFrameDeltasForTest: () => number[]
  takeFrameSamplesForTest: () => FrameTimingSample[]
  takePipelineTraceForTest: () => PipelineTraceEntry[]
  setFrameCapForTest: (fps: number | null | undefined) => void
  getFrameRate: () => FrameLimiter['state']
  getSceneTriangleBreakdown: () => {
    totalVisibleTris: number
    missingUvMeshes: string[]
    topEntries: SceneTriangleEntry[]
  }
  setDebugIsolation: (flags: {
    forest?: boolean
    terrain?: boolean
    groundCover?: boolean
    train?: boolean
    stations?: boolean
    valleyMist?: boolean
    water?: boolean
    shadows?: boolean
    postProcess?: boolean
    skipRender?: boolean
  }) => void
  auditGroundContact: () => GroundContactAudit
  setCameraMode: (mode: CameraMode, immediate?: boolean) => void
  setCarriage: (carriage: CarriageId, immediate?: boolean) => void
  setSeatIndex: (seatIndex: number, immediate?: boolean) => void
  setTimeOfDay: (hour: number) => void
  setDebugTimeOverride: (localHours: number | null) => void
  setWeather: (weather: WeatherPreset) => void
  setRouteDistanceForTest: (targetS: number) => void
  setClimateForTest: (patch: ClimateTestOverride | null, ease?: boolean) => void
  setTerrainSeedForTest: (seed: number) => void
  /** Verification captures: car 1 leads everywhere (no terminus reversal). */
  setConsistForwardForTest: (on: boolean) => void
  setElapsedForTest: (seconds: number | null) => void
  /** Stability captures: hold the train in place and/or stop animation time. */
  setFreezeForTest: (freeze: { motion?: boolean; time?: boolean }) => void
  setCabinState: (patch: {
    lamps?: boolean
    stove?: boolean
    curtains?: boolean
    berthCurtains?: boolean
    compartmentDoorOpen?: boolean
  }) => void
  setWindowLookForTest: (yawDeg: number, pitchDeg?: number) => void
  /** Far exterior view orbit around the train (degrees, 0 = behind, positive = counter-clockwise from above). */
  setFarOrbitForTest: (yawDeg: number, immediate?: boolean) => void
  getWindowFreelookForTest: () => {
    yawDeg: number
    pitchDeg: number
    isPannedAway: boolean
  }
  auditInteriorViewpoint: (maxDistM?: number) => {
    carriage: CarriageId
    seatIndex: number
    seatCount: number
    seatLabel: string
    yawDeg: number
    centerHitDistM: number | null
    centerHitName: string | null
    minOpaqueHitDistM: number | null
    nearOpaqueHits: { ndc: [number, number]; distM: number; name: string; kind: string | null }[]
    occluded: boolean
    duplicatePropIds: string[]
    teaServiceCount: number
    journalCount: number
    glbSocketPropsCount: number
    totalMountedProps: number
  }
  findSeatTriggerScreenPoint: (seatIndex: number) => { x: number; y: number; label: string } | null
  auditCameraLens: (minClearM?: number) => {
    cameraMode: CameraMode
    nearestHitM: number | null
    nearestHitName: string | null
    blocked: boolean
    clearanceM: number
  }
  setEnabledProps: (props: CabinPropId[]) => void
  setActiveDrawer: (drawer: ActiveDrawer) => void
  jumpToStationApproach: (stationIndex?: number) => void
  jumpToStationDwell: (stationIndex?: number) => void
  jumpToBiome: (biomeId: BiomeId, viaduct?: boolean) => void
  jumpToS: (targetS: number) => void
  jumpToBorderCrossingForTest: (id: string, offsetM?: number) => BorderCrossingDiagnostics | null
  focusLocomotiveCloseup: () => void
  focusCarriageExteriorCloseup: (carriage: CarriageId, side?: 1 | -1) => void
  setExteriorZoomForTest: (options: {
    distanceM: number
    elevationDeg?: number
    azimuthDeg?: number
    side?: 1 | -1
    fov?: number
    targetAlongTrainM?: number
    /** Orbit target height above the track (default 2.6 m, the body centre). */
    targetHeightM?: number
    /** Ground-level camera instead of the orbit: offset left of the track, eye height above the terrain, heading relative to travel (clockwise). */
    ground?: { leftM: number; eyeM: number; headingRelDeg: number; pitchDeg?: number }
    skipRender?: boolean
  }) => {
    cameraDistanceM: number
    cameraNear: number
    cameraFar: number
    eye: [number, number, number]
    target: [number, number, number]
  }
  captureFrame: () => string | null
  getNearGrassStatsForTest: () => Record<string, unknown> | null
  renderShadowProbeView: (pose: number[] | null) => { pose: number[]; originShifts: number; origin: number[] }
  getOriginOffsetForTest: () => number[]
  getCameraPoseForTest: () => number[]
  getShadowMapRenderCount: () => number
  setBackgroundPausedForTest?: (paused: boolean) => void
  setStreamingStatusForTest?: (status: { active: boolean; label: string } | null) => void
  getStationSurroundingsDiagnostics: () => ReturnType<WorldStreamer['getStationSurroundingsDiagnostics']>
  /** True while houses, streets or land round the train still load or build: no picture yet. */
  isSceneryPendingForTest: () => boolean
  /** Station pack rings: per pack its state, network fetches, Cache Storage hits and how far ahead it was requested and held. */
  getStationPackDiagnostics: () => StationPackDiagnostics | null
  /** PNG data URL of the loaded kit's closed city ring (albedo), or null. */
  getCityPanoramaForTest: () => Promise<string | null>
  getStationLayoutForTest: (id: string) => ReturnType<WorldStreamer['getStationLayout']>
  /** Whether this station has a surroundings kit in this page (built in or enabled by `?kits=`), loaded or not. */
  hasStationKitForTest: (id: string) => boolean
  setStationRingsForTest: (flags: Parameters<WorldStreamer['setStationRings']>[0]) => void
  /** Render only the sky (`sky`), the sky plus one landscape layer or the trains, or everything (`null`). `blank` hides everything; `stationRoads` and `stationZebras` show only the kit's street surfaces or zebras, without sky or clouds. */
  setLandscapeIsolationForTest: (mode: 'sky' | 'blank' | 'horizon' | 'noHorizon' | 'stationKits' | 'stationRoads' | 'stationZebras' | 'train' | null) => boolean
  /** Screen NDC [x, y, ...] of kit-local [along, left, ...] points on the street surface of the loaded kit, for the current camera. */
  projectStationPointsForTest: (id: string, flat: number[]) => number[] | null
  /** Instance count per street prop kind of the loaded kit. */
  getStationStreetPropsForTest: () => Record<string, number>
  /** Read-only list of placed game trees (`ForestLodSystem`) in `[along, left, radiusM, speciesId]` around `(s0, left0)`. */
  getTreesForTest: (s0: number, way: number, left0?: number, reachM?: number) => [number, number, number, string][]
  /** Every surface that the world draws in a square, from above, without the player's train and the trees. */
  getSurfacesForTest: (grid: import('./surfacesForTest').SurfaceGrid) => Promise<import('./surfacesForTest').SurfaceHits>
  /** Visible world meshes per landscape layer: triangles, instancing and which texture maps their materials sample. */
  getLandscapeMaterialAuditForTest: () => MaterialAuditRow[]
  /** The same audit for the trains: the carriage the player sits in, the rest of the consist, the passing train. */
  getTrainMaterialAuditForTest: () => MaterialAuditRow[]
  /** Names of the visible train meshes; a change with camera distance means a LOD swap. */
  getTrainPartsForTest: () => { player: string[]; passing: string[] }
  /** Object-ID render of the current pose for the scorer's frame-share number (`src/core/frameClasses.ts`). */
  captureClassMaskForTest: (only?: string) => Promise<ClassMaskResult>
}

export interface MaterialAuditRow {
  layer: string
  material: string
  meshes: number
  triangles: number
  instances: number
  trisPerInstance: number
  maps: string[]
  transparent: boolean
  roughness: number | null
  metalness: number | null
  receiveShadowTriangles: number
}

/** Visible meshes per layer: triangles, instancing, which texture maps their materials sample, and shadow flags. */
function auditMaterialsForTest(layers: { layer: string; root: THREE.Object3D }[], byMesh = false): MaterialAuditRow[] {
  const mapKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap', 'emissiveMap', 'alphaMap'] as const
  const nodeKeys = ['colorNode', 'normalNode', 'roughnessNode', 'metalnessNode', 'emissiveNode', 'opacityNode', 'aoNode'] as const
  const samplesTexture = (node: unknown): boolean => {
    const seen = new Set<unknown>()
    const stack = [node]
    while (stack.length && seen.size < 4000) {
      const n = stack.pop()
      if (!n || typeof n !== 'object' || seen.has(n)) continue
      seen.add(n)
      if ((n as { isTextureNode?: boolean }).isTextureNode) return true
      for (const v of Object.values(n)) if (v && typeof v === 'object' && !(v as { isTexture?: boolean }).isTexture) stack.push(v)
    }
    return false
  }
  const rows = new Map<string, MaterialAuditRow>()
  for (const { layer, root } of layers) {
    if (!root.visible) continue
    root.traverseVisible((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.geometry) return
      const g = obj.geometry
      const per = Math.floor((g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3)
      const count = obj instanceof THREE.InstancedMesh ? obj.count : 1
      if (!per || !count) return
      const mat = (Array.isArray(obj.material) ? obj.material[0] : obj.material) as THREE.Material & Record<string, unknown>
      const name = (byMesh ? [mat?.name, obj.name].filter(Boolean).join(' / ') : mat?.name) || mat?.type || 'unknown'
      const instanced = obj instanceof THREE.InstancedMesh
      const key = instanced ? `${layer}|${name}|${per}` : `${layer}|${name}`
      let row = rows.get(key)
      if (!row) {
        const maps: string[] = mapKeys.filter((k) => Boolean(mat?.[k]))
        for (const k of nodeKeys) if (mat?.[k] && samplesTexture(mat[k])) maps.push(k)
        const num = (v: unknown) => (typeof v === 'number' ? Math.round(v * 100) / 100 : null)
        row = { layer, material: name, meshes: 0, triangles: 0, instances: 0, trisPerInstance: instanced ? per : 0, maps, transparent: Boolean(mat?.transparent), roughness: num(mat?.roughness), metalness: num(mat?.metalness), receiveShadowTriangles: 0 }
        rows.set(key, row)
      }
      row.meshes++
      row.instances += count
      row.triangles += per * count
      if (obj.receiveShadow) row.receiveShadowTriangles += per * count
      if (!instanced) row.trisPerInstance = Math.max(row.trisPerInstance, per)
    })
  }
  return [...rows.values()].sort((a, b) => b.triangles - a.triangles)
}

declare global {
  interface Window {
    __CHILL_WINDOW_ENGINE__?: ChillWindowEngineHandle
  }
}

export class Engine {
  private readonly canvas: HTMLCanvasElement
  private readonly renderFoundation = new RenderFoundation()
  private renderer!: THREE.WebGPURenderer
  private scene!: THREE.Scene
  private atmosphere!: Atmosphere
  private climateClock = new GlobalClimateClock()
  private lastClimate!: PlanetaryClimateSnapshot
  private valleyMist!: ValleyMistSystem
  private spline!: WorldSpline
  private worldStreamer!: WorldStreamer
  private bladeGrass: BladeGrassField | null = null
  private bladeGrassError: string | null = null
  private readonly nearGrassSeason: NearGrassSeason = { snowCover: 0, dry: 0, dormant: 0, steppe: 0, marsh: 0, season: null }
  private assets!: AssetRegistry
  private pbrLibrary: PbrMaterialLibrary | null = null
  private consist!: TrainConsist
  private trainExteriors!: TrainExteriors
  private passingTrain!: PassingTrainSystem
  private stationMotion!: StationMotion
  private stationManager!: StationManager
  private cameraRig!: CameraRig
  private cabinInteraction: CabinInteraction | null = null
  private soundscape!: Soundscape
  private audioControl!: EngineAudioController
  private readonly audioMotionScratch: TrainAudioMotion = {
    speedRatio: 0,
    acceleration: 0,
    weather: 'clear',
    cameraMode: 'window',
    tunnelFactor: 0,
    tunnelStyle: null,
    stoveLit: true,
    stationPhase: 'dwelling',
    speedKmh: 0,
    doorOpenProgress: 1,
    tractionEffort: 0,
    isCoasting: false,
    dragDecelMps2: 0,
    gradePct: 0,
    viaductFactor: 0,
    snowShedFactor: 0,
    distanceToNextStationM: 0,
    neutralSection: false
  }
  private readonly borderDiagScratch = createBorderCrossingSample()
  private lastAudioS: number | null = null
  private wasRolling: boolean | null = null
  private audioCrossings: readonly Crossing[] | null = null
  private levelMetres: number[] = []
  private readonly pidRouteScratch: SbbPidRouteState = {
    currentStationIndex: 0,
    nextStationIndex: 1,
    nextStationDistanceM: 0,
    speedMs: 0,
    localSolarTime: 16.48,
    phase: 'dwelling'
  }

  private renderPipeline: THREE.RenderPipeline | null = null
  private bloomFn: typeof BloomFn | null = null
  private fxaaFn: typeof FxaaFn | null = null
  private aoFn: typeof AoFn | null = null
  private depthAwareBlurFn: typeof DepthAwareBlurFn | null = null
  private compileChain: Promise<void> = Promise.resolve()
  private bloomNode: BloomNode | null = null
  private gtaoNode: GTAONode | null = null
  private aoBlurRttNode: { dispose?: () => void } | null = null
  private aoBlurVRttNode: { dispose?: () => void } | null = null
  private readonly uPostGolden = uniform(0.0)
  private readonly uPostNight = uniform(0.0)
  private pipelineMsaaSamples = 0
  private pipelineFxaaActive = false
  private pipelineGtaoActive = false
  private debugDisablePostProcess = false
  private debugSkipRender = false
  private shadowMapRenderCount = -1
  private backendLabel: 'WebGPU' | 'WebGL 2' = 'WebGPU'

  private readonly abortController = new AbortController()
  private unsubStore: (() => void) | null = null
  private rafId = 0
  private lastFrameMs = 0
  private readonly frameLimiter = new FrameLimiter()
  private elapsed = 0
  private fixedStepElapsedForTest = false
  private freezeMotionForTest = false
  private freezeTimeForTest = false
  private passingTrainOffForTest = false
  private initialStartS = 0
  private telemetryTimer = 0
  private persistTimer = 0
  private lastLegIndex = 0
  private disposed = false
  private backgroundPaused = false
  private backgroundPausedAtMs = 0
  private backgroundStartS = 0
  private backgroundTimerId: number | null = null
  private audioSuspendedForBackground = false
  private streamingOverrideForTest: { active: boolean; label: string } | null | undefined = undefined
  private carriageSwapTimer: number | null = null
  private carriageFadeTimer: number | null = null
  private suppressNextCarriageVeil = false
  private suppressNextCameraModeSub = false
  private activeViewpointProfileId: ViewpointProfileId = 'window'
  private viewpointFadeOutTimer: number | null = null
  private viewpointFadeInTimer: number | null = null
  private viewpointTransitionCount = 0
  private lastViewpointTransitionKind: 'none' | 'fade' | 'instant' | 'smooth-intra' = 'none'
  private readonly isolationSaved = new Map<THREE.Object3D, boolean>()
  private cachedPropsRef: readonly CabinPropId[] | null = null
  private cachedPropsSet = new Set<CabinPropId>()

  private getEnabledPropsSet(props: readonly CabinPropId[]): ReadonlySet<CabinPropId> {
    if (this.cachedPropsRef !== props) {
      this.cachedPropsRef = props
      this.cachedPropsSet = new Set(props)
    }
    return this.cachedPropsSet
  }

  // Low-overhead rolling performance profiler (up to 600 frames)
  private perfSamples: FrameTimingSample[] = []
  private pipelineTrace: PipelineTraceEntry[] | null = null
  private perfMemStart = { geometries: 0, textures: 0 }
  private bootSteadyFrames = 0
  private bootRevealed = false
  private bootGate = new LoadingGate(0, BOOT_STATION_PROGRESS_FROM, BOOT_STATION_PROGRESS_TO)
  private enteredRide = false
  private bootStartMs = 0
  private worldReady = false
  private tickTimer = 0
  private readonly hiddenTick = new MessageChannel()
  private jumpRequest = 0
  /** A station chosen while the engine still starts: it replaces the saved ride as soon as the world exists. */
  private bootPick: { request: number; index: number; heading: 1 | -1 } | null = null
  private jumpSettle: {
    request: number; name: string; startMs: number; from: number; steady: number; jumped: boolean; ready: boolean; failed: boolean
    origin: StationMotion; initialStartS: number; returning: boolean; gate: LoadingGate
  } | null = null
  private compilesPending = 0
  private scenePassNode: THREE.PassNode | null = null
  private warmup: typeof import('./bootPipelineWarmup') | null = null
  private compileDone = 0
  private compileTotal = 0
  private curtainBeat = 0
  private curtainDetailMs = 0
  private pipelineWarmup: ScenePipelineWarmupReport | null = null
  private lastRealTrackVersion = 0
  private appliedNearRealTracks = ''

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
  }

  private applyDisplayResolution(): void {
    if (!this.renderer) return
    const { width: w, height: h } = resolveViewportSize()
    const quality = useTrainStore.getState().renderQuality
    const isWebGLFallback = this.backendLabel === 'WebGL 2'
    this.renderer.setPixelRatio(
      computeOptimalDpr(w, window.devicePixelRatio || 1, quality, isWebGLFallback)
    )
    this.renderer.setSize(w, h, false)
    this.cameraRig?.resize(w, h)
  }

  private portlandMotionClass: typeof PortlandMotion | null = null
  private portlandLeg: 'west' | 'north' | null = null
  private railAudioHelpers: {
    bellForRoad: typeof bellForRoad
    bellReach: typeof bellReach
    trackBed: typeof trackBed
  } | null = null

  /** The real place of the train. The Portland line is not at the same distance on the world loop. */
  private locationAt(s: number): GlobalLocationSample {
    const loc = sampleGlobalLocation(s), route = this.spline.portland
    if (!route) return loc
    const { lat, lon, elevationM, normals } = route.place(this.surveyAt(s))
    return { ...loc, lat, lon, elevationM, corridorClimate: { ...loc.corridorClimate, ...normals } }
  }

  private readRailAudioLocation(loc: GlobalLocationSample, motion: TrainAudioMotion): void {
    const audio = this.railAudioHelpers
    if (!audio) return
    const { heading, s, speedMs } = this.stationMotion
    const reach = audio.bellReach(this.consist.frontAheadM(s, heading), speedMs)
    const crossing = loc.prevStation.levelCrossingLocalS
    motion.levelCrossing = crossing !== null && audio.bellForRoad((crossing - loc.localS) * heading, reach)
    motion.trackBed = audio.trackBed(loc.activeCountry, loc.nextStation.trunkName)
    if (this.spline.portland) {
      motion.levelCrossing = this.spline.portland.levelCrossingWithin(s, reach * heading)
      return
    }
    const american = loc.activeCountry === 'USA' || loc.activeCountry === 'Canada'
    if (!american && loc.prevStation.id !== 'sargans') return
    for (const l of surveyedLines()) {
      if (l.line.from !== loc.prevStation.id || l.line.to !== loc.nextStation.id) continue
      const past = loc.localS - (l.reversal ? TERMINUS_BUFFER_AHEAD_M : 0)
      if (l.line.id === 'sargans-innsbruck') {
        motion.trackBed = audio.trackBed(loc.activeCountry, loc.nextStation.trunkName, surveyPast(l, past))
      } else if (l.line.crossings) {
        // Rebuild only when a line's loaded survey changes. Footpaths and
        // bridges do not ring the bell. The same window works in reverse.
        const rows = crossingsOf(l.line.crossings)
        if (rows !== this.audioCrossings) {
          this.audioCrossings = rows
          this.levelMetres = rows.filter(c => c.kind === 'level' && c.cls !== PATH_CLS).map(c => c.points[c.mid].past)
        }
        for (const m of this.levelMetres) if (audio.bellForRoad((m - past) * heading, reach)) {
          motion.levelCrossing = true
          break
        }
      }
      break
    }
  }

  private surveyAt(s: number): { x: number; z: number } {
    const p = this.spline.sampleWorldPosition(s)
    return this.spline.toSurvey(p.x, p.z)
  }

  private get portlandMotion(): PortlandMotion | null {
    return this.stationMotion.bostonDeparture && this.portlandMotionClass && this.stationMotion instanceof this.portlandMotionClass
      ? this.stationMotion
      : null
  }

  /** A ride without a save starts on the Boston line, which knows its own stops only: a test jump leaves it as boarding does. */
  private jumpToCruisingForTest(targetS: number): void {
    const store = useTrainStore.getState()
    if (this.portlandMotion && !retiredBostonDistance(targetS)) this.stationMotion = new StationMotion(targetS, store.targetCruiseKmh)
    this.stationMotion.setTrainModelId(store.playerTrain)
    this.stationMotion.jumpToCruisingS(targetS)
  }

  private buildBorderCrossingDiagnostics(): BorderCrossingDiagnostics {
    const snap = this.stationMotion.getSnapshot()
    const sample = sampleBorderCrossingAtS(snap.s, this.stationMotion.heading, this.borderDiagScratch)
    const spec = sample.crossing
    return {
      crossingId: spec?.id ?? null,
      style: spec?.style ?? null,
      fromCountry: spec?.fromCountry ?? null,
      toCountry: spec?.toCountry ?? null,
      activeCountry: sample.activeCountry,
      phase: sample.phase,
      distanceToBorderM: Number.isFinite(sample.distanceToBorderM)
        ? Math.round(sample.distanceToBorderM * 100) / 100
        : null,
      speedKmh: Math.round(snap.speedKmh * 100) / 100,
      speedCapKmh: Number.isFinite(sample.speedCapKmh)
        ? Math.round(sample.speedCapKmh * 100) / 100
        : null,
      effectiveTargetKmh: Math.round(snap.effectiveTargetKmh * 100) / 100,
      tractionEffort: Math.round(snap.tractionEffort * 1000) / 1000,
      isCoasting: snap.isCoasting,
      inNeutralSection: snap.inNeutralSection,
      powerFactor: snap.borderPowerFactor,
      borderS: spec ? spec.borderS : null,
      totalCrossings: getBorderCrossings().length
    }
  }

  private initializeJourney(bootS: number): void {
    this.spline = new WorldSpline(bootS)
    this.spline.portland = this.portlandMotion?.portlandRoute ?? null
    this.portlandLeg = this.spline.portland?.leg ?? null
    if (this.stationMotion.bostonDeparture) this.spline.bostonDeparture = true
    this.spline.heading = this.stationMotion.heading
    this.initialStartS = this.stationMotion.s
    this.spline.recenterOriginImmediate(this.stationMotion.s)
  }

  /** Resolves the saved or fresh ride before anything heavy loads, so the start screen can name it at once. */
  private resolveJourney(savedJourney: ReturnType<typeof loadPersistedJourneyProgress>, bootS: number): void {
    const store = useTrainStore.getState()
    this.stationMotion = this.portlandMotionClass && (savedJourney?.boston || this.portlandMotionClass.serves(bootS))
      ? new this.portlandMotionClass(bootS, store.targetCruiseKmh, savedJourney?.boston, savedJourney?.goesBack)
      : new StationMotion(bootS, store.targetCruiseKmh, savedJourney?.boston)
    if (this.stationMotion.bostonDeparture) {
      store.setVisitedStationIds(savedJourney?.visitedStationIds ?? ['boston-south'])
      useTrainStore.setState({ hasSavedRide: !!savedJourney })
    } else if (savedJourney && savedJourney.routeDistanceM > 25) {
      this.stationMotion.resumeAtDistance(bootS, INITIAL_BOOT_DWELL_SEC, savedJourney.goesBack ? -1 : 1)
      useTrainStore.setState({ hasSavedRide: true })
      store.setVisitedStationIds(savedJourney.visitedStationIds)
    } else {
      // Preserve the original zero-distance Zürich save convention.
      this.stationMotion.startAtStationDwell(1, INITIAL_BOOT_DWELL_SEC)
      if (savedJourney?.visitedStationIds?.length) {
        store.setVisitedStationIds(savedJourney.visitedStationIds)
      }
    }
    const snap = this.stationMotion.getSnapshot()
    const loc = sampleGlobalLocation(snap.s)
    const { corridorStation } = loc
    const departure = snap.currentStation ?? snap.nextStation
    const landform = sampleLandformWeights(snap.s, -35)
    const climate = this.climateClock.step(0, loc, landform)
    const resolvedTrain = stationTrain({ id: departure.stationId, country: departure.country })
    this.stationMotion.setTrainModelId(resolvedTrain)
    useTrainStore.setState({
      ...(this.stationMotion.bostonDeparture ? {} : { latitudeDeg: loc.lat, longitudeDeg: loc.lon, currentLegIndex: loc.currentLeg }),
      distanceM: Math.round(snap.s),
      timeOfDay: climate.localCivilTime,
      localTimeLabel: climate.localTimeLabel,
      localZoneLabel: climate.localZoneLabel,
      ianaTimeZone: climate.ianaTimeZone,
      timezoneOffsetHours: climate.timezoneOffsetHours,
      weather: climate.dominantWeather,
      temperatureC: climate.temperatureC,
      activeLandformLabel: formatActiveLandformLabel(landform),
      bootStationName: snap.nextStation.name,
      entryKnown: true,
      playerTrain: resolvedTrain,
      stationPhase: snap.phase,
      currentStationName: snap.currentStation?.name ?? null,
      nextStationName: snap.nextStation.name,
      currentCountry: loc.activeCountry,
      currentRegionId: corridorStation.region
    })
  }

  public async init(): Promise<void> {
    if (this.disposed) return
    const store = useTrainStore.getState()
    store.registerActions(this.entryActions)
    const soundscapeReady = Promise.all([
      import('../audio/Soundscape'),
      import('../audio/stationSignals'),
      import('../audio/railAcoustics')
    ]).then(([{ Soundscape: SoundscapeCtor }, signals, acoustics]) => {
      if (this.disposed) return
      this.railAudioHelpers = {
        bellForRoad: signals.bellForRoad,
        bellReach: signals.bellReach,
        trackBed: acoustics.trackBed
      }
      this.soundscape = new SoundscapeCtor()
      this.audioControl = createEngineAudioController({
        soundscape: this.soundscape,
        getStore: () => useTrainStore.getState(),
        persistJourneySnapshot: () => this.persistJourneySnapshot()
      })
    })
    const passingTrainModulePromise = import('../train/PassingTrainSystem')
    const trainExteriorsModulePromise = import('../train/TrainExteriors')
    const stationBuilderModulePromise = import('../stations/StationBuilder')
    const consistModulePromise = import('../train/TrainConsist')
    const worldStreamerModulePromise = import('../world/WorldStreamer')
    const cameraRigModulePromise = import('../camera/CameraRig')
    const postProcessModulePromise = Promise.all([
      import('three/addons/tsl/display/BloomNode.js'),
      import('three/addons/tsl/display/FXAANode.js'),
      import('three/addons/tsl/display/GTAONode.js'),
      import('three/addons/tsl/display/depthAwareBlur.js')
    ])
    const bootWarmupModulePromise = import('./bootPipelineWarmup')
    const atmosphereModulePromise = import('../atmosphere/Atmosphere')
    const valleyMistModulePromise = import('../atmosphere/ValleyMist')
    const cabinInteractionModulePromise = import('../train/CabinInteraction')
    const scapesReady = loadScapes()
    const savedJourney = openJourney(loadPersistedJourneyProgress())
    const bootS = savedJourney ? savedJourney.routeDistanceM % GLOBAL_LOOP_LENGTH_M : SOUTH_S
    if (!savedJourney || savedJourney.boston || savedJourney.restoredAtBoston) {
      const south = getStationSpecByIndex(SOUTH)
      useTrainStore.setState({
        bootStationName: (portlandStops[(savedJourney?.boston?.next ?? SOUTH) - SOUTH] ?? portlandStops[0]).name,
        currentCountry: south.country, currentRegionId: south.region, currentLegIndex: south.index,
        latitudeDeg: south.latDeg, longitudeDeg: south.lonDeg, ianaTimeZone: south.ianaTimeZone,
        currentStationName: south.name, nextStationName: south.name, distanceM: bootS,
        bostonDeparture: true
      })
    }
    // The first click must find the sound code loaded: browsers only open audio inside a click.
    const journeyReady = Promise.all([import('../stations/PortlandMotion'), soundscapeReady]).then(([m]) => {
      if (this.disposed) return
      this.portlandMotionClass = m.PortlandMotion
      this.resolveJourney(savedJourney, bootS)
    })
    store.setLoadingProgress(6, 'Initializing WebGPU renderer…', 'GRAPHICS ENGINE')

    let hasWebGPUAdapter = false
    const gpuApi = (navigator as unknown as { gpu?: { requestAdapter?: () => Promise<unknown> } })?.gpu
    if (gpuApi && typeof gpuApi.requestAdapter === 'function') {
      try {
        const adapter = await gpuApi.requestAdapter()
        hasWebGPUAdapter = Boolean(adapter)
      } catch {
        hasWebGPUAdapter = false
      }
    }
    if (this.disposed) return

    const initViewport = resolveViewportSize()
    useReachLights()
    const createRenderer = (forceWebGL: boolean) => {
      const r = new THREE.WebGPURenderer({
        canvas: this.canvas,
        antialias: shouldUseCanvasAntialias({
          hasWebGPUAdapter: !forceWebGL,
          viewportWidth: initViewport.width
        }),
        forceWebGL
      })
      r.toneMapping = THREE.AgXToneMapping
      r.toneMappingExposure = 1.02
      r.shadowMap.enabled = true
      r.info.autoReset = false
      return r
    }

    this.backendLabel = hasWebGPUAdapter ? 'WebGPU' : 'WebGL 2'
    this.renderer = createRenderer(!hasWebGPUAdapter)
    this.applyDisplayResolution()

    try {
      await this.renderer.init()
    } catch (webgpuErr) {
      if (!hasWebGPUAdapter) throw webgpuErr
      console.warn('[Chill Window] WebGPU init failed; falling back to WebGL 2:', webgpuErr)
      try {
        this.renderer.dispose()
      } catch {
        // Ignore partial-init dispose errors
      }
      if (this.disposed) return
      this.backendLabel = 'WebGL 2'
      this.renderer = createRenderer(true)
      this.applyDisplayResolution()
      await this.renderer.init()
    }
    if (this.disposed) {
      this.renderer.dispose()
      return
    }

    const isWebGPU = Boolean((this.renderer.backend as { isWebGPUBackend?: boolean })?.isWebGPUBackend)
    this.backendLabel = isWebGPU ? 'WebGPU' : 'WebGL 2'
    this.applyDisplayResolution()

    store.setLoadingProgress(
      10,
      'Loading 3D assets & KTX2 PBR library…',
      'ASSET FOUNDRY'
    )
    const anisoCap = resolveAnisotropyCap({ viewportWidth: initViewport.width, isWebGPU })
    const maxAnisotropy = queryRendererMaxAnisotropy(this.renderer, anisoCap)
    setSharedTslNoiseAnisotropy(maxAnisotropy)
    const ktx2WorkerLimit = resolveKtx2WorkerLimit({
      viewportWidth: initViewport.width,
      isWebGPU
    })
    this.assets = new AssetRegistry(undefined, {
      maxAnisotropy,
      renderer: this.renderer,
      ktx2WorkerLimit
    })
    const [, pbrLib] = await Promise.all([
      this.assets.loadAll((loaded, total) => {
        const pct = 10 + (loaded / Math.max(1, total)) * 40
        store.setLoadingProgress(
          pct,
          `Loading 3D assets (${loaded}/${total})…`,
          'ASSET FOUNDRY'
        )
      }),
      loadSharedPbrLibrary(this.assets.getTextureCache()),
      loadGroundPbrLibrary(this.renderer, this.assets.getTextureCache().getTargetAnisotropy(), {
        workerLimit: ktx2WorkerLimit
      }),
      ensureStationPacksAt(bootS)
    ])
    this.lastRealTrackVersion = realTrackVersion()
    this.appliedNearRealTracks = this.loadedNearRealTracksKey(bootS)
    this.pbrLibrary = pbrLib
    if (this.disposed) {
      this.assets.dispose()
      this.renderer.dispose()
      return
    }

    store.setLoadingProgress(
      52,
      'Building the rail network…',
      'WORLD CORRIDOR'
    )
    this.scene = new THREE.Scene()
    const [{ Atmosphere: AtmosphereCtor }, { ValleyMistSystem: ValleyMistSystemCtor }] =
      await Promise.all([atmosphereModulePromise, valleyMistModulePromise])
    if (this.disposed) return
    this.atmosphere = new AtmosphereCtor(this.scene, this.renderFoundation.uniforms)

    await Promise.all([journeyReady, scapesReady])
    if (this.disposed) return
    this.initializeJourney(bootS)

    this.valleyMist = new ValleyMistSystemCtor(this.spline)
    this.scene.add(this.valleyMist.group)

    const { WorldStreamer: WorldStreamerCtor } = await worldStreamerModulePromise
    if (this.disposed) return
    const terrainArraySize = resolveTerrainArraySize({
      viewportWidth: initViewport.width,
      isWebGPU
    })
    this.worldStreamer = new WorldStreamerCtor(
      this.spline,
      this.assets,
      this.renderFoundation.uniforms,
      { terrainArraySize }
    )
    const asyncCompile = (obj: THREE.Object3D, distinct?: boolean): Promise<void> => {
      this.compilesPending++
      return this.compileForScenePass(obj, { distinct }).finally(() => {
        this.compilesPending--
      })
    }
    this.worldStreamer.setAsyncCompiler(asyncCompile)
    this.worldStreamer.setHorizonBandAtmosphere(this.atmosphere.horizonBandNodes)
    this.scene.add(this.worldStreamer.group)
    await breathe()
    if (this.disposed) return

    store.setLoadingProgress(
      56,
      'Assembling train…',
      'ROLLING STOCK'
    )
    const { TrainConsist: TrainConsistCtor } = await consistModulePromise
    if (this.disposed) return
    const firstTrain = useTrainStore.getState().playerTrain
    const firstTrainLoaded = await this.assets.loadModels(trainModelKeys(getTrainModelSpec(firstTrain)))
    if (this.disposed) return
    this.consist = new TrainConsistCtor(this.assets, firstTrainLoaded ? firstTrain : DEFAULT_PLAYER_TRAIN_ID)
    this.unsubscribeTrain = useTrainStore.subscribe((state, prev) => {
      if (state.playerTrain !== prev.playerTrain) void this.loadPlayerTrain(state.playerTrain)
    })
    void this.loadPlayerTrain(useTrainStore.getState().playerTrain)
    this.scene.add(this.consist.group)
    await breathe()
    if (this.disposed) return

    const { StationManager: StationManagerCtor } = await stationBuilderModulePromise
    if (this.disposed) return
    const { TrainExteriors: TrainExteriorsCtor } = await trainExteriorsModulePromise
    if (this.disposed) return
    this.trainExteriors = new TrainExteriorsCtor(this.consist.palette, this.assets)
    this.stationManager = new StationManagerCtor(this.spline, this.assets, this.trainExteriors)
    this.stationManager.setAsyncCompiler(asyncCompile)
    this.worldStreamer.setHeroStationBinder((id, root) => this.stationManager.bindHeroStationGlb(id, root))
    this.worldStreamer.setExternalHeroPoolBinder(
      (entry) => this.stationManager.setExternalHeroPool(entry),
      (id) => this.stationManager.clearExternalHeroPool(id)
    )
    this.stationManager.setBranchStationReadyCheck((packId) => this.worldStreamer.isBranchStationReady(packId))
    this.worldStreamer.setYardTrainBinder((id, cars, group) => this.stationManager.bindYardTrains(id, cars, group))
    this.scene.add(this.stationManager.group)
    await breathe()
    if (this.disposed) return

    const { PassingTrainSystem: PassingTrainCtor } = await passingTrainModulePromise
    if (this.disposed) return
    this.passingTrain = new PassingTrainCtor(this.trainExteriors)
    this.passingTrain.setAsyncCompiler(asyncCompile)
    this.scene.add(this.passingTrain.group)

    const { CameraRig: CameraRigCtor } = await cameraRigModulePromise
    if (this.disposed) return
    const rigViewport = resolveViewportSize()
    this.cameraRig = new CameraRigCtor(
      this.canvas,
      rigViewport.width / Math.max(1, rigViewport.height),
      { signal: this.abortController.signal }
    )
    this.cameraRig.lensClearanceProbe = this.worldStreamer
    this.cameraRig.onDoubleClickReset = () => {
      this.cameraRig.resetCamera(
        this.consist,
        this.spline,
        this.stationMotion.s,
        this.worldStreamer.unifiedSurface
      )
    }
    this.atmosphere.setShadowCamera(this.cameraRig.camera)

    const { CabinInteraction: CabinInteractionCtor } = await cabinInteractionModulePromise
    if (this.disposed) return
    this.cabinInteraction = new CabinInteractionCtor(
      this.canvas,
      this.cameraRig.camera,
      this.consist.group,
      {
        getCameraMode: () => useTrainStore.getState().cameraMode,
        getActiveCarriageRoot: () => this.consist.getActiveCarriageRoot(useTrainStore.getState().activeCarriage),
        getActiveSeatIndex: () => useTrainStore.getState().activeSeatIndex,
        isOverlayOpen: () => useTrainStore.getState().activeDrawer !== 'none',
        resolveHoverMeta: (hit) => this.resolveCabinHoverMeta(hit),
        onHoverChange: (hover) => {
          const s = useTrainStore.getState()
          if (hover && s.activeDrawer !== 'none') {
            s.setHoveredInteractable(null)
            return
          }
          s.setHoveredInteractable(
            hover
              ? {
                  label: hover.label,
                  stateText: hover.stateText,
                  screenX: hover.screenX,
                  screenY: hover.screenY
                }
              : null
          )
        },
        onInteract: (kind, propId) => {
          const s = useTrainStore.getState()
          if (s.activeDrawer === 'view' || s.activeDrawer === 'sound' || s.activeDrawer === 'menu') {
            s.setActiveDrawer('none')
            return
          }
          this.handleCabinInteraction(kind, propId)
        },
        onSelectSeat: (seatIdx) => {
          const s = useTrainStore.getState()
          if (s.activeDrawer === 'view' || s.activeDrawer === 'sound' || s.activeDrawer === 'menu') {
            s.setActiveDrawer('none')
            return
          }
          this.selectSeat(seatIdx, false)
        },
        onEmptyClick: () => {
          const s = useTrainStore.getState()
          if (s.activeDrawer !== 'none' && s.activeDrawer !== 'route') {
            s.setActiveDrawer('none')
          }
        }
      },
      { signal: this.abortController.signal }
    )

    await breathe()
    if (this.disposed) return

    // Initial synchronous world & train placement before PMREM bake + shader warmup
    const snap = this.stationMotion.getSnapshot()
    const focusSmp = this.spline.sampleLocal(snap.s)
    const initLoc = this.locationAt(snap.s)
    const initLandform = sampleLandformWeights(snap.s, -35)
    this.lastClimate = this.climateClock.step(0, initLoc, initLandform)
    updateSeasonUniforms(this.lastClimate.season)
    this.atmosphere.uFarRelief.value = legScapeShare(focusSmp.s)
    this.atmosphere.update(
      0,
      this.lastClimate.localSolarTime,
      this.lastClimate.dominantWeather,
      focusSmp.pos,
      this.lastClimate.snowCover,
      this.lastClimate.auroraBoost,
      this.lastClimate.latDeg,
      this.lastClimate.marshHumidity,
      this.lastClimate.weatherMix,
      this.lastClimate.wetness,
      this.lastClimate.dayOfYear
    )
    this.atmosphere.initEnvironment(this.renderer)
    this.syncPostProcessAtmosphere()

    const initExtLum = this.computeExteriorLuminance(focusSmp.tunnelFactor)
    await breathe()
    if (this.disposed) return
    await this.worldStreamer.firstBuild(snap.s, () => this.disposed)
    if (this.disposed) return
    this.worldStreamer.update(snap.s, 0, {
      sunDir: this.atmosphere.sunDirection,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      sunColor: this.atmosphere.sunLightColor,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: initExtLum,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      snowLineM: this.lastClimate.snowLineM,
      trackElevationM: this.lastClimate.trackElevationM,
      seasonSnow: this.lastClimate.seasonSnow,
      temperatureC: this.lastClimate.temperatureC,
      auroraVisibility: this.atmosphere.auroraVisibility,
      cabinLampsOn: store.cabinLampsOn,
      cabinPowerFactor: snap.borderPowerFactor,
      focusPos: focusSmp.pos
    })
    await breathe()
    if (this.disposed) return
    this.stationManager.rebuildAround(snap.s)
    this.stationManager.update(
      snap.s,
      0,
      this.atmosphere.daylightFactor,
      snap.phase,
      snap.nextStation.index,
      this.lastClimate.wetness,
      this.lastClimate.snowCover,
      this.lastClimate.localSolarTime
    )
    await breathe()
    if (this.disposed) return
    this.valleyMist.rebuildAround(snap.s)
    this.valleyMist.update(snap.s, 0, this.lastClimate.dominantWeather, {
      sunDir: this.atmosphere.sunDirection,
      sunColor: this.atmosphere.sunLightColor,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      daylightFactor: this.atmosphere.daylightFactor
    })

    this.consist.update(this.spline, snap.s, {
      dt: 0,
      elapsed: 0,
      speedMs: snap.speedMs,
      accelerationMs2: 0,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: initExtLum,
      wetness: this.lastClimate.wetness,
      tunnelFactor: focusSmp.tunnelFactor,
      weather: this.lastClimate.dominantWeather,
      skyHorizon: this.atmosphere.skyHorizonColor,
      cameraMode: store.cameraMode,
      cameraWorldPos: this.cameraRig.camera.position,
      activeCarriage: store.activeCarriage,
      cabinLampsOn: store.cabinLampsOn,
      cabinPowerFactor: snap.borderPowerFactor,
      stoveLit: store.stoveLit,
      curtainsClosed: store.curtainsClosed,
      enabledProps: this.getEnabledPropsSet(store.enabledProps),
      radioPlaying: !store.audioMuted && store.radioVolume > 0.02,
      stationPhase: snap.phase,
      stationPlatformSide: (snap.currentStation ?? snap.nextStation).platformSide,
      doorsCommandOpen: snap.doorsOpen,
      pidRoute: {
        currentStationIndex: snap.currentStation?.index ?? null,
        bostonDeparture: this.stationMotion.bostonDeparture,
        nextStationIndex: snap.nextStation.index,
        nextStationDistanceM: snap.distanceToNextStationM,
        speedMs: snap.speedMs,
        localSolarTime: this.lastClimate.localSolarTime,
        phase: snap.phase
      }
    })

    this.syncSeatMetadata(store.activeCarriage, store.activeSeatIndex)
    this.activeViewpointProfileId = resolveViewpointProfileId(store.cameraMode)
    useTrainStore.getState().setActiveViewpointProfile(this.activeViewpointProfileId)
    this.cameraRig.setMode(
      store.cameraMode,
      store.activeCarriage,
      this.consist,
      this.spline,
      snap.s,
      true,
      store.activeSeatIndex,
      this.worldStreamer.unifiedSurface
    )

    // Re-sync pole anti-occlusion & Layer 1 RenderFoundation with snapped initial camera pose
    const initRf = this.syncRenderFoundation(store.cameraMode, this.getActiveViewpointProfile())
    const initPose = this.consist.getActiveCarriageWorldPose(store.activeCarriage, store.activeSeatIndex)
    this.worldStreamer.update(snap.s, 0, {
      sunDir: this.atmosphere.sunDirection,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      sunColor: this.atmosphere.sunLightColor,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: initExtLum,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      snowLineM: this.lastClimate.snowLineM,
      trackElevationM: this.lastClimate.trackElevationM,
      seasonSnow: this.lastClimate.seasonSnow,
      temperatureC: this.lastClimate.temperatureC,
      auroraVisibility: this.atmosphere.auroraVisibility,
      cabinLampsOn: store.cabinLampsOn,
      cabinPowerFactor: snap.borderPowerFactor,
      focusPos: focusSmp.pos,
      speedMs: snap.speedMs,
      cameraMode: store.cameraMode,
      cameraPos: this.cameraRig.camera.position,
      carriagePos: initPose.cabinCenter,
      shadowPolicy: initRf.shadowPolicy,
      lodState: initRf.lodState
    })

    if (this.backendLabel === 'WebGPU') await this.worldStreamer.forestLod.enableTreeJs()

    store.setLoadingProgress(60, 'Pipelines …', 'TSL PIPELINES')
    const [{ bloom: bloomFn }, { fxaa: fxaaFn }, { ao: aoFn }, { depthAwareBlur: depthAwareBlurFn }] =
      await postProcessModulePromise
    if (this.disposed) return
    this.bloomFn = bloomFn
    this.fxaaFn = fxaaFn
    this.aoFn = aoFn
    this.depthAwareBlurFn = depthAwareBlurFn
    this.setupPostProcessing()
    const warmup = await bootWarmupModulePromise
    if (this.disposed) return
    this.warmup = warmup

    // Warm up ALL 4 camera-mode pipelines (hero interiors, locomotive, tail, near & far instanced coaches,
    // stations, and opaque + cutaway-transparent material variants) ONCE at boot on WebGPU.
    // On WebGL 2 fallback (e.g. iOS 17/18 Safari), warm ONLY the currently visible scene + post-processing
    // asynchronously (no opaque-all other carriages, no 19 deferred global GLBs, no extra shadow warmup) so
    // the UI stays responsive with live progress while keeping WebKit.GPU memory low for iOS Jetsam headroom.
    const fullWarmup = shouldRunFullBootPipelineWarmup({
      isWebGPU: this.backendLabel === 'WebGPU',
      viewportWidth: resolveViewportSize().width
    })
    try {
      const savedCull = new Map<THREE.Object3D, boolean>()
      const savedCamPos = this.cameraRig.camera.position.clone()
      const savedCamQuat = this.cameraRig.camera.quaternion.clone()
      const savedCamFov = this.cameraRig.camera.fov
      let unmountProxies: (() => void) | null = null

      if (fullWarmup) {
        const disableCullSubtree = (root: THREE.Object3D) => {
          root.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              savedCull.set(obj, obj.frustumCulled)
              obj.frustumCulled = false
            }
          })
        }
        disableCullSubtree(this.consist.group)
        disableCullSubtree(this.stationManager.group)

        // Pull warmup camera to an elevated 3/4 overview so every car, coach & cutaway wall renders into the MSAA+CSM pass
        this.cameraRig.camera.position.copy(focusSmp.pos).add(new THREE.Vector3(28, 16, 22))
        this.cameraRig.camera.lookAt(focusSmp.pos)
        this.cameraRig.camera.updateMatrixWorld()

        this.consist.setWarmupVisibility('opaque-all')
        this.passingTrain.spawnNow(this.spline, snap.s, 45)
        this.stationManager.forceAllVisibleForWarmup()
        this.worldStreamer.forestLod.forceAllSpeciesVisibleForWarmup()
        this.atmosphere.setPrecipWarmupVisible(true)
        await this.worldStreamer.forestLod.prepareTreeJsForWarmup(this.renderer, this.scene, this.cameraRig.camera)
        if (this.disposed) return

        unmountProxies = warmup.mountWarmupProxies(
          this.scene,
          focusSmp.pos,
          [...this.worldStreamer.getDeferredWarmupMaterials(), ...this.stationManager.getDeferredWarmupMaterials()],
          this.assets
        )
      }

      const run = () =>
        warmup.warmScenePipelines({
          renderer: this.renderer,
          scene: this.scene,
          camera: this.cameraRig.camera,
          passNode: this.renderPipeline ? this.scenePassNode : null,
          csmShadowNode: fullWarmup
            ? (this.atmosphere.csmShadowNode as unknown as {
                _shadowNodes?: readonly {
                  shadowMap?: THREE.RenderTarget | null
                  shadow?: { camera?: THREE.Camera } | null
                  getShadowMaterial?: () => THREE.NodeMaterial
                }[]
              })
            : null,
          renderPipeline: this.renderPipeline,
          bloomNode: this.bloomNode,
          aoNode: this.gtaoNode,
          aoBlurNode: this.aoBlurRttNode,
          onStatus: (text, fraction) => store.setLoadingProgress(Math.max(useTrainStore.getState().loadingProgress, 60 + fraction * 9), text)
        })
      const job = this.compileChain.then(run, run)
      this.compileChain = job.then(() => undefined, () => undefined)
      this.pipelineWarmup = await job
      if (this.disposed) return
      if (fullWarmup) {
        this.renderFrame()
        unmountProxies?.()
        this.atmosphere.setPrecipWarmupVisible(false)
        this.passingTrain.reset()

        for (const [obj, origCull] of savedCull.entries()) {
          obj.frustumCulled = origCull
        }
        this.cameraRig.camera.position.copy(savedCamPos)
        this.cameraRig.camera.quaternion.copy(savedCamQuat)
        this.cameraRig.camera.fov = savedCamFov
        this.cameraRig.camera.updateProjectionMatrix()
        this.cameraRig.camera.updateMatrixWorld()
      }
    } catch {
      // Non-fatal fallback
    }
    if (this.disposed) return

    // Restore exact initial camera mode, visibility & frustum-culled instances before dismissing loading screen
    this.stationManager.update(
      snap.s,
      0,
      this.atmosphere.daylightFactor,
      snap.phase,
      snap.nextStation.index,
      this.lastClimate.wetness,
      this.lastClimate.snowCover
    )
    this.consist.update(this.spline, snap.s, {
      dt: 0,
      elapsed: 0,
      speedMs: snap.speedMs,
      accelerationMs2: 0,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: initExtLum,
      wetness: this.lastClimate.wetness,
      tunnelFactor: focusSmp.tunnelFactor,
      weather: this.lastClimate.dominantWeather,
      skyHorizon: this.atmosphere.skyHorizonColor,
      cameraMode: store.cameraMode,
      cameraWorldPos: this.cameraRig.camera.position,
      camera: this.cameraRig.camera,
      lodState: this.renderFoundation.getLodState(),
      activeCarriage: store.activeCarriage,
      cabinLampsOn: store.cabinLampsOn,
      cabinPowerFactor: snap.borderPowerFactor,
      stoveLit: store.stoveLit,
      curtainsClosed: store.curtainsClosed,
      enabledProps: this.getEnabledPropsSet(store.enabledProps),
      radioPlaying: !store.audioMuted && store.radioVolume > 0.02,
      stationPhase: snap.phase,
      stationPlatformSide: (snap.currentStation ?? snap.nextStation).platformSide,
      doorsCommandOpen: snap.doorsOpen,
      pidRoute: {
        currentStationIndex: snap.currentStation?.index ?? null,
        bostonDeparture: this.stationMotion.bostonDeparture,
        nextStationIndex: snap.nextStation.index,
        nextStationDistanceM: snap.distanceToNextStationM,
        speedMs: snap.speedMs,
        localSolarTime: this.lastClimate.localSolarTime,
        phase: snap.phase
      }
    })
    this.worldStreamer.update(snap.s, 0, {
      sunDir: this.atmosphere.sunDirection,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      sunColor: this.atmosphere.sunLightColor,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: initExtLum,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      snowLineM: this.lastClimate.snowLineM,
      trackElevationM: this.lastClimate.trackElevationM,
      seasonSnow: this.lastClimate.seasonSnow,
      temperatureC: this.lastClimate.temperatureC,
      auroraVisibility: this.atmosphere.auroraVisibility,
      cabinLampsOn: store.cabinLampsOn,
      cabinPowerFactor: snap.borderPowerFactor,
      focusPos: focusSmp.pos,
      speedMs: snap.speedMs,
      cameraMode: store.cameraMode,
      cameraPos: this.cameraRig.camera.position,
      camera: this.cameraRig.camera,
      carriagePos: initPose.cabinCenter
    })

    try {
      const { BladeGrassField: BladeGrassFieldCtor } = await import('../world/BladeGrassField')
      this.bladeGrass = await BladeGrassFieldCtor.create(
        {
          renderer: this.renderer,
          scene: this.scene,
          camera: this.cameraRig.camera,
          spline: this.spline,
          surface: this.worldStreamer.unifiedSurface
        },
        focusSmp.tangent
      )
      if (this.bladeGrass) this.worldStreamer.groundCover.setGrassSuppressed(true)
    } catch (err) {
      console.warn('Near blade grass unavailable; keeping the classic grass.', err)
      this.bladeGrassError = String((err as Error)?.stack ?? err)
      this.bladeGrass = null
    }
    if (this.disposed) return

    // Render one clean warmed frame, then let 3 steady RAF frames settle before dissolving the loading curtain
    await soundscapeReady
    if (this.disposed) return
    this.audioControl.prewarmIfAllowed()
    this.renderFrame()
    this.registerStoreActionsAndSubscriptions()
    this.setupResizeAndShortcuts()
    this.exposeDiagnosticsHandle()
    if (import.meta.env.DEV && LOCAL_DEBUG_SESSION) {
      void import('../debug/debugControls').then((m) => {
        if (!this.disposed) this.exposeLocalDebugControls(m.createDebugControls)
      })
    }
    if (new URLSearchParams(window.location.search).get('debugCamera') === '1')
      void import('../debug/debugCamera').then((m) => this.exposeDebugCamera(m.createDebugCamera))

    this.syncTelemetryToStore()
    store.setLoadingProgress(
      BOOT_STATION_PROGRESS_FROM,
      'Building the start station…',
      'STATION SURROUNDINGS'
    )

    this.bootSteadyFrames = 0
    this.bootRevealed = false
    this.enteredRide = false
    this.startBootGate()
    this.compileDone = this.compileTotal = 0
    this.worldStreamer.setStationKitBooting(true)
    this.syncStationKitCurtainBudget()
    this.lastFrameMs = performance.now()
    this.frameLimiter.reset()
    this.worldReady = true
    const pick = this.bootPick
    this.bootPick = null
    if (pick) this.startJump(pick.index, pick.request, pick.heading)
    this.scheduleTick()
  }

  private syncPostProcessAtmosphere(): void {
    this.renderer.toneMappingExposure = this.atmosphere.recommendedExposure
    this.uPostGolden.value = this.atmosphere.goldenFactor
    this.uPostNight.value = this.atmosphere.nightFactor
    if (this.bloomNode) {
      this.bloomNode.threshold.value = this.atmosphere.bloomThreshold
      this.bloomNode.strength.value = this.atmosphere.bloomStrength
    }
  }

  private disposePostProcessNodes(): void {
    this.gtaoNode?.dispose()
    this.gtaoNode = null
    this.aoBlurRttNode?.dispose?.()
    this.aoBlurRttNode = null
    this.aoBlurVRttNode?.dispose?.()
    this.aoBlurVRttNode = null
    this.bloomNode?.dispose?.()
    this.bloomNode = null
    this.renderPipeline = null
    this.scenePassNode = null
    this.pipelineMsaaSamples = 0
    this.pipelineFxaaActive = false
    this.pipelineGtaoActive = false
  }

  private buildRenderPipeline(msaaSamples: number, useFxaa: boolean, useGtao: boolean): boolean {
    this.disposePostProcessNodes()
    try {
      if (!this.bloomFn || !this.fxaaFn) return false
      const effectiveSamples = useGtao ? 0 : msaaSamples
      const scenePass = pass(this.scene, this.cameraRig.camera, { samples: effectiveSamples })
      const enableAo = Boolean(useGtao && this.aoFn && this.depthAwareBlurFn)
      if (enableAo) {
        // The normal must match the depth used by GTAO. Water writes depth even
        // over a cut bank, where inheriting an absent bed normal darkens whole
        // triangles. Glass, mist and other overlays still retain the normal below.
        const mrtNormal = Fn((_args: unknown, builder: unknown) => {
          const b = builder as { material?: THREE.Material; geometry?: THREE.BufferGeometry }
          if (!b.material?.depthWrite || (b.material.transparent && !b.material.userData.writeDepthNormal)) {
            return vec4(0.0, 0.0, 0.0, 0.0)
          }
          // Flat-shaded packs ship no normals. Without one the pier takes the shade of the scene behind it.
          return vec4(b.geometry?.getAttribute?.('normal') ? normalView : normalFlat, float(1.0))
        })()
        const sceneMrt = mrt({ output, normal: mrtNormal })
        sceneMrt.setBlendMode('normal', new THREE.BlendMode(THREE.NormalBlending))
        scenePass.setMRT(sceneMrt)
      }

      const scenePassColor = scenePass.getTextureNode('output')
      let aoPass: GTAONode | null = null
      let aoBlurH: ReturnType<typeof convertToTexture> | null = null
      let aoBlurV: ReturnType<typeof convertToTexture> | null = null
      let litColor: any = scenePassColor

      if (enableAo && this.aoFn && this.depthAwareBlurFn) {
        const scenePassDepth = scenePass.getTextureNode('depth')
        const scenePassNormal = scenePass.getTextureNode('normal')
        aoPass = this.aoFn(scenePassDepth, scenePassNormal, this.cameraRig.camera)
        aoPass.resolutionScale = 0.5
        aoPass.samples.value = 12
        aoPass.radius.value = 2.6
        aoPass.thickness.value = 1.85
        aoPass.scale.value = 1.42

        const aoTex = aoPass.getTextureNode()
        const aoStep = vec2(float(2.0)).div(screenSize)
        const blurHExpr = this.depthAwareBlurFn(
          aoTex,
          scenePassDepth,
          vec2(aoStep.x, float(0.0)),
          this.cameraRig.camera,
          float(2.6),
          float(2.2)
        )
        aoBlurH = convertToTexture(blurHExpr, null, null, {
          resolutionScale: 0.5,
          format: THREE.RedFormat,
          type: THREE.UnsignedByteType,
          depthBuffer: false
        })
        const blurVExpr = this.depthAwareBlurFn(
          aoBlurH,
          scenePassDepth,
          vec2(float(0.0), aoStep.y),
          this.cameraRig.camera,
          float(2.6),
          float(2.2)
        )
        // Render vertical bilateral blur at half-res (matches GTAO + blurH grid)
        // so full-res litColor executes 1 single AO fetch instead of 5 blur + 5 depth taps per pixel.
        aoBlurV = convertToTexture(blurVExpr, null, null, {
          resolutionScale: 0.5,
          format: THREE.RedFormat,
          type: THREE.UnsignedByteType,
          depthBuffer: false
        })
        const aoSmoothed = aoBlurV.r

        const camNear = reference('near', 'float', this.cameraRig.camera)
        const camFar = reference('far', 'float', this.cameraRig.camera)
        litColor = Fn(() => {
          const col = scenePassColor.toVar()
          const rawDepth = scenePassDepth.r.toVar()
          const isSky = isBackgroundDepth(rawDepth)
          const viewZ = perspectiveDepthToViewZ(rawDepth, camNear, camFar).abs().toVar()
          const distFade = float(1.0).sub(smoothstep(float(180.0), float(420.0), viewZ)).toVar()
          const luma = dot(col.rgb, vec3(0.2126, 0.7152, 0.0722)).toVar()
          // Preserve emissive lamps & specular highlights; keep night shadow floor legible
          const lightPreserve = float(1.0).sub(smoothstep(float(0.65), float(2.2), luma).mul(0.85))
          const shadowFloor = mix(float(0.22), float(0.38), this.uPostNight)
          const clampedAo = aoSmoothed.clamp(shadowFloor, float(1.0))
          const occWeight = distFade.mul(lightPreserve).mul(isSky.select(float(0.0), float(1.0)))
          const aoFactor = mix(float(1.0), clampedAo, occWeight)
          return vec4(col.rgb.mul(aoFactor), col.a)
        })()
      }

      // Half-res soft-knee Bloom for warm lamps, snow glints & dusk station lights
      const bloomPass = this.bloomFn(scenePassColor, 0.10, 0.36, 1.12)
      bloomPass.smoothWidth.value = 0.16
      bloomPass.setResolutionScale(0.5)

      // Linear HDR look directly feeding Three.js WebGPU/TSL AgX tone mapping (renderOutput):
      // cleanly replaces the old post-tonemap split-tone & shadow-crushing cubic S-curve.
      const hdrCombined = Fn(() => {
        const hdr = litColor.rgb.add(bloomPass.rgb).max(vec3(0.0)).toVar()
        const luma = dot(hdr, vec3(0.2126, 0.7152, 0.0722)).toVar()
        const duskHi = smoothstep(float(0.18), float(1.4), luma).mul(this.uPostGolden)
        hdr.assign(hdr.mul(mix(vec3(1.0, 1.0, 1.0), vec3(1.045, 1.01, 0.945), duskHi)))
        const nightToe = smoothstep(float(0.10), float(0.0), luma).mul(this.uPostNight)
        hdr.assign(hdr.add(vec3(0.0022, 0.0032, 0.0052).mul(nightToe)))
        return vec4(hdr, scenePassColor.a)
      })()

      const pipeline = new THREE.RenderPipeline(this.renderer)
      this.scenePassNode = scenePass
      const toneMapped = renderOutput(hdrCombined)

      const finalOut = Fn(() => {
        const rgb = toneMapped.rgb.clamp(0.0, 1.0).toVar()
        const vigDist = screenUV.sub(0.5).mul(vec2(1.0, 0.86)).length()
        const vignette = float(1.0).sub(smoothstep(float(0.42), float(0.96), vigDist).mul(0.09))
        rgb.assign(rgb.mul(vignette))

        const sc = screenCoordinate.xy
        const ignDither = fract(
          sin(sc.x.mul(0.06711056).add(sc.y.mul(0.00583715)).mul(52.9829189)).mul(43758.5453)
        )
        rgb.assign(rgb.add(ignDither.sub(0.5).mul(1.6 / 255.0)).clamp(0.0, 1.0))
        return vec4(rgb, toneMapped.a)
      })()

      pipeline.outputColorTransform = false
      pipeline.outputNode = useFxaa ? this.fxaaFn(finalOut) : finalOut

      this.bloomNode = bloomPass
      this.gtaoNode = aoPass
      this.aoBlurRttNode = aoBlurH as unknown as { dispose?: () => void } | null
      this.aoBlurVRttNode = aoBlurV as unknown as { dispose?: () => void } | null
      this.renderPipeline = pipeline
      this.pipelineMsaaSamples = effectiveSamples
      this.pipelineFxaaActive = useFxaa
      this.pipelineGtaoActive = Boolean(aoPass)
      this.syncPostProcessAtmosphere()
      return true
    } catch {
      this.disposePostProcessNodes()
      return false
    }
  }

  /**
   * three's compileAsync is not reentrant (one shared precompilation state; an overlapping call crashes in
   * _finishPreCompile and leaks _callDepth), so every precompile runs in one chain. The subtree is drawable only
   * for the synchronous collection step: compileAsync skips hidden roots and frustum-culled meshes. Precompiles
   * target the scene pass (its sample count and formats) through compileAgainstTarget, which binds the pass target
   * only for that step: left bound across frames, it froze the view (v2.4.39-v2.4.46) and blacked it out at boot.
   * `distinct` compiles one mesh per draw kind of the subtree.
   */
  private compileForScenePass(obj: THREE.Object3D, { exposeSubtree = true, distinct }: { exposeSubtree?: boolean; distinct?: boolean } = {}): Promise<void> {
    let loaded = 0
    let total = 0
    const onItem = (l: number, t: number) => {
      this.compileDone += l - loaded
      this.compileTotal += t - total
      loaded = l
      total = t
    }
    const compile = (): Promise<void> => {
      if (!this.warmup) return this.renderer.compileAsync(obj, this.cameraRig.camera, this.scene).then(() => undefined)
      const pass = this.renderPipeline ? this.scenePassNode : null
      return this.warmup.compileSubtree(this.renderer, obj, this.cameraRig.camera, this.scene, pass, { expose: exposeSubtree, distinct, onItem })
    }
    const run = (): Promise<void> => {
      if (obj.userData.skipPrecompile) return Promise.resolve()
      return this.warmup ? this.warmup.watchCompile(obj.name || obj.type, compile) : compile()
    }
    const next = this.compileChain.then(run, run)
    this.compileChain = next.catch(() => undefined)
    return next
  }

  /** Curtain line while station shaders compile: pipelines done / queued since `fromMs`, elapsed time, heartbeat. */
  private curtainDetail(fromMs: number, label = ''): string | null {
    const now = performance.now()
    if (!this.warmup || now - this.curtainDetailMs < 200) return null
    this.curtainDetailMs = now
    return this.warmup.curtainLine(this.curtainBeat++, label, this.compileDone, this.compileTotal, now - fromMs)
  }

  private setupPostProcessing(): void {
    // 3-tier graceful fallback ladder:
    // - Desktop WebGPU standard/high tier: single-pass MRT normals + half-res GTAO + Bloom + AgX + FXAA.
    // - Phone / compact viewport / WebGL 2 / eco tier: Bloom + AgX + FXAA (no GTAO MRT overhead).
    // - Minimal fallback: Bloom + AgX without FXAA.
    const dpr = this.renderer?.getPixelRatio() ?? 1
    const { width: viewportWidth } = resolveViewportSize()
    const isWebGPU = this.backendLabel === 'WebGPU'
    const renderQuality = useTrainStore.getState().renderQuality
    const useGtao = shouldUseScreenSpaceAo({ viewportWidth, isWebGPU, renderQuality })
    const useMsaa = !useGtao && shouldUseMsaaPostProcess({ dpr, viewportWidth, isWebGPU })
    if (useGtao && this.buildRenderPipeline(0, true, true)) return
    if (useMsaa && this.buildRenderPipeline(4, true, false)) return
    if (this.buildRenderPipeline(0, true, false)) return
    this.buildRenderPipeline(0, false, false)
  }

  private renderFrame(): void {
    const state = useTrainStore.getState()
    if (state.debugMode && state.debugCabinHidden) {
      withoutCabin(this.consist.group, this.scene, this.cameraRig.camera, () => this.renderSceneFrame())
    } else this.renderSceneFrame()
  }

  private renderSceneFrame(): void {
    setWorldAnchor(this.spline.originOffset.x, this.spline.originOffset.z)
    if (this.debugSkipRender) return
    this.worldStreamer?.updateShoreMap(this.renderer)
    this.renderer.info.reset()
    if (this.renderPipeline && !this.debugDisablePostProcess) {
      if (this.renderer.getRenderTarget()) this.renderer.setRenderTarget(null)
      try {
        this.renderPipeline.render()
        return
      } catch {
        this.disposePostProcessNodes()
        this.renderer.setRenderTarget(null)
      }
    }
    this.renderer.render(this.scene, this.cameraRig.camera)
  }

  private countVisibleShadowCasters(): number {
    let count = 0
    const walk = (obj: THREE.Object3D): void => {
      if (!obj.visible) return
      if (obj instanceof THREE.Mesh && obj.castShadow) {
        if (obj instanceof THREE.InstancedMesh) {
          if (obj.count > 0) count++
        } else {
          count++
        }
      }
      for (let i = 0; i < obj.children.length; i++) {
        walk(obj.children[i])
      }
    }
    walk(this.scene)
    return count
  }

  private measureLoadedModelBudgetMb(): number {
    if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
      const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
      let totalBytes = 0
      for (const e of entries) {
        if (e.name.includes('/models/') && stripAssetQuery(e.name).endsWith('.glb')) {
          totalBytes += e.encodedBodySize || e.transferSize || 0
        }
      }
      if (totalBytes > 0) {
        return Math.round((totalBytes / (1024 * 1024)) * 100) / 100
      }
    }
    return 4.19
  }

  private computeExteriorLuminance(tunnelFactor: number): number {
    return this.atmosphere.daylightFactor * this.atmosphere.weatherLight * (1.0 - Math.min(1, tunnelFactor) * 0.90)
  }

  // Entry and a provisional station share the same clock, save and keyboard boundary.
  private get rideActive(): boolean {
    return this.enteredRide && this.jumpSettle === null
  }

  private syncStationKitCurtainBudget(): void {
    setStationKitCurtainActive(!this.rideActive)
  }

  /** Everything that the place around the train still needs. */
  private loadingWork(trainS: number): LoadingWork & { station: { terminalError?: boolean } } {
    const station = this.worldStreamer.getStationKitBootState(trainS)
    return {
      station,
      scenery: {
        pending: this.worldStreamer.sceneryPending() || this.worldStreamer.sceneryChunksLoading() || !this.stationManager.isSettled(),
        ...this.worldStreamer.sceneryProgress()
      },
      shadersPending: this.compilesPending,
      shadersDone: this.compileDone
    }
  }

  private stepJumpSettle(trainS: number): void {
    const jump = this.jumpSettle
    if (!jump?.jumped || jump.ready) return
    const store = useTrainStore.getState()
    const work = this.loadingWork(trainS), kit = work.station
    const elapsedMs = performance.now() - jump.startMs
    // The terminal GLB carries the running rails. A scenery timeout cannot
    // authorize boarding without them. Cancel remains available throughout.
    if (kit.terminalError) {
      if (!jump.failed) {
        jump.failed = true
        store.setJumpLoading({ request: jump.request, stationName: jump.name, progress: 0, stage: 'Terminal unavailable' })
      }
      return
    }
    const gate = jump.gate.step(performance.now(), work)
    const settled = elapsedMs > JUMP_MIN_CURTAIN_MS && gate.complete && !(this.stationMotion.bostonDeparture && kit.pending)
    jump.steady = settled ? jump.steady + 1 : 0
    if (jump.steady >= 3) {
      jump.ready = true
      if (jump.returning) return this.resumeRide()
      if (this.bootRevealed) this.syncTelemetryToStore()
      else this.revealBoot(`${jump.name} · Boarding open`)
      store.setJumpLoading({ request: jump.request, stationName: jump.name, progress: 100, stage: 'Ready', toward: getStationSpecByIndex(this.stationMotion.stopAfterNext()).name })
      if (document.hidden) this.setBackgroundPaused(true)
      return
    }
    const prev = store.jumpLoading?.progress ?? 0
    const pct = settled ? 99 : gate.progress
    const stage = work.scenery.land < 1 ? 'Laying the land…' : kit.pending ? 'Building the station…' : 'Settling the scenery…'
    const next = Math.max(prev, Math.floor(pct))
    const detail = this.curtainDetail(jump.startMs)
    if (next !== prev || store.jumpLoading?.stage !== stage || detail) {
      store.setJumpLoading({ request: jump.request, stationName: jump.name, progress: next, stage, detail: detail ?? store.jumpLoading?.detail })
    }
  }

  private loadedNearRealTracksKey(s: number): string {
    return stationKitsInRange(s, REAL_TRACK_BLEND_END_M + 12_000)
      .filter((k) => hasRealTrackLine(k.id))
      .map((k) => k.id)
      .join(',')
  }

  private syncAfterJump(immediateCamera = true, easeWeather = false): void {
    this.wasRolling = null
    const snap = this.stationMotion.getSnapshot()
    const store = useTrainStore.getState()
    const portland = this.portlandMotion?.portlandRoute ?? null
    const routeChanged = this.spline.portland !== portland || this.portlandLeg !== (portland?.leg ?? null)
    this.spline.portland = portland
    this.portlandLeg = portland?.leg ?? null
    if (routeChanged || this.spline.bostonDeparture !== this.stationMotion.bostonDeparture ||
        Math.abs(snap.s - this.spline.getAnchorS()) > 40_000) {
      this.spline.bostonDeparture = this.stationMotion.bostonDeparture
      this.spline.rebaseToS(snap.s)
    }
    this.spline.heading = this.stationMotion.heading
    this.lastRealTrackVersion = realTrackVersion()
    this.appliedNearRealTracks = this.loadedNearRealTracksKey(snap.s)
    void stationPacksIfReady()?.ensureWindow(snap.s).catch(() => {})
    this.spline.recenterOriginImmediate(snap.s)
    this.atmosphere.csmShadowNode.forceUpdateAllCascades()
    this.worldStreamer.rebuildAround(snap.s)
    this.stationManager.rebuildAround(snap.s)
    this.valleyMist.rebuildAround(snap.s)
    this.passingTrain?.reset(this.passingTrainOffForTest ? Infinity : undefined)

    const focusSmp = this.spline.sampleLocal(snap.s)
    this.bladeGrass?.invalidate(focusSmp.pos, focusSmp.tangent)
    const loc = this.locationAt(snap.s)
    const landform = sampleLandformWeights(snap.s, -35)
    this.lastClimate = this.climateClock.step(0, loc, landform)
    updateSeasonUniforms(this.lastClimate.season)
    this.atmosphere.uFarRelief.value = legScapeShare(focusSmp.s)
    this.atmosphere.update(
      Math.max(0.016, this.elapsed),
      this.lastClimate.localSolarTime,
      this.lastClimate.dominantWeather,
      focusSmp.pos,
      this.lastClimate.snowCover,
      this.lastClimate.auroraBoost,
      this.lastClimate.latDeg,
      this.lastClimate.marshHumidity,
      this.lastClimate.weatherMix,
      this.lastClimate.wetness,
      this.lastClimate.dayOfYear,
      easeWeather ? 0 : undefined
    )
    this.syncPostProcessAtmosphere()

    const extLum = this.computeExteriorLuminance(focusSmp.tunnelFactor)
    this.worldStreamer.update(snap.s, this.elapsed, {
      sunDir: this.atmosphere.sunDirection,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      sunColor: this.atmosphere.sunLightColor,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      snowLineM: this.lastClimate.snowLineM,
      trackElevationM: this.lastClimate.trackElevationM,
      seasonSnow: this.lastClimate.seasonSnow,
      temperatureC: this.lastClimate.temperatureC,
      auroraVisibility: this.atmosphere.auroraVisibility,
      cabinLampsOn: store.cabinLampsOn,
      cabinPowerFactor: snap.borderPowerFactor,
      focusPos: focusSmp.pos
    })
    this.stationManager.update(
      snap.s,
      this.elapsed,
      this.atmosphere.daylightFactor,
      snap.phase,
      snap.nextStation.index,
      this.lastClimate.wetness,
      this.lastClimate.snowCover,
      this.lastClimate.localCivilTime
    )
    this.valleyMist.update(snap.s, this.elapsed, this.lastClimate.dominantWeather, {
      sunDir: this.atmosphere.sunDirection,
      sunColor: this.atmosphere.sunLightColor,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      daylightFactor: this.atmosphere.daylightFactor
    }, easeWeather ? 0 : undefined)
    this.consist.update(this.spline, snap.s, {
      dt: 1 / 60,
      elapsed: this.elapsed,
      speedMs: snap.speedMs,
      accelerationMs2: snap.accelerationMs2,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      tunnelFactor: focusSmp.tunnelFactor,
      weather: this.lastClimate.dominantWeather,
      skyHorizon: this.atmosphere.skyHorizonColor,
      cameraMode: store.cameraMode,
      cameraWorldPos: this.cameraRig.camera.position,
      activeCarriage: store.activeCarriage,
      cabinLampsOn: store.cabinLampsOn,
      cabinPowerFactor: snap.borderPowerFactor,
      stoveLit: store.stoveLit,
      curtainsClosed: store.curtainsClosed,
      berthCurtainsClosed: store.berthCurtainsClosed,
      compartmentDoorOpen: store.compartmentDoorOpen,
      enabledProps: this.getEnabledPropsSet(store.enabledProps),
      radioPlaying: !store.audioMuted && store.radioVolume > 0.02,
      stationPhase: snap.phase,
      stationPlatformSide: (snap.currentStation ?? snap.nextStation).platformSide,
      doorsCommandOpen: snap.doorsOpen,
      pidRoute: {
        currentStationIndex: snap.currentStation?.index ?? null,
        bostonDeparture: this.stationMotion.bostonDeparture,
        nextStationIndex: snap.nextStation.index,
        nextStationDistanceM: snap.distanceToNextStationM,
        speedMs: snap.speedMs,
        localSolarTime: this.lastClimate.localSolarTime,
        phase: snap.phase
      }
    })

    this.cameraRig.setMode(
      store.cameraMode,
      store.activeCarriage,
      this.consist,
      this.spline,
      snap.s,
      immediateCamera,
      store.activeSeatIndex,
      this.worldStreamer.unifiedSurface
    )

    // Re-sync cutaway & catenary pole occlusion once after camera snaps!
    this.consist.update(this.spline, snap.s, {
      dt: 0,
      elapsed: this.elapsed,
      speedMs: snap.speedMs,
      accelerationMs2: snap.accelerationMs2,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      tunnelFactor: focusSmp.tunnelFactor,
      weather: this.lastClimate.dominantWeather,
      skyHorizon: this.atmosphere.skyHorizonColor,
      cameraMode: store.cameraMode,
      cameraWorldPos: this.cameraRig.camera.position,
      camera: this.cameraRig.camera,
      lodState: this.renderFoundation.getLodState(),
      activeCarriage: store.activeCarriage,
      cabinLampsOn: store.cabinLampsOn,
      cabinPowerFactor: snap.borderPowerFactor,
      stoveLit: store.stoveLit,
      curtainsClosed: store.curtainsClosed,
      berthCurtainsClosed: store.berthCurtainsClosed,
      compartmentDoorOpen: store.compartmentDoorOpen,
      enabledProps: this.getEnabledPropsSet(store.enabledProps),
      radioPlaying: !store.audioMuted && store.radioVolume > 0.02,
      stationPhase: snap.phase,
      stationPlatformSide: (snap.currentStation ?? snap.nextStation).platformSide,
      doorsCommandOpen: snap.doorsOpen,
      pidRoute: {
        currentStationIndex: snap.currentStation?.index ?? null,
        bostonDeparture: this.stationMotion.bostonDeparture,
        nextStationIndex: snap.nextStation.index,
        nextStationDistanceM: snap.distanceToNextStationM,
        speedMs: snap.speedMs,
        localSolarTime: this.lastClimate.localSolarTime,
        phase: snap.phase
      }
    })
    const jumpedPose = this.consist.getActiveCarriageWorldPose(store.activeCarriage, store.activeSeatIndex)
    this.worldStreamer.update(snap.s, this.elapsed, {
      sunDir: this.atmosphere.sunDirection,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      sunColor: this.atmosphere.sunLightColor,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      snowLineM: this.lastClimate.snowLineM,
      trackElevationM: this.lastClimate.trackElevationM,
      seasonSnow: this.lastClimate.seasonSnow,
      temperatureC: this.lastClimate.temperatureC,
      auroraVisibility: this.atmosphere.auroraVisibility,
      cabinLampsOn: store.cabinLampsOn,
      cabinPowerFactor: snap.borderPowerFactor,
      focusPos: focusSmp.pos,
      speedMs: snap.speedMs,
      cameraMode: store.cameraMode,
      cameraPos: this.cameraRig.camera.position,
      camera: this.cameraRig.camera,
      carriagePos: jumpedPose.cabinCenter
    })

    this.syncTelemetryToStore()
    this.lastAudioS = snap.s
  }

  private seatLabelsReversed = false

  private syncSeatMetadata(carriage: CarriageId, seatIndex: number): number {
    const seats = this.consist.getCarriageSeats(carriage)
    const count = Math.max(1, seats.length)
    const safeIdx = ((Math.floor(seatIndex) % count) + count) % count
    this.seatLabelsReversed = this.consist.reversed
    this.cabinInteraction?.clearHover()
    const labels = seats.map(seat => seatLabel(seat, this.seatLabelsReversed))
    useTrainStore.getState().setActiveSeat(safeIdx, labels, seatMenuIndices(seats, this.seatLabelsReversed))
    return safeIdx
  }

  private selectSeat(seatIndex: number, immediate = false): void {
    const s = useTrainStore.getState()
    const safeIdx = this.syncSeatMetadata(s.activeCarriage, seatIndex)
    const targetMode: CameraMode = 'window'
    if (isCrossModeTransition(this.activeViewpointProfileId, 'window')) {
      this.startViewpointTransition('window', immediate)
      if (!immediate) {
        this.soundscape.playInteractionFoley('seat')
        const label = useTrainStore.getState().activeSeatLabel
        useTrainStore.getState().showToast(label)
      }
      return
    }
    if (this.viewpointFadeOutTimer !== null) {
      this.cancelPendingViewpointFade()
      s.setViewpointFadeActive(false)
    }
    if (s.cameraMode !== targetMode) {
      this.suppressNextCameraModeSub = true
      s.setCameraMode(targetMode)
      this.suppressNextCameraModeSub = false
    }
    this.lastViewpointTransitionKind = immediate ? 'instant' : 'smooth-intra'
    this.cameraRig.setMode(
      targetMode,
      s.activeCarriage,
      this.consist,
      this.spline,
      this.stationMotion.s,
      immediate,
      safeIdx,
      this.worldStreamer.unifiedSurface
    )
    if (!immediate) {
      this.soundscape.playInteractionFoley('seat')
      const label = useTrainStore.getState().activeSeatLabel
      useTrainStore.getState().showToast(label)
    }
  }

  private getActiveViewpointProfile(): ViewpointProfile {
    return getViewpointProfile(this.activeViewpointProfileId)
  }

  private cancelPendingViewpointFade(): void {
    if (this.viewpointFadeOutTimer !== null) {
      window.clearTimeout(this.viewpointFadeOutTimer)
      this.viewpointFadeOutTimer = null
    }
    if (this.viewpointFadeInTimer !== null) {
      window.clearTimeout(this.viewpointFadeInTimer)
      this.viewpointFadeInTimer = null
    }
  }

  private applyPlatformCameraPose(): void {
    const s = useTrainStore.getState()
    const snap = this.stationMotion.getSnapshot()
    const platformSide = (snap.currentStation ?? snap.nextStation).platformSide
    // Use the active carriage's live track-aligned basis so termini (e.g. Zürich HB) stay on the open platform deck!
    const carPose = this.consist.getActiveCarriageWorldPose(s.activeCarriage, 0)
    const carFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(carPose.carQuat).setY(0).normalize()
    const carLeft = new THREE.Vector3(1, 0, 0).applyQuaternion(carPose.carQuat).setY(0).normalize()
    // Stand on the open platform deck beside the coaches looking forward along the train & station hall!
    const eye = carPose.carPos
      .clone()
      .addScaledVector(carFwd, -20)
      .addScaledVector(carLeft, platformSide * 4.4)
    eye.y = carPose.carPos.y + 2.65
    const target = carPose.carPos
      .clone()
      .addScaledVector(carFwd, 18)
      .addScaledVector(carLeft, platformSide * 1.2)
    target.y = carPose.carPos.y + 2.6
    this.cameraRig.setDirectLookAt(eye, target, 48)
  }

  private syncNearGroundVisibility(profile: ViewpointProfile): void {
    if (!this.bladeGrass) return
    const camDist = this.cameraRig.getCameraDistanceToTarget()
    const visible =
      profile.visibility.showNearGroundDetail || camDist <= profile.lod.farDetailCullDistanceM
    this.bladeGrass.setViewVisible(visible)
  }

  private applyAtomicViewpointSwitch(
    targetProfileId: ViewpointProfileId,
    options?: { syncStore?: boolean; renderNow?: boolean }
  ): void {
    if (this.disposed) return
    this.activeViewpointProfileId = targetProfileId
    const profile = getViewpointProfile(targetProfileId)
    const targetCameraMode = resolveCameraModeForProfile(targetProfileId)
    const store = useTrainStore.getState()
    store.setActiveViewpointProfile(targetProfileId)
    if (options?.syncStore !== false && store.cameraMode !== targetCameraMode) {
      this.suppressNextCameraModeSub = true
      store.setCameraMode(targetCameraMode)
      this.suppressNextCameraModeSub = false
    }

    const s = useTrainStore.getState()
    const snap = this.stationMotion.getSnapshot()
    if (targetProfileId === 'platform') {
      this.cameraRig.setMode(
        'exterior',
        s.activeCarriage,
        this.consist,
        this.spline,
        snap.s,
        true,
        s.activeSeatIndex,
        this.worldStreamer.unifiedSurface
      )
      this.applyPlatformCameraPose()
    } else {
      this.cameraRig.setMode(
        targetCameraMode,
        s.activeCarriage,
        this.consist,
        this.spline,
        snap.s,
        true,
        s.activeSeatIndex,
        this.worldStreamer.unifiedSurface
      )
    }

    const rf = this.syncRenderFoundation(targetCameraMode, profile)
    this.atmosphere.csmShadowNode.forceUpdateAllCascades()
    this.syncNearGroundVisibility(profile)

    const smp = this.spline.sampleLocal(snap.s)
    const extLum = this.computeExteriorLuminance(smp.tunnelFactor)
    this.consist.update(this.spline, snap.s, {
      dt: 0,
      elapsed: this.elapsed,
      speedMs: snap.speedMs,
      accelerationMs2: snap.accelerationMs2,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      tunnelFactor: smp.tunnelFactor,
      weather: this.lastClimate.dominantWeather,
      skyHorizon: this.atmosphere.skyHorizonColor,
      cameraMode: targetCameraMode,
      viewpointProfile: profile,
      cameraWorldPos: this.cameraRig.camera.position,
      camera: this.cameraRig.camera,
      lodState: rf.lodState,
      activeCarriage: s.activeCarriage,
      cabinLampsOn: s.cabinLampsOn,
      cabinPowerFactor: snap.borderPowerFactor,
      stoveLit: s.stoveLit,
      curtainsClosed: s.curtainsClosed,
      berthCurtainsClosed: s.berthCurtainsClosed,
      compartmentDoorOpen: s.compartmentDoorOpen,
      enabledProps: this.getEnabledPropsSet(s.enabledProps),
      radioPlaying: !s.audioMuted && s.radioVolume > 0.02,
      stationPhase: snap.phase,
      stationPlatformSide: (snap.currentStation ?? snap.nextStation).platformSide,
      doorsCommandOpen: snap.doorsOpen
    })
    const pose = this.consist.getActiveCarriageWorldPose(s.activeCarriage, s.activeSeatIndex)
    this.worldStreamer.update(snap.s, this.elapsed, {
      sunDir: this.atmosphere.sunDirection,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      sunColor: this.atmosphere.sunLightColor,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      snowLineM: this.lastClimate.snowLineM,
      trackElevationM: this.lastClimate.trackElevationM,
      seasonSnow: this.lastClimate.seasonSnow,
      temperatureC: this.lastClimate.temperatureC,
      auroraVisibility: this.atmosphere.auroraVisibility,
      cabinLampsOn: s.cabinLampsOn,
      cabinPowerFactor: snap.borderPowerFactor,
      focusPos: smp.pos,
      cameraMode: targetCameraMode,
      cameraPos: this.cameraRig.camera.position,
      camera: this.cameraRig.camera,
      carriagePos: pose.cabinCenter,
      shadowPolicy: rf.shadowPolicy,
      lodState: rf.lodState
    })
    if (options?.renderNow !== false) {
      this.renderFrame()
    }
  }

  private startViewpointTransition(
    targetProfileId: ViewpointProfileId,
    immediate = false
  ): void {
    const crossMode = isCrossModeTransition(this.activeViewpointProfileId, targetProfileId)
    if (immediate) {
      this.cancelPendingViewpointFade()
      useTrainStore.getState().setViewpointFadeActive(false)
      this.lastViewpointTransitionKind = 'instant'
      this.applyAtomicViewpointSwitch(targetProfileId, { syncStore: true, renderNow: true })
      return
    }

    if (!crossMode) {
      // A second choice before the opaque frame supersedes the queued profile swap.
      if (this.viewpointFadeOutTimer !== null) {
        this.cancelPendingViewpointFade()
        useTrainStore.getState().setViewpointFadeActive(false)
        return
      }
      this.lastViewpointTransitionKind = 'smooth-intra'
      const s = useTrainStore.getState()
      this.cameraRig.setMode(
        resolveCameraModeForProfile(targetProfileId),
        s.activeCarriage,
        this.consist,
        this.spline,
        this.stationMotion.s,
        false,
        s.activeSeatIndex,
        this.worldStreamer.unifiedSurface
      )
      return
    }

    this.cancelPendingViewpointFade()
    const profile = getViewpointProfile(targetProfileId)
    const timings = resolveEffectiveFadeTimings(profile, detectPrefersReducedMotion())
    this.viewpointTransitionCount++

    if (timings.fadeOutMs <= 0) {
      useTrainStore.getState().setViewpointFadeActive(false)
      this.lastViewpointTransitionKind = 'instant'
      this.applyAtomicViewpointSwitch(targetProfileId, { syncStore: true, renderNow: true })
      return
    }

    this.lastViewpointTransitionKind = 'fade'
    useTrainStore.getState().setViewpointFadeActive(true)
    this.viewpointFadeOutTimer = window.setTimeout(() => {
      this.viewpointFadeOutTimer = null
      if (this.disposed) return
      this.applyAtomicViewpointSwitch(targetProfileId, { syncStore: true, renderNow: true })
      this.viewpointFadeInTimer = window.setTimeout(() => {
        this.viewpointFadeInTimer = null
        if (!this.disposed) {
          useTrainStore.getState().setViewpointFadeActive(false)
        }
      }, timings.holdMs)
    }, timings.fadeOutMs)
  }

  private resolveCabinHoverMeta(hit: CabinHitResult): { label: string; stateText?: string } {
    const s = useTrainStore.getState()
    if (hit.type === 'seat') {
      return {
        label: s.seatLabels[hit.seatIndex] ?? hit.label ?? `Seat ${hit.seatIndex + 1}`,
        stateText: 'Sit here'
      }
    }
    if (hit.kind === 'lamp') {
      return {
        label: hit.label ?? 'Cabin Lights',
        stateText: s.cabinLampsOn ? 'ON' : 'OFF'
      }
    }
    if (hit.kind === 'stove') {
      return {
        label: hit.label ?? 'Ambient Cove',
        stateText: s.stoveLit ? 'ON' : 'OFF'
      }
    }
    if (hit.kind === 'curtain') {
      return {
        label: hit.label ?? 'Window Shade',
        stateText: s.curtainsClosed ? 'CLOSED' : 'OPEN'
      }
    }
    if (hit.kind === 'berthCurtain') {
      return {
        label: hit.label ?? 'Berth Privacy Curtain',
        stateText: s.berthCurtainsClosed ? 'CLOSED' : 'OPEN'
      }
    }
    if (hit.kind === 'compartmentDoor') {
      return {
        label: hit.label ?? 'Compartment Sliding Door',
        stateText: s.compartmentDoorOpen ? 'OPEN' : 'CLOSED'
      }
    }
    if (hit.kind === 'tea') {
      return {
        label: hit.label ?? 'Coffee & Tea Service',
        stateText: 'POUR'
      }
    }
    if (hit.kind === 'journal') {
      return {
        label: hit.label ?? 'Travel Journal',
        stateText: 'WRITE'
      }
    }
    const propLabel =
      hit.label ?? CABIN_PROP_CATALOG.find((p) => p.id === hit.propId)?.label ?? 'Cabin Prop'
    return { label: propLabel }
  }

  private handleCabinInteraction(kind: InteractiveCabinKind, propId?: CabinPropId): void {
    const s = useTrainStore.getState()
    if (kind === 'lamp') {
      const next = !s.cabinLampsOn
      s.setCabinLampsOn(next)
      s.showToast(next ? 'Cabin lights on' : 'Cabin lights dimmed')
    } else if (kind === 'stove') {
      const next = !s.stoveLit
      s.setStoveLit(next)
      s.showToast(next ? 'Ambient cove on' : 'Ambient cove off')
    } else if (kind === 'curtain') {
      const next = !s.curtainsClosed
      s.setCurtainsClosed(next)
      s.showToast(next ? 'Window shades closed' : 'Window shades open')
    } else if (kind === 'berthCurtain') {
      const next = !s.berthCurtainsClosed
      s.setBerthCurtainsClosed(next)
      s.showToast(next ? 'Berth privacy curtain drawn' : 'Berth privacy curtain open')
    } else if (kind === 'compartmentDoor') {
      const next = !s.compartmentDoorOpen
      s.setCompartmentDoorOpen(next)
      s.showToast(next ? 'Compartment sliding door open' : 'Compartment sliding door closed')
    } else if (kind === 'tea') {
      this.consist.triggerTeaSteamRitual()
      this.soundscape.playInteractionFoley('prop')
      s.showToast('Fresh coffee & tea poured')
    } else if (kind === 'journal') {
      if (propId) this.consist.pulseCabinProp(s.activeCarriage, propId)
      this.soundscape.playInteractionFoley('prop')
      s.setActiveDrawer('journal')
    } else if (kind === 'prop' && propId) {
      this.consist.pulseCabinProp(s.activeCarriage, propId)
      this.soundscape.playInteractionFoley('prop')
      const propLabel = CABIN_PROP_CATALOG.find((p) => p.id === propId)?.label ?? 'Cabin Prop'
      if (propId === 'lantern') {
        const next = !s.stoveLit
        s.setStoveLit(next)
        s.showToast(next ? 'Opal Lantern · Warm glow on' : 'Opal Lantern · Dimmed')
      } else if (propId === 'gramophone') {
        s.showToast(
          s.audioMuted
            ? 'Hi-Fi Speaker · Open Sound to listen'
            : `Hi-Fi Speaker · ${s.radioChannel ? getRadioChannelLabel(s.radioChannel) : 'Background off'}`
        )
      } else {
        s.showToast(propLabel)
      }
    }
  }

  private returnTrain?: PlayerTrainId
  private unsubscribeTrain?: () => void

  /** The ride waits for the chosen train (`trainReady`). If it cannot load, the choice goes back to the built one. */
  private async loadPlayerTrain(id: PlayerTrainId): Promise<void> {
    const keys = trainModelKeys(getTrainModelSpec(id))
    if (this.assets.hasModels(keys)) {
      useTrainStore.setState({ trainReady: true })
      return
    }
    useTrainStore.setState({ trainReady: false })
    const loaded = await this.assets.loadModels(keys)
    if (this.disposed || useTrainStore.getState().playerTrain !== id) return
    if (loaded) {
      useTrainStore.setState({ trainReady: true })
      return
    }
    useTrainStore.getState().showToast('This train could not load. Try again.')
    useTrainStore.setState({ playerTrain: this.consist.getConsistMetrics().modelId as PlayerTrainId })
  }

  private commitTrain(): void {
    const state = useTrainStore.getState()
    if (this.consist.changeTrain(state.playerTrain, this.assets)) {
      this.syncSeatMetadata(state.activeCarriage, state.activeSeatIndex)
      this.applyAtomicViewpointSwitch(this.activeViewpointProfileId, { renderNow: false })
    }
    this.stationMotion?.setTrainModelId(state.playerTrain)
    this.returnTrain = undefined
  }

  /** Usable from the first frame of the start screen, long before the world exists. */
  private readonly entryActions: TrainActions = {
    prepareStation: (stationZeroIndex, heading = 1) => {
      if (this.jumpSettle || this.bootPick) return
      this.returnTrain = useTrainStore.getState().playerTrain
      useTrainStore.setState({ playerTrain: stationTrain(getStationSpecByIndex(stationZeroIndex + 1)) })
      const request = ++this.jumpRequest
      if (this.worldReady) return this.startJump(stationZeroIndex, request, heading)
      this.bootPick = { request, index: stationZeroIndex, heading }
      const { name } = getStationSpecByIndex(Math.max(0, Math.floor(stationZeroIndex)) + 1)
      useTrainStore.getState().setJumpLoading({ request, stationName: name, progress: 4, stage: 'Preparing station' })
    },
    boardStation: (request) => {
      const jump = this.jumpSettle
      if (jump?.request !== request || !jump.ready || !useTrainStore.getState().trainReady) return false
      this.jumpSettle = null
      this.lastFrameMs = performance.now()
      const store = useTrainStore.getState()
      this.commitTrain()
      if (!this.enteredRide) store.actions.enterRide?.()
      else if (!store.audioMuted && !this.audioControl.forceMuted) {
        this.soundscape.boardAtStation()
        this.soundscape.setMuted(false)
      }
      this.syncStationKitCurtainBudget()
      store.recordVisitedStation(this.stationMotion.getNextStation().stationId)
      this.persistJourneySnapshot()
      store.setJumpLoading(null)
      store.illuminatePlace(6000)
      return true
    },
    cancelStation: (request) => {
      const store = useTrainStore.getState()
      if (this.bootPick?.request !== request && this.jumpSettle?.request !== request) return false
      if (this.returnTrain) useTrainStore.setState({ playerTrain: this.returnTrain })
      this.returnTrain = undefined
      if (this.bootPick?.request === request) {
        this.bootPick = null
        store.setJumpLoading(null)
        return true
      }
      const jump = this.jumpSettle
      if (jump?.request !== request || jump.returning) return false
      this.jumpSettle = null
      this.lastFrameMs = performance.now()
      if (!jump.jumped) {
        this.worldStreamer.setCovered(!this.bootRevealed)
        // An interrupted prepare can already have evicted the origin's packs.
        void ensureStationPacksAt(jump.origin.s).catch(() => {})
      } else {
        this.stationMotion = jump.origin
        this.initialStartS = jump.initialStartS
        this.worldStreamer.setCovered(true)
        this.syncAfterJump()
        if (this.enteredRide) {
          this.returnToRide(jump)
          return true
        }
        this.settleEntryAgain()
      }
      this.syncStationKitCurtainBudget()
      if (this.enteredRide && !store.audioMuted && !this.audioControl.forceMuted) this.soundscape.setMuted(false)
      store.setJumpLoading(null)
      return true
    },
    primeAudio: (opts) => this.audioControl?.prime(opts),
    enterRide: (opts) => {
      if (this.enteredRide || this.jumpSettle || !this.bootRevealed || !useTrainStore.getState().trainReady) return
      this.commitTrain()
      this.enteredRide = true
      useTrainStore.setState({ riding: true })
      this.lastFrameMs = performance.now()
      this.syncStationKitCurtainBudget()
      this.audioControl.enterRide(opts)
    }
  }

  private startJump(stationZeroIndex: number, request: number, heading: 1 | -1 = 1): void {
    const store = useTrainStore.getState()
    const stationNumber = Math.max(0, Math.floor(stationZeroIndex)) + 1
    const name = getStationSpecByIndex(stationNumber).name
    const targetS = getStationStopS(stationNumber)
    const packsReady = ensureStationPacksAt(targetS).catch(() => {})
    const from = store.jumpLoading?.progress ?? 4
    // Keep the original motion object intact, including elapsed dwell and hold.
    const jump = {
      request, name, startMs: performance.now(), from, steady: 0, jumped: false, ready: false, failed: false,
      origin: this.stationMotion, initialStartS: this.initialStartS, returning: false,
      gate: new LoadingGate(performance.now(), from, 94)
    }
    if (this.enteredRide && !store.audioMuted) this.soundscape.setMuted(true)
    this.compileDone = this.compileTotal = 0
    this.jumpSettle = jump
    this.worldStreamer.setCovered(true)
    this.syncStationKitCurtainBudget()
    store.showToast(null)
    store.setActiveDrawer('none')
    store.setJumpLoading({ request, stationName: name, progress: from, stage: 'Preparing station' })
    // Two frames let the curtain paint first. A hidden page has no frames, so do not wait for them there.
    const painted = new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      window.setTimeout(resolve, 250)
    })
    void Promise.all([painted, packsReady]).then(() => {
      if (this.jumpSettle !== jump || this.disposed) return
      this.stationMotion = this.portlandMotionClass?.serves(targetS) && isStationOpen(PORTLAND - 1)
        ? new this.portlandMotionClass(targetS, store.targetCruiseKmh)
        : new StationMotion(targetS, store.targetCruiseKmh)
      this.stationMotion.setTrainModelId(useTrainStore.getState().playerTrain)
      const st = this.stationMotion.startFromStation(stationZeroIndex, heading)
      this.initialStartS += this.stationMotion.s - jump.origin.s - 2 * jump.origin.backM
      this.syncAfterJump(true, true)
      jump.name = st.name
      jump.jumped = true
    })
  }

  /** The place of the ride was given up for the choice: it loads again behind the cover, then the ride goes on. */
  private returnToRide(jump: NonNullable<Engine['jumpSettle']>): void {
    const { currentStation, nextStation } = this.stationMotion.getSnapshot(), name = (currentStation ?? nextStation).name
    this.compileDone = this.compileTotal = 0
    this.jumpSettle = { ...jump, name, startMs: performance.now(), steady: 0, ready: false, failed: false, returning: true, gate: new LoadingGate(performance.now(), 4, 94) }
    this.syncStationKitCurtainBudget()
    useTrainStore.getState().setJumpLoading({ request: jump.request, stationName: name, progress: 4, stage: 'Returning to your ride' })
  }

  private resumeRide(): void {
    this.jumpSettle = null
    this.lastFrameMs = performance.now()
    this.syncStationKitCurtainBudget()
    const store = useTrainStore.getState()
    if (!store.audioMuted && !this.audioControl.forceMuted) this.soundscape.setMuted(false)
    store.setJumpLoading(null)
  }

  /** After a cancelled choice on the start screen, the saved place loads again behind it. */
  private settleEntryAgain(): void {
    this.bootRevealed = false
    this.bootSteadyFrames = 0
    this.startBootGate()
    this.worldStreamer.setStationKitBooting(true)
    useTrainStore.setState({ ready: false, loadingProgress: BOOT_STATION_PROGRESS_FROM })
  }

  private startBootGate(): void {
    this.bootStartMs = performance.now()
    this.bootGate = new LoadingGate(this.bootStartMs, BOOT_STATION_PROGRESS_FROM, BOOT_STATION_PROGRESS_TO)
    this.worldStreamer.setCovered(true)
  }

  private revealBoot(status: string): void {
    this.syncTelemetryToStore()
    this.bootRevealed = true
    this.worldStreamer.setStationKitBooting(false)
    const store = useTrainStore.getState()
    store.setLoadingProgress(100, status, 'READY FOR BOARDING')
    store.setReady(true, this.backendLabel)
    store.illuminatePlace(5000)
  }

  private registerStoreActionsAndSubscriptions(): void {
    const store = useTrainStore.getState()
    store.registerActions({
      setCameraMode: (mode: CameraMode) => {
        useTrainStore.getState().setCameraMode(mode)
      },
      setActiveCarriage: (carriage: CarriageId) => {
        useTrainStore.getState().setActiveCarriage(carriage)
      },
      cycleSeat: (delta: 1 | -1 = 1) => {
        const s = useTrainStore.getState()
        this.selectSeat(s.activeSeatIndex + delta, false)
      },
      setSeatIndex: (seatIndex: number) => {
        this.selectSeat(seatIndex, false)
      },
      toggleStationHold: () => {
        if (this.stationMotion.atServiceEnd()) return store.setActiveDrawer('route')
        const holding = this.stationMotion.toggleHold()
        if (holding) this.soundscape.stopDepartureCall()
        this.syncTelemetryToStore()
        useTrainStore.getState().showToast(holding ? 'Holding at platform' : 'Dwell timer resumed')
      },
      departNow: () => {
        if (this.stationMotion.atServiceEnd()) return store.setActiveDrawer('route')
        if (this.stationMotion.callDeparture()) {
          useTrainStore.getState().showToast('Doors closing')
          this.syncTelemetryToStore()
        }
      },
      ...this.entryActions,
      resetCamera: () => {
        this.cameraRig.resetCamera(
          this.consist,
          this.spline,
          this.stationMotion.s,
          this.worldStreamer.unifiedSurface
        )
      },
      toggleBackgroundTrack: (channel: RadioChannelId) => {
        this.audioControl.toggleBackgroundTrack(channel)
      },
      enterStandby: () => {
        this.setBackgroundPaused(true)
      },
      resumeFromStandby: () => {
        this.setBackgroundPaused(false)
      },
      toggleBackgroundAudio: () => {
        const s = useTrainStore.getState()
        const nextEnabled = !s.backgroundAudioEnabled
        s.setBackgroundAudioEnabled(nextEnabled)
        if (!this.backgroundPaused || this.audioControl.forceMuted || s.audioMuted) return
        if (!nextEnabled) {
          this.soundscape.setMuted(true)
          this.audioSuspendedForBackground = true
        } else if (this.audioSuspendedForBackground) {
          this.soundscape.setMuted(false)
          this.audioSuspendedForBackground = false
        }
      }
    })

    this.unsubStore = useTrainStore.subscribe((state, prev) => {
      if (state.cameraMode !== prev.cameraMode || state.activeDrawer !== prev.activeDrawer) {
        this.cabinInteraction?.clearHover()
      }
      if (state.activeCarriage !== prev.activeCarriage) {
        this.cabinInteraction?.clearHover()
        if (this.carriageSwapTimer !== null) {
          window.clearTimeout(this.carriageSwapTimer)
          this.carriageSwapTimer = null
        }
        if (this.carriageFadeTimer !== null) {
          window.clearTimeout(this.carriageFadeTimer)
          this.carriageFadeTimer = null
        }

        const safeSeatIdx = this.syncSeatMetadata(state.activeCarriage, state.activeSeatIndex)
        const immediateCarriage = this.suppressNextCarriageVeil
        this.suppressNextCarriageVeil = false
        useTrainStore.getState().setCarriageTransitionActive(false)
        if (!immediateCarriage) {
          this.soundscape.playInteractionFoley('seat')
        }
        // Keep coach switching inside the active mode smooth (no black fade veil!).
        this.lastViewpointTransitionKind = immediateCarriage ? 'instant' : 'smooth-intra'
        this.cameraRig.setMode(
          resolveCameraModeForProfile(this.activeViewpointProfileId),
          state.activeCarriage,
          this.consist,
          this.spline,
          this.stationMotion.s,
          immediateCarriage,
          safeSeatIdx,
          this.worldStreamer.unifiedSurface
        )
      } else if (state.cameraMode !== prev.cameraMode) {
        if (this.suppressNextCameraModeSub) {
          this.suppressNextCameraModeSub = false
        } else {
          this.startViewpointTransition(resolveViewpointProfileId(state.cameraMode), false)
        }
      }
      if (state.cabinLampsOn !== prev.cabinLampsOn || state.stoveLit !== prev.stoveLit) {
        this.soundscape.playInteractionFoley('switch')
      }
      if (state.curtainsClosed !== prev.curtainsClosed) {
        this.soundscape.playInteractionFoley('shade')
      }
      if (state.berthCurtainsClosed !== prev.berthCurtainsClosed) {
        this.soundscape.playInteractionFoley('curtain')
      }
      if (state.compartmentDoorOpen !== prev.compartmentDoorOpen) {
        this.soundscape.playInteractionFoley('door')
      }
      if (state.enabledProps !== prev.enabledProps) {
        this.soundscape.playInteractionFoley('prop')
      }
      if (state.targetCruiseKmh !== prev.targetCruiseKmh) {
        this.stationMotion.setTargetCruiseKmh(state.targetCruiseKmh)
      }
      if (state.playerTrain !== prev.playerTrain) {
        this.stationMotion.setTrainModelId(state.playerTrain)
      }
      if (state.renderQuality !== prev.renderQuality) {
        this.applyDisplayResolution()
        const wantAo = shouldUseScreenSpaceAo({
          viewportWidth: resolveViewportSize().width,
          isWebGPU: this.backendLabel === 'WebGPU',
          renderQuality: state.renderQuality
        })
        if (wantAo !== this.pipelineGtaoActive) {
          this.setupPostProcessing()
        }
      }
      if (state.railsVolume !== prev.railsVolume) {
        this.soundscape.setRailsVolume(state.railsVolume)
        if (this.enteredRide) this.audioControl.volumeMoved()
      }
      if (state.radioVolume !== prev.radioVolume) {
        this.soundscape.setRadioVolume(state.radioVolume)
        if (this.enteredRide) this.audioControl.volumeMoved()
      }
      if (state.radioChannel !== prev.radioChannel) {
        this.soundscape.setRadioChannel(state.radioChannel)
      }
    })
  }

  private persistJourneySnapshot(): void {
    // Browsing at entry (including page hide) must leave the saved ride intact.
    if (!this.rideActive || !this.stationMotion) return
    const store = useTrainStore.getState()
    const wrappedS =
      ((this.stationMotion.s % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) %
      GLOBAL_LOOP_LENGTH_M
    savePersistedJourneyProgress({
      routeDistanceM: wrappedS,
      boston: this.stationMotion.bostonProgress(),
      ...(this.stationMotion.heading < 0 ? { goesBack: true as const } : {}),
      visitedStationIds: store.visitedStationIds,
      backgroundTrack: store.radioChannel
    })
  }

  private setupResizeAndShortcuts(): void {
    const { signal } = this.abortController
    const onViewportResize = () => this.applyDisplayResolution()
    window.addEventListener('resize', onViewportResize, { signal })
    window.addEventListener('orientationchange', onViewportResize, { signal })
    window.visualViewport?.addEventListener('resize', onViewportResize, { signal })
    this.canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault()
        console.warn('[Chill Window] WebGL context lost; awaiting restore')
      },
      { signal }
    )
    this.canvas.addEventListener(
      'webglcontextrestored',
      () => {
        this.applyDisplayResolution()
      },
      { signal }
    )
    window.addEventListener('beforeunload', () => this.persistJourneySnapshot(), { signal })
    window.addEventListener('pagehide', () => this.persistJourneySnapshot(), { signal })
    document.addEventListener(
      'visibilitychange',
      () => {
        this.setBackgroundPaused(document.hidden)
      },
      { signal }
    )

    window.addEventListener(
      'keydown',
      (e) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
        const s = useTrainStore.getState()
        if (e.isComposing || e.ctrlKey || e.metaKey || (e.target instanceof HTMLElement && e.target.isContentEditable)) return
        if (!this.rideActive) return
        const action = resolveShortcutAction(e)
        if (action === 'cabin-light' || action === 'cabin-tea' || action === 'cabin-journal' ||
            action === 'cabin-shade' || action === 'cabin-cove') {
          if (e.repeat || e.altKey || this.backgroundPaused ||
              s.activeDrawer !== 'none' || s.viewpointFadeActive || s.cameraMode !== 'window') return
          this.handleCabinInteraction({
            'cabin-light': 'lamp', 'cabin-tea': 'tea', 'cabin-journal': 'journal',
            'cabin-shade': 'curtain', 'cabin-cove': 'stove'
          }[action] as InteractiveCabinKind)
          return
        }
        if (action === 'close-overlay') {
          if (s.activeDrawer !== 'none') s.setActiveDrawer('none')
        } else if (s.activeDrawer === 'route' || s.activeDrawer === 'journal') {
          return
        } else if (action === 'view-window') s.setCameraMode('window')
        else if (action === 'view-exterior') s.setCameraMode('exterior')
        else if (action === 'seat-prev') s.actions.cycleSeat?.(-1)
        else if (action === 'seat-next') s.actions.cycleSeat?.(1)
        else if (action === 'recenter') s.actions.resetCamera?.()
      },
      { signal }
    )
  }

  private syncTelemetryToStore(): void {
    const snap = this.stationMotion.getSnapshot()
    const biome = sampleBiomeAt(snap.s)
    const loc = this.locationAt(snap.s)
    const landform = sampleLandformWeights(snap.s, -35)
    const settlement = sampleSettlementDensity(snap.s)
    const store = useTrainStore.getState()

    if (this.seatLabelsReversed !== this.consist.reversed) {
      this.syncSeatMetadata(store.activeCarriage, store.activeSeatIndex)
    }
    if (loc.currentLeg !== this.lastLegIndex) {
      this.lastLegIndex = loc.currentLeg
      store.illuminatePlace(5500)
    }

    const smp = this.spline.sampleLocal(snap.s)
    const etaSec = stationEtaSeconds(snap, store.targetCruiseKmh)
    const local = this.stationMotion.bostonDeparture
    const portland = this.portlandMotion
    const geo = portland?.portlandRoute.geo(this.surveyAt(snap.s)) ?? (local ? bostonGeo(this.surveyAt(snap.s)) : loc)
    const traveled = local && !portland ? SOUTH_S - snap.s : snap.s - this.initialStartS + 2 * this.stationMotion.backM
    const totalJourneyKm = Math.max(0, Math.round(traveled / 100) / 10)
    if (store.bostonDeparture !== local) useTrainStore.setState({ bostonDeparture: local })

    store.updateTelemetry({
      timeOfDay: this.lastClimate.localCivilTime,
      localTimeLabel: this.lastClimate.localTimeLabel,
      localZoneLabel: this.lastClimate.localZoneLabel,
      ianaTimeZone: this.lastClimate.ianaTimeZone,
      timezoneOffsetHours: this.lastClimate.timezoneOffsetHours,
      daylightFactor: this.atmosphere.daylightFactor,
      weather: this.lastClimate.dominantWeather,
      temperatureC: this.lastClimate.temperatureC,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      speedKmh: Math.round(snap.speedKmh),
      distanceM: Math.round(snap.s),
      totalJourneyKm,
      stationPhase: snap.phase,
      serviceEnded: this.stationMotion.atServiceEnd(),
      stationHold: snap.hold,
      legLoadingPercent: this.stationMotion.waitsForLeg() ? this.worldStreamer.legDownload.percent : null,
      dwellRemainingSec: Math.ceil(snap.dwellRemainingSec),
      currentBiomeId: biome.primary.id,
      currentRegionSubtitle: loc.corridorStation.corridorSubtitle,
      currentCountry: loc.activeCountry,
      currentRegionId: loc.corridorStation.region,
      currentLegIndex: portland ? portland.legIndex : local ? SOUTH - 1 : loc.currentLeg,
      currentStationStyle: loc.nearestStation.stationStyle,
      latitudeDeg: geo.lat,
      longitudeDeg: geo.lon,
      activeLandformLabel: formatActiveLandformLabel(landform),
      settlementZone: settlement.zone,
      nextStationName: snap.nextStation.name,
      nextStationDistanceM: Math.round(snap.distanceToNextStationM),
      nextStationEtaSec: this.stationMotion.fixedEtaSec() ?? (portland ? Math.ceil(portland.secondsToDestination())
        : local ? bostonEta(snap.s, snap.nextStation.stopS, snap.speedMs, store.targetCruiseKmh) : etaSec),
      currentStationName: snap.currentStation?.name ?? null,
      inTunnel: smp.tunnelFactor > 0.45,
      cameraPannedAway: this.cameraRig.isWindowPannedAway()
    })

    const nextStreaming = this.resolveStreamingStatus()
    const prevStreaming = store.streamingStatus
    if (
      (nextStreaming?.active ?? false) !== (prevStreaming?.active ?? false) ||
      (nextStreaming?.label ?? '') !== (prevStreaming?.label ?? '')
    ) {
      store.setStreamingStatus(nextStreaming)
    }
  }

  private resolveStreamingStatus(): { active: boolean; label: string } | null {
    if (this.streamingOverrideForTest !== undefined) {
      return this.streamingOverrideForTest
    }
    const packs = stationPacksIfReady()
    const surr = this.worldStreamer.getStationSurroundingsDiagnostics()
    if (surr) {
      const activeStation = surr.stations.find(
        (st) => st.state === 'loading' || st.state === 'building' || st.state === 'compiling'
      )
      if (activeStation) {
        const displayName = packs?.entry(activeStation.id)?.name ?? activeStation.id
        return { active: true, label: displayName }
      }
    }
    const packDiag = packs?.diagnostics()
    if (packDiag) {
      const fetchingPack = packDiag.packs.find((p) => p.state === 'fetching')
      if (fetchingPack) {
        const displayName = packs?.entry(fetchingPack.id)?.name ?? fetchingPack.id
        return { active: true, label: displayName }
      }
    }
    if (this.worldStreamer.sceneryChunksLoading()) {
      return { active: true, label: 'Scenery' }
    }
    if (this.stationMotion.waitsForLeg()) {
      return { active: true, label: `Loading ${this.worldStreamer.legDownload.percent}%` }
    }
    if (this.stationMotion.phase === 'dwelling' && this.worldStreamer.sceneryPending()) {
      return { active: true, label: 'Scenery' }
    }
    return null
  }

  private updateLegDownload(): void {
    const motion = this.stationMotion, leg = this.worldStreamer.legDownload
    const id = (index: number) => getStationDescriptor(Math.max(1, index)).stationId
    leg.update(id(motion.stopBefore()), motion.getNextStation().stationId, id(motion.stopAfterNext()), motion.phase === 'dwelling')
    motion.legReady = leg.ready
  }

  /** The sounds that belong to one moment of the ride, with or without a picture. */
  private playRideEvents(events: StationMotionEvents): void {
    if (events.departureCallFor) this.soundscape.playDepartureCall()
    if (events.doorsClosingFor) this.soundscape.playDoorsClose()
    const rolling = this.stationMotion.speedMs > 0
    if (this.wasRolling !== null && rolling !== this.wasRolling) this.soundscape.playAirBrakeRelease(rolling ? 0.09 : 0.12)
    this.wasRolling = rolling
  }

  private fillAudioMotion(snap: StationMotionSnapshot, loc: GlobalLocationSample, track: SplineSample): TrainAudioMotion {
    const audioMotion = this.audioMotionScratch
    audioMotion.train = useTrainStore.getState().playerTrain
    audioMotion.branch = this.stationMotion.bostonDeparture
    audioMotion.country = audioMotion.branch ? 'USA' : loc.activeCountry
    this.readRailAudioLocation(loc, audioMotion)
    audioMotion.speedRatio = Math.min(1, snap.speedMs / (200 / 3.6))
    audioMotion.acceleration = snap.accelerationMs2
    audioMotion.weather = this.lastClimate.dominantWeather
    audioMotion.tunnelFactor = track.tunnelFactor
    audioMotion.tunnelStyle = track.tunnelStyle
    audioMotion.stoveLit = useTrainStore.getState().stoveLit
    audioMotion.stationPhase = snap.speedMs === 0 ? this.stationMotion.phase : snap.phase
    audioMotion.speedKmh = snap.speedKmh
    audioMotion.tractionEffort = snap.tractionEffort
    audioMotion.isCoasting = snap.isCoasting
    audioMotion.dragDecelMps2 = snap.dragDecelMps2
    audioMotion.gradePct = snap.gradePct
    // A measured line has its bridges in the crossing data, not in `viaductFactor`. A bridge counts in full from 60 m.
    const bridgeM = this.stationMotion.bostonDeparture ? 0 : bridgeUnderLine(snap.s)
    audioMotion.viaductFactor = Math.max(track.viaductFactor, Math.min(1, Math.max(0, (bridgeM - 15) / 45)))
    audioMotion.snowShedFactor = track.snowShedFactor
    audioMotion.distanceToNextStationM = snap.distanceToNextStationM
    // The branch reverses away from the platforms. Its world s belongs to another line.
    audioMotion.stationDistanceM = audioMotion.branch
      ? snap.currentStation ? Math.abs(snap.s - snap.currentStation.stopS) : snap.distanceToNextStationM
      : this.stationMotion.distanceToNearestStop()
    audioMotion.curvature = track.curvature
    audioMotion.trainHeadingRad = track.heading + (this.spline.heading < 0 ? Math.PI : 0)
    // The borders of the USA and Canada have no overhead line. The game slows the train there, but nothing loses power.
    audioMotion.neutralSection = snap.inNeutralSection &&
      (inPhaseBreak(snap.s) || (audioMotion.country !== 'USA' && audioMotion.country !== 'Canada'))
    return audioMotion
  }

  /** Without a picture the ride goes on in short steps, so that each sound still comes at its moment. */
  private rideWithoutPicture(seconds: number, onVisitedStation: (stationId: string) => void): void {
    for (let left = seconds; left > 0.001; left -= 0.1) {
      const events = this.stationMotion.step(Math.min(0.1, left))
      if (events.arrivedAtStation && (!this.stationMotion.bostonDeparture || this.portlandMotion)) onVisitedStation(events.arrivedAtStation.stationId)
      this.playRideEvents(events)
    }
  }

  private stepBackgroundMotion(): void {
    if (this.disposed || this.freezeMotionForTest || !this.rideActive) return
    const nowMs = Date.now()
    const elapsedSec = Math.max(0, (nowMs - this.backgroundPausedAtMs) / 1000)
    this.backgroundPausedAtMs = nowMs
    if (elapsedSec <= 0.01) return

    const store = useTrainStore.getState()
    if (this.stationMotion.targetCruiseKmh !== store.targetCruiseKmh) {
      this.stationMotion.setTargetCruiseKmh(store.targetCruiseKmh)
    }
    if (this.stationMotion.trainModelId !== store.playerTrain) {
      this.stationMotion.setTrainModelId(store.playerTrain)
    }
    this.stationMotion.setFixedKmh(store.fixedSpeedKmh)
    this.updateLegDownload()
    const visited = (stationId: string) => store.recordVisitedStation(stationId)
    if (elapsedSec <= BACKGROUND_LIVE_GAP_SEC) this.rideWithoutPicture(elapsedSec, visited)
    else {
      advanceMotionInBackground(this.stationMotion, elapsedSec, visited)
      this.wasRolling = this.stationMotion.speedMs > 0
    }
    if (!this.freezeTimeForTest) {
      this.elapsed += elapsedSec
    }
    const snap = this.stationMotion.getSnapshot()
    const loc = this.locationAt(snap.s)
    if (this.spline.portland === (this.portlandMotion?.portlandRoute ?? null)) {
      this.spline.heading = this.stationMotion.heading
      const audioMotion = this.fillAudioMotion(snap, loc, this.spline.sampleLocal(snap.s))
      audioMotion.doorOpenProgress = snap.doorsOpen ? 1 : 0
      audioMotion.passing = undefined
      audioMotion.switchHit = 0
      this.soundscape.update(audioMotion)
    }
    const landform = sampleLandformWeights(snap.s, -35)
    this.lastClimate = this.climateClock.step(elapsedSec, loc, landform)
    updateSeasonUniforms(this.lastClimate.season)
    this.syncTelemetryToStore()
  }

  private setBackgroundPaused(paused: boolean): void {
    if (this.disposed) return
    if (this.backgroundPaused === paused) return
    if (paused && this.loadingPlace) {
      if (this.worldReady) {
        this.stopTick()
        this.scheduleTick()
      }
      return
    }
    this.backgroundPaused = paused
    const store = useTrainStore.getState()

    if (paused) {
      this.stopTick()
      this.backgroundPausedAtMs = Date.now()
      this.backgroundStartS = this.stationMotion.s

      // Default backgroundAudioEnabled is ON; only silence if user disabled background audio
      if (!store.backgroundAudioEnabled && !store.audioMuted && !this.audioControl.forceMuted) {
        this.soundscape.setMuted(true)
        this.audioSuspendedForBackground = true
      }

      if (this.backgroundTimerId === null) {
        this.backgroundTimerId = window.setInterval(() => {
          if (!this.backgroundPaused || this.disposed) return
          this.stepBackgroundMotion()
        }, BACKGROUND_TICK_MS)
      }

      this.persistJourneySnapshot()
      store.setBackgroundPaused(true)
    } else {
      if (this.backgroundTimerId !== null) {
        window.clearInterval(this.backgroundTimerId)
        this.backgroundTimerId = null
      }
      this.stepBackgroundMotion()

      if (this.audioSuspendedForBackground) {
        this.audioSuspendedForBackground = false
        if (!this.jumpSettle && !store.audioMuted && !this.audioControl.forceMuted) {
          this.soundscape.setMuted(false)
        }
      }

      const movedWhileHidden = Math.abs(this.stationMotion.s - this.backgroundStartS)
      if (movedWhileHidden > 25) {
        this.syncAfterJump(true, false)
        this.persistJourneySnapshot()
      } else if (this.rideActive) {
        this.syncTelemetryToStore()
      }

      // Reset frame clock on tab return so dt clamps cleanly with zero physics jump or audio burst
      this.lastFrameMs = performance.now()
      this.frameLimiter.reset()
      store.setBackgroundPaused(false)
      if (!this.rafId) {
        this.rafId = requestAnimationFrame(this.tick)
      }
    }
  }

  /** The curtain covers a place that still loads. */
  private get loadingPlace(): boolean {
    const jump = this.jumpSettle
    return jump ? !jump.ready && !jump.failed : !this.bootRevealed
  }

  /** Frames stop in a hidden page and slow down in a covered one. Loading must go on in both. */
  private scheduleTick(): void {
    if (this.loadingPlace) {
      if (document.hidden) {
        this.hiddenTick.port1.onmessage = () => this.tick(performance.now())
        this.hiddenTick.port2.postMessage(null)
        return
      }
      this.tickTimer = window.setTimeout(() => {
        cancelAnimationFrame(this.rafId)
        this.tick(performance.now())
      }, 100)
    }
    this.rafId = requestAnimationFrame(this.tick)
  }

  private gpuSampleIn = 0

  /** The time until the GPU is done with this frame. The browser says so for WebGPU only. */
  private sampleGpu(): void {
    const device = (this.renderer.backend as { device?: { queue: { onSubmittedWorkDone(): Promise<unknown> } } }).device
    if (!device || --this.gpuSampleIn > 0) return
    this.gpuSampleIn = GPU_SAMPLE_FRAMES
    const from = performance.now()
    void device.queue.onSubmittedWorkDone().then(() => this.frameLimiter.noteGpu(performance.now() - from), () => {})
  }

  private stopTick(): void {
    cancelAnimationFrame(this.rafId)
    window.clearTimeout(this.tickTimer)
    this.hiddenTick.port1.onmessage = null
    this.rafId = 0
  }

  private tick = (nowMs: number): void => {
    window.clearTimeout(this.tickTimer)
    if (this.disposed || this.backgroundPaused) return
    this.scheduleTick()
    if (!document.hidden && !this.frameLimiter.shouldRender(nowMs)) return

    const tickStartMs = performance.now()
    const rawDeltaMs = Math.max(0.01, nowMs - this.lastFrameMs)
    const dt = Math.min(0.05, Math.max(0.001, rawDeltaMs / 1000))
    this.lastFrameMs = nowMs
    if (!this.freezeTimeForTest) this.elapsed += this.fixedStepElapsedForTest ? TEST_STEP_S : dt

    const store = useTrainStore.getState()

    if (this.stationMotion.targetCruiseKmh !== store.targetCruiseKmh) {
      this.stationMotion.setTargetCruiseKmh(store.targetCruiseKmh)
    }
    if (this.stationMotion.trainModelId !== store.playerTrain) {
      this.stationMotion.setTrainModelId(store.playerTrain)
    }
    this.stationMotion.setFixedKmh(store.fixedSpeedKmh)

    // Keep the entry platform and saved journey stationary until the rider commits.
    const tMotion0 = performance.now()
    this.updateLegDownload()
    const events = this.stationMotion.step(this.freezeMotionForTest || !this.bootRevealed || !this.rideActive ? 0 : dt)
    this.spline.heading = this.stationMotion.heading
    if (events.approachingStation) {
      store.showToast(`Approaching ${events.approachingStation.name}`)
      store.illuminatePlace(5500)
    }
    if (events.arrivedAtStation) {
      if (!this.stationMotion.bostonDeparture || this.portlandMotion) store.recordVisitedStation(events.arrivedAtStation.stationId)
      store.showToast(this.stationMotion.atServiceEnd() ? 'End of route · Choose a station in the Itinerary' : `Arrived at ${events.arrivedAtStation.name}`)
      store.illuminatePlace(6000)
    }
    this.playRideEvents(events)
    if (events.departedFromStation) {
      store.showToast(`Departing ${events.departedFromStation.name}`)
    }

    if (this.spline.follow(this.stationMotion)) {
      const { s } = this.stationMotion
      this.portlandLeg = this.spline.portland?.leg ?? null
      this.lastRealTrackVersion = realTrackVersion()
      this.appliedNearRealTracks = this.loadedNearRealTracksKey(s)
      this.worldStreamer.rebuildAround(s, this.cameraRig.camera)
      this.valleyMist.rebuildAround(s)
    } else if (this.portlandMotion && this.portlandMotion.portlandRoute.leg !== this.portlandLeg) {
      if (this.portlandMotion.portlandRoute.nearFork()) this.portlandLeg = this.portlandMotion.portlandRoute.leg
      else this.syncAfterJump()
    }
    const snap = this.stationMotion.getSnapshot()

    // If a streamed track.bin landed after a synchronous jump into its zone, rebase the spline onto the real line.
    if (realTrackVersion() !== this.lastRealTrackVersion) {
      this.lastRealTrackVersion = realTrackVersion()
      const nearLoaded = this.loadedNearRealTracksKey(snap.s)
      if (nearLoaded !== this.appliedNearRealTracks) {
        this.appliedNearRealTracks = nearLoaded
        if (nearLoaded) {
          this.spline.rebaseToS(snap.s)
          this.spline.recenterOriginImmediate(snap.s)
          this.worldStreamer.rebuildAround(snap.s)
          this.stationManager.rebuildAround(snap.s)
          this.valleyMist.rebuildAround(snap.s)
        }
      }
    }

    // 2. Seamless floating-origin recentering so world render coordinates stay small forever
    const originDelta = this.bladeGrass
      ? this.bladeGrass.gateOriginShift(this.spline, snap.s)
      : this.spline.recenterOriginIfNeeded(snap.s)
    if (originDelta) {
      this.bladeGrass?.applyOriginShift(originDelta)
      this.worldStreamer.applyOriginShift(originDelta)
      this.stationManager.applyOriginShift(originDelta)
      this.valleyMist.applyOriginShift(originDelta)
      this.cameraRig.applyOriginShift(originDelta)
      this.atmosphere.csmShadowNode.forceUpdateAllCascades()
    }
    const tMotion1 = performance.now()

    // 3. Planetary Solar Clock, Regional Stochastic Weather, Atmosphere, IBL, Fog & Dynamic Bloom
    const focusSmp = this.spline.sampleLocal(snap.s)
    const locNow = this.locationAt(snap.s)
    const landformNow = sampleLandformWeights(snap.s, -35)
    this.lastClimate = this.climateClock.step(dt, locNow, landformNow)
    updateSeasonUniforms(this.lastClimate.season)
    this.atmosphere.uFarRelief.value = legScapeShare(focusSmp.s)
    this.atmosphere.update(
      this.elapsed,
      this.lastClimate.localSolarTime,
      this.lastClimate.dominantWeather,
      focusSmp.pos,
      this.lastClimate.snowCover,
      this.lastClimate.auroraBoost,
      this.lastClimate.latDeg,
      this.lastClimate.marshHumidity,
      this.lastClimate.weatherMix,
      this.lastClimate.wetness,
      this.lastClimate.dayOfYear,
      dt
    )
    this.syncPostProcessAtmosphere()

    const extLum = this.computeExteriorLuminance(focusSmp.tunnelFactor)
    const tAtm1 = performance.now()

    // 4. Update 16-car articulated consist, bogies, cutaway, sliding doors, props & dynamic interior-to-exterior lighting
    const activeProfile = this.getActiveViewpointProfile()
    const renderedCameraMode = resolveCameraModeForProfile(activeProfile.id)
    this.pidRouteScratch.bostonDeparture = this.stationMotion.bostonDeparture
    this.pidRouteScratch.currentStationIndex = snap.currentStation?.index ?? null
    this.pidRouteScratch.nextStationIndex = snap.nextStation.index
    this.pidRouteScratch.heading = this.stationMotion.heading
    this.pidRouteScratch.nextStationDistanceM = snap.distanceToNextStationM
    this.pidRouteScratch.speedMs = snap.speedMs
    this.pidRouteScratch.localSolarTime = this.lastClimate.localCivilTime
    this.pidRouteScratch.phase = snap.phase
    this.pidRouteScratch.rideMin = this.portlandMotion && store.fixedSpeedKmh === null ? Math.ceil(this.portlandMotion.secondsToDestination() / 60) : undefined
    this.consist.setSky(this.atmosphere)
    this.consist.update(this.spline, snap.s, {
      dt,
      elapsed: this.elapsed,
      speedMs: snap.speedMs,
      accelerationMs2: snap.accelerationMs2,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      tunnelFactor: focusSmp.tunnelFactor,
      weather: this.lastClimate.dominantWeather,
      skyHorizon: this.atmosphere.skyHorizonColor,
      cameraMode: renderedCameraMode,
      viewpointProfile: activeProfile,
      cameraWorldPos: this.cameraRig.camera.position,
      camera: this.cameraRig.camera,
      lodState: this.renderFoundation.getLodState(),
      activeCarriage: store.activeCarriage,
      cabinLampsOn: store.cabinLampsOn,
      cabinPowerFactor: snap.borderPowerFactor,
      stoveLit: store.stoveLit,
      curtainsClosed: store.curtainsClosed,
      berthCurtainsClosed: store.berthCurtainsClosed,
      compartmentDoorOpen: store.compartmentDoorOpen,
      enabledProps: this.getEnabledPropsSet(store.enabledProps),
      radioPlaying: !store.audioMuted && store.radioVolume > 0.02,
      stationPhase: snap.phase,
      stationPlatformSide: (snap.currentStation ?? snap.nextStation).platformSide,
      doorsCommandOpen: snap.doorsOpen,
      pidRoute: this.pidRouteScratch
    })
    this.passingTrain.update(
      this.spline,
      snap.s,
      dt,
      snap.speedMs,
      snap.phase
    )
    const tTrain1 = performance.now()

    // 5. Update CameraRig (with terrain clearance & tunnel-envelope protection)
    this.cameraRig.update(
      dt,
      this.elapsed,
      this.consist,
      this.spline,
      snap.s,
      this.worldStreamer.unifiedSurface
    )
    this.atmosphere.uFogEye.value.copy(this.cameraRig.fogEye)
    this.atmosphere.uFogEyeBlend.value = this.cameraRig.fogEyeBlend
    uOutsideView.value += ((renderedCameraMode === 'exterior' ? 1 : 0) - uOutsideView.value) * (1 - Math.exp(-3 * dt))
    this.passingTrain.cullToCamera(this.cameraRig.camera)
    const rfState = this.syncRenderFoundation(renderedCameraMode, activeProfile)
    this.syncNearGroundVisibility(activeProfile)
    const tCam1 = performance.now()

    // 6. Stream infinite curved world chunks, weather-reactive wetness/snow & living stations
    const activeCarPose = this.consist.getActiveCarriageWorldPose(store.activeCarriage, store.activeSeatIndex)
    this.worldStreamer.update(snap.s, this.elapsed, {
      sunDir: this.atmosphere.sunDirection,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      sunColor: this.atmosphere.sunLightColor,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      snowLineM: this.lastClimate.snowLineM,
      trackElevationM: this.lastClimate.trackElevationM,
      seasonSnow: this.lastClimate.seasonSnow,
      temperatureC: this.lastClimate.temperatureC,
      auroraVisibility: this.atmosphere.auroraVisibility,
      cabinLampsOn: store.cabinLampsOn,
      cabinPowerFactor: snap.borderPowerFactor,
      focusPos: focusSmp.pos,
      speedMs: snap.speedMs,
      cameraMode: renderedCameraMode,
      cameraPos: this.cameraRig.camera.position,
      camera: this.cameraRig.camera,
      carriagePos: activeCarPose.cabinCenter,
      shadowPolicy: rfState.shadowPolicy,
      lodState: rfState.lodState
    })
    this.worldStreamer.forestLod.setLeaves(this.lastClimate.season.leaves)
    if (this.bladeGrass) {
      const season = this.nearGrassSeason
      season.snowCover = this.lastClimate.snowCover
      season.dry = this.lastClimate.season.grassDry
      season.dormant = this.lastClimate.season.grassDormant
      season.marsh = Math.min(1, landformNow.marsh * 1.6 + landformNow.riverForest * 0.65)
      season.steppe = Math.min(1, landformNow.steppe * 1.5)
      this.bladeGrass.update(this.elapsed, this.freezeTimeForTest ? 0 : dt, focusSmp.tangent, season)
    }
    const tWorld1 = performance.now()
    this.stationManager.update(
      snap.s,
      this.elapsed,
      this.atmosphere.daylightFactor,
      snap.phase,
      snap.nextStation.index,
      this.lastClimate.wetness,
      this.lastClimate.snowCover,
      this.lastClimate.localCivilTime
    )
    const tStation1 = performance.now()
    this.valleyMist.update(snap.s, this.elapsed, this.lastClimate.dominantWeather, {
      sunDir: this.atmosphere.sunDirection,
      sunColor: this.atmosphere.sunLightColor,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      daylightFactor: this.atmosphere.daylightFactor
    }, dt)
    const tMist1 = performance.now()

    // 7. Update pure native Web Audio soundscape & generative Focus Music (zero per-frame allocations)
    const audioMotion = this.fillAudioMotion(snap, locNow, focusSmp)
    audioMotion.cameraMode = renderedCameraMode
    audioMotion.doorOpenProgress = this.consist.getDoorDiagnostics().doorOpenProgress
    const view = this.cameraRig.camera.matrixWorld.elements
    audioMotion.viewHeadingRad = Math.atan2(-view[8], -view[10])
    const riderS = this.consist.carArcS(snap.s, this.consist.getCarriageIndex(store.activeCarriage))
    audioMotion.passing = this.passingTrain.encounterFor(riderS, renderedCameraMode === 'window' ? 0 : this.cameraRig.camera.position.distanceTo(activeCarPose.cabinCenter))
    audioMotion.switchHit = this.consist.switchHit
    this.soundscape.update(audioMotion)

    // 7b. Real passing-object aerodynamic Doppler impulses driven by live world geometry
    if (this.lastAudioS === null) {
      this.lastAudioS = snap.s
    } else {
      const prevS = this.lastAudioS
      const curS = snap.s
      const deltaS = curS - prevS
      this.lastAudioS = curS
      if (snap.speedMs >= 4.5 && deltaS > 0.01 && deltaS <= 120) {
        const speedIntensity = Math.min(1.25, 0.35 + (snap.speedKmh / 195) * 0.85)
        const isClosedBridge =
          focusSmp.viaductFactor > 0.35 &&
          (focusSmp.bridgeVariant === 'steel-truss' || focusSmp.bridgeVariant === 'cable-stayed')

        // Catenary masts aligned with WorldStreamer chunk masts (~60m spacing -> ~1.1s gentle flutter at 190 km/h)
        if (focusSmp.tunnelFactor < 0.25 && !isClosedBridge) {
          if (Math.floor((prevS - 15) / 60) !== Math.floor((curS - 15) / 60)) {
            this.soundscape.triggerPassingWhoosh('mast', speedIntensity)
          }
        }

        // Bridge / viaduct piers & truss portals
        if (focusSmp.viaductFactor > 0.32 && Math.floor(prevS / 42) !== Math.floor(curS / 42)) {
          this.soundscape.triggerPassingWhoosh('bridge', speedIntensity * 1.05)
        }

        // Alpine snow-shed rib portals
        if (focusSmp.snowShedFactor > 0.35 && Math.floor(prevS / 28) !== Math.floor(curS / 28)) {
          this.soundscape.triggerPassingWhoosh('bridge', speedIntensity * 0.92)
        }

        // Rural level-crossing gatehouses & road crossings
        const segIdx = getLegAtDistance(curS).segIndex
        const crossingS = getSegmentLevelCrossingS(segIdx)
        if (crossingS !== null && prevS < crossingS && curS >= crossingS) {
          this.soundscape.triggerPassingWhoosh('bridge', Math.max(0.82, speedIntensity))
        }

        // Station canopy bays while entering / passing / departing platforms
        const nearStation = getNearestStationAtDistance(curS).distanceM <= 85
        if (nearStation && Math.floor(prevS / 24) !== Math.floor(curS / 24)) {
          this.soundscape.triggerPassingWhoosh('canopy', speedIntensity * 0.88)
        }
      }
    }

    // 8. Throttled HUD telemetry sync (~6 Hz) + localStorage journey persistence (~5 s)
    const tStore0 = performance.now()
    this.telemetryTimer += dt
    if (this.telemetryTimer >= 0.16 && this.rideActive) {
      this.telemetryTimer = 0
      this.syncTelemetryToStore()
    }
    this.persistTimer += dt
    if (this.persistTimer >= 5.0) {
      this.persistTimer = 0
      this.persistJourneySnapshot()
    }
    const tStore1 = performance.now()

    // 9. Render frame via WebGPU/WebGL2 TSL RenderPipeline.
    // While the opaque initial loading screen is still building the start station kit, skip redundant
    // invisible 3D renders so StationSurroundings finishes 3-4x faster on mobile GPUs; once settled,
    // render all 3 steady frames before revealing the ride.
    const loading = this.loadingPlace, bootWork = !this.bootRevealed && !this.jumpSettle ? this.loadingWork(snap.s) : null, bootKit = bootWork?.station ?? null
    const boot = bootWork && this.bootGate.step(performance.now(), bootWork)
    if (bootKit?.terminalError) {
      store.setBootError('Boston South track 4 could not be loaded. Please retry.')
      this.stopTick()
      return
    }
    const bootSettled = boot === null || (boot.complete && !(this.stationMotion.bostonDeparture && bootKit!.pending))
    if (bootSettled && (!loading || !this.jumpSettle || this.jumpSettle.steady > 0)) {
      this.renderFrame()
    }
    const tRender1 = performance.now()

    if (!this.bootRevealed && bootKit) {
      this.bootSteadyFrames = bootSettled ? this.bootSteadyFrames + 1 : 0
      if (!bootSettled) {
        const pct = Math.max(store.loadingProgress, boot!.progress)
        const detail = this.curtainDetail(this.bootStartMs, bootKit.pending ? 'Building the start station' : 'Compiling station shaders')
        if (pct !== store.loadingProgress || detail) store.setLoadingProgress(pct, detail ?? store.loadingStatus, 'STATION SURROUNDINGS')
      }
      if (this.bootSteadyFrames >= 3) {
        this.revealBoot(this.stationMotion.bostonDeparture && snap.s === SOUTH_S
          ? 'Track 4 · Boarding open' : 'Platform 01 · Boarding open')
        if (document.hidden) this.setBackgroundPaused(true)
      }
    }
    if (this.jumpSettle) this.stepJumpSettle(snap.s)
    this.worldStreamer.setCovered(this.loadingPlace)
    this.frameLimiter.noteFrame(nowMs, tRender1 - tickStartMs, !loading)
    setFrameMs(this.frameLimiter.frameMs)
    if (!loading) this.sampleGpu()

    const renderInfo = this.renderer.info.render as {
      drawCalls?: number
      calls?: number
      triangles?: number
    }
    const memInfo = this.renderer.info.memory as {
      geometries?: number
      textures?: number
    }
    if (this.perfSamples.length === 0) {
      this.perfMemStart = {
        geometries: memInfo.geometries ?? 0,
        textures: memInfo.textures ?? 0
      }
    }
    if (this.perfSamples.length >= 600) {
      this.perfSamples.shift()
    }
    this.perfSamples.push({
      timestampMs: tRender1,
      frameDeltaMs: rawDeltaMs,
      cpuTotalMs: tRender1 - tickStartMs,
      motionMs: tMotion1 - tMotion0,
      atmosphereMs: tAtm1 - tMotion1,
      trainMs: tTrain1 - tAtm1,
      cameraMs: tCam1 - tTrain1,
      worldStreamMs: tWorld1 - tCam1,
      concentricTerrainMs: this.worldStreamer.lastTimings.concentricTerrainMs,
      forestLodMs: this.worldStreamer.lastTimings.forestLodMs,
      groundCoverMs: this.worldStreamer.lastTimings.groundCoverMs,
      chunkRebuildMs: this.worldStreamer.lastTimings.chunkRebuildMs,
      stationMs: tStation1 - tWorld1,
      valleyMistMs: tMist1 - tStation1,
      reactStoreMs: tStore1 - tStore0,
      renderSubmitMs: tRender1 - tStore1,
      trainS: Math.round(snap.s * 10) / 10,
      cameraMode: store.cameraMode,
      geometries: memInfo.geometries ?? 0,
      textures: memInfo.textures ?? 0,
      triangles: renderInfo.triangles ?? 0,
      drawCalls: renderInfo.drawCalls ?? renderInfo.calls ?? 0
    })
  }

  private applyTestClimateImmediate(ease = false): void {
    const s = useTrainStore.getState()
    const snap = this.stationMotion.getSnapshot()
    const smp = this.spline.sampleLocal(snap.s)
    const loc = this.locationAt(snap.s)
    const landform = sampleLandformWeights(snap.s, -35)
    this.lastClimate = this.climateClock.step(0, loc, landform)
    updateSeasonUniforms(this.lastClimate.season)
    this.atmosphere.uFarRelief.value = legScapeShare(smp.s)
    this.atmosphere.update(
      Math.max(0.016, this.elapsed),
      this.lastClimate.localSolarTime,
      this.lastClimate.dominantWeather,
      smp.pos,
      this.lastClimate.snowCover,
      this.lastClimate.auroraBoost,
      this.lastClimate.latDeg,
      this.lastClimate.marshHumidity,
      this.lastClimate.weatherMix,
      this.lastClimate.wetness,
      this.lastClimate.dayOfYear,
      ease ? 0 : undefined
    )
    this.syncPostProcessAtmosphere()
    const extLum = this.computeExteriorLuminance(smp.tunnelFactor)
    const pose = this.consist.getActiveCarriageWorldPose(s.activeCarriage, s.activeSeatIndex)
    this.worldStreamer.update(snap.s, this.elapsed, {
      sunDir: this.atmosphere.sunDirection,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      sunColor: this.atmosphere.sunLightColor,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      snowLineM: this.lastClimate.snowLineM,
      trackElevationM: this.lastClimate.trackElevationM,
      seasonSnow: this.lastClimate.seasonSnow,
      temperatureC: this.lastClimate.temperatureC,
      auroraVisibility: this.atmosphere.auroraVisibility,
      cabinLampsOn: s.cabinLampsOn,
      cabinPowerFactor: snap.borderPowerFactor,
      focusPos: smp.pos,
      cameraMode: s.cameraMode,
      cameraPos: this.cameraRig.camera.position,
      camera: this.cameraRig.camera,
      carriagePos: pose.cabinCenter
    })
    this.stationManager.update(
      snap.s,
      this.elapsed,
      this.atmosphere.daylightFactor,
      snap.phase,
      snap.nextStation.index,
      this.lastClimate.wetness,
      this.lastClimate.snowCover,
      this.lastClimate.localCivilTime
    )
    this.valleyMist.update(snap.s, this.elapsed, this.lastClimate.dominantWeather, {
      sunDir: this.atmosphere.sunDirection,
      sunColor: this.atmosphere.sunLightColor,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      daylightFactor: this.atmosphere.daylightFactor
    }, ease ? 0 : undefined)
    // Settle headlamps & interior glow cleanly for immediate visual inspection
    for (let i = 0; i < 6; i++) {
      this.consist.update(this.spline, snap.s, {
        dt: 0.25,
        elapsed: this.elapsed,
        speedMs: snap.speedMs,
        accelerationMs2: snap.accelerationMs2,
        daylightFactor: this.atmosphere.daylightFactor,
        exteriorLuminance: extLum,
        wetness: this.lastClimate.wetness,
        tunnelFactor: smp.tunnelFactor,
        weather: this.lastClimate.dominantWeather,
        skyHorizon: this.atmosphere.skyHorizonColor,
        cameraMode: s.cameraMode,
        cameraWorldPos: this.cameraRig.camera.position,
        activeCarriage: s.activeCarriage,
        cabinLampsOn: s.cabinLampsOn,
        cabinPowerFactor: snap.borderPowerFactor,
        stoveLit: s.stoveLit,
        curtainsClosed: s.curtainsClosed,
        enabledProps: this.getEnabledPropsSet(s.enabledProps),
        radioPlaying: !s.audioMuted && s.radioVolume > 0.02,
        stationPhase: snap.phase,
        stationPlatformSide: (snap.currentStation ?? snap.nextStation).platformSide,
        doorsCommandOpen: snap.doorsOpen,
        pidRoute: {
          currentStationIndex: snap.currentStation?.index ?? null,
          bostonDeparture: this.stationMotion.bostonDeparture,
          nextStationIndex: snap.nextStation.index,
          nextStationDistanceM: snap.distanceToNextStationM,
          speedMs: snap.speedMs,
          localSolarTime: this.lastClimate.localSolarTime,
          phase: snap.phase
        }
      })
    }
    this.syncTelemetryToStore()
    this.renderFrame()
  }

  private syncRenderFoundation(cameraMode: CameraMode, viewpointProfile?: ViewpointProfile) {
    const cameraDistanceM = this.cameraRig.getCameraDistanceToTarget()
    return this.renderFoundation.update({
      camera: this.cameraRig.camera,
      cameraDistanceM,
      trackY: this.spline.sampleLocal(this.stationMotion.getSnapshot().s).pos.y,
      cameraMode,
      viewpointProfile: viewpointProfile ?? this.getActiveViewpointProfile(),
      csmShadowNode: this.atmosphere.csmShadowNode
    })
  }

  private exposeLocalDebugControls(create: typeof createDebugControls): void {
    if (!import.meta.env.DEV) return
    const handle = window.__CHILL_WINDOW_ENGINE__!
    const readDisplay = (): DebugDisplays => ({
      forest: this.worldStreamer.forestLod.group.visible,
      terrain: this.worldStreamer.concentricTerrain.group.visible,
      groundCover: this.worldStreamer.groundCover.group.visible,
      train: this.consist.group.visible,
      stations: this.stationManager.group.visible,
      valleyMist: this.valleyMist.group.visible,
      shadows: this.renderer.shadowMap.enabled && this.atmosphere.sunLight.castShadow,
      postProcess: !this.debugDisablePostProcess
    })
    const defaults = readDisplay()
    const applyClimate = (patch: ClimateTestOverride | null) => {
      this.climateClock.setOverride(null)
      if (patch && Object.keys(patch).length) this.climateClock.setOverride(patch)
      this.applyTestClimateImmediate()
      // Climate refreshes the consist; preserve the active profile's visibility contract.
      this.startViewpointTransition(this.activeViewpointProfileId, true)
    }
    window.__chillControls = create({
      read: () => {
        const s = useTrainStore.getState()
        const override = this.climateClock.getOverride()
        return {
          ready: s.ready,
          view: this.activeViewpointProfileId,
          carriage: s.activeCarriage,
          seat: { index: s.activeSeatIndex, label: s.activeSeatLabel, available: [...s.seatLabels] },
          display: readDisplay(),
          time: {
            solarHour: this.lastClimate.localSolarTime, civilHour: this.lastClimate.localCivilTime,
            label: this.lastClimate.localTimeLabel, zone: this.lastClimate.ianaTimeZone,
            override: override?.localSolarTime ?? null
          },
          weather: { current: this.lastClimate.dominantWeather, override: override?.weather ?? null },
          speed: { current: this.stationMotion.speedMs * 3.6, override: s.fixedSpeedKmh },
          frameRate: this.frameLimiter.state
        }
      },
      seats: (carriage) => this.consist.getCarriageSeats(carriage).map((seat) => seatLabel(seat, this.consist.reversed)),
      view: (view) => this.startViewpointTransition(view, true),
      carriage: (carriage) => {
        handle.setCarriage(carriage, true)
        this.startViewpointTransition(this.activeViewpointProfileId, true)
      },
      seat: (index) => handle.setSeatIndex(index, true),
      display: (flags) => { handle.setDebugIsolation(flags); this.renderFrame() },
      time: (hour) => {
        const patch = this.climateClock.getOverride() ?? {}
        delete patch.localSolarTime
        delete patch.freezeClock
        if (hour !== null) { patch.localSolarTime = hour; patch.freezeClock = true }
        applyClimate(patch)
      },
      weather: (weather) => {
        const patch = this.climateClock.getOverride() ?? {}
        delete patch.weather
        // Weather-specific wetness/snow overrides must not survive return to regional weather.
        delete patch.wetness
        delete patch.snowCover
        if (weather !== null) patch.weather = weather
        applyClimate(patch)
      },
      speed: (kmh) => useTrainStore.getState().setFixedSpeedKmh(kmh),
      reset: () => {
        useTrainStore.getState().setFixedSpeedKmh(null)
        this.debugSkipRender = false
        handle.setDebugIsolation(defaults)
        handle.setCarriage('lounge', true)
        handle.setSeatIndex(0, true)
        applyClimate(null)
        this.startViewpointTransition('window', true)
      }
    })
  }

  private exposeDebugCamera(create: typeof createDebugCamera): void {
    const look = new THREE.Vector3()
    const toMode = (mode: CameraMode) => {
      this.cancelPendingViewpointFade()
      this.activeViewpointProfileId = resolveViewpointProfileId(mode)
      useTrainStore.getState().setViewpointFadeActive(false)
      useTrainStore.getState().setActiveViewpointProfile(this.activeViewpointProfileId)
      this.suppressNextCameraModeSub = true
      useTrainStore.getState().setCameraMode(mode)
      this.suppressNextCameraModeSub = false
    }
    window.__chillDebug = {
      camera: create({
        trainS: () => this.stationMotion.getSnapshot().s,
        originOffset: () => this.spline.originOffset,
        sampleLocal: (s) => this.spline.sampleLocal(s),
        terrainY: (x, z) =>
          this.worldStreamer.unifiedSurface.sampleTerrainHeight(x + this.spline.originOffset.x, z + this.spline.originOffset.z),
        apply: (eye, target, fov, follow) => {
          toMode('exterior')
          const trainPos = this.spline.sampleLocal(this.stationMotion.getSnapshot().s).pos
          this.cameraRig.setDebugPose(eye, target, fov, follow, trainPos)
          this.syncRenderFoundation('exterior')
        },
        toWindow: () => useTrainStore.getState().setCameraMode('window'),
        read: () => ({
          eye: this.cameraRig.camera.position,
          target: this.cameraRig.getDebugLook(look),
          fov: this.cameraRig.camera.fov,
          mode: useTrainStore.getState().cameraMode
        })
      })
    }
  }

  private exposeDiagnosticsHandle(): void {
    const handle: ChillWindowEngineHandle = {
      getPipelineWarmupDiagnostics: () => this.pipelineWarmup,
      getNearGrassStatsForTest: () => this.bladeGrass?.getStats() ?? (this.bladeGrassError ? { error: this.bladeGrassError } : null),
      getVisualDiagnostics: () => {
        const s = useTrainStore.getState()
        const snap = this.stationMotion.getSnapshot()
        const biome = sampleBiomeAt(snap.s)
        const renderInfo = this.renderer.info.render as {
          drawCalls?: number
          calls?: number
          triangles?: number
        }
        const memInfo = this.renderer.info.memory as {
          geometries?: number
          textures?: number
        }
        const drawCalls = renderInfo.drawCalls ?? renderInfo.calls ?? 0
        return {
          backend: this.backendLabel,
          dpr: this.renderer.getPixelRatio(),
          viewport: [window.innerWidth, window.innerHeight],
          msaaSamples: this.pipelineMsaaSamples,
          fxaaActive: this.pipelineFxaaActive,
          bloomActive: Boolean(this.bloomNode),
          gtaoActive: this.pipelineGtaoActive,
          envBakeDurationMs: this.atmosphere.envBakeDurationMs,
          iblState: { ...this.atmosphere.activeIblState },
          csmDiagnostics: this.atmosphere.getCsmDiagnostics(),
          cameraMode: s.cameraMode,
          activeCarriage: s.activeCarriage,
          trainS: Math.round(snap.s * 10) / 10,
          speedKmh: Math.round(snap.speedKmh * 10) / 10,
          stationPhase: snap.phase,
          biomeId: biome.primary.id,
          biomeName: biome.primary.name,
          nextStationName: snap.nextStation.name,
          nextStationDistanceM: Math.round(snap.distanceToNextStationM),
          activeChunks: this.worldStreamer.getActiveChunkCount(),
          originShiftCount: this.spline.originShiftCount,
          cutaway: this.consist.getCutawayDiagnostics(s.activeCarriage),
          audioMuted: s.audioMuted,
          radioChannel: s.radioChannel,
          enabledProps: [...s.enabledProps],
          timeOfDay: Math.round(this.lastClimate.localSolarTime * 100) / 100,
          weather: this.lastClimate.dominantWeather,
          latDeg: Math.round(this.lastClimate.latDeg * 10) / 10,
          lonDeg: Math.round(this.lastClimate.lonDeg * 10) / 10,
          temperatureC: this.lastClimate.temperatureC,
          wetness: Math.round(this.lastClimate.wetness * 100) / 100,
          snowCover: Math.round(this.lastClimate.snowCover * 100) / 100,
          activeLandformLabel: s.activeLandformLabel,
          cabinLampsOn: s.cabinLampsOn,
          stoveLit: s.stoveLit,
          curtainsClosed: s.curtainsClosed,
          berthCurtainsClosed: s.berthCurtainsClosed,
          compartmentDoorOpen: s.compartmentDoorOpen,
          interiorInteractables: this.consist.getInteriorInteractableState(),
          loadedModelsCount: this.assets.getStats().loadedCount,
          blenderAssetsActive: this.consist.isUsingBlenderAssets(),
          drawCalls,
          triangles: renderInfo.triangles ?? 0,
          geometries: memInfo.geometries ?? 0,
          textures: memInfo.textures ?? 0,
          shadowCasterCount: this.countVisibleShadowCasters(),
          forestInstances: this.worldStreamer.getForestStats(),
          groundContactAudit: this.worldStreamer.auditGroundContact(),
          concentricTerrain: this.worldStreamer.getConcentricTerrainStats(),
          consistMetrics: this.consist.getConsistMetrics(),
          groundCoverInstances:
            this.worldStreamer.getGroundCoverCount() + (this.bladeGrass?.getActiveInstanceCount() ?? 0),
          totalModelBudgetMb: this.measureLoadedModelBudgetMb(),
          webglFallback: this.backendLabel !== 'WebGPU',
          renderFoundation: this.renderFoundation.getDiagnostics(),
          assetFoundation: this.assets.getAssetLayerStats(),
          region: this.worldStreamer.getRegionDiagnostics()
        }
      },
      getAudioDiagnostics: () => this.soundscape.getTopologyDiagnostics(),
      getPassingTrainDiagnostics: () => this.passingTrain.getSnapshot(),
      spawnPassingTrainForTest: (leadAheadM = 65, modelId) => {
        const snap = this.stationMotion.getSnapshot()
        this.passingTrain.spawnNow(this.spline, snap.s, leadAheadM)
        if (modelId) this.passingTrain.setModelForTest(modelId)
        this.renderFrame()
        return this.passingTrain.getSnapshot()
      },
      setPassingTrainEnabledForTest: (enabled: boolean) => {
        this.passingTrainOffForTest = !enabled
        this.passingTrain.reset(enabled ? undefined : Infinity)
      },
      triggerPassingWhoosh: (kind: PassingWhooshKind, intensity = 1.0) =>
        this.soundscape.triggerPassingWhoosh(kind, intensity),
      getCameraDiagnostics: () => this.cameraRig.getDiagnostics(),
      getViewpointProfileDiagnostics: () => {
        const profile = this.getActiveViewpointProfile()
        return {
          profileId: profile.id,
          cameraMode: useTrainStore.getState().cameraMode,
          fadeActive: useTrainStore.getState().viewpointFadeActive,
          transitionCount: this.viewpointTransitionCount,
          lastTransitionKind: this.lastViewpointTransitionKind,
          fadeTimings: profile.fade,
          visibility: profile.visibility,
          lod: profile.lod
        }
      },
      setViewpointProfileForTest: (profileId: ViewpointProfileId, immediate = false) => {
        this.startViewpointTransition(profileId, immediate)
      },
      getMotionDiagnostics: () => this.stationMotion.getSnapshot(),
      getBorderCrossingDiagnostics: () => this.buildBorderCrossingDiagnostics(),
      departNow: () => {
        this.stationMotion.departNow()
        this.syncTelemetryToStore()
      },
      findInteractiveFixtureScreenPoint: (kind: InteractiveCabinKind) => {
        const s = useTrainStore.getState()
        const root = this.consist.getActiveCarriageRoot(s.activeCarriage)
        root.updateMatrixWorld(true)
        this.cameraRig.camera.updateMatrixWorld(true)
        const rect = this.canvas.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return null

        const candidates: Array<{ x: number; y: number; dist: number; label: string }> = []
        const worldPt = new THREE.Vector3()
        const ndc = new THREE.Vector3()
        const box = new THREE.Box3()
        const camPos = this.cameraRig.camera.position

        root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || !obj.visible) return
          if (obj.userData?.interactiveKind !== kind) return
          const posAttr = obj.geometry?.getAttribute('position')
          if (!posAttr || posAttr.count === 0) return
          // Probe mesh bounding box center AND sampled vertex locations (works for merged fixture groups!)
          box.setFromObject(obj)
          const samples: THREE.Vector3[] = []
          if (!box.isEmpty()) {
            const c = new THREE.Vector3()
            box.getCenter(c)
            samples.push(c)
          }
          const stride = Math.max(1, Math.floor(posAttr.count / 120))
          for (let i = 0; i < posAttr.count; i += stride) {
            worldPt.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(obj.matrixWorld)
            samples.push(worldPt.clone())
          }
          for (const sp of samples) {
            ndc.copy(sp).project(this.cameraRig.camera)
            if (ndc.z < -1 || ndc.z > 1) continue
            if (ndc.x < -0.92 || ndc.x > 0.92 || ndc.y < -0.88 || ndc.y > 0.88) continue
            const sx = rect.left + (ndc.x * 0.5 + 0.5) * rect.width
            const sy = rect.top + (-ndc.y * 0.5 + 0.5) * rect.height
            const hit = this.cabinInteraction?.hitTestAtClient(sx, sy)
            if (hit?.type === 'prop' && hit.kind === kind) {
              candidates.push({
                x: Math.round(sx),
                y: Math.round(sy),
                dist: sp.distanceTo(camPos),
                label: hit.label ?? kind
              })
            }
          }
        })
        if (candidates.length === 0) return null
        candidates.sort((a, b) => a.dist - b.dist)
        return { x: candidates[0].x, y: candidates[0].y, label: candidates[0].label }
      },
      getPerfProfile: () => {
        const memEnd = this.renderer.info.memory as { geometries?: number; textures?: number }
        return computePerfProfileReport(this.perfSamples, this.perfMemStart, {
          geometries: memEnd.geometries ?? 0,
          textures: memEnd.textures ?? 0
        })
      },
      getFrameRate: () => this.frameLimiter.state,
      setFrameCapForTest: (fps: number | null | undefined) => {
        this.frameLimiter.pin(fps)
      },
      takeFrameDeltasForTest: () => {
        const d = this.perfSamples.map((x) => x.frameDeltaMs)
        this.perfSamples = []
        return d
      },
      takePipelineTraceForTest: () => {
        if (!this.pipelineTrace) {
          this.pipelineTrace = []
          const backend = (this.renderer as unknown as { backend: { createRenderPipeline: (ro: unknown, promises: unknown) => void } }).backend
          const orig = backend.createRenderPipeline.bind(backend)
          backend.createRenderPipeline = (ro, promises) => {
            const r = ro as { object: THREE.Object3D; material: THREE.Material; context?: { depth?: boolean }; camera?: THREE.Camera }
            const names: string[] = []
            for (let o: THREE.Object3D | null = r.object; o && names.length < 4; o = o.parent) names.push(o.name || o.type)
            const t0 = performance.now()
            orig(ro, promises)
            this.pipelineTrace?.push({
              t: t0,
              ms: performance.now() - t0,
              async: promises !== null,
              object: names.join(' < '),
              material: `${r.material.type}:${r.material.name}`,
              shadow: (r.camera as THREE.OrthographicCamera | undefined)?.isOrthographicCamera === true,
              key: (ro as { pipeline?: { cacheKey?: string } }).pipeline?.cacheKey ?? '',
              trainS: Math.round(this.stationMotion.getSnapshot().s)
            })
          }
        }
        const d = this.pipelineTrace
        this.pipelineTrace = []
        return d
      },
      takeFrameSamplesForTest: () => {
        const d = this.perfSamples
        this.perfSamples = []
        return d
      },
      resetPerfProfile: () => {
        this.perfSamples = []
        const mem = this.renderer.info.memory as { geometries?: number; textures?: number }
        this.perfMemStart = {
          geometries: mem.geometries ?? 0,
          textures: mem.textures ?? 0
        }
      },
      getSceneTriangleBreakdown: () => {
        const entries: SceneTriangleEntry[] = []
        const missingUvMeshes: string[] = []
        let totalVisibleTris = 0
        const walk = (obj: THREE.Object3D, parentVisible: boolean): void => {
          const vis = parentVisible && obj.visible
          if (obj instanceof THREE.Mesh && obj.geometry) {
            const g = obj.geometry
            const hasUv = Boolean(g.getAttribute('uv'))
            if (!hasUv) {
              missingUvMeshes.push(`${obj.name || '(unnamed)'} [parent=${obj.parent?.name || ''}]`)
            }
            if (vis) {
              const index = g.index
              const pos = g.getAttribute('position')
              const trisPerUnit = index
                ? Math.floor(index.count / 3)
                : pos
                  ? Math.floor(pos.count / 3)
                  : 0
              const count = obj instanceof THREE.InstancedMesh ? obj.count : 1
              const totalTris = trisPerUnit * count
              if (totalTris > 0) {
                totalVisibleTris += totalTris
                const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
                entries.push({
                  name: obj.name || `${obj.parent?.name || 'Group'}/${obj.type}`,
                  type: obj instanceof THREE.InstancedMesh ? 'InstancedMesh' : 'Mesh',
                  count,
                  trisPerUnit,
                  totalTris,
                  castShadow: obj.castShadow,
                  hasUv,
                  materialType: mat?.type ?? 'unknown'
                })
              }
            }
          }
          for (let i = 0; i < obj.children.length; i++) {
            walk(obj.children[i], vis)
          }
        }
        walk(this.scene, true)
        entries.sort((a, b) => b.totalTris - a.totalTris)
        return {
          totalVisibleTris,
          missingUvMeshes: Array.from(new Set(missingUvMeshes)).slice(0, 30),
          topEntries: entries.slice(0, 30)
        }
      },
      setDebugIsolation: (flags) => {
        if (typeof flags.forest === 'boolean') this.worldStreamer.forestLod.group.visible = flags.forest
        if (typeof flags.terrain === 'boolean') {
          this.worldStreamer.concentricTerrain.group.visible = flags.terrain
        }
        if (typeof flags.groundCover === 'boolean') this.worldStreamer.groundCover.group.visible = flags.groundCover
        if (typeof flags.train === 'boolean') this.consist.group.visible = flags.train
        if (typeof flags.stations === 'boolean') this.stationManager.group.visible = flags.stations
        if (typeof flags.valleyMist === 'boolean') this.valleyMist.group.visible = flags.valleyMist
        if (typeof flags.shadows === 'boolean') {
          this.renderer.shadowMap.enabled = flags.shadows
          this.atmosphere.sunLight.castShadow = flags.shadows
        }
        if (typeof flags.postProcess === 'boolean') {
          this.debugDisablePostProcess = !flags.postProcess
        }
        if (typeof flags.skipRender === 'boolean') {
          this.debugSkipRender = flags.skipRender
        }
      },
      auditGroundContact: () => this.worldStreamer.auditGroundContact(),
      setCameraMode: (rawMode: CameraMode, immediate = true) => {
        const mode = resolveCameraMode(rawMode)
        this.startViewpointTransition(resolveViewpointProfileId(mode), immediate)
      },
      setCarriage: (carriage: CarriageId, immediate = true) => {
        if (immediate) this.suppressNextCarriageVeil = true
        useTrainStore.getState().setActiveCarriage(carriage)
        this.suppressNextCarriageVeil = false
        const safeSeatIdx = this.syncSeatMetadata(carriage, useTrainStore.getState().activeSeatIndex)
        const s = useTrainStore.getState()
        this.cameraRig.setMode(
          s.cameraMode,
          carriage,
          this.consist,
          this.spline,
          this.stationMotion.s,
          immediate,
          safeSeatIdx,
          this.worldStreamer.unifiedSurface
        )
        if (immediate) {
          this.atmosphere.csmShadowNode.forceUpdateAllCascades()
          const snap = this.stationMotion.getSnapshot()
          const smp = this.spline.sampleLocal(snap.s)
          const extLum = this.computeExteriorLuminance(smp.tunnelFactor)
          this.consist.update(this.spline, snap.s, {
            dt: 0,
            elapsed: this.elapsed,
            speedMs: snap.speedMs,
            accelerationMs2: snap.accelerationMs2,
            daylightFactor: this.atmosphere.daylightFactor,
            exteriorLuminance: extLum,
            wetness: this.lastClimate.wetness,
            tunnelFactor: smp.tunnelFactor,
            weather: this.lastClimate.dominantWeather,
            skyHorizon: this.atmosphere.skyHorizonColor,
            cameraMode: s.cameraMode,
            cameraWorldPos: this.cameraRig.camera.position,
            camera: this.cameraRig.camera,
            activeCarriage: carriage,
            cabinLampsOn: s.cabinLampsOn,
            cabinPowerFactor: snap.borderPowerFactor,
            stoveLit: s.stoveLit,
            curtainsClosed: s.curtainsClosed,
            berthCurtainsClosed: s.berthCurtainsClosed,
            compartmentDoorOpen: s.compartmentDoorOpen,
            enabledProps: this.getEnabledPropsSet(s.enabledProps),
            radioPlaying: !s.audioMuted && s.radioVolume > 0.02,
            stationPhase: snap.phase,
            stationPlatformSide: (snap.currentStation ?? snap.nextStation).platformSide,
            doorsCommandOpen: snap.doorsOpen
          })
          this.renderFrame()
        }
      },
      setSeatIndex: (seatIndex: number, immediate = true) => {
        this.selectSeat(seatIndex, immediate)
        if (immediate) {
          this.renderFrame()
        }
      },
      setTimeOfDay: (hour: number) => {
        const loc = this.locationAt(this.stationMotion.s)
        this.climateClock.setOverride({ localSolarTime: hour, freezeClock: true }, loc)
        this.applyTestClimateImmediate()
      },
      setDebugTimeOverride: (localHours: number | null) => {
        this.climateClock.setDebugTimeOverride(localHours)
        this.applyTestClimateImmediate()
      },
      setWeather: (weather: WeatherPreset) => {
        const loc = this.locationAt(this.stationMotion.s)
        this.climateClock.setOverride({ weather, freezeClock: true }, loc)
        this.applyTestClimateImmediate()
      },
      setRouteDistanceForTest: (targetS: number) => {
        useTrainStore.getState().showToast(null)
        this.jumpToCruisingForTest(targetS)
        this.syncAfterJump(true)
        this.renderFrame()
      },
      setElapsedForTest: (seconds: number | null) => {
        this.fixedStepElapsedForTest = seconds !== null
        if (seconds !== null) this.elapsed = seconds
      },
      setFreezeForTest: ({ motion, time }: { motion?: boolean; time?: boolean }) => {
        if (motion !== undefined) this.freezeMotionForTest = motion
        if (time !== undefined) this.freezeTimeForTest = time
      },
      setClimateForTest: (patch: ClimateTestOverride | null, ease = false) => {
        const loc = this.locationAt(this.stationMotion.s)
        this.climateClock.setOverride(patch, loc)
        this.applyTestClimateImmediate(ease)
      },
      setConsistForwardForTest: (on: boolean) => setConsistForwardForTest(on),
      setTerrainSeedForTest: (seed: number) => {
        setTerrainSessionSeed(seed)
        this.climateClock.setSeed(seed)
        this.syncAfterJump(true)
        this.renderFrame()
      },
      setCabinState: (patch) => {
        const s = useTrainStore.getState()
        if (typeof patch.lamps === 'boolean') s.setCabinLampsOn(patch.lamps)
        if (typeof patch.stove === 'boolean') s.setStoveLit(patch.stove)
        if (typeof patch.curtains === 'boolean') s.setCurtainsClosed(patch.curtains)
        if (typeof patch.berthCurtains === 'boolean') s.setBerthCurtainsClosed(patch.berthCurtains)
        if (typeof patch.compartmentDoorOpen === 'boolean') s.setCompartmentDoorOpen(patch.compartmentDoorOpen)
        const updated = useTrainStore.getState()
        const snap = this.stationMotion.getSnapshot()
        const smp = this.spline.sampleLocal(snap.s)
        const extLum = this.computeExteriorLuminance(smp.tunnelFactor)
        this.consist.update(this.spline, snap.s, {
          dt: 0,
          elapsed: this.elapsed,
          speedMs: snap.speedMs,
          accelerationMs2: snap.accelerationMs2,
          daylightFactor: this.atmosphere.daylightFactor,
          exteriorLuminance: extLum,
          wetness: this.lastClimate.wetness,
          tunnelFactor: smp.tunnelFactor,
          weather: this.lastClimate.dominantWeather,
          skyHorizon: this.atmosphere.skyHorizonColor,
          cameraMode: updated.cameraMode,
          cameraWorldPos: this.cameraRig.camera.position,
          camera: this.cameraRig.camera,
          activeCarriage: updated.activeCarriage,
          cabinLampsOn: updated.cabinLampsOn,
          cabinPowerFactor: snap.borderPowerFactor,
          stoveLit: updated.stoveLit,
          curtainsClosed: updated.curtainsClosed,
          berthCurtainsClosed: updated.berthCurtainsClosed,
          compartmentDoorOpen: updated.compartmentDoorOpen,
          enabledProps: this.getEnabledPropsSet(updated.enabledProps),
          radioPlaying: !updated.audioMuted && updated.radioVolume > 0.02,
          stationPhase: snap.phase,
          stationPlatformSide: (snap.currentStation ?? snap.nextStation).platformSide,
          doorsCommandOpen: snap.doorsOpen
        })
        this.renderFrame()
      },
      setFarOrbitForTest: (yawDeg: number, immediate = true) => {
        this.cameraRig.setFarOrbitYaw(THREE.MathUtils.degToRad(yawDeg), immediate)
      },
      setWindowLookForTest: (yawDeg: number, pitchDeg = 0) => {
        this.cameraRig.setWindowFreelookAngles(
          THREE.MathUtils.degToRad(yawDeg),
          THREE.MathUtils.degToRad(pitchDeg),
          true
        )
        const snap = this.stationMotion.getSnapshot()
        this.cameraRig.update(
          0,
          this.elapsed,
          this.consist,
          this.spline,
          snap.s,
          this.worldStreamer.unifiedSurface
        )
        useTrainStore.getState().updateTelemetry({
          cameraPannedAway: this.cameraRig.isWindowPannedAway()
        })
        this.renderFrame()
      },
      getWindowFreelookForTest: () => {
        const a = this.cameraRig.getWindowFreelookAngles()
        return {
          yawDeg: Math.round(THREE.MathUtils.radToDeg(a.yawRad) * 10) / 10,
          pitchDeg: Math.round(THREE.MathUtils.radToDeg(a.pitchRad) * 10) / 10,
          isPannedAway: this.cameraRig.isWindowPannedAway()
        }
      },
      auditInteriorViewpoint: (maxDistM = 0.55) => {
        const s = useTrainStore.getState()
        const car = this.consist.getCarriageById(s.activeCarriage)
        const seatIndex = Math.max(0, Math.min(s.activeSeatIndex, car.seatPoses.length - 1))
        const seat = car.seatPoses[seatIndex]
        car.root.updateMatrixWorld(true)
        this.cameraRig.camera.updateMatrixWorld(true)

        const isNodeVisible = (obj: THREE.Object3D): boolean => {
          let cur: THREE.Object3D | null = obj
          while (cur) {
            if (!cur.visible) return false
            cur = cur.parent
          }
          return true
        }

        const opaqueMeshes: THREE.Object3D[] = []
        car.root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || !isNodeVisible(obj)) return
          if (obj.userData?.interactiveSeatIndex !== undefined) return
          const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
          if (!mat || !mat.visible) return
          if (mat.transparent || mat.userData?.alwaysTransparent || (mat.opacity ?? 1) < 0.95) return
          opaqueMeshes.push(obj)
        })

        const raycaster = new THREE.Raycaster()
        const ndcPts: [number, number][] = [
          [0, 0],
          [-0.08, 0],
          [0.08, 0],
          [0, 0.06],
          [0, -0.06]
        ]
        const nearOpaqueHits: { ndc: [number, number]; distM: number; name: string; kind: string | null }[] = []
        let centerHitDistM: number | null = null
        let centerHitName: string | null = null
        let minOpaqueHitDistM: number | null = null
        const ndcVec = new THREE.Vector2()

        for (let i = 0; i < ndcPts.length; i++) {
          const [nx, ny] = ndcPts[i]
          ndcVec.set(nx, ny)
          raycaster.setFromCamera(ndcVec, this.cameraRig.camera)
          const hits = raycaster.intersectObjects(opaqueMeshes, false)
          if (hits.length > 0) {
            const first = hits[0]
            const d = Math.round(first.distance * 1000) / 1000
            const name = first.object.name || first.object.parent?.name || 'unnamed'
            const kind = typeof first.object.userData?.interactiveKind === 'string' ? first.object.userData.interactiveKind : null
            if (i === 0) {
              centerHitDistM = d
              centerHitName = name
            }
            if (minOpaqueHitDistM === null || d < minOpaqueHitDistM) {
              minOpaqueHitDistM = d
            }
            if (d < maxDistM) {
              nearOpaqueHits.push({ ndc: [nx, ny], distM: d, name, kind })
            }
          }
        }

        // Duplicate interactable ID & GLB socket provenance audit on the active carriage
        const seenProps = new Set<string>()
        const duplicatePropIds: string[] = []
        let journalCount = 0
        let glbSocketPropsCount = 0
        for (const p of car.mountedProps) {
          if (seenProps.has(p.id)) duplicatePropIds.push(p.id)
          seenProps.add(p.id)
          if (p.id === 'sketchbook') journalCount++
          if (p.group.userData?.socketSource === 'glb-socket') glbSocketPropsCount++
        }
        let teaServiceCount = 0
        car.interiorGroup?.traverse((o) => {
          if (o.name === 'InteractiveTeaService') teaServiceCount++
        })

        const a = this.cameraRig.getWindowFreelookAngles()
        return {
          carriage: s.activeCarriage,
          seatIndex,
          seatCount: car.seatPoses.length,
          seatLabel: seat?.label ?? `Seat ${seatIndex + 1}`,
          yawDeg: Math.round(THREE.MathUtils.radToDeg(a.yawRad) * 10) / 10,
          centerHitDistM,
          centerHitName,
          minOpaqueHitDistM,
          nearOpaqueHits,
          occluded: centerHitDistM !== null && centerHitDistM < maxDistM,
          duplicatePropIds,
          teaServiceCount,
          journalCount,
          glbSocketPropsCount,
          totalMountedProps: car.mountedProps.length
        }
      },
      auditCameraLens: (minClearM = 1.5) => {
        const cam = this.cameraRig.camera
        this.scene.updateMatrixWorld(true)
        cam.updateMatrixWorld(true)
        const isShown = (obj: THREE.Object3D): boolean => {
          for (let cur: THREE.Object3D | null = obj; cur; cur = cur.parent) {
            if (!cur.visible) return false
          }
          return true
        }
        const raycaster = new THREE.Raycaster()
        raycaster.far = Math.max(minClearM * 4, 12)
        const ndc = new THREE.Vector2()
        let nearestHitM: number | null = null
        let nearestHitName: string | null = null
        for (const [nx, ny] of [[0, 0], [-0.3, 0], [0.3, 0], [0, 0.3], [0, -0.3]] as const) {
          ndc.set(nx, ny)
          raycaster.setFromCamera(ndc, cam)
          for (const hit of raycaster.intersectObject(this.scene, true)) {
            const obj = hit.object
            if (!(obj instanceof THREE.Mesh) || !isShown(obj)) continue
            const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
            if (!mat || !mat.visible || mat.transparent || (mat.opacity ?? 1) < 0.95) continue
            if (nearestHitM === null || hit.distance < nearestHitM) {
              nearestHitM = Math.round(hit.distance * 1000) / 1000
              nearestHitName = obj.name || obj.parent?.name || 'unnamed'
            }
            break
          }
        }
        return {
          cameraMode: useTrainStore.getState().cameraMode,
          nearestHitM,
          nearestHitName,
          blocked: nearestHitM !== null && nearestHitM < minClearM,
          clearanceM: this.cameraRig.getDiagnostics().clearanceM
        }
      },
      findSeatTriggerScreenPoint: (seatIndex: number) => {
        const s = useTrainStore.getState()
        const carRoot = this.consist.getActiveCarriageRoot(s.activeCarriage)
        carRoot.updateMatrixWorld(true)
        this.cameraRig.camera.updateMatrixWorld(true)
        const rect = this.canvas.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return null
        const seat = this.consist.getCarriageSeats(s.activeCarriage)[seatIndex]
        if (!seat?.aim) return null
        const proj = carRoot.localToWorld(seat.aim.clone()).project(this.cameraRig.camera)
        if (Math.abs(proj.z) > 1 || Math.abs(proj.x) > .96 || Math.abs(proj.y) > .96) return null
        const x = Math.round(rect.left + (proj.x * .5 + .5) * rect.width)
        const y = Math.round(rect.top + (.5 - proj.y * .5) * rect.height)
        const hit = this.cabinInteraction?.hitTestAtClient(x, y)
        return hit?.type === 'seat' && hit.seatIndex === seatIndex ? { x, y, label: seat.label } : null
      },
      setEnabledProps: (props: CabinPropId[]) => {
        useTrainStore.getState().setEnabledProps(props)
        const s = useTrainStore.getState()
        const smp = this.spline.sampleLocal(this.stationMotion.s)
        const extLum = this.computeExteriorLuminance(smp.tunnelFactor)
        for (let i = 0; i < 12; i++) {
          this.consist.update(this.spline, this.stationMotion.s, {
            dt: 0.12,
            elapsed: this.elapsed,
            speedMs: this.stationMotion.speedMs,
            accelerationMs2: this.stationMotion.accelerationMs2,
            daylightFactor: this.atmosphere.daylightFactor,
            exteriorLuminance: extLum,
            wetness: this.lastClimate.wetness,
            tunnelFactor: smp.tunnelFactor,
            weather: this.lastClimate.dominantWeather,
            skyHorizon: this.atmosphere.skyHorizonColor,
            cameraMode: s.cameraMode,
            cameraWorldPos: this.cameraRig.camera.position,
            activeCarriage: s.activeCarriage,
            cabinLampsOn: s.cabinLampsOn,
            cabinPowerFactor: this.stationMotion.borderPowerFactor,
            stoveLit: s.stoveLit,
            curtainsClosed: s.curtainsClosed,
            enabledProps: this.getEnabledPropsSet(s.enabledProps),
            radioPlaying: !s.audioMuted && s.radioVolume > 0.02
          })
        }
        this.renderFrame()
      },
      setActiveDrawer: (drawer: ActiveDrawer) => {
        useTrainStore.getState().setActiveDrawer(drawer)
      },
      setBackgroundPausedForTest: (paused: boolean) => {
        this.setBackgroundPaused(Boolean(paused))
      },
      setStreamingStatusForTest: (status: { active: boolean; label: string } | null) => {
        this.streamingOverrideForTest = status === null ? undefined : status
        useTrainStore.getState().setStreamingStatus(status)
      },
      getStationSurroundingsDiagnostics: () => this.worldStreamer.getStationSurroundingsDiagnostics(),
      isSceneryPendingForTest: () => this.worldStreamer.sceneryPending() || this.worldStreamer.sceneryChunksLoading(),
      getStationPackDiagnostics: () => stationPacksIfReady()?.diagnostics() ?? null,
      getCityPanoramaForTest: () => import('../world/stations/StationPanorama').then((m) => m.panoramaDataUrl(stationKitPanorama())),
      getStationLayoutForTest: (id: string) => this.worldStreamer.getStationLayout(id),
      hasStationKitForTest: (id: string) => hasStationKit(id),
      setStationRingsForTest: (flags) => this.worldStreamer.setStationRings(flags),
      getLandscapeMaterialAuditForTest: () => {
        const layers = this.worldStreamer.getLandscapeLayersForTest()
        return auditMaterialsForTest(
          this.worldStreamer.group.children.map((top) => ({
            layer: top === layers.horizon ? 'horizon' : top === layers.stationKits ? 'stationKits' : top.name || top.type,
            root: top
          }))
        )
      },
      getTrainMaterialAuditForTest: () => {
        const active = this.consist.getCarriageById(useTrainStore.getState().activeCarriage).root
        const rest = this.consist.group.children.filter((c) => c !== active)
        return auditMaterialsForTest([
          { layer: 'player-active', root: active },
          ...rest.map((root) => ({ layer: 'player', root })),
          { layer: 'passing', root: this.passingTrain.group }
        ], true)
      },
      getTrainPartsForTest: () => {
        const parts = (root: THREE.Object3D) => {
          const names: string[] = []
          const walk = (o: THREE.Object3D) => {
            if (!o.visible) return
            if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh && o.count === 0)) names.push(o.name)
            o.children.forEach(walk)
          }
          walk(root)
          return names.sort()
        }
        return { player: parts(this.consist.group), passing: parts(this.passingTrain.group) }
      },
      getSurfacesForTest: async (grid) => {
        const { surfacesBelow } = await import('./surfacesForTest')
        return surfacesBelow(this.scene, [this.consist.group, this.passingTrain.group], grid, this.spline.originOffset)
      },
      captureClassMaskForTest: async (only) => {
        const { renderClassMask } = await import('./frameClassMask')
        this.renderFrame()
        const active = this.consist.getCarriageById(useTrainStore.getState().activeCarriage).root
        const cam = this.cameraRig.camera
        cam.updateMatrixWorld()
        return renderClassMask(
          this.renderer,
          this.scene,
          cam,
          [
            { tag: 'cabin', root: active },
            ...this.consist.group.children.filter((c) => c !== active).map((root) => ({ tag: 'train', root })),
            { tag: 'train', root: this.passingTrain.group },
            { tag: 'station', root: this.stationManager.group },
            { tag: 'terrain', root: this.worldStreamer.group }
          ],
          [this.atmosphere.group, this.valleyMist.group, this.worldStreamer.getStationSurroundingsForTest()?.releasingGroupForTest() ?? null].filter((o): o is THREE.Object3D => o !== null),
          this.canvas,
          only ?? null
        )
      },
      setLandscapeIsolationForTest: (mode) => {
        for (const [obj, vis] of this.isolationSaved) obj.visible = vis
        this.isolationSaved.clear()
        const kits = this.worldStreamer.getStationSurroundingsForTest()
        kits?.setRoadIsolationForTest(mode === 'stationRoads' ? 1 : mode === 'stationZebras' ? 2 : 0)
        if (!mode) return true
        const layers = this.worldStreamer.getLandscapeLayersForTest()
        if (mode === 'noHorizon') {
          if (layers.horizon) {
            this.isolationSaved.set(layers.horizon, layers.horizon.visible)
            layers.horizon.visible = false
          }
          return Boolean(layers.horizon)
        }
        const keep = mode === 'horizon' ? layers.horizon : mode === 'stationKits' || mode === 'stationRoads' || mode === 'stationZebras' ? layers.stationKits : null
        if (mode !== 'sky' && mode !== 'blank' && mode !== 'train' && !keep) return false
        const hide = (obj: THREE.Object3D) => {
          this.isolationSaved.set(obj, obj.visible)
          obj.visible = false
        }
        const trains = mode === 'train' ? [this.consist.group, this.passingTrain.group] : []
        const noSky = mode === 'blank' || mode === 'stationRoads' || mode === 'stationZebras'
        for (const child of this.scene.children) if ((noSky || child !== this.atmosphere.group) && child !== this.worldStreamer.group && !trains.includes(child as THREE.Group)) hide(child)
        for (const child of this.worldStreamer.group.children) if (child !== keep) hide(child)
        return true
      },
      projectStationPointsForTest: (id, flat) => {
        const cam = this.cameraRig.camera
        cam.updateMatrixWorld()
        return this.worldStreamer.getStationSurroundingsForTest()?.projectForTest(id, flat, cam) ?? null
      },
      getStationStreetPropsForTest: () => this.worldStreamer.getStationSurroundingsForTest()?.streetPropsForTest() ?? {},
      getTreesForTest: (s0, way, left0 = 0, reachM = 200) => {
        const forest = this.worldStreamer.forestLod as unknown as {
          sliceCache?: Map<number, { buckets: { count: number; speciesIdx: Uint8Array; worldXYZ: Float64Array; basis9: Float32Array; sphereWX: number; sphereWZ: number; sphereRadius: number }[] }>
          poolList?: { spec: { id: string; radiusM: number } }[]
        }
        const slices = forest?.sliceCache
        const pools = forest?.poolList
        if (!slices || !pools) return []
        const surf = this.worldStreamer.unifiedSurface
        const smp = this.spline.sampleLocal(s0)
        const ox = smp.worldPos.x + smp.flatLeft.x * left0 * way
        const oz = smp.worldPos.z + smp.flatLeft.z * left0 * way
        const pad = Math.max(reachM, 1) * 1.4
        const out: [number, number, number, string][] = []
        for (const slice of slices.values()) {
          for (const bucket of slice.buckets) {
            if (bucket.count === 0) continue
            if (Math.hypot(bucket.sphereWX - ox, bucket.sphereWZ - oz) > bucket.sphereRadius + pad) continue
            for (let i = 0; i < bucket.count; i++) {
              const off = i * 3
              const wx = bucket.worldXYZ[off]
              const wz = bucket.worldXYZ[off + 2]
              if (Math.abs(wx - ox) > pad || Math.abs(wz - oz) > pad) continue
              const p = surf.projectWorldXZToSpline(wx, wz)
              const along = (p.s - s0) * way
              const left = -p.lateralM * way
              if (Math.abs(along) > reachM || Math.abs(left - left0) > reachM) continue
              const spec = pools[bucket.speciesIdx[i]]?.spec
              const off9 = i * 9
              const scale = Math.hypot(bucket.basis9[off9], bucket.basis9[off9 + 2])
              const radiusM = Number(((spec?.radiusM ?? 3.2) * (scale > 0 ? scale : 1)).toFixed(2))
              out.push([Number(along.toFixed(1)), Number(left.toFixed(1)), radiusM, spec?.id ?? 'tree'])
            }
          }
        }
        return out
      },
      jumpToStationApproach: (stationIndex?: number) => {
        const store = useTrainStore.getState()
        if (this.portlandMotion && stationIndex !== undefined && stationIndex !== SOUTH) this.stationMotion = new StationMotion(0, store.targetCruiseKmh)
        this.stationMotion.setTrainModelId(store.playerTrain)
        this.stationMotion.jumpToStationApproach(stationIndex)
        this.syncAfterJump(true)
        this.renderFrame()
      },
      jumpToStationDwell: (stationIndex?: number) => {
        const store = useTrainStore.getState()
        store.showToast(null)
        if (this.portlandMotion && stationIndex !== undefined && stationIndex !== SOUTH) this.stationMotion = new StationMotion(0, store.targetCruiseKmh)
        this.stationMotion.setTrainModelId(store.playerTrain)
        this.stationMotion.jumpToStationDwell(stationIndex)
        this.syncAfterJump(true)
        this.renderFrame()
      },
      jumpToBiome: (biomeId: BiomeId, viaduct = false) => {
        useTrainStore.getState().showToast(null)
        const targetS = getBiomeShowcaseS(biomeId, viaduct)
        this.jumpToCruisingForTest(targetS)
        this.syncAfterJump(true)
        this.renderFrame()
      },
      jumpToS: (targetS: number) => {
        useTrainStore.getState().showToast(null)
        this.jumpToCruisingForTest(targetS)
        this.syncAfterJump(true)
        this.renderFrame()
      },
      jumpToBorderCrossingForTest: (id: string, offsetM = -300) => {
        const spec = getBorderCrossingById(id)
        if (!spec) return null
        useTrainStore.getState().showToast(null)
        const targetS = Math.max(0, spec.borderS + offsetM)
        this.jumpToCruisingForTest(targetS)
        this.syncAfterJump(true)
        this.renderFrame()
        return this.buildBorderCrossingDiagnostics()
      },
      focusLocomotiveCloseup: () => {
        this.cancelPendingViewpointFade()
        this.activeViewpointProfileId = 'exterior'
        useTrainStore.getState().setViewpointFadeActive(false)
        useTrainStore.getState().setActiveViewpointProfile('exterior')
        this.suppressNextCameraModeSub = true
        useTrainStore.getState().setCameraMode('exterior')
        this.suppressNextCameraModeSub = false
        const s = useTrainStore.getState()
        const snap = this.stationMotion.getSnapshot()
        const smp = this.spline.sampleLocal(snap.s)
        const extLum = this.computeExteriorLuminance(smp.tunnelFactor)
        const extProfile = getViewpointProfile('exterior')
        this.consist.update(this.spline, snap.s, {
          dt: 0,
          elapsed: this.elapsed,
          speedMs: snap.speedMs,
          accelerationMs2: snap.accelerationMs2,
          daylightFactor: this.atmosphere.daylightFactor,
          exteriorLuminance: extLum,
          wetness: this.lastClimate.wetness,
          tunnelFactor: smp.tunnelFactor,
          weather: this.lastClimate.dominantWeather,
          skyHorizon: this.atmosphere.skyHorizonColor,
          cameraMode: 'exterior',
          viewpointProfile: extProfile,
          cameraWorldPos: this.cameraRig.camera.position,
          activeCarriage: s.activeCarriage,
          cabinLampsOn: s.cabinLampsOn,
          cabinPowerFactor: snap.borderPowerFactor,
          stoveLit: s.stoveLit,
          curtainsClosed: s.curtainsClosed,
          berthCurtainsClosed: s.berthCurtainsClosed,
          compartmentDoorOpen: s.compartmentDoorOpen,
          enabledProps: this.getEnabledPropsSet(s.enabledProps),
          radioPlaying: !s.audioMuted && s.radioVolume > 0.02
        })
        const lp = this.consist.getLocomotiveWorldPose()
        // Crisp 3/4 hero exterior close-up framing prow, recessed windshield, headlamps, V-snowplow, bogies & pantograph!
        const target = lp.prowPos.clone().lerp(lp.centerPos, 0.35).add(new THREE.Vector3(0, 0.35, 0))
        const eye = lp.prowPos
          .clone()
          .addScaledVector(lp.left, 8.8)
          .addScaledVector(lp.forward, 8.2)
          .add(new THREE.Vector3(0, 1.55, 0))
        this.cameraRig.setDirectLookAt(eye, target, 40)
        this.syncRenderFoundation('exterior', extProfile)
        this.syncNearGroundVisibility(extProfile)
        this.renderFrame()
      },
      focusCarriageExteriorCloseup: (carriage: CarriageId, side: 1 | -1 = -1) => {
        this.cancelPendingViewpointFade()
        this.activeViewpointProfileId = 'exterior'
        useTrainStore.getState().setViewpointFadeActive(false)
        useTrainStore.getState().setActiveViewpointProfile('exterior')
        this.suppressNextCarriageVeil = true
        useTrainStore.getState().setActiveCarriage(carriage)
        this.suppressNextCarriageVeil = false
        this.suppressNextCameraModeSub = true
        useTrainStore.getState().setCameraMode('exterior')
        this.suppressNextCameraModeSub = false
        const s = useTrainStore.getState()
        const snap = this.stationMotion.getSnapshot()
        const smp = this.spline.sampleLocal(snap.s)
        const extLum = this.computeExteriorLuminance(smp.tunnelFactor)
        const extProfile = getViewpointProfile('exterior')
        const carPose = this.consist.getActiveCarriageWorldPose(carriage, 0)
        const carLeft = new THREE.Vector3(1, 0, 0).applyQuaternion(carPose.carQuat).normalize()
        const carFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(carPose.carQuat).normalize()
        const target = carPose.carPos.clone().add(new THREE.Vector3(0, 2.22, 0)).addScaledVector(carFwd, 1.4)
        const eye = target
          .clone()
          .addScaledVector(carLeft, side * 12.6)
          .addScaledVector(carFwd, 5.2)
          .add(new THREE.Vector3(0, 0.55, 0))
        this.cameraRig.setDirectLookAt(eye, target, 38)
        this.syncRenderFoundation('exterior', extProfile)
        this.syncNearGroundVisibility(extProfile)
        this.consist.update(this.spline, snap.s, {
          dt: 0,
          elapsed: this.elapsed,
          speedMs: snap.speedMs,
          accelerationMs2: snap.accelerationMs2,
          daylightFactor: this.atmosphere.daylightFactor,
          exteriorLuminance: extLum,
          wetness: this.lastClimate.wetness,
          tunnelFactor: smp.tunnelFactor,
          weather: this.lastClimate.dominantWeather,
          skyHorizon: this.atmosphere.skyHorizonColor,
          cameraMode: 'exterior',
          viewpointProfile: extProfile,
          cameraWorldPos: this.cameraRig.camera.position,
          camera: this.cameraRig.camera,
          activeCarriage: carriage,
          cabinLampsOn: s.cabinLampsOn,
          cabinPowerFactor: snap.borderPowerFactor,
          stoveLit: s.stoveLit,
          curtainsClosed: s.curtainsClosed,
          berthCurtainsClosed: s.berthCurtainsClosed,
          compartmentDoorOpen: s.compartmentDoorOpen,
          enabledProps: this.getEnabledPropsSet(s.enabledProps),
          radioPlaying: !s.audioMuted && s.radioVolume > 0.02,
          stationPhase: snap.phase,
          stationPlatformSide: (snap.currentStation ?? snap.nextStation).platformSide,
          doorsCommandOpen: snap.doorsOpen
        })
        this.renderFrame()
      },
      setExteriorZoomForTest: ({
        distanceM,
        elevationDeg = 18,
        azimuthDeg = 42,
        side = 1,
        fov = 44,
        targetAlongTrainM = -60,
        targetHeightM = 2.6,
        ground,
        skipRender = false
      }) => {
        this.suppressNextCameraModeSub = true
        useTrainStore.getState().setCameraMode('exterior')
        this.suppressNextCameraModeSub = false
        const s = useTrainStore.getState()
        const snap = this.stationMotion.getSnapshot()
        this.cameraRig.setMode(
          'exterior',
          s.activeCarriage,
          this.consist,
          this.spline,
          snap.s,
          true,
          s.activeSeatIndex,
          this.worldStreamer.unifiedSurface
        )
        const refSmp = this.spline.sampleLocal(snap.s + targetAlongTrainM)
        let target = refSmp.pos.clone()
        let eye: THREE.Vector3
        if (ground) {
          eye = refSmp.pos.clone().addScaledVector(refSmp.flatLeft, ground.leftM)
          eye.y = this.worldStreamer.unifiedSurface.sampleTerrainHeight(eye.x + this.spline.originOffset.x, eye.z + this.spline.originOffset.z) + ground.eyeM
          const yaw = THREE.MathUtils.degToRad(ground.headingRelDeg)
          const pitch = THREE.MathUtils.degToRad(ground.pitchDeg ?? 0)
          target = eye
            .clone()
            .addScaledVector(refSmp.tangent, Math.cos(yaw) * Math.cos(pitch) * 100)
            .addScaledVector(refSmp.flatLeft, -Math.sin(yaw) * Math.cos(pitch) * 100)
          target.y += Math.sin(pitch) * 100
        } else {
          target.y += targetHeightM
          const elevRad = THREE.MathUtils.degToRad(elevationDeg)
          const azimRad = THREE.MathUtils.degToRad(azimuthDeg)
          const horiz = Math.cos(elevRad) * distanceM
          const vertical = Math.sin(elevRad) * distanceM
          eye = target
            .clone()
            .addScaledVector(refSmp.flatLeft, side * Math.sin(azimRad) * horiz)
            .addScaledVector(refSmp.tangent, Math.cos(azimRad) * horiz)
          eye.y += vertical
        }
        this.cameraRig.setDirectLookAt(eye, target, fov)
        this.activeViewpointProfileId = ground ? 'platform' : 'exterior'
        const zoomProfile = this.getActiveViewpointProfile()
        useTrainStore.getState().setActiveViewpointProfile(this.activeViewpointProfileId)
        const rf = this.syncRenderFoundation('exterior', zoomProfile)
        this.syncNearGroundVisibility(zoomProfile)
        this.atmosphere.csmShadowNode.forceUpdateAllCascades()
        const smp = this.spline.sampleLocal(snap.s)
        const extLum = this.computeExteriorLuminance(smp.tunnelFactor)
        this.consist.update(this.spline, snap.s, {
          dt: 0,
          elapsed: this.elapsed,
          speedMs: snap.speedMs,
          accelerationMs2: snap.accelerationMs2,
          daylightFactor: this.atmosphere.daylightFactor,
          exteriorLuminance: extLum,
          wetness: this.lastClimate.wetness,
          tunnelFactor: smp.tunnelFactor,
          weather: this.lastClimate.dominantWeather,
          skyHorizon: this.atmosphere.skyHorizonColor,
          cameraMode: 'exterior',
          viewpointProfile: zoomProfile,
          cameraWorldPos: this.cameraRig.camera.position,
          camera: this.cameraRig.camera,
          lodState: rf.lodState,
          activeCarriage: s.activeCarriage,
          cabinLampsOn: s.cabinLampsOn,
          cabinPowerFactor: snap.borderPowerFactor,
          stoveLit: s.stoveLit,
          curtainsClosed: s.curtainsClosed,
          berthCurtainsClosed: s.berthCurtainsClosed,
          compartmentDoorOpen: s.compartmentDoorOpen,
          enabledProps: this.getEnabledPropsSet(s.enabledProps),
          radioPlaying: !s.audioMuted && s.radioVolume > 0.02,
          stationPhase: snap.phase,
          stationPlatformSide: (snap.currentStation ?? snap.nextStation).platformSide,
          doorsCommandOpen: snap.doorsOpen
        })
        const pose = this.consist.getActiveCarriageWorldPose(s.activeCarriage, s.activeSeatIndex)
        this.worldStreamer.update(snap.s, this.elapsed, {
          sunDir: this.atmosphere.sunDirection,
          skyHorizon: this.atmosphere.skyHorizonColor,
          skyZenith: this.atmosphere.skyZenithColor,
          sunColor: this.atmosphere.sunLightColor,
          daylightFactor: this.atmosphere.daylightFactor,
          exteriorLuminance: extLum,
          wetness: this.lastClimate.wetness,
          snowCover: this.lastClimate.snowCover,
          snowLineM: this.lastClimate.snowLineM,
          trackElevationM: this.lastClimate.trackElevationM,
          seasonSnow: this.lastClimate.seasonSnow,
      temperatureC: this.lastClimate.temperatureC,
          auroraVisibility: this.atmosphere.auroraVisibility,
          cabinLampsOn: s.cabinLampsOn,
          cabinPowerFactor: snap.borderPowerFactor,
          focusPos: smp.pos,
          cameraMode: 'exterior',
          cameraPos: this.cameraRig.camera.position,
          camera: this.cameraRig.camera,
          carriagePos: pose.cabinCenter,
          shadowPolicy: rf.shadowPolicy,
          lodState: rf.lodState
        })
        if (!skipRender) {
          this.renderFrame()
        }
        return {
          cameraDistanceM: Math.round(eye.distanceTo(target) * 100) / 100,
          cameraNear: Math.round(this.cameraRig.camera.near * 1000) / 1000,
          cameraFar: Math.round(this.cameraRig.camera.far * 10) / 10,
          eye: [
            Math.round(eye.x * 100) / 100,
            Math.round(eye.y * 100) / 100,
            Math.round(eye.z * 100) / 100
          ],
          target: [
            Math.round(target.x * 100) / 100,
            Math.round(target.y * 100) / 100,
            Math.round(target.z * 100) / 100
          ]
        }
      },
      getOriginOffsetForTest: () => this.spline.originOffset.toArray(),
      getCameraPoseForTest: () => {
        const st = useTrainStore.getState()
        const { carPos, carQuat } = this.consist.getActiveCarriageWorldPose(st.activeCarriage, st.activeSeatIndex)
        const cam = this.cameraRig.camera
        const inv = carQuat.clone().invert()
        const local = cam.position.clone().sub(carPos).applyQuaternion(inv)
        const rel = inv.multiply(cam.quaternion)
        return [...local.toArray(), ...rel.toArray(), this.elapsed, this.stationMotion.s]
      },
      renderShadowProbeView: (pose: number[] | null) => {
        const cam = this.cameraRig.camera
        const live = [...cam.position.toArray(), ...cam.quaternion.toArray()]
        const csm = this.atmosphere.csmShadowNode
        const trains = [this.consist.group, this.passingTrain.group]
        const wasVisible = trains.map((g) => g.visible)
        if (pose) {
          cam.position.fromArray(pose, 0)
          cam.quaternion.fromArray(pose, 3)
          cam.updateMatrixWorld()
        }
        for (const g of trains) g.visible = false
        csm.suspendUpdates = true
        this.renderFrame()
        csm.suspendUpdates = false
        trains.forEach((g, i) => (g.visible = wasVisible[i]))
        cam.position.fromArray(live, 0)
        cam.quaternion.fromArray(live, 3)
        cam.updateMatrixWorld()
        return { pose: live, originShifts: this.spline.originShiftCount, origin: this.spline.originOffset.toArray() }
      },
      getShadowMapRenderCount: () => {
        if (this.shadowMapRenderCount < 0) {
          this.shadowMapRenderCount = 0
          const prev = this.scene.onBeforeRender
          this.scene.onBeforeRender = (renderer, scene, camera, ...rest) => {
            if ((camera as THREE.OrthographicCamera).isOrthographicCamera) this.shadowMapRenderCount++
            prev.call(scene, renderer, scene, camera, ...rest)
          }
        }
        return this.shadowMapRenderCount
      },
      captureFrame: () => {
        this.renderFrame()
        try {
          return this.canvas.toDataURL('image/png')
        } catch {
          return null
        }
      }
    }
    window.__CHILL_WINDOW_ENGINE__ = handle
  }

  public dispose(): void {
    this.enteredRide = false
    this.jumpSettle = null
    setStationKitCurtainActive(false)
    this.bladeGrass?.dispose()
    this.bladeGrass = null
    if (this.disposed) return
    this.disposed = true
    this.stopTick()
    if (this.backgroundTimerId !== null) {
      window.clearInterval(this.backgroundTimerId)
      this.backgroundTimerId = null
    }
    if (this.carriageSwapTimer !== null) {
      window.clearTimeout(this.carriageSwapTimer)
      this.carriageSwapTimer = null
    }
    if (this.carriageFadeTimer !== null) {
      window.clearTimeout(this.carriageFadeTimer)
      this.carriageFadeTimer = null
    }
    this.cancelPendingViewpointFade()
    this.unsubStore?.()
    this.abortController.abort()
    this.cabinInteraction?.dispose()
    this.cameraRig?.dispose()
    this.consist?.dispose()
    this.passingTrain?.dispose()
    this.pbrLibrary?.dispose()
    this.pbrLibrary = null
    this.assets?.dispose()
    this.worldStreamer?.dispose()
    this.stationManager?.dispose()
    this.unsubscribeTrain?.()
    this.trainExteriors?.dispose()
    this.valleyMist?.dispose()
    this.disposePostProcessNodes()
    this.atmosphere?.dispose()
    this.soundscape?.dispose()
    this.renderer?.dispose()
    if (typeof window !== 'undefined' && window.__CHILL_WINDOW_ENGINE__) {
      delete window.__CHILL_WINDOW_ENGINE__
    }
    if (import.meta.env.DEV && typeof window !== 'undefined') delete window.__chillControls
  }
}
