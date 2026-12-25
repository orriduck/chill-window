import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
// @ts-expect-error build tool without types
import { makeFrame } from '../../../tools/station-refs/lib/geo.mjs'
// @ts-expect-error build tool without types
import { withoutLeftPair, yardRails } from '../../../tools/station-refs/lib/yardRails.mjs'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import { makePlacer, stationExclusion } from '../../world/stations/StationSurroundings'
import { LineJoins } from '../../world/lineJoins'
import { SleeperPoses } from '../../world/trackGeometry'
import { buildRails, newAcc } from '../../world/stations/StationKitGeometry'
import { type KitTrackGraph, gameTracksAt } from '../../world/stations/kitTrackGraph'
import { buildYardCatenary, newYardWires } from '../../world/stations/yardCatenary'
import { besideTrackRows, clearOfTracks, decodeStationKitTerrain, setBesideTracks, setStationKitTerrain } from '../../world/stations/stationKits'
import { YARD_CAR_PITCH_M, type YardTrainCar, placeYardTrains } from '../../world/stations/yardTrains'

function finish<T>(gen: Generator<void, T, void>): T {
  let r = gen.next()
  while (!r.done) r = gen.next()
  return r.value
}

describe.each(['zurich-hb'])('yard throat at %s', (id) => {
  const kit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
  const graph = { runs: [], buffers: [], stats: null } as unknown as KitTrackGraph
  const sleepers = new SleeperPoses()
  const joins = new LineJoins()
  let placer: ReturnType<typeof makePlacer>
  let ex: ReturnType<typeof stationExclusion>
  let cars: YardTrainCar[]
  let rig: ReturnType<typeof createAuditRig>
  let stop: number

  afterAll(() => setStationKitTerrain(id, null))
  beforeAll(async () => {
    await loadScapes()
    setStationKitTerrain(id, decodeStationKitTerrain(JSON.parse(readFileSync(`public/stations/${id}.terrain.json`, 'utf8'))))
    rig = createAuditRig()
    stop = getStationStopS(getStationIndexById(id))
    settleAuditRig(rig, stop)
    placer = makePlacer(rig.spline, rig.surface, stop, rig.spline.sampleLocal(stop).worldPos.clone())
    ex = stationExclusion(id, stop)
    finish(buildRails(kit, placer, ex, newAcc(), 2000, undefined, graph, { rail3dAcc: newAcc(), sleepers, joins }))
    cars = finish(placeYardTrains(kit.railUse, graph, ex))
  })

  it('knows the switches under the train: at each one another track is half a gauge away', () => {
    expect(joins.switches.length).toBeGreaterThan(20)
    for (const { s } of joins.switches) {
      const p = rig.spline.sampleLocal(s).worldPos, at = rig.spline.sampleLocal(stop).worldPos
      const x = p.x - at.x, z = p.z - at.z
      const near = graph.runs.flatMap((r) => r.pts.slice(1).map((b, i) => {
        const a = r.pts[i], dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)))
        return Math.hypot(a.x + dx * t - x, a.z + dz * t - z)
      }))
      expect(near.some((d) => d > 0.4 && d < 2.2), `${s - stop}`).toBe(true)
    }
  })

  it('stands trains only on yard tracks, clear of every game track', () => {
    expect(cars.length).toBeGreaterThanOrEqual(9)
    for (const c of cars) {
      const [ga, gl] = placer.track(c.x, c.z)
      for (const t of gameTracksAt(ex, ga)) expect(Math.abs(gl - t)).toBeGreaterThan(3.5)
    }
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) expect(Math.hypot(cars[i].x - cars[j].x, cars[i].z - cars[j].z)).toBeGreaterThan(YARD_CAR_PITCH_M / 2.3)
  })

  it('stands every sign and signal clear of the mapped tracks beside the line', () => {
    const beside = new Map<number, number[]>()
    finish(buildYardCatenary(graph, placer, ex, newAcc(), newYardWires(), new Set(), beside))
    expect(beside.size).toBeGreaterThan(50)
    setBesideTracks(id, beside)
    try {
      for (const [k, tracks] of beside) for (const lat of [-3.1, 7.3]) {
        const at = clearOfTracks(k * besideTrackRows.stepM, lat)
        if (at !== null) for (const t of tracks) expect(Math.abs(t - at)).toBeGreaterThan(1.9)
      }
    } finally {
      setBesideTracks(id, null)
    }
    expect(clearOfTracks(0, 14)).toBe(14)
  })

  it('draws no mapped track near the line steeper than a railway ramp', () => {
    const steep: number[] = []
    for (const run of graph.runs) for (let i = 1; i < run.pts.length; i++) {
      const a = run.pts[i - 1], b = run.pts[i], grade = Math.abs(b.y - a.y) / (b.along - a.along)
      if (Math.abs(b.gl) < 40 && b.along - a.along > 4 && grade > 0.075) steep.push(grade)
    }
    // From the roof of a bore down to the level game line right after it.
    expect(steep.length).toBeLessThanOrEqual(7)
    expect(Math.max(0, ...steep)).toBeLessThan(0.15)
  })

  it('keeps the measured ground beside the bore under the main line: no hill over it and no ditch beside the cut', () => {
    const over = (past: number, left: number) => {
      const p = placer.departure!(past)
      return placer.ground(p.x + p.lx * left, p.z + p.lz * left).high - p.y
    }
    for (let past = 1160; past <= 1320; past += 20) for (const left of [-90, -65, 65, 90]) expect(over(past, left), `${past} m, ${left} m`).toBeLessThan(7)
    for (let past = 1800; past <= 2500; past += 100) for (const left of [-90, 90]) expect(over(past, left), `${past} m, ${left} m`).toBeGreaterThan(5)
  })
})

describe('yard helpers', () => {
  it('leaves out the second running track on the left of the open line, and keeps it in the yard', () => {
    const row = (id: string, l: number, a0: number, a1: number) => ({ id, local: [[a0, l], [a1, l]] })
    const inbound = [[0, 0], [-3000, 0]], outbound = [[0, 0], [3000, 0]]
    const rails = [row('line', 0, -3000, 3000), row('left', 4, -3000, 0), row('right', -4, 0, 3000), row('siding', 9, -1000, 0)]
    const out = withoutLeftPair(rails, [inbound, outbound]) as typeof rails
    expect(out.filter((r) => r.id !== 'left')).toEqual(rails.filter((r) => r.id !== 'left'))
    const left = out.filter((r) => r.id === 'left').flatMap((r) => r.local)
    expect(left.filter(([a]) => a > -1000).every(([, l]) => l === 4)).toBe(true)
    const open = left.filter(([a]) => a < -1100 && a > -2900)
    expect(open).toEqual([])
    expect(Math.min(...left.map(([, l]) => l))).toBeLessThan(0.3)
  })
})
