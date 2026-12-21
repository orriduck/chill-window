import { detectPrefersReducedMotion } from '../core/viewpointProfiles'
import { useTrainStore, type CarriageId } from '../store/trainStore'

let latestChoice = 0

export function moveToCarriage(id: CarriageId): void {
  // Even a skipped View Transition runs its update callback.
  const choice = ++latestChoice
  const state = useTrainStore.getState()
  if (state.activeCarriage === id) return
  if (!document.startViewTransition || state.cameraMode !== 'window' || detectPrefersReducedMotion()) {
    state.setActiveCarriage(id)
    return
  }
  document.startViewTransition(() => {
    if (choice === latestChoice) state.setActiveCarriage(id)
  })
}
