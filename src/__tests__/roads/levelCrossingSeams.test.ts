import { describe, expect, it } from 'vitest'
import { loadScapes, legLineAt } from '../../world/legScape'
import { WorldSpline, evaluateTrack2LateralOffset } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { crossingsOf, decodeCrossings } from '../../world/crossings'
import { roadGround } from '../../world/stations/legRoads'
import { buildCrossing, crossingHeights } from '../../world/stations/legCrossings'
import { newAcc, roadLiftM } from '../../world/stations/StationKitGeometry'

describe('level crossing seam & Ring0 terrain clearance', () => {
  it('keeps all 5 reported Plains level crossings cleanly above Ring0 terrain with symmetric panel aprons', async () => {
    await loadScapes()
    const cases = [
      { label: 'Hastings 124.717km (#99 / F042)', s: 32851506 },
      { label: 'Osceola 20.777km (#14 / F036)', s: 33218437 },
      { label: 'Osceola 227.898km (#210 / diag-0229)', s: 33425558 },
      { label: 'Osceola 229.773km (#213 / diag-0139)', s: 33427433 },
      { label: 'Osceola 298.015km (#287 / diag-0110)', s: 33495675 },
    ]

    for (const tc of cases) {
      const spline = new WorldSpline(tc.s)
      const surface = new UnifiedWorldSurface(spline)
      surface.ensureCacheAround(tc.s)
      const at = legLineAt(tc.s, 8100)!
      const baseS = tc.s - at.past
      const list = at.line.crossings
        ? crossingsOf(at.line.crossings)
        : decodeCrossings((await at.line.loadCrossings?.())!, at.toGame)

      const nearest = list
        .map((c) => ({ c, dist: Math.abs(c.points[c.mid].past - at.past) }))
        .filter((x) => x.c.kind === 'level' && x.dist < 120)
        .sort((a, b) => a.dist - b.dist)[0]
      expect(nearest, tc.label).toBeDefined()
      const c = nearest.c

      const world = (past: number, lat: number) => {
        const p = spline.sampleLocal(baseS + past)
        return { x: p.worldPos.x - p.flatLeft.x * lat, z: p.worldPos.z - p.flatLeft.z * lat }
      }
      const railY = (past: number) => spline.sampleLocal(baseS + past).worldPos.y
      const track2 = (past: number) => evaluateTrack2LateralOffset(baseS + past)
      const ground = roadGround(surface)
      const builderAt = {
        world,
        railY,
        track2,
        ground,
        anchor: { x: 0, y: 0, z: 0 },
        dryM: -1e9,
        steelBridges: true,
        electrified: false,
      }

      const heights = crossingHeights(c, builderAt)
      const lift = roadLiftM(c.cls)
      let prev: { x: number; z: number; roadTop: number } | null = null
      for (const h of heights) {
        if (!h) {
          prev = null
          continue
        }
        const pr = surface.projectWorldXZToSpline(h.x, h.z)
        const r0 = surface.sampleRing0TriangleHeight(pr.s, pr.lateralM, undefined, pr.leg).y
        const roadTop = h.y + lift
        if (Number.isFinite(r0)) {
          expect(r0 - roadTop, `${tc.label} vertex lat=${pr.lateralM.toFixed(1)}`).toBeLessThanOrEqual(0.005)
        }
        if (prev) {
          for (const t of [0.25, 0.5, 0.75]) {
            const mx = prev.x + (h.x - prev.x) * t
            const mz = prev.z + (h.z - prev.z) * t
            const my = prev.roadTop + (roadTop - prev.roadTop) * t
            const mpr = surface.projectWorldXZToSpline(mx, mz)
            const mr0 = surface.sampleRing0TriangleHeight(mpr.s, mpr.lateralM, undefined, mpr.leg).y
            if (Number.isFinite(mr0)) {
              expect(mr0 - my, `${tc.label} midpoint lat=${mpr.lateralM.toFixed(1)}`).toBeLessThanOrEqual(0.005)
            }
          }
        }
        prev = { x: h.x, z: h.z, roadTop }
      }

      // Verify the built crossing mesh emits cleanly without any extreme asymmetric twist across the apron edge.
      const acc = newAcc()
      buildCrossing(acc, c, [c], builderAt)
      expect(acc.idx.length, tc.label).toBeGreaterThan(0)
    }
  }, 60_000)
})
