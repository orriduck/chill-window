import { roofShare } from './acousticSpaces'
import type { TrainAudioMotion } from './Soundscape'

export interface RainOnGlass {
  gain: number
  /** Low-pass of the rain: higher is brighter. */
  brightHz: number
  /** Where the windward side is for the rider: -1 left ear, +1 right ear. */
  pan: number
  /** Mean time (s) between two single drops. */
  dropGapSec: number
}

/** The weather holds no wind yet, so it comes from one fixed world direction. */
const WIND_FROM_RAD = 0.9
const WIND_ON_LAND = 0.7
const WIND_ON_BRIDGE = 1

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

/** Rain on the cabin glass. Speed and the windward side make it brighter and denser, a roof or a tunnel takes it away. */
export function resolveRainOnGlass(motion: TrainAudioMotion, out: RainOnGlass): RainOnGlass {
  const speed = clamp01((motion.speedKmh ?? 0) / 200)
  const inside = motion.cameraMode === 'window'
  const train = motion.trainHeadingRad ?? 0
  const view = motion.viewHeadingRad ?? train
  const wind = WIND_ON_LAND + (WIND_ON_BRIDGE - WIND_ON_LAND) * clamp01(motion.viaductFactor ?? 0)
  const crosswind = Math.sin(train - WIND_FROM_RAD) * wind
  const windward = crosswind * Math.sin(train - view)
  const covered = Math.max(clamp01(motion.tunnelFactor ?? 0), clamp01(motion.snowShedFactor ?? 0) * 0.86, roofShare(motion) * 0.6)
  const force = clamp01(0.25 + speed * 0.5 + windward * 0.25)

  out.gain = motion.weather === 'rain' ? (1 - covered) * (inside ? 0.026 : 0.05) * (0.7 + force * 0.6) : 0
  out.brightHz = (inside ? 1500 : 2600) * Math.pow(2, force * 1.5)
  out.pan = Math.max(-0.6, Math.min(0.6, crosswind * Math.cos(train - view) * 0.7))
  out.dropGapSec = 0.42 - force * 0.28
  return out
}
