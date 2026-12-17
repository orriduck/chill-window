import * as THREE from 'three/webgpu'
import { isConsistReversedAtS } from '../world/terminus'
import type { CameraMode, CarriageId, StationPhase, WeatherPreset } from '../store/trainStore'
import type { AssetRegistry } from '../core/Assets'
import { disposeObject3D } from '../core/disposeUtils'
import { WorldSpline } from '../world/WorldSpline'
import {
  BOGIE_OFFSET_Z,
  CARRIAGE_LENGTH_M,
  CARRIAGE_PITCH_M,
  WHEEL_RADIUS_M,
  buildDeluxeSuiteCar,
  buildDiningBistroCar,
  buildLocomotive,
  buildPanoramaLoungeCar,
  buildRearLocomotive,
  buildSleeperBerthCar,
  extractInstancedCoachExteriorParts,
  type BuiltCarriage,
  type CarriageSeatPose,
  type InstancedCoachExteriorPart
} from './CarriageBuilder'
import { TrainMaterialPalette, applyCutawayOpacityState } from './TrainMaterials'
import { CABIN_REFLECTION_LAYER, loadCabinLightBake } from './cabinLight'
import type { CabinPropId } from './cabinThemes'
import { updateCabinPropsAnimation } from './cabinProps'
import type { SbbPidRouteState } from './SbbPidDisplay'
import type { LodState } from '../engine/RenderFoundation'
import {
  resolveExteriorLodDecision,
  type ExteriorLodTier
} from '../train-exterior/ExteriorLodPolicy'
import type { TrainModelId } from '../rolling-stock/TrainModelSpec'

export const CAR_COUNT = 16
export const CONSIST_TOTAL_LENGTH_M = (CAR_COUNT - 1) * CARRIAGE_PITCH_M + CARRIAGE_LENGTH_M

export type ConsistCarKind =
  | 'loco'
  | 'rear-loco'
  | 'lounge'
  | 'salon'
  | 'sleeper'
  | 'deluxe'
  | 'bistro'
  | 'conservatory'

export interface ConsistCarSpec {
  index: number // 0..15
  carNumber: number // 1..16
  kind: ConsistCarKind
  label: string
  selectableId: CarriageId | null
}

/**
 * 16-Car Authentic Double-Ended SBB Giruno Global Express Consist (~301 m long):
 * Car 01 (index 0):  Lead SBB Giruno Aerodynamic Power Car (`locomotive.glb`)
 * Car 02 (index 1):  SBB Giruno 1st Class Saloon (`lounge` — hero anchor at s = trainS)
 * Car 03 (index 2):  SBB Giruno 1st Class Quiet Coach
 * Car 04 (index 3):  Nightjet Sleeper & Mini Cabins (`sleeper`)
 * Car 05–06:         Nightjet Sleeper & Couchette Coaches
 * Car 07 (index 6):  SBB Giruno Restaurant / Speisewagen (`bistro`, bold SBB Signal Red exterior window band!)
 * Car 08–15:         SBB Giruno 2nd Class & Family Coaches
 * Car 16 (index 15): Mirrored Rear SBB Giruno Aerodynamic Power Car (`locomotive.glb` rotated 180 deg + red LED tail-lights)
 */
export const CONSIST_MANIFEST: readonly ConsistCarSpec[] = [
  { index: 0, carNumber: 1, kind: 'loco', label: 'Car 01 · Lead SBB Giruno Power Car', selectableId: null },
  { index: 1, carNumber: 2, kind: 'lounge', label: 'Car 02 · 1st Class', selectableId: 'lounge' },
  { index: 2, carNumber: 3, kind: 'salon', label: 'Car 03 · 1st Class Quiet Zone', selectableId: null },
  { index: 3, carNumber: 4, kind: 'sleeper', label: 'Car 04 · Nightjet Sleeper', selectableId: 'sleeper' },
  { index: 4, carNumber: 5, kind: 'deluxe', label: 'Car 05 · Deluxe Suite', selectableId: 'deluxe' },
  { index: 5, carNumber: 6, kind: 'sleeper', label: 'Car 06 · Nightjet Sleeper C', selectableId: null },
  { index: 6, carNumber: 7, kind: 'bistro', label: 'Car 07 · SBB Restaurant', selectableId: 'bistro' },
  { index: 7, carNumber: 8, kind: 'conservatory', label: 'Car 08 · 2nd Class Saloon A', selectableId: null },
  { index: 8, carNumber: 9, kind: 'salon', label: 'Car 09 · 2nd Class Saloon B', selectableId: null },
  { index: 9, carNumber: 10, kind: 'salon', label: 'Car 10 · 2nd Class Saloon C', selectableId: null },
  { index: 10, carNumber: 11, kind: 'salon', label: 'Car 11 · 2nd Class Saloon D', selectableId: null },
  { index: 11, carNumber: 12, kind: 'salon', label: 'Car 12 · Family Zone', selectableId: null },
  { index: 12, carNumber: 13, kind: 'salon', label: 'Car 13 · 2nd Class Saloon E', selectableId: null },
  { index: 13, carNumber: 14, kind: 'salon', label: 'Car 14 · 2nd Class Saloon F', selectableId: null },
  { index: 14, carNumber: 15, kind: 'salon', label: 'Car 15 · 2nd Class Saloon G', selectableId: null },
  { index: 15, carNumber: 16, kind: 'rear-loco', label: 'Car 16 · Rear SBB Giruno Power Car', selectableId: null }
] as const

export const SELECTABLE_CAR_INDICES: Record<CarriageId, number> = {
  lounge: 1,
  sleeper: 3,
  deluxe: 4,
  bistro: 6
}

export interface ConsistMetrics {
  carCount: number
  totalLengthM: number
  instancedCoachCount: number
  instancedPoolDrawCalls: number
  activeCarIndex: number
  modelId: TrainModelId
  exteriorLodTier: ExteriorLodTier
}

