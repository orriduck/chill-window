import * as THREE from 'three/webgpu'
import type { CameraMode, CarriageId, WeatherPreset } from '../store/trainStore'
import type { AssetRegistry } from '../core/Assets'
import { disposeObject3D } from '../core/disposeUtils'
import { WorldSpline } from '../world/WorldSpline'
import {
  BOGIE_OFFSET_Z,
  CARRIAGE_LENGTH_M,
  CARRIAGE_PITCH_M,
  WHEEL_RADIUS_M,
  buildDiningBistroCar,
  buildLocomotive,
  buildPanoramaLoungeCar,
  buildRearTailCar,
  buildSleeperBerthCar,
  extractInstancedCoachExteriorParts,
  type BuiltCarriage,
  type InstancedCoachExteriorPart
} from './CarriageBuilder'
import { TrainMaterialPalette, applyCutawayOpacityState } from './TrainMaterials'
import type { CabinPropId, CabinThemeId } from './cabinThemes'
import { updateCabinPropsAnimation } from './cabinProps'

export const CAR_COUNT = 16
export const CONSIST_TOTAL_LENGTH_M = (CAR_COUNT - 1) * CARRIAGE_PITCH_M + CARRIAGE_LENGTH_M

export type ConsistCarKind =
  | 'loco'
  | 'lounge'
  | 'salon'
  | 'sleeper'
  | 'bistro'
  | 'conservatory'
  | 'tail'

export interface ConsistCarSpec {
  index: number // 0..15
  carNumber: number // 1..16
  kind: ConsistCarKind
  label: string
  selectableId: CarriageId | null
}

/**
 * 16-Car Modern Nordic Global Express Consist Layout (~300 m long):
 * Car 0: Lead Locomotive
 * Car 1: Forward Panoramic Observation Lounge (`lounge` — hero anchor at s = trainS)
 * Car 2: Quiet Panoramic Salon Coach
 * Car 3: Nordic Sleeper Berth Coach A (`sleeper`)
 * Car 4–5: Nordic Sleeper Coaches B & C
 * Car 6: Grand Espresso Bistro & Dining Car (`bistro`)
 * Car 7: Panoramic Conservatory / Study Lounge
 * Car 8–10: Nordic Sleeper Coaches D, E & F
 * Car 11: Quiet Family Lounge Coach
 * Car 12: Second Tea & Bistro Coach
 * Car 13–14: Nordic Sleeper & Panoramic Coaches
 * Car 15: Rear Panoramic Observation Tail Car (`tail` + glowing red LED tail lightbar)
 */
export const CONSIST_MANIFEST: readonly ConsistCarSpec[] = [
  { index: 0, carNumber: 1, kind: 'loco', label: 'Car 01 · Lead Nordic Locomotive', selectableId: null },
  { index: 1, carNumber: 2, kind: 'lounge', label: 'Car 02 · Panoramic Lounge', selectableId: 'lounge' },
  { index: 2, carNumber: 3, kind: 'salon', label: 'Car 03 · Quiet Panoramic Salon', selectableId: null },
  { index: 3, carNumber: 4, kind: 'sleeper', label: 'Car 04 · Nordic Sleeper A', selectableId: 'sleeper' },
  { index: 4, carNumber: 5, kind: 'sleeper', label: 'Car 05 · Nordic Sleeper B', selectableId: null },
  { index: 5, carNumber: 6, kind: 'sleeper', label: 'Car 06 · Nordic Sleeper C', selectableId: null },
  { index: 6, carNumber: 7, kind: 'bistro', label: 'Car 07 · Espresso Bistro', selectableId: 'bistro' },
  { index: 7, carNumber: 8, kind: 'conservatory', label: 'Car 08 · Conservatory Lounge', selectableId: null },
  { index: 8, carNumber: 9, kind: 'sleeper', label: 'Car 09 · Nordic Sleeper D', selectableId: null },
  { index: 9, carNumber: 10, kind: 'sleeper', label: 'Car 10 · Nordic Sleeper E', selectableId: null },
  { index: 10, carNumber: 11, kind: 'sleeper', label: 'Car 11 · Nordic Sleeper F', selectableId: null },
  { index: 11, carNumber: 12, kind: 'salon', label: 'Car 12 · Family Lounge', selectableId: null },
  { index: 12, carNumber: 13, kind: 'bistro', label: 'Car 13 · Tea & Bistro Coach', selectableId: null },
  { index: 13, carNumber: 14, kind: 'sleeper', label: 'Car 14 · Nordic Sleeper G', selectableId: null },
  { index: 14, carNumber: 15, kind: 'salon', label: 'Car 15 · Rear Panoramic Salon', selectableId: null },
  { index: 15, carNumber: 16, kind: 'tail', label: 'Car 16 · Observation Tail', selectableId: 'tail' }
] as const

