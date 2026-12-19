import * as THREE from 'three/webgpu'
import { terminusFoldNear } from '../world/terminus'
import type { StationPhase } from '../store/trainStore'
import {
  consolidateUntexturedStaticMeshes,
  mergeStaticMeshesByMaterial,
  type AssetRegistry,
  type ModelKey
} from '../core/Assets'
import { disposeObject3D } from '../core/disposeUtils'
import { WorldSpline, distanceToNearestStation, evaluateTrack2LateralOffset } from '../world/WorldSpline'
import {
  BOGIE_OFFSET_Z,
  CARRIAGE_FLOOR_Y,
  CARRIAGE_LENGTH_M,
  CARRIAGE_PITCH_M,
  CARRIAGE_WIDTH_M
} from './CarriageBuilder'
import type { TrainMaterialPalette } from './TrainMaterials'
import type { PassingShapeId, TrainModelId, TrainModelSpec } from '../rolling-stock/TrainModelSpec'
import {
  TRAIN_MODEL_REGISTRY,
  getPlayerFlagshipSpec,
  resolveRegionalPassingTrainSpec
} from '../rolling-stock/TrainModelRegistry'
import {
  applyPassingTrainLivery,
  createPassingLiveryMaterials,
  disposePassingLiveryMaterials,
  PAINT_LIFT_ATTRIBUTE,
  type PassingLiveryMaterials
} from '../train-exterior/PassingTrainLivery'

export const PASSING_TRAIN_CAR_COUNT = 9 // Lead Power Car + 7 Coaches + Rear Power Car (~170 m)
export const PASSING_TRAIN_SPEED_KMH = 165
export const PASSING_TRAIN_SPEED_MS = PASSING_TRAIN_SPEED_KMH / 3.6
export const PASSING_TRAIN_MIN_INTERVAL_SEC = 35
export const PASSING_TRAIN_MAX_INTERVAL_SEC = 50
export const PASSING_TRAIN_SPAWN_AHEAD_M = 820
export const PASSING_TRAIN_DESPAWN_BEHIND_M = 420

interface InstancedPartSpec {
  name: string
  geometry: THREE.BufferGeometry
  material: THREE.Material
}

type ShapeKey = PassingShapeId | 'shared'

interface ShapeSet {
  locoParts: InstancedPartSpec[]
  coachParts: InstancedPartSpec[]
  locoMeshes: THREE.InstancedMesh[]
  coachMeshes: THREE.InstancedMesh[]
}

const SHAPE_MODELS: Record<PassingShapeId, { loco: ModelKey; coach: ModelKey }> = {
  cr220j: { loco: 'passing-cr220j-power', coach: 'passing-cr220j-coach' },
  'avelia-liberty': { loco: 'passing-avelia-liberty-power', coach: 'passing-avelia-liberty-coach' },
  'tgv-m': { loco: 'passing-tgv-m-power', coach: 'passing-tgv-m-coach' }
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

function buildCompactPowerCarParts(
  palette: TrainMaterialPalette,
  liveryMats: PassingLiveryMaterials,
  assets?: AssetRegistry | null,
  modelKey: ModelKey = 'locomotive'
): InstancedPartSpec[] {
  if (assets && assets.hasModel(modelKey)) {
    const loco = assets.cloneModel(modelKey, { cloneMaterials: false })
    palette.bindGlbMaterials(loco)
    // Collapse all materials strictly into our 4 pooled regional livery buckets (<= 4 draw calls for BOTH power cars!)
    loco.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      obj.userData.sharedAssetGeom = true
      const m = Array.isArray(obj.material) ? obj.material[0] : obj.material
      if (!m) return
      if (m === palette.bodySlate || m === palette.bodyIvory || m === palette.swissWhite) {
        obj.material = liveryMats.body
      } else if (m === palette.swissRed) {
        obj.material = liveryMats.accent
      } else if (m === palette.headlampLens) {
        obj.material = liveryMats.headlamp
      } else {
        obj.material = liveryMats.dark
      }
    })
    mergeStaticMeshesByMaterial(loco)
    loco.updateMatrixWorld(true)

    const parts: InstancedPartSpec[] = []
    let idx = 0
    loco.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.geometry) return
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
      if (!mat) return
      const geom = obj.geometry.clone()
      geom.applyMatrix4(obj.matrixWorld)
      if (!obj.userData?.sharedAssetGeom) obj.geometry.dispose()
      parts.push({
        name: `PassingLoco_Part_${idx++}`,
        geometry: geom,
        material: mat
      })
    })
    if (parts.length > 0) return parts
  }

  // Fallback geometric streamlined power car (unit-test & no-GLB path -> 3 draw calls!)
  const hull = new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.08, 2.35, CARRIAGE_LENGTH_M - 0.5)
  hull.translate(0, CARRIAGE_FLOOR_Y + 1.18, 0)
  const band = new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.02, 0.96, CARRIAGE_LENGTH_M - 1.2)
  band.translate(0, CARRIAGE_FLOOR_Y + 1.56, 0)
  const stripe = new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.01, 0.32, 3.2)
  stripe.translate(0, CARRIAGE_FLOOR_Y + 0.52, CARRIAGE_LENGTH_M * 0.36)
  return [
    { name: 'PassingLoco_FallbackHull', geometry: hull, material: liveryMats.body },
    { name: 'PassingLoco_FallbackBand', geometry: band, material: liveryMats.dark },
    { name: 'PassingLoco_FallbackStripe', geometry: stripe, material: liveryMats.accent }
  ]
}

