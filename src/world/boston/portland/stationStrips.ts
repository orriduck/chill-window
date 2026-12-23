import type { Mesh } from 'three/webgpu'
import { portlandStationSites, type StationStrip } from './route'
import { stationRail } from './StationScenes'
import { buildStation, type StationPlan } from './stationPlan'

const STEP_M = 2
/** Side, reach across the line and shortest free length of the ditch and the fence. */
const BANDS = [['ditch', '-1', -11.5, -1.7, 24], ['ditch', '1', 5.9, 18, 24], ['fence', '-1', -5, -4.3, 8], ['fence', '1', 8.5, 9.2, 8]] as const
/** A lower part stands on the ground. */
const LOW_M = 2.5

/** Measures the finished stations, so that no part can hang over a ditch or stand in a fence. */
export function measureStrips(read: (pack: string) => StationPlan, fence: (pack: string) => number[]): Record<string, StationStrip> {
  const out: Record<string, StationStrip> = {}
  for (const site of portlandStationSites) {
    const pack = site.pack!
    if (pack === 'r2-worcester-union') continue
    const { rows, first } = stationRail(site), station = buildStation(pack, read(pack), rows, first)
    const taken = BANDS.map(() => new Set<number>())
    for (const { geometry } of station.children as Mesh[]) {
      const p = geometry.getAttribute('position')
      for (let i = 0; i < p.count; i += 3) {
        if (Math.min(p.getY(i), p.getY(i + 1), p.getY(i + 2)) > LOW_M) continue
        const [a, b, c] = [0, 1, 2].map(k => [p.getX(i + k), p.getZ(i + k)])
        const n = Math.max(1, Math.ceil(Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(b[0] - c[0], b[1] - c[1]), Math.hypot(c[0] - a[0], c[1] - a[1])) / STEP_M))
        for (let u = 0; u <= n; u++) for (let v = 0; u + v <= n; v++) {
          const x = (a[0] * u + b[0] * v + c[0] * (n - u - v)) / n, z = (a[1] * u + b[1] * v + c[1] * (n - u - v)) / n
          let best = 24 * 24, k = -1
          for (let r = 0; r < rows.length; r += STEP_M) {
            const d = (rows[r][0] - x) ** 2 + (rows[r][1] - z) ** 2
            if (d < best) { best = d; k = r }
          }
          if (k < 0) continue
          const lateral = -((x - rows[k][0]) * rows[k][2] + (z - rows[k][1]) * rows[k][3])
          BANDS.forEach(([, , from, to], band) => { if (lateral > from && lateral < to) taken[band].add(first + k) })
        }
      }
      geometry.dispose()
    }
    const strip: StationStrip = { ditch: {}, fence: {} }
    BANDS.forEach(([kind, side, , , free], band) => {
      if (kind === 'fence' && !fence(pack).includes(Number(side))) return
      const rows: number[][] = strip[kind][side] = []
      for (const at of [...taken[band]].sort((a, b) => a - b)) {
        const last = rows.at(-1)
        if (last && at - last[1] <= free) last[1] = at
        else rows.push([at, at])
      }
    })
    out[pack] = strip
  }
  return out
}
