/**
 * Rides an open leg from stop to stop without a screen and finds the places where a rider would see a fault. It builds the
 * land, the houses, the streets and the bridges with the code of the game (src/world/stations/LegTowns.ts) and measures them.
 * The areas of the stations have their own list: tools/station-refs/suspects.mjs with a kit id.
 */
import { readFileSync, existsSync } from 'node:fs'
import { loadSourceModules } from '../../../scripts/lib/ssr.mjs'
import { loadStationRoadGraph } from '../../station-packs/bakeGlb.mjs'
import { clearanceSweep } from '../../station-packs/clearance.mjs'
import { roadPaint } from './roadPaint.mjs'
import { readRoads, roadShape } from './roadShape.mjs'

const MODULES = {
  open: '/src/world/openStations.ts', net: '/src/world/GlobalRailNetwork.ts', map: '/src/ui/worldMapData.ts', splines: '/src/world/WorldSpline.ts',
  surfaces: '/src/world/UnifiedWorldSurface.ts', scape: '/src/world/legScape.ts', towns: '/src/world/stations/LegTowns.ts', roads: '/src/world/stations/legRoads.ts',
  crossings: '/src/world/crossings.ts', structures: '/src/world/regions/LegStructures.ts', kits: '/src/world/stations/stationKits.ts',
  second: '/src/world/secondTrack.ts', real: '/src/world/realTrack.ts', deltas: '/src/generated/realTrackLines.ts', geometry: '/src/world/stations/StationKitGeometry.ts',
  service: '/src/world/boston/BostonService.ts', route: '/src/world/boston/portland/route.ts', rail: '/src/world/boston/portland/geometry.ts', branch: '/src/world/boston/portland/towns.ts',
  marks: '/src/world/stations/roadMarks.ts', rules: '/src/world/stations/roadMarkingRules.ts'
}

const TILE_M = 3_000
/** So far out of Boston South the game calls the ride a start. */
const LAUNCH_M = 900
/** Rows of the land beside the line. */
const ROW_M = 6
const TRACK_HALF_M = 1.6
/** A rail or a street under this much land is covered. */
const COVERED_M = 0.05
/** So far over the land a street hangs. Its own bridges are left out. */
const HANGS_M = 1.2
/** A street on a slope has a wall under its low side; its middle is at most about this high. */
const STREET_WALL_M = 4.5
const STEEP = 0.4
/** So much of its height may stand in a slope. */
const HOUSE_SUNK = 0.7
const HOUSE_IN_STREET_M = 1
/** Between two rows of the land, near the line. */
const LAND_STEP_M = 6
const LAND_STEP_REACH_M = 110
/** Where the line curls, a stretch farther on than this lies beside this one, with land of its own. */
const OTHER_STRETCH_M = 1_000
const SEAM_STEP_M = 32
/** The land beside a bridge or an underpass is a wall. */
const WALL_M = 14
const ABUTMENT_REACH_M = 45
/** The bed hides what lies under it. */
const BED_M = [-8.5, 12.7]
/** A street comes down from its bridge within this distance. */
const RAMP_M = 10
/** The streets of a station reach so far from its stop. */
const STATION_M = 11_500
const BESIDE_LINE_M = 30
/** Less room than this under the rail is a bank and no bridge. */
const OPEN_UNDER_M = 1.5
const GAP_M = [3, 60]
const JOIN_M = 3
/** A motorway that is not drawn between two blocks this high is in a tunnel. */
const MOUTH_HIGH_M = 5
const MOUTH_REACH_M = 25
/** Service roads, footpaths and farm tracks really do end in a yard or a field. */
const PATH_CLASS = 8
/** A rider looks at a place from here, metres along the line from it, and from this high over the rail. */
const SIGHT_M = [0, -60, 60, -150, 150, -300, 300]
const SEAT_UP_M = 2.6
const OUTSIDE_UP_M = 30
/** Suspects of one kind this near to each other are one place. */
const SAME_PLACE_M = 45

/**
 * What each kind of fault weighs in the ranking, for one metre of size at the window, and what its size means.
 * The size counts up to `most`, and a place loses half its weight at 60 m from the line.
 */
