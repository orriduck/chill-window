import { DEFAULT_PLAYER_TRAIN_ID, cabinLayout, type PlayerTrainId } from '../rolling-stock/playerFleet'
import { DOOR_LEAF_SEC } from '../stations/departureTimes'
import { SELECTABLE_CAR_INTERIOR_SPECS } from '../train-interior/CarInteriorSpec'
import * as THREE from 'three/webgpu'
import { setsOutTailFirst } from '../world/openStations'
import { TERMINUS_CAR_COUNT, isConsistReversedAtS } from '../world/terminus'
import { switchCrossed } from '../world/lineSwitches'
import { BODY_MOTION, BodyMotion } from './bodyMotion'
import type { CameraMode, CarriageId, StationPhase, WeatherPreset } from '../store/trainStore'
import type { AssetRegistry } from '../core/Assets'
import { disposeObject3D } from '../core/disposeUtils'
import { WorldSpline } from '../world/WorldSpline'
import { CSM_SHADOW_ONLY_LAYER } from '../atmosphere/RailCSMShadowNode'
import { syncTrainWindowSpillCoaches, type CoachSpillPose } from '../world/trainWindowSpill'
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
  raisesCollector,
  fitTgvNightDecks,
  tgvDeckShift,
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
  resolveExteriorLodDecision,
  type ExteriorLodTier
} from '../train-exterior/ExteriorLodPolicy'
import {
  getViewpointProfile,
  resolveViewpointProfileId,
  type ViewpointProfile
} from '../core/viewpointProfiles'
import type { FleetModelId } from '../rolling-stock/TrainModelSpec'

export const CAR_COUNT = TERMINUS_CAR_COUNT
const BOGIES_M = [-BOGIE_OFFSET_Z, BOGIE_OFFSET_Z]
/** A longer way in one frame is a jump to another place. */
const MAX_FRAME_M = 15
const reducedMotion = typeof window === 'undefined' ? undefined : window.matchMedia?.('(prefers-reduced-motion: reduce)')
/** The coaches between the two power cars. */
export const COACH_COUNT = CAR_COUNT - 2
export const CONSIST_TOTAL_LENGTH_M = (CAR_COUNT - 1) * CARRIAGE_PITCH_M + CARRIAGE_LENGTH_M

export type ConsistCarKind = 'loco' | 'rear-loco' | CarriageId

export interface ConsistCarSpec {
  index: number
  /** Null for the power cars. */
  coachNumber: number | null
  kind: ConsistCarKind
  label: string
  selectableId: CarriageId | null
}

/**
 * Eight coaches, numbered 1 to 8 from the front, between two power cars without a number:
 * suites, sleepers, restaurant, then the seated coaches.
 */
export const CONSIST_MANIFEST: readonly ConsistCarSpec[] = [
  { index: 0, coachNumber: null, kind: 'loco', label: 'Lead power car', selectableId: null },
  ...SELECTABLE_CAR_INTERIOR_SPECS.map(({ consistIndex, carNumber, title, id }) => ({
    index: consistIndex, coachNumber: carNumber, kind: id, label: title, selectableId: id
  })),
  { index: CAR_COUNT - 1, coachNumber: null, kind: 'rear-loco', label: 'Rear power car', selectableId: null }
]

export const SELECTABLE_CAR_INDICES = Object.fromEntries(
  SELECTABLE_CAR_INTERIOR_SPECS.map(car => [car.id, car.consistIndex])
) as Record<CarriageId, number>

export interface ConsistMetrics {
  carCount: number
  totalLengthM: number
  instancedCoachCount: number
  instancedPoolDrawCalls: number
  lod0CoachCount: number
  lodFarCoachCount: number
  activeCarIndex: number
  modelId: FleetModelId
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
  cabinPowerFactor?: number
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

const MAX_INSTANCED_COACHES = COACH_COUNT
// These cars have different glazing from the day saloon. Keep their own
// shells mounted in exterior views even when the rider is sitting elsewhere.
function hasNightShell(index: number, train: FleetModelId): boolean {
  const layout = cabinLayout(train)
  if (layout === 'duplex' || layout === 'sunrise' || layout === 'longitudinal') return false
  return index === SELECTABLE_CAR_INDICES.deluxe ||
    index === SELECTABLE_CAR_INDICES.sleeper || index === SELECTABLE_CAR_INDICES.couchette
}

export class TrainConsist {
  public readonly group = new THREE.Group()
  public readonly palette = new TrainMaterialPalette()
  private stock!: TrainMaterialPalette
  /** Hero built carriages: the two power cars and the coaches with an interior */
  public carriages: readonly BuiltCarriage[] = []
  private readonly heroByCarIndex = new Map<number, BuiltCarriage>()
  private readonly activeInteriorLightRig = new THREE.Group()
  private readonly locoHeadlightRig = new THREE.Group()
  private readonly leadFlipY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)
  private readonly rigLampA = new THREE.PointLight(0xffcb82, 0, 2.42, 1.8)
  private readonly rigLampB = new THREE.PointLight(0xffcb82, 0, 2.42, 1.8)
  private readonly rigStoveLight = new THREE.PointLight(0xff7828, 0, 1.55, 2.0)
  private smoothedBorderPowerFactor = 1
  private selectableCars!: Record<CarriageId, BuiltCarriage>

