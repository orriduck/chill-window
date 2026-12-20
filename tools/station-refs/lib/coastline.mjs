// Pure-Node OSM natural=coastline -> water polygonizer.
// OSM coastline convention: every natural=coastline way is directed with LAND on the LEFT and WATER (sea) on the RIGHT
// in East-North (x=east, y=north) coordinates. Closed CCW rings (signedArea > 0) are islands; closed CW rings
// (signedArea < 0) are enclosed water bodies. Open chains crossing a square bounding box [-H, H]^2 are clipped to the
// box and closed by walking CLOCKWISE along the box perimeter (keeping water on the right).

import { polygonArea } from './geo.mjs'

const SNAP_EPS = 1e-6
const CHAIN_GRID_INV = 20 // 0.05 m endpoint snapping for exact OSM shared nodes
const CHAIN_FALLBACK_EPS_M = 0.5
const MIN_WATER_AREA_M2 = 100

/** Signed area in East-North (x=east, y=north): > 0 is CCW (land island), < 0 is CW (water polygon). */
export function signedAreaEN(ring) {
  let a = 0
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x0, y0] = ring[i]
    const [x1, y1] = ring[(i + 1) % n]
    a += x0 * y1 - x1 * y0
  }
  return a * 0.5
}

function pointInRingEN(pt, ring) {
  const [x, y] = pt
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function dedupePts(pts, eps = 1e-4) {
  const out = []
  for (const p of pts) {
    if (!out.length || Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) > eps) {
      out.push(p)
    }
  }
  return out
}

function openRingPts(ring) {
  const pts = dedupePts(ring)
  if (pts.length > 1 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < CHAIN_FALLBACK_EPS_M) {
    pts.pop()
  }
  return pts
}

/**
 * Chains directed coastline polylines strictly head->tail (never reversing orientation).
 * Returns `{ open: number[][][], closed: number[][][] }` where closed rings are open-ended vertex lists.
 */
export function chainCoastlines(lines) {
  const segs = []
  for (const raw of lines) {
    const pts = dedupePts(raw)
    if (pts.length < 2) continue
    segs.push({ pts, used: false })
  }

  const keyOf = (p) => `${Math.round(p[0] * CHAIN_GRID_INV)},${Math.round(p[1] * CHAIN_GRID_INV)}`
  const closed = []
  const openSegs = []
  for (const s of segs) {
    const a = s.pts[0], b = s.pts[s.pts.length - 1]
    if (s.pts.length >= 4 && Math.hypot(a[0] - b[0], a[1] - b[1]) < CHAIN_FALLBACK_EPS_M) {
      const ring = openRingPts(s.pts)
      if (ring.length >= 3) closed.push(ring)
    } else {
      openSegs.push(s)
    }
  }

  const byStart = new Map()
  const incoming = new Set()
  for (const s of openSegs) {
    const k0 = keyOf(s.pts[0])
    const k1 = keyOf(s.pts[s.pts.length - 1])
    s.k0 = k0
    s.k1 = k1
    if (!byStart.has(k0)) byStart.set(k0, [])
    byStart.get(k0).push(s)
    incoming.add(k1)
  }

  const chains = []
  const trace = (first) => {
    first.used = true
    const pts = first.pts.slice()
    const headPt = pts[0]
    let tailPt = pts[pts.length - 1]
    let tailKey = first.k1
    while (true) {
      if (pts.length >= 4 && Math.hypot(headPt[0] - tailPt[0], headPt[1] - tailPt[1]) < CHAIN_FALLBACK_EPS_M) {
        const ring = openRingPts(pts)
        if (ring.length >= 3) closed.push(ring)
        return
      }
      const cands = (byStart.get(tailKey) ?? []).filter((c) => !c.used)
      let next = null
      if (cands.length === 1) {
        next = cands[0]
      } else if (cands.length > 1) {
        let bestD = Infinity
        for (const c of cands) {
          const d = Math.hypot(c.pts[0][0] - tailPt[0], c.pts[0][1] - tailPt[1])
          if (d < bestD) { bestD = d; next = c }
        }
      }
      if (!next) break
      next.used = true
      pts.push(...next.pts.slice(1))
      tailPt = pts[pts.length - 1]
      tailKey = next.k1
    }
    chains.push(pts)
  }

  // Trace from true open heads first so open chains are not split in the middle.
  for (const s of openSegs) if (!s.used && !incoming.has(s.k0)) trace(s)
  for (const s of openSegs) if (!s.used) trace(s)

  // Secondary pass: join any remaining open chain endpoints within CHAIN_FALLBACK_EPS_M (grid-straddling nodes).
  let merged = true
  while (merged && chains.length > 0) {
    merged = false
    for (let i = 0; i < chains.length; i++) {
      const a = chains[i]
      if (!a) continue
      const tail = a[a.length - 1]
      if (a.length >= 4 && Math.hypot(a[0][0] - tail[0], a[0][1] - tail[1]) < CHAIN_FALLBACK_EPS_M) {
        const ring = openRingPts(a)
        if (ring.length >= 3) closed.push(ring)
        chains[i] = null
        merged = true
        continue
      }
      for (let j = 0; j < chains.length; j++) {
        if (i === j || !chains[j]) continue
        const head = chains[j][0]
        if (Math.hypot(tail[0] - head[0], tail[1] - head[1]) < CHAIN_FALLBACK_EPS_M) {
          a.push(...chains[j].slice(1))
          chains[j] = null
          merged = true
          break
        }
      }
    }
  }

  return { open: chains.filter(Boolean), closed }
}

