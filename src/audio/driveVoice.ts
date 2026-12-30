import { DRIVE_LINES, type DriveLines } from './railAcoustics'

/** One traction or regeneration voice: the switching tones of the inverter, the hum of the motor body and the gear. */
export class DriveVoice {
  readonly sources: OscillatorNode[] = []
  private readonly level: GainNode
  private readonly filter: BiquadFilterNode
  private readonly tones: { osc: OscillatorNode; gain: GainNode }[] = []
  private readonly motor: OscillatorNode
  private readonly gear: OscillatorNode
  private readonly gearGain: GainNode

  constructor(private readonly ctx: BaseAudioContext, out: AudioNode) {
    this.level = this.gain(0)
    this.level.connect(out)
    this.filter = ctx.createBiquadFilter()
    this.filter.type = 'lowpass'
    this.filter.frequency.value = 980
    this.filter.Q.value = 0.58
    this.filter.connect(this.level)
    for (let i = 0; i < DRIVE_LINES; i++) {
      const gain = this.gain(0)
      const osc = this.oscillator('sine', 500)
      osc.connect(gain).connect(this.filter)
      this.tones.push({ osc, gain })
    }
    const body = ctx.createBiquadFilter()
    body.type = 'lowpass'
    body.frequency.value = 320
    this.motor = this.oscillator('triangle', 52)
    this.motor.connect(body).connect(this.gain(0.28)).connect(this.filter)
    this.gearGain = this.gain(0)
    this.gear = this.oscillator('sine', 0)
    this.gear.connect(this.gearGain).connect(this.filter)
  }

  update(lines: DriveLines, motorHz: number, gearHz: number, gearShare: number, filterHz: number, level: number, levelSec: number, now: number): void {
    for (let i = 0; i < DRIVE_LINES; i++) {
      const { osc, gain } = this.tones[i]
      if (lines.level[i] > 0) osc.frequency.setTargetAtTime(lines.hz[i], now, 0.03)
      gain.gain.setTargetAtTime(lines.level[i], now, 0.05)
    }
    this.motor.frequency.setTargetAtTime(motorHz, now, 0.09)
    this.gear.frequency.setTargetAtTime(gearHz, now, 0.14)
    this.gearGain.gain.setTargetAtTime(gearShare, now, 0.18)
    this.filter.frequency.setTargetAtTime(filterHz, now, 0.18)
    this.level.gain.setTargetAtTime(level, now, levelSec)
  }

  private gain(value: number): GainNode {
    const node = this.ctx.createGain()
    node.gain.value = value
    return node
  }

  private oscillator(type: OscillatorType, hz: number): OscillatorNode {
    const osc = this.ctx.createOscillator()
    osc.type = type
    osc.frequency.value = hz
    osc.start()
    this.sources.push(osc)
    return osc
  }
}
