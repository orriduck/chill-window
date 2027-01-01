import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { loadScapes } from '../../world/legScape'
import { WorldSpline } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { decodeStationKitTerrain, setStationKitTerrain } from '../../world/stations/stationKits'
import { setRealTrackLine } from '../../world/realTrack'
import { makePlacer, stationExclusion } from '../../world/stations/StationSurroundings'
import { buildKitTrackGraph, type KitTrackGraph } from '../../world/stations/kitTrackGraph'
import { setTerrainSessionSeed, DETERMINISTIC_TERRAIN_SEED } from '../../world/TerrainPatchField'
import type { StationKitData } from '../../world/stations/StationKitGeometry'

const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'))
beforeAll(async () => {
  await loadScapes()
  const line = read('docs/landscape/stations/osm/quebec-city.line.json')
  setRealTrackLine('quebec-city', { terminus: line.terminus, inbound: line.inbound.kappa, outbound: line.outbound.kappa })
  setTerrainSessionSeed(DETERMINISTIC_TERRAIN_SEED)
  setStationKitTerrain('quebec-city', decodeStationKitTerrain(read('public/stations/quebec-city.terrain.json')))
})
afterAll(() => { setStationKitTerrain('quebec-city', null); setRealTrackLine('quebec-city', null) })

it('retains the four sourced platform roads and the independent CN track on the correct side of the VIA river track', () => {
  const kit = read('public/stations/quebec-city.json') as StationKitData
  const controls = read('docs/landscape/stations/road-registration/quebec-city-yard-source.json').rows as { row: number; id: string }[]
  const index = (id: number) => controls.find(r => r.id === `way/${id}`)!.row
  const stop = getStationStopS(getStationIndexById('quebec-city')), spline = new WorldSpline(stop), surface = new UnifiedWorldSurface(spline)
  surface.syncActiveRingBounds({ focusS: stop })
  const placer = makePlacer(spline, surface, stop, spline.sampleLocal(stop).worldPos.clone()), ex = stationExclusion('quebec-city', stop, spline)
  const graph: KitTrackGraph = { runs: [], buffers: [], stats: null! }
  for (const _ of buildKitTrackGraph(kit.rails!, placer, ex, kit.railM ?? 2000, graph, kit.railMouths, kit.railDecks, kit.railGuide, kit.railMain, kit.railJoins)) void _
  for (const way of [510228034, 510228035, 510228036, 510228037]) expect(kit.rails![index(way)].length, `${way} rail source`).toBeGreaterThan(3)
  for (const way of [510228034, 510228035, 510228037]) expect(graph.runs.some(r => r.way === index(way)), `${way} actually emitted`).toBe(true)
  // 036 is the unchanged player track, supplied once by the running Track Tool.
  expect(graph.runs.filter(r => r.way === index(510228036))).toHaveLength(0)
  const cn = graph.runs.filter(r => r.way === index(103861867)).flatMap(r => r.pts)
  expect(cn.length).toBeGreaterThan(10)
  for (const p of cn) {
    expect(p.gl).toBeGreaterThan(3.8)
    expect(p.gl).toBeLessThan(4.25)
  }
  expect(ex.nativeBranches).toEqual([0])
  expect(ex.tracksAt?.(-350)).toEqual([0])
  // The JL05 road continues through the old 2 km radial edge to its real
  // bridge node. No source-owned running way is drawn a second time.
  const jl = graph.runs.filter(r => r.way === index(103871968)).flatMap(r => r.pts)
  expect(jl.length).toBeGreaterThan(5)
  expect(Math.max(...jl.map(p => -p.ga))).toBeGreaterThan(2090)
  for (const row of kit.railMain!) expect(graph.runs.some(r => r.way === row), `primary owner ${row}`).toBe(false)
  const merge=graph.runs.find(r=>r.way===index(323166567))!
  const end=merge.pts.at(-1)!
  // Independent source-node/native correspondence for node 3299599921.
  // Covering a track merely because it comes within 2.4 m closed this real
  // switch 47 m early. This value is a regression control, not an AI boundary.
  expect(-end.ga).toBeCloseTo(8171.618,0)
  expect(Math.abs(end.gl)).toBeLessThan(.005)
  expect(merge.pts.some(p=>-p.ga>8150&&p.gl>0)).toBe(true)
  for(const [way,expected] of [[1038346051,1794.128],[1282608111,5018.926]]) {
    const run=graph.runs.find(r=>r.way===index(way))!
    const ends=[run.pts[0],run.pts.at(-1)!], main=ends.reduce((p,q)=>Math.abs(p.gl)<Math.abs(q.gl)?p:q)
    expect(Math.abs(-main.ga-expected),`source crossover ${way}`).toBeLessThan(.15)
    expect(Math.abs(main.gl)).toBeLessThan(.005)
  }
})

it('keeps rails beside the Charlevoix lead in view after the VIA approach falls out of range', () => {
  const stop = getStationStopS(getStationIndexById('quebec-city'))
  const spline = new WorldSpline(stop)
  const placer = makePlacer(spline, new UnifiedWorldSurface(spline), stop, spline.sampleLocal(stop).worldPos.clone())
  for (const past of [850, 1100, 1500]) {
    const p = placer.departure!(past)
    // A siding one track spacing away should retain its steel and sleepers.
    expect(placer.lineSideM!(p.x + 4.2 * p.lx, p.z + 4.2 * p.lz)).toBeLessThan(4.5)
  }
})
