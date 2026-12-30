import { finishSteps, type Steps } from '../../core/slicedWork'

/** Connected road surfaces are solved after terrain avoidance, before any mesh
 * is emitted. The same solution carries both physical edges and every joint.
 */
export interface StreetSurfaceRow {
  x: number; z: number; lx: number; lz: number; halfL: number; halfR: number
  left: number; right: number; crown: number; along: number; deck: number | null
  elevated: boolean; groundY: number
  joint?: string
}
export type RoadSurfaceTriangle = readonly (readonly [number, number, number])[]
export interface StreetSurfaceConnection { a: StreetSurfaceRow; b: StreetSurfaceRow; distance: number; grade: number }
interface Street {
  samples: readonly (StreetSurfaceRow | null)[]
  lift: number
  bridge: boolean
  grade: number
}
type P2 = readonly [number, number]
const ROWS_PER_STEP = 8

/** Convex overlap of a road strip and one actual lower asphalt triangle. */
function overlap(strip: P2[], tri: RoadSurfaceTriangle): P2[] {
  let poly = strip
  const cross = (a: P2, b: P2, p: P2) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
  const pts = tri.map((p): P2 => [p[0], p[2]]), sign = Math.sign(cross(pts[0], pts[1], pts[2]))
  for (let e = 0; e < 3 && poly.length; e++) {
    const a = pts[e], b = pts[(e + 1) % 3], out: P2[] = []
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], dp = sign * cross(a, b, p), dq = sign * cross(a, b, q)
      if (dp >= -1e-8) out.push(p)
      if ((dp >= 0) !== (dq >= 0)) {
        const t = dp / (dp - dq)
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
      }
    }
    poly = out
  }
  return poly
}

function triangleY(t: RoadSurfaceTriangle, p: P2): number {
  const [a, b, c] = t, d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
  const u = ((b[2] - c[2]) * (p[0] - c[0]) + (c[0] - b[0]) * (p[1] - c[2])) / d
  const v = ((c[2] - a[2]) * (p[0] - c[0]) + (a[0] - c[0]) * (p[1] - c[2])) / d
  return a[1] * u + b[1] * v + c[1] * (1 - u - v)
}

/** Least raised grade envelope over a connected graph. No road is removed or
 * lowered into the terrain. Lower-road constraints use full overlap polygons.
 */
export const solveConnectedStreetSurfaces = (...args: Parameters<typeof solveConnectedStreetSteps>): void => finishSteps(solveConnectedStreetSteps(...args))

