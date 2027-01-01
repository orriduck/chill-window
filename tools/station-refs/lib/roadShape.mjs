/**
 * Measures the shape of the drawn streets and bridges: supports that are too big, stand past their deck or in a street below, streets that lie in one
 * another, carriageways with a step between them, and motorways that go up and down. It reads the triangles of the game (`LegRoads`), not the map data,
 * so it sees what a builder really drew.
 */
const CELL = 12
/** Of a support: lower than this over the land it is the edge of a bank, so far past the deck it carries nothing, so many deck widths long it is a wall. */
const SHOWN_M = 2
const PAST_DECK_M = 3
const LONG_M = 12
/** With asphalt this far out on both sides it stands in a street. On one side only it is the wall beside the street. The pier of a viaduct may stand in a yard (an area without a width). */
const LANE_M = 1.2
const DECK_WIDTHS = 1.25
/** From the asphalt of one street to the one above it. Less is no bridge, and more than a joint of two pieces is a fault. */
const JOINT_M = 0.35
const CLEAR_M = 3
const PATH_CLEAR_M = 2.2
const PATH_CLASS = 8
/** Two carriageways of one motorway: so near to each other they share one median, and so much step in it is a wall. */
const MEDIAN_M = 3
const MEDIAN_STEP_M = 0.5
/** On top of each other: more than a paved edge. */
const OVERLAP_M = 1.2
/** The grade of a real motorway changes by about one per cent in this distance. */
const GRADE_RUN_M = 25
const GRADE_CHANGE = 0.05

const isHighway = (r) => r.cls <= 1 || (r.cls === 5 && r.oneway)
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

/** Upright concrete boxes, the rows of each street, and a lookup of the asphalt at a place. All in world metres. */
export function readRoads(mesh, anchor, geometry) {
  const { position: pos, normal, tint } = mesh.geometry.attributes, idx = mesh.geometry.index.array
  const at = (i) => [pos.getX(i) + anchor.x, pos.getY(i) + anchor.y, pos.getZ(i) + anchor.z], code = (i) => tint.array[i * 4 + 3]
  const concrete = new Set([geometry.EDGE_STONE_CODE, geometry.EDGE_CONCRETE_CODE]), boxes = [], cells = new Map(), rows = new Map()
  let ring = []
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t], idx[t + 1], idx[t + 2]].sort((a, b) => a - b), w = t + 5 < idx.length ? [idx[t + 3], idx[t + 4], idx[t + 5]].sort((a, b) => a - b) : [-1, -1, -1]
    // Four upright quads that close are a pier, an end wall or a block.
    if (concrete.has(code(v[0])) && Math.abs(normal.getY(v[0])) < 0.1 && v[2] === v[0] + 2 && w[0] === v[0] && w[2] === v[0] + 3) {
      const [a, b, c] = v.map(at), last = ring.at(-1)
      if (last && Math.hypot(last.b[0] - a[0], last.b[2] - a[2]) > 0.02) ring = []
      ring.push({ a, b, y1: c[1] })
      if (ring.length === 4) {
        if (Math.hypot(b[0] - ring[0].a[0], b[2] - ring[0].a[2]) < 0.02) boxes.push({ ring: ring.map((q) => [q.a[0], q.a[2]]), y0: ring[0].a[1], y1: ring[0].y1 })
        ring = []
      }
      t += 3
      continue
    }
    ring = []
    const cls = code(v[0]) - geometry.ROAD_MARK_CODE
    if (cls < 0 || cls > 11 || normal.getY(v[0]) < 0.9) continue
    const p = v.map(at), xs = p.map((q) => q[0]), zs = p.map((q) => q[2]), way = { cls, oneway: tint.array[v[0] * 4 + 1] > 0, yard: tint.array[v[0] * 4] === 0, p }
    for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++) for (let j = Math.floor(Math.min(...zs) / CELL); j <= Math.floor(Math.max(...zs) / CELL); j++) {
      const key = `${i},${j}`, list = cells.get(key)
      if (list) list.push(way)
      else cells.set(key, [way])
    }
    // Two triangles between two rows of a street, each row a left and a right point.
    const four = [...new Set([...v, ...w])].sort((a, b) => a - b)
    if (four.length !== 4 || four[1] !== four[0] + 1 || four[3] !== four[2] + 1 || code(four[2]) !== code(four[0])) continue
    rows.set(four[2], { ...way, from: four[0] })
    if (!rows.has(four[0])) rows.set(four[0], { ...way, from: null })
  }
  const next = new Map([...rows].filter(([, r]) => r.from !== null).map(([i, r]) => [r.from, i])), streets = []
  for (const [i, r] of rows) {
    if (r.from !== null) continue
    const line = []
    for (let k = i; k !== undefined; k = next.get(k)) line.push([at(k), at(k + 1)])
    streets.push({ cls: r.cls, oneway: r.oneway, line })
  }
  /** The asphalt over and under a place. */
  const asphalt = (x, z) => {
    const out = []
    for (const { cls, oneway, yard, p: [a, b, c] } of cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
      if (Math.abs(d) < 1e-6) continue
      const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d
      if (u >= 0 && v >= 0 && u + v <= 1) out.push({ y: u * a[1] + v * b[1] + (1 - u - v) * c[1], cls, oneway, yard })
    }
    return out
  }
  return { boxes, streets, asphalt }
}

