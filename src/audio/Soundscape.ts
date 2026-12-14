import type { CameraMode, WeatherPreset } from '../store/trainStore'

export type RadioChannelId = 'rails-only' | 'nordic-piano' | 'warm-rhodes' | 'fireside-cello'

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

export interface TrainAudioMotion {
  speedRatio: number
  /** Physical acceleration in m/s^2 (positive = pulling, negative = braking) */
  acceleration: number
  weather: WeatherPreset
  cameraMode: CameraMode
  /** Smooth [0..1] tunnel enclosure factor for resonant tunnel acoustics */
  tunnelFactor?: number
  stoveLit?: boolean
}

export interface TrainSoundMix {
  rollingGain: number
  tractionGain: number
  brakeGain: number
  tractionHz: number
  brakeHz: number
  brakeInverterGain: number
  railInterval: number
  railGain: number
  brakePulseInterval: number
  brakePulseGain: number
  windGain: number
  /** Low-pass cutoff for exterior rails/wind/traction (`840 Hz` interior, `436 Hz` tunnel, `14.5 kHz` exterior) */
  cabinCutoffHz: number
  exteriorCutoffHz: number
  /** Low-pass cutoff for cabin radio & stove hearth (`12 kHz` crisp interior, `650 Hz` muffled exterior) */
  interiorPresenceCutoffHz: number
  /** Linear gain for cabin radio & hearth (`1.0` interior, `0.316` = `-10 dB` exterior) */
  interiorPresenceGain: number
  /** True when the parlor stove is lit and listener is inside the cabin */
  stoveHearthActive: boolean
}

function clamp(v: number, lo = 0, hi = 1): number {
  return Math.min(Math.max(v, lo), hi)
}

