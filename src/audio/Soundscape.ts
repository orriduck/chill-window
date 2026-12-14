import type { CameraMode, StationPhase, WeatherPreset } from '../store/trainStore'

export type RadioChannelId = 'rails-only' | 'nordic-piano' | 'warm-rhodes' | 'fireside-cello'
export type CabinFoleyKind = 'shade' | 'switch' | 'prop' | 'seat'
export type DoorFoleyKind = 'open' | 'close'

export interface RadioChannelMeta {
  id: RadioChannelId
  label: string
  tagline: string
}

export const RADIO_CHANNELS: readonly RadioChannelMeta[] = [
  { id: 'rails-only', label: 'Rails Only', tagline: 'Pure rail, traction & weather' },
  { id: 'nordic-piano', label: 'Nordic Piano', tagline: 'Sparse generative felt piano' },
  { id: 'warm-rhodes', label: 'Warm Rhodes', tagline: 'Slow twilight electric chords' },
  { id: 'fireside-cello', label: 'Fireside Cello', tagline: 'Warm low drone & hearth crackle' }
] as const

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
  /** Smooth [0..1] tunnel enclosure factor for resonant tunnel acoustics */
  tunnelFactor?: number
  stoveLit?: boolean
  /** Current station phase for Giruno/Stadler traction & regen brake phrasing */
  stationPhase?: StationPhase
  /** Actual forward speed in km/h (optional; inferred from speedRatio * 130 when omitted) */
  speedKmh?: number
  /** Smooth [0..1] sliding plug-door opening progress for edge-triggered pneumatic foley */
  doorOpenProgress?: number
}

export interface TrainSoundMix {
  rollingGain: number
  rollingCutoffHz: number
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
  brakePulseInterval: number
  brakePulseGain: number
  windGain: number
  /** Pressurized-cabin HVAC airflow shimmer gain (present even at 0 km/h inside window/cabin) */
  hvacGain: number
  /** Enclosed tunnel cavity resonance gain */
  tunnelCavityGain: number
  /** Low-pass cutoff for exterior rails/wind/traction (`840 Hz` interior, `436 Hz` tunnel, `14.5 kHz` exterior) */
  cabinCutoffHz: number
  exteriorCutoffHz: number
  /** Low-pass cutoff for cabin radio, HVAC & foley (`12 kHz` crisp interior, `650 Hz` muffled exterior) */
  interiorPresenceCutoffHz: number
  /** Linear gain for cabin radio & cabin presence (`1.0` interior, `0.316` = `-10 dB` exterior) */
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
  masterTargetGain: number
  exteriorFilterHz: number
  interiorPresenceFilterHz: number
  interiorPresenceGain: number
  hasHearthBus: boolean
  hasHvacBus: boolean
  hasFoleyBus: boolean
  tractionHz: number
  tractionGain: number
  brakeHz: number
  brakeInverterGain: number
  hvacGain: number
  tunnelCavityGain: number
  chimeTriggerCount: number
  lastChimeKind: 'arrival' | 'departure' | null
  doorOpenTriggerCount: number
  doorCloseTriggerCount: number
  foleyTriggerCount: number
  lastFoleyKind: CabinFoleyKind | null
  tunnelWhooshCount: number
  /** Live AnalyserNode telemetry (only computed on demand when requested) */
  analyserRms: number
  analyserRmsDb: number
  analyserPeak: number
  analyserPeakDb: number
  analyserDominantHz: number
  clipped: boolean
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
  const highCrawl = clamp((speedKmh - 58) / 72, 0, 1)
  return 78 + stepped * 236 + highCrawl * 44 + pulling * 18
}

function createEmptyMix(): TrainSoundMix {
  return {
    rollingGain: 0,
    rollingCutoffHz: 115,
    tractionGain: 0,
    brakeGain: 0,
    tractionHz: 78,
    tractionFifthHz: 116.84,
    tractionOctaveHz: 156,
    tractionFilterHz: 620,
    brakeHz: 56,
    brakeInverterGain: 0,
    railInterval: 1,
    railGain: 0,
    railFreqHz: 240,
    railQ: 1.2,
    brakePulseInterval: 1.45,
    brakePulseGain: 0,
    windGain: 0,
    hvacGain: 0,
    tunnelCavityGain: 0,
    cabinCutoffHz: 840,
    exteriorCutoffHz: 840,
    interiorPresenceCutoffHz: 12000,
    interiorPresenceGain: 1.0,
    stoveHearthActive: false
  }
}

