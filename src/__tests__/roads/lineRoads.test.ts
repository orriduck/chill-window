import { readFileSync } from 'node:fs'
import { Mesh, MeshBasicMaterial, Raycaster, Triangle, Vector3 } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { MEASURED_LINES } from '../../generated/lines'
// @ts-expect-error untyped build tool
import { clearanceSweep } from '../../../tools/station-packs/clearance.mjs'
// @ts-expect-error untyped build tool
import { readRoads, roadShape } from '../../../tools/station-refs/lib/roadShape.mjs'
import * as geometry from '../../world/stations/StationKitGeometry'
import { applyCrossings, applyCrossingsList, crossingAt, crossingsOf, decodeCrossings, mouthsOf, type Crossing } from '../../world/crossings'
import { legWaterY, loadScapes } from '../../world/legScape'
import { CROSSINGS as COAST_CROSSINGS } from '../../world/boston/portland/towns/coastCrossings'
import { CROSSINGS as NORTH_CROSSINGS } from '../../world/boston/portland/towns/northCrossings'
import { surveyedLines } from '../../world/surveyedRail'
import { TERMINUS_BUFFER_AHEAD_M } from '../../world/terminus'
import { buildCrossing, buildMouth, crossingHeights } from '../../world/stations/legCrossings'
import { HighwayFurnitureCollector } from '../../world/stations/highwayFurniture'
import { roadGround, buildTownRoad, buildTownRoadJunctions, decodeRoads, bedOfLine, prepareRoadTileLayout, type TownRoad } from '../../world/stations/legRoads'
import { APARTMENT_VARIANTS, EDGE_RIB_CODE, EDGE_STONE_CODE, FACADE_STYLES, SURF_ROOF, SURF_WALL, buildTownHouse, newAcc } from '../../world/stations/StationKitGeometry'
import { TOWN_LOOKS } from '../../world/stations/townLooks'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { evaluateElevation, evaluateTrack2LateralOffset, getSegmentLevelCrossingS, WorldSpline } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { decodeStationKitTerrain, setStationKitTerrain, stationKitTerrain } from '../../world/stations/stationKits'
import { decodeTowns, resolveHouseStreetOverlaps, type TownHouse } from '../../world/stations/LegTowns'

const PORTAL_M = 6
const PASSAGE_M = 50
// Forest, mountain and northern lines have few streets and crossings. These are the counts in their OpenStreetMap extracts.
const FEW_PUBLIC_ROADS: Record<string, number> = { 'jackman-me-saint-georges-qc': 350, 'la-malbaie-tadoussac': 221, 'sept-iles-oreway': 58, 'oreway-emeril-junction': 0, 'emeril-junction-menihek': 1, 'menihek-schefferville': 8, 'pangnirtung-qikiqtarjuaq': 1 }
const FEW_CROSSINGS: Record<string, number> = { 'jackman-me-saint-georges-qc': 20, 'la-malbaie-tadoussac': 26, 'port-cartier-sept-iles': 14, 'sept-iles-oreway': 14, 'oreway-emeril-junction': 4, 'emeril-junction-menihek': 4, 'menihek-schefferville': 4 }

describe.each(MEASURED_LINES.filter((line) => line.roads))('streets beside the open line $id', (line) => {
  it('keeps off the tracks, except over a tunnel and at a crossing', async () => {
    const raw = await line.roads!()
    // Registration shifts scenery into the station kit's fixed source frame, so
    // check bed clearance in the survey frame legroads.py clipped against (at
    // runtime `bedOfLine` also clips road vertices on the game rail bed).
    const data = raw.registration ? { ...raw, registration: undefined } : raw
    const { roads } = decodeRoads(data), { tunnels, bridges } = line.profile!
    // Check the public street network; pruning yard service spurs must not satisfy this guard.
    const publicRoads = roads.filter((road) => road.cls < 9)
    if (line.id === 'baie-comeau-port-cartier' || line.id === 'port-cartier-sept-iles') {
      // The bay crossing leaves town immediately. The forest reach has 40 public
      // street runs outside the station kits and separately modelled crossings.
      // Check coverage too, so splitting a road cannot hide a lost stretch.
      let lengthM = 0
      for (const { points } of publicRoads) {
        for (let i = 1; i < points.length; i++) {
          lengthM += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
        }
      }
      // The last 39.7 km include two tidal spans. The Québec extract
      // supplies 76 public runs covering 37.05 km outside the station kits.
      const septIles = line.id === 'port-cartier-sept-iles'
      expect(publicRoads.length).toBeGreaterThanOrEqual(septIles ? 76 : 40)
      expect(lengthM).toBeGreaterThan(septIles ? 37_000 : 20_500)
    } else if (line.id === 'skjoldungen-tasiilaq') {
      // The coastal alignment is roadless between settlements. The only
      // public roads here are in the Tasiilaq station kit.
      expect(publicRoads).toHaveLength(0)
      const town = JSON.parse(readFileSync('public/stations/tasiilaq.json', 'utf8'))
      expect(town.roads.length).toBeGreaterThan(100)
    } else expect(publicRoads.length).toBeGreaterThanOrEqual(FEW_PUBLIC_ROADS[line.id] ?? 601)
    const inside = (spans: readonly (readonly [number, number])[], past: number, marginM: number) => spans.some(([a, b]) => past > a + line.leadM - marginM && past < b + line.leadM + marginM)
    const faults: string[] = []
    for (const road of roads) road.points.forEach(([past, side], i) => {
      const before = road.points[i - 1]
      const near = Math.abs(side) - road.halfM < (side > 0 ? 10 : 6) || (before && before[1] * side < 0)
      // A line without the list was baked when a street under a bridge of the line still crossed the bed.
      // `viaductRoads` puts a street through an opening of a rail viaduct.
      const throughViaduct = data.direct?.some((d) => d[2] === road.points[0][0] && d[3] === road.points[0][1]) && inside(bridges, past, PASSAGE_M)
      const crossing = throughViaduct || (data.levelM ? data.levelM.some((m) => Math.abs(past - m) < PASSAGE_M) : inside(bridges, past, PASSAGE_M))
      if (near && !inside(tunnels, past, PORTAL_M) && !crossing) faults.push(`${Math.round(past)} m, ${side} m to the side`)
    })
    expect(faults.slice(0, 5)).toEqual([])
  })
})

it('gives each carriageway of the Inn valley motorway two or three lanes, and the fields their farm tracks', async () => {
  const { roads } = decodeRoads(await MEASURED_LINES.find((line) => line.id === 'innsbruck-salzburg')!.roads!())
  const widths = roads.filter((road) => road.cls === 0 && road.oneway && road.from < 70_000).map((road) => road.halfM * 2).sort((a, b) => a - b)
  expect(widths[widths.length >> 1]).toBeCloseTo(11.5, 0)
  expect(roads.filter((road) => road.cls === 11).length).toBeGreaterThan(100)
})

