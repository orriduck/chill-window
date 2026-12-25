/** How the car body moves on its springs. This is the only place to tune the sway and the shake at a switch. */
export const BODY_MOTION = {
  rollHz: 1.1,
  heaveHz: 1.6,
  /** Share of critical damping: the shake is gone after about two swings. */
  damping: 0.24,
  /** Roll of the open line at speed, and the length of one swing in metres of track. */
  swayRad: 0.0036,
  swayWaveM: 118,
  /** Largest movement that one bogie gives at a switch, at full strength. */
  switchRollRad: 0.0032,
  switchHeaveM: 0.005,
  /** A slow train takes a switch more softly. */
  switchFullMs: 25,
  /** The body never moves past this, however many switches lie in a row. */
  maxRollRad: 0.0095,
  maxHeaveM: 0.012
}

const STEP_SEC = 1 / 90
const MAX_STEPS = 5
const SWAY_FULL_MS = 32
/** A kick of one unit of speed lifts a spring with this damping by about this share of `1 / omega`. */
const KICK_PEAK = 0.72

const soft = (v: number, max: number): number => max * Math.tanh(v / max)

/** Roll and heave of one car: two damped springs, moved by the track and never by the clock. */
export class BodyMotion {
  roll = 0
  heave = 0
  private rollAt = 0
  private rollV = 0
  private heaveAt = 0
  private heaveV = 0
  private left = 0

  /** After a jump, a pause or a new route. */
  rest(): void {
    this.roll = this.heave = this.rollAt = this.rollV = this.heaveAt = this.heaveV = this.left = 0
  }

  /** One bogie runs over a switch. */
  kick(side: 1 | -1, strength: number): void {
    const omega = 2 * Math.PI / KICK_PEAK
    this.rollV += side * strength * BODY_MOTION.switchRollRad * BODY_MOTION.rollHz * omega
    this.heaveV -= strength * BODY_MOTION.switchHeaveM * BODY_MOTION.heaveHz * omega
  }

  step(dt: number, s: number, speedMs: number): void {
    const sway = BODY_MOTION.swayRad * Math.min(1, speedMs / SWAY_FULL_MS) * Math.sin((2 * Math.PI * s) / BODY_MOTION.swayWaveM)
    const wr = 2 * Math.PI * BODY_MOTION.rollHz, wh = 2 * Math.PI * BODY_MOTION.heaveHz, z = 2 * BODY_MOTION.damping
    this.left = Math.min(this.left + dt, MAX_STEPS * STEP_SEC)
    for (; this.left >= STEP_SEC; this.left -= STEP_SEC) {
      this.rollV += (wr * wr * (sway - this.rollAt) - z * wr * this.rollV) * STEP_SEC
      this.rollAt += this.rollV * STEP_SEC
      this.heaveV += (-wh * wh * this.heaveAt - z * wh * this.heaveV) * STEP_SEC
      this.heaveAt += this.heaveV * STEP_SEC
    }
    this.roll = soft(this.rollAt + this.rollV * this.left, BODY_MOTION.maxRollRad)
    this.heave = soft(this.heaveAt + this.heaveV * this.left, BODY_MOTION.maxHeaveM)
  }
}
