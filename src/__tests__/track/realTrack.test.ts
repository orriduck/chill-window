import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { REAL_TRACK_BLEND_END_M, REAL_TRACK_IDS, REAL_TRACK_MAX_CURVATURE, REAL_TRACK_ZONE_M } from '../../generated/realTrack'
import { realTrackLine } from '../../world/realTrack'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { terminusFoldForStop } from '../../world/terminus'
import { WorldSpline, evaluateCurvature } from '../../world/WorldSpline'

function distToLine(line: number[][], a: number, l: number): number {
  let best = Infinity
  for (let i = 1; i < line.length; i++) {
    const [a0, l0] = line[i - 1]
    const [a1, l1] = line[i]
    const dx = a1 - a0
    const dy = l1 - l0
    const len2 = dx * dx + dy * dy
    const t = len2 ? Math.max(0, Math.min(1, ((a - a0) * dx + (l - l0) * dy) / len2)) : 0
    best = Math.min(best, Math.hypot(a - a0 - t * dx, l - l0 - t * dy))
  }
  return best
}

function lengthOf(line: number[][]): number {
  return line.slice(1).reduce((sum, [a, l], i) => sum + Math.hypot(a - line[i][0], l - line[i][1]), 0)
}

function stationCoordinates(stopS: number) {
  const spline = new WorldSpline(stopS)
  const o = spline.sampleLocal(stopS)
  const fl = Math.hypot(o.tangent.x, o.tangent.z)
  const local = (s: number): [number, number] => {
    const p = spline.sampleLocal(s).worldPos
    const dx = p.x - o.worldPos.x
    const dz = p.z - o.worldPos.z
    return [(dx * o.tangent.x + dz * o.tangent.z) / fl, dx * o.flatLeft.x + dz * o.flatLeft.z]
  }
  return local
}

// Forward differences recover the exact start tangent of one cubic Hermite interval.
function knotHeading(spline: WorldSpline, s: number): number {
  const origin = spline.sampleWorldPosition(s)
  const [a, b, c] = [1, 2, 3].map((step) => spline.sampleWorldPosition(s + step).sub(origin))
  const tangent = a.multiplyScalar(18).addScaledVector(b, -9).addScaledVector(c, 2)
  return Math.atan2(tangent.x, tangent.z)
}

const stations = REAL_TRACK_IDS.map((id) => {
  const idx = getStationIndexById(id)
  const stopS = getStationStopS(idx)
  const fold = terminusFoldForStop(idx, stopS)
  return { id, stopS, fold, hasReversedOutbound: !fold || Boolean(realTrackLine(id)!.terminus) }
})

describe('real track near kit stations', () => {
  it(`runs on the real OSM line out to ${REAL_TRACK_ZONE_M / 1000} km from every stop`, () => {
    for (const { id, stopS, fold, hasReversedOutbound } of stations) {
      const file = JSON.parse(readFileSync(`docs/landscape/stations/osm/${id}.line.json`, 'utf8'))
      const outStart = realTrackLine(id)!.terminus && fold ? fold.foldS : stopS
      const local = stationCoordinates(stopS)
      const legs = [['inbound', stopS, -1], ...(hasReversedOutbound ? [['outbound', outStart, 1] as const] : [])] as const
      for (const [leg, s0, sign] of legs) {
        const errs: number[] = []
        const reach = Math.min(REAL_TRACK_ZONE_M, lengthOf(file[leg].line) - 50)
        for (let d = 1000; d <= reach; d += 50) errs.push(distToLine(file[leg].line, ...local(s0 + sign * d)))
        errs.sort((a, b) => a - b)
        expect.soft(errs[Math.floor(errs.length * 0.9)], `${id} ${leg} p90`).toBeLessThan(5)
        expect.soft(errs[errs.length - 1], `${id} ${leg} max`).toBeLessThan(12)
      }
    }
  })

  it('keeps the curvature smooth and under the real-zone limit through the blend', () => {
    for (const { id, stopS, fold } of stations) {
      let peak = 0
      let jerk = 0
      for (const [s0, sign] of [[stopS, -1], [fold ? fold.foldS : stopS, 1]] as const) {
        let prev = evaluateCurvature(s0)
        for (let d = 10; d <= REAL_TRACK_BLEND_END_M + 1000; d += 10) {
          const k = evaluateCurvature(s0 + sign * d)
          peak = Math.max(peak, Math.abs(k))
          jerk = Math.max(jerk, Math.abs(k - prev) / 10)
          prev = k
        }
      }
      expect.soft(peak, `${id} curvature`).toBeLessThanOrEqual(REAL_TRACK_MAX_CURVATURE + 1e-9)
      expect.soft(jerk, `${id} curvature change per metre`).toBeLessThan(0.000081)
    }
  })

  it('crosses over at a terminus with no net yaw from either integration direction', () => {
    for (const { id, stopS, fold, hasReversedOutbound } of stations) {
      if (!fold || !hasReversedOutbound) continue
      const post = evaluateCurvature(fold.throatS)
      for (const anchor of [stopS, fold.throatS + 120]) {
        const spline = new WorldSpline(anchor)
        // First knot past the throat includes 2 m of constant post-stub curvature.
        const yaw = knotHeading(spline, fold.throatS + 2) - knotHeading(spline, fold.foldS) - 2 * post
        expect.soft(Math.abs(Math.atan2(Math.sin(yaw), Math.cos(yaw))), id).toBeLessThan(1e-12)
      }
    }
  })
})
