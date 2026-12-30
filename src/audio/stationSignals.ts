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
  /** Hold of each pipe, when the notes of a call differ in length */
  holds?: readonly number[]
  /** Silence between two notes of a call (s), default 0.045. `0` joins them */
  pipeGap?: number
  /** Ring after a note (s), default 0.28 */
  release?: number
  /** Second partial against the fundamental. Above 1 it is the stronger one, as in the recorded European horns */
  octave: number
  /** Brass/reed low-pass formant multiplier relative to pipe fundamental */
  reedFormant: number
  arrivalPaHz: readonly number[]
  departurePaHz: readonly number[]
  gap: number
  decay: number
  /** Second layer of each chime note as [frequency ratio, level against the note, decay in s] */
  partial: readonly [ratio: number, level: number, decay: number]
  door: DoorSignalSpec
}

export const VOICES: Record<TrainModelId, TrainSignalVoice> = {
  // SBB Giruno (Stadler SMILE EC250): one recorded 756 Hz call in two blasts, its second
  // partial the loudest. SBB 3-tone triad (C#5-E5-G#5), Stadler TSI-PRM dual-tone plug-door warning.
  'sbb-giruno-rabe501': {
    pipes: [756, 756],
    chord: false,
    attack: 0.065,
    hold: 0.42,
    octave: 3,
    reedFormant: 3.4,
    arrivalPaHz: [554.37, 659.25, 830.61],
    departurePaHz: [830.61, 659.25, 554.37],
    gap: 0.32,
    decay: 1.05,
    partial: [4, 0.35, 0.32],
    door: { closeHz: [1760, 1480], openHz: [1760], pulseSec: 0.09, stepSec: 0.14, level: 0.011 }
  },

  // Amtrak NextGen Acela (Alstom Avelia Liberty): recorded low-high-low 460/620/460 Hz call
  // with joined notes, four rising chime notes with a short glassy strike, ADA 3-pulse closing alert.
  'amtrak-avelia-liberty': {
    pipes: [460, 620, 460],
    chord: false,
    attack: 0.04,
    hold: 0.42,
    holds: [0.1, 0.42, 0.1],
    pipeGap: 0,
    octave: 0.9,
    reedFormant: 5.4,
    arrivalPaHz: [246.94, 311.13, 369.99, 493.88],
    departurePaHz: [246.94, 311.13, 369.99, 493.88],
    gap: 0.325,
    decay: 0.88,
    partial: [5.68, 0.12, 0.12],
    door: { closeHz: [1568, 1568, 1568], pulseSec: 0.085, stepSec: 0.145, level: 0.010 }
  },

  // Amtrak Acela Express (2000 Gen-1): Nathan AirChime K5LA 5-chime chord (D#4-F#4-G#4-B4-D#5),
  // recorded rising 2-tone PA chime, 2-pulse ADA door closing tone.
  'amtrak-acela': {
    pipes: [311, 370, 415, 494, 622],
    chord: true,
    attack: 0.085,
    hold: 0.28,
    octave: 1.1,
    reedFormant: 5.4,
    arrivalPaHz: [343, 513.5],
    departurePaHz: [343, 513.5],
    gap: 0.34,
    decay: 1.18,
    partial: [3, 0.5, 0.32],
    door: { closeHz: [1318.5, 1318.5], pulseSec: 0.12, stepSec: 0.19, level: 0.0105 }
  },

  // SNCF TGV inOUI (TGV M / Alstom Avelia Horizon): recorded 388/679 Hz two-tone horn,
  // Avelia 2-pulse door warning. The chime is our own melody in a similar character:
  // the SNCF jingle is a protected work. Never put its notes here.
  'sncf-tgv-m': {
    pipes: [388, 679],
    chord: false,
    attack: 0.045,
    hold: 0.30,
    octave: 1.7,
    reedFormant: 5.4,
    arrivalPaHz: [392, 523.3, 587.3, 784],
    departurePaHz: [784, 587.3, 523.3, 392],
    gap: 0.22,
    decay: 0.94,
    partial: [4, 0.18, 0.32],
    door: { closeHz: [1568, 1568], pulseSec: 0.095, stepSec: 0.16, level: 0.010 }
  },

  // TGV Lyria Euroduplex (TGV 2N2): recorded high-low-high 726/411/726 Hz pneumatic call,
  // Franco-Swiss 3-tone PA triad (D5-F#5-A5), classic Alstom TGV rapid door buzzer trill.
  'tgv-lyria': {
    pipes: [726, 411, 726],
    chord: false,
    attack: 0.075,
    hold: 0.5,
    holds: [0.36, 0.8, 0.5],
    octave: 1.6,
    reedFormant: 3.5,
    arrivalPaHz: [587.33, 739.99, 880.0],
    departurePaHz: [880.0, 739.99, 587.33],
    gap: 0.3,
    decay: 1.12,
    partial: [4, 0.18, 0.32],
    door: { closeHz: [920, 1160, 920, 1160, 920], pulseSec: 0.052, stepSec: 0.068, level: 0.0095, wave: 'triangle' }
  },

  // China Railway CR220J Fuxing (power-concentrated locomotive + 25T-derived coaches):
  // recorded 401/503.5 Hz two-pipe chord, four rising chime notes,
  // characteristic rapid 4-beep CR plug-door closing warning.
  'cr220j-fuxing': {
    pipes: [401, 503.5],
    chord: true,
    attack: 0.095,
    hold: 0.30,
    octave: 0.9,
    reedFormant: 6,
    arrivalPaHz: [452, 565, 677, 905],
    departurePaHz: [452, 565, 677, 905],
    gap: 0.475,
    decay: 1.16,
    partial: [2, 0.12, 0.32],
    door: { closeHz: [1980, 1980, 1980, 1980], pulseSec: 0.068, stepSec: 0.115, level: 0.0105 }
  },

  // China Railway CRH2E longitudinal sleeper (E2-1000 / CRH2 platform):
  // high-speed EMU dual-tone pneumatic whistle (A4+C#5, estimated), recorded three-note
  // chime, gentle 3-pulse sleeper vestibule door warning.
  'crh2e-longitudinal': {
    pipes: [440, 554],
    chord: true,
    attack: 0.055,
    hold: 0.21,
    octave: 1.3,
    reedFormant: 5,
    arrivalPaHz: [377, 458, 534],
    departurePaHz: [377, 458, 534],
    gap: 0.465,
    decay: 1.06,
    partial: [3, 0.04, 0.32],
    door: { closeHz: [1660, 1660, 1660], pulseSec: 0.072, stepSec: 0.13, level: 0.0088 }
  },

  // JR 285 Series Sunrise Express (サンライズ出雲・瀬戸):
  // recorded electronic music horn, four rising notes that ring into each other, iconic 4-note
  // Japanese night-sleeper onboard chime (A4-D5-E5-A5), classic JR two-tone door chime (C6-G#5).
  'jr285-sunrise': {
    pipes: [264, 334, 396, 534],
    chord: false,
    attack: 0.038,
    hold: 0.42,
    release: 1.2,
    octave: 0.18,
    reedFormant: 3.0,
    arrivalPaHz: [440.0, 587.33, 659.25, 880.0],
    departurePaHz: [659.25, 587.33, 493.88, 440.0],
    gap: 0.42,
    decay: 0.96,
    partial: [2, 0.2, 0.32],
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
      const stretch = (chord ? 1.85 : 1) * (approach ? 1.12 : 0.88)
      // A strong second partial must not make the horn louder.
      const level = (pipes.length >= 5 ? 0.0068 : chord ? 0.011 : 0.015) * 1.04 / Math.hypot(1, voice.octave)
      let t = now
      for (let i = 0; i < pipes.length; i++) {
        const k = approach && !chord ? pipes.length - 1 - i : i
        const hold = (voice.holds?.[k] ?? voice.hold) * stretch
        this.hornPipe(t, pipes[k], level, voice.attack, hold, voice.release ?? 0.28, voice.octave, voice.reedFormant)
        t += chord ? 0.004 : hold + voice.attack + (voice.pipeGap ?? 0.045)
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
    const [ratio, partial, partialDecay] = voice.partial
    for (let i = 0; i < notes.length; i++) {
      const hz = notes[i]
      const t = now + i * voice.gap
      this.tone(this.cabin, t, hz, 0.023, 0.024, 0, voice.decay, 'sine')
      this.tone(this.cabin, t, hz * ratio, 0.023 * partial, 0.014, 0, partialDecay)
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
