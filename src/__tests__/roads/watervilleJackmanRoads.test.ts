import { beforeAll, expect, it } from 'vitest'
import { GLOBAL_LEGS, getStationStopS } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { resetCrossings } from '../../world/crossings'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { buildTownRoad, decodeRoads, prepareRoadTileLayout, roadGround } from '../../world/stations/legRoads'
import { newAcc } from '../../world/stations/StationKitGeometry'
import { ROADS } from '../../generated/lines/waterville-me-jackman-me/roads'

let baseS = 0
let toGame: (m: number) => number
let spline: WorldSpline
let surface: UnifiedWorldSurface
let g: (x: number, z: number) => number

beforeAll(async () => {
  await loadScapes()
  resetCrossings()
  const leg = GLOBAL_LEGS.find((l) => l.fromStationId === 'waterville-me')!
  baseS = getStationStopS(leg.fromStationIndex + 1)
  const info = legLineAt(baseS + 50_000, 0)!
  toGame = info.toGame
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
  // flatLeft points left, so subtract rightM * flatLeft to step right.
  const p = worldPos.clone().addScaledVector(flatLeft, -rightM)
  return g(p.x, p.z) - worldPos.y
}

it('grades all eight steep level-crossing shoulders smoothly away from the rail', () => {
  const shoulders: readonly (readonly [number, number, number, number])[] = [
    [29245.5, -10, -20, 0.14],
    [29419.0, 12, 24, 0.14],
    [49129.5, -8, -17.5, 0.18],
    [49110.0, 13, 25, 0.14],
    [58686.5, -9, -17.5, 0.16],
    [89760.0, -8, -17.5, 0.14],
    [90213.5, 12.5, 21.5, 0.16],
    [137012.0, 12.5, 20.5, 0.14],
    [141820.0, 12.0, 16.0, 0.18]
  ]
  for (const [m, innerLat, outerLat, maxSlope] of shoulders) {
    const y0 = sampleRel(m, innerLat)
    const y1 = sampleRel(m, outerLat)
    expect(Math.abs(y0)).toBeLessThan(0.8)
    expect(Math.abs(y1 - y0) / Math.abs(outerLat - innerLat)).toBeLessThanOrEqual(maxSlope)
  }
})

it('seats road#1169 (km 97.62–98.18) on a climbable bench with no shoulder cliff', () => {
  const s = baseS + toGame(97_900)
  spline.recenterOriginImmediate(s)
  surface.ensureCacheAround(s)
  const r1169 = decodeRoads(ROADS, toGame).roads.find((r) => r.cls === 11 && r.from < 97_650 && r.to > 98_100)!
  expect(r1169).toBeDefined()
  const world = (past: number, lat: number) => {
    const { worldPos, flatLeft } = spline.sampleLocal(baseS + past)
    return { x: worldPos.x - flatLeft.x * lat, z: worldPos.z - flatLeft.z * lat }
  }
  const layout = prepareRoadTileLayout([r1169], world, g)
  buildTownRoad(newAcc(), r1169, world, g, { x: 0, y: 0, z: 0 }, -Infinity, undefined, layout)
  const rows = layout.laid.get(r1169)!.samples.filter((row) => row !== null)
  let maxSlope = 0
  let maxHang = 0
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i]
    const run = Math.hypot(b.x - a.x, b.z - a.z)
    if (run > 0.5) maxSlope = Math.max(maxSlope, Math.abs(b.left - a.left) / run)
    maxHang = Math.max(maxHang, b.left - g(b.x, b.z))
  }
  expect(maxSlope).toBeLessThan(0.25)
  expect(maxHang).toBeLessThan(4.5)
})

it('seats all five US-201 gorge benches close to the road grade', () => {
  const spots: readonly (readonly [number, number, number])[] = [
    [70067, -121, -28.3],
    [70327, -130, -29.1],
    [77697, -140, -28.7],
    [78668, -72, -36.6],
    [82002, -109, -38.9],
    [98666, -75, -20.2],
    [104171, -111, -23.3]
  ]
  for (const [m, lat, targetY] of spots) {
    const y = sampleRel(m, lat)
    expect(Math.abs(y - targetY)).toBeLessThan(2.5)
  }
})
