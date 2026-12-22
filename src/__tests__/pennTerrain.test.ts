import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS, GLOBAL_LOOP_LENGTH_M } from '../world/GlobalRailNetwork'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { WorldSpline } from '../world/WorldSpline'
import {
  applyStationKitFlatten,
  decodeStationKitTerrain,
  sampleStationKitTerrain,
  setStationKitTerrain,
  stationTerrainRadius
} from '../world/stations/stationKits'
import { stationPanoramaShapes } from '../world/stations/StationPanorama'
// @ts-expect-error Offline reference tools have no TypeScript declarations
import { makeFrame } from '../../tools/station-refs/lib/geo.mjs'

const id = 'new-york-penn'
const raw = JSON.parse(readFileSync(`public/stations/${id}.terrain.json`, 'utf8'))
const dem = decodeStationKitTerrain(raw)
const kit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
const stopS = getStationStopS(getStationIndexById(id))

describe('Penn Station 3DEP terrain', () => {
  afterEach(() => setStationKitTerrain(id, null))

  it('crosses the Hudson at 74°W without a height step and retains both banks', () => {
    const { frame } = JSON.parse(readFileSync(`docs/landscape/stations/osm/${id}.json`, 'utf8'))
    expect(raw.origin).toEqual(frame.origin)
    expect(raw.travelBearingDeg).toBe(kit.travelBearingDeg)
    expect(raw.baseM).toBe(10.9)
    expect(sampleStationKitTerrain(dem, 0, 0)).toBe(0)
    const geo = makeFrame(...frame.origin, frame.travelBearingDeg)
    const section = (lon: number) => {
      const [along, left] = geo.toTrack(40.78, lon)
      return sampleStationKitTerrain(dem, along, left)
    }
    expect(section(-74.02)).toBeGreaterThan(35)
    // One of the four interpolation neighbours at the NJ pier is land.
    expect(section(-74.005)).toBeCloseTo(-11.465, 2)
    for (const lon of [-74.0001, -74, -73.9999, -73.995, -73.99]) {
      expect(section(lon)).toBeCloseTo(-11.5, 2)
    }
    expect(section(-73.98)).toBeGreaterThan(10)
  })

  it('uses the full disk through 10 km and fades back to procedural ground by 11.5 km', () => {
    setStationKitTerrain(id, dem)
    expect(stationTerrainRadius(dem)).toBe(11_500)
    const stop = () => ({ x: 0, y: 0.4, z: 0, fx: 1, fz: 0, lx: 0, lz: -1 })
    for (const [r, weight] of [[10_000, 1], [10_750, 0.5], [11_500, 0]]) {
      for (let i = 0; i < 72; i++) {
        const a = r * Math.cos(i * Math.PI / 36)
        const l = r * Math.sin(i * Math.PI / 36)
        const h = applyStationKitFlatten(-100, stopS + a, 300, 7.4, a, -l, stop)
        expect(h).toBeCloseTo(-100 + (100 + sampleStationKitTerrain(dem, a, l)) * weight, 6)
      }
    }
  })

  it.each([0, 1])('preserves the Penn core and both sides of the track on lap %i', (lap) => {
    const s = stopS + lap * GLOBAL_LOOP_LENGTH_M
    const spline = new WorldSpline(s)
    const sample = () => {
      const surface = new UnifiedWorldSurface(spline)
      surface.syncActiveRingBounds({ focusS: s })
      const protectedGround = [-9000, -4000, -600, 0, 600, 4000, 9000].flatMap((along) => {
        const p = spline.sampleLocal(s + along)
        const offsets = Math.abs(along) <= 600 ? [-1800, -300, 0, 300, 1800] : [-30, 0, 30]
        return offsets.map((l) => surface.evaluateWorldSurface(p.worldPos.x + p.flatLeft.x * l, p.worldPos.z + p.flatLeft.z * l).height)
      })
      const p = spline.sampleLocal(s)
      const outside = surface.evaluateWorldSurface(p.worldPos.x + p.flatLeft.x * 5000, p.worldPos.z + p.flatLeft.z * 5000).height
      return { protectedGround, outside }
    }
    const before = sample()
    setStationKitTerrain(id, dem)
    const after = sample()
    after.protectedGround.forEach((h, i) => expect(h).toBeCloseTo(before.protectedGround[i], 10))
    expect(after.outside).not.toBeCloseTo(before.outside)
  })

  it('derives both skyline and crest distance from the Penn disk', () => {
    const frame = { fx: 1, fz: 0, lx: 0, lz: -1, travelBearingDeg: kit.travelBearingDeg }
    const ridge = stationPanoramaShapes(kit, frame, dem)
    const noRef = stationPanoramaShapes({ ...kit, skyline: { ...kit.skyline, terrain: [] } }, frame, dem)
    expect(Math.max(...ridge.terrain)).toBeGreaterThan(0.5)
    expect(Math.min(...ridge.ridgeDistM)).toBeLessThan(Math.max(...ridge.ridgeDistM))
    expect(ridge.terrain).toEqual(noRef.terrain)
    expect(ridge.ridgeDistM).toEqual(noRef.ridgeDistM)
  })
})
