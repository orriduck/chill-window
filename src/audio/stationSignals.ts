import type { TrainModelId } from '../rolling-stock/TrainModelSpec'
import type { TrainAudioMotion } from './Soundscape'

const northAmerican = (country?: string) => country === 'USA' || country === 'Canada'

export interface DoorSignalSpec {
  /** Pulse frequencies (Hz) before each departure */
  closeHz: readonly number[]
  /** Optional pulse frequencies (Hz) when the doors open */
  openHz?: readonly number[]
  /** Duration of each pulse (s) */
  pulseSec: number
  /** Start-to-start spacing between pulses (s) */
  stepSec: number
  /** Oscillator waveform ('sine' for chime/beep, 'triangle' for TGV electro-buzzer) */
  wave?: OscillatorType
}

/** Partials of a struck bar as [frequency ratio, level, seconds to lose 20 dB]. */
type Partial = readonly [ratio: number, level: number, fallSec: number]
export interface Melody {
  hz: readonly number[]
  gapSec: number
  partials: readonly Partial[]
}

// Each train owns its chime and its door warning, whatever the country.
// The chime is the approved sample, note for note. See docs/TRACTION_AUDIO.md.
export interface TrainSignalVoice {
  chime: Melody
  door: DoorSignalSpec
}

const BARS: readonly Partial[] = [[1, 1, 1], [2, 0.03, 0.5], [4, 0.35, 0.45], [9.2, 0.03, 0.1]]

export const VOICES: Record<TrainModelId, TrainSignalVoice> = {
  'sbb-giruno-rabe501': {
    chime: { hz: [554.4, 659.3, 830.6], gapSec: 0.32, partials: BARS },
    door: { closeHz: [1760, 1480], openHz: [1760], pulseSec: 0.09, stepSec: 0.14 }
  },
  'amtrak-avelia-liberty': {
    chime: { hz: [246.94, 311.13, 369.99, 493.88], gapSec: 0.325, partials: [[1, 1, 1.4], [2, 0.05, 0.6], [5.68, 0.12, 0.16]] },
    door: { closeHz: [1568, 1568, 1568], pulseSec: 0.085, stepSec: 0.145 }
  },
  'amtrak-acela': {
    chime: { hz: [343, 513.5], gapSec: 0.34, partials: [[1, 1, 0.55], [2, 0.35, 0.5], [3, 0.5, 0.45], [5, 0.06, 0.2]] },
    door: { closeHz: [1318.5, 1318.5], pulseSec: 0.12, stepSec: 0.19 }
  },
  // The chime is our own melody. The SNCF jingle is a protected work: never put its notes here.
  'sncf-tgv-m': {
    chime: { hz: [392, 523.3, 587.3, 784], gapSec: 0.22, partials: BARS },
    door: { closeHz: [1568, 1568], pulseSec: 0.095, stepSec: 0.16 }
  },
  'tgv-lyria': {
    chime: { hz: [587.3, 740, 880], gapSec: 0.3, partials: BARS },
    door: { closeHz: [920, 1160, 920, 1160, 920], pulseSec: 0.052, stepSec: 0.068, wave: 'triangle' }
  },
  'cr220j-fuxing': {
    chime: { hz: [452, 565, 677, 905], gapSec: 0.475, partials: [[1, 1, 0.9], [2, 0.12, 0.5], [3, 0.07, 0.35]] },
    door: { closeHz: [1980, 1980, 1980, 1980], pulseSec: 0.068, stepSec: 0.115 }
  },
  'crh2e-longitudinal': {
    chime: { hz: [377, 458, 534], gapSec: 0.465, partials: [[1, 1, 1.1], [2, 0.03, 0.5], [3, 0.04, 0.4]] },
    door: { closeHz: [1660, 1660, 1660], pulseSec: 0.072, stepSec: 0.13 }
  },
  'jr285-sunrise': {
    chime: { hz: [440, 587.3, 659.3, 880], gapSec: 0.42, partials: [[1, 1, 1.2], [2, 0.2, 0.6], [3, 0.12, 0.4]] },
    door: { closeHz: [1046.5, 830.61], openHz: [1046.5, 830.61], pulseSec: 0.13, stepSec: 0.17 }
  }
}

/** Peak of the bell, the chime and the door warning on their buses: over the rolling sound, also in the cabin. */
const BELL_LEVEL = { window: 0.06, exterior: 0.08 }
const CHIME_LEVEL = 0.08
const DOOR_LEVEL = 0.07
/** From the end of the door warning to the chime (s). */
const CHIME_GAP_SEC = 0.15

