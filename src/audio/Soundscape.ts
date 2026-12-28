import type { TrainModelId } from '../rolling-stock/TrainModelSpec'
import { DRIVES, driveTones, rollingProfile, type TrackBed } from './railAcoustics'
import { StationSignals } from './stationSignals'
import type { CameraMode, StationPhase, WeatherPreset } from '../store/trainStore'
import type { TunnelStyle } from '../world/GlobalRailNetwork'
import { AcousticSpaces, type SpaceWeights } from './acousticSpaces'
import { BodyCreaks, type Creak, type CreakCause } from './bodyCreaks'
import { playBreakerClunk, type BreakerEventKind } from './breakerClunk'
import { PassingTrainSound, type PassingEncounter, type PassingSound } from './passingTrain'
import { resolveRainOnGlass, type RainOnGlass } from './rainOnGlass'
import { StationAmbience } from './stationAmbience'
import { SWITCH_GAP_SEC, playSwitchKnock } from './switchKnock'
import { resolveAudioContextConstructor, shouldResumeAudioContextState } from '../core/mobileCompat'
import {
  DEFAULT_RADIO_CHANNEL,
  RADIO_CHANNELS,
  getRadioChannelLabel,
  getRadioChannelMeta,
  getRadioChannelShortLabel,
  resolveRadioChannelId,
  type RadioChannelId,
  type RadioChannelMeta
} from './radioChannels'
export {
  DEFAULT_RADIO_CHANNEL,
  RADIO_CHANNELS,
  getRadioChannelLabel,
  getRadioChannelMeta,
  getRadioChannelShortLabel,
  resolveRadioChannelId,
  type RadioChannelId,
  type RadioChannelMeta
}

export type CabinFoleyKind = 'shade' | 'curtain' | 'door' | 'switch' | 'prop' | 'seat'
export type DoorFoleyKind = 'open' | 'close'
export type PassingWhooshKind = 'mast' | 'bridge' | 'tunnel' | 'canopy'

/** Background-tab resilient Web Audio lookahead cadence (survives 1 Hz browser background throttling). */
export const FOCUS_SCHEDULER_INTERVAL_MS = 350
export const FOCUS_SCHEDULER_LOOKAHEAD_SEC = 2.5

/** Calm background-track crossfade: the old track fades over ~1.5 s, the new one rises over 2.4 s. */
export const BACKGROUND_FADE_TIME_CONSTANT = 0.5
export const BACKGROUND_FADE_OUT_SEC = 1.6
export const BACKGROUND_FADE_IN_SEC = 2.4

export interface TrainAudioMotion {
  train?: TrainModelId
  country?: string
  trackBed?: TrackBed
  branch?: boolean
  levelCrossing?: boolean
  speedRatio: number
  /** Physical acceleration in m/s^2 (positive = pulling, negative = braking) */
  acceleration: number
  weather: WeatherPreset
  cameraMode: CameraMode
  /** Smooth [0..1] tunnel enclosure factor */
  tunnelFactor?: number
  /** A subsea bore keeps out more wind than a mountain tunnel */
  tunnelStyle?: TunnelStyle | null
  stoveLit?: boolean
  /** Current station phase for traction & regen brake phrasing */
  stationPhase?: StationPhase
  /** Actual forward speed in km/h (optional; inferred from speedRatio * 200 when omitted) */
  speedKmh?: number
  /** Smooth [0..1] sliding plug-door opening progress for edge-triggered pneumatic foley */
  doorOpenProgress?: number
  /** Normalized electric drive effort from StationMotion (`-1` full regen brake, `0` coasting, `+1` full pull) */
  tractionEffort?: number
  /** True during natural aerodynamic/rolling coast phases between traction pulls */
  isCoasting?: boolean
  /** Instantaneous Davis aerodynamic + rolling resistance deceleration magnitude (m/s^2, >= 0) */
  dragDecelMps2?: number
  /** Local railway vertical grade in percent (`+` uphill, `-` downhill) */
  gradePct?: number
  /** Smooth [0..1] bridge / viaduct exposure factor */
  viaductFactor?: number
  /** Smooth [0..1] alpine snow-shed enclosure factor */
  snowShedFactor?: number
  /** Distance to upcoming station (m) for subtle turnout/frog accents near stations */
  distanceToNextStationM?: number
  /** Distance (m) to the nearest stop, before or behind the train */
  stationDistanceM?: number
  /** Signed curvature (1/m) of the track under the train */
  curvature?: number
  /** World heading (rad) of the train and of the rider's view */
  trainHeadingRad?: number
  viewHeadingRad?: number
  /** The train on the other track */
  passing?: PassingEncounter
  /** Strength [0..1] of the switch under the rider's car in this frame, 0 for none */
  switchHit?: number
  /** True while coasting through a border neutral section (VCB open: zero traction/regen/HVAC power) */
  neutralSection?: boolean
}

export interface TrainSoundMix {
  /** Hero warm air-suspension rolling & ballast bed gain (alias of railBodyGain) */
  rollingGain: number
  /** Semantic alias of rollingGain representing deep air-suspension rolling body (42-180 Hz) */
  railBodyGain: number
  rollingCutoffHz: number
  /** Continuous damped steel-on-steel rail sing bed (190-960 Hz) */
  railSingGain: number
  railSingFreqHz: number
  railSingQ: number
  /** Subtle deeply damped underfloor electric traction purr (subdued << railBodyGain inside cabins) */
  tractionGain: number
  brakeGain: number
  tractionHz: number
  tractionSideHz: number
  tractionMotorHz: number
  brakeSideHz: number
  brakeMotorHz: number
  gearHz: number
  gearShare: number
  tractionFilterHz: number
  brakeHz: number
  brakeInverterGain: number
  railInterval: number
  railGain: number
  railFreqHz: number
  railQ: number
  /** [0..1] metallic expansion-joint / station-frog clack accent on bridges & approaches */
  bridgeOrStationJointAccent: number
  brakePulseInterval: number
  brakePulseGain: number
  windGain: number
  windCutoffHz: number
  /** Pressurized-cabin HVAC airflow shimmer gain (present even at 0 km/h inside window/cabin) */
  hvacGain: number
  hvacDuctHz: number
  hvacAirHz: number
  hvacAirTrim: number
  auxFundamentalHz: number
  compressorHumGain: number
  coolingBlowerGain: number
  coolingBlowerHz: number
  /** Low-pass cutoff for exterior rails/wind/traction (`840 Hz` interior, `14.5 kHz` exterior) */
  exteriorCutoffHz: number
  /** Low-pass cutoff for cabin focus music, HVAC & foley (`12 kHz` crisp interior, `650 Hz` muffled exterior) */
  interiorPresenceCutoffHz: number
  /** Linear gain for cabin focus music & cabin presence (`1.0` interior, `0.316` = `-10 dB` exterior) */
  interiorPresenceGain: number
  /** True when the cabin ambient glow / stove hearth is active and listener is inside */
  stoveHearthActive: boolean
}

export interface SoundscapeTopologyDiagnostics {
  running: boolean
  muted: boolean
  contextState: AudioContextState | 'uninitialized'
  sampleRate: number
  hasCompressor: boolean
  hasLimiter: boolean
  hasAnalyser: boolean
  hasReverb: boolean
  masterTargetGain: number
  radioChannel: RadioChannelId | null
  radioBusTargetGain: number
  exteriorFilterHz: number
  interiorPresenceFilterHz: number
  interiorPresenceGain: number
  hasHearthBus: boolean
  hasHvacBus: boolean
  hasFoleyBus: boolean
  railBodyGain: number
  railSingGain: number
  rainPatterGain: number
  tractionHz: number
  tractionGain: number
  brakeHz: number
  brakeInverterGain: number
  hvacGain: number
  coolingBlowerGain: number
  spaces: SpaceWeights
  rainBrightHz: number
  rainPan: number
  stationPresence: number
  creakCount: Record<CreakCause, number>
  switchCount: number
  neutralSection: boolean
  breakerEventCount: number
  breakerOpenCount: number
  breakerCloseCount: number
  lastBreakerEvent: BreakerEventKind | null
  passingTrain: PassingSound
  railPulseCount: number
  hornTriggerCount: number
  bellTriggerCount: number
  chimeTriggerCount: number
  doorWarningCount: number
  lastChimeKind: 'arrival' | 'departure' | null
  doorOpenTriggerCount: number
  doorCloseTriggerCount: number
  foleyTriggerCount: number
  lastFoleyKind: CabinFoleyKind | null
  tunnelWhooshCount: number
  passingWhooshCount: number
  passingWhooshByKind: Record<PassingWhooshKind, number>
  lastPassingWhooshKind: PassingWhooshKind | null
  focusMusicNoteCount: number
  focusMusicSchedulerActive: boolean
  focusMusicLookaheadSec: number
  /** Live AnalyserNode telemetry (only computed on demand when requested) */
  analyserRms: number
  analyserRmsDb: number
  analyserPeak: number
  analyserPeakDb: number
  analyserDominantHz: number
  clipped: boolean
}

interface MusicTrackNode {
  element: HTMLAudioElement
  source: AudioNode
  gain: GainNode
  pauseTimer: ReturnType<typeof setTimeout> | null
}

function clamp(v: number, lo = 0, hi = 1): number {
  return Math.min(Math.max(v, lo), hi)
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0))
  return t * t * (3 - 2 * t)
}

export function createEmptyMix(): TrainSoundMix {
  return {
    rollingGain: 0,
    railBodyGain: 0,
    rollingCutoffHz: 95,
    railSingGain: 0,
    railSingFreqHz: 240,
    railSingQ: 1.4,
    tractionGain: 0,
    brakeGain: 0,
    tractionHz: 510,
    tractionSideHz: 1020,
    tractionMotorHz: 52,
    brakeSideHz: 1020,
    brakeMotorHz: 52,
    gearHz: 0,
    gearShare: 0.14,
    tractionFilterHz: 980,
    brakeHz: 510,
    brakeInverterGain: 0,
    railInterval: 1.2,
    railGain: 0,
    railFreqHz: 210,
    railQ: 1.2,
    bridgeOrStationJointAccent: 0,
    brakePulseInterval: 1.45,
    brakePulseGain: 0,
    windGain: 0,
    windCutoffHz: 540,
    hvacGain: 0,
    hvacDuctHz: 235,
    hvacAirHz: 790,
    hvacAirTrim: 0.13,
    auxFundamentalHz: 66.8,
    compressorHumGain: 0,
    coolingBlowerGain: 0,
    coolingBlowerHz: 390,
    exteriorCutoffHz: 840,
    interiorPresenceCutoffHz: 12000,
    interiorPresenceGain: 1.0,
    stoveHearthActive: false
  }
}

