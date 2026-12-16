import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { lyingSnowFraction, seasonalSnowLineM } from '../atmosphere/seasonalSnow'
import { GlobalClimateClock } from '../atmosphere/GlobalClimateClock'
import { GLOBAL_STATIONS, getGlobalStationById, sampleGlobalLocation } from '../world/GlobalRailNetwork'

const JAN_16 = 16
const JUN_21 = 172

describe('snow from real elevation and the season', () => {
  it('keeps Zürich and its real hills (Uetliberg 870 m) clear in summer and snows only above ~850 m in January', () => {
    const zurich = getGlobalStationById('zurich-hb')
    const summerLine = seasonalSnowLineM(zurich.climate, JUN_21)
    const winterLine = seasonalSnowLineM(zurich.climate, JAN_16)
    expect(summerLine).toBeGreaterThan(3000)
    expect(lyingSnowFraction(870, summerLine)).toBe(0)
    expect(winterLine).toBeGreaterThan(700)
    expect(winterLine).toBeLessThan(1000)
    expect(lyingSnowFraction(zurich.elevationM, winterLine)).toBe(0)
    expect(lyingSnowFraction(1500, winterLine)).toBe(1)
  })

  it('puts lying snow on cold stations in winter and takes it away in summer', () => {
    for (const id of ['harbin-west', 'whitehorse-depot', 'khabarovsk-1']) {
      const st = getGlobalStationById(id)
      expect(lyingSnowFraction(st.elevationM, seasonalSnowLineM(st.climate, JAN_16))).toBe(1)
      expect(lyingSnowFraction(st.elevationM, seasonalSnowLineM(st.climate, JUN_21))).toBe(0)
    }
  })

  it('has no summer lying snow at any station below 60° N and no winter snow at any subtropical sea-level stop', () => {
    for (const st of GLOBAL_STATIONS) {
      const summer = lyingSnowFraction(st.elevationM, seasonalSnowLineM(st.climate, JUN_21))
      if (Math.abs(st.latDeg) < 60) expect(summer, st.id).toBe(0)
      if (Math.abs(st.latDeg) < 32 && st.elevationM < 200) {
        expect(lyingSnowFraction(st.elevationM, seasonalSnowLineM(st.climate, JAN_16)), st.id).toBe(0)
      }
    }
  })

  it('drives the live snow cover from the date: Zürich in June stays clear even with snow weather picked', () => {
    const clock = new GlobalClimateClock({ seed: 5, clockProvider: () => Date.UTC(2026, 5, 21, 12) })
    const snap = clock.step(0, sampleGlobalLocation(1200))
    expect(snap.seasonSnow).toBe(0)
    expect(snap.dominantWeather).not.toBe('snow')
    expect(snap.snowCover).toBeLessThan(0.05)
  })

  it('reads ground snow from real elevation, not game world height, with no special case for kit stations', () => {
    const src = readFileSync('src/world/WorldStreamer.ts', 'utf8')
    expect(src).toContain('uSnowLineM')
    expect(src).toContain('uElevDatumM')
    expect(src).not.toContain('uKitTerrain')
    expect(src).not.toMatch(/snowBaseElev/)
  })
})
