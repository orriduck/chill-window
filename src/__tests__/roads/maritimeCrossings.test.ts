import { expect, it } from 'vitest'
import { CROSSINGS as JACKMAN } from '../../generated/lines/jackman-me-saint-georges-qc/crossings'
import { CROSSINGS } from '../../generated/lines/waterville-me-jackman-me/crossings'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { WorldSpline } from '../../world/WorldSpline'
import { decodeCrossings } from '../../world/crossings'

it('keeps the six Bingham residential streets across the line without a cliff at the rails', () => {
  const crossings = decodeCrossings(CROSSINGS).filter(c => c.kind === 'level')
  // Owens, Rollins, Sidney, Meadow, Murray and West, in survey metres.
  for (const at of [65298, 65502, 65592, 65708, 65824, 65925]) {
    const road = crossings.find(c => Math.abs(c.points[c.mid].past - at) < 2)
    expect(road, `missing road at ${at} m`).toBeDefined()
    const points = road!.points
    expect(Math.min(...points.map(p => p.lat))).toBeLessThan(-10)
    expect(Math.max(...points.map(p => p.lat))).toBeGreaterThan(14)
    expect(points[road!.mid].h).toBe(0)
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i]
      // Allow a decimetre of vertical and half a metre of horizontal rounding.
      expect(Math.abs(b.h - a.h)).toBeLessThanOrEqual(.10 * (b.run - a.run + .5) + .1)
    }
  }
})

it('joins both Main Street approaches across the double track leaving Jackman', () => {
  const road = decodeCrossings(JACKMAN).find(c => c.kind === 'level' && Math.abs(c.points[c.mid].past - 452) < 2)
  expect(road?.cls).toBe(1)
  expect(road!.points[0].lat).toBeLessThan(-15)
  expect(road!.points.at(-1)!.lat).toBeGreaterThan(15)

  // Both ends must have room to return to the street before the join.
  const { points, lo, hi } = road!
  expect(points[lo].run).toBeGreaterThanOrEqual(8)
  expect(points.at(-1)!.run - points[hi].run).toBeGreaterThanOrEqual(8)

  // Compare with the mapped Main Street segment in the straight station
  // frame. The departure spline has already turned by the crossing.
  const stop = getStationStopS(getStationIndexById('jackman-me'))
  const spline = new WorldSpline(stop)
  const origin = spline.sampleLocal(stop)
  const forward = origin.tangent.clone().setY(0).normalize()
  for (const p of road!.points) {
    const q = spline.sampleLocal(stop + p.past)
    const offset = q.worldPos.clone().addScaledVector(q.flatLeft, -p.lat).sub(origin.worldPos)
    const left = offset.dot(origin.flatLeft)
    const street = 454.6 - (left - 29.8) * (454.6 - 386.1) / (230.4 - 29.8)
    // The crossing format quantizes each horizontal coordinate to 0.5 m.
    expect(Math.abs(offset.dot(forward) - street)).toBeLessThan(.5)
    expect(p.h).toBe(0)
  }
})