export const KINDS = {
  'thing-in-train': { weight: 60, most: 6, size: 'm of the line' },
  'land-over-rail': { weight: 40, most: 30, size: 'm of the line' },
  'land-step': { weight: 6, most: 20, size: 'm high' },
  'land-seam': { weight: 4, most: 20, size: 'm high' },
  'bridge-as-bank': { weight: 0.24, most: 300, size: 'm long' },
  'street-cut-by-line': { weight: 4, most: 20, size: 'm wide' },
  'bridge-end-in-air': { weight: 12, most: 10, size: 'm high' },
  'street-in-air': { weight: 10, most: 10, size: 'm high' },
  'street-under-land': { weight: 1, most: 60, size: 'm2' },
  'street-too-steep': { weight: 5, most: 10, size: 'm of rise' },
  'street-in-water': { weight: 1, most: 60, size: 'm2' },
  'street-gap': { weight: 2, most: 40, size: 'm long' },
  'street-ends-at-line': { weight: 1.5, most: 12, size: 'm wide' },
  'support-in-street': { weight: 6, most: 12, size: 'm high' },
  'support-too-big': { weight: 5, most: 15, size: 'm high' },
  'streets-collide': { weight: 12, most: 4, size: 'm apart' },
  'carriageways-overlap': { weight: 8, most: 8, size: 'm wide' },
  'median-step': { weight: 10, most: 4, size: 'm high' },
  'highway-uneven': { weight: 3, most: 15, size: '% of grade' },
  'house-in-air': { weight: 15, most: 10, size: 'm high' },
  'house-in-land': { weight: 5, most: 10, size: 'm deep' },
  'house-in-water': { weight: 25, most: 4, size: 'corners' },
  'house-on-street': { weight: 8, most: 10, size: 'm deep' },
  'street-step': { weight: 2, most: 8, size: 'm wider' },
  'bridge-low': { weight: 8, most: 4, size: 'm too low' },
  'mark-floats': { weight: 1, most: 1, size: 'mark' },
  'mark-doubled': { weight: 1, most: 1, size: 'mark' },
  'mark-broken': { weight: 0.2, most: 20, size: 'm or pieces' },
  'mark-missing': { weight: 1, most: 3, size: 'm deep' },
  'line-broken': { weight: 1, most: 1, size: 'line' },
  'line-across-street': { weight: 0.5, most: 10, size: 'm long' }
}

export async function openWorld() {
  // The house models of the US do not load without a browser. The houses are measured from the data.
  const { warn, error } = console
  for (const [name, log] of [['warn', warn], ['error', error]]) console[name] = (...a) => { if (!String(a[0]).includes('usUrbanKit')) log(...a) }
  // An older commit that runLeg.mjs compares with has no module for what came later.
  const known = Object.entries(MODULES).filter(([, path]) => existsSync(`.${path}`)), { server, modules } = await loadSourceModules(known.map((k) => k[1])), m = Object.fromEntries(known.map(([k], i) => [k, modules[i]]))
  const undelta = (text) => { let v = 0; return text.split(',').map((d) => (v += Number(d))) }
  for (const [id, l] of Object.entries(m.deltas.REAL_TRACK_LINE_DELTAS)) m.real.setRealTrackLine(id, { terminus: l.terminus, inbound: undelta(l.inbound), outbound: undelta(l.outbound) })
  await m.scape.loadScapes()
  for (const id of m.open.OPEN_SECTIONS.flat()) {
    const file = `public/stations/${id}.terrain.json`
    if (existsSync(file)) m.kits.setStationKitTerrain(id, m.kits.decodeStationKitTerrain(JSON.parse(readFileSync(file, 'utf8'))))
  }
  return { m, legs: openLegs(m), close: () => server.close() }
}

/** `s` is a route distance of the game and `fromStop` the metres from the first stop. The legs past Boston lie on a route of their own. */
function openLegs({ open, net, service, route, rail: { portlandGeometry: rail }, branch }) {
  const SOUTH_S = service.SOUTH_S, portland = route.portlandStationSites.find((p) => p.pack === 'r2-portland-transportation-center').d
  const past = { 'boston-south': ['north', rail.toe, rail.end, 2 * rail.stop], 'portland-me': ['west', Math.min(portland, rail.junction), rail.freeport, portland], freeport: ['west', rail.freeport, rail.brunswick, rail.freeport] }
  return open.OPEN_SECTIONS.flatMap((section) => section.slice(1).map((to, i) => {
    const from = section[i], id = `${from} – ${to}`, spec = net.GLOBAL_LEGS.find((l) => l.fromStationId === from)
    if (past[from]) {
      const [leg, a, b, stop] = past[from]
      return { id, from, to, spec, branch: { leg, d: (s) => SOUTH_S - s }, fromS: SOUTH_S - a, toS: SOUTH_S - b, fromStop: (s) => stop - (SOUTH_S - s), at: (s) => branch.portlandTowns(leg === 'west' ? 'coast' : leg)(s) }
    }
    const stopS = net.getStationStopS(spec.fromStationIndex + 1)
    return { id, from, to, spec, branch: null, fromS: stopS, toS: stopS + spec.lengthM, fromStop: (s) => s - stopS, at: null }
  }))
}

/** The cut from Boston South to the change of ends at Allston. The train runs it against the route distance, so it is no leg of the inspector. */
export function bostonWestCut({ m: { service: { SOUTH_S }, rail: { portlandGeometry: rail }, branch } }) {
  return { id: 'boston-south – allston', from: 'boston-south', to: 'allston', spec: null, back: true, branch: { leg: 'west', d: (s) => SOUTH_S - s }, fromS: SOUTH_S - rail.stop, toS: SOUTH_S, fromStop: (s) => SOUTH_S - s, at: branch.portlandTowns('west') }
}

