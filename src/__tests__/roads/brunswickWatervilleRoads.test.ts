import { describe, expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/brunswick-waterville-me/crossings'
import { ROADS } from '../../generated/lines/brunswick-waterville-me/roads'
import { decodeCrossings } from '../../world/crossings'
import { GLOBAL_LEGS, getStationStopS } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { decodeRoads, roadGround } from '../../world/stations/legRoads'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'

const crossings = decodeCrossings(CROSSINGS, (m) => m, true)
const town = decodeRoads(ROADS)

const findCrossing = (kind: 'level' | 'under', dataM: number) => {
  const c = crossings.find((x) => x.kind === kind && Math.abs(x.points[x.mid].past - dataM) < 5)
  expect(c, `expected ${kind} crossing near ${dataM} m`).toBeDefined()
  return c!
}

describe('brunswick-waterville-me Wave 4C data repairs', () => {
  it('closes the 28 m Grand Street / Birchwood Road corner gap at km 51.54', () => {
    const west = town.roads.find((r) => r.points.some(([p, l]) => Math.hypot(p - 51529.0, l + 250.5) < 1) && r.to < 51540)
    const east = town.roads.find((r) => r.points.some(([p, l]) => Math.hypot(p - 51556.5, l + 256.5) < 1) && r.from > 51550)
    const link = town.roads.find(
      (r) =>
        r.cls === 6 &&
        Math.hypot(r.points[0][0] - 51528.97, r.points[0][1] + 250.5) < 0.2 &&
        Math.hypot(r.points[r.points.length - 1][0] - 51556.46, r.points[r.points.length - 1][1] + 256.5) < 0.2
    )
    expect(west).toBeDefined()
    expect(east).toBeDefined()
    expect(link).toBeDefined()
  })

  it('keeps the cx 60220.5 west apron ramp gentle instead of dropping 2.7 m to the rail panel', () => {
    const cx = findCrossing('level', 60220.5)
    const p6 = cx.points[6]
    const p7 = cx.points[7]
    const run = Math.hypot(p7.past - p6.past, p7.lat - p6.lat)
    expect(Math.abs(p7.h - p6.h) / run).toBeLessThan(0.08)
  })

  it('eases the cx 49958.5 Hallowell east apron without moving its west approach', () => {
    const cx = findCrossing('level', 49958.5)
    expect(cx.points[4].h).toBeCloseTo(-2.2, 1)
    expect(cx.points[10].h).toBeCloseTo(11.3, 1)
    expect(cx.points[11].h).toBeCloseTo(13.2, 1)
  })

  it('benches the cx 54071.5 Augusta underpass east verge so the road does not climb the rail shoulder', () => {
    expect(CROSSINGS.vergeGrades).toBeDefined()
    const bench = CROSSINGS.vergeGrades!.find((g) => Math.abs(g[2] - 54032.0) < 1)
    expect(bench).toBeDefined()
    expect(bench![4]).toBeCloseTo(-4.7, 1)
    expect(bench![7]).toBeCloseTo(-4.7, 1)
  })

  it('benches the Station Hill Road dead-end approach at km 71.96 so it stays on the hillside', async () => {
    expect(CROSSINGS.roadGrades).toBeDefined()
    const bench = CROSSINGS.roadGrades!.find((g) => Math.abs(g[2] - 71945.0) < 1)
    expect(bench).toBeDefined()

    await loadScapes()
    const leg = GLOBAL_LEGS.find((l) => l.fromStationId === 'brunswick')!
    const baseS = getStationStopS(leg.fromStationIndex + 1)
    const spline = new WorldSpline(baseS + 71959)
    spline.recenterOriginImmediate(baseS + 71959)
    const surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(baseS + 71959)
    const ground = roadGround(surface)

    const sampleAt = (pastM: number, rightM: number) => {
      const { worldPos, flatLeft } = spline.sampleLocal(baseS + pastM)
      const p = worldPos.clone().addScaledVector(flatLeft, -rightM)
      return ground(p.x, p.z) - worldPos.y
    }

    // Keep the last 14 m climb from r=14.5 m to r=29.0 m below the 24 % hillside threshold
    // in smoothLockedVerticalProfile so the road is not lifted into a 58 % cliff.
    const hEnd = sampleAt(71958.9, 14.5)
    const hMid = sampleAt(71963.7, 21.8)
    const hTop = sampleAt(71968.4, 29.0)
    const run = Math.hypot(71968.4 - 71958.9, 29.0 - 14.5)
    expect(Math.abs(hMid - hEnd) / (run * 0.5)).toBeLessThan(0.24)
    expect(Math.abs(hTop - hMid) / (run * 0.5)).toBeLessThan(0.24)
    expect(Math.abs(hTop - hEnd) / run).toBeLessThan(0.24)
  })
})
