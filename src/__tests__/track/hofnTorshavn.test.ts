import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  FAROESE_HOUSE_LOOK,
  FAROESE_HOUSE_SRGB,
  HOFN_ANCHOR,
  HOFN_CLEARANCES_M,
  HOFN_ROAD_ACCESS,
  HOFN_TORSHAVN_BIOMES,
  HOFN_TORSHAVN_BORDER_CROSSING,
  HOFN_TORSHAVN_DIVE_PLAN,
  HOFN_TORSHAVN_GENERIC_PACING,
  HOFN_TORSHAVN_LENGTH_M,
  HOFN_TORSHAVN_PEAK_GRADE_PER_MILLE,
  LERWICK_HANDOFF_REF,
  TORSHAVN_ANCHOR,
  TORSHAVN_CLEARANCES_M,
  TORSHAVN_ROAD_ACCESS
} from '../../world/northAtlantic/hofnTorshavn'
import { BENDS } from '../../generated/lines/hofn-torshavn/bends'
import { BORDER_LOCAL_S, END_ELEV_M, LENGTH_M, PROFILE_CM, START_ELEV_M, STEP_M, SUBSEA_BORE } from '../../generated/lines/hofn-torshavn/profile'
import { SCAPE } from '../../generated/lines/hofn-torshavn/scape'

function decodeInt16Base64(b64: string): Int16Array {
  const buf = Buffer.from(b64, 'base64')
  return new Int16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2)
}

