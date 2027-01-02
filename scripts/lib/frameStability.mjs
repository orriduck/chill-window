export const TARGET_FPS = 60
export const STABILITY_RULES = {
  heldFps: 57,
  hitchMs: 50,
  severeHitchMs: 100,
  held: [[0.99, 4], [0.95, 3], [0.85, 2]],
  p95Ms: [[18, 4], [34, 3], [50, 2]],
  p99Ms: [[34, 4], [50, 3], [67, 2]],
  hitchesPerMin: [[0, 4], [1, 3], [3, 2]],
  /** One frame at 60 fps, and the budget that leaves room for slower machines at their own step. */
  work60Ms: 16.7,
  workBudgetMs: 22.2,
  workMaxMs: [[33, 4], [50, 3], [100, 2]],
  workOverShare: [[0.005, 4], [0.02, 3], [0.05, 2]]
}

const r2 = (v) => Math.round(v * 100) / 100
const pick = (sorted, q) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] : 0)
const step = (v, table, higherIsBetter = false) => {
  for (const [lim, lvl] of table) if (higherIsBetter ? v >= lim : v <= lim) return lvl
  return 1
}

/** Rendered-frame deltas (ms) in time order → frame-time stability of one route segment. */
export function summariseFrames(deltas, rules = STABILITY_RULES) {
  const d = deltas.filter((x) => Number.isFinite(x) && x > 0)
  const sorted = [...d].sort((a, b) => a - b)
  const totalMs = d.reduce((a, b) => a + b, 0)
  const windows = []
  let acc = 0
  let n = 0
  for (const x of d) {
    acc += x
    n++
    if (acc >= 1000) {
      windows.push((n * 1000) / acc)
      acc = 0
      n = 0
    }
  }
  const hitches = d.filter((x) => x > rules.hitchMs)
  const minutes = totalMs / 60000
  return {
    frames: d.length,
    seconds: r2(totalMs / 1000),
    fps: totalMs ? r2((d.length * 1000) / totalMs) : 0,
    heldShare: windows.length ? r2(windows.filter((f) => f >= rules.heldFps).length / windows.length) : 0,
    worstSecondFps: windows.length ? r2(Math.min(...windows)) : 0,
    p50Ms: r2(pick(sorted, 0.5)),
    p95Ms: r2(pick(sorted, 0.95)),
    p99Ms: r2(pick(sorted, 0.99)),
    maxMs: r2(sorted[sorted.length - 1] ?? 0),
    hitches: hitches.length,
    severeHitches: d.filter((x) => x > rules.severeHitchMs).length,
    hitchesPerMin: minutes ? r2(hitches.length / minutes) : 0
  }
}

/** CPU work (ms) of each rendered frame. It shows a spike that the wait for the next screen refresh still hides. */
export function summariseWork(work, rules = STABILITY_RULES) {
  const w = work.filter((x) => Number.isFinite(x)).sort((a, b) => a - b)
  return {
    workP50Ms: r2(pick(w, 0.5)),
    workP99Ms: r2(pick(w, 0.99)),
    workMaxMs: r2(w[w.length - 1] ?? 0),
    workOver60Share: w.length ? Math.round((w.filter((x) => x > rules.work60Ms).length / w.length) * 10000) / 10000 : 0,
    workOverShare: w.length ? Math.round((w.filter((x) => x > rules.workBudgetMs).length / w.length) * 10000) / 10000 : 0
  }
}

/** Level 0-4 of one segment summary, with the check that sets it. */
export function segmentLevel(s, rules = STABILITY_RULES) {
  if (!s.frames) return { level: 0, why: 'no frames recorded' }
  const checks = [
    [step(s.heldShare, rules.held, true), `${Math.round(s.heldShare * 100)} % of seconds at >= ${rules.heldFps} fps`],
    [step(s.p95Ms, rules.p95Ms), `p95 frame ${s.p95Ms} ms`],
    [step(s.p99Ms, rules.p99Ms), `p99 frame ${s.p99Ms} ms`],
    [step(s.hitchesPerMin, rules.hitchesPerMin), `${s.hitches} hitches over ${rules.hitchMs} ms (${s.hitchesPerMin}/min)`]
  ]
  if (s.workMaxMs !== undefined) {
    checks.push([step(s.workMaxMs, rules.workMaxMs), `worst frame ${s.workMaxMs} ms of work`])
    checks.push([step(s.workOverShare, rules.workOverShare), `${r2(s.workOverShare * 100)} % of frames over ${rules.workBudgetMs} ms of work`])
  }
  if (s.severeHitches) checks.push([2, `${s.severeHitches} frames over ${rules.severeHitchMs} ms`])
  return checks.reduce((w, [level, why]) => (level < w.level ? { level, why } : w), { level: 4, why: 'all checks at level 4' })
}