/** Position on the map of a place beside the line. */
export function latLonOf({ m }, leg, s, right) {
  let line
  if (leg.branch) {
    const r = new m.route.PortlandRoute()
    line = [0, 10].map((d) => { r.distance = leg.branch.d(s + d); r.leg = leg.branch.leg; const { lat, lon } = r.place({ x: 0, z: 0 }); return [lon, lat] })
  } else {
    const way = m.map.WORLD_LEG_WAYPOINTS[leg.spec.index], step = (a, b) => 111_195 * Math.hypot(b[1] - a[1], (b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180))
    leg.way ??= way.reduce((sum, p, k) => [...sum, k ? sum[k - 1] + step(way[k - 1], p) : 0], [])
    line = [0, 10].map((d) => {
      const along = Math.min(1, Math.max(0, (s + d - leg.fromS) / (leg.toS - leg.fromS))) * leg.way.at(-1), k = Math.max(1, leg.way.findIndex((v) => v >= along)), u = (along - leg.way[k - 1]) / (leg.way[k] - leg.way[k - 1] || 1)
      return [0, 1].map((i) => way[k - 1][i] + (way[k][i] - way[k - 1][i]) * u)
    })
  }
  const [[lon, lat], [lon1, lat1]] = line, k = Math.cos((lat * Math.PI) / 180), bearing = Math.atan2((lon1 - lon) * k, lat1 - lat)
  return { lat: lat - (Math.sin(bearing) * right) / 111_195, lon: lon + (Math.cos(bearing) * right) / 111_195 / k, bearing }
}

/** A saved ride of the game that stands at `s` of a leg past Boston, as src/stations/PortlandMotion.ts takes it back. */
export function savedRideAt({ m: { net, service } }, leg, s) {
  if (!leg.branch) return null
  const d = leg.branch.d(Math.min(leg.toS, Math.max(leg.fromS, s)))
  const [stage, next] = leg.back ? [d > LAUNCH_M ? 'west' : 'launch', service.PORTLAND] : { 'boston-south': ['north', service.PORTLAND], 'portland-me': ['coast', service.FREEPORT], freeport: ['extension', service.BRUNSWICK] }[leg.from]
  return { routeM: service.SOUTH_S - d - net.sceneryShift(service.SOUTH_S), route: 'allston-reading-ptc-v1', stage, d, direction: leg.back ? 1 : -1, carry: 0, next, phase: 'cruising', speedMs: 5, dwell: 0, hold: false }
}

/** The line, the land and the towns of a leg as the game builds them, without a screen. */
export async function layOut({ m }, leg) {
  const spline = new m.splines.WorldSpline(leg.fromS + 1)
  if (leg.branch) {
    spline.bostonDeparture = true
    spline.portland = new m.route.PortlandRoute()
    spline.portland.leg = leg.branch.leg
  }
  const surface = new m.surfaces.UnifiedWorldSurface(spline), legKey = leg.branch?.leg
  const goTo = (s) => {
    if (spline.portland) spline.portland.distance = leg.branch.d(s)
    spline.rebaseToS(s)
    spline.recenterOriginImmediate(s)
    surface.ensureCacheAround(s)
  }
  const place = leg.at ?? ((s) => m.scape.legLineAt(s, 8_100)), middleS = (leg.fromS + leg.toS) / 2, middle = place(middleS)
  goTo(middleS)
  const own = leg.at ? { leg: legKey, place: leg.at, on: (fn) => fn(), serves: () => true } : null
  const towns = new m.towns.LegTowns(spline, surface, new (await three()).MeshStandardNodeMaterial(), new (await three()).MeshStandardNodeMaterial(), () => own)
  const baseS = middleS - middle.past
  towns.line = middle.line
  towns.load(middle.line, middle.toGame, baseS)
  while (!towns.houses) await new Promise((r) => setTimeout(r, 5))
  return { spline, surface, towns, baseS, legKey, goTo, toGame: middle.toGame }
}