it('shows windows on both floors of a two-storey house beside the line', () => {
  const acc = newAcc()
  buildTownHouse(acc, 4, 0, 0, 1, 0, 6, 5, -1, 0, 8)
  const levels = new Set<number>()
  for (let i = 3; i < acc.tint.length; i += 4) {
    const code = Math.round(acc.tint[i] * 255), style = Math.floor(code / 4)
    if (code % 4 === SURF_WALL) levels.add(Math.floor((style - FACADE_STYLES) / APARTMENT_VARIANTS) + 2)
  }
  expect([...levels]).toEqual([2])
})

it('gives every Northeast Corridor open line regional building looks and steel-and-granite rail bridges', () => {
  for (const id of ['penn-new-haven', 'new-haven-providence', 'providence-boston']) {
    const line = MEASURED_LINES.find((l) => l.id === id)
    expect(line?.looks?.length, `${id} has regional looks`).toBeGreaterThan(0)
  }
  // Measured NEC legs must never spawn procedural Nordic level crossings.
  for (const stId of ['new-york-penn', 'new-haven-union', 'providence', 'boston-south', 'portland-me']) {
    expect(getSegmentLevelCrossingS(getStationIndexById(stId) - 1), `${stId} procedural crossing`).toBeNull()
  }
  // Real OSM building tags drive flat commercial/industrial roofs vs pitched residential houses without shopfronts.
  const flatInd = newAcc()
  buildTownHouse(flatInd, 7, 0, 0, 1, 0, 14, 9, -1, 0, 8, TOWN_LOOKS.new_england, true, 1 | (4 << 2))
  const pitchedHouse = newAcc()
  buildTownHouse(pitchedHouse, 7, 0, 0, 1, 0, 6, 4.5, -1, 0, 7.5, TOWN_LOOKS.nec_metro, true, 2 | (1 << 2))
  let flatRoofMaxY = -Infinity, houseRoofMaxY = -Infinity
  const houseStyles = new Set<number>()
  for (let i = 0; i < flatInd.pos.length / 3; i++) {
    if (Math.round(flatInd.tint[i * 4 + 3] * 255) % 4 === SURF_ROOF) flatRoofMaxY = Math.max(flatRoofMaxY, flatInd.pos[i * 3 + 1])
  }
  for (let i = 0; i < pitchedHouse.pos.length / 3; i++) {
    const code = Math.round(pitchedHouse.tint[i * 4 + 3] * 255)
    if (code % 4 === SURF_ROOF) houseRoofMaxY = Math.max(houseRoofMaxY, pitchedHouse.pos[i * 3 + 1])
    if (code % 4 === SURF_WALL) houseStyles.add(Math.floor(code / 4))
  }
  expect(flatRoofMaxY).toBeCloseTo(8, 1)
  expect(houseRoofMaxY).toBeCloseTo(7.5, 1)
  expect([...houseStyles].every((s) => s >= FACADE_STYLES)).toBe(true)

  const line = MEASURED_LINES.find((l) => l.id === 'providence-boston')!
  const under = crossingsOf(line.crossings).find((c) => c.kind === 'under' && !c.low)!
  const place = {
    world: (past: number, lat: number) => ({ x: lat, z: -past }),
    railY: () => 0,
    track2: () => TRACK2_M,
    ground: () => -6,
    anchor: { x: 0, y: 0, z: 0 },
    dryM: -Infinity,
    steelBridges: true
  }
  const acc = newAcc()
  buildCrossing(acc, under, [under], place)
  const codes = new Set<number>()
  for (let i = 3; i < acc.tint.length; i += 4) codes.add(Math.round(acc.tint[i] * 255))
  expect(codes.has(EDGE_RIB_CODE)).toBe(true)
  expect(codes.has(EDGE_STONE_CODE)).toBe(true)
})

it('uses mapped OSM road widths, full 580 m corridor reach, and OSM building tags on NEC legs', async () => {
  for (const id of ['penn-new-haven', 'new-haven-providence', 'providence-boston']) {
    const line = MEASURED_LINES.find((l) => l.id === id)!
    const { roads } = decodeRoads(await line.roads!())
    const motorways = roads.filter((r) => r.cls === 0 && r.oneway).map((r) => r.halfM * 2).sort((a, b) => a - b)
    expect(motorways.length, `${id} motorways`).toBeGreaterThan(20)
    expect(motorways[motorways.length >> 1], `${id} mapped motorway median width`).toBeLessThan(14)
    expect(Math.max(...roads.flatMap((r) => r.points.map(([, lat]) => Math.abs(lat)))), `${id} road reach`).toBeGreaterThan(500)
    const townData = await line.towns!()
    expect(townData.flags, `${id} OSM building tag flags`).toBeTruthy()
    const tagged = decodeTowns(townData).filter((h) => h.lengthM > 0 && (h.flags ?? 0) > 0)
    expect(tagged.length, `${id} tagged OSM buildings`).toBeGreaterThan(1000)
  }
})

it('seals motorway/ramp split gores, short collinear gaps, and mid-segment terrain ridges', () => {
  const world = (past: number, lat: number) => ({ x: lat, z: past })
  const anchor = { x: 0, y: 0, z: 0 }
  // Ridge peaking at z = 2.5 m (halfway between 5 m motorway cross-sections).
  const ridgeGround = (_x: number, z: number) => (Math.abs(z - 2.5) < 0.6 ? 1.2 : 0)
  const ridgeAcc = newAcc()
  const straight: TownRoad = { cls: 0, oneway: true, halfM: 5.75, points: [[0, -60], [10, -60]], from: 0, to: 10 }
  buildTownRoad(ridgeAcc, straight, world, ridgeGround, anchor, -Infinity)
  let maxY = -Infinity
  for (let i = 1; i < ridgeAcc.pos.length; i += 3) maxY = Math.max(maxY, ridgeAcc.pos[i])
  expect(maxY).toBeGreaterThan(1.35)

  // Motorway width-step + acute diverging ramp + 6 m collinear gap (with ramp at gap end & river callback returning null).
  const flatGround = () => 0
  const roads: TownRoad[] = [
    { cls: 0, oneway: true, halfM: 7.5, points: [[30059, -61], [30032.5, -63]], from: 30032.5, to: 30059 },
    { cls: 0, oneway: true, junction: true, halfM: 5.75, points: [[30032.5, -63], [30026, -63.5]], from: 30026, to: 30032.5 },
    { cls: 0, oneway: true, halfM: 5.75, points: [[30026, -63.5], [29985, -67.5]], from: 29985, to: 30026 },
    { cls: 5, oneway: true, halfM: 2.25, points: [[30032.5, -63], [29983.5, -74]], from: 29983.5, to: 30032.5 },
    { cls: 0, oneway: true, halfM: 5.75, points: [[29650, -82.5], [29693, -82.5]], from: 29650, to: 29693 },
    { cls: 5, oneway: true, halfM: 2.25, points: [[29680, -77.5], [29693, -82.5]], from: 29680, to: 29693 },
    { cls: 0, oneway: true, halfM: 5.75, points: [[29699, -83], [29740.5, -82.5]], from: 29699, to: 29740.5 }
  ]
  const jAcc = newAcc()
  buildTownRoadJunctions(jAcc, roads, 29000, 31000, world, flatGround, anchor, -Infinity, () => null)
  expect(jAcc.idx.length).toBeGreaterThan(24)
  // Verify vertices exist inside the 29693..29699 gap and inside the 30005..30032 gore wedge (past the 6.5 m stub).
  let hasGapFill = false, hasGoreFill = false
  for (let i = 0; i < jAcc.pos.length; i += 3) {
    const x = jAcc.pos[i], z = jAcc.pos[i + 2]
    if (z > 29694 && z < 29698 && Math.abs(x - (-82.75)) < 7) hasGapFill = true
    if (z > 30005 && z < 30024 && x < -63.5 && x > -72) hasGoreFill = true
  }
  expect(hasGapFill).toBe(true)
  expect(hasGoreFill).toBe(true)
})

