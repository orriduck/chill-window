import type * as THREE from 'three/webgpu'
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
    this.signals.rebuild(minS, maxS, ctx)
    this.signs.rebuild(minS, maxS, ctx)
    this.continuity.rebuild(centerS, ctx, minS)
    this.poles.rebuild(centerS, ctx)
    this.beams.rebuild(centerS, ctx)
    this.drains.rebuild(centerS, ctx)
    this.borderStructures.rebuild(minS, maxS, ctx)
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
