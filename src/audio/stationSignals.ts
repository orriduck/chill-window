import type { TrainModelId } from '../rolling-stock/TrainModelSpec'
import { PLUG_DOOR_SEC, playPlugDoor } from './plugDoor'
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
  /** Peak level, for a tone that is sharper than the others */
  level?: number
}

/** Partials of a struck bar as [frequency ratio, level, seconds to lose 20 dB]. */
type BarPartial = readonly [ratio: number, level: number, fallSec: number]
export interface Melody {
  hz: readonly number[]
  gapSec: number
  partials: readonly BarPartial[]
}

// Each train owns its chime and its door warning, whatever the country.
// The chime is the approved sample, note for note. See docs/TRACTION_AUDIO.md.
export interface TrainSignalVoice {
  chime: Melody
  door: DoorSignalSpec
}

const BARS: readonly BarPartial[] = [[1, 1, 1], [2, 0.03, 0.5], [4, 0.35, 0.45], [9.2, 0.03, 0.1]]

/** Chinese plug doors have a buzzer at 4 Hz while they close (patent CN106014074A). Its pitch is an estimate. */
const CHINA_DOOR: DoorSignalSpec = { closeHz: Array(12).fill(2800), pulseSec: 0.125, stepSec: 0.25, wave: 'square', level: 0.022 }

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
    door: CHINA_DOOR
  },
  'crh2e-longitudinal': {
    chime: { hz: [377, 458, 534], gapSec: 0.465, partials: [[1, 1, 1.1], [2, 0.03, 0.5], [3, 0.04, 0.4]] },
    door: CHINA_DOOR
  },
  'jr285-sunrise': {
    chime: { hz: [440, 587.3, 659.3, 880], gapSec: 0.42, partials: [[1, 1, 1.2], [2, 0.2, 0.6], [3, 0.12, 0.4]] },
    door: { closeHz: [1046.5, 830.61], openHz: [1046.5, 830.61], pulseSec: 0.13, stepSec: 0.17 }
  }
}

/** Peak of the bell, the chime and the door warning on their buses: over the rolling sound, also in the cabin. */
export const BELL_LEVEL = { window: 0.0665, exterior: 0.07 }
const CHIME_LEVEL = 0.1
const DOOR_LEVEL = 0.07
/** Length of the door warning, to the nearest whole pattern of the train (s). */
const DOOR_WARNING_SEC = 3
const PATTERN_GAP_SEC = 0.3
/** The bell starts this far before a stop: about where the front meets the platform (m). */
const BELL_PLATFORM_M = 200
/** The bell warns a road this long before the front is there (s), and ends this far behind the rider (m). */
const BELL_ROAD_SEC = 6
const BELL_ROAD_PAST_M = 24

/** How far ahead of the rider a road rings the bell. `frontM` is the front of the train ahead of the rider. */
export const bellReach = (frontM: number, speedMs: number): number => Math.max(BELL_ROAD_PAST_M, frontM + speedMs * BELL_ROAD_SEC)

/** True while a road at `aheadM` in the travel direction needs the bell. */
export const bellForRoad = (aheadM: number, reachM: number): boolean => aheadM > -BELL_ROAD_PAST_M && aheadM < reachM

interface Bell {
  /** Time between two strikes (s) */
  sec: number
  level: number
  clapperHz: number
  clapper: number
  partials: readonly (readonly [hz: number, level: number, fallSec: number])[]
}

