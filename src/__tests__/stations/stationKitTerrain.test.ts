import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { realTrackLine, setRealTrackLine } from '../../world/realTrack'
import { RING2_GRID_STEP_M, UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import {
  STATION_KIT_GROUND_BELOW_RAIL_M,
  STATION_KIT_LOAD_M,
  STATION_KIT_TERRAIN_OUTER_M,
  decodeStationKitTerrain,
  stationKitInActiveRange,
  stationTerrainRadius,
  setStationKitTerrain
} from '../../world/stations/stationKits'
import { kitWater } from '../../world/stations/StationKitGeometry'
import { loadScapes } from '../../world/legScape'

describe('station kit terrain grid', () => {
  afterEach(() => setStationKitTerrain('zurich-hb', null))

  it('keeps the approach to Jackman on the shore of Long Pond', async () => {
    await loadScapes()
    const water = kitWater(JSON.parse(readFileSync('public/stations/jackman-me.json', 'utf8')))
    const stopS = getStationStopS(getStationIndexById('jackman-me'))
    const spline = new WorldSpline(stopS)
    const stop = spline.sampleLocal(stopS)
    const forward = stop.tangent.clone().setY(0).normalize()
    for (let m = 7_000; m <= 10_500; m += 10) {
      const d = spline.sampleLocal(stopS - m).worldPos.clone().sub(stop.worldPos)
      for (const side of [-6, 0, 6]) {
        expect(water.contains(d.dot(forward), d.dot(stop.flatLeft) + side), `${m} m before the stop`).toBe(false)
      }
    }
    // Cottage lots on the outside of the bend must stay on dry land.
    for (const [a, l] of [[-8949, 1608], [-8799, 1693], [-8744, 1735], [-8700, 1740]]) {
      expect(water.contains(a, l)).toBe(false)
    }
    expect(water.contains(-8664, 1400)).toBe(true)
  }, 30_000)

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

  it('does not let a 10 km station kit pull open-line terrain into Lake Erie when a measured leg curves back within 10 km', async () => {
    await loadScapes()
    const clevS = getStationStopS(getStationIndexById('cleveland'))
    const erieS = getStationStopS(getStationIndexById('erie'))
    const clevTerrain = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/cleveland.terrain.json', 'utf8')))
    const erieTerrain = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/erie.terrain.json', 'utf8')))
    try {
      setStationKitTerrain('cleveland', clevTerrain)
      setStationKitTerrain('erie', erieTerrain)
      expect(stationKitInActiveRange('cleveland', clevS, clevS + 20_000, STATION_KIT_LOAD_M)).toBe(false)
      expect(stationKitInActiveRange('erie', erieS, erieS - 17_275, STATION_KIT_LOAD_M)).toBe(false)
      const spline = new WorldSpline()
      const surface = new UnifiedWorldSurface(spline)
      for (const s of [clevS + 20_000, clevS + 135_000]) {
        spline.rebaseToS(s)
        surface.syncActiveRingBounds({ focusS: s })
        const p = spline.sampleLocal(s)
        const gL = surface.evaluateWorldSurface(p.worldPos.x + p.flatLeft.x * 50, p.worldPos.z + p.flatLeft.z * 50).height
        const gR = surface.evaluateWorldSurface(p.worldPos.x - p.flatLeft.x * 50, p.worldPos.z - p.flatLeft.z * 50).height
        expect(gL).toBeGreaterThan(p.worldPos.y - 5)
        expect(gR).toBeGreaterThan(p.worldPos.y - 5)
      }
    } finally {
      setStationKitTerrain('cleveland', null)
      setStationKitTerrain('erie', null)
    }
  })

  it('keeps both Albany neighbourhoods at street level when returning from a distant stop', async () => {
    await loadScapes()
    const id = 'albany-rensselaer'
    const stop = getStationStopS(getStationIndexById(id))
    const terrain = decodeStationKitTerrain(JSON.parse(readFileSync(`public/stations/${id}.terrain.json`, 'utf8')))
    const spline = new WorldSpline()
    const surface = new UnifiedWorldSurface(spline)
    const streetLevels = () => {
      surface.ensureCacheAround(stop)
      const { worldPos, flatLeft } = spline.sampleLocal(stop)
      return [-360, -175, 160, 320].map(left => {
        const p = worldPos.clone().addScaledVector(flatLeft, left)
        return surface.sampleTerrainHeight(p.x, p.z) - p.y
      })
    }
    try {
      setStationKitTerrain(id, terrain)
      // Approach from outside the station, then return with a different world origin.
      spline.rebaseToS(stop - 3_000)
      const before = streetLevels()
      spline.sampleLocal(getStationStopS(getStationIndexById('new-haven-union')))
      spline.sampleLocal(stop - 300)
      const after = streetLevels()
      for (let i = 0; i < before.length; i++) expect(after[i]).toBeCloseTo(before[i], 1)
    } finally {
      setStationKitTerrain(id, null)
    }
  }, 30_000)

  it('invalidates cached stopPos poses when ensureCoverage auto-rebases WorldSpline', async () => {
    await loadScapes()
    const chiStopS = getStationStopS(getStationIndexById('chicago-union'))
    const chiTerrain = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/chicago-union.terrain.json', 'utf8')))
    try {
      setStationKitTerrain('chicago-union', chiTerrain)
      const spline = new WorldSpline(0)
      const surface = new UnifiedWorldSurface(spline)
      // Populate stopPosCaches before auto-rebase moves the spline frame >100 km.
      const before = surface.getStopWorldPos()(chiStopS)
      expect(Math.hypot(before.x, before.z)).toBeGreaterThanOrEqual(0)
      spline.ensureCoverage(chiStopS - 1_400, chiStopS + 4_200)
      surface.ensureCacheAround(chiStopS)
      const stop = spline.sampleLocal(chiStopS)
      const after = surface.getStopWorldPos()(chiStopS)
      expect(Math.hypot(after.x - stop.worldPos.x, after.z - stop.worldPos.z)).toBeLessThan(0.01)
      // Confirm downtown Chicago stays flattened to station ground rather than reverting to macroY.
      for (const left of [-180, -100, 0, 100, 180]) {
        const y = surface.sampleTerrainHeight(stop.worldPos.x + stop.flatLeft.x * left, stop.worldPos.z + stop.flatLeft.z * left)
        expect(Math.abs(y - (stop.worldPos.y - STATION_KIT_GROUND_BELOW_RAIL_M))).toBeLessThan(0.1)
      }
    } finally {
      setStationKitTerrain('chicago-union', null)
    }
  }, 30_000)
})
