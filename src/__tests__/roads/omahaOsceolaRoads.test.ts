import { beforeAll, describe, expect, it } from 'vitest'
import { crossingsOf } from '../../world/crossings'
import { loadScapes } from '../../world/legScape'
import { decodeRoads, prepareRoadTileLayout, roadGround, buildTownRoad } from '../../world/stations/legRoads'
import { newAcc } from '../../world/stations/StationKitGeometry'
import { surveyedLines } from '../../world/surveyedRail'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'

beforeAll(loadScapes)

describe('omaha-osceola P0 and P1 road and crossing regressions', () => {
  it('converts Plattsmouth Main Street (km 33.556) into an underpass with separated roundabout', async () => {
    const omaha = surveyedLines().find((l) => l.line.id === 'omaha-osceola')!
    const crossings = crossingsOf(omaha.line.crossings)
    const mainSt = crossings.find((c) => c.kind === 'under' && Math.abs(c.points[c.mid].past - 33556) < 2)
    expect(mainSt, 'expected Plattsmouth Main St underpass').toBeDefined()
    expect(mainSt!.span).toEqual([-5.5, 5.5])
    expect(mainSt!.points[mainSt!.mid].h).toBeLessThanOrEqual(-6.0)
    expect(mainSt!.points.length).toBe(10)

    const rawRoads = await omaha.line.roads!()
    // Keep 33557 in ROADS.levelM as the crossing clearance zone for adjacent yard spurs (lineRoads.test.ts).
    expect(rawRoads.levelM).toContain(33557)
    const town = decodeRoads(rawRoads)
    const roundabout = town.roads.find((r) => r.cls === 4 && r.oneway && r.points.length === 17 && Math.abs(r.points[0][1] - 55) < 1)
    expect(roundabout, 'expected west-side roundabout preserved in ROADS').toBeDefined()

    // RD[842] north tip stays on the abutment rim rather than plunging into the Main St underpass cut.
    const r842 = town.roads.find((r) => r.cls === 9 && r.points.length === 2 && Math.abs(r.points[0][0] - 33582.5) < 1)
    expect(r842).toBeDefined()
    expect(r842!.points[1][0]).toBeGreaterThanOrEqual(33568.5)
  })

  it('keeps bluff-side service roads (km 8.85-9.22) and the km 82.57 lane grounded without hanging in air', async () => {
    const omaha = surveyedLines().find((l) => l.line.id === 'omaha-osceola')!
    const crossings = crossingsOf(omaha.line.crossings)
    const town = decodeRoads(await omaha.line.roads!())

    for (const [anchorPast, cls, minLat, maxLat, maxAllowed] of [
      [9050, 11, 10, 50, 3.0],
      [82570, 6, 20, 45, 3.5]
    ] as const) {
      const anchorS = omaha.stopS + anchorPast
      const spline = new WorldSpline(anchorS)
      spline.rebaseToS(anchorS)
      spline.recenterOriginImmediate(anchorS)
      const surface = new UnifiedWorldSurface(spline)
      surface.ensureCacheAround(anchorS)
      const ground = roadGround(surface)
      const world = (past: number, lat: number) => {
        const p = spline.sampleLocal(omaha.stopS + past)
        return { x: p.worldPos.x - lat * p.flatLeft.x, z: p.worldPos.z - lat * p.flatLeft.z }
      }
      const ap = spline.sampleLocal(anchorS)
      const anchor = { x: ap.worldPos.x, y: ap.worldPos.y, z: ap.worldPos.z }
      const railY = (past: number) => spline.sampleLocal(omaha.stopS + past).worldPos.y
      const nearby = town.roads.filter((r) => r.cls === cls && r.to >= anchorPast - 300 && r.from <= anchorPast + 300)
      const layout = prepareRoadTileLayout(nearby, world, ground, crossings, railY, -1e9)
      let maxOver = 0
      for (const r of nearby) {
        const acc = newAcc()
        buildTownRoad(acc, r, world, ground, anchor, -1e9, undefined, layout)
        for (let t = 0; t < acc.idx.length; t += 3) {
          const [i0, i1, i2] = [acc.idx[t], acc.idx[t + 1], acc.idx[t + 2]]
          const cx = (acc.pos[i0 * 3] + acc.pos[i1 * 3] + acc.pos[i2 * 3]) / 3 + anchor.x
          const cy = (acc.pos[i0 * 3 + 1] + acc.pos[i1 * 3 + 1] + acc.pos[i2 * 3 + 1]) / 3 + anchor.y
          const cz = (acc.pos[i0 * 3 + 2] + acc.pos[i1 * 3 + 2] + acc.pos[i2 * 3 + 2]) / 3 + anchor.z
          const pr = surface.projectWorldXZToSpline(cx, cz)
          if (Math.abs(pr.s - omaha.stopS - anchorPast) > 250 || pr.lateralM < minLat || pr.lateralM > maxLat) continue
          maxOver = Math.max(maxOver, cy - ground(cx, cz))
        }
      }
      expect(maxOver, `km ${(anchorPast / 1000).toFixed(2)} max road height over ground`).toBeLessThan(maxAllowed)
    }
  }, 20_000)

  it('raises overbridges at km 15.60 and km 99.28 to match cut rims without deck steps', () => {
    const omaha = surveyedLines().find((l) => l.line.id === 'omaha-osceola')!
    const crossings = crossingsOf(omaha.line.crossings)
    const c16 = crossings.find((c) => c.kind === 'over' && Math.abs(c.points[c.mid].past - 15604.5) < 5)!
    const c98 = crossings.find((c) => c.kind === 'over' && Math.abs(c.points[c.mid].past - 99284.5) < 5)!
    expect(c16.points[c16.mid].h).toBeGreaterThanOrEqual(9.0)
    expect(c98.points[c98.lo].h).toBeGreaterThanOrEqual(9.0)
    expect(c98.points[c98.mid].h).toBeGreaterThanOrEqual(9.0)
    expect(c98.points[c98.hi].h).toBeGreaterThanOrEqual(9.0)
  })
})
