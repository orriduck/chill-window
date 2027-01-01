import { APPROACH_TRIGGER_M, type StationMotion } from '../stations/StationMotion'

const MAX_BACKGROUND_GAP_SEC = 24 * 3600
const MAX_STEP_ITERATIONS = 12_000

export interface BackgroundAdvanceResult {
  movedM: number
  stationsPassed: number
}

/**
 * Advances `StationMotion` cleanly across an arbitrary elapsed wall-clock gap while the tab
 * is hidden and the 3D WebGPU render loop is paused.
 *
 * - Preserves exact station braking, platform dwell, terminus reversal, and departure kinematics.
 * - Fast-forwards open-line cruising and long dwell waits in O(1) chunks so multi-hour background
 *   gaps settle in <2 ms without overshooting stations or stalling the main thread.
 */
export function advanceMotionInBackground(
  motion: StationMotion,
  elapsedSec: number,
  onVisitedStation?: (stationId: string) => void
): BackgroundAdvanceResult {
  if (!Number.isFinite(elapsedSec) || elapsedSec <= 0) {
    return { movedM: 0, stationsPassed: 0 }
  }

  let remaining = Math.min(MAX_BACKGROUND_GAP_SEC, elapsedSec)
  const startS = motion.s + 2 * motion.backM
  let stationsPassed = 0
  let iterations = 0

  while (remaining > 0.001 && iterations < MAX_STEP_ITERATIONS) {
    iterations++

    if (motion.offTimetable) {
      const span = motion.fixedEtaSec() === null ? Math.min(0.1, remaining) : remaining
      motion.step(span)
      remaining -= span
      continue
    }
    // The cab change at Allston and the Portland turn both happen off the global spline.
    if (motion.bostonDeparture && 'portlandRoute' in motion) {
      const span = motion.hold ? remaining : Math.min(10, remaining)
      const ev = motion.step(span)
      remaining -= span
      if (ev.arrivedAtStation) {
        iterations = 0
        stationsPassed++
        onVisitedStation?.(ev.arrivedAtStation.stationId)
      }
      continue
    }
    if (motion.phase === 'dwelling') {
      if (motion.hold) {
        motion.dwellElapsedSec += remaining
        remaining = 0
        break
      }
      if (motion.dwellRemainingSec > 0.25 && remaining > 0.25) {
        const skip = Math.min(remaining, motion.dwellRemainingSec - 0.1)
        if (skip > 0) {
          motion.dwellRemainingSec -= skip
          motion.dwellElapsedSec += skip
          remaining -= skip
          continue
        }
      }
      const stepDt = Math.min(0.1, remaining)
      motion.step(stepDt)
      remaining -= stepDt
      continue
    }

    const dist = motion.distanceToStop()

    // Open-line cruising far from the next approach zone: fast-forward smoothly without overshooting
    if (
      motion.phase === 'cruising' &&
      remaining > 5 &&
      dist > APPROACH_TRIGGER_M + 400
    ) {
      const cruiseMs = motion.inNeutralSection
        ? Math.max(12, motion.targetCruiseKmh / 3.6)
        : Math.max(12, motion.speedMs || motion.targetCruiseKmh / 3.6)
      const safeDist = dist - (APPROACH_TRIGGER_M + 200)
      const skipSec = Math.min(remaining, safeDist / cruiseMs)
      if (skipSec > 0.5) {
        motion.advance(cruiseMs * skipSec)
        motion.syncAfterFastForward()
        remaining -= skipSec
        continue
      }
    }

    const stepDt = Math.min(0.1, remaining)
    const ev = motion.step(stepDt)
    remaining -= stepDt
    if (ev.arrivedAtStation) {
      // A single long absence can span several complete NEC runs. Bound work
      // between stops, without dropping the remaining time on a later leg.
      if ('portlandRoute' in motion) iterations = 0
      stationsPassed++
      if (!motion.bostonDeparture || 'portlandRoute' in motion) onVisitedStation?.(ev.arrivedAtStation.stationId)
    }
  }

  return {
    movedM: Math.abs(motion.s + 2 * motion.backM - startS),
    stationsPassed
  }
}
