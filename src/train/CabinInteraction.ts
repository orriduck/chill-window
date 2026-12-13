import * as THREE from 'three/webgpu'
import type { CameraMode } from '../store/trainStore'
import { linkAbortSignal } from '../core/disposeUtils'

export type InteractiveCabinKind = 'lamp' | 'stove' | 'curtain' | 'tea'

export interface CabinInteractionCallbacks {
  getCameraMode: () => CameraMode
  onInteract: (kind: InteractiveCabinKind) => void
}

/**
 * Direct 3D raycast click & hover interaction inside `window` and `cabin` views.
 * Strictly distinguishes crisp clicks (< 6px drag) from `camera-controls` & freelook drags.
 */
export class CabinInteraction {
  private readonly canvas: HTMLCanvasElement
  private readonly camera: THREE.PerspectiveCamera
  private readonly root: THREE.Object3D
  private readonly callbacks: CabinInteractionCallbacks
  private readonly abortController = new AbortController()
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointerNdc = new THREE.Vector2()

  private downX = 0
  private downY = 0
  private downTime = 0
  private pointerActive = false
  private hoverThrottle = 0
  private disposed = false

  constructor(
    canvas: HTMLCanvasElement,
    camera: THREE.PerspectiveCamera,
    trainRoot: THREE.Object3D,
    callbacks: CabinInteractionCallbacks,
    options?: { signal?: AbortSignal }
  ) {
    this.canvas = canvas
    this.camera = camera
    this.root = trainRoot
    this.callbacks = callbacks
    linkAbortSignal(options?.signal, this.abortController)

    const { signal } = this.abortController
    canvas.addEventListener('pointerdown', this.onPointerDown, { signal })
    canvas.addEventListener('pointermove', this.onPointerMove, { signal })
    canvas.addEventListener('pointerup', this.onPointerUp, { signal })
  }

  private getInteractiveKind(clientX: number, clientY: number): InteractiveCabinKind | null {
    const mode = this.callbacks.getCameraMode()
    if (mode !== 'window' && mode !== 'cabin') return null

    const rect = this.canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    )
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)
    const hits = this.raycaster.intersectObject(this.root, true)

    for (let i = 0; i < hits.length; i++) {
      let cur: THREE.Object3D | null = hits[i].object
      while (cur) {
        if (!cur.visible) break
        const kind = cur.userData?.interactiveKind as InteractiveCabinKind | undefined
        if (kind) return kind
        cur = cur.parent
      }
    }
    return null
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return
    this.pointerActive = true
    this.downX = e.clientX
    this.downY = e.clientY
    this.downTime = performance.now()
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.pointerActive) return
    const now = performance.now()
    if (now - this.hoverThrottle < 75) return
    this.hoverThrottle = now

    const kind = this.getInteractiveKind(e.clientX, e.clientY)
    this.canvas.style.cursor = kind ? 'pointer' : ''
  }

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerActive) return
    this.pointerActive = false

    const dist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY)
    const dur = performance.now() - this.downTime
    if (dist > 6 || dur > 420) return

    const kind = this.getInteractiveKind(e.clientX, e.clientY)
    if (kind) {
      this.callbacks.onInteract(kind)
    }
  }

  public dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.abortController.abort()
    this.canvas.style.cursor = ''
  }
}
