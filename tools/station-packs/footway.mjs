// Surveyed trackside footways and associated crossings. Bake only, in [along, left, height] metres.
// A station with missing evidence keeps its ordinary paving. Never extrapolate an edge or fill to the wall.
import { makeFrame } from '../station-refs/lib/geo.mjs'

const at = ([p, q], a, k = 1) => p[k] + (q[k] - p[k]) * (a - p[0]) / (q[0] - p[0])
const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
const sides = p => p.map((v, i) => [v, p[(i + 1) % p.length]])

export function addFootway(survey, kit, acc, placements, blocked) {
  if (!survey || survey.surface !== 'asphalt' || survey.frame.bearing !== kit.travelBearingDeg) return false
  if (survey.sections) return addStreetSections(survey, kit, acc, placements, blocked)
  // The single-apron method needs one continuous lane with the path to its left.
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
  const face = (poly, tint) => emitFace(acc, poly, tint)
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

function emitFace(acc, poly, tint, across) {
  const [a, b, c] = poly
  const vec = p => [p[1] - a[1], p[2] - a[2], p[0] - a[0]]
  const [x, h, z] = vec(b), [r, s, t] = vec(c)
  const n = [h * t - z * s, z * r - x * t, x * s - h * r]
  const len = Math.hypot(...n), base = acc.pos.length / 3
  for (const [along, left, height] of poly) {
    acc.pos.push(left, height, along)
    acc.nrm.push(...n.map(v => v / len))
    acc.tint.push((tint >> 16) / 255, ((tint >> 8) & 255) / 255, (tint & 255) / 255, (across ? 15 : 3) / 255)
    acc.span.push(across ? across(along, left) : 0, 0)
  }
  for (let i = 2; i < poly.length; i++) acc.idx.push(base, base + i - 1, base + i)
}

// Independent cross sections in the station frame. Work on the actual baked
// triangles so the same survey works with roadGraph or the legacy street bake.
function addStreetSections(survey, kit, acc, placements, blocked) {
  const { sections, laneCode, crossings = [], replaceZebras } = survey
  const verge = survey.profile === 'verge'
  if (survey.station !== kit.id || sections.length < 2) return false
  if (verge ? laneCode != null || crossings.length || replaceZebras : !laneCode) return false
  const ground = [], lanes = [], remove = []
  const a0 = sections[0][0], a1 = sections.at(-1)[0]
  const point = v => [acc.pos[v * 3 + 2], acc.pos[v * 3], acc.pos[v * 3 + 1]]
  const low = Math.min(a0, replaceZebras?.bounds[0] ?? a0) - 5
  const high = Math.max(a1, replaceZebras?.bounds[1] ?? a1) + 5
  for (let i = 0; i < acc.idx.length; i += 3) {
    const v = acc.idx[i], code = Math.round(acc.tint[v * 4 + 3] * 255)
    if (code !== 3 && code < 15) continue
    const tri = [point(v), point(acc.idx[i + 1]), point(acc.idx[i + 2])]
    if (tri.every(p => p[0] < low) || tri.every(p => p[0] > high)) continue
    if (code === 15 && replaceZebras) {
      const [lo, hi, right, left] = replaceZebras.bounds
      const ca = (tri[0][0] + tri[1][0] + tri[2][0]) / 3
      const cl = (tri[0][1] + tri[1][1] + tri[2][1]) / 3
      if (ca >= lo && ca <= hi && cl >= right && cl <= left) remove.push(i)
    }
    if (acc.nrm[v * 3 + 1] < 0.99 || cross(...tri) <= 1e-7) continue
    if (code === 3) ground.push(tri)
    if (code >= 16) lanes.push({ code, tri })
  }
  if (remove.length !== 2 * (replaceZebras?.count ?? 0)) return false

  const height = (tris, p) => {
    for (const [u, v, w] of tris) {
      const x = cross(v, w, p), y = cross(w, u, p), z = cross(u, v, p)
      if (Math.min(x, y, z) >= -1e-6) return (x * u[2] + y * v[2] + z * w[2]) / (x + y + z)
    }
    return NaN
  }
  const railSegments = []
  for (const [lines, radius] of [[kit.rails, 2.6], [kit.tram, 1.4]]) {
    for (const row of lines ?? []) for (let i = 2; i < row.length; i += 2) {
      const p = [row[i - 2] / 10, row[i - 1] / 10], q = [row[i] / 10, row[i + 1] / 10]
      if (Math.max(p[0], q[0]) >= low && Math.min(p[0], q[0]) <= high) railSegments.push({ p, q, radius })
    }
  }
  const obstructed = poly => {
    const bounds = sides(poly)
    const outside = (points, margin = 0) => bounds.some(([u, v]) => {
      const gap = margin * Math.hypot(v[0] - u[0], v[1] - u[1])
      return points.every(r => cross(u, v, r) < -gap)
    })
    if (verge && lanes.some(({ tri }) => !outside(tri))) return true
    return blocked(poly) || placements.some(b => b.ring === 'A' && !outside(b.local)) ||
      railSegments.some(({ p, q, radius }) => {
        if (outside([p, q], radius)) return false
        const gap = radius * Math.hypot(q[0] - p[0], q[1] - p[1])
        const d = poly.map(r => cross(p, q, r))
        return Math.min(...d) <= gap && Math.max(...d) >= -gap
      })
  }
  const profiles = []
  const append = (a, start, edge, end, outer, lift, top) => {
    if (!(start + 0.1 < edge && edge + 0.4 < end && lift > 0.02 && lift < 0.32)) return false
    const pt = (l, h) => [a, l, height(ground, [a, l]) + h]
    const profile = [pt(start, -0.03), pt(start, outer), pt(edge, lift), pt(edge, top),
      pt(edge + 0.18, top), pt(end, top), pt(end, -0.03)]
    if (!profile.flat().every(Number.isFinite)) return false
    profiles.push(profile)
    return true
  }
  for (const row of sections) {
    if (verge) {
      // A detached walk follows the apron on both sides of the paving seam.
      const [a, green, seam, end] = row
      if (!append(a, green, seam, end, 0.045, 0.045, 0.060)) return false
      continue
    }
    const [a, kerb, end, lowered] = row
    // The mapped kerb is outside the game carriageway. Span only that
    // difference with a gutter, without moving or widening the street.
    const border = lanes.filter(l => l.code === laneCode).flatMap(l => sides(l.tri))
      .filter(([u, v]) => u[0] >= a && v[0] < a)
      .filter(e => kerb - at(e, a) > 0 && kerb - at(e, a) < 1.6)
      .sort((p, q) => at(q, a) - at(p, a))[0]
    if (!border) return false
    // Tuck the gutter under the lane to absorb the outer mesh’s 6 cm XZ quantisation.
    const start = at(border, a) - 0.10
    const lift = at(border, a, 2) - height(ground, [a, start])
    const top = lift + (lowered ? 0.018 : 0.10)
    if (!append(a, start, kerb, end, lift - 0.025, lift, top)) return false
  }

  const faces = []
  const colours = [0x747369, verge ? 0x63713f : 0x56575a, 0x79786e, 0xc1bdae, verge ? 0x97938a : 0x6d6d69, 0x75726a]
  for (let i = 1; i < profiles.length; i++) {
    const p = profiles[i - 1], q = profiles[i]
    const slab = [p[0], q[0], q[6], p[6]]
    if (q[0][0] <= p[0][0] || obstructed(slab)) return false
    for (let j = 0; j < colours.length; j++) faces.push([[p[j], q[j], q[j + 1], p[j + 1]], colours[j]])
  }
  for (const [i, p] of [profiles[0], profiles.at(-1)].entries()) {
    const toe = [p[2][0], p[2][1], p[0][2] + (p[6][2] - p[0][2]) * (p[2][1] - p[0][1]) / (p[6][1] - p[0][1])]
    for (const cap of [[p[0], p[1], p[2], toe], [toe, p[3], p[4], p[5], p[6]]])
      faces.push([i ? cap.reverse() : cap, colours[0]])
  }

  // Project the painted stripe axis through the mapped crossing node.
  // Keep both ends inset on the actual road, including at a way split.
  for (const { centre: [a, l], axisEnd: [b, r], half, code } of crossings) {
    const len = Math.hypot(b - a, r - l), u = (b - a) / len, v = (r - l) / len
    const road = lanes.filter(s => s.code === code).map(s => s.tri)
    const poly = [[-half, -1.6], [half, -1.6], [half, 1.6], [-half, 1.6]].map(([d, t]) => {
      const p = [a + d * u - t * v, l + d * v + t * u]
      return [...p, height(road, p) + 0.015]
    })
    if (!(half > 0 && half < len) || !poly.flat().every(Number.isFinite) || obstructed(poly)) return false
    faces.push([poly, 0xffffff, (x, y) => (x - a) * u + (y - l) * v])
  }
  for (const i of remove.reverse()) acc.idx.splice(i, 3)
  for (const args of faces) emitFace(acc, ...args)
  return true
}
