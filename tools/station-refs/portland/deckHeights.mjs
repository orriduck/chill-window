/** Heights of decks and ramps from the point cloud (roadDecks.mjs, sideRails.mjs). */
const STEP_M = 4
/** A cell of the cloud counts this far beside the middle of a way. */
const ACROSS_M = 2
const BED_STEP_M = 10, BED_NEAR_M = 60, BED_GAP_M = 2_500
/** Steepest step of a deck between two samples, and the cost of a height that the map does not expect. */
const GRADE = 0.09, OFF_GRADE = 1.5, NO_POINT = 0.5, AS_LAND = 0.25, WRONG_TIER = 1.5

export const hypot = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const median = (v) => [...v].sort((a, b) => a - b)[v.length >> 1]
export const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length

/** The heights that the cloud has at a place, by what it takes them for. `read(along, across)` gives its cells round the place. */
export function heightsAt(read, far = ACROSS_M) {
  const cells = []
  for (let a = -far; a <= far; a++) for (let l = -far; l <= far; l++) { const v = read(a, l); if (v) cells.push(v) }
  const of = (key) => { const v = cells.map((c) => c[key]).filter(Number.isFinite); return v.length >= 5 ? median(v) : null }
  return [['deck', of('deck')], ['low', of('low')], ['land', of('land')]].filter(([, y]) => y !== null)
}

/** The lower deck of a viaduct with two decks. From above the cloud sees only the upper one. A short stretch below it runs on straight; on a long one the lower deck lies this far below (estimated). */
const TIER_M = 7.5, TIER_LEAST_M = 4.5, TIER_LONG_M = 100, TIER_OVER_BED_M = 12, TIER_ASIDE_M = 12, TIER_SIDE_M = 2, TIER_GAP_M = 80, SAME_DECK_M = 0.7
/**
 * Marks a sample of the way `w` where the cloud shows the bridge `o` above it. `m` is the nearest point of `o`. Two ways that part from one point
 * lie side by side, and so may two that are as far apart as they are wide: `threadDecks` closes short gaps between covered stretches.
 */
export function coverDeck(s, w, over, around, bedY) {
  const top = (list) => Math.max(...list.map(([, y]) => y)), high = top(s.heights)
  // A lower one has no room for a second deck below it.
  if (!(high - bedY > TIER_OVER_BED_M)) return
  for (const { o, m } of over) {
    if (!o.bridge || o.level <= w.level || m.d > TIER_ASIDE_M || [o.points[0], o.points.at(-1)].some((p) => [w.points[0], w.points.at(-1)].some((q) => hypot(p, q) < 0.5))) continue
    if (Math.abs(top(heightsAt((a, l) => around([m.at[0] + a, m.at[1] + l]))) - high) > SAME_DECK_M) continue
    s.tier = high - TIER_M
    if (m.d < (o.widthM + w.widthM) / 2 + TIER_SIDE_M) s.covered = true
  }
}
/** `thread`, with the lower decks of `coverDeck`. */
export function threadDecks(samples, ...rest) {
  const sure = samples.filter((s) => s.covered), all = samples.map((s) => {
    if (s.tier === undefined || !(s.covered || (sure.some((c) => c.run < s.run && s.run - c.run < TIER_GAP_M) && sure.some((c) => c.run > s.run && c.run - s.run < TIER_GAP_M)))) return s
    return { ...s, hidden: true, under: true, heights: s.heights.filter(([kind, y]) => kind === 'low' && y < s.tier + TIER_M - TIER_LEAST_M) }
  })
  for (let i = 0, k; i < all.length; i = k + 1) {
    for (k = i; all[k]?.hidden; k++);
    if (k > i && (i === 0 || k === all.length || all[k].run - all[i - 1].run > TIER_LONG_M)) for (const s of all.slice(i, k)) s.heights.push(['low', s.tier])
  }
  return thread(all, ...rest)
}