export function computeTrainSoundMixInto(motion: TrainAudioMotion, out: TrainSoundMix): TrainSoundMix {
  const speed = clamp(motion.speedRatio)
  const speedKmh = motion.speedKmh !== undefined ? Math.max(0, motion.speedKmh) : speed * 200
  const speed200 = clamp(speedKmh / 200, 0, 1)
  const accel = clamp(motion.acceleration / 1.4, -1, 1)
  const phase = motion.stationPhase

  const tunnel = clamp(motion.tunnelFactor ?? 0)
  const isSubseaTunnel = motion.tunnelStyle === 'subsea'
  const viaduct = clamp(motion.viaductFactor ?? 0)
  const isInterior = motion.cameraMode === 'window'
  const neutralSection = motion.neutralSection === true
  const neutralJointBoost = neutralSection ? 1 : 0

  const exteriorCutoffHz = isInterior ? 840 : 14500
  const interiorPresenceCutoffHz = isInterior ? 12000 : 650
  const interiorPresenceGain = isInterior ? 1.0 : 0.3162 // -10 dB muffled exterior bleed

  // Effort already includes grade compensation. A slowing train can be
  // coasting or even pulling uphill. Infer brake load only for a braking
  // controller reporting zero effort (the Portland envelope).
  const drive = DRIVES[motion.train ?? 'sbb-giruno-rabe501']
  const { hvac } = drive
  const dragDecel = Math.max(0, motion.dragDecelMps2 ?? 0)
  const effort = motion.tractionEffort ?? accel
  const powered = phase !== 'dwelling' && !neutralSection && !motion.isCoasting
  const pullingDrive = powered ? clamp(effort) : 0
  const decel = clamp((-motion.acceleration - dragDecel) / 1.05)
  const brakingDrive = motion.isCoasting ? 0 : phase === 'braking' && effort === 0 ? decel : clamp(-effort)
  const speedNorm65 = clamp(speedKmh / 65)
  // Distributed EMUs carry traction inverters & gears under passenger coaches;
  // power-concentrated trains isolate them in end power cars (quieter in cabin, bold outside).
  const inverterViewScale = isInterior ? drive.cabinLevel : drive.exteriorLevel
  driveTones(drive, speedKmh, out)
  const tractionOnset = 0.42 + 0.58 * smoothstep(0, 10, speedKmh)
  const tractionGain = pullingDrive * tractionOnset * (0.011 + speedNorm65 * 0.036) * inverterViewScale
  const regenZeroFade = smoothstep(0, 5.5, speedKmh)
  const brakeInverterGain = powered ? brakingDrive * regenZeroFade * (0.012 + speedNorm65 * 0.038) * inverterViewScale : 0
  // Helical gear mesh is audible beneath distributed-EMU floors, but only a faint frame-borne trace inside unpowered trailers.
  const gearEngagement = smoothstep(8, 28, speedKmh)
  const gearShare = gearEngagement * (drive.distributed ? 0.15 : isInterior ? 0.032 : 0.14)

  // --- Hero Bed 1: Warm Air-Suspension Welded-Rail & Ballast Rolling Body (42–180 Hz) ---
  const bed = rollingProfile(motion.trackBed, motion.country, motion.branch)
  const railBodyGain =
    bed.body * Math.pow(speed200, 0.88) * 0.358 * (1 + viaduct * 0.14)
  const rollingCutoffHz = isInterior ? 74 + speed200 * 106 : 185 + speed200 * 155

  // --- Hero Bed 2: Continuous Damped Steel-on-Steel Rail Sing (190–960 Hz) ---
  const railSingGain =
    bed.sing * Math.pow(speed200, 1.12) * (isInterior ? 0.145 : 0.235) * (1 + viaduct * 0.32)
  const railSingFreqHz = bed.lowHz + speed200 * (bed.highHz - bed.lowHz)
  const railSingQ = bed.q * (isInterior ? 1.35 + viaduct * 0.45 : 2.1 + viaduct * 0.65)

  // Ballasted texture only. Switch impacts are independent events on both beds.
  const nearStationFactor =
    typeof motion.distanceToNextStationM === 'number'
      ? 1 - smoothstep(140, 480, Math.abs(motion.distanceToNextStationM))
      : phase === 'approaching' || phase === 'braking' || phase === 'departing'
        ? 0.45
        : 0
  const bridgeOrStationJointAccent = clamp(Math.max(viaduct * 0.92, nearStationFactor * 0.78))
  const railInterval = bed.spacingM / Math.max(1, speedKmh / 3.6)
  const railGain =
    bed.joint * Math.pow(speed200, 0.82) *
    (isInterior ? 0.145 : 0.215) *
    (1 + bridgeOrStationJointAccent * 0.42) *
    (1 + neutralJointBoost * 0.38)
  const railFreqHz =
    (isInterior
      ? 175 + speed200 * 145 + bridgeOrStationJointAccent * 95
      : 460 + speed200 * 440 + bridgeOrStationJointAccent * 190) +
    neutralJointBoost * 65
  const railQ =
    (isInterior ? 1.25 + bridgeOrStationJointAccent * 0.65 : 2.15 + bridgeOrStationJointAccent * 0.8) +
    neutralJointBoost * 0.45

  // --- Weather & Exposed-Bridge Crosswind ---
  const windTunnelAtten = isSubseaTunnel ? 0.90 : 0.72
  const weatherWindBase =
    (motion.weather === 'rain'
      ? 0.135
      : motion.weather === 'snow'
        ? 0.088
        : motion.weather === 'mist'
          ? 0.056
          : 0.036) * (1 - tunnel * windTunnelAtten)
  const coastAeroBreath = motion.isCoasting ? clamp(dragDecel * 0.15, 0, 0.038) : 0
  const bridgeCrosswind = viaduct * (1 - tunnel * 0.8) * (0.045 + speed200 * 0.085)
  const speedWindScale = isSubseaTunnel ? 1 - tunnel * 0.34 : 1.0
  const windGain =
    weatherWindBase + Math.pow(speed200, 1.18) * 0.088 * speedWindScale + bridgeCrosswind + coastAeroBreath
  const windCutoffHz =
    ((isInterior ? 460 : 820) + speed200 * 240 + viaduct * 360) * (isSubseaTunnel ? 1 - tunnel * 0.24 : 1.0)

  // --- Per-Train Cabin HVAC, Roof Compressor/HEP Hum & Power-Car Cooling Blowers ---
  const blower = (phase === 'dwelling' ? 0.68 : 1) * (1 - 0.42 * clamp(motion.doorOpenProgress ?? 0))
  const hvacGain = neutralSection ? 0 : blower * hvac.cabinLevel * (0.032 + speed200 * 0.012) * (isInterior ? 1 : 0.18)
  const compressorHumGain = neutralSection ? 0 : (phase === 'dwelling' ? 0.00042 : 0.00075) * hvac.auxLevel
  const driveLoad = Math.max(pullingDrive, brakingDrive * 0.85, phase === 'dwelling' ? 0.34 : 0.46)
  const coolingBlowerGain = neutralSection
    ? 0
    : hvac.blowerLevel * (0.006 + driveLoad * 0.019) * (isInterior ? 0.12 : 1.0)

  out.rollingGain = railBodyGain
  out.railBodyGain = railBodyGain
  out.rollingCutoffHz = rollingCutoffHz
  out.railSingGain = railSingGain
  out.railSingFreqHz = railSingFreqHz
  out.railSingQ = railSingQ
  out.tractionGain = tractionGain
  out.brakeGain = brakingDrive * regenZeroFade * (0.022 + speed200 * 0.12)
  out.gearShare = gearShare
  out.tractionFilterHz = isInterior ? drive.cabinCutoffHz : 1650
  out.brakeInverterGain = brakeInverterGain
  out.railInterval = railInterval
  out.railGain = railGain
  out.railFreqHz = railFreqHz
  out.railQ = railQ
  out.bridgeOrStationJointAccent = bridgeOrStationJointAccent
  out.brakePulseInterval = 1.45 - brakingDrive * 0.55
  out.brakePulseGain = brakingDrive * regenZeroFade * (0.026 + speed200 * 0.082)
  out.windGain = windGain
  out.windCutoffHz = windCutoffHz
  out.hvacGain = hvacGain
  out.hvacDuctHz = hvac.ductHz
  out.hvacAirHz = hvac.airHz
  out.hvacAirTrim = hvac.airTrim
  out.auxFundamentalHz = hvac.auxHz
  out.compressorHumGain = compressorHumGain
  out.coolingBlowerGain = coolingBlowerGain
  out.coolingBlowerHz = hvac.blowerHz
  out.exteriorCutoffHz = exteriorCutoffHz
  out.interiorPresenceCutoffHz = interiorPresenceCutoffHz
  out.interiorPresenceGain = interiorPresenceGain
  out.stoveHearthActive = motion.stoveLit !== false && isInterior
  return out
}

// Per-kind minimum cooldown (seconds) for aerodynamic passing Doppler impulses (prevents spam & clipping)
const PASSING_WHOOSH_COOLDOWNS: Record<PassingWhooshKind, number> = {
  mast: 0.52,
  bridge: 0.72,
  canopy: 0.85,
  tunnel: 1.55
}

// +9 dB makeup over legacy 0.56 base gain paired with master DynamicsCompressorNode + -1.5 dBFS
// brickwall headroom limiter so unmuted cruising has warm presence and zero digital clipping.
const MASTER_ACTIVE_GAIN = 1.58

/** Level of a creak at a stand. It grows with the noise of the ride, to 4 times that at full speed. */
const CREAK_LEVEL = 0.16

/**
 * Native Web Audio scenic railway soundscape with on-demand streaming background music.
 * Tailored for all 8 international rolling-stock types:
 * - Hero welded-rail, air-suspension rolling body, rail sing & real passing-object Doppler whooshes
 * - Distributed-EMU vs power-concentrated traction VVVF, stator motor hum, helical gear mesh & cooling blowers
 * - Per-train cabin HVAC diffusers, roof auxiliary/HEP hum, horns, onboard PA chimes & plug-door warnings
 * - Background music loaded strictly on demand via HTMLAudioElement routed into Web Audio
 * - Background-tab immune 2.5-second lookahead scheduler driven by setInterval (never rAF!)
 * Strictly muted on boot until explicitly enabled by user click.
 */
export class Soundscape {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private compressor: DynamicsCompressorNode | null = null
  private limiter: DynamicsCompressorNode | null = null
  private analyser: AnalyserNode | null = null
  private analyserTimeBuf: Float32Array<ArrayBuffer> | null = null
  private analyserFreqBuf: Uint8Array<ArrayBuffer> | null = null

  private exteriorFilter: BiquadFilterNode | null = null
  private interiorPresenceFilter: BiquadFilterNode | null = null
  private interiorPresenceGainNode: GainNode | null = null
  private railsBus: GainNode | null = null
  /** What the rider hears through the glass and the doors, past the filter for outside sounds. */
  private glassBus: GainNode | null = null
  private radioBus: GainNode | null = null
  private hasReverb = false
  private readonly musicTracks = new Map<RadioChannelId, MusicTrackNode>()
  private hearthBus: GainNode | null = null
  private hvacBus: GainNode | null = null
  private foleyBus: GainNode | null = null
  private signals: StationSignals | null = null
  private jointBus: GainNode | null = null
  private compressorHum: GainNode | null = null
  private compressorOscA: OscillatorNode | null = null
  private compressorOscB: OscillatorNode | null = null
  private coolingBlowerBp: BiquadFilterNode | null = null
  private coolingBlowerGain: GainNode | null = null

  // Continuous environment & propulsion nodes
  private rollingLp: BiquadFilterNode | null = null
  private rollingGain: GainNode | null = null
  private railSingBp: BiquadFilterNode | null = null
  private railSingGain: GainNode | null = null
  private tractionFilter: BiquadFilterNode | null = null
  private tractionGain: GainNode | null = null
  private tractionGearGain: GainNode | null = null
  private brakeGain: GainNode | null = null
  private brakeInverterGain: GainNode | null = null
  private brakeGearGain: GainNode | null = null
  private windBp: BiquadFilterNode | null = null
  private windGain: GainNode | null = null
  private rainPatterGain: GainNode | null = null
  private rainBrightLp: BiquadFilterNode | null = null
  private rainPan: StereoPannerNode | null = null
  private hvacGain: GainNode | null = null
  private hvacBodyBp: BiquadFilterNode | null = null
  private hvacAirBp: BiquadFilterNode | null = null
  private hvacAirTrim: GainNode | null = null
  private spaces: AcousticSpaces | null = null
  private stationAmbience: StationAmbience | null = null
  private passingTrain: PassingTrainSound | null = null

  private tractionOsc: OscillatorNode | null = null
  private tractionSideOsc: OscillatorNode | null = null
  private tractionMotorOsc: OscillatorNode | null = null
  private tractionHarm: OscillatorNode | null = null
  private brakeOsc: OscillatorNode | null = null
  private brakeSideOsc: OscillatorNode | null = null
  private brakeMotorOsc: OscillatorNode | null = null
  private brakeHarm: OscillatorNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  private steadySources: AudioScheduledSourceNode[] = []

