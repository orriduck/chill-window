import { expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/erie-buffalo/crossings'
import { crossingAt, decodeCrossings } from '../../world/crossings'

const crossings = decodeCrossings(CROSSINGS)

it('keeps the I-90 exit on the same slab as the through lanes at the fork east of Erie', () => {
  const fork = crossings.filter(c => c.kind === 'over' && Math.abs(c.points[c.mid].past - 27833) <= 2)
  expect(fork).toHaveLength(2)
  for (const lat of [1.5, 0, -8, -14]) {
    const [lane, ramp] = fork.map(c => crossingAt(c, lat))
    expect(Math.abs(lane.h - ramp.h)).toBeLessThan(0.2)
  }
})

it('keeps Eighteen Mile Creek down in the ravine on both sides of the rail bridge', () => {
  const creek = crossings.find(c => c.kind === 'water' && Math.abs(c.points[c.mid].past - 115430) < 2)!
  const heights = creek.points.map(p => p.h)
  expect(Math.max(...heights)).toBeLessThan(-28)
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1)
})