export function computeTrainSoundMix(motion: TrainAudioMotion): TrainSoundMix {
  const speed = clamp(motion.speedRatio)
  const accel = clamp(motion.acceleration / 1.4, -1, 1)
  const pulling = Math.max(0, accel)
  const braking = Math.max(0, -accel)

  const tunnel = clamp(motion.tunnelFactor ?? 0)
  const isInterior = motion.cameraMode === 'window' || motion.cameraMode === 'cabin'
  const baseCutoff = isInterior ? 840 : 14500
  const exteriorCutoffHz = baseCutoff * (1 - tunnel * 0.48)
  const interiorPresenceCutoffHz = isInterior ? 12000 : 650
  const interiorPresenceGain = isInterior ? 1.0 : 0.3162 // -10 dB muffled exterior bleed

  const weatherWindBase =
    (motion.weather === 'rain'
      ? 0.14
      : motion.weather === 'snow'
        ? 0.085
        : motion.weather === 'mist'
          ? 0.055
          : 0.032) * (1 - tunnel * 0.75)

  return {
    rollingGain: (0.012 + speed * 0.22) * (1 + tunnel * 0.55),
    tractionGain: pulling * (0.04 + speed * 0.18),
    brakeGain: braking * (0.028 + speed * 0.16),
    tractionHz: 46 + speed * 174 + pulling * 20,
    brakeHz: 56 + speed * 148 + braking * 18,
    brakeInverterGain: braking * (0.025 + speed * 0.075),
    railInterval: 1 / (1.0 + speed * 3.85),
    railGain: speed * 0.15,
    brakePulseInterval: 1.45 - braking * 0.55,
    brakePulseGain: braking * (0.032 + speed * 0.095),
    windGain: weatherWindBase + speed * 0.055,
    cabinCutoffHz: exteriorCutoffHz,
    exteriorCutoffHz,
    interiorPresenceCutoffHz,
    interiorPresenceGain,
    stoveHearthActive: motion.stoveLit !== false && isInterior
  }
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

// +9 dB makeup over legacy 0.56 base gain (0.56 * 10^(9/20) ≈ 1.58) paired with master DynamicsCompressorNode
// so unmuted cruising sits around -28..-22 dBFS with clean headroom and zero digital clipping.
const MASTER_ACTIVE_GAIN = 1.58

/**
 * Pure native Web Audio scenic railway & generative cabin radio soundscape.
 * Zero external audio files. Strictly muted on boot until explicitly enabled by user click.
 */
export class Soundscape {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private compressor: DynamicsCompressorNode | null = null
  private exteriorFilter: BiquadFilterNode | null = null
  private interiorPresenceFilter: BiquadFilterNode | null = null
  private interiorPresenceGainNode: GainNode | null = null
  private railsBus: GainNode | null = null
  private radioBus: GainNode | null = null
  private hearthBus: GainNode | null = null

  private rollingGain: GainNode | null = null
  private tractionGain: GainNode | null = null
  private brakeGain: GainNode | null = null
  private brakeInverterGain: GainNode | null = null
  private windGain: GainNode | null = null
  private celloGain: GainNode | null = null

  private tractionOsc: OscillatorNode | null = null
  private tractionHarm: OscillatorNode | null = null
  private brakeOsc: OscillatorNode | null = null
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
  private chordIndex = 0
  private pianoStep = 0
  private speedRatio = 0

  public get isRunning(): boolean {
    return this.running
  }

  public get isMuted(): boolean {
    return this.muted
  }

  public getRadioChannel(): RadioChannelId {
    return this.radioChannel
  }

  public getTopologyDiagnostics(): {
    running: boolean
    muted: boolean
    hasCompressor: boolean
    masterTargetGain: number
    exteriorFilterHz: number
    interiorPresenceFilterHz: number
    interiorPresenceGain: number
    hasHearthBus: boolean
  } {
    return {
      running: this.running,
      muted: this.muted,
      hasCompressor: Boolean(this.compressor),
      masterTargetGain: this.muted ? 0 : MASTER_ACTIVE_GAIN,
      exteriorFilterHz: this.exteriorFilter?.frequency.value ?? 840,
      interiorPresenceFilterHz: this.interiorPresenceFilter?.frequency.value ?? 12000,
      interiorPresenceGain: this.interiorPresenceGainNode?.gain.value ?? 1.0,
      hasHearthBus: Boolean(this.hearthBus)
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
    this.applyBusGains(0.38)
    return true
  }

  public setMuted(muted: boolean): void {
    this.muted = muted
    if (this.running) {
      this.applyBusGains(0.24)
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
  }

  private startGraph(): void {
    if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return
    if (this.running) return

    const ctx = new AudioContext({ latencyHint: 'playback' })
    const master = ctx.createGain()
    master.gain.value = 0

    // Soft mastering DynamicsCompressorNode prevents peaks clipping after +9 dB makeup gain
    let compressor: DynamicsCompressorNode | null = null
    if (typeof ctx.createDynamicsCompressor === 'function') {
      compressor = ctx.createDynamicsCompressor()
      compressor.threshold.value = -18
      compressor.knee.value = 18
      compressor.ratio.value = 4
      compressor.attack.value = 0.008
      compressor.release.value = 0.22
      master.connect(compressor)
      compressor.connect(ctx.destination)
    } else {
      master.connect(ctx.destination)
    }

    // Exterior rails/wind/traction filter: warm muffled refuge inside (`840 Hz` / `436 Hz` tunnel) vs open air (`14.5 kHz`) outside!
    const exteriorFilter = ctx.createBiquadFilter()
    exteriorFilter.type = 'lowpass'
    exteriorFilter.frequency.value = 840
    exteriorFilter.Q.value = 0.7
    exteriorFilter.connect(master)

    // Cabin radio & parlor stove presence filter: crisp inside (`12 kHz`, 0 dB) vs softly muffled outside (`650 Hz`, -10 dB)!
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

    this.ctx = ctx
    this.masterGain = master
    this.compressor = compressor
    this.exteriorFilter = exteriorFilter
    this.interiorPresenceFilter = interiorPresenceFilter
    this.interiorPresenceGainNode = interiorPresenceGainNode
    this.railsBus = railsBus
    this.radioBus = radioBus
    this.hearthBus = hearthBus
    this.noiseBuffer = this.createNoiseBuffer(ctx)

    // --- Rails & Weather Bus ---
    const rollingGain = ctx.createGain()
    const tractionGain = ctx.createGain()
    const brakeGain = ctx.createGain()
    const windGain = ctx.createGain()
    rollingGain.gain.value = 0
    tractionGain.gain.value = 0
    brakeGain.gain.value = 0
    windGain.gain.value = 0

    rollingGain.connect(railsBus)
    tractionGain.connect(railsBus)
    brakeGain.connect(railsBus)
    windGain.connect(railsBus)

    this.rollingGain = rollingGain
    this.tractionGain = tractionGain
    this.brakeGain = brakeGain
    this.windGain = windGain

    const noise = ctx.createBufferSource()
    noise.buffer = this.noiseBuffer
    noise.loop = true

    const rollingLp = ctx.createBiquadFilter()
    rollingLp.type = 'lowpass'
    rollingLp.frequency.value = 230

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

    noise.connect(rollingLp).connect(rollingGain)
    noise.connect(brakeHp).connect(brakeLp).connect(brakeGain)
    noise.connect(windBp).connect(windGain)
    noise.start()
    this.steadySources.push(noise)

    const tractionOsc = ctx.createOscillator()
    tractionOsc.type = 'sine'
    tractionOsc.frequency.value = 46
    tractionOsc.connect(tractionGain)
    tractionOsc.start()

    const tractionHarm = ctx.createOscillator()
    tractionHarm.type = 'triangle'
    tractionHarm.detune.value = 6
    tractionHarm.frequency.value = 92
    const harmGain = ctx.createGain()
    harmGain.gain.value = 0.32
    tractionHarm.connect(harmGain).connect(tractionGain)
    tractionHarm.start()
    this.tractionOsc = tractionOsc
    this.tractionHarm = tractionHarm
    this.steadySources.push(tractionOsc, tractionHarm)

    // Connect regenerative brake inverter directly to railsBus (avoiding squared gain attenuation through brakeGain!)
    const brakeInvGain = ctx.createGain()
    brakeInvGain.gain.value = 0
    brakeInvGain.connect(railsBus)
    const brakeOsc = ctx.createOscillator()
    brakeOsc.type = 'triangle'
    brakeOsc.frequency.value = 56
    brakeOsc.connect(brakeInvGain)
    brakeOsc.start()

    const brakeHarm = ctx.createOscillator()
    brakeHarm.type = 'sine'
    brakeHarm.frequency.value = 112
    const brakeHarmGain = ctx.createGain()
    brakeHarmGain.gain.value = 0.2
    brakeHarm.connect(brakeHarmGain).connect(brakeInvGain)
    brakeHarm.start()
    this.brakeInverterGain = brakeInvGain
    this.brakeOsc = brakeOsc
    this.brakeHarm = brakeHarm
    this.steadySources.push(brakeOsc, brakeHarm)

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
  }

  public update(motion: TrainAudioMotion): void {
    if (!this.running || !this.ctx || this.muted) return
    const mix = computeTrainSoundMix(motion)
    const now = this.ctx.currentTime
    this.speedRatio = clamp(motion.speedRatio)

    this.exteriorFilter?.frequency.setTargetAtTime(mix.exteriorCutoffHz, now, 0.24)
    this.interiorPresenceFilter?.frequency.setTargetAtTime(mix.interiorPresenceCutoffHz, now, 0.24)
    this.interiorPresenceGainNode?.gain.setTargetAtTime(mix.interiorPresenceGain, now, 0.24)
    this.rollingGain?.gain.setTargetAtTime(mix.rollingGain, now, 0.26)
    this.tractionGain?.gain.setTargetAtTime(mix.tractionGain, now, 0.16)
    this.brakeGain?.gain.setTargetAtTime(mix.brakeGain, now, 0.12)
    this.brakeInverterGain?.gain.setTargetAtTime(mix.brakeInverterGain, now, 0.12)
    this.windGain?.gain.setTargetAtTime(mix.windGain, now, 0.35)

    this.tractionOsc?.frequency.setTargetAtTime(mix.tractionHz, now, 0.18)
    this.tractionHarm?.frequency.setTargetAtTime(mix.tractionHz * 2.02, now, 0.18)
    this.brakeOsc?.frequency.setTargetAtTime(mix.brakeHz, now, 0.16)
    this.brakeHarm?.frequency.setTargetAtTime(mix.brakeHz * 2.01, now, 0.16)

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

    // Independent subtle stove hearth crackle whenever the parlor stove is lit inside the cabin
    // (slightly livelier when Fireside Cello is active, gentle ambient embers on all channels!)
    if (mix.stoveHearthActive && now >= this.nextCrackleAt) {
      const isFireside = this.radioChannel === 'fireside-cello'
      this.emitHearthCrackle(now, isFireside ? 1.0 : 0.48)
      this.nextCrackleAt = now + (isFireside ? 0.18 + Math.random() * 0.55 : 0.45 + Math.random() * 1.15)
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
    src.start(time, Math.random() * 2.0, 0.04)
  }

  public playStationChime(kind: 'arrival' | 'departure' = 'arrival'): void {
    if (!this.running || !this.ctx || !this.masterGain || this.muted) return
    const notes = kind === 'arrival' ? [659.25, 880.0] : [880.0, 659.25]
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      const t = this.ctx.currentTime + idx * 0.34
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.linearRampToValueAtTime(0.15, t + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 1.05)
      osc.connect(gain).connect(this.masterGain)
      osc.start(t)
      osc.stop(t + 1.15)
    })
  }

  public playAirBrakeRelease(strength = 0.08): void {
    if (!this.running || !this.ctx || this.muted) return
    this.emitAirBrakeHiss(strength, this.ctx.currentTime)
  }

  private emitRailClack(mix: TrainSoundMix, time: number): void {
    if (!this.ctx || !this.railsBus || !this.noiseBuffer) return
    for (const offset of [0, 0.11]) {
      const t = time + offset
      const src = this.ctx.createBufferSource()
      src.buffer = this.noiseBuffer
      const bp = this.ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 390 + this.speedRatio * 260
      bp.Q.value = 1.6
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.001, t)
      g.gain.exponentialRampToValueAtTime(
        Math.max(0.002, mix.railGain * (offset === 0 ? 1 : 0.72)),
        t + 0.008
      )
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.075)
      src.connect(bp).connect(g).connect(this.railsBus)
      src.start(t)
      src.stop(t + 0.085)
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
    src.start(time)
    src.stop(time + 0.4)
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.round(ctx.sampleRate * 2)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let brown = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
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
    this.exteriorFilter = null
    this.interiorPresenceFilter = null
    this.interiorPresenceGainNode = null
    this.railsBus = null
    this.radioBus = null
    this.hearthBus = null
    this.celloGain = null
    void ctx.close()
  }
}
