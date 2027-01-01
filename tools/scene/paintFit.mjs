/**
 * Brings the streets of the game to the paint and the kerbs that the photo shows. Points are metres ahead and left of a place.
 * For each street the middle and the half width are looked for together, from one station to the next: paint lies between the edges,
 * kerbs lie on them, and a street does not jump.
 */
import { evenLine } from './evenLine.mjs'

const STEP_M = 4
const SIDE_M = 6, SIDE_STEP = 0.25
/** Where a street parts into several, each of them starts in its own lane, up to this far from the point on the map. */
const FORK_M = 10, FORK = 0.85, OVERLAP_M = 1
const HALF_M = [2.5, 12]
const KERB_ON_M = 0.4
/** The edge line lies this far inside the edge. */
const EDGE_IN_M = 0.45
const NODE_M = 0.6
const STRAIGHT = 0.94
const FADE_M = 14
const SUPPORT = 0.3
/** A street opens at most this much for each metre along it. */
const OPENS = 0.15
/** A shorter piece between two others is drawn like them. */
const PIECE_M = 60
/** Which of the two sides of `lane` lies left of the line. */
const LEFT = 0

const hypot = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const unit = (a, b) => { const n = hypot(a, b) || 1; return [(b[0] - a[0]) / n, (b[1] - a[1]) / n] }
const keyOf = (p) => `${Math.round(p[0] / NODE_M)},${Math.round(p[1] / NODE_M)}`

/** Pieces of a line where `inside` holds, with at least two points. */
export function runs(points, inside) {
  const out = [[]]
  for (const p of points) if (inside(p)) out.at(-1).push(p); else if (out.at(-1).length) out.push([])
  return out.filter((r) => r.length > 1)
}

/** Joins what the blocks of the photo cut, and drops what two blocks both saw. */
export function joinLines(lines, gapM = 2.5, hidden = () => true) {
  const list = lines.map((l) => ({ ...l }))
  for (let go = true; go;) {
    go = false
    const ends = new Map(), put = (i, last) => { const p = last ? list[i].points.at(-1) : list[i].points[0], k = `${Math.floor(p[0] / 4)},${Math.floor(p[1] / 4)}`; ends.set(k, [...(ends.get(k) ?? []), [i, last]]) }, cells = Math.ceil(gapM / 4)
    list.forEach((l, i) => { if (l) { put(i, false); put(i, true) } })
    for (let i = 0; i < list.length; i++) {
      if (!list[i]) continue
      for (const last of [true, false]) {
        const a = last ? list[i].points : [...list[i].points].reverse(), e = a.at(-1), u = unit(a[Math.max(0, a.length - 4)], e), x = Math.floor(e[0] / 4), y = Math.floor(e[1] / 4)
        let best = null
        for (let dx = -cells; dx <= cells; dx++) for (let dy = -cells; dy <= cells; dy++) for (const [j, end] of ends.get(`${x + dx},${y + dy}`) ?? []) {
          if (j === i || !list[j] || list[j].kerb !== list[i].kerb || list[j].yellow !== list[i].yellow) continue
          const b = end ? [...list[j].points].reverse() : list[j].points, d = hypot(e, b[0]), v = unit(b[0], b[Math.min(3, b.length - 1)])
          if (d < (best?.d ?? gapM) && u[0] * v[0] + u[1] * v[1] > (d > 4 ? 0.995 : 0.98) && (d < 4 || hidden([(e[0] + b[0][0]) / 2, (e[1] + b[0][1]) / 2])) && (d < 0.4 || Math.abs(u[0] * (b[0][1] - e[1]) - u[1] * (b[0][0] - e[0])) < 0.35)) best = { j, b, d }
        }
        if (!best) continue
        const la = lengthOf(list[i].points), lb = lengthOf(list[best.j].points), long = la >= lb ? list[i] : list[best.j]
        list[i] = { ...long, points: [...a, ...best.b], fill: (list[i].fill * la + list[best.j].fill * lb) / (la + lb) }
        list[best.j] = null
        go = true
        break
      }
    }
  }
  return list.filter(Boolean)
}
export const lengthOf = (p) => p.slice(1).reduce((t, q, i) => t + hypot(q, p[i]), 0)

