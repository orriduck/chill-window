import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { realTrackLine, setRealTrackLine } from '../world/realTrack'
import { RING2_GRID_STEP_M, UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { WorldSpline } from '../world/WorldSpline'
import {
  STATION_KIT_GROUND_BELOW_RAIL_M,
  STATION_KIT_TERRAIN_OUTER_M,
  applyStationKitFlatten,
  decodeStationKitTerrain,
  sampleStationKitTerrain,
  stationTerrainRadius,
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

  it('uses the full Zurich disk through 10 km and a continuous skirt, preserving the yard and track grade', () => {
    const t = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/zurich-hb.terrain.json', 'utf8')))
    expect(stationTerrainRadius(t)).toBe(11_500)
    expect(sampleStationKitTerrain(t, 0, -9000)).toBeCloseTo(308.8, 1)
    expect(sampleStationKitTerrain(t, 9000, 0)).toBeCloseTo(179.1, 1)
    setStationKitTerrain('zurich-hb', t)
    const stop = () => ({ x: 0, y: 0.4, z: 0, fx: 1, fz: 0, lx: 0, lz: -1 })
    const at = (a: number, l: number, side = 300) => applyStationKitFlatten(-100, 0, side, 7.4, a, -l, stop)
    for (const radius of [5000, 7500, 9000, 9999, 10000]) {
      for (let i = 0; i < 72; i++) {
        const a = radius * Math.cos(i * Math.PI / 36)
        const l = radius * Math.sin(i * Math.PI / 36)
        expect(at(a, l)).toBeCloseTo(sampleStationKitTerrain(t, a, l), 6)
      }
    }
    // The nearest point on the curling departure is well beyond the radial limit.
    expect(applyStationKitFlatten(-100, 19656, 300, 7.4, -1975, 9292, stop)).toBeCloseTo(sampleStationKitTerrain(t, -1975, -9292))
    expect(at(0, 2100)).toBeCloseTo(7)
    expect(at(0, 9000, 60)).toBe(-100)
    expect(at(0, 10750)).toBeCloseTo((sampleStationKitTerrain(t, 0, 10750) - 100) / 2)
    expect(at(0, 11500)).toBe(-100)
    for (const r of [2100, 2800, 10000, 11500]) expect(Math.abs(at(0, r - 0.01) - at(0, r + 0.01))).toBeLessThan(0.05)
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
    const legacy = { cellM: 150, n, h: new Int16Array(n * n).fill(1234) }
    setStationKitTerrain('zurich-hb', legacy)
    expect(stationTerrainRadius(legacy)).toBe(9000)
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

  it.each(['sargans', 'innsbruck-hbf'])('matches preloaded ground after a same-anchor track replacement at %s', (id) => {
    const stopS = getStationStopS(getStationIndexById(id))
    const line = realTrackLine(id)
    const terrain = decodeStationKitTerrain(JSON.parse(readFileSync(`public/stations/${id}.terrain.json`, 'utf8')))
    expect(line).not.toBeNull()
    const spline = new WorldSpline(0)
    const surface = new UnifiedWorldSurface(spline)
    const board = () => {
      spline.rebaseToS(stopS)
      surface.syncActiveRingBounds({ focusS: stopS })
    }
    try {
      setStationKitTerrain(id, terrain)
      setRealTrackLine(id, null)
      board()
      setRealTrackLine(id, line)
      board()
      const reference = new WorldSpline(0)
      const ready = new UnifiedWorldSurface(reference)
      reference.rebaseToS(stopS)
      ready.syncActiveRingBounds({ focusS: stopS })
      // Compare a fixed grid on both sides of the track, including Ring C slopes.
      const grid = (s: UnifiedWorldSurface) => {
        const heights = []
        for (let x = -80; x <= 80; x += 8) {
          for (let z = -80; z <= 80; z += 8) {
            heights.push(s.sampleGridTriangleHeight(x * RING2_GRID_STEP_M, z * RING2_GRID_STEP_M, RING2_GRID_STEP_M).y)
          }
        }
        return heights
      }
      const expected = grid(ready)
      expect(grid(surface)).toEqual(expected)
      const cache = surface.swapCache(null)
      surface.swapCache(cache)
      surface.ensureCacheAround(stopS)
      expect(surface.swapCache(null)).toBe(cache)
    } finally {
      setStationKitTerrain(id, null)
      setRealTrackLine(id, line)
    }
  })
})
