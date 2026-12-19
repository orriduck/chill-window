import { afterEach, describe, expect, it } from 'vitest'
import { LAND_COVER_TREE_KEEP, decodeLandCover, setStationKitBuiltUp, stationKitTreeKeep } from '../world/stations/stationKits'

const kitAt = (rle: string, n: number, cellM: number) =>
  setStationKitBuiltUp({ originX: 0, originZ: 0, fx: 1, fz: 0, lx: 0, lz: 1, tileM: 250, cover: new Map(), green: [], landCover: decodeLandCover({ cellM, n, rle }) })

describe('kit land cover', () => {
  afterEach(() => setStationKitBuiltUp(null))

  it('decodes run-length class letters row by row', () => {
    const g = decodeLandCover({ cellM: 100, n: 3, rle: 'f4o2w1b2' })
    expect([...g.codes]).toEqual([1, 1, 1, 1, 4, 4, 6, 5, 5])
  })

  it('keeps the region forest on woods and outside the grid, drops it on water and fields', () => {
    kitAt('f50o50', 10, 1_000)
    expect(stationKitTreeKeep(-4_500, 0)).toBe(1)
    expect(stationKitTreeKeep(4_500, 0)).toBeCloseTo(LAND_COVER_TREE_KEEP[4] + (1 - LAND_COVER_TREE_KEEP[4]) * 0.5, 5)
    expect(stationKitTreeKeep(500, 0)).toBeCloseTo(LAND_COVER_TREE_KEEP[4], 9)
    expect(stationKitTreeKeep(20_000, 0)).toBe(1)
    setStationKitBuiltUp(null)
    expect(stationKitTreeKeep(500, 0)).toBe(1)
  })
})
