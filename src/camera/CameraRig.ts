import * as THREE from 'three/webgpu'
import CameraControls from 'camera-controls'
import type { CameraMode, CarriageId } from '../store/trainStore'
import { linkAbortSignal } from '../core/disposeUtils'
import type { TrainConsist } from '../train/TrainConsist'
import type { StationManager } from '../stations/StationBuilder'
import type { WorldSpline } from '../world/WorldSpline'
import { WATER_LEVEL_Y, type UnifiedWorldSurface } from '../world/UnifiedWorldSurface'

CameraControls.install({ THREE: THREE as any })

const DEFAULT_WINDOW_MAX_YAW_RAD = THREE.MathUtils.degToRad(78)
const DEFAULT_WINDOW_MAX_PITCH_RAD = THREE.MathUtils.degToRad(22)

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

interface CraneTransition {
  active: boolean
  elapsed: number
  duration: number
  fromEye: THREE.Vector3
  fromTarget: THREE.Vector3
  arcLift: number
}

/**
 * Multi-view camera rig built on `camera-controls` with smooth crane-arc transitions
 * across 4 scenic railway perspectives:
 * 1. `window` (default): cozy seated passenger pose with clamped pointer freelook & double-click recenter
 * 2. `cabin`: Overland-style cutaway orbital camera revealing the complete warm interior
 * 3. `exterior`: cinematic chase/drone orbit around the 4-car articulated train
 * 4. `platform`: ground-level station platform / trackside railfan vantage
 */
