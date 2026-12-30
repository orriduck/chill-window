// Where blade grass may stand beside the surveyed tracks of a kit: 4 m cells within reach of a rail, clear of buildings,
// platforms, streets and water. The runtime (src/world/stations/yardGrass.ts) keeps the ballast of each track free.

export const GRASS_CELL_M = 4
const RAIL_REACH_M = 30
const BUILDING_CLEAR_M = 2
const STREET_CLEAR_M = 2.5
/** Open ground and mapped green. */
const LAND = 1
/** Ballast between yard tracks: weeds only. */
const GAP = 2

const points = (row, head, scale) => {
  const out = []
  for (let i = head; i + 1 < row.length; i += 2) out.push([row[i] * scale, row[i + 1] * scale])
  return out
}

const segDist = (a, l, [a0, l0], [a1, l1]) => {
  const da = a1 - a0, dl = l1 - l0
  const t = Math.max(0, Math.min(1, ((a - a0) * da + (l - l0) * dl) / (da * da + dl * dl || 1)))
  return Math.hypot(a - a0 - da * t, l - l0 - dl * t)
}

/** `{ cellM, rows: [[i, j0, code, count, code, count, ...], ...] }`, row = along, column = left; null without refreshed tracks.
 * `bare(a, l)` is true where the kit lays no ground and the terrain shows. */
export function yardGrassCells(kit, geomMod, bare = () => false, placer) {
  if (!kit.railM) return null
  const C = GRASS_CELL_M
  const cells = new Map()
  const mark = (pts, reachM, visit) => {
    for (let k = 0; k + 1 < pts.length; k++) {
      const [p, q] = [pts[k], pts[k + 1]]
      const i1 = Math.floor((Math.max(p[0], q[0]) + reachM) / C), j1 = Math.floor((Math.max(p[1], q[1]) + reachM) / C)
      for (let i = Math.floor((Math.min(p[0], q[0]) - reachM) / C); i <= i1; i++)
        for (let j = Math.floor((Math.min(p[1], q[1]) - reachM) / C); j <= j1; j++) {
          if (segDist((i + 0.5) * C, (j + 0.5) * C, p, q) <= reachM) visit(`${i},${j}`)
        }
    }
  }
  for (const row of geomMod.alignedKitRailPaths(kit, placer)) mark(row, RAIL_REACH_M, (key) => cells.set(key, 0))

  const drop = (key) => cells.delete(key)
  const fill = (ring) => {
    mark([...ring, ring[0]], BUILDING_CLEAR_M + C / 2, drop)
    let a0 = Infinity, a1 = -Infinity, l0 = Infinity, l1 = -Infinity
    for (const [a, l] of ring) { a0 = Math.min(a0, a); a1 = Math.max(a1, a); l0 = Math.min(l0, l); l1 = Math.max(l1, l) }
    for (let i = Math.floor(a0 / C); i <= a1 / C; i++)
      for (let j = Math.floor(l0 / C); j <= l1 / C; j++) if (cells.has(`${i},${j}`) && geomMod.ringContains(ring, (i + 0.5) * C, (j + 0.5) * C)) drop(`${i},${j}`)
  }
  for (const row of kit.a ?? []) fill(points(row, 5, 0.1))
  for (const row of [...(kit.b ?? []), ...(kit.e ?? [])]) fill(points(row, 1, 1))
  for (const row of kit.platforms ?? []) fill(points(row, 3, 0.1))
  for (const row of kit.canopies ?? []) fill(points(row, 1, 0.1))
  if (kit.station) fill(points(kit.station.pts, 0, 0.1))
  for (const row of kit.roads ?? []) {
    const road = geomMod.decodeKitRoad(row)
    mark(points(row, road.coordOffset, 0.1), road.halfWidthM + STREET_CLEAR_M, drop)
  }
  for (const row of kit.tram ?? []) mark(points(row, 0, 0.1), 3, drop)

  const water = geomMod.kitWater(kit), classOf = geomMod.groundClasses(kit), yardAt = geomMod.railYardAt(kit, placer)
  const G = geomMod.GROUND_CELL_M
  const rows = new Map()
  for (const key of cells.keys()) {
    const [i, j] = key.split(',').map(Number)
    const a = (i + 0.5) * C, l = (j + 0.5) * C
    if (water.contains(a, l)) continue
    const cls = classOf(a, l, Math.floor(a / G), Math.floor(l / G))
    const code = yardAt(a, l) ? GAP : cls === null || cls === geomMod.GRASS || bare(a, l) ? LAND : 0
    if (code) (rows.get(i) ?? rows.set(i, []).get(i)).push([j, code])
  }
  return {
    cellM: C,
    rows: [...rows].sort((p, q) => p[0] - q[0]).map(([i, list]) => {
      list.sort((p, q) => p[0] - q[0])
      const out = [i, list[0][0]]
      let next = list[0][0]
      for (const [j, code] of list) {
        if (j > next) out.push(0, j - next)
        if (j === next && out.length > 2 && out[out.length - 2] === code) out[out.length - 1]++
        else out.push(code, 1)
        next = j + 1
      }
      return out
    })
  }
}