/** Liang-Barsky clip of segment (x0,y0)->(x1,y1) against closed square [-H, H]^2. */
function clipSegmentToSquare(p0, p1, H) {
  const dx = p1[0] - p0[0]
  const dy = p1[1] - p0[1]
  let t0 = 0
  let t1 = 1
  const checks = [
    [-dx, p0[0] + H],
    [dx, H - p0[0]],
    [-dy, p0[1] + H],
    [dy, H - p0[1]]
  ]
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return null
    } else {
      const t = q / p
      if (p < 0) {
        if (t > t1) return null
        if (t > t0) t0 = t
      } else {
        if (t < t0) return null
        if (t < t1) t1 = t
      }
    }
  }
  if (t0 >= t1) return null
  const snap = (v) => (Math.abs(v - H) <= SNAP_EPS ? H : Math.abs(v + H) <= SNAP_EPS ? -H : v)
  const a = [snap(p0[0] + dx * t0), snap(p0[1] + dy * t0)]
  const b = [snap(p0[0] + dx * t1), snap(p0[1] + dy * t1)]
  return { a, b, t0, t1 }
}

function onSquareBoundary(p, H) {
  return Math.abs(Math.abs(p[0]) - H) <= SNAP_EPS || Math.abs(Math.abs(p[1]) - H) <= SNAP_EPS
}

function strictlyInsideSquare(p, H) {
  return Math.abs(p[0]) < H - SNAP_EPS && Math.abs(p[1]) < H - SNAP_EPS
}

/** Trims leading/trailing pure-boundary segments so arc[0] enters and arc[last] exits the interior of [-H, H]^2. */
function trimBoundaryArc(pts, H) {
  let s = 0
  let e = pts.length - 1
  while (s < e && onSquareBoundary(pts[s], H) && onSquareBoundary(pts[s + 1], H)) {
    const mid = [(pts[s][0] + pts[s + 1][0]) * 0.5, (pts[s][1] + pts[s + 1][1]) * 0.5]
    if (strictlyInsideSquare(mid, H)) break
    s++
  }
  while (e > s && onSquareBoundary(pts[e], H) && onSquareBoundary(pts[e - 1], H)) {
    const mid = [(pts[e][0] + pts[e - 1][0]) * 0.5, (pts[e][1] + pts[e - 1][1]) * 0.5]
    if (strictlyInsideSquare(mid, H)) break
    e--
  }
  const out = pts.slice(s, e + 1)
  if (out.length < 2) return null
  // Verify the arc actually enters the interior of the box (not a degenerate boundary graze).
  let hasInterior = false
  for (let i = 0; i < out.length; i++) {
    if (strictlyInsideSquare(out[i], H)) { hasInterior = true; break }
    if (i + 1 < out.length) {
      const mid = [(out[i][0] + out[i + 1][0]) * 0.5, (out[i][1] + out[i + 1][1]) * 0.5]
      if (strictlyInsideSquare(mid, H)) { hasInterior = true; break }
    }
  }
  return hasInterior ? out : null
}

