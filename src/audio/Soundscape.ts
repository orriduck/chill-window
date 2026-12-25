import type { CameraMode, StationPhase, WeatherPreset } from '../store/trainStore'
import type { TunnelStyle } from '../world/GlobalRailNetwork'
import { AcousticSpaces, type SpaceWeights } from './acousticSpaces'
import { BodyCreaks, type Creak, type CreakCause } from './bodyCreaks'
import { resolveRainOnGlass, type RainOnGlass } from './rainOnGlass'
import { StationAmbience } from './stationAmbience'
import { resolveAudioContextConstructor, shouldResumeAudioContextState } from '../core/mobileCompat'
import {
  DEFAULT_RADIO_CHANNEL,
  RADIO_CHANNELS,
  getRadioChannelLabel,
  resolveRadioChannelId,
  type RadioChannelId,
  type RadioChannelMeta
} from './radioChannels'
export {
  DEFAULT_RADIO_CHANNEL,
  RADIO_CHANNELS,
  getRadioChannelLabel,
  resolveRadioChannelId,
  type RadioChannelId,
  type RadioChannelMeta
}

export type CabinFoleyKind = 'shade' | 'curtain' | 'door' | 'switch' | 'prop' | 'seat'
export type DoorFoleyKind = 'open' | 'close'
export type PassingWhooshKind = 'mast' | 'bridge' | 'tunnel' | 'canopy' | 'oncoming-train'

/** Background-tab resilient Web Audio lookahead cadence (survives 1 Hz browser background throttling). */
export const FOCUS_SCHEDULER_INTERVAL_MS = 350
export const FOCUS_SCHEDULER_LOOKAHEAD_SEC = 2.5

/** Calm background-track crossfade: the old track fades over ~1.5 s, the new one rises over 2.4 s. */
export const BACKGROUND_FADE_TIME_CONSTANT = 0.5
export const BACKGROUND_FADE_OUT_SEC = 1.6
export const BACKGROUND_FADE_IN_SEC = 2.4

/** Authentic Swiss / Nordic 3-tone harmonic station chime pitches (Hz). */
export const SWISS_CHIME_FREQUENCIES = {
  arrival: [698.46, 880.0, 1046.5] as readonly [number, number, number], // F5 -> A5 -> C6
  departure: [523.25, 783.99, 659.25] as readonly [number, number, number] // C5 -> G5 -> E5
} as const

export interface TrainAudioMotion {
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
  /** Current station phase for Giruno/Stadler traction & regen brake phrasing */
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
}

export interface TrainSoundMix {
  /** Hero warm air-suspension rolling & ballast bed gain (alias of railBodyGain) */
  rollingGain: number
  /** Semantic alias of rollingGain representing deep air-suspension rolling body (42-180 Hz) */
  railBodyGain: number
  rollingCutoffHz: number
  /** Continuous damped steel-on-steel rail sing bed (240-760 Hz) */
  railSingGain: number
  railSingFreqHz: number
  railSingQ: number
  /** Subtle deeply damped underfloor electric traction purr (subdued << railBodyGain inside cabins) */
  tractionGain: number
  brakeGain: number
  tractionHz: number
  tractionFifthHz: number
  tractionOctaveHz: number
  tractionFilterHz: number
  brakeHz: number
  brakeInverterGain: number
  railInterval: number
  railGain: number
  railFreqHz: number
  railQ: number
  /** [0..1] metallic expansion-joint / station-frog clack accent on bridges & approaches */
  bridgeOrStationJointAccent: number
  /** [0..1] the train runs over the switches of a station throat */
  stationThroat: number
  brakePulseInterval: number
  brakePulseGain: number
  windGain: number
  windCutoffHz: number
  /** Pressurized-cabin HVAC airflow shimmer gain (present even at 0 km/h inside window/cabin) */
  hvacGain: number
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
  spaces: SpaceWeights
  rainBrightHz: number
  rainPan: number
  stationPresence: number
  creakCount: Record<CreakCause, number>
  chimeTriggerCount: number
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

interface TrackedScheduledVoice {
  source: AudioScheduledSourceNode
  startTime: number
  endTime: number
  generation: number
}

function clamp(v: number, lo = 0, hi = 1): number {
  return Math.min(Math.max(v, lo), hi)
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0))
  return t * t * (3 - 2 * t)
}

/**
 * Computes a warm, musical SBB Giruno / Stadler electric traction inverter sweep (Hz)
 * with 3 gentle gear-stepped harmonic shelves across 0 -> 58 km/h and smooth cruise glide above.
 */
function computeTractionInverterHz(speedKmh: number, pulling: number): number {
  const s = clamp(speedKmh / 58, 0, 1)
  // Strictly monotonic gear-stepped curve (derivative stays in [0.48..1.52]):
  // produces 3 subtle musical PWM converter steps between 0 and 58 km/h.
  const stepped = s - (0.52 / (6 * Math.PI)) * Math.sin(6 * Math.PI * s)
  const highCrawl = clamp((speedKmh - 58) / 142, 0, 1)
  return 78 + stepped * 236 + highCrawl * 48 + pulling * 14
}

