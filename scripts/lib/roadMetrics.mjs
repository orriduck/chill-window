// Road measures for the roads dimension of the landscape scorer (.agents/skills/landscape-acceptance/SKILL.md).
// Inputs: the OSM street channel (docs/landscape/stations/streets/<id>.json), the runtime kit
// (public/stations/<id>.json) and top-down masks of real WebGPU renders. Every function is pure (no GPU, no IO).

export const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link'])
export const MINOR = new Set(['residential', 'unclassified', 'living_street'])
/** Typical kerb-to-kerb carriageway width (m) per OSM class when neither `width` nor `lanes` is tagged. */
const CLASS_WIDTH_M = {
  motorway: 11, trunk: 10, primary: 12, secondary: 10, tertiary: 8.5, unclassified: 6.5, residential: 6, living_street: 5,
  pedestrian: 6, service: 4, busway: 6.5, road: 6, motorway_link: 6, trunk_link: 6, primary_link: 6, secondary_link: 6, tertiary_link: 6
}
const LANE_M = 3.25
/** Crossing kinds that paint a crossing on the street (zebra, marked, signal-controlled, uncontrolled). */
const PAINTED_CROSSINGS = new Set(['zebra', 'marked', 'traffic_signals', 'uncontrolled'])
const JUNCTION_CLUSTER_M = 12
const SIGNAL_CLUSTER_M = 40

const r2 = (v) => (v === null || v === undefined || Number.isNaN(v) ? null : Math.round(v * 100) / 100)
const median = (xs) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const quantile = (xs, q) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]
}

/** One OSM street way of the channel as an object (metres). */
export function readWay(row, classes) {
  const [id, cls, lanes, widthDm, oneway, , flags, layer, ...flat] = row
  const pts = []
  for (let i = 0; i + 1 < flat.length; i += 2) pts.push([flat[i] / 10, flat[i + 1] / 10])
  return { id, cls: classes[cls], lanes: lanes > 0 ? lanes : null, width: widthDm > 0 ? widthDm / 10 : null, oneway, bridge: Boolean(flags & 1), tunnel: Boolean(flags & 2), layer, pts }
}

/** Expected carriageway width of an OSM way: `width`, else lanes × 3.25 m, else the class default (halved for a oneway major road). */
export function expectedWidthM(way) {
  if (way.width) return way.width
  if (way.lanes) return way.lanes * LANE_M
  const w = CLASS_WIDTH_M[way.cls] ?? 6
  return way.oneway && MAJOR.has(way.cls) && !way.cls.endsWith('_link') ? Math.max(6.5, w * 0.6) : w
}

/** Points every `stepM` along each way within `radiusM` of the stop: [along, left], unit tangent, distance along the way. */
export function sampleWays(ways, radiusM, stepM) {
  const out = []
  ways.forEach((w, wi) => {
    let s = 0
    for (let i = 0; i + 1 < w.pts.length; i++) {
      const [a0, l0] = w.pts[i]
      const [a1, l1] = w.pts[i + 1]
      const len = Math.hypot(a1 - a0, l1 - l0)
      if (len < 1e-6) continue
      const ta = (a1 - a0) / len
      const tl = (l1 - l0) / len
      for (let d = (stepM - (s % stepM)) % stepM; d < len; d += stepM) {
        const a = a0 + ta * d
        const l = l0 + tl * d
        if (Math.hypot(a, l) <= radiusM) out.push({ way: wi, a, l, ta, tl, s: s + d })
      }
      s += len
    }
  })
  return out
}

/** Greedy clusters of [x, y] points within `r` metres; returns centroids with member counts. */
export function clusterPoints(pts, r) {
  const used = new Uint8Array(pts.length)
  const out = []
  for (let i = 0; i < pts.length; i++) {
    if (used[i]) continue
    const members = [pts[i]]
    used[i] = 1
    for (let k = 0; k < members.length; k++)
      for (let j = i + 1; j < pts.length; j++)
        if (!used[j] && Math.hypot(pts[j][0] - members[k][0], pts[j][1] - members[k][1]) <= r) {
          used[j] = 1
          members.push(pts[j])
        }
    out.push([members.reduce((a, p) => a + p[0], 0) / members.length, members.reduce((a, p) => a + p[1], 0) / members.length, members.length])
  }
  return out
}

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax
  const dy = by - ay
  const l2 = dx * dx + dy * dy
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0
  return Math.hypot(px - ax - t * dx, py - ay - t * dy)
}

