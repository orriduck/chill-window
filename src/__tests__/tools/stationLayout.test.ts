import { expect, it } from 'vitest'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { compareLayout } from '../../../scripts/lib/stationLayout.mjs'

const box = (x: number, y: number): [number, number][] => [[x, y], [x + 10, y], [x + 10, y + 10], [x, y + 10]]
const near = box(100, 50), far = box(5000, 80)
const osm = { buildings: [], station: null, rings: {} }
const placed = (index: number, local: [number, number][]) => ({ ring: 'B', index, heightM: 8, local })

it('measures the houses along the line against their own map rows, and reports one that stands wrong', () => {
  const check = (house: [number, number][]) => compareLayout(osm, { rows: [[8, 0, ...near.flat()]] }, { hasHero: true, placements: [placed(0, near), placed(1, house)] }, { buildings: [[8, ...far.flat()]] })
  expect(check(far).failures).toEqual([])
  expect(check(box(5040, 80)).failures).toEqual(['houses along the line: centroid error p90 40 m > 12 m'])
})
