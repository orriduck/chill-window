import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
// @ts-expect-error build tool without types
import { makeFrame } from '../../tools/station-refs/lib/geo.mjs'
// @ts-expect-error build tool without types
import { withoutLeftPair, yardRails } from '../../tools/station-refs/lib/yardRails.mjs'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { createAuditRig, settleAuditRig } from '../world/regions/RegionWorldAudit'
import { makePlacer, stationExclusion } from '../world/stations/StationSurroundings'
import { surveyedSecondTrack, surveyedSecondTrackDrop } from '../world/surveyedRail'
import { evaluateElevation } from '../world/WorldSpline'
import { terminusFoldForStop } from '../world/terminus'
import { RAIL_SLEEPER_CODE, buildRails, newAcc, railYardAt } from '../world/stations/StationKitGeometry'
import { type KitTrackGraph, gameTracksAt } from '../world/stations/kitTrackGraph'
import { buildYardCatenary, mastOffsets, newYardWires } from '../world/stations/yardCatenary'
import { besideTrackRows, clearOfTracks, decodeStationKitTerrain, setBesideTracks, setStationKitTerrain } from '../world/stations/stationKits'
import { YARD_CAR_PITCH_M, type YardTrainCar, placeYardTrains } from '../world/stations/yardTrains'

function finish<T>(gen: Generator<void, T, void>): T {
  let r = gen.next()
  while (!r.done) r = gen.next()
  return r.value
}

const FOLD_DEG = 30

describe.each(['zurich-hb'])('yard throat at %s', (id) => {
  const kit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
  const graph = { runs: [], buffers: [], stats: null } as unknown as KitTrackGraph
  const sleepers = newAcc()
  let placer: ReturnType<typeof makePlacer>
  let ex: ReturnType<typeof stationExclusion>
  let cars: YardTrainCar[]
  let rig: ReturnType<typeof createAuditRig>
  let stop: number

  afterAll(() => setStationKitTerrain(id, null))
  beforeAll(() => {
    setStationKitTerrain(id, decodeStationKitTerrain(JSON.parse(readFileSync(`public/stations/${id}.terrain.json`, 'utf8'))))
    rig = createAuditRig()
    stop = getStationStopS(getStationIndexById(id))
    settleAuditRig(rig, stop)
    placer = makePlacer(rig.spline, rig.surface, stop, rig.spline.sampleLocal(stop).worldPos.clone())
    ex = stationExclusion(id, stop)
    finish(buildRails(kit, placer, ex, newAcc(), 2000, undefined, graph, { rail3dAcc: newAcc(), sleeper3dAcc: sleepers }))
    cars = finish(placeYardTrains(kit.railUse, graph, ex))
  })

  it('keeps one use per surveyed track and finds the yard ballast', () => {
    expect(kit.railUse).toHaveLength(kit.rails.length)
    const yard = railYardAt(kit)
    let hits = 0
    for (let a = -900; a <= 900; a += 20) for (let l = -60; l <= 60; l += 10) if (yard(a, l)) hits++
    expect(hits).toBeGreaterThan(100)
    expect(yard(0, 5_000)).toBe(false)
  })

  it('folds no turnout where it meets the game line', () => {
    for (const run of graph.runs)
      run.ends.forEach((end, side) => {
        if (end !== 'turnout') return
        const pts = side === 0 ? run.pts.slice(0, 8) : run.pts.slice(-8)
        for (let i = 1; i < pts.length - 1; i++) {
          const ax = pts[i].x - pts[i - 1].x, az = pts[i].z - pts[i - 1].z, bx = pts[i + 1].x - pts[i].x, bz = pts[i + 1].z - pts[i].z
          expect(Math.abs((Math.atan2(ax * bz - az * bx, ax * bx + az * bz) * 180) / Math.PI), `way ${run.way} at ${pts[i].ga.toFixed(0)}`).toBeLessThan(FOLD_DEG)
        }
      })
  })

  it('stands trains only on yard tracks, clear of every game track', () => {
    expect(cars.length).toBeGreaterThanOrEqual(9)
    for (const c of cars) {
      const [ga, gl] = placer.track(c.x, c.z)
      for (const t of gameTracksAt(ex, ga)) expect(Math.abs(gl - t)).toBeGreaterThan(3.5)
    }
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) expect(Math.hypot(cars[i].x - cars[j].x, cars[i].z - cars[j].z)).toBeGreaterThan(YARD_CAR_PITCH_M / 2.3)
  })

  it('spans the yard with gantries and hands the open line\'s portals over', () => {
    const steel = newAcc(), wires = newYardWires(), portals = new Set<number>()
    finish(buildYardCatenary(graph, placer, ex, steel, wires, portals))
    expect(portals.size).toBeGreaterThan(5)
    expect(steel.idx.length).toBeGreaterThan(0)
    expect(wires.pos.every(Number.isFinite)).toBe(true)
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
      if (Math.abs(b.gl) < 40 && b.along - a.along > 4 && grade > 0.06) steep.push(grade)
    }
    // From the roof of the bore down to the level arrival line, which dips in reality.
    expect(steep.length).toBeLessThanOrEqual(3)
    expect(Math.max(0, ...steep)).toBeLessThan(0.2)
  })

  it('keeps the measured ground beside the bore under the main line: no hill over it and no ditch beside the cut', () => {
    const over = (past: number, left: number) => {
      const p = placer.departure!(past)
      return placer.ground(p.x + p.lx * left, p.z + p.lz * left).high - p.y
    }
    for (let past = 1160; past <= 1320; past += 20) for (const left of [-90, -65, 65, 90]) expect(over(past, left), `${past} m, ${left} m`).toBeLessThan(7)
    for (let past = 1800; past <= 2500; past += 100) for (const left of [-90, 90]) expect(over(past, left), `${past} m, ${left} m`).toBeGreaterThan(5)
  })

  it('gives a point in the cut to the departure line while only that line is drawn', () => {
    const { surface } = rig, p = rig.spline.sampleLocal(stop + 1240), drawn = [surface.ring0MinS, surface.ring0MaxS]
    surface.ring0MinS = stop + 480
    surface.ring0MaxS = stop + 2640
    const at = surface.projectWorldXZToSpline(p.worldPos.x, p.worldPos.z, true)
    ;[surface.ring0MinS, surface.ring0MaxS] = drawn
    expect(at.s - stop).toBeCloseTo(1240, -1)
    expect(Math.abs(at.lateralM)).toBeLessThan(1)
  })

  it('gives sleepers a real height with their own surface code', () => {
    const tops: number[] = [], sides: number[] = []
    for (let i = 0; i < sleepers.pos.length / 3; i++) {
      if (Math.round(sleepers.tint[i * 4 + 3] * 255) !== RAIL_SLEEPER_CODE) continue
      ;(sleepers.nrm[i * 3 + 1] > 0.5 ? tops : sides).push(i)
    }
    expect(tops.length).toBeGreaterThan(1000)
    expect(sides.length).toBeGreaterThanOrEqual(tops.length * 2)
  })
})

