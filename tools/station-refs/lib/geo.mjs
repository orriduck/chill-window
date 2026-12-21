const R = 6371008.8
const RAD = Math.PI / 180

export function haversineM(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * RAD
  const dLon = (lon2 - lon1) * RAD
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)))
}

export function bearingDeg(lat1, lon1, lat2, lon2) {
  const y = Math.sin((lon2 - lon1) * RAD) * Math.cos(lat2 * RAD)
  const x =
    Math.cos(lat1 * RAD) * Math.sin(lat2 * RAD) - Math.sin(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.cos((lon2 - lon1) * RAD)
  return (Math.atan2(y, x) / RAD + 360) % 360
}

/**
 * Local tangent-plane frame centred on the station.
 * east/north are metres; along/left are the track-local axes:
 * `along` points in the direction of travel (towards the next station),
 * `left` points to the left of a passenger facing the direction of travel.
 */
export function makeFrame(lat0, lon0, travelBearingDeg = 0) {
  const kx = Math.cos(lat0 * RAD) * R * RAD
  const ky = R * RAD
  const b = travelBearingDeg * RAD
  const fe = Math.sin(b)
  const fn = Math.cos(b)
  return {
    lat0,
    lon0,
    travelBearingDeg,
    toEN(lat, lon) {
      let dLon = lon - lon0
      if (dLon > 180) dLon -= 360
      if (dLon < -180) dLon += 360
      return [dLon * kx, (lat - lat0) * ky]
    },
    fromEN(e, n) {
      return [lat0 + n / ky, lon0 + e / kx]
    },
    enToTrack(e, n) {
      return [e * fe + n * fn, -e * fn + n * fe]
    },
    toTrack(lat, lon) {
      const [e, n] = this.toEN(lat, lon)
      return this.enToTrack(e, n)
    }
  }
}

export function assertFrame(frame) {
  const origin = frame?.origin
  if (
    !Array.isArray(origin) || origin.length !== 2 ||
    !Number.isFinite(origin[0]) || Math.abs(origin[0]) >= 90 ||
    !Number.isFinite(origin[1]) || Math.abs(origin[1]) > 180 ||
    !Number.isFinite(frame.travelBearingDeg)
  ) {
    throw new Error('Missing or invalid station frame (origin, travelBearingDeg)')
  }
}

export function sameFrame(src, dst) {
  assertFrame(src)
  assertFrame(dst)
  return src.origin[0] === dst.origin[0] && src.origin[1] === dst.origin[1] && src.travelBearingDeg === dst.travelBearingDeg
}

/** Convert track-local metres via geographic coordinates. Each origin has its own east scale. */
export function makeFrameConverter(srcFrame, dstFrame) {
  if (sameFrame(srcFrame, dstFrame)) return (a, l) => [a, l]
  const sf = makeFrame(...srcFrame.origin, srcFrame.travelBearingDeg)
  const df = makeFrame(...dstFrame.origin, dstFrame.travelBearingDeg)
  const sfe = Math.sin(srcFrame.travelBearingDeg * RAD)
  const sfn = Math.cos(srcFrame.travelBearingDeg * RAD)
  return (a, l) => {
    const e = a * sfe - l * sfn
    const n = a * sfn + l * sfe
    const [lat, lon] = sf.fromEN(e, n)
    return df.toTrack(lat, lon)
  }
}

function perpDist(p, a, b) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return Math.hypot(p[0] - a[0], p[1] - a[1])
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2))
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}

/** Douglas-Peucker on [[x,y],...]; returns the kept indices. */
export function simplifyIndices(pts, tol) {
  const n = pts.length
  if (n <= 2) return pts.map((_, i) => i)
  const keep = new Uint8Array(n)
  keep[0] = 1
  keep[n - 1] = 1
  const stack = [[0, n - 1]]
  while (stack.length) {
    const [s, e] = stack.pop()
    let best = -1
    let bestD = tol
    for (let i = s + 1; i < e; i++) {
      const d = perpDist(pts[i], pts[s], pts[e])
      if (d > bestD) {
        bestD = d
        best = i
      }
    }
    if (best >= 0) {
      keep[best] = 1
      stack.push([s, best], [best, e])
    }
  }
  const out = []
  for (let i = 0; i < n; i++) if (keep[i]) out.push(i)
  return out
}

export function polygonArea(pts) {
  let a = 0
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1])
  return Math.abs(a) / 2
}

export function centroid(pts) {
  let x = 0
  let y = 0
  for (const p of pts) {
    x += p[0]
    y += p[1]
  }
  return [x / pts.length, y / pts.length]
}

export function lineLength(pts) {
  let len = 0
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return len
}

