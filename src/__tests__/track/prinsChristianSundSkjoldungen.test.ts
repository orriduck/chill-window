import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR,
  PRINS_CHRISTIAN_SUND_SKJOLDUNGEN_META,
  SKJOLDUNGEN_LOCKED_ANCHOR,
  isValidSegmentPartition
} from '../../world/greenland/prinsChristianSundSkjoldungen'
import { isStationOpen } from '../../world/openStations'
import { GLOBAL_STATIONS } from '../../world/GlobalRailNetwork'

const line = JSON.parse(readFileSync('tools/station-refs/lines/prins-christian-sund-skjoldungen.json', 'utf8'))

describe('Prins Christian Sund -> Skjoldungen SE Greenland corridor', () => {
  it('locks dry-land Prins Christian Sund anchor and shares PR #979 Skjoldungen anchor', () => {
    expect(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR).toMatchObject({
      id: 'prins-christian-sund',
      lat: 60.0570577,
      lon: -43.1634052,
      railElevationM: 117.7,
      padElevationM: 107.7,
      railElevMslM: 76.8,
      padElevMslM: 66.8,
      geoidOffsetM: 44.51,
      travelBearingDeg: 130.0,
      iana: 'America/Nuuk',
      region: 'north-atlantic',
      status: 'locked'
    })
    expect(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.railElevationM - PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.padElevationM).toBeCloseTo(10.0, 3)
    expect(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.railElevMslM - PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.padElevMslM).toBeCloseTo(10.0, 3)

    // Matches locked Skjoldungen terrace from Greenland Draft PR #979
    expect(SKJOLDUNGEN_LOCKED_ANCHOR).toMatchObject({
      id: 'skjoldungen-halt',
      lat: 63.22,
      lon: -41.4,
      railElevationM: 70.1,
      padElevationM: 60.1,
      railElevMslM: 29.6,
      padElevMslM: 19.6,
      geoidOffsetM: 40.5,
      travelBearingDeg: 45.0,
      iana: 'America/Nuuk',
      region: 'north-atlantic'
    })

    // Both stations stay provisional / closed on main
    for (const id of ['prins-christian-sund', 'skjoldungen-halt']) {
      const idx = GLOBAL_STATIONS.findIndex((s) => s.id === id)
      if (idx >= 0) expect(isStationOpen(idx)).toBe(false)
    }
  })

  it('has a valid contiguous fjord/headland corridor profile with smooth grades, clean portals, and zero overlaps', () => {
    expect(line.legM).toBe(PRINS_CHRISTIAN_SUND_SKJOLDUNGEN_META.legM)
    expect(line.legM).toBeGreaterThan(363_000)
    expect(line.peakGradePermille).toBeLessThanOrEqual(18.0)
    expect(line.nearGlaciers15km).toBeGreaterThan(150)
    expect(isValidSegmentPartition(line.segments, line.legM)).toBe(true)
    expect(line.segments.every((s: { gorgeCarve: boolean }) => s.gorgeCarve === false)).toBe(true)
    expect(line.profile[0][0]).toBe(0)
    expect(line.profile[0][1]).toBeCloseTo(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.lat, 5)
    expect(line.profile[0][2]).toBeCloseTo(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.lon, 5)
    expect(line.profile[0][4]).toBeCloseTo(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.railElevMslM, 2)
    expect(line.profile.at(-1)[0]).toBe(line.legM)
    expect(line.profile.at(-1)[1]).toBeCloseTo(SKJOLDUNGEN_LOCKED_ANCHOR.lat, 5)
    expect(line.profile.at(-1)[2]).toBeCloseTo(SKJOLDUNGEN_LOCKED_ANCHOR.lon, 5)
    expect(line.profile.at(-1)[4]).toBeCloseTo(SKJOLDUNGEN_LOCKED_ANCHOR.railElevMslM, 2)

    // Level station pads & smooth vertical curvature (no sudden +/-35‰ kinks)
    const prof = line.profile as [number, number, number, number, number][]
    const grades: number[] = []
    for (let i = 1; i < prof.length; i++) {
      grades.push(((prof[i][4] - prof[i - 1][4]) / (prof[i][0] - prof[i - 1][0])) * 1000)
    }
    expect(grades.slice(0, 2).every((g) => Math.abs(g) < 0.01)).toBe(true)
    expect(grades.slice(-2).every((g) => Math.abs(g) < 0.01)).toBe(true)
    expect(Math.max(...grades.map(Math.abs))).toBeLessThanOrEqual(18.0)
    let maxDg = 0
    for (let i = 1; i < grades.length; i++) {
      maxDg = Math.max(maxDg, Math.abs(grades[i] - grades[i - 1]))
    }
    expect(maxDg).toBeLessThanOrEqual(5.0)

    // Zero tunnel-viaduct overlaps & >= 8 m portal rock cover at every tunnel end
    const tuns = line.segments.filter((s: { kind: string }) => s.kind === 'tunnel')
    const vias = line.segments.filter((s: { kind: string }) => s.kind === 'viaduct')
    for (const t of tuns) {
      for (const b of vias) {
        expect(Math.max(t.startM, b.startM) < Math.min(t.endM, b.endM)).toBe(false)
      }
      const inTun = prof.filter(([s]) => s >= t.startM && s < t.endM)
      expect(inTun.length).toBeGreaterThanOrEqual(1)
      expect(inTun[0][3] - inTun[0][4]).toBeGreaterThanOrEqual(8.0)
      expect(inTun.at(-1)![3] - inTun.at(-1)![4]).toBeGreaterThanOrEqual(8.0)
    }
  })
})
