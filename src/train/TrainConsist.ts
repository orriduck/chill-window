import * as THREE from 'three/webgpu'
import type { CameraMode, CarriageId, WeatherPreset } from '../store/trainStore'
import type { AssetRegistry } from '../core/Assets'
import { disposeObject3D } from '../core/disposeUtils'
import { WorldSpline } from '../world/WorldSpline'
import {
  BOGIE_OFFSET_Z,
  CARRIAGE_PITCH_M,
  WHEEL_RADIUS_M,
  buildDiningCafeCar,
  buildLocomotive,
  buildPanoramaLoungeCar,
  buildRearTailCar,
  type BuiltCarriage
} from './CarriageBuilder'
import { TrainMaterialPalette, applyCutawayOpacityState } from './TrainMaterials'
import type { CabinPropId, CabinThemeId } from './cabinThemes'
import { updateCabinPropsAnimation } from './cabinProps'

export interface ConsistVisualOptions {
  dt: number
  elapsed: number
  speedMs: number
  accelerationMs2: number
  daylightFactor: number
  exteriorLuminance?: number
  wetness?: number
  weather: WeatherPreset
  skyHorizon: THREE.Color
  cameraMode: CameraMode
  cameraWorldPos: THREE.Vector3
  activeCarriage: CarriageId
  cabinLampsOn: boolean
  stoveLit: boolean
  curtainsClosed: boolean
  enabledProps?: ReadonlySet<CabinPropId>
  radioPlaying?: boolean
}

export class TrainConsist {
  public readonly group = new THREE.Group()
  public readonly palette: TrainMaterialPalette
  public readonly carriages: readonly BuiltCarriage[]

  /** Arc-length offsets of each carriage relative to `trainS` (trainS = Car 1 Lounge center!) */
  private readonly carArcOffsets: readonly number[] = [
    CARRIAGE_PITCH_M, // Car 0: Lead Locomotive (+18.85m ahead of Lounge)
    0, // Car 1: Panorama Observation Lounge (hero anchor aligned to station platform center!)
    -CARRIAGE_PITCH_M, // Car 2: Dining & Cafe Salon (-18.85m behind Lounge)
    -CARRIAGE_PITCH_M * 2 // Car 3: Rear Observation Tail Car (-37.7m behind Lounge)
  ]

  private wheelAngle = 0
  private curtainProgress = 0
  private brakePitchRad = 0
  private teaSteamTimer = 0
  private activeTheme: CabinThemeId = 'nordic-birch'

  // Scratch vectors/matrices for zero-GC articulation
  private readonly tmpFront = new THREE.Vector3()
  private readonly tmpRear = new THREE.Vector3()
  private readonly tmpCenter = new THREE.Vector3()
  private readonly tmpForward = new THREE.Vector3()
  private readonly tmpUp = new THREE.Vector3()
  private readonly tmpLeft = new THREE.Vector3()
  private readonly tmpBasis = new THREE.Matrix4()
  private readonly tmpSwayQuat = new THREE.Quaternion()
  private readonly tmpPitchQuat = new THREE.Quaternion()
  private readonly tmpZAxis = new THREE.Vector3(0, 0, 1)
  private readonly tmpXAxis = new THREE.Vector3(1, 0, 0)
  private readonly tmpLocalCam = new THREE.Vector3()

  constructor(assets?: AssetRegistry | null) {
    this.group.name = 'TrainConsist'
    this.palette = new TrainMaterialPalette()

    const loco = buildLocomotive(this.palette, assets)
    const lounge = buildPanoramaLoungeCar(this.palette, assets)
    const cafe = buildDiningCafeCar(this.palette, assets)
    const tail = buildRearTailCar(this.palette, assets)

    this.carriages = [loco, lounge, cafe, tail]
    for (const car of this.carriages) {
      this.group.add(car.root)
    }
    this.palette.applyCabinTheme(this.activeTheme)
  }

  public isUsingBlenderAssets(): boolean {
    return this.carriages.every((c) => c.usingBlenderAssets)
  }

