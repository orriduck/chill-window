/** Cuts in a surveyed ground mesh: `v` holds [along, left, height] of the corners, `t` the triangles, `k` the kind of each triangle. */
export interface GroundMesh { v: number[]; t: number[]; k: string }
type P3 = [number, number, number]
type Row = [number, number, number, number, number, number]

/** Land may stand this much over its own height at the top of a wall. */
const LAND_STEP_M = 0.3
/** A bridge hides a wall from the survey over this length. */
const WALL_GAP_M = 16
const NOSE_M = 11
/** A lower wall is a kerb. It needs no closing, and it holds a bank only where the land behind stands over its top. */
const BANK_M = 4
const BEHIND_M = 7
/** The land beside a wall stays under the top of this wall. */
const VERGE_M = 3
/** Land this near a wall belongs to its foot. */
const WALL_FOOT_M = 0.2
const EVEN_M = 14
const BANK_REACH_M = 14
const SMOOTH_M = 4
const FLAT_SHARE = 0.6

const wallRows = (wall: readonly number[]): Row[] => Array.from({ length: Math.floor(wall.length / 6) }, (_, i) => wall.slice(i * 6, i * 6 + 6) as Row)

const near = (box: readonly number[], p: P3[]) =>
  Math.min(p[0][0], p[1][0], p[2][0]) <= box[2] && Math.max(p[0][0], p[1][0], p[2][0]) >= box[0] &&
  Math.min(p[0][1], p[1][1], p[2][1]) <= box[3] && Math.max(p[0][1], p[1][1], p[2][1]) >= box[1]

/** Rebuilds the triangles that meet `box`. `replace` returns the polygons that take the place of one triangle, or null to keep it. */
function rebuild(mesh: GroundMesh, box: readonly number[], replace: (p: P3[]) => P3[][] | null): GroundMesh {
  const v = [...mesh.v], t: number[] = [], k: string[] = [], made = new Map<string, number>()
  const id = (p: P3) => {
    const key = p.map((c) => Math.round(c * 200)).join()
    if (!made.has(key)) { made.set(key, v.length / 3); v.push(...p) }
    return made.get(key)!
  }
  for (let i = 0; i < mesh.t.length; i += 3) {
    const ids = mesh.t.slice(i, i + 3), p = ids.map((c) => mesh.v.slice(c * 3, c * 3 + 3) as P3), parts = near(box, p) ? replace(p) : null
    if (!parts) { t.push(...ids); k.push(mesh.k[i / 3]); continue }
    const own = (q: P3) => { const j = p.indexOf(q); return j < 0 ? id(q) : ids[j] }
    for (const part of parts) for (let j = 2; j < part.length; j++) { t.push(own(part[0]), own(part[j - 1]), own(part[j])); k.push(mesh.k[i / 3]) }
  }
  return { v, t, k: k.join('') }
}

/** Takes the land out of a convex plot, so that a bore can lie in it. */
export function cutHole(mesh: GroundMesh, plot: readonly (readonly [number, number])[]): GroundMesh {
  const turn = plot.reduce((sum, [a, l], i) => { const [b, m] = plot[(i + 1) % plot.length]; return sum + a * m - b * l }, 0) < 0 ? -1 : 1
  const box = [0, 1].map((c) => Math.min(...plot.map((p) => p[c]))).concat([0, 1].map((c) => Math.max(...plot.map((p) => p[c]))))
  return rebuild(mesh, box, (corners) => {
    let rest = corners
    const parts: P3[][] = []
    for (let e = 0; e < plot.length && rest.length > 2; e++) {
      const [a, l] = plot[e], [b, m] = plot[(e + 1) % plot.length]
      const inside = (p: P3) => ((b - a) * (p[1] - l) - (m - l) * (p[0] - a)) * turn
      const out: P3[] = [], kept: P3[] = []
      rest.forEach((p, i) => {
        const q = rest[(i + 1) % rest.length], f = inside(p), g = inside(q)
        ;(f >= 0 ? kept : out).push(p)
        if ((f >= 0) !== (g >= 0)) {
          const u = f / (f - g), x = p.map((c, j) => c + (q[j] - c) * u) as P3
          kept.push(x); out.push(x)
        }
      })
      if (out.length > 2) parts.push(out)
      rest = kept
    }
    return rest.length > 2 ? parts : null
  })
}

