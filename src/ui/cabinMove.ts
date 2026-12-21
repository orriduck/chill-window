import { detectPrefersReducedMotion } from '../core/viewpointProfiles'
import { useTrainStore, type CarriageId } from '../store/trainStore'

type SceneCanvas = HTMLCanvasElement & {
  startViewTransition?: Document['startViewTransition']
  activeViewTransition?: ViewTransition | null
}

let latestChoice = 0

export function moveToCarriage(id: CarriageId): void {
  // Even a skipped View Transition runs its update callback.
  const choice = ++latestChoice
  const state = useTrainStore.getState()
  if (state.activeCarriage === id) return
  const scene = document.getElementById('scene-canvas') as SceneCanvas | null
  if (!scene?.startViewTransition || scene.activeViewTransition || state.cameraMode !== 'window' || detectPrefersReducedMotion()) {
    state.setActiveCarriage(id)
    return
  }
  scene.startViewTransition(() => {
    if (choice === latestChoice) state.setActiveCarriage(id)
  })
}
