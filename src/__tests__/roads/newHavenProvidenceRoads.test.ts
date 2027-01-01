import { describe, expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/new-haven-providence/crossings'
import { ROADS } from '../../generated/lines/new-haven-providence/roads'
import { decodeCrossings } from '../../world/crossings'
import { decodeRoads } from '../../world/stations/legRoads'

const crossings = decodeCrossings(CROSSINGS, (m) => m, true)
const town = decodeRoads(ROADS)

function findGrade(surveyM: number, latM: number) {
  const g = CROSSINGS.roadGrades?.find((row) => {
    for (let i = 2; i + 2 < row.length; i += 3) {
      if (Math.abs(row[i] - surveyM) <= 5 && Math.abs(row[i + 1] - latM) <= 5) return true
    }
    return false
  })
  expect(g, `expected roadGrades bench near surveyM=${surveyM}, lat=${latM}`).toBeDefined()
  return g!
}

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

describe('new-haven-providence Wave 3A P0 road-grade fixes', () => {
  it('keeps the full road and crossing network intact (zero deleted roads)', () => {
    expect(town.roads.length).toBeGreaterThanOrEqual(7800)
    expect(crossings.length).toBeGreaterThanOrEqual(180)
  })

  it('grades all 5 P0 overpass/underpass approaches smoothly outside the rail bed', () => {
    const sites: readonly [label: string, surveyM: number, latM: number, maxSlope: number][] = [
      ['P0-1 Tobey St -> 6/10 on-ramp (km 179.67)', 179659, 19.5, 0.08],
      ['P0-2 Dale Ave underpass NE cut (km 164.25)', 164211, 16, 0.19],
      ['P0-3 Broadway–Westminster service road (km 179.27)', 179262, 33, 0.19],
      ['P0-4 Montauk Ave -> Converse Place (km 79.63)', 79592.5, 19, 0.09],
      ['P0-5 Magnan Rd / Huntington Ave bench (km 177.42)', 177368, 33, 0.06],
    ]
    for (const [label, surveyM, latM, maxSlope] of sites) {
      const row = findGrade(surveyM, latM)
      const [flat, radius] = row
      expect(flat, `${label} flat >= 4 m`).toBeGreaterThanOrEqual(4)
      expect(radius, `${label} radius > flat`).toBeGreaterThan(flat)
      expect(maxSegmentSlope(row), `${label} slope <= ${maxSlope}`).toBeLessThanOrEqual(maxSlope)
      // All sample points stay on the right side of the rail bed (protected by crossings.ts)
      for (let i = 2; i + 2 < row.length; i += 3) {
        expect(Math.abs(row[i + 1]), `${label} lat >= 11.5 m`).toBeGreaterThanOrEqual(11.5)
      }
    }
  })

  it('keeps the Tobey St ramp radius clear of the parallel Route 6/10 Connector', () => {
    const tobey = findGrade(179659, 19.5)
    expect(tobey[1]).toBeLessThanOrEqual(11)
    expect(tobey[tobey.length - 2] + tobey[1]).toBeLessThanOrEqual(34)
  })
})
