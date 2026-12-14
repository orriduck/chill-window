export const FOCUS_PRESET_MINUTES = [15, 25, 45, 60] as const
export type FocusPresetMinutes = (typeof FOCUS_PRESET_MINUTES)[number]

export interface FocusJourneyState {
  active: boolean
  durationSec: number
  remainingSec: number
  approachTriggered: boolean
  completedCount: number
}

export interface FocusStepEvents {
  triggerStationApproach: boolean
  completed: boolean
}

export const INITIAL_FOCUS_JOURNEY: FocusJourneyState = {
  active: false,
  durationSec: 25 * 60,
  remainingSec: 0,
  approachTriggered: false,
  completedCount: 0
}

export function startFocusJourney(
  prev: FocusJourneyState,
  minutes: FocusPresetMinutes
): FocusJourneyState {
  const durationSec = Math.max(60, Math.round(minutes * 60))
  return {
    active: true,
    durationSec,
    remainingSec: durationSec,
    approachTriggered: false,
    completedCount: prev.completedCount
  }
}

export function stopFocusJourney(prev: FocusJourneyState): FocusJourneyState {
  return {
    ...prev,
    active: false,
    remainingSec: 0,
    approachTriggered: false
  }
}

/**
 * Pure deterministic Focus Journey tick.
 * Triggers a gentle station approach ~18 seconds before focus completion so the train
 * arrives at a warm glowing platform right as the session finishes!
 */
export function stepFocusJourney(
  state: FocusJourneyState,
  dt: number
): { next: FocusJourneyState; events: FocusStepEvents } {
  if (!state.active || dt <= 0) {
    return {
      next: state,
      events: { triggerStationApproach: false, completed: false }
    }
  }

  const nextRemaining = Math.max(0, state.remainingSec - dt)
  const shouldApproach = !state.approachTriggered && nextRemaining <= 18 && nextRemaining > 0

  if (nextRemaining <= 0) {
    return {
      next: {
        active: false,
        durationSec: state.durationSec,
        remainingSec: 0,
        approachTriggered: false,
        completedCount: state.completedCount + 1
      },
      events: {
        triggerStationApproach: !state.approachTriggered,
        completed: true
      }
    }
  }

  return {
    next: {
      ...state,
      remainingSec: nextRemaining,
      approachTriggered: state.approachTriggered || shouldApproach
    },
    events: {
      triggerStationApproach: shouldApproach,
      completed: false
    }
  }
}

export function formatFocusCountdown(remainingSec: number): string {
  const total = Math.max(0, Math.ceil(remainingSec))
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

/**
 * Gentle final-60s Focus Journey speed pacing:
 * When the train is cruising or approaching within reasonable range of the upcoming station
 * during the last 60s of a Focus Journey, softly modulates cruise speed within [55..115 km/h]
 * so the train glides into the glowing station platform right as the timer reaches 0:00 (zero teleporting!).
 * Returns `null` when out of pacing window or out of reasonable range.
 */
export function computeFocusPacedCruiseKmh(params: {
  active: boolean
  remainingSec: number
  distanceToNextStationM: number
  phase: 'cruising' | 'approaching' | 'braking' | 'dwelling' | 'departing'
}): number | null {
  if (!params.active) return null
  if (params.remainingSec <= 0 || params.remainingSec > 60) return null
  if (params.phase !== 'cruising' && params.phase !== 'approaching') return null
  // Reasonable reach within 60s at [80..200 km/h] (~22.2..55.6 m/s, accounting for graceful braking curve)
  if (params.distanceToNextStationM < 650 || params.distanceToNextStationM > 3600) return null

  const effectiveTimeSec = Math.max(14, params.remainingSec - 12)
  const desiredMs = params.distanceToNextStationM / effectiveTimeSec
  const desiredKmh = desiredMs * 3.6
  return Math.max(80, Math.min(200, Math.round(desiredKmh)))
}

export function appendUniqueStationStamp(
  visitedIds: readonly string[],
  stationId: string
): string[] {
  if (!stationId || visitedIds.includes(stationId)) return [...visitedIds]
  return [...visitedIds, stationId]
}
