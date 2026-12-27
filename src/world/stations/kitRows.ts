import type { StationKitData } from './StationKitGeometry'

const DELTA_ROWS = { b: 1, bf: 1, e: 1, ef: 1, rails: 0, green: 0, ha: 5, hr: 1 } as const

/** Restores the outline rows that tools/station-packs/kitRows.mjs stored as steps from point to point. */
export function unpackKitRows<T extends StationKitData>(kit: T): T {
  if (!kit.delta) return kit
  for (const key of Object.keys(DELTA_ROWS) as (keyof typeof DELTA_ROWS)[]) {
    const head = DELTA_ROWS[key]
    let x = 0
    let y = 0
    for (const row of kit[key] ?? []) {
      for (let i = head; i + 1 < row.length; i += 2) {
        row[i] = x += row[i]
        row[i + 1] = y += row[i + 1]
      }
    }
  }
  delete kit.delta
  return kit
}
