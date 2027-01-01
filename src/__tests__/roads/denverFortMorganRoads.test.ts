import { describe, expect, it } from 'vitest'
import { GLOBAL_LEGS, getStationStopS } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { decodeCrossings } from '../../world/crossings'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { roadGround } from '../../world/stations/legRoads'

async function loadDenverFortMorgan(pastM = 25_960) {
  await loadScapes()
  const leg = GLOBAL_LEGS.find((l) => l.fromStationId === 'denver-union')!
  const baseS = getStationStopS(leg.fromStationIndex + 1)
  const { line } = legLineAt(baseS + pastM, 0)!
  const raw = decodeCrossings(line.crossings!, (m) => m)
  return { leg, baseS, line, raw }
}

const maxSegmentGrade = (pts: readonly { past: number; lat: number; h: number }[], from = 0, to = pts.length - 1) => {
  let maxG = 0
  for (let i = from + 1; i <= to; i++) {
    const a = pts[i - 1], b = pts[i]
    const d = Math.hypot(b.past - a.past, b.lat - a.lat)
    if (d > 0.5) maxG = Math.max(maxG, Math.abs(b.h - a.h) / d)
  }
  return maxG
}

function makeGroundSampler(baseS: number, pastM: number) {
  const s = baseS + pastM
  const spline = new WorldSpline(s)
  spline.recenterOriginImmediate(s)
  const surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(s)
  const g = roadGround(surface)
  return (p: number, rightM: number) => {
    const { worldPos, flatLeft } = spline.sampleLocal(baseS + p)
    return g(worldPos.x - flatLeft.x * rightM, worldPos.z - flatLeft.z * rightM) - worldPos.y
  }
}