it('grade-separates OSM highway bridges over underpass trenches and preserves split-carriageway medians', async () => {
  const line = MEASURED_LINES.find((l) => l.id === 'penn-new-haven')!
  const { roads } = decodeRoads(await line.roads!())
  // Verify real OSM bridge=yes tags at New Rochelle / Pelham I-95 over Kings Highway (km 30.03).
  const nrBridges = roads.filter((r) => r.bridge && r.cls <= 5 && r.from <= 30060 && r.to >= 29985)
  expect(nrBridges.length).toBeGreaterThanOrEqual(4)

  // Synthetic test: multi-segment I-95 bridge + diverging ramp crossing a 7 m deep underpass valley,
  // paired with an opposing carriageway to verify median preservation & continuous deck clearance.
  const world = (past: number, lat: number) => ({ x: lat, z: -past })
  const anchor = { x: 0, y: 0, z: 0 }
  const valleyGround = (_x: number, z: number) => {
    const dist = Math.abs(-z - 30012)
    return dist < 18 ? 22 + (dist / 18) * 7 : 29
  }
  const testRoads: TownRoad[] = [
    // Northbound carriageway (parallel opposing, 13.3 m away)
    { cls: 0, oneway: true, bridge: true, halfM: 5.75, points: [[29985, -48], [30060, -48]], from: 29985, to: 30060 },
    // Southbound north approach (3-lane)
    { cls: 0, oneway: true, bridge: false, halfM: 5.75, points: [[30120, -61.3], [30059, -61.3]], from: 30059, to: 30120 },
    // Southbound 4-lane bridge section before exit split
    { cls: 0, oneway: true, bridge: true, halfM: 7.5, points: [[30059, -61.3], [30032.5, -61.3]], from: 30032.5, to: 30059 },
    // Southbound 3-lane bridge continuation over the valley
    { cls: 0, oneway: true, bridge: true, halfM: 5.75, points: [[30032.5, -61.3], [29985, -61.3]], from: 29985, to: 30032.5 },
    // Diverging Exit 15 ramp sharing the bridge deck
    { cls: 5, oneway: true, bridge: true, halfM: 2.25, points: [[30032.5, -61.3], [29985, -72]], from: 29985, to: 30032.5 },
    // Southbound south approach
    { cls: 0, oneway: true, bridge: false, halfM: 5.75, points: [[29985, -61.3], [29920, -61.3]], from: 29920, to: 29985 }
  ]
  const layout = prepareRoadTileLayout(testRoads, world, valleyGround)
  // Every bridge deck point over the 22 m valley stays near the 29 m abutment grade (no terrain dip!).
  for (const r of testRoads.filter((x) => x.bridge)) {
    const midY = layout.deckAt(r, (r.to - r.from) * 0.5)
    expect(midY).not.toBeNull()
    expect(midY!).toBeGreaterThan(28.5)
  }
  // 4-lane southbound segment clamps its median (left) edge so it never overlaps the opposing northbound carriageway.
  const wideSB = layout.widths.get(testRoads[2])
  expect(wideSB).toBeDefined()
  expect(wideSB!.leftMid).toBeLessThanOrEqual(6.0)
  expect(wideSB!.rightStart).toBeCloseTo(5.75, 2)

  // Verify road vertices span cleanly overhead (> 28 m) across the valley without plunging to 22 m.
  const acc = newAcc()
  for (const r of testRoads) buildTownRoad(acc, r, world, valleyGround, anchor, -Infinity, undefined, layout)
  let deckMinYOverValley = Infinity
  for (let i = 0; i < acc.pos.length; i += 3) {
    const past = -acc.pos[i + 2], y = acc.pos[i + 1], code = Math.round(acc.tint[(i / 3) * 4 + 3] * 255)
    if (past > 30005 && past < 30019 && code >= 16) deckMinYOverValley = Math.min(deckMinYOverValley, y)
  }
  expect(deckMinYOverValley).toBeGreaterThan(28.5)
})

const TRACK2_M = 4.2
type Built = ReturnType<typeof newAcc>
/** The places where a surface, and not only a corner of it, enters the box of a train on either track. */
function inTrain(from: number, to: number, build: (acc: Built) => void): string[] {
  const acc = newAcc(), rail = (x: number) => Array.from({ length: Math.ceil((to - from) / 2) + 1 }, (_, i) => ({ x, y: 0, z: -(from + i * 2), d: from + i * 2 }))
  build(acc)
  return clearanceSweep({ left: rail(0), right: rail(TRACK2_M) })(acc).map((h: { track: string; d: number }) => `${h.track} track at ${Math.round(h.d)} m`)
}

await loadScapes()

it('carries both Rhine bridge walkways and the full width of the portal feet above the river', () => {
  const list = crossingsOf(MEASURED_LINES.find(l => l.id === 'sargans-innsbruck')!.crossings)
  const river = list.find(c => c.kind === 'water' && Math.abs(c.points[c.mid].past - 16_562) < 2)!
  const acc = newAcc()
  buildCrossing(acc, river, list, {
    world: (past, lat) => ({ x: lat, z: -past }), railY: () => 0, track2: () => TRACK2_M,
    ground: () => -4, anchor: { x: 0, y: 0, z: -16_562 }, dryM: -Infinity
  })
  const deck = new Mesh(geometry.accToGeometry(acc), new MeshBasicMaterial())
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  // The square feet reach 445 mm below rail top. A downward ray must hit the outer walkways before that.
  for (const z of [-31, -1, 29]) for (const offset of [2.4, 2.62, 3.08, 3.7, 4.35]) {
    for (const x of [-offset, TRACK2_M + offset]) {
      ray.ray.origin.set(x, 0, z)
      const hit = ray.intersectObject(deck)[0]
      expect(hit?.distance ?? Infinity, `floor at ${x}, ${z}`).toBeLessThanOrEqual(0.445)
    }
  }
  // Between the walkways the concrete bed must stay below the ballast foot (-0.55 m) so it never clips sleepers/ballast.
  for (const z of [-31, -1, 29]) for (const x of [0, TRACK2_M / 2, TRACK2_M]) {
    ray.ray.origin.set(x, 0, z)
    const hit = ray.intersectObject(deck)[0]
    expect(hit?.distance ?? Infinity, `track bed at ${x}, ${z}`).toBeGreaterThanOrEqual(0.6)
  }
  deck.geometry.dispose()
  deck.material.dispose()
})

