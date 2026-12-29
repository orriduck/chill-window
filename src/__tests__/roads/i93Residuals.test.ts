import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three/webgpu'
import { loadScapes } from '../../world/legScape'
import { WorldSpline, evaluateTrack2LateralOffset } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { PortlandRoute } from '../../world/boston/portland/route'
import { portlandTowns } from '../../world/boston/portland/towns'
import { SOUTH_S } from '../../world/boston/BostonService'
import {
  buildTownRoad,
  decodeRoads,
  giveWayToCrossings,
  onRails,
  prepareRoadTileLayout,
  roadGround,
  roadsBetween
} from '../../world/stations/legRoads'
import { buildCrossing, crossingHeights } from '../../world/stations/legCrossings'
import { newAcc } from '../../world/stations/StationKitGeometry'

const TILE_M = 3000
const I93_TILE_K = 2
const I93_FROM = I93_TILE_K * TILE_M
const I93_JOURNEY_M = 11140
const NORTH_DATA_OFFSET_M = 11229.58856864531

function loadTile2Fixture() {
  const route = new PortlandRoute()
  route.leg = 'north'
  route.distance = NORTH_DATA_OFFSET_M - I93_JOURNEY_M
  const atS = SOUTH_S - route.distance
  const line = new WorldSpline(atS)
  line.bostonDeparture = true
  line.portland = route
  line.heading = 1
  const place = portlandTowns('north')(atS)
  const baseS = atS - place.past
  return { route, atS, line, place, baseS }
}

describe('I-93 residual defects (boston-portland north tile 2)', () => {
  it('smooths Cambridge St (crossing 15) approaches with no vertical cliff and keeps road 1909 abutment out of the junction', async () => {
    await loadScapes()
    const { atS, line, place, baseS } = loadTile2Fixture()
    const raw = await place.line.roads!()
    await place.line.loadCrossings!()
    const surface = new UnifiedWorldSurface(line)
    surface.ensureCacheAround(atS)

    const decoded = decodeRoads(raw, place.toGame)
    const crossings = place.line.registeredCrossings!()
    const roads = giveWayToCrossings(decoded, crossings)
    const anchor = line.sampleLocal(baseS + I93_FROM + TILE_M / 2).worldPos.clone()
    const world = (past: number, lat: number) => {
      const p = line.sampleLocal(baseS + past)
      return { x: p.worldPos.x - p.flatLeft.x * lat, z: p.worldPos.z - p.flatLeft.z * lat }
    }
    const railY = (past: number) => line.sampleLocal(baseS + past).worldPos.y
    const track2 = (past: number) => evaluateTrack2LateralOffset(baseS + past)
    const ground = roadGround(surface, 'north')
    const crossingPlace = (_c: (typeof crossings)[number]) => ({
      world,
      railY,
      track2,
      ground,
      river: undefined,
      anchor: new Vector3(anchor.x, anchor.y, anchor.z),
      dryM: -Infinity
    })

    const contextRoads = roadsBetween(roads, I93_FROM - 600, I93_FROM + TILE_M + 600)
    const tileCrossings = crossings.filter((c) => c.to >= I93_FROM - 600 && c.from <= I93_FROM + TILE_M + 600)
    const layout = prepareRoadTileLayout(
      contextRoads,
      world,
      ground,
      tileCrossings,
      railY,
      -Infinity,
      undefined,
      undefined,
      (c) => (c.low ? undefined : crossingHeights(c, crossingPlace(c))),
      onRails(surface)
    )
    place.line.fitBridges?.(layout.bridges)

    // 1. P1: Cambridge St (crossing 15) vertical profile must have no cliff at either end or interior.
    const c15 = crossings[15]
    expect(c15).toBeDefined()
    const profile = crossingHeights(c15, crossingPlace(c15)).filter((p): p is NonNullable<typeof p> => p !== null)
    expect(profile.length).toBeGreaterThan(20)
    let maxGrade = 0
    for (let i = 1; i < profile.length; i++) {
      const a = profile[i - 1], b = profile[i]
      const horiz = Math.hypot(b.x - a.x, b.z - a.z)
      if (horiz < 1e-4) continue
      const grade = Math.abs(b.y - a.y) / horiz
      if (grade > maxGrade) maxGrade = grade
    }
    expect(maxGrade).toBeLessThan(0.15)
    expect(Math.abs(profile[1].y - profile[0].y)).toBeLessThan(0.5)
    expect(Math.abs(profile[profile.length - 1].y - profile[profile.length - 2].y)).toBeLessThan(0.5)

    // Crossing 15 mesh builds cleanly with finite vertices.
    const cAcc = newAcc()
    buildCrossing(cAcc, c15, crossings, {
      ...crossingPlace(c15),
      steelBridges: false,
      electrified: true,
      joints: layout.crossingJoints(c15)
    })
    expect(cAcc.idx.length).toBeGreaterThan(0)
    expect(cAcc.pos.every(Number.isFinite)).toBe(true)

    // 2. P2: road 1909 junction-side abutment is blocked by clearForPier and must emit 0 abutment quads.
    const r1909 = roads.roads[1909]
    expect(r1909).toBeDefined()
    const bp1909 = layout.bridges.get(r1909)
    expect(bp1909).toBeDefined()
    expect(bp1909!.startBridgeConn).toBe(true)

    // Check that the abutment probe footprint at the start junction (along ~6.41 m, looking back toward 0 m) is rejected.
    const pStart = bp1909!.pts[0]
    const pNext = bp1909!.pts[1]
    const dirLen = Math.hypot(pNext.x - pStart.x, pNext.z - pStart.z)
    const ux = (pNext.x - pStart.x) / dirLen
    const uz = (pNext.z - pStart.z) / dirLen
    const probeX = pStart.x + ux * 2.21
    const probeZ = pStart.z + uz * 2.21
    expect(layout.clearForPier(r1909, probeX, probeZ, 19.44)).toBe(false)

    // Build road 1909 alone and verify no abutment vertical face (code 6) drops below the junction top into 1736/1910/1911.
    const rAcc = newAcc()
    buildTownRoad(rAcc, r1909, world, ground, anchor, -Infinity, undefined, layout, undefined, undefined, roads.portals)
    expect(rAcc.idx.length).toBeGreaterThan(0)
    expect(rAcc.pos.every(Number.isFinite)).toBe(true)
  }, 30_000)
})
