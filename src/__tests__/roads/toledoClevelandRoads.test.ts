import { expect, it } from 'vitest'
import { GLOBAL_LEGS, getStationStopS } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { decodeCrossings } from '../../world/crossings'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { roadGround } from '../../world/stations/legRoads'

async function loadToledoCleveland(pastM = 133_590) {
  await loadScapes()
  const leg = GLOBAL_LEGS.find((l) => l.fromStationId === 'toledo')!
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

it('smooths the JFK Memorial Pkwy dual overbridges (km 133.59) with no DEM parapet dips', async () => {
  const { raw } = await loadToledoCleveland(133_590)
  const bridges = [133589.5, 133576.0].map((m) =>
    raw.find((c) => c.kind === 'over' && c.cls === 1 && Math.abs(c.points[c.mid].past - m) < 2)!
  )
  for (const b of bridges) {
    expect(b).toBeDefined()
    expect(maxSegmentGrade(b.points)).toBeLessThan(0.10)
    expect(b.points[b.mid].h).toBeGreaterThanOrEqual(6.8)
    expect(Math.max(...b.points.map((p) => p.h))).toBeLessThanOrEqual(7.2)
  }
})

it('smooths Yetter Road (km 63.14) and highway overbridge DEM notches across toledo-cleveland', async () => {
  const { raw } = await loadToledoCleveland(63_133)
  const yetter = raw.find((c) => c.kind === 'over' && c.cls === 6 && Math.abs(c.points[c.mid].past - 63133.5) < 3)!
  expect(yetter).toBeDefined()
  expect(maxSegmentGrade(yetter.points)).toBeLessThan(0.10)
  expect(yetter.points[yetter.mid].h).toBeGreaterThanOrEqual(6.8)

  for (const [mid, cls, maxG] of [
    [48767.5, 0, 0.12],
    [48790.0, 0, 0.12],
    [56441.5, 0, 0.12],
    [56475.0, 0, 0.16],
    [86033.0, 0, 0.12],
    [117588.0, 0, 0.12],
    [162532.5, 3, 0.12],
    [152620.5, 11, 0.12]
  ] as const) {
    const cx = raw.find((c) => c.kind === 'over' && c.cls === cls && Math.abs(c.points[c.mid].past - mid) < 3)!
    expect(cx, `over crossing ${mid} cls=${cls}`).toBeDefined()
    // Check inner deck + abutment notch zone (skipping outer embankment tapers)
    const from = Math.max(0, cx.lo - 3), to = Math.min(cx.points.length - 1, cx.hi + 3)
    expect(maxSegmentGrade(cx.points, from, to), `grade at ${mid}`).toBeLessThan(maxG)
  }
})

it('grades the underpass trench-lip bench at Elyria (km 131.75)', async () => {
  const { baseS } = await loadToledoCleveland(131_750)
  const sample = (pastM: number, rightM: number) => {
    const s = baseS + pastM
    const spline = new WorldSpline(s)
    spline.recenterOriginImmediate(s)
    const surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(s)
    const g = roadGround(surface)
    const { worldPos, flatLeft } = spline.sampleLocal(s)
    return g(worldPos.x - flatLeft.x * rightM, worldPos.z - flatLeft.z * rightM) - worldPos.y
  }
  // East River St approach ramp out of East Bridge St trench (km 131.75) stays <= 15%
  const y18 = sample(131_736.4, 18)
  const y56 = sample(131_748.0, 56)
  expect((y56 - y18) / Math.hypot(11.6, 38)).toBeLessThan(0.15)
}, 30_000)
