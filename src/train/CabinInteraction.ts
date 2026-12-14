import * as THREE from 'three/webgpu'
import type { CameraMode } from '../store/trainStore'
import { linkAbortSignal } from '../core/disposeUtils'

export type InteractiveCabinKind = 'lamp' | 'stove' | 'curtain' | 'tea'

export type CabinHitResult =
  | { type: 'prop'; kind: InteractiveCabinKind }
  | { type: 'seat'; seatIndex: number }

export interface CabinInteractionCallbacks {
  getCameraMode: () => CameraMode
  getActiveCarriageRoot?: () => THREE.Object3D
  getActiveSeatIndex?: () => number
  onInteract: (kind: InteractiveCabinKind) => void
  onSelectSeat?: (seatIndex: number) => void
  onEmptyClick?: () => void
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

  private isSubtreeVisible(obj: THREE.Object3D): boolean {
    let cur: THREE.Object3D | null = obj
    while (cur) {
      if (!cur.visible) return false
      cur = cur.parent
    }
    return true
  }

  private getInteractiveHit(clientX: number, clientY: number): CabinHitResult | null {
    const mode = this.callbacks.getCameraMode()
    if (mode !== 'window' && mode !== 'cabin') return null

    const rect = this.canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    )
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)
    const targetRoot = this.callbacks.getActiveCarriageRoot?.() ?? this.root
    const hits = this.raycaster.intersectObject(targetRoot, true)

    const currentSeatIndex = this.callbacks.getActiveSeatIndex?.()
    for (let i = 0; i < hits.length; i++) {
      const hitObj = hits[i].object
      if (!this.isSubtreeVisible(hitObj)) continue

      let cur: THREE.Object3D | null = hitObj
      let skippedOccupiedSeat = false
      while (cur) {
        const seatIdx = cur.userData?.interactiveSeatIndex
        if (typeof seatIdx === 'number') {
          if (mode === 'window' && seatIdx === currentSeatIndex) {
            skippedOccupiedSeat = true
            break
          }
          return { type: 'seat', seatIndex: seatIdx }
        }
        const kind = cur.userData?.interactiveKind as InteractiveCabinKind | undefined
        if (kind) {
          return { type: 'prop', kind }
        }
        cur = cur.parent
      }
      if (skippedOccupiedSeat) continue

      // Stop immediately at the first visible opaque non-interactive surface (never click through walls/floors!)
      if (hitObj instanceof THREE.Mesh) {
        const mat = Array.isArray(hitObj.material) ? hitObj.material[0] : hitObj.material
        if (mat && mat.visible !== false && !mat.transparent) {
          return null
        }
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

    const hit = this.getInteractiveHit(e.clientX, e.clientY)
    this.canvas.style.cursor = hit ? 'pointer' : ''
  }

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerActive) return
    this.pointerActive = false

    const dist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY)
    const dur = performance.now() - this.downTime
    if (dist > 6 || dur > 420) return

    const hit = this.getInteractiveHit(e.clientX, e.clientY)
    if (hit?.type === 'prop') {
      this.callbacks.onInteract(hit.kind)
    } else if (hit?.type === 'seat') {
      this.callbacks.onSelectSeat?.(hit.seatIndex)
    } else {
      this.callbacks.onEmptyClick?.()
    }
  }

  public dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.abortController.abort()
    this.canvas.style.cursor = ''
  }
}
