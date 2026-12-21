import { useTrainStore, type CarriageId } from '../store/trainStore'

// Blend the last displayed coach into the first frame of the new one. No secondary renderer,
// traversal of invisible coaches, or black screen. Older WebKit still gets the in-seat settle.
export function moveToCarriage(id: CarriageId): void {
  const state = useTrainStore.getState()
  if (state.activeCarriage === id) return
  const move = () => state.setActiveCarriage(id)
  if (!document.startViewTransition || state.cameraMode !== 'window' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    move()
    return
  }
  // Browsers suspend rAF until the callback resolves.
  document.startViewTransition(move)
}