  public getLocomotiveWorldPose(): {
    prowPos: THREE.Vector3
    centerPos: THREE.Vector3
    forward: THREE.Vector3
    left: THREE.Vector3
  } {
    const loco = this.carriages[0]
    loco.root.updateMatrixWorld(true)
    const prowPos = new THREE.Vector3(0, 2.1, 6.2).applyMatrix4(loco.root.matrixWorld)
    const centerPos = new THREE.Vector3(0, 2.2, 0.5).applyMatrix4(loco.root.matrixWorld)
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(loco.root.quaternion).normalize()
    const left = new THREE.Vector3(1, 0, 0).applyQuaternion(loco.root.quaternion).normalize()
    return { prowPos, centerPos, forward, left }
  }

  public applyCabinTheme(theme: CabinThemeId): void {
    if (this.activeTheme === theme) return
    this.activeTheme = theme
    this.palette.applyCabinTheme(theme)
  }

  public getCabinTheme(): CabinThemeId {
    return this.activeTheme
  }

  /** Trigger a fresh rising steam puff ritual from the tea/coffee service */
  public triggerTeaSteamRitual(): void {
    this.teaSteamTimer = 6.5
    this.palette.shared.uSteamBoost.value = 1.0
  }

  public getCarriageById(id: CarriageId): BuiltCarriage {
    if (id === 'cafe') return this.carriages[2]
    if (id === 'tail') return this.carriages[3]
    return this.carriages[1]
  }

  public getActiveCarriageWorldPose(id: CarriageId): {
    eye: THREE.Vector3
    look: THREE.Vector3
    cabinCenter: THREE.Vector3
    carPos: THREE.Vector3
    carQuat: THREE.Quaternion
  } {
    const car = this.getCarriageById(id)
    car.root.updateMatrixWorld(true)
    const eye = car.windowPose.eye.clone().applyMatrix4(car.root.matrixWorld)
    const look = car.windowPose.look.clone().applyMatrix4(car.root.matrixWorld)
    const cabinCenter = car.cabinCenter.clone().applyMatrix4(car.root.matrixWorld)
    return {
      eye,
      look,
      cabinCenter,
      carPos: car.root.position.clone(),
      carQuat: car.root.quaternion.clone()
    }
  }

