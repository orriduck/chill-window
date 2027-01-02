import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cachePath, readCache, writeCache } from './http.mjs'
import { PLATFORM_SPAN_M, makeFrame } from './geo.mjs'
import { overpass } from './osm.mjs'
import { OSM_DIR, ROOT } from './paths.mjs'

export const REAL_ZONE_M = 9_600
export const REAL_BLEND_END_M = 10_000
export const REAL_STEP_M = 8
export const REAL_MAX_CURVATURE = 1 / 190
const FETCH_RADIUS_M = 11_500
const SKIP_SERVICE = new Set(['yard', 'spur'])
const START_RAMP_M = 130
const LOOKAHEAD_M = 80
const PURSUIT_STEP_M = 4
const MAX_KAPPA_RATE = 7.5e-5

/** Where a line must head when the next station's bearing alone does not pick it (e.g. a terminus that leaves backwards). */
const LINE_VIA = {
  'emeril-junction': {
    inbound: [52.9458, -66.1930], outbound: [53.15, -66.20],
    straightM: [200, 35], maxTurnDeg: 32, rampM: 48
  },
  // CanVec nodes in the remote Menihek approaches have coarse-angle joins.
  menihek: { maxTurnDeg: 28, maxRate: 5e-5 },
  schefferville: {
    straightM: [188, 40], rampM: 48, maxTurnDeg: 32,
    inbound: [54.722673, -66.7561416]
  },
  // Both ends of this short freight branch lie inside the 10 km search.
  'baie-comeau': {
    inbound: [49.2131364, -68.222296], outbound: [49.2327957, -68.1353521],
    maxTurnDeg: 32, straightM: [202, 40], rampM: 48, easeEndM: 80
  },
  // The curve north of the Saint-Charles begins just beyond the crossover.
  // These five yard ways are the continuous link from the Bridge crossover
  // to the disused Charlevoix approach. Keep the inbound VIA path independent.
  'quebec-city': {
    includeDisused: true, yardLink: [1183294000, 1183293215, 103874580, 1019277414, 1445316613],
    outbound: [46.8851517, -71.1473256], outboundRampM: 100
  },
  // The passenger stop precedes the disused continuation towards Clermont.
  'la-malbaie': { includeDisused: true, straightM: [120, 60], maxRate: 5e-5, rampM: 48, maxTurnDeg: 28, outbound: [47.6975362, -70.2227939] },
  // The straight portions of the two covered platforms end before both
  // curves. Keep the eight-car loading area straight between these points.
  providence: { straightM: [188, 28], rampM: 48 },
  rochester: { straightM: [188, 60], rampM: 48 },
  'new-haven-union': { inbound: [41.2314079, -73.0222471] },
  omaha: {
    straightM: [116, 116],
    rampM: 48,
    inbound: [[41.242518, -95.943328], [41.218962, -95.964146], [41.199494, -96.038901]],
    outbound: [[41.238572, -95.916001], [41.215573, -95.931034], [41.195172, -95.929269], [41.183203, -95.912497], [41.168477, -95.890309]]
  },
  'denver-union': {
    straightM: [154, 48],
    rampM: 48,
    maxTurnDeg: 28,
    stubInbound: true,
    outbound: [[39.765012, -104.992649], [39.776524, -104.979521], [39.796357, -104.953420], [39.813960, -104.931440]]
  },
  'fort-morgan': {
    straightM: [120, 120],
    rampM: 48,
    inbound: [[40.245889, -103.829776], [40.244702, -103.859693], [40.243192, -103.897920]],
    outbound: [[40.247874, -103.779063], [40.249238, -103.743988], [40.251059, -103.697212]]
  },
  'mccook': {
    straightM: [120, 120],
    rampM: 48,
    inbound: [[40.196013, -100.650220], [40.199977, -100.684197], [40.209150, -100.719545]],
    outbound: [[40.196540, -100.600580], [40.202372, -100.566183], [40.216108, -100.534864]]
  },
  'hastings-ne': {
    straightM: [120, 120],
    rampM: 48,
    inbound: [[40.582678, -98.414744], [40.582601, -98.450046], [40.592474, -98.497033]],
    outbound: [[40.584848, -98.363297], [40.586789, -98.316555], [40.588372, -98.278310]]
  },
  'lincoln-ne': {
    straightM: [120, 120],
    rampM: 48,
    inbound: [[40.799468, -96.724404], [40.785104, -96.740156], [40.768445, -96.782446]],
    outbound: [[40.820754, -96.711096], [40.843272, -96.668473], [40.869006, -96.619433]]
  },
  oreway: {
    straightM: [180, 48],
    rampM: 48,
    maxTurnDeg: 28,
    inbound: [[52.4856, -65.8465]],
    outbound: [[52.64, -65.94]]
  },
  'port-cartier': {
    straightM: [220, 100],
    rampM: 48,
    inbound: [[50.0349646, -66.832401], [50.0449294, -66.8676085], [50.0492928, -66.8969011], [50.0741946, -66.9728797]],
    outbound: [[50.0312795, -66.8203993], [50.0342311, -66.7940901]]
  },
  'waterville-me': {
    straightM: [120, 120],
    rampM: 48,
    maxTurnDeg: 28,
    inbound: [[44.553233, -69.628233], [44.546318, -69.625065], [44.538696, -69.629050]],
    outbound: [[44.575826, -69.610291], [44.588101, -69.596146], [44.595587, -69.596925], [44.608074, -69.593425], [44.630421, -69.587080]]
  },
  'jackman-me': {
    straightM: [120, 120],
    rampM: 48,
    maxTurnDeg: 28,
    inbound: [[45.626544, -70.239191], [45.630470, -70.219560], [45.633310, -70.174610]],
    outbound: [[45.623382, -70.251703], [45.597610, -70.255240], [45.588500, -70.320000]]
  },
  'zurich-hb': { outbound: [[47.37202, 8.52274], [47.36521, 8.53008], [47.3512642, 8.5332307], [47.32715, 8.547], [47.303164, 8.5574785], [47.301714, 8.5586617], [47.299219, 8.5609248], [47.2963096, 8.5639422], [47.2949506, 8.5654535], [47.2876457, 8.5738017], [47.2721653, 8.5832926]], outboundEndM: 14_000 },
  sargans: { outbound: [47.13847, 9.48932] },
  'innsbruck-hbf': { inbound: [47.2637, 11.2629] },
  gyor: { inbound: [47.7158, 17.496] },
  nis: { inbound: [43.39087, 21.78689], maxTurnDeg: 15 },
  'budapest-keleti': { inbound: [47.4472, 18.975], outbound: [47.4797, 19.2111] },
  szeged: { inbound: [46.3102, 20.0663], outbound: [46.1922, 20.0295] },
  'istanbul-marmaray': { maxTurnDeg: 16 },
  sivas: { inbound: [39.7241, 36.8714], maxTurnDeg: 15 },
  erzincan: { maxTurnDeg: 17 },
  erzurum: { maxTurnDeg: 17 },
  kars: { maxTurnDeg: 15 },
  akhalkalaki: { maxTurnDeg: 15 },
  ganja: { maxTurnDeg: 14 },
  'baku-central': { inbound: [40.44036, 49.77355], outbound: [40.42737, 49.94221] },
  beyneu: { inbound: [45.21376, 55.16815], outbound: [45.2608, 55.3186] }
}

