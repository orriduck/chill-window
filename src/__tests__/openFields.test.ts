import { describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { fieldGrass, fieldKindAt, fieldRowTrees, openFieldShare } from '../world/openFields'

const stop = (id: string) => getStationStopS(getStationIndexById(id))

describe('fields beside a measured line', () => {
  it('lie in the open valley, not on the bed, in a village or on another line', () => {
    const s = stop('innsbruck-hbf') - 9_500
    expect(openFieldShare(s, -60)).toBeGreaterThan(0.9)
    expect(openFieldShare(s, -8)).toBe(0)
    expect(openFieldShare(stop('innsbruck-hbf') + 9_500, -100)).toBeLessThan(0)
    expect(openFieldShare(stop('salzburg-hbf') + 30_000, -60)).toBe(0)
  })

  it('mix grass and crops, and a village has no crops', () => {
    const kinds = (share: number) => new Set(Array.from({ length: 400 }, (_, k) => fieldKindAt(share, k * 37, k * 61)))
    expect([...kinds(1)].sort()).toEqual(['grain', 'meadow', 'mown', 'root'])
    expect([...kinds(-1)].sort()).toEqual(['meadow', 'mown'])
    expect(fieldGrass(0, 50, 50)).toBe(1)
  })

  it('keep their tree rows in place when the search moves', () => {
    const near = (x: number) => fieldRowTrees(x, 20_000, 400).filter(([a, b]) => Math.hypot(a - 10_050, b - 20_000) < 150).map((t) => t.map(Math.round).join()).sort()
    expect(near(10_000).length).toBeGreaterThan(0)
    expect(near(10_100)).toEqual(near(10_000))
  })
})
