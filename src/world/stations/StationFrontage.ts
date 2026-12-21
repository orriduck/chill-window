import type { Acc, KitExclusion, KitPlacer, StationKitData } from './StationKitGeometry'

type Point = [number, number, number] // x, z, elevation
type Polygon = Point[]
type Span = [number, number]
type Panel = { corners: Polygon; colour: number; way: number }
const clearance = 0.09 // covers independent road and wall quantisation

function split(poly: Polygon, distance: (v: Point) => number): [Polygon, Polygon] {
  const inside: Polygon = [],
    outside: Polygon = []
  let a = poly[poly.length - 1],
    da = distance(a)
  for (const b of poly) {
    const db = distance(b)
    if (da < 0 !== db < 0) {
      const t = da / (da - db)
      const cut = a.map((v, k) => v + t * (b[k] - v)) as Point
      inside.push(cut)
      outside.push(cut)
    }
    ;(db >= 0 ? inside : outside).push(b)
    a = b
    da = db
  }
  return [inside, outside]
}

const cross = (a: Point, b: Point, p: Point) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])

// Clip in plan and interpolate elevation along the underlying triangle, including its diagonal.
function inlay(poly: Polygon, panel: Panel) {
  let inner = poly
  const rest: Polygon[] = []
  const q = panel.corners,
    sign = Math.sign(cross(q[0], q[1], q[2]))
  for (let i = 0; i < 4; i++) {
    const [keep, off] = split(inner, (p) => sign * cross(q[i], q[(i + 1) % 4], p))
    if (keep.length < 3) return null
    if (off.length >= 3) rest.push(off)
    inner = keep
  }
  return { inner, rest }
}

function intervals(spans: Span[]) {
  const result: Span[] = []
  for (const [a, b] of spans.sort((u, v) => u[0] - v[0])) {
    const last = result.at(-1)
    if (last && last[1] >= a - 1e-6) last[1] = Math.max(last[1], b)
    else result.push([a, b])
  }
  return result
}

