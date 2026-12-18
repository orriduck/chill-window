import { describe, expect, it } from 'vitest'
import { treeJsSeason } from '../world/treejs/treeJsSeason'

const LEAF_FULL = 0.1
const COLOUR_START = 0.52
const BARE = 0.78

describe('tree.js Season follows the calendar and hemisphere', () => {
  it('keeps deciduous trees bare in a northern December and in leaf in July', () => {
    const dec = treeJsSeason(352, 44)
    expect(dec).toBeGreaterThanOrEqual(BARE)
    expect(dec).toBeLessThan(1)
    const jul = treeJsSeason(182, 44)
    expect(jul).toBeGreaterThan(LEAF_FULL)
    expect(jul).toBeLessThan(COLOUR_START)
  })

  it('shows autumn colour in mid-October and flips by half a year south of the equator', () => {
    const oct = treeJsSeason(290, 48)
    expect(oct).toBeGreaterThan(COLOUR_START)
    expect(oct).toBeLessThan(BARE)
    const southDec = treeJsSeason(352, -34)
    expect(southDec).toBeGreaterThan(LEAF_FULL)
    expect(southDec).toBeLessThan(COLOUR_START)
  })

  it('stays inside [0, 1) all year', () => {
    for (let d = 0; d < 366; d++) {
      const s = treeJsSeason(d, 50)
      expect(s).toBeGreaterThanOrEqual(0)
      expect(s).toBeLessThan(1)
    }
  })
})
