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

const id = 'beijing-south'
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
const raw = read(`public/stations/${id}.terrain.json`)
const dem = decodeStationKitTerrain(raw)
const stopS = getStationStopS(getStationIndexById(id))

describe('Beijing South GEDTM30 and JRC terrain', () => {
  afterEach(() => setStationKitTerrain(id, null))

  it('keeps the station frame, original grid neighbours and historical classification', () => {
    const pin = read(`tools/station-refs/gedtm30/${id}.json`)
    const { frame } = read(`docs/landscape/stations/osm/${id}.json`)
    for (const source of [raw, pin]) {
      expect(source.id).toBe(id)
      expect(source.origin).toEqual(frame.origin)
      expect(source.travelBearingDeg).toBe(frame.travelBearingDeg)
    }
    expect(raw.waterSource).toContain('1984–2021')
    expect(raw.attribution).toContain('Source: EC JRC/Google')
    expect(pin.water.url).toMatch(/global-surface-water\/downloads2021\/occurrence\/occurrence_110E_40Nv1_4_2021\.tif$/)
    expect(raw.baseM).toBe(44.6)
    expect(raw.gedtmZeroM).toBe(41.8)
    expect([dem.cellM, dem.n, dem.h.length]).toEqual([150, 155, 155 ** 2])
    const core = Buffer.from(pin.core, 'base64')
    let preserved = 0
    for (let i = -21; i <= 21; i++) for (let j = -21; j <= 21; j++) {
      if (Math.hypot(i, j) * 150 > 3050) continue
      expect(dem.h[(77 + i) * 155 + 77 + j]).toBe(core.readInt16LE(((32 + i) * 65 + 32 + j) * 2))
      preserved++
    }
    expect(preserved).toBe(1305)
    // Adjacent JRC water and dry centres on the east side. Both are relative surface heights.
    expect(sampleStationKitTerrain(dem, 4800, -2550)).toBeCloseTo(-5)
    expect(sampleStationKitTerrain(dem, 4800, -2400)).toBeCloseTo(-4)
    expect(sampleStationKitTerrain(dem, 4800, -2475)).toBeCloseTo(-4.5)
  })

  it('leaves the rail corridor alone with the projection cache centred on the stop', () => {
    const spline = new WorldSpline(stopS)
    const sample = () => {
      const surface = new UnifiedWorldSurface(spline)
      surface.syncActiveRingBounds({ focusS: stopS })
      const at = (a: number, l: number) => {
        const p = spline.sampleLocal(stopS + a)
        return surface.evaluateWorldSurface(p.worldPos.x + p.flatLeft.x * l, p.worldPos.z + p.flatLeft.z * l).height
      }
      const rail = []
      for (let a = -11500; a <= 11500; a += 100) for (const side of [-30, 0, 30]) rail.push(at(a, side))
      return { rail, outside: at(0, 5000) }
    }
    const before = sample()
    setStationKitTerrain(id, dem)
    const after = sample()
    expect(after.outside).not.toBeCloseTo(before.outside)
    expect(after.rail).toEqual(before.rail)
  })

  it('covers the 10 km disk, fades to 11.5 km and derives the skyline from the same grid', () => {
    setStationKitTerrain(id, dem)
    expect(stationTerrainRadius(dem)).toBe(11500)
    const stop = () => ({ x: 0, y: 0.4, z: 0, fx: 1, fz: 0, lx: 0, lz: -1 })
    for (const r of [5000, 7500, 9000, 10000, 10750, 11500]) for (let k = 0; k < 72; k++) {
      const a = Math.cos(k * Math.PI / 36) * r
      const l = Math.sin(k * Math.PI / 36) * r
      const at = (side: number) => applyStationKitFlatten(-100, stopS + a, side, 7.4, a, -l, stop)
      const ground = sampleStationKitTerrain(dem, a, l)
      expect(at(60)).toBe(-100)
      expect(at(300)).toBeCloseTo(r <= 10000 ? ground : r === 10750 ? (ground - 100) / 2 : -100, 6)
    }
    const kit = read(`public/stations/${id}.json`)
    const frame = { fx: 1, fz: 0, lx: 0, lz: -1, travelBearingDeg: kit.travelBearingDeg }
    const ridge = stationPanoramaShapes(kit, frame, dem)
    const altered = stationPanoramaShapes({ ...kit, skyline: { ...kit.skyline, terrain: [] } }, frame, dem)
    expect(Math.max(...ridge.terrain)).toBeGreaterThan(0)
    expect(altered.terrain).toEqual(ridge.terrain)
    expect(altered.ridgeDistM).toEqual(ridge.ridgeDistM)
  })
})
