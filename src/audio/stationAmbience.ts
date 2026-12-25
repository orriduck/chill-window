import type { TrainAudioMotion } from './Soundscape'

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))
const smooth = (from: number, to: number, x: number): number => {
  const t = clamp01((x - from) / (to - from))
  return t * t * (3 - 2 * t)
}

/** Metres from the stop, and km/h, between which the platform comes in and goes out. */
const NEAR_M = [60, 420] as const
const SLOW_KMH = [15, 70] as const
/** Share that the closed cabin lets through. */
const CLOSED_DOORS = 0.35
const LEVEL = 0.04
const FADE_SEC = 0.9

/** How much of the platform the rider hears [0..1]: near, slow, and most of it through open doors. */
export function stationPresence(motion: TrainAudioMotion): number {
  if (motion.stationDistanceM === undefined) return 0
  const near = 1 - smooth(NEAR_M[0], NEAR_M[1], motion.stationDistanceM)
  const slow = 1 - smooth(SLOW_KMH[0], SLOW_KMH[1], motion.speedKmh ?? 0)
  return near * slow * (CLOSED_DOORS + (1 - CLOSED_DOORS) * clamp01(motion.doorOpenProgress ?? 0))
}

/** Hall air and a far murmur without words, made from the shared noise. */
export class StationAmbience {
  presence = 0
  readonly sources: AudioScheduledSourceNode[] = []
  private readonly gain: GainNode
  private readonly doorway: BiquadFilterNode

  constructor(ctx: BaseAudioContext, noise: AudioNode, bus: AudioNode) {
    this.gain = ctx.createGain()
    this.gain.gain.value = 0
    this.doorway = ctx.createBiquadFilter()
    this.doorway.type = 'lowpass'
    this.doorway.frequency.value = 420
    this.doorway.connect(this.gain).connect(bus)

    const band = (hz: number, q: number, level: number): GainNode => {
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = hz
      filter.Q.value = q
      const trim = ctx.createGain()
      trim.gain.value = level
      noise.connect(filter).connect(trim).connect(this.doorway)
      return trim
    }
    band(260, 0.6, 0.6)
    const murmur = band(720, 1.2, 0.5)
    for (const hz of [0.11, 0.27]) {
      const swell = ctx.createOscillator()
      swell.frequency.value = hz
      const depth = ctx.createGain()
      depth.gain.value = 0.16
      swell.connect(depth).connect(murmur.gain)
      swell.start()
      this.sources.push(swell)
    }
  }

  update(motion: TrainAudioMotion, now: number): void {
    this.presence = stationPresence(motion)
    const open = motion.cameraMode === 'window' ? clamp01(motion.doorOpenProgress ?? 0) : 1
    this.gain.gain.setTargetAtTime(this.presence * LEVEL, now, FADE_SEC)
    this.doorway.frequency.setTargetAtTime(420 + open * 1900, now, 0.5)
  }
}
