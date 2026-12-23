import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { lineLengthInsideCircle, makeFrame, round, simplifyIndices } from './geo.mjs'
import { CORRIDOR_LINE_M, lineIndex, lineWithin } from './corridor.mjs'
import { RADIUS_M, overpass } from './osm.mjs'

/** Yard tracks lie 4-5 m apart: the 2 m tolerance of roads would push neighbours together. */
export const YARD_RAIL_TOLERANCE_M = 0.3
/** Past the city disk only the tracks beside the real line are kept: the train passes them, the city hides the rest. */
export const LINE_RAIL_HALF_M = 120
const LINE_QUERY_STEP_M = 250
const STEP_M = 8
/** Lateral offset (m) of the second running track of a double line. */
const PAIR_M = [2.5, 6.5]
const OPEN_LINE_HALF_M = 20
const OPEN_LINE_MIN_M = 300
const OPEN_LINE_GAP_M = 80
const PAIR_JOIN_M = 80
const KINDS = new Set(['rail', 'narrow_gauge'])

/**
 * Open-air tracks of the city disk, and of the band along the real line past it, in the station frame. Nodes shared by two ways (switches, diamonds) are kept
 * through the simplification, so the ways still meet. `mouths` lists the ends that go on in a tunnel (0 first, 1 last point).
 */
export function yardRails(elements, frame, beside = () => false) {
  const ways = elements.filter((e) => e.type === 'way' && KINDS.has(e.tags?.railway) && e.tags.tunnel !== 'yes' && e.geometry?.length > 1)
  const key = (g) => `${g.lat},${g.lon}`
  const uses = new Map()
  for (const w of ways) for (const g of w.geometry) uses.set(key(g), (uses.get(key(g)) ?? 0) + 1)
  const tunnelNodes = new Set(elements.filter((e) => e.type === 'way' && KINDS.has(e.tags?.railway) && e.tags.tunnel === 'yes').flatMap((w) => [w.geometry[0], w.geometry.at(-1)].map(key)))
  const rails = []
  for (const w of ways) {
    const en = w.geometry.map((g) => frame.toEN(g.lat, g.lon))
    if (lineLengthInsideCircle(en, RADIUS_M) <= 0 && !en.some((p) => beside(...frame.enToTrack(...p)))) continue
    const keep = new Set()
    let from = 0
    for (let i = 1; i < en.length; i++) {
      if (i < en.length - 1 && uses.get(key(w.geometry[i])) < 2) continue
      for (const k of simplifyIndices(en.slice(from, i + 1), YARD_RAIL_TOLERANCE_M)) keep.add(from + k)
      from = i
    }
    const t = w.tags
    const local = [...keep].sort((a, b) => a - b).map((i) => frame.enToTrack(...en[i]).map((v) => round(v, 1)))
    const mouths = [w.geometry[0], w.geometry.at(-1)].flatMap((g, end) => (tunnelNodes.has(key(g)) ? [end] : []))
    rails.push({ id: `way/${w.id}`, kind: t.railway, service: t.service, usage: t.usage, gauge: t.gauge, electrified: t.electrified, bridge: t.bridge, layer: t.layer, ...(mouths.length ? { mouths } : {}), local })
  }
  return rails.sort((a, b) => Number(a.id.slice(4)) - Number(b.id.slice(4)))
}

const cumulative = (line) => line.reduce((s, p, i) => (s.push(i ? s[i - 1] + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), s), [])

/** Stretches [from, to] (m along the leg) with only the travelled track and a second one on its left. */
function pairLeftStretches(rails, line, sign) {
  const along = cumulative(line), segs = []
  for (const r of rails) if (!['crossover', 'spur'].includes(r.service)) for (let i = 1; i < r.local.length; i++) segs.push([...r.local[i - 1], ...r.local[i]])
  const out = []
  let i = 1
  for (let s = 0; s < along.at(-1); s += STEP_M) {
    while (i < line.length - 1 && along[i] < s) i++
    const [p, q] = [line[i - 1], line[i]], len = along[i] - along[i - 1] || 1, t = (s - along[i - 1]) / len
    const u = [((q[0] - p[0]) / len) * sign, ((q[1] - p[1]) / len) * sign], at = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
    const lefts = []
    for (const [a0, l0, a1, l1] of segs) {
      const s0 = (a0 - at[0]) * u[0] + (l0 - at[1]) * u[1], s1 = (a1 - at[0]) * u[0] + (l1 - at[1]) * u[1]
      if (s0 === s1 || s0 * s1 > 0) continue
      const w = s0 / (s0 - s1)
      const left = -(a0 + (a1 - a0) * w - at[0]) * u[1] + (l0 + (l1 - l0) * w - at[1]) * u[0]
      if (Math.abs(left) < OPEN_LINE_HALF_M && Math.abs(left) > 1) lefts.push(left)
    }
    if (!lefts.length || lefts.some((l) => l < PAIR_M[0] || l > PAIR_M[1])) continue
    const last = out.at(-1)
    if (last && s - last[1] <= OPEN_LINE_GAP_M) last[1] = s
    else out.push([s, s])
  }
  return out.filter(([a, b]) => b - a >= OPEN_LINE_MIN_M)
}

