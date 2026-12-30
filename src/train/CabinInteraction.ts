import * as THREE from 'three/webgpu'
import type { CameraMode } from '../store/trainStore'
import type { CabinPropId } from './cabinThemes'
import { seatAtHit } from './seatSurfaces'
import { linkAbortSignal } from '../core/disposeUtils'

export type InteractiveCabinKind =
  | 'lamp'
  | 'stove'
  | 'curtain'
  | 'berthCurtain'
  | 'compartmentDoor'
  | 'tea'
  | 'journal'
  | 'prop'

export type CabinHitResult =
  | { type: 'prop'; kind: InteractiveCabinKind; propId?: CabinPropId; label?: string }
  | { type: 'seat'; seatIndex: number; label?: string }

export interface HoveredInteractable {
  label: string
  stateText?: string
  screenX: number
  screenY: number
  hit: CabinHitResult
}

export interface CabinInteractionCallbacks {
  getCameraMode: () => CameraMode
  getActiveCarriageRoot?: () => THREE.Object3D
  getActiveSeatIndex?: () => number
  isOverlayOpen?: () => boolean
  resolveHoverMeta?: (hit: CabinHitResult) => { label: string; stateText?: string }
  onHoverChange?: (hover: HoveredInteractable | null) => void
  onInteract: (kind: InteractiveCabinKind, propId?: CabinPropId) => void
  onSelectSeat?: (seatIndex: number) => void
  onEmptyClick?: () => void
}

const DEFAULT_KIND_LABELS: Record<InteractiveCabinKind, string> = {
  lamp: 'Cabin Lights',
  stove: 'Ambient Cove',
  curtain: 'Window Shade',
  berthCurtain: 'Berth Privacy Curtain',
  compartmentDoor: 'Compartment Sliding Door',
  tea: 'Coffee & Tea Service',
  journal: 'Travel Journal',
  prop: 'Cabin Prop'
}

/**
 * Direct 3D diegetic raycast click & hover interaction inside `window` first-person view.
 * - Strictly distinguishes crisp clicks (< 6px drag) from seated freelook drags.
 * - Zero-allocation hit buffer throttled cleanly on `pointermove` (never raycasts when pointer is idle!).
 * - A nearer occupied seat still occludes everything behind it.
 */
export class CabinInteraction {
  private readonly canvas: HTMLCanvasElement
  private readonly camera: THREE.PerspectiveCamera
  private readonly root: THREE.Object3D
  private readonly callbacks: CabinInteractionCallbacks
  private readonly abortController = new AbortController()
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointerNdc = new THREE.Vector2()
  private readonly hitBuffer: THREE.Intersection[] = []