describe('denver-union-fort-morgan P1 data fixes', () => {
  it('smooths County Rd 12 overpass (C#75, km 115.17) and opens both I-76 carriageways beneath', async () => {
    const { raw, baseS } = await loadDenverFortMorgan(115_175)
    const c75 = raw.find((c) => c.kind === 'over' && c.cls === 4 && Math.abs(c.points[c.mid].past - 115219.0) < 2)!
    expect(c75).toBeDefined()
    expect(maxSegmentGrade(c75.points)).toBeLessThan(0.14)
    // Open span clears rail and both I-76 carriageways (lat 29 to -128)
    expect(c75.points[c75.lo].lat).toBeGreaterThanOrEqual(28)
    expect(c75.points[c75.hi].lat).toBeLessThanOrEqual(-120)

    const sample = makeGroundSampler(baseS, 115_175)
    // I-76 WB (lat=-75) and I-76 EB (lat=-102) stay flat beneath the overpass (no dirt wall)
    expect(Math.abs(sample(115_176.5, -75) - sample(115_140, -75))).toBeLessThan(0.5)
    expect(Math.abs(sample(115_176.5, -102) - sample(115_140, -102))).toBeLessThan(0.8)
  }, 30_000)

  it('smooths Hudson level crossing embankment (C#53, km 48.43) and C#43/Cameron Dr (km 25.96)', async () => {
    const { raw, baseS } = await loadDenverFortMorgan(48_430)
    const c53 = raw.find((c) => c.kind === 'level' && c.cls === 9 && Math.abs(c.points[c.mid].past - 48441.5) < 2)!
    expect(c53).toBeDefined()
    expect(maxSegmentGrade(c53.points)).toBeLessThan(0.12)

    const c43 = raw.find((c) => c.kind === 'over' && c.cls === 5 && Math.abs(c.points[c.mid].past - 26041.0) < 2)!
    expect(c43).toBeDefined()
    expect(Math.max(...c43.points.map((p) => p.h))).toBeLessThanOrEqual(9.5)

    // Cameron Dr frontage road stays flat next to C#43 overbridge fill
    const sample = makeGroundSampler(baseS, 25_960)
    expect(Math.abs(sample(25_959.8, 32.0))).toBeLessThan(1.0)
    expect(Math.abs(sample(26_037.8, 32.5))).toBeLessThan(1.0)
  }, 30_000)

  it('provides verified water crossings beneath all 5 open-line rail bridges', async () => {
    const { raw } = await loadDenverFortMorgan(25_641)
    for (const [midPast, minHalfM] of [
      [6489.5, 5.5],
      [22961.5, 3.5],
      [25641.5, 7.5],
      [37491.0, 3.5],
      [101154.0, 2.5]
    ] as const) {
      const w = raw.find((c) => c.kind === 'water' && Math.abs(c.points[c.mid].past - midPast) < 2)
      expect(w, `water crossing at ${midPast}`).toBeDefined()
      expect(w!.halfM).toBeGreaterThanOrEqual(minHalfM)
      expect(w!.points[w!.mid].h).toBeLessThanOrEqual(-3.5)
    }
  })

  it('grades overpass/underpass approach benches smoothly at km 3.74, 5.04, 6.02, 7.87, and 22.76', async () => {
    const { baseS } = await loadDenverFortMorgan(6_020)
    const sample = (pastM: number, rightM: number) => makeGroundSampler(baseS, pastM)(pastM, rightM)

    // km 6.02: R#600..602 ramp out of C#12/C#13 underpass (previously 95% cliff)
    expect(Math.abs(sample(6020.5, -56.5) - sample(6013.5, -57.0)) / Math.hypot(7, 0.5)).toBeLessThan(0.15)
    // km 5.04: R#537..539 ramp out of C#11 underpass (previously 80% cliff)
    expect(Math.abs(sample(5044.0, 57.0) - sample(5037.5, 56.0)) / Math.hypot(6.5, 1.0)).toBeLessThan(0.15)
    // km 3.74: R#317..319 ramp out of C#6 underpass (previously 77% cliff)
    expect(Math.abs(sample(3741.0, -53.5) - sample(3738.5, -51.5)) / Math.hypot(2.5, 2.0)).toBeLessThan(0.20)
    // km 7.87: C#18 highway approach smoothly graded toward R#658 (previously 132% drop)
    expect(sample(7875.5, 139.5)).toBeGreaterThan(6.5)
    // km 22.76: C#37/C#38 north embankment supports the deck (previously 5.0 m in air)
    expect(sample(22761.0, 82.5)).toBeGreaterThan(6.0)
  }, 60_000)

  it('loads measured curvature bends and avoids hairpin terrain seams at km 61.7-67.5 and 86.5-92.7', async () => {
    const { baseS, line } = await loadDenverFortMorgan(64_500)
    expect(line.bends).toBeDefined()
    expect(line.bends!.stepM).toBe(20)
    expect(line.bends!.values.length).toBeGreaterThan(6000)

    const spline = new WorldSpline(baseS + 64_500)
    const surface = new UnifiedWorldSurface(spline)
    for (const km of [66.7, 67.38, 67.44, 67.5, 67.54, 92.11, 92.43, 92.53, 92.59, 92.66]) {
      const s = baseS + km * 1000
      spline.recenterOriginImmediate(s)
      surface.ensureCacheAround(s)
      const p = spline.sampleLocal(s)
      for (const side of [-1, 1]) {
        let prev: ReturnType<typeof surface.evaluateWorldSurface> | null = null
        for (let lat = 120; lat <= 600; lat += 16) {
          const hit = surface.evaluateWorldSurface(
            p.worldPos.x - p.flatLeft.x * lat * side,
            p.worldPos.z - p.flatLeft.z * lat * side
          )
          // Previously nearestS jumped ~5.15 km across a synthetic hairpin loop, creating 21-32 m cliffs.
          expect(Math.abs(hit.nearestS - s), `km ${km} lat ${lat * side}`).toBeLessThan(1000)
          if (prev) {
            expect(Math.abs(hit.height - prev.height), `jump at km ${km} lat ${lat * side}`).toBeLessThan(6.0)
          }
          prev = hit
        }
      }
    }
  }, 30_000)
})