it('keeps the Michigan Street rail piers clear of both lanes of diagonal Bronson Street', () => {
  const list = crossingsOf(MEASURED_LINES.find(l => l.id === 'south-bend-toledo')!.crossings)
  const streets = list.filter(c => c.kind === 'under' && Math.abs(c.points[c.mid].past - 3330) < 30)
  expect(streets).toHaveLength(2)
  const acc = newAcc(), anchor = { x: 0, y: 0, z: 0 }
  const ground = (x: number, z: number) => applyCrossingsList(-0.6, -z, x, 0, streets)
  for (const c of streets) buildCrossing(acc, c, streets, {
    world: (past, lat) => ({ x: lat, z: -past }), railY: () => 0, track2: () => 4.2, ground, anchor, dryM: -Infinity
  })
  const mesh = geometry.accToGeometry(acc)
  const drawn = readRoads({ geometry: mesh }, anchor, geometry)
  const faults: string[] = []
  roadShape(drawn, ground, (kind: string) => faults.push(kind))
  mesh.dispose()
  expect(drawn.boxes.length).toBeGreaterThan(2)
  expect(faults).not.toContain('support-in-street')
})

it('keeps the Aurora bridge supports out of all four converging one-way streets', async () => {
  await loadScapes()
  const list = crossingsOf(MEASURED_LINES.find(l => l.id === 'galesburg-chicago-union')!.crossings)
  const streets = list.filter(c => c.kind === 'under' && Math.abs(c.points[c.mid].past - 200_530) < 50)
  expect(streets).toHaveLength(4)
  const base = getStationStopS(getStationIndexById('galesburg')), s = base + 200_530
  const spline = new WorldSpline(s), surface = new UnifiedWorldSurface(spline)
  spline.rebaseToS(s)
  surface.ensureCacheAround(s)
  const ground = roadGround(surface), anchor = spline.sampleLocal(s).worldPos.clone(), acc = newAcc()
  for (const c of streets) buildCrossing(acc, c, streets, {
    world: (past, right) => {
      const p = spline.sampleLocal(base + past)
      return { x: p.worldPos.x - p.flatLeft.x * right, z: p.worldPos.z - p.flatLeft.z * right }
    },
    railY: past => spline.sampleLocal(base + past).worldPos.y,
    track2: past => evaluateTrack2LateralOffset(base + past),
    ground, anchor, dryM: -Infinity
  })
  const mesh = geometry.accToGeometry(acc)
  const drawn = readRoads({ geometry: mesh }, anchor, geometry)
  const faults: string[] = []
  roadShape(drawn, ground, (kind: string) => faults.push(kind))
  mesh.dispose()
  expect(drawn.boxes.length).toBeGreaterThanOrEqual(2)
  expect(faults).not.toContain('support-in-street')
})

it('carries both Capital Avenue / SR 331 carriageways under the NS Chicago Line bridge near Elkhart', () => {
  const list = crossingsOf(MEASURED_LINES.find(l => l.id === 'south-bend-toledo')!.crossings)
  const under = list
    .filter(c => c.kind === 'under' && Math.abs(c.points[c.mid].past - 13040) < 30)
    .sort((a, b) => a.points[a.mid].past - b.points[b.mid].past)
  expect(under).toHaveLength(2)
  const [sb, nb] = under
  expect(sb.cls).toBe(1)
  expect(sb.halfM).toBeCloseTo(3.75, 2)
  expect(sb.points[sb.mid].past).toBeCloseTo(13027, 0)
  expect(sb.points[sb.mid].h).toBeLessThanOrEqual(-4.5)
  expect(nb.cls).toBe(1)
  expect(nb.halfM).toBeCloseTo(9.0, 2)
  expect(nb.points[nb.mid].past).toBeCloseTo(13050, 0)
  expect(nb.points[nb.mid].h).toBeLessThanOrEqual(-4.5)
  for (const c of under) {
    expect(c.span).not.toBeNull()
    expect(c.points[0].lat).toBeLessThan(-100)
    expect(c.points.at(-1)!.lat).toBeGreaterThan(100)
    const cutY = applyCrossingsList(0, c.points[c.mid].past, 0, 0, under)
    expect(cutY).toBeLessThanOrEqual(-4.5)
  }
})

it('carries North 1100 West above the Elkhart River without a step at either bank', () => {
  const list = crossingsOf(MEASURED_LINES.find(l => l.id === 'south-bend-toledo')!.crossings)
  const road = list.find(c => c.kind === 'level' && Math.abs(c.points[c.mid].past - 62767) < 2)!
  const rows = crossingHeights(road, {
    world: (past, lat) => ({ x: lat, z: -past }), railY: () => 0, track2: () => 4.2,
    ground: () => -2.5, anchor: { x: 0, y: 0, z: 0 }, dryM: -Infinity,
    river: x => ({ out: Math.abs(x + 38) - 8, y: -1.5 })
  }).filter(r => r && r.x < -8)
  const span = rows.filter(r => Math.abs(r!.x + 38) < 8)
  expect(span.length).toBeGreaterThan(3)
  for (const r of span) expect(r!.y).toBeGreaterThan(-0.5)
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1]!, b = rows[i]!
    expect(Math.abs(a.y - b.y)).toBeLessThan(0.15 * Math.hypot(a.x - b.x, a.z - b.z))
  }
})

it('carries West 130th Street across Manhattanville to Broadway', async () => {
  const { roads } = decodeRoads(await MEASURED_LINES.find(l => l.id === 'poughkeepsie-penn')!.roads!())
  const street = roads.find(r => r.cls === 6 && r.points.some(([s, lat]) => Math.hypot(s - 107910, lat + 57) < 2))!
  const [s, lat] = street.points.at(-1)!
  expect(lat).toBeLessThan(-320)
  expect(roads.some(r => r.cls === 2 && r.points.some(([x, z]) => x === s && z === lat))).toBe(true)
})

it('keeps Manhattanville dry and the Hudson wet when Penn terrain loads', () => {
  const id = 'new-york-penn', old = stationKitTerrain(id)
  const base = surveyedLines().find(l => l.line.id === 'poughkeepsie-penn')!.stopS
  setStationKitTerrain(id, decodeStationKitTerrain(JSON.parse(readFileSync(`public/stations/${id}.terrain.json`, 'utf8'))))
  try {
    const spline = new WorldSpline(base + 107980), surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(base + 107980)
    for (const past of [107885, 107980, 108060]) {
      const s = base + past, p = spline.sampleLocal(s)
      const shore = (left: number) => surface.evaluateWorldSurface(p.worldPos.x + p.flatLeft.x * left, p.worldPos.z + p.flatLeft.z * left).height - legWaterY(s)
      for (const left of [210, 260, 320, 380]) expect(shore(left)).toBeGreaterThan(1)
      expect(shore(-80)).toBeLessThan(0)
    }
  } finally {
    setStationKitTerrain(id, old)
  }
})

