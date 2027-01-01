import type * as THREE from 'three/webgpu'
import { finishSteps, type Steps } from '../../core/slicedWork'
import type { SplineSample } from '../WorldSpline'
import { CatenaryBeams } from './catenaryBeams'
import { TrackDrains } from './TrackDrains'
import { BorderCrossingStructures } from './BorderCrossingStructures'
import { RailwayContinuitySystem, type RailwayContinuityContext } from './RailwayContinuity'
import { TracksideSignals } from './TracksideSignals'
import { TracksideSigns } from './TracksideSigns'
import { UtilityPoles } from './UtilityPoles'

export interface TracksideContext extends RailwayContinuityContext {
  sampleLocal(s: number): SplineSample
  track2LateralM(s: number): number
  skip(s: number, smp: SplineSample): boolean
}

/** Lineside signals, boards, pole lines, border crossing structures, and near-ground railway continuity ribbons, loaded as a lazy chunk. */
export class Trackside {
  readonly signals = new TracksideSignals()
  readonly signs = new TracksideSigns()
  readonly continuity = new RailwayContinuitySystem()
  readonly poles = new UtilityPoles(this.continuity.wireMat)
  readonly beams = new CatenaryBeams()
  readonly drains = new TrackDrains()
  readonly borderStructures = new BorderCrossingStructures()
  readonly groups = [this.signals.group, this.signs.group, this.continuity.group, this.poles.group, this.beams.group, this.drains.group, this.borderStructures.group]

  updateCamera(camera?: THREE.Camera): void {
    this.continuity.updateCamera(camera)
  }

  rebuild(minS: number, maxS: number, ctx: TracksideContext, centerS = (minS + maxS) * 0.5): void {
    finishSteps(this.rebuildSteps(minS, maxS, ctx, centerS))()
  }

  /** Builds out of view. Nothing changes on the screen before the function that this returns is called. */
  *rebuildSteps(minS: number, maxS: number, ctx: TracksideContext, centerS: number): Steps<() => void> {
    const show = [
      yield* this.signals.rebuildSteps(minS, maxS, ctx),
      yield* this.signs.rebuildSteps(minS, maxS, ctx),
      yield* this.continuity.rebuildSteps(centerS, ctx, minS),
      yield* this.poles.rebuildSteps(centerS, ctx),
      yield* this.beams.rebuildSteps(centerS, ctx),
      yield* this.drains.rebuildSteps(centerS, ctx),
      yield* this.borderStructures.rebuildSteps(minS, maxS, ctx)
    ]
    return () => { for (const f of show) f() }
  }

  dispose(): void {
    this.signals.dispose()
    this.signs.dispose()
    this.poles.dispose()
    this.beams.dispose()
    this.drains.dispose()
    this.continuity.dispose()
    this.borderStructures.dispose()
  }
}
