/**
 * Reads the paint of the streets from an aerial photo with straight axes, without the help of the map: what is narrow and
 * brighter than the asphalt round it is paint, paint that runs one way is a stroke, and strokes that go on from each other,
 * also over the gaps of a dashed line, are one line. Lengths are in metres.
 */
const NARROW_M = 0.8
const LIGHT = 12
const YELLOW = 9
const GRAIN_M = 1.5
/** Steps of brightness between pixels of a calm road. */
const CALM = 4
const FEEL_M = 0.9
const WAYS = 24
const TURN = (22 * Math.PI) / 180
const GAP_M = 13
/** A shorter stroke is a dot or a crumb. */
const DASH_M = 1.5
const DOT_GAP_M = 4
/** Paint that is expected at a spot may be this weak. */
const FAINT = 5
const SHADE = 45
const LINE_M = 7
/** Worn paint still covers this share of an unbroken line. */
const SOLID = 0.6

const half = (a) => ((a % Math.PI) + Math.PI) % Math.PI
const apart = (a, b) => { const d = Math.abs(half(a) - half(b)); return Math.min(d, Math.PI - d) }

/** Smallest or largest value in a square round each pixel. */
function spread(v, n, r, pick) {
  const line = (src, step, jump) => { const out = new Float32Array(src.length); for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { let m = src[a * jump + b * step]; for (let k = Math.max(0, b - r); k <= Math.min(n - 1, b + r); k++) m = pick(m, src[a * jump + k * step]); out[a * jump + b * step] = m } return out }
  return line(line(v, 1, n), n, 1)
}

/** Paint of a photo `{ data, size, channels }` with `perM` pixels a metre, where `inside(x, y)` holds: 1 white, 2 yellow. */
export function paintMask({ data, size: n, channels: c }, perM, inside = () => true) {
  const light = new Float32Array(n * n), yellow = new Float32Array(n * n), min = (a, b) => (b < a ? b : a), max = (a, b) => (b > a ? b : a), r = Math.round((NARROW_M * perM) / 2), out = new Uint8Array(n * n)
  for (let i = 0; i < n * n; i++) { const [R, G, B] = [data[i * c], data[i * c + 1], data[i * c + 2]]; light[i] = (R + G + B) / 3; yellow[i] = (R + G) / 2 - B }
  const ground = spread(spread(light, n, r, min), n, r, max), dull = spread(spread(yellow, n, r, min), n, r, max), up = light.map((v, i) => v - ground[i]), gold = yellow.map((v, i) => v - dull[i])
  const rough = grain(ground, n, Math.round(GRAIN_M * perM)), near = Math.max(1, Math.round(0.25 * perM)), top = spread(up, n, near, max), topGold = spread(gold, n, near, max)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, limit = 1 + rough[i] / CALM, white = up[i] > LIGHT * limit && up[i] > top[i] / 2, amber = gold[i] > YELLOW * limit && gold[i] > topGold[i] / 2
    if (!inside(x, y)) up[i] = gold[i] = 0
    else if (white || amber) out[i] = gold[i] > 5 && gold[i] > up[i] * 0.35 ? 2 : 1
  }
  return { mask: out, up, gold, rough }
}

/** How uneven the ground is round each pixel: the mean step from one pixel to the next. Asphalt is calm, grass and trees are not. */
function grain(v, n, r) {
  const sum = new Float64Array((n + 1) * (n + 1)), out = new Float32Array(n * n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, d = Math.abs(v[i] - v[x + 1 < n ? i + 1 : i]) + Math.abs(v[i] - v[y + 1 < n ? i + n : i]); sum[(y + 1) * (n + 1) + x + 1] = d + sum[y * (n + 1) + x + 1] + sum[(y + 1) * (n + 1) + x] - sum[y * (n + 1) + x] }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const x0 = Math.max(0, x - r), x1 = Math.min(n, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(n, y + r + 1); out[y * n + x] = (sum[y1 * (n + 1) + x1] - sum[y0 * (n + 1) + x1] - sum[y1 * (n + 1) + x0] + sum[y0 * (n + 1) + x0]) / ((x1 - x0) * (y1 - y0)) }
  return out
}