export function inlayFrontages(
  kit: StationKitData,
  placer: KitPlacer,
  ex: KitExclusion,
  acc: Acc,
  blocked: (p: Polygon, reserve: KitExclusion) => boolean,
) {
  const panels: Panel[] = []
  const world = (a: number, l: number): Point => [a * placer.fx + l * placer.lx, a * placer.fz + l * placer.lz, 0]
  const outline = (row: number[], start: number) => {
    const pts: Polygon = []
    for (let k = start; k < row.length; k += 2) pts.push(world(row[k] / 10, row[k + 1] / 10))
    return pts
  }
  const buildings = kit.a.map((row) => outline(row, 5))
  const obstacles = buildings.filter((wall) => !blocked(wall, ex))
  for (const poly of kit.water ?? []) obstacles.push(outline(poly[0], 0))
  for (const platform of kit.platforms ?? []) obstacles.push(outline(platform.slice(3).map(Number), 0))
  if (kit.station) obstacles.push(outline(kit.station.pts, 0))
  const rails: { line: Polygon; radius: number }[] = []
  for (const [lines, radius] of [
    [kit.rails, 2.6],
    [kit.tram, 1.4],
  ] as const) {
    for (const row of lines ?? []) {
      const pts = outline(row, 0)
      for (let i = 1; i < pts.length; i++) rails.push({ line: [pts[i - 1], pts[i]], radius })
    }
  }
  const reserve = { ...ex, boxes: [...ex.boxes, ...ex.ballast] }
  const triangle = (i: number) =>
    acc.idx.slice(i, i + 3).map((v) => [acc.pos[3 * v], acc.pos[3 * v + 2], acc.pos[3 * v + 1]] as Point)
  const code = (i: number) => Math.round(acc.tint[acc.idx[i] * 4 + 3] * 255)
  const streets: Polygon[] = []
  for (let i = 0; i < acc.idx.length; i += 3) if (code(i) >= 15) streets.push(triangle(i))

  for (const [row, edge, a, l, axis] of kit.frontageSections ?? []) {
    const wall = buildings[row],
      way = kit.apartmentFronts?.[row]?.[1]
    if (!wall || !way || !wall[edge] || !obstacles.includes(wall)) continue
    const p = wall[edge],
      q = wall[(edge + 1) % wall.length]
    const len = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (len < 2 || axis > 15 || axis <= 0) continue
    const tx = (q[0] - p[0]) / len,
      tz = (q[1] - p[1]) / len
    const sign = Math.sign(wall.reduce((s, v, i) => s + cross(p, v, wall[(i + 1) % wall.length]), 0))
    const nx = sign * tz,
      nz = -sign * tx
    const u = ([x, z]: Point) => (x - p[0]) * tx + (z - p[1]) * tz
    const v = ([x, z]: Point) => (x - p[0]) * nx + (z - p[1]) * nz
    const at = (s: number, d: number): Point => [p[0] + tx * s + nx * d, p[1] + tz * s + nz * d, 0]
    const door = world(a, l),
      entry = u(door),
      axisV = v(door) + axis
    // Extrema over the entire slab, including diagonal edges between samples.
    const range = (poly: Polygon, left: number, right: number): Span[] => {
      if (!poly.length || poly.every((t) => u(t) < left) || poly.every((t) => u(t) > right)) return []
      const slice = split(split(poly, (t) => u(t) - left)[0], (t) => right - u(t))[0].map(v)
      return slice.length ? [[Math.min(...slice), Math.max(...slice)]] : []
    }
    const roads = (left: number, right: number) => intervals(streets.flatMap((t) => range(t, left, right)))
    const hit = roads(entry - 0.02, entry + 0.02).find(([lo, hi]) => lo <= axisV && hi >= axisV)
    if (!hit || hit[0] <= Math.max(0, v(door)) + clearance || entry < 0 || entry > len) continue
    const borders = [0.2, entry - 0.85, entry - 0.3, entry + 0.3, entry + 0.85, len - 0.2].map((s) =>
      Math.max(0.2, Math.min(len - 0.2, s)),
    )
    // Near a junction, a single corner of a lane can intrude into the setback.
    for (let d = 4; d < len - 0.5; d += 4) if (borders.every((s) => Math.abs(s - d) > 0.6)) borders.push(d)
    borders.sort((a, b) => a - b)
    for (let k = 1; k < borders.length; k++) {
      const left = borders[k - 1],
        right = borders[k]
      if (right - left < 0.4) continue
      const lo = left - clearance,
        hi = right + clearance
      const lanes = roads(lo, hi).filter(([, b]) => b > 0)
      const lane = lanes.find(([a, b]) => a <= axisV && b >= axisV)
      if (!lane || lane !== lanes[0] || lane[0] < 0.45) continue
      const occupied = obstacles.flatMap((t) => range(t, lo, hi))
      for (const { line, radius } of rails) {
        for (const [a, b] of range(line, lo - radius, hi + radius)) occupied.push([a - radius, b + radius])
      }
      const add = (start: number, end: number, colour: number) => {
        if (
          end - start < 0.1 ||
          lanes.some(([a, b]) => a < end && b > start) ||
          occupied.some(([a, b]) => a < end + clearance && b > start - clearance)
        )
          return
        const corners = [at(left, start), at(right, start), at(right, end), at(left, end)]
        if (!blocked(corners, reserve)) panels.push({ corners, colour, way })
      }
      const end = lane[0] - clearance
      const grass = [0x52683c, 0x617543, 0x576f42][way % 3]
      const path = Math.min(1.65, end - 0.24)
      add(0.12, 0.12 + path, 0x505459)
      add(0.12 + path, 0.24 + path, 0xb7b1a1)
      if (end > 2.3) add(0.24 + path, end, right > entry - 0.85 && left < entry + 0.85 ? 0x505459 : grass)
      // The opposite verge is a design choice. Only reach across a closely paired carriageway.
      const next = lanes[lanes.indexOf(lane) + 1]
      const outer = next && next[0] - lane[1] < 8 && next[1] - lane[1] < 15 ? next : lane
      const start = outer[1] + 0.35
      const stop = Math.min(start + 19, ...[...occupied, ...lanes].filter(([, b]) => b > start).map(([a]) => a - 0.16))
      if (stop - start > 0.55) {
        add(start, start + 0.24, 0x4d5053)
        const verge = Math.min(stop, start + 2.6)
        add(start + 0.24, verge, grass)
        for (let d = verge; d < stop; d += 3) add(d, Math.min(d + 3, stop), d === verge ? 0x635a4e : grass)
      }
    }
  }
  if (!panels.length) return panels
  // Keep the supporting surface intact. Splitting it into independent triangles
  // leaves cracks at T-junctions after mesh quantisation. Cap only occupied patches.
  const rim = new Map<string, { a: Point; b: Point; tint: number[] }>()
  const key = (p: Point) => p.map((v) => Math.round(v * 1e6)).join(',')
  const vertex = ([x, z, y]: Point, lift: number, tint: number[], nx = 0, ny = 1, nz = 0) => {
    acc.pos.push(x, y + lift, z)
    acc.nrm.push(nx, ny, nz)
    acc.tint.push(...tint)
    acc.span.push(y + lift, y + lift)
  }
  const lift = 0.045
  const emit = (poly: Polygon, tint: number[]) => {
    const base = acc.pos.length / 3
    if (!poly.some((p, i) => i > 1 && Math.abs(cross(poly[0], poly[i - 1], p)) > 1e-6)) return
    for (const [i, a] of poly.entries()) {
      const b = poly[(i + 1) % poly.length]
      vertex(a, lift, tint)
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) continue
      if (!rim.delete(key(b) + '/' + key(a))) rim.set(key(a) + '/' + key(b), { a, b, tint })
    }
    for (let j = 2; j < poly.length; j++)
      if (Math.abs(cross(poly[0], poly[j - 1], poly[j])) > 1e-6) acc.idx.push(base, base + j - 1, base + j)
  }
  const count = acc.idx.length
  for (let i = 0; i < count; i += 3) {
    if (code(i) !== 3 || acc.nrm[acc.idx[i] * 3 + 1] < 0.99) continue
    const tri = triangle(i)
    let pieces = [tri]
    for (const panel of panels) {
      if (
        [0, 1].some(
          (k) =>
            tri.every((p) => panel.corners.every((q) => p[k] < q[k])) ||
            tri.every((p) => panel.corners.every((q) => p[k] > q[k])),
        )
      )
        continue
      pieces = pieces.flatMap((piece) => {
        const cut = inlay(piece, panel)
        if (!cut) return [piece]
        const c = panel.colour
        emit(cut.inner, [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, 3 / 255])
        return cut.rest
      })
    }
  }
  // Close exposed edges through the grade. Adjacent faces sharing an edge need no return.
  for (const { a, b, tint } of rim.values()) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      len = Math.hypot(dx, dz)
    const base = acc.pos.length / 3
    for (const p of [a, b]) for (const h of [lift, -0.025]) vertex(p, h, tint, -dz / len, 0, dx / len)
    acc.idx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3)
  }
  return panels
}