/** Polylines [[x, y], ...] and a point-to-nearest-polyline distance query on a coarse grid. */
export function lineIndex(lines, cell = 25) {
  const grid = new Map()
  lines.forEach((pts, li) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, y0] = pts[i]
      const [x1, y1] = pts[i + 1]
      for (let gx = Math.floor(Math.min(x0, x1) / cell); gx <= Math.floor(Math.max(x0, x1) / cell); gx++)
        for (let gy = Math.floor(Math.min(y0, y1) / cell); gy <= Math.floor(Math.max(y0, y1) / cell); gy++) {
          const k = `${gx},${gy}`
          if (!grid.has(k)) grid.set(k, [])
          grid.get(k).push([li, i])
        }
    }
  })
  return {
    /** Nearest distance from (x, y) to any segment, ignoring line `skip`; Infinity beyond one cell. */
    near(x, y, skip = -1, accept = null) {
      let best = Infinity
      const gx = Math.floor(x / cell)
      const gy = Math.floor(y / cell)
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (const [li, i] of grid.get(`${gx + dx},${gy + dy}`) ?? []) {
            if (li === skip || (accept && !accept(li))) continue
            const p = lines[li]
            best = Math.min(best, segDist(x, y, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]))
          }
      return best
    }
  }
}

/** Decodes a v2 kit road row `[cls, flags, halfWidthDm, x0, y0, ...]` or legacy v1 `[cls, bridge, x0, y0, ...]`. */
function decodeKitRoadRow(row) {
  if (row.length % 2 === 1 && row.length >= 7) {
    const flags = row[1]
    const rawLayer = (flags >> 2) & 7
    const layer = rawLayer >= 4 ? rawLayer - 8 : rawLayer
    return { level: `${flags & 1}:${layer}`, offset: 3 }
  }
  return { level: `${row[1] ? 1 : 0}:0`, offset: 2 }
}

/**
 * Junctions of the runtime kit's street graph: vertices shared by three or more road edges, plus road ends that
 * touch another road on the same level (T junctions whose node the kit's line simplification dropped), clustered
 * like OSM's. A road end under or over a bridge is a crossing on another level, not a junction.
 */
export function kitJunctions(kitRoads, radiusM) {
  const decoded = kitRoads.map(decodeKitRoadRow)
  const lines = kitRoads.map((row, r) => {
    const pts = []
    for (let i = decoded[r].offset; i + 1 < row.length; i += 2) pts.push([row[i] / 10, row[i + 1] / 10])
    return pts
  })
  const deg = new Map()
  const at = new Map()
  lines.forEach((pts) =>
    pts.forEach((p, i) => {
      const k = `${p[0]},${p[1]}`
      deg.set(k, (deg.get(k) ?? 0) + (i > 0 && i < pts.length - 1 ? 2 : 1))
      at.set(k, p)
    })
  )
  const pts = []
  for (const [k, d] of deg) if (d >= 3) pts.push(at.get(k))
  const idx = lineIndex(lines)
  lines.forEach((l, li) => {
    const level = decoded[li].level
    for (const p of [l[0], l[l.length - 1]]) if (deg.get(`${p[0]},${p[1]}`) === 1 && idx.near(p[0], p[1], li, (o) => decoded[o].level === level) <= 1.5) pts.push(p)
  })
  return clusterPoints(pts.filter(([x, y]) => Math.hypot(x, y) <= radiusM), JUNCTION_CLUSTER_M)
}

/** Nearest-first one-to-one matching of point sets within `r`. */
export function matchPoints(ref, cand, r) {
  const pairs = []
  ref.forEach((p, i) => cand.forEach((q, j) => {
    const d = Math.hypot(p[0] - q[0], p[1] - q[1])
    if (d <= r) pairs.push([d, i, j])
  }))
  pairs.sort((a, b) => a[0] - b[0])
  const ri = new Set()
  const cj = new Set()
  const errors = []
  for (const [d, i, j] of pairs) {
    if (ri.has(i) || cj.has(j)) continue
    ri.add(i)
    cj.add(j)
    errors.push(d)
  }
  return { matched: errors.length, ref: ref.length, cand: cand.length, errors, matchedRef: ri }
}

