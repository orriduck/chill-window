import { expect, it } from 'vitest'
import { yardCeilingAt, yardOverheadPlan, type YardCeilings } from '../../stations/yardOverhead'

it('supports every contact wire at the same row when a bridge leaves no room for an inner mast', () => {
  const faces: YardCeilings = [[-32, 6.8, -270, 10, 6.8, -270, 10, 6.8, -240], [-32, 6.8, -270, 10, 6.8, -240, -32, 6.8, -240]]
  const tracks = [-34.68, -25.92, -21.72, -12.96, -8.76, 0]
  const plan = yardOverheadPlan(faces, -255, tracks, -37.28, 2.6)!
  expect(plan).not.toBeNull()
  expect([...plan.hangers.map(h => h.x), ...plan.portals.flatMap(p => p.tracks)].sort((a, b) => a - b)).toEqual(tracks)
  for (const h of plan.hangers) {
    expect(h.ceiling).toBeCloseTo(yardCeilingAt(faces, h.anchorX, -255)!)
    expect(Math.abs(h.anchorX - h.x)).toBeLessThanOrEqual(6)
    expect(h.ceiling).toBeGreaterThan(6.05)
  }
  for (const p of plan.portals) for (const x of [p.minX, p.maxX]) {
    expect(yardCeilingAt(faces, x, -255)).toBeNull()
    expect(Math.min(...tracks.map(t => Math.abs(t - x)))).toBeGreaterThanOrEqual(2.2)
  }
  expect(yardOverheadPlan(faces, -300, tracks, -37.28, 2.6)).toBeNull()
})
