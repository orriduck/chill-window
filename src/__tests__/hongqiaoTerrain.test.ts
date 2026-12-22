import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { WorldSpline } from '../world/WorldSpline'
import { stationPanoramaShapes } from '../world/stations/StationPanorama'
import {
  applyStationKitFlatten,
  decodeStationKitTerrain,
  sampleStationKitTerrain,
  setStationKitTerrain,
  stationTerrainRadius
} from '../world/stations/stationKits'

const id = 'shanghai-hongqiao'
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
const pin = read(`tools/station-refs/gedtm30/${id}.json`)
const raw = read(`public/stations/${id}.terrain.json`)
const dem = decodeStationKitTerrain(raw)
const stopS = getStationStopS(getStationIndexById(id))

describe('Shanghai Hongqiao GEDTM30 terrain', () => {
  afterEach(() => setStationKitTerrain(id, null))

  it('uses the pinned JRC window and retains every city interpolation neighbour', () => {
    const { frame } = read(`docs/landscape/stations/osm/${id}.json`)
    for (const source of [raw, pin]) {
      expect(source.id).toBe(id)
      expect(source.origin).toEqual(frame.origin)
      expect(source.travelBearingDeg).toBe(frame.travelBearingDeg)
    }
    expect(pin.water.url).toBe('https://storage.googleapis.com/global-surface-water/downloads2021/occurrence/occurrence_120E_40Nv1_4_2021.tif')
    expect(raw.waterSource).toContain('1984–2021')
    expect(raw.baseM).toBe(4.8)
    expect(raw.gedtmZeroM).toBeCloseTo(3.9)
    expect([dem.n, dem.cellM, dem.h.length]).toEqual([155, 150, 155 ** 2])
    const core = Buffer.from(pin.core, 'base64')
    for (let i = -21; i <= 21; i++) for (let j = -21; j <= 21; j++) {
      if (Math.hypot(i, j) * 150 <= 3050) {
        expect(dem.h[(77 + i) * 155 + 77 + j]).toBe(core.readInt16LE(((32 + i) * 65 + 32 + j) * 2))
      }
    }
    expect(sampleStationKitTerrain(dem, -450, -2250)).toBe(-27.1)
  })

  it('separates 84% and 0% occurrence cells and retains scalar interpolation between them', () => {
    expect(sampleStationKitTerrain(dem, 4650, -1650)).toBe(-2.3)
    expect(sampleStationKitTerrain(dem, 4650, -1800)).toBe(0.3)
    expect(sampleStationKitTerrain(dem, 4650, -1725)).toBe(-1)
    // Some dry samples lie lower. Do not invent depth to force their order.
    expect(sampleStationKitTerrain(dem, -7650, -3750)).toBe(-0.2)
    expect(sampleStationKitTerrain(dem, -7500, -3750)).toBe(-1.5)
  })

  it('keeps the running grade while activating the new terrain away from the rails', () => {
    const spline = new WorldSpline(stopS)
    const surface = new UnifiedWorldSurface(spline)
    surface.syncActiveRingBounds({ focusS: stopS })
    const height = (along: number, side: number) => {
      const p = spline.sampleLocal(stopS + along)
      return surface.evaluateWorldSurface(p.worldPos.x + p.flatLeft.x * side, p.worldPos.z + p.flatLeft.z * side).height
    }
    const rail = () => Array.from({ length: 231 }, (_, i) =>
      [-30, -10, 0, 10, 30].map(side => height(i * 100 - 11500, side)))
    const before = rail()
    const outside = height(0, 5000)
    setStationKitTerrain(id, dem)
    expect(rail()).toEqual(before)
    expect(height(0, 5000)).not.toBeCloseTo(outside)
  })

  it('uses the disk on 72 bearings through 10 km and fades by 11.5 km', () => {
    expect(stationTerrainRadius(dem)).toBe(11500)
    const stop = () => ({ x: 0, y: 0.4, z: 0, fx: 1, fz: 0, lx: 0, lz: -1 })
    setStationKitTerrain(id, dem)
    for (let k = 0; k < 72; k++) {
      const angle = k * Math.PI / 36
      for (const r of [5000, 7500, 9000, 10000, 10750, 11500]) {
        const a = Math.cos(angle) * r
        const l = Math.sin(angle) * r
        const at = (side: number) => applyStationKitFlatten(-100, stopS + a, side, 7.4, a, -l, stop)
        const ground = sampleStationKitTerrain(dem, a, l)
        expect(at(60)).toBe(-100)
        expect(at(300)).toBeCloseTo(r <= 10000 ? ground : r === 10750 ? (ground - 100) / 2 : -100, 6)
      }
    }
    const kit = read(`public/stations/${id}.json`)
    const frame = { fx: 1, fz: 0, lx: 0, lz: -1, travelBearingDeg: kit.travelBearingDeg }
    const ridge = stationPanoramaShapes(kit, frame, dem)
    const altered = { ...kit, skyline: { ...kit.skyline, terrain: Array(72).fill(20) } }
    expect(Math.max(...ridge.terrain)).toBeLessThan(20)
    expect(stationPanoramaShapes(altered, frame, dem).terrain).toEqual(ridge.terrain)
  })
})