function createEmptyMix(): TrainSoundMix {
  return {
    rollingGain: 0,
    railBodyGain: 0,
    rollingCutoffHz: 95,
    railSingGain: 0,
    railSingFreqHz: 240,
    railSingQ: 1.4,
    tractionGain: 0,
    brakeGain: 0,
    tractionHz: 78,
    tractionFifthHz: 116.84,
    tractionOctaveHz: 156,
    tractionFilterHz: 340,
    brakeHz: 56,
    brakeInverterGain: 0,
    railInterval: 1.2,
    railGain: 0,
    railFreqHz: 210,
    railQ: 1.2,
    bridgeOrStationJointAccent: 0,
    stationThroat: 0,
    brakePulseInterval: 1.45,
    brakePulseGain: 0,
    windGain: 0,
    windCutoffHz: 540,
    hvacGain: 0,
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
  const rawPulling = Math.max(0, accel)
  const rawBraking = Math.max(0, -accel)
  const phase = motion.stationPhase

  const tunnel = clamp(motion.tunnelFactor ?? 0)
  const isSubseaTunnel = motion.tunnelStyle === 'subsea'
  const viaduct = clamp(motion.viaductFactor ?? 0)
  const isInterior = motion.cameraMode === 'window'

  const exteriorCutoffHz = isInterior ? 840 : 14500
  const interiorPresenceCutoffHz = isInterior ? 12000 : 650
  const interiorPresenceGain = isInterior ? 1.0 : 0.3162 // -10 dB muffled exterior bleed

  // --- Subdued Underfloor Electric Traction Purr (Swiss Nightjet / SBB Pressurized Cabin Balance) ---
  // Strictly subordinate to the hero rolling rail/environment bed inside cabins, driven smoothly by
  // tractionEffort, fading cleanly to near-zero during isCoasting under Davis aerodynamic/rolling drag!
  const isDwellingStop = phase === 'dwelling' && speedKmh < 0.25 && Math.abs(motion.acceleration) < 0.02
  const dragDecel = Math.max(0, motion.dragDecelMps2 ?? 0)
  const dragNorm = clamp(dragDecel / 0.26, 0, 1)
  const gradeScale = 1 + clamp((motion.gradePct ?? 0) * 0.075, -0.14, 0.22)
  const hasExplicitEffort = typeof motion.tractionEffort === 'number'

  let pullingDrive = 0
  let brakingDrive = 0
  if (!isDwellingStop) {
    if (hasExplicitEffort) {
      const effPull = Math.max(0, motion.tractionEffort ?? 0)
      const effBrake = Math.max(0, -(motion.tractionEffort ?? 0))
      if (motion.isCoasting) {
        // Coasting taper: aerodynamic & rolling drag naturally replace inverter thrust -> near-zero purr
        const coastFade = clamp(1 - dragNorm * 0.88, 0.04, 0.24)
        pullingDrive = effPull * 0.09 * coastFade
        brakingDrive = effBrake * 0.32
      } else {
        // Soft drag taper at high cruise speeds so inverter stays whisper-soft under the rail bed
        const dragTaper = 1 - dragNorm * 0.18
        pullingDrive = clamp(effPull * gradeScale * dragTaper, 0, 1)
        brakingDrive = Math.max(effBrake, phase === 'braking' ? 0.52 : 0)
      }
    } else if (motion.isCoasting) {
      const coastFade = clamp(1 - dragNorm * 0.88, 0.04, 0.22)
      pullingDrive = rawPulling * 0.08 * coastFade
      brakingDrive = 0
    } else {
      const dragTaper = 1 - dragNorm * 0.16
      pullingDrive = clamp(
        Math.max(rawPulling, phase === 'departing' ? 0.62 : 0) * gradeScale * dragTaper,
        0,
        1
      )
      brakingDrive = Math.max(
        rawBraking,
        phase === 'braking' ? 0.56 : phase === 'approaching' ? 0.26 : 0
      )
    }
  }

  const speedNorm65 = clamp(speedKmh / 65, 0, 1)
  // Deeply attenuated inside pressurized double-glazed cabins (0.20x vs 0.64x open exterior)
  const inverterViewScale = isInterior ? 0.20 : 0.64
  const tractionHz = computeTractionInverterHz(speedKmh, pullingDrive)
  const tractionOnset = 0.42 + 0.58 * smoothstep(0, 10, speedKmh)
  const tractionGain =
    pullingDrive > 0.001
      ? pullingDrive * tractionOnset * (0.011 + speedNorm65 * 0.036) * inverterViewScale
      : 0

  // Smooth regenerative braking harmonic glide -> 0 at 0 km/h (also deeply refined inside cabin)
  const regenZeroFade = smoothstep(0, 5.5, speedKmh)
  const brakeHz = 56 + speedNorm65 * 212 + brakingDrive * 16
  const brakeInverterGain =
    brakingDrive > 0.001
      ? brakingDrive * regenZeroFade * (0.012 + speedNorm65 * 0.038) * inverterViewScale
      : 0

  // --- Hero Bed 1: Warm Air-Suspension Welded-Rail & Ballast Rolling Body (42–180 Hz) ---
  const railBodyGain =
    (0.018 + Math.pow(speed200, 0.88) * 0.34) * (1 + viaduct * 0.14)
  const rollingCutoffHz = isInterior ? 74 + speed200 * 106 : 185 + speed200 * 155

  // --- Hero Bed 2: Continuous Damped Steel-on-Steel Rail Sing (240–760 Hz) ---
  const railSingGain =
    Math.pow(speed200, 1.12) * (isInterior ? 0.145 : 0.235) * (1 + viaduct * 0.32)
  const railSingFreqHz = 240 + speed200 * 520
  const railSingQ = isInterior ? 1.35 + viaduct * 0.45 : 2.1 + viaduct * 0.65

  // --- Hero Bed 3: Rhythmic Double-Bogie `ba-dum ... ba-dum` Welded-Rail / Bridge / Station-Frog Clacks ---
  const nearStationFactor =
    typeof motion.distanceToNextStationM === 'number'
      ? 1 - smoothstep(140, 480, Math.abs(motion.distanceToNextStationM))
      : phase === 'approaching' || phase === 'braking' || phase === 'departing'
        ? 0.45
        : 0
  const bridgeOrStationJointAccent = clamp(Math.max(viaduct * 0.92, nearStationFactor * 0.78))
  const throatM = motion.stationDistanceM ?? Infinity
  const stationThroat = smoothstep(120, 200, throatM) * (1 - smoothstep(420, 560, throatM))
  // Welded rail joint spacing ~25–38m mapped to natural double-bogie cadence across 15 -> 200 km/h
  const railInterval = 1 / (0.68 + Math.pow(speed200, 0.92) * 1.48 + bridgeOrStationJointAccent * 0.28)
  const railGain =
    Math.pow(speed200, 0.82) *
    (isInterior ? 0.145 : 0.215) *
    (1 + bridgeOrStationJointAccent * 0.42)
  const railFreqHz = isInterior
    ? 175 + speed200 * 145 + bridgeOrStationJointAccent * 95
    : 460 + speed200 * 440 + bridgeOrStationJointAccent * 190
  const railQ = isInterior ? 1.25 + bridgeOrStationJointAccent * 0.65 : 2.15 + bridgeOrStationJointAccent * 0.8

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

  // Pressurized-cabin HVAC airflow bed: cozy, subtle, gently present inside window/cabin even at 0 km/h.
  const hvacGain = isInterior ? 0.032 + speed200 * 0.012 : 0

  out.rollingGain = railBodyGain
  out.railBodyGain = railBodyGain
  out.rollingCutoffHz = rollingCutoffHz
  out.railSingGain = railSingGain
  out.railSingFreqHz = railSingFreqHz
  out.railSingQ = railSingQ
  out.tractionGain = tractionGain
  out.brakeGain = brakingDrive * regenZeroFade * (0.022 + speed200 * 0.12)
  out.tractionHz = tractionHz
  out.tractionFifthHz = tractionHz * 1.498
  out.tractionOctaveHz = tractionHz * 2.0
  out.tractionFilterHz = isInterior ? 310 + speedNorm65 * 140 : 660 + speedNorm65 * 340
  out.brakeHz = brakeHz
  out.brakeInverterGain = brakeInverterGain
  out.railInterval = railInterval
  out.railGain = railGain
  out.railFreqHz = railFreqHz
  out.railQ = railQ
  out.bridgeOrStationJointAccent = bridgeOrStationJointAccent
  out.stationThroat = stationThroat
  out.brakePulseInterval = 1.45 - brakingDrive * 0.55
  out.brakePulseGain = brakingDrive * regenZeroFade * (0.026 + speed200 * 0.082)
  out.windGain = windGain
  out.windCutoffHz = windCutoffHz
  out.hvacGain = hvacGain
  out.exteriorCutoffHz = exteriorCutoffHz
  out.interiorPresenceCutoffHz = interiorPresenceCutoffHz
  out.interiorPresenceGain = interiorPresenceGain
  out.stoveHearthActive = motion.stoveLit !== false && isInterior
  return out
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

// --- Musical Focus Composer Tables (Compact MIDI Note Numbers -> Pure Web Audio Synthesis) ---
// 1. Felt Piano (D major / B minor Nordic solo piano — [bass2, chord4, melody4])
const FELT_PIANO_BARS: readonly (readonly [readonly [number, number], readonly number[], readonly number[]])[] = [
  [[38, 45], [54, 57, 61, 64], [66, 69, 64, 62]], // Dmaj9
  [[35, 42], [50, 54, 57, 61], [64, 62, 61, 57]], // Bm9
  [[43, 50], [54, 57, 59, 64], [66, 64, 62, 59]], // Gmaj9
  [[45, 52], [57, 59, 61, 66], [69, 66, 64, 61]], // A6add9
  [[42, 49], [52, 56, 57, 61], [64, 66, 64, 61]], // F#m9
  [[43, 50], [54, 59, 61, 64], [66, 69, 66, 62]], // Gmaj7#11
  [[40, 47], [50, 54, 55, 59], [62, 64, 62, 59]], // Em9
  [[45, 52], [55, 59, 62, 64], [62, 61, 57, 64]] // Asus4 -> Aadd9
]

// 2. Alpine Rhodes (F major / D minor silky Fender Rhodes + sub-octave pad — [sub, voicing5, motif3])
const ALPINE_RHODES_BARS: readonly (readonly [number, readonly number[], readonly number[]])[] = [
  [41, [53, 57, 60, 64, 67], [72, 69, 67]], // Fmaj9
  [38, [50, 57, 60, 64, 65], [69, 67, 65]], // Dm9
  [46, [53, 57, 60, 62, 65], [74, 72, 69]], // Bbmaj9
  [36, [53, 57, 58, 62, 67], [69, 67, 64]], // C13sus4
  [45, [52, 55, 59, 60, 64], [72, 71, 67]], // Am9
  [38, [50, 55, 57, 60, 64], [67, 69, 72]], // Dm11
  [43, [53, 55, 57, 62, 65], [69, 65, 67]], // Gm9
  [36, [52, 55, 58, 62, 65], [67, 65, 64]] // C9sus4
]

// 3. Nocturne Strings (C minor / Eb major slow chamber cello & glass harmonics — [cello2, viola2, glass2])
const NOCTURNE_STRINGS_BARS: readonly (readonly [readonly [number, number], readonly [number, number], readonly [number, number]])[] = [
  [[36, 43], [51, 58], [74, 79]], // Cm9
  [[44, 51], [55, 60], [75, 82]], // Abmaj7
  [[39, 46], [53, 58], [74, 77]], // Ebmaj9
  [[46, 53], [58, 60], [77, 82]], // Bbadd9
  [[41, 48], [55, 58], [72, 79]], // Fm9
  [[36, 46], [53, 58], [75, 79]], // Cm11
  [[44, 51], [55, 58], [74, 80]], // Abmaj9
  [[43, 50], [55, 60], [74, 79]] // Gsus4
]

// 4. Minimalist Pulse (68 BPM muted wooden marimba / kalimba in E major / C# minor — [drone2, ostinato6, accent3])
const MINIMALIST_PULSE_EIGHTH_SEC = 60 / 68 / 2 // 0.44118s per 8th note at 68 BPM
const MINIMALIST_PULSE_BARS: readonly (readonly [readonly [number, number], readonly number[], readonly number[]])[] = [
  [[40, 47], [64, 66, 71, 68, 71, 75], [76, 71, 78]], // Emaj9
  [[37, 44], [61, 64, 68, 66, 71, 68], [75, 71, 76]], // C#m9
  [[45, 52], [64, 68, 71, 69, 71, 76], [78, 76, 71]], // Amaj9
  [[47, 54], [66, 68, 71, 64, 71, 73], [76, 73, 71]], // B6add9
  [[44, 51], [63, 66, 71, 68, 71, 75], [78, 75, 71]], // G#m7
  [[37, 44], [61, 66, 68, 64, 71, 73], [76, 73, 71]], // C#m9
  [[42, 49], [61, 64, 68, 66, 69, 71], [76, 71, 73]], // F#m9
  [[47, 54], [64, 66, 71, 69, 71, 76], [78, 76, 71]] // Bsus4
]

// Per-kind minimum cooldown (seconds) for aerodynamic passing Doppler impulses (prevents spam & clipping)
const PASSING_WHOOSH_COOLDOWNS: Record<PassingWhooshKind, number> = {
  mast: 0.52,
  bridge: 0.72,
  canopy: 0.85,
  tunnel: 1.55,
  'oncoming-train': 2.1
}

// +9 dB makeup over legacy 0.56 base gain paired with master DynamicsCompressorNode + -1.5 dBFS
// brickwall headroom limiter so unmuted cruising has warm presence and zero digital clipping.
const MASTER_ACTIVE_GAIN = 1.58

/** Level of a creak at a stand. It grows with the noise of the ride, to 4 times that at full speed. */
const CREAK_LEVEL = 0.16

/**
 * Pure native Web Audio scenic railway & generative Focus Music soundscape.
 * Tailored for the Contemporary Swiss / Nordic High-Speed Panoramic Express:
 * - Hero welded-rail, air-suspension rolling body, rail sing & real passing-object Doppler whooshes
 * - Subdued distant underfloor electric traction purr (fading cleanly on aerodynamic coast)
 * - 4 evolving pure-Web-Audio Focus Music composers with shared algorithmic stereo hall reverb
 * - Background-tab immune 2.5-second lookahead scheduler driven by setInterval (never rAF!)
 * Zero external audio files. Strictly muted on boot until explicitly enabled by user click.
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
  private musicDryBus: GainNode | null = null
  private musicReverbSend: GainNode | null = null
  private activeMusicGenGain: GainNode | null = null
  private hasReverb = false
  private hearthBus: GainNode | null = null
  private hvacBus: GainNode | null = null
  private foleyBus: GainNode | null = null
  private chimeFilter: BiquadFilterNode | null = null

  // Continuous environment & propulsion nodes
  private rollingLp: BiquadFilterNode | null = null
  private rollingGain: GainNode | null = null
  private railSingBp: BiquadFilterNode | null = null
  private railSingGain: GainNode | null = null
  private tractionFilter: BiquadFilterNode | null = null
  private tractionGain: GainNode | null = null
  private brakeGain: GainNode | null = null
  private brakeInverterGain: GainNode | null = null
  private windBp: BiquadFilterNode | null = null
  private windGain: GainNode | null = null
  private rainPatterGain: GainNode | null = null
  private rainBrightLp: BiquadFilterNode | null = null
  private rainPan: StereoPannerNode | null = null
  private hvacGain: GainNode | null = null
  private spaces: AcousticSpaces | null = null
  private stationAmbience: StationAmbience | null = null

  private tractionOsc: OscillatorNode | null = null
  private tractionFifthOsc: OscillatorNode | null = null
  private tractionHarm: OscillatorNode | null = null
  private brakeOsc: OscillatorNode | null = null
  private brakeFifthOsc: OscillatorNode | null = null
  private brakeHarm: OscillatorNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  private steadySources: AudioScheduledSourceNode[] = []
  private scheduledMusicVoices: TrackedScheduledVoice[] = []
  private musicGeneration = 0

  // Independent background-tab resilient lookahead scheduler timer (NEVER rAF!)
  private schedulerTimer: ReturnType<typeof setInterval> | null = null
  private visibilityListenerBound = false

  private muted = true
  private railsVolume = 0.76
  private radioVolume = 0.56
  private radioChannel: RadioChannelId | null = null
  private running = false

  // Scheduler cursors (in AudioContext seconds)
  private nextRailPulseAt = 0
  private nextBrakePulseAt = 0
  private nextMusicEventAt = 0
  private nextCrackleAt = 0
  private nextRainDropAt = 0

  // Musical composer state (zero-allocation deterministic stepping)
  private musicBarIndex = 0
  private musicStepIndex = 0
  private speedRatio = 0
  private lastCameraIsInterior = true

  // Reusable zero-allocation mix buffer & edge-detection latches
  private readonly cachedMix: TrainSoundMix = createEmptyMix()
  private readonly rain: RainOnGlass = { gain: 0, brightHz: 1500, pan: 0, dropGapSec: 0.4 }
  private readonly creaks = new BodyCreaks()
  private readonly creakCount: Record<CreakCause, number> = { curve: 0, brake: 0, switch: 0 }
  private lastDoorState: 'open' | 'closed' | null = null
  private lastDoorProgress: number | null = null
  private lastTunnelZone: 'outside' | 'inside' | null = null

  // Passing Doppler per-kind rate limiters (in ctx.currentTime seconds)
  private readonly lastWhooshAt: Record<PassingWhooshKind, number> = {
    mast: -10,
    bridge: -10,
    tunnel: -10,
    canopy: -10,
    'oncoming-train': -10
  }

  // Lightweight diagnostic counters (zero allocations)
  private chimeTriggerCount = 0
  private lastChimeKind: 'arrival' | 'departure' | null = null
  private doorOpenTriggerCount = 0
  private doorCloseTriggerCount = 0
  private foleyTriggerCount = 0
  private lastFoleyKind: CabinFoleyKind | null = null
  private tunnelWhooshCount = 0
  private passingWhooshCount = 0
  private readonly passingWhooshByKind: Record<PassingWhooshKind, number> = {
    mast: 0,
    bridge: 0,
    tunnel: 0,
    canopy: 0,
    'oncoming-train': 0
  }
  private lastPassingWhooshKind: PassingWhooshKind | null = null
  private focusMusicNoteCount = 0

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
      spaces: { ...(this.spaces?.weights ?? { tunnel: 0, viaduct: 0, canopy: 0 }) },
      rainBrightHz: Math.round(this.rain.brightHz),
      rainPan: Math.round(this.rain.pan * 100) / 100,
      stationPresence: Math.round((this.stationAmbience?.presence ?? 0) * 1000) / 1000,
      creakCount: { ...this.creakCount },
      chimeTriggerCount: this.chimeTriggerCount,
      lastChimeKind: this.lastChimeKind,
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
    this.syncScheduleCursorsToNow(this.ctx.currentTime, 0.08)
    this.runLookaheadScheduler()
    return true
  }

  public setMuted(muted: boolean): void {
    this.muted = muted
    if (this.running && this.ctx) {
      this.applyBusGains(0.22)
      if (!muted) {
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
    this.rotateMusicChannelGeneration(now)
    this.applyBusGains(BACKGROUND_FADE_TIME_CONSTANT)
    this.musicBarIndex = 0
    this.musicStepIndex = 0
    this.nextMusicEventAt = now + BACKGROUND_FADE_IN_SEC * 0.5
    if (!this.muted) {
      this.runLookaheadScheduler()
    }
  }

  private radioTargetGain(): number {
    return this.radioChannel ? this.radioVolume : 0
  }

  private rotateMusicChannelGeneration(now: number): void {
    if (!this.ctx || !this.musicDryBus) return
    const prevGen = this.musicGeneration
    this.musicGeneration += 1

    // Smoothly fade out currently sounding notes of the previous channel and cancel unstarted future notes
    if (this.activeMusicGenGain) {
      this.activeMusicGenGain.gain.setTargetAtTime(0.0001, now, BACKGROUND_FADE_TIME_CONSTANT)
    }
    const surviving: TrackedScheduledVoice[] = []
    for (let i = 0; i < this.scheduledMusicVoices.length; i++) {
      const v = this.scheduledMusicVoices[i]
      if (v.generation <= prevGen) {
        if (v.startTime > now + 0.04) {
          try {
            v.source.stop(now + 0.01)
          } catch {
            // already stopped
          }
        } else if (v.endTime > now + BACKGROUND_FADE_OUT_SEC) {
          try {
            v.source.stop(now + BACKGROUND_FADE_OUT_SEC)
          } catch {
            // already stopped
          }
        }
      } else if (v.endTime > now) {
        surviving.push(v)
      }
    }
    this.scheduledMusicVoices = surviving

    const nextGain = this.ctx.createGain()
    nextGain.gain.setValueAtTime(0.0001, now)
    nextGain.gain.linearRampToValueAtTime(1.0, now + BACKGROUND_FADE_IN_SEC)
    nextGain.connect(this.musicDryBus)
    if (this.musicReverbSend) {
      nextGain.connect(this.musicReverbSend)
    }
    this.activeMusicGenGain = nextGain
  }

  private registerMusicVoice(source: AudioScheduledSourceNode, startTime: number, endTime: number): void {
    this.scheduledMusicVoices.push({
      source,
      startTime,
      endTime,
      generation: this.musicGeneration
    })
  }

  private pruneExpiredMusicVoices(now: number): void {
    if (this.scheduledMusicVoices.length < 32) return
    let write = 0
    for (let i = 0; i < this.scheduledMusicVoices.length; i++) {
      const v = this.scheduledMusicVoices[i]
      if (v.endTime > now - 0.1) {
        this.scheduledMusicVoices[write++] = v
      }
    }
    this.scheduledMusicVoices.length = write
  }

  private applyBusGains(timeConstant: number): void {
    if (!this.ctx || !this.masterGain || !this.railsBus || !this.radioBus) return
    const now = this.ctx.currentTime
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : MASTER_ACTIVE_GAIN, now, timeConstant)
    this.railsBus.gain.setTargetAtTime(this.railsVolume, now, timeConstant)
    this.glassBus?.gain.setTargetAtTime(this.railsVolume, now, timeConstant)
    this.radioBus.gain.setTargetAtTime(this.radioTargetGain(), now, timeConstant)
    if (this.hearthBus) {
      this.hearthBus.gain.setTargetAtTime(Math.max(0.22, this.railsVolume * 0.65), now, timeConstant)
    }
    if (this.hvacBus) {
      this.hvacBus.gain.setTargetAtTime(Math.max(0.32, this.railsVolume * 0.88), now, timeConstant)
    }
    if (this.foleyBus) {
      this.foleyBus.gain.setTargetAtTime(Math.max(0.45, this.railsVolume * 0.85), now, timeConstant)
    }
  }

  private syncScheduleCursorsToNow(now: number, leadSec = 0.06): void {
    const minNext = now + leadSec
    if (this.nextMusicEventAt < now + 0.02) this.nextMusicEventAt = minNext
    if (this.nextRailPulseAt < now + 0.02) this.nextRailPulseAt = minNext + 0.08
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
    this.pruneExpiredMusicVoices(now)

    // Always clamp cursors forward so pause/sleep/tab-return never burst-schedules stale events
    this.syncScheduleCursorsToNow(now, 0.05)

    // 1. Focus Music Composer Lookahead (always active across background tabs when radioVolume > 0)
    if (this.radioChannel && this.radioVolume > 0.005) {
      let guard = 0
      while (this.nextMusicEventAt < horizon && guard < 18) {
        guard += 1
        const stepDur = this.scheduleNextFocusMusicEvent(this.nextMusicEventAt)
        this.nextMusicEventAt += Math.max(0.18, stepDur)
      }
    } else {
      this.nextMusicEventAt = Math.max(this.nextMusicEventAt, horizon - 0.1)
    }

    // 2. Continuous Welded-Rail Double-Bogie `ba-dum ... ba-dum` Cadence (continues smoothly in background!)
    if (this.speedRatio >= 0.04 && this.cachedMix.railGain > 0.002) {
      let railGuard = 0
      const interval = Math.max(0.28, Math.min(2.2, this.cachedMix.railInterval))
      while (this.nextRailPulseAt < horizon && railGuard < 10) {
        railGuard += 1
        this.emitRailClack(this.cachedMix, this.nextRailPulseAt)
        // No list of switches by route metre exists. In a station throat the clack is the switch.
        if (this.cachedMix.stationThroat > 0.5) {
          this.emitCreak(this.creaks.onSwitch(this.cachedMix.stationThroat, this.nextRailPulseAt), this.nextRailPulseAt + 0.05)
        }
        this.nextRailPulseAt += interval
      }
    } else {
      this.nextRailPulseAt = Math.max(this.nextRailPulseAt, now + 0.3)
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
    radioWarmLp.frequency.value = 7600
    radioWarmLp.Q.value = 0.6
    radioBus.connect(radioWarmHp).connect(radioWarmLp).connect(interiorPresenceFilter)

    // Shared lush algorithmic stereo hall reverb for Focus Music (4-tap prime FDN-lite: <0.1ms init, zero IR bloat!)
    const musicDryBus = ctx.createGain()
    musicDryBus.gain.value = 0.86
    musicDryBus.connect(radioBus)

    let musicReverbSend: GainNode | null = null
    let hasReverb = false
    if (typeof ctx.createDelay === 'function') {
      musicReverbSend = ctx.createGain()
      musicReverbSend.gain.value = 0.36

      const wetOut = ctx.createGain()
      wetOut.gain.value = 0.56
      wetOut.connect(radioBus)

      const tapTimes = [0.067, 0.113, 0.173, 0.251]
      const tapPans = [-0.62, 0.58, -0.35, 0.42]
      const delays: DelayNode[] = []
      const damps: BiquadFilterNode[] = []
      for (let i = 0; i < tapTimes.length; i++) {
        const d = ctx.createDelay(0.5)
        d.delayTime.value = tapTimes[i]
        const damp = ctx.createBiquadFilter()
        damp.type = 'lowpass'
        damp.frequency.value = 1950 - i * 160
        damp.Q.value = 0.55
        musicReverbSend.connect(d)
        d.connect(damp)
        if (typeof ctx.createStereoPanner === 'function') {
          const pan = ctx.createStereoPanner()
          pan.pan.value = tapPans[i]
          damp.connect(pan).connect(wetOut)
        } else {
          damp.connect(wetOut)
        }
        delays.push(d)
        damps.push(damp)
      }
      // Gentle cross-coupled feedback ring (strictly < 0.42 so tail decays silkily over ~2.8s with zero buildup)
      for (let i = 0; i < delays.length; i++) {
        const fb = ctx.createGain()
        fb.gain.value = 0.36
        damps[i].connect(fb).connect(delays[(i + 1) % delays.length])
      }
      hasReverb = true
    }

    const activeMusicGenGain = ctx.createGain()
    activeMusicGenGain.gain.value = 1.0
    activeMusicGenGain.connect(musicDryBus)
    if (musicReverbSend) {
      activeMusicGenGain.connect(musicReverbSend)
    }

    const hearthBus = ctx.createGain()
    hearthBus.gain.value = Math.max(0.22, this.railsVolume * 0.65)
    hearthBus.connect(interiorPresenceFilter)

    const hvacBus = ctx.createGain()
    hvacBus.gain.value = Math.max(0.32, this.railsVolume * 0.88)
    hvacBus.connect(interiorPresenceFilter)

    const foleyBus = ctx.createGain()
    foleyBus.gain.value = Math.max(0.45, this.railsVolume * 0.85)
    foleyBus.connect(interiorPresenceFilter)

    const chimeFilter = ctx.createBiquadFilter()
    chimeFilter.type = 'lowpass'
    chimeFilter.frequency.value = 3400
    chimeFilter.Q.value = 0.55
    chimeFilter.connect(master)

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
    this.musicDryBus = musicDryBus
    this.musicReverbSend = musicReverbSend
    this.activeMusicGenGain = activeMusicGenGain
    this.hasReverb = hasReverb
    this.hearthBus = hearthBus
    this.hvacBus = hvacBus
    this.foleyBus = foleyBus
    this.chimeFilter = chimeFilter
    this.noiseBuffer = this.createNoiseBuffer(ctx)

    // --- Hero Track, Air-Suspension Rolling Body, Rail Sing & Weather Bus ---
    const rollingGain = ctx.createGain()
    const railSingGain = ctx.createGain()
    const tractionGain = ctx.createGain()
    const brakeGain = ctx.createGain()
    const windGain = ctx.createGain()
    const rainPatterGain = ctx.createGain()
    rollingGain.gain.value = 0
    railSingGain.gain.value = 0
    tractionGain.gain.value = 0
    brakeGain.gain.value = 0
    windGain.gain.value = 0
    rainPatterGain.gain.value = 0

    rollingGain.connect(railsBus)
    railSingGain.connect(railsBus)
    tractionGain.connect(railsBus)
    brakeGain.connect(railsBus)
    windGain.connect(railsBus)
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

    // 2. Continuous damped steel-on-steel welded rail sing (240–760 Hz)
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

    noise.connect(rollingHp).connect(rollingLp).connect(rollingGain)
    noise.connect(railSingBp).connect(railSingGain)
    noise.connect(brakeHp).connect(brakeLp).connect(brakeGain)
    noise.connect(windBp).connect(windGain)
    noise.connect(rainHp).connect(rainLp).connect(rainPatterGain)
    this.stationAmbience = new StationAmbience(ctx, noise, glassBus)
    this.steadySources.push(...this.stationAmbience.sources)

    // Pressurized-cabin HVAC airflow shimmer (present inside window/cabin even at 0 km/h)
    const hvacGain = ctx.createGain()
    hvacGain.gain.value = 0.032
    hvacGain.connect(hvacBus)
    this.hvacGain = hvacGain

    const hvacBodyBp = ctx.createBiquadFilter()
    hvacBodyBp.type = 'bandpass'
    hvacBodyBp.frequency.value = 235
    hvacBodyBp.Q.value = 0.85
    const hvacAirBp = ctx.createBiquadFilter()
    hvacAirBp.type = 'bandpass'
    hvacAirBp.frequency.value = 1420
    hvacAirBp.Q.value = 0.9
    const hvacAirTrim = ctx.createGain()
    hvacAirTrim.gain.value = 0.24
    noise.connect(hvacBodyBp).connect(hvacGain)
    noise.connect(hvacAirBp).connect(hvacAirTrim).connect(hvacGain)

    noise.start()
    this.steadySources.push(noise)

    // --- Deeply Damped Distant Underfloor Electric Traction Purr ---
    const tractionFilter = ctx.createBiquadFilter()
    tractionFilter.type = 'lowpass'
    tractionFilter.frequency.value = 340
    tractionFilter.Q.value = 0.55
    tractionFilter.connect(tractionGain)
    this.tractionFilter = tractionFilter

    const tractionOsc = ctx.createOscillator()
    tractionOsc.type = 'sine'
    tractionOsc.frequency.value = 78
    tractionOsc.connect(tractionFilter)
    tractionOsc.start()

    const tractionFifthOsc = ctx.createOscillator()
    tractionFifthOsc.type = 'triangle'
    tractionFifthOsc.frequency.value = 78 * 1.498
    tractionFifthOsc.detune.value = 3
    const fifthGain = ctx.createGain()
    fifthGain.gain.value = 0.16
    tractionFifthOsc.connect(fifthGain).connect(tractionFilter)
    tractionFifthOsc.start()

    const tractionHarm = ctx.createOscillator()
    tractionHarm.type = 'sine'
    tractionHarm.detune.value = 5
    tractionHarm.frequency.value = 156
    const harmGain = ctx.createGain()
    harmGain.gain.value = 0.12
    tractionHarm.connect(harmGain).connect(tractionFilter)
    tractionHarm.start()

    this.tractionOsc = tractionOsc
    this.tractionFifthOsc = tractionFifthOsc
    this.tractionHarm = tractionHarm
    this.steadySources.push(tractionOsc, tractionFifthOsc, tractionHarm)

    // --- Regenerative Braking Electric Inverter (warm descending glide -> silence at 0 km/h) ---
    const brakeInvGain = ctx.createGain()
    brakeInvGain.gain.value = 0
    brakeInvGain.connect(railsBus)
    const brakeInvFilter = ctx.createBiquadFilter()
    brakeInvFilter.type = 'lowpass'
    brakeInvFilter.frequency.value = 460
    brakeInvFilter.Q.value = 0.55
    brakeInvFilter.connect(brakeInvGain)

    const brakeOsc = ctx.createOscillator()
    brakeOsc.type = 'sine'
    brakeOsc.frequency.value = 56
    brakeOsc.connect(brakeInvFilter)
    brakeOsc.start()

    const brakeFifthOsc = ctx.createOscillator()
    brakeFifthOsc.type = 'triangle'
    brakeFifthOsc.frequency.value = 56 * 1.498
    const brakeFifthGain = ctx.createGain()
    brakeFifthGain.gain.value = 0.15
    brakeFifthOsc.connect(brakeFifthGain).connect(brakeInvFilter)
    brakeFifthOsc.start()

    const brakeHarm = ctx.createOscillator()
    brakeHarm.type = 'sine'
    brakeHarm.frequency.value = 112
    const brakeHarmGain = ctx.createGain()
    brakeHarmGain.gain.value = 0.12
    brakeHarm.connect(brakeHarmGain).connect(brakeInvFilter)
    brakeHarm.start()

    this.brakeInverterGain = brakeInvGain
    this.brakeOsc = brakeOsc
    this.brakeFifthOsc = brakeFifthOsc
    this.brakeHarm = brakeHarm
    this.steadySources.push(brakeOsc, brakeFifthOsc, brakeHarm)

    this.running = true
    const now = ctx.currentTime
    this.nextRailPulseAt = now + 0.35
    this.nextBrakePulseAt = now + 0.45
    this.nextMusicEventAt = now + 0.12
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

    const mix = computeTrainSoundMixInto(motion, this.cachedMix)
    this.lastCameraIsInterior = motion.cameraMode === 'window'
    const rain = resolveRainOnGlass(motion, this.rain)
    if (!this.running || !this.ctx || this.muted) return
    const now = this.ctx.currentTime
    this.speedRatio = clamp(motion.speedRatio)

    this.exteriorFilter?.frequency.setTargetAtTime(mix.exteriorCutoffHz, now, 0.22)
    this.interiorPresenceFilter?.frequency.setTargetAtTime(mix.interiorPresenceCutoffHz, now, 0.22)
    this.interiorPresenceGainNode?.gain.setTargetAtTime(mix.interiorPresenceGain, now, 0.22)

    this.rollingLp?.frequency.setTargetAtTime(mix.rollingCutoffHz, now, 0.24)
    this.rollingGain?.gain.setTargetAtTime(mix.rollingGain, now, 0.24)
    this.railSingBp?.frequency.setTargetAtTime(mix.railSingFreqHz, now, 0.22)
    this.railSingBp?.Q.setTargetAtTime(mix.railSingQ, now, 0.24)
    this.railSingGain?.gain.setTargetAtTime(mix.railSingGain, now, 0.24)

    this.tractionFilter?.frequency.setTargetAtTime(mix.tractionFilterHz, now, 0.18)
    this.tractionGain?.gain.setTargetAtTime(mix.tractionGain, now, 0.18)
    this.brakeGain?.gain.setTargetAtTime(mix.brakeGain, now, 0.14)
    this.brakeInverterGain?.gain.setTargetAtTime(mix.brakeInverterGain, now, 0.14)

    this.windBp?.frequency.setTargetAtTime(mix.windCutoffHz, now, 0.28)
    this.windGain?.gain.setTargetAtTime(mix.windGain, now, 0.32)
    this.rainPatterGain?.gain.setTargetAtTime(rain.gain, now, 0.5)
    this.rainBrightLp?.frequency.setTargetAtTime(rain.brightHz, now, 0.8)
    this.rainPan?.pan.setTargetAtTime(rain.pan, now, 0.8)
    this.spaces?.update(motion, now)
    this.stationAmbience?.update(motion, now)
    this.hvacGain?.gain.setTargetAtTime(mix.hvacGain, now, 0.28)

    this.tractionOsc?.frequency.setTargetAtTime(mix.tractionHz, now, 0.16)
    this.tractionFifthOsc?.frequency.setTargetAtTime(mix.tractionFifthHz, now, 0.16)
    this.tractionHarm?.frequency.setTargetAtTime(mix.tractionOctaveHz, now, 0.16)
    this.brakeOsc?.frequency.setTargetAtTime(mix.brakeHz, now, 0.14)
    this.brakeFifthOsc?.frequency.setTargetAtTime(mix.brakeHz * 1.498, now, 0.14)
    this.brakeHarm?.frequency.setTargetAtTime(mix.brakeHz * 2.0, now, 0.14)

    this.emitCreak(this.creaks.step(motion, now), now + 0.02)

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
   * - `'oncoming-train'`: dramatic dual-wave Doppler bow/wake whoosh for Phase B oncoming double-track trains!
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

    // 'oncoming-train': Dramatic dual-wave Doppler pressure whoosh (bow wave + slipstream + tail wake)
    const dest = this.createOptionalPanner(now, -0.58, 0.58, 1.35, this.railsBus)
    // Wave 1: Bow-wave pressure punch + steep Doppler rush
    const bowSrc = this.ctx.createBufferSource()
    bowSrc.buffer = this.noiseBuffer
    const bowBp = this.ctx.createBiquadFilter()
    bowBp.type = 'bandpass'
    bowBp.frequency.setValueAtTime(560, now)
    bowBp.frequency.exponentialRampToValueAtTime(185, now + 0.52)
    bowBp.Q.value = 1.05
    const bowEnv = this.ctx.createGain()
    bowEnv.gain.setValueAtTime(0.0006, now)
    bowEnv.gain.linearRampToValueAtTime(0.185 * ampScale, now + 0.085)
    bowEnv.gain.exponentialRampToValueAtTime(0.036 * ampScale, now + 0.42)
    bowEnv.gain.exponentialRampToValueAtTime(0.0008, now + 1.15)
    bowSrc.connect(bowBp).connect(bowEnv).connect(dest)
    bowSrc.start(now, 0.05, 1.2)

    const bowSub = this.ctx.createOscillator()
    bowSub.type = 'sine'
    bowSub.frequency.setValueAtTime(78, now)
    bowSub.frequency.exponentialRampToValueAtTime(36, now + 0.24)
    const bowSubEnv = this.ctx.createGain()
    bowSubEnv.gain.setValueAtTime(0.0004, now)
    bowSubEnv.gain.linearRampToValueAtTime(0.125 * ampScale, now + 0.035)
    bowSubEnv.gain.exponentialRampToValueAtTime(0.0004, now + 0.3)
    bowSub.connect(bowSubEnv).connect(dest)
    bowSub.start(now)
    bowSub.stop(now + 0.32)

    // Wave 2: Tail decompression wake
    const wakeT = now + 0.88
    const wakeSrc = this.ctx.createBufferSource()
    wakeSrc.buffer = this.noiseBuffer
    const wakeBp = this.ctx.createBiquadFilter()
    wakeBp.type = 'bandpass'
    wakeBp.frequency.setValueAtTime(340, wakeT)
    wakeBp.frequency.exponentialRampToValueAtTime(118, wakeT + 0.56)
    wakeBp.Q.value = 1.15
    const wakeEnv = this.ctx.createGain()
    wakeEnv.gain.setValueAtTime(0.0005, wakeT)
    wakeEnv.gain.linearRampToValueAtTime(0.115 * ampScale, wakeT + 0.09)
    wakeEnv.gain.exponentialRampToValueAtTime(0.0006, wakeT + 0.62)
    wakeSrc.connect(wakeBp).connect(wakeEnv).connect(dest)
    wakeSrc.start(wakeT, 0.35, 0.66)
    return true
  }

  private createOptionalPanner(
    startTime: number,
    panStart: number,
    panEnd: number,
    dur: number,
    destination: AudioNode
  ): AudioNode {
    if (!this.ctx || typeof this.ctx.createStereoPanner !== 'function') return destination
    const pan = this.ctx.createStereoPanner()
    pan.pan.setValueAtTime(clamp(panStart, -1, 1), startTime)
    if (Math.abs(panEnd - panStart) > 0.01 && dur > 0.01) {
      pan.pan.linearRampToValueAtTime(clamp(panEnd, -1, 1), startTime + dur)
    }
    pan.connect(destination)
    return pan
  }

  // --- 4 Pure-Web-Audio Musical Focus Composers ---

  private scheduleNextFocusMusicEvent(time: number): number {
    switch (this.radioChannel) {
      case null:
        return 1
      case 'felt-piano':
        return this.scheduleFeltPianoPhrase(time)
      case 'alpine-rhodes':
        return this.scheduleAlpineRhodesPhrase(time)
      case 'nocturne-strings':
        return this.scheduleNocturneStringsPhrase(time)
      case 'minimalist-pulse':
        return this.scheduleMinimalistPulseStep(time)
    }
  }

  /**
   * Composer 1: Felt Piano — Nordic Solo Upright Felt Piano with slow maj9/add9/min9 progressions
   * and breathing natural rubato phrasing.
   */
  private scheduleFeltPianoPhrase(time: number): number {
    const [bass, chord, melody] = FELT_PIANO_BARS[this.musicBarIndex % FELT_PIANO_BARS.length]
    const subStep = this.musicStepIndex % 4

    if (subStep === 0) {
      // Warm left-hand open-fifth bass + gently rolled felt chord
      this.emitFeltPianoNote(midiToHz(bass[0]), time, 0.072, 4.4, -0.26)
      this.emitFeltPianoNote(midiToHz(bass[1]), time + 0.24, 0.056, 4.0, -0.18)
      for (let i = 0; i < chord.length; i++) {
        this.emitFeltPianoNote(midiToHz(chord[i]), time + 0.48 + i * 0.14, 0.042, 3.6, -0.08 + i * 0.1)
      }
      this.musicStepIndex += 1
      return 1.65 + (this.musicBarIndex % 3) * 0.14
    }

    // Sparse right-hand breathing melodic figures (natural rubato contour)
    const melIdx = (subStep - 1) % melody.length
    const melFreq = midiToHz(melody[melIdx])
    const velocity = subStep === 2 ? 0.054 : 0.044
    this.emitFeltPianoNote(melFreq, time, velocity, 3.2, 0.18 + (subStep - 2) * 0.08)

    // Occasional delicate octave-higher shimmer note on beat 3
    if (subStep === 2 && this.musicBarIndex % 2 === 1) {
      this.emitFeltPianoNote(midiToHz(melody[0] + 12), time + 0.62, 0.022, 2.8, 0.32)
    }

    this.musicStepIndex += 1
    if (this.musicStepIndex % 4 === 0) {
      this.musicBarIndex += 1
      // Gentle rubato breath before the next harmonic bar resolves
      return 2.05 + (this.musicBarIndex % 2) * 0.28
    }
    return 1.25 + (subStep % 2) * 0.32
  }

  private emitFeltPianoNote(freq: number, time: number, amp: number, duration: number, pan: number): void {
    if (!this.ctx || !this.activeMusicGenGain) return
    const dest = this.createOptionalPanner(time, pan, pan, 0, this.activeMusicGenGain)

    // Warm felt-muted lowpass sweeping swiftly from strike bloom down to muted wool body
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    const peakCut = Math.min(1850, Math.max(520, freq * 3.4))
    const tailCut = Math.min(540, Math.max(240, freq * 1.15))
    lp.frequency.setValueAtTime(peakCut, time)
    lp.frequency.exponentialRampToValueAtTime(tailCut, time + Math.min(2.1, duration * 0.55))
    lp.Q.value = 0.6

    const env = this.ctx.createGain()
    env.gain.setValueAtTime(0.0001, time)
    env.gain.linearRampToValueAtTime(amp, time + 0.032)
    env.gain.exponentialRampToValueAtTime(amp * 0.42, time + duration * 0.35)
    env.gain.exponentialRampToValueAtTime(0.0004, time + duration)
    lp.connect(env).connect(dest)

    // Fundamental warm triangle + soft 2nd harmonic sine
    const fund = this.ctx.createOscillator()
    fund.type = 'triangle'
    fund.frequency.value = freq

    const over = this.ctx.createOscillator()
    over.type = 'sine'
    over.frequency.value = freq * 2.0
    over.detune.value = 2.5
    const overG = this.ctx.createGain()
    overG.gain.setValueAtTime(0.22, time)
    overG.gain.exponentialRampToValueAtTime(0.03, time + duration * 0.45)

    fund.connect(lp)
    over.connect(overG).connect(lp)

    const end = time + duration + 0.08
    fund.start(time)
    over.start(time)
    fund.stop(end)
    over.stop(end)
    this.registerMusicVoice(fund, time, end)
    this.registerMusicVoice(over, time, end)
    this.focusMusicNoteCount += 1

    // Whisper-soft upright felt-hammer transient
    if (this.noiseBuffer && amp >= 0.04) {
      const hammer = this.ctx.createBufferSource()
      hammer.buffer = this.noiseBuffer
      const hBp = this.ctx.createBiquadFilter()
      hBp.type = 'bandpass'
      hBp.frequency.value = 290
      hBp.Q.value = 1.2
      const hEnv = this.ctx.createGain()
      hEnv.gain.setValueAtTime(0.0002, time)
      hEnv.gain.linearRampToValueAtTime(0.011, time + 0.006)
      hEnv.gain.exponentialRampToValueAtTime(0.0002, time + 0.024)
      hammer.connect(hBp).connect(hEnv).connect(dest)
      hammer.start(time, (freq * 0.01) % 0.8, 0.03)
    }
  }

  /**
   * Composer 2: Alpine Rhodes — Silky Fender Rhodes bell-tine chords, warm sub-octave pad &
   * sparse pentatonic deep-work motifs.
   */
  private scheduleAlpineRhodesPhrase(time: number): number {
    const [sub, voicing, motif] = ALPINE_RHODES_BARS[this.musicBarIndex % ALPINE_RHODES_BARS.length]
    const subStep = this.musicStepIndex % 3

    if (subStep === 0) {
      // Warm sub-octave root pad cradling the harmonic bar
      this.emitSubPadVoice(midiToHz(sub), time, 0.068, 6.2)
      // Silky rolled Rhodes maj9/m9 voicing with gentle stereo spread
      for (let i = 0; i < voicing.length; i++) {
        const pan = -0.34 + (i / Math.max(1, voicing.length - 1)) * 0.68
        this.emitRhodesTineNote(midiToHz(voicing[i]), time + i * 0.075, 0.036, 5.2, pan)
      }
      this.musicStepIndex += 1
      return 2.3
    }

    // Sparse silky pentatonic motif answering the chord
    const motifNote = midiToHz(motif[(subStep - 1 + this.musicBarIndex) % motif.length])
    const pan = subStep === 1 ? 0.24 : -0.22
    this.emitRhodesTineNote(motifNote, time, 0.034, 2.9, pan)

    this.musicStepIndex += 1
    if (this.musicStepIndex % 3 === 0) {
      this.musicBarIndex += 1
      return 2.2
    }
    return 1.55
  }

  private emitRhodesTineNote(freq: number, time: number, amp: number, duration: number, pan: number): void {
    if (!this.ctx || !this.activeMusicGenGain) return
    const dest = this.createOptionalPanner(time, pan, -pan * 0.5, duration, this.activeMusicGenGain)

    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(1650, time)
    lp.frequency.exponentialRampToValueAtTime(720, time + duration * 0.7)
    lp.Q.value = 0.7

    const env = this.ctx.createGain()
    env.gain.setValueAtTime(0.0001, time)
    env.gain.linearRampToValueAtTime(amp, time + 0.045)
    env.gain.exponentialRampToValueAtTime(amp * 0.45, time + duration * 0.45)
    env.gain.exponentialRampToValueAtTime(0.0004, time + duration)
    lp.connect(env).connect(dest)

    // Warm dual-detuned sine chorus body
    const bodyA = this.ctx.createOscillator()
    bodyA.type = 'sine'
    bodyA.frequency.value = freq
    bodyA.detune.value = -3.2

    const bodyB = this.ctx.createOscillator()
    bodyB.type = 'sine'
    bodyB.frequency.value = freq
    bodyB.detune.value = 3.2
    const bodyBGain = this.ctx.createGain()
    bodyBGain.gain.value = 0.65

    // Characteristic Rhodes bell-tine transient (3x harmonic with fast glassy decay)
    const tine = this.ctx.createOscillator()
    tine.type = 'sine'
    tine.frequency.value = freq * 3.0
    const tineEnv = this.ctx.createGain()
    tineEnv.gain.setValueAtTime(0.0001, time)
    tineEnv.gain.linearRampToValueAtTime(0.11, time + 0.012)
    tineEnv.gain.exponentialRampToValueAtTime(0.0005, time + 0.32)

    bodyA.connect(lp)
    bodyB.connect(bodyBGain).connect(lp)
    tine.connect(tineEnv).connect(lp)

    const end = time + duration + 0.08
    bodyA.start(time)
    bodyB.start(time)
    tine.start(time)
    bodyA.stop(end)
    bodyB.stop(end)
    tine.stop(time + 0.36)
    this.registerMusicVoice(bodyA, time, end)
    this.registerMusicVoice(bodyB, time, end)
    this.registerMusicVoice(tine, time, time + 0.36)
    this.focusMusicNoteCount += 1
  }

  private emitSubPadVoice(freq: number, time: number, amp: number, duration: number): void {
    if (!this.ctx || !this.activeMusicGenGain) return
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 230
    lp.Q.value = 0.6

    const env = this.ctx.createGain()
    env.gain.setValueAtTime(0.0001, time)
    env.gain.linearRampToValueAtTime(amp, time + 1.35)
    env.gain.exponentialRampToValueAtTime(0.0004, time + duration)
    lp.connect(env).connect(this.activeMusicGenGain)

    const osc = this.ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = freq
    osc.connect(lp)
    const end = time + duration + 0.1
    osc.start(time)
    osc.stop(end)
    this.registerMusicVoice(osc, time, end)
  }

  /**
   * Composer 3: Nocturne Strings — Slow-attack bowed chamber cello & viola fifth harmonies
   * with delicate high glass harmonic blooms.
   */
  private scheduleNocturneStringsPhrase(time: number): number {
    const [cello, viola, glass] = NOCTURNE_STRINGS_BARS[this.musicBarIndex % NOCTURNE_STRINGS_BARS.length]
    const subStep = this.musicStepIndex % 2

    if (subStep === 0) {
      // Bowed chamber cello open fifth (slow 2.1s swell, lush 7.2s breath)
      this.emitBowedStringVoice(midiToHz(cello[0]), time, 0.056, 7.2, -0.28, 420)
      this.emitBowedStringVoice(midiToHz(cello[1]), time + 0.35, 0.044, 6.8, -0.1, 480)
      // Warm inner viola harmony
      this.emitBowedStringVoice(midiToHz(viola[0]), time + 0.85, 0.036, 6.0, 0.16, 620)
      this.emitBowedStringVoice(midiToHz(viola[1]), time + 1.25, 0.03, 5.6, 0.3, 660)
      this.musicStepIndex += 1
      return 3.4
    }

    // Delicate ethereal glass harmonic bloom drifting over the chamber chords
    this.emitGlassHarmonicBloom(midiToHz(glass[0]), time, 0.024, 4.4, -0.32)
    this.emitGlassHarmonicBloom(midiToHz(glass[1]), time + 0.95, 0.019, 4.2, 0.36)

    this.musicStepIndex += 1
    this.musicBarIndex += 1
    return 3.6
  }

  private emitBowedStringVoice(
    freq: number,
    time: number,
    amp: number,
    duration: number,
    pan: number,
    cutoffHz: number
  ): void {
    if (!this.ctx || !this.activeMusicGenGain) return
    const dest = this.createOptionalPanner(time, pan, pan, 0, this.activeMusicGenGain)

    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(cutoffHz * 0.72, time)
    lp.frequency.linearRampToValueAtTime(cutoffHz, time + duration * 0.38)
    lp.frequency.exponentialRampToValueAtTime(cutoffHz * 0.65, time + duration)
    lp.Q.value = 1.05

    const env = this.ctx.createGain()
    env.gain.setValueAtTime(0.0001, time)
    env.gain.linearRampToValueAtTime(amp, time + Math.min(2.1, duration * 0.34))
    env.gain.exponentialRampToValueAtTime(amp * 0.65, time + duration * 0.68)
    env.gain.exponentialRampToValueAtTime(0.0004, time + duration)
    lp.connect(env).connect(dest)

    // Warm dual-detuned bowed string pair (sawtooth + triangle blend, deeply filtered -> silky cello body)
    const bowA = this.ctx.createOscillator()
    bowA.type = 'sawtooth'
    bowA.frequency.value = freq
    bowA.detune.value = -4.5
    const bowAGain = this.ctx.createGain()
    bowAGain.gain.value = 0.42

    const bowB = this.ctx.createOscillator()
    bowB.type = 'triangle'
    bowB.frequency.value = freq
    bowB.detune.value = 4.5
    const bowBGain = this.ctx.createGain()
    bowBGain.gain.value = 0.58

    bowA.connect(bowAGain).connect(lp)
    bowB.connect(bowBGain).connect(lp)

    const end = time + duration + 0.1
    bowA.start(time)
    bowB.start(time)
    bowA.stop(end)
    bowB.stop(end)
    this.registerMusicVoice(bowA, time, end)
    this.registerMusicVoice(bowB, time, end)
    this.focusMusicNoteCount += 1
  }

  private emitGlassHarmonicBloom(freq: number, time: number, amp: number, duration: number, pan: number): void {
    if (!this.ctx || !this.activeMusicGenGain) return
    const dest = this.createOptionalPanner(time, pan, -pan * 0.6, duration, this.activeMusicGenGain)

    const env = this.ctx.createGain()
    env.gain.setValueAtTime(0.0001, time)
    env.gain.linearRampToValueAtTime(amp, time + 0.95)
    env.gain.exponentialRampToValueAtTime(0.0003, time + duration)
    env.connect(dest)

    const osc = this.ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = freq
    osc.connect(env)

    const end = time + duration + 0.08
    osc.start(time)
    osc.stop(end)
    this.registerMusicVoice(osc, time, end)
    this.focusMusicNoteCount += 1
  }

  /**
   * Composer 4: Minimalist Pulse — Calm 68 BPM muted wooden marimba / kalimba polyrhythmic
   * ostinato over a warm harmonic drone for sustained cognitive flow.
   */
  private scheduleMinimalistPulseStep(time: number): number {
    const [drone, ostinato, accent] = MINIMALIST_PULSE_BARS[this.musicBarIndex % MINIMALIST_PULSE_BARS.length]
    const step = this.musicStepIndex % 16

    // Warm harmonic drone pad renewed smoothly every 16 eighth-note steps (~7.06s)
    if (step === 0) {
      this.emitSubPadVoice(midiToHz(drone[0]), time, 0.056, MINIMALIST_PULSE_EIGHTH_SEC * 16.5)
      this.emitSubPadVoice(midiToHz(drone[1]), time + 0.12, 0.036, MINIMALIST_PULSE_EIGHTH_SEC * 16.0)
    }

    // 6-note polymetric wooden marimba cycle across 16-step bar (gentle non-fatiguing phase drift!)
    const restPattern = step === 7 || step === 15
    if (!restPattern) {
      const noteFreq = midiToHz(ostinato[(step + this.musicBarIndex) % ostinato.length])
      const isDownbeat = step % 4 === 0
      const vel = isDownbeat ? 0.052 : step % 2 === 0 ? 0.038 : 0.028
      const pan = step % 2 === 0 ? -0.26 : 0.26
      this.emitMarimbaNote(noteFreq, time, vel, isDownbeat ? 0.62 : 0.44, pan)
    }

    // Gentle 3-against-4 kalimba upper bloom on steps 3, 9, 13
    if (step === 3 || step === 9 || step === 13) {
      const accIdx = step === 3 ? 0 : step === 9 ? 1 : 2
      this.emitMarimbaNote(midiToHz(accent[accIdx]), time, 0.025, 0.72, step === 9 ? 0.38 : -0.34)
    }

    this.musicStepIndex += 1
    if (this.musicStepIndex % 16 === 0) {
      this.musicBarIndex += 1
    }
    return MINIMALIST_PULSE_EIGHTH_SEC
  }

  private emitMarimbaNote(freq: number, time: number, amp: number, duration: number, pan: number): void {
    if (!this.ctx || !this.activeMusicGenGain) return
    const dest = this.createOptionalPanner(time, pan, pan, 0, this.activeMusicGenGain)

    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 1850
    lp.Q.value = 0.65

    const env = this.ctx.createGain()
    env.gain.setValueAtTime(0.0001, time)
    env.gain.linearRampToValueAtTime(amp, time + 0.007)
    env.gain.exponentialRampToValueAtTime(0.0004, time + duration)
    lp.connect(env).connect(dest)

    // Warm rosewood marimba fundamental
    const fund = this.ctx.createOscillator()
    fund.type = 'sine'
    fund.frequency.value = freq

    // Classic marimba 4th-partial woody mallet strike (very brief)
    const mallet = this.ctx.createOscillator()
    mallet.type = 'triangle'
    mallet.frequency.value = freq * 4.0
    const malletEnv = this.ctx.createGain()
    malletEnv.gain.setValueAtTime(0.0001, time)
    malletEnv.gain.linearRampToValueAtTime(0.11, time + 0.004)
    malletEnv.gain.exponentialRampToValueAtTime(0.0004, time + 0.068)

    fund.connect(lp)
    mallet.connect(malletEnv).connect(lp)

    const end = time + duration + 0.05
    fund.start(time)
    mallet.start(time)
    fund.stop(end)
    mallet.stop(time + 0.08)
    this.registerMusicVoice(fund, time, end)
    this.registerMusicVoice(mallet, time, time + 0.08)
    this.focusMusicNoteCount += 1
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

  /** Two short knocks of the body frame through its own resonance. The cabin hears them directly. */
  private emitCreak(creak: Creak | null, time: number): void {
    if (!creak || !this.ctx || !this.glassBus || !this.noiseBuffer) return
    this.creakCount[creak.cause] += 1
    const dest = this.createOptionalPanner(time, creak.pan, creak.pan, 0, this.glassBus)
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

  /**
   * 3-Tone Swiss / Nordic Harmonic Chime (refined additive bell/marimba triad):
   * - Arrival: F5 -> A5 -> C6
   * - Departure: C5 -> G5 -> E5
   */
  public playStationChime(kind: 'arrival' | 'departure' = 'arrival'): void {
    if (!this.running || !this.ctx || !this.masterGain || this.muted) return
    const dest = this.chimeFilter ?? this.masterGain
    const notes = SWISS_CHIME_FREQUENCIES[kind]
    this.chimeTriggerCount += 1
    this.lastChimeKind = kind

    const baseTime = this.ctx.currentTime
    for (let idx = 0; idx < notes.length; idx++) {
      const freq = notes[idx]
      const t = baseTime + idx * 0.26

      // Fundamental warm bell tone
      const osc = this.ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = freq

      // Soft marimba/celesta 2nd harmonic with quicker decay for wooden-bell warmth
      const over = this.ctx.createOscillator()
      over.type = 'triangle'
      over.frequency.value = freq * 2.0
      const overEnv = this.ctx.createGain()
      overEnv.gain.setValueAtTime(0.0001, t)
      overEnv.gain.linearRampToValueAtTime(0.024, t + 0.012)
      overEnv.gain.exponentialRampToValueAtTime(0.0003, t + 0.36)

      const env = this.ctx.createGain()
      env.gain.setValueAtTime(0.0001, t)
      env.gain.linearRampToValueAtTime(0.092, t + 0.018)
      env.gain.exponentialRampToValueAtTime(0.0005, t + 1.15)

      osc.connect(env).connect(dest)
      over.connect(overEnv).connect(dest)

      osc.start(t)
      over.start(t)
      osc.stop(t + 1.2)
      over.stop(t + 0.42)
    }
  }

  /**
   * Pneumatic sliding plug-door foley:
   * - 'open': compressed-air release hiss + gentle slide rail glide
   * - 'close': soft pneumatic closing air + damped mechanical plug-seal thud
   */
  public playDoorFoley(kind: DoorFoleyKind): void {
    if (!this.running || !this.ctx || !this.railsBus || !this.noiseBuffer || this.muted) return
    const now = this.ctx.currentTime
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
    if (!this.ctx || !this.railsBus || !this.noiseBuffer) return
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
      src.connect(bp).connect(g).connect(this.railsBus)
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

    if (!this.running || !this.ctx) return
    const ctx = this.ctx
    for (const s of this.steadySources) {
      try {
        s.stop()
      } catch {
        // already stopped
      }
    }
    for (const v of this.scheduledMusicVoices) {
      try {
        v.source.stop()
      } catch {
        // already stopped
      }
    }
    this.steadySources = []
    this.scheduledMusicVoices = []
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
    this.musicDryBus = null
    this.musicReverbSend = null
    this.activeMusicGenGain = null
    this.hasReverb = false
    this.hearthBus = null
    this.hvacBus = null
    this.foleyBus = null
    this.chimeFilter = null
    this.rollingLp = null
    this.rollingGain = null
    this.railSingBp = null
    this.railSingGain = null
    this.tractionFilter = null
    this.tractionGain = null
    this.brakeGain = null
    this.brakeInverterGain = null
    this.windBp = null
    this.windGain = null
    this.rainPatterGain = null
    this.rainBrightLp = null
    this.rainPan = null
    this.hvacGain = null
    this.spaces = null
    this.stationAmbience = null
    this.tractionOsc = null
    this.tractionFifthOsc = null
    this.tractionHarm = null
    this.brakeOsc = null
    this.brakeFifthOsc = null
    this.brakeHarm = null
    this.noiseBuffer = null
    this.lastDoorState = null
    this.lastDoorProgress = null
    this.lastTunnelZone = null
    void ctx.close()
  }
}