  // Independent background-tab resilient lookahead scheduler timer (NEVER rAF!)
  private schedulerTimer: ReturnType<typeof setInterval> | null = null
  private visibilityListenerBound = false

  private muted = true
  private railsVolume = 0.76
  private radioVolume = 0.56
  private radioChannel: RadioChannelId | null = null
  private running = false

  // Scheduler cursors (in AudioContext seconds)
  private lastRailPulseAt: number | null = null
  private railPulseCount = 0
  private nextBrakePulseAt = 0
  private nextCrackleAt = 0
  private nextRainDropAt = 0

  private speedRatio = 0
  private lastCameraIsInterior = true

  // Reusable zero-allocation mix buffer & edge-detection latches
  private readonly cachedMix: TrainSoundMix = createEmptyMix()
  private readonly rain: RainOnGlass = { gain: 0, brightHz: 1500, pan: 0, dropGapSec: 0.4 }
  private readonly creaks = new BodyCreaks()
  private readonly creakCount: Record<CreakCause, number> = { curve: 0, brake: 0, switch: 0 }
  private switchCount = 0
  private lastSwitchAt = -10
  private lastDoorState: 'open' | 'closed' | null = null
  private lastDoorProgress: number | null = null
  private lastTunnelZone: 'outside' | 'inside' | null = null
  private lastNeutralSection = false
  private hvacSpoolUntil = -10
  private breakerEventCount = 0
  private breakerOpenCount = 0
  private breakerCloseCount = 0
  private lastBreakerEvent: BreakerEventKind | null = null

  // Passing Doppler per-kind rate limiters (in ctx.currentTime seconds)
  private readonly lastWhooshAt: Record<PassingWhooshKind, number> = {
    mast: -10,
    bridge: -10,
    tunnel: -10,
    canopy: -10
  }

  // Lightweight diagnostic counters (zero allocations)
  private doorOpenTriggerCount = 0
  private doorCloseTriggerCount = 0
  private foleyTriggerCount: number = 0
  private lastFoleyKind: CabinFoleyKind | null = null
  private tunnelWhooshCount = 0
  private passingWhooshCount = 0
  private readonly passingWhooshByKind: Record<PassingWhooshKind, number> = {
    mast: 0,
    bridge: 0,
    tunnel: 0,
    canopy: 0
  }
  private lastPassingWhooshKind: PassingWhooshKind | null = null
  private readonly focusMusicNoteCount = 0

  public get isRunning(): boolean {
    return this.running
  }

  public get isMuted(): boolean {
    return this.muted
  }

  public getRadioChannel(): RadioChannelId | null {
    return this.radioChannel
  }

