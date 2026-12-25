import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadScapes } from '../../world/legScape'
import { departureProfile } from '../../world/railProfile'
import { surveyedSecondTrackDrop } from '../../world/surveyedRail'
import { rowsToCovers } from '../../world/stations/railEdges'
import { setStationKitTerrain, decodeStationKitTerrain } from '../../world/stations/stationKits'
import { RING0_ROW_STEP_S_M, UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { computeTunnelFactor, isCityCover, isSurveyedCover, WorldSpline } from '../../world/WorldSpline'

const ID = 'zurich-hb', FOLD_M = 32
const BORE_COLUMNS_M = [-4, 0, 4, 7.5], SINGLE_COLUMNS_M = [-4, 0, 4]

describe('mouths of a covered city cutting', () => {
  beforeAll(async () => {
    await loadScapes()
    setStationKitTerrain(ID, decodeStationKitTerrain(JSON.parse(readFileSync(`public/stations/${ID}.terrain.json`, 'utf8'))))
  })
  afterAll(() => setStationKitTerrain(ID, null))

  const ends = () => {
    const out: { s: number; dir: 1 | -1 }[] = []
    for (let s = 1_000; s < 12_000; s += 0.5) if (isSurveyedCover(s) !== isSurveyedCover(s + 0.5)) out.push({ s, dir: isSurveyedCover(s) ? -1 : 1 })
    return out
  }

  it('closes the ground one terrain row behind the headwall', () => {
    expect(ends().length).toBe(departureProfile(ID)!.tunnels.filter(([a, b]) => b - a >= 60 && a > 900 && b < 11_900).length * 2)
    for (const { s, dir } of ends()) {
      let portal = s
      while (computeTunnelFactor(portal) >= 0.45) portal -= dir * 0.1
      expect(isCityCover(portal)).toBe(true)
      expect((s - portal) * dir).toBeGreaterThan(3 + RING0_ROW_STEP_S_M)
      expect((s - portal) * dir).toBeLessThan(3 + 2 * RING0_ROW_STEP_S_M)
    }
  })

  it('keeps the ground out of the bore up to that row', () => {
    const spline = new WorldSpline(0), surface = new UnifiedWorldSurface(spline)
    for (const { s: end } of ends()) for (let s = Math.round((end - 40) / 6) * 6; s < end + 40; s += RING0_ROW_STEP_S_M) {
      const p = spline.sampleLocal(s)
      for (const lat of surveyedSecondTrackDrop(s) ? SINGLE_COLUMNS_M : BORE_COLUMNS_M) {
        const over = surface.evaluateCorridorPoint(p, lat).height - p.pos.y
        if (isSurveyedCover(s)) expect(over, `${s} m, ${lat} m`).toBeGreaterThan(6.4)
        else expect(over, `${s} m, ${lat} m`).toBeLessThan(-0.3)
      }
    }
  })

  it('runs the walls on to the headwall', () => {
    const covered = (past: number) => isSurveyedCover(FOLD_M + past)
    const rows = rowsToCovers(900, 6_000, covered)
    for (const { s } of ends()) expect(Math.min(...rows.filter((r) => !covered(r)).map((r) => Math.abs(r + FOLD_M - s)))).toBeLessThan(0.7)
  })
})
