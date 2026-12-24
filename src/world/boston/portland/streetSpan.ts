import { type PartMesher, type Point } from './stationParts'

/** Signed deck edges to the right of the mapped way, and supports in metres from its start. */
export interface StreetSpan { edges: [number, number]; piers: number[] }

/** A level bridge over several routes. The whole way spans the cut, including the
 * roads beside the rails. Only the approaches outside this way get retaining walls. */
export function buildStreetSpan(m: PartMesher, row: Point[], width: number, y: number, span: StreetSpan): void {
  const [left, right] = span.edges
  const concrete = '#b9afa0', steel = '#53716c', rail = '#939494', wire = '#393e43'
  const normals = row.slice(1).map(([x, z], i): Point => {
    const dx = x - row[i][0], dz = z - row[i][1], length = Math.hypot(dx, dz)
    return [dz / length, -dx / length]
  })
  // A shared section keeps both sidewalks and the soffit closed at every bend.
  const sections = row.map(([x, z], i) => {
    const a = normals[Math.max(0, i - 1)], b = normals[Math.min(i, normals.length - 1)]
    const scale = 1 + a[0] * b[0] + a[1] * b[1]
    return (offset: number): Point => [x + offset * (a[0] + b[0]) / scale, z + offset * (a[1] + b[1]) / scale]
  })
  let distance = 0
  for (let i = 1; i < row.length; i++) {
    const a = sections[i - 1], b = sections[i]
    const length = Math.hypot(row[i][0] - row[i - 1][0], row[i][1] - row[i - 1][1])
    const at = (offset: number, h: number, t: number) => {
      const p = a(offset), q = b(offset)
      return [p[0] + (q[0] - p[0]) * t, y + h, p[1] + (q[1] - p[1]) * t] as const
    }
    const strip = (lo: number, hi: number, bottom: number, top: number, color: string) => {
      const ring = [a(lo), a(hi), b(hi), b(lo)]
      m.cap('paint', ring, y + top, color)
      m.cap('paint', ring, y + bottom, color, true)
      for (let k = 0; k < 4; k++) {
        if ((k === 0 && i > 1) || (k === 2 && i < row.length - 1)) continue
        m.wall('paint', ring[k], ring[(k + 1) % 4], y + bottom, y + top, color)
      }
    }
    strip(left, right, -.32, 0, '#666566')
    for (const x of [-.105, .105]) m.cap('paint', [a(x - .05), a(x + .05), b(x + .05), b(x - .05)], y + .015, '#e4ad43')
    for (let j = 0; j <= 5; j++) {
      const x = left + .52 + (right - left - 1.04) * j / 5
      strip(x - .15, x + .15, -1.02, -.32, steel)
    }
    for (const edge of span.edges) {
      const sign = Math.sign(edge), curb = sign * width / 2, post = edge - sign * .2
      strip(Math.min(edge, curb), Math.max(edge, curb), 0, .16, concrete)
      // Three guard rails and the inward return of the protective screen.
      for (const h of [.42, .76, 1.10, 1.76, 2.28, 2.68]) {
        const x = post - sign * Math.max(0, h - 2.28) * .65
        m.bar('paint', at(x, h, 0), at(x, h, 1), h < 1.2 ? .08 : .035, h < 1.2 ? rail : wire)
      }
      const count = Math.ceil(length / 2.7)
      for (let j = i === 1 ? 0 : 1; j <= count; j++) {
        const t = j / count
        m.bar('paint', at(post, .16, t), at(post, 1.1, t), .095, rail)
        m.bar('paint', at(post, 1.1, t), at(post, 2.28, t), .052, wire)
        m.bar('paint', at(post, 2.28, t), at(post - sign * .26, 2.68, t), .052, wire)
      }
    }
    const support = (t: number, abutment: boolean) => {
      const [x, , z] = at((left + right) / 2, 0, t)
      const w = right - left
      m.box('paint', x, -.85, z, normals[i - 1], abutment ? w : w - 2, y - .17, 1.2, concrete)
      m.box('paint', x, y - 1.48, z, normals[i - 1], w - .3, .46, 1.65, concrete)
    }
    if (i === 1) support(0, true)
    if (i === row.length - 1) support(1, true)
    for (const d of span.piers) if (d >= distance && d < distance + length) support((d - distance) / length, false)
    distance += length
  }
}
