import type { HvacAuxProfile } from './railAcoustics'

const MAX_TONES = 6
/** Level of a 0 dB fan tone against the air noise. */
const TONE_LEVEL = 0.09
/** Contactors after the breaker closes. The first gap is from a train in a neutral zone, the second from a cabin that got its power back. */
const FAN_START_SEC = 0.55
const SECOND_CONTACTOR_SEC = 3.6
/** The recorded compressor waited 107 s. Shortened, so that a rider hears it before the next stop. */
const COMPRESSOR_START_SEC = 8

/** What runs in the air conditioning at `sinceSec` after its power came back. Negative while the power is off. */
export function cabinAirStage(sinceSec: number): { fan: boolean; compressor: boolean } {
  return { fan: sinceSec >= FAN_START_SEC, compressor: sinceSec >= COMPRESSOR_START_SEC }
}

/** Air conditioning in layers: air noise, fan tones that glide with the fan speed, compressor hum and the clicks of the contactors. */
export class CabinAir {
  readonly sources: OscillatorNode[] = []
  private readonly level: GainNode
  private readonly duct: BiquadFilterNode
  private readonly air: BiquadFilterNode
  private readonly airTrim: GainNode
  private readonly tones: { osc: OscillatorNode; gain: GainNode }[] = []
  private powerAt = Infinity
  private started = false
  private clicks = 2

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

  update(profile: HvacAuxProfile, level: number, powered: boolean, now: number): void {
    if (!powered) this.powerAt = Infinity
    else if (this.powerAt === Infinity) {
      // The ride begins with the power on: no contactor, only the fan that runs up.
      this.powerAt = this.started ? now : now - FAN_START_SEC
      this.clicks = this.started ? 0 : 2
      this.started = true
    }
    const since = now - this.powerAt
    const { fan, compressor } = cabinAirStage(since)
    if (this.clicks === 0 && fan || this.clicks === 1 && since >= SECOND_CONTACTOR_SEC) this.contactor(now, this.clicks++)

    const { upSec, downSec } = profile
    const levelSec = !fan ? downSec / 1.5 : since < FAN_START_SEC + 4 * upSec ? upSec : 0.28
    this.level.gain.setTargetAtTime(fan ? level : 0, now, levelSec)
    this.duct.frequency.setTargetAtTime(profile.ductHz, now, 0.25)
    this.air.frequency.setTargetAtTime(profile.airHz, now, 0.25)
    this.airTrim.gain.setTargetAtTime(profile.airTrim, now, 0.25)
    for (let i = 0; i < MAX_TONES; i++) {
      const tone = profile.tones[i]
      const { osc, gain } = this.tones[i]
      const on = tone !== undefined && (i > 0 || compressor)
      if (tone) osc.frequency.setTargetAtTime(fan ? tone[0] : tone[0] * 0.3, now, fan ? upSec : downSec)
      gain.gain.setTargetAtTime(on ? TONE_LEVEL * 10 ** (tone[1] / 20) : 0, now, i > 0 ? 0.3 : 1.4)
    }
  }

  private contactor(now: number, index: number): void {
    const click = this.ctx.createBufferSource()
    click.buffer = this.noiseBuffer
    const band = this.band(index ? 210 : 260, 1.1)
    const env = this.ctx.createGain()
    env.gain.setValueAtTime(0, now)
    env.gain.linearRampToValueAtTime(index ? 0.05 : 0.07, now + 0.003)
    env.gain.exponentialRampToValueAtTime(0.0004, now + 0.09)
    click.connect(band).connect(env).connect(this.out)
    click.start(now, 0.2 + index * 0.31, 0.1)
  }

  private band(hz: number, q: number): BiquadFilterNode {
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = q
    return filter
  }
}