/** Every suspicious place of a leg, the worst first: `{ kind, s, km, right, size, what, score, count }`. */
export async function inspectLeg({ m }, leg, { reachM = 600, fromM = 0, toM = Infinity } = {}) {
  const { spline, surface, towns, baseS, legKey, goTo } = await layOut({ m }, leg), { computeTunnelFactor } = m.splines, found = []
  let tileS = 0
  const add = (kind, s, right, size, what, deep) => {
    const km = leg.fromStop(s)
    if (s < leg.fromS || s > leg.toS || km < fromM || km > toM || Math.abs(right) > reachM) return
    found.push({ kind, s, km, right, size, what, deep })
  }

  const tunnel = (s) => (spline.portland ? spline.portland.tunnel(s) : computeTunnelFactor(s))
  // Past Boston the game draws one track.
  const track2 = (s) => (leg.branch ? 0 : m.second.secondTrackAt(spline, s)?.m ?? 0)
  const zero = leg.fromS - leg.fromStop(leg.fromS), first = Math.max(leg.fromS, zero + fromM), last = Math.min(leg.toS, zero + toM)
  const streets = streetIndex(towns.roads?.roads ?? [], towns.crossings, stationStreets())
  // A rider sees no fault under a mountain.
  const open = (s) => [-15, 0, 15].every((d) => tunnel(s + d) <= 0)

  const bridges = leg.branch ? [] : m.structures.bridgesWithoutOpening(leg.spec).map(([a, b]) => [leg.spec.startS + a, leg.spec.startS + b])
  // The bed ends at a bridge with a wall, as high as the valley is deep.
  const abutments = leg.branch ? [] : m.structures.legStructures(leg.spec).filter((b) => b.kind === 'bridge')
  const atAbutment = (s, right) => Math.abs(right) < ABUTMENT_REACH_M && abutments.some((b) => {
    const skew = b.openAt ? Math.max(...[-1, 1].map((side) => Math.abs(b.openAt(side * right) - b.openAt(0)))) : 0
    return s > leg.spec.startS + b.startM - skew - WALL_M && s < leg.spec.startS + b.endM + skew + WALL_M
  }) || (Math.abs(right) < ABUTMENT_REACH_M && bridges.some(([a, b]) => s > a - WALL_M && s < b + WALL_M))
  for (let k = Math.max(0, Math.floor((first - baseS) / TILE_M)); k * TILE_M + baseS < last; k++) {
    const from = k * TILE_M, start = baseS + from
    tileS = start + TILE_M / 2
    goTo(tileS)
    const ground = m.roads.roadGround(surface, legKey)
    land(start)
    const tile = towns.start(k, baseS)
    while (tile.job && !tile.job.next().done);
    const meshes = tile.group.children.filter((c) => c.geometry && c.geometry.index && !c.isInstancedMesh), at = tile.anchor
    clearance(start, meshes, at)
    const roadMesh = meshes.find((c) => c.name.startsWith('LegRoads'))
    const drawn = roadMesh ? pavement(roadMesh, at, ground) : null
    const read = roadMesh && readRoads(roadMesh, at, m.geometry)
    if (drawn) gaps(from, drawn, read.boxes)
    if (read) roadShape(read, ground, (kind, x, z, size, what) => { const p = near(x, z); add(kind, p.nearestS, p.lateralM, size, what) })
    if (roadMesh) roadPaint({ mesh: roadMesh, anchor: at, m, towns, world: towns.world(baseS), double: m.rules.roadMarkingColours(m.net.GLOBAL_STATIONS.find((st) => st.id === towns.line.from)?.country).doubleCentre, rule: m.marks && m.rules.roadMarkRule(m.towns.lineCountry(towns.line)), from, to: from + TILE_M, add: (kind, x, z, size, what) => { const p = near(x, z); add(kind, p.nearestS, p.lateralM, size, what) } })
    houses(from, ground)
    decks(from, ground)
    towns.clear()
    await new Promise((r) => setImmediate(r))
  }
  cuts()
  towns.dispose()
  const ranked = rank(found)
  sight(ranked)
  return ranked

  /** From where a rider sees each place over the land: `seat`, `outside` from the camera over the train, or null. Nothing is seen from a tunnel. Trees and houses do not count. */
  function sight(list) {
    let here = -Infinity
    for (const f of [...list].sort((a, b) => a.s - b.s)) {
      if (Math.abs(f.s - here) > 1_000) goTo(here = f.s)
      const p = spline.sampleLocal(f.s), x = p.worldPos.x - p.flatLeft.x * f.right, z = p.worldPos.z - p.flatLeft.z * f.right, y = surface.evaluateWorldSurface(x, z).height + 2
      const clear = (up) => SIGHT_M.some((d) => {
        if (!open(f.s + d)) return false
        const e = spline.sampleLocal(f.s + d).worldPos, dx = x - e.x, dz = z - e.z, n = Math.ceil(Math.hypot(dx, dz) / 10)
        for (let k = 1; k < n; k++) if (surface.evaluateWorldSurface(e.x + (dx * k) / n, e.z + (dz * k) / n).height > e.y + up + ((y - e.y - up) * k) / n) return false
        return true
      })
      f.seen = clear(SEAT_UP_M) ? 'seat' : clear(OUTSIDE_UP_M) ? 'outside' : null
    }
  }

  function land(start) {
    const strip = new Map(), rowY = (s, lat) => surface.sampleRing0TriangleHeight(s, lat, strip, legKey).y
    for (const [a, b] of bridges) {
      const s = (a + b) / 2, under = []
      if (s < start || s >= start + TILE_M || !open(s)) continue
      for (let d = a; d <= b; d += 4) under.push(spline.sampleLocal(d).worldPos.y - rowY(d, 0))
      if (Math.max(...under) < OPEN_UNDER_M) add('bridge-as-bank', s, 0, b - a, `a mapped bridge of the line, ${Math.round(b - a)} m long, stands on solid land: no street or water is drawn under it`)
    }
    seams(start)
    let before = null
    const lats = m.splines.TERRAIN_LATERAL_OFFSETS.filter((l) => Math.abs(l) < LAND_STEP_REACH_M && Math.abs(l) > 8)
    for (let s = Math.ceil(start / ROW_M) * ROW_M; s < start + TILE_M; s += ROW_M) {
      if (s < leg.fromS || s > leg.toS || !open(s)) { before = null; continue }
      const rail = spline.sampleLocal(s).worldPos.y, two = track2(s)
      for (const [name, mid] of [['left', 0], ...(Math.abs(two) > 1 ? [['right', two]] : [])]) {
        const over = Math.max(...[-1, 0, 1].map((f) => rowY(s, mid + f * TRACK_HALF_M))) - rail
        if (over > -COVERED_M) add('land-over-rail', s, mid, ROW_M, `the land lies up to ${over.toFixed(1)} m over the rail of the ${name} track`)
      }
      const row = lats.map((l) => rowY(s, l))
      row.forEach((y, i) => {
        if (!Number.isFinite(y)) add('land-step', s, lats[i], LAND_STEP_M, 'a hole in the land')
        else if (before && Math.abs(y - before[i]) > LAND_STEP_M && !streets.atCrossing(s - baseS, lats[i]) && !atAbutment(s, lats[i])) add('land-step', s, lats[i], Math.abs(y - before[i]), `the land jumps by ${Math.abs(y - before[i]).toFixed(1)} m in ${ROW_M} m along the line`)
      })
      before = row
    }
  }

  /** Two stretches of the line give the land between them two heights. */
  function seams(start) {
    for (let s = start; s < start + TILE_M; s += SEAM_STEP_M) for (const side of [-1, 1]) {
      let before = null
      for (let lat = 120; lat <= reachM; lat += SEAM_STEP_M / 2) {
        const p = spline.sampleLocal(s), land = surface.evaluateWorldSurface(p.worldPos.x - p.flatLeft.x * lat * side, p.worldPos.z - p.flatLeft.z * lat * side)
        const jump = before && Math.abs(land.height - before.height)
        if (jump > LAND_STEP_M && Math.abs(land.nearestS - before.nearestS) > OTHER_STRETCH_M) add('land-seam', s, lat * side, jump, `the land falls ${jump.toFixed(0)} m where it meets the land of km ${(leg.fromStop(land.nearestS) / 1000).toFixed(1)}`)
        if (Math.abs(land.nearestS - s) > OTHER_STRETCH_M) break
        before = land
      }
    }
  }

  /** The streets that the kits of the two stations draw, in metres along the line and to its right. */
  function stationStreets() {
    if (leg.branch) return []
    return [[leg.from, leg.fromS], [leg.to, leg.toS]].flatMap(([id, stopS]) => {
      const file = `public/stations/${id}.json`
      if (!existsSync(file) || Math.max(leg.fromS, stopS - STATION_M) > last || Math.min(leg.toS, stopS + STATION_M) < first) return []
      goTo(stopS)
      const pose = surface.getStopWorldPos()(stopS), kit = JSON.parse(readFileSync(file, 'utf8')), out = []
      for (const row of [...(loadStationRoadGraph(id)?.edges ?? []), ...kit.roads]) {
        const { cls, halfWidthM: halfM, coordOffset } = m.geometry.decodeKitRoad(row), points = []
        for (let i = coordOffset; i + 1 < row.length; i += 2) {
          const a = row[i] / 10, l = row[i + 1] / 10, at = near(pose.x + pose.fx * a + pose.lx * l, pose.z + pose.fz * a + pose.lz * l)
          points.push([at.nearestS - baseS, at.lateralM])
        }
        if (points.some(([, r]) => Math.abs(r) < reachM)) out.push({ cls, halfM, points })
      }
      return out
    })
  }

  function clearance(start, meshes, anchor) {
    const main = [], second = []
    for (let s = start - 100; s <= start + TILE_M + 100; s += 2) {
      const p = spline.sampleLocal(s), two = track2(s)
      const point = (right) => ({ x: p.worldPos.x - anchor.x - p.flatLeft.x * right, y: p.worldPos.y - anchor.y, z: p.worldPos.z - anchor.z - p.flatLeft.z * right, d: s })
      main.push(point(0))
      if (Math.abs(two) > 1) second.push(point(two))
    }
    const sweep = clearanceSweep({ main, second })
    for (const mesh of meshes) for (const h of sweep({ pos: mesh.geometry.attributes.position.array, idx: mesh.geometry.index.array })) {
      if (!open(h.d)) continue
      const thing = mesh.name.startsWith('LegTowns') ? 'a house' : !mesh.name.startsWith('LegRoads') ? 'water' : h.y1 < 1 ? 'the edge of a street' : 'a pier, wall or mast of a street'
      add('thing-in-train', h.d, h.track === 'main' ? 0 : track2(h.d), 2, `${thing} stands ${h.y0.toFixed(1)} to ${h.y1.toFixed(1)} m over the ${h.track === 'main' ? 'left' : 'right'} rail, where the train passes`)
    }
  }

  /** Every triangle of asphalt against the land under it. A street on a wall that reaches the land does not hang. Returns a test for asphalt at a place. */
  function pavement(mesh, anchor, ground) {
    const { position, tint } = mesh.geometry.attributes, idx = mesh.geometry.index.array, cells = new Map(), { ROAD_MARK_CODE } = m.geometry
    const walls = new Set(), reach = [-9, -6, -3, 0, 3, 6, 9], wallAt = (x, z) => reach.some((i) => reach.some((j) => walls.has(`${Math.round((x + i) / 3)},${Math.round((z + j) / 3)}`)))
    for (let t = 0; t < idx.length; t += 3) {
      const code = tint.array[idx[t] * 4 + 3]
      if (code !== m.geometry.EDGE_STONE_CODE && code !== m.geometry.EDGE_CONCRETE_CODE) continue
      for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) for (const f of [0, .25, .5, .75]) {
        const at = (g, o) => (g.call(position, idx[t + i]) * (1 - f) + g.call(position, idx[t + j]) * f + o) / 3
        walls.add(`${Math.round(at(position.getX, anchor.x))},${Math.round(at(position.getZ, anchor.z))}`)
      }
    }
    // The soffit under a street shows that a deck carries it.
    const decked = new Set(), { normal } = mesh.geometry.attributes
    for (let t = 0; t < idx.length; t += 3) {
      if (normal.getY(idx[t]) > -0.9) continue
      const [xs, zs] = [[position.getX, anchor.x], [position.getZ, anchor.z]].map(([g, o]) => [0, 1, 2].map((i) => (g.call(position, idx[t + i]) + o) / 3))
      for (let i = Math.floor(Math.min(...xs)); i <= Math.floor(Math.max(...xs)); i++) for (let j = Math.floor(Math.min(...zs)); j <= Math.floor(Math.max(...zs)); j++) decked.add(`${i},${j}`)
    }
    for (let t = 0; t < idx.length; t += 3) {
      const v = [idx[t], idx[t + 1], idx[t + 2]], cls = tint.array[v[0] * 4 + 3] - ROAD_MARK_CODE
      if (cls < 0 || cls > 11 || mesh.geometry.attributes.normal.getY(v[0]) < 0.9) continue
      const p = v.map((i) => [position.getX(i) + anchor.x, position.getY(i) + anchor.y, position.getZ(i) + anchor.z])
      const xs = p.map((q) => q[0]), zs = p.map((q) => q[2])
      for (let i = Math.floor(Math.min(...xs) / 16); i <= Math.floor(Math.max(...xs) / 16); i++) for (let j = Math.floor(Math.min(...zs) / 16); j <= Math.floor(Math.max(...zs) / 16); j++) {
        const key = `${i},${j}`, list = cells.get(key)
        if (list) list.push(p)
        else cells.set(key, [p])
      }
      const [x, y, z] = [0, 1, 2].map((i) => (p[0][i] + p[1][i] + p[2][i]) / 3), g = ground(x, z)
      if (g === -Infinity) continue
      const { nearestS: s, lateralM: right } = near(x, z), over = y - g
      if (Math.abs(right) > reachM || Math.abs(s - tileS) > TILE_M) continue
      const [a, b] = [1, 2].map((i) => p[i].map((c, q) => c - p[0][q])), nx = a[1] * b[2] - a[2] * b[1], ny = a[2] * b[0] - a[0] * b[2], nz = a[0] * b[1] - a[1] * b[0]
      const area = Math.abs(ny) / 2, grade = Math.hypot(nx, nz) / (Math.abs(ny) || 1e-9), rise = Math.max(...p.map((q) => q[1])) - Math.min(...p.map((q) => q[1]))
      if (area < 0.3) continue
      const river = surface.riverNear?.(x, z), lake = leg.branch ? 0.8 : m.scape.legWaterY(s)
      if (over < -COVERED_M && (right < BED_M[0] || right > BED_M[1])) add('street-under-land', s, right, area, `a street of class ${cls} lies up to ${(-over).toFixed(1)} m under the land`, -over)
      else if (over > HANGS_M && (right < BED_M[0] || right > BED_M[1]) && !(over < STREET_WALL_M && wallAt(x, z)) && !(river && river.out < 12) && !streets.onDeck(s - baseS, right) && !decked.has(`${Math.floor(x / 3)},${Math.floor(z / 3)}`)) add('street-in-air', s, right, over, `a street of class ${cls} hangs ${over.toFixed(1)} m over the land`)
      if (y < Math.max(lake, river && river.out < -1 ? river.y : -Infinity) + 0.05) add('street-in-water', s, right, area, `a street of class ${cls} lies in the water`)
      if (grade > STEEP && rise > 1) add('street-too-steep', s, right, rise, `a street of class ${cls} climbs ${Math.round(grade * 100)} %`)
    }
    return (x, z) => (cells.get(`${Math.floor(x / 16)},${Math.floor(z / 16)}`) ?? []).some(([a, b, c]) => {
      const side = (p, q) => (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0]), [u, v, w] = [side(a, b), side(b, c), side(c, a)]
      return (u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0)
    })
  }

  function near(x, z) {
    const p = surface.projectWorldXZToSpline(x, z)
    return { nearestS: p.s, lateralM: p.lateralM }
  }

  /** Streets of the data that the game leaves out in part. */
  function gaps(from, drawn, boxes) {
    const world = towns.world(baseS), mouths = boxes.filter((b) => b.y1 - b.y0 > MOUTH_HIGH_M).map((b) => b.ring[0])
    const atMouth = ([past, right]) => { const { x, z } = world(past, right); return mouths.some((q) => Math.hypot(q[0] - x, q[1] - z) < MOUTH_REACH_M) }
    for (const road of towns.roads?.roads ?? []) {
      if (road.from < from || road.from >= from + TILE_M || road.cls >= PATH_CLASS) continue
      let long = 0, mid = null, last = null
      const highway = road.cls <= 1 || (road.cls === 5 && road.oneway)
      const close = () => { if (long > 8 && !(highway && atMouth(mid) && atMouth(last))) add('street-gap', baseS + mid[0], mid[1], long, `${Math.round(long)} m of a street of class ${road.cls} are on the map and not drawn`); long = 0; mid = null }
      for (const [past, right, step] of walk(road.points, 4)) {
        const { x, z } = world(past, right)
        if (Math.abs(right) > reachM || !open(baseS + past) || drawn(x, z)) close()
        else { long += step; mid ??= [past, right]; last = [past, right] }
      }
      close()
    }
  }

  function houses(from, ground) {
    for (const h of towns.houses) {
      if (h.past < from || h.past >= from + TILE_M || !h.lengthM || Math.abs(h.lateralM) > reachM) continue
      const at = towns.standHouse(h, baseS), s = baseS + h.past
      if (!at || !Number.isFinite(at.base)) continue
      const corners = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [at.x + (at.ux * a * h.lengthM - at.uz * b * h.widthM) / 2, at.z + (at.uz * a * h.lengthM + at.ux * b * h.widthM) / 2])
      // A house on a seam of the land says no more than the seam.
      if (corners.some(([x, z]) => Math.abs(near(x, z).nearestS - s) > OTHER_STRETCH_M)) continue
      const land = corners.map(([x, z]) => ground(x, z)).filter(Number.isFinite), size = `${Math.round(h.lengthM)} x ${Math.round(h.widthM)} m house`
      const gap = at.base - at.foot - Math.min(...land), sunk = Math.max(...land) - at.top
      if (gap > 0.2) add('house-in-air', s, h.lateralM, gap, `a corner of a ${size} hangs ${gap.toFixed(1)} m over the land`)
      if (sunk > h.heightM * HOUSE_SUNK) add('house-in-land', s, h.lateralM, sunk, `the land covers ${sunk.toFixed(1)} m of a ${size}`)
      const lake = leg.branch ? -Infinity : m.scape.legWaterY(s)
      const wet = corners.slice(1).filter(([x, z], i) => (surface.riverNear(x, z)?.out ?? 1) < -0.5 || land[i + 1] < lake - 0.2).length
      if (wet) add('house-in-water', s, h.lateralM, wet, `${wet} of 4 corners of a ${size} stand in the water`)
      const on = streets.under(h)
      if (on && on.depth > HOUSE_IN_STREET_M) add('house-on-street', s, h.lateralM, on.depth, `a ${size} stands ${on.depth.toFixed(1)} m in a street of class ${on.cls}`)
    }
  }

  /** The ends of the bridges over the line. */
  function decks(from, ground) {
    const world = towns.world(baseS)
    for (const c of towns.crossings) {
      if (c.kind !== 'over' || c.points[c.mid].past < from || c.points[c.mid].past >= from + TILE_M) continue
      for (const [end, i] of [c.lo, c.hi].entries()) {
        if (c.stairs[end]) continue
        const out = end ? c.points.slice(i) : c.points.slice(0, i + 1).reverse(), p = out[0], y = spline.sampleLocal(baseS + p.past).worldPos.y + p.h
        let run = 0, land = -Infinity
        for (const [past, right, step] of walk(out.map((q) => [q.past, q.lat]), 2)) {
          if ((run += step) > RAMP_M) break
          const { x, z } = world(past, right)
          land = Math.max(land, ground(x, z))
        }
        const over = y - land
        if (Number.isFinite(over) && over > 2.5) add('bridge-end-in-air', baseS + p.past, p.lat, over, `a bridge of class ${c.cls} over the line ends ${over.toFixed(1)} m over the land behind it`)
      }
    }
  }

  /** Streets that stop, with their other half in front of them. */
  function cuts() {
    const ends = streets.looseEnds(), cells = new Map(), key = (a, b) => `${Math.floor(a / 60)},${Math.floor(b / 60)}`
    for (const e of ends) cells.set(key(...e.at), [...(cells.get(key(...e.at)) ?? []), e])
    for (const e of ends) {
      let best = null
      for (const i of [-60, 0, 60]) for (const j of [-60, 0, 60]) for (const o of cells.get(key(e.at[0] + i, e.at[1] + j)) ?? []) {
        const v = [o.at[0] - e.at[0], o.at[1] - e.at[1]], d = Math.hypot(...v)
        if (o.road === e.road || d < GAP_M[0] || d > GAP_M[1] || Math.abs(o.road.cls - e.road.cls) > 2) continue
        if ((v[0] * e.dir[0] + v[1] * e.dir[1]) / d < 0.9 || -(v[0] * o.dir[0] + v[1] * o.dir[1]) / d < 0.9) continue
        if (!best || d < best.d) best = { o, d }
      }
      const [past, right] = e.at, s = baseS + past
      if (!open(s)) continue
      if (best) {
        if (best.o.paired === e) continue
        e.paired = best.o
        const over = right * best.o.at[1] < 0
        if (over) add('street-cut-by-line', s, right, e.road.halfM * 2, `a street of class ${e.road.cls} stops at the line and goes on ${Math.round(best.d)} m away on the other side`)
        else add('street-gap', s, right, best.d, `${Math.round(best.d)} m are missing between two ends of a street of class ${e.road.cls}`)
      } else if (Math.abs(right) < BESIDE_LINE_M && -Math.sign(right) * e.dir[1] > 0.6 && !ends.some((o) => o.paired === e)) {
        add('street-ends-at-line', s, right, e.road.halfM * 2, `a street of class ${e.road.cls} runs at the line and stops ${Math.round(Math.abs(right))} m before it`)
      }
    }
  }
}

