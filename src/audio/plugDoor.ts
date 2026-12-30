/** Length of the closing sound, from the first air to the last hiss of the seal (s). */
export const PLUG_DOOR_SEC = 1.75
const LEVEL = 3

/** An airtight plug door closes: air drives the leaf, the leaf rolls, it is pulled in and locks, the seal fills. */
export function playPlugDoor(ctx: BaseAudioContext, noise: AudioBuffer, out: AudioNode, at: number): void {
  const air = (t: number, sec: number, fromHz: number, toHz: number, q: number, level: number, attack: number) => {
    const src = ctx.createBufferSource()
    src.buffer = noise
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.Q.value = q
    band.frequency.setValueAtTime(fromHz, t)
    band.frequency.exponentialRampToValueAtTime(toHz, t + sec)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(level * LEVEL, t + attack)
    env.gain.exponentialRampToValueAtTime(level * LEVEL * 0.01, t + sec)
    src.connect(band).connect(env).connect(out)
    src.start(t, 0.2, sec)
  }
  const thud = (t: number, hz: number, level: number, sec: number) => {
    const osc = ctx.createOscillator()
    osc.frequency.setValueAtTime(hz, t)
    osc.frequency.exponentialRampToValueAtTime(hz * 0.5, t + sec)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(level, t + 0.004)
    env.gain.exponentialRampToValueAtTime(level * 0.01, t + sec)
    osc.connect(env).connect(out)
    osc.start(t)
    osc.stop(t + sec)
  }
  air(at, 0.3, 2600, 1500, 0.8, 0.16, 0.02)
  air(at + 0.12, 0.85, 420, 620, 1.1, 0.12, 0.35)
  thud(at + 0.95, 320, 0.26, 0.16)
  air(at + 0.95, 0.06, 1500, 900, 0.7, 0.2, 0.002)
  thud(at + 1.09, 230, 0.27, 0.22)
  air(at + 1.09, 0.04, 2400, 1800, 0.8, 0.16, 0.002)
  air(at + 1.2, PLUG_DOOR_SEC - 1.2, 3400, 1300, 0.7, 0.12, 0.03)
}