export interface ConsistVisualOptions {
  dt: number
  elapsed: number
  speedMs: number
  accelerationMs2: number
  daylightFactor: number
  exteriorLuminance?: number
  wetness?: number
  tunnelFactor?: number
  weather: WeatherPreset
  skyHorizon: THREE.Color
  cameraMode: CameraMode
  cameraWorldPos: THREE.Vector3
  camera?: THREE.Camera
  lodState?: LodState
  activeCarriage: CarriageId
  cabinLampsOn: boolean
  stoveLit: boolean
  curtainsClosed: boolean
  berthCurtainsClosed?: boolean
  compartmentDoorOpen?: boolean
  enabledProps?: ReadonlySet<CabinPropId>
  radioPlaying?: boolean
  stationPhase?: StationPhase
  stationPlatformSide?: 1 | -1
  doorsCommandOpen?: boolean
  pidRoute?: SbbPidRouteState
}

const CABIN_SUN_PATCH_GAIN = 2.4

const MAX_INSTANCED_COACHES = CAR_COUNT - 2 // Cars 1..14 (14 passenger coaches)

export class TrainConsist {
  public readonly group = new THREE.Group()
  public readonly palette: TrainMaterialPalette
  /** Hero built carriages: [Car 0 Loco, Car 1 Lounge, Car 3 Sleeper, Car 6 Bistro, Car 15 Tail] */
  public readonly carriages: readonly BuiltCarriage[]
  private readonly heroByCarIndex = new Map<number, BuiltCarriage>()
  private readonly activeInteriorLightRig = new THREE.Group()
  private readonly locoHeadlightRig = new THREE.Group()
  private readonly rigLampA = new THREE.PointLight(0xffcb82, 0, 2.42, 1.8)
  private readonly rigLampB = new THREE.PointLight(0xffcb82, 0, 2.42, 1.8)
  private readonly rigStoveLight = new THREE.PointLight(0xff7828, 0, 1.55, 2.0)
  private readonly selectableCars: Record<CarriageId, BuiltCarriage>
  private sunDirWorld: THREE.Vector3 | null = null
  private sunLight: THREE.DirectionalLight | null = null
  private loadedBakeCar: BuiltCarriage | null = null
  private activeHero: BuiltCarriage | null = null
  private interiorViewActive = false
  private cabinLampsOn = false
  private readonly cabinCamLocal = new THREE.Vector3()
  private readonly cabinInvQuat = new THREE.Quaternion()
  private readonly reflectionCamera: THREE.CubeCamera
  private reflectionKey = ''
  private reflectionFace = -1
  private lastReflectionCaptureS = -1e9

  /** Arc-length offsets of all 16 cars relative to `trainS` (trainS = Car 1 Lounge center!) */
  public readonly carArcOffsets: readonly number[] = Array.from(
    { length: CAR_COUNT },
    (_, i) => CARRIAGE_PITCH_M * (1 - i)
  )

  /** True after an odd number of terminus reversals: Car 16 leads and every car faces against the direction of travel. */
  public reversed = false

  /** Route distance of car `index` when the lead car is at `trainS`; reversed, the order flips (Car 16 at `trainS`). */
  public carArcS(trainS: number, index: number, reversed = this.reversed): number {
    return reversed ? trainS - (CAR_COUNT - 1) * CARRIAGE_PITCH_M - this.carArcOffsets[index] : trainS + this.carArcOffsets[index]
  }

  // GPU-Instanced Exterior Pool for all non-active passenger coaches (Cars 1..14), full GLB at every distance
  private readonly instancedExteriorGroup = new THREE.Group()
  private readonly instancedParts: InstancedCoachExteriorPart[]
  private readonly instancedMeshes: THREE.InstancedMesh[] = []
  private lastInstancedCount = 0
  private lastActiveCarIndex = SELECTABLE_CAR_INDICES.lounge
  private lastExteriorLodTier: ExteriorLodTier = 'LOD0'
  private readonly modelId: TrainModelId = 'sbb-giruno-rabe501'
  private readonly coachFrustum = new THREE.Frustum()
  private readonly coachProjScreen = new THREE.Matrix4()
  private readonly coachSphere = new THREE.Sphere()

  // Pre-allocated per-car 3D spline articulation state (16 cars, zero GC per frame!)
  private readonly carPositions: THREE.Vector3[] = Array.from(
    { length: CAR_COUNT },
    () => new THREE.Vector3()
  )
  private readonly carQuaternions: THREE.Quaternion[] = Array.from(
    { length: CAR_COUNT },
    () => new THREE.Quaternion()
  )
  private readonly carMatrices: THREE.Matrix4[] = Array.from(
    { length: CAR_COUNT },
    () => new THREE.Matrix4()
  )

  private wheelAngle = 0
  private curtainProgress = 0
  private berthCurtainProgress = 0
  private compartmentDoorProgress = 0
  private doorOpenProgress = 0
  private lastDoorPlatformSide: 1 | -1 = 1
  private brakePitchRad = 0
  private teaSteamTimer = 0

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
  private readonly tmpScaleOne = new THREE.Vector3(1, 1, 1)