export function computeTrainSoundMixInto(motion: TrainAudioMotion, out: TrainSoundMix): TrainSoundMix {
  const speed = clamp(motion.speedRatio)
  const speedKmh = motion.speedKmh !== undefined ? Math.max(0, motion.speedKmh) : speed * 130
  const accel = clamp(motion.acceleration / 1.4, -1, 1)
  const rawPulling = Math.max(0, accel)
  const rawBraking = Math.max(0, -accel)
  const phase = motion.stationPhase

  const tunnel = clamp(motion.tunnelFactor ?? 0)
  const isInterior = motion.cameraMode === 'window' || motion.cameraMode === 'cabin'
  const baseCutoff = isInterior ? 840 : 14500
  const exteriorCutoffHz = baseCutoff * (1 - tunnel * 0.48)
  const interiorPresenceCutoffHz = isInterior ? 12000 : 650
  const interiorPresenceGain = isInterior ? 1.0 : 0.3162 // -10 dB muffled exterior bleed

  // Swiss / Nordic EMU electric traction inverter:
  // Active during acceleration & departing ramp (0 -> 58 km/h); quiet at steady dwell (0 km/h).
  const isDwellingStop = phase === 'dwelling' && speedKmh < 0.25 && Math.abs(motion.acceleration) < 0.02
  const pullingDrive = isDwellingStop
    ? 0
    : Math.max(rawPulling, phase === 'departing' ? 0.62 : 0)
  const speedNorm65 = clamp(speedKmh / 65, 0, 1)
  const inverterViewScale = isInterior ? 0.66 : 1.0
  const tractionHz = computeTractionInverterHz(speedKmh, pullingDrive)
  const tractionOnset = 0.42 + 0.58 * smoothstep(0, 10, speedKmh)
  const tractionGain =
    pullingDrive > 0.001
      ? pullingDrive * tractionOnset * (0.042 + speedNorm65 * 0.148) * inverterViewScale
      : 0

  // Regenerative braking inverter:
  // Smooth descending harmonic glide during approaching/braking (65 -> 0 km/h), tapering cleanly to 0 at 0 km/h.
  const brakingDrive = isDwellingStop
    ? 0
    : Math.max(
        rawBraking,
        phase === 'braking' ? 0.56 : phase === 'approaching' ? 0.26 : 0
      )
  const regenZeroFade = smoothstep(0, 5.5, speedKmh)
  const brakeHz = 56 + speedNorm65 * 212 + brakingDrive * 18
  const brakeInverterGain =
    brakingDrive > 0.001
      ? brakingDrive * regenZeroFade * (0.026 + speedNorm65 * 0.088) * inverterViewScale
      : 0

  const weatherWindBase =
    (motion.weather === 'rain'
      ? 0.14
      : motion.weather === 'snow'
        ? 0.085
        : motion.weather === 'mist'
          ? 0.055
          : 0.032) * (1 - tunnel * 0.75)

  // Pressurized-cabin HVAC airflow bed: cozy, subtle, always gently present inside window/cabin even at 0 km/h.
  const hvacGain = isInterior ? 0.032 + speed * 0.01 : 0

  // Tunnel enclosed cavity resonance bed (low-mid pressure body around 115 Hz).
  const tunnelCavityGain = tunnel * (0.035 + speed * 0.19) * (isInterior ? 0.85 : 1.0)

  // Welded-rail bogie cadence: deeply muffled low thump inside pressurized cabin vs crisper metallic texture outside.
  const speedForCadence = clamp(speedKmh / 130, 0, 1)
  const railInterval = 1 / (0.85 + speedForCadence * 3.75)
  const railGain = speedForCadence * (isInterior ? 0.105 : 0.165)
  const railFreqHz = isInterior ? 195 + speedForCadence * 125 : 490 + speedForCadence * 420
  const railQ = isInterior ? 1.15 : 2.15

  out.rollingGain = (0.012 + speed * 0.22) * (1 + tunnel * 0.55)
  // Sealed-cabin 45-125 Hz warm air-suspension rumble inside vs wider rolling body outside
  out.rollingCutoffHz = isInterior ? 95 + speed * 30 : 185 + speed * 75
  out.tractionGain = tractionGain
  out.brakeGain = brakingDrive * regenZeroFade * (0.024 + speed * 0.14)
  out.tractionHz = tractionHz
  out.tractionFifthHz = tractionHz * 1.498
  out.tractionOctaveHz = tractionHz * 2.0
  out.tractionFilterHz = isInterior ? 560 + speedNorm65 * 220 : 880 + speedNorm65 * 420
  out.brakeHz = brakeHz
  out.brakeInverterGain = brakeInverterGain
  out.railInterval = railInterval
  out.railGain = railGain
  out.railFreqHz = railFreqHz
  out.railQ = railQ
  out.brakePulseInterval = 1.45 - brakingDrive * 0.55
  out.brakePulseGain = brakingDrive * regenZeroFade * (0.028 + speed * 0.088)
  out.windGain = weatherWindBase + speed * 0.055
  out.hvacGain = hvacGain
  out.tunnelCavityGain = tunnelCavityGain
  out.cabinCutoffHz = exteriorCutoffHz
  out.exteriorCutoffHz = exteriorCutoffHz
  out.interiorPresenceCutoffHz = interiorPresenceCutoffHz
  out.interiorPresenceGain = interiorPresenceGain
  out.stoveHearthActive = motion.stoveLit !== false && isInterior
  return out
}