function buildCompactCoachParts(
  palette: TrainMaterialPalette,
  liveryMats: PassingLiveryMaterials,
  assets?: AssetRegistry | null,
  modelKey: ModelKey = 'coach-lounge'
): InstancedPartSpec[] {
  if (assets && assets.hasModel(modelKey)) {
    const shell = assets.cloneModel(modelKey, { cloneMaterials: false })
    const removeNodes: THREE.Object3D[] = []
    shell.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      const m = Array.isArray(obj.material) ? obj.material[0] : obj.material
      const k = (m?.name || '').toLowerCase().replace(/\.\d+$/, '')
      if (
        k.startsWith('theme_') ||
        k === 'frosted_glass' ||
        k === 'glass_clear' ||
        k === 'cove_led_warm' ||
        k === 'floor_led_dot'
      ) {
        removeNodes.push(obj)
      }
    })
    for (const r of removeNodes) r.parent?.remove(r)

    palette.bindGlbMaterials(shell)

    // Consolidate strictly into 4 pooled livery buckets (body, dark, accent, windows -> <= 4 draw calls for ALL 7 coaches!)
    shell.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      if (obj.material === liveryMats.accent) return
      obj.userData.sharedAssetGeom = true
      let cur: THREE.Object3D | null = obj
      let isWindow = false
      while (cur && cur !== shell) {
        if (cur.name === 'window_left' || cur.name === 'window_right') isWindow = true
        cur = cur.parent
      }
      const m = Array.isArray(obj.material) ? obj.material[0] : obj.material
      const k = (m?.name || '').toLowerCase().replace(/\.\d+$/, '')
      if (isWindow || k.includes('glass') || k.includes('window')) {
        obj.material = liveryMats.windows
      } else if (m === palette.swissRed) {
        obj.material = liveryMats.accent
      } else if (m === palette.bodySlate || m === palette.bodyIvory || m === palette.swissWhite) {
        obj.material = liveryMats.body
      } else {
        obj.material = liveryMats.dark
      }
    })
    consolidateUntexturedStaticMeshes(shell, {
      preserveMaterials: new Set<THREE.Material>([
        liveryMats.body,
        liveryMats.dark,
        liveryMats.accent,
        liveryMats.windows
      ])
    })
    mergeStaticMeshesByMaterial(shell)
    shell.updateMatrixWorld(true)

    const parts: InstancedPartSpec[] = []
    let idx = 0
    shell.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.geometry) return
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
      if (!mat) return
      const geom = obj.geometry.clone()
      geom.applyMatrix4(obj.matrixWorld)
      if (!obj.userData?.sharedAssetGeom) obj.geometry.dispose()
      parts.push({
        name: `PassingCoach_Part_${idx++}`,
        geometry: geom,
        material: mat
      })
    })
    if (parts.length > 0) return parts
  }

  return buildBoxCoachParts(liveryMats)
}

