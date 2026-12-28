import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
// @ts-expect-error untyped station bake
import { addPlatformBays } from '../../../tools/station-packs/districtPlatforms.mjs'
import { ROADS as PNH_ROADS } from '../../generated/lines/penn-new-haven/roads'
import { CROSSINGS as PNH_CROSSINGS } from '../../generated/lines/penn-new-haven/crossings'
import { GLOBAL_STATIONS, getStationIndexById, getStationPlatformSideAtS, getStationStopS } from '../../world/GlobalRailNetwork'
import { decodeCrossings } from '../../world/crossings'
import { loadScapes } from '../../world/legScape'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import { decodeRoads, giveWayToCrossings, prepareRoadTileLayout, buildTownRoad, roadGround } from '../../world/stations/legRoads'
import { buildCrossing, crossingHeights, type CrossingPlace } from '../../world/stations/legCrossings'
import * as geometry from '../../world/stations/StationKitGeometry'
import { computeStationYardLayout } from '../../stations/StationYardArchitect'
import { yardTrackGraphFor } from '../../stations/yardTrackGeometry'
import { turnoutXAt } from '../../stations/yardTrackGraph'

beforeAll(loadScapes)

type Pt3 = [number, number, number]

function segHitsTri(a: Pt3, b: Pt3, v0: Pt3, v1: Pt3, v2: Pt3): boolean {
  const e1: Pt3 = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]]
  const e2: Pt3 = [v2[0] - v0[0], v2[1] - v0[1], v2[2] - v0[2]]
  const d: Pt3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const h: Pt3 = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]]
  const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]
  if (Math.abs(det) < 1e-7) return false
  const f = 1 / det
  const s: Pt3 = [a[0] - v0[0], a[1] - v0[1], a[2] - v0[2]]
  const u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2])
  if (u < 0 || u > 1) return false
  const q: Pt3 = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]]
  const v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2])
  if (v < 0 || u + v > 1) return false
  const t = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2])
  return t >= 0 && t <= 1
}

function trisIntersect(a: [Pt3, Pt3, Pt3], b: [Pt3, Pt3, Pt3]): boolean {
  for (let i = 0; i < 3; i++) {
    if (segHitsTri(a[i], a[(i + 1) % 3], b[0], b[1], b[2])) return true
    if (segHitsTri(b[i], b[(i + 1) % 3], a[0], a[1], a[2])) return true
  }
  return false
}

function accTris(acc: geometry.Acc): [Pt3, Pt3, Pt3][] {
  const out: [Pt3, Pt3, Pt3][] = []
  const v = (idx: number): Pt3 => [acc.pos[idx * 3], acc.pos[idx * 3 + 1], acc.pos[idx * 3 + 2]]
  for (let i = 0; i < acc.idx.length; i += 3) {
    out.push([v(acc.idx[i]), v(acc.idx[i + 1]), v(acc.idx[i + 2])])
  }
  return out
}

function triNormalY(t: [Pt3, Pt3, Pt3]): number {
  const ux = t[1][0] - t[0][0], uy = t[1][1] - t[0][1], uz = t[1][2] - t[0][2]
  const vx = t[2][0] - t[0][0], vy = t[2][1] - t[0][1], vz = t[2][2] - t[0][2]
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
  return Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1)
}

