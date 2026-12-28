import type { TrainModelId } from '../rolling-stock/TrainModelSpec'
import type { DoorFoleyKind, TrainAudioMotion } from './Soundscape'

type Call = 'arrival' | 'departure'

const northAmerican = (country?: string) => country === 'USA' || country === 'Canada'

export interface DoorSignalSpec {
  /** Pulse frequencies (Hz) played on door close (`'close'`) */
  closeHz: readonly number[]
  /** Optional pulse frequencies (Hz) played on door open (`'open'`) */
  openHz?: readonly number[]
  /** Duration of each pulse (s) */
  pulseSec: number
  /** Start-to-start spacing between pulses (s) */
  stepSec: number
  /** Linear peak gain on the outside/vestibule bus */
  level: number
  /** Oscillator waveform ('sine' for chime/beep, 'triangle' for TGV electro-buzzer) */
  wave?: OscillatorType
}

// Each train owns its physical horn pipes, onboard PA chime melody and vestibule
// door-warning cue regardless of the corridor country being previewed; only
// operational grade-crossing bell rules depend on the corridor country.
// References: see docs/TRACTION_AUDIO.md.
export interface TrainSignalVoice {
  /** Horn pipe fundamental frequencies (Hz) */
  pipes: readonly number[]
  /** True when all pipes sound simultaneously as a multi-chime chord; false for sequential calls */
  chord: boolean
  attack: number
  hold: number
  octave: number
  /** Brass/reed low-pass formant multiplier relative to pipe fundamental */
  reedFormant: number
  arrivalPaHz: readonly number[]
  departurePaHz: readonly number[]
  gap: number
  decay: number
  door: DoorSignalSpec
}

