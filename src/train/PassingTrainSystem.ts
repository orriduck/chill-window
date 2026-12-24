import * as THREE from 'three/webgpu'
import { terminusFoldNear } from '../world/terminus'
import type { StationPhase } from '../store/trainStore'
import { WorldSpline, distanceToNearestStation, evaluateTrack2LateralOffset } from '../world/WorldSpline'
import { BOGIE_OFFSET_Z, CARRIAGE_LENGTH_M, CARRIAGE_PITCH_M } from './CarriageBuilder'
import { instanceCarParts, type TrainCarPart, type TrainExteriors } from './TrainExteriors'
import type { TrainModelId, TrainModelSpec } from '../rolling-stock/TrainModelSpec'
import {
  TRAIN_MODEL_REGISTRY,
  getPlayerFlagshipSpec,
  resolveRegionalPassingTrainSpec
} from '../rolling-stock/TrainModelRegistry'

export const PASSING_TRAIN_CAR_COUNT = 9 // Lead Power Car + 7 Coaches + Rear Power Car (~170 m)
export const PASSING_TRAIN_SPEED_KMH = 165
export const PASSING_TRAIN_SPEED_MS = PASSING_TRAIN_SPEED_KMH / 3.6
export const PASSING_TRAIN_MIN_INTERVAL_SEC = 35
export const PASSING_TRAIN_MAX_INTERVAL_SEC = 50
export const PASSING_TRAIN_SPAWN_AHEAD_M = 820
export const PASSING_TRAIN_DESPAWN_BEHIND_M = 420

interface TrainSet {
  spec: TrainModelSpec
  group: THREE.Group
  /** Its shaders are ready, so the train can come without a stall. */
  ready: boolean
  lead: THREE.InstancedMesh[]
  coach: THREE.InstancedMesh[]
  rear: THREE.InstancedMesh[]
}

export interface PassingTrainRegionContext {
  stationCountry?: string | null
  continentBand?: string | null
}

export interface PassingTrainUpdateResult {
  active: boolean
  headS: number
  triggeredWhoosh: boolean
  whooshIntensity: number
}

export interface PassingTrainStateSnapshot {
  active: boolean
  headS: number
  speedKmh: number
  carCount: number
  drawCallCount: number
  encountersCompleted: number
  whooshesTriggered: number
  modelId: TrainModelId
  modelName: string
  operator: string
  country: string
  bodyHex: string
  accentStripeHex: string
}

/**
 * The oncoming regional express on Track 2 (`+4.20 m`, out to `+8.76 m` around even-station island platforms).
 *
 * - `TrainModelRegistry` picks the type by region; it draws the same model as the player's train of that type.
 * - Only cars inside the camera view are instanced; nothing draws between encounters.
 * - A new type is built and compiled while no train is on the line.
 */
export class PassingTrainSystem {
  public readonly group = new THREE.Group()
  private readonly sets = new Map<TrainModelId, TrainSet>()
  private current: TrainSet | null = null
  private asyncCompile: ((obj: THREE.Object3D, distinct?: boolean) => Promise<void>) | null = null

  private active = false
  private headS = 0
  /** The way of the player's train when this one came: it runs against it. */
  private way: 1 | -1 = 1
  private whooshFiredThisPass = false
  private cooldownSec = 26 // First encounter arrives ~26s into open mainline cruise, then 35-50s
  private seedState = 0x51a7c3
  private encountersCompleted = 0
  private whooshesTriggered = 0

  // Zero-GC scratch objects
  private readonly tmpFront = new THREE.Vector3()
  private readonly tmpRear = new THREE.Vector3()
  private readonly tmpCenter = new THREE.Vector3()
  private readonly tmpForward = new THREE.Vector3()
  private readonly tmpUp = new THREE.Vector3()
  private readonly tmpLeft = new THREE.Vector3()
  private readonly tmpBasis = new THREE.Matrix4()
  private readonly tmpCarMat = new THREE.Matrix4()
  private readonly flipYMat = new THREE.Matrix4().makeRotationY(Math.PI)
  private readonly carSphere = new THREE.Sphere(new THREE.Vector3(), CARRIAGE_LENGTH_M * 0.5 + 6)
  private viewFrustum: THREE.Frustum | null = null
  private readonly cullFrustum = new THREE.Frustum()
  private readonly cullProj = new THREE.Matrix4()
  private lastSpline: WorldSpline | null = null

  constructor(private readonly exteriors: TrainExteriors) {
    this.group.name = 'PassingOncomingTrainSystem'
    this.group.visible = false
    this.applySpec(getPlayerFlagshipSpec(), true)
  }

  public setAsyncCompiler(fn: ((obj: THREE.Object3D, distinct?: boolean) => Promise<void>) | null): void {
    this.asyncCompile = fn
  }