  constructor(assets?: AssetRegistry | null) {
    this.group.name = 'TrainConsist_16CarExpress'
    this.palette = new TrainMaterialPalette()

    const loco = buildLocomotive(this.palette, assets)
    const lounge = buildPanoramaLoungeCar(this.palette, assets)
    const sleeper = buildSleeperBerthCar(this.palette, assets)
    const deluxe = buildDeluxeSuiteCar(this.palette, assets)
    const bistro = buildDiningBistroCar(this.palette, assets)
    const rearLoco = buildRearLocomotive(this.palette, assets)

    this.carriages = [loco, lounge, sleeper, deluxe, bistro, rearLoco]
    this.heroByCarIndex.set(0, loco)
    this.heroByCarIndex.set(SELECTABLE_CAR_INDICES.lounge, lounge)
    this.heroByCarIndex.set(SELECTABLE_CAR_INDICES.sleeper, sleeper)
    this.heroByCarIndex.set(SELECTABLE_CAR_INDICES.deluxe, deluxe)
    this.heroByCarIndex.set(SELECTABLE_CAR_INDICES.bistro, bistro)
    this.heroByCarIndex.set(CAR_COUNT - 1, rearLoco)

    this.selectableCars = {
      lounge,
      sleeper,
      deluxe,
      bistro
    }

    // Detach per-car descriptor PointLights from `car.root` and drive ALL interior lighting through a
    // SINGLE permanent 3-light rig (`rigLampA`, `rigLampB`, `rigStoveLight`) on `this.group`:
    // 1. Fixed light count = 3 (vs 9!) -> slashes WebGPU PBR fragment shader light loop cost by 3x!
    // 2. Always visible = true -> ZERO WebGPU LightsNode shader recompilations on mode/carriage switch!
    this.activeInteriorLightRig.name = 'ActiveCarriageInteriorLightRig'
    this.activeInteriorLightRig.add(this.rigLampA, this.rigLampB, this.rigStoveLight)
    this.group.add(this.activeInteriorLightRig)
    for (const l of [this.rigLampA, this.rigLampB, this.rigStoveLight]) l.layers.enable(CABIN_REFLECTION_LAYER)

    this.reflectionCamera = new THREE.CubeCamera(0.04, 20, this.palette.shared.cabin.reflectionTarget)
    for (const cam of this.reflectionCamera.children) cam.layers.set(CABIN_REFLECTION_LAYER)
    for (const car of [lounge, sleeper, deluxe, bistro]) {
      if (!car.cabinLightBake) continue
      car.root.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        const m = Array.isArray(o.material) ? o.material[0] : o.material
        if (!m || m.userData?.samplesCabinReflection || m.blending === THREE.AdditiveBlending) return
        o.layers.enable(CABIN_REFLECTION_LAYER)
      })
    }

    // Keep locomotive SpotLight permanently mounted on an always-visible rig on `this.group`
    // so frustum-culling `loco.root` in interior views NEVER toggles LightsNode or triggers
    // full-scene WebGPU shader pipeline recompilations!
    this.locoHeadlightRig.name = 'LocoHeadlightRig'
    if (loco.headlightSpot) {
      loco.headlightSpot.removeFromParent()
      loco.headlightSpot.target.removeFromParent()
      this.locoHeadlightRig.add(loco.headlightSpot, loco.headlightSpot.target)
    }
    this.group.add(this.locoHeadlightRig)

    for (const car of this.carriages) {
      for (const l of car.interiorLights) {
        l.removeFromParent()
      }
      if (car.stoveLight) {
        car.stoveLight.removeFromParent()
      }
      this.group.add(car.root)
    }

    // Build GPU-Instanced Exterior Pools for all 14 intermediate passenger coaches (Cars 1..14)
    this.instancedExteriorGroup.name = 'InstancedPassengerCoaches'
    this.instancedParts = extractInstancedCoachExteriorParts(this.palette, assets)
    for (const part of this.instancedParts) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, MAX_INSTANCED_COACHES)
      im.name = part.name
      im.count = 0
      im.frustumCulled = false
      im.castShadow = part.castShadow
      im.receiveShadow = part.receiveShadow
      this.instancedMeshes.push(im)
      this.instancedExteriorGroup.add(im)
    }
    this.group.add(this.instancedExteriorGroup)
  }

  public isUsingBlenderAssets(): boolean {
    return this.carriages.every((c) => c.usingBlenderAssets)
  }

  public getCarCount(): number {
    return CAR_COUNT
  }

  public getConsistMetrics(): ConsistMetrics {
    return {
      carCount: CAR_COUNT,
      totalLengthM: Math.round(CONSIST_TOTAL_LENGTH_M * 100) / 100,
      instancedCoachCount: this.lastInstancedCount,
      instancedPoolDrawCalls: this.instancedMeshes.length,
      activeCarIndex: this.lastActiveCarIndex,
      modelId: this.modelId,
      exteriorLodTier: this.lastExteriorLodTier
    }
  }

  public getCarWorldPose(index: number): {
    index: number
    position: THREE.Vector3
    quaternion: THREE.Quaternion
    matrix: THREE.Matrix4
  } {
    const safe = Math.max(0, Math.min(CAR_COUNT - 1, Math.floor(index)))
    return {
      index: safe,
      position: this.carPositions[safe].clone(),
      quaternion: this.carQuaternions[safe].clone(),
      matrix: this.carMatrices[safe].clone()
    }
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

  /** Trigger a fresh rising steam puff ritual from the tea/coffee service */
  public triggerTeaSteamRitual(): void {
    this.teaSteamTimer = 6.5
    this.palette.shared.uSteamBoost.value = 1.0
  }

  /** Trigger a subtle tactile spring-bounce pulse on a clicked cozy cabin prop */
  public pulseCabinProp(carriage: CarriageId | string, propId: CabinPropId): void {
    const car = this.getCarriageById(carriage)
    for (const p of car.mountedProps) {
      if (p.id === propId) {
        p.velocity = Math.max(p.velocity, 2.8)
      }
    }
  }

  public resolveCarriageId(id: CarriageId | string): CarriageId {
    if (id === 'sleeper') return 'sleeper'
    if (id === 'deluxe') return 'deluxe'
    if (id === 'bistro' || id === 'cafe') return 'bistro'
    return 'lounge'
  }

  public getCarriageIndex(id: CarriageId | string): number {
    return SELECTABLE_CAR_INDICES[this.resolveCarriageId(id)]
  }

  public getCarriageById(id: CarriageId | string): BuiltCarriage {
    return this.selectableCars[this.resolveCarriageId(id)]
  }

  public getActiveCarriageRoot(id: CarriageId | string): THREE.Group {
    return this.getCarriageById(id).root
  }

  public getCarriageSeats(id: CarriageId | string): readonly CarriageSeatPose[] {
    return this.getCarriageById(id).seatPoses
  }

  public getActiveCarriageWorldPose(
    id: CarriageId,
    seatIndex = 0
  ): {
    eye: THREE.Vector3
    look: THREE.Vector3
    cabinCenter: THREE.Vector3
    carPos: THREE.Vector3
    carQuat: THREE.Quaternion
    seat: CarriageSeatPose
  } {
    const car = this.getCarriageById(id)
    const seats = car.seatPoses
    const safeSeatIdx = seats.length > 0 ? ((Math.floor(seatIndex) % seats.length) + seats.length) % seats.length : 0
    const seat = seats[safeSeatIdx] ?? {
      id: 'default',
      label: 'Window Seat',
      side: 'left' as const,
      eye: car.windowPose.eye,
      look: car.windowPose.look
    }
    car.root.updateMatrixWorld(true)
    const eye = seat.eye.clone().applyMatrix4(car.root.matrixWorld)
    const look = seat.look.clone().applyMatrix4(car.root.matrixWorld)
    const cabinCenter = car.cabinCenter.clone().applyMatrix4(car.root.matrixWorld)
    return {
      eye,
      look,
      cabinCenter,
      carPos: car.root.position.clone(),
      carQuat: car.root.quaternion.clone(),
      seat
    }
  }

  /**
   * Align all 16 carriages independently bogie-by-bogie along `WorldSpline(trainS)` with realistic
   * curve yaw/pitch/cant, speed-scaled rail sway, braking pitch nod, GPU-instanced exterior batching
   * for non-active coaches, dynamic cutaway on the active carriage, and unified lighting.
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

    // 1. Independently articulate ALL 16 cars bogie-by-bogie along the continuous 3D railway spline
    this.reversed = isConsistReversedAtS(trainS)
    const bogieSign = this.reversed ? -1 : 1
    for (let i = 0; i < CAR_COUNT; i++) {
      const carS = this.carArcS(trainS, i)
      const sFront = spline.sampleLocal(carS + BOGIE_OFFSET_Z * bogieSign)
      const sRear = spline.sampleLocal(carS - BOGIE_OFFSET_Z * bogieSign)

      this.tmpFront.copy(sFront.pos)
      this.tmpRear.copy(sRear.pos)
      this.tmpCenter.addVectors(this.tmpFront, this.tmpRear).multiplyScalar(0.5)
      this.tmpForward.subVectors(this.tmpFront, this.tmpRear).normalize()

      this.tmpUp.addVectors(sFront.up, sRear.up).normalize()
      this.tmpLeft.crossVectors(this.tmpUp, this.tmpForward).normalize()
      this.tmpUp.crossVectors(this.tmpForward, this.tmpLeft).normalize()

      this.tmpBasis.makeBasis(this.tmpLeft, this.tmpUp, this.tmpForward)
      const pos = this.carPositions[i]
      const quat = this.carQuaternions[i]
      pos.copy(this.tmpCenter)
      quat.setFromRotationMatrix(this.tmpBasis)

      // Gentle speed-proportional lateral sway & silky Swiss/Nordic express air-suspension micro-cadence
      const swayPhase = elapsed * (1.45 + speedRatio * 1.15) + i * 0.78
      const swayRoll = Math.sin(swayPhase) * 0.0036 * speedRatio
      this.tmpSwayQuat.setFromAxisAngle(this.tmpZAxis, swayRoll)
      quat.multiply(this.tmpSwayQuat)

      if (Math.abs(this.brakePitchRad) > 1e-4) {
        this.tmpPitchQuat.setFromAxisAngle(this.tmpXAxis, this.brakePitchRad)
        quat.multiply(this.tmpPitchQuat)
      }

      this.carMatrices[i].compose(pos, quat, this.tmpScaleOne)

      const hero = this.heroByCarIndex.get(i)
      if (hero) {
        hero.root.position.copy(pos)
        hero.root.quaternion.copy(quat)
        const wheelSign = (hero.role === 'rear-loco' ? -1 : 1) * bogieSign
        for (let w = 0; w < hero.wheelPivots.length; w++) {
          hero.wheelPivots[w].rotation.x = this.wheelAngle * wheelSign
        }
      }
    }

    // 2. Mount full detailed Blender interior ONLY on the active selectable car in `window` / `cabin` modes;
    //    frustum-cull all other passenger coaches (Cars 1..14); every drawn coach is the full Blender GLB.
    const resolvedId = this.resolveCarriageId(opts.activeCarriage)
    const activeCarIndex = SELECTABLE_CAR_INDICES[resolvedId]
    this.lastActiveCarIndex = activeCarIndex
    const isInteriorView = opts.cameraMode === 'window'

    // Animate platform-side sliding plug doors on the active hero carriage during station dwell!
    const targetDoorsOpen = opts.doorsCommandOpen ? 1.0 : 0.0
    if (
      (opts.stationPlatformSide === 1 || opts.stationPlatformSide === -1) &&
      (opts.stationPhase === 'dwelling' || this.doorOpenProgress <= 0.01)
    ) {
      this.lastDoorPlatformSide = opts.stationPlatformSide
    }
    if (dt <= 0) {
      this.doorOpenProgress = targetDoorsOpen
    } else {
      const doorAlpha = 1 - Math.exp(-5.0 * Math.min(dt, 0.1))
      this.doorOpenProgress = THREE.MathUtils.lerp(this.doorOpenProgress, targetDoorsOpen, doorAlpha)
      if (Math.abs(this.doorOpenProgress - targetDoorsOpen) < 0.004) {
        this.doorOpenProgress = targetDoorsOpen
      }
    }
    // Only mount detailed hero shell for animated sliding plug doors in close-up `platform` view (keeps distant `exterior` draw calls lean!)
    const mountHeroForOpenDoors = this.doorOpenProgress > 0.01 && opts.cameraMode === 'platform'
    // When Car 04 (`sleeper`) or Car 05 (`deluxe`) is explicitly selected in `exterior` view, mount its dedicated hero shell
    // so authentic sleeper/deluxe window patterns & warm interior suite glow render cleanly with ZERO impact on Platform/Car 02 views!
    const mountHeroForSleeperExterior =
      opts.cameraMode === 'exterior' &&
      (activeCarIndex === SELECTABLE_CAR_INDICES.sleeper || activeCarIndex === SELECTABLE_CAR_INDICES.deluxe)

    const useFrustum = Boolean(opts.camera)
    if (opts.camera) {
      opts.camera.updateMatrixWorld()
      this.coachProjScreen.multiplyMatrices(opts.camera.projectionMatrix, opts.camera.matrixWorldInverse)
      this.coachFrustum.setFromProjectionMatrix(this.coachProjScreen)
    }
    const camPos = opts.cameraWorldPos
    const lodDecision = opts.lodState
      ? resolveExteriorLodDecision(opts.lodState, opts.cameraMode)
      : null
    this.lastExteriorLodTier = lodDecision?.tier ?? (isInteriorView ? 'LOD0' : 'LOD1')

    // In `exterior` and `platform` views, render the mirrored rear Giruno power car whenever it is in frustum
    const tailPos = this.carPositions[CAR_COUNT - 1]
    let rearLocoInFrustum = true
    if (useFrustum) {
      this.coachSphere.center.set(tailPos.x, tailPos.y + 2.1, tailPos.z)
      this.coachSphere.radius = 12.5
      rearLocoInFrustum = this.coachFrustum.intersectsSphere(this.coachSphere)
    }
    const showRearLoco = (opts.cameraMode === 'exterior' || opts.cameraMode === 'platform') && rearLocoInFrustum

    let totalInstancedLogical = 0
    let nearInstCount = 0
    for (let i = 1; i <= CAR_COUNT - 2; i++) {
      // Skip the active intermediate hero car when its detailed/animated shell is mounted!
      if ((isInteriorView || mountHeroForOpenDoors || mountHeroForSleeperExterior) && i === activeCarIndex) continue
      totalInstancedLogical++

      const cp = this.carPositions[i]
      const dx = cp.x - camPos.x
      const dy = cp.y + 2.1 - camPos.y
      const dz = cp.z - camPos.z
      const distSq = dx * dx + dy * dy + dz * dz

      if (useFrustum) {
        this.coachSphere.center.set(cp.x, cp.y + 2.1, cp.z)
        this.coachSphere.radius = isInteriorView ? 8.2 : 12.5
        if (!this.coachFrustum.intersectsSphere(this.coachSphere)) {
          // Keep adjacent coach within 32m only if in exterior/platform shadow range; in window/cabin cull fully!
          if (isInteriorView || distSq > 34 * 34) continue
        }
      }

      const m = this.carMatrices[i]
      for (let p = 0; p < this.instancedMeshes.length; p++) {
        this.instancedMeshes[p].setMatrixAt(nearInstCount, m)
      }
      nearInstCount++
    }
    this.lastInstancedCount = totalInstancedLogical
    for (let p = 0; p < this.instancedMeshes.length; p++) {
      const im = this.instancedMeshes[p]
      im.count = nearInstCount
      im.visible = nearInstCount > 0
      if (nearInstCount > 0) im.instanceMatrix.needsUpdate = true
    }

    // 3. Update shared TSL uniforms (separate crystal-clear interior glass vs glowing exterior windows!)
    this.palette.shared.uTime.value = elapsed
    this.palette.shared.uDaylight.value = opts.daylightFactor
    this.palette.shared.uSkyHorizon.value.copy(opts.skyHorizon)
    this.palette.shared.uIsInteriorView.value = opts.cameraMode === 'window' ? 1.0 : 0.0
    const liveTunnel = opts.tunnelFactor ?? 0.0
    const tunnelClearMask = 1.0 - THREE.MathUtils.smoothstep(liveTunnel, 0.20, 0.35)
    this.palette.shared.uTunnelGlassMask.value = tunnelClearMask

    const extLum = opts.exteriorLuminance ?? opts.daylightFactor
    const cozinessBoost = THREE.MathUtils.lerp(1.42, 0.86, THREE.MathUtils.clamp(extLum, 0, 1))
    const targetInteriorGlow = opts.cabinLampsOn ? cozinessBoost : 0.08
    this.palette.shared.uInteriorGlow.value = THREE.MathUtils.lerp(
      this.palette.shared.uInteriorGlow.value,
      targetInteriorGlow,
      dt > 0 ? Math.min(1, dt * 6.0) : 1
    )
    const targetStove = opts.stoveLit
      ? THREE.MathUtils.lerp(1.35, 0.92, THREE.MathUtils.clamp(extLum, 0, 1))
      : 0.0
    this.palette.shared.uStoveGlow.value = THREE.MathUtils.lerp(
      this.palette.shared.uStoveGlow.value,
      targetStove,
      dt > 0 ? Math.min(1, dt * 5.0) : 1
    )

    if (this.teaSteamTimer > 0) {
      this.teaSteamTimer = Math.max(0, this.teaSteamTimer - dt)
    }
    const steamTarget = this.teaSteamTimer > 0 ? Math.min(1, this.teaSteamTimer / 1.5) : 0
    this.palette.shared.uSteamBoost.value = THREE.MathUtils.lerp(
      this.palette.shared.uSteamBoost.value,
      steamTarget,
      dt > 0 ? Math.min(1, dt * 4.5) : 1
    )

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
    const targetSnowFlecks = opts.weather === 'snow' ? 1.0 : 0.0
    const targetRainGlass = opts.weather === 'rain' ? 1.0 : 0.0
    this.palette.shared.uSnowFlecks.value = THREE.MathUtils.lerp(
      this.palette.shared.uSnowFlecks.value,
      targetSnowFlecks,
      dt > 0 ? Math.min(1, dt * 3.0) : 1
    )
    this.palette.shared.uRainGlass.value = THREE.MathUtils.lerp(
      this.palette.shared.uRainGlass.value,
      targetRainGlass,
      dt > 0 ? Math.min(1, dt * 3.0) : 1
    )
    const sunbeamTarget =
      THREE.MathUtils.clamp((opts.daylightFactor - 0.18) / 0.62, 0, 1) *
      (opts.weather === 'rain' ? 0.25 : opts.weather === 'mist' ? 0.55 : 1.0)
    this.palette.shared.uSunbeamStrength.value = THREE.MathUtils.lerp(
      this.palette.shared.uSunbeamStrength.value,
      sunbeamTarget,
      dt > 0 ? Math.min(1, dt * 3.0) : 1
    )

    // Dusk/night/rain/tunnel locomotive headlamps & volumetric cones
    const duskBoost = THREE.MathUtils.clamp((0.62 - extLum) / 0.44, 0, 1)
    const mistBoost =
      opts.weather === 'mist' || opts.weather === 'snow' || opts.weather === 'rain' ? 1.28 : 1.0
    const beamTarget = duskBoost * 0.30 * mistBoost
    this.palette.shared.uHeadlightBeam.value = THREE.MathUtils.lerp(
      this.palette.shared.uHeadlightBeam.value,
      beamTarget,
      Math.min(1, dt * 4.0)
    )
    const loco = this.carriages[0]
    this.locoHeadlightRig.position.copy(loco.root.position)
    this.locoHeadlightRig.quaternion.copy(loco.root.quaternion)
    if (loco.headlightSpot) {
      loco.headlightSpot.intensity = duskBoost * 24.0
    }
    const showBeams = this.palette.shared.uHeadlightBeam.value > 0.01
    for (const cone of loco.headlightCones) {
      cone.visible = showBeams
    }

    // Animate window shades open <-> closed
    const targetCurtain = opts.curtainsClosed ? 1.0 : 0.0
    this.curtainProgress =
      dt > 0
        ? THREE.MathUtils.lerp(this.curtainProgress, targetCurtain, Math.min(1, dt * 5.5))
        : targetCurtain

    // Animate berth privacy curtains open <-> closed (Car 04 & Car 05)
    const targetBerthCurtain = opts.berthCurtainsClosed ? 1.0 : 0.0
    this.berthCurtainProgress =
      dt > 0
        ? THREE.MathUtils.lerp(this.berthCurtainProgress, targetBerthCurtain, Math.min(1, dt * 6.0))
        : targetBerthCurtain

    // Animate interior compartment sliding doors closed <-> open (Car 04 & Car 05)
    const targetCompDoor = opts.compartmentDoorOpen ? 1.0 : 0.0
    this.compartmentDoorProgress =
      dt > 0
        ? THREE.MathUtils.lerp(this.compartmentDoorProgress, targetCompDoor, Math.min(1, dt * 5.2))
        : targetCompDoor

    for (const car of this.carriages) {
      for (const cp of car.curtainPanels) {
        if (cp.topDown) {
          cp.mesh.scale.y = THREE.MathUtils.lerp(cp.openScaleZ, cp.closedScaleZ, this.curtainProgress)
        } else {
          cp.mesh.position.z = THREE.MathUtils.lerp(cp.openX, cp.closedX, this.curtainProgress)
          cp.mesh.scale.z = THREE.MathUtils.lerp(cp.openScaleZ, cp.closedScaleZ, this.curtainProgress)
        }
      }
      for (const bc of car.berthCurtainPanels) {
        bc.mesh.scale.z = THREE.MathUtils.lerp(bc.openScaleZ, bc.closedScaleZ, this.berthCurtainProgress)
        bc.mesh.scale.x = THREE.MathUtils.lerp(bc.openPleatScaleX, bc.closedPleatScaleX, this.berthCurtainProgress)
      }
      const dp = this.compartmentDoorProgress
      const kickFactor = Math.min(1, dp * 3.5)
      const slideFactor = Math.max(0, (dp - 0.12) / 0.88)
      for (const door of car.compartmentDoors) {
        for (const leaf of door.leaves) {
          leaf.group.position.x = leaf.baseX + leaf.kickX * kickFactor
          leaf.group.position.z = leaf.baseZ + leaf.slideZ * slideFactor
        }
      }
    }

    // 4. Visibility, Cutaway & Interior Lighting Discipline across all Hero Carriages
    const activeCar = this.selectableCars[resolvedId]
    const hideLocoWheels = opts.cameraMode === 'platform' || isInteriorView
    const headPos = this.carPositions[0]
    let frontLocoInFrustum = true
    if (isInteriorView && useFrustum) {
      this.coachSphere.center.set(headPos.x, headPos.y + 2.1, headPos.z)
      this.coachSphere.radius = 13.5
      frontLocoInFrustum = this.coachFrustum.intersectsSphere(this.coachSphere)
    }
    for (const [carIdx, car] of this.heroByCarIndex.entries()) {
      if (carIdx === 0) {
        car.root.visible = !isInteriorView || frontLocoInFrustum
        for (let wi = 0; wi < car.wheelPivots.length; wi++) {
          car.wheelPivots[wi].visible = !hideLocoWheels
        }
        continue
      }
      if (carIdx === CAR_COUNT - 1) {
        car.root.visible = showRearLoco
        for (let wi = 0; wi < car.wheelPivots.length; wi++) {
          car.wheelPivots[wi].visible = !hideLocoWheels
        }
        continue
      }

      const isSelected = car === activeCar

      // Intermediate hero cars (`lounge`, `sleeper`, `bistro`) mount their shell when active in `window`/`cabin`,
      // when their platform-side sliding plug doors are animated open in close-up `platform` view,
      // OR when Car 04 (`sleeper`) is selected in `exterior` view to showcase `coach-sleeper.glb`'s double-row windows!
      const isPlatformDoorHeroOnly = !isInteriorView && mountHeroForOpenDoors && isSelected
      car.root.visible = (isInteriorView || mountHeroForOpenDoors || mountHeroForSleeperExterior) && isSelected

      // In interior views (`window`/`cabin`) wheels sit underneath the solid carriage floor; in `platform` view
      // they sit occluded behind the 0.96m concrete platform wall. Skipping them saves ~12 draw calls cleanly!
      for (let wi = 0; wi < car.wheelPivots.length; wi++) {
        car.wheelPivots[wi].visible = !isPlatformDoorHeroOnly && !isInteriorView
      }

      // Update sliding plug doors on this hero car (only active car's platform side opens!)
      const activeDoorSide = this.lastDoorPlatformSide
      const p = isSelected ? this.doorOpenProgress : 0.0
      for (let di = 0; di < car.slidingDoors.length; di++) {
        const door = car.slidingDoors[di]
        const dp = door.side === activeDoorSide ? p : 0.0
        const kickX = Math.min(1, dp * 3.0) * 0.056 * door.side
        const slideZ = Math.max(0, (dp - 0.14) / 0.86) * 0.72 * door.slideDirZ
        door.leaf.position.x = door.baseLeafX + kickX
        door.leaf.position.z = door.baseLeafZ + slideZ
        if (door.pane) {
          door.pane.position.x = door.basePaneX + kickX
          door.pane.position.z = door.basePaneZ + slideZ
        }
        door.vestibuleGlow.visible = dp > 0.04
      }

      const showDetailedInterior = (isInteriorView || mountHeroForSleeperExterior) && isSelected
      const showCurtains = showDetailedInterior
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

      // Keep all carriage roofs and walls permanently solid and opaque (immersive 3-mode shell contract; zero cutaway slicing!)
      applyCutawayOpacityState(car.cutawayNodes.roof, car.cutawayUniforms.roof, 1.0, 0)
      applyCutawayOpacityState(car.cutawayNodes.wallLeft, car.cutawayUniforms.wallLeft, 1.0, 0)
      applyCutawayOpacityState(car.cutawayNodes.wallRight, car.cutawayUniforms.wallRight, 1.0, 0)
      if (isPlatformDoorHeroOnly) {
        if (activeDoorSide > 0 && car.cutawayNodes.wallRight) car.cutawayNodes.wallRight.visible = false
        if (activeDoorSide < 0 && car.cutawayNodes.wallLeft) car.cutawayNodes.wallLeft.visible = false
      }
      if (car.cutawayNodes.windowLeft) {
        car.cutawayNodes.windowLeft.visible = !(isPlatformDoorHeroOnly && activeDoorSide < 0)
      }
      if (car.cutawayNodes.windowRight) {
        car.cutawayNodes.windowRight.visible = !(isPlatformDoorHeroOnly && activeDoorSide > 0)
      }

      // Sync active carriage interior PointLight descriptors onto the single permanent 3-light rig!
      if (isSelected) {
        const nightLampBoost = THREE.MathUtils.lerp(1.75, 0.82, THREE.MathUtils.clamp(extLum, 0, 1))
        const lampIntensity = showDetailedInterior && opts.cabinLampsOn ? 2.25 * nightLampBoost : 0.0
        this.activeInteriorLightRig.position.copy(car.root.position)
        this.activeInteriorLightRig.quaternion.copy(car.root.quaternion)
        this.syncCabinLight(car, showDetailedInterior, Boolean(opts.cabinLampsOn), camPos)

        const lA = car.interiorLights[0]
        if (lA) {
          this.rigLampA.position.copy(lA.position)
          this.rigLampA.color.copy(lA.color)
          this.rigLampA.distance = lA.distance
          this.rigLampA.decay = lA.decay
          this.rigLampA.intensity = lampIntensity
          lA.intensity = lampIntensity
        } else {
          this.rigLampA.intensity = 0
        }

        const lB = car.interiorLights[1]
        if (lB) {
          this.rigLampB.position.copy(lB.position)
          this.rigLampB.color.copy(lB.color)
          this.rigLampB.distance = lB.distance
          this.rigLampB.decay = lB.decay
          this.rigLampB.intensity = lampIntensity
          lB.intensity = lampIntensity
        } else {
          this.rigLampB.intensity = 0
        }

        if (car.stoveLight) {
          const flicker = 0.88 + 0.12 * Math.sin(elapsed * 7.5)
          const hearthBoost = THREE.MathUtils.lerp(1.42, 0.92, THREE.MathUtils.clamp(extLum, 0, 1))
          const stoveInt = showDetailedInterior && opts.stoveLit ? 2.2 * flicker * hearthBoost : 0.0
          this.rigStoveLight.position.copy(car.stoveLight.position)
          this.rigStoveLight.color.copy(car.stoveLight.color)
          this.rigStoveLight.distance = car.stoveLight.distance
          this.rigStoveLight.decay = car.stoveLight.decay
          this.rigStoveLight.intensity = stoveInt
          car.stoveLight.intensity = stoveInt
        } else {
          this.rigStoveLight.intensity = 0
        }

        if (car.pidDisplay && opts.pidRoute && showDetailedInterior) {
          car.pidDisplay.update(opts.pidRoute)
        }
      }
    }
  }

  public getInteriorInteractableState(): {
    curtainProgress: number
    berthCurtainProgress: number
    compartmentDoorProgress: number
  } {
    return {
      curtainProgress: Math.round(this.curtainProgress * 1000) / 1000,
      berthCurtainProgress: Math.round(this.berthCurtainProgress * 1000) / 1000,
      compartmentDoorProgress: Math.round(this.compartmentDoorProgress * 1000) / 1000
    }
  }

  public getDoorDiagnostics(): {
    doorOpenProgress: number
    lastDoorPlatformSide: 1 | -1
  } {
    return {
      doorOpenProgress: this.doorOpenProgress,
      lastDoorPlatformSide: this.lastDoorPlatformSide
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

  /**
   * Temporarily reveal all hero cars, near & far instanced coaches, interiors, props, and
   * cutaway opaque/transparent states during Engine boot warmup so WebGPU compiles every
   * shader pipeline ONCE at startup (ZERO mid-journey mode-switch stalls!).
   */
  public setWarmupVisibility(mode: 'opaque-all' = 'opaque-all'): void {
    void mode
    for (const car of this.carriages) {
      car.root.visible = true
      if (car.interiorGroup) car.interiorGroup.visible = true
      if (car.propsRoot) car.propsRoot.visible = true
      for (let ci = 0; ci < car.curtainPanels.length; ci++) {
        car.curtainPanels[ci].mesh.visible = true
      }
      for (let ii = 0; ii < car.interiorOnlyMeshes.length; ii++) {
        car.interiorOnlyMeshes[ii].visible = true
      }
      for (const cone of car.headlightCones) cone.visible = true
      applyCutawayOpacityState(car.cutawayNodes.roof, car.cutawayUniforms.roof, 1.0, 0)
      applyCutawayOpacityState(car.cutawayNodes.wallLeft, car.cutawayUniforms.wallLeft, 1.0, 0)
      applyCutawayOpacityState(car.cutawayNodes.wallRight, car.cutawayUniforms.wallRight, 1.0, 0)
      if (car.cutawayNodes.windowLeft) car.cutawayNodes.windowLeft.visible = true
      if (car.cutawayNodes.windowRight) car.cutawayNodes.windowRight.visible = true
    }
    const m = this.carMatrices[2]
    for (const im of this.instancedMeshes) {
      im.setMatrixAt(0, m)
      im.count = Math.max(1, im.count)
      im.visible = true
      im.instanceMatrix.needsUpdate = true
    }
  }

  /** The sun the cabin windows let in: its world direction and the scene's directional light (colour, intensity). */
  public bindSun(dirWorld: THREE.Vector3, light: THREE.DirectionalLight): void {
    this.sunDirWorld = dirWorld
    this.sunLight = light
  }

  private syncCabinLight(car: BuiltCarriage, interiorShown: boolean, lampsOn: boolean, camPos: THREE.Vector3): void {
    const cl = this.palette.shared.cabin
    this.activeHero = car
    this.interiorViewActive = interiorShown
    this.cabinLampsOn = lampsOn
    if (this.loadedBakeCar !== car) {
      loadCabinLightBake(cl, car.cabinLightBake)
      this.loadedBakeCar = car
      this.reflectionKey = ''
      this.reflectionFace = -1
      cl.uReflOn.value = 0
    }
    car.root.updateWorldMatrix(true, false)
    cl.uFromWorld.value.copy(car.root.matrixWorld).invert()
    this.cabinCamLocal.copy(camPos).applyMatrix4(cl.uFromWorld.value)
    if (!this.sunDirWorld || !this.sunLight) {
      cl.uSunColor.value.setRGB(0, 0, 0)
      return
    }
    car.root.getWorldQuaternion(this.cabinInvQuat).invert()
    cl.uSunLocal.value.copy(this.sunDirWorld).normalize().applyQuaternion(this.cabinInvQuat)
    const shared = this.palette.shared
    const gain = CABIN_SUN_PATCH_GAIN * shared.uSunbeamStrength.value * shared.uTunnelGlassMask.value * (1 - this.curtainProgress)
    cl.uSunColor.value.copy(this.sunLight.color).multiplyScalar((this.sunLight.intensity * gain) / Math.PI)
  }

  /**
   * Re-capture the cabin cube map the night glass mirrors when the cabin light changes (car, lamps, glow, dusk), one
   * face per frame so no frame pays for six. Call before the frame's main render.
   */
  public updateCabinReflection(renderer: THREE.WebGPURenderer, scene: THREE.Scene, elapsed: number): void {
    const car = this.activeHero
    const cl = this.palette.shared.cabin
    if (!car?.cabinLightBake || !this.interiorViewActive) return
    const cam = this.reflectionCamera
    if (this.reflectionFace < 0) {
      const shared = this.palette.shared
      const night = (1 - THREE.MathUtils.clamp(shared.uDaylight.value, 0, 1)) * Math.min(shared.uInteriorGlow.value, 1.2)
      if (night < 0.04) return
      const probeZ = THREE.MathUtils.clamp(Math.round(this.cabinCamLocal.z / 1.1) * 1.1, -6.6, 6.6)
      const key = `${car.role}|${this.cabinLampsOn}|${Math.round(shared.uInteriorGlow.value * 5)}|${Math.round(shared.uDaylight.value * 6)}|${probeZ}`
      if (key === this.reflectionKey || elapsed - this.lastReflectionCaptureS < 2) return
      if (cam.parent !== car.root) car.root.add(cam)
      if (cam.coordinateSystem !== renderer.coordinateSystem) {
        cam.coordinateSystem = renderer.coordinateSystem
        cam.updateCoordinateSystem()
      }
      cam.position.set(0, cl.uFloorY.value + 1.25, probeZ)
      this.reflectionKey = key
      this.lastReflectionCaptureS = elapsed
      this.reflectionFace = 0
    }
    cam.updateMatrixWorld(true)
    const prevTarget = renderer.getRenderTarget()
    const prevFace = renderer.getActiveCubeFace()
    const prevLevel = renderer.getActiveMipmapLevel()
    renderer.setRenderTarget(cl.reflectionTarget, this.reflectionFace)
    renderer.render(scene, cam.children[this.reflectionFace] as THREE.Camera)
    renderer.setRenderTarget(prevTarget, prevFace, prevLevel)
    this.reflectionFace++
    if (this.reflectionFace >= cam.children.length) {
      this.reflectionFace = -1
      cl.uProbeLocal.value.copy(cam.position)
      cl.uReflOn.value = 1
    }
  }

  public dispose(): void {
    for (const part of this.instancedParts) {
      part.geometry.dispose()
      if (part.ownedMaterial) part.material.dispose()
    }
    for (const car of this.carriages) {
      car.pidDisplay?.dispose()
    }
    disposeObject3D(this.group)
  }
}