export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera
  public readonly controls: CameraControls

  private mode: CameraMode = 'window'
  private activeCarriage: CarriageId = 'lounge'
  private activeSeatIndex = 0
  private activeMaxYawRad = DEFAULT_WINDOW_MAX_YAW_RAD
  private activeMaxPitchRad = DEFAULT_WINDOW_MAX_PITCH_RAD
  private readonly abortController = new AbortController()
  private disposed = false
  public onDoubleClickReset?: () => void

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
  private isUserOrbiting = false
  private userHasOrbitedPlatform = false
  private lastPlatformStationIndex = -1

  // Smooth crane-arc transition
  private readonly crane: CraneTransition = {
    active: false,
    elapsed: 0,
    duration: 0.95,
    fromEye: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    arcLift: 2.2
  }

  // Trackside pass-by anchor when in `platform` mode far from a station
  private tracksideAnchorEye = new THREE.Vector3()
  private tracksideAnchorS = Number.NaN

  // Scratch objects
  private readonly tmpEye = new THREE.Vector3()
  private readonly tmpTarget = new THREE.Vector3()
  private readonly tmpDelta = new THREE.Vector3()
  private readonly tmpDir = new THREE.Vector3()
  private readonly tmpQuatYaw = new THREE.Quaternion()
  private readonly tmpQuatPitch = new THREE.Quaternion()
  private readonly tmpRight = new THREE.Vector3()
  private readonly tmpUp = new THREE.Vector3(0, 1, 0)

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.mode !== 'window') return
    if (e.button !== 0 && e.button !== 2) return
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

    this.targetWindowYaw = THREE.MathUtils.clamp(
      this.targetWindowYaw - dx * 0.0044,
      -this.activeMaxYawRad,
      this.activeMaxYawRad
    )
    this.targetWindowPitch = THREE.MathUtils.clamp(
      this.targetWindowPitch - dy * 0.0036,
      -this.activeMaxPitchRad,
      this.activeMaxPitchRad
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

    this.camera = new THREE.PerspectiveCamera(48, initialAspect, 0.14, 8000)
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
    this.targetWindowYaw = 0
    this.targetWindowPitch = 0
  }

  public setDirectLookAt(eye: THREE.Vector3, target: THREE.Vector3, fov?: number): void {
    this.crane.active = false
    this.controls.enabled = true
    this.controls.minDistance = 4.0
    this.controls.setLookAt(eye.x, eye.y, eye.z, target.x, target.y, target.z, false)
    this.camera.position.copy(eye)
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
    surface?: UnifiedWorldSurface
  ): void {
    const modeChanged =
      this.mode !== nextMode || this.activeCarriage !== carriage || this.activeSeatIndex !== seatIndex
    const seatOnlyChange =
      this.mode === 'window' && nextMode === 'window' && this.activeCarriage === carriage && this.activeSeatIndex !== seatIndex

    this.mode = nextMode
    this.activeCarriage = carriage
    this.activeSeatIndex = seatIndex
    this.tracksideAnchorS = Number.NaN
    this.userHasOrbitedPlatform = false
    this.lastPlatformStationIndex = -1

    // Capture starting pose for smooth crane arc (0.45s damped glide between seats in window mode!)
    if (!immediate && modeChanged) {
      this.crane.active = true
      this.crane.elapsed = 0
      this.crane.duration = seatOnlyChange ? 0.45 : nextMode === 'window' ? 0.72 : 0.95
      this.crane.fromEye.copy(this.camera.position)
      this.controls.getTarget(this.crane.fromTarget)
      this.crane.arcLift = seatOnlyChange
        ? 0.12
        : nextMode === 'exterior'
          ? 4.5
          : nextMode === 'cabin'
            ? 2.4
            : 0.8
    } else {
      this.crane.active = false
    }

    // Configure orbital controls per mode
    if (nextMode === 'window') {
      this.controls.enabled = false
      this.resetFreelook()
      this.windowYaw = 0
      this.windowPitch = 0
    } else if (nextMode === 'cabin') {
      this.controls.enabled = true
      this.controls.minDistance = 5.2
      this.controls.maxDistance = 16.5
      this.controls.maxPolarAngle = Math.PI * 0.47
    } else if (nextMode === 'exterior') {
      this.controls.enabled = true
      this.controls.minDistance = 16.0
      this.controls.maxDistance = 185.0
      this.controls.maxPolarAngle = Math.PI * 0.48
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

    if (immediate || !this.crane.active) {
      this.controls.setLookAt(eye.x, eye.y, eye.z, target.x, target.y, target.z, false)
      this.camera.position.copy(eye)
      this.camera.lookAt(target)
      this.camera.fov = this.getTargetFov(nextMode)
      this.camera.updateProjectionMatrix()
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
    surface?: UnifiedWorldSurface
  ): void {
    this.userHasOrbitedPlatform = false
    this.tracksideAnchorS = Number.NaN
    if (this.mode === 'window') {
      this.resetFreelook()
      return
    }
    this.crane.active = true
    this.crane.elapsed = 0
    this.crane.duration = 0.58
    this.crane.fromEye.copy(this.camera.position)
    this.controls.getTarget(this.crane.fromTarget)
    this.crane.arcLift = this.mode === 'exterior' ? 2.0 : 0.8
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
    if (mode === 'cabin') return 42
    if (mode === 'platform') return 46
    return 44
  }

  private clampEyeToTerrain(
    eye: THREE.Vector3,
    spline: WorldSpline,
    surface?: UnifiedWorldSurface,
    clearanceM = 1.85
  ): void {
    if (!surface) return
    const wx = eye.x + spline.originOffset.x
    const wz = eye.z + spline.originOffset.z
    const surf = surface.evaluateWorldSurface(wx, wz)
    const minY = Math.max(WATER_LEVEL_Y + clearanceM, surf.height + clearanceM)
    if (eye.y < minY) {
      eye.y = minY
    }
  }

  private ensureExteriorLineOfSight(
    eye: THREE.Vector3,
    target: THREE.Vector3,
    spline: WorldSpline,
    surface?: UnifiedWorldSurface
  ): void {
    if (!surface) return
    // Check both endpoint clearance and intermediate terrain ridges blocking line of sight to the train
    this.clampEyeToTerrain(eye, spline, surface, 2.2)
    let minRequiredEyeY = eye.y
    let severeWallOccluded = false
    for (const frac of [0.25, 0.5, 0.72, 0.9]) {
      const px = THREE.MathUtils.lerp(target.x, eye.x, frac)
      const py = THREE.MathUtils.lerp(target.y, eye.y, frac)
      const pz = THREE.MathUtils.lerp(target.z, eye.z, frac)
      const surf = surface.evaluateWorldSurface(
        px + spline.originOffset.x,
        pz + spline.originOffset.z
      )
      const minClearY = Math.max(WATER_LEVEL_Y + 1.8, surf.height + 2.2)
      if (minClearY > py) {
        const neededY = target.y + (minClearY - target.y) / frac
        if (neededY - target.y > 46) {
          severeWallOccluded = true
        } else if (neededY > minRequiredEyeY) {
          minRequiredEyeY = neededY
        }
      }
    }
    if (severeWallOccluded) {
      // A sheer tunnel mountain wall lies directly between target and eye — pull camera cleanly closer into the valley corridor
      eye.lerp(target, 0.58)
      this.clampEyeToTerrain(eye, spline, surface, 2.4)
    } else if (minRequiredEyeY > eye.y) {
      eye.y = minRequiredEyeY
    }
  }

  private computeCanonicalPose(
    mode: CameraMode,
    carriage: CarriageId,
    consist: TrainConsist,
    spline: WorldSpline,
    stations: StationManager,
    trainS: number,
    surface?: UnifiedWorldSurface
  ): { eye: THREE.Vector3; target: THREE.Vector3; anchor: THREE.Vector3 } {
    const pose = consist.getActiveCarriageWorldPose(carriage, this.activeSeatIndex)
    this.activeMaxYawRad = THREE.MathUtils.degToRad(pose.seat.maxYawDeg ?? 78)
    this.activeMaxPitchRad = THREE.MathUtils.degToRad(pose.seat.maxPitchDeg ?? 22)
    const smp = spline.sampleLocal(trainS)

    if (mode === 'window') {
      return {
        eye: pose.eye,
        target: pose.look,
        anchor: pose.carPos
      }
    }

    if (mode === 'cabin') {
      const carIdx = consist.getCarriageIndex(carriage)
      const carSmp = spline.sampleLocal(trainS + consist.carArcOffsets[carIdx])
      // Inside a rock tunnel (tunnelFactor > 0.2), pull cutaway camera cleanly inside the lit tunnel arch clearance!
      if (carSmp.tunnelFactor > 0.2) {
        const eye = pose.cabinCenter
          .clone()
          .addScaledVector(carSmp.flatLeft, 1.85)
          .addScaledVector(carSmp.tangent, 2.8)
          .add(new THREE.Vector3(0, 1.55, 0))
        return {
          eye,
          target: pose.cabinCenter,
          anchor: pose.cabinCenter
        }
      }
      // Isometric-leaning cutaway 3/4 view hovering cleanly on the scenic +left side above the selected carriage
      const eye = pose.cabinCenter
        .clone()
        .addScaledVector(carSmp.flatLeft, 8.2)
        .addScaledVector(carSmp.tangent, 4.0)
        .add(new THREE.Vector3(0, 4.9, 0))
      this.clampEyeToTerrain(eye, spline, surface, 1.4)
      return {
        eye,
        target: pose.cabinCenter,
        anchor: pose.cabinCenter
      }
    }

    if (mode === 'exterior') {
      const locoSmp = spline.sampleLocal(trainS + consist.carArcOffsets[0])
      const aheadTunnel = Math.max(
        spline.sampleLocal(trainS + 25).tunnelFactor,
        spline.sampleLocal(trainS + 68).tunnelFactor,
        spline.sampleLocal(trainS + 110).tunnelFactor
      )
      const behindTunnel = Math.max(
        spline.sampleLocal(trainS - 35).tunnelFactor,
        spline.sampleLocal(trainS - 80).tunnelFactor
      )

      // Deep inside a mountain tunnel: glide to a dramatic lead-locomotive roof/prow chase inside the lit tunnel bore!
      if (smp.tunnelFactor > 0.35 || locoSmp.tunnelFactor > 0.45) {
        const target = locoSmp.pos.clone().add(new THREE.Vector3(0, 2.2, 0))
        const eye = locoSmp.pos
          .clone()
          .addScaledVector(locoSmp.tangent, 22.0)
          .addScaledVector(locoSmp.flatLeft, 0.85)
          .add(new THREE.Vector3(0, 3.65, 0))
        return { eye, target, anchor: target }
      }

      // Approaching a carved granite mountain tunnel portal: frame from inside the clear tree-free approach cutting
      // behind-and-beside the locomotive so the train & open granite tunnel portal are 100% unobstructed!
      if (aheadTunnel > 0.14) {
        const target = locoSmp.pos
          .clone()
          .addScaledVector(locoSmp.tangent, 36.0)
          .add(new THREE.Vector3(0, 2.4, 0))
        const eye = locoSmp.pos
          .clone()
          .addScaledVector(locoSmp.tangent, -22.0)
          .addScaledVector(locoSmp.flatLeft, 5.2)
          .add(new THREE.Vector3(0, 4.2, 0))
        this.clampEyeToTerrain(eye, spline, surface, 1.8)
        return { eye, target, anchor: target }
      }

      // Exiting a mountain tunnel portal: frame from ahead in the open exit valley looking back at the emerging locomotive!
      if (behindTunnel > 0.14) {
        const target = locoSmp.pos
          .clone()
          .addScaledVector(locoSmp.tangent, -12.0)
          .add(new THREE.Vector3(0, 3.0, 0))
        const eye = locoSmp.pos
          .clone()
          .addScaledVector(locoSmp.tangent, 42.0)
          .addScaledVector(locoSmp.flatLeft, 16.5)
          .add(new THREE.Vector3(0, 9.5, 0))
        this.ensureExteriorLineOfSight(eye, target, spline, surface)
        return { eye, target, anchor: target }
      }

      // Sweeping 3/4 forward-quarter aerial chase pose showcasing the monumental 16-car (~301m)
      // illuminated Nordic Express + 3.39 km continuous curving railway!
      const consistFocus = smp.pos
        .clone()
        .addScaledVector(smp.tangent, -24.0)
        .add(new THREE.Vector3(0, 4.5, 0))
      const eye = consistFocus
        .clone()
        .addScaledVector(smp.flatLeft, 54.0)
        .addScaledVector(smp.tangent, 86.0)
        .add(new THREE.Vector3(0, 17.5, 0))
      this.ensureExteriorLineOfSight(eye, consistFocus, spline, surface)
      return {
        eye,
        target: consistFocus,
        anchor: consistFocus
      }
    }

    // `platform` mode: anchor on the real station platform if near a station; otherwise trackside railfan pass-by!
    const platPose = stations.getNearestPlatformCameraPose(trainS)
    if (platPose) {
      return {
        eye: platPose.eye,
        target: platPose.look,
        anchor: platPose.look
      }
    }

    // Trackside pass-by vantage 55m ahead of train — safe on bridges (parapet catwalk) & outside tunnels!
    if (!Number.isFinite(this.tracksideAnchorS) || Math.abs(trainS - this.tracksideAnchorS) > 130) {
      let anchorS = trainS + 55
      let aheadSmp = spline.sampleLocal(anchorS)
      // If aheadSmp is inside a mountain tunnel, advance smoothly past the exit portal!
      let guard = 0
      while (aheadSmp.tunnelFactor > 0.22 && guard < 30) {
        anchorS += 30
        aheadSmp = spline.sampleLocal(anchorS)
        guard++
      }
      this.tracksideAnchorS = anchorS

      if (aheadSmp.viaductFactor > 0.20) {
        // Keep railfan camera safely on the bridge parapet walkway — NEVER floating over open water!
        this.tracksideAnchorEye
          .copy(aheadSmp.pos)
          .addScaledVector(aheadSmp.flatRight, 2.85)
          .add(new THREE.Vector3(0, 2.45, 0))
      } else {
        this.tracksideAnchorEye
          .copy(aheadSmp.pos)
          .addScaledVector(aheadSmp.flatRight, 8.2)
          .add(new THREE.Vector3(0, 2.35, 0))
        this.clampEyeToTerrain(this.tracksideAnchorEye, spline, surface, 2.0)
      }
    }
    const lookTrain = pose.carPos.clone().add(new THREE.Vector3(0, 2.1, 0))
    return {
      eye: this.tracksideAnchorEye.clone(),
      target: lookTrain,
      anchor: lookTrain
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
    surface?: UnifiedWorldSurface
  ): void {
    // Smooth FOV interpolation across modes
    const targetFov = this.getTargetFov(this.mode)
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6.5))
      this.camera.updateProjectionMatrix()
    }

    const canonical = this.computeCanonicalPose(
      this.mode,
      this.activeCarriage,
      consist,
      spline,
      stations,
      trainS,
      surface
    )

    // Active crane-arc transition (shift fromEye/fromTarget with train motion -> zero 85 km/h lag!)
    if (this.crane.active) {
      if (this.hasAnchorPos && this.mode !== 'platform') {
        this.tmpDelta.subVectors(canonical.anchor, this.prevAnchorPos)
        this.crane.fromEye.add(this.tmpDelta)
        this.crane.fromTarget.add(this.tmpDelta)
      }
      this.crane.elapsed += dt
      const rawT = Math.min(1, this.crane.elapsed / this.crane.duration)
      const t = easeInOutCubic(rawT)
      const arc = Math.sin(rawT * Math.PI) * this.crane.arcLift

      this.tmpEye.lerpVectors(this.crane.fromEye, canonical.eye, t)
      this.tmpEye.y += arc
      if (this.mode === 'exterior' || this.mode === 'platform') {
        this.clampEyeToTerrain(this.tmpEye, spline, surface, 1.8)
      }
      this.tmpTarget.lerpVectors(this.crane.fromTarget, canonical.target, t)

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
      this.camera.lookAt(this.tmpTarget)
      this.prevAnchorPos.copy(canonical.anchor)
      this.hasAnchorPos = true

      if (rawT >= 1) {
        this.crane.active = false
      }
      return
    }

    if (this.mode === 'window') {
      // Smooth freelook damping
      const damp = Math.min(1, dt * 11.0)
      this.windowYaw = THREE.MathUtils.lerp(this.windowYaw, this.targetWindowYaw, damp)
      this.windowPitch = THREE.MathUtils.lerp(this.windowPitch, this.targetWindowPitch, damp)

      // Subtle cozy rail micro-cadence proportional to train speed
      const spdNorm = THREE.MathUtils.clamp(speedMs / 28, 0, 1)
      const microY = Math.sin(elapsed * 4.0) * 0.006 * spdNorm
      const microX = Math.cos(elapsed * 1.9) * 0.004 * spdNorm

      this.tmpEye.copy(canonical.eye)
      this.tmpEye.y += microY
      this.tmpEye.x += microX

      // Rotate base look vector by clamped freelook yaw & pitch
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
      return
    }

    if (this.mode === 'platform') {
      // Station platform or trackside pass-by: respect user orbit cleanly (ZERO snap-back on mouse release!)
      const platPose = stations.getNearestPlatformCameraPose(trainS)
      const stationIdx = platPose ? platPose.station.index : -1
      if (stationIdx !== this.lastPlatformStationIndex) {
        this.lastPlatformStationIndex = stationIdx
        this.userHasOrbitedPlatform = false
      }

      if (!this.isUserOrbiting && !this.userHasOrbitedPlatform) {
        if (platPose) {
          const carPos = consist.getActiveCarriageWorldPose(this.activeCarriage, this.activeSeatIndex).carPos
          const blendedTarget = platPose.look.clone().lerp(carPos.clone().add(new THREE.Vector3(0, 2.1, 0)), 0.45)
          this.controls.setLookAt(
            platPose.eye.x,
            platPose.eye.y,
            platPose.eye.z,
            blendedTarget.x,
            blendedTarget.y,
            blendedTarget.z,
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
      // Enforce terrain clearance so platform orbit never dips underground!
      this.controls.getPosition(this.tmpEye)
      const prevY = this.tmpEye.y
      this.clampEyeToTerrain(this.tmpEye, spline, surface, 1.8)
      if (this.tmpEye.y > prevY + 1e-3) {
        this.controls.getTarget(this.tmpTarget)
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
      return
    }

    // `cabin` and `exterior` orbital modes: translate camera & target cleanly by the train's frame displacement
    // AND enforce per-frame terrain clearance + tunnel-envelope clamping (zero mountain backface clipping!).
    if (this.hasAnchorPos) {
      this.tmpDelta.subVectors(canonical.anchor, this.prevAnchorPos)
      this.controls.getPosition(this.tmpEye)
      this.controls.getTarget(this.tmpTarget)
      this.tmpEye.add(this.tmpDelta)
      this.tmpTarget.add(this.tmpDelta)

      if (this.mode === 'exterior') {
        const trainSmp = spline.sampleLocal(trainS)
        if (trainSmp.tunnelFactor > 0.42) {
          // Smoothly guide inside lit tunnel bore while train traverses mountain tunnel
          this.tmpEye.lerp(canonical.eye, Math.min(1, dt * 6.0))
          this.tmpTarget.lerp(canonical.target, Math.min(1, dt * 6.0))
        } else {
          this.clampEyeToTerrain(this.tmpEye, spline, surface, 1.8)
        }
      } else if (this.mode === 'cabin') {
        const carIdx = consist.getCarriageIndex(this.activeCarriage)
        const carSmp = spline.sampleLocal(trainS + consist.carArcOffsets[carIdx])
        if (carSmp.tunnelFactor > 0.2) {
          this.tmpEye.lerp(canonical.eye, Math.min(1, dt * 6.5))
          this.tmpTarget.lerp(canonical.target, Math.min(1, dt * 6.5))
        } else {
          this.clampEyeToTerrain(this.tmpEye, spline, surface, 1.2)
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
  }

  public dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.abortController.abort()
    this.controls.dispose()
  }
}