/** Streets joined into long ones where they go straight on, as `{ parts: [{ street, flip, from, len }], points }`. */
function chainStreets(streets) {
  const ends = new Map(), next = new Map(), ang = []
  streets.forEach((s, i) => { for (const last of [false, true]) { const p = last ? s.points.at(-1) : s.points[0], k = keyOf(p); ends.set(k, [...(ends.get(k) ?? []), [i, last]]) } })
  const out = (i, last) => { const p = streets[i].points; return last ? unit(p.at(-2), p.at(-1)) : unit(p[1], p[0]) }
  for (const list of ends.values()) for (const [n, a] of list.entries()) for (const b of list.slice(n + 1)) {
    if (a[0] === b[0]) continue
    const u = out(...a), v = out(...b), dot = -(u[0] * v[0] + u[1] * v[1])
    if (dot > STRAIGHT && streets[a[0]].oneway === streets[b[0]].oneway) ang.push({ a, b, cost: 1 - dot + Math.abs(streets[a[0]].cls - streets[b[0]].cls) * 0.02 + Math.abs(streets[a[0]].halfM - streets[b[0]].halfM) * 0.005 })
  }
  for (const { a, b } of ang.sort((p, q) => p.cost - q.cost)) { const [ka, kb] = [`${a}`, `${b}`]; if (!next.has(ka) && !next.has(kb)) { next.set(ka, b); next.set(kb, a) } }
  const used = new Set(), chains = []
  const walk = (i, last) => { const parts = []; for (let at = i, end = last; !used.has(at);) { used.add(at); parts.push({ street: streets[at], flip: !end }); const n = next.get(`${[at, end]}`); if (!n) break; at = n[0]; end = !n[1] } return parts }
  streets.forEach((_, i) => { if (used.has(i)) return; for (const last of [true, false]) if (!next.has(`${[i, !last]}`) && !used.has(i)) chains.push(walk(i, last)) })
  streets.forEach((_, i) => { if (!used.has(i)) chains.push(walk(i, true)) })
  return chains.map((parts) => { let run = 0; const points = [], own = parts.map(({ street, flip }) => { const p = flip ? [...street.points].reverse() : street.points, len = lengthOf(p), from = run; points.push(...(points.length ? p.slice(1) : p)); run += len; return { street, flip, from, len } }); return { parts: own, points, len: run } })
}

/** Where a set of lines crosses the normals of a street, in metres left of it, for each station. */
function offsetsAt(stations, cells, reachM) {
  return stations.map((s) => {
    const out = [], seen = new Set()
    for (let t = -reachM; t <= reachM; t += 4) for (const piece of cells.get(`${Math.floor((s.x - s.uy * t) / 5)},${Math.floor((s.y + s.ux * t) / 5)}`) ?? []) {
      if (seen.has(piece)) continue
      seen.add(piece)
      const { a, b, line } = piece, da = (a[0] - s.x) * s.ux + (a[1] - s.y) * s.uy, db = (b[0] - s.x) * s.ux + (b[1] - s.y) * s.uy
      if (da * db > 0 || da === db) continue
      const u = unit(a, b)
      if (Math.abs(u[0] * s.ux + u[1] * s.uy) < 0.9) continue
      const k = da / (da - db), x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, off = -(x - s.x) * s.uy + (y - s.y) * s.ux
      if (Math.abs(off) <= reachM) out.push({ t: off, line, outer: line.lane?.[(u[0] * s.ux + u[1] * s.uy > 0) === off > 0 ? LEFT : 1 - LEFT] })
    }
    return out
  })
}

