import { describe, expect, it } from 'vitest'
import { EDGE_HEDGE_CODE, EDGE_HEDGE_LEAF_CODE, newAcc, type KitPlacer, type StationKitData } from '../../world/stations/StationKitGeometry'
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

  it('breaks the crown with foliage clusters and shoots within the hedge triangle budget', () => {
    const { acc } = build({})
    const vertices = acc.tint.filter((_, i) => i % 4 === 3).map((v) => Math.round(v * 255))
    const hedgeTris = acc.idx.filter((v, i) => i % 3 === 0 && [EDGE_HEDGE_CODE, EDGE_HEDGE_LEAF_CODE].includes(vertices[v])).length
    const shoots = vertices.map((kind, i) => kind === EDGE_HEDGE_LEAF_CODE ? acc.pos[i * 3 + 1] : null).filter((y): y is number => y !== null)
    // A hedge seen along the track must not collapse into parallel upright fins.
    const directions = new Set<number>()
    for (let i = 0; i < acc.idx.length; i += 3) {
      if (vertices[acc.idx[i]] !== EDGE_HEDGE_LEAF_CODE) continue
      const [a, b, c] = acc.idx.slice(i, i + 3).map((v) => acc.pos.slice(v * 3, v * 3 + 3))
      const ab = b.map((v, j) => v - a[j]), ac = c.map((v, j) => v - a[j])
      const nx = ab[1] * ac[2] - ab[2] * ac[1], nz = ab[0] * ac[1] - ab[1] * ac[0]
      directions.add(Math.floor((Math.atan2(nz, nx) + Math.PI) * 6 / Math.PI) % 12)
    }
    const core = vertices.map((kind, i) => kind === EDGE_HEDGE_CODE ? acc.pos[i * 3 + 1] : null).filter((y): y is number => y !== null)
    // On this flat 7 m bank the opaque core must stay deep inside the outer foliage.
    expect(Math.max(...core) - 7).toBeLessThan((Math.max(...shoots) - 7) * 0.4)
    expect(directions.size).toBeGreaterThan(8)
    expect(hedgeTris).toBeLessThan(500 * 3.5)
    expect(shoots.length).toBeGreaterThan(30)
    expect(Math.max(...shoots) - Math.min(...shoots)).toBeGreaterThan(0.3)
    expect(Math.min(...acc.pos.filter((_, i) => i % 3 === 1))).toBeLessThan(7)
  })
})
