import * as THREE from 'three/webgpu'
import { legLakeOverStop, legLineAt, legScapeCover, legScapeStopS } from '../legScape'
import type { GreatBridge, TownData } from '../measuredLine'
import { crossingsOf, mouthsOf, type Crossing, type CrossingData, type TunnelMouth } from '../crossings'
import { evaluateElevation, evaluateTrack2LateralOffset } from '../WorldSpline'
import { HouseFootprints, setLegHouses, stopGroundNear } from './houseFootprints'
import { buildGreatBridge } from './greatBridge'
import { buildTownRoad, decodeRoads, roadGround, roadRings, roadsBetween, type RoadData, type TownRoad, type TownRoads } from './legRoads'
import { SURF_GLASS, WATER, accToGeometry, buildTownHouse, newAcc, pushVert, rgb, upTri, type Acc, type TownLook } from './StationKitGeometry'
import { roadMarkingColours, type RoadMarkingColours } from './roadMarkingRules'
import type { Leg } from '../boston/portland/track'
import type { StationSplineLike, StationSurfaceLike } from './StationSurroundings'

/** One tile is one mesh, so the towns cost two or three draw calls in view. */
const TILE_M = 3_000
const SHOW_M = 5_000
export const TOWN_REACH_M = 6_500
/** The streets of a line start 2 km from its stop, and its measured land up to 8 km: the data load at the stop. */
const LINE_LEAD_M = 8_100
/** Outside this distance from the line a house stands on one height sample. */
const CORNERS_WITHIN_M = 750
const BED_CLEAR_M = 13
/** A house does not stand on ground that falls more than this share of its length. */
const MAX_FALL = 0.45
/** Houses stand in a slope: up to `share` of the height goes into the hill, the foundation shows at most `footM`, and up to `floorsM` of more floors show below. */
const SLOPE = { share: 0.4, footM: 3, floorsM: 9 }
const FOOT_M = 1.6
const FAR_FOOT_M = 5
/** From the centre of a stair house to a house. */
const STAIR_CLEAR_M = 3
const REVEAL_SECONDS = 1.6
const RETRY_MS = 15_000
const HOUSES_PER_CLOCK_CHECK = 8
/** Trees reach 700 m from the line, and a house reaches beyond its centre. */
const TREE_REACH_M = 760
const HOUSE_REACH_ALONG_M = 150
/** Grass reaches 92 m from the line. The outlines of the streets there are kept for a piece of the line. */
const GRASS_REACH_M = 130
const GRASS_PIECE_M = 120
const GRASS_PIECES = 24
const ROADS_PER_CLOCK_CHECK = 2

/** A line with houses. It is the same object for the whole ride. */
export interface TownLine {
  towns?: () => Promise<TownData>
  /** Streets between the houses. */
  roads?: () => Promise<RoadData>
  /** Bridges, underpasses and level crossings of the streets. */
  crossings?: CrossingData
  greatBridges?: readonly GreatBridge[]
  roadPaint?: RoadMarkingColours
  look?: TownLook
  /** No house stands on lower ground: water covers it. */
  dryM?: number
}
/** One leg of a route that is not at its place on the world loop. `on` runs with the line of the leg. */
export interface TownLeg {
  leg: Leg
  place: (s: number) => TownPlace
  on: <T>(fn: () => T) => T
  /** Whether this leg draws the land between two distances for the leg of the caller. */
  serves: (fromS: number, toS: number) => boolean
}
export type TownPlace = { line: TownLine; past: number; toGame: (dataM: number) => number }

export interface TownHouse {
  past: number
  lateralM: number
  /** Long axis, clockwise from the heading of the line. */
  turn: number
  lengthM: number
  widthM: number
  heightM: number
}

