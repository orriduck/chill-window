import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { WorldSpline } from '../world/WorldSpline'
import {
  STATION_KIT_GROUND_BELOW_RAIL_M,
  STATION_KIT_TERRAIN_OUTER_M,
  decodeStationKitTerrain,
  sampleStationKitTerrain,
  setStationKitTerrain
} from '../world/stations/stationKits'

describe('station kit terrain grid', () => {
  afterEach(() => setStationKitTerrain('zurich-hb', null))

  it('decodes the shipped Zurich grid to real relief (Uetliberg about 440 m above the stop)', () => {
    const t = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/zurich-hb.terrain.json', 'utf8')))
    expect(t.h.length).toBe(t.n * t.n)
    expect(sampleStationKitTerrain(t, 0, 0)).toBeCloseTo(0, 0)
    let max = -Infinity
    for (const v of t.h) max = Math.max(max, v / 10)
    expect(max).toBeGreaterThan(380)
    expect(max).toBeLessThan(520)
  })

  it('lays the grid away from the line and leaves the rail corridor and the far land alone', () => {
    const spline = new WorldSpline()
    const surface = new UnifiedWorldSurface(spline)
    const stopS = getStationStopS(getStationIndexById('zurich-hb'))
    const stop = spline.sampleLocal(stopS)
    const at = (left: number, along = 0) => {
      const p = spline.sampleLocal(stopS + along)
      return surface.evaluateWorldSurface(p.worldPos.x + p.flatLeft.x * left, p.worldPos.z + p.flatLeft.z * left).height
    }
    const before = { near: at(30, 4000), mid: at(5000), far: at(STATION_KIT_TERRAIN_OUTER_M + 800) }
    const n = 121
    setStationKitTerrain('zurich-hb', { cellM: 150, n, h: new Int16Array(n * n).fill(1234) })
    const fresh = new UnifiedWorldSurface(spline)
    const at2 = (left: number, along = 0) => {
      const p = spline.sampleLocal(stopS + along)
      return fresh.evaluateWorldSurface(p.worldPos.x + p.flatLeft.x * left, p.worldPos.z + p.flatLeft.z * left).height
    }
    expect(at2(5000)).toBeCloseTo(stop.worldPos.y - STATION_KIT_GROUND_BELOW_RAIL_M + 123.4, 1)
    expect(at2(30, 4000)).toBeCloseTo(before.near, 3)
    expect(at2(STATION_KIT_TERRAIN_OUTER_M + 800)).toBeCloseTo(before.far, 3)
    expect(Math.abs(at2(5000) - before.mid)).toBeGreaterThan(1)
  })
})