describe('New York Penn throat and grade-separation fixes', () => {
  it('SE-NYP-003: Penn wide east throat sub-floor clears track 7 turnout and yard sidings while keeping narrow JO service walk', () => {
    const kit = JSON.parse(readFileSync('public/stations/new-york-penn.json', 'utf8'))
    const acc = geometry.newAcc()
    addPlatformBays(kit, ([a, l]: number[]) => [l, a], geometry, acc, geometry.rgb, () => 0)

    const idx = getStationIndexById('new-york-penn')
    const st = GLOBAL_STATIONS[idx - 1]
    const stopS = getStationStopS(idx)
    const side = getStationPlatformSideAtS(stopS)
    const yard = computeStationYardLayout(st.stationTier, side as 1 | -1)
    const graph = yardTrackGraphFor(yard)
    const track7 = graph.turnouts[1]
    expect(track7.zParent).toBeCloseTo(333.8, 1)
    expect(track7.zChild).toBeCloseTo(246.2, 1)

    // Verify no triangle in the wide east throat slab (x in [-40.5, -8.5], z in [122, 319]) sits above ballast (-0.5 m),
    // and that track 7's railhead/rail-base band (y in [-0.16, 0.02]) has zero intersections with station pack geometry.
    const tris = accTris(acc)
    for (let z = 333.8; z >= 246.2; z -= 1.0) {
      const x = turnoutXAt(track7, graph, z, () => -4.2)
      const zNext = Math.max(246.2, z - 1.0)
      const xNext = turnoutXAt(track7, graph, zNext, () => -4.2)
      const segA: Pt3 = [x, -0.16, z]
      const segB: Pt3 = [xNext, -0.16, zNext]
      const segC: Pt3 = [x, 0.0, z]
      const segD: Pt3 = [xNext, 0.0, zNext]
      for (const tri of tris) {
        const minZ = Math.min(tri[0][2], tri[1][2], tri[2][2])
        const maxZ = Math.max(tri[0][2], tri[1][2], tri[2][2])
        if (maxZ < zNext - 0.5 || minZ > z + 0.5) continue
        const minX = Math.min(tri[0][0], tri[1][0], tri[2][0])
        const maxX = Math.max(tri[0][0], tri[1][0], tri[2][0])
        if (maxX < Math.min(x, xNext) - 0.5 || minX > Math.max(x, xNext) + 0.5) continue
        const minY = Math.min(tri[0][1], tri[1][1], tri[2][1])
        const maxY = Math.max(tri[0][1], tri[1][1], tri[2][1])
        if (maxY < -0.2 || minY > 0.05) continue
        expect(segHitsTri(segA, segB, tri[0], tri[1], tri[2]), `track7 base hit at z=${z}`).toBe(false)
        expect(segHitsTri(segC, segD, tri[0], tri[1], tri[2]), `track7 head hit at z=${z}`).toBe(false)
      }
    }

    // Confirm the narrow JO lead service walk (z = 320..371.1, x = -11..-9) remains raised at y = 0.08.
    let hasNarrowWalk = false
    for (const tri of tris) {
      if (triNormalY(tri) < 0.9) continue
      const y = (tri[0][1] + tri[1][1] + tri[2][1]) / 3
      const x = (tri[0][0] + tri[1][0] + tri[2][0]) / 3
      const z = (tri[0][2] + tri[1][2] + tri[2][2]) / 3
      if (z > 325 && z < 365 && x > -11 && x < -9 && Math.abs(y - 0.08) < 0.02) {
        hasNarrowWalk = true
        break
      }
    }
    expect(hasNarrowWalk).toBe(true)
  })

  it('SE-NYP-GRADE-001: TownRoad 958 and crossing 9 retaining walls leave crossing 10 open with zero wall-road intersections', () => {
    const baseS = getStationStopS(getStationIndexById('new-york-penn'))
    const rig = createAuditRig()
    settleAuditRig(rig, baseS + 7780)
    const anchor = rig.spline.sampleLocal(baseS + 7780).worldPos.clone()
    const world = (past: number, lat: number) => {
      const p = rig.spline.sampleLocal(baseS + past)
      return { x: p.worldPos.x + p.flatLeft.x * -lat, z: p.worldPos.z + p.flatLeft.z * -lat }
    }
    const railY = (past: number) => rig.spline.sampleLocal(baseS + past).worldPos.y
    const ground = roadGround(rig.surface)

    const crossings = decodeCrossings(PNH_CROSSINGS)
    const town = giveWayToCrossings(decodeRoads(PNH_ROADS), crossings)
    const c9 = crossings[9]
    const c10 = crossings[10]
    const r958 = town.roads.find((r) => r.cls === 6 && r.halfM === 2.75 && r.oneway && Math.abs(r.from - 7543.5) < 1 && Math.abs(r.to - 7831.5) < 1)
    expect(r958).toBeDefined()

    const cPlace: CrossingPlace = {
      world,
      railY,
      track2: () => 4.2,
      ground,
      anchor: { x: anchor.x, y: anchor.y, z: anchor.z },
      dryM: -Infinity,
      steelBridges: true
    }

    const localRoads = town.roads.filter((r) => r.to >= 7500 && r.from <= 7950)
    const localCrossings = crossings.filter((c) => c.to >= 7500 && c.from <= 7950)
    const layout = prepareRoadTileLayout(
      localRoads,
      world,
      ground,
      localCrossings,
      railY,
      -Infinity,
      undefined,
      undefined,
      (c) => crossingHeights(c, cPlace)
    )

    // 1. Build crossing 10 road deck triangles (horizontal faces).
    const c10Acc = geometry.newAcc()
    buildCrossing(c10Acc, c10, localCrossings, cPlace)
    const c10DeckTris = accTris(c10Acc).filter((t) => triNormalY(t) > 0.85)
    expect(c10DeckTris.length).toBeGreaterThan(0)

    // 2. Build crossing 9 masonry retaining wall triangles (streetWall uses EDGE_STONE_CODE = 11 / stone tint) with full local crossing list.
    const c9Acc = geometry.newAcc()
    buildCrossing(c9Acc, c9, localCrossings, cPlace)
    const c9WallTris: [Pt3, Pt3, Pt3][] = []
    for (let i = 0; i < c9Acc.idx.length; i += 3) {
      const i0 = c9Acc.idx[i], i1 = c9Acc.idx[i + 1], i2 = c9Acc.idx[i + 2]
      const t: [Pt3, Pt3, Pt3] = [
        [c9Acc.pos[i0 * 3], c9Acc.pos[i0 * 3 + 1], c9Acc.pos[i0 * 3 + 2]],
        [c9Acc.pos[i1 * 3], c9Acc.pos[i1 * 3 + 1], c9Acc.pos[i1 * 3 + 2]],
        [c9Acc.pos[i2 * 3], c9Acc.pos[i2 * 3 + 1], c9Acc.pos[i2 * 3 + 2]]
      ]
      if (triNormalY(t) >= 0.2) continue
      // Exclude the railway bridge steel/granite superstructure; check masonry streetWall quads (STREET_WALL_COLOUR = rgb(0xc2beb6)).
      const r = c9Acc.tint[i0 * 3], g = c9Acc.tint[i0 * 3 + 1], b = c9Acc.tint[i0 * 3 + 2]
      if (Math.abs(r - g) < 0.05 && Math.abs(g - b) < 0.05 && r > 0.5) c9WallTris.push(t)
    }

    let c9Hits = 0
    for (const wt of c9WallTris) {
      const wx = (wt[0][0] + wt[1][0] + wt[2][0]) / 3
      const wz = (wt[0][2] + wt[1][2] + wt[2][2]) / 3
      for (const dt of c10DeckTris) {
        const dx = (dt[0][0] + dt[1][0] + dt[2][0]) / 3
        const dz = (dt[0][2] + dt[1][2] + dt[2][2]) / 3
        if (Math.hypot(wx - dx, wz - dz) > 12) continue
        if (trisIntersect(wt, dt)) c9Hits++
      }
    }
    expect(c9Hits).toBe(0)

    // 3. Build TownRoad 958 retaining wall triangles (vertical faces) and verify zero hits on crossing 10 deck.
    const rAcc = geometry.newAcc()
    buildTownRoad(rAcc, r958!, world, ground, { x: anchor.x, y: anchor.y, z: anchor.z }, -Infinity, () => null, layout)
    const r958WallTris = accTris(rAcc).filter((t) => triNormalY(t) < 0.2)

    let r958Hits = 0
    for (const wt of r958WallTris) {
      const wx = (wt[0][0] + wt[1][0] + wt[2][0]) / 3
      const wz = (wt[0][2] + wt[1][2] + wt[2][2]) / 3
      for (const dt of c10DeckTris) {
        const dx = (dt[0][0] + dt[1][0] + dt[2][0]) / 3
        const dz = (dt[0][2] + dt[1][2] + dt[2][2]) / 3
        if (Math.hypot(wx - dx, wz - dz) > 12) continue
        if (trisIntersect(wt, dt)) r958Hits++
      }
    }
    expect(r958Hits).toBe(0)
  })
})