/** Height of the bed of the line itself by metres along it. Under a cover it runs on straight. */
export class Bed {
  #at = new Map()
  /** `read(along, across)` gives the cells round the line at a place. */
  add(from, to, read) {
    for (let past = Math.round(from / BED_STEP_M) * BED_STEP_M; past <= to; past += BED_STEP_M) {
      const land = [-2, 0, 2].flatMap((d) => [-2, 0, 2].map((l) => read(past + d, l)?.land)).filter(Number.isFinite)
      if (land.length > 2) this.#at.set(past, median(land))
    }
    this.rows = [...this.#at].sort((a, b) => a[0] - b[0])
  }
  get size() { return this.#at.size }
  height(past) {
    const near = this.rows.filter(([p]) => Math.abs(p - past) <= BED_NEAR_M)
    if (near.length > 4) return median(near.map(([, y]) => y))
    const a = this.rows.findLast(([p]) => p <= past), b = this.rows.find(([p]) => p > past)
    return a && b && b[0] - a[0] < BED_GAP_M ? a[1] + ((b[1] - a[1]) * (past - a[0])) / (b[0] - a[0]) : NaN
  }
}

/** Points of a line every few metres, each with the next one. */
export function sampled(points) {
  const out = []
  let run = 0
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], len = hypot(a, b), n = Math.max(1, Math.ceil(len / STEP_M))
    for (let k = i === 1 ? 0 : 1; k <= n; k++) { const u = k / n; out.push({ at: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], ahead: [a[0] + (b[0] - a[0]) * (u + 0.1), a[1] + (b[1] - a[1]) * (u + 0.1)], run: run + len * u }) }
    run += len
  }
  return out
}
export function nearest(points, q) {
  let best = null
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(q[0] - a[0] - dx * t, q[1] - a[1] - dy * t)
    if (!best || d < best.d) best = { d, turn: Math.atan2(dy, dx), at: [a[0] + dx * t, a[1] + dy * t] }
  }
  return best
}
/** The smoothest way through the heights that the cloud has along a way. `cost` of a sample says how little each kind fits there. */
export function thread(samples, [first, last] = [null, null], grade = GRADE, firm = false) {
  const all = samples.map((s, i) => {
    const list = (s.heights ?? []).map(([kind, y]) => ({ y, cost: s.cost ? s.cost[kind] : kind === 'land' ? AS_LAND : s.under === (kind === 'low') || !s.heights.some(([k]) => k === 'low') ? 0 : WRONG_TIER }))
    for (const [want, here] of [[first, i === 0], [last, i === samples.length - 1]]) if (here && want !== null && want !== undefined) for (const c of list) c.cost += Math.abs(c.y - want) * 2
    // `firm`: where the cloud has no height at an end, the way that meets it there has one.
    const met = !firm ? null : i === 0 ? first : i === samples.length - 1 ? last : null
    return [...list, { y: Number.isFinite(met) ? met : null, cost: NO_POINT }]
  })
  // `y` null keeps the height of the sample before.
  let states = all[0].map((c) => ({ y: c.y, cost: c.cost, path: [c.y] }))
  for (let i = 1; i < all.length; i++) {
    const step = Math.max(1, samples[i].run - samples[i - 1].run)
    states = all[i].map((c) => {
      let best = null
      for (const s of states) {
        const y = c.y ?? s.y, cost = s.cost + c.cost + (s.y === null || c.y === null ? 0 : Math.max(0, Math.abs(c.y - s.y) - grade * step - 0.15) * OFF_GRADE)
        if (!best || cost < best.cost) best = { y, cost, from: s, own: c.y }
      }
      return { y: best.y, cost: best.cost, path: [...best.from.path, best.own] }
    })
  }
  const path = states.sort((a, b) => a.cost - b.cost)[0].path, seen = path.map((y, i) => [i, y]).filter(([, y]) => y !== null)
  return path.map((y, i) => {
    if (y !== null) return y
    const a = seen.findLast(([k]) => k < i), b = seen.find(([k]) => k > i)
    return a && b ? a[1] + ((b[1] - a[1]) * (samples[i].run - samples[a[0]].run)) / (samples[b[0]].run - samples[a[0]].run || 1) : (a ?? b)?.[1] ?? NaN
  })
}