async function rawTrack(st, lat, lon, refresh) {
  const path = cachePath('osm-track', st.id)
  let raw = refresh ? null : readCache(path)
  if (!raw || raw.center?.lat !== lat || raw.center?.lon !== lon ||
      (LINE_VIA[st.id]?.includeDisused && !raw.elements.some((e) => e.tags?.railway === 'disused'))) {
    const rail = LINE_VIA[st.id]?.includeDisused ? '~"^(rail|disused)$"' : '="rail"'
    const q = `[out:json][timeout:180];(way["railway"${rail}](around:${FETCH_RADIUS_M},${lat},${lon});way["railway"="construction"]["construction"~"^(rail|railway)$"](around:${FETCH_RADIUS_M},${lat},${lon}););out tags geom;`
    const res = await overpass(q, st.country)
    raw = { center: { lat, lon }, endpoint: res.endpoint, osmBase: res.json.osm3s?.timestamp_osm_base, elements: res.json.elements }
    writeCache(path, raw)
  }
  return raw
}

function buildGraph(raw, frame, yardLink = []) {
  const nodes = new Map()
  const node = (a, l) => {
    const k = `${a.toFixed(2)},${l.toFixed(2)}`
    let n = nodes.get(k)
    if (!n) nodes.set(k, (n = { k, a, l, out: [] }))
    return n
  }
  for (const el of raw.elements) {
    if (el.type !== 'way' || !el.geometry) continue
    const t = el.tags ?? {}
    if (SKIP_SERVICE.has(t.service) && !yardLink.includes(el.id)) continue
    if (t.railway === 'construction' && t.construction !== 'rail' && t.construction !== 'railway') continue
    const f = t.railway === 'construction' ? 3.5 : t.service ? 2.5 : t.usage === 'main' ? 1 : t.usage === 'branch' ? 1.25 : 1.6
    let prev = null
    for (const g of el.geometry) {
      const [a, l] = frame.toTrack(g.lat, g.lon)
      const n = node(a, l)
      if (prev && prev !== n) {
        const len = Math.hypot(n.a - prev.a, n.l - prev.l)
        prev.out.push({ to: n, len, f, way: el.id })
        n.out.push({ to: prev, len, f, way: el.id })
      }
      prev = n
    }
  }
  return nodes
}