/** Parts the land at a retaining wall, or its triangles climb through the wall and show as teeth. `wall`: rows of [along, left, foot, top, normal to the high side]. */
export function cutStep(mesh: GroundMesh, wall: readonly number[]): GroundMesh {
  const rows = wallRows(wall)
  const box = [0, 1].map((c) => Math.min(...rows.map((r) => r[c]))).concat([0, 1].map((c) => Math.max(...rows.map((r) => r[c]))))
  const cross = (p: P3, q: P3) => {
    for (let i = 1; i < rows.length; i++) {
      const [a, b] = [rows[i - 1], rows[i]], du = q[0] - p[0], dv = q[1] - p[1], eu = b[0] - a[0], ev = b[1] - a[1], det = du * ev - dv * eu
      if (Math.abs(det) < 1e-9) continue
      const u = ((a[0] - p[0]) * ev - (a[1] - p[1]) * eu) / det, w = ((a[0] - p[0]) * dv - (a[1] - p[1]) * du) / det
      if (u < 0 || u > 1 || w < 0 || w > 1) continue
      const at = (c: number) => a[c] + (b[c] - a[c]) * w
      return { a: at(0), l: at(1), foot: at(2) - 0.12, top: at(3) - 0.05, na: at(4), nl: at(5) }
    }
    return null
  }
  return rebuild(mesh, box, (p) => {
    const cuts = p.map((q, i) => cross(q, p[(i + 1) % 3])), lone = cuts.findIndex((c, i) => c && cuts[(i + 2) % 3])
    if (lone < 0 || cuts[(lone + 1) % 3]) return null
    const tip = p[lone], [x, y] = [cuts[lone]!, cuts[(lone + 2) % 3]!], high = (tip[0] - x.a) * x.na + (tip[1] - x.l) * x.nl > 0
    const land = Math.max(...(high ? [tip] : p.filter((q) => q !== tip)).map((q) => q[2])) + LAND_STEP_M
    const at = (c: typeof x, up: boolean): P3 => [c.a, c.l, up ? Math.min(c.top, land) : c.foot]
    return [[tip, at(x, high), at(y, high)], [at(x, !high), p[(lone + 1) % 3], p[(lone + 2) % 3], at(y, !high)]]
  })
}

/** The survey loses a wall under a bridge. Closes the gap between two ends that face each other, and the nose of a bank where one of its two walls stops. */
export function closeWalls(walls: readonly number[][]): number[][] {
  const ends = walls.flatMap((wall) => {
    const rows = wallRows(wall)
    return rows.length < 2 ? [] : [[rows[0], rows[1]], [rows.at(-1)!, rows.at(-2)!]].map(([at, next]) => {
      const m = Math.hypot(at[0] - next[0], at[1] - next[1]) || 1
      return { wall, at, out: [(at[0] - next[0]) / m, (at[1] - next[1]) / m], used: at[3] - at[2] < BANK_M }
    })
  })
  type End = (typeof ends)[number]
  const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1], normal = (e: End) => e.at.slice(4)
  const step = (e: End, f: End) => [f.at[0] - e.at[0], f.at[1] - e.at[1]], gap = (e: End, f: End) => Math.hypot(...step(e, f))
  for (const e of ends) e.used ||= ends.some((f) => f.wall !== e.wall && gap(e, f) < 1.5)
  const pairs = ends.flatMap((e, i) => ends.slice(i + 1).filter((f) => f.wall !== e.wall && gap(e, f) < WALL_GAP_M).map((f) => [e, f] as const)).sort((a, b) => gap(...a) - gap(...b))
  const made: number[][] = []
  for (const [e, f] of pairs) {
    const m = gap(e, f)
    if (e.used || f.used || dot(e.out, f.out) > -0.9 || dot(normal(e), normal(f)) < 0.9 || dot(step(e, f), e.out) < m * 0.95) continue
    e.used = f.used = true
    made.push([...e.at, ...f.at.slice(0, 4), ...normal(e), 1])
  }
  const lines = [...walls, ...made].map(wallRows)
  for (const e of ends) {
    if (e.used) continue
    let other: Row | null = null, m = NOSE_M
    for (const rows of lines) for (let i = 1; i < rows.length; i++) {
      const [p, q] = [rows[i - 1], rows[i]], u = q[0] - p[0], w = q[1] - p[1], f = ((e.at[0] - p[0]) * u + (e.at[1] - p[1]) * w) / (u * u + w * w || 1)
      if (f < 0 || f > 1 || dot(normal(e), p.slice(4)) > -0.9) continue
      const at = p.map((c, k) => c + (q[k] - c) * f) as Row, v = [at[0] - e.at[0], at[1] - e.at[1]], off = Math.hypot(...v)
      if (off < m && off > 1.5 && at[3] - at[2] > BANK_M && dot(v, normal(e)) > off / 2) { m = off; other = at }
    }
    if (other) made.push([...e.at.slice(0, 4), -e.out[0], -e.out[1], ...other.slice(0, 4), -e.out[0], -e.out[1], 1])
  }
  return made
}

