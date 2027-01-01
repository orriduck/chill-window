/**
 * Checks the paint on the streets: marks that miss, lie twice, break off, do not fit or float. It reads the triangles that the game draws
 * (`LegRoads`), so it also measures a line that has no plan (src/world/stations/roadMarks.ts), such as the one a branch is compared with.
 */
const CELL = 4
/** A mark lies at most this high over its street. */
const FLOATS_M = 0.1
/** The same place counted from another street. */
const OTHER_M = 1.5
const DECK_M = 0.35
const SAMPLE_M = 1.5
/** Lines are drawn up to this class. */
const LINED = 4
const EDGE_IN_M = 0.45
/** Two lines this near to each other are one line. */
const MEET_M = 0.3
/** Without a junction or a crossing beside it, lines do not stop for longer than this. */
const BARE_M = 6
const CAUSE_M = 26
const NODE_M = 9
const STEP_M = 0.6
/** A street whose own paint comes from the photo (PHOTO_TINT). */
const PHOTO = 120
const LOW_M = 4.2
/** Lines that cross or meet at an angle are no double. */
const ALONG = 0.97

export function roadPaint({ mesh, anchor, m, towns, world, rule, double, from, to, add }) {
  const { position: pos, normal, tint, span } = mesh.geometry.attributes, idx = mesh.geometry.index.array, { ROAD_MARK_CODE, ROAD_ZEBRA_CODE } = m.geometry
  const streets = new Map(), marks = [], put = (map, t) => {
    const xs = t.p.map((q) => Math.floor(q[0] / CELL)), zs = t.p.map((q) => Math.floor(q[2] / CELL))
    for (let i = Math.min(...xs); i <= Math.max(...xs); i++) for (let j = Math.min(...zs); j <= Math.max(...zs); j++) { const k = `${i},${j}`, l = map.get(k); if (l) l.push(t); else map.set(k, [t]) }
  }
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t], idx[t + 1], idx[t + 2]], code = tint.array[v[0] * 4 + 3]
    if (code < ROAD_ZEBRA_CODE || code > ROAD_MARK_CODE + 11 || normal.getY(v[0]) < 0.9) continue
    const tri = { code, p: v.map((i) => [pos.getX(i) + anchor.x, pos.getY(i) + anchor.y, pos.getZ(i) + anchor.z]), s: v.map((i) => [span.getX(i), span.getY(i)]), half: (tint.array[v[0] * 4] / 255) * 16, bare: tint.array[v[0] * 4 + 2], oneway: tint.array[v[0] * 4 + 1] > 127, green: tint.array[v[0] * 4 + 1] }
    if (code === ROAD_ZEBRA_CODE) marks.push(tri)
    else put(streets, tri)
  }
  const over = (map, x, z) => (map.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []).flatMap((t) => { const w = weights(t.p, x, z); return w ? [{ t, y: w.reduce((s, k, i) => s + k * t.p[i][1], 0), s: [0, 1].map((a) => w.reduce((s, k, i) => s + k * t.s[i][a], 0)) }] : [] })

  const painted = new Map()
  for (const t of marks) {
    const [x, y, z] = middle(t.p), below = over(streets, x, z).map((h) => y - h.y).filter((d) => d > -0.3 && d < 3), gap = below.length ? Math.min(...below.map((d) => Math.abs(d))) : Infinity
    if (gap > FLOATS_M) add('mark-floats', x, z, 1, below.length ? `a road mark lies ${gap.toFixed(2)} m over its street` : 'a road mark lies on no street')
    const top = over(streets, x, z).filter((h) => Math.abs(h.y - y) < DECK_M && h.y < y + 0.05).sort((a, b) => b.y - a.y)[0]
    if (top && lined(top.t) && solid(t) === false && Math.abs(top.s[0]) < top.t.half - 0.8) add('mark-doubled', x, z, 1, 'the lines of a street run through a crossing')
  }
  for (const t of marks) put(painted, t)
  for (let i = 0; i < marks.length; i++) {
    const t = marks[i], [x, y, z] = middle(t.p), same = over(painted, x, z).filter((h) => h.t !== t && Math.abs(h.y - y) < DECK_M && Math.abs(turnOf(h.t)[0] * turnOf(t)[0] + turnOf(h.t)[1] * turnOf(t)[1]) > ALONG)
    if (same.length) add('mark-doubled', x, z, 1, 'two road marks lie on each other')
  }

  // The edge line of one street across the asphalt of another one. The bare fill of a joint is no street.
  const seen = new Set()
  for (const list of streets.values()) for (const t of list) {
    if (seen.has(t) || !lined(t) || (t.code - ROAD_MARK_CODE <= 1)) continue
    seen.add(t)
    for (const [x, y, z, s] of onLine(t)) {
      if (t.bare === 51 && s[0] < 0 || t.bare === 102 && s[0] > 0) continue
      const all = over(streets, x, z).filter((h) => Math.abs(h.y - y) < DECK_M), others = all.filter((h) => h.t !== t && Math.hypot(h.s[0] - s[0], h.s[1] - s[1]) > OTHER_M)
      const other = others.find((h) => h.y < y && !(h.t.bare === 255 && Math.abs(h.s[1]) < 0.01) && h.t.code - ROAD_MARK_CODE <= 7 && Math.abs(h.s[0]) < h.t.half - 1)
      if (other && !all.some((h) => h.y > y + 0.002)) add('line-across-street', x, z, SAMPLE_M, `the edge line of a street of class ${t.code - ROAD_MARK_CODE} runs across a street of class ${other.t.code - ROAD_MARK_CODE}`)
    }
  }
  broken()
  if (towns.roads) shape()
  if (m.marks && towns.roads) planned()

  function lined(t) { return t.code - ROAD_MARK_CODE <= LINED && t.bare < 128 && t.bare !== PHOTO }
  /** Solid pieces (arrows, stop lines) share one place of the material. */
  function solid(t) { return t.s.every(([a, b]) => Math.abs(a - t.s[0][0]) < 0.01 && Math.abs(b - t.s[0][1]) < 0.01) }

  /** Every line of the mesh is one thread. It may stop at bare asphalt, at a street without lines, or where the street ends. */
  function broken() {
    const ends = new Map(), key = (x, z) => [Math.floor(x / 0.5), Math.floor(z / 0.5)], list = []
    for (const t of new Set([...streets.values()].flat())) if (lined(t)) for (const at of linesOf(t)) {
      const c = cut(t, at)
      if (!c || Math.hypot(c[1][0] - c[0][0], c[1][2] - c[0][2]) < 0.02) continue
      for (const [p, q] of [c, [...c].reverse()]) { const e = { p, q, t, at }, k = key(p[0], p[2]).join(); list.push(e); ends.set(k, [...ends.get(k) ?? [], e]) }
    }
    for (const e of list) {
      const { p, q, t, at } = e, [i, j] = key(p[0], p[2]), n = Math.hypot(p[0] - q[0], p[2] - q[2]), dx = (p[0] - q[0]) / n, dz = (p[2] - q[2]) / n
      const met = [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => (ends.get(`${i + a},${j + b}`) ?? []).some((o) => o.t !== t && Math.abs(o.p[1] - p[1]) < DECK_M && (Math.hypot(o.p[0] - p[0], o.p[2] - p[2]) < 0.05 || (Math.hypot(o.p[0] - p[0], o.p[2] - p[2]) < MEET_M && (o.p[0] - o.q[0]) * dx + (o.p[2] - o.q[2]) * dz < 0)))))
      if (met) continue
      const on = over(streets, p[0] + dx * 0.4, p[2] + dz * 0.4).filter((h) => Math.abs(h.y - p[1]) < DECK_M), edge = Math.abs(Math.abs(at) - t.half) < 0.5
      const why = process.env.PAINT_DEBUG ? ` at ${at.toFixed(2)} half ${t.half.toFixed(2)} g${t.green} b${t.bare} next ${on.map((h) => [h.t.code - ROAD_MARK_CODE, h.t.half.toFixed(2), 'g' + h.t.green, h.t.bare, h.s.map((v) => v.toFixed(1))].join(' ')).slice(0, 2).join(' | ')} near ${list.filter((o) => o.t !== t && Math.hypot(o.p[0] - p[0], o.p[2] - p[2]) < 1.5).map((o) => [Math.hypot(o.p[0] - p[0], o.p[2] - p[2]).toFixed(2), o.at.toFixed(2), o.t.half.toFixed(1), 'g' + o.t.green].join('/')).slice(0, 4).join(' ')}` : ''
      if (on.length && on.every((h) => lined(h.t)) && !(edge && on.some((h) => h.t.bare)) && !on.some((h) => h.t !== t && linesOf(h.t).some((l) => Math.abs(l - h.s[0]) < MEET_M + 0.1))) add('line-broken', p[0], p[2], 1, `${edge ? 'an edge' : 'a lane or centre'} line of a street of class ${t.code - ROAD_MARK_CODE} stops, and the street goes on${why}`)
    }
  }
  function linesOf(t) {
    const cls = t.code - ROAD_MARK_CODE, g = t.green, known = g > 127 && g < 255 ? [g - 128, 0, false] : g && g < 128 ? [Math.floor((g - 1) / 10) + 1, Math.floor(((g - 1) % 10) / 2) + 1, (g - 1) % 2 === 1] : undefined
    const { lanes, laneW, paved } = m.rules.computeRoadMarkingLayout({ cls, halfW: t.half, oneway: t.oneway, doubleCentreRule: double, known }), edge = cls <= 0 && t.oneway ? paved : t.half - EDGE_IN_M
    return [...(t.bare === 51 ? [] : [-edge]), ...Array.from({ length: Math.max(0, lanes - 1) }, (_, i) => (i + 1) * laneW - paved), ...(t.bare === 102 ? [] : [edge])]
  }

  /** A street keeps its width from piece to piece, and a bridge keeps clear of the streets under it. */
  function shape() {
    const near = m.roads.roadsBetween(towns.roads, from - 300, to + 300).filter((r) => r.cls <= 7 && r.points.length > 1).map((r) => ({ r, pts: r.points.map(([p, l]) => world(p, l)) })), nodes = new Map(), own = (past) => past >= from && past < to
    for (const e of near) for (const last of [false, true]) { const p = last ? e.pts.at(-1) : e.pts[0], q = last ? e.pts.at(-2) : e.pts[1], k = `${Math.round(p.x)},${Math.round(p.z)}`; nodes.set(k, [...nodes.get(k) ?? [], { ...e, p, past: e.r.points.at(last ? -1 : 0)[0], u: unit(p, q), half: e.r.wide ? e.r.wide.at(last ? -1 : 0)[1] : e.r.halfM }]) }
    for (const arms of nodes.values()) for (const [i, a] of arms.entries()) for (const b of arms.slice(i + 1)) {
      if (a.r.cls !== b.r.cls || a.r.oneway !== b.r.oneway || a.u[0] * b.u[0] + a.u[1] * b.u[1] > -0.95 || !own(a.past)) continue
      const arm = arms.filter((c) => c !== a && c !== b && c.u[0] * a.u[0] + c.u[1] * a.u[1] > -0.94 && Math.abs(c.u[0] * a.u[0] + c.u[1] * a.u[1]) > 0.94)
      if (!arm.length && Math.abs(a.half - b.half) > STEP_M) add('street-step', a.p.x, a.p.z, Math.abs(a.half - b.half) * 2, `a street of class ${a.r.cls} is ${(a.half * 2).toFixed(1)} m wide on one side of a joint and ${(b.half * 2).toFixed(1)} m on the other`)
    }
    for (const e of near) if (e.r.bridge && e.r.cls <= 5) for (const o of near) {
      if (o === e || (o.r.bridge && o.r.cls <= e.r.cls) || [o.pts[0], o.pts.at(-1)].some((p) => [e.pts[0], e.pts.at(-1)].some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 12))) continue
      for (let i = 1; i < e.pts.length; i++) for (let j = 1; j < o.pts.length; j++) {
        const hit = meet(e.pts[i - 1], e.pts[i], o.pts[j - 1], o.pts[j])
        if (!hit || !own(e.r.from + (e.r.to - e.r.from) / 2)) continue
        const ys = over(streets, hit.x, hit.z).map((h) => h.y), gap = Math.max(...ys) - Math.min(...ys)
        if (ys.length && gap < LOW_M) add('bridge-low', hit.x, hit.z, LOW_M - gap, `a bridge of class ${e.r.cls} lies ${gap.toFixed(1)} m over a street of class ${o.r.cls}`)
      }
    }
  }

  function planned() {
    const { roads } = towns, near = m.roads.roadsBetween(roads, from - 600, to + 600), crossings = towns.crossings.filter((c) => c.to > from - 600 && c.from < to + 600), plan = m.marks.planRoadMarks(near, crossings, roads.markNodes, world, rule)
    const own = (past) => past >= from && past < to, on = (x, z) => over(painted, x, z).length > 0
    for (const k of plan.marks) {
      const c = middleOf(k.pieces.flat()), missing = k.kind === 'island' ? 0 : k.pieces.filter((p) => { const q = middleOf(p); return !on(q.x, q.z) }).length
      if (missing && own('mid' in k.road ? k.road.points[k.road.mid].past : k.road.from)) add('mark-broken', c.x, c.z, missing, `${missing} of ${k.pieces.length} pieces of a ${k.kind} are not drawn`)
    }
    const walks = plan.marks.filter((k) => k.kind === 'crossing').map((k) => middleOf(k.pieces.flat())), bars = plan.marks.filter((k) => k.kind === 'stop' || k.kind === 'yield').map((k) => middleOf(k.pieces.flat()))
    const ways = near.filter((r) => r.cls <= 7).map((r) => ({ r, pts: r.points.map(([p, l]) => world(p, l)) })), close = (list, p, r) => list.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < r)
    for (const n of roads.markNodes ?? []) {
      if (!own(n.past) || n.kind === m.marks.MARK_NODE.signals) continue
      const p = world(n.past, n.lateralM), walk = n.kind === m.marks.MARK_NODE.crossing
      if (!close(walk ? walks : bars, p, walk ? NODE_M : 30) && ways.some(({ r, pts }) => r.halfM >= 1.6 && pts.some((q, i) => i && aside(p, pts[i - 1], q) < 1))) add('mark-missing', p.x, p.z, walk ? 3 : 1, `the map has a ${['crossing', 'stop sign', 'yield sign'][n.kind]} here, and the street has no mark`)
    }
    for (const { r, pts } of ways) {
      if (r.cls > LINED || r.junction) continue
      for (const p of plan.paint.get(r) ?? []) {
        if (p.tint !== 1 || p.to - p.from < BARE_M) continue
        const q = along(pts, (p.from + p.to) / 2)
        if (own(r.from) && !close(walks, q, CAUSE_M) && !ways.some((o) => o.r !== r && o.pts.some((a, i) => i && aside(q, o.pts[i - 1], a) < CAUSE_M && !straightOn(pts, [o.pts[i - 1], a])))) add('mark-broken', q.x, q.z, p.to - p.from, `the lines of a street stop for ${(p.to - p.from).toFixed(0)} m without a junction`)
      }
    }
  }
}