/** City-block distance transform (3-4 chamfer, in pixels) to the nearest set pixel of `mask`. */
export function chamfer(mask, w, h) {
  const INF = 1e9
  const d = new Float32Array(w * h)
  for (let i = 0; i < d.length; i++) d[i] = mask[i] ? 0 : INF
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!d[i]) continue
      let v = d[i]
      if (x > 0) v = Math.min(v, d[i - 1] + 3)
      if (y > 0) {
        v = Math.min(v, d[i - w] + 3)
        if (x > 0) v = Math.min(v, d[i - w - 1] + 4)
        if (x < w - 1) v = Math.min(v, d[i - w + 1] + 4)
      }
      d[i] = v
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x
      if (!d[i]) continue
      let v = d[i]
      if (x < w - 1) v = Math.min(v, d[i + 1] + 3)
      if (y < h - 1) {
        v = Math.min(v, d[i + w] + 3)
        if (x < w - 1) v = Math.min(v, d[i + w + 1] + 4)
        if (x > 0) v = Math.min(v, d[i + w - 1] + 4)
      }
      d[i] = v
    }
  for (let i = 0; i < d.length; i++) d[i] /= 3
  return d
}

/** Medial pixels of a mask: inside pixels whose distance to the outside is a local maximum (the road centrelines). */
export function medialAxis(mask, w, h) {
  const inv = new Uint8Array(mask.length)
  for (let i = 0; i < mask.length; i++) inv[i] = mask[i] ? 0 : 1
  const din = chamfer(inv, w, h)
  const out = new Uint8Array(mask.length)
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const v = din[i]
      if (v < 1) continue
      let max = true
      for (let dy = -1; dy <= 1 && max; dy++) for (let dx = -1; dx <= 1; dx++) if (din[i + dy * w + dx] > v + 1e-3) { max = false; break }
      if (max) out[i] = 1
    }
  return out
}

function components(mask, region, w, h, minPx) {
  const lab = new Int32Array(w * h)
  let n = 0
  const stack = []
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || !region[i] || lab[i]) continue
    let size = 0
    lab[i] = -1
    stack.push(i)
    while (stack.length) {
      const p = stack.pop()
      size++
      const x = p % w
      const y = (p - x) / w
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx
          const yy = y + dy
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
          const q = yy * w + xx
          if (mask[q] && region[q] && !lab[q]) {
            lab[q] = -1
            stack.push(q)
          }
        }
    }
    if (size >= minPx) n++
  }
  return n
}

const at = (mask, w, h, x, y) => {
  const xi = Math.round(x)
  const yi = Math.round(y)
  return xi >= 0 && yi >= 0 && xi < w && yi < h ? mask[yi * w + xi] : 0
}

function anyWithin(mask, w, h, x, y, rPx) {
  const r = Math.max(1, Math.ceil(rPx))
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r && at(mask, w, h, x + dx, y + dy)) return true
  return false
}

/** Width (m) of the mask run across a sample, walking both ways along the screen-space normal; null when no road. */
function runWidth(mask, w, h, s, ppm, maxM = 45) {
  let x0 = s.x
  let y0 = s.y
  if (!at(mask, w, h, x0, y0)) {
    let found = false
    for (let d = 1; d <= 2 * ppm && !found; d++)
      for (const sg of [1, -1])
        if (at(mask, w, h, s.x + s.nx * d * sg, s.y + s.ny * d * sg)) {
          x0 = s.x + s.nx * d * sg
          y0 = s.y + s.ny * d * sg
          found = true
          break
        }
    if (!found) return null
  }
  let run = 1
  for (const sg of [1, -1]) {
    let d = 1
    while (d <= maxM * ppm && at(mask, w, h, x0 + s.nx * d * sg, y0 + s.ny * d * sg)) d++
    if (d > maxM * ppm) return null
    run += d - 1
  }
  return run / ppm
}

/**
 * Measures of one top-down tile. `t` = { w, h, ppm, road, zebra?, osm, region, lum?, samples, junctions, crossings }:
 * masks are Uint8Array (1 = set); samples carry screen x, y, the screen normal nx, ny, `way`, `s` and `inCell`;
 * points carry screen x, y and `id`. Returns counters that summariseRoads adds up over tiles.
 */
