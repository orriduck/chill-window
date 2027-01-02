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
      travelBearingDeg: 130.0,
      iana: 'America/Nuuk',
      region: 'north-atlantic',
      status: 'locked'
    })
    expect(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.railElevationM - PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.padElevationM).toBeCloseTo(10.0, 3)

    // Matches locked Skjoldungen terrace from Greenland Draft PR #979
    expect(SKJOLDUNGEN_LOCKED_ANCHOR).toMatchObject({
      id: 'skjoldungen-halt',
      lat: 63.22,
      lon: -41.4,
      railElevationM: 70.1,
      padElevationM: 60.1,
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

  it('has a valid contiguous fjord/headland corridor profile within grade limits', () => {
    expect(line.legM).toBe(PRINS_CHRISTIAN_SUND_SKJOLDUNGEN_META.legM)
    expect(line.legM).toBeGreaterThan(363_000)
    expect(line.peakGradePermille).toBeLessThanOrEqual(18.0)
    expect(line.nearGlaciers15km).toBeGreaterThan(150)
    expect(isValidSegmentPartition(line.segments, line.legM)).toBe(true)
    expect(line.segments.every((s: { gorgeCarve: boolean }) => s.gorgeCarve === false)).toBe(true)
    expect(line.profile[0][0]).toBe(0)
    expect(line.profile[0][1]).toBeCloseTo(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.lat, 5)
    expect(line.profile[0][2]).toBeCloseTo(PRINS_CHRISTIAN_SUND_LOCKED_ANCHOR.lon, 5)
    expect(line.profile.at(-1)[0]).toBe(line.legM)
    expect(line.profile.at(-1)[1]).toBeCloseTo(SKJOLDUNGEN_LOCKED_ANCHOR.lat, 5)
    expect(line.profile.at(-1)[2]).toBeCloseTo(SKJOLDUNGEN_LOCKED_ANCHOR.lon, 5)
  })
})
