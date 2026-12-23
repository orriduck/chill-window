import { describe, expect, it } from 'vitest'
// @ts-expect-error Offline ESM bake check
import { newTrackFaults } from '../../tools/station-packs/trackCheck.mjs'
import { cutTracks, type TracksideJson } from '../world/stations/trackside'
import { YARD_MAP_CELL_M, YARD_MAP_N, yardGroundMap } from '../world/stations/yardGroundMap'

const line = (x: number) => Float64Array.from([x, -100, x, 100])

const mapOf = (...tracks: Float64Array[]) => {
  const job = yardGroundMap(tracks)
  let at = job.next()
  while (!at.done) at = job.next()
  const map = at.value
  return (x: number, z: number) => map[Math.floor(z / YARD_MAP_CELL_M + YARD_MAP_N / 2) * YARD_MAP_N + Math.floor(x / YARD_MAP_CELL_M + YARD_MAP_N / 2)] / 255 > 0.5
}

describe('ground of the tracks', () => {
  it('is railway ground between two near tracks, and not between far ones', () => {
    const near = mapOf(line(0), line(11)), far = mapOf(line(0), line(40))
    expect(near(5.5, 0)).toBe(true)
    expect(far(20, 0)).toBe(false)
    expect(far(1, 0)).toBe(true)
  })

  it('lies under a cut and rises again beside it', () => {
    const t = { cuts: [[[0, 0, -50], [1000, 0, -150]]] } as unknown as TracksideJson
    expect(cutTracks(t, 2, 50, 0)).toBeCloseTo(-1)
    expect(cutTracks(t, 2, 50, 60)).toBe(2)
    expect(cutTracks(t, -3, 50, 0)).toBe(-3)
  })

  it('reports a fault that is not in the list', () => {
    const known = { a: [['step', 100, 5]] }
    expect(newTrackFaults('a', [['step', 104, 5]], known)).toHaveLength(0)
    expect(newTrackFaults('a', [['step', 400, 5]], known)).toHaveLength(1)
    expect(newTrackFaults('b', [['step', 100, 5]], known)).toHaveLength(1)
  })
})
