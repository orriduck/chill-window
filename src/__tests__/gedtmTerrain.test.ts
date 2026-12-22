import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { stationPanoramaShapes } from '../world/stations/StationPanorama'
import {
  applyStationKitFlatten,
  decodeStationKitTerrain,
  sampleStationKitTerrain,
  setStationKitTerrain,
  stationTerrainRadius
} from '../world/stations/stationKits'

const dir = 'tools/station-refs/gedtm30'
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))

describe('Suzhou North GEDTM30 disk', () => {
  const id = 'suzhou-north'
  const pin = read(`${dir}/${id}.json`)
  const raw = read(`public/stations/${id}.terrain.json`)
  const dem = decodeStationKitTerrain(raw)

  it('uses the historical JRC input without changing the rail bed', () => {
    expect(raw.waterSource).toContain('JRC Global Surface Water v1.4')
    expect(raw.attribution).toContain('Source: EC JRC/Google')
    expect(pin.water.url).toContain('global-surface-water/downloads2021/occurrence/')
    const s = getStationStopS(getStationIndexById(id))
    const pose = () => ({ x: 0, y: 0.4, z: 0, fx: 1, fz: 0, lx: 0, lz: -1 })
    const rail = () => {
      const heights = []
      for (let a = -11500; a <= 11500; a += 25) for (const side of [-60, -10, 0, 10, 60]) {
        heights.push(applyStationKitFlatten(6 + Math.sin(a / 1000), s + a, side, 7.4, a, -side, pose))
      }
      return heights
    }
    const before = rail()
    setStationKitTerrain(id, dem)
    try {
      expect(rail()).toEqual(before)
    } finally {
      setStationKitTerrain(id, null)
    }
  })

  it('retains the original frame and all interpolation neighbours through the 2.8 km city', () => {
    const { frame } = read(`docs/landscape/stations/osm/${id}.json`)
    for (const source of [raw, pin]) {
      expect(source.id).toBe(id)
      expect(source.origin).toEqual(frame.origin)
      expect(source.travelBearingDeg).toBe(frame.travelBearingDeg)
    }
    expect(raw.baseM).toBe(pin.baseM)
    expect(dem.cellM).toBe(150)
    expect(dem.n).toBe(155)
    expect(dem.h.length).toBe(dem.n ** 2)
    const core = Buffer.from(pin.core, 'base64')
    for (let i = -21; i <= 21; i++) for (let j = -21; j <= 21; j++) {
      if (Math.hypot(i, j) * 150 <= 3050) {
        expect(dem.h[(77 + i) * 155 + 77 + j]).toBe(core.readInt16LE(((32 + i) * 65 + 32 + j) * 2))
      }
    }
    expect(sampleStationKitTerrain(dem, -4350, 7200)).toBeCloseTo(1.3, 1)
  })

  it('protects the rail, covers every heading to 10 km and fades to procedural ground at 11.5 km', () => {
    expect(stationTerrainRadius(dem)).toBe(11500)
    const s = getStationStopS(getStationIndexById(id))
    const pose = () => ({ x: 0, y: 0.4, z: 0, fx: 1, fz: 0, lx: 0, lz: -1 })
    setStationKitTerrain(id, dem)
    try {
      for (let k = 0; k < 72; k++) {
        const angle = k * Math.PI / 36
        for (const r of [5000, 7500, 9000, 10000, 10750, 11500]) {
          const a = Math.cos(angle) * r
          const l = Math.sin(angle) * r
          const at = (side: number) => applyStationKitFlatten(-100, s + a, side, 7.4, a, -l, pose)
          const ground = sampleStationKitTerrain(dem, a, l)
          expect(at(60)).toBe(-100)
          expect(at(300)).toBeCloseTo(r <= 10000 ? ground : r === 10750 ? (ground - 100) / 2 : -100, 6)
        }
      }
      expect(applyStationKitFlatten(-100, s, 0, 7.4, 0, 0, pose)).toBe(-100)
      expect(applyStationKitFlatten(-100, s, 300, 7.4, 0, -2100, pose)).toBeCloseTo(7)
    } finally {
      setStationKitTerrain(id, null)
    }
  })

  it('derives the horizon from terrain.bin even if the old silhouette disagrees', () => {
    const kit = read(`public/stations/${id}.json`)
    const frame = { fx: 1, fz: 0, lx: 0, lz: -1, travelBearingDeg: kit.travelBearingDeg }
    const altered = { ...kit, skyline: { ...kit.skyline, terrain: Array(72).fill(20) } }
    const ridge = stationPanoramaShapes(kit, frame, dem)
    expect(Math.max(...ridge.terrain)).toBeLessThan(20)
    expect(Math.min(...ridge.terrain)).toBeGreaterThan(0)
    expect(stationPanoramaShapes(altered, frame, dem).terrain).toEqual(ridge.terrain)
  })
})