class Heap {
  items = []
  push(x) {
    const h = this.items
    h.push(x)
    let i = h.length - 1
    while (i) {
      const p = (i - 1) >> 1
      if (h[p].c <= x.c) break
      h[i] = h[p]
      i = p
    }
    h[i] = x
  }
  pop() {
    const h = this.items
    const top = h[0]
    const last = h.pop()
    if (h.length) {
      let i = 0
      for (;;) {
        let m = i
        const l = 2 * i + 1
        const r = l + 1
        if (l < h.length && h[l].c < h[m].c) m = l
        if (r < h.length && h[r].c < h[m].c) m = r
        if (m === i) break
        h[i] = h[m]
        i = m
      }
      h[i] = last
    }
    return top
  }
  get size() {
    return this.items.length
  }
}

const unit = (p, q) => {
  const d = Math.hypot(q.a - p.a, q.l - p.l)
  return [(q.a - p.a) / d, (q.l - p.l) / d]
}

/** Every directed edge whose segment crosses `along = a`, with the lateral offset there and the length left to its end. */
function crossings(nodes, a) {
  const out = []
  for (const n of nodes.values()) {
    for (const e of n.out) {
      const d = e.to.a - n.a
      if (!d || (n.a - a) * (e.to.a - a) > 0) continue
      const t = (a - n.a) / d
      out.push({ n, e, l: n.l + (e.to.l - n.l) * t, rest: e.len * (1 - t), v: unit(n, e.to), main: e.f < 2 })
    }
  }
  return out
}

/** The track the line runs on through the stop: the nearest main track crossing the stop, else the nearest track. */
function stopTrackL(nodes) {
  const xs = crossings(nodes, 0).filter((x) => Math.abs(x.l) <= 12)
  const pick = (ys) => ys.reduce((b, x) => (!b || Math.abs(x.l) < Math.abs(b.l) ? x : b), null)
  return (pick(xs.filter((x) => x.main)) ?? pick(xs))?.l ?? 0
}

/**
 * Cheapest rail path that leaves the stop heading `startSign` along the axis, never turns more than 12° at a node, and
 * ends at the last via point (passing the others in order) or at the blend radius. It starts on a track segment that crosses the start's along position
 * (a node further along drew a chord across other tracks), on the stop track itself when it leads on. Past the buffers of
 * a terminus, or on a stub with no way out, it starts at the track node ahead within 200 m whose whole path costs least:
 * picking the nearest buffer end first sent Zürich through crossovers onto another line 10 km out. Ways in `avoid` cost
 * more, so a terminus leaves on another track.
 */
function tracePath(nodes, { start, startSign, goal, via, avoid = new Set(), maxTurnDeg = 12 }) {
  const vias = via?.map((v) => {
    let node = null
    let best = Infinity
    for (const n of nodes.values()) {
      const d = Math.hypot(n.a - v[0], n.l - v[1])
      if (d < best && n.out.some((e) => e.f < 2)) (best = d), (node = n)
    }
    return node
  }) ?? []
  const startSeeds = [
    () => crossingSeeds(nodes, start, startSign, avoid, 1),
    () => crossingSeeds(nodes, start, startSign, avoid, 12),
    () => nodeSeeds(nodes, start, startSign, (n) => Math.abs(n.a - start[0]) <= 200)
  ]
  const cosLim = Math.cos((maxTurnDeg * Math.PI) / 180)
  for (const seeds of startSeeds) {
    const found = searchThrough(seeds(), vias, { goal, avoid, cosLim })
    if (found) return { ...found, pts: [[start[0], found.l ?? start[1]], ...found.pts] }
  }
  return null
}

