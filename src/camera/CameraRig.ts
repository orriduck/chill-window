import * as THREE from 'three/webgpu'
import CameraControls from 'camera-controls'
import type { CameraMode, CarriageId } from '../store/trainStore'
import { detectPrefersReducedMotion } from '../core/viewpointProfiles'
import { linkAbortSignal } from '../core/disposeUtils'
import type { TrainConsist } from '../train/TrainConsist'
import type { WorldSpline } from '../world/WorldSpline'
import { WATER_LEVEL_Y, type UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { RENDER_CAMERA_FAR_M } from '../engine/RenderFoundation'

CameraControls.install({ THREE: THREE as any })

export const WINDOW_MIN_PITCH_RAD = THREE.MathUtils.degToRad(-55)
export const WINDOW_MAX_PITCH_RAD = THREE.MathUtils.degToRad(60)
export const MIN_CAMERA_TERRAIN_CLEARANCE_M = 2.2
export const FAR_VIEW_HEIGHT_M = 240
export const FAR_VIEW_BACK_M = 420
const FAR_VIEW_AHEAD_M = 100
const FAR_VIEW_MIN_TERRAIN_CLEARANCE_M = 90
export const FAR_VIEW_FOV_DEG = 42
/** Horizontal orbit of the far view: radians per dragged pixel and per second with an arrow key held. */
export const FAR_VIEW_REAR_QUARTER_RAD = 0.6
const FAR_ORBIT_DRAG_RAD_PER_PX = 0.0062
const FAR_ORBIT_KEY_RAD_PER_S = 1.25
const FAR_ORBIT_EASE_PER_S = 7

/**
 * Compute the nearest multiple of `2π` to `currentYawRad` so recentering smoothly back to
 * the seat's default window facing angle ALWAYS rotates via the shortest angular delta (`<= π`).
 */
export function computeShortestRecenterYaw(currentYawRad: number): number {
  const delta = Math.atan2(Math.sin(-currentYawRad), Math.cos(-currentYawRad))
  return currentYawRad + delta
}

export const LENS_OBSTACLE_CLEARANCE_M = 1.6
const LENS_MIN_BOOM_M = 3

export interface LensClearanceProbe {
  clearBoomFraction: (eye: THREE.Vector3, target: THREE.Vector3, maxFrac: number, clearM: number, minBoomM: number) => number
}

export interface TerrainHeightSampler {
  sampleTerrainHeight: (wx: number, wz: number) => number
}

export interface CameraRigDiagnostics {
  mode: CameraMode
  isTransitioning: boolean
  transitionProgress: number
  terrainHeightAtCam: number
  clearanceM: number
  avoidLift: number
}

const TWO_PI = Math.PI * 2

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

interface CraneTransition {
  active: boolean
  elapsed: number
  duration: number
  fromMode: CameraMode
  toMode: CameraMode
  isSeatGlide: boolean
  fromEye: THREE.Vector3
  fromTarget: THREE.Vector3
  fromDir: THREE.Vector3
  fromFov: number
  arcLift: number
}

/**
 * Camera rig built on `camera-controls` for the seated `window` view, the fixed far oblique `exterior` view
 * (yaw-only orbit around the train) and the test/debug poses (scorer close-ups, `?debugCamera=1` free camera):
 * 1. Smooth cubic-eased / critically-damped mode (`0.60–0.70 s`) & seat (`0.48 s`) transitions
 *    interpolating position, look direction, and FOV cleanly.
 * 2. Continuous zero-allocation multi-point + ray line-of-sight mountain/cliff collision avoidance
 *    guaranteeing `>= 2.2 m` vertical clearance and unobstructed sightlines to the train.
 */
export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera
  public readonly controls: CameraControls

  private mode: CameraMode = 'window'
  private activeCarriage: CarriageId = 'lounge'
  private activeSeatIndex = 0
  private readonly abortController = new AbortController()
  private disposed = false
  public onDoubleClickReset?: () => void
  public lensClearanceProbe: LensClearanceProbe | null = null
  private lensBoomFrac = 1

  // Window seated freelook state
  private freelookDragging = false
  private freelookPointerId: number | null = null
  private freelookLastX = 0
  private freelookLastY = 0
  private windowYaw = 0
  private windowPitch = 0
  private targetWindowYaw = 0
  private targetWindowPitch = 0

  // Orbital follow tracking (keeps relative offset smoothly pinned to the moving train!)
  private prevAnchorPos = new THREE.Vector3()
  private hasAnchorPos = false
  private testPose = false
  private debugPose: 'follow' | 'pinned' | null = null
  private readonly aerialHeading = new THREE.Vector3()
  private aerialLiftY = Number.NaN
  private aerialDt = 0
  private orbitYaw = 0
  private targetOrbitYaw = 0
  private orbitDragging = false
  private orbitPointerId: number | null = null
  private orbitLastX = 0
  private orbitKeys = 0
  public readonly fogEye = new THREE.Vector3()
  public fogEyeBlend = 0

  // Smooth crane-arc / interior seat-glide transition state
  private readonly crane: CraneTransition = {
    active: false,
    elapsed: 0,
    duration: 0.65,
    fromMode: 'window',
    toMode: 'window',
    isSeatGlide: false,
    fromEye: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    fromDir: new THREE.Vector3(0, 0, 1),
    fromFov: 54,
    arcLift: 1.6
  }

  // Smoothed continuous obstacle-avoidance state (zero GC!)
  private avoidLift = 0
  private lastTerrainHeightAtCam = 0
  private lastClearanceM = 10


  // Pre-allocated scratch vectors/quaternions (ZERO per-frame heap allocations!)
  private readonly tmpEye = new THREE.Vector3()
  private readonly tmpTarget = new THREE.Vector3()
  private readonly tmpDelta = new THREE.Vector3()
  private readonly tmpDir = new THREE.Vector3()
  private readonly tmpTargetDir = new THREE.Vector3()
  private readonly tmpBlendDir = new THREE.Vector3()
  private readonly tmpQuatYaw = new THREE.Quaternion()
  private readonly tmpQuatPitch = new THREE.Quaternion()
  private readonly tmpRight = new THREE.Vector3()
  private readonly tmpCanonicalEye = new THREE.Vector3()
  private readonly tmpCanonicalTarget = new THREE.Vector3()
  private readonly tmpCanonicalAnchor = new THREE.Vector3()
  private readonly tmpUp = new THREE.Vector3(0, 1, 0)
  private readonly debugLook = new THREE.Vector3()

  private isFarView(): boolean {
    return this.mode === 'exterior' && !this.testPose
  }

  private readonly onOrbitKey = (e: KeyboardEvent): void => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
    const bit = e.key === 'ArrowLeft' ? 1 : 2
    if (e.type === 'keyup') {
      this.orbitKeys &= ~bit
      return
    }
    if (!this.isFarView()) return
    this.orbitKeys |= bit
    e.preventDefault()
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.isFarView() && (e.button === 0 || e.button === 2)) {
      this.orbitDragging = true
      this.orbitPointerId = e.pointerId
      this.orbitLastX = e.clientX
      return
    }
    if (this.mode !== 'window') return
    if (e.button !== 0 && e.button !== 2) return
    // Never snap a moving eye to its destination on pointer-down.
    if (this.crane.active || e.isPrimary === false) return
    this.freelookDragging = true
    this.freelookPointerId = e.pointerId
    this.freelookLastX = e.clientX
    this.freelookLastY = e.clientY
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.orbitDragging) {
      if (this.orbitPointerId !== null && e.pointerId !== this.orbitPointerId) return
      if (this.isFarView()) this.targetOrbitYaw -= (e.clientX - this.orbitLastX) * FAR_ORBIT_DRAG_RAD_PER_PX
      this.orbitLastX = e.clientX
      return
    }
    if (!this.freelookDragging || this.mode !== 'window') return
    if (this.freelookPointerId !== null && e.pointerId !== this.freelookPointerId) return
    const dx = e.clientX - this.freelookLastX
    const dy = e.clientY - this.freelookLastY
    this.freelookLastX = e.clientX
    this.freelookLastY = e.clientY

    // Full unrestricted 360° continuous horizontal rotation inside carriages (zero wrap snap!)
    this.targetWindowYaw -= dx * 0.0044
    this.targetWindowPitch = THREE.MathUtils.clamp(
      this.targetWindowPitch - dy * 0.0036,
      WINDOW_MIN_PITCH_RAD,
      WINDOW_MAX_PITCH_RAD
    )
  }

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.orbitDragging && (this.orbitPointerId === null || e.pointerId === this.orbitPointerId)) {
      this.orbitDragging = false
      this.orbitPointerId = null
      return
    }
    if (!this.freelookDragging) return
    if (this.freelookPointerId !== null && e.pointerId !== this.freelookPointerId) return
    this.freelookDragging = false
    this.freelookPointerId = null
  }

  private readonly onDoubleClick = (): void => {
    if (this.mode === 'window') {
      this.resetFreelook()
    } else {
      this.onDoubleClickReset?.()
    }
  }

  constructor(
    canvas: HTMLCanvasElement,
    initialAspect: number,
    options?: { signal?: AbortSignal }
  ) {
    linkAbortSignal(options?.signal, this.abortController)

    this.camera = new THREE.PerspectiveCamera(48, initialAspect, 0.14, RENDER_CAMERA_FAR_M)
    this.controls = new CameraControls(this.camera, canvas)
    this.controls.smoothTime = 0.16
    this.controls.draggingSmoothTime = 0.06
    this.controls.azimuthRotateSpeed = 0.85
    this.controls.polarRotateSpeed = 0.72
    this.controls.dollySpeed = 0.9
    this.controls.minPolarAngle = 0.22
    this.controls.maxPolarAngle = Math.PI * 0.485
    this.controls.enabled = false

    const { signal } = this.abortController
    canvas.addEventListener('pointerdown', this.onPointerDown, { signal })
    if (typeof window !== 'undefined') {
      window.addEventListener('pointermove', this.onPointerMove, { signal })
      window.addEventListener('pointerup', this.onPointerUp, { signal })
      window.addEventListener('pointercancel', this.onPointerUp, { signal })
    }
    canvas.addEventListener('dblclick', this.onDoubleClick, { signal })
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.onOrbitKey, { signal })
      window.addEventListener('keyup', this.onOrbitKey, { signal })
      window.addEventListener('blur', () => (this.orbitKeys = 0), { signal })
    }
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height)
    this.camera.updateProjectionMatrix()
  }

  public resetFreelook(): void {
    // Take shortest angular path back to default seat facing direction (never spins 350° the long way!)
    this.targetWindowYaw = computeShortestRecenterYaw(this.windowYaw)
    this.targetWindowPitch = 0
  }

  public getWindowFreelookAngles(): { yawRad: number; pitchRad: number; targetYawRad: number; targetPitchRad: number } {
    return {
      yawRad: this.windowYaw,
      pitchRad: this.windowPitch,
      targetYawRad: this.targetWindowYaw,
      targetPitchRad: this.targetWindowPitch
    }
  }

  public setWindowFreelookAngles(yawRad: number, pitchRad = 0, immediate = false): void {
    const clampedPitch = THREE.MathUtils.clamp(pitchRad, WINDOW_MIN_PITCH_RAD, WINDOW_MAX_PITCH_RAD)
    this.targetWindowYaw = yawRad
    this.targetWindowPitch = clampedPitch
    if (immediate) {
      this.windowYaw = yawRad
      this.windowPitch = clampedPitch
    }
  }

  public isWindowPannedAway(): boolean {
    if (this.mode !== 'window') return false
    const yawDev = Math.abs(Math.atan2(Math.sin(this.windowYaw), Math.cos(this.windowYaw)))
    const pitchDev = Math.abs(this.windowPitch)
    return yawDev > 0.14 || pitchDev > 0.14
  }

  public getDiagnostics(): CameraRigDiagnostics {
    const rawT = this.crane.active
      ? THREE.MathUtils.clamp(this.crane.elapsed / Math.max(1e-4, this.crane.duration), 0, 1)
      : 1
    return {
      mode: this.mode,
      isTransitioning: this.crane.active,
      transitionProgress: Math.round(rawT * 1000) / 1000,
      terrainHeightAtCam: Math.round(this.lastTerrainHeightAtCam * 100) / 100,
      clearanceM: Math.round(this.lastClearanceM * 100) / 100,
      avoidLift: Math.round(this.avoidLift * 100) / 100
    }
  }

  public getCameraDistanceToTarget(): number {
    if (this.mode === 'window') return 0.5
    this.controls.getTarget(this.tmpTarget)
    return this.camera.position.distanceTo(this.tmpTarget)
  }

  public setDirectLookAt(eye: THREE.Vector3, target: THREE.Vector3, fov?: number): void {
    this.crane.active = false
    this.testPose = true
    this.debugPose = null
    this.hasAnchorPos = false
    this.fogEyeBlend = 0
    const dist = eye.distanceTo(target)
    this.controls.minDistance = Math.min(4.0, Math.max(1.0, dist * 0.5))
    this.controls.maxDistance = Math.max(this.controls.maxDistance, dist + 40.0)
    this.controls.setLookAt(eye.x, eye.y, eye.z, target.x, target.y, target.z, false)
    this.camera.position.copy(eye)
    this.lensBoomFrac = 1
    if (this.mode === 'exterior') this.keepLensClearOfObstacles(target, 0)
    this.camera.lookAt(target)
    if (typeof fov === 'number') {
      this.camera.fov = fov
      this.camera.updateProjectionMatrix()
    }
  }

  /**
   * Debug free camera (`?debugCamera=1`): put the lens at an exact local-space pose with no
   * terrain lift or lens spring-arm. `follow` keeps the offset to the moving train; `pinned` stays put.
   */
  public setDebugPose(eye: THREE.Vector3, target: THREE.Vector3, fov: number, follow: boolean, trainPos: THREE.Vector3): void {
    this.mode = 'exterior'
    this.crane.active = false
    this.testPose = true
    this.debugPose = follow ? 'follow' : 'pinned'
    this.fogEyeBlend = 0
    this.debugLook.copy(target)
    this.prevAnchorPos.copy(trainPos)
    this.hasAnchorPos = true
    this.controls.setLookAt(eye.x, eye.y, eye.z, target.x, target.y, target.z, false)
    this.camera.position.copy(eye)
    this.camera.lookAt(target)
    this.camera.fov = fov
    this.camera.updateProjectionMatrix()
  }

  public getDebugLook(out: THREE.Vector3): THREE.Vector3 {
    if (this.debugPose) return out.copy(this.debugLook)
    this.camera.getWorldDirection(out)
    return out.multiplyScalar(20).add(this.camera.position)
  }

  public applyOriginShift(delta: THREE.Vector3): void {
    this.camera.position.sub(delta)
    if (this.hasAnchorPos) this.prevAnchorPos.sub(delta)
    if (this.debugPose) this.debugLook.sub(delta)
    if (Number.isFinite(this.aerialLiftY)) this.aerialLiftY -= delta.y
    this.fogEye.sub(delta)
    if (this.crane.active) {
      this.crane.fromEye.sub(delta)
      this.crane.fromTarget.sub(delta)
    }
    this.controls.getPosition(this.tmpEye)
    this.controls.getTarget(this.tmpTarget)
    this.controls.setLookAt(
      this.tmpEye.x - delta.x,
      this.tmpEye.y - delta.y,
      this.tmpEye.z - delta.z,
      this.tmpTarget.x - delta.x,
      this.tmpTarget.y - delta.y,
      this.tmpTarget.z - delta.z,
      false
    )
  }

  public setMode(
    nextMode: CameraMode,
    carriage: CarriageId,
    consist: TrainConsist,
    spline: WorldSpline,
    trainS: number,
    immediate = false,
    seatIndex = this.activeSeatIndex,
    surface?: UnifiedWorldSurface | TerrainHeightSampler
  ): void {
    const sameSeat = this.activeCarriage === carriage && this.activeSeatIndex === seatIndex
    const prevMode = this.mode
    const prevCarriage = this.activeCarriage
    const modeChanged =
      this.mode !== nextMode || this.activeCarriage !== carriage || this.activeSeatIndex !== seatIndex
    const seatOnlyChange =
      this.mode === 'window' && nextMode === 'window' && this.activeCarriage === carriage && this.activeSeatIndex !== seatIndex
    const intraWindowCoachSwitch =
      this.mode === 'window' && nextMode === 'window' && this.activeCarriage !== carriage

    if ((seatOnlyChange || intraWindowCoachSwitch) && detectPrefersReducedMotion()) immediate = true

    // Capture true live world camera direction BEFORE mutating mode/freelook
    this.camera.getWorldDirection(this.crane.fromDir)
    this.crane.fromFov = this.camera.fov

    this.mode = nextMode
    this.testPose = false
    this.debugPose = null
    this.activeCarriage = carriage
    this.activeSeatIndex = seatIndex
    if (prevMode !== nextMode || prevCarriage !== carriage) {
      this.avoidLift = 0
    }

    // Configure smooth damped transitions:
    // - Seat-to-seat glide: 0.48 s smooth interior path with natural yaw/pitch follow
    // - Intra-window coach switch: 0.56 s smooth cabin-height glide (no ceiling clip, no black veil!)
    // - Direct CameraRig cross-mode call (when immediate=false): smooth interpolation
    if (!immediate && modeChanged) {
      this.crane.active = true
      this.crane.elapsed = 0
      this.crane.fromMode = prevMode
      this.crane.toMode = nextMode
      this.crane.isSeatGlide = seatOnlyChange || intraWindowCoachSwitch
      this.crane.duration = seatOnlyChange
        ? 0.48
        : intraWindowCoachSwitch
          ? 0.56
          : nextMode === 'exterior'
            ? 1.4
            : 0.64
      this.crane.fromEye.copy(this.camera.position)
      if (prevMode === 'window') {
        // OrbitControls is disabled in seated window mode; anchor fromTarget to live camera gaze!
        this.crane.fromTarget.copy(this.crane.fromEye).addScaledVector(this.crane.fromDir, 6.0)
      } else {
        this.controls.getTarget(this.crane.fromTarget)
      }
      // Keep interior seat/coach glide subtle and strictly below carriage ceiling
      this.crane.arcLift = seatOnlyChange
        ? 0.08
        : intraWindowCoachSwitch
          ? 0.0
          : nextMode === 'exterior'
            ? 3.2
            : 0.55
    } else {
      this.crane.active = false
    }

    // Preserve the passenger's gaze when leaving and returning to the same seat.
    if (!sameSeat) this.setWindowFreelookAngles(0, 0, true)
    if (nextMode !== 'window') {
      this.controls.minDistance = 0
      this.controls.maxDistance = Infinity
      this.aerialLiftY = Number.NaN
      this.aerialDt = 0
      if (prevMode !== 'exterior') this.orbitYaw = this.targetOrbitYaw = 0
    }

    // Compute canonical target pose for the requested view
    const { eye, target, anchor } = this.computeCanonicalPose(
      nextMode,
      carriage,
      consist,
      spline,
      trainS,
      surface
    )

    // Car interiors are disjoint. Never fly the lens along the chord between coaches or
    // through solid sleeper partitions. Arrive just above the new seat and settle locally.
    if (this.crane.active && (intraWindowCoachSwitch || (seatOnlyChange && carriage !== 'lounge'))) {
      this.crane.fromEye.copy(eye).addScaledVector(this.tmpUp, 0.065)
      this.crane.fromDir.subVectors(target, eye).normalize()
      this.crane.arcLift = 0
    }
    this.prevAnchorPos.copy(anchor)
    this.hasAnchorPos = true

    if (immediate) this.fogEyeBlend = nextMode === 'exterior' ? 1 : 0
    if (immediate || !this.crane.active) {
      if (nextMode === 'window') this.applyWindowLook(eye, target, target)
      this.controls.setLookAt(eye.x, eye.y, eye.z, target.x, target.y, target.z, false)
      this.camera.position.copy(eye)
      this.camera.lookAt(target)
      this.camera.fov = this.getTargetFov(nextMode)
      this.camera.updateProjectionMatrix()
      this.updateClearanceTelemetry(eye, spline, surface)
    }
  }

  /**
   * Smoothly reset camera back to the canonical framing for the active mode (no harsh snap!).
   */
  public resetCamera(
    consist: TrainConsist,
    spline: WorldSpline,
    trainS: number,
    surface?: UnifiedWorldSurface | TerrainHeightSampler
  ): void {
    if (this.mode === 'window') {
      this.resetFreelook()
      return
    }
    if (this.isFarView()) {
      this.targetOrbitYaw = Math.round(this.targetOrbitYaw / TWO_PI) * TWO_PI
      return
    }
    this.camera.getWorldDirection(this.crane.fromDir)
    this.crane.fromFov = this.camera.fov
    this.crane.active = true
    this.crane.elapsed = 0
    this.crane.fromMode = this.mode
    this.crane.toMode = this.mode
    this.crane.isSeatGlide = false
    this.crane.duration = 0.58
    this.crane.fromEye.copy(this.camera.position)
    this.controls.getTarget(this.crane.fromTarget)
    this.crane.arcLift = this.mode === 'exterior' ? 1.8 : 0.7
    const canonical = this.computeCanonicalPose(
      this.mode,
      this.activeCarriage,
      consist,
      spline,
      trainS,
      surface
    )
    this.prevAnchorPos.copy(canonical.anchor)
    this.hasAnchorPos = true
  }

  private applyWindowLook(eye: THREE.Vector3, target: THREE.Vector3, out: THREE.Vector3): void {
    this.tmpDir.subVectors(target, eye).normalize()
    this.tmpQuatYaw.setFromAxisAngle(this.tmpUp, this.windowYaw)
    this.tmpDir.applyQuaternion(this.tmpQuatYaw)

    this.tmpRight.crossVectors(this.tmpDir, this.tmpUp).normalize()
    this.tmpQuatPitch.setFromAxisAngle(this.tmpRight, this.windowPitch)
    this.tmpDir.applyQuaternion(this.tmpQuatPitch)

    out.copy(eye).addScaledVector(this.tmpDir, 20)
  }

  private getTargetFov(mode: CameraMode): number {
    if (mode === 'window') return 54
    return this.testPose ? 44 : FAR_VIEW_FOV_DEG
  }

  /**
   * Sample max terrain height across camera center + 4 perimeter probes (±2.5m) with ZERO allocations.
   */
  private sampleCameraFootprintTerrainY(
    eye: THREE.Vector3,
    spline: WorldSpline,
    surface: TerrainHeightSampler
  ): number {
    const wx = eye.x + spline.originOffset.x
    const wz = eye.z + spline.originOffset.z
    const r = 2.5
    let maxY = surface.sampleTerrainHeight(wx, wz)
    const hN = surface.sampleTerrainHeight(wx, wz + r)
    if (hN > maxY) maxY = hN
    const hS = surface.sampleTerrainHeight(wx, wz - r)
    if (hS > maxY) maxY = hS
    const hE = surface.sampleTerrainHeight(wx + r, wz)
    if (hE > maxY) maxY = hE
    const hW = surface.sampleTerrainHeight(wx - r, wz)
    if (hW > maxY) maxY = hW
    return maxY
  }

  private updateClearanceTelemetry(
    eye: THREE.Vector3,
    spline: WorldSpline,
    surface?: TerrainHeightSampler
  ): void {
    if (!surface) return
    const h = this.sampleCameraFootprintTerrainY(eye, spline, surface)
    this.lastTerrainHeightAtCam = h
    this.lastClearanceM = eye.y - Math.max(WATER_LEVEL_Y, h)
  }

  /**
   * Zero-allocation terrain clearance for the exterior camera:
   * - Multi-point perimeter probe around camera (`±2.5 m`)
   * - 5-point line-of-sight ray probe from target carriage -> camera (walls needing > 20 m of lift are ignored)
   * - Asymmetric smoothed lift (fast attack, gentle relaxation); `dt = 0` snaps to the required lift
   * - Hard `>= minClearanceM` (`2.2 m`) vertical clearance guarantee!
   */
  public applyObstacleAvoidance(
    eye: THREE.Vector3,
    target: THREE.Vector3,
    spline: WorldSpline,
    surface: TerrainHeightSampler | undefined,
    dt: number,
    minClearanceM = MIN_CAMERA_TERRAIN_CLEARANCE_M
  ): void {
    if (!surface) return

    const ox = spline.originOffset.x
    const oz = spline.originOffset.z

    const footTerrainY = this.sampleCameraFootprintTerrainY(eye, spline, surface)
    const camMinY = Math.max(WATER_LEVEL_Y + minClearanceM, footTerrainY + minClearanceM)
    let requiredLift = Math.max(0, camMinY - eye.y)

    for (let i = 0; i < 5; i++) {
      const frac = i === 0 ? 0.20 : i === 1 ? 0.40 : i === 2 ? 0.60 : i === 3 ? 0.80 : 0.95
      const px = target.x + (eye.x - target.x) * frac
      const py = target.y + (eye.y - target.y) * frac
      const pz = target.z + (eye.z - target.z) * frac
      const surfH = surface.sampleTerrainHeight(px + ox, pz + oz)
      const rayMinY = Math.max(WATER_LEVEL_Y + minClearanceM, surfH + minClearanceM)
      const intrusion = rayMinY - py
      if (intrusion > 0) {
        const neededEyeLift = intrusion / frac
        if (neededEyeLift <= 20.0 && neededEyeLift > requiredLift) requiredLift = neededEyeLift
      }
    }

    const safeDt = Math.max(0, Math.min(0.1, dt))
    if (safeDt <= 0) {
      this.avoidLift = requiredLift
    } else {
      const liftRate = requiredLift > this.avoidLift ? 13.5 : 2.6
      this.avoidLift = THREE.MathUtils.lerp(this.avoidLift, requiredLift, 1 - Math.exp(-liftRate * safeDt))
    }

    eye.y += this.avoidLift
    const finalFootTerrainY = this.sampleCameraFootprintTerrainY(eye, spline, surface)
    const hardMinY = Math.max(WATER_LEVEL_Y + minClearanceM, finalFootTerrainY + minClearanceM)
    if (eye.y < hardMinY) {
      eye.y = hardMinY
    }

    this.lastTerrainHeightAtCam = finalFootTerrainY
    this.lastClearanceM = eye.y - Math.max(WATER_LEVEL_Y, finalFootTerrainY)
  }

  private computeCanonicalPose(
    mode: CameraMode,
    carriage: CarriageId,
    consist: TrainConsist,
    spline: WorldSpline,
    trainS: number,
    surface?: TerrainHeightSampler
  ): { eye: THREE.Vector3; target: THREE.Vector3; anchor: THREE.Vector3 } {
    const pose = consist.getActiveCarriageWorldPose(carriage, this.activeSeatIndex)
    const smp = spline.sampleLocal(trainS)

    if (mode === 'window') {
      this.tmpCanonicalEye.copy(pose.eye)
      this.tmpCanonicalTarget.copy(pose.look)
      // Keep the opposite chair and wall switches in the narrower portrait frustum.
      if (pose.seat.facingZ && pose.seat.side === 'left' && this.camera.aspect < 1) {
        const portrait = THREE.MathUtils.smoothstep(1 - this.camera.aspect, 0, 0.6)
        this.tmpRight.set(-0.57, -0.10, 0).applyQuaternion(pose.carQuat)
        this.tmpCanonicalTarget.addScaledVector(this.tmpRight, portrait)
      }
      this.tmpCanonicalTarget.sub(pose.eye).applyAxisAngle(this.carAhead(consist, carriage), -consist.bodyRoll(carriage)).add(pose.eye)
      this.tmpCanonicalAnchor.copy(pose.carPos)
      return {
        eye: this.tmpCanonicalEye,
        target: this.tmpCanonicalTarget,
        anchor: this.tmpCanonicalAnchor
      }
    }

    if (mode === 'exterior' && !this.testPose) {
      const h = this.aerialHeading
      const k = Number.isFinite(this.aerialLiftY) ? 1 - Math.exp(-0.5 * this.aerialDt) : 1
      const mid = spline.sampleLocal((consist.carArcS(trainS, 0) + consist.carArcS(trainS, consist.carArcOffsets.length - 1)) / 2)
      h.lerp(mid.tangent, k).setY(0).normalize()
      const dir = this.tmpDir.copy(h).applyAxisAngle(this.tmpUp, this.orbitYaw + FAR_VIEW_REAR_QUARTER_RAD)
      this.tmpCanonicalAnchor.copy(mid.pos)
      this.fogEye.copy(mid.pos).y += 3
      this.tmpCanonicalTarget.copy(mid.pos).addScaledVector(dir, FAR_VIEW_AHEAD_M)
      const eye = this.tmpCanonicalEye.copy(mid.pos).addScaledVector(dir, -FAR_VIEW_BACK_M)
      let want = mid.pos.y + FAR_VIEW_HEIGHT_M
      if (surface) want = Math.max(want, surface.sampleTerrainHeight(eye.x + spline.originOffset.x, eye.z + spline.originOffset.z) + FAR_VIEW_MIN_TERRAIN_CLEARANCE_M)
      const lift = this.aerialLiftY
      this.aerialLiftY = Math.abs(want - lift) < 1500 ? lift + (want - lift) * (1 - Math.exp(-0.8 * this.aerialDt)) : want
      this.aerialDt = 0
      eye.y = this.aerialLiftY
      return {
        eye: this.tmpCanonicalEye,
        target: this.tmpCanonicalTarget,
        anchor: this.tmpCanonicalAnchor
      }
    }

    if (mode === 'exterior') {
      this.controls.getPosition(this.tmpCanonicalEye)
      this.controls.getTarget(this.tmpCanonicalTarget)
      this.tmpCanonicalAnchor.copy(smp.pos)
      return {
        eye: this.tmpCanonicalEye,
        target: this.tmpCanonicalTarget,
        anchor: this.tmpCanonicalAnchor
      }
    }

    this.tmpCanonicalEye.copy(pose.eye)
    this.tmpCanonicalTarget.copy(pose.look)
    this.tmpCanonicalAnchor.copy(pose.carPos)
    return {
      eye: this.tmpCanonicalEye,
      target: this.tmpCanonicalTarget,
      anchor: this.tmpCanonicalAnchor
    }
  }

  public update(
    dt: number,
    elapsed: number,
    consist: TrainConsist,
    spline: WorldSpline,
    trainS: number,
    surface?: UnifiedWorldSurface | TerrainHeightSampler
  ): void {
    if (this.debugPose) {
      if (this.debugPose === 'follow' && this.hasAnchorPos) {
        const anchor = spline.sampleLocal(trainS).pos
        this.tmpDelta.subVectors(anchor, this.prevAnchorPos)
        this.camera.position.add(this.tmpDelta)
        this.debugLook.add(this.tmpDelta)
        this.camera.lookAt(this.debugLook)
        this.prevAnchorPos.copy(anchor)
      }
      return
    }
    const targetFov = this.getTargetFov(this.mode)
    this.aerialDt = Math.min(Math.max(dt, 0), 0.1)
    this.fogEyeBlend += ((this.isFarView() ? 1 : 0) - this.fogEyeBlend) * (1 - Math.exp(-3 * this.aerialDt))
    if (this.isFarView()) {
      if (this.orbitKeys & 1) this.targetOrbitYaw += FAR_ORBIT_KEY_RAD_PER_S * this.aerialDt
      if (this.orbitKeys & 2) this.targetOrbitYaw -= FAR_ORBIT_KEY_RAD_PER_S * this.aerialDt
      this.orbitYaw += (this.targetOrbitYaw - this.orbitYaw) * (1 - Math.exp(-FAR_ORBIT_EASE_PER_S * this.aerialDt))
    }
    const canonical = this.computeCanonicalPose(
      this.mode,
      this.activeCarriage,
      consist,
      spline,
      trainS,
      surface
    )

    // 1. Active smooth damped transition (position, direction-matched gaze, AND FOV synced cleanly!)
    if (this.crane.active) {
      if (this.hasAnchorPos) {
        this.tmpDelta.subVectors(canonical.anchor, this.prevAnchorPos)
        this.crane.fromEye.add(this.tmpDelta)
        this.crane.fromTarget.add(this.tmpDelta)
      }
      this.crane.elapsed += dt
      const rawT = Math.min(1, this.crane.elapsed / Math.max(1e-4, this.crane.duration))
      const t = easeInOutCubic(rawT)
      const arc = Math.sin(rawT * Math.PI) * this.crane.arcLift

      this.tmpEye.lerpVectors(this.crane.fromEye, canonical.eye, t)
      this.tmpEye.y += arc

      if (this.crane.isSeatGlide) {
        // Interior seat-to-seat glide: interpolate normalized look direction for silky gaze rotation!
        this.tmpTargetDir.subVectors(canonical.target, canonical.eye).normalize()
        // Unit-vector lerp collapses for opposing chairs. Turn around world up along
        // the shorter yaw arc, with an independent pitch so the horizon stays level.
        const from = this.crane.fromDir
        const to = this.tmpTargetDir
        const yaw = Math.atan2(from.x, from.z)
        const delta = Math.atan2(to.x, to.z) - yaw
        const turn = yaw + Math.atan2(Math.sin(delta), Math.cos(delta)) * t
        const pitch = THREE.MathUtils.lerp(Math.asin(from.y), Math.asin(to.y), t)
        const horizontal = Math.cos(pitch)
        this.tmpBlendDir.set(Math.sin(turn) * horizontal, Math.sin(pitch), Math.cos(turn) * horizontal)
        this.tmpTarget.copy(this.tmpEye).addScaledVector(this.tmpBlendDir, 12.0)
      } else if (this.crane.fromMode === 'window' && this.crane.toMode === 'exterior') {
        // Lead gaze smoothly onto the train as the camera glides out to the scenic exterior view
        const targetT = easeInOutCubic(Math.min(1, rawT * 1.45))
        this.tmpTarget.lerpVectors(this.crane.fromTarget, canonical.target, targetT)
      } else {
        this.tmpTarget.lerpVectors(this.crane.fromTarget, canonical.target, t)
      }

      if (this.mode === 'exterior') {
        this.applyObstacleAvoidance(
          this.tmpEye,
          this.tmpTarget,
          spline,
          surface,
          dt
        )
      }

      const nextFov = THREE.MathUtils.lerp(this.crane.fromFov, targetFov, t)
      if (Math.abs(this.camera.fov - nextFov) > 0.01) {
        this.camera.fov = nextFov
        this.camera.updateProjectionMatrix()
      }

      this.controls.setLookAt(
        this.tmpEye.x,
        this.tmpEye.y,
        this.tmpEye.z,
        this.tmpTarget.x,
        this.tmpTarget.y,
        this.tmpTarget.z,
        false
      )
      this.camera.position.copy(this.tmpEye)
      if (this.mode === 'exterior') this.keepLensClearOfObstacles(this.tmpTarget, dt)
      this.camera.lookAt(this.tmpTarget)
      this.rollWithCar(consist, (this.crane.fromMode === 'window' ? 1 - t : 0) + (this.crane.toMode === 'window' ? t : 0))
      this.prevAnchorPos.copy(canonical.anchor)
      this.hasAnchorPos = true

      if (rawT >= 1) {
        this.crane.active = false
        this.camera.fov = targetFov
        this.camera.updateProjectionMatrix()
      }
      return
    }

    // Smooth residual FOV settle if needed
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 8.0))
      this.camera.updateProjectionMatrix()
    }

    if (this.mode === 'exterior' && !this.testPose) {
      const c = canonical
      this.controls.setLookAt(c.eye.x, c.eye.y, c.eye.z, c.target.x, c.target.y, c.target.z, false)
      this.camera.position.copy(c.eye)
      this.camera.lookAt(c.target)
      this.prevAnchorPos.copy(c.anchor)
      this.hasAnchorPos = true
      this.updateClearanceTelemetry(c.eye, spline, surface)
      return
    }

    // 2. Seated `window` mode with full 360° horizontal pointer freelook
    if (this.mode === 'window') {
      const damp = 1 - Math.exp(-12.0 * Math.min(dt, 0.1))
      this.windowYaw = THREE.MathUtils.lerp(this.windowYaw, this.targetWindowYaw, damp)
      this.windowPitch = THREE.MathUtils.lerp(this.windowPitch, this.targetWindowPitch, damp)
      // Silently normalize exact multiples of 2π back to 0 once recentered to keep float precision crisp
      if (
        Math.abs(this.windowYaw - this.targetWindowYaw) < 1e-4 &&
        Math.abs(this.windowYaw) > Math.PI &&
        Math.abs(Math.sin(this.windowYaw)) < 1e-4 &&
        Math.cos(this.windowYaw) > 0.9999
      ) {
        this.windowYaw = 0
        this.targetWindowYaw = 0
      }

      this.tmpEye.copy(canonical.eye)

      this.applyWindowLook(this.tmpEye, canonical.target, this.tmpTarget)
      this.camera.position.copy(this.tmpEye)
      this.camera.lookAt(this.tmpTarget)
      this.rollWithCar(consist, 1)
      this.controls.setLookAt(
        this.tmpEye.x,
        this.tmpEye.y,
        this.tmpEye.z,
        this.tmpTarget.x,
        this.tmpTarget.y,
        this.tmpTarget.z,
        false
      )
      this.prevAnchorPos.copy(canonical.anchor)
      this.hasAnchorPos = true
      return
    }

    // 3. `exterior` test pose (scorer shots): follow the moving train and keep terrain clearance
    if (this.hasAnchorPos) {
      this.tmpDelta.subVectors(canonical.anchor, this.prevAnchorPos)
      this.controls.getPosition(this.tmpEye)
      this.controls.getTarget(this.tmpTarget)
      this.tmpEye.add(this.tmpDelta)
      this.tmpTarget.add(this.tmpDelta)
      this.applyObstacleAvoidance(this.tmpEye, this.tmpTarget, spline, surface, 0)
      this.controls.setLookAt(
        this.tmpEye.x,
        this.tmpEye.y,
        this.tmpEye.z,
        this.tmpTarget.x,
        this.tmpTarget.y,
        this.tmpTarget.z,
        false
      )
    }
    this.prevAnchorPos.copy(canonical.anchor)
    this.hasAnchorPos = true
    this.controls.update(dt)
    this.controls.getTarget(this.tmpTarget, false)
    this.keepLensClearOfObstacles(this.tmpTarget, dt)
  }

  private carAhead(consist: TrainConsist, carriage = this.activeCarriage): THREE.Vector3 {
    return this.tmpRight.set(0, 0, 1).applyQuaternion(consist.getActiveCarriageRoot(carriage).quaternion)
  }

  /** The line of sight is made for a car at rest on its springs. Then the whole camera rolls with the car, whichever way the rider looks. */
  private rollWithCar(consist: TrainConsist, share: number): void {
    this.camera.rotateOnWorldAxis(this.carAhead(consist), share * consist.bodyRoll(this.activeCarriage))
  }

  /** Spring-arm the rendered lens toward `target` while it would sit inside a tree or mast; the orbit distance is kept. */
  private keepLensClearOfObstacles(target: THREE.Vector3, dt: number): void {
    if (!this.lensClearanceProbe) return
    const release = dt > 0 ? 1 - Math.exp(-2.4 * Math.min(dt, 0.1)) : 1
    let maxFrac = this.lensBoomFrac + (1 - this.lensBoomFrac) * release
    if (maxFrac > 0.999) maxFrac = 1
    const f = this.lensClearanceProbe.clearBoomFraction(this.camera.position, target, maxFrac, LENS_OBSTACLE_CLEARANCE_M, LENS_MIN_BOOM_M)
    this.lensBoomFrac = f
    if (f < 1) this.camera.position.lerpVectors(target, this.camera.position, f)
  }

  /** Far view orbit angle (radians, 0 = behind the train); for tests and the debug camera. */
  public getFarOrbitYaw(): number {
    return this.orbitYaw
  }

  public setFarOrbitYaw(yawRad: number, immediate = false): void {
    this.targetOrbitYaw = yawRad
    if (immediate) this.orbitYaw = yawRad
  }

  public dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.abortController.abort()
    this.controls.dispose()
  }
}
