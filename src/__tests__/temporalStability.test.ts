import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  SLEEPER_3D_FADE_END_M,
  SLEEPER_3D_FADE_START_M,
  SLEEPER_FILL,
  SLEEPER_PITCH_M,
  sleeperAlongM
} from '../world/trackBedPattern'
import { snapToWorldGrid } from '../world/BladeGrassField'
import { CHUNK_LENGTH_M } from '../world/WorldStreamer'

const src = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8')

describe('track beds: one stable sleeper layout on every track', () => {
  it('sleeper n sits at n * pitch, so chunks and the 600 m bed uv origin keep the stripes in phase', () => {
    expect(sleeperAlongM(100)).toBeCloseTo(60, 9)
    expect(Number.isInteger(Math.round((CHUNK_LENGTH_M / SLEEPER_PITCH_M) * 1e6) / 1e6)).toBe(true)
    expect(Number.isInteger(Math.round((600 / SLEEPER_PITCH_M) * 1e6) / 1e6)).toBe(true)
    expect(SLEEPER_FILL).toBeGreaterThan(0.3)
    expect(SLEEPER_FILL).toBeLessThan(0.6)
    expect(SLEEPER_3D_FADE_END_M - SLEEPER_3D_FADE_START_M).toBeGreaterThanOrEqual(15)
  })

  it('main line, station yards and kit rail beds all draw the shared filtered pattern', () => {
    const main = src('world/WorldStreamer.ts')
    const yard = src('stations/StationYardArchitect.ts')
    const kitMat = src('world/stations/StationKitMaterials.ts')
    const kitGeom = src('world/stations/StationKitGeometry.ts')
    expect(main).toMatch(/sleeperCoverage\(/)
    expect(main).toMatch(/sleeper3dOpacity\(/)
    expect(main).not.toMatch(/sleeperSpacing\s*=\s*0\.78/)
    expect(yard).toMatch(/yardTrackBedMat/)
    expect(yard).not.toMatch(/sz \+= 3\.2/)
    expect(kitMat).toMatch(/sleeperCoverage\(/)
    expect(kitGeom).toMatch(/from '\.\.\/trackBedPattern'/)
  })
})

describe('near grass: buffer swaps keep every blade in place', () => {
  it('snaps both buffer centres to one world grid, whatever the floating origin', () => {
    const origins = [0, 437.25, -1288.9]
    for (const o of origins) {
      for (const local of [-61.3, 0, 23.99, 24.01, 517.7]) {
        const c = snapToWorldGrid(local, o)
        const world = c + o
        expect(Math.abs(world / 48 - Math.round(world / 48))).toBeLessThan(1e-6)
        expect(Math.abs(c - local)).toBeLessThanOrEqual(24 + 1e-9)
      }
    }
  })

  it('the grid step is a whole number of Grassworks tiles and proxy height cells', () => {
    const grass = src('world/BladeGrassField.ts')
    const field = Number(/const FIELD_SIZE_M = (\d+)/.exec(grass)?.[1])
    const verts = Number(/const GRID_VERTS = (\d+)/.exec(grass)?.[1])
    const tile = Number(/const TILE_SIZE_M = (\d+)/.exec(grass)?.[1])
    const snap = Number(/const CENTER_SNAP_M = (\d+)/.exec(grass)?.[1])
    const cell = field / (verts - 1)
    expect(snap % tile).toBe(0)
    expect(Math.abs(snap / cell - Math.round(snap / cell))).toBeLessThan(1e-9)
  })
})

describe('world anchor across floating-origin shifts', () => {
  it('keeps every world-space pattern coordinate in place when the origin shifts', async () => {
    const { setWorldAnchor, worldAnchorValue, WORLD_ANCHOR_PERIOD_M } = await import('../core/worldAnchor')
    for (const tile of [1.8, 2, 3]) expect(Math.abs(WORLD_ANCHOR_PERIOD_M / tile - Math.round(WORLD_ANCHOR_PERIOD_M / tile))).toBeLessThan(1e-9)
    let origin = 1_234_567.25
    const local = 37.5
    setWorldAnchor(origin, -origin)
    const before = local + worldAnchorValue().x
    for (let i = 0; i < 40; i++) {
      const delta = 400.37
      origin += delta
      setWorldAnchor(origin, -origin)
      const after = local - delta * (i + 1) + worldAnchorValue().x
      const diff = after - before
      const tiles = diff / WORLD_ANCHOR_PERIOD_M
      expect(Math.abs(tiles - Math.round(tiles))).toBeLessThan(1e-6)
      expect(Math.abs(worldAnchorValue().x)).toBeLessThan(WORLD_ANCHOR_PERIOD_M)
    }
  })
})
