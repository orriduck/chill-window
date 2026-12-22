// South side of the oval only. The old district has no station-wide street graph.
import { readFileSync } from 'node:fs'
import { ShapeUtils, Vector2 } from 'three/webgpu'
import { compileRoadGraph, serializeRoadGraph } from '../station-refs/lib/roadGraph.mjs'
import { ROAD_CODES } from '../station-refs/lib/kit.mjs'

const source = new URL('../../docs/landscape/stations/studies/beijing-south-approach.json', import.meta.url)
const matches = (row, i, [a, l]) => row.at(i) === Math.round(a * 10) && row.at(i + 1) === Math.round(l * 10)

// The ordinary graph rounds edge ends and polygon corners independently. Keep
// the original setback and share the two exact ribbon corners until quantisation.
function surfaceGraph(graph) {
  const data = serializeRoadGraph(graph)
  if (data.edges.length !== graph.edges.length || data.junctions.length !== 4 || data.bridges.length || data.crossings.length)
    throw new Error('Review Beijing South surface junctions')
  for (const [i, e] of graph.edges.entries())
    data.edges[i].splice(3, Infinity, ...e.trimmedPts.flat().map(x => x * 10))
  for (const [i, junction] of graph.junctions.entries()) {
    const corners = junction.arms.flatMap(({ edgeIdx, end, halfWidthM }) => {
      const pts = graph.edges[edgeIdx].trimmedPts
      const [[a, l], [b, r]] = end ? pts.slice(-2).reverse() : pts
      const k = halfWidthM / Math.hypot(b - a, r - l)
      return [-k, k].map(d => [a - d * (r - l), l + d * (b - a)])
    })
    const boundary = junction.polygon.map(([x, y]) =>
      corners.find(([a, l]) => Math.hypot(x - a, y - l) < 0.01) ?? [x, y])
    if (!corners.every(([a, l]) => boundary.some(([x, y]) => Math.hypot(x - a, y - l) < 1e-6)))
      throw new Error('Detached arm at Beijing South junction ' + junction.key)
    data.junctions[i].splice(2, Infinity, ...boundary.flat().map(x => x * 10))
  }
  return data
}

export function splitBeijingRoads(kit) {
  const input = JSON.parse(readFileSync(source))
  if (kit.id !== 'beijing-south' || kit.travelBearingDeg !== input.travelBearingDeg) throw new Error('Review Beijing South frame')
  const replaced = new Set()
  for (const { id, cls, pts } of input.roads) {
    const rows = kit.roads.filter(row => row[0] === ROAD_CODES.indexOf(cls) && row[1] === 0 &&
      matches(row, 3, pts[0]) && matches(row, -2, pts.at(-1)))
    if (rows.length !== 1 || replaced.has(rows[0])) throw new Error('Review Beijing South road ' + id)
    replaced.add(rows[0])
  }
  // Preserve each shared node. In particular, 1634360815 was simplified out of 150538023.
  // Do not snap a spur to one of the two layer=1 ramps overhead.
  const graph = compileRoadGraph({ ways: input.roads }, { dpTolM: 0, minStubM: 0, snapTolM: 0 })
  const roadGraph = surfaceGraph(graph)
  return { input, roadGraph, remainder: { ...kit, roads: kit.roads.filter(row => !replaced.has(row)) } }
}

// Return one shared miter at each corner, including the recessed bay on 520617064.
function courses(corners, base, floor, geom, acc) {
  const sign = Math.sign(ShapeUtils.area(corners))
  const normals = corners.map((p, i) => {
    const edge = corners[(i + 1) % corners.length].clone().sub(p).normalize()
    return new Vector2(edge.y, -edge.x).multiplyScalar(sign)
  })
  const profiles = corners.map((p, i) => {
    const u = normals.at(i - 1), v = normals[i]
    const miter = u.clone().add(v).divideScalar(1 + u.dot(v))
    const at = (d, h) => [p.x + miter.x * d, base + h, p.y + miter.y * d]
    return [
      [at(0.18, -0.4), at(0.18, 0.58), at(0, 0.58)],
      [at(0, floor - 0.31), at(0.22, floor - 0.31), at(0.22, floor - 0.16),
        at(0.38, floor - 0.16), at(0.38, floor + 0.12), at(0, floor + 0.12)]
    ]
  })
  for (const [i, profile] of profiles.entries()) {
    const next = profiles[(i + 1) % profiles.length]
    const p = corners[i], q = corners[(i + 1) % corners.length]
    for (const [j, line] of profile.entries()) {
      const inside = [(p.x + q.x) / 2, base + (j ? floor - 0.05 : 0.2), (p.y + q.y) / 2]
      for (let k = 1; k < line.length; k++) {
        const tint = !j ? [0.35, 0.36, 0.37] : k <= 3 ? [0.4, 0.36, 0.31] : [0.84, 0.79, 0.69]
        const a = line[k - 1], b = line[k], c = next[j][k], d = next[j][k - 1]
        geom.tri(acc, [a, b, c], tint, geom.SURF_PLAIN, inside)
        geom.tri(acc, [a, c, d], tint, geom.SURF_PLAIN, inside)
      }
    }
  }
}

export function addBeijingFronts(input, placements, placer, geom, ringA, streets) {
  const world = ([a, l]) => [placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l]
  for (const { id, levels, pts } of input.fronts) {
    // OSM rings can be reversed or start at a different corner in the compiled kit.
    const placed = placements.find(p => p.ring === 'A' && p.index >= 0 && p.local.length === pts.length &&
      pts.every(([a, l]) => p.local.some(([x, y]) => Math.hypot(a - x, l - y) < 0.01)))
    if (!placed) throw new Error('Review Beijing South frontage ' + id)
    const corners = placed.local.map(p => new Vector2(...world(p)))
    const base = Math.min(...corners.map(p => placer.ground(p.x, p.y).mid))
    // No inferred doors, signs or commercial use.
    courses(corners, base, placed.heightM / levels, geom, ringA)
  }
  // Only closed parking outlines, never the space between a path axis and a wall.
  for (const { pts } of input.lots) {
    const vertices = pts.map(p => {
      const [x, z] = world(p)
      return [x, placer.ground(x, z).high + 0.09, z]
    })
    const outline = vertices.map(([x, , z]) => new Vector2(x, z))
    const sign = Math.sign(ShapeUtils.area(outline))
    // Close the edge below the existing pad. On a concave lot the inside
    // point must be local to this edge, not the centre of the entire polygon.
    for (const [i, a] of vertices.entries()) {
      const b = vertices[(i + 1) % vertices.length]
      const lowA = [a[0], a[1] - 0.25, a[2]], lowB = [b[0], b[1] - 0.25, b[2]]
      const inside = [a[0] - sign * (b[2] - a[2]), a[1], a[2] + sign * (b[0] - a[0])]
      const tint = [0.35, 0.34, 0.32]
      geom.tri(streets, [a, b, lowA], tint, geom.SURF_PLAIN, inside)
      geom.tri(streets, [lowA, b, lowB], tint, geom.SURF_PLAIN, inside)
    }
    for (const face of ShapeUtils.triangulateShape(outline, [])) {
      const [x, y, z] = vertices[face[0]]
      geom.tri(streets, face.map(i => vertices[i]), [0.49, 0.48, 0.46], geom.SURF_PLAIN, [x, y - 1, z])
    }
  }
}
