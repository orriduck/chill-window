import { InstancedMesh, type BufferAttribute, type Group, type Mesh } from 'three/webgpu'
import { portlandStationSites, type StationStrip } from './route'
import { stationRail } from './StationScenes'
import { buildStation, type StationPlan } from './stationPlan'

const STEP_M = 2
/** A part farther from the line than this does not count. */
const REACH_M = 24
/** Side, reach across the line and shortest free length of the ditch and the fence. */
const BANDS = [['ditch', '-1', -11.5, -1.7, 24], ['ditch', '1', 5.9, 18, 24], ['fence', '-1', -5, -4.3, 8], ['fence', '1', 8.5, 9.2, 8]] as const
/** A lower part stands on the ground. */
const LOW_M = 2.5

type Rows = ReturnType<typeof stationRail>['rows']

/** Corners of all triangles of a station, mesh by mesh. The ties lie inside the ballast of their track. */
export const stationTriangles = (station: Group): BufferAttribute[] => (station.children as Mesh[]).filter(mesh => !(mesh instanceof InstancedMesh))
  .map(({ geometry }) => (geometry.index ? geometry.toNonIndexed() : geometry).getAttribute('position') as BufferAttribute)

/** Measures a finished station, so that no part can hang over a ditch or stand in a fence. */
export function measureStation(station: Group, rows: Rows, first: number, fence: readonly number[]): StationStrip {
  const taken = BANDS.map(() => new Set<number>())
  const near: number[] = []
  for (const p of stationTriangles(station)) {
    for (let i = 0; i < p.count; i += 3) {
      if (Math.min(p.getY(i), p.getY(i + 1), p.getY(i + 2)) > LOW_M) continue
      const ax = p.getX(i), az = p.getZ(i), bx = p.getX(i + 1), bz = p.getZ(i + 1), cx = p.getX(i + 2), cz = p.getZ(i + 2)
      const mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3
      // Only these rows can be the nearest one of a sample on this triangle.
      const reach = (REACH_M + Math.sqrt(Math.max((ax - mx) ** 2 + (az - mz) ** 2, (bx - mx) ** 2 + (bz - mz) ** 2, (cx - mx) ** 2 + (cz - mz) ** 2))) ** 2
      near.length = 0
      for (let r = 0; r < rows.length; r += STEP_M) if ((rows[r][0] - mx) ** 2 + (rows[r][1] - mz) ** 2 <= reach) near.push(r)
      if (!near.length) continue
      const n = Math.max(1, Math.ceil(Math.max(Math.hypot(ax - bx, az - bz), Math.hypot(bx - cx, bz - cz), Math.hypot(cx - ax, cz - az)) / STEP_M))
      for (let u = 0; u <= n; u++) for (let v = 0; u + v <= n; v++) {
        const x = (ax * u + bx * v + cx * (n - u - v)) / n, z = (az * u + bz * v + cz * (n - u - v)) / n
        let best = REACH_M ** 2, k = -1
        for (const r of near) {
          const d = (rows[r][0] - x) ** 2 + (rows[r][1] - z) ** 2
          if (d < best) { best = d; k = r }
        }
        if (k < 0) continue
        const lateral = -((x - rows[k][0]) * rows[k][2] + (z - rows[k][1]) * rows[k][3])
        for (let band = 0; band < BANDS.length; band++) if (lateral > BANDS[band][2] && lateral < BANDS[band][3]) taken[band].add(first + k)
      }
    }
  }
  const strip: StationStrip = { ditch: {}, fence: {} }
  BANDS.forEach(([kind, side, , , free], band) => {
    if (kind === 'fence' && !fence.includes(Number(side))) return
    const rows: number[][] = strip[kind][side] = []
    for (const at of [...taken[band]].sort((a, b) => a - b)) {
      const last = rows.at(-1)
      if (last && at - last[1] <= free) last[1] = at
      else rows.push([at, at])
    }
  })
  return strip
}

export function measureStrips(read: (pack: string) => StationPlan, fence: (pack: string) => number[]): Record<string, StationStrip> {
  const out: Record<string, StationStrip> = {}
  for (const site of portlandStationSites) {
    const pack = site.pack!
    if (pack === 'r2-worcester-union') continue
    const { rows, first } = stationRail(site), station = buildStation(pack, read(pack), rows, first)
    out[pack] = measureStation(station, rows, first, fence(pack))
    for (const { geometry } of station.children as Mesh[]) geometry.dispose()
  }
  return out
}
