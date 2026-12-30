import type { HvacAuxProfile } from './railAcoustics'

const MAX_TONES = 6
/** Level of a 0 dB fan tone against the air noise. */
const TONE_LEVEL = 0.09
const CLICK_LEVEL = 0.06
/** From the breaker to the contactor of the fans. From a train in a neutral zone. */
const FAN_START_SEC = 0.55
/** The sound of the ride fades in first, so that the rider hears the start. */
const ENTRY_WAIT_SEC = 1

/** Air conditioning in layers: air noise, fan tones that glide with the fan speed and the click of the contactor. */
export class CabinAir {
  readonly sources: OscillatorNode[] = []
  private readonly level: GainNode
  private readonly duct: BiquadFilterNode
  private readonly air: BiquadFilterNode
  private readonly airTrim: GainNode
  private readonly tones: { osc: OscillatorNode; gain: GainNode }[] = []
  private fanAt: number | null = null
  private running = false

  constructor(private readonly ctx: BaseAudioContext, noise: AudioNode, private readonly noiseBuffer: AudioBuffer, private readonly out: AudioNode) {
    this.level = ctx.createGain()
    this.level.gain.value = 0
    this.level.connect(out)
    this.duct = this.band(235, 0.85)
    this.air = this.band(790, 0.9)
    this.airTrim = ctx.createGain()
    this.airTrim.gain.value = 0.13
    noise.connect(this.duct).connect(this.level)
    noise.connect(this.air).connect(this.airTrim).connect(this.level)
    for (let i = 0; i < MAX_TONES; i++) {
      const osc = ctx.createOscillator()
      osc.frequency.value = 30
      const gain = ctx.createGain()
      gain.gain.value = 0
      osc.connect(gain).connect(this.level)
      osc.start()
      this.sources.push(osc)
      this.tones.push({ osc, gain })
    }
  }

  /** The next update at a platform starts the air conditioning again, as when the rider boards. */
  restart(): void {
    this.fanAt = null
    this.running = false
  }

  update(profile: HvacAuxProfile, level: number, powered: boolean, standing: boolean, now: number): void {
    if (!powered) {
      this.fanAt = Infinity
      this.running = false
    } else if (this.fanAt === null) {
      // A ride that begins at a platform starts the fans. A ride that goes on has them running.
      this.running = !standing
      this.fanAt = standing ? now + ENTRY_WAIT_SEC : -Infinity
    } else if (this.fanAt === Infinity) this.fanAt = now + FAN_START_SEC
    if (!this.running && now >= this.fanAt) {
      this.running = true
      this.contactor(now)
    }
    const fan = this.running
    const { upSec, downSec } = profile
    const spooling = fan && now - this.fanAt < 4 * upSec
    this.level.gain.setTargetAtTime(fan ? level : 0, now, !fan ? downSec / 1.5 : spooling ? upSec : 0.28)
    this.duct.frequency.setTargetAtTime(profile.ductHz, now, 0.25)
    this.air.frequency.setTargetAtTime(profile.airHz, now, 0.25)
    this.airTrim.gain.setTargetAtTime(profile.airTrim, now, 0.25)
    for (let i = 0; i < MAX_TONES; i++) {
      const tone = profile.tones[i]
      const { osc, gain } = this.tones[i]
      if (tone) osc.frequency.setTargetAtTime(fan ? tone[0] : tone[0] * 0.3, now, !fan ? downSec : spooling ? upSec : 0.05)
      gain.gain.setTargetAtTime(tone ? TONE_LEVEL * 10 ** (tone[1] / 20) : 0, now, 0.3)
    }
  }

  private contactor(now: number): void {
    const click = this.ctx.createBufferSource()
    click.buffer = this.noiseBuffer
    const band = this.band(700, 0.5)
    const env = this.ctx.createGain()
    env.gain.setValueAtTime(CLICK_LEVEL, now)
    env.gain.setTargetAtTime(0, now, 0.006)
    click.connect(band).connect(env).connect(this.out)
    click.start(now, 0.2, 0.06)
  }

  private band(hz: number, q: number): BiquadFilterNode {
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = q
    return filter
  }
}