export const SELECTABLE_CAR_INDICES: Record<CarriageId, number> = {
  lounge: 1,
  sleeper: 3,
  bistro: 6,
  tail: 15
}

export interface ConsistMetrics {
  carCount: number
  totalLengthM: number
  instancedCoachCount: number
  instancedPoolDrawCalls: number
  activeCarIndex: number
}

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

const MAX_INSTANCED_COACHES = CAR_COUNT - 2 // Cars 1..14 (14 passenger coaches)

export class TrainConsist {
  public readonly group = new THREE.Group()
  public readonly palette: TrainMaterialPalette
  /** Hero built carriages: [Car 0 Loco, Car 1 Lounge, Car 3 Sleeper, Car 6 Bistro, Car 15 Tail] */
  public readonly carriages: readonly BuiltCarriage[]
  private readonly heroByCarIndex = new Map<number, BuiltCarriage>()
  private readonly selectableCars: Record<CarriageId, BuiltCarriage>

  /** Arc-length offsets of all 16 cars relative to `trainS` (trainS = Car 1 Lounge center!) */
  public readonly carArcOffsets: readonly number[] = Array.from(
    { length: CAR_COUNT },
    (_, i) => CARRIAGE_PITCH_M * (1 - i)
  )

  // GPU-Instanced Exterior Pools for all non-active passenger coaches (Cars 1..14 -> ~6-8 draw calls total!)
  private readonly instancedExteriorGroup = new THREE.Group()
  private readonly instancedParts: InstancedCoachExteriorPart[]
  private readonly instancedMeshes: THREE.InstancedMesh[] = []
  private lastInstancedCount = 0
  private lastActiveCarIndex = SELECTABLE_CAR_INDICES.lounge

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
  private readonly tmpScaleOne = new THREE.Vector3(1, 1, 1)
  private readonly tmpLocalCam = new THREE.Vector3()

