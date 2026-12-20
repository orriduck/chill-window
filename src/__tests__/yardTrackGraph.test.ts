import { describe, expect, it } from 'vitest'
import { computeStationYardLayout, clipPlatformSpan } from '../stations/StationYardArchitect'
import { rigidYardLine, yardTrackGraphFor } from '../stations/yardTrackGeometry'
import { turnoutXAt, yardTrackPaths, YARD_LADDER_GAP_M } from '../stations/yardTrackGraph'
import { GLOBAL_STATIONS, getStationPlatformSide, getStationStopS } from '../world/GlobalRailNetwork'
import { evaluateTrack2LateralOffset } from '../world/WorldSpline'
import { terminusFoldForStop } from '../world/terminus'

const JOIN_TOL_M = 0.02

/** Every station's yard as built: layout, terminus clip and the real Track 2 offset along the line. */
function yards() {
  return GLOBAL_STATIONS.map((st) => {
    const idx = st.index + 1
    const stopS = getStationStopS(idx)
    const layout = computeStationYardLayout(st.stationTier, getStationPlatformSide(idx) as 1 | -1)
    const fold = terminusFoldForStop(idx, stopS)
    if (fold?.mode === 'terminus') {
      layout.terminusEndZ = fold.foldS - stopS - 1.5
      layout.extraPlatforms = layout.extraPlatforms.map((p) => ({ ...p, ...clipPlatformSpan(p.centerZ, p.length, layout.terminusEndZ) }))
    }
    return { id: st.id, layout, track2X: (z: number) => -evaluateTrack2LateralOffset(stopS + z) }
  })
}

describe('station yard track graph', () => {
  it('joins every siding to its parent track through a turnout, with no gap or kink at either end', () => {
    let turnouts = 0
    for (const { id, layout, track2X } of yards()) {
      const g = yardTrackGraphFor(layout)
      for (const t of g.turnouts) {
        turnouts++
        const child = g.sidings[t.child]
        const parentX = t.parent < 0 ? track2X(t.zParent) : g.sidings[t.parent].x
        expect(Math.abs(turnoutXAt(t, g, t.zChild, track2X) - child.x), `${id} siding end`).toBeLessThan(JOIN_TOL_M)
        expect(Math.abs(turnoutXAt(t, g, t.zParent, track2X) - parentX), `${id} parent join`).toBeLessThan(JOIN_TOL_M)
        const h = 0.25
        const slope = (z: number) => (turnoutXAt(t, g, z + h, track2X) - turnoutXAt(t, g, z - h, track2X)) / (2 * h)
        const parentSlope = t.parent < 0 ? (track2X(t.zParent + h) - track2X(t.zParent - h)) / (2 * h) : 0
        expect(Math.abs(slope(t.zChild)), `${id} siding tangent`).toBeLessThan(0.01)
        expect(Math.abs(slope(t.zParent) - parentSlope), `${id} parent tangent`).toBeLessThan(0.01)
        if (t.parent >= 0) {
          const p = g.sidings[t.parent]
          expect(t.zParent, `${id} lands on the parent's straight`).toBeGreaterThanOrEqual(p.z0 + YARD_LADDER_GAP_M - 1e-6)
          expect(t.zParent, `${id} lands on the parent's straight`).toBeLessThanOrEqual(p.z1 - YARD_LADDER_GAP_M + 1e-6)
        }
      }
      const ends = new Map<number, number>()
      for (const t of g.turnouts) ends.set(t.child, (ends.get(t.child) ?? 0) + 1)
      for (let k = 0; k < g.sidings.length; k++) expect(ends.get(k), `${id} siding ${k} turnouts`).toBe(layout.terminusEndZ === undefined ? 2 : 1)
    }
    expect(turnouts).toBeGreaterThan(100)
  })

  it('keeps every turnout clear of the platforms', () => {
    for (const { id, layout, track2X } of yards()) {
      const g = yardTrackGraphFor(layout)
      const paths = yardTrackPaths(g, track2X, 1).filter((p) => p.kind === 'turnout')
      for (const p of layout.extraPlatforms) {
        const x0 = p.centerX - p.width / 2, x1 = p.centerX + p.width / 2
        const z0 = p.centerZ - p.length / 2, z1 = p.centerZ + p.length / 2
        for (const path of paths)
          for (const [z, x] of path.pts) {
            const inside = z > z0 && z < z1 && x + 1.6 > x0 && x - 1.6 < x1
            expect(inside, `${id} turnout through platform at z=${z.toFixed(0)} x=${x.toFixed(1)}`).toBe(false)
          }
      }
    }
  })

  it('draws no siding where the old single diagonal rail stood: a hub keeps all four sidings', () => {
    const hub = computeStationYardLayout('hub', 1)
    const g = yardTrackGraphFor(hub)
    expect(g.sidings).toHaveLength(4)
    expect(g.turnouts).toHaveLength(8)
    const line = rigidYardLine(hub)
    expect(line.track2X(0)).toBe(-4.2)
  })
})
