import rows from './sideCuts.json'

/** Tracks beside the line that the land model covers (tools/station-refs/portland/sideRails.mjs): metres from Boston South, metres to the right and height over the rail. */
const BED_HALF_M = 2.9, UNDER_RAIL_M = 0.45, BANK = 1, CELL_M = 50, MOST_ASIDE_M = 90
type Piece = readonly [d: number, side: number, y: number, d2: number, side2: number, y2: number]
const cells = new Map<number, Piece[]>()
for (const row of rows as number[][]) for (let i = 3; i < row.length; i += 3) {
  const piece: Piece = [row[i - 3], row[i - 2], row[i - 1] / 10, row[i], row[i + 1], row[i + 2] / 10], reach = BED_HALF_M + 10
  if (Math.min(Math.abs(piece[1]), Math.abs(piece[4])) > MOST_ASIDE_M) continue
  for (let k = Math.floor((Math.min(piece[0], piece[3]) - reach) / CELL_M); k <= Math.floor((Math.max(piece[0], piece[3]) + reach) / CELL_M); k++) cells.set(k, [...(cells.get(k) ?? []), piece])
}

/** The most that the land may stand over the rail of the line here. */
export function sideCutTop(d: number, lateralM: number): number {
  let top = Infinity
  for (const [d1, l1, y1, d2, l2, y2] of cells.get(Math.floor(d / CELL_M)) ?? []) {
    const dx = d2 - d1, dy = l2 - l1, u = Math.max(0, Math.min(1, ((d - d1) * dx + (lateralM - l1) * dy) / (dx * dx + dy * dy || 1)))
    top = Math.min(top, y1 + (y2 - y1) * u - UNDER_RAIL_M + Math.max(0, Math.hypot(d - d1 - dx * u, lateralM - l1 - dy * u) - BED_HALF_M) * BANK)
  }
  return top
}