  constructor(assets?: AssetRegistry | null) {
    this.group.name = 'TrainConsist_16CarExpress'
    this.palette = new TrainMaterialPalette()

    const loco = buildLocomotive(this.palette, assets)
    const lounge = buildPanoramaLoungeCar(this.palette, assets)
    const sleeper = buildSleeperBerthCar(this.palette, assets)
    const bistro = buildDiningBistroCar(this.palette, assets)
    const tail = buildRearTailCar(this.palette, assets)

    this.carriages = [loco, lounge, sleeper, bistro, tail]
    this.heroByCarIndex.set(0, loco)
    this.heroByCarIndex.set(SELECTABLE_CAR_INDICES.lounge, lounge)
    this.heroByCarIndex.set(SELECTABLE_CAR_INDICES.sleeper, sleeper)
    this.heroByCarIndex.set(SELECTABLE_CAR_INDICES.bistro, bistro)
    this.heroByCarIndex.set(SELECTABLE_CAR_INDICES.tail, tail)

    this.selectableCars = {
      lounge,
      sleeper,
      bistro,
      tail
    }

    for (const car of this.carriages) {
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

    this.palette.applyCabinTheme(this.activeTheme)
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
      activeCarIndex: this.lastActiveCarIndex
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

  public resolveCarriageId(id: CarriageId | string): CarriageId {
    if (id === 'sleeper') return 'sleeper'
    if (id === 'bistro' || id === 'cafe') return 'bistro'
    if (id === 'tail') return 'tail'
    return 'lounge'
  }

  public getCarriageIndex(id: CarriageId | string): number {
    return SELECTABLE_CAR_INDICES[this.resolveCarriageId(id)]
  }

  public getCarriageById(id: CarriageId | string): BuiltCarriage {
    return this.selectableCars[this.resolveCarriageId(id)]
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
    for (let i = 0; i < CAR_COUNT; i++) {
      const carS = trainS + this.carArcOffsets[i]
      const sFront = spline.sampleLocal(carS + BOGIE_OFFSET_Z)
      const sRear = spline.sampleLocal(carS - BOGIE_OFFSET_Z)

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

      // Gentle speed-proportional lateral sway & rail micro-cadence staggered along the 16-car consist
      const swayPhase = elapsed * (1.85 + speedRatio * 1.45) + i * 0.92
      const swayRoll = Math.sin(swayPhase) * 0.0055 * speedRatio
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
        for (let w = 0; w < hero.wheelPivots.length; w++) {
          hero.wheelPivots[w].rotation.x = this.wheelAngle
        }
      }
    }

    // 2. Mount full detailed Blender interior ONLY on the active selectable car in `window` / `cabin` modes;
    //    batch ALL other passenger coaches (Cars 1..14) into the GPU InstancedMesh exterior pools!
    const resolvedId = this.resolveCarriageId(opts.activeCarriage)
    const activeCarIndex = SELECTABLE_CAR_INDICES[resolvedId]
    this.lastActiveCarIndex = activeCarIndex
    const isInteriorView = opts.cameraMode === 'window' || opts.cameraMode === 'cabin'

    let instCount = 0
    for (let i = 1; i <= CAR_COUNT - 2; i++) {
      // Skip the active intermediate hero car ONLY when its cutaway/interior model is mounted!
      if (isInteriorView && i === activeCarIndex) continue
      const m = this.carMatrices[i]
      for (let p = 0; p < this.instancedMeshes.length; p++) {
        this.instancedMeshes[p].setMatrixAt(instCount, m)
      }
      instCount++
    }
    this.lastInstancedCount = instCount
    for (let p = 0; p < this.instancedMeshes.length; p++) {
      const im = this.instancedMeshes[p]
      im.count = instCount
      im.visible = instCount > 0
      if (instCount > 0) im.instanceMatrix.needsUpdate = true
    }

    // 3. Update shared TSL uniforms
    this.palette.shared.uTime.value = elapsed
    this.palette.shared.uDaylight.value = opts.daylightFactor
    this.palette.shared.uSkyHorizon.value.copy(opts.skyHorizon)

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
    const targetFlecks = opts.weather === 'snow' ? 1.0 : opts.weather === 'rain' ? 0.72 : 0.0
    this.palette.shared.uSnowFlecks.value = THREE.MathUtils.lerp(
      this.palette.shared.uSnowFlecks.value,
      targetFlecks,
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

    // 4. Visibility, Cutaway & Interior Lighting Discipline across all 5 Hero Carriages
    const activeCar = this.selectableCars[resolvedId]
    for (const [carIdx, car] of this.heroByCarIndex.entries()) {
      if (carIdx === 0) {
        car.root.visible = true
        continue
      }

      const isTail = carIdx === CAR_COUNT - 1
      const isSelected = car === activeCar

      // Intermediate hero cars (`lounge`, `sleeper`, `bistro`) only mount their full mesh when active in `window` / `cabin`!
      // Otherwise they are rendered via the lean GPU InstancedMesh exterior pools!
      car.root.visible = isTail || (isInteriorView && isSelected)

      const showDetailedInterior = isInteriorView && isSelected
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

      let targetRoof = 1.0
      let targetWallL = 1.0
      let targetWallR = 1.0

      if (opts.cameraMode === 'cabin' && isSelected) {
        targetRoof = 0.0
        car.root.updateMatrixWorld()
        this.tmpLocalCam.copy(opts.cameraWorldPos)
        car.root.worldToLocal(this.tmpLocalCam)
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

      // Activate practical interior PointLights ONLY on the active mounted interior car (0 lighting overhead on other 15 cars!)
      const nightLampBoost = THREE.MathUtils.lerp(1.75, 0.82, THREE.MathUtils.clamp(extLum, 0, 1))
      const lampIntensity = showDetailedInterior && opts.cabinLampsOn ? 2.25 * nightLampBoost : 0.0
      for (const l of car.interiorLights) {
        l.intensity = lampIntensity
      }
      if (car.stoveLight) {
        const flicker = 0.88 + 0.12 * Math.sin(elapsed * 7.5)
        const hearthBoost = THREE.MathUtils.lerp(1.42, 0.92, THREE.MathUtils.clamp(extLum, 0, 1))
        car.stoveLight.intensity =
          showDetailedInterior && opts.stoveLit ? 2.2 * flicker * hearthBoost : 0.0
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
    for (const part of this.instancedParts) {
      part.geometry.dispose()
      if (part.ownedMaterial) part.material.dispose()
    }
    disposeObject3D(this.group)
  }
}
