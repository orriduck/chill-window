/** Metres between the two axles of a bogie. */
export const SWITCH_AXLE_SPACING_M = 2.5
/** Two hits nearer than this would collapse into one bogie event (bogies are 12.4 m apart, 0.223 s at 200 km/h). */
export const SWITCH_GAP_SEC = 0.09
/** Clamp range for axle-to-axle gap (0.04 s > 225 km/h; 1.25 s accurate down to 7.2 km/h). */
export const MIN_AXLE_GAP_SEC = 0.04
export const MAX_AXLE_GAP_SEC = 1.25

/** Restrained per-axle gains calibrated to the warm brown+white noise bed (~0.134 RMS). */
const INTERIOR_THUD_GAIN = 0.34
const INTERIOR_CLACK_GAIN = 0.58
const INTERIOR_WEIGHT_GAIN = 0.024
const EXTERIOR_THUD_GAIN = 0.32
const EXTERIOR_CLACK_GAIN = 0.68
const EXTERIOR_WEIGHT_GAIN = 0.02
const EXTERIOR_EDGE_GAIN = 0.42
const FULL_STRENGTH_MS = 25
const HIGH_SPEED_LIFT_SPAN_MS = 30
const HIGH_SPEED_LIFT_MAX = 0.55

/** Leading vs trailing axle profile so a bogie crossing reads as a natural *ba-dum*, never twin clones. */
const AXLES: readonly { share: number; pitch: number; decayScale: number; seedSalt: number }[] = [
  { share: 1.0, pitch: 1.0, decayScale: 1.0, seedSalt: 0x243f6a88 },
  { share: 0.78, pitch: 0.88, decayScale: 1.09, seedSalt: 0x85a308d3 }
]

export interface SwitchKnockOptions {
  /** True inside a sealed carriage (warmer, low-passed), false in exterior view (crisper frog edge). */
  interior?: boolean
  /** Optional deterministic sequence index for repeatable noise-slice offsets & micro-variation. */
  hitIndex?: number
}

let nextHitIndex = 0

/** Deterministic hash in [0, 1) so switch ladders never repeat identical noise slices. */
function hash01(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b)
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35)
  return ((x ^ (x >>> 16)) >>> 0) / 0x100000000
}

/** Physical time (s) between the two axles of one bogie hitting a switch frog at `speedMs`. */
export function computeAxleGapSec(speedMs: number): number {
  const minSpeed = SWITCH_AXLE_SPACING_M / MAX_AXLE_GAP_SEC
  const safeSpeed = Math.max(minSpeed, Number.isFinite(speedMs) ? speedMs : 0)
  return Math.max(MIN_AXLE_GAP_SEC, Math.min(MAX_AXLE_GAP_SEC, SWITCH_AXLE_SPACING_M / safeSpeed))
}

/**
 * One bogie runs over the frog/point gap of a switch: a warm damped timber/ballast thud,
 * a properly gain-staged steel frog clack, and subtle low-frequency structural weight per axle.
 */