  private setFor(spec: TrainModelSpec, now: boolean): TrainSet | null {
    const known = this.sets.get(spec.id)
    if (known) return known
    const exterior = now ? this.exteriors.get(spec) : this.exteriors.prepare(spec)
    if (!exterior) return null
    const make = (part: TrainCarPart, count: number) => {
      const meshes = instanceCarParts(exterior[part], count, `Passing_${part}_${spec.id}`)
      for (const mesh of meshes) mesh.frustumCulled = false
      return meshes
    }
    const set: TrainSet = {
      spec,
      group: new THREE.Group(),
      ready: !this.asyncCompile,
      lead: make('lead', 1),
      coach: make('coach', PASSING_TRAIN_CAR_COUNT - 2),
      rear: make('rear', 1)
    }
    set.group.name = `PassingTrain_${spec.id}`
    set.group.add(...set.lead, ...set.coach, ...set.rear)
    this.sets.set(spec.id, set)
    const done = () => {
      set.ready = true
    }
    this.asyncCompile?.(set.group, true).then(done, done)
    return set
  }

  private applySpec(spec: TrainModelSpec, now = false): void {
    const set = this.setFor(spec, now)
    if (!set || set === this.current) return
    this.current?.group.removeFromParent()
    this.current = set
    this.group.add(set.group)
    if (this.active && this.lastSpline) this.updateTransforms(this.lastSpline)
  }

  private nextIntervalSec(): number {
    // Deterministic LCG inside [35 .. 50] seconds
    this.seedState = (Math.imul(this.seedState, 1664525) + 1013904223) >>> 0
    const u = this.seedState / 4294967296
    return PASSING_TRAIN_MIN_INTERVAL_SEC + u * (PASSING_TRAIN_MAX_INTERVAL_SEC - PASSING_TRAIN_MIN_INTERVAL_SEC)
  }

  public getActiveModelSpec(): TrainModelSpec {
    return this.current?.spec ?? getPlayerFlagshipSpec()
  }

  /** Choose the train type of the region for the next encounter. */
  public setRegionContext(region?: PassingTrainRegionContext | null): TrainModelSpec {
    const resolved = resolveRegionalPassingTrainSpec(
      region?.stationCountry,
      region?.continentBand,
      this.encountersCompleted
    )
    if (resolved.id !== this.current?.spec.id) this.applySpec(resolved)
    return this.getActiveModelSpec()
  }

  public setModelForTest(id: TrainModelId): void {
    this.applySpec(TRAIN_MODEL_REGISTRY[id], true)
  }

  public getSnapshot(): PassingTrainStateSnapshot {
    const spec = this.getActiveModelSpec()
    const set = this.current
    return {
      active: this.active,
      headS: this.headS,
      speedKmh: this.active ? PASSING_TRAIN_SPEED_KMH : 0,
      carCount: PASSING_TRAIN_CAR_COUNT,
      drawCallCount: this.active && set ? set.lead.length + set.coach.length + set.rear.length : 0,
      encountersCompleted: this.encountersCompleted,
      whooshesTriggered: this.whooshesTriggered,
      modelId: spec.id,
      modelName: spec.displayName,
      operator: spec.operator,
      country: spec.country,
      bodyHex: spec.exteriorLivery.bodyHex,
      accentStripeHex: spec.exteriorLivery.accentStripeHex
    }
  }

  public reset(cooldownSec = 28): void {
    this.active = false
    this.headS = 0
    this.whooshFiredThisPass = false
    this.cooldownSec = cooldownSec
    this.group.visible = false
  }

  /**
   * Deterministic showcase / test trigger placing the oncoming 9-car regional express on Track 2
   * `leadAheadM` ahead of the player's `trainS`.
   */
  public spawnNow(
    spline: WorldSpline,
    trainS: number,
    leadAheadM = 65,
    region?: PassingTrainRegionContext | null
  ): void {
    if (region) {
      this.setRegionContext(region)
    }
    this.active = true
    this.way = spline.heading
    this.headS = trainS + this.way * leadAheadM
    this.whooshFiredThisPass = leadAheadM < 18
    this.group.visible = true
    this.viewFrustum = null
    this.updateTransforms(spline)
  }