function gridOf(lines) {
  const cells = new Map()
  for (const line of lines) for (let i = 1; i < line.points.length; i++) {
    const a = line.points[i - 1], b = line.points[i], piece = { a, b, line }
    for (let x = Math.floor(Math.min(a[0], b[0]) / 5) - 1; x <= Math.floor(Math.max(a[0], b[0]) / 5) + 1; x++) for (let y = Math.floor(Math.min(a[1], b[1]) / 5) - 1; y <= Math.floor(Math.max(a[1], b[1]) / 5) + 1; y++) { const k = `${x},${y}`, l = cells.get(k); if (l) l.push(piece); else cells.set(k, [piece]) }
  }
  return cells
}

/** Middle and half width at each station of a chain. */
function fitChain(chain, cells, sideM) {
  const guide = evenLine(chain.points, 1, 7), stations = []
  for (let i = 0; i < guide.length; i += STEP_M) stations.push(guide[i])
  const halfAt = (d) => (chain.parts.find((p) => d <= p.from + p.len) ?? chain.parts.at(-1)).street, usual = usualHalf(chain), offs = offsetsAt(stations, cells, 15), nc = Math.round((2 * sideM) / SIDE_STEP) + 1, nw = Math.round((HALF_M[1] - HALF_M[0]) / SIDE_STEP) + 1, cost = [], back = []
  for (const [i, s] of stations.entries()) {
    const { oneway } = halfAt(s.d), rows = offs[i], row = new Float32Array(nc * nw), from = new Int32Array(nc * nw)
    for (let c = 0; c < nc; c++) for (let w = 0; w < nw; w++) {
      const mid = -sideM + c * SIDE_STEP, half = HALF_M[0] + w * SIDE_STEP
      let score = -0.03 * Math.abs(mid) - 0.04 * Math.abs(half - usual)
      if (rows.length) { let left = 0, right = 0
        for (const { t, line, outer } of rows) {
          const d = Math.abs(t - mid), on = Math.abs(d - half)
          if (line.kerb) { if (on < KERB_ON_M) { const v = 1 - on; if (t > mid) left = Math.max(left, v); else right = Math.max(right, v) } else if (d < half && (oneway || half < 5 || d > 1.5)) score -= 1 }
          else {
            if (d > half - 0.1 && d < half + 2) score -= 0.9
            if (outer && d > half - 2) score -= 0.5
            else if (line.fill > 0.6 && Math.abs(d - half + EDGE_IN_M) < 0.3) { if (t > mid) left = Math.max(left, 0.6); else right = Math.max(right, 0.6) }
            if (!oneway && d < 0.35) score += 0.3
          }
        }
        score += left + right
      }
      let best = -Infinity, k = 0
      if (!i) best = 0
      else for (let dc = -1; dc <= 1; dc++) for (let dw = -1; dw <= 1; dw++) { const a = c + dc, b = w + dw; if (a < 0 || b < 0 || a >= nc || b >= nw) continue; const v = cost[i - 1][a * nw + b] - 0.35 * (dc ? 1 : 0) - 0.35 * (dw ? 1 : 0); if (v > best) { best = v; k = a * nw + b } }
      row[c * nw + w] = best + score; from[c * nw + w] = k
    }
    cost.push(row); back.push(from)
  }
  let at = 0
  cost.at(-1).forEach((v, i) => { if (v > cost.at(-1)[at]) at = i })
  const fit = []
  for (let i = stations.length - 1; i >= 0; i--) { fit[i] = { c: -sideM + Math.floor(at / nw) * SIDE_STEP, w: HALF_M[0] + (at % nw) * SIDE_STEP }; at = back[i][at] }
  // Fine: the steps of the search give way to what the edges say.
  const fine = fit.map(({ c, w }, i) => { const near = (side) => offs[i].filter(({ t, line, outer }) => Math.abs(t - c - side * (w - (line.kerb ? 0 : EDGE_IN_M))) < KERB_ON_M && (line.kerb || (line.fill > 0.6 && !outer))).map(({ t, line }) => t + (line.kerb ? 0 : side * EDGE_IN_M)).sort((a, b) => a - b), l = near(1), r = near(-1), L = l.length ? l[0] : null, R = r.length ? r.at(-1) : null; return { c: L !== null && R !== null ? (L + R) / 2 : L !== null ? L - w : R !== null ? R + w : c, w: L !== null && R !== null ? (L - R) / 2 : w, both: L !== null && R !== null, one: L !== null || R !== null, paint: offs[i].some(({ t, line }) => !line.kerb && Math.abs(t - c) < w) } })
  const smooth = (k) => fine.map((_, i) => { const n = Math.min(3, i, fine.length - 1 - i), part = fine.slice(i - n, i + n + 1); return part.reduce((t, f) => t + f[k], 0) / part.length }), c = smooth('c'), w = smooth('w')
  return { guide, stations: stations.map((s, i) => ({ ...s, c: c[i], w: w[i], ...{ both: fine[i].both, one: fine[i].one, paint: fine[i].paint } })) }
}