export const VOICES: Record<TrainModelId, TrainSignalVoice> = {
  // SBB Giruno (Stadler SMILE EC250): Zöllner Makrofon EN 15153-2 370/660 Hz two-tone,
  // SBB 3-tone triad (C#5-E5-G#5), Stadler TSI-PRM dual-tone plug-door warning.
  'sbb-giruno-rabe501': {
    pipes: [370, 660],
    chord: false,
    attack: 0.065,
    hold: 0.22,
    octave: 0.26,
    reedFormant: 3.4,
    arrivalPaHz: [554.37, 659.25, 830.61],
    departurePaHz: [830.61, 659.25, 554.37],
    gap: 0.26,
    decay: 1.05,
    door: { closeHz: [1760, 1480], openHz: [1760], pulseSec: 0.09, stepSec: 0.14, level: 0.011 }
  },

  // Amtrak NextGen Acela (Alstom Avelia Liberty): recorded low-high-low 370/660/370 Hz call,
  // modern bright 2-tone PA cue (F#5-B5), ADA 3-pulse closing alert.
  'amtrak-avelia-liberty': {
    pipes: [370, 660, 370],
    chord: false,
    attack: 0.04,
    hold: 0.16,
    octave: 0.20,
    reedFormant: 3.6,
    arrivalPaHz: [739.99, 987.77],
    departurePaHz: [987.77, 739.99],
    gap: 0.21,
    decay: 0.88,
    door: { closeHz: [1568, 1568, 1568], pulseSec: 0.085, stepSec: 0.145, level: 0.010 }
  },

  // Amtrak Acela Express (2000 Gen-1): Nathan AirChime K5LA 5-chime chord (D#4-F#4-G#4-B4-D#5),
  // classic Amtrak warm 2-tone PA chime (E5-C5), 2-pulse ADA door closing tone.
  'amtrak-acela': {
    pipes: [311, 370, 415, 494, 622],
    chord: true,
    attack: 0.085,
    hold: 0.28,
    octave: 0.34,
    reedFormant: 3.8,
    arrivalPaHz: [659.25, 523.25],
    departurePaHz: [523.25, 659.25],
    gap: 0.31,
    decay: 1.18,
    door: { closeHz: [1318.5, 1318.5], pulseSec: 0.12, stepSec: 0.19, level: 0.0105 }
  },

  // SNCF TGV inOUI (TGV M / Alstom Avelia Horizon): modern EN 15153-2 G4/E5 two-tone horn,
  // iconic SNCF 4-note C5-G5-Ab5-Eb5 onboard motif, Avelia 2-pulse door warning.
  'sncf-tgv-m': {
    pipes: [392, 659],
    chord: false,
    attack: 0.045,
    hold: 0.18,
    octave: 0.22,
    reedFormant: 3.4,
    arrivalPaHz: [523.25, 783.99, 830.61, 622.25],
    departurePaHz: [523.25, 622.25, 783.99, 622.25],
    gap: 0.22,
    decay: 0.94,
    door: { closeHz: [1568, 1568], pulseSec: 0.095, stepSec: 0.16, level: 0.010 }
  },

  // TGV Lyria Euroduplex (TGV 2N2): classic French Deux-tons F#4/E5 pneumatic horn,
  // Franco-Swiss 3-tone PA triad (D5-F#5-A5), classic Alstom TGV rapid door buzzer trill.
  'tgv-lyria': {
    pipes: [370, 659],
    chord: false,
    attack: 0.075,
    hold: 0.24,
    octave: 0.30,
    reedFormant: 3.5,
    arrivalPaHz: [587.33, 739.99, 880.0],
    departurePaHz: [880.0, 739.99, 587.33],
    gap: 0.28,
    decay: 1.12,
    door: { closeHz: [920, 1160, 920, 1160, 920], pulseSec: 0.052, stepSec: 0.068, level: 0.0095, wave: 'triangle' }
  },

  // China Railway CR220J Fuxing (power-concentrated locomotive + 25T-derived coaches):
  // deep Chinese locomotive dual-pipe air whistle (D4+F#4), CR 3-tone C5-E5-G5 PA chime,
  // characteristic rapid 4-beep CR plug-door closing warning.
  'cr220j-fuxing': {
    pipes: [294, 370],
    chord: true,
    attack: 0.095,
    hold: 0.30,
    octave: 0.36,
    reedFormant: 3.1,
    arrivalPaHz: [523.25, 659.25, 783.99],
    departurePaHz: [783.99, 659.25, 523.25],
    gap: 0.28,
    decay: 1.16,
    door: { closeHz: [1980, 1980, 1980, 1980], pulseSec: 0.068, stepSec: 0.115, level: 0.0105 }
  },

  // China Railway CRH2E longitudinal sleeper (E2-1000 / CRH2 platform):
  // high-speed EMU dual-tone pneumatic whistle (A4+C#5), soft pentatonic night-sleeper
  // PA chime (D5-E5-A5), gentle 3-pulse sleeper vestibule door warning.
  'crh2e-longitudinal': {
    pipes: [440, 554],
    chord: true,
    attack: 0.055,
    hold: 0.21,
    octave: 0.24,
    reedFormant: 3.2,
    arrivalPaHz: [587.33, 659.25, 880.0],
    departurePaHz: [880.0, 659.25, 587.33],
    gap: 0.26,
    decay: 1.06,
    door: { closeHz: [1660, 1660, 1660], pulseSec: 0.072, stepSec: 0.13, level: 0.0088 }
  },

  // JR 285 Series Sunrise Express (サンライズ出雲・瀬戸):
  // polite JR West auxiliary music-horn motif (C5-E5-G5) at platforms, iconic 4-note
  // Japanese night-sleeper onboard chime (A4-D5-E5-A5), classic JR two-tone door chime (C6-G#5).
  'jr285-sunrise': {
    pipes: [523.25, 659.25, 783.99],
    chord: false,
    attack: 0.038,
    hold: 0.14,
    octave: 0.18,
    reedFormant: 3.0,
    arrivalPaHz: [440.0, 587.33, 659.25, 880.0],
    departurePaHz: [659.25, 587.33, 493.88, 440.0],
    gap: 0.23,
    decay: 0.96,
    door: { closeHz: [1046.5, 830.61], openHz: [1046.5, 830.61], pulseSec: 0.13, stepSec: 0.17, level: 0.0105 }
  }
}

