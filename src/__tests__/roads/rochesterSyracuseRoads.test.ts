import { describe, expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/rochester-syracuse/crossings'
import { ROADS } from '../../generated/lines/rochester-syracuse/roads'
import { decodeCrossings } from '../../world/crossings'
import { decodeRoads } from '../../world/stations/legRoads'

const crossings = decodeCrossings(CROSSINGS, (m) => m, true)
const town = decodeRoads(ROADS)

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
    expect(crossings.length).toBe(87)
  })

  it('smooths Airport Road overbridge (c[79], km 119.71) so zero 13-14 m DSM spikes remain', () => {
    const airport = crossings[79]
    expect(airport.kind).toBe('over')
    expect(airport.points[airport.mid].h).toBeCloseTo(7.0, 1)
    for (const p of airport.points) {
      expect(p.h).toBeLessThanOrEqual(7.1)
      expect(p.h).toBeGreaterThanOrEqual(2.4)
    }
    expect(maxCrossingSlope(airport.points)).toBeLessThanOrEqual(0.06)
  })

  it('removes single-vertex spikes from Glen Rd (c[11], km 8.54) and c[17] (km 13.82)', () => {
    const glen = crossings[11]
    expect(glen.kind).toBe('under')
    expect(glen.points[16].h).toBeCloseTo(-14.7, 1)
    expect(maxCrossingSlope(glen.points.slice(14, 19))).toBeLessThanOrEqual(0.28)

    const c17 = crossings[17]
    expect(c17.kind).toBe('under')
    expect(c17.points[12].h).toBeCloseTo(-6.1, 1)
    expect(maxCrossingSlope(c17.points.slice(10, 15))).toBeLessThanOrEqual(0.18)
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
    expect(CROSSINGS.roadGrades?.length).toBe(7)
    for (const row of CROSSINGS.roadGrades!) {
      expect(row[0]).toBeGreaterThan(0)
      expect(row[1]).toBeGreaterThan(row[0])
      expect(maxSegmentSlope(row)).toBeLessThanOrEqual(0.18)
      for (let i = 2; i + 2 < row.length; i += 3) {
        expect(Math.abs(row[i + 1])).toBeGreaterThanOrEqual(9.5)
      }
    }
  })
})
