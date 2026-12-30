import { expect, it } from 'vitest'
import * as geom from '../../world/stations/StationKitGeometry'
// @ts-expect-error Native offline station-pack generator.
import { yardGrassCells } from '../../../tools/station-packs/yardGrass.mjs'

it('bakes vegetation beside the fitted source yard rather than the discarded source location', () => {
  const kit = { railM: 1000, rails: [[0, 0, -100, 0]], railGuide: [[0, 0, 0], [-100, 0, -100]], a: [], b: [], e: [], roads: [], canopies: [], water: [], green: [], parking: [] }
  const placer = { fx: 1, fz: 0, lx: 0, lz: 1, line: (s: number) => ({ x: s, z: 100, lx: 0, lz: 1 }) }
  const cells = yardGrassCells(kit, geom, () => true, placer)
  expect(cells.rows.length).toBeGreaterThan(0)
  for (const [, firstLeftCell] of cells.rows) expect(firstLeftCell * cells.cellM).toBeGreaterThanOrEqual(68)
})
