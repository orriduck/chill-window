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
      travelBearingDeg: 115.0,
      iana: 'America/Nuuk',
      region: 'north-atlantic',
      enamelHex: '#245EAA',
      status: 'locked'
    })
    expect(QAQORTOQ_LOCKED_ANCHOR.railElevationM - QAQORTOQ_LOCKED_ANCHOR.padElevationM).toBeCloseTo(10.0, 3)

    // Matches locked Prins Christian Sund terrace from Greenland Draft PR #981
    expect(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR).toMatchObject({
      id: 'prins-christian-sund',
      lat: 60.0570577,
      lon: -43.1634052,
      railElevationM: 117.7,
      padElevationM: 107.7,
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

  it('has a valid contiguous fjord cliff tunnel/viaduct corridor profile within grade limits', () => {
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
    expect(line.profile[0][4]).toBeCloseTo(QAQORTOQ_LOCKED_ANCHOR.railElevationM, 1)
    expect(line.profile.at(-1)[0]).toBe(line.legM)
    expect(line.profile.at(-1)[1]).toBeCloseTo(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.lat, 5)
    expect(line.profile.at(-1)[2]).toBeCloseTo(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.lon, 5)
    expect(line.profile.at(-1)[4]).toBeCloseTo(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.railElevationM, 1)
  })
})