/** One search per via point; each starts on the edge that reached the point before it. */
function searchThrough(seeds, vias, opts) {
  let leg = search(seeds, { ...opts, viaNode: vias[0] ?? null })
  const first = leg
  let pts = leg?.pts
  const ways = new Set(leg?.ways)
  for (const viaNode of vias.slice(1)) {
    if (!leg) return null
    leg = search([{ ...leg.end, c: 0, trail: null }], { ...opts, viaNode })
    if (!leg) return null
    pts = [...pts, ...leg.pts.slice(1)]
    for (const w of leg.ways) ways.add(w)
  }
  return leg && { pts, ways, l: first.l }
}

function crossingSeeds(nodes, start, startSign, avoid, reach) {
  return crossings(nodes, start[0])
    .filter((x) => Math.abs(x.l - start[1]) <= reach && x.v[0] * startSign > 0.95)
    .map((x) => ({ c: Math.abs(x.l - start[1]) * 4 + x.rest * x.e.f * (avoid.has(x.e.way) ? 1.6 : 1), n: x.e.to, from: x.n, trail: null, v: x.v, way: x.e.way, l: x.l }))
}

function nodeSeeds(nodes, start, startSign, near) {
  const out = []
  for (const n of nodes.values()) {
    if (Math.abs(n.l - start[1]) > 12 || (n.a - start[0]) * startSign < 0 || !near(n)) continue
    for (const e of n.out) {
      const v = unit(n, e.to)
      if (v[0] * startSign > 0.95) out.push({ c: Math.abs(n.l - start[1]) * 4 + e.len * e.f, n: e.to, from: n, trail: { n, prev: null, way: null }, v, way: e.way })
    }
  }
  return out
}

function search(seeds, { goal, viaNode, avoid, cosLim }) {
  const heap = new Heap()
  const seen = new Set()
  for (const x of seeds) heap.push(x)
  while (heap.size) {
    const s = heap.pop()
    const key = `${s.n.k}|${s.from.k}`
    if (seen.has(key)) continue
    seen.add(key)
    const trail = { n: s.n, prev: s.trail, way: s.way, l: s.trail ? s.trail.l : s.l }
    if (viaNode ? s.n === viaNode : Math.hypot(s.n.a, s.n.l) >= REAL_BLEND_END_M + 600) {
      const pts = []
      const ways = new Set()
      for (let x = trail; x; x = x.prev) pts.push([x.n.a, x.n.l]), x.way && ways.add(x.way)
      return { pts: pts.reverse(), ways, l: trail.l, end: { n: s.n, from: s.from, v: s.v, way: s.way } }
    }
    for (const e of s.n.out) {
      if (e.to === s.from) continue
      const v = unit(s.n, e.to)
      if (v[0] * s.v[0] + v[1] * s.v[1] < cosLim) continue
      const off = goal ? Math.max(0, 1 - (v[0] * goal[0] + v[1] * goal[1])) * 0.5 : 0
      const avoidF = avoid.has(e.way) ? 1.6 : 1
      heap.push({ c: s.c + e.len * e.f * avoidF * (1 + off), n: e.to, from: s.n, trail, v, way: e.way })
    }
  }
  return null
}

function resample(pts, step) {
  const out = [pts[0]]
  let carry = 0
  for (let i = 1; i < pts.length; i++) {
    const [a0, l0] = pts[i - 1]
    const [a1, l1] = pts[i]
    const d = Math.hypot(a1 - a0, l1 - l0)
    let t = step - carry
    while (t <= d) {
      out.push([a0 + ((a1 - a0) * t) / d, l0 + ((l1 - l0) * t) / d])
      t += step
    }
    carry = d - (t - step)
  }
  return out
}

const smootherstep = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * t * (t * (t * 6 - 15) + 10)
}

/**
 * Pure-pursuit steering from the stop onto the real line: returns the curvature (left positive, per metre of travel
 * away from the stop) that keeps a 4 m-step path on the line, capped at 190 m radius, straight along the platform and ramped in after it.
 */
