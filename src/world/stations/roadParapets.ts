import type { Acc } from './StationKitGeometry'

type P3 = readonly [number, number, number]
/** Only the named parapet faces may be opened; slabs, piers and abutments are
 * deliberately excluded. a/b are their two pavement-level edge points. */
export interface RoadParapet { faces: number[]; a: P3; b: P3 }

/** A parapet follows the exterior of a paved union. At a same-level fork it
 * stops exactly at the other arm, rather than fencing across its carriageway.
 * The asphalt and every bearing remain intact. */
export function openRoadParapets(acc: Acc, walls: readonly RoadParapet[], asphaltCode: number): void {
  if (!walls.length) return
  const point = (i: number): P3 => acc.pos.slice(i * 3, i * 3 + 3) as [number, number, number]
  const tops: P3[][] = [], cells = new Map<string, number[]>()
  const cell = 24
  const visit = (ps: readonly P3[], fn: (key: string) => void) => {
    for (let x = Math.floor(Math.min(...ps.map(p => p[0])) / cell); x <= Math.floor(Math.max(...ps.map(p => p[0])) / cell); x++) {
      for (let z = Math.floor(Math.min(...ps.map(p => p[2])) / cell); z <= Math.floor(Math.max(...ps.map(p => p[2])) / cell); z++) fn(`${x},${z}`)
    }
  }
  for (let i = 0; i < acc.idx.length; i += 3) {
    const ids = acc.idx.slice(i, i + 3), code = acc.tint[ids[0] * 4 + 3] * 255
    if (acc.nrm[ids[0] * 3 + 1] < 0.8 || code < asphaltCode - 0.01 || code > asphaltCode + 10.01) continue
    const ps = ids.map(point), id = tops.length
    if (Math.abs((ps[1][0] - ps[0][0]) * (ps[2][2] - ps[0][2]) - (ps[1][2] - ps[0][2]) * (ps[2][0] - ps[0][0])) < 1e-8) continue
    tops.push(ps); visit(ps, key => { const at = cells.get(key) ?? []; at.push(id); cells.set(key, at) })
  }
  const replacements = new Map<number, number[]>()
  for (const wall of walls) {
    const [a, b] = [wall.a, wall.b], da = b[0] - a[0], dz = b[2] - a[2], length2 = da * da + dz * dz
    if (length2 < 1e-8) continue
    const candidates = new Set<number>(); visit([a, b], key => cells.get(key)?.forEach(id => candidates.add(id)))
    const openings: [number, number][] = []
    for (const id of candidates) {
      const tri = tops[id]
      let lo = 0, hi = 1
      const cross = (p: P3, q: P3, x: number, z: number) => (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0])
      const sign = Math.sign(cross(tri[0], tri[1], tri[2][0], tri[2][2]))
      for (let k = 0; k < 3 && hi > lo; k++) {
        const p = tri[k], q = tri[(k + 1) % 3]
        const f = sign * cross(p, q, a[0], a[2]), g = sign * cross(p, q, b[0], b[2])
        // The ribbon's own pavement ends on this wall. Touching its boundary
        // is not an opening; crossing into another arm's interior is.
        if (Math.abs(f) < 1e-7 && Math.abs(g) < 1e-7) { hi = -1; break }
        if (f < 0 && g < 0) { hi = -1; break }
        if ((f < 0) !== (g < 0)) { const t = f / (f - g); if (f < 0) lo = Math.max(lo, t); else hi = Math.min(hi, t) }
      }
      if (hi <= lo) continue
      const [p, q, r] = tri, det = (q[2] - r[2]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[2] - r[2])
      const delta = (t: number) => {
        const x = a[0] + da * t, z = a[2] + dz * t
        const u = ((q[2] - r[2]) * (x - r[0]) + (r[0] - q[0]) * (z - r[2])) / det
        const v = ((r[2] - p[2]) * (x - r[0]) + (p[0] - r[0]) * (z - r[2])) / det
        return p[1] * u + q[1] * v + r[1] * (1 - u - v) - a[1] - (b[1] - a[1]) * t
      }
      // Separate road levels retain their barriers. The tolerance includes
      // class-dependent paving lifts, never an upper/lower road crossing.
      const f = delta(0), g = delta(1), slope = g - f
      if (Math.abs(slope) < 1e-9) { if (Math.abs(f) > 0.25) continue }
      else { const u = (-0.25 - f) / slope, v = (0.25 - f) / slope; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)) }
      if (hi > lo + 1e-7) openings.push([lo, hi])
    }
    if (!openings.length) continue
    openings.sort((p, q) => p[0] - q[0])
    const keep: [number, number][] = []; let cursor = 0
    for (const [lo, hi] of openings) { if (lo > cursor) keep.push([cursor, lo]); cursor = Math.max(cursor, hi) }
    if (cursor < 1) keep.push([cursor, 1])
    const along = (v: number[]) => ((v[0] - a[0]) * da + (v[2] - a[2]) * dz) / length2
    for (const face of wall.faces) {
      const ids = acc.idx.slice(face * 3, face * 3 + 3), verts = ids.map(i => [...point(i), ...acc.nrm.slice(i * 3, i * 3 + 3), ...acc.tint.slice(i * 4, i * 4 + 4), ...acc.span.slice(i * 2, i * 2 + 2)])
      const emitted: number[] = []
      for (const [from, to] of keep) {
        let poly = verts
        for (const [at, sign] of [[from, 1], [to, -1]]) {
          const next: number[][] = []
          for (let i = 0; i < poly.length; i++) {
            const p = poly[i], q = poly[(i + 1) % poly.length], f = (along(p) - at) * sign, g = (along(q) - at) * sign
            if (f >= -1e-9) next.push(p)
            if ((f >= 0) !== (g >= 0)) { const t = f / (f - g); next.push(p.map((v, k) => v + (q[k] - v) * t)) }
          }
          poly = next
        }
        if (poly.length < 3) continue
        const indices = poly.map(v => { const i = acc.pos.length / 3; acc.pos.push(...v.slice(0, 3)); acc.nrm.push(...v.slice(3, 6)); acc.tint.push(...v.slice(6, 10)); acc.span.push(...v.slice(10, 12)); return i })
        for (let i = 1; i + 1 < indices.length; i++) emitted.push(indices[0], indices[i], indices[i + 1])
      }
      replacements.set(face, emitted)
    }
  }
  if (replacements.size) {
    const result: number[] = []
    for (let i = 0; i < acc.idx.length; i += 3) result.push(...(replacements.get(i / 3) ?? acc.idx.slice(i, i + 3)))
    acc.idx = result
  }
}