  /**
   * Align all 4 carriages bogie-by-bogie along `WorldSpline(trainS)` with realistic
   * curve cant, subtle speed-scaled rail sway, braking pitch nod, dynamic cutaway,
   * curtain animation, and unified lighting.
   */
  public update(spline: WorldSpline, trainS: number, opts: ConsistVisualOptions): void {
    const { dt, elapsed, speedMs, accelerationMs2 } = opts

    // Advance bogie wheel rotation strictly from traveled distance
    this.wheelAngle += (speedMs * dt) / WHEEL_RADIUS_M

    // Subtle braking pitch nod (nose dips slightly while decelerating)
    const targetBrakePitch = THREE.MathUtils.clamp(-accelerationMs2 * 0.0045, -0.012, 0.012)
    this.brakePitchRad = THREE.MathUtils.lerp(
      this.brakePitchRad,
      targetBrakePitch,
      Math.min(1, dt * 5.0)
    )

    const speedRatio = THREE.MathUtils.clamp(speedMs / 32.0, 0, 1)

    for (let i = 0; i < this.carriages.length; i++) {
      const car = this.carriages[i]
      const carS = trainS + this.carArcOffsets[i]

      // Sample exact front & rear bogie positions on the 3D spline
      const sFront = spline.sampleLocal(carS + BOGIE_OFFSET_Z)
      const sRear = spline.sampleLocal(carS - BOGIE_OFFSET_Z)

      this.tmpFront.copy(sFront.pos)
      this.tmpRear.copy(sRear.pos)
      this.tmpCenter.addVectors(this.tmpFront, this.tmpRear).multiplyScalar(0.5)
      this.tmpForward.subVectors(this.tmpFront, this.tmpRear).normalize()

      // Average up vector from both bogies (preserves curve banking cleanly)
      this.tmpUp.addVectors(sFront.up, sRear.up).normalize()
      this.tmpLeft.crossVectors(this.tmpUp, this.tmpForward).normalize()
      this.tmpUp.crossVectors(this.tmpForward, this.tmpLeft).normalize()

      this.tmpBasis.makeBasis(this.tmpLeft, this.tmpUp, this.tmpForward)
      car.root.position.copy(this.tmpCenter)
      car.root.quaternion.setFromRotationMatrix(this.tmpBasis)

      // Gentle speed-proportional lateral sway & rail micro-cadence
      const swayPhase = elapsed * (1.85 + speedRatio * 1.45) + i * 1.3
      const swayRoll = Math.sin(swayPhase) * 0.0055 * speedRatio
      this.tmpSwayQuat.setFromAxisAngle(this.tmpZAxis, swayRoll)
      car.root.quaternion.multiply(this.tmpSwayQuat)

      if (Math.abs(this.brakePitchRad) > 1e-4) {
        this.tmpPitchQuat.setFromAxisAngle(this.tmpXAxis, this.brakePitchRad)
        car.root.quaternion.multiply(this.tmpPitchQuat)
      }

      // Spin wheels
      for (let w = 0; w < car.wheelPivots.length; w++) {
        car.wheelPivots[w].rotation.x = this.wheelAngle
      }
    }

    // Update shared TSL uniforms
    this.palette.shared.uTime.value = elapsed
    this.palette.shared.uDaylight.value = opts.daylightFactor
    this.palette.shared.uSkyHorizon.value.copy(opts.skyHorizon)

    // Dynamic Interior-to-Exterior Lighting Response:
    // Automatically boost warm cabin lamp glow & hearth warmth inversely with exterior ambient luminance
    // (dusk, rain, tunnels & midnight feel irresistibly cozy while crisp daylight stays balanced!)
    const extLum = opts.exteriorLuminance ?? opts.daylightFactor
    const cozinessBoost = THREE.MathUtils.lerp(1.42, 0.86, THREE.MathUtils.clamp(extLum, 0, 1))
    const targetInteriorGlow = opts.cabinLampsOn ? cozinessBoost : 0.08
    this.palette.shared.uInteriorGlow.value = THREE.MathUtils.lerp(
      this.palette.shared.uInteriorGlow.value,
      targetInteriorGlow,
      dt > 0 ? Math.min(1, dt * 6.0) : 1
    )
    const targetStove = opts.stoveLit ? THREE.MathUtils.lerp(1.35, 0.92, THREE.MathUtils.clamp(extLum, 0, 1)) : 0.0
    this.palette.shared.uStoveGlow.value = THREE.MathUtils.lerp(
      this.palette.shared.uStoveGlow.value,
      targetStove,
      dt > 0 ? Math.min(1, dt * 5.0) : 1
    )

    // Tea/coffee service steam puff decay
    if (this.teaSteamTimer > 0) {
      this.teaSteamTimer = Math.max(0, this.teaSteamTimer - dt)
    }
    const steamTarget = this.teaSteamTimer > 0 ? Math.min(1, this.teaSteamTimer / 1.5) : 0
    this.palette.shared.uSteamBoost.value = THREE.MathUtils.lerp(
      this.palette.shared.uSteamBoost.value,
      steamTarget,
      dt > 0 ? Math.min(1, dt * 4.5) : 1
    )

    // Update curated cozy cabin props with spring-pop scale animation
    if (opts.enabledProps) {
      for (const car of this.carriages) {
        if (car.mountedProps.length > 0) {
          updateCabinPropsAnimation(
            car.mountedProps,
            opts.enabledProps,
            dt,
            Boolean(opts.radioPlaying)
          )
        }
      }
    }

    // Window frost/condensation & glinting snow/rain flecks driven by weather & warmed away cleanly by stove!
    const weatherFrost =
      opts.weather === 'snow'
        ? 0.72
        : opts.weather === 'rain'
          ? 0.48
          : opts.weather === 'mist'
            ? 0.36
            : 0.14
    const stoveDefrost = opts.stoveLit ? 0.18 : 0.0
    this.palette.shared.uFrostAmount.value = THREE.MathUtils.lerp(
      this.palette.shared.uFrostAmount.value,
      Math.max(0.10, weatherFrost - stoveDefrost),
      Math.min(1, dt * 2.5)
    )
    const targetFlecks = opts.weather === 'snow' ? 1.0 : opts.weather === 'rain' ? 0.72 : 0.0
    this.palette.shared.uSnowFlecks.value = THREE.MathUtils.lerp(
      this.palette.shared.uSnowFlecks.value,
      targetFlecks,
      dt > 0 ? Math.min(1, dt * 3.0) : 1
    )
    // Warm golden-hour sunlight shafts glow softly during daytime/golden afternoon & fade cleanly at night
    const sunbeamTarget = THREE.MathUtils.clamp((opts.daylightFactor - 0.18) / 0.62, 0, 1) *
      (opts.weather === 'rain' ? 0.25 : opts.weather === 'mist' ? 0.55 : 1.0)
    this.palette.shared.uSunbeamStrength.value = THREE.MathUtils.lerp(
      this.palette.shared.uSunbeamStrength.value,
      sunbeamTarget,
      dt > 0 ? Math.min(1, dt * 3.0) : 1
    )

    // Dusk/night/rain/tunnel locomotive headlamps & volumetric cones
    const duskBoost = THREE.MathUtils.clamp((0.62 - extLum) / 0.44, 0, 1)
    const mistBoost = opts.weather === 'mist' || opts.weather === 'snow' || opts.weather === 'rain' ? 1.28 : 1.0
    const beamTarget = duskBoost * 0.30 * mistBoost
    this.palette.shared.uHeadlightBeam.value = THREE.MathUtils.lerp(
      this.palette.shared.uHeadlightBeam.value,
      beamTarget,
      Math.min(1, dt * 4.0)
    )
    const loco = this.carriages[0]
    if (loco.headlightSpot) {
      loco.headlightSpot.intensity = duskBoost * 24.0
    }
    const showBeams = this.palette.shared.uHeadlightBeam.value > 0.01
    for (const cone of loco.headlightCones) {
      cone.visible = showBeams
    }

    // Animate linen curtains open <-> closed
    const targetCurtain = opts.curtainsClosed ? 1.0 : 0.0
    this.curtainProgress = THREE.MathUtils.lerp(
      this.curtainProgress,
      targetCurtain,
      Math.min(1, dt * 5.5)
    )
    for (const car of this.carriages) {
      for (const cp of car.curtainPanels) {
        cp.mesh.position.z = THREE.MathUtils.lerp(cp.openX, cp.closedX, this.curtainProgress)
        cp.mesh.scale.z = THREE.MathUtils.lerp(cp.openScaleZ, cp.closedScaleZ, this.curtainProgress)
      }
    }

    // Dynamic Overland-grade cutaway in `cabin` view (and strictly opaque in `window`, `exterior`, `platform`!)
    // Plus O(1) interior furniture culling (0 shader recompiles!) in `exterior` mode and on non-active enclosed cars.
    const activeCar = this.getCarriageById(opts.activeCarriage)
    for (const car of this.carriages) {
      const showDetailedInterior =
        opts.cameraMode !== 'exterior' && car === activeCar
      const showCurtains =
        (opts.cameraMode === 'window' || opts.cameraMode === 'cabin') && car === activeCar
      if (car.interiorGroup) {
        car.interiorGroup.visible = showDetailedInterior
      }
      if (car.propsRoot) {
        car.propsRoot.visible = showCurtains
      }
      for (let ci = 0; ci < car.curtainPanels.length; ci++) {
        car.curtainPanels[ci].mesh.visible = showCurtains
      }
      for (let ii = 0; ii < car.interiorOnlyMeshes.length; ii++) {
        car.interiorOnlyMeshes[ii].visible = showDetailedInterior
      }

      let targetRoof = 1.0
      let targetWallL = 1.0
      let targetWallR = 1.0

      if (opts.cameraMode === 'cabin' && car === activeCar) {
        targetRoof = 0.0
        car.root.updateMatrixWorld()
        this.tmpLocalCam.copy(opts.cameraWorldPos)
        car.root.worldToLocal(this.tmpLocalCam)
        // Fade whichever side wall faces the orbiting camera so the far interior wall + moving scenery remain framed!
        if (this.tmpLocalCam.x >= 0) {
          targetWallL = 0.0
          targetWallR = 1.0
        } else {
          targetWallL = 1.0
          targetWallR = 0.0
        }
      }

      applyCutawayOpacityState(car.cutawayNodes.roof, car.cutawayUniforms.roof, targetRoof, dt)
      applyCutawayOpacityState(car.cutawayNodes.wallLeft, car.cutawayUniforms.wallLeft, targetWallL, dt)
      applyCutawayOpacityState(car.cutawayNodes.wallRight, car.cutawayUniforms.wallRight, targetWallR, dt)
      if (car.cutawayNodes.windowLeft) {
        car.cutawayNodes.windowLeft.visible = car.cutawayUniforms.wallLeft.value > 0.05
      }
      if (car.cutawayNodes.windowRight) {
        car.cutawayNodes.windowRight.visible = car.cutawayUniforms.wallRight.value > 0.05
      }

      // Modulate permanently mounted interior PointLights inversely with exterior luminance (zero runtime add/remove!)
      const interiorWeight = opts.cameraMode === 'window' || opts.cameraMode === 'cabin' ? 1.0 : 0.72
      const nightLampBoost = THREE.MathUtils.lerp(1.75, 0.82, THREE.MathUtils.clamp(extLum, 0, 1))
      const lampIntensity = opts.cabinLampsOn ? 2.25 * interiorWeight * nightLampBoost : 0.0
      for (const l of car.interiorLights) {
        l.intensity = lampIntensity
      }
      if (car.stoveLight) {
        const flicker = 0.88 + 0.12 * Math.sin(elapsed * 7.5)
        const hearthBoost = THREE.MathUtils.lerp(1.42, 0.92, THREE.MathUtils.clamp(extLum, 0, 1))
        car.stoveLight.intensity = opts.stoveLit ? 2.2 * flicker * interiorWeight * hearthBoost : 0.0
      }
    }
  }

