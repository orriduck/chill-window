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
    if ((white || amber) && inside(x, y)) out[i] = gold[i] > 5 && gold[i] > up[i] * 0.35 ? 2 : 1
  }
  return out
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
  const bins = Math.max(2, Math.round(lengthM / 1.5) + 1), sum = Array.from({ length: bins }, () => [0, 0, 0])
  pts.forEach((p, i) => { const b = sum[Math.round(((along[i] - lo) / (hi - lo || 1)) * (bins - 1))]; b[0] += p[0]; b[1] += p[1]; b[2]++ })
  let line = sum.filter((b) => b[2]).map((b) => [b[0] / b[2], b[1] / b[2]])
  if (line.length === 2 || lengthM < 3) { const mid = pts.reduce((t, p) => [t[0] + p[0] / pts.length, t[1] + p[1] / pts.length], [0, 0]); line = [[mid[0] + ux * lo, mid[1] + uy * lo], [mid[0] + ux * hi, mid[1] + uy * hi]] }
  let bent = 0
  pts.forEach((p, i) => { const k = Math.min(line.length - 2, Math.max(0, Math.floor(((along[i] - lo) / (hi - lo || 1)) * (line.length - 1)))), [p0, p1] = [line[k], line[k + 1]], l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1; bent += Math.abs((p1[0] - p0[0]) * (p[1] - p0[1]) - (p1[1] - p0[1]) * (p[0] - p0[0])) / l })
  return { points: line, lengthM, bentM: bent / pts.length / perM, widthM: pts.length / perM / perM / lengthM, yellow: list.filter((i) => mask[i] === 2).length / list.length > 0.5 }
}

const endOf = (s, back) => { const p = back ? [...s.points].reverse() : s.points, e = p.at(-1), b = p[Math.max(0, p.length - 4)], l = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1; return { p: e, ux: (e[0] - b[0]) / l, uy: (e[1] - b[1]) / l } }

/** Lines: long strokes find each other first; crumbs of paint only make the dotted lines that are left. */
export function linesOf(strokes, perM) {
  const thin = strokes.filter((s) => s.widthM < 0.5 && s.lengthM > 0.4 && s.lengthM > 2 * s.widthM && s.bentM < 0.15), long = chains(thin.filter((s) => s.lengthM >= DASH_M), GAP_M, perM)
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
  return { points, lengthM, parts, dashes, fill: Math.min(1, painted / lengthM), dashM: usual, gapM: median(gaps), even: alike(dashes.filter((d) => d < 2 * usual)), evenGap: alike(gaps), yellow: parts.filter((p) => p.yellow).reduce((t, p) => t + p.lengthM, 0) > painted / 2 }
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