export function measureTile(t) {
  const { w, h, ppm, road, osm, region } = t
  let inter = 0
  let union = 0
  let osmPx = 0
  let roadPx = 0
  for (let i = 0; i < road.length; i++) {
    if (!region[i]) continue
    const a = road[i]
    const b = osm[i]
    if (a && b) inter++
    if (a || b) union++
    if (b) osmPx++
    if (a) roadPx++
  }
  const med = medialAxis(road, w, h)
  const dMed = chamfer(med, w, h)
  const samples = []
  for (const s of t.samples) {
    if (!s.inCell || s.x < 1 || s.y < 1 || s.x >= w - 1 || s.y >= h - 1) continue
    const off = dMed[Math.round(s.y) * w + Math.round(s.x)] / ppm
    const present = anyWithin(road, w, h, s.x, s.y, Math.max(1.5 * ppm, 1.5))
    const width = t.widths ? runWidth(road, w, h, s, ppm) : null
    samples.push({ way: s.way, s: s.s, a: s.a, l: s.l, off, present, width })
  }
  const wayWidth = new Map()
  for (const s of samples) if (s.width) (wayWidth.get(s.way) ?? wayWidth.set(s.way, []).get(s.way)).push(s.width)
  const junctions = []
  for (const j of t.junctions) {
    if (!j.inCell || j.x < 0 || j.y < 0 || j.x >= w || j.y >= h) continue
    const row = { id: j.id, present: anyWithin(road, w, h, j.x, j.y, 2 * ppm) }
    const armW = (j.ways ?? []).map((wi) => median(wayWidth.get(wi) ?? [])).filter((v) => v !== null)
    if (armW.length >= 2 && t.lum) {
      const r = 0.45 * Math.max(...armW) * ppm
      let n = 0
      let fill = 0
      const lums = []
      for (let dy = -Math.ceil(r); dy <= r; dy++)
        for (let dx = -Math.ceil(r); dx <= r; dx++) {
          if (dx * dx + dy * dy > r * r) continue
          const v = at(road, w, h, j.x + dx, j.y + dy)
          n++
          if (v) {
            fill++
            lums.push(t.lum[Math.round(j.y + dy) * w + Math.round(j.x + dx)] ?? 0)
          }
        }
      row.fill = n ? fill / n : null
      row.paint = lums.length && t.lumRef ? lums.filter((v) => v > t.lumRef.bright).length / lums.length : null
    }
    junctions.push(row)
  }
  const crossings = []
  for (const c of t.crossings ?? []) {
    if (!c.inCell || c.x < 0 || c.y < 0 || c.x >= w || c.y >= h) continue
    crossings.push({ id: c.id, present: t.zebra ? anyWithin(t.zebra, w, h, c.x, c.y, 8 * ppm) : false })
  }
  const minPx = Math.round(100 * ppm * ppm)
  return {
    ppm, inter, union, osmPx, roadPx,
    sceneParts: components(road, region, w, h, minPx),
    osmParts: components(osm, region, w, h, minPx),
    samples, junctions, crossings
  }
}

/** Reference luminance of the street surface in a tile: median and the "bright paint" threshold. */
export function roadLuminance(lum, road) {
  const v = []
  for (let i = 0; i < road.length; i += 7) if (road[i]) v.push(lum[i])
  const m = median(v) ?? 0
  const mad = median(v.map((x) => Math.abs(x - m))) ?? 0
  return { median: m, bright: m + Math.max(25, 5 * mad) }
}

/** Interior gaps of a way's samples: runs of absent samples at least `minM` long with present samples on both sides. */
export function wayGaps(samples, stepM, minM = 3) {
  const s = [...samples].sort((a, b) => a.s - b.s)
  const gaps = []
  let start = -1
  for (let i = 0; i < s.length; i++) {
    if (!s[i].present) {
      if (start < 0) start = i
      continue
    }
    if (start > 0 && s[i - 1].s - s[start].s + stepM >= minM) gaps.push({ from: s[start].s, to: s[i - 1].s })
    start = -1
  }
  return gaps
}

/**
 * Adds tile counters into the roads evidence. `ctx` = { ways, osmJunctions, kitJunctions, signals, scene props,
 * tram coverage, zone radius } (see score-landscape captureRoads).
 */
