/**
 * Finds a place of the game on the real map.
 *
 * The game keeps its scenery as metres along the line and metres beside it, and past the stations the bends of its line are
 * simplified. So the map is brought to the same two numbers: a track of the map is followed through the place, every street of
 * the map gets its metres along and beside that track, and the streets of the game slide along it until they lie on the real ones.
 */
const SAMPLE_M = 8
const CELL_M = 4
const FAR_M = 20
const SHIFT_M = 1_500
const SHIFT_STEP_M = 4
const ASIDE_M = 32
/** A track goes on over a joint of two ways when it turns less than this. */
const STRAIGHT = Math.cos((20 * Math.PI) / 180)
const ALONG = Math.cos((40 * Math.PI) / 180)
const SEED_M = 450
const TRACKS = 14
/** A street of the game this near to one of the map is the same street. */
const SAME_M = 3
const OK_SHARE = 0.4
const OK_SAMPLES = 25

const unit = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], n = Math.hypot(x, y) || 1; return [x / n, y / n] }

/** A line that is asked for metres along and beside it, and back. Its points are [east, north]. */
export function chainOf(points) {
  const p = points.filter((q, i) => !i || Math.hypot(q[0] - points[i - 1][0], q[1] - points[i - 1][1]) > 0.05), at = [0]
  for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]))
  return {
    lengthM: at.at(-1),
    project([x, y]) {
      let best = { d: Infinity }
      for (let i = 1; i < p.length; i++) {
        const [a, b] = [p[i - 1], p[i]], dx = b[0] - a[0], dy = b[1] - a[1], n = dx * dx + dy * dy, t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / n)), ex = x - a[0] - dx * t, ey = y - a[1] - dy * t, d = ex * ex + ey * ey
        if (d < best.d) best = { d, i, t, left: Math.sign(dx * ey - dy * ex) || 1 }
      }
      return [at[best.i - 1] + (at[best.i] - at[best.i - 1]) * best.t, best.left * Math.sqrt(best.d)]
    },
    point(along, left = 0) {
      const v = Math.min(at.at(-1), Math.max(0, along))
      let lo = 1, hi = p.length - 1
      while (lo < hi) { const k = (lo + hi) >> 1; if (at[k] < v) lo = k + 1; else hi = k }
      const [ux, uy] = unit(p[lo - 1], p[lo]), t = v - at[lo - 1]
      return [p[lo - 1][0] + ux * t - uy * left, p[lo - 1][1] + uy * t + ux * left]
    },
    heading(along) { const [a, b] = [this.point(along - 5), this.point(along + 5)]; return Math.atan2(b[0] - a[0], b[1] - a[1]) }
  }
}

/** The tracks of the map that pass the rough place in the direction of the line, the nearest first. */
export function tracksThrough(ways, rough) {
  const dir = [Math.sin(rough.bearing), Math.cos(rough.bearing)], ends = new Map(), seeds = []
  for (const w of ways) for (const n of [w.nodes[0], w.nodes.at(-1)]) ends.set(n, [...(ends.get(n) ?? []), w])
  for (const w of ways) {
    let best = null
    for (let i = 1; i < w.points.length; i++) {
      const u = unit(w.points[i - 1], w.points[i]), along = u[0] * dir[0] + u[1] * dir[1]
      if (Math.abs(along) < ALONG) continue
      const chain = chainOf([w.points[i - 1], w.points[i]]), [, left] = chain.project([0, 0]), d = Math.abs(left)
      if (d < (best?.d ?? SEED_M)) best = { d, way: w, back: along < 0 }
    }
    if (best) seeds.push(best)
  }
  const main = seeds.filter((s) => !s.way.service), used = new Set(), out = []
  for (const seed of (main.length ? main : seeds).sort((a, b) => a.d - b.d)) {
    if (used.has(seed.way.id) || out.length >= TRACKS) continue
    let points = seed.back ? [...seed.way.points].reverse() : seed.way.points, [first, last] = seed.back ? [seed.way.nodes.at(-1), seed.way.nodes[0]] : [seed.way.nodes[0], seed.way.nodes.at(-1)]
    const own = new Set([seed.way.id])
    for (const forward of [true, false]) for (;;) {
      const node = forward ? last : first, u = forward ? unit(points.at(-2), points.at(-1)) : unit(points[1], points[0])
      const next = (ends.get(node) ?? []).filter((w) => !own.has(w.id)).map((w) => {
        const p = w.nodes[0] === node ? w.points : [...w.points].reverse(), v = unit(p[0], p[1])
        return { w, p, turn: u[0] * v[0] + u[1] * v[1] - (w.service ? 0.02 : 0) }
      }).sort((a, b) => b.turn - a.turn)[0]
      if (!next || next.turn < STRAIGHT) break
      own.add(next.w.id)
      const end = next.w.nodes[0] === node ? next.w.nodes.at(-1) : next.w.nodes[0]
      if (forward) { points = [...points, ...next.p.slice(1)]; last = end } else { points = [...next.p.slice(1).reverse(), ...points]; first = end }
    }
    own.forEach((id) => used.add(id))
    out.push(chainOf(points))
  }
  return out
}

