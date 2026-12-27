/** Electromechanical vacuum circuit breaker (VCB) transition event at a neutral section boundary. */
export type BreakerEventKind = 'open' | 'close'

/** Conservative raw peak caps on the rails bus so mastered output stays strictly <= -1.5 dBFS. */
export const BREAKER_OPEN_PEAK_CAP = 0.06
export const BREAKER_CLOSE_PEAK_CAP = 0.12

const OPEN_THUMP_INTERIOR_GAIN = 0.042
const OPEN_THUMP_EXTERIOR_GAIN = 0.052
const OPEN_CONTACT_INTERIOR_GAIN = 0.044
const OPEN_CONTACT_EXTERIOR_GAIN = 0.056

const CLOSE_BODY_INTERIOR_GAIN = 0.095
const CLOSE_BODY_EXTERIOR_GAIN = 0.115
const CLOSE_LATCH_INTERIOR_GAIN = 0.072
const CLOSE_LATCH_EXTERIOR_GAIN = 0.094
const CLOSE_HUM_INTERIOR_GAIN = 0.02
const CLOSE_HUM_EXTERIOR_GAIN = 0.026

let nextEventIndex = 0

/** Deterministic hash in [0, 1) so repeated neutral-section crossings vary naturally without Math.random. */
function hash01(n: number): number {
  let x = (n | 0) ^ 0x85ebca6b
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return ((x ^ (x >>> 16)) >>> 0) / 0x100000000
}

/**
 * Pure native Web Audio roof/underfloor vacuum circuit breaker (VCB) transient:
 * - `'open'`: soft, arc-free trip as traction drops before entering a dead neutral section.
 * - `'close'`: heavier damped electromechanical clunk (95 -> 52 Hz body thump + 620 Hz metallic latch
 *   + subtle ~0.25 s contactor hum) when re-energizing on the far side of the border.
 */
