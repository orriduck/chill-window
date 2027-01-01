import { expect, it } from 'vitest'
import { GLOBAL_LEGS, getStationStopS } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { applyCrossingsList, decodeCrossings } from '../../world/crossings'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { roadGround } from '../../world/stations/legRoads'

async function sampleIbkLeg(pastM: number) {
  await loadScapes()
  const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'innsbruck-hbf')!
  const s = getStationStopS(leg.fromStationIndex + 1) + pastM
  const { line, toGame } = legLineAt(s, 0)!
  const spline = new WorldSpline(s)
  spline.recenterOriginImmediate(s)
  const surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(s)
  return { line, toGame, s, spline, surface, ground: roadGround(surface) }
}

it('keeps the km 160.583 underpass embankment graded for the parallel lane', async () => {
  const { s, spline, ground } = await sampleIbkLeg(160_583)
  const { worldPos, flatLeft } = spline.sampleLocal(s)
  // flatLeft points left, so negative values are right of the rail.
  const at = (rightM: number) => {
    const p = worldPos.clone().addScaledVector(flatLeft, -rightM)
    return ground(p.x, p.z) - worldPos.y
  }
  const slope = Math.abs(at(16) - at(13)) / 3
  expect(slope).toBeLessThan(0.4)
})

it('spans the km 182.009 overpass deck past the stream and underpass cut', async () => {
  const { line, toGame } = await sampleIbkLeg(182_009)
  const xs = decodeCrossings(line.crossings!, toGame)
  const bridge = xs.find(c => c.kind === 'over' && c.cls === 2 && Math.abs(c.points[c.mid].past - 181_996) < 20)
  expect(bridge).toBeDefined()
  // Right deck end must clear the cut past lat=50 m instead of stopping in mid-air at lat=13 m.
  expect(bridge!.points[bridge!.lo].lat).toBeGreaterThanOrEqual(50)
})

it('extends the km 11.790 and km 108.756 footbridges past parallel streets with yard clearance', async () => {
  const { line, toGame } = await sampleIbkLeg(11_790)
  const xs = decodeCrossings(line.crossings!, toGame)
  const footEast = xs.find(c => c.kind === 'over' && c.cls === 11 && Math.abs(c.points[c.mid].past - 11_805) < 10)
  expect(footEast).toBeDefined()
  expect(footEast!.points[footEast!.hi].lat).toBeGreaterThanOrEqual(20)
  expect(line.crossings!.yards?.some(([m, side]) => Math.abs(m - 11_805) < 3 && side === 1)).toBe(true)

  const footWest = xs.find(c => c.kind === 'over' && c.cls === 11 && Math.abs(c.points[c.mid].past - 108_758) < 20)
  expect(footWest).toBeDefined()
  expect(footWest!.points[footWest!.lo].lat).toBeLessThanOrEqual(-18)
  expect(line.crossings!.yards?.some(([m, side]) => Math.abs(m - 108_747) < 3 && side === -1)).toBe(true)
})

it('clears the km 29.892 underpass ramp cut, smooths the km 44.084/44.516 cliff steps, and keeps Rattenberg riverside flat', async () => {
  const { s: s29, spline: sp29, ground: gr29 } = await sampleIbkLeg(29_892)
  const { worldPos: wp29, flatLeft: fl29 } = sp29.sampleLocal(s29)
  const rampPt = wp29.clone().addScaledVector(fl29, 10.5)
  expect(gr29(rampPt.x, rampPt.z) - wp29.y).toBeLessThanOrEqual(-5.5)

  const { spline: sp44, ground: gr44 } = await sampleIbkLeg(44_516)
  const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'innsbruck-hbf')!
  const baseS = getStationStopS(leg.fromStationIndex + 1)
  const heightAt = (pastM: number, rightM: number) => {
    const { worldPos, flatLeft } = sp44.sampleLocal(baseS + pastM)
    const p = worldPos.clone().addScaledVector(flatLeft, -rightM)
    return gr44(p.x, p.z) - worldPos.y
  }

  // Innsbrucker Strasse (km 44.084, 91 m right) and B171 portal (km 44.516, 48 m right) no longer jump > 12 m in 6 m.
  expect(Math.abs(heightAt(44_084, 91) - heightAt(44_078, 91))).toBeLessThan(12)
  expect(Math.abs(heightAt(44_516, 48) - heightAt(44_510, 48))).toBeLessThan(12)

  // Flat riverside Rattenberg east portal (km 44.897, 83 m left) stays near real valley floor instead of the tunnel dome.
  expect(heightAt(44_897, -83)).toBeLessThan(-5)
})

it('supports the whole Schlossberg footprint above the bore and drops to the riverside on the left only', async () => {
  const { s, spline, surface } = await sampleIbkLeg(44_765)
  const height = (along: number, right: number) => surface.sampleRing0TriangleHeight(s + along, right).y
  // Projected corners of way/838839302. Over a bore the foundation extends only 20 cm.
  const corners = [[-17, -34.5], [-20.7, -25.8], [20.3, -18.2], [16.2, -9.6]]
  const levels = corners.map(([along, right]) => height(along, right))
  expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(0.2)
  const rail = spline.sampleLocal(s).worldPos.y
  expect(height(0, -60)).toBeLessThan(rail)
  expect(height(0, 60)).toBeGreaterThan(rail + 20)
  for (let d = -55; d <= 110; d += 6) {
    for (const right of [-4, 0, 4, 7.5]) expect(height(d, right) - spline.sampleLocal(s + d).worldPos.y).toBeGreaterThan(8)
  }
})

it('blends the B171 cut back into the cliff without a step at the edge of grading', async () => {
  const { line, toGame } = await sampleIbkLeg(44_516)
  const road = decodeCrossings(line.crossings!, toGame).find(c => c.kind === 'under' && c.from < 44_516 && c.to > 44_516)!
  // Read the cut before the local road bench is applied, against a level cliff top.
  const cliff = (past: number) => applyCrossingsList(55, past, 48, 0, [road])
  expect(Math.abs(cliff(44_511) - cliff(44_512))).toBeLessThan(1)
  expect(cliff(44_565)).toBeCloseTo(32.7, 0)
})

it('keeps both shoulders of the Rattenberg east portal near the roof without closing the entrance', async () => {
  const { s, spline, surface } = await sampleIbkLeg(44_886)
  const aboveRail = (along: number, right: number) =>
    surface.sampleRing0TriangleHeight(s + along, right).y - spline.sampleLocal(s + along).worldPos.y
  for (const right of [-12, 16]) expect(aboveRail(0, right)).toBeLessThan(10)
  expect(aboveRail(10, 0)).toBeLessThan(1)
})