function buildBoxCoachParts(liveryMats: PassingLiveryMaterials): InstancedPartSpec[] {
  const hull = new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.04, 2.52, CARRIAGE_LENGTH_M - 0.08)
  hull.translate(0, CARRIAGE_FLOOR_Y + 1.24, 0)
  const winRibbon = new THREE.BoxGeometry(CARRIAGE_WIDTH_M + 0.01, 1.02, CARRIAGE_LENGTH_M - 1.6)
  winRibbon.translate(0, CARRIAGE_FLOOR_Y + 1.56, 0)
  const doors = new THREE.BoxGeometry(CARRIAGE_WIDTH_M + 0.02, 2.02, 1.25)
  doors.translate(0, CARRIAGE_FLOOR_Y + 1.02, CARRIAGE_LENGTH_M * 0.38)
  const underframe = new THREE.BoxGeometry(2.35, 0.72, CARRIAGE_LENGTH_M - 1.2)
  underframe.translate(0, 0.56, 0)
  return [
    { name: 'PassingCoach_FallbackHull', geometry: hull, material: liveryMats.body },
    { name: 'PassingCoach_FallbackWindows', geometry: winRibbon, material: liveryMats.windows },
    { name: 'PassingCoach_FallbackDoors', geometry: doors, material: liveryMats.accent },
    { name: 'PassingCoach_FallbackBogies', geometry: underframe, material: liveryMats.dark }
  ]
}

/**
 * Lightweight GPU-instanced Regional National Express gliding along parallel Track 2 (`+4.20 m` mainline,
 * smoothly fanning to `+8.76 m` around even-station island platforms).
 *
 * - Automatically wears the authentic local national railway livery via Layer 2 `TrainModelRegistry`:
 *   SBB Giruno (Europe), CR220J / CR400BF Fuxing (China), JR E5 Shinkansen (Japan), TGV M / TGV Lyria
 *   (France), TGV Lyria (UK), Avelia Liberty / Acela (North America).
 * - Models with a `passingShape` swap to their own power-car and coach shapes; only the active shape set draws.
 * - Total active draw calls: one per power-car part and coach part; only cars inside the camera view are instanced
 * - Total idle draw calls: `0` (`group.visible = false` between encounters)
 * - Zero runtime BufferGeometry/Material allocations & zero shader recompiles (`geoDelta = 0, texDelta = 0`)
 */
export class PassingTrainSystem {
  public readonly group = new THREE.Group()
  private readonly liveryMats: PassingLiveryMaterials
  private readonly shapeSets = new Map<ShapeKey, ShapeSet>()
  private locoMeshes: THREE.InstancedMesh[] = []
  private coachMeshes: THREE.InstancedMesh[] = []

  private activeSpec: TrainModelSpec = getPlayerFlagshipSpec()
  private active = false
  private headS = 0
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

  constructor(palette: TrainMaterialPalette, assets?: AssetRegistry | null) {
    this.group.name = 'PassingOncomingTrainSystem'
    this.group.visible = false
    this.liveryMats = createPassingLiveryMaterials(palette, this.activeSpec)

    this.addShapeSet(
      'shared',
      buildCompactPowerCarParts(palette, this.liveryMats, assets),
      buildCompactCoachParts(palette, this.liveryMats, assets)
    )
    for (const [shape, keys] of Object.entries(SHAPE_MODELS) as [PassingShapeId, { loco: ModelKey; coach: ModelKey }][]) {
      if (!assets?.hasModel(keys.loco) || !assets.hasModel(keys.coach)) continue
      this.addShapeSet(
        shape,
        buildCompactPowerCarParts(palette, this.liveryMats, assets, keys.loco),
        buildCompactCoachParts(palette, this.liveryMats, assets, keys.coach)
      )
    }
    this.useShapeFor(this.activeSpec)
  }

