import { describe, expect, it } from 'vitest'
import { newAcc, type KitPlacer, type StationKitData } from '../world/stations/StationKitGeometry'
import { makeTrackside } from '../world/stations/trackside'
import { buildRailEdges, edgeKind, footOf, mergeShortRuns, rimOf, simplifyStrip, wallTop, SWISS_EDGES, type StripPoint } from '../world/stations/railEdges'

describe('choice of the edge', () => {
  it('follows the height of the ground and the houses', () => {
    expect(edgeKind(3, 6, false)).toBe('bank')
    expect(edgeKind(0.5, 4, true)).toBe('bank')
    expect(edgeKind(0, 0.5, true)).toBe('noise')
    expect(edgeKind(0, 0.5, false)).toBe('rail')
    expect(edgeKind(-5, -7, true)).toBe('rail')
  })

  it('keeps gaps and drops short runs', () => {
    expect(mergeShortRuns(['bank', 'bank', 'rail', 'bank', 'none', 'rail'], 2)).toEqual(['bank', 'bank', 'bank', 'bank', 'none', 'rail'])
  })

  it('puts the wall at the foot of the bank and its fence on the rim', () => {
    const bank = (lat: number) => Math.min(6, Math.max(-0.3, (lat - 11.5) * 0.8))
    expect(footOf(bank, 9.4)).toBe(11.5)
    expect(footOf(bank, 12)).toBe(12)
    expect(rimOf(bank, 14)).toBeGreaterThan(17)
    expect(rimOf(() => 0.5, 14)).toBe(0)
  })

  it('builds a tall wall only under a steep slope', () => {
    expect(wallTop((m) => m * 0.3, SWISS_EDGES)).toBe(SWISS_EDGES.bankWallM)
    expect(wallTop((m) => m * 1.3, SWISS_EDGES)).toBe(SWISS_EDGES.tallWallM)
  })
})

describe('strips', () => {
  const at = (u: number, x: number, hi = 1): StripPoint => ({ x, z: u, base: 0, lo: 0, hi, u })
  it('drops the points of a straight and keeps those of a bend or a step', () => {
    expect(simplifyStrip([0, 10, 20, 30, 40].map((u) => at(u, 0)))).toHaveLength(2)
    expect(simplifyStrip([at(0, 0), at(10, 0), at(20, 3)])).toHaveLength(3)
    expect(simplifyStrip([at(0, 0), at(10, 0, 2), at(20, 0)])).toHaveLength(3)
  })
})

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

  it('plants the rim and builds nothing in a tunnel', () => {
    expect(build({}).trees.length).toBeGreaterThan(10)
    expect(build({}, true).acc.idx).toHaveLength(0)
  })
})