it('keeps the full width of Riverside Drive from the viaduct to the split', async () => {
  const { roads } = decodeRoads(await MEASURED_LINES.find(l => l.id === 'poughkeepsie-penn')!.roads!())
  const viaduct = roads.find(r => r.bridge && r.cls === 3 && Math.abs(r.to - 108056) < 1)!
  const approach = roads.filter(r => r.cls === 3 && !r.oneway && r.from >= viaduct.to && r.to <= 108065)
  expect(approach.length).toBeGreaterThan(0)
  for (const road of approach) expect(road.halfM).toBe(viaduct.halfM)

  // Just beyond the fork, the outside shoulders must narrow gradually.
  const acc = newAcc(), nearby = roads.filter(r => r.cls === 3 && r.to >= 108056 && r.from <= 108075)
  buildTownRoadJunctions(acc, nearby, 108064, 108066, (x, z) => ({ x, z }), () => 0, { x: 0, y: 0, z: 0 }, -Infinity)
  const vertex = (i: number) => new Vector3(acc.pos[3 * acc.idx[i]], 0, acc.pos[3 * acc.idx[i] + 2])
  for (const point of [new Vector3(108068, 0, -70.7), new Vector3(108068, 0, -82.7)]) {
    expect(acc.idx.some((_, i) => i % 3 === 0 && Triangle.containsPoint(point, vertex(i), vertex(i + 1), vertex(i + 2)))).toBe(true)
  }
})

it('brings west Barton Street up to the Broad Street deck without filling the railway cutting', () => {
  const list = crossingsOf(MEASURED_LINES.find(l => l.id === 'providence-boston')!.crossings)
  const broad = list.find(c => c.cls === 2 && Math.abs(c.points[c.mid].past - 6743) < 1)!
  const deck = crossingAt(broad, -16).h
  for (const [past, right] of [[6764, -16], [6760.5, -19], [6758.5, -20.5]]) {
    expect(Math.abs(applyCrossingsList(0, past, right, 0, list) - deck)).toBeLessThan(0.2)
  }
  expect(applyCrossingsList(0, 6764, 0, 0, list)).toBe(0)
})

it('carries the Sing Sing walkway into a grounded entrance at the west end', () => {
  const list = crossingsOf(MEASURED_LINES.find(l => l.id === 'poughkeepsie-penn')!.crossings)
  const path = list.find(c => c.kind === 'over' && Math.abs(c.points[c.mid].past - 69365) < 2)!
  const door = path.points.at(-1)!, acc = newAcc()
  buildCrossing(acc, path, list, {
    world: (past, lat) => ({ x: lat, z: past - door.past }), railY: () => 0, track2: () => TRACK2_M,
    ground: () => -1, anchor: { x: 0, y: 0, z: 0 }, dryM: -Infinity
  })
  const face: number[] = []
  for (let i = 0; i < acc.pos.length; i += 3) {
    if (Math.abs(acc.pos[i] - door.lat) < 0.3 && Math.abs(acc.pos[i + 2]) < 2.5) face.push(acc.pos[i + 1])
  }
  expect(Math.min(...face)).toBeLessThan(-1)
  expect(Math.max(...face)).toBeGreaterThan(door.h + 2)
  expect(path.points[path.hi].lat).toBeCloseTo(door.lat)
})

describe.each(surveyedLines().filter(({ line }) => line.crossings))('crossings of the open line $line.id', ({ line, stopS, reversal }) => {
  const baseS = stopS + (reversal ? TERMINUS_BUFFER_AHEAD_M : 0), list = crossingsOf(line.crossings)
  const land = (lat: number, past: number) => applyCrossings(-0.6, baseS + past, lat, 0)
  const place = { world: (past: number, lat: number) => ({ x: lat, z: -past }), railY: () => 0, track2: () => TRACK2_M, ground: land, anchor: { x: 0, y: 0, z: 0 }, dryM: -Infinity }

  it('leaves room for the trains and for the traffic below them', () => {
    if (line.id === 'skjoldungen-tasiilaq') expect(list).toHaveLength(0)
    else expect(list.length).toBeGreaterThanOrEqual(FEW_CROSSINGS[line.id] ?? 45)
    const faults: string[] = []
    const clear = (at: string, from: number, to: number, build: (acc: Built) => void) => faults.push(...inTrain(from - 60, to + 60, build).slice(0, 1).map((hit) => `${at} stands in the way of a train: ${hit}`))
    for (const m of mouthsOf(line.crossings)) clear(`tunnel mouth at ${Math.round(m.past)} m`, m.past, m.past, (acc) => buildMouth(acc, m, place))
    for (const c of list) {
      const at = `${c.kind} at ${Math.round(c.points[c.mid].past)} m`
      clear(at, c.from, c.to, (acc) => buildCrossing(acc, c, list, line.id === 'port-cartier-sept-iles' && c.kind === 'water' ? { ...place, tidalSpan: true } : place))
      if (c.kind === 'under' && !c.low && c.crossesRail !== false) for (const lat of [-4, 2, 8]) {
        const street = crossingAt(c, lat)
        // A path beside a lake cannot go lower than its water.
        const lake = legWaterY(baseS + street.past) - evaluateElevation(baseS + street.past) + 0.5
        if (street.h > Math.max(-2.5, lake) || land(lat, street.past) > street.h + 0.05) faults.push(`${at} is closed ${lat} m to the side`)
      }
    }
    expect(faults).toEqual([])
  })
})

it.each([['north', NORTH_CROSSINGS], ['coast', COAST_CROSSINGS]] as const)('keeps every bridge part of the Portland line (%s) out of the train', (_, data) => {
  const list = decodeCrossings(data), near = (past: number) => list.filter((c) => past > c.from - 80 && past < c.to + 80)
  const place = { world: (past: number, lat: number) => ({ x: lat, z: -past }), railY: () => 0, track2: () => TRACK2_M, ground: (lat: number, z: number) => applyCrossingsList(-0.6, -z, lat, 0, near(-z)), anchor: { x: 0, y: 0, z: 0 }, dryM: -Infinity }
  const faults = list.filter((c: Crossing) => c.kind === 'over').flatMap((c) => inTrain(c.from - 60, c.to + 60, (acc) => buildCrossing(acc, c, list, place)))
  expect(faults).toEqual([])
})

it('lays no street on the bed beside an underpass, and keeps the one below the bridge at the bottom', () => {
  // The bed lies 0.4 m under the rails. The land beside it lies 5 m lower, and so does the opening under the bridge from 0 m on.
  const surface = { evaluateWorldSurface: (x: number, z: number) => ({ nearestS: -z, lateralM: x, trackElev: 0 }), sampleGridTriangleHeight: () => ({ y: 0 }) }
  const land = (x: number, z: number) => (z > 0 && Math.abs(x) < 8 ? -0.4 : -5), onBed = bedOfLine(surface, [], 0), world = (past: number, lat: number) => ({ x: lat, z: -past }), anchor = { x: 0, y: 0, z: 0 }
  const acc = newAcc(), street = (points: [number, number][]): TownRoad => ({ cls: 6, oneway: false, halfM: 3, points, from: Math.min(...points.map(([p]) => p)), to: Math.max(...points.map(([p]) => p)) })
  buildTownRoad(acc, street([[-40, 5], [30, 5]]), world, land, anchor, -Infinity, undefined, undefined, onBed)
  buildTownRoad(acc, street([[1, -20], [1, 20]]), world, land, anchor, -Infinity, undefined, undefined, onBed)
  const heights = acc.pos.filter((_, i) => i % 3 === 1)
  expect(heights.length).toBeGreaterThan(8)
  expect(Math.max(...heights)).toBeLessThan(-4.5)
})