// The two approved bell samples. The electronic bell follows the Graham-White 373 demo, cross-checked against
// Amtrak 2159 at BWI, with shorter room tails and quiet hum, tierce and quint from Taylor bronze ratios.
// The big bronze bell follows an Amtrak HHP-8. See docs/TRACTION_AUDIO.md.
const BELLS: Partial<Record<TrainModelId, Bell>> = {
  'amtrak-acela': {
    sec: 0.689, level: 1, clapperHz: 3600, clapper: 1.2,
    partials: [
      [389, 0.09, 0.68], [778, 0.33, 0.62], [920, 0.08, 0.29], [1171, 0.07, 0.19],
      [1274, 0.16, 0.14], [1388, 0.18, 0.13], [1547, 0.445, 0.51], [1727, 1, 0.46],
      [2391, 0.07, 0.16], [2802, 0.16, 0.21], [2844, 0.487, 0.28],
      [4050, 0.1, 0.12], [4118, 0.322, 0.18], [5485, 0.08, 0.08]
    ]
  },
  'amtrak-avelia-liberty': {
    sec: 0.79, level: 0.65, clapperHz: 3000, clapper: 1.2,
    partials: [
      [407, 0.35, 1.6], [815, 0.8, 1.3], [1498, 0.6, 1], [1711, 0.65, 1], [2842, 0.8, 0.45],
      [2857, 0.35, 0.4], [4238, 0.7, 0.3], [4480, 0.15, 0.2], [5792, 0.3, 0.2], [5832, 0.25, 0.2]
    ]
  }
}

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
  private calledAt = -Infinity
  private nextBell = -Infinity
  private bellLevel = 0
  private bellAllowed = false
  private lastMotionAt = -Infinity
  private call: GainNode | null = null
  private melody: GainNode | null = null
  readonly bellBus: GainNode
  private readonly clapper: AudioBuffer

  /** `clear` carries the bell and the door warning past the cabin filter: through it, only a dull rest of them is left. */
  constructor(private ctx: BaseAudioContext, private clear: AudioNode, private cabin: AudioNode, private noise: AudioBuffer) {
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
    const approach = (m.stationPhase === 'approaching' || m.stationPhase === 'braking') && toStop <= BELL_PLATFORM_M
    const depart = m.stationPhase === 'departing' && speed <= 30 && (m.stationDistanceM ?? Infinity) <= 140
    const moving = speed > 0.2
    const atPlatform = moving && (approach || depart)
    const allowed = this.train in BELLS && northAmerican(m.country)
    const ring = allowed && (atPlatform || (moving && m.levelCrossing === true))
    // Track the view even mid-strike. Cut queued strikes and release tails on a swap.
    const view = m.cameraMode === 'window' ? 'window' : 'exterior'
    const level = ring ? BELL_LEVEL[view] : 0
    if (!allowed && this.bellAllowed) {
      this.bellBus.gain.setValueAtTime(0, now)
    } else if (level !== this.bellLevel) {
      this.bellBus.gain.setTargetAtTime(level, now, level ? 0.005 : 0.3)
    }
    const onset = level && !this.bellLevel
    this.bellAllowed = allowed
    this.bellLevel = level
    if (onset) this.scheduleBell(now)
  }

  scheduleBell(now: number): void {
    // One 350 ms scheduler tick ahead. Never catch up missed strikes on resume.
    const bell = BELLS[this.train]
    if (!bell || !this.bellLevel || now - this.lastMotionAt > 1.2 || this.nextBell > now + 0.4) return
    const t = Math.max(now + 0.01, this.nextBell)
    this.nextBell = t + bell.sec
    this.bells++
    const pan = this.ctx.createStereoPanner()
    pan.pan.value = 0.06 * Math.sin(this.bells * 2.1)
    pan.connect(this.bellBus)
    const cents = 1.8 * Math.sin(this.bells * 3.7)
    for (const [hz, weight, fall] of bell.partials) {
      const osc = this.ctx.createOscillator()
      osc.frequency.value = hz
      osc.detune.value = cents
      const env = this.ctx.createGain()
      const peak = weight * bell.level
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
    band.frequency.value = bell.clapperHz
    band.Q.value = 0.75
    const gain = this.ctx.createGain()
    gain.gain.value = bell.clapper * bell.level
    hit.connect(band).connect(gain).connect(pan)
    hit.start(t)
  }

  /** The door warning. The ride calls `closeDoors` when the leaves start to move. */
  callDeparture(): void {
    const now = this.ctx.currentTime
    if (now - this.calledAt < 5) return
    this.calledAt = now
    const { door } = VOICES[this.train]
    this.call = this.gate(this.clear)
    const period = door.closeHz.length * door.stepSec + PATTERN_GAP_SEC
    this.doorWarnings++
    const repeats = Math.round((DOOR_WARNING_SEC + PATTERN_GAP_SEC) / period)
    for (let i = 0; i < repeats; i++) this.beep(this.call, door.closeHz, door, now + i * period)
  }

  /** The leaves close, then the chime plays. */
  closeDoors(): void {
    const now = this.ctx.currentTime
    this.call ??= this.gate(this.clear)
    this.melody = this.gate(this.cabin)
    this.chimes++
    playPlugDoor(this.ctx, this.noise, this.call, now)
    this.strike(this.melody, VOICES[this.train].chime, CHIME_LEVEL, now + PLUG_DOOR_SEC)
  }

  stopDeparture(): void {
    for (const gate of [this.call, this.melody]) gate?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02)
    this.call = this.melody = null
    this.calledAt = -Infinity
  }

  private gate(out: AudioNode): GainNode {
    const gate = this.ctx.createGain()
    gate.connect(out)
    return gate
  }

  doorsOpen(): void {
    const { door } = VOICES[this.train]
    if (door.openHz) this.beep(this.clear, door.openHz, door, this.ctx.currentTime)
  }

  private beep(out: AudioNode, notes: readonly number[], { pulseSec, stepSec, wave, level = DOOR_LEVEL }: DoorSignalSpec, now: number): void {
    notes.forEach((hz, i) => this.tone(out, now + i * stepSec, hz, level, 0.008, pulseSec - 0.028, 0.045, wave))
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
