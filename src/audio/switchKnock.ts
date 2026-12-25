/** Metres between the two axles of a bogie. */
const AXLES_M = 2.5
const LEVEL = 0.11
/** Two hits nearer than this would be one noise. */
export const SWITCH_GAP_SEC = 0.09

/** One bogie runs over the gap of a switch: a dull knock and a short clack for each axle. */
export function playSwitchKnock(ctx: BaseAudioContext, noise: AudioBuffer, bus: AudioNode, now: number, speedMs: number, strength: number): void {
  const apart = Math.min(0.4, AXLES_M / Math.max(1, speedMs))
  for (const [t, share] of [[now, 1], [now + apart, 0.8]]) {
    const peak = LEVEL * strength * share
    const knock = ctx.createOscillator(), body = ctx.createGain()
    knock.frequency.setValueAtTime(104, t)
    knock.frequency.exponentialRampToValueAtTime(52, t + 0.09)
    body.gain.setValueAtTime(0.0004, t)
    body.gain.linearRampToValueAtTime(peak, t + 0.008)
    body.gain.exponentialRampToValueAtTime(0.0004, t + 0.13)
    knock.connect(body).connect(bus)
    knock.start(t)
    knock.stop(t + 0.14)

    const clack = ctx.createBufferSource(), band = ctx.createBiquadFilter(), edge = ctx.createGain()
    clack.buffer = noise
    band.type = 'bandpass'
    band.frequency.value = 640
    band.Q.value = 2.2
    edge.gain.setValueAtTime(0.0004, t)
    edge.gain.linearRampToValueAtTime(peak * 1.5, t + 0.004)
    edge.gain.exponentialRampToValueAtTime(0.0004, t + 0.07)
    clack.connect(band).connect(edge).connect(bus)
    clack.start(t, share * 0.6, 0.08)
  }
}