describe('a line that lies on its real track', () => {
  const line = JSON.parse(readFileSync('docs/landscape/stations/osm/zurich-hb.line.json', 'utf8'))

  it('follows the left track of the mapped pair and not the middle of it', () => {
    expect(line.settled.outbound.afterM).toBeLessThan(1)
    expect(line.settled.inbound.afterM).toBeLessThan(1)
  })

  it('goes alone through the bore under the main line, and has its second track again after the junction', () => {
    const past = (m: number) => getStationStopS(getStationIndexById('zurich-hb')) + 32 + m
    expect(surveyedSecondTrack(past(1_400))).toBeLessThan(0.01)
    expect(surveyedSecondTrackDrop(past(1_300))).toBeGreaterThan(4)
    expect(surveyedSecondTrack(past(1_700))).toBeGreaterThan(3.5)
    expect(surveyedSecondTrackDrop(past(1_700))).toBe(0)
  })
})

describe('two lines through one yard', () => {
  it('keeps the arrival and the departure line at one height until they part', () => {
    const fold = terminusFoldForStop(1, getStationStopS(getStationIndexById('zurich-hb')))!.foldS
    for (let d = 0; d <= 600; d += 45) expect(evaluateElevation(fold + d)).toBeCloseTo(evaluateElevation(fold - d), 6)
    for (let d = 0; d < 4_000; d += 10) expect(Math.abs(evaluateElevation(fold + d + 10) - evaluateElevation(fold + d)) / 10).toBeLessThan(0.0195)
  })
})

describe('yard helpers', () => {
  it('stands masts in the gaps between tracks and keeps spans short', () => {
    const tracks = [0, 4.5, 9, 13.5, 20, 24.5, 29, 33.5, 40.5, 45]
    const masts = mastOffsets(tracks)
    for (const m of masts) for (const t of tracks) expect(Math.abs(m - t)).toBeGreaterThanOrEqual(2.8)
    for (let i = 1; i < masts.length; i++) expect(masts[i] - masts[i - 1]).toBeLessThanOrEqual(36)
  })

  it('keeps a node that two surveyed tracks share', () => {
    const at = (lat: number, lon: number) => ({ lat, lon })
    const way = (idn: number, nodes: number[], geometry: { lat: number; lon: number }[]) => ({ type: 'way', id: idn, tags: { railway: 'rail' }, nodes, geometry })
    const shared = at(47.001, 8.000001)
    const rails = yardRails([way(1, [1, 2, 3], [at(47, 8), shared, at(47.002, 8)]), way(2, [2, 4], [shared, at(47.002, 8.0004)])], makeFrame(47, 8, 0))
    expect(rails).toHaveLength(2)
    expect(rails[0].local).toContainEqual(rails[1].local[0])
  })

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
