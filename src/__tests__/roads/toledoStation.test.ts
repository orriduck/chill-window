import { readFileSync } from 'node:fs'
import { Ray, Vector3 } from 'three/webgpu'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { REAL_TRACK_LINE_DELTAS } from '../../generated/realTrackLines'
import { GLOBAL_LEGS, getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { applyCrossings } from '../../world/crossings'
import { loadScapes } from '../../world/legScape'
import { setRealTrackLine } from '../../world/realTrack'
import { bridgesWithoutOpening } from '../../world/regions/LegStructures'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import { buildKitTrackGraph, type KitTrackGraph } from '../../world/stations/kitTrackGraph'
import { decodeStationKitTerrain, setStationKitTerrain } from '../../world/stations/stationKits'
import { buildWater, buildRoads, newAcc } from '../../world/stations/StationKitGeometry'
import { makePlacer, stationExclusion } from '../../world/stations/StationSurroundings'
// @ts-expect-error Offline ESM bake step
import { loadStationRoadGraph } from '../../../tools/station-packs/bakeGlb.mjs'

beforeAll(async () => {
  await loadScapes()
  const undelta = (text: string) => {
    let n = 0
    return text.split(',').map(d => n += Number(d))
  }
  const line = REAL_TRACK_LINE_DELTAS.toledo
  setRealTrackLine('toledo', { terminus: line.terminus, inbound: undelta(line.inbound), outbound: undelta(line.outbound) })
  setStationKitTerrain('toledo', decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/toledo.terrain.json', 'utf8'))))
})

afterAll(() => {
  setRealTrackLine('toledo', null)
  setStationKitTerrain('toledo', null)
})

function toledo() {
  const kit = JSON.parse(readFileSync('public/stations/toledo.json', 'utf8'))
  const rig = createAuditRig()
  const s = getStationStopS(getStationIndexById('toledo'))
  settleAuditRig(rig, s)
  const placer = makePlacer(rig.spline, rig.surface, s, rig.spline.sampleLocal(s).worldPos.clone())
  return { kit, placer, ex: stationExclusion('toledo', s, rig.spline) }
}

it('keeps the Maumee channel open beneath both tracks from abutment to abutment', () => {
  const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'toledo')!
  expect(bridgesWithoutOpening(leg).filter(([a]) => a < 1200)).toEqual([])
  for (const past of [958, 1010, 1070, 1178]) {
    for (const right of [-6, 0, 6]) expect(applyCrossings(0, leg.startS + past, right, 0)).toBeLessThan(-6)
  }
})

function rayHeights(placer: ReturnType<typeof makePlacer>, mesh: ReturnType<typeof newAcc>) {
  const { fx, fz, lx, lz } = placer
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3()
  return (along: number, left: number, horizontalY?: number) => {
    const origin = new Vector3(along * fx + left * lx, horizontalY ?? 40, along * fz + left * lz)
    const ray = new Ray(origin, horizontalY === undefined ? new Vector3(0, -1, 0) : new Vector3(-lx, 0, -lz))
    const heights = []
    for (let i = 0; i < mesh.idx.length; i += 3) {
      a.fromArray(mesh.pos, 3 * mesh.idx[i])
      b.fromArray(mesh.pos, 3 * mesh.idx[i + 1])
      c.fromArray(mesh.pos, 3 * mesh.idx[i + 2])
      if (ray.intersectTriangle(a, b, c, false, hit)) heights.push(horizontalY === undefined ? hit.y : hit.distanceTo(origin))
    }
    return heights.sort((x, y) => x - y)
  }
}

it('keeps the Maumee water below the bridge and above the channel with no siding ballast wall', () => {
  const { kit, placer, ex } = toledo()
  const water = newAcc()
  Array.from(buildWater(kit, placer, water, kit.rM))
  const hits = rayHeights(placer, water)
  for (const [a, l] of [[941, -253], [991, -245], [1040, -237], [1089, -230]]) {
    const y = hits(a, l)[0]
    expect(y).toBeLessThan(-6)
    expect(y).toBeGreaterThan(placer.ground(a * placer.fx + l * placer.lx, a * placer.fz + l * placer.lz).high)
  }
  const graph = {} as KitTrackGraph
  Array.from(buildKitTrackGraph(kit.rails, placer, ex, 1200, graph))
  for (const run of graph.runs) for (const p of run.pts) {
    if (p.ga > 960 && p.ga < 1180 && Math.abs(p.gl) < 12) expect(p.toe).toBeGreaterThan(-0.6)
  }
}, 20_000)

let streetHeights: ReturnType<typeof rayHeights>
beforeAll(() => {
  const { kit, placer, ex } = toledo()
  const streets = newAcc()
  Array.from(buildRoads(kit, placer, ex, streets, 1300, { roadGraph: loadStationRoadGraph('toledo'), omitCorridorRoads: true }))
  streetHeights = rayHeights(placer, streets)
}, 30_000)

it('keeps road and pedestrian soffits clear of the Chicago Line west of Toledo', () => {
  for (const [a, l] of [[-1165, -284], [-1140, -277], [-1012, -242], [-675, -144], [-392, 0], [-238.5, 0], [-229.7, 0]]) {
    const ys = streetHeights(a, l)
    expect(ys.length, 'deck and soffit at ' + a).toBeGreaterThanOrEqual(2)
    expect(ys[0]).toBeGreaterThan(5.5)
  }
})

it('carries I-75 over the Broadway approach and both Emerald Sidepath crossings', () => {
  for (const [a, l] of [[-336, 68], [-348, 35], [-322, 46]]) {
    const ys = streetHeights(a, l)
    expect(ys[0]).toBeLessThan(5)
    expect(ys[1] - ys[0]).toBeGreaterThan(5)
  }
})

it('carries Maumee Avenue off the bridge through the south junction without a drop', () => {
  for (const [a, l] of [[-672, -159], [-670, -166], [-668, -177], [-665, -190], [-663, -200]]) {
    expect(Math.max(...streetHeights(a, l)), 'road surface at ' + l).toBeGreaterThan(3.8)
  }
})

it('retains the south junction across the full width of the Maumee Avenue approach', () => {
  for (const a of [-669, -666, -663]) {
    const distances = streetHeights(a, -178, 2.5)
    expect(distances.some(d => d > 5 && d < 8), 'abutment at ' + a).toBe(true)
  }
})

it('keeps the two I-75 carriageways continuous from the rail spans to the south ramps', () => {
  for (const lane of [
    [[-235, -70], [-230, -74], [-214, -84], [-202, -96], [-189, -109], [-176, -118], [-163, -128]],
    [[-232, -44], [-213, -57], [-192, -78], [-175, -92], [-155, -107], [-135, -122], [-125, -130]],
  ]) {
    let previous = 14
    for (const [a, l] of lane) {
      const y = Math.max(...streetHeights(a, l))
      expect(Math.abs(y - previous), 'step at ' + a).toBeLessThan(3)
      previous = y
    }
  }
  for (const [a, l] of [[-39, -210], [-32, -192], [-24, -178]]) {
    const y = Math.max(...streetHeights(a, l))
    expect(y).toBeGreaterThan(-1)
    expect(y).toBeLessThan(2)
  }
})

it('seats the I-75 fork on the adjoining decks without a step over the yard', () => {
  for (const side of [-3, 0, 3]) {
    const a = -302.5 + 0.7 * side, l = 26.1 + 0.7 * side
    const left = Math.max(...streetHeights(a - 0.3, l + 0.3))
    const right = Math.max(...streetHeights(a + 0.3, l - 0.3))
    expect(Math.abs(left - right)).toBeLessThan(0.15)
    expect(streetHeights(a, l).some(y => y > 12 && y < 13.1)).toBe(true)
  }
})

it('protects the outer edges of the I-75 forks and leaves the driving lanes open', () => {
  for (const [a, l] of [[-301.5, 18.1], [-232.15, -65.8]]) {
    expect(Math.max(...streetHeights(a, l))).toBeGreaterThan(14.4)
  }
  for (const [a, l] of [[-302.5, 26.1], [-293.5, 17], [-230.1, -73.4], [-239.8, -66.3]]) {
    expect(Math.max(...streetHeights(a, l))).toBeLessThan(14.4)
  }
})
