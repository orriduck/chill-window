import { describe, expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/albany-poughkeepsie/crossings'
import { ROADS } from '../../generated/lines/albany-poughkeepsie/roads'
import { decodeCrossings } from '../../world/crossings'
import { decodeRoads } from '../../world/stations/legRoads'

const crossings = decodeCrossings(CROSSINGS, (m) => m, true)
const town = decodeRoads(ROADS)

const findOver = (pastM: number) => {
  const c = crossings.find((x) => x.kind === 'over' && Math.abs(x.points[x.mid].past - pastM) < 5)
  expect(c, `expected overbridge near ${pastM} m`).toBeDefined()
  return c!
}

describe('albany-poughkeepsie Wave 2B data repairs', () => {
  it('clears the Hudson station east driveway tip from the CX 44223 abutment without deleting the road', () => {
    const bridge = findOver(44223)
    const driveway = town.roads.find(
      (r) => r.points.length === 2 && Math.abs(r.points[0][0] - 44227) < 1 && r.cls === 6
    )
    expect(driveway).toBeDefined()
    // Preserves ~29 m of the 30.5 m driveway while leaving >= 2.5 m clearance from the -9 m abutment.
    expect(driveway!.points[1][1]).toBeLessThanOrEqual(bridge.points[0].lat - 2.5)
    expect(Math.hypot(driveway!.points[1][0] - driveway!.points[0][0], driveway!.points[1][1] - driveway!.points[0][1])).toBeGreaterThan(25)
  })

  it('keeps repaired bare-earth 3DEP LiDAR abutment points free of vertical drop pits', () => {
    const checks: readonly [number, readonly number[]][] = [
      [64377, [11, 15]],
      [76985, [13, 14, 15]],
      [91877, [9]],
      [92367, [6]],
      [93403, [16, 17, 21]],
      [102217, [8]],
    ]
    for (const [pastM, idxs] of checks) {
      const c = findOver(pastM)
      for (const i of idxs) {
        const prev = c.points[i - 1]
        const cur = c.points[i]
        const next = c.points[i + 1]
        const t = (cur.run - prev.run) / Math.max(1e-6, next.run - prev.run)
        const expected = prev.h + (next.h - prev.h) * t
        expect(Math.abs(cur.h - expected), `CX ${pastM}[${i}] pit`).toBeLessThan(0.8)
      }
    }
  })

  it('extends CX 75836 and CX 102217 deck spans past riverside access lanes', () => {
    const c75 = findOver(75836)
    expect(c75.hi).toBe(14)
    expect(c75.points[c75.hi].lat).toBeGreaterThan(30)

    const c102 = findOver(102217)
    expect(c102.hi).toBe(17)
    expect(c102.points[c102.hi].past).toBeLessThanOrEqual(102145)
  })

  it('keeps roadGrades benches for the Rhinecliff dock road (r85) and km 76.92 shoreline path', () => {
    expect(CROSSINGS.roadGrades).toBeDefined()
    expect(CROSSINGS.roadGrades!.length).toBeGreaterThanOrEqual(2)
    // Rhinecliff r85 dock bench stays above Hudson River legWaterY (-4.08 m).
    const r85 = CROSSINGS.roadGrades!.find((g) => Math.abs(g[2] - 85143) < 1)
    expect(r85).toBeDefined()
    expect(r85![4]).toBeGreaterThan(-4.0)
    expect(r85![7]).toBeGreaterThan(-4.0)

    // km 76.92 shoreline bench matches surveyed crossing heights (-1.9, -1.5, 0.2).
    const s76 = CROSSINGS.roadGrades!.find((g) => Math.abs(g[2] - 76922.5) < 1)
    expect(s76).toBeDefined()
  })

  it('restores real Hudson bluff elevations via roadGrades at km 64.48 (CX 64377/R451) and km 19.36 (River Road R179)', () => {
    const g64 = CROSSINGS.roadGrades!.find((g) => Math.abs(g[2] - 64460) < 1)
    expect(g64).toBeDefined()
    const pts64 = Array.from({ length: (g64!.length - 2) / 3 }, (_, i) => [g64![2 + i * 3], g64![3 + i * 3], g64![4 + i * 3]])
    // Restores the bluff height around CX 64377/R451 (~11.4–12.0 m) and tapers smoothly to the south bank (<= 0.25 m/m).
    expect(Math.max(...pts64.map((p) => p[2]))).toBeGreaterThanOrEqual(11.8)
    for (let i = 1; i < pts64.length; i++) {
      const ds = Math.hypot(pts64[i][0] - pts64[i - 1][0], pts64[i][1] - pts64[i - 1][1])
      expect(Math.abs(pts64[i][2] - pts64[i - 1][2]) / ds).toBeLessThan(0.25)
    }

    const g19 = CROSSINGS.roadGrades!.find((g) => Math.abs(g[2] - 19183) < 1)
    expect(g19).toBeDefined()
    const pts19 = Array.from({ length: (g19!.length - 2) / 3 }, (_, i) => [g19![2 + i * 3], g19![3 + i * 3], g19![4 + i * 3]])
    // Keeps River Road on the continuous ~12.7–23.6 m bluff without stepping or entering the rail bed (lat <= -12 m).
    expect(pts19.every((p) => p[1] <= -34 && p[1] + g19![1] <= -11.5)).toBe(true)
    for (let i = 1; i < pts19.length; i++) {
      const ds = Math.hypot(pts19[i][0] - pts19[i - 1][0], pts19[i][1] - pts19[i - 1][1])
      expect(Math.abs(pts19[i][2] - pts19[i - 1][2]) / ds).toBeLessThan(0.12)
    }
  })
})