/** The half width that most of a chain has on the map. */
function usualHalf(chain) { const rows = chain.parts.map(({ street, len }) => [street.halfM, len]).sort((a, b) => a[0] - b[0]); let run = 0; return rows.find(([, len]) => (run += len) >= chain.len / 2)?.[0] ?? rows[0][0] }

/** Half width along a chain: what both edges say, carried on evenly where the photo hides them. Null where too few places show both. */
function widthAlong(chain) {
  const s = chain.stations, seen = s.flatMap((q, i) => (q.both ? [[q.d, median(s.slice(Math.max(0, i - 3), i + 4).filter((o) => o.both).map((o) => o.w))]] : []))
  if (seen.length < 4 || seen.length < s.length * 0.12) return null
  for (let pass = 0; pass < 2; pass++) { const list = pass ? [...seen].reverse() : seen; for (let i = 1; i < list.length; i++) list[i][1] = Math.min(list[i][1], list[i - 1][1] + Math.abs(list[i][0] - list[i - 1][0]) * OPENS) }
  return (d) => { const i = seen.findIndex((q) => q[0] >= d); if (i === 0) return seen[0][1]; if (i < 0) return seen.at(-1)[1]; const [a, b] = [seen[i - 1], seen[i]]; return a[1] + ((b[1] - a[1]) * (d - a[0])) / (b[0] - a[0] || 1) }
}

const median = (v) => [...v].sort((a, b) => a - b)[v.length >> 1] ?? 0

/** Leaves out the widths that lie between their neighbours. */
function thinnedWidth(rows, far = 0.15) {
  if (rows.length < 3) return rows
  const [a, b] = [rows[0], rows.at(-1)]
  let at = 0, most = 0
  rows.forEach(([d, w], i) => { const off = Math.abs(w - a[1] - ((b[1] - a[1]) * (d - a[0])) / (b[0] - a[0] || 1)); if (i && i < rows.length - 1 && off > most) { most = off; at = i } })
  return most > far ? [...thinnedWidth(rows.slice(0, at + 1), far), ...thinnedWidth(rows.slice(at), far).slice(1)] : [a, b]
}

/** Ends of one-way streets that leave another street side by side: `street,last`. */
function forksOf(streets) {
  const nodes = new Map(), free = new Set()
  for (const s of streets) for (const last of [false, true]) { const p = last ? s.points.at(-1) : s.points[0], q = last ? s.points.at(-2) : s.points[1], k = keyOf(p); nodes.set(k, [...(nodes.get(k) ?? []), { s, last, u: unit(p, s.points.length > 3 && hypot(p, q) < 8 ? s.points.at(last ? -3 : 2) : q) }]) }
  for (const arms of nodes.values()) for (const stem of arms) {
    const ways = arms.filter((a) => a !== stem && a.s.oneway && a.u[0] * stem.u[0] + a.u[1] * stem.u[1] < -FORK)
    if (ways.length > 1) for (const a of ways) free.add(`${a.s.id},${a.last}`)
  }
  return free
}

