import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import { buildRails, newAcc } from '../../world/stations/StationKitGeometry'
import { type KitExclusion, type KitPlacer } from '../../world/stations/StationKitGeometry'
import { type KitLineRow, type KitTrackGraph } from '../../world/stations/kitTrackGraph'
import { makePlacer, stationExclusion } from '../../world/stations/StationSurroundings'
import { decodeStationKitTerrain, setStationKitTerrain } from '../../world/stations/stationKits'
import { YARD_ROW_PITCH_M, buildYardCatenary, newYardWires } from '../../world/stations/yardCatenary'

function finish<T>(gen: Generator<void, T, void>): T {
  let r = gen.next()
  while (!r.done) r = gen.next()
  return r.value
}

function makeSyntheticLine(rowS: number[]): { placer: KitPlacer; ex: KitExclusion } {
  const rows: KitLineRow[] = rowS.map((s) => ({
    s,
    branch: 0,
    x: 0,
    z: s,
    lx: 1,
    lz: 0,
    railY: 0,
    secondTrackM: 4.2
  }))
  const placer: KitPlacer = {
    fx: 0,
    fz: 1,
    lx: 1,
    lz: 0,
    ground: () => ({ low: 0, mid: 0, high: 0 }),
    line: (along) => ({ x: 0, z: along, lx: 1, lz: 0, y: 0 }),
    track: (x, z) => [z, x],
    rows: (first, pitch) => rows.filter((r) => Math.abs(((((r.s - first) % pitch) + pitch) % pitch)) < 1e-6)
  }
  const ex: KitExclusion = {
    trackMinLeft: -2,
    trackMaxLeft: 2,
    boxes: [],
    ballast: [],
    rails: [{ left: 0, along0: -Infinity, along1: Infinity }],
    trackEndAlong: 1000
  }
  return { placer, ex }
}

function makeStraightRun(lat: number, z0: number, z1: number, step = 10) {
  const pts = []
  for (let z = z0; z <= z1; z += step) {
    pts.push({ x: lat, y: 0, z, ga: z, gl: lat, along: z - z0 })
  }
  return { pts }
}

describe('yardCatenary wire support invariant', () => {
  it('keeps wires between two portal rows and clips dangling ends outside them', () => {
    const { placer, ex } = makeSyntheticLine([15, 75])
    const graph = {
      runs: [
        makeStraightRun(5, -60, 160),
        makeStraightRun(10, -60, 160)
      ],
      buffers: [],
      stats: null
    } as unknown as KitTrackGraph

    const steel = newAcc()
    const wires = newYardWires()
    const portals = new Set<number>()
    finish(buildYardCatenary(graph, placer, ex, steel, wires, portals))

    expect(steel.pos.length).toBeGreaterThan(0)
    expect(wires.pos.length).toBeGreaterThan(0)
    for (let i = 0; i < wires.pos.length; i += 3) {
      const z = wires.pos[i + 2]
      expect(z, `wire z=${z} extended before first portal at 15`).toBeGreaterThanOrEqual(14.99)
      expect(z, `wire z=${z} extended past last portal at 75`).toBeLessThanOrEqual(75.01)
    }
  })

  it('emits zero wires on a lone side track outside the portal beam (within old 110 m radius)', () => {
    const { placer, ex } = makeSyntheticLine([15, 75])
    const loneTrack = makeStraightRun(40, -20, 120)
    const graph = {
      runs: [
        makeStraightRun(5, 0, 90),
        makeStraightRun(10, 0, 90),
        loneTrack
      ],
      buffers: [],
      stats: null
    } as unknown as KitTrackGraph

    const steel = newAcc()
    const wires = newYardWires()
    finish(buildYardCatenary(graph, placer, ex, steel, wires, new Set()))

    expect(wires.pos.length).toBeGreaterThan(0)
    for (let i = 0; i < wires.pos.length; i += 3) {
      const x = wires.pos[i]
      expect(x, `wire leaked onto lone side track at x=${x}`).toBeLessThan(20)
    }
  })

  it('emits zero floating wires when only a single isolated portal row exists', () => {
    const { placer, ex } = makeSyntheticLine([15])
    const graph = {
      runs: [
        makeStraightRun(5, -60, 120),
        makeStraightRun(10, -60, 120)
      ],
      buffers: [],
      stats: null
    } as unknown as KitTrackGraph

    const steel = newAcc()
    const wires = newYardWires()
    finish(buildYardCatenary(graph, placer, ex, steel, wires, new Set()))

    expect(steel.pos.length).toBeGreaterThan(0)
    expect(wires.pos.length).toBe(0)
  })

  it.each([
    { id: 'denver-union', expectSomeWires: false },
    { id: 'chicago-union', expectSomeWires: false },
    { id: 'providence', expectSomeWires: false },
    { id: 'zurich-hb', expectSomeWires: true }
  ])('leaves no unsupported yard wire vertices at $id', async ({ id, expectSomeWires }) => {
    await loadScapes()
    const kit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
    setStationKitTerrain(id, decodeStationKitTerrain(JSON.parse(readFileSync(`public/stations/${id}.terrain.json`, 'utf8'))))
    try {
      const rig = createAuditRig()
      const stop = getStationStopS(getStationIndexById(id))
      settleAuditRig(rig, stop)
      const anchor = rig.spline.sampleLocal(stop).worldPos.clone()
      const placer = makePlacer(rig.spline, rig.surface, stop, anchor)
      const ex = stationExclusion(id, stop)
      const graph = { runs: [], buffers: [], stats: null } as unknown as KitTrackGraph
      finish(buildRails(kit, placer, ex, newAcc(), 2000, undefined, graph))

      const steel = newAcc()
      const wires = newYardWires()
      finish(buildYardCatenary(graph, placer, ex, steel, wires, new Set()))

      if (expectSomeWires) expect(wires.pos.length).toBeGreaterThan(0)
      if (wires.pos.length === 0) return

      // Every wire vertex must have yard portal steel nearby (within one max span support distance).
      const maxD2 = (YARD_ROW_PITCH_M * 1.2) ** 2
      const stride = Math.max(3, Math.floor(wires.pos.length / (3 * 200)) * 3)
      for (let i = 0; i < wires.pos.length; i += stride) {
        const wx = wires.pos[i]
        const wz = wires.pos[i + 2]
        let near = false
        for (let j = 0; j < steel.pos.length; j += 3) {
          const dx = steel.pos[j] - wx
          const dz = steel.pos[j + 2] - wz
          if (dx * dx + dz * dz <= maxD2) {
            near = true
            break
          }
        }
        expect(near, `${id}: wire vertex (${wx.toFixed(1)}, ${wz.toFixed(1)}) has no nearby portal steel`).toBe(true)
      }
    } finally {
      setStationKitTerrain(id, null)
    }
  }, 60_000)
})