  /** Arc-length offsets of all cars relative to `trainS`, the middle of the first coach */
  public readonly carArcOffsets: readonly number[] = Array.from(
    { length: CAR_COUNT },
    (_, i) => CARRIAGE_PITCH_M * (1 - i)
  )

  /** True after an odd number of terminus reversals: the cars lie in the opposite order along the route. */
  private flipped = false
  /** True while the rear power car leads: every car faces against the direction of travel. */
  public reversed = false
  // A South Station start has the rear power car leading on *decreasing* chainage.
  // Keep every car on its original physical platform slot, including at rest.
  private decreasingS = false
  /** Car 10 stands where car 1 would: the train covers the same rails, but every car faces the other way. */
  private tailFirst = false

  /** Route distance of car `index` when the lead car is at `trainS`; reversed, the order flips. */
  public carArcS(trainS: number, index: number, reversed = this.flipped): number {
    // Mirror the occupied platform slot at a fold, including when the section started tail-first.
    const slot = this.tailFirst ? -(CAR_COUNT - 3) * CARRIAGE_PITCH_M - this.carArcOffsets[index] : this.carArcOffsets[index]
    return reversed && !this.decreasingS ? trainS - (CAR_COUNT - 1) * CARRIAGE_PITCH_M - slot : trainS + slot
  }

  /** How far the front of the train is ahead of `trainS` in the travel direction. */
  public frontAheadM(trainS: number, heading: number): number {
    const reach = (index: number) => (this.carArcS(trainS, index) - trainS) * heading
    return Math.max(reach(0), reach(CAR_COUNT - 1)) + CARRIAGE_PITCH_M / 2
  }

  // One exterior per day car at all distances.
  private readonly instancedExteriorGroup = new THREE.Group()
  private instancedCommonParts: InstancedCoachExteriorPart[] = []
  private readonly instancedCommonMeshes: THREE.InstancedMesh[] = []
  private collectorParts: InstancedCoachExteriorPart[] = []
  private readonly collectorMeshes: THREE.InstancedMesh[] = []
  private instancedParts: InstancedCoachExteriorPart[] = []
  private readonly instancedMeshes: THREE.InstancedMesh[] = []
  private lastInstancedCount = 0
  private lastLod0Count = 0
  private lastActiveCarIndex = SELECTABLE_CAR_INDICES.lounge
  private lastExteriorLodTier: ExteriorLodTier = 'LOD0'
  private get modelId() { return this.stock.modelId }
  private readonly coachFrustum = new THREE.Frustum()
  private readonly coachProjScreen = new THREE.Matrix4()
  private readonly coachSphere = new THREE.Sphere()

  // Pre-allocated per-car 3D spline articulation state (zero GC per frame!)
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
  private readonly bodies = Array.from({ length: CAR_COUNT }, () => new BodyMotion())
  private lastTrainS = NaN
  /** Strength [0..1] of the switch that a bogie of the rider's car met in the last frame, 0 for none. */
  public switchHit = 0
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
  private readonly coachSpillPoses: CoachSpillPose[] = Array.from(
    { length: COACH_COUNT },
    () => ({ x: 0, y: 0, z: 0, forwardX: 0, forwardZ: 1 })
  )
  private readonly locoLayerState = new Map<number, number>()

  constructor(assets?: AssetRegistry | null, model: PlayerTrainId = DEFAULT_PLAYER_TRAIN_ID) {
    this.group.name = 'TrainConsist_Express'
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
    this.group.add(this.locoHeadlightRig, this.instancedExteriorGroup)
    this.assemble(model, assets)
  }

