import { describe, expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/sept-iles-oreway/crossings'
import { decodeCrossings } from '../../world/crossings'

describe('sparse QNS&L wilderness crossings', () => {
  it('keeps remote river openings at their surveyed kilometres after long empty gaps', () => {
    const crossings = decodeCrossings(CROSSINGS)
    const centres = crossings.map(c => c.points[c.mid].past)
    expect(crossings).toHaveLength(9)
    expect(centres.some(m => m > 210000 && m < 225000)).toBe(true)
    expect(centres.some(m => m > 280000 && m < 285000)).toBe(true)
    expect(centres.every(m => m >= 0 && m < 300018)).toBe(true)
  })
})