const samples = (lines) => lines.flatMap((p) => p.slice(1).flatMap((b, i) => {
  const a = p[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / SAMPLE_M))
  return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * (k + 0.5)) / n, a[1] + ((b[1] - a[1]) * (k + 0.5)) / n])
}))

/** The nearest point of a set of lines, from a grid of their pieces. */
export function nearestOn(lines, far = FAR_M) {
  const cells = new Map()
  lines.forEach((p, line) => {
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]]
      for (let x = Math.floor(Math.min(a[0], b[0]) / far) - 1; x <= Math.floor(Math.max(a[0], b[0]) / far) + 1; x++) for (let y = Math.floor(Math.min(a[1], b[1]) / far) - 1; y <= Math.floor(Math.max(a[1], b[1]) / far) + 1; y++) {
        const key = `${x},${y}`, list = cells.get(key)
        if (list) list.push([a, b, line])
        else cells.set(key, [[a, b, line]])
      }
    }
  })
  return ([x, y], ok = null) => {
    let best = null
    for (const [a, b, line] of cells.get(`${Math.floor(x / far)},${Math.floor(y / far)}`) ?? []) {
      if (ok && !ok(line, a, b)) continue
      const dx = b[0] - a[0], dy = b[1] - a[1], n = dx * dx + dy * dy, t = n ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / n)) : 0
      const px = a[0] + dx * t, py = a[1] + dy * t, d = Math.hypot(x - px, y - py)
      if (d <= far && (!best || d < best.d)) best = { d, x: px, y: py, line }
    }
    return best
  }
}

const thin = (list, most) => (list.length <= most ? list : list.filter((_, i) => i % Math.ceil(list.length / most) === 0))

/**
 * `streets` are lines [along, left] of the game round the place, `mapStreets` lines [east, north] round the rough place,
 * `tracks` the chains of tracksThrough. The answer turns points of the map into points of the plan and back.
 */
export function fitMap(streets, mapStreets, tracks) {
  const own = samples(streets), few = thin(own, 260)
  let best = null
  for (const chain of tracks) {
    const zero = chain.project([0, 0])[0], lines = mapStreets.map((p) => p.map((q) => { const [a, l] = chain.project(q); return [a - zero, l] })), at = nearestOn(lines), kept = new Map()
    const far = (x, y) => {
      const i = Math.round(x / CELL_M), j = Math.round(y / CELL_M), key = i * 100_003 + j
      let d = kept.get(key)
      if (d === undefined) kept.set(key, (d = at([i * CELL_M, j * CELL_M])?.d ?? FAR_M))
      return d
    }
    let mine = { chain, zero, at, a: 0, l: 0, ka: 0, kl: 0, c: Infinity }
    if (few.length) for (let a = -SHIFT_M; a <= SHIFT_M; a += SHIFT_STEP_M) for (let l = -ASIDE_M; l <= ASIDE_M; l += 4) {
      let sum = Math.abs(a) * 2e-3 + Math.abs(l) * 0.02
      for (const q of few) sum += far(q[0] + a, q[1] + l) / few.length
      if (sum < mine.c) mine = { ...mine, a, l, c: sum }
    }
    if (!best || mine.c < best.c) best = mine
  }
  if (!best) throw new Error('The map has no track through this place')
  const move = (q) => [q[0] * (1 + best.ka) + best.a, q[1] + best.l + q[0] * best.kl]
  for (let round = 0; round < 20; round++) {
    const reach = round < 6 ? 12 : round < 13 ? 6 : 3, m = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0])
    for (const q of own) {
      const p = move(q), hit = best.at(p)
      if (!hit || hit.d > reach || hit.d < 1e-6) continue
      const nx = (hit.x - p[0]) / hit.d, ny = (hit.y - p[1]) / hit.d, w = 1 / Math.max(0.5, hit.d), row = [nx, ny, (nx * q[0]) / 100, (ny * q[0]) / 100, hit.d]
      for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) m[i][j] += w * row[i] * row[j]
    }
    ;[1e-3, 1e-3, own.length * 0.02, own.length * 0.02].forEach((v, i) => { m[i][i] += v + 1e-3 })
    const step = solve(m)
    if (!step.every(Number.isFinite)) break
    best = { ...best, a: best.a + step[0], l: best.l + step[1], ka: best.ka + step[2] / 100, kl: best.kl + step[3] / 100 }
  }
  const off = own.map((q) => best.at(move(q))?.d ?? FAR_M).sort((a, b) => a - b), same = off.filter((d) => d <= SAME_M), share = off.length ? same.length / off.length : 0, { chain, zero } = best
  return {
    spreadM: off[Math.floor(off.length * 0.8)] ?? FAR_M, alongM: best.a, asideM: best.l, medianM: same.length ? same[same.length >> 1] : null, share, streets: streets.length, ok: own.length >= OK_SAMPLES && share >= OK_SHARE, bearing: chain.heading(zero + best.a),
    toPlan: (p) => { const [a, l] = chain.project(p), x = (a - zero - best.a) / (1 + best.ka); return [x, l - best.l - x * best.kl] },
    toEast: (q) => { const [a, l] = move(q); return chain.point(zero + a, l) }
  }
}