export function computeTrainSoundMix(motion: TrainAudioMotion): TrainSoundMix {
  return computeTrainSoundMixInto(motion, createEmptyMix())
}

// D-major / B-minor Nordic pentatonic scale (Hz) for sparse felt-piano notes
const NORDIC_PIANO_NOTES = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99]

// Warm Rhodes twilight chord voicings (Hz)
const WARM_RHODES_CHORDS: readonly number[][] = [
  [146.83, 220.0, 277.18, 329.63, 369.99], // Dmaj9
  [123.47, 185.0, 220.0, 277.18, 293.66], // Bm9
  [196.0, 246.94, 293.66, 369.99], // Gmaj7
  [164.81, 220.0, 277.18, 329.63] // A6/E
]

// +9 dB makeup over legacy 0.56 base gain (0.56 * 10^(9/20) ≈ 1.58) paired with master
// DynamicsCompressorNode + -1.5 dBFS headroom limiter so unmuted cruising has warm presence and zero clipping.
const MASTER_ACTIVE_GAIN = 1.58

/**
 * Pure native Web Audio scenic railway & generative cabin radio soundscape.
 * Tailored for the Contemporary Swiss / Nordic High-Speed Panoramic Express.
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
  private radioBus: GainNode | null = null
  private hearthBus: GainNode | null = null
  private hvacBus: GainNode | null = null
  private foleyBus: GainNode | null = null
  private chimeFilter: BiquadFilterNode | null = null

  private rollingLp: BiquadFilterNode | null = null
  private rollingGain: GainNode | null = null
  private tractionFilter: BiquadFilterNode | null = null
  private tractionGain: GainNode | null = null
  private brakeGain: GainNode | null = null
  private brakeInverterGain: GainNode | null = null
  private windGain: GainNode | null = null
  private hvacGain: GainNode | null = null
  private tunnelCavityGain: GainNode | null = null
  private celloGain: GainNode | null = null

  private tractionOsc: OscillatorNode | null = null
  private tractionFifthOsc: OscillatorNode | null = null
  private tractionHarm: OscillatorNode | null = null
  private brakeOsc: OscillatorNode | null = null
  private brakeFifthOsc: OscillatorNode | null = null
  private brakeHarm: OscillatorNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  private steadySources: AudioScheduledSourceNode[] = []

  private muted = true
  private railsVolume = 0.76
  private radioVolume = 0.56
  private radioChannel: RadioChannelId = 'rails-only'
  private running = false

  private nextRailPulseAt = 0
  private nextBrakePulseAt = 0
  private nextRadioNoteAt = 0
  private nextCrackleAt = 0
  private nextTunnelWhooshAt = 0
  private chordIndex = 0
  private pianoStep = 0
  private speedRatio = 0

  // Reusable zero-allocation mix buffer & edge-detection latches
  private readonly cachedMix: TrainSoundMix = createEmptyMix()
  private lastDoorState: 'open' | 'closed' | null = null
  private lastDoorProgress: number | null = null
  private lastTunnelZone: 'outside' | 'inside' | null = null

  // Lightweight diagnostic counters (zero allocations)
  private chimeTriggerCount = 0
  private lastChimeKind: 'arrival' | 'departure' | null = null
  private doorOpenTriggerCount = 0
  private doorCloseTriggerCount = 0
  private foleyTriggerCount = 0
  private lastFoleyKind: CabinFoleyKind | null = null
  private tunnelWhooshCount = 0

  public get isRunning(): boolean {
    return this.running
  }

  public get isMuted(): boolean {
    return this.muted
  }

  public getRadioChannel(): RadioChannelId {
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
      masterTargetGain: this.muted ? 0 : MASTER_ACTIVE_GAIN,
      exteriorFilterHz: Math.round((this.exteriorFilter?.frequency.value ?? 840) * 10) / 10,
      interiorPresenceFilterHz: Math.round((this.interiorPresenceFilter?.frequency.value ?? 12000) * 10) / 10,
      interiorPresenceGain: Math.round((this.interiorPresenceGainNode?.gain.value ?? 1.0) * 1000) / 1000,
      hasHearthBus: Boolean(this.hearthBus),
      hasHvacBus: Boolean(this.hvacBus),
      hasFoleyBus: Boolean(this.foleyBus),
      tractionHz: Math.round(this.cachedMix.tractionHz * 10) / 10,
      tractionGain: Math.round(this.cachedMix.tractionGain * 10000) / 10000,
      brakeHz: Math.round(this.cachedMix.brakeHz * 10) / 10,
      brakeInverterGain: Math.round(this.cachedMix.brakeInverterGain * 10000) / 10000,
      hvacGain: Math.round(this.cachedMix.hvacGain * 10000) / 10000,
      tunnelCavityGain: Math.round(this.cachedMix.tunnelCavityGain * 10000) / 10000,
      chimeTriggerCount: this.chimeTriggerCount,
      lastChimeKind: this.lastChimeKind,
      doorOpenTriggerCount: this.doorOpenTriggerCount,
      doorCloseTriggerCount: this.doorCloseTriggerCount,
      foleyTriggerCount: this.foleyTriggerCount,
      lastFoleyKind: this.lastFoleyKind,
      tunnelWhooshCount: this.tunnelWhooshCount,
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
    if (this.running || typeof window === 'undefined' || typeof AudioContext === 'undefined') return
    try {
      const probe = new AudioContext({ latencyHint: 'playback' })
      void probe.close().catch(() => {})
    } catch {
      // Ignore if AudioContext cannot be constructed before gesture
    }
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
    if (this.ctx.state === 'suspended') {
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
    return true
  }

  public setMuted(muted: boolean): void {
    this.muted = muted
    if (this.running) {
      this.applyBusGains(0.22)
    }
  }

  public setRailsVolume(vol: number): void {
    this.railsVolume = clamp(vol)
    if (this.running) this.applyBusGains(0.16)
  }

  public setRadioVolume(vol: number): void {
    this.radioVolume = clamp(vol)
    if (this.running) this.applyBusGains(0.16)
  }

  public setRadioChannel(channel: RadioChannelId): void {
    this.radioChannel = channel
    if (this.ctx && this.running) {
      const now = this.ctx.currentTime
      this.nextRadioNoteAt = now + 0.35
      this.nextCrackleAt = now + 0.25
      this.celloGain?.gain.setTargetAtTime(channel === 'fireside-cello' ? 0.16 : 0.0, now, 0.55)
    }
  }

  private applyBusGains(timeConstant: number): void {
    if (!this.ctx || !this.masterGain || !this.railsBus || !this.radioBus) return
    const now = this.ctx.currentTime
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : MASTER_ACTIVE_GAIN, now, timeConstant)
    this.railsBus.gain.setTargetAtTime(this.railsVolume, now, timeConstant)
    this.radioBus.gain.setTargetAtTime(this.radioVolume, now, timeConstant)
    if (this.hearthBus) {
      this.hearthBus.gain.setTargetAtTime(Math.max(0.25, this.railsVolume * 0.72), now, timeConstant)
    }
    if (this.hvacBus) {
      this.hvacBus.gain.setTargetAtTime(Math.max(0.35, this.railsVolume * 0.9), now, timeConstant)
    }
    if (this.foleyBus) {
      this.foleyBus.gain.setTargetAtTime(Math.max(0.45, this.railsVolume * 0.85), now, timeConstant)
    }
  }

  private startGraph(): void {
    if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return
    if (this.running) return

    const ctx = new AudioContext({ latencyHint: 'playback' })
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

    // Exterior rails/wind/traction filter: warm muffled refuge inside (`840 Hz` / `436 Hz` tunnel) vs open air (`14.5 kHz`) outside!
    const exteriorFilter = ctx.createBiquadFilter()
    exteriorFilter.type = 'lowpass'
    exteriorFilter.frequency.value = 840
    exteriorFilter.Q.value = 0.7
    exteriorFilter.connect(master)

    // Cabin radio, HVAC & tactile foley presence filter: crisp inside (`12 kHz`, 0 dB) vs softly muffled outside (`650 Hz`, -10 dB)!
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

    const radioBus = ctx.createGain()
    radioBus.gain.value = this.radioVolume
    radioBus.connect(interiorPresenceFilter)

    const hearthBus = ctx.createGain()
    hearthBus.gain.value = Math.max(0.25, this.railsVolume * 0.72)
    hearthBus.connect(interiorPresenceFilter)

    const hvacBus = ctx.createGain()
    hvacBus.gain.value = Math.max(0.35, this.railsVolume * 0.9)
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
    this.radioBus = radioBus
    this.hearthBus = hearthBus
    this.hvacBus = hvacBus
    this.foleyBus = foleyBus
    this.chimeFilter = chimeFilter
    this.noiseBuffer = this.createNoiseBuffer(ctx)

    // --- Rails, Suspension, Tunnel Cavity & Weather Bus ---
    const rollingGain = ctx.createGain()
    const tractionGain = ctx.createGain()
    const brakeGain = ctx.createGain()
    const windGain = ctx.createGain()
    const tunnelCavityGain = ctx.createGain()
    rollingGain.gain.value = 0
    tractionGain.gain.value = 0
    brakeGain.gain.value = 0
    windGain.gain.value = 0
    tunnelCavityGain.gain.value = 0

    rollingGain.connect(railsBus)
    tractionGain.connect(railsBus)
    brakeGain.connect(railsBus)
    windGain.connect(railsBus)
    tunnelCavityGain.connect(railsBus)

    this.rollingGain = rollingGain
    this.tractionGain = tractionGain
    this.brakeGain = brakeGain
    this.windGain = windGain
    this.tunnelCavityGain = tunnelCavityGain

    const noise = ctx.createBufferSource()
    noise.buffer = this.noiseBuffer
    noise.loop = true

    // Sealed-cabin air-suspension rolling rumble (45-125 Hz warm damped bed inside)
    const rollingHp = ctx.createBiquadFilter()
    rollingHp.type = 'highpass'
    rollingHp.frequency.value = 42
    rollingHp.Q.value = 0.65
    const rollingLp = ctx.createBiquadFilter()
    rollingLp.type = 'lowpass'
    rollingLp.frequency.value = 115
    rollingLp.Q.value = 0.72
    this.rollingLp = rollingLp

    const brakeHp = ctx.createBiquadFilter()
    brakeHp.type = 'highpass'
    brakeHp.frequency.value = 380
    const brakeLp = ctx.createBiquadFilter()
    brakeLp.type = 'lowpass'
    brakeLp.frequency.value = 1480

    const windBp = ctx.createBiquadFilter()
    windBp.type = 'bandpass'
    windBp.frequency.value = 540
    windBp.Q.value = 0.65

    // Enclosed mountain tunnel cavity resonance (~115 Hz low-mid pressure body)
    const tunnelResBp = ctx.createBiquadFilter()
    tunnelResBp.type = 'bandpass'
    tunnelResBp.frequency.value = 115
    tunnelResBp.Q.value = 2.4

    noise.connect(rollingHp).connect(rollingLp).connect(rollingGain)
    noise.connect(brakeHp).connect(brakeLp).connect(brakeGain)
    noise.connect(windBp).connect(windGain)
    noise.connect(tunnelResBp).connect(tunnelCavityGain)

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

    // --- Swiss / Nordic EMU Electric Traction Inverter (SBB Giruno / Stadler Signature) ---
    // Warm low-pass filtered fundamental sine + gentle triangle 5th + soft sine octave
    const tractionFilter = ctx.createBiquadFilter()
    tractionFilter.type = 'lowpass'
    tractionFilter.frequency.value = 620
    tractionFilter.Q.value = 0.6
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
    fifthGain.gain.value = 0.24
    tractionFifthOsc.connect(fifthGain).connect(tractionFilter)
    tractionFifthOsc.start()

    const tractionHarm = ctx.createOscillator()
    tractionHarm.type = 'sine'
    tractionHarm.detune.value = 5
    tractionHarm.frequency.value = 156
    const harmGain = ctx.createGain()
    harmGain.gain.value = 0.22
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
    brakeInvFilter.frequency.value = 640
    brakeInvFilter.Q.value = 0.6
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
    brakeFifthGain.gain.value = 0.2
    brakeFifthOsc.connect(brakeFifthGain).connect(brakeInvFilter)
    brakeFifthOsc.start()

    const brakeHarm = ctx.createOscillator()
    brakeHarm.type = 'sine'
    brakeHarm.frequency.value = 112
    const brakeHarmGain = ctx.createGain()
    brakeHarmGain.gain.value = 0.18
    brakeHarm.connect(brakeHarmGain).connect(brakeInvFilter)
    brakeHarm.start()

    this.brakeInverterGain = brakeInvGain
    this.brakeOsc = brakeOsc
    this.brakeFifthOsc = brakeFifthOsc
    this.brakeHarm = brakeHarm
    this.steadySources.push(brakeOsc, brakeFifthOsc, brakeHarm)

    // --- Fireside Cello Drone Voice (modulated smoothly by active radio channel) ---
    const celloGain = ctx.createGain()
    celloGain.gain.value = this.radioChannel === 'fireside-cello' ? 0.16 : 0.0
    const celloFilter = ctx.createBiquadFilter()
    celloFilter.type = 'lowpass'
    celloFilter.frequency.value = 420
    celloFilter.Q.value = 1.4
    celloFilter.connect(celloGain).connect(radioBus)

    for (const [freq, det] of [
      [73.42, 0], // D2
      [110.0, 4], // A2
      [185.0, -3] // F#3
    ] as const) {
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.value = freq
      osc.detune.value = det
      const g = ctx.createGain()
      g.gain.value = freq < 100 ? 0.45 : 0.26
      osc.connect(g).connect(celloFilter)
      osc.start()
      this.steadySources.push(osc)
    }
    this.celloGain = celloGain

    this.running = true
    const now = ctx.currentTime
    this.nextRailPulseAt = now + 0.5
    this.nextBrakePulseAt = now + 0.5
    this.nextRadioNoteAt = now + 0.8
    this.nextCrackleAt = now + 0.4
    this.nextTunnelWhooshAt = now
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
    if (!this.running || !this.ctx || this.muted) return
    const now = this.ctx.currentTime
    this.speedRatio = clamp(motion.speedRatio)

    this.exteriorFilter?.frequency.setTargetAtTime(mix.exteriorCutoffHz, now, 0.22)
    this.interiorPresenceFilter?.frequency.setTargetAtTime(mix.interiorPresenceCutoffHz, now, 0.22)
    this.interiorPresenceGainNode?.gain.setTargetAtTime(mix.interiorPresenceGain, now, 0.22)
    this.rollingLp?.frequency.setTargetAtTime(mix.rollingCutoffHz, now, 0.24)
    this.rollingGain?.gain.setTargetAtTime(mix.rollingGain, now, 0.24)
    this.tractionFilter?.frequency.setTargetAtTime(mix.tractionFilterHz, now, 0.18)
    this.tractionGain?.gain.setTargetAtTime(mix.tractionGain, now, 0.14)
    this.brakeGain?.gain.setTargetAtTime(mix.brakeGain, now, 0.12)
    this.brakeInverterGain?.gain.setTargetAtTime(mix.brakeInverterGain, now, 0.12)
    this.windGain?.gain.setTargetAtTime(mix.windGain, now, 0.32)
    this.hvacGain?.gain.setTargetAtTime(mix.hvacGain, now, 0.28)
    this.tunnelCavityGain?.gain.setTargetAtTime(mix.tunnelCavityGain, now, 0.22)

    this.tractionOsc?.frequency.setTargetAtTime(mix.tractionHz, now, 0.15)
    this.tractionFifthOsc?.frequency.setTargetAtTime(mix.tractionFifthHz, now, 0.15)
    this.tractionHarm?.frequency.setTargetAtTime(mix.tractionOctaveHz, now, 0.15)
    this.brakeOsc?.frequency.setTargetAtTime(mix.brakeHz, now, 0.14)
    this.brakeFifthOsc?.frequency.setTargetAtTime(mix.brakeHz * 1.498, now, 0.14)
    this.brakeHarm?.frequency.setTargetAtTime(mix.brakeHz * 2.0, now, 0.14)

    if (doorEvent) {
      this.playDoorFoley(doorEvent)
    }

    if (tunnelTransition && this.speedRatio > 0.08 && now >= this.nextTunnelWhooshAt) {
      this.emitTunnelPressureWhoosh(now, this.lastTunnelZone === 'inside')
      this.nextTunnelWhooshAt = now + 1.8
    }

    // Generative Cabin Radio scheduler
    if (this.radioChannel === 'nordic-piano' && now >= this.nextRadioNoteAt) {
      this.emitNordicPianoNote(now)
      this.nextRadioNoteAt = now + 1.85 + Math.random() * 2.2
    } else if (this.radioChannel === 'warm-rhodes' && now >= this.nextRadioNoteAt) {
      this.emitWarmRhodesChord(now)
      this.nextRadioNoteAt = now + 5.6
    } else if (this.radioChannel === 'fireside-cello') {
      const breath = 0.13 + 0.04 * Math.sin(now * 0.45)
      this.celloGain?.gain.setTargetAtTime(breath, now, 0.4)
    }

    // Independent subtle ambient glow / hearth warmth whenever active inside the cabin
    if (mix.stoveHearthActive && now >= this.nextCrackleAt) {
      const isFireside = this.radioChannel === 'fireside-cello'
      this.emitHearthCrackle(now, isFireside ? 1.0 : 0.44)
      this.nextCrackleAt = now + (isFireside ? 0.18 + Math.random() * 0.55 : 0.52 + Math.random() * 1.25)
    }

    if (this.speedRatio < 0.05) {
      this.nextRailPulseAt = now + 0.3
      this.nextBrakePulseAt = now + 0.3
      return
    }

    if (now >= this.nextRailPulseAt) {
      this.emitRailClack(mix, now)
      this.nextRailPulseAt = now + mix.railInterval
    }

    if (mix.brakePulseGain > 0.005 && now >= this.nextBrakePulseAt) {
      this.emitAirBrakeHiss(mix.brakePulseGain, now)
      this.nextBrakePulseAt = now + mix.brakePulseInterval
    }
  }

  private emitNordicPianoNote(time: number): void {
    if (!this.ctx || !this.radioBus) return
    const idx = (this.pianoStep * 3 + Math.floor(Math.random() * 3)) % NORDIC_PIANO_NOTES.length
    this.pianoStep += 1
    const freq = NORDIC_PIANO_NOTES[idx]

    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(1450, time)
    lp.frequency.exponentialRampToValueAtTime(420, time + 2.6)

    const env = this.ctx.createGain()
    env.gain.setValueAtTime(0.0001, time)
    env.gain.linearRampToValueAtTime(0.14, time + 0.045)
    env.gain.exponentialRampToValueAtTime(0.0008, time + 3.4)

    const osc = this.ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.value = freq

    const over = this.ctx.createOscillator()
    over.type = 'sine'
    over.frequency.value = freq * 2.0
    const overG = this.ctx.createGain()
    overG.gain.value = 0.18

    osc.connect(lp)
    over.connect(overG).connect(lp)
    lp.connect(env).connect(this.radioBus)
    osc.start(time)
    over.start(time)
    osc.stop(time + 3.6)
    over.stop(time + 3.6)
  }

  private emitWarmRhodesChord(time: number): void {
    if (!this.ctx || !this.radioBus) return
    const chord = WARM_RHODES_CHORDS[this.chordIndex % WARM_RHODES_CHORDS.length]
    this.chordIndex += 1

    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 980

    const env = this.ctx.createGain()
    env.gain.setValueAtTime(0.0001, time)
    env.gain.linearRampToValueAtTime(0.085, time + 0.95)
    env.gain.exponentialRampToValueAtTime(0.0008, time + 5.8)
    lp.connect(env).connect(this.radioBus)

    for (let i = 0; i < chord.length; i++) {
      const osc = this.ctx.createOscillator()
      osc.type = i % 2 === 0 ? 'sine' : 'triangle'
      osc.frequency.value = chord[i]
      osc.detune.value = (i - 2) * 3.5
      osc.connect(lp)
      osc.start(time + i * 0.06)
      osc.stop(time + 6.0)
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
      // Motorized pleated sunshade soft low whir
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

      // Gentle pleated fabric stop whisper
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

    if (kind === 'switch') {
      // Crisp damped architectural toggle click (high transient + warm housing body)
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
      // Warm subtle ceramic/anodized tactile tap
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

  private emitTunnelPressureWhoosh(time: number, entering: boolean): void {
    if (!this.ctx || !this.railsBus || !this.noiseBuffer) return
    this.tunnelWhooshCount += 1
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const bp = this.ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(entering ? 130 : 280, time)
    bp.frequency.exponentialRampToValueAtTime(entering ? 320 : 120, time + 0.22)
    bp.frequency.exponentialRampToValueAtTime(95, time + 0.54)
    bp.Q.value = 1.25

    const g = this.ctx.createGain()
    const peak = 0.075 + this.speedRatio * 0.085
    g.gain.setValueAtTime(0.0006, time)
    g.gain.linearRampToValueAtTime(peak, time + 0.14)
    g.gain.exponentialRampToValueAtTime(0.0008, time + 0.56)
    src.connect(bp).connect(g).connect(this.railsBus)
    src.start(time, 0.15, 0.6)
  }

  private emitRailClack(mix: TrainSoundMix, time: number): void {
    if (!this.ctx || !this.railsBus || !this.noiseBuffer) return
    // Continuous welded-rail bogie cadence: gentle double-beat 'ta-dum' scaled to speedKmh
    const secondOffset = Math.max(0.075, Math.min(0.145, 0.135 - this.speedRatio * 0.05))
    for (let i = 0; i < 2; i++) {
      const offset = i === 0 ? 0 : secondOffset
      const t = time + offset
      const src = this.ctx.createBufferSource()
      src.buffer = this.noiseBuffer
      const bp = this.ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = mix.railFreqHz * (i === 0 ? 1.0 : 0.92)
      bp.Q.value = mix.railQ
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.001, t)
      g.gain.exponentialRampToValueAtTime(
        Math.max(0.002, mix.railGain * (i === 0 ? 1.0 : 0.72)),
        t + 0.008
      )
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.072)
      src.connect(bp).connect(g).connect(this.railsBus)
      src.start(t, (i * 0.37) % 1.2, 0.082)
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
    this.radioBus = null
    this.hearthBus = null
    this.hvacBus = null
    this.foleyBus = null
    this.chimeFilter = null
    this.rollingLp = null
    this.rollingGain = null
    this.tractionFilter = null
    this.tractionGain = null
    this.brakeGain = null
    this.brakeInverterGain = null
    this.windGain = null
    this.hvacGain = null
    this.tunnelCavityGain = null
    this.tractionOsc = null
    this.tractionFifthOsc = null
    this.tractionHarm = null
    this.brakeOsc = null
    this.brakeFifthOsc = null
    this.brakeHarm = null
    this.celloGain = null
    this.noiseBuffer = null
    this.lastDoorState = null
    this.lastDoorProgress = null
    this.lastTunnelZone = null
    void ctx.close()
  }
}