let threeModule = null
const three = async () => (threeModule ??= await import('three/webgpu'))

/** Points every `stepM` along a line, with the length that each one stands for. */
function* walk(points, stepM) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(d / stepM))
    for (let k = 0; k < n; k++) yield [a[0] + ((b[0] - a[0]) * (k + 0.5)) / n, a[1] + ((b[1] - a[1]) * (k + 0.5)) / n, d / n]
  }
}

const toSegment = ([x, y], [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / Math.max(1e-6, dx * dx + dy * dy)))
  return Math.hypot(x - ax - dx * t, y - ay - dy * t)
}

/** The streets of a leg and their crossings with the line, in metres along the line and to its right. */
function streetIndex(roads, crossings, station) {
  const CELL = 40, cells = new Map(), decks = []
  const ways = [...roads.map((r) => ({ ...r, own: r })), ...station.map((r) => ({ ...r, station: true })), ...crossings.filter((c) => c.kind !== 'water').map((c) => ({ cls: c.cls, halfM: c.halfM, points: c.points.map((p) => [p.past, p.lat]) }))]
  for (const way of ways) for (let i = 1; i < way.points.length; i++) {
    const a = way.points[i - 1], b = way.points[i], r = way.halfM + JOIN_M
    for (let x = Math.floor((Math.min(a[0], b[0]) - r) / CELL); x <= Math.floor((Math.max(a[0], b[0]) + r) / CELL); x++) for (let y = Math.floor((Math.min(a[1], b[1]) - r) / CELL); y <= Math.floor((Math.max(a[1], b[1]) + r) / CELL); y++) {
      const key = `${x},${y}`, list = cells.get(key)
      if (list) list.push([way, a, b])
      else cells.set(key, [[way, a, b]])
    }
  }
  const at = (x, y) => cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) ?? []
  for (const c of crossings) if (c.kind === 'over') decks.push({ c, points: c.points.slice(Math.max(0, c.lo - 1), c.hi + 2).map((p) => [p.past, p.lat]) })
  for (const r of roads) if (r.bridge) decks.push({ c: { from: r.from, to: r.to, halfM: r.halfM }, points: r.points })
  decks.sort((a, b) => a.c.from - b.c.from)
  return {
    onDeck: (past, right) => decks.some(({ c, points }) => past > c.from - 30 && past < c.to + 30 && points.some((p, i) => i > 0 && toSegment([past, right], points[i - 1], p) < c.halfM + 10)),
    atCrossing: (past, right) => crossings.some((c) => past > c.from - 30 && past < c.to + 30 && c.points.some((p, i) => i > 0 && toSegment([past, right], [c.points[i - 1].past, c.points[i - 1].lat], [p.past, p.lat]) < c.halfM + WALL_M)),
    /** The street that reaches farthest into a house. */
    under(h) {
      const cos = Math.cos(h.turn), sin = Math.sin(h.turn), reach = Math.hypot(h.lengthM, h.widthM) / 2, seen = new Set()
      let best = null
      for (let x = h.past - reach; x < h.past + reach + CELL; x += CELL) for (let y = h.lateralM - reach; y < h.lateralM + reach + CELL; y += CELL) for (const item of at(Math.min(x, h.past + reach), Math.min(y, h.lateralM + reach))) {
        if (seen.has(item)) continue
        seen.add(item)
        const [way, a, b] = item
        if (way.cls > 10 || way.station) continue
        // In the frame of the house: how far the middle of the street stays from its walls, below 0 inside.
        for (const [px, py] of walk([a, b], 1)) {
          const u = Math.abs((px - h.past) * cos + (py - h.lateralM) * sin) - h.lengthM / 2, v = Math.abs((py - h.lateralM) * cos - (px - h.past) * sin) - h.widthM / 2
          const depth = way.halfM - (u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v))
          if (!best || depth > best.depth) best = { depth, cls: way.cls }
        }
      }
      return best
    },
    looseEnds: () => roads.filter((r) => r.cls < PATH_CLASS && r.points.length > 1).flatMap((road) => [[road.points[0], road.points[1]], [road.points.at(-1), road.points.at(-2)]].flatMap(([p, q]) => {
      if (at(...p).some(([way, a, b]) => way.own !== road && toSegment(p, a, b) < way.halfM + JOIN_M)) return []
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1
      return [{ road, at: p, dir: [(p[0] - q[0]) / d, (p[1] - q[1]) / d] }]
    }))
  }
}