/** Clips an open polyline to [-H, H]^2, returning boundary-to-boundary directed arcs inside the box. */
function clipPolylineToSquareArcs(pts, H) {
  const rawArcs = []
  let cur = []
  const flush = () => {
    if (cur.length >= 2) rawArcs.push(cur)
    cur = []
  }
  for (let i = 0; i + 1 < pts.length; i++) {
    const seg = clipSegmentToSquare(pts[i], pts[i + 1], H)
    if (!seg) {
      flush()
      continue
    }
    if (seg.t0 > 0) flush()
    if (!cur.length) cur.push(seg.a, seg.b)
    else {
      const last = cur[cur.length - 1]
      if (Math.hypot(last[0] - seg.a[0], last[1] - seg.a[1]) > 1e-3) {
        flush()
        cur.push(seg.a, seg.b)
      } else {
        cur.push(seg.b)
      }
    }
    if (seg.t1 < 1) flush()
  }
  flush()

  const out = []
  for (const arc of rawArcs) {
    const trimmed = trimBoundaryArc(arc, H)
    if (trimmed && onSquareBoundary(trimmed[0], H) && onSquareBoundary(trimmed[trimmed.length - 1], H)) {
      out.push(trimmed)
    }
  }
  return out
}

/**
 * Clockwise perimeter coordinate in [0, 8H) on the boundary of [-H, H]^2:
 *   North edge (y=+H, x: -H -> +H): [0, 2H]
 *   East  edge (x=+H, y: +H -> -H): [2H, 4H]
 *   South edge (y=-H, x: +H -> -H): [4H, 6H]
 *   West  edge (x=-H, y: -H -> +H): [6H, 8H)
 */
function perimT(p, H) {
  const [x, y] = p
  if (Math.abs(y - H) <= SNAP_EPS && x < H - SNAP_EPS) return x + H
  if (Math.abs(x - H) <= SNAP_EPS && y > -H + SNAP_EPS) return 2 * H + (H - y)
  if (Math.abs(y + H) <= SNAP_EPS && x > -H + SNAP_EPS) return 4 * H + (H - x)
  if (Math.abs(x + H) <= SNAP_EPS && y < H - SNAP_EPS) return 6 * H + (y + H)
  // Exact corners
  if (Math.abs(y - H) <= SNAP_EPS) return x <= 0 ? 0 : 2 * H
  if (Math.abs(x - H) <= SNAP_EPS) return y >= 0 ? 2 * H : 4 * H
  if (Math.abs(y + H) <= SNAP_EPS) return x >= 0 ? 4 * H : 6 * H
  return 6 * H
}

/** Box corners encountered walking clockwise from tStart to tEnd on perimeter length P = 8H. */
function cornersClockwise(tStart, tEnd, H) {
  const P = 8 * H
  const corners = [
    [0, [-H, H]],
    [2 * H, [H, H]],
    [4 * H, [H, -H]],
    [6 * H, [-H, -H]]
  ]
  const dist = (tEnd - tStart + P) % P
  if (dist <= 1e-6) return []
  const list = []
  for (const [tc, pt] of corners) {
    const d = (tc - tStart + P) % P
    if (d > 1e-6 && d < dist - 1e-6) list.push([d, pt])
  }
  list.sort((a, b) => a[0] - b[0])
  return list.map((x) => x[1])
}

/**
 * Builds sea/ocean water polygons inside [-halfM, halfM]^2 from OSM `natural=coastline` features in East-North metres.
 * Returns an array of `{ rings: number[][][] }` (outer ring first, followed by any island holes), in East-North metres.
 */