// Graham-White 373 demo, first eight strikes, cross-checked against
// Amtrak 2159 at BWI. Match the early balance of the MBTA arrival at
// North Leominster after the exterior filter. See docs/TRACTION_AUDIO.md.
// [Hz, relative level, seconds to lose 20 dB]. Shorten the recorded room
// tails. Add quiet hum, tierce and quint from Taylor bronze ratios.
const BELL_SEC = 0.689
const BELL = [
  [389, 0.09, 0.68], [778, 0.33, 0.62], [920, 0.08, 0.29], [1171, 0.07, 0.19],
  [1274, 0.16, 0.14], [1388, 0.18, 0.13], [1547, 0.445, 0.51], [1727, 1, 0.46],
  [2391, 0.07, 0.16], [2802, 0.16, 0.21], [2844, 0.487, 0.28],
  [4050, 0.1, 0.12], [4118, 0.322, 0.18], [5485, 0.08, 0.08]
]

function clapperNoise(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.016), ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  let seed = 373
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const t = i / ctx.sampleRate
    samples[i] = (seed / 2147483648 - 1) * Math.min(t / 0.0005, 1) * Math.exp(-t / 0.0025)
  }
  return buffer
}

/** One ring per strike and one horn call per stop movement, even across speed jitter. */
export class StationSignals {
  horns = 0
  bells = 0
  chimes = 0
  doorWarnings = 0
  lastChime: Call | null = null
  private train: TrainModelId = 'sbb-giruno-rabe501'
  private lastHorn: Call | null = null
  private hornAt = -Infinity
  private chimeAt = -Infinity
  private nextBell = -Infinity
  private bellLevel = 0
  private bellAllowed = false
  private lastMotionAt = -Infinity
  readonly bellBus: GainNode
  private readonly clapper: AudioBuffer

  constructor(private ctx: BaseAudioContext, private outside: AudioNode, private cabin: AudioNode) {
    this.clapper = clapperNoise(ctx)
    this.bellBus = ctx.createGain()
    this.bellBus.gain.value = 0
    this.bellBus.connect(outside)
  }

  update(m: TrainAudioMotion, now: number): void {
    this.lastMotionAt = now
    this.train = m.train ?? 'sbb-giruno-rabe501'
    const speed = m.speedKmh ?? m.speedRatio * 200
    const toStop = m.distanceToNextStationM ?? Infinity
    const approach = (m.stationPhase === 'approaching' || m.stationPhase === 'braking') && toStop <= 140
    const depart = m.stationPhase === 'departing' && (m.stationDistanceM ?? Infinity) <= 140
    const moving = speed > 0.2
    const atPlatform = moving && speed <= 30 && (approach || depart)
    const equipped = this.train === 'amtrak-acela' || this.train === 'amtrak-avelia-liberty'
    const allowed = equipped && northAmerican(m.country)
    const ring = allowed && (atPlatform || (moving && m.levelCrossing === true))
    // Distant power car, with another 7 dB behind closed glass. Track the
    // view even mid-strike. Cut queued strikes and release tails on a swap.
    const level = ring ? (m.cameraMode === 'window' ? 0.048 : 0.108) : 0
    if (!allowed && this.bellAllowed) {
      this.bellBus.gain.setValueAtTime(0, now)
    } else if (level !== this.bellLevel) {
      this.bellBus.gain.setTargetAtTime(level, now, level ? 0.005 : 0.075)
    }
    const onset = level && !this.bellLevel
    this.bellAllowed = allowed
    this.bellLevel = level
    if (onset) this.scheduleBell(now)

    if (m.stationPhase === 'cruising' && toStop > 420) this.lastHorn = null
    const kind = approach ? 'arrival' : 'departure'
    if (atPlatform && kind !== this.lastHorn && now - this.hornAt > 4) {
      this.hornAt = now
      this.lastHorn = kind
      this.horns++
      const voice = VOICES[this.train]
      const { pipes, chord } = voice
      const hold = voice.hold * (chord ? 1.85 : 1) * (approach ? 1.12 : 0.88)
      const gap = chord ? 0.004 : hold + voice.attack + 0.045
      const baseLevel = pipes.length >= 5 ? 0.0068 : chord ? 0.011 : 0.015
      for (let i = 0; i < pipes.length; i++) {
        const t = now + gap * i
        const hz = pipes[approach && !chord ? pipes.length - 1 - i : i]
        this.hornPipe(t, hz, baseLevel, voice.attack, hold, 0.28, voice.octave, voice.reedFormant)
      }
    }
    // Constant braking gives time to rest ~2d/v. The arrival event covers
    // jumps over this window. Departures use StationMotion's 2.6 s lead.
    if (approach && moving && toStop <= speed / 3.6 * 1.8) this.chime('arrival')
  }