/** Points on the two edge lines inside a triangle. */
function onLine(t) {
  const out = []
  for (const at of [t.half - EDGE_IN_M, EDGE_IN_M - t.half]) {
    const c = cut(t, at)
    if (!c) continue
    const n = Math.max(1, Math.round(Math.hypot(c[1][0] - c[0][0], c[1][2] - c[0][2]) / SAMPLE_M))
    for (let k = 0; k < n; k++) { const f = (k + 0.5) / n; out.push([0, 1, 2].map((i) => c[0][i] + (c[1][i] - c[0][i]) * f).concat([c[0][3].map((v, i) => v + (c[1][3][i] - v) * f)])) }
  }
  return out
}
/** Where the line `at` metres across its street enters and leaves a triangle. */
function cut(t, at) {
  const out = []
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3, a = t.s[i][0], b = t.s[j][0]
    if ((a <= at) !== (b <= at)) { const f = (at - a) / (b - a); out.push([...t.p[i].map((v, k) => v + (t.p[j][k] - v) * f), t.s[i].map((v, k) => v + (t.s[j][k] - v) * f)]) }
  }
  return out.length === 2 ? out : null
}
/** Direction of the longest side. */
const turnOf = (t) => (t.turn ??= [0, 1, 2].map((i) => { const a = t.p[i], b = t.p[(i + 1) % 3], n = Math.hypot(b[0] - a[0], b[2] - a[2]); return [(b[0] - a[0]) / (n || 1), (b[2] - a[2]) / (n || 1), n] }).sort((a, b) => b[2] - a[2])[0])
const middle = (p) => [0, 1, 2].map((i) => (p[0][i] + p[1][i] + p[2][i]) / 3), middleOf = (p) => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, z: p.reduce((s, q) => s + q.z, 0) / p.length })
function weights([a, b, c], x, z) {
  const n = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])
  if (Math.abs(n) < 1e-6) return null
  const u = ((x - a[0]) * (c[2] - a[2]) - (z - a[2]) * (c[0] - a[0])) / n, v = ((b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0])) / n
  return u < 0 || v < 0 || u + v > 1 ? null : [1 - u - v, u, v]
}
function aside(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z)
}
function along(pts, d) {
  for (let i = 1; i < pts.length; i++) { const n = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); if (d <= n || i === pts.length - 1) { const f = Math.min(1, d / (n || 1)); return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, z: pts[i - 1].z + (pts[i].z - pts[i - 1].z) * f } } d -= n }
}
/** The next piece of the same street is no cause for a gap. */
const straightOn = (pts, [a, b]) => [pts[0], pts[pts.length - 1]].some((p) => [a, b].some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 1.7)) && Math.abs(unit(a, b)[0] * unit(pts[0], pts[pts.length - 1])[0] + unit(a, b)[1] * unit(pts[0], pts[pts.length - 1])[1]) > 0.9
function meet(a, b, c, d) {
  const rx = b.x - a.x, rz = b.z - a.z, sx = d.x - c.x, sz = d.z - c.z, n = rx * sz - rz * sx
  if (Math.abs(n) < 1e-6) return null
  const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / n, u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / n
  return t < 0 || t > 1 || u < 0 || u > 1 ? null : { x: a.x + rx * t, z: a.z + rz * t }
}
const unit = (a, b) => { const n = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [(b.x - a.x) / n, (b.z - a.z) / n] }
