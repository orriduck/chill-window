import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR,
  QAQORTOQ_LOCKED_ANCHOR,
  QAQORTOQ_PRINS_CHRISTIAN_SUND_META,
  isValidSegmentPartition
} from '../../world/greenland/qaqortoqPrinsChristianSund'
import { isStationOpen } from '../../world/openStations'
import { GLOBAL_STATIONS } from '../../world/GlobalRailNetwork'

const line = JSON.parse(readFileSync('tools/station-refs/lines/qaqortoq-prins-christian-sund.json', 'utf8'))

describe('Qaqortoq -> Prins Christian Sund South Greenland corridor', () => {
  it('locks dry-land Qaqortoq anchor and shares PR #981 Prins Christian Sund anchor', () => {
    expect(QAQORTOQ_LOCKED_ANCHOR).toMatchObject({
      id: 'qaqortoq',
      lat: 60.7260431,
      lon: -46.0398853,
      railElevationM: 37.1,
      padElevationM: 27.1,
      railElevMslM: 37.1,
      padElevMslM: 27.1,
      geoidOffsetM: 34.77,
      travelBearingDeg: 115.0,
      iana: 'America/Nuuk',
      region: 'north-atlantic',
      enamelHex: '#245EAA',
      status: 'locked'
    })
    expect(QAQORTOQ_LOCKED_ANCHOR.railElevationM - QAQORTOQ_LOCKED_ANCHOR.padElevationM).toBeCloseTo(10.0, 3)

    // Matches locked Prins Christian Sund terrace from Greenland Draft PR #981 (refined MSL datum)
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
      region: 'north-atlantic'
    })

    // Both stations stay provisional / closed on main
    for (const id of ['qaqortoq', 'prins-christian-sund']) {
      const idx = GLOBAL_STATIONS.findIndex((s) => s.id === id)
      if (idx >= 0) expect(isStationOpen(idx)).toBe(false)
    }
  })

  it('has a valid contiguous fjord cliff tunnel/viaduct corridor profile with smooth grades, clean portals, and zero overlaps', () => {
    expect(line.legM).toBe(QAQORTOQ_PRINS_CHRISTIAN_SUND_META.legM)
    expect(line.legM).toBeGreaterThan(174_000)
    expect(line.legM).toBeLessThan(230_000)
    expect(line.peakGradePermille).toBeLessThanOrEqual(18.0)
    expect(line.nearGlaciers15km).toBeGreaterThan(150)
    expect(isValidSegmentPartition(line.segments, line.legM)).toBe(true)
    expect(line.segments.every((s: { gorgeCarve: boolean }) => s.gorgeCarve === false)).toBe(true)
    expect(line.profile[0][0]).toBe(0)
    expect(line.profile[0][1]).toBeCloseTo(QAQORTOQ_LOCKED_ANCHOR.lat, 5)
    expect(line.profile[0][2]).toBeCloseTo(QAQORTOQ_LOCKED_ANCHOR.lon, 5)
    expect(line.profile[0][4]).toBeCloseTo(QAQORTOQ_LOCKED_ANCHOR.railElevMslM, 2)
    expect(line.profile.at(-1)[0]).toBe(line.legM)
    expect(line.profile.at(-1)[1]).toBeCloseTo(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.lat, 5)
    expect(line.profile.at(-1)[2]).toBeCloseTo(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.lon, 5)
    expect(line.profile.at(-1)[4]).toBeCloseTo(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.railElevMslM, 2)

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
