import { beforeAll, expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/sargans-innsbruck/crossings'
import { ROADS } from '../../generated/lines/sargans-innsbruck/roads'
import { GLOBAL_LEGS, getStationStopS } from '../../world/GlobalRailNetwork'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { decodeCrossings, resetCrossings } from '../../world/crossings'
import { legLineAt, loadScapes } from '../../world/legScape'
import { decodeRoads, roadGround } from '../../world/stations/legRoads'

let baseS = 0
let toGame: (m: number) => number
let spline: WorldSpline
let surface: UnifiedWorldSurface
let g: (x: number, z: number) => number

beforeAll(async () => {
  await loadScapes()
  resetCrossings()
  const leg = GLOBAL_LEGS.find((l) => l.fromStationId === 'sargans')!
  baseS = getStationStopS(leg.fromStationIndex + 1)
  toGame = legLineAt(baseS + 50_000, 0)!.toGame
  spline = new WorldSpline(baseS + 50_000)
  spline.recenterOriginImmediate(baseS + 50_000)
  surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(baseS + 50_000)
  g = roadGround(surface)
})

function sampleRel(surveyM: number, rightM: number): number {
  const s = baseS + toGame(surveyM)
  spline.recenterOriginImmediate(s)
  surface.ensureCacheAround(s)
  const { worldPos, flatLeft } = spline.sampleLocal(s)
  const p = worldPos.clone().addScaledVector(flatLeft, -rightM)
  return g(p.x, p.z) - worldPos.y
}

it('keeps the A12 ramp on one deck across the railway and the Inn to the north bank', () => {
  const bridge = decodeCrossings(CROSSINGS).find(c => c.points[c.mid].past === 143624)!
  const deck = bridge.points.slice(bridge.lo, bridge.hi + 1)
  // The mapped bridge is about 363 m long. A split at the river left an abutment in the road.
  expect(deck.at(-1)!.run - deck[0].run).toBeGreaterThan(340)
  for (let i = 1; i < deck.length; i++) {
    const a = deck[i - 1], b = deck[i]
    expect(Math.abs(b.h - a.h) / (b.run - a.run)).toBeLessThan(0.08)
  }
})

it('keeps parallel streets level across narrow stream-culvert bridges', () => {
  const culverts: readonly (readonly [number, number, number, number])[] = [
    [10142, 10185, 14, -0.1],
    [13922, 13972, 14, -0.7],
    [128735, 128775, 14, 0.0],
    [159022, 159062, -13.5, -0.9]
  ]
  for (const [startM, endM, rightM, targetY] of culverts) {
    const ys = [startM, (startM + endM) * 0.5, endM].map((m) => sampleRel(m, rightM))
    for (const y of ys) expect(Math.abs(y - targetY)).toBeLessThan(1.0)
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1.0)
  }
})

it('keeps B197 bridged over the open underpass loop at St. Anton and parallel shoulders smoothly graded', () => {
  // B197 (Arlbergstraße) bridges over under:c5 while leaving the paved underpass open underneath.
  const b197 = decodeRoads(ROADS).roads.find((r) => r.cls === 2 && Math.abs(r.from - 94041.5) < 1 && Math.abs(r.to - 94120.5) < 1)
  expect(b197?.bridge).toBe(true)
  expect(sampleRel(94075, -12.5)).toBeLessThan(-4.5)
  for (const m of [94035, 94115]) {
    expect(Math.abs(sampleRel(m, -13) - 0.3)).toBeLessThan(0.8)
  }
  // Parallel street shoulders at km 28.83, 29.37..29.48, 65.05, 125.30, and 165.45 grade without vertical drops.
  const ramps: readonly (readonly [number, number, number, number, number])[] = [
    [28829, 14, 28859, 29.5, 0.25],
    [29372, -11.5, 29421, -11.5, 0.12],
    [65010, -9, 65085, -9, 0.12],
    [125290, 14.5, 125355, 14.5, 0.12]
  ]
  for (const [m0, l0, m1, l1, maxSlope] of ramps) {
    const run = Math.hypot(m1 - m0, l1 - l0)
    expect(Math.abs(sampleRel(m1, l1) - sampleRel(m0, l0)) / run).toBeLessThanOrEqual(maxSlope)
  }
  expect(Math.abs(sampleRel(165482, 18) - -4.6)).toBeLessThan(0.8)
  expect(Math.abs(sampleRel(165482, 34) - -0.2)).toBeLessThan(0.8)
})
