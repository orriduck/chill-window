import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ENDPOINT_ROAD_CONNECTIONS,
  GREENLAND_ARCTIC_CLIMATE,
  GREENLAND_CLAPBOARD_PALETTE,
  NAMED_GLACIERS_15KM,
  PAAMIUT_HALL_CENTER_LAT_LON,
  PAAMIUT_LOCKED_ANCHOR,
  PAAMIUT_QAQORTOQ_META,
  PAAMIUT_QAQORTOQ_STATION_KIT,
  QAQORTOQ_HALL_CENTER_LAT_LON,
  QAQORTOQ_LOCKED_ANCHOR,
  isValidSegmentPartition
} from '../../world/greenland/paamiutQaqortoq'
import { GLOBAL_STATIONS } from '../../world/GlobalRailNetwork'
import { isStationOpen } from '../../world/openStations'

const line = JSON.parse(readFileSync('tools/station-refs/lines/paamiut-qaqortoq.json', 'utf8'))

function haversineM(a: readonly [number, number], b: readonly [number, number]): number {
  const R = 6_371_000
  const p1 = (a[0] * Math.PI) / 180
  const p2 = (b[0] * Math.PI) / 180
  const dp = p2 - p1
  const dl = ((b[1] - a[1]) * Math.PI) / 180
  const x = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, x)))
}

describe('Paamiut -> Qaqortoq SW Greenland final corridor (Segment 8/8)', () => {
  it('shares exact locked anchors from PR #985 (Paamiut) and PR #984 (Qaqortoq) and opens both', () => {
    expect(PAAMIUT_LOCKED_ANCHOR).toMatchObject({
      id: 'paamiut',
      lat: 61.9934685,
      lon: -49.6503634,
      railElevationM: 32.0,
      padElevationM: 22.0,
      travelBearingDeg: 145.0,
      platformSide: -1,
      iana: 'America/Nuuk',
      region: 'north-atlantic',
      enamelHex: '#50816B',
      status: 'locked'
    })
    expect(haversineM(PAAMIUT_HALL_CENTER_LAT_LON, [PAAMIUT_LOCKED_ANCHOR.lat, PAAMIUT_LOCKED_ANCHOR.lon])).toBeCloseTo(94.0, 0)
    expect(PAAMIUT_LOCKED_ANCHOR.railElevationM - PAAMIUT_LOCKED_ANCHOR.padElevationM).toBeCloseTo(10.0, 3)

    expect(QAQORTOQ_LOCKED_ANCHOR).toMatchObject({
      id: 'qaqortoq',
      lat: 60.7260431,
      lon: -46.0398853,
      railElevationM: 37.1,
      padElevationM: 27.1,
      travelBearingDeg: 115.0,
      returnBearingDeg: 295.0,
      platformSide: -1,
      iana: 'America/Nuuk',
      region: 'north-atlantic',
      enamelHex: '#245EAA',
      status: 'locked'
    })
    expect(haversineM(QAQORTOQ_HALL_CENTER_LAT_LON, [QAQORTOQ_LOCKED_ANCHOR.lat, QAQORTOQ_LOCKED_ANCHOR.lon])).toBeCloseTo(94.0, 0)
    expect(QAQORTOQ_LOCKED_ANCHOR.railElevationM - QAQORTOQ_LOCKED_ANCHOR.padElevationM).toBeCloseTo(10.0, 3)

    for (const id of ['paamiut', 'qaqortoq']) {
      const idx = GLOBAL_STATIONS.findIndex((s) => s.id === id)
      expect(idx).toBeGreaterThanOrEqual(0)
      expect(isStationOpen(idx)).toBe(true)
    }
  })

  it('has a valid contiguous SW Greenland fjord corridor profile within grade limits and clear of settlements', () => {
    expect(line.legM).toBe(PAAMIUT_QAQORTOQ_META.legM)
    expect(line.legM).toBeGreaterThan(238_000)
    expect(line.legM).toBeLessThan(295_000)
    expect(line.peakGradePermille).toBeLessThanOrEqual(18.0)
    expect(line.nearGlaciers15km).toBe(PAAMIUT_QAQORTOQ_META.nearGlaciers15km)
    expect(line.namedGlaciers15km).toEqual([...NAMED_GLACIERS_15KM])
    expect(isValidSegmentPartition(line.segments, line.legM)).toBe(true)
    expect(line.segments.every((s: { gorgeCarve: boolean }) => s.gorgeCarve === false)).toBe(true)

    expect(line.profile[0][0]).toBe(0)
    expect(line.profile[0][1]).toBeCloseTo(PAAMIUT_LOCKED_ANCHOR.lat, 5)
    expect(line.profile[0][2]).toBeCloseTo(PAAMIUT_LOCKED_ANCHOR.lon, 5)
    expect(line.profile[0][4]).toBeCloseTo(PAAMIUT_LOCKED_ANCHOR.railElevationM, 1)

    expect(line.profile.at(-1)[0]).toBe(line.legM)
    expect(line.profile.at(-1)[1]).toBeCloseTo(QAQORTOQ_LOCKED_ANCHOR.lat, 5)
    expect(line.profile.at(-1)[2]).toBeCloseTo(QAQORTOQ_LOCKED_ANCHOR.lon, 5)
    expect(line.profile.at(-1)[4]).toBeCloseTo(QAQORTOQ_LOCKED_ANCHOR.railElevationM, 1)

    // Level station pads, smooth vertical curvature, zero overlaps, >= 8 m portal rock cover
    const prof = line.profile as [number, number, number, number, number][]
    const grades: number[] = []
    for (let i = 1; i < prof.length; i++) {
      grades.push(((prof[i][4] - prof[i - 1][4]) / (prof[i][0] - prof[i - 1][0])) * 1000)
      expect(prof[i][3]).toBeGreaterThanOrEqual(0)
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

  it('enforces read-only Greenland station kit, treeless high-Arctic climate, clapboard palette and town roads', () => {
    const bytes = readFileSync('public' + PAAMIUT_QAQORTOQ_STATION_KIT.modelUrl.split('?')[0])
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8)
    expect(hash).toBe(PAAMIUT_QAQORTOQ_STATION_KIT.expectedSha256Prefix)
    expect(PAAMIUT_QAQORTOQ_STATION_KIT.enamelMaterialName).toBe('CoastalEnamel')

    expect(GREENLAND_ARCTIC_CLIMATE.profile).toBe('greenland-arctic')
    expect(GREENLAND_ARCTIC_CLIMATE.treeDensity).toBe(0)
    expect(GREENLAND_ARCTIC_CLIMATE.woodlandAffinity).toBe(0)
    expect(GREENLAND_ARCTIC_CLIMATE.broadleafTreesAllowed).toBe(false)
    expect(GREENLAND_ARCTIC_CLIMATE.lushLawnAllowed).toBe(false)
    expect(line.osmTagCountsInBbox.wood).toBe(0)
    expect(line.osmTagCountsInBbox.forest).toBe(0)

    expect(GREENLAND_CLAPBOARD_PALETTE).toEqual([
      '#B9382D', '#E89D1C', '#245EAA', '#287F99', '#50816B', '#F2EFE9'
    ])
    expect(ENDPOINT_ROAD_CONNECTIONS.paamiut.osmWay).toBe('way/182082469')
    expect(ENDPOINT_ROAD_CONNECTIONS.qaqortoq.osmWay).toBe('way/1203464259')
  })
})