export function decodeTowns(d: TownData): TownHouse[] {
  const b = Uint8Array.from(atob(d.data), (c) => c.charCodeAt(0)), n = d.count
  const out: TownHouse[] = []
  let along = 0
  for (let i = 0; i < n; i++) {
    along += b[i]
    out.push({
      past: d.firstM + along * d.alongM,
      lateralM: (((b[n + i] | (b[2 * n + i] << 8)) << 16) >> 16) * d.sideM,
      turn: ((b[3 * n + i] + 0.5) / 256) * Math.PI,
      lengthM: b[4 * n + i] * d.sizeM,
      widthM: b[5 * n + i] * d.sizeM,
      heightM: b[6 * n + i] * d.heightM
    })
  }
  return out
}

function firstHouse(houses: TownHouse[], past: number): number {
  let lo = 0, hi = houses.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (houses[m].past < past) lo = m + 1
    else hi = m
  }
  return lo
}

interface River { halfM: number; points: [past: number, lateralM: number][] }

const RIVER_LIFT_M = 0.5
/** A river does not climb. Far out, the bends of the game carry it up a hill: that piece is left out. */
const RIVER_MAX_FALL = 0.05
const RIVER_NEAR_M = 300
/** No water on the bed: the line passes over it. */
const RIVER_CLEAR_M = 16
const RIVER_FOLD_M = 400

/** A river as a flat ribbon on the land, in the water of the station kits and in the mesh of the houses. */
function buildTownRiver(acc: Acc, river: River, fromM: number, toM: number, world: (past: number, lateralM: number) => { x: number; z: number }, ground: (x: number, z: number) => number, anchor: THREE.Vector3, under: (past: number) => boolean, offLineM: (x: number, z: number) => number): void {
  const tint = rgb(WATER)
  let before: [number, number] | null = null
  for (let i = 1; i < river.points.length; i++) {
    const [a0, l0] = river.points[i - 1], [a1, l1] = river.points[i]
    if (a0 < fromM || a0 >= toM || (!under(a0) && Math.min(Math.abs(l0), Math.abs(l1)) < RIVER_CLEAR_M + river.halfM)) { before = null; continue }
    const p = world(a0, l0), q = world(a1, l1), n = Math.hypot(q.x - p.x, q.z - p.z) || 1
    // The bend of the game line is not that of the map: a far river can fold onto the line.
    if (!under(a0) && Math.min(offLineM(p.x, p.z), offLineM(q.x, q.z)) < Math.max(RIVER_CLEAR_M + river.halfM, Math.min(Math.abs(l0), RIVER_FOLD_M) / 2)) { before = null; continue }
    const px = ((q.z - p.z) / n) * river.halfM, pz = (-(q.x - p.x) / n) * river.halfM
    const level = (at: { x: number; z: number }) => Math.max(ground(at.x, at.z), Math.min(ground(at.x + px, at.z + pz), ground(at.x - px, at.z - pz))) + RIVER_LIFT_M
    const y0 = level(p), y1 = level(q)
    if (!(Math.abs(l0) < RIVER_NEAR_M || Math.abs(y1 - y0) < RIVER_MAX_FALL * n)) { before = null; continue }
    const cross = (at: { x: number; z: number }, height: number): [number, number] => {
      const y = height - anchor.y
      return [
        pushVert(acc, at.x + px - anchor.x, y, at.z + pz - anchor.z, 0, 1, 0, tint, SURF_GLASS),
        pushVert(acc, at.x - px - anchor.x, y, at.z - pz - anchor.z, 0, 1, 0, tint, SURF_GLASS)
      ]
    }
    const start = before ?? cross(p, y0), end = cross(q, y1)
    upTri(acc, start[0], start[1], end[1])
    upTri(acc, start[0], end[1], end[0])
    before = end
  }
}

/** World height of the lake beside the line. */
function lakeY(s: number): number {
  const over = legLakeOverStop(s)
  return over == null ? -Infinity : evaluateElevation(legScapeStopS(s)) + over
}