export function summariseZone(parts, ctx) {
  const sum = (k) => parts.reduce((a, p) => a + p[k], 0)
  const inter = sum('inter')
  const union = sum('union')
  const osmPx = sum('osmPx')
  const roadPx = sum('roadPx')
  const samples = parts.flatMap((p) => p.samples).filter((s) => !ctx.ways[s.way].tunnel)
  const covered = samples.filter((s) => s.off <= 15)
  const byWay = new Map()
  for (const s of samples) {
    if (!byWay.has(s.way)) byWay.set(s.way, [])
    byWay.get(s.way).push(s)
  }
  const pxM = 1 / (median(parts.map((p) => p.ppm)) ?? 1)
  const minGapM = Math.max(3, 4 * pxM)
  let gaps = 0
  let bridgeGaps = 0
  let osmKm = 0
  const gapWays = []
  for (const [wi, list] of byWay) {
    const way = ctx.ways[wi]
    const g = wayGaps(list, ctx.stepM, minGapM)
    osmKm += list.length * ctx.stepM / 1000
    if (way.bridge) bridgeGaps += g.length
    else gaps += g.length
    if (g.length) {
      const at = list.find((x) => x.s >= g[0].from)
      gapWays.push({ id: way.id, cls: way.cls, gaps: g.length, bridge: way.bridge, firstAt: at ? [Math.round(at.a), Math.round(at.l)] : null })
    }
  }
  const zone = {
    radiusM: ctx.radiusM,
    metresPerPixel: r2(pxM),
    minGapM: r2(minGapM),
    iou: r2(union ? inter / union : null),
    recall: r2(osmPx ? inter / osmPx : null),
    precision: r2(roadPx ? inter / roadPx : null),
    centrelineErrorMedianM: r2(median(covered.map((s) => s.off))),
    centrelineErrorP90M: r2(quantile(covered.map((s) => s.off), 0.9)),
    missingSharePct: r2(samples.length ? (100 * (samples.length - covered.length)) / samples.length : null),
    osmKm: r2(osmKm),
    gaps,
    bridgeGaps,
    gapsPerKm: r2(osmKm ? (gaps + bridgeGaps) / osmKm : null),
    danglingEnds: 2 * (gaps + bridgeGaps),
    sceneParts: sum('sceneParts'),
    osmParts: sum('osmParts'),
    worstGapWays: gapWays.sort((a, b) => b.gaps - a.gaps).slice(0, 5)
  }
  const seen = new Map()
  for (const j of parts.flatMap((p) => p.junctions)) if (!seen.has(j.id) || (j.fill ?? -1) > (seen.get(j.id).fill ?? -1)) seen.set(j.id, j)
  const js = [...seen.values()]
  const m = matchPoints(ctx.osmJunctions, ctx.kitJunctions, JUNCTION_CLUSTER_M)
  zone.junctions = {
    osm: ctx.osmJunctions.length,
    scene: ctx.kitJunctions.length,
    matched: [...m.matchedRef].filter((i) => seen.get(i)?.present !== false).length,
    positionErrorMedianM: r2(median(m.errors)),
    renderedShare: r2(js.length ? js.filter((j) => j.present).length / js.length : null)
  }
  zone.junctions.recall = r2(zone.junctions.osm ? zone.junctions.matched / zone.junctions.osm : null)
  zone.junctions.precision = r2(zone.junctions.scene ? m.matched / zone.junctions.scene : null)
  const filled = js.filter((j) => j.fill !== undefined && j.fill !== null)
  if (filled.length) {
    const notch = filled.filter((j) => j.fill < 0.92)
    const paint = filled.filter((j) => j.paint !== null && j.paint > 0.12)
    const bad = filled.filter((j) => j.fill < 0.92 || (j.paint !== null && j.paint > 0.12))
    zone.junctionSurface = { measured: filled.length, notchPct: r2((100 * notch.length) / filled.length), paintThroughPct: r2((100 * paint.length) / filled.length), badPct: r2((100 * bad.length) / filled.length), medianFill: r2(median(filled.map((j) => j.fill))) }
  }
  const widths = samples.filter((s) => s.width !== null && s.width !== undefined)
  if (widths.length) {
    const groups = { major: [], tertiary: [], minor: [] }
    const perWay = []
    for (const [wi, list] of byWay) {
      const ws = list.map((s) => s.width).filter((v) => v !== null && v !== undefined)
      if (ws.length < 5) continue
      const way = ctx.ways[wi]
      const row = { cls: way.cls, scene: median(ws), osm: expectedWidthM(way) }
      perWay.push(row)
      if (MAJOR.has(way.cls)) groups.major.push(row)
      else if (way.cls.startsWith('tertiary')) groups.tertiary.push(row)
      else if (MINOR.has(way.cls)) groups.minor.push(row)
    }
    const g = (rows, k) => r2(median(rows.map((r) => r[k])))
    const relErr = perWay.map((r) => Math.abs(r.scene - r.osm) / r.osm)
    zone.hierarchy = {
      ways: perWay.length,
      sceneWidthM: { major: g(groups.major, 'scene'), tertiary: g(groups.tertiary, 'scene'), minor: g(groups.minor, 'scene') },
      osmWidthM: { major: g(groups.major, 'osm'), tertiary: g(groups.tertiary, 'osm'), minor: g(groups.minor, 'osm') },
      widthErrorMedianPct: r2(100 * (median(relErr) ?? 0)),
      distinctSceneWidths: new Set(perWay.map((r) => Math.round(r.scene))).size
    }
    const H = zone.hierarchy
    H.busyGroup = groups.major.length >= 3 ? 'major' : groups.tertiary.length >= 3 ? 'tertiary' : null
    const busy = H.busyGroup
    H.sceneMajorToMinor = busy && H.sceneWidthM[busy] && H.sceneWidthM.minor ? r2(H.sceneWidthM[busy] / H.sceneWidthM.minor) : null
    H.osmMajorToMinor = busy && H.osmWidthM[busy] && H.osmWidthM.minor ? r2(H.osmWidthM[busy] / H.osmWidthM.minor) : null
  }
  const cr = parts.flatMap((p) => p.crossings)
  if (ctx.crossings) {
    const byId = new Map()
    for (const c of cr) byId.set(c.id, (byId.get(c.id) ?? false) || c.present)
    zone.crossings = { osm: byId.size, present: [...byId.values()].filter(Boolean).length }
    zone.crossings.recall = r2(byId.size ? zone.crossings.present / byId.size : null)
  }
  return zone
}

