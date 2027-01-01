import { expect, it } from 'vitest'
import { GLOBAL_LEGS, getStationStopS } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { decodeCrossings } from '../../world/crossings'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { roadGround } from '../../world/stations/legRoads'

async function loadSyrAlb(pastM = 100_000) {
  await loadScapes()
  const leg = GLOBAL_LEGS.find((l) => l.fromStationId === 'syracuse')!
  const baseS = getStationStopS(leg.fromStationIndex + 1)
  const { line, toGame } = legLineAt(baseS + pastM, 0)!
  const raw = decodeCrossings(line.crossings!, (m) => m)
  return { leg, baseS, line, toGame, raw }
}

const crossingAtMid = (raw: ReturnType<typeof decodeCrossings>, cls: number, mid: number) =>
  raw.find((c) => c.cls === cls && Math.abs(c.points[c.mid].past - mid) < 1)!

it('meets all three Ilion Central Ave Y-junction ramps at the same deck height', async () => {
  const { raw } = await loadSyrAlb()
  const ramps = [105504.5, 105520.0, 105533.5].map((m) => crossingAtMid(raw, 5, m))
  for (const lat of [132, 136.5]) {
    const hs = ramps.map((c) => c.points.find((p) => Math.abs(p.lat - lat) < 0.3)!.h)
    expect(Math.max(...hs) - Math.min(...hs)).toBeLessThan(0.15)
  }
  const mid = ramps[1].points.find((p) => Math.abs(p.lat + 68.5) < 0.3)!
  expect(mid.h).toBeGreaterThanOrEqual(7.8)
})

it('lands the St. Johnsville Bridge St overpass cleanly on the connecting road at lat=-134', async () => {
  const { raw } = await loadSyrAlb()
  const stj = crossingAtMid(raw, 4, 136360.0)
  const end = stj.points[stj.hi]
  expect(end.lat).toBeCloseTo(-134, 0)
  expect(end.h).toBeLessThanOrEqual(5.0)
  expect(end.h).toBeGreaterThanOrEqual(4.5)
})

it('removes underwater DEM voids on the Rome Erie Canal dual highway bridges', async () => {
  const { raw } = await loadSyrAlb()
  for (const mid of [64412.5, 64427.5]) {
    const bridge = crossingAtMid(raw, 1, mid)
    const minH = Math.min(...bridge.points.map((p) => p.h))
    expect(minH).toBeGreaterThan(2.0)
  }
})

it('grades the Mohawk Turnpike shoulder beside the Amsterdam ramp (km 186.249)', async () => {
  const { baseS } = await loadSyrAlb(186_233)
  const s = baseS + 186_233
  const spline = new WorldSpline(s)
  spline.recenterOriginImmediate(s)
  const surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(s)
  const g = roadGround(surface)
  const { worldPos, flatLeft } = spline.sampleLocal(s)
  // flatLeft points left, so negative values are right of the rail.
  const p = worldPos.clone().addScaledVector(flatLeft, 27)
  expect(g(p.x, p.z) - worldPos.y).toBeLessThan(1.5)
})

it('aligns the shared Utica overpass ramps and lifts the buried km 109.348 underpass approach', async () => {
  const { raw } = await loadSyrAlb()
  const r3 = crossingAtMid(raw, 3, 86783.5)
  const r5 = crossingAtMid(raw, 5, 86794.5)
  for (const lat of [-106.5, -115.5, -137.5]) {
    const a = r3.points.find((p) => Math.abs(p.lat - lat) < 0.3)!
    const b = r5.points.find((p) => Math.abs(p.lat - lat) < 0.3)!
    expect(Math.abs(a.h - b.h)).toBeLessThan(0.15)
  }
  const u = crossingAtMid(raw, 6, 109348.0)
  expect(u.points[0].h).toBeGreaterThanOrEqual(-1.2)
})