it('carries a street along a slope nearly level on a wall, and joins another street there at one level height', () => {
  const world = (past: number, lat: number) => ({ x: lat, z: past }), slope = (x: number) => x * 0.6, anchor = { x: 0, y: 0, z: 0 }
  const street: TownRoad = { cls: 6, oneway: false, halfM: 2.5, points: [[0, 20], [60, 20], [120, 20]], from: 0, to: 120 }
  const side: TownRoad = { cls: 6, oneway: false, halfM: 2.5, points: [[60, 20], [60, 60]], from: 60, to: 60 }
  const acc = newAcc()
  const layout = prepareRoadTileLayout([street, side], world, slope), sideAcc = newAcc()
  buildTownRoad(acc, street, world, slope, anchor, -Infinity, undefined, layout)
  buildTownRoad(sideAcc, side, world, slope, anchor, -Infinity, undefined, layout)
  const edge = (z: number, x: number) => { for (let i = 0; i < acc.pos.length; i += 3) if (acc.nrm[i + 1] > 0.9 && Math.abs(acc.pos[i] - x) < 0.01 && Math.abs(acc.pos[i + 2] - z) < 4) return acc.pos[i + 1]; return NaN }
  expect(Math.abs(edge(30, 22.5) - edge(30, 17.5))).toBeLessThan(0.5)
  expect(edge(30, 22.5)).toBeGreaterThan(slope(22.5))
  expect(Math.abs(edge(60, 22.5) - edge(60, 17.5))).toBeLessThan(0.5)
  expect((sideAcc.pos[1] + sideAcc.pos[4]) / 2).toBeCloseTo((edge(60, 22.5) + edge(60, 17.5)) / 2, 1)
  expect(Math.min(...acc.pos.filter((_, i) => i % 3 === 1 && Math.abs(acc.pos[i + 1] - 30) < 4))).toBeLessThan(slope(17.5))
})

it('keeps a path under the line beside Lake Zürich out of the water', async () => {
  await loadScapes()
  const l = surveyedLines().find((o) => o.line.id === 'zurich-sargans')!, baseS = l.stopS + TERMINUS_BUFFER_AHEAD_M
  const under = crossingsOf(l.line.crossings).filter((c) => c.kind === 'under' && Number.isFinite(legWaterY(baseS + c.points[c.mid].past)))
  expect(under.length).toBeGreaterThan(10)
  for (const c of under) for (const p of c.points) expect(evaluateElevation(baseS + p.past) + p.h, `${Math.round(p.past)} m`).toBeGreaterThan(legWaterY(baseS + p.past))
})

it('flattens skewed interstate overbridge approaches (syr-km233 I-90) and anchors US highway furniture', () => {
  const l = surveyedLines().find((o) => o.line.id === 'syracuse-albany')!
  const list = crossingsOf(l.line.crossings)
  const i90 = list.filter((c) => c.kind === 'over' && c.cls === 0 && Math.abs(c.points[c.mid].past - 233838) < 40)
  expect(i90.length).toBe(2)
  const world = (past: number, lat: number) => ({ x: past, z: lat })
  const ground = (x: number, z: number) => applyCrossingsList(0, x, z, 0, list)
  const furniture = new HighwayFurnitureCollector()
  for (const c of i90) {
    const acc = newAcc()
    const anchor = { x: c.points[c.mid].past, y: 0, z: 0 }
    buildCrossing(acc, c, list, { world, railY: () => 0, track2: () => TRACK2_M, ground, anchor, dryM: -100, steelBridges: true, electrified: false, furniture })
    const roadCode = 16 / 255
    const rows: number[] = []
    for (let i = 0; i < acc.pos.length / 3; i++) {
      if (Math.abs(acc.tint[i * 4 + 3] - roadCode) < 0.005 && acc.nrm[i * 3 + 1] > 0.9) rows.push(acc.pos[i * 3 + 1])
    }
    const maxDataH = Math.max(...c.points.map((p) => p.h))
    expect(Math.max(...rows)).toBeLessThanOrEqual(maxDataH + 0.35)
    for (let i = 0; i + 1 < rows.length; i += 2) {
      expect(Math.abs(rows[i] - rows[i + 1])).toBeLessThanOrEqual(0.5)
    }
  }
  expect(furniture.counts.barriers).toBeGreaterThan(100)
  expect(furniture.counts.guardrails).toBeGreaterThan(30)
  expect(furniture.counts.lights).toBeGreaterThanOrEqual(4)
  expect(furniture.counts.delineators).toBeGreaterThanOrEqual(30)

  // Highway ramp beside an elevated overbridge embankment (cls 5 oneway) must stay laterally flat (no 18.59 m sky-spike / 13.1 m twist).
  const rampAcc = newAcc()
  const rampWorld = (past: number, lat: number) => ({ x: lat, z: past })
  const rampGround = (x: number, _z: number) => (x < 14 ? 4.3 : x < 17 ? 14.1 : 14.1 - (x - 17) * 0.4)
  const ramp: TownRoad = { cls: 5, oneway: true, halfM: 4, points: [[0, 16], [10, 18]], from: 0, to: 10 }
  buildTownRoad(rampAcc, ramp, rampWorld, rampGround, { x: 0, y: 0, z: 0 }, -Infinity)
  const rampRows: number[] = []
  for (let i = 0; i < rampAcc.pos.length / 3; i++) {
    if (Math.abs(rampAcc.tint[i * 4 + 3] - (16 + 5) / 255) < 0.002 && rampAcc.nrm[i * 3 + 1] > 0.9) rampRows.push(rampAcc.pos[i * 3 + 1])
  }
  expect(Math.max(...rampRows)).toBeLessThanOrEqual(14.6)
  for (let i = 0; i + 1 < rampRows.length; i += 2) {
    expect(Math.abs(rampRows[i] - rampRows[i + 1])).toBeLessThanOrEqual(0.5)
  }

  // Ramp overlapping a cls 0 overbridge Crossing must report inside-other-highway so no mid-lane merge guardrail spawns.
  const syrLayout = prepareRoadTileLayout([], world, () => 0, i90, () => 0)
  const overMid = i90[1].points[i90[1].mid]
  expect(syrLayout.isInsideOtherHighway(ramp, overMid.past, overMid.lat, overMid.h)).toBe(true)
  expect(syrLayout.isInsideOtherHighway(ramp, overMid.past, overMid.lat + 40, overMid.h)).toBe(false)
})