  public getTopologyDiagnostics(): SoundscapeTopologyDiagnostics {
    let rms = 0
    let peak = 0
    let dominantHz = 0
    if (this.analyser && this.ctx && this.running) {
      if (!this.analyserTimeBuf) {
        this.analyserTimeBuf = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4))
      }
      if (!this.analyserFreqBuf) {
        this.analyserFreqBuf = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount))
      }
      this.analyser.getFloatTimeDomainData(this.analyserTimeBuf)
      let sumSq = 0
      for (let i = 0; i < this.analyserTimeBuf.length; i++) {
        const s = this.analyserTimeBuf[i]
        sumSq += s * s
        const a = Math.abs(s)
        if (a > peak) peak = a
      }
      rms = Math.sqrt(sumSq / Math.max(1, this.analyserTimeBuf.length))

      this.analyser.getByteFrequencyData(this.analyserFreqBuf)
      let maxBin = 0
      let maxMag = 0
      for (let i = 1; i < this.analyserFreqBuf.length; i++) {
        const mag = this.analyserFreqBuf[i]
        if (mag > maxMag) {
          maxMag = mag
          maxBin = i
        }
      }
      if (maxMag > 0) {
        dominantHz = Math.round(((maxBin * this.ctx.sampleRate) / this.analyser.fftSize) * 10) / 10
      }
    }

    const rmsDb = rms > 1e-6 ? Math.round(20 * Math.log10(rms) * 10) / 10 : -120
    const peakDb = peak > 1e-6 ? Math.round(20 * Math.log10(peak) * 10) / 10 : -120

    return {
      running: this.running,
      muted: this.muted,
      contextState: this.ctx?.state ?? 'uninitialized',
      sampleRate: this.ctx?.sampleRate ?? 0,
      hasCompressor: Boolean(this.compressor),
      hasLimiter: Boolean(this.limiter),
      hasAnalyser: Boolean(this.analyser),
      hasReverb: this.hasReverb,
      masterTargetGain: this.muted ? 0 : MASTER_ACTIVE_GAIN,
      radioChannel: this.radioChannel,
      radioBusTargetGain: this.radioTargetGain(),
      exteriorFilterHz: Math.round((this.exteriorFilter?.frequency.value ?? 840) * 10) / 10,
      interiorPresenceFilterHz: Math.round((this.interiorPresenceFilter?.frequency.value ?? 12000) * 10) / 10,
      interiorPresenceGain: Math.round((this.interiorPresenceGainNode?.gain.value ?? 1.0) * 1000) / 1000,
      hasHearthBus: Boolean(this.hearthBus),
      hasHvacBus: Boolean(this.hvacBus),
      hasFoleyBus: Boolean(this.foleyBus),
      railBodyGain: Math.round(this.cachedMix.railBodyGain * 10000) / 10000,
      railSingGain: Math.round(this.cachedMix.railSingGain * 10000) / 10000,
      rainPatterGain: Math.round(this.rain.gain * 10000) / 10000,
      tractionHz: Math.round(this.cachedMix.tractionHz * 10) / 10,
      tractionGain: Math.round(this.cachedMix.tractionGain * 10000) / 10000,
      brakeHz: Math.round(this.cachedMix.brakeHz * 10) / 10,
      brakeInverterGain: Math.round(this.cachedMix.brakeInverterGain * 10000) / 10000,
      hvacGain: Math.round(this.cachedMix.hvacGain * 10000) / 10000,
      coolingBlowerGain: Math.round(this.cachedMix.coolingBlowerGain * 10000) / 10000,
      spaces: { ...(this.spaces?.weights ?? { tunnel: 0, viaduct: 0, canopy: 0 }) },
      rainBrightHz: Math.round(this.rain.brightHz),
      rainPan: Math.round(this.rain.pan * 100) / 100,
      stationPresence: Math.round((this.stationAmbience?.presence ?? 0) * 1000) / 1000,
      creakCount: { ...this.creakCount },
      switchCount: this.switchCount,
      neutralSection: this.lastNeutralSection,
      breakerEventCount: this.breakerEventCount,
      breakerOpenCount: this.breakerOpenCount,
      breakerCloseCount: this.breakerCloseCount,
      lastBreakerEvent: this.lastBreakerEvent,
      passingTrain: { ...(this.passingTrain?.state ?? { doppler: 1, roar: 0, air: 0, pan: 0, thump: 0 }) },
      railPulseCount: this.railPulseCount,
      hornTriggerCount: this.signals?.horns ?? 0,
      bellTriggerCount: this.signals?.bells ?? 0,
      chimeTriggerCount: this.signals?.chimes ?? 0,
      doorWarningCount: this.signals?.doorWarnings ?? 0,
      lastChimeKind: this.signals?.lastChime ?? null,
      doorOpenTriggerCount: this.doorOpenTriggerCount,
      doorCloseTriggerCount: this.doorCloseTriggerCount,
      foleyTriggerCount: this.foleyTriggerCount,
      lastFoleyKind: this.lastFoleyKind,
      tunnelWhooshCount: this.tunnelWhooshCount,
      passingWhooshCount: this.passingWhooshCount,
      passingWhooshByKind: { ...this.passingWhooshByKind },
      lastPassingWhooshKind: this.lastPassingWhooshKind,
      focusMusicNoteCount: this.focusMusicNoteCount,
      focusMusicSchedulerActive: this.schedulerTimer !== null,
      focusMusicLookaheadSec: FOCUS_SCHEDULER_LOOKAHEAD_SEC,
      analyserRms: Math.round(rms * 100000) / 100000,
      analyserRmsDb: rmsDb,
      analyserPeak: Math.round(peak * 100000) / 100000,
      analyserPeakDb: peakDb,
      analyserDominantHz: dominantHz,
      clipped: peak >= 0.99
    }
  }

  /**
   * Warm the browser/OS audio HAL device descriptor during boot splash with zero audio nodes
   * connected and immediately close the probe context (remains strictly muted & stopped on boot!).
   * Prevents the ~220ms synchronous CoreAudio HAL init freeze on the user's first Sound/Radio click.
   */
  public prewarmAudioDevice(): void {
    const AudioCtx = resolveAudioContextConstructor()
    if (this.running || !AudioCtx) return
    try {
      const probe = new AudioCtx({ latencyHint: 'playback' })
      void probe.close().catch(() => {})
    } catch {
      // Ignore if AudioContext cannot be constructed before gesture
    }
  }

  /** Some browsers only open audio inside a click. Do it there and stay silent until the ride starts. */
  public prime(): void {
    if (!this.running) this.startGraph()
    if (this.ctx && shouldResumeAudioContextState(this.ctx.state)) void this.ctx.resume().catch(() => {})
  }

  public async unlockAndUnmute(railsVol = 0.76, radioVol = 0.56): Promise<boolean> {
    this.railsVolume = clamp(railsVol)
    this.radioVolume = clamp(radioVol)
    if (!this.running) {
      this.startGraph()
    }
    if (!this.ctx || !this.running) {
      this.muted = true
      return false
    }
    if (shouldResumeAudioContextState(this.ctx.state)) {
      try {
        await this.ctx.resume()
      } catch {
        this.muted = true
        this.applyBusGains(0.05)
        return false
      }
    }
    if (this.ctx.state !== 'running') {
      this.muted = true
      this.applyBusGains(0.05)
      return false
    }
    this.muted = false
    this.applyBusGains(0.32)
    this.syncMusicTrackPlayback(this.ctx.currentTime)
    this.syncScheduleCursorsToNow(this.ctx.currentTime, 0.08)
    this.runLookaheadScheduler()
    return true
  }

  public setMuted(muted: boolean): void {
    this.muted = muted
    if (this.running && this.ctx) {
      this.applyBusGains(0.22)
      if (muted) {
        this.pauseAllMusicTracks(this.ctx.currentTime)
      } else {
        this.syncMusicTrackPlayback(this.ctx.currentTime)
        this.syncScheduleCursorsToNow(this.ctx.currentTime, 0.08)
        this.runLookaheadScheduler()
      }
    }
  }

  public setRailsVolume(vol: number): void {
    this.railsVolume = clamp(vol)
    if (this.running) this.applyBusGains(0.16)
  }

  public setRadioVolume(vol: number): void {
    this.radioVolume = clamp(vol)
    if (this.running) {
      this.applyBusGains(0.16)
      if (!this.muted && this.radioVolume > 0.005 && this.ctx) {
        this.syncMusicTrackPlayback(this.ctx.currentTime)
        this.runLookaheadScheduler()
      }
    }
  }

  /** Picks the background track, or `null` for none. Fades out the old track and fades in the new one. */
  public setRadioChannel(channel: RadioChannelId | string | null): void {
    const resolved = channel === null ? null : resolveRadioChannelId(channel)
    if (resolved === this.radioChannel) return
    this.radioChannel = resolved
    if (!this.ctx || !this.running) return
    const now = this.ctx.currentTime
    this.applyBusGains(BACKGROUND_FADE_TIME_CONSTANT)
    this.syncMusicTrackPlayback(now)
    if (!this.muted) {
      this.runLookaheadScheduler()
    }
  }

  private radioTargetGain(): number {
    return this.radioChannel ? this.radioVolume : 0
  }

  private setTimeoutFn(): typeof globalThis.setTimeout {
    return typeof window !== 'undefined' && typeof window.setTimeout === 'function'
      ? window.setTimeout.bind(window)
      : globalThis.setTimeout.bind(globalThis)
  }

  private clearTimeoutFn(): typeof globalThis.clearTimeout {
    return typeof window !== 'undefined' && typeof window.clearTimeout === 'function'
      ? window.clearTimeout.bind(window)
      : globalThis.clearTimeout.bind(globalThis)
  }

  private getOrCreateMusicTrack(channel: RadioChannelId): MusicTrackNode | null {
    const existing = this.musicTracks.get(channel)
    if (existing) return existing
    if (!this.ctx || !this.radioBus) return null
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null
    if (typeof this.ctx.createMediaElementSource !== 'function') return null

    const meta = getRadioChannelMeta(channel)
    if (!meta) return null

    const element = document.createElement('audio')
    element.preload = 'none'
    element.loop = true
    element.src = meta.src

    const source = this.ctx.createMediaElementSource(element)
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(0.0001, this.ctx.currentTime)
    source.connect(gain)
    gain.connect(this.radioBus)

    const node: MusicTrackNode = { element, source, gain, pauseTimer: null }
    this.musicTracks.set(channel, node)
    return node
  }

  private syncMusicTrackPlayback(now: number): void {
    const clearT = this.clearTimeoutFn()
    const setT = this.setTimeoutFn()

    // Fade out and pause any non-selected tracks
    for (const [id, track] of this.musicTracks) {
      if (id === this.radioChannel && !this.muted) continue
      track.gain.gain.setTargetAtTime(0.0001, now, BACKGROUND_FADE_TIME_CONSTANT)
      if (track.pauseTimer !== null) clearT(track.pauseTimer)
      track.pauseTimer = setT(() => {
        track.pauseTimer = null
        try {
          track.element.pause()
        } catch {
          // ignore media pause errors
        }
      }, Math.round(BACKGROUND_FADE_OUT_SEC * 1000))
    }

    if (this.muted || !this.radioChannel || this.radioVolume <= 0.005) return

    const active = this.getOrCreateMusicTrack(this.radioChannel)
    const meta = getRadioChannelMeta(this.radioChannel)
    if (!active || !meta) return

    if (active.pauseTimer !== null) {
      clearT(active.pauseTimer)
      active.pauseTimer = null
    }

    const g = active.gain.gain
    if (active.element.paused) {
      g.setValueAtTime(0.0001, now)
      g.linearRampToValueAtTime(meta.gain, now + BACKGROUND_FADE_IN_SEC)
      try {
        const playResult = active.element.play()
        if (playResult && typeof playResult.catch === 'function') {
          void playResult.catch(() => {})
        }
      } catch {
        // Ignore playback errors in restricted/headless environments
      }
    } else {
      g.setTargetAtTime(meta.gain, now, BACKGROUND_FADE_TIME_CONSTANT)
    }
  }

  private pauseAllMusicTracks(now: number): void {
    const clearT = this.clearTimeoutFn()
    for (const track of this.musicTracks.values()) {
      if (track.pauseTimer !== null) {
        clearT(track.pauseTimer)
        track.pauseTimer = null
      }
      track.gain.gain.setTargetAtTime(0.0001, now, 0.12)
      try {
        track.element.pause()
      } catch {
        // ignore media pause errors
      }
    }
  }

  private applyBusGains(timeConstant: number): void {
    if (!this.ctx || !this.masterGain || !this.railsBus || !this.radioBus) return
    const now = this.ctx.currentTime
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : MASTER_ACTIVE_GAIN, now, timeConstant)
    this.railsBus.gain.setTargetAtTime(this.railsVolume, now, timeConstant)
    this.glassBus?.gain.setTargetAtTime(this.railsVolume, now, timeConstant)
    this.radioBus.gain.setTargetAtTime(this.radioTargetGain(), now, timeConstant)
    if (this.hearthBus) {
      this.hearthBus.gain.setTargetAtTime(this.railsVolume * 0.65, now, timeConstant)
    }
    if (this.hvacBus) {
      this.hvacBus.gain.setTargetAtTime(this.railsVolume * 0.88, now, timeConstant)
    }
    if (this.foleyBus) {
      this.foleyBus.gain.setTargetAtTime(this.railsVolume * 0.85, now, timeConstant)
    }
  }

  private syncScheduleCursorsToNow(now: number, leadSec = 0.06): void {
    const minNext = now + leadSec
    if (this.nextBrakePulseAt < now + 0.02) this.nextBrakePulseAt = minNext + 0.12
    if (this.nextCrackleAt < now + 0.02) this.nextCrackleAt = minNext + 0.2
    if (this.nextRainDropAt < now + 0.02) this.nextRainDropAt = minNext + 0.1
  }

  private readonly onVisibilityChange = (): void => {
    if (!this.running || !this.ctx) return
    // P0 Invariant: NEVER suspend or mute AudioContext when document.hidden === true!
    if (typeof document !== 'undefined' && document.hidden) {
      if (!this.muted) {
        // Proactively top up the full 2.5s lookahead buffer right as the tab transitions to background
        this.runLookaheadScheduler()
      }
      return
    }
    // Returning to foreground: clamp stale cursors cleanly so ZERO missed-note burst can occur
    const now = this.ctx.currentTime
    this.syncScheduleCursorsToNow(now, 0.05)
    if (!this.muted && shouldResumeAudioContextState(this.ctx.state)) {
      void this.ctx.resume().catch(() => {})
    }
  }

  /**
   * Independent 2.5-second lookahead scheduler driven by setInterval(350ms).
   * Survives browser background-tab 1 Hz timer throttling with zero Focus Music or rail cadence underruns!
   */
  public runLookaheadScheduler(): void {
    if (!this.running || !this.ctx || this.muted) return
    const now = this.ctx.currentTime
    const horizon = now + FOCUS_SCHEDULER_LOOKAHEAD_SEC
    this.signals?.scheduleBell(now)

    // Always clamp cursors forward so pause/sleep/tab-return never burst-schedules stale events
    this.syncScheduleCursorsToNow(now, 0.05)

    // 1. Continuous Welded-Rail Double-Bogie `ba-dum ... ba-dum` Cadence (continues smoothly in background!)
    if (this.speedRatio >= 0.04 && this.cachedMix.railGain > 0.002) {
      let railGuard = 0
      const interval = Math.max(0.28, this.cachedMix.railInterval)
      // Follow speed changes from the last queued impact, even if it is
      // still ahead of the audio clock. Never queue the same stroke twice.
      let next = this.lastRailPulseAt === null ? now + 0.13 : Math.max(now + 0.05, this.lastRailPulseAt + interval)
      while (next < horizon && railGuard < 10) {
        railGuard += 1
        this.emitRailClack(this.cachedMix, next)
        this.railPulseCount++
        this.lastRailPulseAt = next
        next += interval
      }
    } else {
      this.lastRailPulseAt = null
    }

    // 3. Regenerative / Pneumatic Air Brake Pulses
    if (this.speedRatio >= 0.04 && this.cachedMix.brakePulseGain > 0.005) {
      let brakeGuard = 0
      const interval = Math.max(0.55, this.cachedMix.brakePulseInterval)
      while (this.nextBrakePulseAt < horizon && brakeGuard < 6) {
        brakeGuard += 1
        this.emitAirBrakeHiss(this.cachedMix.brakePulseGain, this.nextBrakePulseAt)
        this.nextBrakePulseAt += interval
      }
    } else {
      this.nextBrakePulseAt = Math.max(this.nextBrakePulseAt, now + 0.35)
    }

    // 4. Subtle Panoramic-Glazing Raindrop Patter (when raining outside tunnels)
    if (this.rain.gain > 0.0008) {
      let rainGuard = 0
      while (this.nextRainDropAt < horizon && rainGuard < 20) {
        rainGuard += 1
        this.emitRaindropTick(this.nextRainDropAt)
        this.nextRainDropAt += this.rain.dropGapSec * (0.4 + Math.random() * 1.2)
      }
    } else {
      this.nextRainDropAt = Math.max(this.nextRainDropAt, now + 0.4)
    }

    // 5. Independent Subtle Cabin Ambient Hearth Warmth
    if (this.cachedMix.stoveHearthActive) {
      let crackleGuard = 0
      while (this.nextCrackleAt < horizon && crackleGuard < 6) {
        crackleGuard += 1
        this.emitHearthCrackle(this.nextCrackleAt, 0.38)
        this.nextCrackleAt += 0.65 + Math.random() * 1.45
      }
    } else {
      this.nextCrackleAt = Math.max(this.nextCrackleAt, now + 0.5)
    }
  }

  private startGraph(): void {
    const AudioCtx = resolveAudioContextConstructor()
    if (!AudioCtx) return
    if (this.running) return

    const ctx = new AudioCtx({ latencyHint: 'playback' })
    const master = ctx.createGain()
    master.gain.value = 0

    // Mastering DynamicsCompressorNode + -1.5 dBFS safe headroom limiter (zero digital clipping!)
    let compressor: DynamicsCompressorNode | null = null
    let limiter: DynamicsCompressorNode | null = null
    let outputTail: AudioNode = master
    if (typeof ctx.createDynamicsCompressor === 'function') {
      compressor = ctx.createDynamicsCompressor()
      compressor.threshold.value = -18
      compressor.knee.value = 18
      compressor.ratio.value = 4
      compressor.attack.value = 0.008
      compressor.release.value = 0.22
      master.connect(compressor)

      limiter = ctx.createDynamicsCompressor()
      limiter.threshold.value = -1.5
      limiter.knee.value = 0.5
      limiter.ratio.value = 20
      limiter.attack.value = 0.001
      limiter.release.value = 0.08
      compressor.connect(limiter)
      outputTail = limiter
    }

    // Optional AnalyserNode tapped on final mastered output (zero cost unless polled by diagnostics)
    let analyser: AnalyserNode | null = null
    if (typeof ctx.createAnalyser === 'function') {
      analyser = ctx.createAnalyser()
      analyser.fftSize = 1024
      analyser.smoothingTimeConstant = 0.72
      outputTail.connect(analyser)
      analyser.connect(ctx.destination)
    } else {
      outputTail.connect(ctx.destination)
    }

    // Exterior rails/wind/traction filter: warm muffled refuge inside (`840 Hz`) vs open air (`14.5 kHz`) outside!
    const exteriorFilter = ctx.createBiquadFilter()
    exteriorFilter.type = 'lowpass'
    exteriorFilter.frequency.value = 840
    exteriorFilter.Q.value = 0.7
    exteriorFilter.connect(master)

    // Cabin Focus Music, HVAC & tactile foley presence filter: crisp inside (`12 kHz`, 0 dB) vs softly muffled outside (`650 Hz`, -10 dB)!
    const interiorPresenceFilter = ctx.createBiquadFilter()
    interiorPresenceFilter.type = 'lowpass'
    interiorPresenceFilter.frequency.value = 12000
    interiorPresenceFilter.Q.value = 0.65
    const interiorPresenceGainNode = ctx.createGain()
    interiorPresenceGainNode.gain.value = 1.0
    interiorPresenceFilter.connect(interiorPresenceGainNode).connect(master)

    const railsBus = ctx.createGain()
    railsBus.gain.value = this.railsVolume
    railsBus.connect(exteriorFilter)

    const wetBus = ctx.createGain()
    wetBus.connect(exteriorFilter)
    this.spaces = new AcousticSpaces(ctx, railsBus, wetBus)

    const glassBus = ctx.createGain()
    glassBus.gain.value = this.railsVolume
    glassBus.connect(master)

    const radioBus = ctx.createGain()
    radioBus.gain.value = this.radioTargetGain()
    const radioWarmHp = ctx.createBiquadFilter()
    radioWarmHp.type = 'highpass'
    radioWarmHp.frequency.value = 34
    radioWarmHp.Q.value = 0.65
    const radioWarmLp = ctx.createBiquadFilter()
    radioWarmLp.type = 'lowpass'
    radioWarmLp.frequency.value = 14000
    radioWarmLp.Q.value = 0.6
    radioBus.connect(radioWarmHp).connect(radioWarmLp).connect(interiorPresenceFilter)

    const hasReverb = Boolean(this.spaces)

    const hearthBus = ctx.createGain()
    hearthBus.gain.value = this.railsVolume * 0.65
    hearthBus.connect(interiorPresenceFilter)

    const hvacBus = ctx.createGain()
    hvacBus.gain.value = this.railsVolume * 0.88
    hvacBus.connect(interiorPresenceFilter)

    const foleyBus = ctx.createGain()
    foleyBus.gain.value = this.railsVolume * 0.85
    foleyBus.connect(interiorPresenceFilter)

    const chimeFilter = ctx.createBiquadFilter()
    chimeFilter.type = 'lowpass'
    chimeFilter.frequency.value = 3400
    chimeFilter.Q.value = 0.55
    chimeFilter.connect(foleyBus)
    this.signals = new StationSignals(ctx, railsBus, chimeFilter)
    this.jointBus = ctx.createGain()
    this.jointBus.gain.value = 0
    this.jointBus.connect(railsBus)

    this.ctx = ctx
    this.masterGain = master
    this.compressor = compressor
    this.limiter = limiter
    this.analyser = analyser
    this.exteriorFilter = exteriorFilter
    this.interiorPresenceFilter = interiorPresenceFilter
    this.interiorPresenceGainNode = interiorPresenceGainNode
    this.railsBus = railsBus
    this.glassBus = glassBus
    this.radioBus = radioBus
    this.hasReverb = hasReverb
    this.hearthBus = hearthBus
    this.hvacBus = hvacBus
    this.foleyBus = foleyBus
    this.noiseBuffer = this.createNoiseBuffer(ctx)

    // --- Hero Track, Air-Suspension Rolling Body, Rail Sing & Weather Bus ---
    const rollingGain = ctx.createGain()
    const railSingGain = ctx.createGain()
    const tractionGain = ctx.createGain()
    const brakeGain = ctx.createGain()
    const windGain = ctx.createGain()
    const rainPatterGain = ctx.createGain()
    const coolingBlowerGain = ctx.createGain()
    rollingGain.gain.value = 0
    railSingGain.gain.value = 0
    tractionGain.gain.value = 0
    brakeGain.gain.value = 0
    windGain.gain.value = 0
    rainPatterGain.gain.value = 0
    coolingBlowerGain.gain.value = 0

    rollingGain.connect(railsBus)
    railSingGain.connect(railsBus)
    tractionGain.connect(railsBus)
    brakeGain.connect(railsBus)
    windGain.connect(railsBus)
    coolingBlowerGain.connect(railsBus)
    if (typeof ctx.createStereoPanner === 'function') {
      this.rainPan = ctx.createStereoPanner()
      rainPatterGain.connect(this.rainPan).connect(glassBus)
    } else {
      rainPatterGain.connect(glassBus)
    }

    this.rollingGain = rollingGain
    this.railSingGain = railSingGain
    this.tractionGain = tractionGain
    this.brakeGain = brakeGain
    this.windGain = windGain
    this.rainPatterGain = rainPatterGain
    this.coolingBlowerGain = coolingBlowerGain

    const noise = ctx.createBufferSource()
    noise.buffer = this.noiseBuffer
    noise.loop = true

    // 1. Sealed-cabin warm air-suspension rolling & ballast body (42–180 Hz)
    const rollingHp = ctx.createBiquadFilter()
    rollingHp.type = 'highpass'
    rollingHp.frequency.value = 42
    rollingHp.Q.value = 0.65
    const rollingLp = ctx.createBiquadFilter()
    rollingLp.type = 'lowpass'
    rollingLp.frequency.value = 108
    rollingLp.Q.value = 0.72
    this.rollingLp = rollingLp

    // 2. Continuous damped steel-on-steel welded rail sing (190–960 Hz)
    const railSingBp = ctx.createBiquadFilter()
    railSingBp.type = 'bandpass'
    railSingBp.frequency.value = 340
    railSingBp.Q.value = 1.4
    this.railSingBp = railSingBp

    const brakeHp = ctx.createBiquadFilter()
    brakeHp.type = 'highpass'
    brakeHp.frequency.value = 380
    const brakeLp = ctx.createBiquadFilter()
    brakeLp.type = 'lowpass'
    brakeLp.frequency.value = 1480

    const windBp = ctx.createBiquadFilter()
    windBp.type = 'bandpass'
    windBp.frequency.value = 540
    windBp.Q.value = 0.68
    this.windBp = windBp

    // 3. Soft rain-on-panoramic-glazing atmospheric wash (paired with discrete raindrop ticks)
    const rainHp = ctx.createBiquadFilter()
    rainHp.type = 'highpass'
    rainHp.frequency.value = 1200
    const rainLp = ctx.createBiquadFilter()
    rainLp.type = 'lowpass'
    rainLp.frequency.value = this.rain.brightHz
    this.rainBrightLp = rainLp

    // 4. Exterior power-car forced-air traction cooling blower wash (Acela / CR220J / TGV)
    const coolingBlowerBp = ctx.createBiquadFilter()
    coolingBlowerBp.type = 'bandpass'
    coolingBlowerBp.frequency.value = 390
    coolingBlowerBp.Q.value = 1.15
    this.coolingBlowerBp = coolingBlowerBp

    noise.connect(rollingHp).connect(rollingLp).connect(rollingGain)
    noise.connect(railSingBp).connect(railSingGain)
    noise.connect(brakeHp).connect(brakeLp).connect(brakeGain)
    noise.connect(windBp).connect(windGain)
    noise.connect(rainHp).connect(rainLp).connect(rainPatterGain)
    noise.connect(coolingBlowerBp).connect(coolingBlowerGain)
    this.stationAmbience = new StationAmbience(ctx, noise, glassBus)
    this.steadySources.push(...this.stationAmbience.sources)
    this.passingTrain = new PassingTrainSound(ctx, this.noiseBuffer!, railsBus)
    this.steadySources.push(...this.passingTrain.sources)

    // Per-train pressurized-cabin HVAC airflow shimmer (present inside window/cabin even at 0 km/h)
    const hvacGain = ctx.createGain()
    hvacGain.gain.value = 0
    hvacGain.connect(hvacBus)
    this.hvacGain = hvacGain

    const hvacBodyBp = ctx.createBiquadFilter()
    hvacBodyBp.type = 'bandpass'
    hvacBodyBp.frequency.value = 235
    hvacBodyBp.Q.value = 0.85
    this.hvacBodyBp = hvacBodyBp

    const hvacAirBp = ctx.createBiquadFilter()
    hvacAirBp.type = 'bandpass'
    hvacAirBp.frequency.value = 790
    hvacAirBp.Q.value = 0.9
    this.hvacAirBp = hvacAirBp

    const hvacAirTrim = ctx.createGain()
    hvacAirTrim.gain.value = 0.13
    this.hvacAirTrim = hvacAirTrim

    noise.connect(hvacBodyBp).connect(hvacGain)
    noise.connect(hvacAirBp).connect(hvacAirTrim).connect(hvacGain)

    // Per-train outside roof compressor / SIV auxiliary / 60 Hz HEP supply harmonics:
    // reflects off tunnels, parapets and station canopies without adding cabin sub-bass.
    this.compressorHum = ctx.createGain()
    this.compressorHum.gain.value = 0
    this.compressorHum.connect(railsBus)
    const compOscA = ctx.createOscillator()
    compOscA.type = 'sine'
    compOscA.frequency.value = 66.8
    const compTrimA = ctx.createGain()
    compTrimA.gain.value = 1.0
    compOscA.connect(compTrimA).connect(this.compressorHum)
    compOscA.start()

    const compOscB = ctx.createOscillator()
    compOscB.type = 'triangle'
    compOscB.frequency.value = 133.6
    const compTrimB = ctx.createGain()
    compTrimB.gain.value = 0.34
    compOscB.connect(compTrimB).connect(this.compressorHum)
    compOscB.start()

    this.compressorOscA = compOscA
    this.compressorOscB = compOscB
    this.steadySources.push(compOscA, compOscB)

    noise.start()
    this.steadySources.push(noise)

    // --- Electric Traction Inverter (PWM Sidebands + Warm Stator Pole Body + Helical Gear Mesh) ---
    const tractionFilter = ctx.createBiquadFilter()
    tractionFilter.type = 'lowpass'
    tractionFilter.frequency.value = this.cachedMix.tractionFilterHz
    tractionFilter.Q.value = 0.58
    tractionFilter.connect(tractionGain)
    this.tractionFilter = tractionFilter

    const tractionOsc = ctx.createOscillator()
    tractionOsc.type = 'triangle'
    tractionOsc.frequency.value = this.cachedMix.tractionHz
    const mainDriveGain = ctx.createGain()
    mainDriveGain.gain.value = 0.86
    tractionOsc.connect(mainDriveGain).connect(tractionFilter)
    tractionOsc.start()

    const tractionSideOsc = ctx.createOscillator()
    tractionSideOsc.type = 'sine'
    tractionSideOsc.frequency.value = this.cachedMix.tractionSideHz
    const sideGain = ctx.createGain()
    sideGain.gain.value = 0.36
    tractionSideOsc.connect(sideGain).connect(tractionFilter)
    tractionSideOsc.start()

    const tractionMotorOsc = ctx.createOscillator()
    tractionMotorOsc.type = 'triangle'
    tractionMotorOsc.frequency.value = this.cachedMix.tractionMotorHz
    const motorBodyLp = ctx.createBiquadFilter()
    motorBodyLp.type = 'lowpass'
    motorBodyLp.frequency.value = 320
    const motorBodyGain = ctx.createGain()
    motorBodyGain.gain.value = 0.28
    tractionMotorOsc.connect(motorBodyLp).connect(motorBodyGain).connect(tractionFilter)
    tractionMotorOsc.start()

    const tractionHarm = ctx.createOscillator()
    tractionHarm.type = 'sine'
    tractionHarm.frequency.value = this.cachedMix.gearHz
    const harmGain = ctx.createGain()
    harmGain.gain.value = this.cachedMix.gearShare
    tractionHarm.connect(harmGain).connect(tractionFilter)
    tractionHarm.start()
    this.tractionGearGain = harmGain

    this.tractionOsc = tractionOsc
    this.tractionSideOsc = tractionSideOsc
    this.tractionMotorOsc = tractionMotorOsc
    this.tractionHarm = tractionHarm
    this.steadySources.push(tractionOsc, tractionSideOsc, tractionMotorOsc, tractionHarm)

    // --- Regenerative Braking Electric Inverter (warm descending glide -> silence at 0 km/h) ---
    const brakeInvGain = ctx.createGain()
    brakeInvGain.gain.value = 0
    brakeInvGain.connect(railsBus)
    const brakeInvFilter = ctx.createBiquadFilter()
    brakeInvFilter.type = 'lowpass'
    brakeInvFilter.frequency.value = 1050
    brakeInvFilter.Q.value = 0.58
    brakeInvFilter.connect(brakeInvGain)

    const brakeOsc = ctx.createOscillator()
    brakeOsc.type = 'triangle'
    brakeOsc.frequency.value = this.cachedMix.brakeHz
    const brakeMainGain = ctx.createGain()
    brakeMainGain.gain.value = 0.86
    brakeOsc.connect(brakeMainGain).connect(brakeInvFilter)
    brakeOsc.start()

    const brakeSideOsc = ctx.createOscillator()
    brakeSideOsc.type = 'sine'
    brakeSideOsc.frequency.value = this.cachedMix.brakeSideHz
    const brakeSideGain = ctx.createGain()
    brakeSideGain.gain.value = 0.52
    brakeSideOsc.connect(brakeSideGain).connect(brakeInvFilter)
    brakeSideOsc.start()

    const brakeMotorOsc = ctx.createOscillator()
    brakeMotorOsc.type = 'triangle'
    brakeMotorOsc.frequency.value = this.cachedMix.brakeMotorHz
    const brakeMotorLp = ctx.createBiquadFilter()
    brakeMotorLp.type = 'lowpass'
    brakeMotorLp.frequency.value = 320
    const brakeMotorGain = ctx.createGain()
    brakeMotorGain.gain.value = 0.26
    brakeMotorOsc.connect(brakeMotorLp).connect(brakeMotorGain).connect(brakeInvFilter)
    brakeMotorOsc.start()

    const brakeHarm = ctx.createOscillator()
    brakeHarm.type = 'sine'
    brakeHarm.frequency.value = this.cachedMix.gearHz
    const brakeHarmGain = ctx.createGain()
    brakeHarmGain.gain.value = this.cachedMix.gearShare
    brakeHarm.connect(brakeHarmGain).connect(brakeInvFilter)
    brakeHarm.start()
    this.brakeGearGain = brakeHarmGain

    this.brakeInverterGain = brakeInvGain
    this.brakeOsc = brakeOsc
    this.brakeSideOsc = brakeSideOsc
    this.brakeMotorOsc = brakeMotorOsc
    this.brakeHarm = brakeHarm
    this.steadySources.push(brakeOsc, brakeSideOsc, brakeMotorOsc, brakeHarm)

    this.running = true
    const now = ctx.currentTime
    this.lastRailPulseAt = null
    this.nextBrakePulseAt = now + 0.45
    this.nextCrackleAt = now + 0.4
    this.nextRainDropAt = now + 0.25

    // Launch independent background-tab immune lookahead scheduler (setInterval, NEVER rAF!)
    const setInt =
      typeof window !== 'undefined' && typeof window.setInterval === 'function'
        ? window.setInterval.bind(window)
        : globalThis.setInterval.bind(globalThis)
    this.schedulerTimer = setInt(() => this.runLookaheadScheduler(), FOCUS_SCHEDULER_INTERVAL_MS)

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', this.onVisibilityChange)
      this.visibilityListenerBound = true
    }
  }

  public update(motion: TrainAudioMotion): void {
    // Always track door & tunnel edge state cleanly (zero per-frame allocations)
    const doorProgress = motion.doorOpenProgress
    let doorEvent: DoorFoleyKind | null = null
    if (typeof doorProgress === 'number') {
      if (this.lastDoorState === null || this.lastDoorProgress === null) {
        this.lastDoorState = doorProgress >= 0.5 ? 'open' : 'closed'
        this.lastDoorProgress = doorProgress
      } else {
        const delta = doorProgress - this.lastDoorProgress
        if (this.lastDoorState === 'closed' && delta > 0.005 && doorProgress > 0.02) {
          this.lastDoorState = 'open'
          doorEvent = 'open'
        } else if (this.lastDoorState === 'open' && delta < -0.005 && doorProgress < 0.98) {
          this.lastDoorState = 'closed'
          doorEvent = 'close'
        }
        this.lastDoorProgress = doorProgress
      }
    }

    const tunnel = clamp(motion.tunnelFactor ?? 0)
    let tunnelTransition = false
    if (this.lastTunnelZone === null) {
      this.lastTunnelZone = tunnel >= 0.35 ? 'inside' : 'outside'
    } else if (this.lastTunnelZone === 'outside' && tunnel >= 0.35) {
      this.lastTunnelZone = 'inside'
      tunnelTransition = true
    } else if (this.lastTunnelZone === 'inside' && tunnel <= 0.15) {
      this.lastTunnelZone = 'outside'
      tunnelTransition = true
    }

    const neutralSection = motion.neutralSection === true
    let breakerEvent: BreakerEventKind | null = null
    if (neutralSection !== this.lastNeutralSection) {
      breakerEvent = neutralSection ? 'open' : 'close'
      this.lastNeutralSection = neutralSection
    }

    const mix = computeTrainSoundMixInto(motion, this.cachedMix)
    this.lastCameraIsInterior = motion.cameraMode === 'window'
    const rain = resolveRainOnGlass(motion, this.rain)
    if (!this.running || !this.ctx || this.muted) return
    const now = this.ctx.currentTime
    this.speedRatio = clamp(motion.speedRatio)
    this.signals?.update(motion, now)
    // Silence impacts already in the lookahead queue at a slab boundary or stop.
    this.jointBus?.gain.setTargetAtTime(mix.railGain > 0 && this.speedRatio >= 0.04 ? 1 : 0, now, 0.05)

    this.exteriorFilter?.frequency.setTargetAtTime(mix.exteriorCutoffHz, now, 0.22)
    this.interiorPresenceFilter?.frequency.setTargetAtTime(mix.interiorPresenceCutoffHz, now, 0.22)
    this.interiorPresenceGainNode?.gain.setTargetAtTime(mix.interiorPresenceGain, now, 0.22)

    this.rollingLp?.frequency.setTargetAtTime(mix.rollingCutoffHz, now, 0.24)
    this.rollingGain?.gain.setTargetAtTime(mix.rollingGain, now, 0.24)
    this.railSingBp?.frequency.setTargetAtTime(mix.railSingFreqHz, now, 0.22)
    this.railSingBp?.Q.setTargetAtTime(mix.railSingQ, now, 0.24)
    this.railSingGain?.gain.setTargetAtTime(mix.railSingGain, now, 0.24)

    this.tractionFilter?.frequency.setTargetAtTime(mix.tractionFilterHz, now, 0.18)
    this.tractionGain?.gain.setTargetAtTime(mix.tractionGain, now, neutralSection ? 0.08 : 0.18)
    this.tractionGearGain?.gain.setTargetAtTime(mix.gearShare, now, 0.18)
    this.brakeGain?.gain.setTargetAtTime(mix.brakeGain, now, 0.14)
    this.brakeInverterGain?.gain.setTargetAtTime(mix.brakeInverterGain, now, neutralSection ? 0.08 : 0.14)
    this.brakeGearGain?.gain.setTargetAtTime(mix.gearShare, now, 0.16)

    this.windBp?.frequency.setTargetAtTime(mix.windCutoffHz, now, 0.28)
    this.windGain?.gain.setTargetAtTime(mix.windGain, now, 0.32)
    this.rainPatterGain?.gain.setTargetAtTime(rain.gain, now, 0.5)
    this.rainBrightLp?.frequency.setTargetAtTime(rain.brightHz, now, 0.8)
    this.rainPan?.pan.setTargetAtTime(rain.pan, now, 0.8)
    this.spaces?.update(motion, now)
    this.stationAmbience?.update(motion, now)
    this.passingTrain?.update(motion, now)
    if (motion.switchHit) {
      const speedMs = (motion.speedKmh !== undefined ? Math.max(0, motion.speedKmh) : this.speedRatio * 200) / 3.6
      this.runOverSwitch(motion.switchHit, speedMs, now)
    }
    if (neutralSection) {
      this.hvacSpoolUntil = -10
    } else if (breakerEvent === 'close') {
      this.hvacSpoolUntil = now + 2.5
    }
    const hvacTc = neutralSection ? 0.45 : now < this.hvacSpoolUntil ? 0.75 : 0.28
    this.hvacBodyBp?.frequency.setTargetAtTime(mix.hvacDuctHz, now, 0.25)
    this.hvacAirBp?.frequency.setTargetAtTime(mix.hvacAirHz, now, 0.25)
    this.hvacAirTrim?.gain.setTargetAtTime(mix.hvacAirTrim, now, 0.25)
    this.hvacGain?.gain.setTargetAtTime(mix.hvacGain, now, hvacTc)
    this.compressorOscA?.frequency.setTargetAtTime(mix.auxFundamentalHz, now, 0.2)
    this.compressorOscB?.frequency.setTargetAtTime(mix.auxFundamentalHz * 2, now, 0.2)
    this.compressorHum?.gain.setTargetAtTime(mix.compressorHumGain, now, hvacTc)
    this.coolingBlowerBp?.frequency.setTargetAtTime(mix.coolingBlowerHz, now, 0.25)
    this.coolingBlowerGain?.gain.setTargetAtTime(mix.coolingBlowerGain, now, hvacTc)

    this.tractionOsc?.frequency.setTargetAtTime(mix.tractionHz, now, 0.045)
    this.tractionSideOsc?.frequency.setTargetAtTime(mix.tractionSideHz, now, 0.045)
    this.tractionMotorOsc?.frequency.setTargetAtTime(mix.tractionMotorHz, now, 0.09)
    this.tractionHarm?.frequency.setTargetAtTime(mix.gearHz, now, 0.14)
    this.brakeOsc?.frequency.setTargetAtTime(mix.brakeHz, now, 0.045)
    this.brakeSideOsc?.frequency.setTargetAtTime(mix.brakeSideHz, now, 0.045)
    this.brakeMotorOsc?.frequency.setTargetAtTime(mix.brakeMotorHz, now, 0.09)
    this.brakeHarm?.frequency.setTargetAtTime(mix.gearHz, now, 0.14)

    this.emitCreak(this.creaks.step(motion, now), now + 0.02)

    if (breakerEvent && this.noiseBuffer && this.railsBus) {
      this.breakerEventCount += 1
      if (breakerEvent === 'open') this.breakerOpenCount += 1
      else this.breakerCloseCount += 1
      this.lastBreakerEvent = breakerEvent
      playBreakerClunk(
        this.ctx,
        this.noiseBuffer,
        this.railsBus,
        now,
        breakerEvent,
        this.lastCameraIsInterior,
        this.breakerEventCount - 1
      )
    }

    if (doorEvent) {
      this.playDoorFoley(doorEvent)
    }

    if (tunnelTransition && this.speedRatio > 0.08) {
      this.triggerPassingWhoosh('tunnel', 0.65 + this.speedRatio * 0.45)
    }
  }

  /**
   * Real passing-object aerodynamic Doppler whoosh (`fwshh / whoosh`) fired from world geometry:
   * - `'mast'`: catenary masts (~55–60m spacing -> gentle ~1.0s aerodynamic flutter at 190 km/h)
   * - `'bridge'`: viaduct piers, snow sheds & level crossings (deeper resonant pressure thump + airy tail)
   * - `'canopy'`: station canopy bays & platform overhangs
   * - `'tunnel'`: mountain tunnel portal compression / decompression boom
   * Strictly rate-limited per kind so it never spams or clips.
   */
  public triggerPassingWhoosh(kind: PassingWhooshKind, intensity = 1.0): boolean {
    if (!this.running || !this.ctx || !this.railsBus || !this.noiseBuffer || this.muted) return false
    const now = this.ctx.currentTime
    const cooldown = PASSING_WHOOSH_COOLDOWNS[kind]
    if (now - this.lastWhooshAt[kind] < cooldown) return false

    this.lastWhooshAt[kind] = now
    const ampScale = clamp(intensity, 0.08, 1.45) * (this.lastCameraIsInterior ? 0.68 : 1.05)

    this.passingWhooshCount += 1
    this.passingWhooshByKind[kind] += 1
    this.lastPassingWhooshKind = kind
    if (kind === 'tunnel') {
      this.tunnelWhooshCount += 1
    }

    if (kind === 'mast') {
      const src = this.ctx.createBufferSource()
      src.buffer = this.noiseBuffer
      const bp = this.ctx.createBiquadFilter()
      bp.type = 'bandpass'
      const hiHz = this.lastCameraIsInterior ? 460 : 940
      const loHz = this.lastCameraIsInterior ? 175 : 330
      bp.frequency.setValueAtTime(hiHz, now)
      bp.frequency.exponentialRampToValueAtTime(loHz, now + 0.21)
      bp.Q.value = 1.35

      const g = this.ctx.createGain()
      const peak = 0.068 * ampScale
      g.gain.setValueAtTime(0.0005, now)
      g.gain.linearRampToValueAtTime(peak, now + 0.052)
      g.gain.exponentialRampToValueAtTime(0.0006, now + 0.23)

      src.connect(bp).connect(g).connect(this.railsBus)
      src.start(now, (now * 0.37) % 0.9, 0.26)
      return true
    }

    if (kind === 'bridge' || kind === 'canopy') {
      const isCanopy = kind === 'canopy'
      const dur = isCanopy ? 0.38 : 0.42
      const src = this.ctx.createBufferSource()
      src.buffer = this.noiseBuffer
      const bp = this.ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(isCanopy ? 380 : 440, now)
      bp.frequency.exponentialRampToValueAtTime(isCanopy ? 160 : 135, now + dur * 0.9)
      bp.Q.value = isCanopy ? 1.4 : 1.15

      const g = this.ctx.createGain()
      const peak = (isCanopy ? 0.082 : 0.098) * ampScale
      g.gain.setValueAtTime(0.0005, now)
      g.gain.linearRampToValueAtTime(peak, now + 0.08)
      g.gain.exponentialRampToValueAtTime(0.0006, now + dur)
      src.connect(bp).connect(g).connect(this.railsBus)
      src.start(now, (now * 0.51) % 0.8, dur + 0.04)

      // Subtle low-frequency structural pressure thump (pier / snow-shed rib / canopy portal)
      const thump = this.ctx.createOscillator()
      thump.type = 'sine'
      thump.frequency.setValueAtTime(isCanopy ? 102 : 118, now)
      thump.frequency.exponentialRampToValueAtTime(52, now + 0.18)
      const tEnv = this.ctx.createGain()
      tEnv.gain.setValueAtTime(0.0004, now)
      tEnv.gain.linearRampToValueAtTime((isCanopy ? 0.042 : 0.058) * ampScale, now + 0.032)
      tEnv.gain.exponentialRampToValueAtTime(0.0004, now + 0.22)
      thump.connect(tEnv).connect(this.railsBus)
      thump.start(now)
      thump.stop(now + 0.24)
      return true
    }

    if (kind === 'tunnel') {
      const entering = this.lastTunnelZone !== 'outside'
      const src = this.ctx.createBufferSource()
      src.buffer = this.noiseBuffer
      const bp = this.ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(entering ? 135 : 290, now)
      bp.frequency.exponentialRampToValueAtTime(entering ? 330 : 125, now + 0.22)
      bp.frequency.exponentialRampToValueAtTime(92, now + 0.56)
      bp.Q.value = 1.25

      const g = this.ctx.createGain()
      const peak = (0.095 + this.speedRatio * 0.09) * ampScale
      g.gain.setValueAtTime(0.0006, now)
      g.gain.linearRampToValueAtTime(peak, now + 0.14)
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.58)
      src.connect(bp).connect(g).connect(this.railsBus)
      src.start(now, 0.15, 0.62)

      // Deep tunnel portal pressure thump
      const boom = this.ctx.createOscillator()
      boom.type = 'sine'
      boom.frequency.setValueAtTime(84, now)
      boom.frequency.exponentialRampToValueAtTime(40, now + 0.28)
      const bEnv = this.ctx.createGain()
      bEnv.gain.setValueAtTime(0.0004, now)
      bEnv.gain.linearRampToValueAtTime(0.088 * ampScale, now + 0.05)
      bEnv.gain.exponentialRampToValueAtTime(0.0004, now + 0.34)
      boom.connect(bEnv).connect(this.railsBus)
      boom.start(now)
      boom.stop(now + 0.36)
      return true
    }

    return false
  }

  private panned(pan: number, destination: AudioNode): AudioNode {
    if (!this.ctx || typeof this.ctx.createStereoPanner !== 'function') return destination
    const node = this.ctx.createStereoPanner()
    node.pan.value = clamp(pan, -1, 1)
    node.connect(destination)
    return node
  }

  /** One drop, as bright as the rain bed. It goes through the gain of the bed, so a tunnel also takes the drops that are planned ahead. */
  private emitRaindropTick(time: number): void {
    if (!this.ctx || !this.rainPatterGain || !this.noiseBuffer) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const bp = this.ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = this.rain.brightHz * (0.7 + Math.random() * 0.6)
    bp.Q.value = 4.2
    const g = this.ctx.createGain()
    const amp = 0.8 + Math.random() * 1.4
    g.gain.setValueAtTime(0.0003, time)
    g.gain.linearRampToValueAtTime(amp, time + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0003, time + 0.024)
    src.connect(bp).connect(g).connect(this.rainPatterGain)
    src.start(time, Math.random() * 1.3, 0.03)
  }

  private runOverSwitch(strength: number, speedMs: number, now: number): void {
    if (!this.ctx || !this.railsBus || !this.noiseBuffer || now - this.lastSwitchAt < SWITCH_GAP_SEC) return
    this.lastSwitchAt = now
    this.switchCount += 1
    playSwitchKnock(this.ctx, this.noiseBuffer, this.railsBus, now, speedMs, strength, {
      interior: this.lastCameraIsInterior
    })
    this.emitCreak(this.creaks.onSwitch(strength, now), now + 0.05)
  }

  /** Two short knocks of the body frame through its own resonance. The cabin hears them directly. */
  private emitCreak(creak: Creak | null, time: number): void {
    if (!creak || !this.ctx || !this.glassBus || !this.noiseBuffer) return
    this.creakCount[creak.cause] += 1
    const dest = this.panned(creak.pan, this.glassBus)
    const level = CREAK_LEVEL * (1 + 3 * this.speedRatio) * creak.peak * (this.lastCameraIsInterior ? 1 : 0.3)
    for (const [delay, share, pitch] of [[0, 1, 1], [creak.durationSec * 0.7, 0.55, 1.13]]) {
      const t = time + delay
      const src = this.ctx.createBufferSource()
      src.buffer = this.noiseBuffer
      const bp = this.ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.Q.value = creak.q
      bp.frequency.setValueAtTime(creak.hz * pitch, t)
      bp.frequency.exponentialRampToValueAtTime(creak.hz * pitch * 0.86, t + creak.durationSec)
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(level * share, t + 0.006)
      g.gain.exponentialRampToValueAtTime(0.0001, t + creak.durationSec)
      src.connect(bp).connect(g).connect(dest)
      src.start(t, creak.hz / 700, creak.durationSec + 0.02)
    }
  }

  private emitHearthCrackle(time: number, intensityScale = 1.0): void {
    const dest = this.hearthBus ?? this.radioBus
    if (!this.ctx || !dest || !this.noiseBuffer) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const bp = this.ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 1800 + Math.random() * 2400
    bp.Q.value = 3.2
    const g = this.ctx.createGain()
    const amp = (0.04 + Math.random() * 0.08) * intensityScale
    g.gain.setValueAtTime(0.0005, time)
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, amp), time + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0005, time + 0.032)
    src.connect(bp).connect(g).connect(dest)
    src.start(time, Math.random() * 1.4, 0.04)
  }

  public playStationChime(kind: 'arrival' | 'departure', country?: string): void {
    if (this.running && !this.muted) this.signals?.chime(kind, country)
  }

  /**
   * Pneumatic sliding plug-door foley + per-train vestibule door warning beep/chime:
   * - 'open': optional train open chime + compressed-air release hiss + slide rail glide
   * - 'close': train-specific closing alert (CR beeps / Stadler dual-tone / TGV buzzer / JR chime / ADA alert)
   *   + pneumatic closing air + damped mechanical plug-seal thud
   */
  public playDoorFoley(kind: DoorFoleyKind): void {
    if (!this.running || !this.ctx || !this.railsBus || !this.noiseBuffer || this.muted) return
    const now = this.ctx.currentTime
    this.signals?.doorWarning(kind, now)
    if (kind === 'open') {
      this.doorOpenTriggerCount += 1
      const src = this.ctx.createBufferSource()
      src.buffer = this.noiseBuffer
      const bp = this.ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(1150, now)
      bp.frequency.exponentialRampToValueAtTime(2200, now + 0.14)
      bp.frequency.exponentialRampToValueAtTime(920, now + 0.44)
      bp.Q.value = 1.6

      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.0005, now)
      g.gain.linearRampToValueAtTime(0.085, now + 0.035)
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.45)
      src.connect(bp).connect(g).connect(this.railsBus)
      src.start(now, 0.1, 0.48)
    } else {
      this.doorCloseTriggerCount += 1
      // 1. Pneumatic closing air sweep
      const src = this.ctx.createBufferSource()
      src.buffer = this.noiseBuffer
      const bp = this.ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(1450, now)
      bp.frequency.exponentialRampToValueAtTime(760, now + 0.4)
      bp.Q.value = 1.5

      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.0005, now)
      g.gain.linearRampToValueAtTime(0.072, now + 0.04)
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.42)
      src.connect(bp).connect(g).connect(this.railsBus)
      src.start(now, 0.25, 0.45)

      // 2. Damped low-frequency mechanical plug-seal thud when locking shut
      const sealT = now + 0.36
      const thudOsc = this.ctx.createOscillator()
      thudOsc.type = 'sine'
      thudOsc.frequency.setValueAtTime(98, sealT)
      thudOsc.frequency.exponentialRampToValueAtTime(42, sealT + 0.11)

      const thudEnv = this.ctx.createGain()
      thudEnv.gain.setValueAtTime(0.0005, sealT)
      thudEnv.gain.linearRampToValueAtTime(0.11, sealT + 0.012)
      thudEnv.gain.exponentialRampToValueAtTime(0.0006, sealT + 0.14)
      thudOsc.connect(thudEnv).connect(this.railsBus)
      thudOsc.start(sealT)
      thudOsc.stop(sealT + 0.16)
    }
  }

  /**
   * Tactile contemporary cabin interaction foley:
   * - 'shade': whisper-quiet motorized pleated sunshade whir & stop click
   * - 'switch': crisp damped architectural relay click (Cabin Lamps, Ambient Glow)
   * - 'prop': warm subtle ceramic/anodized tactile tap
   * - 'seat': ultra-soft wool cushion / camera-settle rustle
   */
  public playInteractionFoley(kind: CabinFoleyKind): void {
    if (!this.running || !this.ctx || !this.foleyBus || this.muted) return
    const now = this.ctx.currentTime
    this.foleyTriggerCount += 1
    this.lastFoleyKind = kind

    if (kind === 'shade') {
      const motor = this.ctx.createOscillator()
      motor.type = 'triangle'
      motor.frequency.setValueAtTime(245, now)
      motor.frequency.linearRampToValueAtTime(295, now + 0.24)
      const motorLp = this.ctx.createBiquadFilter()
      motorLp.type = 'lowpass'
      motorLp.frequency.value = 520
      const motorEnv = this.ctx.createGain()
      motorEnv.gain.setValueAtTime(0.0004, now)
      motorEnv.gain.linearRampToValueAtTime(0.028, now + 0.04)
      motorEnv.gain.exponentialRampToValueAtTime(0.0004, now + 0.28)
      motor.connect(motorLp).connect(motorEnv).connect(this.foleyBus)
      motor.start(now)
      motor.stop(now + 0.3)

      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource()
        src.buffer = this.noiseBuffer
        const bp = this.ctx.createBiquadFilter()
        bp.type = 'bandpass'
        bp.frequency.value = 1450
        bp.Q.value = 1.4
        const nEnv = this.ctx.createGain()
        nEnv.gain.setValueAtTime(0.0004, now)
        nEnv.gain.linearRampToValueAtTime(0.032, now + 0.05)
        nEnv.gain.exponentialRampToValueAtTime(0.0004, now + 0.26)
        src.connect(bp).connect(nEnv).connect(this.foleyBus)
        src.start(now, 0.3, 0.28)
      }
      return
    }

    if (kind === 'curtain') {
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource()
        src.buffer = this.noiseBuffer
        const bp = this.ctx.createBiquadFilter()
        bp.type = 'bandpass'
        bp.frequency.setValueAtTime(620, now)
        bp.frequency.exponentialRampToValueAtTime(1180, now + 0.14)
        bp.frequency.exponentialRampToValueAtTime(480, now + 0.34)
        bp.Q.value = 1.1
        const env = this.ctx.createGain()
        env.gain.setValueAtTime(0.0004, now)
        env.gain.linearRampToValueAtTime(0.044, now + 0.05)
        env.gain.exponentialRampToValueAtTime(0.0004, now + 0.36)
        src.connect(bp).connect(env).connect(this.foleyBus)
        src.start(now, 0.2, 0.38)
      }
      return
    }

    if (kind === 'door') {
      const trackOsc = this.ctx.createOscillator()
      trackOsc.type = 'triangle'
      trackOsc.frequency.setValueAtTime(165, now)
      trackOsc.frequency.linearRampToValueAtTime(125, now + 0.32)
      const trackLp = this.ctx.createBiquadFilter()
      trackLp.type = 'lowpass'
      trackLp.frequency.value = 380
      const trackEnv = this.ctx.createGain()
      trackEnv.gain.setValueAtTime(0.0004, now)
      trackEnv.gain.linearRampToValueAtTime(0.036, now + 0.035)
      trackEnv.gain.exponentialRampToValueAtTime(0.0004, now + 0.34)
      trackOsc.connect(trackLp).connect(trackEnv).connect(this.foleyBus)
      trackOsc.start(now)
      trackOsc.stop(now + 0.36)

      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource()
        src.buffer = this.noiseBuffer
        const bp = this.ctx.createBiquadFilter()
        bp.type = 'bandpass'
        bp.frequency.setValueAtTime(920, now)
        bp.frequency.linearRampToValueAtTime(520, now + 0.30)
        bp.Q.value = 1.6
        const nEnv = this.ctx.createGain()
        nEnv.gain.setValueAtTime(0.0004, now)
        nEnv.gain.linearRampToValueAtTime(0.026, now + 0.04)
        nEnv.gain.exponentialRampToValueAtTime(0.0004, now + 0.32)
        src.connect(bp).connect(nEnv).connect(this.foleyBus)
        src.start(now, 0.4, 0.34)
      }
      return
    }

    if (kind === 'switch') {
      const clickOsc = this.ctx.createOscillator()
      clickOsc.type = 'sine'
      clickOsc.frequency.setValueAtTime(2200, now)
      clickOsc.frequency.exponentialRampToValueAtTime(620, now + 0.022)
      const clickEnv = this.ctx.createGain()
      clickEnv.gain.setValueAtTime(0.0005, now)
      clickEnv.gain.linearRampToValueAtTime(0.055, now + 0.003)
      clickEnv.gain.exponentialRampToValueAtTime(0.0004, now + 0.028)
      clickOsc.connect(clickEnv).connect(this.foleyBus)
      clickOsc.start(now)
      clickOsc.stop(now + 0.034)

      const bodyOsc = this.ctx.createOscillator()
      bodyOsc.type = 'triangle'
      bodyOsc.frequency.setValueAtTime(220, now)
      bodyOsc.frequency.exponentialRampToValueAtTime(115, now + 0.035)
      const bodyEnv = this.ctx.createGain()
      bodyEnv.gain.setValueAtTime(0.0005, now)
      bodyEnv.gain.linearRampToValueAtTime(0.048, now + 0.004)
      bodyEnv.gain.exponentialRampToValueAtTime(0.0004, now + 0.042)
      bodyOsc.connect(bodyEnv).connect(this.foleyBus)
      bodyOsc.start(now)
      bodyOsc.stop(now + 0.048)
      return
    }

    if (kind === 'prop') {
      const tap1 = this.ctx.createOscillator()
      tap1.type = 'sine'
      tap1.frequency.setValueAtTime(680, now)
      tap1.frequency.exponentialRampToValueAtTime(510, now + 0.065)
      const tap2 = this.ctx.createOscillator()
      tap2.type = 'sine'
      tap2.frequency.value = 1520
      const env1 = this.ctx.createGain()
      env1.gain.setValueAtTime(0.0004, now)
      env1.gain.linearRampToValueAtTime(0.052, now + 0.005)
      env1.gain.exponentialRampToValueAtTime(0.0004, now + 0.08)
      const env2 = this.ctx.createGain()
      env2.gain.setValueAtTime(0.0004, now)
      env2.gain.linearRampToValueAtTime(0.022, now + 0.003)
      env2.gain.exponentialRampToValueAtTime(0.0004, now + 0.042)
      tap1.connect(env1).connect(this.foleyBus)
      tap2.connect(env2).connect(this.foleyBus)
      tap1.start(now)
      tap2.start(now)
      tap1.stop(now + 0.09)
      tap2.stop(now + 0.05)
      return
    }

    // 'seat': ultra-soft wool cushion / camera-settle rustle
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource()
      src.buffer = this.noiseBuffer
      const bp = this.ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(340, now)
      bp.frequency.exponentialRampToValueAtTime(540, now + 0.09)
      bp.frequency.exponentialRampToValueAtTime(240, now + 0.22)
      bp.Q.value = 0.9
      const env = this.ctx.createGain()
      env.gain.setValueAtTime(0.0004, now)
      env.gain.linearRampToValueAtTime(0.042, now + 0.045)
      env.gain.exponentialRampToValueAtTime(0.0004, now + 0.23)
      src.connect(bp).connect(env).connect(this.foleyBus)
      src.start(now, 0.5, 0.25)
    }
  }

  public playAirBrakeRelease(strength = 0.08): void {
    if (!this.running || !this.ctx || this.muted) return
    this.emitAirBrakeHiss(strength, this.ctx.currentTime)
  }

  /**
   * Authentic double-bogie welded-rail / expansion-joint / station-frog cadence (`ba-dum ... ba-dum`).
   */
  private emitRailClack(mix: TrainSoundMix, time: number): void {
    if (!this.ctx || !this.jointBus || !this.noiseBuffer) return
    const axleGap = Math.max(0.052, Math.min(0.115, 0.11 - this.speedRatio * 0.052))
    const bogieGap = Math.max(0.19, Math.min(0.42, 0.39 - this.speedRatio * 0.18))
    const accent = mix.bridgeOrStationJointAccent

    // Double-bogie pair: leading bogie (ba-dum) + trailing bogie (ba-dum)
    const offsets = [0, axleGap, bogieGap, bogieGap + axleGap]
    const weights = [1.0, 0.74, 0.82, 0.62]
    for (let i = 0; i < offsets.length; i++) {
      const t = time + offsets[i]
      const src = this.ctx.createBufferSource()
      src.buffer = this.noiseBuffer
      const bp = this.ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = mix.railFreqHz * (i % 2 === 0 ? 1.0 : 0.88) * (i >= 2 ? 0.95 : 1.0)
      bp.Q.value = mix.railQ
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.0008, t)
      g.gain.exponentialRampToValueAtTime(Math.max(0.002, mix.railGain * weights[i]), t + 0.007)
      g.gain.exponentialRampToValueAtTime(0.0008, t + (accent > 0.35 ? 0.082 : 0.068))
      src.connect(bp).connect(g).connect(this.jointBus)
      src.start(t, (i * 0.31) % 1.2, 0.09)
    }
  }

  private emitAirBrakeHiss(gainVal: number, time: number): void {
    if (!this.ctx || !this.railsBus || !this.noiseBuffer) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const hp = this.ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 680
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 2150
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.001, time)
    g.gain.linearRampToValueAtTime(Math.max(0.002, gainVal), time + 0.04)
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.36)
    src.connect(hp).connect(lp).connect(g).connect(this.railsBus)
    src.start(time, 0.2, 0.4)
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    // 1.5s warm brown+white noise bed generated via fast deterministic xorshift (<0.4ms on boot unlock)
    const length = Math.round(ctx.sampleRate * 1.5)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let brown = 0
    let seed = 0x5f3759df
    for (let i = 0; i < length; i++) {
      seed ^= seed << 13
      seed ^= seed >>> 17
      seed ^= seed << 5
      const white = ((seed >>> 0) / 0xffffffff) * 2 - 1
      brown = (brown + white * 0.035) / 1.035
      data[i] = brown * 0.82 + white * 0.18
    }
    return buffer
  }

  public dispose(): void {
    if (this.schedulerTimer !== null) {
      const clearInt =
        typeof window !== 'undefined' && typeof window.clearInterval === 'function'
          ? window.clearInterval.bind(window)
          : globalThis.clearInterval.bind(globalThis)
      clearInt(this.schedulerTimer)
      this.schedulerTimer = null
    }
    if (
      this.visibilityListenerBound &&
      typeof document !== 'undefined' &&
      typeof document.removeEventListener === 'function'
    ) {
      document.removeEventListener('visibilitychange', this.onVisibilityChange)
      this.visibilityListenerBound = false
    }

    const clearT = this.clearTimeoutFn()
    for (const track of this.musicTracks.values()) {
      if (track.pauseTimer !== null) {
        clearT(track.pauseTimer)
        track.pauseTimer = null
      }
      try {
        track.element.pause()
        track.element.src = ''
      } catch {
        // ignore teardown errors
      }
    }
    this.musicTracks.clear()

    if (!this.running || !this.ctx) return
    const ctx = this.ctx
    for (const s of this.steadySources) {
      try {
        s.stop()
      } catch {
        // already stopped
      }
    }
    this.steadySources = []
    this.running = false
    this.ctx = null
    this.masterGain = null
    this.compressor = null
    this.limiter = null
    this.analyser = null
    this.analyserTimeBuf = null
    this.analyserFreqBuf = null
    this.exteriorFilter = null
    this.interiorPresenceFilter = null
    this.interiorPresenceGainNode = null
    this.railsBus = null
    this.glassBus = null
    this.radioBus = null
    this.hasReverb = false
    this.hearthBus = null
    this.hvacBus = null
    this.foleyBus = null
    this.signals = null
    this.jointBus = null
    this.compressorHum = null
    this.compressorOscA = null
    this.compressorOscB = null
    this.coolingBlowerBp = null
    this.coolingBlowerGain = null
    this.rollingLp = null
    this.rollingGain = null
    this.railSingBp = null
    this.railSingGain = null
    this.tractionFilter = null
    this.tractionGain = null
    this.tractionGearGain = null
    this.brakeGain = null
    this.brakeInverterGain = null
    this.brakeGearGain = null
    this.windBp = null
    this.windGain = null
    this.rainPatterGain = null
    this.rainBrightLp = null
    this.rainPan = null
    this.hvacGain = null
    this.hvacBodyBp = null
    this.hvacAirBp = null
    this.hvacAirTrim = null
    this.spaces = null
    this.stationAmbience = null
    this.passingTrain = null
    this.tractionOsc = null
    this.tractionSideOsc = null
    this.tractionMotorOsc = null
    this.tractionHarm = null
    this.brakeOsc = null
    this.brakeSideOsc = null
    this.brakeMotorOsc = null
    this.brakeHarm = null
    this.noiseBuffer = null
    this.lastDoorState = null
    this.lastDoorProgress = null
    this.lastTunnelZone = null
    this.lastNeutralSection = false
    this.hvacSpoolUntil = -10
    void ctx.close()
  }
}