/** One kilometre: the lines, crossings and streets in their true place. */
export function moveKm({ lines, zebras, bits, arrows, seen, streets, fixed }) {
  const shown = new Set(seen.map(([a, l]) => `${Math.floor(a / 5)},${Math.floor(l / 5)}`)), sees = (p) => shown.has(`${Math.floor(p[0] / 5)},${Math.floor(p[1] / 5)}`)
  const all = joinLines(joinLines(lines), 25, (p) => !sees(p)), cells = gridOf(all), free = forksOf(streets), isFree = ({ street, flip }, last) => free.has(`${street.id},${last !== flip}`), chains = chainStreets(streets).map((chain) => ({ ...chain, ...fitChain(chain, cells, isFree(chain.parts[0], false) || isFree(chain.parts.at(-1), true) ? FORK_M - 1 : SIDE_M) })), nodes = new Map(), pins = new Set(fixed.flatMap((p) => [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => keyOf([p[0] + x * NODE_M, p[1] + y * NODE_M])))))
  const at = (chain, d) => { const s = chain.stations, i = Math.min(s.length - 1, Math.max(0, d / STEP_M)), a = s[Math.floor(i)], b = s[Math.ceil(i)], k = i - Math.floor(i), g = chain.guide[Math.min(chain.guide.length - 1, Math.round(d * (chain.guide.length - 1) / (chain.len || 1)))]; return { g, c: a.c + (b.c - a.c) * k } }
  for (const chain of chains) {
    for (const part of chain.parts) { const own = chain.stations.filter((s) => s.d >= part.from && s.d <= part.from + part.len); part.held = own.length ? own.filter((s) => s.one || s.paint).length / own.length : 0; part.own = own; part.both = chain.stations.filter((s) => s.both && s.d >= part.from - 25 && s.d <= part.from + part.len + 25) }
    chain.wide = widthAlong(chain)
    chain.held = chain.stations.filter((s) => s.one || s.paint).length / chain.stations.length
    for (const part of chain.parts) for (const last of [false, true]) {
      const d = last ? part.from + part.len : part.from, { g, c } = at(chain, d), p = part.street.points[last !== part.flip ? part.street.points.length - 1 : 0], k = keyOf(p), node = nodes.get(k) ?? { p, rows: [], pin: pins.has(k) }, held = chain.held >= SUPPORT
      if (!held || !isFree(part, last)) node.rows.push({ nx: -g.uy, ny: g.ux, c: held ? (g.x - p[0]) * -g.uy + (g.y - p[1]) * g.ux + c : 0, w: held ? 1 : 0.05 })
      nodes.set(k, node)
    }
  }
  for (const node of nodes.values()) {
    let a = 0.03, b = 0, d = 0.03, e = 0, f = 0
    for (const { nx, ny, c, w } of node.rows) { a += w * nx * nx; b += w * nx * ny; d += w * ny * ny; e += w * nx * c; f += w * ny * c }
    const det = a * d - b * b
    node.to = node.pin ? [0, 0] : [(e * d - b * f) / det, (a * f - b * e) / det]
    const n = Math.hypot(...node.to)
    if (n > SIDE_M + 1) node.to = node.to.map((v) => (v * (SIDE_M + 1)) / n)
  }
  const out = []
  for (const chain of chains) for (const part of chain.parts) {
    const { street, flip, from, len } = part, held = chain.held >= SUPPORT, [na, nb] = [false, true].map((last) => nodes.get(keyOf(street.points[last !== flip ? street.points.length - 1 : 0]))), run = [0]
    const pts = flip ? [...street.points].reverse() : street.points
    for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + hypot(pts[i], pts[i - 1]))
    const raw = (d) => { let i = 1; while (i < run.length - 1 && run[i] < d) i++; const k = (d - run[i - 1]) / (run[i] - run[i - 1] || 1); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k] }
    const base = (d) => { if (!held) return raw(d); const { g, c } = at(chain, from + d); return [g.x - g.uy * c, g.y + g.ux * c] }, want = [na, nb].map((n, i) => { const own = base(i ? len : 0); return held && isFree(part, i === 1) && hypot(own, n.p) < FORK_M ? own : [n.p[0] + n.to[0], n.p[1] + n.to[1]] }), miss = [base(0), base(len)].map((p, i) => [want[i][0] - p[0], want[i][1] - p[1]])
    const ds = [...new Set([0, len, ...run, ...Array.from({ length: Math.floor(len / 6) }, (_, i) => (i + 1) * 6).filter((d) => d < len - 2)])].sort((a, b) => a - b), fade = Math.min(FADE_M, len / 2) || 1
    const points = ds.map((d) => { const p = base(d), a = Math.max(0, 1 - d / fade), b = Math.max(0, 1 - (len - d) / fade); return { at: flip ? len - d : d, q: [p[0] + miss[0][0] * a + miss[1][0] * b, p[1] + miss[0][1] * a + miss[1][1] * b], was: raw(d) } })
    const half = (d) => (held && chain.wide ? chain.wide(from + d) : street.halfM), wide = thinnedWidth(ds.map((d) => [flip ? len - d : d, half(d)]).sort((a, b) => a[0] - b[0])), far = Math.max(...points.map((p) => hypot(p.q, p.was)))
    const halfM = Math.round(Math.max(...wide.map((w) => w[1])) * 8) / 8
    out.push({ id: street.id, cls: street.cls, was: street.halfM, halfM, wide, held: part.held, far, moved: far > 0.15 || wide.some((w) => Math.abs(w[1] - street.halfM) > 0.2), points: flip ? points.reverse() : points })
    part.out = out.at(-1)
  }
  for (const s of out) s.photo = s.points.filter(({ q }) => sees(q)).length >= 0.5 * s.points.length
  // The photo and the rule do not take turns along one street.
  for (const { parts } of chains) for (const want of [true, false]) for (let i = 0; i < parts.length; i++) {
    if (parts[i].out.photo === want) continue
    let j = i, len = 0
    while (j < parts.length && parts[j].out.photo !== want) len += parts[j++].len
    if (i > 0 && j < parts.length && len < PIECE_M) for (let k = i; k < j; k++) parts[k].out.photo = want
    i = j
  }
  // Paint counts where it lies on a street that the photo shows.
  const road = new Map(), CELL = 8
  for (const s of out) if (s.photo) for (let i = 1; i < s.points.length; i++) { const a = s.points[i - 1].q, b = s.points[i].q, r = s.halfM + 1, piece = { a, b, half: s.halfM }; for (let x = Math.floor((Math.min(a[0], b[0]) - r) / CELL); x <= Math.floor((Math.max(a[0], b[0]) + r) / CELL); x++) for (let y = Math.floor((Math.min(a[1], b[1]) - r) / CELL); y <= Math.floor((Math.max(a[1], b[1]) + r) / CELL); y++) { const k = `${x},${y}`, l = road.get(k); if (l) l.push(piece); else road.set(k, [piece]) } }
  const onRoad = (p, inM) => (road.get(`${Math.floor(p[0] / CELL)},${Math.floor(p[1] / CELL)}`) ?? []).some(({ a, b, half }) => { const dx = b[0] - a[0], dy = b[1] - a[1], n = dx * dx + dy * dy || 1, t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / n)); return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]) < half - inM })
  const painted = all.filter((l) => !l.kerb).flatMap((l) => runs(l.points, (p) => onRoad(p, 0.1)).map((points) => ({ ...l, points }))).filter((l) => lengthOf(l.points) > 1)
  const pieces = bits.filter((b) => b.points.every((p) => onRoad(p, 0.3))).map((b) => ({ ...b, fill: 1, dashM: 0, gapM: 0 }))
  const middle = (z) => [(z.from[0] + z.to[0]) / 2, (z.from[1] + z.to[1]) / 2]
  return { lines: all, painted: [...painted, ...pieces], zebras: zebras.filter((z) => onRoad(middle(z), 0)), arrows: arrows.filter((r) => onRoad(r.at, 0.6)), streets: out, seen }
}
