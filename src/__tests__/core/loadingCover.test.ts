import { expect, it } from 'vitest'
import { LoadingGate, type LoadingWork } from '../../core/loadingGate'
import { LOADING_SLICE_MS, runSteps, type Steps } from '../../core/slicedWork'

const FRAME_MS = 1000 / 45
const FROM = 4, TO = 100

/** A heavy station: land, then the station, then the towns, then shaders. One step costs 4 ms. */
function loadHeavyStation(cancelAtMs = Infinity) {
  let clock = 0
  const LAND = 2_000, STATION = 1_200, TOWNS = 1_000
  let done = 0, shaders = 20
  const work = function* (): Steps { for (; done < LAND + STATION + TOWNS; done++) { clock += 4; yield } }
  const steps = work(), gate = new LoadingGate(0, FROM, TO), bar: { ms: number; value: number }[] = [], frames: number[] = []
  let built = false, answeredMs = Infinity
  for (;;) {
    const start = clock
    if (clock >= cancelAtMs) { answeredMs = clock; break }
    if (!built) built = runSteps(steps, LOADING_SLICE_MS, () => clock)
    else if (shaders > 0) shaders--
    frames.push(clock - start)
    clock = Math.max(clock, start + FRAME_MS)
    const station = Math.max(0, Math.min(1, (done - LAND) / STATION))
    const left: LoadingWork = {
      station: { pending: station < 1, progress: station },
      scenery: { pending: !built, land: Math.min(1, done / LAND), towns: Math.max(0, (done - LAND - STATION) / TOWNS), work: String(done) },
      shadersPending: shaders, shadersDone: 20 - shaders
    }
    const { complete, progress } = gate.step(clock, left)
    bar.push({ ms: clock, value: progress })
    if (complete) return { bar, frames, answeredMs, left: { built, shaders } }
    if (clock > 600_000) throw Error('The cover never lifts')
  }
  return { bar, frames, answeredMs, left: { built, shaders } }
}

it('keeps the bar moving while a heavy station loads, and is full only when nothing is left to load', () => {
  const { bar, frames, left } = loadHeavyStation()
  expect(left).toEqual({ built: true, shaders: 0 })
  expect(bar.at(-1)!.value).toBe(TO)
  expect(bar.slice(0, -1).every(({ value }) => value < TO)).toBe(true)
  let moved = 0
  for (let i = 1; i < bar.length; i++) {
    expect(bar[i].value).toBeGreaterThanOrEqual(bar[i - 1].value)
    if (bar[i].value > bar[i - 1].value) moved = bar[i].ms
    expect(bar[i].ms - moved).toBeLessThan(3_000)
  }
  expect(Math.max(...frames)).toBeLessThan(50)
})

it('answers Cancel within a frame of work, at any moment of the load', () => {
  for (const at of [500, 6_000, 12_000]) expect(loadHeavyStation(at).answeredMs - at).toBeLessThan(50)
})

it('does not open the cover while anything still loads, and gives up only when nothing moves any more', () => {
  const gate = new LoadingGate(0, FROM, TO)
  const slow = (n: number): LoadingWork => ({ station: { pending: true, progress: 0.5 }, scenery: { pending: true, land: 1, towns: 0, work: String(n) }, shadersPending: 1, shadersDone: 0 })
  let ms = 0
  for (let n = 0; ms < 300_000; n++, ms += 10_000) expect(gate.step(ms, slow(n))).toMatchObject({ complete: false })
  const stuck = gate.step(ms, slow(1e6)).complete
  expect([stuck, gate.step(ms + 60_000, slow(1e6)).complete]).toEqual([false, true])
})