// Graham-White 373 demo, first eight strikes, cross-checked against
// Amtrak 2159 at BWI. This is the approved bell sample.
// See docs/TRACTION_AUDIO.md.
// [Hz, relative level, seconds to lose 20 dB]. Shorten the recorded room
// tails. Add quiet hum, tierce and quint from Taylor bronze ratios.
const BELL_SEC = 0.689
const CLAPPER_LEVEL = 1.2
const BELL = [
  [389, 0.09, 0.68], [778, 0.33, 0.62], [920, 0.08, 0.29], [1171, 0.07, 0.19],
  [1274, 0.16, 0.14], [1388, 0.18, 0.13], [1547, 0.445, 0.51], [1727, 1, 0.46],
  [2391, 0.07, 0.16], [2802, 0.16, 0.21], [2844, 0.487, 0.28],
  [4050, 0.1, 0.12], [4118, 0.322, 0.18], [5485, 0.08, 0.08]
]

function shapedNoise(ctx: BaseAudioContext, sec: number, shape: (t: number) => number): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * sec), ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  let seed = 373
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const t = i / ctx.sampleRate
    samples[i] = (seed / 2147483648 - 1) * shape(t)
  }
  return buffer
}

/** One ring per strike, even across speed jitter. */
export class StationSignals {
  bells = 0
  chimes = 0
  doorWarnings = 0
  private train: TrainModelId = 'sbb-giruno-rabe501'
  private chimeAt = -Infinity
  private nextBell = -Infinity
  private bellLevel = 0
  private bellAllowed = false
  private lastMotionAt = -Infinity
  readonly bellBus: GainNode
  private readonly clapper: AudioBuffer

  /** `clear` carries the bell and the door warning past the cabin filter: through it, only a dull rest of them is left. */
  constructor(private ctx: BaseAudioContext, private clear: AudioNode, private cabin: AudioNode) {
    this.clapper = shapedNoise(ctx, 0.016, (t) => Math.min(t / 0.0005, 1) * Math.exp(-t / 0.0025))
    this.bellBus = ctx.createGain()
    this.bellBus.gain.value = 0
    this.bellBus.connect(clear)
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
    // Track the view even mid-strike. Cut queued strikes and release tails on a swap.
    const view = m.cameraMode === 'window' ? 'window' : 'exterior'
    const level = ring ? BELL_LEVEL[view] : 0
    if (!allowed && this.bellAllowed) {
      this.bellBus.gain.setValueAtTime(0, now)
    } else if (level !== this.bellLevel) {
      this.bellBus.gain.setTargetAtTime(level, now, level ? 0.005 : 0.075)
    }
    const onset = level && !this.bellLevel
    this.bellAllowed = allowed
    this.bellLevel = level
    if (onset) this.scheduleBell(now)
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
      const peak = weight
      const attack = t + 0.0005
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
    gain.gain.value = CLAPPER_LEVEL
    hit.connect(band).connect(gain).connect(pan)
    hit.start(t)
  }

  /** The door warning, then the chime. Not tied to the door leaves: on the line to Portland they do not move. */
  departure(): void {
    const now = this.ctx.currentTime
    if (now - this.chimeAt < 12) return
    this.chimeAt = now
    this.chimes++
    const { chime, door } = VOICES[this.train]
    this.beep(door.closeHz, door, now)
    this.strike(this.cabin, chime, CHIME_LEVEL, now + door.closeHz.length * door.stepSec + CHIME_GAP_SEC)
  }

  doorsOpen(): void {
    const { door } = VOICES[this.train]
    if (door.openHz) this.beep(door.openHz, door, this.ctx.currentTime)
  }

  private beep(notes: readonly number[], { pulseSec, stepSec, wave }: DoorSignalSpec, now: number): void {
    this.doorWarnings++
    notes.forEach((hz, i) => this.tone(this.clear, now + i * stepSec, hz, DOOR_LEVEL, 0.008, pulseSec - 0.028, 0.045, wave))
  }

  private strike(bus: AudioNode, { hz, gapSec, partials }: Melody, level: number, now: number): void {
    for (let i = 0; i < hz.length; i++) {
      const t = now + i * gapSec
      for (const [ratio, share, fall] of partials) {
        const osc = this.ctx.createOscillator()
        osc.frequency.value = hz[i] * ratio
        const env = this.ctx.createGain()
        env.gain.setValueAtTime(0, t)
        env.gain.linearRampToValueAtTime(level * share, t + 0.003)
        env.gain.exponentialRampToValueAtTime(level * share * 0.001, t + 0.003 + 3 * fall)
        osc.connect(env).connect(bus)
        osc.start(t)
        osc.stop(t + 0.003 + 3 * fall)
      }
    }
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
