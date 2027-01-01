import { buildRoadLevels, type RoadLevels } from './roadLevels'
import type { Acc } from './StationKitGeometry'

/** A bridge beside the line: [metres from the start of the leg, class, flags, half width, first x, z and height over the rail of the line, then steps], in decimetres. */
export type SideDeckRow = readonly number[]
export interface SideDeck { past: number; cls: number; flags: number; halfM: number; points: [x: number, z: number, overRailM: number][] }

const PIER_M = 24

export function decodeSideDecks(rows: readonly SideDeckRow[], pastOf: (d: number) => number): SideDeck[] {
  return rows.map(([d, cls, flags, half, ...steps]) => {
    const at = [0, 0, 0], points: SideDeck['points'] = []
    for (let i = 0; i < steps.length; i += 3) { for (let k = 0; k < 3; k++) at[k] += steps[i + k]; points.push([at[0] / 10, at[1] / 10, at[2] / 10]) }
    return { past: pastOf(d), cls, flags, halfM: half / 10, points }
  })
}

/** Builds the bridges beside the line with the decks, walls and piers of the station interchanges. `tracks` are the railways that no pier may stand on. */
export function laySideDecks(acc: Acc, decks: readonly SideDeck[], tracks: readonly (readonly (readonly [x: number, y: number, z: number])[])[], at: {
  ground: (x: number, z: number) => number
  railY: (x: number, z: number) => number
  /** Whether a pier of a deck at this height may stand here. */
  free: (x: number, z: number, deckY: number) => boolean
  anchor: { x: number; y: number; z: number }
}): Generator<void, void, void> {
  const { anchor } = at
  const data: RoadLevels = { id: 'beside', attribution: '', pierM: PIER_M, ground: { v: [], t: [], k: '' }, mouths: [], walls: [], covers: [],
    roads: decks.map(({ cls, flags, halfM, points }) => [cls, flags, halfM, ...points.flatMap(([x, z, h]) => [x - anchor.x, anchor.z - z, at.railY(x, z) + h - anchor.y])]) }
  const land = (a: number, l: number): number | null => { const y = at.ground(a + anchor.x, anchor.z - l) - anchor.y; return Number.isFinite(y) ? y : null }
  return buildRoadLevels(data, { fx: 1, fz: 0, lx: 0, lz: -1 }, land, tracks.map((t) => t.map(([x, y, z]) => [x, -z, y])), acc, acc, (x, z, y) => at.free(x + anchor.x, z + anchor.z, y + anchor.y))
}
