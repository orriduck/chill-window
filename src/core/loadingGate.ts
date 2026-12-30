/** What the loading cover waits for. Nothing may load behind an open cover. */
export interface LoadingWork {
  /** The station near the train: files, geometry and shaders. */
  station: { pending: boolean; progress: number }
  /** Land, trees, houses of the line and tracks. */
  scenery: { pending: boolean; land: number; towns: number; work: string }
  shadersPending: number
  shadersDone: number
}

/** With no piece of work done for this long (a dead network), the cover lifts on the simple forms. */
export const LOADING_STALL_MS = 45_000
/** The bar goes on this fast while one long piece is in work, up to `CREEP_AHEAD` over the true share. */
const CREEP_PER_S = 1.5
const CREEP_AHEAD = 12

/** Decides when a place is complete, and how full the bar is. The bar never goes back and shows 100 only when all is there. */
export class LoadingGate {
  private work = ''
  private movedMs: number
  private lastMs: number
  private shown: number

  constructor(startMs: number, private readonly from: number, private readonly to: number) {
    this.movedMs = this.lastMs = startMs
    this.shown = from
  }

  step(now: number, { station, scenery, shadersPending, shadersDone }: LoadingWork): { complete: boolean; progress: number } {
    const work = `${station.pending}:${station.progress}:${scenery.work}:${shadersPending}:${shadersDone}`
    if (work !== this.work) {
      this.work = work
      this.movedMs = now
    }
    const complete = (!station.pending && !scenery.pending && shadersPending === 0) || now - this.movedMs > LOADING_STALL_MS
    const share = scenery.land * 0.3 + (scenery.land < 1 ? 0 : station.pending ? station.progress * 0.3 : scenery.pending ? 0.3 + scenery.towns * 0.35 : 0.65)
    const real = this.from + (this.to - this.from) * share
    const creep = Math.min(this.shown + (CREEP_PER_S * Math.max(0, now - this.lastMs)) / 1000, real + CREEP_AHEAD)
    this.lastMs = now
    this.shown = Math.min(this.to, Math.max(this.shown, real, creep))
    return { complete, progress: complete ? this.to : Math.floor(this.shown) }
  }
}
