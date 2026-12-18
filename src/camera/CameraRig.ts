import * as THREE from 'three/webgpu'
import CameraControls from 'camera-controls'
import type { CameraMode, CarriageId } from '../store/trainStore'
import { linkAbortSignal } from '../core/disposeUtils'
import type { TrainConsist } from '../train/TrainConsist'
import type { StationManager } from '../stations/StationBuilder'
import type { WorldSpline } from '../world/WorldSpline'
import { WATER_LEVEL_Y, type UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { RENDER_CAMERA_FAR_M } from '../engine/RenderFoundation'

CameraControls.install({ THREE: THREE as any })

export const WINDOW_MIN_PITCH_RAD = THREE.MathUtils.degToRad(-55)
export const WINDOW_MAX_PITCH_RAD = THREE.MathUtils.degToRad(60)
export const MIN_CAMERA_TERRAIN_CLEARANCE_M = 2.2
export const TUNNEL_LOOKAHEAD_M = 180
export const FAR_VIEW_HEIGHT_M = 1200
export const FAR_VIEW_BACK_M = 1500
const FAR_VIEW_AHEAD_M = 900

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
  avoidPullIn: number
  tunnelAvoidBlend: number
}

const TWO_PI = Math.PI * 2

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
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
 * Multi-view camera rig built on `camera-controls` across 3 immersive views (`window`, `exterior`, `platform`):
 * 1. Smooth cubic-eased / critically-damped mode (`0.60–0.70 s`) & seat (`0.48 s`) transitions
 *    interpolating position, look direction, and FOV cleanly.
 * 2. Continuous zero-allocation multi-point + ray line-of-sight mountain/cliff collision avoidance
 *    guaranteeing `>= 2.2 m` vertical clearance and unobstructed sightlines to the train.
 * 3. Automatic 180 m tunnel portal lookahead clearance glide & platform corridor envelope clamping.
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
  private microPhaseY = 0
  private microPhaseX = 0
  private targetWindowYaw = 0
  private targetWindowPitch = 0

  // Orbital follow tracking (keeps relative offset smoothly pinned to the moving train!)
  private prevAnchorPos = new THREE.Vector3()
  private hasAnchorPos = false
  private readonly aerialHeading = new THREE.Vector3()
  private aerialLiftY = Number.NaN
  private aerialDt = 0
  private testPose = false
  public readonly fogEye = new THREE.Vector3()
  public fogEyeBlend = 0
  private isUserOrbiting = false
  private userHasOrbitedPlatform = false
  private lastPlatformStationIndex = -1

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

  // Smoothed continuous obstacle-avoidance & tunnel-clearance states (zero GC!)
  private avoidLift = 0
  private avoidPullIn = 0
  private avoidValleyYaw = 0
  private tunnelAvoidBlend = 0
  private lastTerrainHeightAtCam = 0
  private lastClearanceM = 10

  // Saved scenic exterior offset before tunnel glide so camera smoothly relaxes back out on exit
  private savedPreTunnelOffset = new THREE.Vector3()
  private hasPreTunnelOffset = false

  // Trackside pass-by anchor when in `platform` mode far from a station
  private tracksideAnchorEye = new THREE.Vector3()
  private tracksideAnchorS = Number.NaN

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
  private readonly tmpOffset = new THREE.Vector3()
  private readonly tmpCanonicalEye = new THREE.Vector3()
  private readonly tmpCanonicalTarget = new THREE.Vector3()
  private readonly tmpCanonicalAnchor = new THREE.Vector3()
  private readonly tmpTunnelEye = new THREE.Vector3()
  private readonly tmpTunnelTarget = new THREE.Vector3()
  private readonly tmpUp = new THREE.Vector3(0, 1, 0)

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.mode !== 'window') return
    if (e.button !== 0 && e.button !== 2) return
    // User drag immediately yields cleanly without fighting an active seat/mode glide
    if (this.crane.active) {
      this.crane.active = false
    }
    this.freelookDragging = true
    this.freelookPointerId = e.pointerId
    this.freelookLastX = e.clientX
    this.freelookLastY = e.clientY
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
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
    this.controls.enabled = false // disabled in default seated `window` view

    this.controls.addEventListener('controlstart', () => {
      this.isUserOrbiting = true
      if (this.mode === 'platform') {
        this.userHasOrbitedPlatform = true
      }
      this.crane.active = false
    })
    this.controls.addEventListener('controlend', () => {
      this.isUserOrbiting = false
    })

    const { signal } = this.abortController
    canvas.addEventListener('pointerdown', this.onPointerDown, { signal })
    if (typeof window !== 'undefined') {
      window.addEventListener('pointermove', this.onPointerMove, { signal })
      window.addEventListener('pointerup', this.onPointerUp, { signal })
      window.addEventListener('pointercancel', this.onPointerUp, { signal })
    }
    canvas.addEventListener('dblclick', this.onDoubleClick, { signal })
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
      avoidLift: Math.round(this.avoidLift * 100) / 100,
      avoidPullIn: Math.round(this.avoidPullIn * 1000) / 1000,
      tunnelAvoidBlend: Math.round(this.tunnelAvoidBlend * 1000) / 1000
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

  public applyOriginShift(delta: THREE.Vector3): void {
    this.camera.position.sub(delta)
    if (this.hasAnchorPos) this.prevAnchorPos.sub(delta)
    if (this.crane.active) {
      this.crane.fromEye.sub(delta)
      this.crane.fromTarget.sub(delta)
    }
    this.tracksideAnchorEye.sub(delta)
    if (Number.isFinite(this.aerialLiftY)) this.aerialLiftY -= delta.y
    this.fogEye.sub(delta)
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
    stations: StationManager,
    trainS: number,
    immediate = false,
    seatIndex = this.activeSeatIndex,
    surface?: UnifiedWorldSurface | TerrainHeightSampler
  ): void {
    const prevMode = this.mode
    const prevCarriage = this.activeCarriage
    const modeChanged =
      this.mode !== nextMode || this.activeCarriage !== carriage || this.activeSeatIndex !== seatIndex
    const seatOnlyChange =
      this.mode === 'window' && nextMode === 'window' && this.activeCarriage === carriage && this.activeSeatIndex !== seatIndex

    // Capture true live world camera direction BEFORE mutating mode/freelook
    this.camera.getWorldDirection(this.crane.fromDir)
    this.crane.fromFov = this.camera.fov

    this.mode = nextMode
    this.testPose = false
    this.activeCarriage = carriage
    this.activeSeatIndex = seatIndex
    this.tracksideAnchorS = Number.NaN
    this.userHasOrbitedPlatform = false
    this.lastPlatformStationIndex = -1
    if (prevMode !== nextMode || prevCarriage !== carriage) {
      this.avoidLift = 0
      this.avoidPullIn = 0
      this.avoidValleyYaw = 0
      this.hasPreTunnelOffset = false
    }

    // Configure smooth damped transitions:
    // - Seat-to-seat glide: 0.48 s (`0.42–0.58 s`) smooth interior path with natural yaw/pitch follow
    // - Mode switch: 0.62–0.70 s (`0.55–0.75 s`) cubic-eased interpolation of position, gaze & FOV
    if (!immediate && modeChanged) {
      this.crane.active = true
      this.crane.elapsed = 0
      this.crane.fromMode = prevMode
      this.crane.toMode = nextMode
      this.crane.isSeatGlide = seatOnlyChange
      this.crane.duration = seatOnlyChange
        ? 0.48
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
      // Keep interior seat glide subtle and strictly below ceiling
      this.crane.arcLift = seatOnlyChange
        ? 0.08
        : nextMode === 'exterior'
          ? 3.2
          : 0.55
    } else {
      this.crane.active = false
    }

    // Configure orbital controls per mode
    if (nextMode === 'window') {
      this.controls.enabled = false
      this.targetWindowYaw = 0
      this.targetWindowPitch = 0
      this.windowYaw = 0
      this.windowPitch = 0
    } else if (nextMode === 'exterior') {
      this.controls.enabled = false
      this.controls.minDistance = 0
      this.controls.maxDistance = Infinity
      this.aerialLiftY = Number.NaN
      this.aerialDt = 0
    } else {
      // platform view
      this.controls.enabled = true
      this.controls.minDistance = 2.0
      this.controls.maxDistance = 35.0
      this.controls.maxPolarAngle = Math.PI * 0.49
    }

    // Compute canonical target pose for the requested view
    const { eye, target, anchor } = this.computeCanonicalPose(
      nextMode,
      carriage,
      consist,
      spline,
      stations,
      trainS,
      surface
    )

    this.prevAnchorPos.copy(anchor)
    this.hasAnchorPos = true

    if (immediate) this.fogEyeBlend = nextMode === 'exterior' ? 1 : 0
    if (immediate || !this.crane.active) {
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
    stations: StationManager,
    trainS: number,
    surface?: UnifiedWorldSurface | TerrainHeightSampler
  ): void {
    this.userHasOrbitedPlatform = false
    this.tracksideAnchorS = Number.NaN
    if (this.mode === 'window') {
      this.resetFreelook()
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
      stations,
      trainS,
      surface
    )
    this.prevAnchorPos.copy(canonical.anchor)
    this.hasAnchorPos = true
  }

  private getTargetFov(mode: CameraMode): number {
    if (mode === 'window') return 54
    if (mode === 'platform') return 46
    return this.testPose ? 44 : 40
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
   * Continuous zero-allocation obstacle-aware terrain & cliff collision avoidance:
   * - Multi-point perimeter probe around camera (`±2.5 m`)
   * - 5-point line-of-sight ray probe from target carriage -> camera
   * - Critically-damped / asymmetric-rate smoothed avoidance (fast attack, gentle hysteresis relaxation)
   * - Subtle valley-side yaw bias when a steep cliff wall intrudes on one flank
   * - Hard `>= minClearanceM` (`2.2 m`) vertical clearance guarantee!
   */
  public applyObstacleAvoidance(
    eye: THREE.Vector3,
    target: THREE.Vector3,
    spline: WorldSpline,
    surface: TerrainHeightSampler | undefined,
    dt: number,
    minClearanceM = MIN_CAMERA_TERRAIN_CLEARANCE_M,
    allowPullAndYaw = true
  ): void {
    if (!surface) return

    const ox = spline.originOffset.x
    const oz = spline.originOffset.z

    // 1. Multi-point probe at camera footprint + 5-point ray line-of-sight probe
    const footTerrainY = this.sampleCameraFootprintTerrainY(eye, spline, surface)
    const camMinY = Math.max(WATER_LEVEL_Y + minClearanceM, footTerrainY + minClearanceM)
    let requiredLift = Math.max(0, camMinY - eye.y)
    let severeWallOccluded = false
    let maxRayWallExcess = 0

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
        if (neededEyeLift > 20.0) {
          severeWallOccluded = true
          if (neededEyeLift > maxRayWallExcess) maxRayWallExcess = neededEyeLift
        } else if (neededEyeLift > requiredLift) {
          requiredLift = neededEyeLift
        }
      }
    }

    // 2. Compute desired inward pull & subtle valley-side yaw bias when a steep cliff intrudes
    let desiredPullIn = 0
    let desiredValleyYaw = 0
    if (allowPullAndYaw && (severeWallOccluded || requiredLift > 14.0)) {
      desiredPullIn = THREE.MathUtils.clamp(
        severeWallOccluded ? 0.36 + Math.min(0.32, (maxRayWallExcess - 20) * 0.012) : 0.24,
        0,
        0.68
      )
      // Probe terrain height slightly left vs right of the camera vector to nudge subtly toward open valley
      this.tmpOffset.subVectors(eye, target)
      const horizLen = Math.hypot(this.tmpOffset.x, this.tmpOffset.z)
      if (horizLen > 2.0) {
        const perpX = (-this.tmpOffset.z / horizLen) * 18.0
        const perpZ = (this.tmpOffset.x / horizLen) * 18.0
        const hPlus = surface.sampleTerrainHeight(eye.x + perpX + ox, eye.z + perpZ + oz)
        const hMinus = surface.sampleTerrainHeight(eye.x - perpX + ox, eye.z - perpZ + oz)
        const valleyDelta = hMinus - hPlus // >0 means +perp side is lower (open valley)
        if (Math.abs(valleyDelta) > 3.0) {
          desiredValleyYaw = THREE.MathUtils.clamp(valleyDelta * 0.008, -0.34, 0.34)
        }
      }
    }

    // 3. Asymmetric smooth spring / critically-damped smoothing (fast attack, calm hysteresis relaxation)
    const safeDt = Math.max(0, Math.min(0.1, dt))
    if (safeDt <= 0) {
      this.avoidLift = requiredLift
      this.avoidPullIn = desiredPullIn
      this.avoidValleyYaw = desiredValleyYaw
    } else {
      const liftRate = requiredLift > this.avoidLift ? 13.5 : 2.6
      const pullRate = desiredPullIn > this.avoidPullIn ? 10.5 : 2.2
      const yawRate = Math.abs(desiredValleyYaw) > Math.abs(this.avoidValleyYaw) ? 5.5 : 2.0
      this.avoidLift = THREE.MathUtils.lerp(this.avoidLift, requiredLift, 1 - Math.exp(-liftRate * safeDt))
      this.avoidPullIn = THREE.MathUtils.lerp(this.avoidPullIn, desiredPullIn, 1 - Math.exp(-pullRate * safeDt))
      this.avoidValleyYaw = THREE.MathUtils.lerp(
        this.avoidValleyYaw,
        desiredValleyYaw,
        1 - Math.exp(-yawRate * safeDt)
      )
    }

    // 4. Apply subtle valley-side yaw & inward pull along clear ray
    if (allowPullAndYaw && (this.avoidPullIn > 0.002 || Math.abs(this.avoidValleyYaw) > 0.002)) {
      this.tmpOffset.subVectors(eye, target)
      if (Math.abs(this.avoidValleyYaw) > 0.002) {
        const c = Math.cos(this.avoidValleyYaw)
        const s = Math.sin(this.avoidValleyYaw)
        const nx = this.tmpOffset.x * c - this.tmpOffset.z * s
        const nz = this.tmpOffset.x * s + this.tmpOffset.z * c
        this.tmpOffset.x = nx
        this.tmpOffset.z = nz
      }
      if (this.avoidPullIn > 0.002) {
        this.tmpOffset.multiplyScalar(1 - this.avoidPullIn)
      }
      eye.copy(target).add(this.tmpOffset)
    }

    // 5. Apply smooth lift AND enforce hard non-negotiable vertical clearance >= minClearanceM!
    eye.y += this.avoidLift
    const finalFootTerrainY = this.sampleCameraFootprintTerrainY(eye, spline, surface)
    const hardMinY = Math.max(WATER_LEVEL_Y + minClearanceM, finalFootTerrainY + minClearanceM)
    if (eye.y < hardMinY) {
      eye.y = hardMinY
    }

    this.lastTerrainHeightAtCam = finalFootTerrainY
    this.lastClearanceM = eye.y - Math.max(WATER_LEVEL_Y, finalFootTerrainY)
  }

  /**
   * Compute continuous `[0..1]` tunnel avoidance blend with 180m lookahead BEFORE portal entry.
   */
  private sampleTunnelLookahead(spline: WorldSpline, refS: number, locoS: number): {
    active: number
    ahead: number
    behind: number
    combined: number
  } {
    const active = Math.max(spline.sampleLocal(refS).tunnelFactor, spline.sampleLocal(locoS).tunnelFactor)
    const ahead = Math.max(
      spline.sampleLocal(locoS + 35).tunnelFactor,
      spline.sampleLocal(locoS + 85).tunnelFactor,
      spline.sampleLocal(locoS + 135).tunnelFactor,
      spline.sampleLocal(locoS + TUNNEL_LOOKAHEAD_M).tunnelFactor
    )
    const behind = Math.max(
      spline.sampleLocal(refS - 32).tunnelFactor,
      spline.sampleLocal(refS - 75).tunnelFactor
    )
    // Glide cleanly into tunnel clearance BEFORE portal arrives and hold until tail clears!
    const combined = Math.max(active, smoothstep(0.04, 0.32, ahead), smoothstep(0.18, 0.55, behind) * 0.65)
    return { active, ahead, behind, combined }
  }

  private carOneChaseFrame(consist: TrainConsist): { pos: THREE.Vector3; tangent: THREE.Vector3; flatLeft: THREE.Vector3 } {
    const car = consist.getCarWorldPose(0)
    const tangent = new THREE.Vector3(0, 0, 1).applyQuaternion(car.quaternion)
    tangent.y = 0
    tangent.normalize()
    const flatLeft = new THREE.Vector3(tangent.z, 0, -tangent.x)
    return { pos: car.position, tangent, flatLeft }
  }

  private computeCanonicalPose(
    mode: CameraMode,
    carriage: CarriageId,
    consist: TrainConsist,
    spline: WorldSpline,
    stations: StationManager,
    trainS: number,
    surface?: TerrainHeightSampler
  ): { eye: THREE.Vector3; target: THREE.Vector3; anchor: THREE.Vector3 } {
    const pose = consist.getActiveCarriageWorldPose(carriage, this.activeSeatIndex)
    const smp = spline.sampleLocal(trainS)

    if (mode === 'window') {
      this.tmpCanonicalEye.copy(pose.eye)
      this.tmpCanonicalTarget.copy(pose.look)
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
      h.lerp(smp.tangent, k).setY(0).normalize()
      this.tmpCanonicalAnchor.copy(smp.pos)
      this.fogEye.copy(smp.pos).y += 3
      this.tmpCanonicalTarget.copy(smp.pos).addScaledVector(h, FAR_VIEW_AHEAD_M)
      const eye = this.tmpCanonicalEye.copy(smp.pos).addScaledVector(h, -FAR_VIEW_BACK_M)
      let want = smp.pos.y + FAR_VIEW_HEIGHT_M
      if (surface) want = Math.max(want, surface.sampleTerrainHeight(eye.x + spline.originOffset.x, eye.z + spline.originOffset.z) + 250)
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
      const locoS = trainS + consist.carArcOffsets[0]
      const locoSmp = spline.sampleLocal(locoS)
      const tun = this.sampleTunnelLookahead(spline, trainS, locoS)
      // After a terminus reversal Car 1 trails: keep chasing Car 1 from its own front so the view does not jump.
      const chase = consist.reversed ? this.carOneChaseFrame(consist) : { pos: smp.pos, tangent: smp.tangent, flatLeft: smp.flatLeft }

      // Wide scenic 3/4 forward-quarter aerial chase pose showcasing the 16-car (~301m) Giruno + 3.39 km rails
      this.tmpCanonicalTarget
        .copy(chase.pos)
        .addScaledVector(chase.tangent, -24.0)
      this.tmpCanonicalTarget.y += 4.5

      this.tmpCanonicalEye
        .copy(this.tmpCanonicalTarget)
        .addScaledVector(chase.flatLeft, 54.0)
        .addScaledVector(chase.tangent, 86.0)
      this.tmpCanonicalEye.y += 17.5

      if (tun.combined > 0.02) {
        // Low-profile unobstructed cab-roof / prow chase strictly inside the tunnel vault clearance envelope
        this.tmpTunnelTarget
          .copy(locoSmp.pos)
          .addScaledVector(locoSmp.tangent, 24.0)
        this.tmpTunnelTarget.y += 2.35

        this.tmpTunnelEye
          .copy(locoSmp.pos)
          .addScaledVector(locoSmp.tangent, -14.0)
          .addScaledVector(locoSmp.flatLeft, 0.72)
        this.tmpTunnelEye.y += 3.95

        const blend = smoothstep(0.02, 0.42, tun.combined)
        this.tmpCanonicalEye.lerp(this.tmpTunnelEye, blend)
        this.tmpCanonicalTarget.lerp(this.tmpTunnelTarget, blend)
      } else if (surface) {
        this.applyObstacleAvoidance(
          this.tmpCanonicalEye,
          this.tmpCanonicalTarget,
          spline,
          surface,
          0,
          MIN_CAMERA_TERRAIN_CLEARANCE_M,
          true
        )
      }

      this.tmpCanonicalAnchor.copy(this.tmpCanonicalTarget)
      return {
        eye: this.tmpCanonicalEye,
        target: this.tmpCanonicalTarget,
        anchor: this.tmpCanonicalAnchor
      }
    }

    // `platform` mode: anchor on the real station platform if near a station; otherwise trackside railfan pass-by!
    const platPose = stations.getNearestPlatformCameraPose(trainS)
    if (platPose) {
      this.tmpCanonicalEye.copy(platPose.eye)
      this.tmpCanonicalTarget.copy(platPose.look)
      this.tmpCanonicalAnchor.copy(platPose.look)
      return {
        eye: this.tmpCanonicalEye,
        target: this.tmpCanonicalTarget,
        anchor: this.tmpCanonicalAnchor
      }
    }

    // Trackside pass-by vantage ahead of train — safe on bridges (parapet catwalk) & outside tunnels!
    if (!Number.isFinite(this.tracksideAnchorS) || Math.abs(trainS - this.tracksideAnchorS) > 180) {
      let anchorS = trainS + 75
      let aheadSmp = spline.sampleLocal(anchorS)
      let guard = 0
      while (aheadSmp.tunnelFactor > 0.18 && guard < 36) {
        anchorS += 35
        aheadSmp = spline.sampleLocal(anchorS)
        guard++
      }
      this.tracksideAnchorS = anchorS

      if (aheadSmp.viaductFactor > 0.20) {
        this.tracksideAnchorEye
          .copy(aheadSmp.pos)
          .addScaledVector(aheadSmp.flatRight, 2.85)
        this.tracksideAnchorEye.y += 2.45
      } else {
        this.tracksideAnchorEye
          .copy(aheadSmp.pos)
          .addScaledVector(aheadSmp.flatRight, 8.2)
        this.tracksideAnchorEye.y += 2.35
        if (surface) {
          const h = this.sampleCameraFootprintTerrainY(this.tracksideAnchorEye, spline, surface)
          const minY = Math.max(WATER_LEVEL_Y + MIN_CAMERA_TERRAIN_CLEARANCE_M, h + MIN_CAMERA_TERRAIN_CLEARANCE_M)
          if (this.tracksideAnchorEye.y < minY) this.tracksideAnchorEye.y = minY
        }
      }
    }
    this.tmpCanonicalEye.copy(this.tracksideAnchorEye)
    this.tmpCanonicalTarget.copy(pose.carPos)
    this.tmpCanonicalTarget.y += 2.1
    this.tmpCanonicalAnchor.copy(this.tmpCanonicalTarget)
    return {
      eye: this.tmpCanonicalEye,
      target: this.tmpCanonicalTarget,
      anchor: this.tmpCanonicalAnchor
    }
  }

  public update(
    dt: number,
    elapsed: number,
    speedMs: number,
    consist: TrainConsist,
    spline: WorldSpline,
    stations: StationManager,
    trainS: number,
    surface?: UnifiedWorldSurface | TerrainHeightSampler
  ): void {
    const targetFov = this.getTargetFov(this.mode)
    this.aerialDt = Math.min(Math.max(dt, 0), 0.1)
    this.fogEyeBlend += ((this.mode === 'exterior' && !this.testPose ? 1 : 0) - this.fogEyeBlend) * (1 - Math.exp(-3 * this.aerialDt))
    const canonical = this.computeCanonicalPose(
      this.mode,
      this.activeCarriage,
      consist,
      spline,
      stations,
      trainS,
      surface
    )

    // 1. Active smooth damped transition (position, direction-matched gaze, AND FOV synced cleanly!)
    if (this.crane.active) {
      if (this.hasAnchorPos && this.mode !== 'platform') {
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
        this.tmpBlendDir.lerpVectors(this.crane.fromDir, this.tmpTargetDir, t).normalize()
        this.tmpTarget.copy(this.tmpEye).addScaledVector(this.tmpBlendDir, 12.0)
      } else if (this.crane.fromMode === 'window' && this.crane.toMode === 'exterior') {
        // Lead gaze smoothly onto the train as the camera glides out to the scenic exterior view
        const targetT = easeInOutCubic(Math.min(1, rawT * 1.45))
        this.tmpTarget.lerpVectors(this.crane.fromTarget, canonical.target, targetT)
      } else {
        this.tmpTarget.lerpVectors(this.crane.fromTarget, canonical.target, t)
      }

      if (this.mode === 'exterior' || this.mode === 'platform') {
        this.applyObstacleAvoidance(
          this.tmpEye,
          this.tmpTarget,
          spline,
          surface,
          dt,
          MIN_CAMERA_TERRAIN_CLEARANCE_M,
          false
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

    // 2. Seated `window` mode with full 360° horizontal pointer freelook & high-speed air-suspension micro-cadence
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

      // Subtle cozy rail micro-cadence scaled smoothly up to 200 km/h (55.6 m/s)
      const spdNorm = THREE.MathUtils.clamp(speedMs / 55.6, 0, 1)
      this.microPhaseY = (this.microPhaseY + dt * (3.6 + spdNorm * 2.2)) % TWO_PI
      this.microPhaseX = (this.microPhaseX + dt * (1.8 + spdNorm * 1.1)) % TWO_PI
      const microY = Math.sin(this.microPhaseY) * 0.0055 * spdNorm
      const microX = Math.cos(this.microPhaseX) * 0.0038 * spdNorm

      this.tmpEye.copy(canonical.eye)
      this.tmpEye.y += microY
      this.tmpEye.x += microX

      this.tmpDir.subVectors(canonical.target, canonical.eye).normalize()
      this.tmpQuatYaw.setFromAxisAngle(this.tmpUp, this.windowYaw)
      this.tmpDir.applyQuaternion(this.tmpQuatYaw)

      this.tmpRight.crossVectors(this.tmpDir, this.tmpUp).normalize()
      this.tmpQuatPitch.setFromAxisAngle(this.tmpRight, this.windowPitch)
      this.tmpDir.applyQuaternion(this.tmpQuatPitch)

      this.tmpTarget.copy(this.tmpEye).addScaledVector(this.tmpDir, 20.0)
      this.camera.position.copy(this.tmpEye)
      this.camera.lookAt(this.tmpTarget)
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
      this.tunnelAvoidBlend = 0
      return
    }

    // 3. `platform` mode with strict platform corridor envelope & terrain clearance
    if (this.mode === 'platform') {
      const platPose = stations.getNearestPlatformCameraPose(trainS)
      const stationIdx = platPose ? platPose.station.index : -1
      if (stationIdx !== this.lastPlatformStationIndex) {
        this.lastPlatformStationIndex = stationIdx
        this.userHasOrbitedPlatform = false
      }

      if (!this.isUserOrbiting && !this.userHasOrbitedPlatform) {
        if (platPose) {
          const carPos = consist.getActiveCarriageWorldPose(this.activeCarriage, this.activeSeatIndex).carPos
          this.tmpTarget.copy(platPose.look).lerp(
            this.tmpDir.copy(carPos).setY(carPos.y + 2.1),
            0.45
          )
          this.controls.setLookAt(
            platPose.eye.x,
            platPose.eye.y,
            platPose.eye.z,
            this.tmpTarget.x,
            this.tmpTarget.y,
            this.tmpTarget.z,
            true
          )
        } else {
          this.controls.setLookAt(
            canonical.eye.x,
            canonical.eye.y,
            canonical.eye.z,
            canonical.target.x,
            canonical.target.y,
            canonical.target.z,
            true
          )
        }
      }
      this.controls.update(dt)
      this.controls.getPosition(this.tmpEye)
      this.controls.getTarget(this.tmpTarget)
      const prevX = this.tmpEye.x
      const prevY = this.tmpEye.y
      const prevZ = this.tmpEye.z

      if (platPose) {
        stations.clampPlatformCameraPosition(this.tmpEye, trainS)
      } else {
        this.applyObstacleAvoidance(
          this.tmpEye,
          this.tmpTarget,
          spline,
          surface,
          dt,
          MIN_CAMERA_TERRAIN_CLEARANCE_M,
          false
        )
      }

      if (
        Math.abs(this.tmpEye.x - prevX) > 1e-3 ||
        Math.abs(this.tmpEye.y - prevY) > 1e-3 ||
        Math.abs(this.tmpEye.z - prevZ) > 1e-3
      ) {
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
      this.tunnelAvoidBlend = 0
      return
    }

    // 4. `exterior` orbital mode:
    //    - Pin relative orbit to moving train
    //    - 180m lookahead tunnel clearance glide BEFORE portal arrives -> hold steady inside -> relax back out after exit
    //    - Continuous multi-point + ray-LOS mountain/cliff obstacle avoidance (>= 2.2m clearance, zero clipping!)
    if (this.hasAnchorPos) {
      this.tmpDelta.subVectors(canonical.anchor, this.prevAnchorPos)
      this.controls.getPosition(this.tmpEye)
      this.controls.getTarget(this.tmpTarget)
      this.tmpEye.add(this.tmpDelta)
      this.tmpTarget.add(this.tmpDelta)

      if (this.mode === 'exterior') {
        const locoS = trainS + consist.carArcOffsets[0]
        const tun = this.sampleTunnelLookahead(spline, trainS, locoS)
        const targetTunBlend = smoothstep(0.03, 0.36, tun.combined)
        const tunRate = targetTunBlend > this.tunnelAvoidBlend ? 5.2 : 2.1
        const prevTunBlend = this.tunnelAvoidBlend
        this.tunnelAvoidBlend = THREE.MathUtils.lerp(
          this.tunnelAvoidBlend,
          targetTunBlend,
          1 - Math.exp(-tunRate * Math.min(dt, 0.1))
        )

        if (this.tunnelAvoidBlend > 0.02) {
          if (!this.hasPreTunnelOffset && prevTunBlend <= 0.02) {
            this.savedPreTunnelOffset.subVectors(this.tmpEye, this.tmpTarget)
            this.hasPreTunnelOffset = true
          }
          // Smoothly glide into clean unobstructed cab-roof / low-profile tunnel chase BEFORE portal arrives
          const locoSmp = spline.sampleLocal(locoS)
          this.tmpTunnelTarget.copy(locoSmp.pos).addScaledVector(locoSmp.tangent, 24.0)
          this.tmpTunnelTarget.y += 2.35
          this.tmpTunnelEye
            .copy(locoSmp.pos)
            .addScaledVector(locoSmp.tangent, -14.0)
            .addScaledVector(locoSmp.flatLeft, 0.72)
          this.tmpTunnelEye.y += 3.95

          const guideAlpha = 1 - Math.exp(-(4.5 + this.tunnelAvoidBlend * 5.0) * Math.min(dt, 0.1))
          if (targetTunBlend > 0.04) {
            this.tmpEye.lerp(this.tmpTunnelEye, guideAlpha)
            this.tmpTarget.lerp(this.tmpTunnelTarget, guideAlpha)
          } else if (this.hasPreTunnelOffset && !this.isUserOrbiting) {
            // Smoothly relax back out to wide scenic framing after exiting tunnel!
            this.tmpOffset.copy(canonical.target).add(this.savedPreTunnelOffset)
            this.tmpEye.lerp(this.tmpOffset, 1 - Math.exp(-2.6 * Math.min(dt, 0.1)))
            this.tmpTarget.lerp(canonical.target, 1 - Math.exp(-2.6 * Math.min(dt, 0.1)))
          }
          this.updateClearanceTelemetry(this.tmpEye, spline, surface)
        } else {
          this.hasPreTunnelOffset = false
          this.applyObstacleAvoidance(
            this.tmpEye,
            this.tmpTarget,
            spline,
            surface,
            dt,
            MIN_CAMERA_TERRAIN_CLEARANCE_M,
            !this.isUserOrbiting
          )
        }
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
    }
    this.prevAnchorPos.copy(canonical.anchor)
    this.hasAnchorPos = true
    this.controls.update(dt)
    if (this.mode === 'exterior') {
      this.controls.getTarget(this.tmpTarget, false)
      this.keepLensClearOfObstacles(this.tmpTarget, dt)
    }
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

  public dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.abortController.abort()
    this.controls.dispose()
  }
}
