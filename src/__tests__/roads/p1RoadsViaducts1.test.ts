import { describe, expect, it } from 'vitest'
import { CROSSINGS as eb } from '../../generated/lines/erie-buffalo/crossings'
import { CROSSINGS as pb } from '../../generated/lines/providence-boston/crossings'
import { decodeCrossings, type Crossing } from '../../world/crossings'
import { clampCrossingApproachSpikes } from '../../world/stations/legCrossings'

function maxOuterGrade(c: Crossing, h: readonly number[]): number {
  let maxG = 0
  for (let i = 1; i < c.points.length; i++) {
    if (i - 1 >= c.lo && i <= c.hi) continue
    const dr = Math.abs(c.points[i].run - c.points[i - 1].run)
    if (dr > 0.01) maxG = Math.max(maxG, Math.abs(h[i] - h[i - 1]) / dr)
  }
  return maxG
}

describe('P1 roads and viaducts batch 1 regressions', () => {
  it('fills sharp DEM abutment V-notches on Providence and Erie overbridges using class-appropriate grades', () => {
    const cases = [
      { name: 'providence-2154', data: pb, past: 2154, maxGrade: 0.08, rawMin: 0.25, notchIdx: 7, adjIdx: 8 },
      { name: 'erie-2121', data: eb, past: 2121, maxGrade: 0.07, rawMin: 0.15, notchIdx: 9, adjIdx: 8 },
      { name: 'erie-2134', data: eb, past: 2134, maxGrade: 0.07, rawMin: 0.20, notchIdx: 2, adjIdx: 3 }
    ] as const
    for (const tc of cases) {
      const c = decodeCrossings(tc.data).find((o) => o.kind === 'over' && Math.abs(o.points[o.mid].past - tc.past) < 3)!
      const rawH = c.points.map((p) => p.h)
      const clampedH = clampCrossingApproachSpikes(c.points, c.kind, c.lo, c.hi, tc.maxGrade)
      const dr = Math.abs(c.points[tc.notchIdx].run - c.points[tc.adjIdx].run)
      const rawNotchGrade = Math.abs(rawH[tc.notchIdx] - rawH[tc.adjIdx]) / dr
      const clampedNotchGrade = Math.abs(clampedH[tc.notchIdx] - clampedH[tc.adjIdx]) / dr
      expect(maxOuterGrade(c, rawH), `${tc.name} raw max`).toBeGreaterThan(tc.rawMin)
      expect(rawNotchGrade, `${tc.name} raw notch`).toBeGreaterThan(tc.rawMin * 0.8)
      expect(clampedH[tc.notchIdx], `${tc.name} notch lifted`).toBeGreaterThan(rawH[tc.notchIdx])
      expect(clampedNotchGrade, `${tc.name} clamped notch`).toBeLessThanOrEqual(tc.maxGrade + 0.002)
      expect(clampedH[0], `${tc.name} start pinned`).toBe(rawH[0])
      expect(clampedH[clampedH.length - 1], `${tc.name} end pinned`).toBe(rawH[rawH.length - 1])
      for (let i = c.lo; i <= c.hi; i++) {
        expect(clampedH[i], `${tc.name} core[${i}] pinned`).toBe(rawH[i])
      }
    }
  })

  it('preserves genuine steep monotonic approach slopes without creating an endpoint ledge', () => {
    const pts = [
      { lat: -60, h: 0.0, run: 0 },
      { lat: -45, h: 1.5, run: 15 },
      { lat: -30, h: 3.0, run: 30 },
      { lat: -15, h: 4.5, run: 45 },
      { lat: 0, h: 6.0, run: 60 },
      { lat: 15, h: 6.0, run: 75 }
    ]
    const clamped = clampCrossingApproachSpikes(pts, 'over', 4, 5, 0.07)
    // Overall arm slope is 6.0 / 60 = 0.10 > 0.07, so every point stays on the natural 10% ramp.
    for (let i = 0; i < pts.length; i++) {
      expect(clamped[i]).toBeCloseTo(pts[i].h, 6)
    }
  })
})