  private downX = 0
  private downY = 0
  private downTime = 0
  private pointerId: number | null = null
  private hoverThrottle = -Infinity
  private hoverTimer?: ReturnType<typeof setTimeout>
  private currentHover: HoveredInteractable | null = null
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
    canvas.addEventListener('pointerleave', this.onPointerLeave, { signal })
    canvas.addEventListener('pointercancel', this.onPointerLeave, { signal })
    canvas.addEventListener('lostpointercapture', this.onPointerLeave, { signal })
  }

  public getHoveredInteractable(): HoveredInteractable | null {
    return this.currentHover
  }

  public clearHover(): void {
    clearTimeout(this.hoverTimer)
    if (this.currentHover !== null) {
      this.currentHover = null
      this.canvas.style.cursor = ''
      this.callbacks.onHoverChange?.(null)
    }
  }

  private isSubtreeVisible(obj: THREE.Object3D): boolean {
    let cur: THREE.Object3D | null = obj
    while (cur) {
      if (!cur.visible) return false
      cur = cur.parent
    }
    return true
  }

  public hitTestAtClient(clientX: number, clientY: number): CabinHitResult | null {
    const mode = this.callbacks.getCameraMode()
    if (mode !== 'window' || this.callbacks.isOverlayOpen?.()) return null

    const rect = this.canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    )
    if (Math.abs(this.pointerNdc.x) > 1 || Math.abs(this.pointerNdc.y) > 1) return null
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)
    const targetRoot = this.callbacks.getActiveCarriageRoot?.() ?? this.root
    this.hitBuffer.length = 0
    this.raycaster.intersectObject(targetRoot, true, this.hitBuffer)

    const currentSeatIndex = this.callbacks.getActiveSeatIndex?.()
    for (let i = 0; i < this.hitBuffer.length; i++) {
      const hit = this.hitBuffer[i]
      const hitObj = hit.object
      if (!(hitObj instanceof THREE.Mesh) || !this.isSubtreeVisible(hitObj)) continue
      const mat = Array.isArray(hitObj.material) ? hitObj.material[hit.face?.materialIndex ?? 0] : hitObj.material
      if (!mat?.visible || (mat.transparent && mat.opacity <= 0)) continue

      const seatIndex = seatAtHit(hit)
      if (seatIndex !== undefined) {
        return seatIndex === currentSeatIndex ? null : { type: 'seat', seatIndex }
      }
      let cur: THREE.Object3D | null = hitObj
      while (cur) {
        const seat = cur.userData.interactiveSeatIndex
        if (typeof seat === 'number') {
          return seat === currentSeatIndex ? null : { type: 'seat', seatIndex: seat, label: cur.userData.interactiveLabel }
        }
        const kind = cur.userData?.interactiveKind as InteractiveCabinKind | undefined
        if (kind) {
          const propId = cur.userData?.interactivePropId as CabinPropId | undefined
          const label =
            typeof cur.userData?.interactiveLabel === 'string'
              ? (cur.userData.interactiveLabel as string)
              : undefined
          return { type: 'prop', kind, propId, label }
        }
        cur = cur.parent
      }
      // Additive light shafts and translucent glazing have no solid surface.
      if (!mat.transparent || (mat.opacity >= .99 && mat.blending !== THREE.AdditiveBlending)) return null
    }
    return null
  }

  private emitHoverForHit(hit: CabinHitResult | null, clientX: number, clientY: number): void {
    if (!hit) {
      this.clearHover()
      return
    }
    const meta = this.callbacks.resolveHoverMeta?.(hit) ?? {
      label:
        hit.label ??
        (hit.type === 'seat' ? `Seat ${hit.seatIndex + 1}` : DEFAULT_KIND_LABELS[hit.kind])
    }
    const next: HoveredInteractable = {
      label: meta.label,
      stateText: meta.stateText,
      screenX: Math.round(clientX),
      screenY: Math.round(clientY),
      hit
    }
    this.currentHover = next
    this.canvas.style.cursor = 'pointer'
    this.callbacks.onHoverChange?.(next)
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 || e.isPrimary === false || this.pointerId !== null) {
      this.onPointerLeave()
      return
    }
    clearTimeout(this.hoverTimer)
    this.pointerId = e.pointerId
    this.downX = e.clientX
    this.downY = e.clientY
    this.downTime = performance.now()
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.pointerId !== null) {
      if (e.pointerId !== this.pointerId) return
      const dragDist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY)
      if (dragDist > 6) {
        // Latch a drag even when the finger moves back to its starting pixel.
        this.onPointerLeave()
      }
      return
    }
    if (e.buttons || e.pointerType === 'touch') return
    // Always resolve the last pixel, even when the pointer stops over a thin divider.
    clearTimeout(this.hoverTimer)
    const remaining = 55 - (performance.now() - this.hoverThrottle)
    if (remaining > 0) {
      this.hoverTimer = setTimeout(() => this.updateHover(e.clientX, e.clientY), remaining)
    } else this.updateHover(e.clientX, e.clientY)
  }

  private updateHover(x: number, y: number): void {
    this.hoverThrottle = performance.now()
    this.emitHoverForHit(this.hitTestAtClient(x, y), x, y)
  }

  private readonly onPointerLeave = (): void => {
    this.pointerId = null
    this.clearHover()
  }

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.pointerId === null || e.pointerId !== this.pointerId) return
    this.pointerId = null

    const dist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY)
    const dur = performance.now() - this.downTime
    if (dist > 6 || dur > 420) return

    // Pointer capture can deliver an up over a HUD control to the canvas.
    const top = this.canvas.ownerDocument?.elementFromPoint?.(e.clientX, e.clientY)
    if (top && top !== this.canvas) return
    let hit = this.hitTestAtClient(e.clientX, e.clientY)
    // Gentle ±6px click-forgiveness probe on moving-train slim fixtures (sill lamps, wall switches, shade rails)
    if (!hit) {
      const offsets: ReadonlyArray<readonly [number, number]> = [
        [0, -5],
        [0, 5],
        [-5, 0],
        [5, 0]
      ]
      for (let i = 0; i < offsets.length; i++) {
        const probe = this.hitTestAtClient(e.clientX + offsets[i][0], e.clientY + offsets[i][1])
        if (probe?.type === 'prop') {
          hit = probe
          break
        }
      }
    }
    if (hit?.type === 'prop') {
      this.callbacks.onInteract(hit.kind, hit.propId)
      // Refresh hover state text immediately after toggle (e.g., ON -> OFF)
      if (e.pointerType === 'touch') this.clearHover()
      else this.emitHoverForHit(hit, e.clientX, e.clientY)
    } else if (hit?.type === 'seat') {
      this.clearHover()
      this.callbacks.onSelectSeat?.(hit.seatIndex)
    } else {
      this.clearHover()
      this.callbacks.onEmptyClick?.()
    }
  }

  public dispose(): void {
    if (this.disposed) return
    this.disposed = true
    clearTimeout(this.hoverTimer)
    this.abortController.abort()
    this.currentHover = null
    this.canvas.style.cursor = ''
  }
}