export function playSwitchKnock(
  ctx: BaseAudioContext,
  noise: AudioBuffer,
  bus: AudioNode,
  now: number,
  speedMs: number,
  strength: number,
  options?: SwitchKnockOptions
): void {
  if (!Number.isFinite(strength) || strength <= 0) return
  const interior = options?.interior !== false
  const hitIndex = options?.hitIndex !== undefined ? options.hitIndex : nextHitIndex++
  const safeSpeedMs = Number.isFinite(speedMs) ? Math.max(0, speedMs) : 0
  const apart = computeAxleGapSec(safeSpeedMs)
  // Keep transient crispness proportional above full-strength speed (90 km/h) as rolling noise rises.
  const lift = 1 + HIGH_SPEED_LIFT_MAX * Math.min(1, Math.max(0, (safeSpeedMs - FULL_STRENGTH_MS) / HIGH_SPEED_LIFT_SPAN_MS))
  const clampedStrength = Math.min(1.15, strength) * lift
  const sampleRate = ctx.sampleRate || 48000
  const bufferDur = typeof noise.duration === 'number' && noise.duration > 0 ? noise.duration : noise.length / sampleRate
  const maxOffset = Math.max(0, bufferDur - 0.14)

  AXLES.forEach((axle, idx) => {
    const t = now + idx * apart
    const jitter = hash01(hitIndex * 17 + axle.seedSalt)
    const offsetJitter = hash01(hitIndex * 31 + axle.seedSalt + 7)
    const gainJitter = 0.94 + jitter * 0.12
    const pitchJitter = (0.96 + offsetJitter * 0.08) * axle.pitch
    const scale = clampedStrength * axle.share * gainJitter

    // 1. Warm timber/ballast bearer thud (low-passed noise burst)
    const thudDur = 0.072 * axle.decayScale
    const thudSrc = ctx.createBufferSource()
    thudSrc.buffer = noise
    const thudLp = ctx.createBiquadFilter()
    thudLp.type = 'lowpass'
    thudLp.frequency.value = (interior ? 240 : 320) * pitchJitter
    thudLp.Q.value = 0.9
    const thudGain = ctx.createGain()
    thudGain.gain.setValueAtTime(0.0004, t)
    thudGain.gain.linearRampToValueAtTime((interior ? INTERIOR_THUD_GAIN : EXTERIOR_THUD_GAIN) * scale, t + 0.004)
    thudGain.gain.exponentialRampToValueAtTime(0.0004, t + thudDur)
    thudSrc.connect(thudLp).connect(thudGain).connect(bus)
    thudSrc.start(t, offsetJitter * maxOffset, thudDur + 0.015)

    // 2. Restrained structural subframe weight (tight, slight pitch settle — never a loud sine boom)
    const weightDur = 0.061 * axle.decayScale
    const weightOsc = ctx.createOscillator()
    const weightEnv = ctx.createGain()
    weightOsc.type = 'sine'
    weightOsc.frequency.setValueAtTime(88 * pitchJitter, t)
    weightOsc.frequency.exponentialRampToValueAtTime(60 * pitchJitter, t + 0.036)
    weightEnv.gain.setValueAtTime(0.0004, t)
    weightEnv.gain.linearRampToValueAtTime((interior ? INTERIOR_WEIGHT_GAIN : EXTERIOR_WEIGHT_GAIN) * scale, t + 0.005)
    weightEnv.gain.exponentialRampToValueAtTime(0.0004, t + weightDur)
    weightOsc.connect(weightEnv).connect(bus)
    weightOsc.start(t)
    weightOsc.stop(t + weightDur + 0.015)

    // 3. Gain-staged steel frog / check-rail clack (distinct inside carriage; zero nasal 640 Hz honk)
    const clackDur = 0.051 * axle.decayScale
    const clackSrc = ctx.createBufferSource()
    clackSrc.buffer = noise
    const clackBp = ctx.createBiquadFilter()
    clackBp.type = 'bandpass'
    clackBp.frequency.value = (interior ? 420 : 980) * pitchJitter
    clackBp.Q.value = interior ? 1.35 : 1.6
    const clackGain = ctx.createGain()
    clackGain.gain.setValueAtTime(0.0004, t)
    clackGain.gain.linearRampToValueAtTime((interior ? INTERIOR_CLACK_GAIN : EXTERIOR_CLACK_GAIN) * scale, t + 0.0025)
    clackGain.gain.exponentialRampToValueAtTime(0.0004, t + clackDur)
    clackSrc.connect(clackBp).connect(clackGain).connect(bus)
    clackSrc.start(t, jitter * maxOffset, clackDur + 0.015)

    // 4. Exterior open-air steel frog-edge transient (bypassed inside sealed glazing)
    if (!interior) {
      const edgeDur = 0.03 * axle.decayScale
      const edgeSrc = ctx.createBufferSource()
      edgeSrc.buffer = noise
      const edgeBp = ctx.createBiquadFilter()
      edgeBp.type = 'bandpass'
      edgeBp.frequency.value = 1680 * pitchJitter
      edgeBp.Q.value = 1.8
      const edgeGain = ctx.createGain()
      edgeGain.gain.setValueAtTime(0.0004, t)
      edgeGain.gain.linearRampToValueAtTime(EXTERIOR_EDGE_GAIN * scale, t + 0.002)
      edgeGain.gain.exponentialRampToValueAtTime(0.0004, t + edgeDur)
      edgeSrc.connect(edgeBp).connect(edgeGain).connect(bus)
      edgeSrc.start(t, ((jitter + 0.37) % 1) * maxOffset, edgeDur + 0.01)
    }
  })
}
