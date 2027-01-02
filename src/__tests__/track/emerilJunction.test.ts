import { readFileSync } from 'node:fs'
import { WorldSpline } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { loadScapes } from '../../world/legScape'
import { decodeStationKitTerrain, setStationKitTerrain } from '../../world/stations/stationKits'
import { setRealTrackLine } from '../../world/realTrack'
import { makePlacer, stationExclusion } from '../../world/stations/StationSurroundings'
import { buildKitTrackGraph, type KitTrackGraph } from '../../world/stations/kitTrackGraph'
import type { StationKitData } from '../../world/stations/StationKitGeometry'
import { expect, it } from 'vitest'
import { GLOBAL_LEGS, LEG_GRID_M, getGlobalStationById, getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { isStationOpen } from '../../world/openStations'
import { WORLD_LEG_WAYPOINTS } from '../../ui/worldMapData'
import { MEASURED_LINES } from '../../generated/lines'

it('opens both stations while the map follows the connected Oreway main line to the real Emeril switch', () => {
  const from = getGlobalStationById('oreway'), to = getGlobalStationById('emeril-junction')
  expect([from.latDeg, from.lonDeg, from.elevationM]).toEqual([52.569557, -65.8803277, 535])
  expect([to.latDeg, to.lonDeg, to.elevationM]).toEqual([53.0498673, -66.2026769, 546.5])
  expect(isStationOpen(from.stationNumber - 1)).toBe(true)
  expect(isStationOpen(to.stationNumber - 1)).toBe(true)
  const line = MEASURED_LINES.find(l => l.id === 'oreway-emeril-junction')!
  const leg = GLOBAL_LEGS.find(l => l.fromStationId === from.id)!
  expect(leg.toStationId).toBe(to.id)
  expect(line.legM).toBe(61739)
  expect(Math.abs(leg.lengthM - line.legM!)).toBeLessThanOrEqual(LEG_GRID_M / 2)
  const points = WORLD_LEG_WAYPOINTS[leg.index]
  expect(points.length).toBeGreaterThan(20)
  expect(points[0][0]).toBeCloseTo(from.lonDeg, 3)
  expect(points[0][1]).toBeCloseTo(from.latDeg, 3)
  expect(points.at(-1)![0]).toBeCloseTo(to.lonDeg, 3)
  expect(points.at(-1)![1]).toBeCloseTo(to.latDeg, 3)
})

it('leaves the water open beneath all four mapped bridges', async () => {
  const { decodeCrossings } = await import('../../world/crossings')
  const { CROSSINGS } = await import('../../generated/lines/oreway-emeril-junction/crossings')
  const { bridges } = await MEASURED_LINES.find(l => l.id === 'oreway-emeril-junction')!.loadProfile!()
  const water = decodeCrossings(CROSSINGS).filter(c => c.kind === 'water')
  expect(bridges).toHaveLength(4)
  for (const [from, to] of bridges) {
    expect(water.some(c => c.points[c.mid].past >= from && c.points[c.mid].past <= to), String(from)).toBe(true)
  }
})

it('joins the Wabush branch at the mapped switch without losing its first 88 metres to the main ballast', async () => {
  await loadScapes()
  const id = 'emeril-junction'
  const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
  const kit = read('public/stations/emeril-junction.json') as StationKitData
  const line = read('docs/landscape/stations/osm/emeril-junction.line.json')
  setRealTrackLine(id, { terminus: line.terminus, inbound: line.inbound.kappa, outbound: line.outbound.kappa })
  setStationKitTerrain(id, decodeStationKitTerrain(read('public/stations/emeril-junction.terrain.json')))
  try {
    const stop = getStationStopS(getStationIndexById(id)), spline = new WorldSpline(stop)
    const surface = new UnifiedWorldSurface(spline)
    surface.syncActiveRingBounds({ focusS: stop })
    const placer = makePlacer(spline, surface, stop, spline.sampleLocal(stop).worldPos.clone())
    const graph: KitTrackGraph = { runs: [], buffers: [], stats: null! }
    for (const _ of buildKitTrackGraph(kit.rails!, placer, stationExclusion(id, stop, spline), kit.railM ?? 2000,
      graph, kit.railMouths, kit.railDecks, kit.railGuide, kit.railMain, kit.railJoins)) void _
    const branch = graph.runs.find(r => r.ends[1] === 'turnout' && r.pts.some(p => p.ga > 500 && p.gl > 30))
    const join = branch!.pts.at(-1)!
    expect(Math.hypot(join.ga, join.gl)).toBeLessThan(0.1)
    expect(graph.stats.ballastOverlaps).toBe(0)
  } finally {
    setStationKitTerrain(id, null)
    setRealTrackLine(id, null)
  }
})
