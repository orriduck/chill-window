import { describe, expect, it } from 'vitest'
import { newAcc, type KitPlacer, type StationKitData } from '../../world/stations/StationKitGeometry'
import { makeTrackside } from '../../world/stations/trackside'
import { buildRailEdges, SWISS_EDGES } from '../../world/stations/railEdges'

describe('edges along a line', () => {
  const placer: KitPlacer = {
    fx: 0, fz: 1, lx: 1, lz: 0,
    track: (x, z) => [z, x],
    ground: (x) => { const h = Math.min(7, Math.max(-0.5, (Math.abs(x) - 11.5) * 0.7)); return { low: h, mid: h, high: h } },
    line: (a) => ({ x: 0, z: a, lx: 1, lz: 0, y: 0 }),
    departure: (a) => ({ x: 0, z: a, lx: 1, lz: 0, y: 0 })
  }
  const side = makeTrackside({ startM: 0, stepM: 10, offsets: [4, 45], unitM: 0.1 }, new Int8Array(61 * 4))
  const build = (kit: Partial<StationKitData>, covered = false) => {
    const acc = newAcc()
    const trees = buildRailEdges({ roads: [], ...kit } as StationKitData, placer, side, () => covered, () => acc, SWISS_EDGES, () => -1)
    return { acc, trees }
  }

  it('stay clear of both tracks and of the tracks of the kit', () => {
    const nearest = (pos: number[], sign: number) => { let m = Infinity; for (let i = 0; i < pos.length; i += 3) if (pos[i] * sign > 0) m = Math.min(m, pos[i] * sign); return m }
    const plain = build({}).acc.pos
    expect(nearest(plain, 1)).toBeGreaterThan(4.9)
    expect(nearest(plain, -1)).toBeGreaterThan(4.2 + 4.9)
    expect(nearest(build({ rails: [[0, 100, 5000, 100]] }).acc.pos, 1)).toBeGreaterThan(10 + 2.5)
  })
})