  /** The sky that the paint and the cab glass of every train mirror. */
  public setSky(sky: { sunDirection: THREE.Vector3; skyZenithColor: THREE.Color; sunLightColor: THREE.Color }): void {
    const { uSunDir, uSkyZenith, uSunColor } = this.palette.shared
    uSunDir.value.copy(sky.sunDirection)
    uSkyZenith.value.copy(sky.skyZenithColor)
    uSunColor.value.copy(sky.sunLightColor)
  }

  /** Replace the rolling stock behind the departure board. Keep the light rigs, shared
   * uniforms and interaction root mounted, including when switching after boot warmup. */
  public changeTrain(model: PlayerTrainId, assets?: AssetRegistry | null): boolean {
    if (this.modelId === model) return false
    const old = this.carriages
    this.assemble(model, assets)
    const materials = new Set<THREE.Material>()
    const geometries = new Set<THREE.BufferGeometry>()
    for (const car of old) {
      car.root.removeFromParent()
      car.pidDisplay?.dispose()
      car.root.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return
        if (!o.userData.sharedAssetGeom) geometries.add(o.geometry)
        for (const mat of [o.material].flat()) {
          if (!mat.userData.sharedAssetMaterial) materials.add(mat)
        }
      })
    }
    for (const geometry of geometries) geometry.dispose()
    for (const mat of materials) {
      if (mat instanceof THREE.MeshStandardNodeMaterial && mat.map instanceof THREE.CanvasTexture) mat.map.dispose()
      mat.dispose()
    }
    return true
  }

  private assemble(model: PlayerTrainId, assets?: AssetRegistry | null): void {
    this.locoLayerState.clear()
    this.stock = new TrainMaterialPalette(model, this.palette.shared)
    const loco = buildLocomotive(this.stock, assets)
    const rearLoco = buildRearLocomotive(this.stock, assets)
    this.selectableCars = {
      lounge: buildPanoramaLoungeCar(this.stock, assets),
      sleeper: buildSleeperBerthCar(this.stock, assets),
      deluxe: buildDeluxeSuiteCar(this.stock, assets),
      bistro: buildDiningBistroCar(this.stock, assets),
      couchette: buildSleeperBerthCar(this.stock, assets, 'couchette'),
      quiet: buildPanoramaLoungeCar(this.stock, assets, 'quiet'),
      second: buildPanoramaLoungeCar(this.stock, assets, 'second'),
      family: buildPanoramaLoungeCar(this.stock, assets, 'family')
    }
    if (cabinLayout(model) === 'duplex') {
      // The reading rooms share the lower lounge before any camera moves.
      for (const id of ['deluxe', 'sleeper', 'couchette'] as const) {
        fitTgvNightDecks(this.selectableCars[id], this.selectableCars.lounge)
      }
      // Window centres match the two exterior rows (1.37 / 3.32 m above rail).
      for (const { id } of SELECTABLE_CAR_INTERIOR_SPECS) {
        const car = this.selectableCars[id]
        const dy = tgvDeckShift(id !== 'quiet' && id !== 'second' && id !== 'family')
        for (const child of car.root.children) child.position.y += dy
        for (const pose of [car.windowPose, ...car.seatPoses]) {
          pose.eye.y += dy
          pose.look.y += dy
          if (pose.aim) pose.aim.y += dy
        }
        car.cabinCenter.y += dy
        for (const light of [...car.interiorLights, car.stoveLight]) {
          if (light) light.distance = Math.min(light.distance, light.position.y - .03)
        }
      }
    }
    const previous = this.carriages[0]
    this.carriages = [loco, ...SELECTABLE_CAR_INTERIOR_SPECS.map(({ id }) => this.selectableCars[id]), rearLoco]
    this.carriages.forEach((car, index) => {
      this.heroByCarIndex.set(index, car)
      car.root.position.copy(this.carPositions[index])
      car.root.quaternion.copy(this.carQuaternions[index])
    })
    if (loco.headlightSpot) {
      loco.headlightSpot.removeFromParent()
      loco.headlightSpot.target.removeFromParent()
      if (previous) {
        previous.headlightSpot!.position.y = loco.headlightSpot.position.y
        loco.headlightSpot = previous.headlightSpot
      }
      else this.locoHeadlightRig.add(loco.headlightSpot, loco.headlightSpot.target)
    }
    if (previous?.headlightCones.length) {
      const [first] = previous.headlightCones
      for (const cone of previous.headlightCones) cone.removeFromParent()
      first.geometry.dispose()
      for (const mat of [first.material].flat()) mat.dispose()
    }
    for (const cone of loco.headlightCones) this.locoHeadlightRig.add(cone)
    for (const car of this.carriages) {
      for (const l of car.interiorLights) {
        l.removeFromParent()
      }
      if (car.stoveLight) {
        car.stoveLight.removeFromParent()
      }
      this.group.add(car.root)
    }

    // Build GPU-Instanced Exterior Pools for all passenger coaches
    this.instancedExteriorGroup.name = 'InstancedPassengerCoaches'
    for (const meshes of [this.instancedCommonMeshes, this.instancedMeshes, this.collectorMeshes]) {
      for (const mesh of meshes) {
        mesh.removeFromParent()
        mesh.dispose()
      }
      meshes.length = 0
    }
    this.disposePools()
    const exteriorPools = extractInstancedCoachExteriorPools(this.stock, assets)
    this.instancedCommonParts = exteriorPools.common
    this.instancedParts = exteriorPools.lod0
    this.collectorParts = exteriorPools.collectors
    // The cutaway coaches need the same dark glass backing as the instanced
    // day cars. Share the mesh data and hide the backing when looking out.
    const backing = exteriorPools.common.find(part => part.name === 'InstancedCoach_WarmInteriorLiner')
    if (backing) {
      for (const [index, car] of this.heroByCarIndex) {
        if (!hasNightShell(index, this.modelId)) continue
        const liner = new THREE.Mesh(backing.geometry, backing.material)
        liner.name = backing.name
        car.root.add(liner)
        car.exteriorLiner = liner
      }
    }
    const mountPool = (parts: InstancedCoachExteriorPart[], target: THREE.InstancedMesh[]) => {
      for (const part of parts) {
        const im = new THREE.InstancedMesh(part.geometry, part.material, MAX_INSTANCED_COACHES)
        im.name = part.name
        im.count = 0
        im.visible = false
        im.frustumCulled = false
        im.castShadow = part.castShadow
        im.receiveShadow = part.receiveShadow
        if (part.shadowOnlyLayer) im.layers.set(CSM_SHADOW_ONLY_LAYER)
        target.push(im)
        this.instancedExteriorGroup.add(im)
      }
    }
    mountPool(this.instancedCommonParts, this.instancedCommonMeshes)
    mountPool(this.instancedParts, this.instancedMeshes)
    mountPool(this.collectorParts, this.collectorMeshes)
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
      instancedPoolDrawCalls: this.instancedCommonMeshes.length + this.instancedMeshes.length + this.collectorMeshes.length,
      lod0CoachCount: this.lastLod0Count,
      lodFarCoachCount: 0,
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

  /** Roll of a car on its springs, on top of the slope of the track. */
  public bodyRoll(id: CarriageId): number {
    return this.bodies[SELECTABLE_CAR_INDICES[this.resolveCarriageId(id)]].roll
  }

  public resolveCarriageId(id: CarriageId | string): CarriageId {
    if (id === 'cafe') return 'bistro'
    return Object.hasOwn(SELECTABLE_CAR_INDICES, id) ? id as CarriageId : 'lounge'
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
   * Align all cars independently bogie-by-bogie along `WorldSpline(trainS)` with realistic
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

    const moved = trainS - this.lastTrainS, still = reducedMotion?.matches === true
    const jumped = !(dt > 0 && Math.abs(moved) < MAX_FRAME_M)
    const switchStrength = Math.min(1, speedMs / BODY_MOTION.switchFullMs)
    const riderCar = SELECTABLE_CAR_INDICES[this.resolveCarriageId(opts.activeCarriage)]
    this.lastTrainS = trainS
    this.switchHit = 0

    // 1. Independently articulate all cars bogie-by-bogie along the continuous 3D railway spline
    this.decreasingS = spline.portland ? spline.portland.leg === 'west' : spline.bostonDeparture
    const reversed = this.decreasingS || (!spline.portland && isConsistReversedAtS(trainS))
    this.tailFirst = spline.portland !== null || setsOutTailFirst(trainS)
    const tailLeads = this.tailFirst !== (spline.portland ? spline.heading < 0 : reversed !== (!this.decreasingS && spline.heading < 0))
    // The wheels keep their place when the train changes ends.
    if (tailLeads !== this.reversed) this.wheelAngle *= -1
    this.flipped = reversed
    this.reversed = tailLeads
    const bogieSign = this.tailFirst !== (this.flipped && !this.decreasingS) ? -1 : 1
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

      const body = this.bodies[i]
      if (jumped) body.rest()
      else for (const bogie of BOGIES_M) {
        const met = switchCrossed(carS + bogie - moved, carS + bogie)
        if (!met) continue
        if (!still) body.kick(met.side, switchStrength)
        if (i === riderCar) this.switchHit = switchStrength
      }
      if (still) body.rest()
      else if (!jumped) body.step(dt, carS, speedMs)
      pos.addScaledVector(this.tmpUp, body.heave)
      this.tmpSwayQuat.setFromAxisAngle(this.tmpZAxis, body.roll)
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

      if (i >= 1 && i <= CAR_COUNT - 2) {
        const sp = this.coachSpillPoses[i - 1]
        sp.x = pos.x
        sp.y = pos.y
        sp.z = pos.z
        sp.forwardX = this.tmpForward.x
        sp.forwardZ = this.tmpForward.z
      }
    }
    syncTrainWindowSpillCoaches(this.coachSpillPoses)

    // 2. Mount full detailed Blender interior ONLY on the active selectable car in `window` / `cabin` modes;
    //    frustum-cull all other passenger coaches; every drawn coach is the full Blender GLB.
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
    } else if (targetDoorsOpen < this.doorOpenProgress) {
      this.doorOpenProgress = Math.max(0, this.doorOpenProgress - dt / DOOR_LEAF_SEC)
    } else {
      const doorAlpha = 1 - Math.exp(-5.0 * Math.min(dt, 0.1))
      this.doorOpenProgress = THREE.MathUtils.lerp(this.doorOpenProgress, targetDoorsOpen, doorAlpha)
      if (Math.abs(this.doorOpenProgress - targetDoorsOpen) < 0.004) {
        this.doorOpenProgress = targetDoorsOpen
      }
    }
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
    const shadowKeepDistSq = Math.min(maxCoachDistSq, 115 * 115)

    let totalInstancedLogical = 0
    let visibleCount = 0
    let collectorCount = 0
    for (let i = 1; i <= CAR_COUNT - 2; i++) {
      if (isInteriorView ? i === activeCarIndex : hasNightShell(i, this.modelId)) continue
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
          // Keep coaches inside shadow range mounted in the instanced pool even when outside the
          // sideways window frustum so the train's ground shadow never chops off at carriage ends.
          if (distSq > shadowKeepDistSq) continue
        }
      }

      const m = this.carMatrices[i]
      for (const mesh of this.instancedCommonMeshes) mesh.setMatrixAt(visibleCount, m)
      for (const mesh of this.instancedMeshes) mesh.setMatrixAt(visibleCount, m)
      if (this.collectorMeshes.length && raisesCollector(i, CAR_COUNT)) {
        for (const mesh of this.collectorMeshes) mesh.setMatrixAt(collectorCount, m)
        collectorCount++
      }
      visibleCount++
    }
    this.lastInstancedCount = totalInstancedLogical
    this.lastLod0Count = visibleCount
    for (const pool of [this.instancedCommonMeshes, this.instancedMeshes, this.collectorMeshes]) {
      for (const mesh of pool) {
        mesh.count = pool === this.collectorMeshes ? collectorCount : visibleCount
        mesh.visible = mesh.count > 0
        if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
      }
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
    const targetPowerFactor = THREE.MathUtils.clamp(opts.cabinPowerFactor ?? 1, 0, 1)
    this.smoothedBorderPowerFactor = THREE.MathUtils.lerp(
      this.smoothedBorderPowerFactor,
      targetPowerFactor,
      !changedCar && dt > 0 ? Math.min(1, dt * 5.0) : 1
    )
    const powerGlowScale = THREE.MathUtils.lerp(0.18, 1.0, this.smoothedBorderPowerFactor)
    const powerStoveScale = THREE.MathUtils.lerp(0.42, 1.0, this.smoothedBorderPowerFactor)
    const cozinessBoost = THREE.MathUtils.lerp(1.42, 0.86, THREE.MathUtils.clamp(extLum, 0, 1))
    const targetInteriorGlow = opts.cabinLampsOn ? cozinessBoost * powerGlowScale : 0.08
    this.palette.shared.uInteriorGlow.value = THREE.MathUtils.lerp(
      this.palette.shared.uInteriorGlow.value,
      targetInteriorGlow,
      !changedCar && dt > 0 ? Math.min(1, dt * 6.0) : 1
    )
    const targetStove = opts.stoveLit
      ? THREE.MathUtils.lerp(1.35, 0.92, THREE.MathUtils.clamp(extLum, 0, 1)) * powerStoveScale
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

    // Animate berth privacy curtains open <-> closed (sleeper and deluxe)
    const targetBerthCurtain = opts.berthCurtainsClosed ? 1.0 : 0.0
    this.berthCurtainProgress =
      !changedCar && dt > 0
        ? THREE.MathUtils.lerp(this.berthCurtainProgress, targetBerthCurtain, Math.min(1, dt * 6.0))
        : targetBerthCurtain

    // Animate interior compartment sliding doors closed <-> open (sleeper and deluxe)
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
    const setCarLayer = (carIdx: number, root: THREE.Object3D, layer: number) => {
      if (this.locoLayerState.get(carIdx) === layer) return
      this.locoLayerState.set(carIdx, layer)
      root.traverse((o) => {
        o.layers.set(layer)
      })
    }
    const withinShadowKeep = (pos: THREE.Vector3): boolean => {
      const dx = pos.x - camPos.x
      const dy = pos.y + 2.1 - camPos.y
      const dz = pos.z - camPos.z
      return dx * dx + dy * dy + dz * dz <= shadowKeepDistSq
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
        const showMain = !isInteriorView || frontLocoInFrustum
        const shadowOnly = !showMain && withinShadowKeep(headPos)
        car.root.visible = showMain || shadowOnly
        setCarLayer(carIdx, car.root, shadowOnly ? CSM_SHADOW_ONLY_LAYER : 0)
        continue
      }
      if (carIdx === CAR_COUNT - 1) {
        const shadowOnly = !showRearLoco && withinShadowKeep(tailPos)
        car.root.visible = showRearLoco || shadowOnly
        setCarLayer(carIdx, car.root, shadowOnly ? CSM_SHADOW_ONLY_LAYER : 0)
        continue
      }

      const isSelected = car === activeCar

      car.root.visible = isInteriorView ? isSelected : hasNightShell(carIdx, this.modelId)
      if (car.exteriorLiner) car.exteriorLiner.visible = !isInteriorView

      // Update sliding plug doors on this hero car (only active car's platform side opens!)
      const activeDoorSide = this.lastDoorPlatformSide
      const p = isSelected ? this.doorOpenProgress : 0.0
      if (car.nightShell) {
        const closed = !isInteriorView && p === 0
        car.nightShell.cabin.visible = !closed
        car.nightShell.exterior.visible = closed
      }
      for (let di = 0; di < car.slidingDoors.length; di++) {
        const door = car.slidingDoors[di]
        const dp = door.side === activeDoorSide ? p : 0.0
        const kickX = Math.min(1, dp * 3.0) * 0.056 * door.localOutward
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
        const nightLampBoost = THREE.MathUtils.lerp(1.75, 0.35, THREE.MathUtils.clamp(extLum, 0, 1))
        const lampPowerScale = THREE.MathUtils.lerp(0.16, 1.0, this.smoothedBorderPowerFactor)
        const stovePowerScale = THREE.MathUtils.lerp(0.42, 1.0, this.smoothedBorderPowerFactor)
        const lampIntensity =
          vis.enableInteriorLightIntensity && showDetailedInterior && opts.cabinLampsOn
            ? 2.25 * nightLampBoost * lampPowerScale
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
              ? 2.2 * flicker * hearthBoost * stovePowerScale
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
      if (car.nightShell) {
        car.nightShell.cabin.visible = true
        car.nightShell.exterior.visible = true
      }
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
    for (const pool of [this.instancedCommonMeshes, this.instancedMeshes, this.collectorMeshes]) {
      for (const im of pool) {
        im.setMatrixAt(0, m)
        im.count = Math.max(1, im.count)
        im.visible = true
        im.instanceMatrix.needsUpdate = true
      }
    }
  }

  private disposePools(): void {
    const disposedMats = new Set<THREE.Material>()
    for (const parts of [this.instancedCommonParts, this.instancedParts, this.collectorParts]) {
      for (const part of parts) {
        part.geometry.dispose()
        if (part.ownedMaterial && !disposedMats.has(part.material)) {
          disposedMats.add(part.material)
          part.material.dispose()
        }
      }
    }
  }

  public dispose(): void {
    this.disposePools()
    for (const car of this.carriages) {
      car.pidDisplay?.dispose()
    }
    disposeObject3D(this.group)
  }
}