const AREA_KINDS = new Set(['line-across-street', 'street-under-land', 'street-in-water', 'land-over-rail', 'thing-in-train'])

/** Puts neighbours of one kind together and sorts by weight. */
function rank(found) {
  const out = []
  for (const f of found.sort((a, b) => a.s - b.s)) {
    let near = null
    for (let i = out.length - 1; i >= 0 && f.s - out[i].last < SAME_PLACE_M * 40; i--) if (out[i].kind === f.kind && f.s - out[i].last < SAME_PLACE_M && Math.abs(out[i].right - f.right) < SAME_PLACE_M) { near = out[i]; break }
    if (!near) { out.push({ ...f, last: f.s, worst: f.size, count: 1 }); continue }
    near.last = f.s
    near.count++
    if (AREA_KINDS.has(f.kind)) near.size += f.size
    if (f.size > near.worst) Object.assign(near, { worst: f.size, what: f.what, deep: f.deep, s: f.s, km: f.km, right: f.right, ...(AREA_KINDS.has(f.kind) ? {} : { size: f.size }) })
  }
  for (const f of out) {
    const { weight, most } = KINDS[f.kind]
    f.score = (weight * Math.min(most, f.size)) / (1 + Math.abs(f.right) / 60)
  }
  return out.sort((a, b) => b.score - a.score)
}