/**
 * The game draws its second running track on the right of the train. Where the open line has it on the left, the mapped
 * one would be a third track: it joins the travelled track at each end of the stretch and is left out between.
 */
export function withoutLeftPair(rails, [inbound, outbound]) {
  for (const [line, sign] of [[inbound, -1], [outbound, 1]]) {
    const stretches = pairLeftStretches(rails, line, sign), along = cumulative(line)
    if (!stretches.length) continue
    const project = ([a, l]) => {
      let best = { d: Infinity }
      for (let i = 1; i < line.length; i++) {
        const [p, q] = [line[i - 1], line[i]], da = q[0] - p[0], dl = q[1] - p[1], len = Math.hypot(da, dl) || 1
        const t = Math.max(0, Math.min(1, ((a - p[0]) * da + (l - p[1]) * dl) / (len * len)))
        const d = Math.hypot(a - p[0] - da * t, l - p[1] - dl * t)
        if (d < best.d) best = { d, s: along[i - 1] + len * t, left: (((a - p[0]) * -dl + (l - p[1]) * da) / len) * sign, n: [(-dl / len) * sign, (da / len) * sign] }
      }
      return best
    }
    rails = rails.flatMap((r) => {
      const ends = r.local.map(project)
      if (!ends.some((e) => e.d < OPEN_LINE_HALF_M)) return [r]
      const parts = [[]]
      let cut = false
      const push = (point, e) => {
        const hit = e.d < PAIR_M[1] + 1 && e.left > (r.service ? -1 : PAIR_M[0]) && stretches.find(([from, to]) => e.s > from && e.s < to)
        const inside = hit ? Math.min(e.s - hit[0], hit[1] - e.s) : 0
        if (inside > PAIR_JOIN_M || (hit && r.service)) {
          cut = true
          if (parts.at(-1).length) parts.push([])
          return
        }
        if (!hit) return parts.at(-1).push(point)
        cut = true
        const w = inside / PAIR_JOIN_M, shift = -e.left * w * w * (3 - 2 * w)
        parts.at(-1).push([round(point[0] + e.n[0] * shift, 1), round(point[1] + e.n[1] * shift, 1)])
      }
      push(r.local[0], ends[0])
      for (let i = 1; i < r.local.length; i++) {
        const [p, q] = [r.local[i - 1], r.local[i]], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / STEP_M)
        for (let k = 1; k <= n; k++) {
          const m = k === n ? q : [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]
          push(m.map((v) => round(v, 1)), k === n ? ends[i] : project(m))
        }
      }
      return cut ? parts.filter((local) => local.length > 1).map((local) => ({ ...r, local })) : [r]
    })
  }
  return rails
}

/** Real line of both legs past the city disk (osm/<id>.line.json), or none when the station has no traced line. */
function realLine(id, osmDir, lineM) {
  const path = join(osmDir, `${id}.line.json`)
  if (!existsSync(path)) return []
  const real = JSON.parse(readFileSync(path, 'utf8'))
  return ['inbound', 'outbound'].map((leg) => lineWithin(real[leg].line, lineM))
}

function lineQuery(lines, frame) {
  const b = (frame.travelBearingDeg * Math.PI) / 180
  return lines
    .map((line) => {
      const pts = []
      let run = LINE_QUERY_STEP_M
      line.forEach(([a, l], i) => {
        if (i) run += Math.hypot(a - line[i - 1][0], l - line[i - 1][1])
        if (run < LINE_QUERY_STEP_M && i < line.length - 1) return
        run = 0
        pts.push(frame.fromEN(a * Math.sin(b) - l * Math.cos(b), a * Math.cos(b) + l * Math.sin(b)).map((v) => v.toFixed(5)).join(','))
      })
      return `way["railway"~"^(rail|narrow_gauge)$"](around:${LINE_RAIL_HALF_M},${pts.join(',')});`
    })
    .join('')
}

/** Refresh only the tracks of an existing station card. Its frame, buildings and streets stay as they are. */
export async function writeYardRails(st, osmDir, lineM = CORRIDOR_LINE_M) {
  const path = join(osmDir, `${st.id}.json`)
  const card = JSON.parse(readFileSync(path, 'utf8'))
  const [lat, lon] = card.frame.origin
  const frame = makeFrame(lat, lon, card.frame.travelBearingDeg)
  const lines = realLine(st.id, osmDir, lineM)
  const dist = lineIndex(lines, LINE_RAIL_HALF_M)
  const res = await overpass(`[out:json][timeout:90];(way["railway"~"^(rail|narrow_gauge)$"](around:${RADIUS_M},${lat},${lon});${lineQuery(lines, frame)});out tags geom;`, st.country)
  const before = card.rails.length
  card.rails = yardRails(res.json.elements, frame, (a, l) => dist(a, l) <= LINE_RAIL_HALF_M)
  if (lines.length) {
    if (!JSON.parse(readFileSync(join(osmDir, `${st.id}.line.json`), 'utf8')).terminus) card.rails = withoutLeftPair(card.rails, lines)
    card.railsLineM = lineM
  }
  card.railsOsmTimestamp = res.json.osm3s?.timestamp_osm_base
  writeFileSync(path, JSON.stringify(card) + '\n')
  return { id: st.id, before, after: card.rails.length, endpoint: res.endpoint }
}
