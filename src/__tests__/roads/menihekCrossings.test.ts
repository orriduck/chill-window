import { describe, expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/emeril-junction-menihek/crossings'
import { ROADS } from '../../generated/lines/emeril-junction-menihek/roads'
import { decodeCrossings } from '../../world/crossings'
import { decodeRoads } from '../../world/stations/legRoads'

describe('Menihek wilderness crossings', () => {
  it('opens the lake inlet below the second railway bridge', () => {
    const channels = decodeCrossings(CROSSINGS, m => m, true).filter(c => c.kind === 'water')
    expect(channels).toHaveLength(2)
    const inlet = channels[1]
    expect(Math.abs(inlet.points[inlet.mid].past - 113_535)).toBeLessThan(5)
  })

  it('keeps the northern access road at its mapped chainage after a 70 km gap', () => {
    const crossings = decodeCrossings(CROSSINGS, m => m, true)
    const river = crossings.find(c => c.kind === 'water')!
    const road = crossings.find(c => c.kind === 'level' && c.points[c.mid].past > 90_000)!
    expect(Math.abs(river.points[river.mid].past - 27_102)).toBeLessThan(1)
    expect(Math.abs(road.points[road.mid].past - 97_517)).toBeLessThan(1)
    expect(road.points[road.mid].past - river.points[river.mid].past).toBeGreaterThan(65_535)
    expect(decodeRoads(ROADS).roads.some(r => r.from > 97_000 && r.to < 98_000)).toBe(true)
  })
})