describe('NA-3 Höfn → Tórshavn Iceland–Faroe corridor', () => {
  it('locks verified dry-land anchors, bearings, timezones, and non-zero clearances', () => {
    expect(HOFN_ANCHOR).toMatchObject({
      id: 'hofn',
      lat: 64.2665,
      lon: -15.2006,
      railElevMslM: 8.0,
      padElevMslM: 3.2,
      travelBearingDeg: 165.0,
      platformSide: 'right',
      ianaTimeZone: 'Atlantic/Reykjavik',
      dryLandVerified: true
    })
    expect(TORSHAVN_ANCHOR).toMatchObject({
      id: 'torshavn',
      lat: 62.011256,
      lon: -6.758143,
      railElevMslM: 16.0,
      padElevMslM: 15.42,
      travelBearingDeg: 165.0,
      platformSide: 'left',
      ianaTimeZone: 'Atlantic/Faroe',
      dryLandVerified: true
    })
    expect(HOFN_CLEARANCES_M.coastM).toBeGreaterThan(30)
    expect(HOFN_CLEARANCES_M.buildingM).toBeGreaterThan(30)
    expect(TORSHAVN_CLEARANCES_M.coastM).toBeGreaterThan(30)
    expect(TORSHAVN_CLEARANCES_M.buildingM).toBeGreaterThan(30)
  })

  it('connects both station forecourts cleanly to real mapped streets (no isolated parking island)', () => {
    for (const access of [HOFN_ROAD_ACCESS, TORSHAVN_ROAD_ACCESS] as const) {
      expect(access.isolatedParkingIsland).toBe(false)
      expect(access.maxGradePct).toBeLessThanOrEqual(6.0)
      expect(access.targetOsmWayId).toMatch(/^way\/\d+$/)
    }
    const torStreets = JSON.parse(readFileSync('docs/landscape/stations/streets/torshavn.json', 'utf8'))
    expect(torStreets.joins.length).toBeGreaterThanOrEqual(1)
    const targetWayNum = Number(TORSHAVN_ROAD_ACCESS.targetOsmWayId.replace(/^way\//, ''))
    expect(torStreets.ways.some((w: number[]) => w[0] === targetWayNum)).toBe(true)
    expect(TORSHAVN_ROAD_ACCESS.targetStreetName).toBe('Yviri við Strond')
    expect(HOFN_ROAD_ACCESS.targetStreetName).toBe('Hafnarvegur')
  })

  it('applies early-dive ocean crossing pacing and pins IS↔FO border strictly inside the subsea tube', () => {
    const [v0, v1] = HOFN_TORSHAVN_GENERIC_PACING.viaductRangeInLeg
    const [t0, t1] = HOFN_TORSHAVN_GENERIC_PACING.tunnelRangeInLeg
    expect(v0).toBe(2000)
    expect(v1).toBeGreaterThan(v0)
    expect(v1).toBeLessThan(t0)
    expect(t0).toBeLessThanOrEqual(12_000)
    expect(t1).toBeGreaterThan(HOFN_TORSHAVN_LENGTH_M - 12_000)

    const d = HOFN_TORSHAVN_DIVE_PLAN
    expect(d.westTipM).toBeGreaterThan(9_000)
    expect(d.westTipM).toBeLessThan(11_000)
    expect(d.eastTipM).toBeGreaterThan(HOFN_TORSHAVN_LENGTH_M - 11_000)
    expect(d.westRings).toBe(d.eastRings)
    expect(HOFN_TORSHAVN_BORDER_CROSSING.style).toBe('subsea-tunnel')
    expect(HOFN_TORSHAVN_BORDER_CROSSING.uiPopup).toBe(false)
    expect(HOFN_TORSHAVN_BORDER_CROSSING.borderLocalS).toBeGreaterThan(d.westMouthM + 1000)
    expect(HOFN_TORSHAVN_BORDER_CROSSING.borderLocalS).toBeLessThan(d.eastMouthM - 1000)
    expect(BORDER_LOCAL_S).toBe(HOFN_TORSHAVN_BORDER_CROSSING.borderLocalS)
    expect(BORDER_LOCAL_S).toBeGreaterThan(SUBSEA_BORE[0])
    expect(BORDER_LOCAL_S).toBeLessThan(SUBSEA_BORE[1])
  })

  it('integrates profile.ts with zero drift, flat station pads, and <= 14‰ grade cap', () => {
    expect(LENGTH_M).toBe(HOFN_TORSHAVN_LENGTH_M)
    expect(STEP_M).toBe(100)
    expect(PROFILE_CM[0]).toBe(0)
    expect(PROFILE_CM[5]).toBe(0)
    expect(START_ELEV_M + (PROFILE_CM.at(-1) ?? 0) / 100).toBeCloseTo(END_ELEV_M, 2)
    let peakPm = 0
    for (let i = 1; i < PROFILE_CM.length; i++) {
      peakPm = Math.max(peakPm, Math.abs(PROFILE_CM[i] - PROFILE_CM[i - 1]) / 10)
    }
    expect(peakPm).toBeLessThanOrEqual(HOFN_TORSHAVN_PEAK_GRADE_PER_MILLE)
    // Station pads stay tangent in bends.ts
    for (let i = 0; i < 6; i++) {
      expect(BENDS[i]).toBe(0)
      expect(BENDS[BENDS.length - 1 - i]).toBe(0)
    }
    expect(SCAPE.stepM).toBe(200)
    expect(SCAPE.offsets.length).toBe(13)
    const cover = Uint8Array.from(atob(SCAPE.cover), (c) => c.charCodeAt(0))
    expect(cover.some((b) => (b & 7) > 0)).toBe(false)
    expect(cover.some((b) => (b & 32) !== 0)).toBe(true)
  })

  it('ships void-free Terrarium z10 MSL terrain grids and treeless Faroese palette + Lerwick handoff', () => {
    for (const [id, railM] of [
      ['hofn', 8.0],
      ['torshavn', 16.0]
    ] as const) {
      const grid = JSON.parse(readFileSync(`docs/landscape/stations/provisional/${id}.terrain.json`, 'utf8'))
      expect(grid.n).toBe(121)
      expect(grid.cellM).toBe(150)
      expect(grid.baseM).toBe(railM)
      expect(grid.voidsFixed).toBe(0)
      const h = decodeInt16Base64(grid.h)
      expect(h.length).toBe(121 * 121)
      const pack = JSON.parse(readFileSync(`docs/landscape/stations/provisional/${id}.json`, 'utf8'))
      expect(pack.trees).toEqual([])
      expect(pack.buildings.length).toBeGreaterThan(500)
    }

    expect(HOFN_TORSHAVN_BIOMES.faroeIslands.treeDensity).toBe(0)
    expect(HOFN_TORSHAVN_BIOMES.faroeIslands.broadleafTreesAllowed).toBe(false)
    expect(FAROESE_HOUSE_SRGB).toEqual(expect.arrayContaining(['#232629', '#B9382D', '#245EAA', '#D99B26', '#F2EFE9']))
    expect(FAROESE_HOUSE_LOOK.roofs.length).toBeGreaterThanOrEqual(3)

    expect(LERWICK_HANDOFF_REF).toMatchObject({
      draftPr: 983,
      id: 'lerwick',
      lat: 60.162,
      lon: -1.174,
      travelBearingDeg: 200.0,
      railElevMslM: 39.42
    })
  })
})
