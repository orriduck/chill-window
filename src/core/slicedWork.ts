/** Work cut into steps. Behind the loading cover a few steps run in each frame, elsewhere all of them at once. */
export type Steps<T = void> = Generator<void, T, void>

/** One frame of loading work. It stays under the 50 ms of a long task, so that the bar moves and Cancel answers. */
export const LOADING_SLICE_MS = 30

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