/** Strokes: pieces of paint that run one way. Points are pixels. */
export function strokesOf(mask, n, perM) {
  const reach = Math.round(FEEL_M * perM), steps = Array.from({ length: WAYS }, (_, w) => { const a = (w * Math.PI) / WAYS; return Array.from({ length: 2 * reach + 1 }, (_, k) => Math.round(Math.sin(a) * (k - reach)) * n + Math.round(Math.cos(a) * (k - reach))) }), way = new Float32Array(n * n).fill(-1)
  for (let y = reach; y < n - reach; y++) for (let x = reach; x < n - reach; x++) {
    const i = y * n + x
    if (!mask[i]) continue
    let c = 0, s = 0, top = 0
    const sums = steps.map((list) => { let sum = 0; for (const d of list) if (mask[i + d]) sum++; top = Math.max(top, sum); return sum })
    sums.forEach((v, w) => { if (v >= top - 1) { const a = (2 * w * Math.PI) / WAYS, f = (v - top + 2) ** 2; c += Math.cos(a) * f; s += Math.sin(a) * f } })
    way[i] = half(Math.atan2(s, c) / 2)
  }
  const seen = new Uint8Array(n * n), out = []
  for (let i = 0; i < n * n; i++) {
    if (way[i] < 0 || seen[i]) continue
    const list = [i]; seen[i] = 1
    for (let q = 0; q < list.length; q++) for (const d of [1, -1, n, -n, n + 1, n - 1, -n + 1, -n - 1]) { const k = list[q] + d; if (way[k] >= 0 && !seen[k] && apart(way[k], way[list[q]]) < TURN) { seen[k] = 1; list.push(k) } }
    if (list.length < 0.05 * perM * perM) continue
    const stroke = shape(list, n, perM, mask)
    if (stroke) out.push(stroke)
  }
  return out
}

/** One stroke as a line of points with its width; long ones may bend. */
function shape(list, n, perM, mask) {
  const pts = list.map((i) => [(i % n) + 0.5, Math.floor(i / n) + 0.5]), mx = pts.reduce((t, p) => t + p[0], 0) / pts.length, my = pts.reduce((t, p) => t + p[1], 0) / pts.length
  let xx = 0, xy = 0, yy = 0
  for (const [x, y] of pts) { xx += (x - mx) ** 2; xy += (x - mx) * (y - my); yy += (y - my) ** 2 }
  const a = Math.atan2(2 * xy, xx - yy) / 2, ux = Math.cos(a), uy = Math.sin(a), along = pts.map(([x, y]) => (x - mx) * ux + (y - my) * uy), lo = Math.min(...along), hi = Math.max(...along), lengthM = (hi - lo + 1) / perM
  const bins = Math.max(2, Math.round(lengthM / 1.5) + 1), rows = Array.from({ length: bins }, () => [[], []])
  pts.forEach(([x, y], i) => { const b = rows[Math.round(((along[i] - lo) / (hi - lo || 1)) * (bins - 1))]; b[0].push(along[i]); b[1].push(-(x - mx) * uy + (y - my) * ux) })
  const mids = rows.filter((b) => b[0].length).map((b) => [b[0].reduce((t, v) => t + v, 0) / b[0].length, median(b[1])]), calm = mids.map(([t, v], i) => [t, i > 1 && i < mids.length - 2 ? median(mids.slice(i - 2, i + 3).map((m, k) => m[1] - ((mids[i + 2][1] - mids[i - 2][1]) * (k - 2)) / 4)) : v])
  let line = calm.map(([t, v]) => [mx + ux * t - uy * v, my + uy * t + ux * v])
  if (line.length === 2 || lengthM < 3) { const mid = pts.reduce((t, p) => [t[0] + p[0] / pts.length, t[1] + p[1] / pts.length], [0, 0]); line = [[mid[0] + ux * lo, mid[1] + uy * lo], [mid[0] + ux * hi, mid[1] + uy * hi]] }
  let bent = 0
  pts.forEach((p, i) => { const k = Math.min(line.length - 2, Math.max(0, Math.floor(((along[i] - lo) / (hi - lo || 1)) * (line.length - 1)))), [p0, p1] = [line[k], line[k + 1]], l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1; bent += Math.abs((p1[0] - p0[0]) * (p[1] - p0[1]) - (p1[1] - p0[1]) * (p[0] - p0[0])) / l })
  return { points: line, lengthM, bentM: bent / pts.length / perM, widthM: pts.length / perM / perM / lengthM, yellow: list.filter((i) => mask[i] === 2).length / list.length > 0.5 }
}