  scheduleBell(now: number): void {
    // One 350 ms scheduler tick ahead. Never catch up missed strikes on resume.
    if (!this.bellLevel || now - this.lastMotionAt > 1.2 || this.nextBell > now + 0.4) return
    const t = Math.max(now + 0.01, this.nextBell)
    this.nextBell = t + BELL_SEC
    this.bells++
    const pan = this.ctx.createStereoPanner()
    pan.pan.value = 0.06 * Math.sin(this.bells * 2.1)
    pan.connect(this.bellBus)
    const cents = 1.8 * Math.sin(this.bells * 3.7)
    for (const [hz, weight, fall] of BELL) {
      const osc = this.ctx.createOscillator()
      osc.frequency.value = hz
      osc.detune.value = cents
      const env = this.ctx.createGain()
      const peak = weight * 0.003
      const attack = t + (hz >= 4000 ? 0.004 : 0.002)
      const end = attack + 3 * fall
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(peak, attack)
      env.gain.exponentialRampToValueAtTime(peak * 0.001, end)
      osc.connect(env).connect(pan)
      osc.start(t)
      osc.stop(end)
    }
    const hit = this.ctx.createBufferSource()
    hit.buffer = this.clapper
    const band = this.ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 3600
    band.Q.value = 0.75
    const gain = this.ctx.createGain()
    gain.gain.value = 0.012
    hit.connect(band).connect(gain).connect(pan)
    hit.start(t)
  }

  chime(kind: Call, _country?: string): void {
    const now = this.ctx.currentTime
    if (this.lastChime === kind && now - this.chimeAt < 12) return
    this.lastChime = kind
    this.chimeAt = now
    this.chimes++
    const voice = VOICES[this.train]
    const notes = kind === 'arrival' ? voice.arrivalPaHz : voice.departurePaHz
    for (let i = 0; i < notes.length; i++) {
      const hz = notes[i]
      const t = now + i * voice.gap
      this.tone(this.cabin, t, hz, 0.023, 0.024, 0, voice.decay, 'sine')
      this.tone(this.cabin, t, hz * 2, 0.0042, 0.014, 0, 0.32, 'triangle')
    }
  }

  doorWarning(kind: DoorFoleyKind, now = this.ctx.currentTime): void {
    const spec = VOICES[this.train].door
    const notes = kind === 'close' ? spec.closeHz : spec.openHz
    if (!notes || notes.length === 0) return
    this.doorWarnings++
    const wave = spec.wave ?? 'sine'
    for (let i = 0; i < notes.length; i++) {
      const t = now + i * spec.stepSec
      this.tone(this.outside, t, notes[i], spec.level, 0.008, Math.max(0, spec.pulseSec - 0.028), 0.045, wave)
    }
  }

  private hornPipe(
    t: number,
    hz: number,
    level: number,
    attack: number,
    hold: number,
    decay: number,
    octave: number,
    reedFormant: number
  ): void {
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = Math.min(3400, hz * reedFormant)
    filter.Q.value = 0.85
    filter.connect(this.outside)

    // Warm diaphragm body + band-limited reed overtones instead of a bare test-tone sine
    this.tone(filter, t, hz, level * 0.82, attack, hold, decay, 'triangle')
    this.tone(filter, t, hz, level * 0.34, attack * 1.08, hold, decay * 0.85, 'sawtooth')
    this.tone(filter, t, hz * 2, level * octave, attack * 0.65, hold, decay * 0.62, 'triangle')
  }

  private tone(
    bus: AudioNode,
    t: number,
    hz: number,
    level: number,
    attack: number,
    hold: number,
    decay: number,
    type: OscillatorType = 'sine'
  ): void {
    const osc = this.ctx.createOscillator()
    const env = this.ctx.createGain()
    const end = t + attack + hold
    osc.type = type
    osc.frequency.value = hz
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(level, t + attack)
    if (hold) env.gain.linearRampToValueAtTime(level * 0.88, end)
    env.gain.exponentialRampToValueAtTime(0.00001, end + decay)
    osc.connect(env).connect(bus)
    osc.start(t)
    osc.stop(end + decay)
  }
}