/** Whether the way from `[a, l]` to `[b, m]` crosses a wall. */
const crosses = (r: Row[], a: number, l: number, b: number, m: number): boolean => r.some((q, i) => {
  if (!i) return false
  const p = r[i - 1], side = (x: number, y: number) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]), across = (x: Row) => (b - a) * (x[1] - l) - (m - l) * (x[0] - a)
  return side(a, l) * side(b, m) < 0 && across(p) * across(q) < 0
})

/** The place on a wall that lies in front of `[a, l]`, when that point is on the high side and at most `reach` behind. */
function behind(rows: Row[], a: number, l: number, reach: number): { off: number; run: number; foot: number; top: number; a: number; l: number } | null {
  let run = 0, best: ReturnType<typeof behind> = null
  for (let j = 1; j < rows.length; j++) {
    const [p, q] = [rows[j - 1], rows[j]], u = q[0] - p[0], w = q[1] - p[1], m = Math.hypot(u, w)
    const f = m ? ((a - p[0]) * u + (l - p[1]) * w) / (m * m) : -1, off = (a - p[0] - u * f) * p[4] + (l - p[1] - w * f) * p[5]
    if (f >= 0 && f <= 1 && off > 0.05 && off < reach && (!best || off < best.off)) best = { off, run: run + f * m, foot: p[2] + (q[2] - p[2]) * f, top: p[3] + (q[3] - p[3]) * f, a: p[0] + u * f, l: p[1] + w * f }
    run += m
  }
  return best
}

/** The survey rounds the land behind a retaining wall into a slope of steps. Fills it to the wall where the bank is as high as the wall. `free` tells whether land may stand at a place. */
export function fillBehind(mesh: GroundMesh, wall: readonly number[], walls: readonly (readonly number[])[], free: (a: number, l: number, y: number) => boolean): GroundMesh {
  const rows = wallRows(wall), v = [...mesh.v]
  const box = [0, 1].map((c) => Math.min(...rows.map((r) => r[c])) - BEHIND_M).concat([0, 1].map((c) => Math.max(...rows.map((r) => r[c])) + BEHIND_M))
  const others = walls.filter((w) => w !== wall).map(wallRows)
  const parted = (a: number, l: number, b: number, m: number) => others.some((r) => crosses(r, a, l, b, m))
  const land: { i: number; off: number; run: number; foot: number; top: number }[] = []
  for (let i = 0; i < v.length; i += 3) {
    const [a, l] = [v[i], v[i + 1]]
    if (a < box[0] || a > box[2] || l < box[1] || l > box[3]) continue
    const best = behind(rows, a, l, BEHIND_M)
    if (best && !parted(best.a, best.l, a, l)) land.push({ i, ...best })
  }
  for (const p of land) {
    const beside = land.filter((q) => Math.abs(q.run - p.run) < 3), high = (q: { i: number }) => mesh.v[q.i + 2]
    const holds = p.top - p.foot >= BANK_M || beside.some((q) => q.off > VERGE_M && high(q) > p.top)
    const bank = Math.max(...beside.map(high)), y = Math.min(p.top - 0.05, bank, ...others.flatMap((r) => behind(r, v[p.i], v[p.i + 1], VERGE_M)?.top ?? []))
    if (holds && bank > p.foot + (p.top - p.foot) * FLAT_SHARE && y > v[p.i + 2] && free(v[p.i], v[p.i + 1], y)) v[p.i + 2] = y
  }
  return { ...mesh, v }
}

