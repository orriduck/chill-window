import { expect, it } from 'vitest'
import { portlandGeometry as rail } from '../world/boston/portland/geometry'
import { PortlandRoute } from '../world/boston/portland/route'
import { SOUTH_S } from '../world/boston/BostonService'
import features from '../world/boston/portland/coastFeatures.json'
import profile from '../world/boston/portland/coastGround.json'
import coast from '../world/boston/portland/coast.json'
import { buildCoastStructure } from '../world/boston/portland/coastStructures'
import { stationTriangles } from '../world/boston/portland/stationStrips'

it('keeps the Downeaster on the connected trace, with a continuous ground profile', () => {
  let worst = 0
  for (const { p, s } of rail.coastRows) {
    const q = rail.coastPosition(rail.junction - s)
    worst = Math.max(worst, Math.hypot(q.x - p.x, q.z - p.z))
  }
  expect(worst).toBeLessThanOrEqual(.601)
  expect(profile.rail.length).toBe(profile.ground.length)
  expect(profile.ground.every(row => row.length === profile.offsets.length && row.every(Number.isFinite))).toBe(true)
  expect(profile.rail.every((z, i) => !i || Math.abs(z - profile.rail[i - 1]) <= profile.step * .02 * 10)).toBe(true)
})

it('keeps decks at mapped spans and leaves a clear crossing at each connected highway', () => {
  const route = new PortlandRoute()
  route.distance = rail.freeport
  expect(features.filter(f => f.span).map(f => f.way)).toEqual(coast.spans.filter(s => s[3]).map(s => s[0]))
  expect(coast.crossings.filter(([node]) => !features.some(f => f.node === node))).toEqual([[101563015, 11993.89]])
  for (const feature of features) {
    const d = rail.junction - feature.at, s = SOUTH_S - d
    const { root } = buildCoastStructure('test', d, feature)
    const positions = stationTriangles(root)
    expect(positions.length).toBeGreaterThan(0)
    for (const p of positions) {
      expect(p.array.every(Number.isFinite)).toBe(true)
      if (feature.width) expect(p.array.every((v, i) => i % 3 !== 1 || v < 0)).toBe(true)
    }
    if (feature.width) {
      expect(route.stationFence(s, 1)).toBe(false)
      expect(route.stationFence(s, -1)).toBe(false)
      for (const x of [-12, 0, 12]) expect(route.stationSurface(s, x, 10, 35)).toBeCloseTo(9.78, 4)
    }
  }
})