/** Calls `add(kind, x, z, size, what)` for each fault. `ground` is the height of the drawn land. */
export function roadShape({ boxes, streets, asphalt }, ground, add) {
  boxes.forEach(support)
  for (const s of streets) {
    collide(s)
    if (isHighway(s)) uneven(s)
  }
  const oneWay = streets.filter((s) => s.cls <= 1 && s.oneway && s.line.length > 2)
  for (const [i, a] of oneWay.entries()) for (const b of oneWay.slice(i + 1)) median(a, b)

  function support({ ring: [p, q, r], y0, y1 }) {
    const du = Math.hypot(q[0] - p[0], q[1] - p[1]), dv = Math.hypot(r[0] - q[0], r[1] - q[1]), long = Math.max(du, dv), axis = (du > dv ? [q[0] - p[0], q[1] - p[1]] : [r[0] - q[0], r[1] - q[1]]).map((v) => v / long)
    const mid = [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2], high = y1 - Math.max(y0, ground(...mid)), size = `${long.toFixed(0)} m long and ${high.toFixed(0)} m high`
    if (high < SHOWN_M || long < 0.8) return
    const deckAt = (x, z) => asphalt(x, z).some((s) => s.y > y1 - 0.5 && s.y < y1 + 2.2), n = Math.ceil(long / 0.5)
    let past = 0, blocked = null, carries = false
    for (let k = 0; k <= n; k++) {
      const d = (k / n - 0.5) * long, x = mid[0] + axis[0] * d, z = mid[1] + axis[1] * d, land = ground(x, z)
      if (deckAt(x, z)) carries = true
      else if (y1 - land > SHOWN_M) past += long / (n + 1)
      const under = (o) => asphalt(x - axis[1] * o, z + axis[0] * o).find((s) => !s.yard && s.y > land - 0.5 && s.y < y1 - PATH_CLEAR_M), out = Math.min(du, dv) / 2 + LANE_M
      if (!blocked && under(out) && under(-out)) blocked = under(0) ?? null
      // An end wall with a street on it, and the same street at its foot.
      for (const o of [out, -out]) {
        const foot = under(o), top = foot && asphalt(x - axis[1] * o * 0.3, z + axis[0] * o * 0.3).concat(asphalt(x + axis[1] * o, z - axis[0] * o)).find((s) => s.cls === foot.cls && Math.abs(s.y - y1) < 1.2)
        if (top) blocked ??= foot
      }
    }
    // A wall of a bridge of the line has no asphalt on it.
    if (!carries && !blocked) return
    if (blocked) add('support-in-street', ...mid, high, `a concrete block, ${size}, stands in a street of class ${blocked.cls}`)
    else if (past > PAST_DECK_M) add('support-too-big', ...mid, high, `a support, ${size}, reaches ${past.toFixed(1)} m past its deck`)
    else if (long > LONG_M && long > deckWidth(mid, deckAt) * DECK_WIDTHS) add('support-too-big', ...mid, high, `a support, ${size}, is a wall under a deck of ${deckWidth(mid, deckAt).toFixed(0)} m`)
  }

  function deckWidth([x, z], deckAt) {
    let best = Infinity
    for (let k = 0; k < 12; k++) {
      const a = (Math.PI * k) / 12, reach = (f) => { let d = 0; while (d < 30 && deckAt(x + Math.cos(a) * d * f, z + Math.sin(a) * d * f)) d += 0.5; return d }
      best = Math.min(best, reach(1) + reach(-1))
    }
    return best
  }

  /** Another street a little over or under this one: a deck without room, or two pieces that do not meet. */
  function collide({ cls, line }) {
    for (const [l, r] of line) for (const t of [0.15, 0.5, 0.85]) {
      const [x, y, z] = mix(l, r, t)
      for (const o of asphalt(x, z)) {
        const over = o.y - y, room = Math.max(cls, o.cls) >= PATH_CLASS ? PATH_CLEAR_M : CLEAR_M
        if (over > JOINT_M && over < room) add('streets-collide', x, z, over, `a street of class ${o.cls} lies ${over.toFixed(1)} m over one of class ${cls}`)
      }
    }
  }

  /** The two directions of a motorway beside each other. */
  function median(a, b) {
    const heading = (s, i) => { const [p, q] = [s.line[Math.max(0, i - 1)], s.line[Math.min(s.line.length - 1, i + 1)]], d = [q[0][0] - p[0][0], q[0][2] - p[0][2]], n = Math.hypot(...d) || 1; return [d[0] / n, d[1] / n] }
    const box = (s) => s.box ??= [0, 2].flatMap((k) => { const v = s.line.flatMap((q) => [q[0][k], q[1][k]]); return [Math.min(...v), Math.max(...v)] }), [A, B] = [box(a), box(b)]
    if (A[0] > B[1] + 5 || B[0] > A[1] + 5 || A[2] > B[3] + 5 || B[2] > A[3] + 5) return
    a.line.forEach(([l, r], i) => {
      const h = heading(a, i)
      for (let k = 1; k < b.line.length; k++) {
        const g = heading(b, k)
        if (h[0] * g[0] + h[1] * g[1] > -0.8) continue
        // The edges that face each other are both on the left, or both on the right where the traffic keeps left.
        for (const [side, edge] of [[l, 0], [r, 1]]) {
          const p = b.line[k - 1][edge], q = b.line[k][edge], d = [q[0] - p[0], q[2] - p[2]], t = ((side[0] - p[0]) * d[0] + (side[2] - p[2]) * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1)
          if (t < 0 || t > 1) continue
          const [x, y, z] = mix(p, q, t), out = edge ? r : l, back = edge ? l : r, w = [out[0] - back[0], out[2] - back[2]], n = Math.hypot(...w) || 1, gap = ((x - out[0]) * w[0] + (z - out[2]) * w[1]) / n, step = Math.abs(y - side[1])
          if (gap < -OVERLAP_M && gap > -n && step < CLEAR_M) add('carriageways-overlap', side[0], side[2], -gap, `the two directions of a motorway lie ${(-gap).toFixed(1)} m on each other`)
          else if (Math.abs(gap) < MEDIAN_M && step > MEDIAN_STEP_M && step < CLEAR_M) add('median-step', side[0], side[2], step, `one direction of a motorway stands ${step.toFixed(1)} m over the other, ${Math.max(0, gap).toFixed(1)} m beside it`)
        }
      }
    })
  }

  /** A dip or a hump: the grade behind a place and the one before it differ. */
  function uneven({ cls, line }) {
    const mids = line.map(([l, r]) => mix(l, r, 0.5)), run = [0]
    for (let i = 1; i < mids.length; i++) run.push(run[i - 1] + Math.hypot(mids[i][0] - mids[i - 1][0], mids[i][2] - mids[i - 1][2]))
    const yAt = (d) => { const i = Math.max(1, run.findIndex((v) => v >= d)); return mids[i - 1][1] + ((mids[i][1] - mids[i - 1][1]) * (d - run[i - 1])) / (run[i] - run[i - 1] || 1) }
    mids.forEach(([x, y, z], i) => {
      const before = Math.min(GRADE_RUN_M, run[i]), after = Math.min(GRADE_RUN_M, run.at(-1) - run[i])
      if (Math.min(before, after) < 10) return
      const change = (yAt(run[i] + after) - y) / after - (y - yAt(run[i] - before)) / before
      if (Math.abs(change) > GRADE_CHANGE) add('highway-uneven', x, z, Math.abs(change) * 100, `a road of class ${cls} has a ${change > 0 ? 'dip' : 'hump'}: its grade changes by ${(Math.abs(change) * 100).toFixed(0)} % in ${GRADE_RUN_M} m`)
    })
  }
}