it('resolves US house-on-street bounding-box overlaps without deleting buildings', () => {
  const houses: TownHouse[] = [
    // Oversized 60x26 m warehouse whose inner edge (lat 27..53) overlaps a cls 6 street running at lat = 29 (halfM 2.75).
    { past: 100, lateralM: 40, turn: 0, lengthM: 60, widthM: 26, heightM: 8 },
    // Compact 10x8 m house grazed by a street -> nudged at full size rather than deleted.
    { past: 200, lateralM: 35, turn: 0, lengthM: 10, widthM: 8, heightM: 6 },
    // Sandwiched building between two close parallel streets -> clamped to >= 4 m, never deleted.
    { past: 300, lateralM: 40, turn: 0, lengthM: 12, widthM: 10, heightM: 6 }
  ]
  const roads: TownRoad[] = [
    { cls: 6, oneway: false, halfM: 2.75, points: [[60, 29], [140, 29]], from: 60, to: 140 },
    { cls: 6, oneway: false, halfM: 2.75, points: [[180, 32], [220, 32]], from: 180, to: 220 },
    { cls: 6, oneway: false, halfM: 2.75, points: [[280, 36.5], [320, 36.5]], from: 280, to: 320 },
    { cls: 6, oneway: false, halfM: 2.75, points: [[280, 43.5], [320, 43.5]], from: 280, to: 320 }
  ]
  const adjusted = resolveHouseStreetOverlaps(houses, roads)
  expect(adjusted).toBe(3)
  expect(houses).toHaveLength(3)
  // Large warehouse trimmed cleanly clear of street at lat 29 + 2.75 = 31.75 m.
  expect(houses[0].lateralM - houses[0].widthM * 0.5).toBeGreaterThanOrEqual(31.75)
  expect(houses[0].lengthM).toBe(60)
  // Compact house nudged away from track at full 10x8 m size.
  expect(houses[1].lengthM).toBe(10)
  expect(houses[1].widthM).toBe(8)
  expect(houses[1].lateralM - houses[1].widthM * 0.5).toBeGreaterThanOrEqual(34.75)
  // Sandwiched building kept alive at >= 4 m minimum size.
  expect(houses[2].lengthM).toBeGreaterThanOrEqual(4)
  expect(houses[2].widthM).toBeGreaterThanOrEqual(4)
})

it('anchors short steep-valley road-bridge abutments at grounded bank ends instead of mid-span', () => {
  const world = (past: number, lat: number) => ({ x: lat, z: past })
  // Steep V-notch: banks at x = -11 (y = 20) and x = +10.5 (y = 29), plunging to y = 14 at center.
  const ground = (x: number, _z: number) => {
    if (x <= -10) return 20
    if (x >= 9.5) return 29
    return 14
  }
  const bridge: TownRoad = { cls: 6, oneway: false, bridge: true, halfM: 2.75, points: [[0, 10.5], [0, -11]], from: 0, to: 0 }
  const layout = prepareRoadTileLayout([bridge], world, ground)
  const acc = newAcc()
  buildTownRoad(acc, bridge, world, ground, { x: 0, y: 0, z: 0 }, -Infinity, undefined, layout)
  // Tall vertical abutment faces (EDGE_CONCRETE_CODE) must sit near the outer banks (|x| >= 8.5), not mid-notch.
  const concreteCode = 13 / 255
  const abutCenters: number[] = []
  for (let i = 0; i < acc.idx.length; i += 6) {
    const i0 = acc.idx[i]
    if (Math.abs(acc.tint[i0 * 4 + 3] - concreteCode) > 0.002) continue
    const xs: number[] = [], ys: number[] = []
    for (let k = 0; k < 6; k++) {
      const vi = acc.idx[i + k]
      xs.push(acc.pos[vi * 3])
      ys.push(acc.pos[vi * 3 + 1])
    }
    const spanY = Math.max(...ys) - Math.min(...ys)
    const spanX = Math.max(...xs) - Math.min(...xs)
    if (spanY > 3.5 && spanX < 5) abutCenters.push((Math.min(...xs) + Math.max(...xs)) * 0.5)
  }
  for (const cx of abutCenters) {
    expect(Math.abs(cx)).toBeGreaterThanOrEqual(8.5)
  }
})

