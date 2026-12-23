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
  extractInstancedCoachExteriorPools,
  type BuiltCarriage,
  type CarriageSeatPose,
  type InstancedCoachExteriorPart
} from './CarriageBuilder'
import { TrainMaterialPalette, applyCutawayOpacityState } from './TrainMaterials'
import { computeWindowWeatherState } from './windowWeatherFx'
import type { CabinPropId } from './cabinThemes'
import { updateCabinPropsAnimation } from './cabinProps'
import type { SbbPidRouteState } from './SbbPidDisplay'
import type { LodState } from '../engine/RenderFoundation'
import {
  resolveCarExteriorLodTier,
  resolveExteriorLodDecision,
  type ExteriorLodTier
} from '../train-exterior/ExteriorLodPolicy'
import {
  getViewpointProfile,
  resolveViewpointProfileId,
  type ViewpointProfile
} from '../core/viewpointProfiles'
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
  lod0CoachCount: number
  lodFarCoachCount: number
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
  viewpointProfile?: ViewpointProfile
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

const MAX_INSTANCED_COACHES = CAR_COUNT - 2 // Cars 1..14 (14 passenger coaches)
/** In window mode, keep immediate adjacent neighbor coach (< 30 m) full LOD0; farther curved-view coaches use sculpted LOD. */
export const WINDOW_ADJACENT_LOD0_MAX_M = 30.0

