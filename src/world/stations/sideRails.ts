import { railDecks, type Acc, type RailDeckPoint } from './StationKitGeometry'
import { RAIL_STACK_M } from './kitTrackGraph'
import { trackMaterials, type TrackPathPoint } from '../trackGeometry'
import { trackMeshSteps, type TrackMeshes } from '../trackMeshes'

/** A railway beside the line: [metres from the start of the leg, flags, first x, z and height over the rail of the line, then steps], in decimetres. */
export type SideRailRow = readonly number[]
export interface SideRail { past: number; overWater?: boolean; onModel?: boolean; points: [x: number, z: number, overRailM: number][] }

/** A bed stands at least this high over the land, and a track rises to that height and comes down over this many points. */
const OVER_LAND_M = 0.42, EASE = 4
const PIER_CLEAR_M = 3.4

export function decodeSideRails(rows: readonly SideRailRow[], pastOf: (d: number) => number): SideRail[] {
  return rows.map(([d, flags, ...steps]) => {
    const at: [number, number, number] = [0, 0, 0], points: SideRail['points'] = []
    for (let i = 0; i < steps.length; i += 3) { for (let k = 0; k < 3; k++) at[k] += steps[i + k]; points.push([at[0] / 10, at[1] / 10, at[2] / 10]) }
    return { past: pastOf(d), points, ...(flags & 4 ? { overWater: true } : {}), ...(flags & 8 ? { onModel: true } : {}) }
  })
}

/** Lays the railways beside the line with the track tool, and a deck with piers into `decks` where they run over the land. */
export function* laySideRails(name: string, decks: Acc, rails: readonly SideRail[], line: readonly TrackPathPoint[], at: {
  ground: (x: number, z: number) => number
  /** Height of the rail of the line beside a place, and how far away it is. */
  line: (x: number, z: number) => { y: number; asideM: number }
  anchor: { x: number; y: number; z: number }
}): Generator<void, TrackMeshes | null, void> {
  const { anchor } = at, runs: { pts: RailDeckPoint[] }[] = []
  for (const { points, overWater, onModel } of rails) {
    yield
    const land = points.map(([x, z]) => at.ground(x, z)), real = points.map(([x, z, h]) => at.line(x, z).y + h), lift = real.map((y, i) => Math.max(0, land[i] + OVER_LAND_M - y))
    const up = lift.map((_, i) => Math.max(...lift.slice(Math.max(0, i - EASE), i + EASE + 1))), y = real.map((v, i) => { const near = up.slice(Math.max(0, i - EASE), i + EASE + 1); return v + Math.max(lift[i], near.reduce((a, b) => a + b, 0) / near.length) })
    let along = 0
    const pts = points.map(([x, z], i): RailDeckPoint => {
      if (i) along += Math.hypot(x - points[i - 1][0], z - points[i - 1][1])
      return { x: x - anchor.x, y: y[i] - anchor.y, z: z - anchor.z, along, span: overWater, rise: Number.isFinite(land[i]) && !onModel ? y[i] - land[i] - RAIL_STACK_M : 0 }
    })
    if (pts.length > 1 && pts.every((p) => Number.isFinite(p.y))) runs.push({ pts })
  }
  if (!runs.length) return null
  railDecks(decks, runs.map(({ pts }) => ({ pts: pts.map((p) => ({ ...p, y: p.y - RAIL_STACK_M })) })), (x, z) => at.ground(x + anchor.x, z + anchor.z) - anchor.y, (x, z) => at.line(x + anchor.x, z + anchor.z).asideM < PIER_CLEAR_M || !Number.isFinite(at.ground(x + anchor.x, z + anchor.z)))
  yield
  return yield* trackMeshSteps(name, runs.map(({ pts }) => pts.map(({ x, y, z }): TrackPathPoint => [x, y, z])), trackMaterials('timber'), { fixed: [line] })
}
