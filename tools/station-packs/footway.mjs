// Surveyed, track-parallel footways on one planar apron. Bake only, in [along, left, height] metres.
// A station with missing evidence keeps its ordinary paving. Never extrapolate an edge or fill to the wall.
import { makeFrame } from '../station-refs/lib/geo.mjs'

const at = ([p, q], a, k = 1) => p[k] + (q[k] - p[k]) * (a - p[0]) / (q[0] - p[0])
const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
const sides = p => p.map((v, i) => [v, p[(i + 1) % p.length]])

// Restrict this first method to one continuous lane edge, increasing along, with the path to its left.
export function addFootway(survey, kit, acc, placements, blocked) {
  if (!survey || survey.surface !== 'asphalt' || survey.frame.bearing !== kit.travelBearingDeg) return false
  // Match the archived wall in the generated outline, independent of its ring start and winding.
  const [a, l, b, r] = survey.wallDm
  const matches = (u, v) => Math.round(u[0] * 10) === a && Math.round(u[1] * 10) === l && Math.round(v[0] * 10) === b && Math.round(v[1] * 10) === r
  if (!placements.some(p => p.ring === 'A' && p.index >= 0 && sides(p.local).some(([u, v]) => matches(u, v) || matches(v, u)))) return false
  const frame = makeFrame(...survey.frame.origin, survey.frame.bearing)
  const [a0, a1] = survey.rangeM
  const greenEnd = survey.greenEndM ?? a1
  if (!(greenEnd > a0 && greenEnd <= a1)) return false
  const traces = [survey.curb, survey.hedge, survey.insideGreen, survey.axis].map(line =>
    line.map(([lon, lat]) => frame.toTrack(lat, lon)))
  if (!(a0 < a1) || traces.some(t => t.length < 2 || t[0][0] > a0 || t.at(-1)[0] < a1 ||
    t.some(([a, l], i) => !Number.isFinite(a + l) || (i && a <= t[i - 1][0])))) return false
  const cuts = [...new Set([a0, greenEnd, a1, ...traces.flat().map(p => p[0]).filter(a => a > a0 && a < a1)])].sort((a, b) => a - b)
  const rows = cuts.map(a => [a, ...traces.map(t => {
    const i = t.findIndex(p => p[0] >= a)
    return i ? at([t[i - 1], t[i]], a) : t[0][1]
  })])
  const grade = [], lanes = [], obstacles = placements.filter(p => p.ring === 'A').map(p => p.local)
  for (const row of kit.platforms ?? []) {
    const poly = []
    for (let i = 3; i < row.length; i += 2) poly.push([Number(row[i]) / 10, Number(row[i + 1]) / 10])
    obstacles.push(poly)
  }
  for (const [lines, radius] of [[kit.rails, 2.6], [kit.tram, 1.4]]) {
    for (const line of lines ?? []) for (let i = 2; i < line.length; i += 2) {
      const a = line[i - 2] / 10, b = line[i] / 10, x = line[i - 1] / 10, z = line[i + 1] / 10
      if (Math.min(a, b) > a1 + radius || Math.max(a, b) < a0 - radius) continue
      const left = Math.min(x, z) - radius, right = Math.max(x, z) + radius
      const lo = Math.min(a, b) - radius, hi = Math.max(a, b) + radius
      obstacles.push([[lo, left], [lo, right], [hi, right], [hi, left]])
    }
  }
  const vertices = new Map()
  const point = v => {
    if (!vertices.has(v)) vertices.set(v, [acc.pos[3 * v + 2], acc.pos[3 * v], acc.pos[3 * v + 1]])
    return vertices.get(v)
  }
  for (let i = 0; i < acc.idx.length; i += 3) {
    const v = acc.idx[i], code = Math.round(acc.tint[v * 4 + 3] * 255)
    const as = [acc.pos[3 * v + 2], acc.pos[3 * acc.idx[i + 1] + 2], acc.pos[3 * acc.idx[i + 2] + 2]]
    if (Math.max(...as) < a0 - 0.05 || Math.min(...as) > a1 + 0.05) continue
    const tri = [point(v), point(acc.idx[i + 1]), point(acc.idx[i + 2])]
    if (code === 3 && acc.nrm[3 * v + 1] > 0.99) grade.push(tri)
    else obstacles.push(tri)
    if (code === 16 + survey.streetClass) {
      for (const edge of sides(tri)) {
        // An upward face traverses its left edge in decreasing along.
        if (edge[0][0] >= a1 && edge[1][0] <= a0 && rows.every(([a, curb]) => Math.abs(at(edge, a) - curb) < 0.4)) lanes.push(edge)
      }
    }
  }
  if (lanes.length !== 1) return false
  const lane = lanes[0]
  if (cuts.some((a, i) => i && a - cuts[i - 1] < 0.05)) return false
  const sections = rows.map(([a, curb, hedge, green, axis]) => {
    const start = Math.max(curb + 0.03, at(lane, a) + 0.05)
    // Leave a quantisation margin on both sides of the observed green envelope.
    return { a, start, hedge: hedge + 0.02, green: green - 0.02, axis }
  })
  if (sections.some(({ start, hedge, green, axis }) => !(start + 0.35 < axis && axis + 0.3 < hedge && hedge + 0.3 < green))) return false
  // All section corners inside a convex, coplanar pair. Reject folds, holes or a second layer.
  const outline = sections.flatMap(({ a, start, green }) => [[a, start], [a, green]])
  const supports = grade.filter(tri => outline.some(p => sides(tri).every(([u, v]) => cross(u, v, p) >= -1e-7)))
  if (!supports.length || supports.length > 2) return false
  const [u, v, w] = supports[0], area = cross(u, v, w)
  if (area <= 0) return false
  const y = (a, l) => (cross(v, w, [a, l]) * u[2] + cross(w, u, [a, l]) * v[2] + cross(u, v, [a, l]) * w[2]) / area
  const edges = supports.flatMap(sides)
  const border = edges.filter(([p, q]) => !edges.some(([a, b]) => a === q && b === p))
  if (border.length !== supports.length + 2 || supports.flat().some(p => Math.abs(y(p[0], p[1]) - p[2]) > 0.001) ||
    border.some(([p, q]) => outline.some(r => cross(p, q, r) < 0))) return false
  for (const other of grade) if (!supports.includes(other)) obstacles.push(other)
  for (let i = 1; i < sections.length; i++) {
    const p = sections[i - 1], q = sections[i]
    const slab = [[p.a, p.start], [q.a, q.start], [q.a, q.green], [p.a, p.green]]
    const separate = (a, b) => sides(a).some(([u, v]) => {
      const d = b.map(r => cross(u, v, r)), gap = 0.025 * Math.hypot(v[0] - u[0], v[1] - u[1])
      const centre = a.map(r => cross(u, v, r))
      return Math.max(...d) < Math.min(...centre) - gap || Math.min(...d) > Math.max(...centre) + gap
    })
    if (blocked(slab) || obstacles.some(poly => !separate(slab, poly) && !separate(poly, slab))) return false
  }
  // Design profile: a light seam, asphalt walk, then a low clipped green edge.
  // Follow the actual lane height, preserve the apron crossfall and close the outside through the grade.
  const profiles = sections.map(({ a, start, hedge, green }) => {
    const lift = at(lane, a, 2) - y(a, at(lane, a)) + 0.02
    const pt = (l, h) => [a, l, y(a, l) + h]
    return [pt(start, -0.025), pt(start, lift), pt(start + 0.13, lift), pt(hedge, lift),
      pt(hedge, lift + 0.32), pt(hedge + 0.08, lift + 0.40), pt(green, lift + 0.40), pt(green, -0.025)]
  })
  if (profiles.some(p => p[1][2] - p[0][2] < 0.055 || p[1][2] - p[0][2] > 0.21)) return false
  const face = (poly, tint) => {
    const [a, b, c] = poly
    const vec = p => [p[1] - a[1], p[2] - a[2], p[0] - a[0]]
    const [x, h, z] = vec(b), [r, s, t] = vec(c)
    const n = [h * t - z * s, z * r - x * t, x * s - h * r]
    const len = Math.hypot(...n), base = acc.pos.length / 3
    for (const [along, left, height] of poly) {
      acc.pos.push(left, height, along)
      acc.nrm.push(...n.map(v => v / len))
      acc.tint.push((tint >> 16) / 255, ((tint >> 8) & 255) / 255, (tint & 255) / 255, 3 / 255)
      acc.span.push(0, 0)
    }
    for (let i = 2; i < poly.length; i++) acc.idx.push(base, base + i - 1, base + i)
  }
  const colours = [0x78756d, 0xbab3a2, 0x535557, 0x46592e, 0x586d36, 0x63783f, 0x485a31]
  for (let i = 1; i < profiles.length; i++) {
    const p = profiles[i - 1], q = profiles[i]
    const pavedOnly = q[0][0] > greenEnd
    const bands = pavedOnly ? colours.slice(0, 3) : colours
    bands.forEach((colour, j) => face([p[j], q[j], q[j + 1], p[j + 1]], colour))
    if (pavedOnly) {
      // Continue the measured paving to the junction without extending the planting.
      const foot = profile => {
        const [a, l] = profile[3]
        return [a, l, y(a, l) - 0.025]
      }
      if (p[0][0] === greenEnd) face([p[7], p[3], foot(p)], colours[2])
      face([p[3], q[3], foot(q), foot(p)], colours[2])
      q[7] = foot(q)
    }
  }
  for (const [i, p] of [profiles[0], profiles.at(-1)].entries()) {
    const cap = (points, colour) => face(i ? points.reverse() : points, colour)
    cap([p[0], p[1], p[2], p[7]], colours[2])
    cap([p[2], p[3], p[7]], colours[2])
    const g = i ? profiles[cuts.indexOf(greenEnd)] : p
    cap([g[7], g[3], g[4], g[5], g[6]], colours[3])
  }
  return true
}