/** World centre of a house and its long axis. */
function placeHouse(spline: StationSplineLike, baseS: number, h: TownHouse): { x: number; z: number; ux: number; uz: number } {
  const p = spline.sampleLocal(baseS + h.past)
  const rx = -p.flatLeft.x, rz = -p.flatLeft.z, fx = rz, fz = -rx
  return {
    x: p.worldPos.x + rx * h.lateralM,
    z: p.worldPos.z + rz * h.lateralM,
    ux: fx * Math.cos(h.turn) + rx * Math.sin(h.turn),
    uz: fz * Math.cos(h.turn) + rz * Math.sin(h.turn)
  }
}

const DECK_SIDE_M = 2
function withCrossings({ roads, longestM }: TownRoads, crossings: readonly Crossing[]): TownRoads {
  const more = crossings.map((c): TownRoad => ({ cls: c.cls, oneway: c.oneway, halfM: c.halfM + (c.kind === 'over' ? DECK_SIDE_M : 0), points: c.points.map((p) => [p.past, p.lat]), from: c.from, to: c.to }))
  return { roads: [...roads, ...more].sort((a, b) => a.from - b.from), longestM: more.reduce((m, r) => Math.max(m, r.to - r.from), longestM) }
}

interface TownTile {
  /** World position of the group. */
  anchor: THREE.Vector3
  group: THREE.Group
  job: Generator<void, void, void> | null
  reveal: number
}

/** The real houses beside a measured open line, in the facade material of the station kits. */
export class LegTowns {
  readonly group = new THREE.Group()
  private readonly tiles = new Map<number, TownTile>()
  private houses: TownHouse[] | null = null
  private roads: TownRoads | null = null
  private rivers: River[] = []
  private crossings: readonly Crossing[] = []
  private mouths: readonly TunnelMouth[] = []
  private builder: typeof import('./legCrossings') | null = null
  /** Trees and grass keep off the streets and off their crossings. */
  private clearings: TownRoads | null = null
  private bridges: (GreatBridge & { past: number })[] = []
  private readonly grassPieces = new Map<number, HouseFootprints>()
  private line: TownLine | null = null
  private loading = false
  private retryAt = 0
  private frame = ''

  constructor(
    private readonly spline: StationSplineLike,
    private readonly surface: StationSurfaceLike,
    private readonly material: THREE.Material,
    private readonly roadMaterial: THREE.Material | null = null,
    /** null for the world loop, and `false` while the route has no use for these houses. */
    private readonly ownLeg: () => TownLeg | false | null = () => null,
    private readonly layer: 'line' | 'fork' = 'line'
  ) {
    this.group.name = 'LegTowns'
  }

  private placeAt(s: number): TownPlace | null {
    const own = this.ownLeg()
    return own ? own.place(s) : own === null ? legLineAt(s, LINE_LEAD_M) : null
  }

  update(trainS: number, dt: number, budgetMs: number): void {
    const own = this.ownLeg()
    if (own) own.on(() => this.stream(trainS, dt, budgetMs))
    else this.stream(trainS, dt, budgetMs)
  }