/** Lowers a wall where it runs under a deck. `roof` gives the most that a wall in the direction `[u, w]` may reach at a place. */
export function wallUnderDecks(wall: readonly number[], roof: (a: number, l: number, u: number, w: number) => number): number[] {
  const rows = wallRows(wall), out: number[] = []
  rows.forEach((q, i) => {
    const p = rows[i - 1] ?? q, u = q[0] - p[0], w = q[1] - p[1], m = Math.hypot(u, w), parts = Math.max(1, Math.ceil(m))
    const steps = Array.from({ length: parts }, (_, k) => {
      const at = p.map((c, j) => c + (q[j] - c) * (k + 1) / parts), y = m ? roof(at[0], at[1], u / m, w / m) : Infinity
      return { at: y < at[3] ? [at[0], at[1], at[2], Math.max(at[2] + 0.3, y), at[4], at[5]] : at, low: y < at[3] }
    })
    for (const s of steps.some((c) => c.low) ? steps : steps.slice(-1)) out.push(...s.at)
  })
  return [...out, ...wall.slice(rows.length * 6)]
}

/** The survey gives a wall the height of the bushes and cars behind it. Draws the coping as one even line. */
export function evenTop(wall: readonly number[]): number[] {
  const rows = wallRows(wall), run = rows.map(() => 0)
  for (let i = 1; i < rows.length; i++) run[i] = run[i - 1] + Math.hypot(rows[i][0] - rows[i - 1][0], rows[i][1] - rows[i - 1][1])
  return [...rows.flatMap((r, i) => {
    let sum = 0, share = 0
    rows.forEach((q, j) => { const w = Math.max(0, 1 - Math.abs(run[j] - run[i]) / EVEN_M); sum += q[3] * w; share += w })
    return [r[0], r[1], r[2], Math.max(r[2] + 0.3, sum / share), r[4], r[5]]
  }), ...wall.slice(rows.length * 6)]
}

/** Smooths the steps of the grid out of a bank beside a wall. Land on the two sides of a wall does not mix. */
export function smoothBank(mesh: GroundMesh, banks: readonly (readonly number[])[], walls: readonly (readonly number[])[], free: (a: number, l: number, y: number) => boolean): GroundMesh {
  const all = walls.map(wallRows), sides = banks.map(wallRows), near: number[] = []
  const boxes = all.map((r) => [Math.min(...r.map((q) => q[0])), Math.min(...r.map((q) => q[1])), Math.max(...r.map((q) => q[0])), Math.max(...r.map((q) => q[1]))])
  let v = [...mesh.v]
  const box = [0, 1].map((c) => Math.min(...sides.flat().map((r) => r[c])) - BANK_REACH_M).concat([0, 1].map((c) => Math.max(...sides.flat().map((r) => r[c])) + BANK_REACH_M))
  const cells = new Map<string, number[]>(), key = (a: number, l: number) => `${Math.floor(a / SMOOTH_M)},${Math.floor(l / SMOOTH_M)}`
  for (let i = 0; i < v.length; i += 3) {
    if (v[i] < box[0] - SMOOTH_M || v[i] > box[2] + SMOOTH_M || v[i + 1] < box[1] - SMOOTH_M || v[i + 1] > box[3] + SMOOTH_M) continue
    if (all.some((r) => (behind(r, v[i], v[i + 1], VERGE_M)?.off ?? VERGE_M) < WALL_FOOT_M)) continue
    const k = key(v[i], v[i + 1])
    cells.set(k, [...cells.get(k) ?? [], i])
    if (sides.some((r) => behind(r, v[i], v[i + 1], BANK_REACH_M))) near.push(i)
  }
  const links = near.map((i) => {
    const [a, l] = [v[i], v[i + 1]], out: [number, number][] = []
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const j of cells.get(key(a + x * SMOOTH_M, l + y * SMOOTH_M)) ?? []) {
      const m = Math.hypot(v[j] - a, v[j + 1] - l)
      if (m < SMOOTH_M && !all.some((r, w) => { const b = boxes[w]; return a > b[0] - SMOOTH_M && a < b[2] + SMOOTH_M && l > b[1] - SMOOTH_M && l < b[3] + SMOOTH_M && crosses(r, a, l, v[j], v[j + 1]) })) out.push([j, (1 - m / SMOOTH_M) ** 2])
    }
    return { i, out, top: Math.min(...all.map((r) => behind(r, a, l, VERGE_M)?.top ?? Infinity)) }
  })
  for (let pass = 0; pass < 2; pass++) {
    const next = [...v]
    for (const { i, out, top } of links) {
      const y = Math.min(top, out.reduce((s, [j, w]) => s + v[j + 2] * w, 0) / out.reduce((s, [, w]) => s + w, 0))
      if (y < v[i + 2] || free(v[i], v[i + 1], y)) next[i + 2] = y
    }
    v = next
  }
  return { ...mesh, v }
}
