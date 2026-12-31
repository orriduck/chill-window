/** Cuts in a surveyed ground mesh: `v` holds [along, left, height] of the corners, `t` the triangles, `k` the kind of each triangle. */
export interface GroundMesh { v: number[]; t: number[]; k: string }
type P3 = [number, number, number]

const near = (box: readonly number[], p: P3[]) =>
  Math.min(p[0][0], p[1][0], p[2][0]) <= box[2] && Math.max(p[0][0], p[1][0], p[2][0]) >= box[0] &&
  Math.min(p[0][1], p[1][1], p[2][1]) <= box[3] && Math.max(p[0][1], p[1][1], p[2][1]) >= box[1]

/** Rebuilds the triangles that meet `box`. `replace` returns the polygons that take the place of one triangle, or null to keep it. */
function rebuild(mesh: GroundMesh, box: readonly number[], replace: (p: P3[]) => P3[][] | null): GroundMesh {
  const v = [...mesh.v], t: number[] = [], k: string[] = [], made = new Map<string, number>()
  const id = (p: P3) => {
    const key = p.map((c) => Math.round(c * 200)).join()
    if (!made.has(key)) { made.set(key, v.length / 3); v.push(...p) }
    return made.get(key)!
  }
  for (let i = 0; i < mesh.t.length; i += 3) {
    const ids = mesh.t.slice(i, i + 3), p = ids.map((c) => mesh.v.slice(c * 3, c * 3 + 3) as P3), parts = near(box, p) ? replace(p) : null
    if (!parts) { t.push(...ids); k.push(mesh.k[i / 3]); continue }
    const own = (q: P3) => { const j = p.indexOf(q); return j < 0 ? id(q) : ids[j] }
    for (const part of parts) for (let j = 2; j < part.length; j++) { t.push(own(part[0]), own(part[j - 1]), own(part[j])); k.push(mesh.k[i / 3]) }
  }
  return { v, t, k: k.join('') }
}

/** Takes the land out of a convex plot, so that a bore can lie in it. */
export function cutHole(mesh: GroundMesh, plot: readonly (readonly [number, number])[]): GroundMesh {
  const turn = plot.reduce((sum, [a, l], i) => { const [b, m] = plot[(i + 1) % plot.length]; return sum + a * m - b * l }, 0) < 0 ? -1 : 1
  const box = [0, 1].map((c) => Math.min(...plot.map((p) => p[c]))).concat([0, 1].map((c) => Math.max(...plot.map((p) => p[c]))))
  return rebuild(mesh, box, (corners) => {
    let rest = corners
    const parts: P3[][] = []
    for (let e = 0; e < plot.length && rest.length > 2; e++) {
      const [a, l] = plot[e], [b, m] = plot[(e + 1) % plot.length]
      const inside = (p: P3) => ((b - a) * (p[1] - l) - (m - l) * (p[0] - a)) * turn
      const out: P3[] = [], kept: P3[] = []
      rest.forEach((p, i) => {
        const q = rest[(i + 1) % rest.length], f = inside(p), g = inside(q)
        ;(f >= 0 ? kept : out).push(p)
        if ((f >= 0) !== (g >= 0)) {
          const u = f / (f - g), x = p.map((c, j) => c + (q[j] - c) * u) as P3
          kept.push(x); out.push(x)
        }
      })
      if (out.length > 2) parts.push(out)
      rest = kept
    }
    return rest.length > 2 ? parts : null
  })
}

/** Parts the land at a retaining wall, or its triangles climb through the wall and show as teeth. `wall`: rows of [along, left, foot, top, normal to the high side]. */
export function cutStep(mesh: GroundMesh, wall: readonly number[]): GroundMesh {
  const rows = Array.from({ length: Math.floor(wall.length / 6) }, (_, i) => wall.slice(i * 6, i * 6 + 6))
  const box = [0, 1].map((c) => Math.min(...rows.map((r) => r[c]))).concat([0, 1].map((c) => Math.max(...rows.map((r) => r[c]))))
  const cross = (p: P3, q: P3) => {
    for (let i = 1; i < rows.length; i++) {
      const [a, b] = [rows[i - 1], rows[i]], du = q[0] - p[0], dv = q[1] - p[1], eu = b[0] - a[0], ev = b[1] - a[1], det = du * ev - dv * eu
      if (Math.abs(det) < 1e-9) continue
      const u = ((a[0] - p[0]) * ev - (a[1] - p[1]) * eu) / det, w = ((a[0] - p[0]) * dv - (a[1] - p[1]) * du) / det
      if (u < 0 || u > 1 || w < 0 || w > 1) continue
      const at = (c: number) => a[c] + (b[c] - a[c]) * w
      return { a: at(0), l: at(1), foot: at(2) - 0.12, top: at(3) - 0.05, na: at(4), nl: at(5) }
    }
    return null
  }
  return rebuild(mesh, box, (p) => {
    const cuts = p.map((q, i) => cross(q, p[(i + 1) % 3])), lone = cuts.findIndex((c, i) => c && cuts[(i + 2) % 3])
    if (lone < 0 || cuts[(lone + 1) % 3]) return null
    const tip = p[lone], [x, y] = [cuts[lone]!, cuts[(lone + 2) % 3]!], high = (tip[0] - x.a) * x.na + (tip[1] - x.l) * x.nl > 0
    const at = (c: typeof x, up: boolean): P3 => [c.a, c.l, up ? c.top : c.foot]
    return [[tip, at(x, high), at(y, high)], [at(x, !high), p[(lone + 1) % 3], p[(lone + 2) % 3], at(y, !high)]]
  })
}