/**
 * Where the game keeps the true shape of its streets, the map only has to be moved and turned. `bent` is the answer of fitMap
 * and gives the start; `toPicture` and `fromPicture` turn points of the plan into metres with straight axes and back.
 * Null where the bent fit lies nearer.
 */
export function fitStiff(streets, mapStreets, bent, { toPicture, fromPicture }) {
  const own = samples(streets), from = own.map(toPicture), at = nearestOn(mapStreets)
  let to = own.map(bent.toEast), turn = null
  for (let round = 0; round < 40; round++) {
    const reach = round < 10 ? 12 : round < 25 ? 6 : 3, pairs = to.map((p, i) => { const hit = at(p); return hit && hit.d < reach ? [from[i], [hit.x, hit.y]] : null }).filter(Boolean)
    if (pairs.length < OK_SAMPLES) return null
    const mean = (k, j) => pairs.reduce((sum, pair) => sum + pair[k][j], 0) / pairs.length, [ux, uy, vx, vy] = [mean(0, 0), mean(0, 1), mean(1, 0), mean(1, 1)]
    const [straight, mirrored] = [1, -1].map((side) => {
      let c = 0, s = 0
      for (const [u, v] of pairs) { const x = u[0] - ux, y = (u[1] - uy) * side, X = v[0] - vx, Y = v[1] - vy; c += x * X + y * Y; s += x * Y - y * X }
      const n = Math.hypot(c, s) || 1
      return { side, n, c: c / n, s: s / n, ux, uy, vx, vy }
    })
    turn = straight.n >= mirrored.n ? straight : mirrored
    to = from.map((p) => stiff(turn, p))
  }
  const off = to.map((p) => at(p)?.d ?? FAR_M).sort((a, b) => a - b), same = off.filter((d) => d <= SAME_M), share = same.length / off.length, spreadM = off[Math.floor(off.length * 0.8)]
  if (spreadM >= bent.spreadM) return null
  return {
    ...bent, spreadM, share, medianM: same[same.length >> 1] ?? null, ok: own.length >= OK_SAMPLES && share >= OK_SHARE,
    toEast: (q) => stiff(turn, toPicture(q)),
    toPlan: ([e, n]) => { const X = e - turn.vx, Y = n - turn.vy; return fromPicture([turn.ux + X * turn.c + Y * turn.s, turn.uy + (Y * turn.c - X * turn.s) * turn.side]) }
  }
}

const stiff = (t, [a, b]) => { const x = a - t.ux, y = (b - t.uy) * t.side; return [t.vx + x * t.c - y * t.s, t.vy + x * t.s + y * t.c] }

function solve(m) {
  const n = m.length
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const f = m[j][i] / m[i][i]; for (let k = i; k <= n; k++) m[j][k] -= f * m[i][k] }
  const x = Array(n).fill(0)
  for (let i = n - 1; i >= 0; i--) x[i] = (m[i][n] - m[i].slice(i + 1, n).reduce((t, v, k) => t + v * x[i + 1 + k], 0)) / m[i][i]
  return x
}