export class TrainConsist {
  public readonly group = new THREE.Group()
  public readonly palette: TrainMaterialPalette
  /** Hero built carriages: [Car 0 Loco, Car 1 Lounge, Car 3 Sleeper, Car 6 Bistro, Car 15 Tail] */
  public readonly carriages: readonly BuiltCarriage[]
  private readonly heroByCarIndex = new Map<number, BuiltCarriage>()
  private readonly activeInteriorLightRig = new THREE.Group()
  private readonly locoHeadlightRig = new THREE.Group()
  private readonly leadFlipY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)
  private readonly rigLampA = new THREE.PointLight(0xffcb82, 0, 2.42, 1.8)
  private readonly rigLampB = new THREE.PointLight(0xffcb82, 0, 2.42, 1.8)
  private readonly rigStoveLight = new THREE.PointLight(0xff7828, 0, 1.55, 2.0)
  private readonly selectableCars: Record<CarriageId, BuiltCarriage>

  /** Arc-length offsets of all 16 cars relative to `trainS` (trainS = Car 1 Lounge center!) */
  public readonly carArcOffsets: readonly number[] = Array.from(
    { length: CAR_COUNT },
    (_, i) => CARRIAGE_PITCH_M * (1 - i)
  )

  /** True after an odd number of terminus reversals: Car 16 leads and every car faces against the direction of travel. */
  public reversed = false
  // A South Station start has car 16 leading on *decreasing* chainage.
  // Keep every car on its original physical platform slot, including at rest.
  private decreasingS = false

  /** Route distance of car `index` when the lead car is at `trainS`; reversed, the order flips (Car 16 at `trainS`). */
  public carArcS(trainS: number, index: number, reversed = this.reversed): number {
    return reversed && !this.decreasingS ? trainS - (CAR_COUNT - 1) * CARRIAGE_PITCH_M - this.carArcOffsets[index] : trainS + this.carArcOffsets[index]
  }

  // GPU-Instanced Exterior Pools for all non-active passenger coaches (Cars 1..14):
  //   - `instancedCommonMeshes`: shared backlit interior liner + SBB livery lettering for every visible coach
  //   - `instancedMeshes`: full-detail `coach-lounge.glb` (`LOD0`) for close-up coaches
  //   - `instancedLodMeshes`: sculpted ~6.5k-tri `coach-lounge-lod.glb` (`LOD1/LOD2`) for distant coaches
  private readonly instancedExteriorGroup = new THREE.Group()
  private readonly instancedCommonParts: InstancedCoachExteriorPart[]
  private readonly instancedCommonMeshes: THREE.InstancedMesh[] = []
  private readonly instancedParts: InstancedCoachExteriorPart[]
  private readonly instancedMeshes: THREE.InstancedMesh[] = []
  private readonly instancedLodParts: InstancedCoachExteriorPart[]
  private readonly instancedLodMeshes: THREE.InstancedMesh[] = []
  private lastInstancedCount = 0
  private lastLod0Count = 0
  private lastLodFarCount = 0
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
  private swayPhase = 0
  private curtainProgress = 0
  private berthCurtainProgress = 0
  private compartmentDoorProgress = 0
  private doorOpenProgress = 0
  private lastDoorPlatformSide: 1 | -1 = 1
  private brakePitchRad = 0
  private teaSteamTimer = 0
  private teaCar = SELECTABLE_CAR_INDICES.lounge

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

    // Keep locomotive SpotLight permanently mounted on an always-visible rig on `this.group`
    // so frustum-culling `loco.root` in interior views NEVER toggles LightsNode or triggers
    // full-scene WebGPU shader pipeline recompilations!
    this.locoHeadlightRig.name = 'LocoHeadlightRig'
    if (loco.headlightSpot) {
      loco.headlightSpot.removeFromParent()
      loco.headlightSpot.target.removeFromParent()
      this.locoHeadlightRig.add(loco.headlightSpot, loco.headlightSpot.target)
    }
    for (const cone of loco.headlightCones) {
      cone.removeFromParent()
      this.locoHeadlightRig.add(cone)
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
    const exteriorPools = extractInstancedCoachExteriorPools(this.palette, assets)
    this.instancedCommonParts = exteriorPools.common
    this.instancedParts = exteriorPools.lod0
    this.instancedLodParts = exteriorPools.lodFar
    const mountPool = (parts: InstancedCoachExteriorPart[], target: THREE.InstancedMesh[]) => {
      for (const part of parts) {
        const im = new THREE.InstancedMesh(part.geometry, part.material, MAX_INSTANCED_COACHES)
        im.name = part.name
        im.count = 0
        im.visible = false
        im.frustumCulled = false
        im.castShadow = part.castShadow
        im.receiveShadow = part.receiveShadow
        target.push(im)
        this.instancedExteriorGroup.add(im)
      }
    }
    mountPool(this.instancedCommonParts, this.instancedCommonMeshes)
    mountPool(this.instancedParts, this.instancedMeshes)
    mountPool(this.instancedLodParts, this.instancedLodMeshes)
    this.group.add(this.instancedExteriorGroup)
  }

  public isUsingBlenderAssets(): boolean {
    return this.carriages.every((c) => c.usingBlenderAssets)
  }

  public getCarCount(): number {
    return CAR_COUNT
  }

  public getConsistMetrics(): ConsistMetrics {
    const activeCommon = this.lastLod0Count + this.lastLodFarCount > 0 ? this.instancedCommonMeshes.length : 0
    const activeLod0 = this.lastLod0Count > 0 ? this.instancedMeshes.length : 0
    const activeLodFar = this.lastLodFarCount > 0 ? this.instancedLodMeshes.length : 0
    const activeDraws = activeCommon + activeLod0 + activeLodFar
    return {
      carCount: CAR_COUNT,
      totalLengthM: Math.round(CONSIST_TOTAL_LENGTH_M * 100) / 100,
      instancedCoachCount: this.lastInstancedCount,
      instancedPoolDrawCalls: activeDraws > 0 ? activeDraws : this.instancedCommonMeshes.length + this.instancedMeshes.length,
      lod0CoachCount: this.lastLod0Count,
      lodFarCoachCount: this.lastLodFarCount,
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
    this.teaCar = this.lastActiveCarIndex
    this.teaSteamTimer = 6.5
    this.palette.shared.uSteamBoost.value = 1.0
  }

  /** Trigger a subtle tactile spring-bounce pulse on a clicked cozy cabin prop */
  public pulseCabinProp(carriage: CarriageId | string, propId: CabinPropId): void {
    const car = this.getCarriageById(carriage)
    for (const p of car.mountedProps) {
      if (p.id === propId) {
        p.touchTime = 0.52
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
    this.swayPhase = (this.swayPhase + dt * (1.45 + speedRatio * 1.15)) % (Math.PI * 2)

    // 1. Independently articulate ALL 16 cars bogie-by-bogie along the continuous 3D railway spline
    this.decreasingS = spline.portland ? spline.portland.leg === 'worcester' : spline.bostonDeparture
    const reversed = this.decreasingS || (!spline.portland && isConsistReversedAtS(trainS))
    // The wheels keep their place when the train changes ends.
    if (reversed !== this.reversed) this.wheelAngle *= -1
    this.reversed = reversed
    const bogieSign = this.reversed && !this.decreasingS ? -1 : 1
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
      const swayPhase = this.swayPhase + i * 0.78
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
        const wheelSign = (hero.role === 'rear-loco' ? -1 : 1) * (this.reversed ? -1 : 1)
        for (let w = 0; w < hero.wheelPivots.length; w++) {
          hero.wheelPivots[w].rotation.x = this.wheelAngle * wheelSign
        }
      }
    }

    // 2. Mount full detailed Blender interior ONLY on the active selectable car in `window` / `cabin` modes;
    //    frustum-cull all other passenger coaches (Cars 1..14); every drawn coach is the full Blender GLB.
    const resolvedId = this.resolveCarriageId(opts.activeCarriage)
    const activeCarIndex = SELECTABLE_CAR_INDICES[resolvedId]
    const changedCar = this.lastActiveCarIndex !== activeCarIndex
    this.lastActiveCarIndex = activeCarIndex
    const profile =
      opts.viewpointProfile ?? getViewpointProfile(resolveViewpointProfileId(opts.cameraMode))
    const vis = profile.visibility
    const isInteriorView = vis.showCabinInterior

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
    // When Car 04 (`sleeper`) or Car 05 (`deluxe`) is selected in exterior/platform view, mount its
    // exterior coach shell (keeping interior furniture/props hidden via profile visibility!) so its
    // authentic sleeper/deluxe window pattern renders cleanly with zero unseen interior draw cost.
    const mountHeroForSleeperExterior =
      !isInteriorView &&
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

    // In `exterior` / `platform` profiles, render the mirrored rear Giruno power car whenever in frustum
    const tailPos = this.carPositions[CAR_COUNT - 1]
    let rearLocoInFrustum = true
    if (useFrustum) {
      this.coachSphere.center.set(tailPos.x, tailPos.y + 2.1, tailPos.z)
      this.coachSphere.radius = 12.5
      rearLocoInFrustum = this.coachFrustum.intersectsSphere(this.coachSphere)
    }
    const showRearLoco = vis.showRearLocomotive && rearLocoInFrustum
    const maxCoachDistSq = Number.isFinite(vis.maxCoachDistanceM)
      ? vis.maxCoachDistanceM * vis.maxCoachDistanceM
      : Number.POSITIVE_INFINITY

    const hasLodPool = this.instancedLodMeshes.length > 0
    const windowLod0MaxSq = WINDOW_ADJACENT_LOD0_MAX_M * WINDOW_ADJACENT_LOD0_MAX_M

    let totalInstancedLogical = 0
    let commonInstCount = 0
    let nearInstCount = 0
    let lodInstCount = 0
    for (let i = 1; i <= CAR_COUNT - 2; i++) {
      // Skip the active intermediate hero car when its detailed/animated shell is mounted!
      if ((isInteriorView || mountHeroForSleeperExterior) && i === activeCarIndex) continue
      totalInstancedLogical++

      const cp = this.carPositions[i]
      const dx = cp.x - camPos.x
      const dy = cp.y + 2.1 - camPos.y
      const dz = cp.z - camPos.z
      const distSq = dx * dx + dy * dy + dz * dz

      if (!vis.showFullConsist && distSq > maxCoachDistSq) continue

      if (useFrustum) {
        this.coachSphere.center.set(cp.x, cp.y + 2.1, cp.z)
        this.coachSphere.radius = isInteriorView ? 8.2 : 12.5
        if (!this.coachFrustum.intersectsSphere(this.coachSphere)) {
          // Keep adjacent coach within 32m only if in exterior shadow range; in window cull fully!
          if (isInteriorView || distSq > 34 * 34) continue
        }
      }

      // Single source of truth: every coach LOD uses identical `carMatrices[i]` transform.
      const m = this.carMatrices[i]
      for (let p = 0; p < this.instancedCommonMeshes.length; p++) {
        this.instancedCommonMeshes[p].setMatrixAt(commonInstCount, m)
      }
      commonInstCount++

      let useLodFar = false
      if (hasLodPool) {
        if (isInteriorView) {
          useLodFar = distSq >= windowLod0MaxSq
        } else {
          useLodFar = resolveCarExteriorLodTier(Math.sqrt(distSq), opts.lodState) !== 'LOD0'
        }
      }

      if (useLodFar) {
        for (let p = 0; p < this.instancedLodMeshes.length; p++) {
          this.instancedLodMeshes[p].setMatrixAt(lodInstCount, m)
        }
        lodInstCount++
      } else {
        for (let p = 0; p < this.instancedMeshes.length; p++) {
          this.instancedMeshes[p].setMatrixAt(nearInstCount, m)
        }
        nearInstCount++
      }
    }
    this.lastInstancedCount = totalInstancedLogical
    this.lastLod0Count = nearInstCount
    this.lastLodFarCount = lodInstCount
    for (let p = 0; p < this.instancedCommonMeshes.length; p++) {
      const im = this.instancedCommonMeshes[p]
      im.count = commonInstCount
      im.visible = commonInstCount > 0
      if (commonInstCount > 0) im.instanceMatrix.needsUpdate = true
    }
    for (let p = 0; p < this.instancedMeshes.length; p++) {
      const im = this.instancedMeshes[p]
      im.count = nearInstCount
      im.visible = nearInstCount > 0
      if (nearInstCount > 0) im.instanceMatrix.needsUpdate = true
    }
    for (let p = 0; p < this.instancedLodMeshes.length; p++) {
      const im = this.instancedLodMeshes[p]
      im.count = lodInstCount
      im.visible = lodInstCount > 0
      if (lodInstCount > 0) im.instanceMatrix.needsUpdate = true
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
      !changedCar && dt > 0 ? Math.min(1, dt * 6.0) : 1
    )
    const targetStove = opts.stoveLit
      ? THREE.MathUtils.lerp(1.35, 0.92, THREE.MathUtils.clamp(extLum, 0, 1))
      : 0.0
    this.palette.shared.uStoveGlow.value = THREE.MathUtils.lerp(
      this.palette.shared.uStoveGlow.value,
      targetStove,
      !changedCar && dt > 0 ? Math.min(1, dt * 5.0) : 1
    )

    if (this.teaSteamTimer > 0) {
      this.teaSteamTimer = Math.max(0, this.teaSteamTimer - dt)
    }
    const steamTarget = this.teaCar === activeCarIndex && this.teaSteamTimer > 0 ? Math.min(1, this.teaSteamTimer / 1.5) : 0
    this.palette.shared.uSteamBoost.value = THREE.MathUtils.lerp(
      this.palette.shared.uSteamBoost.value,
      steamTarget,
      !changedCar && dt > 0 ? Math.min(1, dt * 4.5) : 1
    )

    updateCabinPropsAnimation(this.selectableCars[resolvedId].mountedProps, dt, Boolean(opts.radioPlaying))

    const weatherFrost =
      opts.weather === 'snow'
        ? 0.72
        : opts.weather === 'rain'
          ? 0.48
          : opts.weather === 'mist'
            ? 0.36
            : 0.14
    const stoveDefrost = opts.stoveLit ? 0.18 : 0.0
    const weatherAlpha = dt > 0 ? Math.min(1, dt * 3.0) : 1
    this.palette.shared.uFrostAmount.value = THREE.MathUtils.lerp(
      this.palette.shared.uFrostAmount.value,
      Math.max(0.10, weatherFrost - stoveDefrost),
      dt > 0 ? Math.min(1, dt * 2.5) : 1
    )
    const targetSnowFlecks = opts.weather === 'snow' ? 1.0 : 0.0
    const windowFx = computeWindowWeatherState({
      weather: opts.weather,
      wetness: opts.wetness,
      speedMs,
      reversed: this.reversed,
      daylightFactor: opts.daylightFactor,
      cabinLampsOn: opts.cabinLampsOn,
      stoveLit: opts.stoveLit
    })
    this.palette.shared.uSnowFlecks.value = THREE.MathUtils.lerp(
      this.palette.shared.uSnowFlecks.value,
      targetSnowFlecks,
      weatherAlpha
    )
    this.palette.shared.uRainGlass.value = THREE.MathUtils.lerp(
      this.palette.shared.uRainGlass.value,
      windowFx.rainGlass,
      weatherAlpha
    )
    this.palette.shared.uWindowCondensation.value = THREE.MathUtils.lerp(
      this.palette.shared.uWindowCondensation.value,
      windowFx.condensation,
      weatherAlpha
    )
    this.palette.shared.uRainSlipstream.value = THREE.MathUtils.lerp(
      this.palette.shared.uRainSlipstream.value,
      windowFx.slipstreamShear,
      dt > 0 ? Math.min(1, dt * 4.5) : 1
    )
    this.palette.shared.uRainFlowSpeed.value = THREE.MathUtils.lerp(
      this.palette.shared.uRainFlowSpeed.value,
      windowFx.rainFlowSpeed,
      dt > 0 ? Math.min(1, dt * 4.5) : 1
    )
    this.palette.shared.uCozySteam.value = THREE.MathUtils.lerp(
      this.palette.shared.uCozySteam.value,
      windowFx.cozySteam,
      weatherAlpha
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
    const leadIdx = this.reversed ? CAR_COUNT - 1 : 0
    this.locoHeadlightRig.position.copy(this.carPositions[leadIdx])
    this.locoHeadlightRig.quaternion.copy(this.carQuaternions[leadIdx])
    if (this.reversed) this.locoHeadlightRig.quaternion.multiply(this.leadFlipY)
    this.palette.shared.uConsistReversed.value = this.reversed ? 1 : 0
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
      !changedCar && dt > 0
        ? THREE.MathUtils.lerp(this.curtainProgress, targetCurtain, Math.min(1, dt * 5.5))
        : targetCurtain

    // Animate berth privacy curtains open <-> closed (Car 04 & Car 05)
    const targetBerthCurtain = opts.berthCurtainsClosed ? 1.0 : 0.0
    this.berthCurtainProgress =
      !changedCar && dt > 0
        ? THREE.MathUtils.lerp(this.berthCurtainProgress, targetBerthCurtain, Math.min(1, dt * 6.0))
        : targetBerthCurtain

    // Animate interior compartment sliding doors closed <-> open (Car 04 & Car 05)
    const targetCompDoor = opts.compartmentDoorOpen ? 1.0 : 0.0
    this.compartmentDoorProgress =
      !changedCar && dt > 0
        ? THREE.MathUtils.lerp(this.compartmentDoorProgress, targetCompDoor, Math.min(1, dt * 5.2))
        : targetCompDoor

    const activeCar = this.selectableCars[resolvedId]
    for (const cp of activeCar.curtainPanels) {
      if (cp.topDown) {
        cp.mesh.scale.y = THREE.MathUtils.lerp(cp.openScaleZ, cp.closedScaleZ, this.curtainProgress)
      } else {
        cp.mesh.position.z = THREE.MathUtils.lerp(cp.openX, cp.closedX, this.curtainProgress)
        cp.mesh.scale.z = THREE.MathUtils.lerp(cp.openScaleZ, cp.closedScaleZ, this.curtainProgress)
      }
    }
    for (const bc of activeCar.berthCurtainPanels) {
      bc.mesh.scale.z = THREE.MathUtils.lerp(bc.openScaleZ, bc.closedScaleZ, this.berthCurtainProgress)
      bc.mesh.scale.x = THREE.MathUtils.lerp(bc.openPleatScaleX, bc.closedPleatScaleX, this.berthCurtainProgress)
    }
    const dp = this.compartmentDoorProgress
    const kickFactor = Math.min(1, dp * 3.5)
    const slideFactor = Math.max(0, (dp - 0.12) / 0.88)
    for (const door of activeCar.compartmentDoors) {
      for (const leaf of door.leaves) {
        leaf.group.position.x = leaf.baseX + leaf.kickX * kickFactor
        leaf.group.position.z = leaf.baseZ + leaf.slideZ * slideFactor
      }
    }

    // 4. Visibility, Cutaway & Interior Lighting Discipline across all Hero Carriages
    const headPos = this.carPositions[0]
    let frontLocoInFrustum = true
    if (isInteriorView && useFrustum) {
      this.coachSphere.center.set(headPos.x, headPos.y + 2.1, headPos.z)
      this.coachSphere.radius = 13.5
      frontLocoInFrustum = this.coachFrustum.intersectsSphere(this.coachSphere)
    }
    for (const [carIdx, car] of this.heroByCarIndex.entries()) {
      for (let wi = 0; wi < car.wheelPivots.length; wi++) {
        car.wheelPivots[wi].visible = vis.showExteriorWheelsets
      }
      for (let bi = 0; bi < car.exteriorBogieNodes.length; bi++) {
        car.exteriorBogieNodes[bi].visible = vis.showExteriorBogies
      }
      for (let ri = 0; ri < car.exteriorRoofNodes.length; ri++) {
        car.exteriorRoofNodes[ri].visible = vis.showExteriorRoofEquipment
      }

      if (carIdx === 0) {
        car.root.visible = !isInteriorView || frontLocoInFrustum
        continue
      }
      if (carIdx === CAR_COUNT - 1) {
        car.root.visible = showRearLoco
        continue
      }

      const isSelected = car === activeCar

      // Intermediate hero cars (`lounge`, `sleeper`, `deluxe`, `bistro`) mount their shell when active in `window`,
      // OR when Car 04/05 (`sleeper`/`deluxe`) is selected in exterior/platform view for their exterior window pattern
      // (with interior furniture, beds, lamps, curtains & props strictly hidden in exterior/platform profiles!).
      car.root.visible = (isInteriorView || mountHeroForSleeperExterior) && isSelected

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

      const showDetailedInterior = vis.showCabinInterior && isSelected
      const showProps = vis.showCabinProps && isSelected
      const showCurtains = vis.showCabinCurtains && isSelected
      if (car.interiorGroup) {
        car.interiorGroup.visible = showDetailedInterior
      }
      if (car.propsRoot) {
        car.propsRoot.visible = showProps
      }
      for (let ci = 0; ci < car.curtainPanels.length; ci++) {
        car.curtainPanels[ci].mesh.visible = showCurtains
      }
      for (let ii = 0; ii < car.interiorOnlyMeshes.length; ii++) {
        car.interiorOnlyMeshes[ii].visible = showDetailedInterior
      }

      // Keep all carriage roofs and walls permanently solid and opaque (immersive shell contract; zero cutaway slicing!)
      applyCutawayOpacityState(car.cutawayNodes.roof, car.cutawayUniforms.roof, 1.0, 0)
      applyCutawayOpacityState(car.cutawayNodes.wallLeft, car.cutawayUniforms.wallLeft, 1.0, 0)
      applyCutawayOpacityState(car.cutawayNodes.wallRight, car.cutawayUniforms.wallRight, 1.0, 0)

      // Sync active carriage interior PointLight descriptors onto the single permanent 3-light rig!
      if (isSelected) {
        const nightLampBoost = THREE.MathUtils.lerp(1.75, 0.82, THREE.MathUtils.clamp(extLum, 0, 1))
        const lampIntensity =
          vis.enableInteriorLightIntensity && showDetailedInterior && opts.cabinLampsOn
            ? 2.25 * nightLampBoost
            : 0.0
        this.activeInteriorLightRig.position.copy(car.root.position)
        this.activeInteriorLightRig.quaternion.copy(car.root.quaternion)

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
          const stoveInt =
            vis.enableInteriorLightIntensity && showDetailedInterior && opts.stoveLit
              ? 2.2 * flicker * hearthBoost
              : 0.0
          this.rigStoveLight.position.copy(car.stoveLight.position)
          this.rigStoveLight.color.copy(car.stoveLight.color)
          this.rigStoveLight.distance = car.stoveLight.distance
          this.rigStoveLight.decay = car.stoveLight.decay
          this.rigStoveLight.intensity = stoveInt
          car.stoveLight.intensity = stoveInt
        } else {
          this.rigStoveLight.intensity = 0
        }

        if (car.pidDisplay && opts.pidRoute && vis.showCabinPidDisplay && showDetailedInterior) {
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
      for (let wi = 0; wi < car.wheelPivots.length; wi++) {
        car.wheelPivots[wi].visible = true
      }
      for (let bi = 0; bi < car.exteriorBogieNodes.length; bi++) {
        car.exteriorBogieNodes[bi].visible = true
      }
      for (let ri = 0; ri < car.exteriorRoofNodes.length; ri++) {
        car.exteriorRoofNodes[ri].visible = true
      }
      for (const cone of car.headlightCones) cone.visible = true
      applyCutawayOpacityState(car.cutawayNodes.roof, car.cutawayUniforms.roof, 1.0, 0)
      applyCutawayOpacityState(car.cutawayNodes.wallLeft, car.cutawayUniforms.wallLeft, 1.0, 0)
      applyCutawayOpacityState(car.cutawayNodes.wallRight, car.cutawayUniforms.wallRight, 1.0, 0)
      if (car.cutawayNodes.windowLeft) car.cutawayNodes.windowLeft.visible = true
      if (car.cutawayNodes.windowRight) car.cutawayNodes.windowRight.visible = true
    }
    const m = this.carMatrices[2]
    for (const pool of [this.instancedCommonMeshes, this.instancedMeshes, this.instancedLodMeshes]) {
      for (const im of pool) {
        im.setMatrixAt(0, m)
        im.count = Math.max(1, im.count)
        im.visible = true
        im.instanceMatrix.needsUpdate = true
      }
    }
  }

  public dispose(): void {
    const disposedMats = new Set<THREE.Material>()
    for (const parts of [this.instancedCommonParts, this.instancedParts, this.instancedLodParts]) {
      for (const part of parts) {
        part.geometry.dispose()
        if (part.ownedMaterial && !disposedMats.has(part.material)) {
          disposedMats.add(part.material)
          part.material.dispose()
        }
      }
    }
    for (const car of this.carriages) {
      car.pidDisplay?.dispose()
    }
    disposeObject3D(this.group)
  }
}