export function playBreakerClunk(
  ctx: BaseAudioContext,
  noise: AudioBuffer,
  bus: AudioNode,
  now: number,
  kind: BreakerEventKind,
  interior = true,
  hitIndex?: number
): void {
  const t = Number.isFinite(now) ? Math.max(0, now) : 0
  const idx = hitIndex !== undefined ? hitIndex : nextEventIndex++
  const jitter = hash01(idx * 29 + (kind === 'close' ? 0x51f15e : 0x1d4a73))
  const offsetJitter = hash01(idx * 47 + 11)
  const pitchJitter = 0.96 + jitter * 0.08
  const sampleRate = ctx.sampleRate || 48000
  const bufferDur =
    typeof noise.duration === 'number' && noise.duration > 0 ? noise.duration : noise.length / sampleRate
  const maxOffset = Math.max(0, bufferDur - 0.12)

  if (kind === 'open') {
    // 1. Soft damped contact-release low thump
    const thumpDur = 0.082
    const thumpOsc = ctx.createOscillator()
    thumpOsc.type = 'sine'
    thumpOsc.frequency.setValueAtTime(76 * pitchJitter, t)
    thumpOsc.frequency.exponentialRampToValueAtTime(44 * pitchJitter, t + 0.052)
    const thumpEnv = ctx.createGain()
    const thumpPeak = Math.min(
      BREAKER_OPEN_PEAK_CAP,
      interior ? OPEN_THUMP_INTERIOR_GAIN : OPEN_THUMP_EXTERIOR_GAIN
    )
    thumpEnv.gain.setValueAtTime(0.0004, t)
    thumpEnv.gain.linearRampToValueAtTime(thumpPeak, t + 0.005)
    thumpEnv.gain.exponentialRampToValueAtTime(0.0004, t + thumpDur)
    thumpOsc.connect(thumpEnv).connect(bus)
    thumpOsc.start(t)
    thumpOsc.stop(t + thumpDur + 0.015)

    // 2. Restrained arc-free mechanical trip click
    const clickDur = 0.046
    const clickSrc = ctx.createBufferSource()
    clickSrc.buffer = noise
    const clickBp = ctx.createBiquadFilter()
    clickBp.type = 'bandpass'
    clickBp.frequency.value = (interior ? 480 : 760) * pitchJitter
    clickBp.Q.value = interior ? 1.5 : 1.8
    const clickEnv = ctx.createGain()
    const clickPeak = Math.min(
      BREAKER_OPEN_PEAK_CAP,
      interior ? OPEN_CONTACT_INTERIOR_GAIN : OPEN_CONTACT_EXTERIOR_GAIN
    )
    clickEnv.gain.setValueAtTime(0.0004, t)
    clickEnv.gain.linearRampToValueAtTime(clickPeak, t + 0.003)
    clickEnv.gain.exponentialRampToValueAtTime(0.0004, t + clickDur)
    clickSrc.connect(clickBp).connect(clickEnv).connect(bus)
    clickSrc.start(t, offsetJitter * maxOffset, clickDur + 0.015)
    return
  }

  // 'close': heavier muted roof/underfloor electromechanical VCB clunk
  // 1. 95 -> 52 Hz damped structural body thump
  const bodyDur = 0.135
  const bodyOsc = ctx.createOscillator()
  bodyOsc.type = 'sine'
  bodyOsc.frequency.setValueAtTime(95 * pitchJitter, t)
  bodyOsc.frequency.exponentialRampToValueAtTime(52 * pitchJitter, t + 0.072)
  const bodyEnv = ctx.createGain()
  const bodyPeak = Math.min(
    BREAKER_CLOSE_PEAK_CAP,
    interior ? CLOSE_BODY_INTERIOR_GAIN : CLOSE_BODY_EXTERIOR_GAIN
  )
  bodyEnv.gain.setValueAtTime(0.0004, t)
  bodyEnv.gain.linearRampToValueAtTime(bodyPeak, t + 0.004)
  bodyEnv.gain.exponentialRampToValueAtTime(0.0004, t + bodyDur)
  bodyOsc.connect(bodyEnv).connect(bus)
  bodyOsc.start(t)
  bodyOsc.stop(t + bodyDur + 0.02)

  // 2. 620 Hz metallic latch engagement snap (warmer inside glazed carriage)
  const latchDur = 0.064
  const latchSrc = ctx.createBufferSource()
  latchSrc.buffer = noise
  const latchBp = ctx.createBiquadFilter()
  latchBp.type = 'bandpass'
  latchBp.frequency.value = (interior ? 620 : 840) * pitchJitter
  latchBp.Q.value = interior ? 2.1 : 2.3
  const latchEnv = ctx.createGain()
  const latchPeak = Math.min(
    BREAKER_CLOSE_PEAK_CAP,
    interior ? CLOSE_LATCH_INTERIOR_GAIN : CLOSE_LATCH_EXTERIOR_GAIN
  )
  latchEnv.gain.setValueAtTime(0.0004, t)
  latchEnv.gain.linearRampToValueAtTime(latchPeak, t + 0.0025)
  latchEnv.gain.exponentialRampToValueAtTime(0.0004, t + latchDur)
  latchSrc.connect(latchBp).connect(latchEnv).connect(bus)
  latchSrc.start(t, ((offsetJitter + 0.29) % 1) * maxOffset, latchDur + 0.015)

  // 3. Subtle 0.25 s contactor magnet hum as transformer re-energizes
  const humStart = t + 0.012
  const humDur = 0.25
  const humOsc = ctx.createOscillator()
  humOsc.type = 'triangle'
  humOsc.frequency.setValueAtTime(120 * pitchJitter, humStart)
  humOsc.frequency.exponentialRampToValueAtTime(100 * pitchJitter, humStart + humDur)
  const humLp = ctx.createBiquadFilter()
  humLp.type = 'lowpass'
  humLp.frequency.value = interior ? 280 : 420
  humLp.Q.value = 0.7
  const humEnv = ctx.createGain()
  const humPeak = Math.min(
    BREAKER_CLOSE_PEAK_CAP,
    interior ? CLOSE_HUM_INTERIOR_GAIN : CLOSE_HUM_EXTERIOR_GAIN
  )
  humEnv.gain.setValueAtTime(0.0004, humStart)
  humEnv.gain.linearRampToValueAtTime(humPeak, humStart + 0.022)
  humEnv.gain.exponentialRampToValueAtTime(0.0004, humStart + humDur)
  humOsc.connect(humLp).connect(humEnv).connect(bus)
  humOsc.start(humStart)
  humOsc.stop(humStart + humDur + 0.02)
}