it('keeps open river-bridge ends elevated, promotes wet highway shorelines to causeways, blocks motorway T-snaps, and clears piers off parallel highways', () => {
  const world = (past: number, lat: number) => ({ x: lat, z: past })
  // 1. Open mid-river bridge end (e.g. I-84 / I-287 / GWB / Bear Mtn): dry bluff at lat=-20 (y=24), water at lat=+140 (y=1 < dryM=4.5).
  const riverGround = (x: number, _z: number) => (x < 0 ? 24 : 1)
  const riverBridge: TownRoad = { cls: 0, oneway: true, bridge: true, halfM: 5.75, points: [[0, -20], [0, 140]], from: 0, to: 0 }
  const riverLayout = prepareRoadTileLayout([riverBridge], world, riverGround, undefined, undefined, 4.5)
  expect(riverLayout.deckAt(riverBridge, 0)).toBeCloseTo(24, 1)
  expect(riverLayout.deckAt(riverBridge, 160)).toBeCloseTo(24, 1)
  expect(riverLayout.bridges.get(riverBridge)?.endBridgeConn).toBe(true)

  // 2. Waterfront highway causeway (e.g. HHP SB at km 108.16): two non-bridge cls=0 segments sharing a wet joint (y=1.8 < dryM=4.5) between dry ends (y=11.4).
  const coveGround = (_x: number, z: number) => (Math.abs(z - 150) < 40 ? 1.8 : 11.4)
  const hwyA: TownRoad = { cls: 0, oneway: true, halfM: 5.75, points: [[0, 35], [150, 35]], from: 0, to: 150 }
  const hwyB: TownRoad = { cls: 0, oneway: true, halfM: 5.75, points: [[150, 35], [300, 35]], from: 150, to: 300 }
  const coveLayout = prepareRoadTileLayout([hwyA, hwyB], world, coveGround, undefined, undefined, 4.5)
  expect(coveLayout.deckAt(hwyA, 150)).toBeCloseTo(11.4, 1)
  expect(coveLayout.deckAt(hwyB, 0)).toBeCloseTo(11.4, 1)

  // 3. Step 5 T-junction snap must NEVER bridge a loose stub onto a cls<=1 motorway or across mismatched bridge/ground states.
  const mwy: TownRoad = { cls: 0, oneway: true, bridge: true, halfM: 5.75, points: [[0, 30], [200, 30]], from: 0, to: 200 }
  const stub: TownRoad = { cls: 5, oneway: true, bridge: false, halfM: 2.5, points: [[80, 14], [100, 21]], from: 80, to: 100 }
  const snapAcc = newAcc()
  const flatGround = () => 10
  const snapLayout = prepareRoadTileLayout([mwy, stub], world, flatGround)
  buildTownRoadJunctions(snapAcc, [mwy, stub], 0, 200, world, flatGround, { x: 0, y: 0, z: 0 }, -Infinity, undefined, snapLayout)
  expect(snapAcc.pos.length).toBe(0)

  // 4. Crossing pier clearance check (road=null) must reject piers placed inside a lower parallel highway (e.g. GWB over HHP).
  const hhp: TownRoad = { cls: 0, oneway: true, halfM: 5.75, points: [[0, -13], [200, -13]], from: 0, to: 200 }
  const gwbLayout = prepareRoadTileLayout([hhp], world, flatGround)
  expect(gwbLayout.clearForPier(null, -13, 100, 28)).toBe(false)
  expect(gwbLayout.clearForPier(null, -25, 100, 28)).toBe(true)

  // 5. Mountain side-slope bridge abutment (Bear Mountain Bridge / US-9): bridge endpoint matches landing highway embankment height,
  //    deck stays laterally level (no 5.5 m sideways roll), and two-way cls<=1 width steps taper flush.
  const cliffGround = (_x: number, z: number) => 48.6 + (z - 10) * 0.35
  const brWide: TownRoad = { cls: 1, oneway: false, bridge: true, halfM: 5.5, points: [[10, 35], [10, 0]], from: 10, to: 10 }
  const brNarrow: TownRoad = { cls: 1, oneway: false, bridge: true, halfM: 3.75, points: [[10, 60], [10, 35]], from: 10, to: 10 }
  const landHwy: TownRoad = { cls: 1, oneway: false, bridge: false, halfM: 5.5, points: [[10, 0], [10, -25]], from: 10, to: 10 }
  const cliffLayout = prepareRoadTileLayout([brNarrow, brWide, landHwy], world, cliffGround)
  expect(cliffLayout.deckAt(brWide, 35)).toBeGreaterThan(49.8) // Matches embankment highway topG (~50.4 m), not raw gMid (48.6 m).
  expect(cliffLayout.widths.get(brWide)?.leftStart).toBeCloseTo(3.75, 2)
  const cliffAcc = newAcc()
  buildTownRoad(cliffAcc, brWide, world, cliffGround, { x: 0, y: 0, z: 0 }, -Infinity, undefined, cliffLayout)
  const deckRows: number[] = []
  for (let i = 0; i < cliffAcc.pos.length / 3; i++) {
    if (Math.abs(cliffAcc.tint[i * 4 + 3] - (16 + 1) / 255) < 0.002 && cliffAcc.nrm[i * 3 + 1] > 0.9) deckRows.push(cliffAcc.pos[i * 3 + 1])
  }
  for (let i = 0; i + 1 < deckRows.length; i += 2) {
    expect(Math.abs(deckRows[i] - deckRows[i + 1])).toBeLessThanOrEqual(0.5)
  }

  // 6. Bear Mountain East Approach systemic guards:
  //    (a) Steep uphill cliff shelf caps uplift to <= 2.4 m above centerline (never launches road 6+ m into air).
  //    (b) Trunk/highway suppresses guardrails/barriers across joining ramp & secondary mouths (both sides).
  //    (c) Landmark pier exclusion callback clears generic columns inside suspension bridge spans.
  const sheerCliff = (x: number, _z: number) => 50 + x * 1.4 // +5.25 m uphill at halfM=3.75
  const shelfRoad: TownRoad = { cls: 1, oneway: false, halfM: 3.75, points: [[0, 0], [40, 0]], from: 0, to: 40 }
  const shelfAcc = newAcc()
  buildTownRoad(shelfAcc, shelfRoad, world, sheerCliff, { x: 0, y: 0, z: 0 }, -Infinity)
  const shelfYs: number[] = []
  for (let i = 0; i < shelfAcc.pos.length / 3; i++) {
    if (Math.abs(shelfAcc.tint[i * 4 + 3] - (16 + 1) / 255) < 0.002 && shelfAcc.nrm[i * 3 + 1] > 0.9) shelfYs.push(shelfAcc.pos[i * 3 + 1])
  }
  expect(Math.max(...shelfYs)).toBeLessThanOrEqual(52.2) // <= gMid(50) + 1.8 + lift

  const trunkMain: TownRoad = { cls: 1, oneway: false, halfM: 5.5, points: [[0, 0], [40, 0]], from: 0, to: 40 }
  const joiningSec: TownRoad = { cls: 3, oneway: true, halfM: 1.875, points: [[20, -25], [20, 0]], from: 20, to: 20 }
  const juncLayout = prepareRoadTileLayout([trunkMain, joiningSec], world, flatGround, undefined, undefined, -Infinity, (x, _z) => x > 10 && x < 200)
  // Left edge of trunkMain at z=20 facing joiningSec (x=-5.5, outward ox=-1) is blocked by joiningSec.
  expect(juncLayout.isInsideOtherHighway(trunkMain, -5.5, 20, 10, -1, 0)).toBe(true)
  // Opposite outer edge (x=+5.5, outward ox=+1) stays clear for continuous outer guardrail.
  expect(juncLayout.isInsideOtherHighway(trunkMain, 5.5, 20, 10, 1, 0)).toBe(false)
  // Landmark excludePier suppresses piers inside suspension span x in (10, 200).
  expect(juncLayout.clearForPier(trunkMain, 80, 35, 55)).toBe(false)
  expect(juncLayout.clearForPier(trunkMain, -20, 35, 55)).toBe(true)
})

it('keeps the I-90 through decks apart and guards the median above the Cleveland tracks', () => {
  const list = crossingsOf(MEASURED_LINES.find(l => l.id === 'toledo-cleveland')!.crossings)
  const through = list.filter(c => c.kind === 'over' && c.cls === 0 && Math.abs(c.points[c.mid].past - 163515) < 21)
    .sort((a, b) => a.points[a.mid].past - b.points[b.mid].past)
  expect(through).toHaveLength(2)
  const [east, west] = through
  const gap = (lat: number) => [crossingAt(east, lat).past + east.halfM, crossingAt(west, lat).past - west.halfM]
  for (let lat = -135; lat <= 135; lat++) {
    const [a, b] = gap(lat)
    expect(b - a, `median at ${lat} m`).toBeGreaterThan(1.6)
  }
  class Barriers extends HighwayFurnitureCollector {
    guardsMedian() {
      return this.barriers.some(({ x, z }) => {
        const [a, b] = gap(z)
        return Math.abs(z) < 4 && x > a - 0.5 && x < b + 0.5
      })
    }
  }
  for (const c of through) {
    const furniture = new Barriers()
    buildCrossing(newAcc(), c, list, {
      world: (x, z) => ({ x, z }), railY: () => 0, track2: () => TRACK2_M, ground: () => 0,
      anchor: { x: 0, y: 0, z: 0 }, dryM: -Infinity, furniture
    })
    expect(furniture.guardsMedian()).toBe(true)
  }
})

it('continues two-way US 6 through the Huron stream and out to the next junction', async () => {
  const line = MEASURED_LINES.find(l => l.id === 'toledo-cleveland')!
  const { roads } = decodeRoads(await line.roads!())
  const highway = roads.filter(r => r.cls === 2 && !r.oneway && r.to > 82320 && r.from < 83010 &&
    r.points.every(([, right]) => Math.abs(right + 22) < 4)).sort((a, b) => a.from - b.from)
  let end = 82320
  for (const r of highway) {
    expect(r.from, `gap beyond ${end} m`).toBeLessThanOrEqual(end)
    end = Math.max(end, r.to)
  }
  expect(end).toBeGreaterThanOrEqual(83010)
})