const endOf = (s, back) => { const p = back ? [...s.points].reverse() : s.points, e = p.at(-1), b = p[Math.max(0, p.length - 4)], l = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1; return { p: e, ux: (e[0] - b[0]) / l, uy: (e[1] - b[1]) / l } }

/** Lines: long strokes find each other first; crumbs of paint only make the dotted lines that are left. */
export function linesOf(strokes, perM) {
  const thin = strokes.filter((s) => s.widthM < 0.5 && s.lengthM > 0.4 && s.lengthM > 2 * s.widthM && s.bentM < (s.lengthM > 5 ? 0.22 : 0.15)), long = chains(thin.filter((s) => s.lengthM >= DASH_M), GAP_M, perM)
  const lines = long.map((parts) => lineFrom(parts, perM)).filter((l) => l.lengthM >= LINE_M && (l.fill >= SOLID || (l.dashes.length >= 3 && l.even >= 0.6)))
  const crumbs = thin.filter((s) => s.lengthM < DASH_M && !lines.some((l) => awayFrom(l.points, s.points[0]) < 0.4 * perM))
  const dotted = chains(crumbs, DOT_GAP_M, perM).map((parts) => lineFrom(parts, perM)).filter((l) => l.lengthM >= LINE_M && l.dashes.length >= 6 && l.even >= 0.75 && l.evenGap >= 0.7)
  return [...lines, ...dotted]
}

function awayFrom(line, [x, y]) {
  let best = Infinity
  for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], dx = b[0] - a[0], dy = b[1] - a[1], n = dx * dx + dy * dy || 1, t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / n)); best = Math.min(best, Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y)) }
  return best
}

const median = (v) => [...v].sort((a, b) => a - b)[v.length >> 1] ?? 0
const alike = (v) => { const usual = median(v); return v.length ? v.filter((d) => Math.abs(d - usual) < 0.35 * usual + 0.2).length / v.length : 1 }

function lineFrom(parts, perM) {
  const points = parts.flatMap((p) => p.points), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) / perM, dashes = [], gaps = []
  parts.forEach((p, i) => { const gap = i ? far(parts[i - 1].points.at(-1), p.points[0]) : Infinity; if (gap < 1.2 && p.lengthM + dashes.at(-1) > DASH_M) dashes[dashes.length - 1] += p.lengthM + gap; else { if (i) gaps.push(gap); dashes.push(p.lengthM) } })
  const painted = parts.reduce((t, p) => t + p.lengthM, 0), lengthM = points.slice(1).reduce((t, p, i) => t + far(p, points[i]), 0), usual = median(dashes)
  return { points, lengthM, parts, dashes, fill: Math.min(1, painted / lengthM), dashM: usual, gapM: median(gaps), even: alike(dashes.filter((d) => d < 2 * usual)), evenGap: alike(gaps), widthM: median(parts.map((p) => p.widthM)), yellow: parts.filter((p) => p.yellow).reduce((t, p) => t + p.lengthM, 0) > painted / 2 }
}

