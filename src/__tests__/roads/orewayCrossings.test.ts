import { describe, expect, it } from 'vitest'
import { ROADS } from '../../generated/lines/sept-iles-oreway/roads'
import { decodeRoads } from '../../world/stations/legRoads'
import { CROSSINGS } from '../../generated/lines/sept-iles-oreway/crossings'
import { MEASURED_LINES } from '../../generated/lines'
import { decodeCrossings } from '../../world/crossings'

describe('sparse QNS&L wilderness crossings', () => {
  it('keeps remote river openings at their surveyed kilometres after long empty gaps', () => {
    const crossings = decodeCrossings(CROSSINGS)
    const centres = crossings.map(c => c.points[c.mid].past)
    expect(centres.some(m => m > 210000 && m < 225000)).toBe(true)
    expect(centres.some(m => m > 280000 && m < 285000)).toBe(true)
    expect(centres.every(m => m >= 0 && m < 300018)).toBe(true)
  })

  it('keeps the road at the northern turn visible after the southern tiles unload', () => {
    const { roads } = decodeRoads(ROADS)
    // LegTowns starts streets in the 3 km tile containing their lowest chainage.
    const turn = 230314
    const visible = roads.filter(r => Math.floor(r.from / 3000) * 3000 + 3000 >= turn - 5000)
    expect(visible.some(r => r.cls === 5 && r.from < turn && r.to > turn)).toBe(true)
  })

  it('leaves a water opening under each mapped rail bridge', async () => {
    const line = MEASURED_LINES.find(l => l.id === 'sept-iles-oreway')!
    const { bridges } = await line.loadProfile!()
    const water = decodeCrossings(CROSSINGS).filter(c => c.kind === 'water')
    for (const [start, end] of bridges) {
      expect(water.some(c => c.points[c.mid].past >= start && c.points[c.mid].past <= end), String(start)).toBe(true)
    }
  })
})
