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
import { ROADS } from '../../generated/lines/innsbruck-salzburg/roads'
import { decodeRoads } from '../../world/stations/legRoads'
import { BRIDGES } from '../../generated/lines/sargans-innsbruck/profile'
import { applyTrackside, cutTracks, openingDepth, tracksideFromJson } from '../../world/stations/trackside'
import { viaductBays } from '../../world/stations/viaduct'

const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'))
beforeAll(async () => {
  await loadScapes()
  const line = read('docs/landscape/stations/osm/innsbruck-hbf.line.json')
  setRealTrackLine('innsbruck-hbf', { terminus: line.terminus, inbound: line.inbound.kappa, outbound: line.outbound.kappa })
  setTerrainSessionSeed(DETERMINISTIC_TERRAIN_SEED)
  setStationKitTerrain('innsbruck-hbf', decodeStationKitTerrain(read('public/stations/innsbruck-hbf.terrain.json')))
})
afterAll(() => { setStationKitTerrain('innsbruck-hbf', null); setRealTrackLine('innsbruck-hbf', null) })


const side = tracksideFromJson(read('public/stations/innsbruck-hbf.terrain.json').trackside)

it('leaves separate arches for the paths at Museumstraße and Zeughausgasse and an open north bank of the Inn', () => {
  const bays = viaductBays(side.viaduct!)
  for (const along of [270, 279, 293, 301, 527, 960, 966, 2132]) {
    expect(bays.some(b => b.kind === 'street' && b.from + 1 < along && along < b.to - 1), String(along)).toBe(true)
  }
  const river = bays.filter(b => b.kind === 'river')
  expect(river).toHaveLength(3)
  expect([river[0].from, river[2].to]).toEqual([2015, 2104])
})

it('carries Haller Straße through the north bank arch without breaking at either end', () => {
  const { roads } = decodeRoads(ROADS)
  const street = roads.find(r => r.cls === 2 && r.from < 2132 && r.to > 2132 && r.points.some(([a, l]) => Math.abs(a - 2132) < 2 && Math.abs(l) < 2))!
  for (const [a, l] of [street.points[0], street.points.at(-1)!]) {
    expect(roads.some(r => r !== street && r.points.some(([x, y]) => a === x && l === y))).toBe(true)
  }
  const arch = viaductBays(side.viaduct!).find(b => b.kind === 'street' && b.from < 2132 && b.to > 2132)!
  expect(arch.to - arch.from).toBeGreaterThan(street.halfM * 2 + 4)
  for (const offset of [-street.halfM, 0, street.halfM]) {
    expect(applyTrackside(side, 0, 2132 + offset, 0, 0, 0, 0)).toBeLessThan(-5.5)
  }
})

it('puts the four arrival bridges over the measured openings in the embankment', () => {
  const spans = BRIDGES.filter(([a]) => a > 185150)
  expect(spans).toHaveLength(4)
  for (const [a, b] of spans) {
    expect(openingDepth(side, (a + b) / 2 - 190150) ?? 0).toBeLessThan(-2.5)
  }
})

it('keeps the freight access and lower Brenner track free of ballast after stitching turnouts', () => {
  const kit = read('public/stations/innsbruck-hbf.json') as StationKitData
  const stop = getStationStopS(getStationIndexById('innsbruck-hbf')), spline = new WorldSpline(stop), surface = new UnifiedWorldSurface(spline)
  surface.syncActiveRingBounds({ focusS: stop })
  const placer = makePlacer(spline, surface, stop, spline.sampleLocal(stop).worldPos.clone()), ex = stationExclusion('innsbruck-hbf', stop, spline)
  const graph: KitTrackGraph = { runs: [], buffers: [], stats: null! }
  for (const _ of buildKitTrackGraph(kit.rails!, placer, ex, kit.railM ?? 2000, graph, kit.railMouths, kit.railDecks, kit.railGuide, kit.railMain, kit.railJoins)) void _

  const at = (along: number, left: number) => graph.runs.flatMap(r => r.pts).filter(p =>
    Math.hypot(p.x * placer.fx + p.z * placer.fz - along, p.x * placer.lx + p.z * placer.lz - left) < 6)
  const freight = at(215, -43), brenner = at(-914, -231)
  expect(freight.length).toBeGreaterThan(3)
  const street = cutTracks(side, 0, 215, -43)
  for (const p of freight) expect(p.y + p.toe - street).toBeGreaterThan(3.5)
  const low = brenner.filter(p => p.y < 2), high = brenner.filter(p => p.y >= 2)
  expect(low.length).toBeGreaterThan(0)
  expect(high.length).toBeGreaterThan(0)
  expect(Math.min(...high.map(p => p.y + p.toe)) - Math.max(...low.map(p => p.y))).toBeGreaterThan(5)
})