/** OSM-side facts of the street channel within `radiusM`: ways, junction clusters, signals, painted crossings, tram. */
export function streetFacts(streets, radiusM) {
  const ways = streets.ways.map((row) => readWay(row, streets.classes))
  const inR = ([x, y]) => Math.hypot(x / 10, y / 10) <= radiusM
  const junctions = clusterPoints(streets.junctions.filter(inR).map(([x, y]) => [x / 10, y / 10]), JUNCTION_CLUSTER_M)
  const signalNodes = streets.signals.filter(inR).map(([x, y]) => [x / 10, y / 10])
  const signalised = clusterPoints(signalNodes, SIGNAL_CLUSTER_M)
  const crossings = streets.crossings.filter(inR).filter((c) => PAINTED_CROSSINGS.has(streets.crossingKinds[c[2]])).map(([x, y]) => [x / 10, y / 10])
  const tram = streets.tram.map((flat) => {
    const pts = []
    for (let i = 0; i + 1 < flat.length; i += 2) pts.push([flat[i] / 10, flat[i + 1] / 10])
    return pts
  })
  let tramKm = 0
  for (const pts of tram) for (let i = 0; i + 1 < pts.length; i++) if (inR([pts[i][0] * 10, pts[i][1] * 10])) tramKm += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) / 1000
  const stops = streets.stops.filter(inR)
  return { ways, junctions, signalNodes, signalised, crossings, tram, tramKm: r2(tramKm), busStops: stops.filter((s) => s[2] === 0).length, tramStops: stops.filter((s) => s[2] === 1).length }
}

/** Share of OSM tram centreline (sampled every 5 m within radiusM) that lies within 2.5 m of a track the kit draws. */
export function tramCoverage(tram, kitRails, radiusM) {
  const lines = kitRails.map((flat) => {
    const pts = []
    for (let i = 0; i + 1 < flat.length; i += 2) pts.push([flat[i] / 10, flat[i + 1] / 10])
    return pts
  })
  const idx = lineIndex(lines)
  const samples = sampleWays(tram.map((pts) => ({ pts })), radiusM, 5)
  if (!samples.length) return null
  return r2(samples.filter((s) => idx.near(s.a, s.l) <= 2.5).length / samples.length)
}
