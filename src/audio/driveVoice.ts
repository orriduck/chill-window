import { DRIVE_LINES, type DriveLines } from './railAcoustics'

/** The motor: one sine for each tone of the inverter and of the motor body, behind the wall of the cabin. */
export class DriveVoice {
  readonly sources: OscillatorNode[] = []
  private readonly level: GainNode
  private readonly walls: BiquadFilterNode[]
  private readonly tones: { osc: OscillatorNode; gain: GainNode }[] = []
  private band = 0

  constructor(ctx: BaseAudioContext, out: AudioNode) {
    this.level = ctx.createGain()
    this.level.gain.value = 0
    // Fourth-order Butterworth. The Q of a low-pass is in dB.
    this.walls = [0.541, 1.307].map((q) => {
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 1200
      filter.Q.value = 20 * Math.log10(q)
      return filter
    })
    this.level.connect(this.walls[0]).connect(this.walls[1]).connect(out)
    for (let i = 0; i < DRIVE_LINES; i++) {
      const gain = ctx.createGain()
      gain.gain.value = 0
      const osc = ctx.createOscillator()
      osc.frequency.value = 500
      osc.connect(gain).connect(this.level)
      osc.start()
      this.sources.push(osc)
      this.tones.push({ osc, gain })
    }
  }

  update(lines: DriveLines, cutoffHz: number, level: number, levelSec: number, now: number): void {
    // A new band is a jump in pitch. A glide between bands would be a chirp.
    const jump = lines.band !== this.band
    this.band = lines.band
    for (let i = 0; i < DRIVE_LINES; i++) {
      const { osc, gain } = this.tones[i]
      if (lines.level[i] > 0) {
        if (jump) osc.frequency.setValueAtTime(lines.hz[i], now)
        else osc.frequency.setTargetAtTime(lines.hz[i], now, 0.03)
      }
      gain.gain.setTargetAtTime(lines.level[i], now, jump ? 0.01 : 0.05)
    }
    for (const wall of this.walls) wall.frequency.setTargetAtTime(cutoffHz, now, 0.18)
    this.level.gain.setTargetAtTime(level, now, levelSec)
  }
}