export function pursue(line, start, heading, straightM, lead = null, endM = REAL_BLEND_END_M, rampM = START_RAMP_M, maxRate = MAX_KAPPA_RATE) {
  const leadEnd = lead?.endM ?? straightM
  let leadK = 0
  const P = resample(line, 2)
  const cum = [0]
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]))
  let [x, y] = start
  let th = heading
  let j = 0
  const kappa = []
  const err = []
  for (let d = 0; d < endM; d += PURSUIT_STEP_M) {
    let best = Infinity
    for (let i = j; i < Math.min(P.length, j + 200); i++) {
      const dd = Math.hypot(P[i][0] - x, P[i][1] - y)
      if (dd < best) (best = dd), (j = i)
    }
    if (d >= leadEnd) err.push(best)
    const target = cum[j] + LOOKAHEAD_M
    let t = j
    while (t < P.length - 1 && cum[t] < target) t++
    if (t >= P.length - 1 && cum[j] > cum[P.length - 1] - 20) break
    const alpha = Math.atan2(P[t][1] - y, P[t][0] - x) - th
    const sa = Math.sin(alpha)
    let k = (2 * sa) / Math.max(30, Math.hypot(P[t][0] - x, P[t][1] - y))
    k = Math.max(-REAL_MAX_CURVATURE, Math.min(REAL_MAX_CURVATURE, k))
    if (d < leadEnd) k = leadK = lead ? lead.kappa(d) : 0
    else k = leadK + (k - leadK) * smootherstep(leadEnd, leadEnd + rampM, d)
    if (d >= leadEnd && kappa.length) {
      const prev = kappa[kappa.length - 1]
      k = Math.max(prev - maxRate * PURSUIT_STEP_M, Math.min(prev + maxRate * PURSUIT_STEP_M, k))
    }
    kappa.push(k)
    const thMid = th + k * PURSUIT_STEP_M * 0.5
    x += Math.cos(thMid) * PURSUIT_STEP_M
    y += Math.sin(thMid) * PURSUIT_STEP_M
    th += k * PURSUIT_STEP_M
  }
  const per = REAL_STEP_M / PURSUIT_STEP_M
  const out = []
  for (let i = 0; i + per <= kappa.length; i += per) {
    let s = 0
    for (let q = 0; q < per; q++) s += kappa[i + q]
    out.push(s / per)
  }
  const zoneErr = err.slice(0, (endM - REAL_BLEND_END_M + REAL_ZONE_M) / PURSUIT_STEP_M)
  return { kappa: out, raw: kappa, maxErrM: Math.max(...zoneErr), p90ErrM: zoneErr.sort((a, b) => a - b)[Math.floor(zoneErr.length * 0.9)] }
}

const TERMINUS_CROSSOVER_START_M = 350
const TERMINUS_CROSSOVER_M = 140
const TERMINUS_TRACK_SPACING_M = 4.2

/** A terminus outbound retraces the inbound curvature under its crossover; keep the inbound straight there so the two never add up. */
const straightLead = (endM) => ({ endM, kappa: () => 0 })

/** The game's terminus stub (src/world/terminus.ts): retrace the platform track from the buffers, then cross to the left. */
function terminusStub(inboundRaw, fold) {
  const kx = (TERMINUS_TRACK_SPACING_M * 2 * Math.PI) / (TERMINUS_CROSSOVER_M * TERMINUS_CROSSOVER_M)
  return {
    endM: TERMINUS_CROSSOVER_START_M + TERMINUS_CROSSOVER_M,
    kappa(u) {
      const back = u < fold ? 0 : inboundRaw[Math.min(inboundRaw.length - 1, Math.floor((u - fold) / PURSUIT_STEP_M))]
      const x = u - TERMINUS_CROSSOVER_START_M
      return back + (x > 0 ? kx * Math.sin((2 * Math.PI * x) / TERMINUS_CROSSOVER_M) : 0)
    }
  }
}

/**
 * Real main line within 10 km of a kit stop (OSM `railway=rail`), and the curvature the game track needs to run on it.
 * Any reversing station (`'terminus'` — east-end like Zürich HB or west-end like Budapest-Keleti — or `'through-reverse'`)
 * passes `terminus: true` so the outbound leg leaves backwards (`startSign: -1`) from `fold = 32` along the same throat
 * using `LINE_VIA[st.id].outbound`. With `settle` (lib/settle.mjs) the tables are corrected against the game's own spline.
 */
