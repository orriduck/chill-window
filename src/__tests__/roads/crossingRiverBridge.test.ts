import { describe, expect, it } from 'vitest'
import { loadScapes, legLineAt } from '../../world/legScape'
import { WorldSpline, evaluateTrack2LateralOffset } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { decodeCrossings } from '../../world/crossings'
import { buildTownRoad, decodeRoads, giveWayToCrossings, prepareRoadTileLayout, roadGround, roadsBetween } from '../../world/stations/legRoads'
import { crossingHeights } from '../../world/stations/legCrossings'
import { newAcc, roadLiftM } from '../../world/stations/StationKitGeometry'
import { ROADS } from '../../generated/lines/sargans-innsbruck/roads'
import { CROSSINGS } from '../../generated/lines/sargans-innsbruck/crossings'

describe('crossing-to-river-bridge vertical continuity (TW-EU-0215-001)', () => {
  it('lifts crossing[159] above the river to match townRoad[7466] on sargans-innsbruck 102.605 km', async () => {
    await loadScapes()
    const targetS = 192677
    const spline = new WorldSpline(targetS)
    const surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(targetS)
    const at = legLineAt(targetS, 8100)!
    const baseS = targetS - at.past

    const crossings = decodeCrossings(CROSSINGS, at.toGame)
    const rawRoads = decodeRoads(ROADS, at.toGame)
    const roads = giveWayToCrossings(rawRoads, crossings)

    const world = (past: number, lat: number) => {
      const p = spline.sampleLocal(baseS + past)
      return { x: p.worldPos.x - p.flatLeft.x * lat, z: p.worldPos.z - p.flatLeft.z * lat }
    }
    const railY = (past: number) => spline.sampleLocal(baseS + past).worldPos.y
    const track2 = (past: number) => evaluateTrack2LateralOffset(baseS + past)
    const ground = roadGround(surface)
    const river = (x: number, z: number) => surface.riverNear(x, z)
    const place = { world, railY, track2, ground, river, anchor: { x: 0, y: 0, z: 0 }, dryM: -1e9 }

    const c = crossings[159]
    expect(c.kind).toBe('level')
    expect(c.bridgeApproach).toBeUndefined()

    const ch = crossingHeights(c, place)
    const lift = roadLiftM(c.cls)
    const sampleAtLat = (targetLat: number) =>
      ch
        .filter((h): h is NonNullable<typeof h> => h !== null)
        .map((h) => {
          const pr = surface.projectWorldXZToSpline(h.x, h.z)
          return { h, lat: pr.lateralM, roadTop: h.y + lift, rv: river(h.x, h.z) }
        })
        .sort((a, b) => Math.abs(a.lat - targetLat) - Math.abs(b.lat - targetLat))[0]

    // Over the river channel, roadTop must stay well above water surface (previously 0.57–0.62 m below).
    let riverSamples = 0
    for (const h of ch) {
      if (!h) continue
      const rv = river(h.x, h.z)
      if (!rv || rv.out >= 0.5) continue
      riverSamples++
      expect(h.y + lift - rv.y).toBeGreaterThanOrEqual(1.4)
    }
    expect(riverSamples).toBeGreaterThan(0)

    // Compare against the overlapping bridge deck elevation (townRoad[7466]).
    const contextRoads = roadsBetween(roads, at.past - 600, at.past + 600)
    const tileCrossings = crossings.filter((x) => x.from < at.past + 600 && x.to > at.past - 600)
    const grade = {
      cover: () => -Infinity,
      water: (x: number, z: number) => {
        const r = river(x, z)
        return r && r.out < 0.5 ? r.y + 1.5 : -Infinity
      },
      seen: new Map(),
      portals: [],
    }
    const layout = prepareRoadTileLayout(contextRoads, world, ground, tileCrossings, railY, -1e9, undefined, grade, (cr) => crossingHeights(cr, place))
    const bridgeEntry = [...layout.bridges.entries()].find(([r]) => r.bridge && r.cls === c.cls && r.from <= 102615 && r.to >= 102605)
    expect(bridgeEntry).toBeDefined()
    const [bridgeRoad] = bridgeEntry!
    const acc = newAcc()
    buildTownRoad(acc, bridgeRoad, world, ground, { x: 0, y: 0, z: 0 }, -1e9, river, layout)
    const surfCode = 16 + c.cls
    const bridgeRoadVerts: { lat: number; y: number }[] = []
    for (let i = 0; i < acc.pos.length; i += 3) {
      const vi = i / 3
      if (Math.round(acc.tint[vi * 4 + 3] * 255) !== surfCode) continue
      const pr = surface.projectWorldXZToSpline(acc.pos[i], acc.pos[i + 2])
      bridgeRoadVerts.push({ lat: pr.lateralM, y: acc.pos[i + 1] })
    }
    expect(bridgeRoadVerts.length).toBeGreaterThan(0)

    for (const lat of [18, 20.5, 24, 33.5]) {
      const s = sampleAtLat(lat)
      const nearestBridge = bridgeRoadVerts.sort((a, b) => Math.abs(a.lat - lat) - Math.abs(b.lat - lat))[0]
      expect(Math.abs(s.roadTop - nearestBridge.y), `delta at lat=${lat}m (crossing=${s.roadTop.toFixed(3)}, bridge=${nearestBridge.y.toFixed(3)})`).toBeLessThan(0.25)
    }
  }, 60_000)

  it('keeps every level crossing approach on sargans-innsbruck above river water', async () => {
    await loadScapes()
    const spline = new WorldSpline(192677)
    const surface = new UnifiedWorldSurface(spline)
    const at = legLineAt(192677, 8100)!
    const baseS = 192677 - at.past
    const crossings = decodeCrossings(CROSSINGS, at.toGame)

    const world = (past: number, lat: number) => {
      const p = spline.sampleLocal(baseS + past)
      return { x: p.worldPos.x - p.flatLeft.x * lat, z: p.worldPos.z - p.flatLeft.z * lat }
    }
    const railY = (past: number) => spline.sampleLocal(baseS + past).worldPos.y
    const track2 = (past: number) => evaluateTrack2LateralOffset(baseS + past)
    const ground = roadGround(surface)
    const river = (x: number, z: number) => surface.riverNear(x, z)
    const liftCache = new Map<number, number>()

    for (let i = 0; i < crossings.length; i++) {
      const c = crossings[i]
      if (c.kind !== 'level') continue
      surface.ensureCacheAround(baseS + c.points[c.mid].past)
      const ch = crossingHeights(c, { world, railY, track2, ground, river, anchor: { x: 0, y: 0, z: 0 }, dryM: -1e9 })
      const lift = liftCache.get(c.cls) ?? roadLiftM(c.cls)
      liftCache.set(c.cls, lift)
      for (const h of ch) {
        if (!h) continue
        const rv = river(h.x, h.z)
        if (!rv || rv.out >= 0.5) continue
        expect(h.y + lift - rv.y, `crossing[${i}] at past=${c.points[c.mid].past.toFixed(0)}`).toBeGreaterThanOrEqual(0.5)
      }
    }
  }, 120_000)
})
