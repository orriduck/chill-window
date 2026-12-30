import { DOOR_LEAF_SEC } from '../stations/departureTimes'

/** Length of the closing sound, from the unlock to the end of the lock (s). */
export const PLUG_DOOR_SEC = 2.05
const ROLL_SEC = DOOR_LEAF_SEC - 0.05
const LOCK_AT = 1.72
const LOCK_LEVEL = 2.7
const ROLL_LEVEL = 0.8

/** Level of the rolling leaf along its way. */
const ROLL = [0, 0.25, 0.7, 0.85, 0.7, 1, 0.8, 0.95, 0.75, 0.9, 0.5, 0.12, 0]
/** [Hz, Q, level, seconds to lose 20 dB] of a heavy leaf that meets its frame. */
const LOCK = [[85, 1, 0.32, 0.09], [240, 1.6, 1, 0.055], [480, 1.2, 0.6, 0.04], [2000, 0.8, 0.09, 0.015]] as const

/**
 * An airtight door closes, heard from the cabin: the unlock, the leaf that rolls, the leaf on its frame, the lock.
 * The bands and times follow a recording of a TER door. No tone and no glide: a real door has none.
 */
export function playPlugDoor(ctx: BaseAudioContext, noise: AudioBuffer, out: AudioNode, at: number): void {
  const burst = (t: number, sec: number, hz: number, q: number, shape: (gain: AudioParam) => void) => {
    const src = ctx.createBufferSource()
    src.buffer = noise
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = hz
    band.Q.value = q
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t)
    shape(env.gain)
    src.connect(band).connect(env).connect(out)
    src.start(t, 0.31 + hz / 3000, sec)
  }
  const knock = (t: number, level: number) => {
    for (const [hz, q, share, fall] of LOCK) {
      burst(t, 3 * fall, hz, q, (gain) => {
        gain.linearRampToValueAtTime(level * share, t + 0.003)
        gain.exponentialRampToValueAtTime(level * share * 0.001, t + 3 * fall)
      })
    }
  }
  knock(at, 0.22 * LOCK_LEVEL)
  for (const [hz, level] of [[210, 1], [470, 0.75]] as const) {
    burst(at + 0.05, ROLL_SEC, hz, 0.7, (gain) => {
      ROLL.forEach((share, i) => gain.linearRampToValueAtTime(level * share * ROLL_LEVEL, at + 0.05 + (ROLL_SEC * i) / (ROLL.length - 1)))
    })
  }
  knock(at + ROLL_SEC - 0.08, 0.3 * LOCK_LEVEL)
  knock(at + LOCK_AT, LOCK_LEVEL)
  knock(at + LOCK_AT + 0.075, 0.28 * LOCK_LEVEL)
}