  private stream(trainS: number, dt: number, budgetMs: number): void {
    const at = this.placeAt(trainS)
    if (!at?.line.towns) {
      this.clear()
      this.forget()
      return
    }
    const { line, past, toGame } = at
    if (line !== this.line) {
      this.clear()
      this.forget()
      this.line = line
    }
    if (!this.houses) {
      this.load(line, toGame)
      return
    }
    const frame = `${this.spline.getAnchorS()}:${this.spline.getRebaseVersion?.() ?? 0}`
    if (frame !== this.frame) {
      this.clear()
      this.grassPieces.clear()
    }
    this.frame = frame
    const away = (k: number) => Math.max(0, k * TILE_M - past, past - (k + 1) * TILE_M)
    for (const [k, t] of this.tiles) if (away(k) > TOWN_REACH_M) this.drop(k, t)
    const here = Math.floor(past / TILE_M), reach = Math.ceil(SHOW_M / TILE_M)
    for (let k = here - reach; k <= here + reach; k++) {
      if (k >= 0 && !this.tiles.has(k) && away(k) <= SHOW_M) this.tiles.set(k, this.start(k, trainS - past))
    }
    const end = performance.now() + budgetMs
    for (const [, t] of [...this.tiles].sort(([a], [b]) => away(a) - away(b))) {
      while (t.job && performance.now() < end) if (t.job.next().done) t.job = null
    }
    const o = this.spline.originOffset
    for (const t of this.tiles.values()) {
      if (!t.job) t.reveal = Math.min(1, t.reveal + dt / REVEAL_SECONDS)
      t.group.position.copy(t.anchor).sub(o)
      for (const m of t.group.children) m.userData.kitReveal = t.reveal
    }
  }

  dispose(): void {
    this.clear()
    this.forget()
    this.group.removeFromParent()
  }

  private load(line: TownLine, toGame: (surveyPastM: number) => number): void {
    if (this.loading || performance.now() < this.retryAt) return
    this.loading = true
    void Promise.all([line.towns!(), line.roads?.(), line.crossings && import('./legCrossings')]).then(
      ([d, roads, builder]) => {
        if (line !== this.line) return
        this.roads = roads ? decodeRoads(roads, toGame) : null
        this.crossings = crossingsOf(line.crossings)
        this.mouths = mouthsOf(line.crossings)
        this.builder = builder ?? null
        this.clearings = this.roads && withCrossings(this.roads, this.crossings)
        const houses = decodeTowns(d).map((h) => ({ ...h, past: toGame(h.past) }))
        this.houses = houses
        this.bridges = (line.greatBridges ?? []).map((b) => ({ ...b, past: toGame(b.midM) }))
        this.rivers = (d.rivers ?? []).map(([halfM, ...v]) => {
          const points = Array.from({ length: v.length / 2 }, (_, i): [number, number] => [toGame(v[2 * i]), v[2 * i + 1]])
          return { halfM, points }
        })
        const served = <T>(find: (fromS: number, toS: number) => T) => (fromS: number, toS: number): T | null => {
          const own = this.ownLeg()
          return !own ? find(fromS, toS) : own.serves(fromS, toS) ? own.on(() => find(fromS, toS)) : null
        }
        setLegHouses(served((fromS, toS) => this.footprints(houses, fromS, toS)), this.clearings ? served((fromS, toS) => this.grassFree(this.clearings!, (fromS + toS) / 2)) : null, this.layer)
      },
      () => {
        if (line !== this.line) return
        this.loading = false
        this.retryAt = performance.now() + RETRY_MS
      }
    )
  }

  private forget(): void {
    if (this.houses) setLegHouses(null, null, this.layer)
    this.line = null
    this.houses = null
    this.roads = null
    this.rivers = []
    this.crossings = []
    this.mouths = []
    this.clearings = null
    this.bridges = []
    this.grassPieces.clear()
    this.loading = false
    this.retryAt = 0
  }

