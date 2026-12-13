import * as THREE from 'three/webgpu'
import CameraControls from 'camera-controls'
import type { CameraMode, CarriageId } from '../store/trainStore'
import { linkAbortSignal } from '../core/disposeUtils'
import type { TrainConsist } from '../train/TrainConsist'
import type { StationManager } from '../stations/StationBuilder'
import type { WorldSpline } from '../world/WorldSpline'

CameraControls.install({ THREE: THREE as any })

const WINDOW_MAX_YAW_RAD = THREE.MathUtils.degToRad(75)
const WINDOW_MAX_PITCH_RAD = THREE.MathUtils.degToRad(20)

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
  private readonly abortController = new AbortController()
  private disposed = false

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
      -WINDOW_MAX_YAW_RAD,
      WINDOW_MAX_YAW_RAD
    )
    this.targetWindowPitch = THREE.MathUtils.clamp(
      this.targetWindowPitch - dy * 0.0036,
      -WINDOW_MAX_PITCH_RAD,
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
    }
  }

  constructor(
    canvas: HTMLCanvasElement,
    initialAspect: number,
    options?: { signal?: AbortSignal }
  ) {
    linkAbortSignal(options?.signal, this.abortController)

    this.camera = new THREE.PerspectiveCamera(48, initialAspect, 0.14, 7400)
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
    immediate = false
  ): void {
    const modeChanged = this.mode !== nextMode || this.activeCarriage !== carriage
    this.mode = nextMode
    this.activeCarriage = carriage
    this.tracksideAnchorS = Number.NaN

    // Capture starting pose for smooth crane arc
    if (!immediate && modeChanged) {
      this.crane.active = true
      this.crane.elapsed = 0
      this.crane.duration = nextMode === 'window' ? 0.72 : 0.95
      this.crane.fromEye.copy(this.camera.position)
      this.controls.getTarget(this.crane.fromTarget)
      this.crane.arcLift = nextMode === 'exterior' ? 4.5 : nextMode === 'cabin' ? 2.4 : 0.8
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
      this.controls.maxDistance = 175.0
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
      trainS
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

  private getTargetFov(mode: CameraMode): number {
    if (mode === 'window') return 54
    if (mode === 'cabin') return 42
    if (mode === 'platform') return 46
    return 44
  }

  private computeCanonicalPose(
    mode: CameraMode,
    carriage: CarriageId,
    consist: TrainConsist,
    spline: WorldSpline,
    stations: StationManager,
    trainS: number
  ): { eye: THREE.Vector3; target: THREE.Vector3; anchor: THREE.Vector3 } {
    const pose = consist.getActiveCarriageWorldPose(carriage)
    const smp = spline.sampleLocal(trainS)

    if (mode === 'window') {
      return {
        eye: pose.eye,
        target: pose.look,
        anchor: pose.carPos
      }
    }

    if (mode === 'cabin') {
      // Isometric-leaning cutaway 3/4 view hovering cleanly on the scenic +left side above the selected carriage
      const carIdx = consist.getCarriageIndex(carriage)
      const carSmp = spline.sampleLocal(trainS + consist.carArcOffsets[carIdx])
      const eye = pose.cabinCenter
        .clone()
        .addScaledVector(carSmp.flatLeft, 8.2)
        .addScaledVector(carSmp.tangent, 4.0)
        .add(new THREE.Vector3(0, 4.9, 0))
      return {
        eye,
        target: pose.cabinCenter,
        anchor: pose.cabinCenter
      }
    }

    if (mode === 'exterior') {
      // Sweeping 3/4 forward-quarter aerial chase pose showcasing the monumental 16-car (~300m)
      // illuminated Nordic Express (lead locomotive prow + sweeping coaches) across viaducts & continuous horizons!
      const consistFocus = smp.pos
        .clone()
        .addScaledVector(smp.tangent, -24.0)
        .add(new THREE.Vector3(0, 4.5, 0))
      const eye = consistFocus
        .clone()
        .addScaledVector(smp.flatLeft, 54.0)
        .addScaledVector(smp.tangent, 86.0)
        .add(new THREE.Vector3(0, 17.5, 0))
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

    // Trackside pass-by vantage 55m ahead of train on the right-hand embankment
    if (!Number.isFinite(this.tracksideAnchorS) || Math.abs(trainS - this.tracksideAnchorS) > 130) {
      this.tracksideAnchorS = trainS + 55
      const aheadSmp = spline.sampleLocal(this.tracksideAnchorS)
      this.tracksideAnchorEye
        .copy(aheadSmp.pos)
        .addScaledVector(aheadSmp.flatRight, 8.2)
        .add(new THREE.Vector3(0, 2.35, 0))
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
    trainS: number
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
      trainS
    )

    // Active crane-arc transition
    if (this.crane.active) {
      this.crane.elapsed += dt
      const rawT = Math.min(1, this.crane.elapsed / this.crane.duration)
      const t = easeInOutCubic(rawT)
      const arc = Math.sin(rawT * Math.PI) * this.crane.arcLift

      this.tmpEye.lerpVectors(this.crane.fromEye, canonical.eye, t)
      this.tmpEye.y += arc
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
      const microY = Math.sin(elapsed * 4.4) * 0.008 * spdNorm
      const microX = Math.cos(elapsed * 2.1) * 0.006 * spdNorm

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
      // Station platform or trackside pass-by: keep eye grounded on platform/trackside while smoothly tracking the train
      const platPose = stations.getNearestPlatformCameraPose(trainS)
      if (!this.isUserOrbiting) {
        if (platPose) {
          // Track the active carriage gently as it glides along the platform
          const carPos = consist.getActiveCarriageWorldPose(this.activeCarriage).carPos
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
      this.prevAnchorPos.copy(canonical.anchor)
      this.hasAnchorPos = true
      return
    }

    // `cabin` and `exterior` orbital modes: translate camera & target cleanly by the train's frame displacement
    // so the user can freely orbit/dolly while gliding continuously along the infinite curved world!
    if (this.hasAnchorPos) {
      this.tmpDelta.subVectors(canonical.anchor, this.prevAnchorPos)
      this.controls.getPosition(this.tmpEye)
      this.controls.getTarget(this.tmpTarget)
      this.controls.setLookAt(
        this.tmpEye.x + this.tmpDelta.x,
        this.tmpEye.y + this.tmpDelta.y,
        this.tmpEye.z + this.tmpDelta.z,
        this.tmpTarget.x + this.tmpDelta.x,
        this.tmpTarget.y + this.tmpDelta.y,
        this.tmpTarget.z + this.tmpDelta.z,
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
