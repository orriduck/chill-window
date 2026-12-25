import type { TrainAudioMotion } from './Soundscape'

/** Where a train on the other track is, along the line from the rider. */
export interface PassingEncounter {
  active: boolean
  /** Metres from the rider to its nose and its tail, positive in the way the rider travels. */
  noseM: number
  tailM: number
  /** Metres to its track, positive to the right of the way the rider travels. */
  sideM: number
  /** Metres from the train of the rider to the camera: 0 in the cabin. */
  awayM: number
  speedMs: number
  /** From one of its cars to the next. */
  carM: number
}

export interface PassingSound {
  /** Pitch against that of a train at rest. */
  doppler: number
  /** Wheels and motors, and the air between the two trains [0..1]. */
  roar: number
  air: number
  /** -1 left ear, +1 right ear. */
  pan: number
  /** Strength of the pressure wave when an end of the train goes by. */
  thump: number
}

const SOUND_MS = 343
/** The level halves at this distance. */
const NEAR_M = 30
/** The usual gap between two tracks, and the closing speed of two fast trains, give a wave of strength 1. */
const TRACK_GAP_M = 4.2
const CLOSING_MS = 100
/** Sealed windows, and a view to the other side of the cabin. */
const SEALED = 0.55
const TURNED_AWAY = 0.7

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** The nearest part of the train makes the sound: first its nose, then the cars alongside, then its tail. */
export function resolvePassingSound(motion: TrainAudioMotion, p: PassingEncounter, out: PassingSound): PassingSound {
  const own = (motion.speedKmh ?? 0) / 3.6
  const ahead = p.noseM > 0 ? p.noseM : p.tailM < 0 ? p.tailM : 0
  const across = Math.max(1, Math.hypot(p.sideM, p.awayM))
  const r = Math.hypot(ahead, across)
  const toward = ahead / r
  const turn = (motion.trainHeadingRad ?? 0) - (motion.viewHeadingRad ?? motion.trainHeadingRad ?? 0)
  const side = p.sideM / Math.hypot(p.sideM, ahead, p.awayM)
  const facing = toward * Math.cos(turn) + side * Math.sin(turn)
  const inside = motion.cameraMode === 'window'
  const open = inside ? SEALED * (TURNED_AWAY + (1 - TURNED_AWAY) * (0.5 + 0.5 * facing)) : 1
  const near = NEAR_M / (NEAR_M + r)
  const closing = (own + p.speedMs) / CLOSING_MS
  const gap = 0.5 + 0.5 * Math.cos((2 * Math.PI * p.noseM) / p.carM)

  out.doppler = (SOUND_MS + own * toward) / (SOUND_MS - p.speedMs * toward)
  out.roar = open * near * (p.speedMs / 46)
  out.air = open * near * near * closing * closing * (ahead === 0 ? 1 - 0.35 * gap : 1)
  out.pan = clamp((side * Math.cos(turn) - toward * Math.sin(turn)) * 0.8, -0.8, 0.8)
  out.thump = Math.min(1.2, open * closing * closing * (TRACK_GAP_M / across) ** 2)
  return out
}

const ROAR_HZ = 520
const HUM_HZ = [318, 477] as const
const ROAR_LEVEL = 0.85
const HUM_LEVEL = 0.12
const AIR_LEVEL = 0.5
const THUMP_LEVEL = 0.3
const FOLLOW_SEC = 0.03
/** Without a new frame (a hidden tab) the train fades out and does not hang beside the rider. */
const HOLD_SEC = 0.3

/** Noise and a hum that bend with the real speed, plus one pressure wave for each end of the train. */
export class PassingTrainSound {
  readonly state: PassingSound = { doppler: 1, roar: 0, air: 0, pan: 0, thump: 0 }
  readonly sources: AudioScheduledSourceNode[] = []
  private readonly noise: AudioBufferSourceNode
  private readonly roarBand: BiquadFilterNode
  private readonly roar: GainNode
  private readonly air: GainNode
  private readonly hum: OscillatorNode[]
  private readonly out: GainNode
  private readonly pan: StereoPannerNode | null
  private nose = NaN
  private tail = NaN

  constructor(private readonly ctx: BaseAudioContext, buffer: AudioBuffer, bus: AudioNode) {
    this.out = ctx.createGain()
    this.out.gain.value = 0
    this.pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null
    if (this.pan) this.out.connect(this.pan).connect(bus)
    else this.out.connect(bus)

    this.noise = ctx.createBufferSource()
    this.noise.buffer = buffer
    this.noise.loop = true
    const band = (hz: number, q: number): [BiquadFilterNode, GainNode] => {
      const filter = ctx.createBiquadFilter(), level = ctx.createGain()
      filter.type = 'bandpass'
      filter.frequency.value = hz
      filter.Q.value = q
      level.gain.value = 0
      this.noise.connect(filter).connect(level).connect(this.out)
      return [filter, level]
    }
    ;[this.roarBand, this.roar] = band(ROAR_HZ, 1.4)
    this.air = band(230, 0.5)[1]
    this.hum = HUM_HZ.map((hz, i) => {
      const osc = ctx.createOscillator(), level = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = hz
      level.gain.value = i ? HUM_LEVEL * 0.5 : HUM_LEVEL
      osc.connect(level).connect(this.roar)
      osc.start()
      return osc
    })
    this.noise.start()
    this.sources.push(this.noise, ...this.hum)
  }

  update(motion: TrainAudioMotion, now: number): void {
    const p = motion.passing
    if (!p?.active) {
      this.nose = this.tail = NaN
      this.state.roar = this.state.air = 0
      return
    }
    const s = resolvePassingSound(motion, p, this.state)
    const follow = (param: AudioParam, v: number) => param.setTargetAtTime(v, now, FOLLOW_SEC)
    follow(this.noise.playbackRate, s.doppler)
    follow(this.roarBand.frequency, ROAR_HZ * s.doppler)
    this.hum.forEach((osc, i) => follow(osc.frequency, HUM_HZ[i] * s.doppler))
    follow(this.roar.gain, s.roar * ROAR_LEVEL)
    follow(this.air.gain, s.air * AIR_LEVEL)
    if (this.pan) follow(this.pan.pan, s.pan)
    this.out.gain.cancelScheduledValues(now)
    follow(this.out.gain, 1)
    this.out.gain.setTargetAtTime(0, now + HOLD_SEC, 0.2)

    if (this.nose > 0 && p.noseM <= 0) this.pressure(s.thump, 78, now)
    if (this.tail > 0 && p.tailM <= 0) this.pressure(s.thump * 0.6, 62, now)
    this.nose = p.noseM
    this.tail = p.tailM
  }

  private pressure(strength: number, hz: number, now: number): void {
    const osc = this.ctx.createOscillator(), env = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(hz, now)
    osc.frequency.exponentialRampToValueAtTime(hz * 0.46, now + 0.24)
    env.gain.setValueAtTime(0.0004, now)
    env.gain.linearRampToValueAtTime(THUMP_LEVEL * strength, now + 0.035)
    env.gain.exponentialRampToValueAtTime(0.0004, now + 0.3)
    osc.connect(env).connect(this.out)
    osc.start(now)
    osc.stop(now + 0.32)
  }
}