/** Rows of strokes that go on from each other over gaps up to `most` metres. */
function chains(thin, most, perM) {
  const pairs = [], ends = thin.flatMap((s, i) => [false, true].map((back) => ({ i, back, s, ...endOf(s, back) })))
  for (const a of ends) for (const b of ends) {
    if (a.i >= b.i) continue
    const dx = (b.p[0] - a.p[0]) / perM, dy = (b.p[1] - a.p[1]) / perM, gap = Math.hypot(dx, dy)
    if (gap > most) continue
    const shorter = Math.min(a.s.lengthM, b.s.lengthM), ahead = a.ux * dx + a.uy * dy, behind = -(b.ux * dx + b.uy * dy), turn = -(a.ux * b.ux + a.uy * b.uy)
    if (gap > 0.6 && (ahead < gap * 0.9 || behind < gap * 0.9)) continue
    if (turn < Math.cos(((shorter < DASH_M ? 16 : shorter < 4 ? 9 : 7) * Math.PI) / 180)) continue
    const offA = Math.abs(a.ux * dy - a.uy * dx), offB = Math.abs(b.ux * dy - b.uy * dx), allow = 0.2 + gap * (shorter < DASH_M ? 0.14 : 0.06)
    if (Math.min(offA, offB) > allow || Math.max(offA, offB) > allow * 2) continue
    pairs.push({ a, b, cost: gap + 6 * (offA + offB) + (a.s.yellow === b.s.yellow ? 0 : 4) + Math.abs(Math.log(a.s.lengthM / b.s.lengthM)) })
  }
  const next = new Map(), key = (e) => e.i * 2 + Number(e.back), root = thin.map((_, i) => i), find = (i) => (root[i] === i ? i : (root[i] = find(root[i])))
  for (const p of pairs.sort((x, y) => x.cost - y.cost)) { if (next.has(key(p.a)) || next.has(key(p.b)) || find(p.a.i) === find(p.b.i)) continue; next.set(key(p.a), key(p.b)); next.set(key(p.b), key(p.a)); root[find(p.a.i)] = find(p.b.i) }
  const used = new Set(), out = []
  for (let i = 0; i < thin.length; i++) for (const back of [false, true]) {
    if (used.has(i) || next.has(i * 2 + Number(!back))) continue
    const parts = []
    for (let at = i, b = back; ;) { used.add(at); parts.push(b ? { ...thin[at], points: [...thin[at].points].reverse() } : thin[at]); const k = next.get(at * 2 + Number(b)); if (k === undefined) break; at = k >> 1; b = !(k & 1) }
    out.push(parts)
  }
  return out
}

/** Share of a straight way, metre by metre, where paint stands out from both sides; `from` and `to` bound its longest piece. */
function pieceOn(v, n, perM, [x0, y0], ux, uy, reachM) {
  const cell = (x, y) => { const i = Math.floor(x), j = Math.floor(y); return i < 0 || j < 0 || i >= n || j >= n ? 0 : v[j * n + i] }, side = 0.45 * perM
  let best = { m: 0 }, start = -1, hole = 0, on = 0
  const steps = Math.round(reachM * perM)
  for (let d = 1; d <= steps + 3; d++) {
    const x = x0 + ux * d, y = y0 + uy * d, mid = Math.max(cell(x, y), cell(x - uy * 0.8, y + ux * 0.8), cell(x + uy * 0.8, y - ux * 0.8)), yes = d <= steps && mid > FAINT && mid > 1.6 * Math.max(cell(x - uy * side, y + ux * side), cell(x + uy * side, y - ux * side))
    if (yes) { on++; if (start < 0) start = d; hole = 0; if (d - start + 1 > best.m * perM) best = { m: (d - start + 1) / perM, from: start / perM, to: d / perM } } else if (start >= 0 && ++hole > 0.25 * perM) start = -1
  }
  return { ...best, share: on / steps }
}

/** Goes on from both ends of a line while the next piece of it, perhaps worn or in the shade, lies where it must. */
export function extend(line, { up, gold }, n, perM, others = []) {
  const v = line.yellow ? gold : up, solid = line.fill >= SOLID, reach = solid ? 3 : Math.min(GAP_M + 3, line.dashM + line.gapM + 1.5)
  const grow = (points) => {
    const out = [...points]
    while (out.length < 600) {
      const e = out.at(-1), b = out.findLast((q) => Math.hypot(q[0] - e[0], q[1] - e[1]) > 9 * perM) ?? out[0], l = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1, ux = (e[0] - b[0]) / l, uy = (e[1] - b[1]) / l
      let best = null
      for (let a = -4; a <= 4; a++) for (let o = -2; o <= 2; o++) {
        const t = (a * Math.PI) / 240, c = ux * Math.cos(t) - uy * Math.sin(t), s = ux * Math.sin(t) + uy * Math.cos(t), p = [e[0] - s * o, e[1] + c * o], r = pieceOn(v, n, perM, p, c, s, solid ? reach : reach + 1.5 * line.dashM + 1.5)
        if (solid ? r.share < 0.6 : r.m < Math.max(0.6, 0.6 * line.dashM) || r.m > 1.6 * line.dashM + 0.8 || r.from > reach - 0.5 * line.dashM) continue
        const worth = (solid ? r.share * 3 : r.m) - Math.abs(a) * 0.06 - Math.abs(o) * 0.06, to = r.to
        if (!best || worth > best.worth) best = { worth, p: [p[0] + c * to * perM, p[1] + s * to * perM] }
      }
      if (!best) break
      out.push(best.p)
      if (others.some((l) => awayFrom(l.points, best.p) < 0.4 * perM)) break
    }
    return out
  }
  return { ...line, points: grow([...grow(line.points)].reverse()).reverse() }
}

