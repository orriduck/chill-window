import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error build tool without types
import { yardGrassCells } from '../../tools/station-packs/yardGrass.mjs'
import * as geometry from '../world/stations/StationKitGeometry'
import { tileHoldsBlades } from '../world/BladeGrassField'
import { yardGrassOf } from '../world/stations/yardGrass'

const kit = JSON.parse(readFileSync('public/stations/zurich-hb.json', 'utf8')) as geometry.StationKitData

describe('blade grass in the station yard', () => {
  const tracks = kit.rails!.map((flat) => Array.from({ length: flat.length / 2 }, (_, k) => [flat[2 * k] / 10, flat[2 * k + 1] / 10] as [number, number]))
  const grass = yardGrassCells(kit, geometry)
  const field = yardGrassOf({ grass }, tracks)!

  it('keeps every track free of blades', () => {
    for (const flat of kit.rails!) for (let k = 0; k + 1 < flat.length; k += 2) expect(field.at(flat[k] / 10, flat[k + 1] / 10, 1)).toBe(0)
  })

  it('keeps buildings free and lets grass and weeds stand between the tracks', () => {
    for (const row of kit.a) expect(field.at(row[5] / 10, row[6] / 10, 1)).toBe(0)
    const codes = new Set<number>()
    for (const [, , ...runs] of grass.rows) for (let i = 0; i < runs.length; i += 2) codes.add(runs[i])
    expect([...codes].sort()).toEqual([0, 1, 2])
  })

  it('needs refreshed tracks', () => {
    expect(yardGrassCells({ ...kit, railM: undefined }, geometry)).toBeNull()
  })
})

describe('empty grass tiles', () => {
  it('draws a tile only when the mask holds a blade in it', () => {
    const occupied = new Uint8Array(144 * 144)
    occupied[10 * 144 + 20] = 1
    expect(tileHoldsBlades(occupied, 72, 88, 32, 48)).toBe(true)
    expect(tileHoldsBlades(occupied, 100, 116, 32, 48)).toBe(false)
    expect(tileHoldsBlades(occupied, 600, 616, 32, 48)).toBe(false)
  })
})
