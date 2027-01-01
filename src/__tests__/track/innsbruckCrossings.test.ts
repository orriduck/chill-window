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
import { buildLineBridges, newAcc, type StationKitData } from '../../world/stations/StationKitGeometry'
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

it('keeps the terrain triangles below each narrow arrival deck between sample rows', () => {
  const stop = getStationStopS(getStationIndexById('innsbruck-hbf'))
  for (const [a, b] of BRIDGES.filter(([a]) => a > 185150)) {
    const mid = (a + b) / 2 - 190150
    const from = Math.floor((stop + mid) / 6) * 6 - stop
    for (const row of [from, from + 6]) {
      expect(applyTrackside(side, 0, row, 0, 0, 0, 0), String(row)).toBeLessThan(-2.5)
    }
  }
})

it('covers the sleepers overhead without sealing the four passages below them', () => {
  const stop = getStationStopS(getStationIndexById('innsbruck-hbf')), spline = new WorldSpline(stop)
  const placer = makePlacer(spline, new UnifiedWorldSurface(spline), stop, spline.sampleLocal(stop).worldPos.clone())
  for (const [a, b] of BRIDGES.filter(([a]) => a > 185150)) {
    const mid = (a + b) / 2 - 190150
    const floor = openingDepth(side, mid)!
    const deck = newAcc()
    buildLineBridges(placer, deck, [[a - 190150, b - 190150, floor]], [], side.openingSlabM)
    const underside = deck.nrm.flatMap((n, i) => i % 3 === 1 && n < -0.99 ? [deck.pos[i]] : [])
    expect(underside.length).toBeGreaterThanOrEqual(4)
    expect(Math.min(...underside) - placer.departure!(mid).y - floor).toBeGreaterThan(1.4)
  }
})

it('keeps the bank off the Museumstraße footway through the arch', () => {
  for (const left of [12, 4, 0, -6, -12]) expect(cutTracks(side, 0, 267, left)).toBeLessThan(-5)
})

it('clears the ground beside the freight road and the lower Brenner line', () => {
  expect(cutTracks(side, 0, 215, -37)).toBeLessThan(-4.5)
  expect(cutTracks(side, 0, -910.2, -226.7)).toBeLessThan(-0.6)
})

function yardTracks() {
  const kit = read('public/stations/innsbruck-hbf.json') as StationKitData
  const stop = getStationStopS(getStationIndexById('innsbruck-hbf')), spline = new WorldSpline(stop), surface = new UnifiedWorldSurface(spline)
  surface.syncActiveRingBounds({ focusS: stop })
  const placer = makePlacer(spline, surface, stop, spline.sampleLocal(stop).worldPos.clone()), ex = stationExclusion('innsbruck-hbf', stop, spline)
  const graph: KitTrackGraph = { runs: [], buffers: [], stats: null! }
  for (const _ of buildKitTrackGraph(kit.rails!, placer, ex, kit.railM ?? 2000, graph, kit.railMouths, kit.railDecks, kit.railGuide, kit.railMain, kit.railJoins)) void _

  const ends = graph.runs.flatMap(r => [r.pts[0], r.pts.at(-1)!])
  const at = (along: number, left: number) => graph.runs.flatMap(r => r.pts).filter(p =>
    Math.hypot(p.x * placer.fx + p.z * placer.fz - along, p.x * placer.lx + p.z * placer.lz - left) < 6)
  return { ends, at, surface, spline, stop }
}

let yard: ReturnType<typeof yardTracks>
beforeAll(() => { yard = yardTracks() }, 30000)

it('joins both banks of all three upper Brenner tracks at the same rail height', () => {
  const deckEnds = yard.ends.filter(p => p.surveyedSpan && p.y > 5)
  expect(deckEnds).toHaveLength(6)
  for (const p of deckEnds) {
    const approach = yard.ends.find(q => !q.surveyedSpan && Math.hypot(p.x - q.x, p.z - q.z) < 0.1)
    expect(approach?.y).toBeCloseTo(p.y, 2)
  }
})

it('carries the turnout over the Museumstraße cycle vault without exposing sleepers below', () => {
  const tracks = yard.at(301, -15)
  expect(tracks.length).toBeGreaterThan(1)
  for (const p of tracks) {
    expect(p.y).toBeGreaterThan(-0.7)
    expect(p.y + p.toe).toBeGreaterThan(-1.3)
  }
})

it('keeps the lower Brenner sleepers above the terrain directly under the crossing', () => {
  const { at, surface, spline, stop } = yard
  const bed = at(-910.2, -232.7).find(p => p.y < 2)!
  const ground = surface.sampleRing0TriangleHeight(stop + bed.ga, -bed.gl).y - spline.sampleLocal(stop).worldPos.y
  expect(bed.y).toBeGreaterThan(ground)
  expect(bed.y + bed.toe).toBeLessThan(ground)
})

it('keeps the freight access and lower Brenner track free of ballast after stitching turnouts', () => {
  const freight = yard.at(215, -43), brenner = yard.at(-914, -231)
  expect(freight.length).toBeGreaterThan(3)
  const street = cutTracks(side, 0, 215, -43)
  for (const p of freight) expect(p.y + p.toe - street).toBeGreaterThan(3.5)
  const low = brenner.filter(p => p.y < 2), high = brenner.filter(p => p.y >= 2)
  expect(low.length).toBeGreaterThan(0)
  expect(high.length).toBeGreaterThan(0)
  expect(Math.min(...high.map(p => p.y + p.toe)) - Math.max(...low.map(p => p.y))).toBeGreaterThan(5)
})
