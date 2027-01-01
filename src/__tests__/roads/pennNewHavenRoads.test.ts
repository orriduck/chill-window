import { beforeAll, describe, expect, it } from 'vitest'
import { crossingsOf } from '../../world/crossings'
import { loadScapes } from '../../world/legScape'
import { surveyedLines } from '../../world/surveyedRail'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { roadGround } from '../../world/stations/legRoads'
import { WorldSpline } from '../../world/WorldSpline'

beforeAll(loadScapes)

function siteSampler(anchorPastM: number) {
  const penn = surveyedLines().find((l) => l.line.id === 'penn-new-haven')!
  const anchorS = penn.stopS + anchorPastM
  const spline = new WorldSpline(anchorS)
  spline.rebaseToS(anchorS)
  spline.recenterOriginImmediate(anchorS)
  const surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(anchorS)
  const ground = roadGround(surface)
  return (pastM: number, rightM: number): number => {
    const p = spline.sampleLocal(penn.stopS + pastM)
    const wx = p.worldPos.x - rightM * p.flatLeft.x
    const wz = p.worldPos.z - rightM * p.flatLeft.z
    return ground(wx, wz) - p.worldPos.y
  }
}

describe('penn-new-haven P0 road and crossing grade regressions', () => {
  it('keeps the Stamford frontage road (km 59.23) flat instead of rising into the I-95 ramp fill', () => {
    const sample = siteSampler(59220)
    const profile = [59190, 59210, 59228, 59245, 59250.5].map((p) => sample(p, -29))
    const spread = Math.max(...profile) - Math.min(...profile)
    expect(spread).toBeLessThan(2.5)
    expect(Math.max(...profile)).toBeLessThan(2.0)
  })

  it('extends New Rochelle overbridge 31242.5 past the parallel service road to its east abutment', () => {
    const penn = surveyedLines().find((l) => l.line.id === 'penn-new-haven')!
    const bridge = crossingsOf(penn.line.crossings).find((c) => c.kind === 'over' && Math.abs(c.points[c.mid].past - 31242.5) < 1)!
    expect(bridge.continuousDeck).toBe(true)
    expect(bridge.points[bridge.lo].lat).toBeGreaterThan(45)
    expect(Math.abs(siteSampler(31240)(31240, 21.5))).toBeLessThan(1.5)
  })

  it('keeps the Bronx Bruckner frontage road (km 17.17-17.19) graded without a sudden drop', () => {
    const sample = siteSampler(17185)
    const a = sample(17172, -21)
    const b = sample(17193, -20)
    expect(Math.abs(b - a)).toBeLessThan(1.5)
  })

  it('benches the Norwalk River west-bank parking loop (km 71.31-71.32) clear of the river cliff drop', () => {
    const sample = siteSampler(71312)
    const west = sample(71303, -19)
    const east = sample(71319.5, -20.5)
    expect(Math.abs(east - west)).toBeLessThan(2.5)
  })

  it('grades the East Norwalk townhome driveway (km 73.23-73.31) smoothly down from the overbridge', () => {
    const sample = siteSampler(73270)
    const pts = [73233.5, 73255, 73275, 73291, 73310.5].map((p) => sample(p, 23.5))
    for (let i = 1; i < pts.length; i++) {
      expect(pts[i - 1] - pts[i]).toBeGreaterThan(0.5)
      expect(pts[i - 1] - pts[i]).toBeLessThan(3.0)
    }
  })

  it('carries Playland Pkwy (km 41.68-41.69) cleanly over both Midland Ave and I-95 with real clearance', () => {
    const penn = surveyedLines().find((l) => l.line.id === 'penn-new-haven')!
    for (const mid of [41682.5, 41691.5]) {
      const bridge = crossingsOf(penn.line.crossings).find((c) => c.kind === 'over' && Math.abs(c.points[c.mid].past - mid) < 1)!
      expect(bridge.continuousDeck).toBe(true)
      const overI95 = bridge.points.filter((p) => p.lat <= -50 && p.lat >= -85)
      expect(overI95.length).toBeGreaterThanOrEqual(2)
      for (const p of overI95) {
        expect(p.h).toBeGreaterThan(5.0)
      }
    }
    const sample = siteSampler(41685)
    const midland = [41650, 41668, 41686, 41703].map((p) => sample(p, 26))
    for (const h of midland) expect(Math.abs(h)).toBeLessThan(1.5)
    expect(sample(41690, -68)).toBeLessThan(0.5)
  })
})