  public getCutawayDiagnostics(activeId: CarriageId): {
    roofOpacity: number
    wallLeftOpacity: number
    wallRightOpacity: number
    allExteriorOpaque: boolean
    interiorLightCount: number
    minLightFloorClearanceM: number
  } {
    const car = this.getCarriageById(activeId)
    let allOpaque = true
    for (const node of [car.cutawayNodes.roof, car.cutawayNodes.wallLeft, car.cutawayNodes.wallRight]) {
      if (!node || !node.visible) continue
      node.traverse((c) => {
        if (c instanceof THREE.Mesh && c.material) {
          const m = c.material as THREE.MeshStandardNodeMaterial
          if (!m.userData?.alwaysTransparent && m.transparent) {
            allOpaque = false
          }
        }
      })
    }

    let lightCount = 0
    let minClearance = Number.POSITIVE_INFINITY
    for (const c of this.carriages) {
      for (const l of c.interiorLights) {
        lightCount++
        minClearance = Math.min(minClearance, l.position.y - l.distance)
      }
      if (c.stoveLight) {
        lightCount++
        minClearance = Math.min(minClearance, c.stoveLight.position.y - c.stoveLight.distance)
      }
    }

    return {
      roofOpacity: car.cutawayUniforms.roof.value,
      wallLeftOpacity: car.cutawayUniforms.wallLeft.value,
      wallRightOpacity: car.cutawayUniforms.wallRight.value,
      allExteriorOpaque: allOpaque,
      interiorLightCount: lightCount,
      minLightFloorClearanceM: Math.round(minClearance * 1000) / 1000
    }
  }

  public dispose(): void {
    disposeObject3D(this.group)
  }
}
