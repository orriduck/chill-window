import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { buildWater, newAcc, type KitPlacer, type StationKitData } from '../../world/stations/StationKitGeometry'

it('keeps an Oreway lake flat when the bank grid rises beside the railway', () => {
  const kit = JSON.parse(readFileSync('public/stations/oreway.json', 'utf8')) as StationKitData
  const level = kit.waterLevelsM![0]
  const lake = { ...kit, water: [kit.water![0]], waterLevelsM: [level] }
  const placer = { fx: 0, fz: 1, lx: 1, lz: 0, ground: () => ({ low: 40, mid: 60, high: 80 }) } as unknown as KitPlacer
  const acc = newAcc()
  for (const _ of buildWater(lake, placer, acc, 15000)) void _
  expect(acc.pos.length).toBeGreaterThan(0)
  for (let i = 1; i < acc.pos.length; i += 3) expect(acc.pos[i]).toBeCloseTo(level, 4)
})
