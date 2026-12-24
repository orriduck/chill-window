import { describe, expect, it } from 'vitest'
import sites from '../../world/boston/portland/sites.json'
import { portlandGeometry as rail } from '../../world/boston/portland/geometry'
import { commonTrack, split, west, type Leg } from '../../world/boston/portland/track'

describe('the running line from map points', () => {
  it('stays within 2 m of the map from Boston to Portland, and within 0.7 m at a platform', () => {
    const legs: [Leg, typeof west, (s: number) => number][] = [['worcester', [...west, ...rail.out], s => s], ['north', rail.arm, s => rail.toe - s]]
    for (const [leg, points, distance] of legs) {
      for (const { s, p } of points) {
        const d = distance(s), off = rail.position(leg, d).distanceTo(p)
        expect(off).toBeLessThan(2)
        if (sites.some(site => site.pack && site.leg === leg && Math.abs(site.d - d) < 130)) expect(off).toBeLessThan(0.7)
      }
    }
  })

  it('joins the departure and the switch without a step or a kink', () => {
    expect(rail.position('worcester', split + 1e-6).distanceTo(commonTrack(split))).toBeLessThan(0.02)
    expect(rail.position('north', rail.toe - 1e-6).distanceTo(rail.position('worcester', rail.toe))).toBeLessThan(0.01)
    const heading = (leg: Leg, a: number, b: number) => { const p = rail.position(leg, a), q = rail.position(leg, b); return Math.atan2(q.z - p.z, q.x - p.x) }
    expect(Math.abs(heading('worcester', split - 1, split) - heading('worcester', split, split + 1))).toBeLessThan(0.006)
    expect(Math.abs(heading('worcester', rail.toe + 1, rail.toe) - heading('north', rail.toe, rail.toe - 1))).toBeLessThan(0.006)
  })
})