export function coastlineWaterPolygons(feats, halfM) {
  const coastLines = []
  const seenIds = new Set()
  for (const f of feats) {
    if (f.tags?.natural !== 'coastline') continue
    if (f.kind === 'line') {
      seenIds.add(f.id)
      for (const ln of f.lines) coastLines.push(ln)
    }
  }
  for (const f of feats) {
    if (f.tags?.natural !== 'coastline' || f.kind !== 'area' || seenIds.has(f.id)) continue
    seenIds.add(f.id)
    for (const r of f.rings) {
      if (r.length >= 3) coastLines.push([...r, r[0]])
    }
  }
  if (!coastLines.length) return []

  const { open, closed } = chainCoastlines(coastLines)
  const arcs = []
  const islands = []
  const enclosedWater = []
  let boxInsideWater = false

  for (const ch of open) {
    arcs.push(...clipPolylineToSquareArcs(ch, halfM))
  }

  for (const ring of closed) {
    let allInside = true
    let firstOutside = -1
    for (let i = 0; i < ring.length; i++) {
      if (!strictlyInsideSquare(ring[i], halfM)) {
        allInside = false
        if (firstOutside < 0 && !onSquareBoundary(ring[i], halfM)) firstOutside = i
      }
    }
    if (allInside) {
      const sa = signedAreaEN(ring)
      if (Math.abs(sa) < MIN_WATER_AREA_M2) continue
      if (sa > 0) islands.push(ring)
      else enclosedWater.push(ring)
      continue
    }
    // Check if the ring crosses the box; if it starts outside, rotate and clip to boundary arcs.
    if (firstOutside >= 0) {
      const rot = [...ring.slice(firstOutside), ...ring.slice(0, firstOutside), ring[firstOutside]]
      const clipped = clipPolylineToSquareArcs(rot, halfM)
      if (clipped.length) {
        arcs.push(...clipped)
        continue
      }
    } else {
      // All vertices are inside or on boundary (none strictly outside).
      const sa = signedAreaEN(ring)
      if (Math.abs(sa) >= MIN_WATER_AREA_M2) {
        if (sa > 0) islands.push(ring)
        else enclosedWater.push(ring)
      }
      continue
    }
    // Ring never crossed [-halfM, halfM]^2: test whether the entire box sits inside it.
    if (pointInRingEN([0, 0], ring)) {
      if (signedAreaEN(ring) < 0) boxInsideWater = true
    }
  }

  const outers = []
  const P = 8 * halfM

  if (arcs.length > 0) {
    const entries = arcs.map((pts, idx) => ({
      idx,
      pts,
      tIn: perimT(pts[0], halfM),
      tOut: perimT(pts[pts.length - 1], halfM)
    }))
    const byEntry = [...entries].sort((a, b) => a.tIn - b.tIn)
    const used = new Uint8Array(entries.length)

    const nextEntryAfter = (tOut, selfIdx) => {
      let best = null
      let bestDist = Infinity
      for (const e of byEntry) {
        let d = (e.tIn - tOut + P) % P
        if (d < 1e-6 && e.idx === selfIdx) d = P
        if (d < bestDist) {
          bestDist = d
          best = e
        }
      }
      return best
    }

    for (let i = 0; i < entries.length; i++) {
      if (used[i]) continue
      const loop = []
      let cur = entries[i]
      let guard = 0
      while (!used[cur.idx] && guard++ <= entries.length) {
        used[cur.idx] = 1
        for (const p of cur.pts) {
          if (!loop.length || Math.hypot(p[0] - loop[loop.length - 1][0], p[1] - loop[loop.length - 1][1]) > 1e-3) {
            loop.push(p)
          }
        }
        const next = nextEntryAfter(cur.tOut, cur.idx)
        if (!next) break
        for (const c of cornersClockwise(cur.tOut, next.tIn, halfM)) {
          if (!loop.length || Math.hypot(c[0] - loop[loop.length - 1][0], c[1] - loop[loop.length - 1][1]) > 1e-3) {
            loop.push(c)
          }
        }
        cur = next
      }
      if (loop.length >= 3 && polygonArea(loop) >= MIN_WATER_AREA_M2) {
        outers.push(loop)
      }
    }
  } else if (boxInsideWater || islands.length > 0) {
    // Entire bounding box is water (e.g. open sea containing only interior islands).
    outers.push([[-halfM, halfM], [halfM, halfM], [halfM, -halfM], [-halfM, -halfM]])
  }

  for (const w of enclosedWater) outers.push(w)

  // Attach interior CCW islands as holes of the smallest containing water outer polygon.
  const polys = outers.map((outer) => ({ outer, area: polygonArea(outer), holes: [] }))
  for (const isl of islands) {
    let best = null
    for (const p of polys) {
      if (pointInRingEN(isl[0], p.outer) && (!best || p.area < best.area)) best = p
    }
    if (best) best.holes.push(isl)
  }

  return polys.map((p) => ({ rings: [p.outer, ...p.holes] }))
}