export async function buildRealLine(st, { refresh = false, terminus = false, settle = null } = {}) {
  const osm = JSON.parse(readFileSync(join(OSM_DIR, `${st.id}.json`), 'utf8'))
  const [lat, lon] = osm.frame.origin
  const raw = await rawTrack(st, lat, lon, refresh)
  const frame = makeFrame(lat, lon, osm.frame.travelBearingDeg)
  const nodes = buildGraph(raw, frame)
  const via = LINE_VIA[st.id] ?? {}
  const toLocal = (via) => (via ? (Array.isArray(via[0]) ? via : [via]).map((ll) => frame.toTrack(ll[0], ll[1])) : null)
  const stopL = stopTrackL(nodes)
  const inbound = via.stubInbound
    ? { pts: Array.from({ length: 401 }, (_, i) => [-i * 25, 0]), ways: new Set() }
    : tracePath(nodes, { start: [0, stopL], startSign: -1, goal: [-1, 0], via: toLocal(via.inbound), maxTurnDeg: via.maxTurnDeg })
  if (!inbound) throw new Error(`${st.id}: no real inbound line from a track within 12 m of the stop; rederive the card so its origin snaps onto a track`)
  const fold = terminus ? 32 : 0
  const outbound = tracePath(via.yardLink ? buildGraph(raw, frame, via.yardLink) : nodes, {
    start: [fold, stopL],
    startSign: terminus ? -1 : 1,
    goal: terminus ? null : [1, 0],
    via: toLocal(via.outbound),
    avoid: terminus ? inbound.ways : new Set(),
    maxTurnDeg: via.maxTurnDeg
  })
  if (!outbound) throw new Error(`${st.id}: no real outbound line from a track within 12 m of the stop; rederive the card so its origin snaps onto a track`)
  const legIn = pursue(inbound.pts, [0, 0], Math.PI, via.straightM?.[0] ?? -PLATFORM_SPAN_M[0], terminus ? straightLead(TERMINUS_CROSSOVER_START_M + TERMINUS_CROSSOVER_M - fold) : null, undefined, via.rampM, via.maxRate)
  const legOut = pursue(outbound.pts, [fold, 0], terminus ? Math.PI : 0, via.straightM?.[1] ?? PLATFORM_SPAN_M[1], terminus ? terminusStub(legIn.raw, fold) : null, via.outboundEndM, via.outboundRampM ?? via.rampM, via.maxRate)
  const round = (p) => p.map(([a, l]) => [Math.round(a * 10) / 10, Math.round(l * 10) / 10])
  const out = {
    id: st.id,
    attribution: '© OpenStreetMap contributors',
    license: 'ODbL 1.0',
    // Some Overpass mirrors answer with a sequence number instead of a time.
    osmBase: /^\d{4}-/.test(raw.osmBase ?? '') ? raw.osmBase : new Date().toISOString().slice(0, 10),
    frame: osm.frame,
    terminus,
    stepM: REAL_STEP_M,
    inbound: { line: round(resample(inbound.pts, 25)), maxErrM: +legIn.maxErrM.toFixed(1), p90ErrM: +legIn.p90ErrM.toFixed(1), kappa: legIn.kappa.map((k) => Math.round(k * 1e6)) },
    outbound: { line: round(resample(outbound.pts, 25)), maxErrM: +legOut.maxErrM.toFixed(1), p90ErrM: +legOut.p90ErrM.toFixed(1), kappa: legOut.kappa.map((k) => Math.round(k * 1e6)) }
  }
  // On the tight Arnaud departure the fitted bins need headroom for the
  // spline's pursuit-lag correction. Keep the rendered radius above 190 m.
  const fitLimit = st.id === 'sept-iles' ? 1 / 200 : REAL_MAX_CURVATURE
  if (st.id === 'sept-iles') {
    // Round the apex into both transition curves, preserving the cumulative
    // heading and its first moment before settling the surveyed alignment.
    const bins = out.outbound.kappa
    const floor = -Math.round(fitLimit * 1e6)
    for (let i = 0; i < bins.length; i++) {
      const excess = floor - bins[i]
      if (excess <= 0) continue
      const room = Array.from({ length: 16 }, (_, j) =>
        Math.max(0, Math.min(60, bins[i - j - 1] - floor, bins[i + j + 1] - floor)))
      const total = room.reduce((a, b) => a + b, 0)
      if (total * 2 < excess) throw new Error('Check the Sept-Îles transition lengths')
      bins[i] = floor
      for (let j = 0; j < room.length; j++) {
        const delta = room[j] * excess / (2 * total)
        bins[i - j - 1] -= delta
        bins[i + j + 1] -= delta
      }
    }
    out.outbound.kappa = bins.map(Math.round)
  }
  if (settle) out.settled = settle(out, { inbound: inbound.pts, outbound: outbound.pts }, fitLimit)
  if (st.id === 'schefferville' && terminus && settle) {
    // The crossover ends 456 m south of the stop. Keep its inbound
    // reference tangent through the next bin so no yaw bleeds into it.
    out.inbound.kappa.fill(0, 0, 58)
  }
  if ((st.id === 'quebec-city' || st.id === 'schefferville') && terminus && settle) {
    // Fit the tight opposing curves as a pair. Preserve the 490 m shared stub
    // and the inbound VIA table, and check the rounded fit on the actual spline.
    const fit = JSON.parse(execFileSync('uv', ['run', join(ROOT, 'tools/station-refs/charlevoixFit.py')], {
      input: JSON.stringify({ ...out.outbound, tightReturn: st.id === 'schefferville' }), encoding: 'utf8'
    }))
    out.outbound.kappa.splice(Math.ceil((TERMINUS_CROSSOVER_START_M + TERMINUS_CROSSOVER_M) / REAL_STEP_M), fit.length, ...fit)
    out.settled.outbound.afterM = settle(structuredClone(out), { inbound: inbound.pts, outbound: outbound.pts }, REAL_MAX_CURVATURE).outbound.beforeM
  }
  // Short branches finish before the 10 km blend. The sampler holds the
  // final bin, so leave the port on a tangent instead of repeating a bend.
  if (via.easeEndM) for (const { kappa } of [out.inbound, out.outbound]) {
    const last = kappa.length - 1
    for (let i = last; i >= 0 && (last - i) * REAL_STEP_M < via.easeEndM; i--) {
      kappa[i] = Math.round(kappa[i] * smootherstep(0, via.easeEndM, (last - i) * REAL_STEP_M))
    }
  }
  writeFileSync(join(OSM_DIR, `${st.id}.line.json`), JSON.stringify(out) + '\n')
  return out
}

