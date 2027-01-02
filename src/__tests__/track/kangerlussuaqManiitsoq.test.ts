import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  KANGERLUSSUAQ_LOCKED_ANCHOR,
  KANGERLUSSUAQ_MANIITSOQ_META,
  MANIITSOQ_LOCKED_ANCHOR,
  isValidSegmentPartition
} from '../../world/greenland/kangerlussuaqManiitsoq'

const line = JSON.parse(readFileSync('tools/station-refs/lines/kangerlussuaq-maniitsoq.json', 'utf8'))

function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number) {
  const p1 = (lat1 * Math.PI) / 180
  const p2 = (lat2 * Math.PI) / 180
  const dl = ((lon2 - lon1) * Math.PI) / 180
  const y = Math.sin(dl) * Math.cos(p2)
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

describe('Kangerlussuaq → Maniitsoq corridor alignment', () => {
  it('locks both shared station anchors and 180° endpoint tangents', () => {
    expect(KANGERLUSSUAQ_LOCKED_ANCHOR).toMatchObject({
      id: 'kangerlussuaq',
      lat: 67.0093174,
      lon: -50.6859802,
      railElevationM: 50.0,
      padElevationM: 40.0,
      travelBearingDeg: 180.0,
      returnBearingDeg: 0.0,
      iana: 'America/Nuuk'
    })
    expect(MANIITSOQ_LOCKED_ANCHOR).toMatchObject({
      id: 'maniitsoq',
      lat: 65.419308,
      lon: -52.901297,
      railElevationM: 85.0,
      padElevationM: 75.0,
      travelBearingDeg: 180.0,
      returnBearingDeg: 0.0,
      iana: 'America/Nuuk'
    })

    const prof = line.profile as [number, number, number, number, number][]
    expect(prof[0][1]).toBeCloseTo(KANGERLUSSUAQ_LOCKED_ANCHOR.lat, 5)
    expect(prof[0][2]).toBeCloseTo(KANGERLUSSUAQ_LOCKED_ANCHOR.lon, 5)
    expect(prof[0][4]).toBe(KANGERLUSSUAQ_LOCKED_ANCHOR.railElevationM)
    expect(prof.at(-1)![1]).toBeCloseTo(MANIITSOQ_LOCKED_ANCHOR.lat, 5)
    expect(prof.at(-1)![2]).toBeCloseTo(MANIITSOQ_LOCKED_ANCHOR.lon, 5)
    expect(prof.at(-1)![4]).toBe(MANIITSOQ_LOCKED_ANCHOR.railElevationM)

    const startBrg = bearingDeg(prof[0][1], prof[0][2], prof[1][1], prof[1][2])
    const endBrg = bearingDeg(prof.at(-2)![1], prof.at(-2)![2], prof.at(-1)![1], prof.at(-1)![2])
    expect(Math.abs(startBrg - 180)).toBeLessThan(1.0)
    expect(Math.abs(endBrg - 180)).toBeLessThan(1.0)
  })

  it('keeps the fjord-and-tunnel profile continuous and under the 18‰ grade limit', () => {
    expect(line.legM).toBe(KANGERLUSSUAQ_MANIITSOQ_META.legM)
    expect(line.legM).toBeGreaterThan(220_000)
    expect(line.legM).toBeLessThan(245_000)
    expect(isValidSegmentPartition(line.segments, line.legM)).toBe(true)

    const prof = line.profile as [number, number, number, number, number][]
    let maxGradePermille = 0
    for (let i = 1; i < prof.length; i++) {
      const ds = prof[i][0] - prof[i - 1][0]
      expect(ds).toBeGreaterThan(0)
      const gradePermille = (Math.abs(prof[i][4] - prof[i - 1][4]) / ds) * 1000
      if (gradePermille > maxGradePermille) maxGradePermille = gradePermille
    }
    expect(maxGradePermille).toBeLessThanOrEqual(18.0)
    expect(line.corridorStats.maxRailM).toBeLessThanOrEqual(580.0)
    expect(line.corridorStats.minRailM).toBeGreaterThanOrEqual(28.0)
  })
})
