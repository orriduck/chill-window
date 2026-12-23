import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three/webgpu'
import { CURVE_MPS2, curveSpeeds } from '../world/curveSpeed'
import { smoothPlan } from '../world/railPlan'
import sites from '../world/boston/portland/sites.json'
import { portlandGeometry as rail } from '../world/boston/portland/geometry'
import { commonTrack, split, west, type Leg } from '../world/boston/portland/track'

const RADIUS_M = 900
/** A straight, an arc of 900 m and a straight, with a hand-drawn error of 0.8 m on each point. */
const drawn = Array.from({ length: 60 }, (_, i) => {
  const s = i * 50, a = Math.min(1, Math.max(0, (s - 1000) / 900)), past = Math.max(0, s - 1900), wobble = i % 2 ? 0.8 : -0.8
  const x = Math.min(s, 1000) + RADIUS_M * Math.sin(a) + past * Math.cos(1), z = RADIUS_M * (1 - Math.cos(a)) + past * Math.sin(1)
  return { s, p: new Vector3(x - Math.sin(a) * wobble, 5, z + Math.cos(a) * wobble) }
})
const kmh = (line: (s: number) => Vector3, s: number) => {
  const speeds = curveSpeeds(Array.from({ length: 41 }, (_, i) => line(s + (i - 20) * 10)), 10)
  return speeds[20] * 3.6
}

describe('the running line from map points', () => {
  it('takes the drawing errors out and keeps the curve', () => {
    const line = smoothPlan(drawn, [], () => 1.9)
    for (const { s, p } of drawn) expect(line(s).distanceTo(p)).toBeLessThan(2)
    expect(kmh(line, 500)).toBeGreaterThan(200)
    expect(kmh(line, 1450)).toBeCloseTo(Math.sqrt(CURVE_MPS2 * RADIUS_M) * 3.6, -1)
  })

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