export function* solveConnectedStreetSteps(
  streets: readonly Street[],
  ground: (x: number, z: number) => number,
  lower: readonly RoadSurfaceTriangle[],
  headroomM = 4,
  deckDepthM = 0.85,
  connections: readonly StreetSurfaceConnection[] = []
): Steps {
  const nodes: StreetSurfaceRow[] = [], heights: number[] = [], links: { to: number; cost: number }[][] = []
  const ids = new Map<StreetSurfaceRow, number>(), places = new Map<string, number[]>()
  for (const street of streets) {
    let prev: StreetSurfaceRow | null = null
    for (const r of street.samples) {
      if (!r) { prev = null; continue }
      const id = nodes.length
      if (id % ROWS_PER_STEP === 0) yield
      ids.set(r, id); nodes.push(r); links.push([])
      // The crown is part of the surface, not an extra lift applied after its
      // neighbours have already been fixed. Sample the whole lane footprint.
      let y = r.deck ?? -Infinity
      for (let k = 0; k <= Math.ceil(r.halfL + r.halfR); k++) {
        const off = -r.halfR + (r.halfL + r.halfR) * k / Math.max(1, Math.ceil(r.halfL + r.halfR))
        const g = ground(r.x + r.lx * off, r.z + r.lz * off)
        if (Number.isFinite(g) && (!r.elevated || r.deck === null)) y = Math.max(y, g)
      }
      if (!Number.isFinite(y)) y = Math.max(r.left, r.right) + r.crown
      heights.push(y)
      const key = r.joint ?? `${Math.round(r.x * 20)},${Math.round(r.z * 20)}`
      const at = places.get(key) ?? []; at.push(id); places.set(key, at)
      if (prev) {
        const p = ids.get(prev)!, cost = street.grade * (r.along - prev.along)
        links[p].push({ to: id, cost }); links[id].push({ to: p, cost })
        // Terrain ridges between samples are constraints on the complete span,
        // so their lift is propagated through the same grade solve.
        for (const t of [0.25, 0.5, 0.75]) for (const u of [0, 0.25, 0.5, 0.75, 1]) {
          if (prev.elevated && r.elevated) continue
          const mix = (a: number, b: number) => a + (b - a) * t
          const off = -mix(prev.halfR, r.halfR) + (mix(prev.halfL, r.halfL) + mix(prev.halfR, r.halfR)) * u
          const g = ground(mix(prev.x, r.x) + mix(prev.lx, r.lx) * off, mix(prev.z, r.z) + mix(prev.lz, r.lz) * off)
          if (Number.isFinite(g)) heights[p] = Math.max(heights[p], g), heights[id] = Math.max(heights[id], g)
        }
        if (street.bridge) {
          const strip: P2[] = [[prev.x + prev.lx * prev.halfL, prev.z + prev.lz * prev.halfL], [prev.x - prev.lx * prev.halfR, prev.z - prev.lz * prev.halfR], [r.x - r.lx * r.halfR, r.z - r.lz * r.halfR], [r.x + r.lx * r.halfL, r.z + r.lz * r.halfL]]
          const minX = Math.min(...strip.map(p => p[0])), maxX = Math.max(...strip.map(p => p[0])), minZ = Math.min(...strip.map(p => p[1])), maxZ = Math.max(...strip.map(p => p[1]))
          for (const tri of lower) {
            const [ta, tb, tc] = tri
            if (Math.abs((tb[0] - ta[0]) * (tc[2] - ta[2]) - (tb[2] - ta[2]) * (tc[0] - ta[0])) < 1e-8) continue
            if (Math.max(...tri.map(p => p[0])) < minX || Math.min(...tri.map(p => p[0])) > maxX || Math.max(...tri.map(p => p[2])) < minZ || Math.min(...tri.map(p => p[2])) > maxZ) continue
            const poly = overlap(strip, tri)
            if (!poly.length) continue
            prev.elevated = r.elevated = true
            const floor = Math.max(...poly.map(p => triangleY(tri, p))) + headroomM + deckDepthM - street.lift + 0.01
            heights[p] = Math.max(heights[p], floor); heights[id] = Math.max(heights[id], floor)
          }
        }
      }
      prev = r
    }
  }
  // Only coincident surfaces share a junction. Separately stacked bridge
  // frames keep their levels even when an extract clips both at one point.
  for (const at of places.values()) for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
    const a = at[i], b = at[j]
    if (!nodes[a].joint && nodes[a].deck !== null && nodes[b].deck !== null && Math.abs(nodes[a].deck! - nodes[b].deck!) > 2) continue
    links[a].push({ to: b, cost: 0 }); links[b].push({ to: a, cost: 0 })
  }
  for(const connection of connections) {
    const a=ids.get(connection.a),b=ids.get(connection.b)
    if(a===undefined||b===undefined) continue
    const cost=Math.max(0,connection.distance)*connection.grade
    links[a].push({to:b,cost});links[b].push({to:a,cost})
  }
  // A max-priority propagation is the exact upper envelope H(v) >= H(u)-g*d.
  const heap: { id: number; y: number }[] = []
  const push = (id: number, y: number) => {
    let i = heap.length; heap.push({ id, y })
    while (i > 0) { const p = (i - 1) >> 1; if (heap[p].y >= y) break; heap[i] = heap[p]; i = p }
    heap[i] = { id, y }
  }
  const pop = () => {
    const top = heap[0], last = heap.pop()!
    if (heap.length) {
      let i = 0
      while (i * 2 + 1 < heap.length) {
        let child = i * 2 + 1
        if (child + 1 < heap.length && heap[child + 1].y > heap[child].y) child++
        if (heap[child].y <= last.y) break
        heap[i] = heap[child]; i = child
      }
      heap[i] = last
    }
    return top
  }
  heights.forEach((y, id) => push(id, y))
  while (heap.length) {
    const p = pop()
    if (p.y < heights[p.id] - 1e-8) continue
    for (const link of links[p.id]) {
      const y = p.y - link.cost
      if (y > heights[link.to] + 1e-8) { heights[link.to] = y; push(link.to, y) }
    }
  }
  nodes.forEach((r, i) => { r.left = r.right = heights[i]; r.crown = 0; if (r.deck !== null) r.deck = heights[i] })
  for (const street of streets) if (street.bridge) for (const r of street.samples) {
    if (r && r.deck !== null && r.left - r.groundY > 1.8) r.elevated = true
  }
}