  private addShapeSet(key: ShapeKey, locoParts: InstancedPartSpec[], coachParts: InstancedPartSpec[]): void {
    const make = (part: InstancedPartSpec, count: number) => {
      const g = part.geometry
      if (!g.getAttribute(PAINT_LIFT_ATTRIBUTE)) g.setAttribute(PAINT_LIFT_ATTRIBUTE, new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count), 1))
      const im = new THREE.InstancedMesh(g, part.material, count)
      im.name = key === 'shared' ? part.name : `${part.name}_${key}`
      im.count = key === 'shared' ? count : 0
      im.visible = key === 'shared'
      im.frustumCulled = false
      im.castShadow = false
      im.receiveShadow = true
      this.group.add(im)
      return im
    }
    const coachCount = PASSING_TRAIN_CAR_COUNT - 2
    this.shapeSets.set(key, {
      locoParts,
      coachParts,
      locoMeshes: locoParts.map((p) => make(p, 2)),
      coachMeshes: coachParts.map((p) => make(p, coachCount))
    })
  }

  private useShapeFor(spec: TrainModelSpec): void {
    const key: ShapeKey = spec.passingShape && this.shapeSets.has(spec.passingShape) ? spec.passingShape : 'shared'
    const set = this.shapeSets.get(key)!
    if (set.locoMeshes === this.locoMeshes) return
    for (const im of [...this.locoMeshes, ...this.coachMeshes]) {
      im.count = 0
      im.visible = false
    }
    this.locoMeshes = set.locoMeshes
    this.coachMeshes = set.coachMeshes
  }

  private applySpec(spec: TrainModelSpec): void {
    this.activeSpec = spec
    applyPassingTrainLivery(this.liveryMats, spec)
    this.useShapeFor(spec)
    if (this.active && this.lastSpline) this.updateTransforms(this.lastSpline)
  }

  private nextIntervalSec(): number {
    // Deterministic LCG inside [35 .. 50] seconds
    this.seedState = (Math.imul(this.seedState, 1664525) + 1013904223) >>> 0
    const u = this.seedState / 4294967296
    return PASSING_TRAIN_MIN_INTERVAL_SEC + u * (PASSING_TRAIN_MAX_INTERVAL_SEC - PASSING_TRAIN_MIN_INTERVAL_SEC)
  }

  public getDrawCallCount(): number {
    return this.locoMeshes.length + this.coachMeshes.length
  }

  public getActiveModelSpec(): TrainModelSpec {
    return this.activeSpec
  }

  /**
   * Resolve and apply the regional passing-train livery in-place onto the pooled GPU-instanced
   * materials (zero allocations, zero draw-call growth, zero shader recompiles).
   */
  public setRegionContext(region?: PassingTrainRegionContext | null): TrainModelSpec {
    const resolved = resolveRegionalPassingTrainSpec(
      region?.stationCountry,
      region?.continentBand,
      this.encountersCompleted
    )
    if (resolved.id !== this.activeSpec.id) this.applySpec(resolved)
    return this.activeSpec
  }

  public setModelForTest(id: TrainModelId): void {
    this.applySpec(TRAIN_MODEL_REGISTRY[id])
  }

  public getSnapshot(): PassingTrainStateSnapshot {
    return {
      active: this.active,
      headS: this.headS,
      speedKmh: this.active ? PASSING_TRAIN_SPEED_KMH : 0,
      carCount: PASSING_TRAIN_CAR_COUNT,
      drawCallCount: this.active ? this.getDrawCallCount() : 0,
      encountersCompleted: this.encountersCompleted,
      whooshesTriggered: this.whooshesTriggered,
      modelId: this.activeSpec.id,
      modelName: this.activeSpec.displayName,
      operator: this.activeSpec.operator,
      country: this.activeSpec.country,
      bodyHex: this.activeSpec.exteriorLivery.bodyHex,
      accentStripeHex: this.activeSpec.exteriorLivery.accentStripeHex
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
    this.headS = trainS + leadAheadM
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

    // Keep regional livery synchronized while idle so every new encounter wears the local national livery
    if (!this.active && region) {
      this.setRegionContext(region)
    }

    if (!this.active) {
      // Spawn periodically while cruising on open mainline (safely suppressed during station dwells/approaches)
      const distStation = distanceToNearestStation(trainS)
      const canSpawn =
        stationPhase === 'cruising' &&
        playerSpeedMs >= 16.0 &&
        distStation >= 780 &&
        terminusFoldNear(trainS, PASSING_TRAIN_SPAWN_AHEAD_M + 600) === null
      if (canSpawn) {
        this.cooldownSec -= Math.max(0, dt)
        if (this.cooldownSec <= 0) {
          if (region) this.setRegionContext(region)
          this.active = true
          this.headS = trainS + PASSING_TRAIN_SPAWN_AHEAD_M
          this.whooshFiredThisPass = false
          this.group.visible = true
        }
      }
    }

    if (this.active) {
      const prevHeadS = this.headS
      this.headS -= PASSING_TRAIN_SPEED_MS * Math.max(0, dt)

      // Fire Doppler aerodynamic whoosh right as the oncoming nose sweeps past the player's carriage (+18m)!
      const passThresholdS = trainS + 18.0
      if (!this.whooshFiredThisPass && prevHeadS >= passThresholdS && this.headS <= passThresholdS) {
        this.whooshFiredThisPass = true
        this.whooshesTriggered += 1
        triggeredWhoosh = true
        const closingKmh = playerSpeedMs * 3.6 + PASSING_TRAIN_SPEED_KMH
        whooshIntensity = THREE.MathUtils.clamp(closingKmh / 350, 0.72, 1.25)
      }

      const tailS = this.headS + (PASSING_TRAIN_CAR_COUNT - 1) * CARRIAGE_PITCH_M
      if (tailS < trainS - PASSING_TRAIN_DESPAWN_BEHIND_M) {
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
    return out.copy(smp.pos).addScaledVector(smp.right, lat)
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
    let coachIdx = 0
    let locoIdx = 0
    for (let i = 0; i < PASSING_TRAIN_CAR_COUNT; i++) {
      // Head car is at `headS`, trailing cars extend in `+s` behind it as the train runs in `-s`!
      const carS = this.headS + i * CARRIAGE_PITCH_M
      const frontS = carS - BOGIE_OFFSET_Z // Nose points toward `-s` (approaching player!)
      const rearS = carS + BOGIE_OFFSET_Z
      this.sampleTrack2Bogie(spline, frontS, this.tmpFront)
      this.sampleTrack2Bogie(spline, rearS, this.tmpRear)
      const midSmp = spline.sampleLocal(carS)

      this.tmpCenter.addVectors(this.tmpFront, this.tmpRear).multiplyScalar(0.5)
      this.tmpForward.subVectors(this.tmpFront, this.tmpRear).normalize()
      this.tmpLeft.crossVectors(midSmp.up, this.tmpForward).normalize()
      this.tmpUp.crossVectors(this.tmpForward, this.tmpLeft).normalize()
      this.tmpBasis.makeBasis(this.tmpLeft, this.tmpUp, this.tmpForward)
      this.tmpCarMat.copy(this.tmpBasis).setPosition(this.tmpCenter)
      if (i === 0) this.liveryMats.uLeadCarPos.value.copy(this.tmpCenter)

      if (this.viewFrustum) {
        this.carSphere.center.copy(this.tmpCenter)
        if (!this.viewFrustum.intersectsSphere(this.carSphere)) continue
      }

      if (i === 0 || i === PASSING_TRAIN_CAR_COUNT - 1) {
        // Mirrored rear power car rotated 180 deg around local Y
        if (i > 0) this.tmpCarMat.multiply(this.flipYMat)
        for (let pi = 0; pi < this.locoMeshes.length; pi++) {
          this.locoMeshes[pi].setMatrixAt(locoIdx, this.tmpCarMat)
        }
        locoIdx += 1
      } else {
        for (let pi = 0; pi < this.coachMeshes.length; pi++) {
          this.coachMeshes[pi].setMatrixAt(coachIdx, this.tmpCarMat)
        }
        coachIdx += 1
      }
    }

    const setCount = (meshes: THREE.InstancedMesh[], count: number) => {
      for (const im of meshes) {
        im.count = count
        im.visible = count > 0
        im.instanceMatrix.needsUpdate = true
      }
    }
    setCount(this.locoMeshes, locoIdx)
    setCount(this.coachMeshes, coachIdx)
  }

  public dispose(): void {
    for (const set of this.shapeSets.values()) {
      for (const p of [...set.locoParts, ...set.coachParts]) p.geometry.dispose()
    }
    disposePassingLiveryMaterials(this.liveryMats)
    disposeObject3D(this.group)
  }
}
