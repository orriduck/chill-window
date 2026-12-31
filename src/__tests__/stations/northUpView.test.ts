import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
// @ts-expect-error -- offline camera helper has no TypeScript declaration
import { northUpView } from '../../../tools/station-packs/northUpView.mjs'

it('centres the Jackman and Saint-Georges satellite tiles even when the stop is outside the picture', () => {
  // Esri z18 tile bounds, projected independently from each surveyed stop.
  for (const [id, centerLat, centerLon, widthM, east, north] of [
    ['jackman-me', 45.62748418, -70.25619507, 427.63, -754.94, 268.44],
    ['saint-georges-qc', 46.12084527, -70.66955566, 423.85, -130.72, 1303.79]
  ] as const) {
    const { frame } = JSON.parse(readFileSync(`docs/landscape/stations/osm/${id}.json`, 'utf8'))
    // In this world X is west and Z north. Travel follows the surveyed bearing.
    const b = frame.travelBearingDeg * Math.PI / 180
    const stop = [100, 50, 200]
    const left = [100 + 1000 * Math.cos(b), 50, 200 + 1000 * Math.sin(b)]
    const { position, lookAt } = northUpView(frame, { centerLat, centerLon, widthM }, stop, left, 49, 90)
    expect(position[0]).toBeCloseTo(100 - east, 1)
    expect(position[2]).toBeCloseTo(200 + north, 1)
    expect(position[1] - 49).toBeCloseTo(widthM / 2)
    expect(lookAt[0]).toBeCloseTo(position[0], 6)
    expect(lookAt[2]).toBeGreaterThan(position[2])
  }
})
