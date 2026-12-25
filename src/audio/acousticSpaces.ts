import type { TrainAudioMotion } from './Soundscape'

export type AcousticSpace = 'tunnel' | 'viaduct' | 'canopy'
export const ACOUSTIC_SPACES: readonly AcousticSpace[] = ['tunnel', 'viaduct', 'canopy']
/** Share of each space [0..1]. What is left up to 1 is open air: the dry sound alone. */
export type SpaceWeights = Record<AcousticSpace, number>

interface SpaceShape {
  lengthSec: number
  /** Time for the tail to fall by 60 dB. */
  decaySec: number
  /** First reflections: delay (ms), level, side [-1..1]. */
  taps: readonly (readonly [number, number, number])[]
  tailLevel: number
  /** Low-pass of the tail at its start and at its end: air and rough walls take the high tones first. */
  brightHz: number
  darkHz: number
}

const SHAPES: Record<AcousticSpace, SpaceShape> = {
  // Two-track bore: walls 3 to 6 m away, then a long, dark tail.
  tunnel: {
    lengthSec: 1.45,
    decaySec: 1.35,
    taps: [[11, 0.5, -0.7], [17, 0.46, 0.75], [29, 0.34, -0.4], [41, 0.28, 0.5], [63, 0.2, -0.2]],
    tailLevel: 0.34,
    brightHz: 2600,
    darkHz: 420
  },
  // Parapets close by, then one soft answer from the valley floor about 20 m below.
  viaduct: {
    lengthSec: 0.42,
    decaySec: 0.3,
    taps: [[7, 0.42, -0.8], [9, 0.4, 0.8], [118, 0.2, -0.3], [131, 0.17, 0.35]],
    tailLevel: 0.07,
    brightHz: 3400,
    darkHz: 1300
  },
  // Hard roof and platform, open at the sides.
  canopy: {
    lengthSec: 0.65,
    decaySec: 0.55,
    taps: [[14, 0.44, 0.6], [23, 0.4, -0.65], [37, 0.3, 0.3], [52, 0.22, -0.35]],
    tailLevel: 0.17,
    brightHz: 4800,
    darkHz: 1500
  }
}

/** Stereo impulse response of a space. The same for the same sample rate, so a test can compare it. */
export function renderImpulseResponse(space: AcousticSpace, sampleRate: number): [Float32Array, Float32Array] {
  const shape = SHAPES[space]
  const length = Math.round(shape.lengthSec * sampleRate)
  const fall = Math.log(1000) / (shape.decaySec * sampleRate)
  const firstTap = Math.round((shape.taps[0][0] / 1000) * sampleRate)
  const fadeFrom = Math.round(length * 0.8)
  let seed = 0x2f6e2b1 + ACOUSTIC_SPACES.indexOf(space) * 0x9e3779
  const channels: [Float32Array, Float32Array] = [new Float32Array(length), new Float32Array(length)]
  channels.forEach((data, channel) => {
    let low = 0
    for (let i = firstTap; i < length; i++) {
      seed ^= seed << 13
      seed ^= seed >>> 17
      seed ^= seed << 5
      const white = ((seed >>> 0) / 0xffffffff) * 2 - 1
      const cutoff = shape.brightHz * Math.pow(shape.darkHz / shape.brightHz, i / length)
      low += (white - low) * (1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate))
      const end = i > fadeFrom ? 1 - (i - fadeFrom) / (length - fadeFrom) : 1
      data[i] = low * shape.tailLevel * Math.exp(-fall * i) * end
    }
    const side = channel === 0 ? -1 : 1
    for (const [ms, level, pan] of shape.taps) data[Math.round((ms / 1000) * sampleRate)] += level * (0.5 + 0.5 * pan * side)
  })
  return channels
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))
const smooth = (from: number, to: number, x: number): number => {
  const t = clamp01((x - from) / (to - from))
  return t * t * (3 - 2 * t)
}

/** The train is under the platform roofs up to about here, and clear of them at the second distance (m). */
const CANOPY_M = [70, 150] as const

/** How much platform roof is over the train [0..1]. */
export function roofShare(motion: TrainAudioMotion): number {
  return motion.stationDistanceM === undefined ? 0 : 1 - smooth(CANOPY_M[0], CANOPY_M[1], motion.stationDistanceM)
}

/** The closer space takes its share first: tunnel, then canopy, then viaduct. */
export function resolveSpaceWeights(motion: TrainAudioMotion, out: SpaceWeights): SpaceWeights {
  out.tunnel = clamp01(motion.tunnelFactor ?? 0)
  out.canopy = Math.max(roofShare(motion), clamp01(motion.snowShedFactor ?? 0) * 0.7) * (1 - out.tunnel)
  out.viaduct = clamp01(motion.viaductFactor ?? 0) * (1 - out.tunnel - out.canopy)
  return out
}

/** Send level of a fully present space. */
const SEND: SpaceWeights = { tunnel: 1.7, viaduct: 1, canopy: 0.8 }
const CROSSFADE_SEC = 0.35

/** Three short responses in front of one wet bus. The train's outside sound feeds it, and it crossfades with the place. */
export class AcousticSpaces {
  readonly weights: SpaceWeights = { tunnel: 0, viaduct: 0, canopy: 0 }
  private readonly sends: Record<AcousticSpace, GainNode>

  constructor(ctx: BaseAudioContext, source: AudioNode, wetBus: AudioNode) {
    const send = (space: AcousticSpace): GainNode => {
      const gain = ctx.createGain()
      gain.gain.value = 0
      const convolver = ctx.createConvolver()
      const [left, right] = renderImpulseResponse(space, ctx.sampleRate)
      const buffer = ctx.createBuffer(2, left.length, ctx.sampleRate)
      buffer.getChannelData(0).set(left)
      buffer.getChannelData(1).set(right)
      convolver.buffer = buffer
      source.connect(gain).connect(convolver).connect(wetBus)
      return gain
    }
    this.sends = { tunnel: send('tunnel'), viaduct: send('viaduct'), canopy: send('canopy') }
  }

  update(motion: TrainAudioMotion, now: number): void {
    resolveSpaceWeights(motion, this.weights)
    for (const space of ACOUSTIC_SPACES) this.sends[space].gain.setTargetAtTime(this.weights[space] * SEND[space], now, CROSSFADE_SEC)
  }
}
