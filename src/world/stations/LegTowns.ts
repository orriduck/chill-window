import * as THREE from 'three/webgpu'
import { legLineAt, legScapeCover } from '../legScape'
import type { TownData } from '../measuredLine'
import { HouseFootprints, setLegHouses } from './houseFootprints'
import { accToGeometry, buildTownHouse, newAcc, type TownLook } from './StationKitGeometry'
import type { StationSplineLike, StationSurfaceLike } from './StationSurroundings'

/** One tile is one mesh, so the towns cost two or three draw calls in view. */
const TILE_M = 3_000
const SHOW_M = 5_000
export const TOWN_REACH_M = 6_500
/** Outside this distance from the line a house stands on one height sample. */
const CORNERS_WITHIN_M = 750
const BED_CLEAR_M = 13
/** A house does not stand on ground that falls more than this share of its length. */
const MAX_FALL = 0.45
const FOOT_M = 1.6
const FAR_FOOT_M = 5
const REVEAL_SECONDS = 1.6
const HOUSES_PER_CLOCK_CHECK = 8
/** Trees reach 700 m from the line, and a house reaches beyond its centre. */
const TREE_REACH_M = 760
const HOUSE_REACH_ALONG_M = 150

/** A line with houses. It is the same object for the whole ride. */
export interface TownLine {
  towns?: () => Promise<TownData>
  look?: TownLook
  /** No house stands on lower ground: water covers it. */
  dryM?: number
  /** Houses stand in a slope: up to `share` of the height goes into the hill, the foundation shows at most `footM`, and up to `floorsM` of more floors show below. */
  slope?: { share: number; footM: number; floorsM: number }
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
  private line: TownLine | null = null
  private loading = false
  private frame = ''

  constructor(
    private readonly spline: StationSplineLike,
    private readonly surface: StationSurfaceLike,
    private readonly material: THREE.Material,
    /** A route that is not at its place on the world loop. */
    private readonly ownRoute: () => ((s: number) => TownPlace) | null = () => null
  ) {
    this.group.name = 'LegTowns'
  }

  private placeAt(s: number): TownPlace | null {
    const own = this.ownRoute()
    return own ? own(s) : legLineAt(s, TOWN_REACH_M)
  }

  update(trainS: number, dt: number, budgetMs: number): void {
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
    if (frame !== this.frame) this.clear()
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
    if (this.loading) return
    this.loading = true
    void line.towns!().then(
      (d) => {
        if (line !== this.line) return
        const houses = decodeTowns(d).map((h) => ({ ...h, past: toGame(h.past) }))
        this.houses = houses
        setLegHouses((fromS, toS) => this.footprints(houses, fromS, toS))
      },
      () => { if (line === this.line) this.loading = false }
    )
  }

  private forget(): void {
    if (this.houses) setLegHouses(null)
    this.line = null
    this.houses = null
    this.loading = false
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
    const houses = this.houses!, acc = newAcc(), { anchor } = tile, { look, dryM = -Infinity, slope } = this.line!
    for (let i = firstHouse(houses, k * TILE_M); i < houses.length && houses[i].past < (k + 1) * TILE_M; i++) {
      if (i % HOUSES_PER_CLOCK_CHECK === 0) yield
      const h = houses[i]
      if (!h.lengthM) continue
      const s = baseS + h.past
      if (legScapeCover(s, h.lateralM)?.lake) continue
      const { x, z, ux, uz } = placeHouse(this.spline, baseS, h)
      const own = this.surface.evaluateWorldSurface(x, z)
      if (Math.abs(own.lateralM) < Math.min(Math.abs(h.lateralM), BED_CLEAR_M)) continue
      if (own.height! < dryM) continue
      let base = own.height!, top = base, floors = 0
      const near = Math.abs(h.lateralM) < CORNERS_WITHIN_M
      if (near) {
        for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const du = (a * h.lengthM) / 2, dv = (b * h.widthM) / 2
          const y = this.surface.evaluateWorldSurface(x + ux * du - uz * dv, z + uz * du + ux * dv).height!
          base = Math.min(base, y)
          top = Math.max(top, y)
        }
        if (top - base > MAX_FALL * h.lengthM) continue
        if (slope) {
          const sunk = Math.max(base, top - slope.share * h.heightM)
          top = Math.min(sunk, base + slope.footM)
          floors = sunk - top
          if (floors > slope.floorsM) continue
        }
      }
      buildTownHouse(acc, i, x - anchor.x, z - anchor.z, ux, uz, h.lengthM / 2, h.widthM / 2, base - anchor.y - (near ? FOOT_M : FAR_FOOT_M), top - anchor.y, h.heightM + floors, look)
    }
    if (acc.idx.length === 0) return
    yield
    const mesh = new THREE.Mesh(accToGeometry(acc), this.material)
    mesh.name = `LegTowns_${k}`
    mesh.userData.kitReveal = 0
    mesh.matrixAutoUpdate = false
    tile.group.add(mesh)
  }
}
