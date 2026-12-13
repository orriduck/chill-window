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
