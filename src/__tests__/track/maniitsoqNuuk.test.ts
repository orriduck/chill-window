import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  MANIITSOQ_LOCKED_ANCHOR,
  MANIITSOQ_NUUK_META,
  NUUK_LOCKED_ANCHOR,
  isValidSegmentPartition
} from '../../world/greenland/maniitsoqNuuk'

const line = JSON.parse(readFileSync('tools/station-refs/lines/maniitsoq-nuuk-greenland.json', 'utf8'))

function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number) {
  const p1 = (lat1 * Math.PI) / 180
  const p2 = (lat2 * Math.PI) / 180
  const dl = ((lon2 - lon1) * Math.PI) / 180
  const y = Math.sin(dl) * Math.cos(p2)
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

describe('Maniitsoq → Nuuk corridor alignment', () => {
  it('locks both shared station anchors and 180° endpoint tangents', () => {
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
    expect(NUUK_LOCKED_ANCHOR).toMatchObject({
      id: 'nuuk-greenland',
      lat: 64.18,
      lon: -51.72,
      railElevationM: 24.0,
      padElevationM: 14.0,
      travelBearingDeg: 180.0,
      returnBearingDeg: 0.0,
      iana: 'America/Nuuk',
      region: 'north-atlantic'
    })

    const prof = line.profile as [number, number, number, number, number][]
    expect(prof[0][1]).toBeCloseTo(MANIITSOQ_LOCKED_ANCHOR.lat, 5)
    expect(prof[0][2]).toBeCloseTo(MANIITSOQ_LOCKED_ANCHOR.lon, 5)
    expect(prof[0][4]).toBe(MANIITSOQ_LOCKED_ANCHOR.railElevationM)
    expect(prof.at(-1)![1]).toBeCloseTo(NUUK_LOCKED_ANCHOR.lat, 5)
    expect(prof.at(-1)![2]).toBeCloseTo(NUUK_LOCKED_ANCHOR.lon, 5)
    expect(prof.at(-1)![4]).toBe(NUUK_LOCKED_ANCHOR.railElevationM)

    const startBrg = bearingDeg(prof[0][1], prof[0][2], prof[1][1], prof[1][2])
    const endBrg = bearingDeg(prof.at(-2)![1], prof.at(-2)![2], prof.at(-1)![1], prof.at(-1)![2])
    expect(Math.abs(startBrg - 180)).toBeLessThan(1.0)
    expect(Math.abs(endBrg - 180)).toBeLessThan(1.0)
  })

  it('keeps the fjord-viaduct-and-tunnel profile continuous and under the 18‰ grade limit', () => {
    expect(line.legM).toBe(MANIITSOQ_NUUK_META.legM)
    expect(line.legM).toBeGreaterThan(155_000)
    expect(line.legM).toBeLessThan(180_000)
    expect(isValidSegmentPartition(line.segments, line.legM)).toBe(true)

    const prof = line.profile as [number, number, number, number, number][]
    let maxGradePermille = 0
    const grades: number[] = []
    for (let i = 1; i < prof.length; i++) {
      const ds = prof[i][0] - prof[i - 1][0]
      expect(ds).toBeGreaterThan(0)
      expect(prof[i][3]).toBeGreaterThanOrEqual(0)
      const gradePermille = ((prof[i][4] - prof[i - 1][4]) / ds) * 1000
      grades.push(gradePermille)
      if (Math.abs(gradePermille) > maxGradePermille) maxGradePermille = Math.abs(gradePermille)
    }
    expect(grades.slice(0, 2).every((g) => Math.abs(g) < 0.01)).toBe(true)
    expect(grades.slice(-2).every((g) => Math.abs(g) < 0.01)).toBe(true)
    expect(maxGradePermille).toBeLessThanOrEqual(18.0)
    let maxDg = 0
    for (let i = 1; i < grades.length; i++) maxDg = Math.max(maxDg, Math.abs(grades[i] - grades[i - 1]))
    expect(maxDg).toBeLessThanOrEqual(5.0)

    const tuns = line.segments.filter((s: { kind: string }) => s.kind === 'tunnel')
    const vias = line.segments.filter((s: { kind: string }) => s.kind === 'viaduct')
    for (const t of tuns) {
      for (const b of vias) expect(Math.max(t.startM, b.startM) < Math.min(t.endM, b.endM)).toBe(false)
      const inTun = prof.filter(([s]) => s >= t.startM && s < t.endM)
      expect(inTun[0][3] - inTun[0][4]).toBeGreaterThanOrEqual(8.0)
      expect(inTun.at(-1)![3] - inTun.at(-1)![4]).toBeGreaterThanOrEqual(8.0)
    }

    expect(line.corridorStats.maxRailM).toBeLessThanOrEqual(580.0)
    expect(line.corridorStats.minRailM).toBeGreaterThanOrEqual(24.0)
  })
})
