import { expect, it } from 'vitest'
import { roadGraphCrossingPaths } from '../../world/stations/StationKitGeometry'
// @ts-expect-error The offline pack builder is JavaScript.
import { loadStationRoadGraph } from '../../../tools/station-packs/bakeGlb.mjs'

it('shows one crossing on each of the three short approaches around the Providence traffic island', () => {
  const strips = roadGraphCrossingPaths(loadStationRoadGraph('providence'), 600)
  const centres = strips.map(({ pts: [a, b] }) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])
  for (const [along, left, radius] of [[165, -514, 8], [175, -492, 6], [187, -439, 5]]) {
    expect(centres.filter(([a, l]) => Math.hypot(a - along, l - left) < radius)).toHaveLength(1)
  }
})
