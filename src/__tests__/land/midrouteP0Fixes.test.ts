import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { crossingsOf } from '../../world/crossings'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { FIELD_FROM_M, FIELD_FULL_M, openFieldShare } from '../../world/openFields'
import { buildCrossing } from '../../world/stations/legCrossings'
import { roadGround } from '../../world/stations/legRoads'
import { newAcc } from '../../world/stations/StationKitGeometry'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline, evaluateTrack2LateralOffset } from '../../world/WorldSpline'

beforeAll(loadScapes)

describe('midroute P0/P1 regression guards', () => {
  it('keeps farmland mask strictly outside the railway ballast corridor (eu-zurich-sargans)', () => {
    const s = getStationStopS(getStationIndexById('zurich-hb')) + 45_098
    expect(FIELD_FROM_M).toBeGreaterThanOrEqual(16)
    expect(FIELD_FULL_M).toBeGreaterThan(FIELD_FROM_M)
    for (const lat of [-16, -14, -11.5, -7.5, -4, 0, 4, 7.5, 11.5, 14, 16]) {
      expect(openFieldShare(s, lat)).toBe(0)
    }
    expect(Math.abs(openFieldShare(s, FIELD_FULL_M))).toBeGreaterThan(0.99)
    expect(Math.abs(openFieldShare(s, -FIELD_FULL_M))).toBeGreaterThan(0.99)

    // Verify fragment-level corridor exclusion exists in WorldStreamer terrain shader
    const ws = readFileSync(resolve('src/world/WorldStreamer.ts'), 'utf8')
    expect(ws).toContain('corridorClear')
    expect(ws).toContain('paddyMask.mul(corridorClear)')
    expect(ws).toMatch(/fieldMask\s*=.*corridorClear/)
  })

  it('keeps ShoreDressing bush shading calibrated for instanceColor without coal-black darkening', () => {
    const sd = readFileSync(resolve('src/world/water/ShoreDressing.ts'), 'utf8')
    // Must not regress to the coal-black base + 0.3 linear green multiplier
    expect(sd).not.toContain("color('#141f10')")
    expect(sd).not.toContain('smoothstep(0.42, 0.76, twig.g).mul(0.95).add(0.3)')
    expect(sd).toContain("mix(color('#58684d'), color('#e4efd2'), shade.clamp(0.18, 1))")
    expect(sd).toContain('smoothstep(0.08, 0.42, twig.g).mul(0.36).add(0.76)')
  })

  it('keeps mw-osceola-galesburg rural level-crossing approaches clearly above both cross-slope terrain edges', () => {
    const s = getStationStopS(getStationIndexById('osceola')) + 158_758
    const leg = legLineAt(s, 1)!
    const baseS = s - leg.past
    const spline = new WorldSpline(s)
    spline.recenterOriginImmediate(s)
    const surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(s)
    const world = (past: number, lat: number) => {
      const p = spline.sampleLocal(baseS + past)
      return { x: p.worldPos.x + p.flatRight.x * lat, z: p.worldPos.z + p.flatRight.z * lat }
    }
    const ground = roadGround(surface)
    const all = crossingsOf(leg.line.crossings!)
    const c = all.find((x) => x.kind === 'level' && x.to >= leg.past - 200 && x.from <= leg.past + 200)!
    const acc = newAcc()
    buildCrossing(acc, c, all, {
      world,
      railY: (past) => spline.sampleLocal(baseS + past).worldPos.y,
      track2: (past) => evaluateTrack2LateralOffset(baseS + past),
      ground,
      anchor: { x: 0, y: 0, z: 0 },
      dryM: -Infinity
    })
    let minEdgeDelta = Infinity
    let checked = 0
    for (let i = 0; i < acc.pos.length; i += 3) {
      const x = acc.pos[i], y = acc.pos[i + 1], z = acc.pos[i + 2]
      const surf = surface.evaluateWorldSurface(x, z)
      if (surf.lateralM < -40 || surf.lateralM > 40) {
        const d = y - ground(x, z)
        if (d < minEdgeDelta) minEdgeDelta = d
        checked++
      }
    }
    expect(checked).toBeGreaterThan(80)
    expect(minEdgeDelta).toBeGreaterThanOrEqual(0.22)
  }, 30_000)
})
