import { TRACK_FOOT_HALF_M } from './trackGeometry'

const CELL_M = 16
/** Grass starts this far from a track centre, past the foot of the ballast, and stands at full height at the second one. */
const CLEAR_M = TRACK_FOOT_HALF_M + 0.6
const FULL_M = CLEAR_M + 1.4

type Path = readonly (readonly [x: number, z: number])[]
const key = (i: number, j: number) => (i + 4_194_304) * 8_388_608 + (j + 4_194_304)

/** Track centre lines in cells that also hold the ground beside them. */
export class TrackLines {
  private readonly cells = new Map<number, number[]>()

  constructor(paths: Iterable<Path>, reachM: number) {
    for (const path of paths) for (let k = 0; k + 1 < path.length; k++) {
      const [[x0, z0], [x1, z1]] = [path[k], path[k + 1]], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / CELL_M))
      for (let s = 0; s < n; s++) {
        const a = [x0 + ((x1 - x0) * s) / n, z0 + ((z1 - z0) * s) / n, x0 + ((x1 - x0) * (s + 1)) / n, z0 + ((z1 - z0) * (s + 1)) / n]
        const i1 = Math.floor((Math.max(a[0], a[2]) + reachM) / CELL_M), j1 = Math.floor((Math.max(a[1], a[3]) + reachM) / CELL_M)
        for (let i = Math.floor((Math.min(a[0], a[2]) - reachM) / CELL_M); i <= i1; i++) for (let j = Math.floor((Math.min(a[1], a[3]) - reachM) / CELL_M); j <= j1; j++) {
          const list = this.cells.get(key(i, j))
          if (list) list.push(...a)
          else this.cells.set(key(i, j), [...a])
        }
      }
    }
  }

  /** Distance to the nearest centre line, exact up to `reachM`; Infinity where no line is near. */
  distance(x: number, z: number): number {
    const list = this.cells.get(key(Math.floor(x / CELL_M), Math.floor(z / CELL_M)))
    if (!list) return Infinity
    let best = Infinity
    for (let k = 0; k < list.length; k += 4) {
      const dx = list[k + 2] - list[k], dz = list[k + 3] - list[k + 1]
      const t = Math.max(0, Math.min(1, ((x - list[k]) * dx + (z - list[k + 1]) * dz) / (dx * dx + dz * dz || 1)))
      best = Math.min(best, (x - list[k] - dx * t) ** 2 + (z - list[k + 1] - dz * t) ** 2)
    }
    return Math.sqrt(best)
  }
}

const sets = new Map<string, { x: number; z: number; lines: TrackLines }>()
let version = 0

/** Keeps grass and ground cover off these tracks. `paths` are metres from the world point `origin`; null takes them away. */
export function setTrackClearance(id: string, origin: { x: number; z: number } | null, paths: Iterable<Path> = []): void {
  if (origin) sets.set(id, { x: origin.x, z: origin.z, lines: new TrackLines(paths, FULL_M) })
  else if (!sets.delete(id)) return
  version++
}

export const trackClearanceVersion = (): number => version

/** Share of full grass at a world point: 0 on the ballast of a track. */
export function trackGrassShare(wx: number, wz: number): number {
  let d = Infinity
  for (const s of sets.values()) d = Math.min(d, s.lines.distance(wx - s.x, wz - s.z))
  const t = Math.min(1, Math.max(0, (d - CLEAR_M) / (FULL_M - CLEAR_M)))
  return t * t * (3 - 2 * t)
}