const deltas = (k) => k.map((v, i) => (i ? v - k[i - 1] : v)).join(',')

/**
 * `src/generated/realTrack.ts` (constants and station ids, in the initial bundle) and `src/generated/realTrackLines.ts`
 * (curvature tables, 1e-6 / m, left positive, away from the stop, stored as deltas; a lazy chunk loaded behind the
 * loading screen by `loadRealTrackLines` in src/world/realTrack.ts).
 */
export function writeRealTrackModule(ids) {
  const sorted = [...ids].sort()
  const rows = []
  for (const id of sorted) {
    const l = JSON.parse(readFileSync(join(OSM_DIR, `${id}.line.json`), 'utf8'))
    rows.push(`  '${id}': { terminus: ${l.terminus}, inbound: '${deltas(l.inbound.kappa)}', outbound: '${deltas(l.outbound.kappa)}' }`)
  }
  const head = '// Generated by `npm run refs:stations -- track` from docs/landscape/stations/osm/<id>.line.json. Do not edit.\n'
  const src = `${head}export const REAL_TRACK_STEP_M = ${REAL_STEP_M}
export const REAL_TRACK_ZONE_M = ${REAL_ZONE_M}
export const REAL_TRACK_BLEND_END_M = ${REAL_BLEND_END_M}
export const REAL_TRACK_MAX_CURVATURE = ${REAL_MAX_CURVATURE}

export interface RealTrackLine {
  terminus: boolean
  inbound: readonly number[] | Int16Array
  outbound: readonly number[] | Int16Array
}

export const REAL_TRACK_IDS: readonly string[] = [${sorted.map((id) => `'${id}'`).join(', ')}]
`
  const lines = `${head}export const REAL_TRACK_LINE_DELTAS: Readonly<Record<string, { terminus: boolean; inbound: string; outbound: string }>> = {
${rows.join(',\n')}
}
`
  writeFileSync(join(ROOT, 'src/generated/realTrack.ts'), src)
  writeFileSync(join(ROOT, 'src/generated/realTrackLines.ts'), lines)
}
