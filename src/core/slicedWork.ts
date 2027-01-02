/** Work cut into steps. Behind the loading cover a few steps run in each frame, elsewhere all of them at once. */
export type Steps<T = void> = Generator<void, T, void>

/** One frame of loading work. It stays under the 50 ms of a long task, so that the bar moves and Cancel answers. */
export const LOADING_SLICE_MS = 30

/** The time budgets below and in the scenery systems are made for a frame of this length. */
const BUDGET_FRAME_MS = 1000 / 45
let frameShare = 1

/** A shorter frame does less scenery work, and there are more of them: the work of a second stays the same. */
export const setFrameMs = (ms: number): void => { frameShare = Math.min(1, ms / BUDGET_FRAME_MS) }
export const liveMs = (budgetMs: number): number => budgetMs * frameShare

/** Scenery work of one frame on a ride. It leaves most of the time to the train and the picture. */
export const FRAME_WORK_MS = 6

/**
 * Time for work that can wait, in a frame where other scenery work took `usedMs`. `due` goes from 0 to 1 as the place comes near
 * where the work must be done: the share grows with it, so the work never starves.
 */
export const spareMs = (usedMs: number, due: number): number => Math.max(liveMs(FRAME_WORK_MS) - usedMs, liveMs(1 + 3 * due))

export function finishSteps<T>(steps: Steps<T>): T {
  for (;;) {
    const r = steps.next()
    if (r.done) return r.value
  }
}

/** Runs steps for `budgetMs`, at least one. True once the work is done. */
export function runSteps(steps: Steps<unknown>, budgetMs: number, now: () => number = () => performance.now()): boolean {
  const end = now() + budgetMs
  do if (steps.next().done) return true
  while (now() < end)
  return false
}

/** Ends the current task, so that a long start-up does not hold the page. */
export const breathe = (): Promise<void> => new Promise((done) => setTimeout(done, 0))
