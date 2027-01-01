import { describe, expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/rochester-syracuse/crossings'
import { ROADS } from '../../generated/lines/rochester-syracuse/roads'
import { GLOBAL_LEGS, getStationStopS } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { decodeCrossings } from '../../world/crossings'
import { decodeRoads } from '../../world/stations/legRoads'

const crossings = decodeCrossings(CROSSINGS, (m) => m, true)
const town = decodeRoads(ROADS)
const crossingAt = (metres: number) => crossings.find(c => c.points[c.mid].past === metres)!

function maxSegmentSlope(row: readonly number[]): number {
  let maxSlope = 0
  for (let i = 5; i + 2 < row.length; i += 3) {
    const dp = row[i] - row[i - 3]
    const dl = row[i + 1] - row[i - 2]
    const dh = row[i + 2] - row[i - 1]
    const d = Math.hypot(dp, dl)
    if (d > 0.1) maxSlope = Math.max(maxSlope, Math.abs(dh) / d)
  }
  return maxSlope
}

function maxCrossingSlope(points: readonly { past: number; lat: number; h: number }[]): number {
  let maxSlope = 0
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i].past - points[i - 1].past, points[i].lat - points[i - 1].lat)
    if (d > 0.1) maxSlope = Math.max(maxSlope, Math.abs(points[i].h - points[i - 1].h) / d)
  }
  return maxSlope
}

describe('rochester-syracuse Wave 4E P0/P1 repairs', () => {
  it('keeps the full road and crossing network intact (zero deleted roads)', () => {
    expect(town.roads.length).toBeGreaterThanOrEqual(3326)
    expect(crossings.filter(c => c.points[c.mid].past >= 1200)).toHaveLength(87)
    expect(crossings.filter(c => c.points[c.mid].past < 1200)).toHaveLength(4)
  })

  it('smooths Airport Road overbridge (km 119.735) so zero 13-14 m DSM spikes remain', () => {
    const airport = crossingAt(119735)
    expect(airport.kind).toBe('over')
    expect(airport.points[airport.mid].h).toBeCloseTo(7.0, 1)
    for (const p of airport.points) {
      expect(p.h).toBeLessThanOrEqual(7.1)
      expect(p.h).toBeGreaterThanOrEqual(2.4)
    }
    expect(maxCrossingSlope(airport.points)).toBeLessThanOrEqual(0.06)
  })

  it('removes single-vertex spikes from Glen Rd (km 8.54) and the underpass at km 13.82', () => {
    const glen = crossingAt(8542.5)
    expect(glen.kind).toBe('under')
    expect(glen.points[16].h).toBeCloseTo(-14.7, 1)
    expect(maxCrossingSlope(glen.points.slice(14, 19))).toBeLessThanOrEqual(0.28)

    const underpass = crossingAt(13823)
    expect(underpass.kind).toBe('under')
    expect(underpass.points[12].h).toBeCloseTo(-6.1, 1)
    expect(maxCrossingSlope(underpass.points.slice(10, 15))).toBeLessThanOrEqual(0.18)
  })

  it('keeps Seneca River trestle vergeGrades bench outside the inner rail bed', () => {
    expect(CROSSINGS.vergeGrades?.length).toBe(1)
    const row = CROSSINGS.vergeGrades![0]
    expect(row[0]).toBeGreaterThan(0)
    expect(row[1]).toBeGreaterThan(row[0])
    expect(row[2]).toBeLessThanOrEqual(81835)
    expect(row[row.length - 3]).toBeGreaterThanOrEqual(82375)
    for (let i = 2; i + 2 < row.length; i += 3) {
      expect(row[i + 1]).toBeLessThanOrEqual(-7.5)
    }
    expect(maxSegmentSlope(row)).toBeLessThanOrEqual(0.02)
  })

  it('keeps all roadGrades benches smooth and clear of the inner rail bed', () => {
    expect(CROSSINGS.roadGrades?.length).toBe(9)
    for (const row of CROSSINGS.roadGrades!) {
      expect(row[0]).toBeGreaterThan(0)
      expect(row[1]).toBeGreaterThan(row[0])
      expect(maxSegmentSlope(row)).toBeLessThanOrEqual(0.18)
      for (let i = 2; i + 2 < row.length; i += 3) {
        expect(Math.abs(row[i + 1])).toBeGreaterThanOrEqual(9.5)
      }
    }
    // Extended Seneca River east-bank bench (km 81.9), Warners Rd north approach (km 114.1), Old Preemption Rd climb (km 55.0).
    for (const anchor of [81917, 114119.5, 55000]) {
      expect(CROSSINGS.roadGrades!.some((row) => {
        for (let i = 2; i + 2 < row.length; i += 3) if (Math.abs(row[i] - anchor) < 1) return true
        return false
      })).toBe(true)
    }
  })

  it('loads measured curvature bends and avoids hairpin terrain seams at km 21.96-22.38, 33.22, 43.15, and 54.80', async () => {
    await loadScapes()
    const leg = GLOBAL_LEGS.find((l) => l.fromStationId === 'rochester')!
    const baseS = getStationStopS(leg.fromStationIndex + 1)
    const { line } = legLineAt(baseS + 54_800, 0)!
    expect(line.bends).toBeDefined()
    expect(line.bends!.stepM).toBe(20)
    expect(line.bends!.values.length).toBe(6419)

    const spline = new WorldSpline(baseS + 54_800)
    const surface = new UnifiedWorldSurface(spline)
    for (const km of [21.96, 22.376, 33.224, 43.152, 54.8]) {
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
          // Previously nearestS jumped 4.1-5.1 km across synthetic hairpin loops, creating 19-30 m cliffs.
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