/** Crossings: rows of bars side by side. `bars` is how many were seen, `from` and `to` the middle of the first and the last one. */
export function zebrasOf(strokes, perM, { up }, n) {
  const bars = strokes.filter((s) => s.widthM > 0.2 && s.widthM < 0.9 && s.lengthM > 1.4 && s.lengthM < 7 && s.lengthM > 2 * s.widthM).map((s) => { const a = s.points[0], b = s.points.at(-1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { s, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, ux: (b[0] - a[0]) / l, uy: (b[1] - a[1]) / l, l: s.lengthM } })
  const next = (a, side, pitch) => bars.map((b) => {
    const dx = (b.x - a.x) / perM, dy = (b.y - a.y) / perM, across = (-a.uy * dx + a.ux * dy) * side, along = Math.abs(a.ux * dx + a.uy * dy), same = Math.abs(a.ux * b.ux + a.uy * b.uy)
    return across > 0.5 && across < 2.1 && along < 0.9 * across + 0.3 && same > 0.97 && Math.min(a.l, b.l) / Math.max(a.l, b.l) > 0.55 && (!pitch || Math.abs(across - pitch) < 0.35 * pitch || Math.abs(across - 2 * pitch) < 0.35 * pitch) ? { b, across } : null
  }).filter(Boolean).sort((p, q) => p.across - q.across)[0]
  const used = new Set(), out = []
  for (const a of bars) {
    if (used.has(a)) continue
    const row = [a]; let pitch = 0
    for (const side of [1, -1]) for (;;) { const end = side > 0 ? row.at(-1) : row[0], turn = Math.sign(end.ux * a.ux + end.uy * a.uy) || 1, hit = next(end, side * turn, pitch); if (!hit || used.has(hit.b) || row.includes(hit.b)) break; pitch ||= hit.across; if (side > 0) row.push(hit.b); else row.unshift(hit.b) }
    if (row.length < 4) continue
    row.forEach((b) => used.add(b))
    for (const end of [0, 1]) for (let k = 0; k < 30; k++) {
      const [e, d] = end ? [row.at(-1), row.at(-2)] : [row[0], row[1]], far = Math.hypot(e.x - d.x, e.y - d.y) / perM, f = (pitch / far) || 1, at = [e.x + (e.x - d.x) * f, e.y + (e.y - d.y) * f], half = (e.l / 2) * perM
      const hit = [0, -0.2, 0.2].map((o) => [at[0] - e.uy * o * perM, at[1] + e.ux * o * perM]).find((p) => barAt(up, n, perM, p, e, half, pitch / 2))
      if (!hit) break
      const bar = { ...e, x: hit[0], y: hit[1], s: { ...e.s, points: [[hit[0] - e.ux * half, hit[1] - e.uy * half], [hit[0] + e.ux * half, hit[1] + e.uy * half]], guessed: true } }
      if (end) row.push(bar); else row.unshift(bar)
    }
    out.push({ bars: row, count: row.length, pitchM: pitch, deepM: median(row.map((b) => b.l)), from: [row[0].x, row[0].y], to: [row.at(-1).x, row.at(-1).y], yellow: row.filter((b) => b.s.yellow).length > row.length / 2, strokes: row.map((b) => b.s) })
  }
  return out
}

/** Paint along most of a bar, and bare road on one of its sides. */
function barAt(up, n, perM, [x, y], { ux, uy }, half, gapM) {
  const share = (off) => { let on = 0, all = 0; for (let d = -half; d <= half; d++) { const i = Math.floor(x + ux * d - uy * off), j = Math.floor(y + uy * d + ux * off); all++; if (i >= 0 && j >= 0 && i < n && j < n && up[j * n + i] > FAINT) on++ } return on / all }
  return share(0) > 0.6 && Math.min(share(gapM * perM), share(-gapM * perM)) < 0.45
}

const ASIDE_M = [0.5, 0.7, 0.9, 1.1]
const ALIKE = 13
const LANE_ASIDE_M = [0.8, 1.2, 1.6, 2, 2.4]
/** Paint is this much lighter than the lighter one of its sides; the stone of a kerb is not. */
const BRIGHT = 38
/** What lies on both sides of a line: paint has the same road on its left and its right, a kerb or a wall has not. */
function groundBeside(line, { data, size: n, channels: c }, perM) {
  const sides = [1, -1].map(() => [[], [], []]), diff = [], over = [], further = [0, 0]
  for (let i = 1; i < line.points.length; i++) {
    const [a, b] = [line.points[i - 1], line.points[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l
    for (let d = 0; d < l; d += perM / 2) {
      const two = [1, -1].map((side) => { const at = ASIDE_M.map((m) => { const x = Math.floor(a[0] + ux * d + uy * m * side * perM), y = Math.floor(a[1] + uy * d - ux * m * side * perM); return x < 0 || y < 0 || x >= n || y >= n ? null : [0, 1, 2].map((k) => data[(y * n + x) * c + k]) }).filter(Boolean); return at.length ? [0, 1, 2].map((k) => median(at.map((p) => p[k]))) : null })
      if (!two[0] || !two[1]) continue
      // A lane goes on past the line where the same road lies there over its whole width.
      ;[1, -1].forEach((side, s) => { const on = LANE_ASIDE_M.filter((m) => { const x = Math.floor(a[0] + ux * d + uy * m * side * perM), y = Math.floor(a[1] + uy * d - ux * m * side * perM); return x >= 0 && y >= 0 && x < n && y < n && [0, 1, 2].every((k) => Math.abs(data[(y * n + x) * c + k] - two[s][k]) < 1.5 * ALIKE) }).length; if (on >= LANE_ASIDE_M.length - 1) further[s]++ })
      two.forEach((v, s) => v.forEach((x, k) => sides[s][k].push(x)))
      diff.push(Math.max(...[0, 1, 2].map((k) => Math.abs(two[0][k] - two[1][k]))))
      const peak = Math.max(...[-1, 0, 1].map((o) => { const x = Math.floor(a[0] + ux * d + uy * o), y = Math.floor(a[1] + uy * d - ux * o), i = (y * n + x) * c; return x < 0 || y < 0 || x >= n || y >= n ? 0 : (data[i] + data[i + 1] + data[i + 2]) / 3 }))
      over.push(peak - Math.max(...two.map((v) => (v[0] + v[1] + v[2]) / 3)))
    }
  }
  const [left, right] = sides.map((s) => s.map(median)), grey = (v) => Math.max(...v) - Math.min(...v)
  return { lane: further.map((v) => v > 0.6 * diff.length), left, right, apart: Math.max(...[0, 1, 2].map((k) => Math.abs(left[k] - right[k]))), spread: median(diff), over: over.sort((a, b) => b - a)[Math.floor(over.length * Math.min(0.9, line.fill / 2))] ?? 0, grey: Math.max(grey(left), grey(right)) }
}

/** Mean lightness of paint over its ground. */
const STRONG = 28
/** Direction of the nearest line within `far` pixels. */
function alongOf(lines, [x, y], far) {
  let best = null
  for (const l of lines) for (let i = 1; i < l.points.length; i++) { const [a, b] = [l.points[i - 1], l.points[i]], d = awayFrom([a, b], [x, y]); if (d < (best?.d ?? far)) { const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; best = { d, u: [(b[0] - a[0]) / n, (b[1] - a[1]) / n] } } }
  return best?.u ?? null
}
const ARROW_M = { length: [2.4, 7.5], wide: [0.45, 2.2], area: [0.5, 4] }
/** Arrows in the lanes: a stem with a wider head. `way` points ahead, `turn` says where the head leaves the stem. */
export function arrowsOf({ mask, up, rough }, n, perM, taken, lines) {
  const seen = new Uint8Array(n * n), out = [], reach = 2
  for (let i = 0; i < n * n; i++) {
    if (!mask[i] || seen[i] || taken[i]) continue
    const list = [i]; seen[i] = 1
    for (let q = 0; q < list.length && list.length < 6 * perM * perM; q++) { const x = list[q] % n, y = (list[q] / n) | 0; for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) { const u = x + a, v = y + b, k = v * n + u; if (u >= 0 && v >= 0 && u < n && v < n && mask[k] && !seen[k] && !taken[k]) { seen[k] = 1; list.push(k) } } }
    const area = list.length / perM / perM
    if (area < ARROW_M.area[0] || area > ARROW_M.area[1]) continue
    const pts = list.map((k) => [(k % n) + 0.5, ((k / n) | 0) + 0.5]), mx = pts.reduce((t, p) => t + p[0], 0) / pts.length, my = pts.reduce((t, p) => t + p[1], 0) / pts.length
    let xx = 0, xy = 0, yy = 0
    for (const [x, y] of pts) { xx += (x - mx) ** 2; xy += (x - mx) * (y - my); yy += (y - my) ** 2 }
    const t = Math.atan2(2 * xy, xx - yy) / 2; let ux = Math.cos(t), uy = Math.sin(t)
    let rows = pts.map(([x, y]) => [((x - mx) * ux + (y - my) * uy) / perM, (-(x - mx) * uy + (y - my) * ux) / perM]), lo = Math.min(...rows.map((r) => r[0])), hi = Math.max(...rows.map((r) => r[0]))
    const length = hi - lo, widest = (from, to) => { const v = rows.filter((r) => r[0] >= from && r[0] < to).map((r) => r[1]).sort((a, b) => a - b); return v.length ? [v[Math.floor(v.length * 0.03)], v[Math.floor(v.length * 0.97)]] : [0, 0] }
    if (length < ARROW_M.length[0] * 0.75 || length > ARROW_M.length[1]) continue
    const white = list.filter((k) => mask[k] === 1).length > 0.7 * list.length, strong = list.reduce((t, k) => t + up[k], 0) / list.length, calm = list.filter((k) => rough[k] < CALM).length > 0.7 * list.length, beside = alongOf(lines, [mx, my], 7 * perM)
    if (!white || strong < STRONG || !calm || !beside || Math.abs(ux * beside[0] + uy * beside[1]) < 0.94) continue
    const third = length / 2.6, [a0, a1] = widest(lo, lo + third), [b0, b1] = widest(hi - third, hi + 1), ahead = b1 - b0 > a1 - a0
    const head = Math.max(a1 - a0, b1 - b0), stem = Math.min(a1 - a0, b1 - b0)
    if (head < ARROW_M.wide[0] || head > ARROW_M.wide[1]) continue
    const plain = length >= ARROW_M.length[0] && head >= 1.7 * stem
    if (!ahead) { ux = -ux; uy = -uy; rows = rows.map(([p, q]) => [-p, -q]); [lo, hi] = [-hi, -lo] }
    const tail = rows.filter((r) => r[0] < lo + third).map((r) => r[1]), axis = tail.reduce((v, q) => v + q, 0) / (tail.length || 1), top = rows.filter((r) => r[0] > hi - third).map((r) => r[1] - axis), right = Math.max(...top), left = -Math.min(...top)
    out.push({ at: [mx, my], way: [ux, uy], lengthM: length, turn: !plain ? 'unclear' : right > 2 * left && right > 0.5 ? 'right' : left > 2 * right && left > 0.5 ? 'left' : 'through', headM: head, areaM2: area })
  }
  return out
}

/** All paint of a photo. Bars of a crossing are no lines. */
export function readPaint(photo, perM, inside) {
  const n = photo.size, seen = paintMask(photo, perM, inside), strokes = strokesOf(seen.mask, n, perM), zebras = zebrasOf(strokes, perM, seen, n), bars = new Set(zebras.flatMap((z) => z.strokes))
  const core = linesOf(strokes.filter((s) => !bars.has(s)), perM), lines = core.map((l) => extend(l, seen, n, perM, core.filter((o) => o !== l))).sort((a, b) => b.fill * b.lengthM - a.fill * a.lengthM), kept = []
  for (const l of lines) { const mids = l.points.filter((_, i) => i % 2 === 0); if (!kept.some((k) => mids.filter((p) => awayFrom(k.points, p) < 0.3 * perM).length > 0.7 * mids.length)) kept.push(l) }
  for (const l of kept) { l.beside = groundBeside(l, photo, perM); l.kerb = !(l.yellow || l.beside.over >= BRIGHT || (l.fill < SOLID && l.dashes.length >= 3 && l.even >= 0.7 && l.beside.over >= 0.75 * BRIGHT && l.beside.apart <= ALIKE)) }
  const taken = new Uint8Array(n * n), cover = (points, r) => { for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; for (let d = 0; d <= l; d++) for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { const x = Math.floor(a[0] + ((b[0] - a[0]) * d) / l + u), y = Math.floor(a[1] + ((b[1] - a[1]) * d) / l + v); if (x >= 0 && y >= 0 && x < n && y < n) taken[y * n + x] = 1 } } }
  for (const l of kept) cover(l.points, Math.round(0.3 * perM))
  for (const s of bars) cover(s.points, Math.round(0.35 * perM))
  const arrows = arrowsOf(seen, n, perM, taken, kept)
  // Short pieces that are as bright as paint and lie on one road: bars of a wedge, ends of a box, stop lines.
  const bits = strokes.filter((s) => !bars.has(s) && s.lengthM > 1 && s.lengthM < 12 && s.widthM > 0.08 && s.widthM < 0.75 && s.lengthM > 1.8 * s.widthM && s.bentM < 0.25).filter((s) => {
    const mid = s.points[s.points.length >> 1]
    if (kept.some((l) => s.points.filter((p) => awayFrom(l.points, p) < 0.35 * perM).length > 0.6 * s.points.length) || arrows.some((a) => Math.hypot(mid[0] - a.at[0], mid[1] - a.at[1]) < (a.lengthM / 2) * perM)) return false
    const [p, q] = [s.points[0], s.points.at(-1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, steps = Math.round(l)
    let sum = 0, calm = 0
    for (let d = 0; d <= steps; d++) { const k = Math.floor(p[1] + ((q[1] - p[1]) * d) / steps) * n + Math.floor(p[0] + ((q[0] - p[0]) * d) / steps); sum += seen.up[k]; if (seen.rough[k] < 1.5 * CALM) calm++ }
    if (sum / (steps + 1) < STRONG || calm < 0.7 * steps) return false
    const beside = alongOf(kept, mid, 7 * perM)
    if (!beside) return false
    // A bar across the lanes hangs on a line.
    return Math.abs(((q[0] - p[0]) * beside[0] + (q[1] - p[1]) * beside[1]) / l) > 0.96 || kept.some((k) => !k.kerb && Math.min(awayFrom(k.points, p), awayFrom(k.points, q)) < 0.9 * perM)
  }).map((s) => ({ points: s.lengthM > 2.5 ? extend({ points: s.points, fill: 1, yellow: s.yellow }, seen, n, perM, core).points : s.points, lengthM: s.lengthM, widthM: s.widthM, yellow: s.yellow }))
  const light = (i) => (photo.data[i * photo.channels] + photo.data[i * photo.channels + 1] + photo.data[i * photo.channels + 2]) / 3
  /** Most of the ground round a pixel is calm and not in deep shade. */
  const clear = (x, y, r) => { let on = 0, all = 0; for (let b = y - r; b <= y + r; b += 4) for (let a = x - r; a <= x + r; a += 4) { if (a < 0 || b < 0 || a >= n || b >= n) continue; all++; if (seen.rough[b * n + a] < CALM && light(b * n + a) > SHADE) on++ } return all > 0 && on / all > 0.6 }
  return { ...seen, strokes, zebras, lines: kept, arrows, bits, clear }
}
