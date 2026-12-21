import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { REAL_TRACK_BLEND_END_M, REAL_TRACK_IDS, REAL_TRACK_MAX_CURVATURE, REAL_TRACK_STEP_M, REAL_TRACK_ZONE_M } from '../generated/realTrack'
import { realTrackCurvatureAt, realTrackLine, setRealTrackLine } from '../world/realTrack'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { TERMINUS_STUB_M, terminusFoldForStop } from '../world/terminus'
import { WorldSpline, evaluateCurvature } from '../world/WorldSpline'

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

describe('real track near kit stations', () => {
  it('samples curvature at bin centers (d = (i + 0.5) * step) with boundary clamping', () => {
    const id = 'innsbruck-hbf'
    const original = realTrackLine(id)
    const idx = getStationIndexById(id)
    const stopS = getStationStopS(idx)
    const synthetic = [100, 300, 700, 1100]
    try {
      setRealTrackLine(id, { terminus: false, inbound: synthetic, outbound: synthetic })
      // Inbound curvature is negated relative to the table.
      expect(realTrackCurvatureAt(stopS)!.k).toBeCloseTo(-100e-6, 12) // d=0 clamped to bin 0
      expect(realTrackCurvatureAt(stopS - REAL_TRACK_STEP_M * 0.5)!.k).toBeCloseTo(-100e-6, 12) // d=4 bin 0 center
      expect(realTrackCurvatureAt(stopS - REAL_TRACK_STEP_M)!.k).toBeCloseTo(-200e-6, 12) // d=8 midpoint (0,1)
      expect(realTrackCurvatureAt(stopS - REAL_TRACK_STEP_M * 1.5)!.k).toBeCloseTo(-300e-6, 12) // d=12 bin 1 center
      // Outbound end clamp past last bin center ((len - 0.5) * step = 28 m).
      expect(realTrackCurvatureAt(stopS + 28)!.k).toBeCloseTo(1100e-6, 12)
      expect(realTrackCurvatureAt(stopS + 100)!.k).toBeCloseTo(1100e-6, 12)
    } finally {
      setRealTrackLine(id, original)
    }
  })

  it('reversing-station outbound avoids bleeding crossover tail bins at TERMINUS_STUB_M', () => {
    const id = 'zurich-hb'
    const idx = getStationIndexById(id)
    const stopS = getStationStopS(idx)
    const fold = terminusFoldForStop(idx, stopS)!
    const line = realTrackLine(id)!
    const firstPostStubIdx = Math.ceil(TERMINUS_STUB_M / REAL_TRACK_STEP_M) // 62
    expect(realTrackCurvatureAt(fold.foldS + TERMINUS_STUB_M)!.k).toBeCloseTo(line.outbound[firstPostStubIdx] * 1e-6, 12)
    expect(Math.abs(line.outbound[firstPostStubIdx])).toBeLessThan(Math.abs(line.outbound[firstPostStubIdx - 2]))
  })

  it('innsbruck-hbf: centered sampling keeps 0-5 km mainline tight around -1704 m and +2172 m', () => {
    const file = JSON.parse(readFileSync('docs/landscape/stations/osm/innsbruck-hbf.line.json', 'utf8'))
    const idx = getStationIndexById('innsbruck-hbf')
    const stopS = getStationStopS(idx)
    const local = stationCoordinates(stopS)
    expect(distToLine(file.inbound.line, ...local(stopS - 1704))).toBeLessThan(3.0)
    expect(distToLine(file.outbound.line, ...local(stopS + 2172))).toBeLessThan(2.6)
    for (const [leg, sign] of [['inbound', -1], ['outbound', 1]] as const) {
      const errs: number[] = []
      for (let d = 500; d <= 5000; d += 20) errs.push(distToLine(file[leg].line, ...local(stopS + sign * d)))
      errs.sort((a, b) => a - b)
      expect(errs[Math.floor(errs.length * 0.9)], `innsbruck-hbf ${leg} 0.5-5km p90`).toBeLessThan(1.5)
      expect(errs[errs.length - 1], `innsbruck-hbf ${leg} 0.5-5km max`).toBeLessThan(3.0)
    }
  })

  it('keeps the Zürich inbound S bend inside the independently mapped bed at 1480–1700 m', () => {
    const { rails } = JSON.parse(readFileSync('docs/landscape/stations/osm/zurich-hb.json', 'utf8'))
    const stop = getStationStopS(getStationIndexById('zurich-hb'))
    const local = stationCoordinates(stop)
    for (let d = 1480; d <= 1700; d += 2) {
      const point = local(stop - d)
      const distances = rails.map((way: { local: number[][] }) => distToLine(way.local, ...point))
      expect(Math.min(...distances), `inbound at ${d} m`).toBeLessThan(2.6)
    }
  })

  it('retains the York throat and the 0–5 km error envelope on both legs', () => {
    const file = JSON.parse(readFileSync('docs/landscape/stations/osm/york.line.json', 'utf8'))
    const stop = getStationStopS(getStationIndexById('york'))
    const local = stationCoordinates(stop)
    // Frozen c9912ea6 measurements. This checks regression, not absolute map accuracy.
    for (const [leg, sign, max, p90] of [
      ['inbound', -1, 174.02326628239408, 68.13997684373687],
      ['outbound', 1, 63.1009453713957, 8.0395366133443]
    ] as const) {
      const errors: number[] = []
      for (let d = 0; d <= 5000; d += 4) errors.push(distToLine(file[leg].line, ...local(stop + sign * d)))
      errors.sort((a, b) => a - b)
      expect(errors.at(-1)).toBeLessThanOrEqual(max + 0.5)
      expect(errors[Math.floor(errors.length * 0.9)]).toBeLessThanOrEqual(p90 + 0.5)
    }
  })

  for (const id of REAL_TRACK_IDS) {
    const file = JSON.parse(readFileSync(`docs/landscape/stations/osm/${id}.line.json`, 'utf8'))
    const idx = getStationIndexById(id)
    const stopS = getStationStopS(idx)
    const fold = terminusFoldForStop(idx, stopS)
    const hasReversedOutbound = !fold || Boolean(realTrackLine(id)!.terminus)
    const outStart = realTrackLine(id)!.terminus && fold ? fold.foldS : stopS
    const legs = hasReversedOutbound
      ? ([['inbound', stopS, -1], ['outbound', outStart, 1]] as const)
      : ([['inbound', stopS, -1]] as const)

    if (fold && hasReversedOutbound) {
      it(`${id}: crossover has zero net yaw from either integration direction`, () => {
        const post = evaluateCurvature(fold.throatS)
        for (const anchor of [stopS, fold.throatS + 120]) {
          const spline = new WorldSpline(anchor)
          // First knot past the throat includes 2 m of constant post-stub curvature.
          const yaw = knotHeading(spline, fold.throatS + 2) - knotHeading(spline, fold.foldS) - 2 * post
          expect(Math.abs(Math.atan2(Math.sin(yaw), Math.cos(yaw)))).toBeLessThan(1e-12)
        }
      })
    }

    it(`${id}: the drawn path runs on the real OSM line out to ${REAL_TRACK_ZONE_M / 1000} km from the stop`, () => {
      const local = stationCoordinates(stopS)
      for (const [leg, s0, sign] of legs) {
        const errs: number[] = []
        for (let d = 1000; d <= REAL_TRACK_ZONE_M; d += 50) errs.push(distToLine(file[leg].line, ...local(s0 + sign * d)))
        errs.sort((a, b) => a - b)
        expect(errs[Math.floor(errs.length * 0.9)], `${id} ${leg} p90`).toBeLessThan(5)
        expect(errs[errs.length - 1], `${id} ${leg} max`).toBeLessThan(12)
      }
    })

    it(`${id}: curvature stays smooth and under the real-zone limit through the blend`, () => {
      for (const [s0, sign] of [[stopS, -1], [fold ? fold.foldS : stopS, 1]] as const) {
        let prev = evaluateCurvature(s0)
        for (let d = 10; d <= REAL_TRACK_BLEND_END_M + 1000; d += 10) {
          const k = evaluateCurvature(s0 + sign * d)
          expect(Math.abs(k)).toBeLessThanOrEqual(REAL_TRACK_MAX_CURVATURE + 1e-9)
          expect(Math.abs(k - prev) / 10).toBeLessThan(0.00008)
          prev = k
        }
      }
    })
  }
})