  private footprints(houses: TownHouse[], fromS: number, toS: number): HouseFootprints | null {
    const past = this.placeAt(fromS)?.past
    if (past === undefined) return null
    const out = new HouseFootprints(), baseS = fromS - past, end = past + (toS - fromS) + HOUSE_REACH_ALONG_M
    for (let i = firstHouse(houses, past - HOUSE_REACH_ALONG_M); i < houses.length && houses[i].past < end; i++) {
      const h = houses[i]
      if (!h.lengthM || Math.abs(h.lateralM) > TREE_REACH_M) continue
      const { x, z, ux, uz } = placeHouse(this.spline, baseS, h), hu = h.lengthM / 2, hv = h.widthM / 2
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [x + ux * hu * a - uz * hv * b, z + uz * hu * a + ux * hv * b])
      if (this.line?.look) out.addTown(ring, h.lengthM * h.widthM)
      else out.add(ring)
    }
    const reach = [past - HOUSE_REACH_ALONG_M, end] as const
    if (this.clearings) for (const road of roadsBetween(this.clearings, ...reach)) for (const ring of roadRings(road, ...reach, TREE_REACH_M, this.world(baseS))) out.add(ring)
    return out
  }

  private world(baseS: number): (past: number, lateralM: number) => { x: number; z: number } {
    return (past, lateralM) => {
      const p = this.spline.sampleLocal(baseS + past)
      return { x: p.worldPos.x - p.flatLeft.x * lateralM, z: p.worldPos.z - p.flatLeft.z * lateralM }
    }
  }

  /** The streets that grass keeps off. A stop without its own outlines keeps its bare ground. */
  private grassFree(roads: TownRoads, s: number): HouseFootprints | null {
    const past = this.placeAt(s)?.past
    if (past === undefined || (!stopGroundNear(s, s) && (this.spline.sampleLocal(s).stationFactor ?? 0) > 0.1)) return null
    const k = Math.floor(past / GRASS_PIECE_M), kept = this.grassPieces.get(k)
    if (kept) return kept
    const out = new HouseFootprints(1), from = (k - 0.5) * GRASS_PIECE_M, to = (k + 1.5) * GRASS_PIECE_M
    for (const road of roadsBetween(roads, from, to)) for (const ring of roadRings(road, from, to, GRASS_REACH_M, this.world(s - past))) out.add(ring)
    if (this.grassPieces.size >= GRASS_PIECES) this.grassPieces.delete(this.grassPieces.keys().next().value!)
    this.grassPieces.set(k, out)
    return out
  }

  private clear(): void {
    for (const [k, t] of this.tiles) this.drop(k, t)
  }

  private drop(k: number, t: TownTile): void {
    for (const m of t.group.children) (m as THREE.Mesh).geometry.dispose()
    t.group.removeFromParent()
    this.tiles.delete(k)
  }

  private start(k: number, baseS: number): TownTile {
    const mid = this.spline.sampleLocal(baseS + (k + 0.5) * TILE_M)
    const tile: TownTile = { anchor: mid.worldPos.clone(), group: new THREE.Group(), job: null, reveal: 0 }
    tile.job = this.build(tile, k, baseS)
    this.group.add(tile.group)
    return tile
  }

  private *build(tile: TownTile, k: number, baseS: number): Generator<void, void, void> {
    const houses = this.houses!, acc = newAcc(), { anchor } = tile, { look, dryM = -Infinity } = this.line!, leg = (this.ownLeg() || null)?.leg
    for (let i = firstHouse(houses, k * TILE_M); i < houses.length && houses[i].past < (k + 1) * TILE_M; i++) {
      if (i % HOUSES_PER_CLOCK_CHECK === 0) yield
      const h = houses[i]
      if (!h.lengthM) continue
      const { x, z, ux, uz } = placeHouse(this.spline, baseS, h)
      const own = this.surface.evaluateWorldSurface(x, z)
      if (own.leg && own.leg !== leg) continue
      if (Math.abs(own.lateralM) < Math.min(Math.abs(h.lateralM), BED_CLEAR_M)) continue
      const waterY = Math.max(dryM, lakeY(own.nearestS))
      if (own.height! < waterY || legScapeCover(own.nearestS, own.lateralM)?.lake) continue
      let base = own.height!, top = base, floors = 0
      const near = Math.abs(own.lateralM) < CORNERS_WITHIN_M
      if (near) {
        for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const du = (a * h.lengthM) / 2, dv = (b * h.widthM) / 2
          const y = this.surface.evaluateWorldSurface(x + ux * du - uz * dv, z + uz * du + ux * dv).height!
          base = Math.min(base, y)
          top = Math.max(top, y)
        }
        if (base < waterY || top - base > MAX_FALL * h.lengthM) continue
        const sunk = Math.max(base, top - SLOPE.share * h.heightM)
        top = Math.min(sunk, base + SLOPE.footM)
        floors = sunk - top
        if (floors > SLOPE.floorsM) continue
      }
      buildTownHouse(acc, i, x - anchor.x, z - anchor.z, ux, uz, h.lengthM / 2, h.widthM / 2, base - anchor.y - (near ? FOOT_M : FAR_FOOT_M), top - anchor.y, h.heightM + floors, look)
    }
    const under = (at: number) => this.bridges.some((b) => Math.abs(at - b.past) < b.spanM / 2)
    for (const river of this.rivers) {
      buildTownRiver(acc, river, k * TILE_M, (k + 1) * TILE_M, this.world(baseS), roadGround(this.surface, leg), anchor, under, (x, z) => Math.abs(this.surface.evaluateWorldSurface(x, z).lateralM))
      yield
    }
    for (const bridge of this.bridges) {
      if (bridge.past < k * TILE_M || bridge.past >= (k + 1) * TILE_M) continue
      buildGreatBridge(acc, bridge, (along, right, up) => {
        const p = this.spline.sampleLocal(baseS + bridge.past + along)
        return new THREE.Vector3(p.worldPos.x - p.flatLeft.x * right - anchor.x, p.worldPos.y + up - anchor.y, p.worldPos.z - p.flatLeft.z * right - anchor.z)
      }, (x, z) => this.surface.evaluateWorldSurface(x + anchor.x, z + anchor.z).height! - anchor.y)
      yield
    }
    if (acc.idx.length > 0) {
      yield
      this.show(tile, acc, this.material, `LegTowns_${k}`)
    }
    if (!this.roads || !this.roadMaterial) return
    const streets = newAcc(), ground = roadGround(this.surface, leg), world = this.world(baseS), from = k * TILE_M
    for (const [i, road] of roadsBetween(this.roads, from, from + TILE_M).entries()) {
      if (i % ROADS_PER_CLOCK_CHECK === 0) yield
      if (road.from >= from) buildTownRoad(streets, road, world, ground, anchor, Math.max(dryM, lakeY(baseS + road.from)))
    }
    const railY = (past: number) => this.spline.sampleLocal(baseS + past).worldPos.y, track2 = (past: number) => evaluateTrack2LateralOffset(baseS + past)
    for (const c of this.crossings) {
      const { past } = c.points[c.mid]
      if (past < from || past >= from + TILE_M) continue
      yield
      this.builder?.buildCrossing(streets, c, this.crossings, { world, railY, track2, ground, anchor, dryM: Math.max(dryM, lakeY(baseS + past)) })
    }
    for (const m of this.mouths) {
      if (m.past < from || m.past >= from + TILE_M || (m.kind === 'stairs' && houses.some((h) => Math.hypot(h.past - m.past, h.lateralM - m.lat) < Math.max(h.lengthM, h.widthM) / 2 + STAIR_CLEAR_M))) continue
      yield
      this.builder?.buildMouth(streets, m, { world, railY, track2, ground, anchor, dryM: Math.max(dryM, lakeY(baseS + m.past)) })
    }
    if (streets.idx.length === 0) return
    yield
    this.show(tile, streets, this.roadMaterial, `LegRoads_${k}`)
  }

  private show(tile: TownTile, acc: Acc, material: THREE.Material, name: string): void {
    const mesh = new THREE.Mesh(accToGeometry(acc), material)
    mesh.name = name
    mesh.userData.kitReveal = 0
    mesh.receiveShadow = material === this.roadMaterial
    if (mesh.receiveShadow) mesh.userData.kitRoadPaint = this.line!.roadPaint ?? roadMarkingColours(undefined)
    mesh.matrixAutoUpdate = false
    tile.group.add(mesh)
  }
}
