import { expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/sargans-innsbruck/crossings'
import { decodeCrossings } from '../../world/crossings'

it('keeps the A12 ramp on one deck across the railway and the Inn to the north bank', () => {
  const bridge = decodeCrossings(CROSSINGS).find(c => c.points[c.mid].past === 143624)!
  const deck = bridge.points.slice(bridge.lo, bridge.hi + 1)
  // The mapped bridge is about 363 m long. A split at the river left an abutment in the road.
  expect(deck.at(-1)!.run - deck[0].run).toBeGreaterThan(340)
  for (let i = 1; i < deck.length; i++) {
    const a = deck[i - 1], b = deck[i]
    expect(Math.abs(b.h - a.h) / (b.run - a.run)).toBeLessThan(0.08)
  }
})
