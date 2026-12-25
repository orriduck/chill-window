import type { TrainAudioMotion } from './Soundscape'

export type CreakCause = 'curve' | 'brake' | 'switch'

export interface Creak {
  cause: CreakCause
  hz: number
  q: number
  peak: number
  durationSec: number
  pan: number
}

/** Shortest time (s) between two creaks of any cause, and between two of the same cause. */
export const CREAK_GAP_SEC = 7
export const CREAK_CAUSE_GAP_SEC: Record<CreakCause, number> = { curve: 50, brake: 30, switch: 40 }

/** Side force (m/s²) that must build up or go away, against its average over `SETTLE_SEC`, before the body creaks. */
export const CURVE_CHANGE_MPS2 = 0.36
const SETTLE_SEC = 1.5
const BRAKE_TAIL_KMH = 14
const BRAKE_MPS2 = -0.12

/** Decides when the car body creaks and how. It makes no sound itself. */
export class BodyCreaks {
  private settled: number | null = null
  private lastTime = 0
  private lastAt = -Infinity
  private readonly lastOf: Record<CreakCause, number> = { curve: -Infinity, brake: -Infinity, switch: -Infinity }
  private seed = 0x1b873593

  /** Call once per frame. Finds the curve and brake creaks. */
  step(motion: TrainAudioMotion, now: number): Creak | null {
    const speedMs = (motion.speedKmh ?? 0) / 3.6
    const force = speedMs * speedMs * (motion.curvature ?? 0)
    const dt = Math.max(0, now - this.lastTime)
    this.lastTime = now
    // After a jump or a pause the old average means nothing.
    if (this.settled === null || dt > 1) this.settled = force
    const change = Math.abs(force - this.settled)
    this.settled += (force - this.settled) * (1 - Math.exp(-dt / SETTLE_SEC))
    if (change > CURVE_CHANGE_MPS2) return this.emit('curve', change / (CURVE_CHANGE_MPS2 * 2), Math.sign(force - this.settled), now)
    const kmh = motion.speedKmh ?? 0
    if (motion.stationPhase === 'braking' && kmh > 0.5 && kmh < BRAKE_TAIL_KMH && motion.acceleration < BRAKE_MPS2) {
      return this.emit('brake', -motion.acceleration, 0, now)
    }
    return null
  }

  /** The wheels hit a switch at `at`. */
  onSwitch(strength: number, at: number): Creak | null {
    return this.emit('switch', strength, 0, at)
  }

  private random(): number {
    this.seed ^= this.seed << 13
    this.seed ^= this.seed >>> 17
    this.seed ^= this.seed << 5
    return (this.seed >>> 0) / 0xffffffff
  }

  private emit(cause: CreakCause, strength: number, side: number, at: number): Creak | null {
    if (at - this.lastAt < CREAK_GAP_SEC || at - this.lastOf[cause] < CREAK_CAUSE_GAP_SEC[cause]) return null
    this.lastAt = at
    this.lastOf[cause] = at
    const [low, high] = cause === 'switch' ? [420, 880] : cause === 'curve' ? [240, 560] : [180, 380]
    return {
      cause,
      hz: low + (high - low) * this.random(),
      q: 7 + this.random() * 6,
      peak: 0.6 + 0.4 * Math.min(1, Math.max(0, strength)),
      durationSec: 0.05 + this.random() * 0.1,
      pan: Math.max(-0.7, Math.min(0.7, side * 0.35 + (this.random() - 0.5) * 0.6))
    }
  }
}
