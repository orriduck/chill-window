// Shanghai Hongqiao, OSM way 228190808 v4. The simplified through road lost node
// 5085112480, still present at the start of one-way connector 521985632 v2.
// Fit only the outside approach. The connector itself runs into the game's ballast.
import { makeFrame } from '../station-refs/lib/geo.mjs'

const frame = makeFrame(31.195978, 121.3162, 357.4)
const before = frame.toTrack(31.2031698, 121.3176633) // 2368247381
const joint = frame.toTrack(31.2032447, 121.3176100) // 5085112480
const after = frame.toTrack(31.2034614, 121.3174557) // 2368247391
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const end = joint.map((x, i) => x + (after[i] - x) * 2.8 / distance(joint, after))
const dm = p => p.map(x => Math.round(x * 10))

// A ribbon cross-section has opposite signed widths and the same longitudinal
// coordinate. Reuse its actual vertices, including their height and marking phase.
function section(acc, code, half, target, tolerance, boundary) {
  const edges = new Map()
  for (let i = 0; i < acc.idx.length; i += 3) {
    if (Math.round(acc.tint[4 * acc.idx[i] + 3] * 255) !== code) continue
    for (let j = 0; j < 3; j++) {
      const a = acc.idx[i + j], b = acc.idx[i + (j + 1) % 3]
      if (acc.span[2 * a + 1] !== acc.span[2 * b + 1]) continue
      const [l, r] = acc.span[2 * a] > 0 ? [a, b] : [b, a]
      if (acc.span[2 * l] !== half || acc.span[2 * r] !== -half) continue
      const center = [2, 0].map(k => (acc.pos[3 * l + k] + acc.pos[3 * r + k]) / 2)
      if (distance(center, target) > tolerance) continue
      if (edges.has(l)) edges.get(l).count++
      else edges.set(l, { l, r, center, count: 1, outgoing: a === r })
    }
  }
  const [edge] = edges.values()
  if (edges.size !== 1 || (boundary && (edge.count !== 1 || !edge.outgoing))) throw new Error('Review Shenlan Road seam')
  return edge
}

export function addShenlanApproach(kit, placer, ex, geom, streets) {
  if (kit.id !== 'shanghai-hongqiao' || kit.travelBearingDeg !== frame.travelBearingDeg) return
  const matches = coords => kit.roads.filter(row => row.length === coords.length + 3 &&
    row[0] === 4 && row[1] === 0 && row[2] === 43 && coords.every((x, i) => row[i + 3] === x))
  const road = matches([6659, -1772, 7260, -1870, 7661, -1862, 8503, -1454])
  const link = matches([...dm(joint), 8089, -1553, 8058, -1460, 7909, -1366])
  if (road.length !== 1 || link.length !== 1) return

  const [[cls, flags, width]] = road
  const half = width / 10, code = geom.ROAD_MARK_CODE + cls
  // Use the normal road builder for grading, width, normals and ballast clipping.
  // The two flanking nodes supply tangents only. Never emit the trial strip.
  const line = [cls, flags, width, ...[before, joint, end, after].flatMap(p => p.map(x => x * 10))]
  const trial = geom.newAcc()
  for (const _ of geom.buildRoads({ ...kit, roads: [line] }, placer, ex, trial, geom.ROAD_NEAR_MAX_M)) {}
  // The last uncut section on the simplified line is within one half-width of the upstream OSM node.
  const seam = section(streets, code, half, before, half, true)
  const sections = [joint, end].map(p => section(trial, code, half, p, 1e-5, false))
  for (const { l, r } of sections) for (const v of [l, r]) {
    const [a, side] = placer.track(trial.pos[3 * v], trial.pos[3 * v + 2])
    if (ex.ballast.some(b => a > b.along0 && a < b.along1 && side > b.left0 - 1 - half && side < b.left1 + 1 + half))
      throw new Error('Review Shenlan Road clearance')
  }
  let prev = seam
  for (const { l, r, center } of sections) {
    const left = streets.pos.length / 3
    const along = streets.span[2 * prev.l + 1] + distance(prev.center, center)
    for (const v of [l, r]) {
      for (const [key, n] of [['pos', 3], ['nrm', 3], ['tint', 4]]) streets[key].push(...trial[key].slice(v * n, (v + 1) * n))
      streets.span.push(trial.span[2 * v], along)
    }
    streets.idx.push(prev.l, prev.r, left + 1, prev.l, left + 1, left)
    prev = { l: left, r: left + 1, center }
  }
}
