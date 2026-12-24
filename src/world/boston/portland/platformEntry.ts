import type { PartMesher, Point } from './stationParts'

/** A stair down to the street and a ramp along the outer face of a high platform.
 * Distances are in the station frame. The crossing follows the mapped footpath. */
export interface PlatformEntry {
  opening: [number, number]
  rampEnd: number
  walk: number
  crossing: [number, number, number, number]
}

export function buildPlatformEntry(m: PartMesher, fromRail: (a: number, l: number) => Point,
  entry: PlatformEntry, edge: number, top: number, ground: number): number[][] {
  const { opening: [start, turn], rampEnd: end, walk, crossing } = entry
  const low = ground + .1, concrete = '#b6b0a5', rail = '#828b8d'
  const at = (a: number, l: number, y: number) => {
    const [x, z] = fromRail(a, l)
    return [x, y, z] as const
  }
  const slab = (a: number, b: number, inner: number, outer: number, h: number, finish = h) => {
    const rim = [at(a, inner, h), at(b, inner, finish), at(b, outer, finish), at(a, outer, h)]
    m.quad('paint', rim[0], rim[1], rim[2], rim[3], concrete)
    for (let i = 0; i < 4; i++) {
      const p = rim[i], q = rim[(i + 1) % 4]
      m.quad('paint', p, [p[0], ground - .3, p[2]], [q[0], ground - .3, q[2]], q, '#9a948c')
    }
  }
  // Keep the level landing at the turn. The low end opens onto the sidewalk.
  const landing = edge + .8, outside = landing + 2.1
  const a = start - .8, b = end + 1.6, inner = edge - .05, outer = walk + .12
  slab(a, b, inner, outer, low)
  slab(start, turn, edge, landing, top)
  const stairEnd = turn - 1.7
  slab(stairEnd, turn, landing, outside, top)
  const count = Math.ceil((top - low) / .165)
  for (let i = 0; i < count; i++) {
    const step = (outside - landing) / count
    slab(start, stairEnd, landing + step * i, landing + step * (i + 1), top - (top - low) * (i + 1) / (count + 1))
  }
  const heightAt = (s: number) => top - (top - low - .008) * (s - turn) / (end - turn)
  for (let s = turn; s < end; s += 2) {
    const next = Math.min(end, s + 2)
    slab(s, next, edge, outside, heightAt(s), heightAt(next))
  }
  function handrail(a: number, b: number, l: number, r: number, height: number, to: number) {
    const pieces = Math.ceil(Math.hypot(b - a, r - l) / 1.7)
    const point = (i: number, up: number) => at(a + (b - a) * i / pieces, l + (r - l) * i / pieces, height + (to - height) * i / pieces + up)
    for (let i = 0; i <= pieces; i++) {
      m.bar('paint', point(i, -.16), point(i, 1), .065, rail)
      if (i) for (const h of [.55, 1]) m.bar('paint', point(i - 1, h), point(i, h), .055, rail)
    }
  }
  handrail(turn, end, outside, outside, top, heightAt(end))
  handrail(stairEnd, turn, outside, outside, top, top)
  for (const a of [start, stairEnd]) handrail(a, a, landing, outside, top, low)
  // The marked crossing runs from the shelter to the car park over the access lane.
  const [x, z, cx, cz] = crossing, d = Math.hypot(cx - x, cz - z)
  const dx = (cx - x) / d, dz = (cz - z) / d
  for (let i = -3; i <= 3; i++) {
    m.box('paint', cx + dx * i * .76, ground, cz + dz * i * .76, [dz, -dx], 2.2, .108, .35, '#efede2')
  }
  // The blade mask interpolates across its grid. Give the narrow crossing
  // a shoulder so the adjacent lawn does not grow through its surface.
  const corner = (t: number, offset: number) => [x + dx * t + dz * offset, z + dz * t - dx * offset]
  return [
    [...fromRail(a, inner), ...fromRail(b, inner), ...fromRail(b, outer + .65), ...fromRail(a, outer + .65)],
    [...corner(-1, -2.1), ...corner(d, -2.1), ...corner(d, 2.1), ...corner(-1, 2.1)],
  ]
}