/** Length of a polyline that lies inside a circle of radius r around the origin (sampled at 5 m). */
export function lineLengthInsideCircle(pts, r) {
  let len = 0
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]
    const [bx, by] = pts[i]
    const seg = Math.hypot(bx - ax, by - ay)
    const steps = Math.max(1, Math.ceil(seg / 5))
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps
      if (Math.hypot(ax + (bx - ax) * t, ay + (by - ay) * t) <= r) len += seg / steps
    }
  }
  return len
}

/** Join open member ways (arrays of [x,y]) into closed rings by matching end points. */
export function joinRings(segments, eps = 0.01) {
  const same = (a, b) => Math.abs(a[0] - b[0]) < eps && Math.abs(a[1] - b[1]) < eps
  const pool = segments.filter((s) => s.length >= 2).map((s) => s.slice())
  const rings = []
  while (pool.length) {
    let ring = pool.pop()
    let grew = true
    while (!same(ring[0], ring[ring.length - 1]) && grew) {
      grew = false
      for (let i = 0; i < pool.length; i++) {
        const s = pool[i]
        const end = ring[ring.length - 1]
        if (same(end, s[0])) ring = ring.concat(s.slice(1))
        else if (same(end, s[s.length - 1])) ring = ring.concat(s.slice(0, -1).reverse())
        else if (same(ring[0], s[s.length - 1])) ring = s.slice(0, -1).concat(ring)
        else if (same(ring[0], s[0])) ring = s.slice(1).reverse().concat(ring)
        else continue
        pool.splice(i, 1)
        grew = true
        break
      }
    }
    if (ring.length >= 4) rings.push(ring)
  }
  return rings
}

/** Principal axis (degrees from north, 0..180) of a set of segment vectors weighted by length. */
export function principalAxisDeg(lines) {
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (const pts of lines) {
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - pts[i - 1][0]
      const dy = pts[i][1] - pts[i - 1][1]
      const w = 1 / Math.max(1e-6, Math.hypot(dx, dy))
      sxx += dx * dx * w
      syy += dy * dy * w
      sxy += dx * dy * w
    }
  }
  if (sxx + syy === 0) return null
  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy)
  const e = Math.cos(theta)
  const n = Math.sin(theta)
  return ((Math.atan2(e, n) / RAD) + 360) % 180
}

export const round = (v, d = 1) => {
  const f = 10 ** d
  return Math.round(v * f) / f
}

/** Split a polyline into the runs that lie inside radius r (keeps one point past each crossing). */
export function clipLineToCircle(pts, r) {
  const runs = []
  let cur = []
  for (let i = 0; i < pts.length; i++) {
    const inside = Math.hypot(pts[i][0], pts[i][1]) <= r
    const prevIn = i > 0 && Math.hypot(pts[i - 1][0], pts[i - 1][1]) <= r
    const nextIn = i + 1 < pts.length && Math.hypot(pts[i + 1][0], pts[i + 1][1]) <= r
    if (inside || prevIn || nextIn) cur.push(pts[i])
    else if (cur.length) {
      if (cur.length > 1) runs.push(cur)
      cur = []
    }
  }
  if (cur.length > 1) runs.push(cur)
  return runs
}

/** Sutherland-Hodgman clip of a ring to the square [-h, h] x [-h, h]. */
export function clipRingToSquare(ring, h) {
  let out = ring
  const edges = [
    (p) => p[0] >= -h,
    (p) => p[0] <= h,
    (p) => p[1] >= -h,
    (p) => p[1] <= h
  ]
  const cross = [
    (a, b) => lerpAt(a, b, 0, -h),
    (a, b) => lerpAt(a, b, 0, h),
    (a, b) => lerpAt(a, b, 1, -h),
    (a, b) => lerpAt(a, b, 1, h)
  ]
  for (let k = 0; k < 4; k++) {
    const input = out
    out = []
    for (let i = 0; i < input.length; i++) {
      const a = input[(i + input.length - 1) % input.length]
      const b = input[i]
      if (edges[k](b)) {
        if (!edges[k](a)) out.push(cross[k](a, b))
        out.push(b)
      } else if (edges[k](a)) out.push(cross[k](a, b))
    }
    if (!out.length) return []
  }
  return out
}

function lerpAt(a, b, axis, v) {
  const t = (v - a[axis]) / (b[axis] - a[axis])
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

/**
 * Where the game line is straight around a stop, in metres along the travel axis: the train stands from 277 m behind
 * to 33 m ahead (`PLATFORM_LENGTH_M` in src/stations/StationBuilder.ts). The card axis is fitted to the real stop track
 * over this span, and the real-track tracer keeps the line straight over it, then follows the real track.
 */
export const PLATFORM_SPAN_M = [-290, 60]
