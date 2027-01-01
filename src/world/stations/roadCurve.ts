type Point = { x: number; z: number }

/** Signed slope of the angle bisector relative to either chord. Leave junctions,
 * sharp corners and tight reversals alone. A narrow inside edge must still
 * advance when the normal rotates, even on the shorter of the two chords. */
function bendSlope(a: Point, p: Point, b: Point, halfM: number): number {
  const x = p.x - a.x, z = p.z - a.z, u = b.x - p.x, v = b.z - p.z
  const before = Math.hypot(x, z), after = Math.hypot(u, v)
  if (Math.min(before, after) < Math.max(4, 2 * halfM)) return 0
  const product = before * after, dot = x * u + z * v
  if (dot < Math.SQRT1_2 * product) return 0
  const slope = (x * v - z * u) / (product + dot)
  // A deflection under 8 degrees is within one half-metre grid step
  // at a typical 4 m half chord. Do not amplify survey noise.
  return Math.abs(slope) < Math.tan(Math.PI / 45) ? 0 : slope
}

/** Cubic Hermite offsets along the chord normal. The grade/paint parameter t
 * stays on the original survey. On long chords taper the tangent back to zero
 * locally, keeping the offset inside the bake tolerance. The two basis weights
 * sum to t(1-t) <= 1/4; a single one peaks at 4/27. */
function sampleBend(length: number, n: number, start: number, end: number, tolerance: number, emit: (t: number, offset: number) => void): void {
  const reach = (start && end ? 4 : 27 / 4) * tolerance
  const pulse = (d: number, slope: number) => slope * d * Math.max(0, 1 - Math.max(d / length, d * Math.abs(slope) / reach)) ** 2
  const offset = (t: number) => pulse(t * length, start) + pulse((1 - t) * length, end)
  const split = (a: number, b: number, u: number, v: number) => {
    const t = (a + b) / 2, mid = offset(t)
    // A symmetric S can cross the chord exactly at the midpoint.
    const error = Math.max(Math.abs(mid - (u + v) / 2),
      Math.abs(offset((a + t) / 2) - (3 * u + v) / 4),
      Math.abs(offset((b + t) / 2) - (u + 3 * v) / 4))
    if ((b - a) * length > 1 && error > 0.035) {
      split(a, t, u, mid)
      split(t, b, mid, v)
    } else emit(a, u)
  }
  for (let k = 0; k < n; k++) split(k / n, (k + 1) / n, offset(k / n), offset((k + 1) / n))
}

interface Frame extends Point { ux: number; uz: number }
interface Row { along: number; halfL: number; halfR: number; deck: number | null }

/** Refine the painted strip after the grade and joint solvers finish. Interpolate
 * their heights at the original chainage. Extra rows never enter a grade solve.
 * Pins index the original survey in the more densely sampled strip. */
export function curveRows<T extends Row, F extends Frame = Frame>(
  samples: (T | null)[], pins: number[], halfM: number, tolerance: number,
  frame: (row: T) => F, locked: (i: number) => boolean, free: (row: T) => boolean,
  interpolate: (a: T, b: T, mix: (x: number, y: number) => number, offset: number) => T,
  orient: (s: F, a: F, b: F, length: number) => void
): (T | null)[] {
  const firstRow = samples[0], lastRow = samples[samples.length - 1]
  if (firstRow && lastRow) {
    const a = frame(firstRow), b = frame(lastRow)
    if (Math.hypot(a.x - b.x, a.z - b.z) <= 2 * halfM) return samples // closed turning head
  }
  const slopes = pins.map((at, i) => {
    if (!i || i === pins.length - 1) return 0
    const first = pins[i - 1], last = pins[i + 1]
    const a = samples[first], p = samples[at], b = samples[last]
    if (!a || !p || !b) return 0
    const slope = bendSlope(frame(a), frame(p), frame(b), halfM)
    if (!slope || locked(i)) return 0
    for (let j = first; j <= last; j++) {
      const s = samples[j]
      if (!s || s.deck !== null || !free(s)) return 0
    }
    return slope
  })
  if (!slopes.some(Boolean)) return samples
  const rows: (T | null)[] = [], changed = new Set<T>()
  for (let i = 1; i < pins.length; i++) {
    const first = pins[i - 1], last = pins[i], n = last - first
    if (!slopes[i - 1] && !slopes[i]) {
      for (let j = first; j < last; j++) rows.push(samples[j])
      continue
    }
    const p = frame(samples[first]!), q = frame(samples[last]!)
    const length = Math.hypot(q.x - p.x, q.z - p.z)
    const ux = (q.x - p.x) / length, uz = (q.z - p.z) / length
    sampleBend(length, n, slopes[i - 1], slopes[i], tolerance, (t, offset) => {
      if (!t && !slopes[i - 1]) { rows.push(samples[first]); return }
      const j = Math.floor(t * n), a = samples[first + j]!, b = samples[first + j + 1]!
      const f = t * n - j
      const mix = (x: number, y: number) => f === 0 || x === y ? x : x * (1 - f) + y * f
      const row = interpolate(a, b, mix, offset), s = frame(row)
      s.x = mix(frame(a).x, frame(b).x) + uz * offset
      s.z = mix(frame(a).z, frame(b).z) - ux * offset
      rows.push(row)
      changed.add(row)
    })
  }
  rows.push(samples[samples.length - 1])
  // Reorient both edges together. Locked cross-sections keep their original miters.
  for (let i = 1; i < rows.length - 1; i++) {
    const row = rows[i]
    if (!row || !changed.has(row)) continue
    const a = frame(rows[i - 1]!), b = frame(rows[i + 1]!), s = frame(row)
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    s.ux = (b.x - a.x) / len
    s.uz = (b.z - a.z) / len
    orient(s, a, b, len)
  }
  // A tight inner shoulder or nearby miter can consume a subdivision.
  // Both edges must still advance in both endpoint frames.
  for (let i = 1; i < rows.length; i++) {
    const u = rows[i - 1], v = rows[i]
    if (!u || !v || (!changed.has(u) && !changed.has(v))) continue
    const a = frame(u), b = frame(v), dx = b.x - a.x, dz = b.z - a.z
    const advance = Math.min(a.ux * dx + a.uz * dz, b.ux * dx + b.uz * dz)
    if (!(advance > Math.abs(a.ux * b.uz - a.uz * b.ux) * Math.max(u.halfL, u.halfR, v.halfL, v.halfR))) return samples
  }
  return rows
}
