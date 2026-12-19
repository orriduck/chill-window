import type { SplineSample } from '../WorldSpline'
import { TracksideSignals } from './TracksideSignals'
import { TracksideSigns } from './TracksideSigns'

export interface TracksideContext {
  sampleLocal(s: number): SplineSample
  track2LateralM(s: number): number
  skip(s: number, smp: SplineSample): boolean
}

/** Lineside signals and boards, loaded as a lazy chunk. */
export class Trackside {
  readonly signals = new TracksideSignals()
  readonly signs = new TracksideSigns()
  readonly groups = [this.signals.group, this.signs.group]

  rebuild(minS: number, maxS: number, ctx: TracksideContext): void {
    this.signals.rebuild(minS, maxS, ctx)
    this.signs.rebuild(minS, maxS, ctx)
  }

  dispose(): void {
    this.signals.dispose()
    this.signs.dispose()
  }
}