  public update(
    spline: WorldSpline,
    trainS: number,
    dt: number,
    playerSpeedMs: number,
    stationPhase: StationPhase,
    region?: PassingTrainRegionContext | null
  ): PassingTrainUpdateResult {
    this.viewFrustum = null
    let triggeredWhoosh = false
    let whooshIntensity = 0

    if (!this.active && region) {
      this.setRegionContext(region)
    }

    if (!this.active) {
      // Spawn periodically while cruising on open mainline (safely suppressed during station dwells/approaches)
      const distStation = distanceToNearestStation(trainS)
      const canSpawn =
        this.current?.ready === true &&
        !spline.bostonDeparture &&
        stationPhase === 'cruising' &&
        playerSpeedMs >= 16.0 &&
        distStation >= 780 &&
        terminusFoldNear(trainS, PASSING_TRAIN_SPAWN_AHEAD_M + 600) === null
      if (canSpawn) {
        this.cooldownSec -= Math.max(0, dt)
        if (this.cooldownSec <= 0) {
          if (region) this.setRegionContext(region)
          this.active = true
          this.way = spline.heading
          this.headS = trainS + this.way * PASSING_TRAIN_SPAWN_AHEAD_M
          this.whooshFiredThisPass = false
          this.group.visible = true
        }
      }
    }

    if (this.active) {
      const prevHeadS = this.headS
      this.headS -= this.way * PASSING_TRAIN_SPEED_MS * Math.max(0, dt)

      // Fire Doppler aerodynamic whoosh right as the oncoming nose sweeps past the player's carriage (+18m)!
      const passThresholdS = trainS + this.way * 18.0
      if (!this.whooshFiredThisPass && this.way * (prevHeadS - passThresholdS) >= 0 && this.way * (this.headS - passThresholdS) <= 0) {
        this.whooshFiredThisPass = true
        this.whooshesTriggered += 1
        triggeredWhoosh = true
        const closingKmh = playerSpeedMs * 3.6 + PASSING_TRAIN_SPEED_KMH
        whooshIntensity = THREE.MathUtils.clamp(closingKmh / 350, 0.72, 1.25)
      }

      const tailS = this.headS + this.way * (PASSING_TRAIN_CAR_COUNT - 1) * CARRIAGE_PITCH_M
      if (this.way * (tailS - trainS) < -PASSING_TRAIN_DESPAWN_BEHIND_M) {
        this.active = false
        this.group.visible = false
        this.encountersCompleted += 1
        this.cooldownSec = this.nextIntervalSec()
      } else {
        this.updateTransforms(spline)
      }
    }

    return {
      active: this.active,
      headS: this.headS,
      triggeredWhoosh,
      whooshIntensity
    }
  }

  private sampleTrack2Bogie(spline: WorldSpline, s: number, out: THREE.Vector3): THREE.Vector3 {
    const smp = spline.sampleLocal(s)
    const lat = evaluateTrack2LateralOffset(s)
    return out.copy(smp.pos).addScaledVector(smp.flatRight, lat)
  }

  /** Draw only the cars inside the camera's view (call after the camera moves this frame). */
  public cullToCamera(camera: THREE.Camera): void {
    if (!this.active || !this.lastSpline) return
    camera.updateMatrixWorld()
    this.cullProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.viewFrustum = this.cullFrustum.setFromProjectionMatrix(this.cullProj)
    this.updateTransforms(this.lastSpline)
    this.viewFrustum = null
  }

  private updateTransforms(spline: WorldSpline): void {
    this.lastSpline = spline
    const set = this.current
    if (!set) return
    const counts = { lead: 0, coach: 0, rear: 0 }
    for (let i = 0; i < PASSING_TRAIN_CAR_COUNT; i++) {
      const carS = this.headS + this.way * i * CARRIAGE_PITCH_M
      const frontS = carS - this.way * BOGIE_OFFSET_Z
      const rearS = carS + this.way * BOGIE_OFFSET_Z
      this.sampleTrack2Bogie(spline, frontS, this.tmpFront)
      this.sampleTrack2Bogie(spline, rearS, this.tmpRear)
      const midSmp = spline.sampleLocal(carS)

      this.tmpCenter.addVectors(this.tmpFront, this.tmpRear).multiplyScalar(0.5)
      this.tmpForward.subVectors(this.tmpFront, this.tmpRear).normalize()
      this.tmpLeft.crossVectors(midSmp.up, this.tmpForward).normalize()
      this.tmpUp.crossVectors(this.tmpForward, this.tmpLeft).normalize()
      this.tmpBasis.makeBasis(this.tmpLeft, this.tmpUp, this.tmpForward)
      this.tmpCarMat.copy(this.tmpBasis).setPosition(this.tmpCenter)

      if (this.viewFrustum) {
        this.carSphere.center.copy(this.tmpCenter)
        if (!this.viewFrustum.intersectsSphere(this.carSphere)) continue
      }

      const part: TrainCarPart = i === 0 ? 'lead' : i === PASSING_TRAIN_CAR_COUNT - 1 ? 'rear' : 'coach'
      if (part === 'rear') this.tmpCarMat.multiply(this.flipYMat)
      for (const mesh of set[part]) mesh.setMatrixAt(counts[part], this.tmpCarMat)
      counts[part] += 1
    }

    for (const part of ['lead', 'coach', 'rear'] as const) {
      for (const mesh of set[part]) {
        mesh.count = counts[part]
        mesh.visible = counts[part] > 0
        mesh.instanceMatrix.needsUpdate = true
      }
    }
  }

  public dispose(): void {
    for (const set of this.sets.values()) {
      for (const mesh of [...set.lead, ...set.coach, ...set.rear]) mesh.dispose()
    }
    this.group.clear()
  }
}
