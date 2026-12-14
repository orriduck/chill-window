import * as THREE from 'three/webgpu'
import { color, float } from 'three/tsl'
import type { StationPhase } from '../store/trainStore'
import {
  consolidateUntexturedStaticMeshes,
  mergeStaticMeshesByMaterial,
  type AssetRegistry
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

export const PASSING_TRAIN_CAR_COUNT = 9 // Lead SBB Giruno Power Car + 7 Coaches + Rear Power Car (~170 m)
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
  ownedMaterial?: boolean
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
}

function buildCompactPowerCarParts(
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null
): InstancedPartSpec[] {
  if (assets && assets.hasModel('locomotive')) {
    const loco = assets.cloneModel('locomotive', { cloneMaterials: false })
    palette.bindGlbMaterials(loco)
    // Collapse all non-primary accents into 4 clean material buckets (<= 4 draw calls for BOTH lead & rear power cars!)
    loco.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      obj.userData.sharedAssetGeom = true
      const m = Array.isArray(obj.material) ? obj.material[0] : obj.material
      if (!m) return
      if (m === palette.bodySlate || m === palette.bodyIvory || m === palette.swissWhite) {
        obj.material = palette.bodySlate
      } else if (m === palette.swissRed) {
        obj.material = palette.swissRed
      } else if (m === palette.headlampLens) {
        obj.material = palette.headlampLens
      } else {
        obj.material = palette.bodySlateDark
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

  // Fallback geometric streamlined SBB Giruno power car (unit-test & no-GLB path -> 3 draw calls!)
  const hull = new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.08, 2.35, CARRIAGE_LENGTH_M - 0.5)
  hull.translate(0, CARRIAGE_FLOOR_Y + 1.18, 0)
  const band = new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.02, 0.96, CARRIAGE_LENGTH_M - 1.2)
  band.translate(0, CARRIAGE_FLOOR_Y + 1.56, 0)
  const stripe = new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.01, 0.32, 3.2)
  stripe.translate(0, CARRIAGE_FLOOR_Y + 0.52, CARRIAGE_LENGTH_M * 0.36)
  return [
    { name: 'PassingLoco_FallbackHull', geometry: hull, material: palette.bodySlate },
    { name: 'PassingLoco_FallbackBand', geometry: band, material: palette.bodySlateDark },
    { name: 'PassingLoco_FallbackStripe', geometry: stripe, material: palette.swissRed }
  ]
}

function buildCompactCoachParts(
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null
): InstancedPartSpec[] {
  const duskRibbon = float(1.0).sub(palette.shared.uDaylight).clamp(0.0, 1.0)
  const winBandMat = new THREE.MeshStandardNodeMaterial({
    color: '#10151c',
    roughness: 0.16,
    metalness: 0.28
  })
  winBandMat.emissiveNode = color('#ffb85c').mul(
    palette.shared.uInteriorGlow.mul(duskRibbon.mul(0.86).add(0.03))
  )

  if (assets && assets.hasModel('coach-lounge')) {
    const shell = assets.cloneModel('coach-lounge', { cloneMaterials: false })
    const removeNodes: THREE.Object3D[] = []
    shell.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      const m = Array.isArray(obj.material) ? obj.material[0] : obj.material
      const k = (m?.name || '').toLowerCase().replace(/\.\d+$/, '')
      if (
        k === 'theme_wainscot' ||
        k === 'theme_ceiling' ||
        k === 'theme_floor' ||
        k === 'theme_acoustic_panel' ||
        k === 'frosted_glass' ||
        k === 'cove_led_warm' ||
        k === 'floor_led_dot'
      ) {
        removeNodes.push(obj)
      }
    })
    for (const r of removeNodes) r.parent?.remove(r)

    palette.bindGlbMaterials(shell)
    // Consolidate strictly into 4 buckets (bodySlate, bodySlateDark, swissRed, winBandMat -> <= 4 draw calls for ALL 7 coaches!)
    shell.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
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
        obj.material = winBandMat
      } else if (m === palette.swissRed) {
        obj.material = palette.swissRed
      } else if (m === palette.bodySlate || m === palette.bodyIvory || m === palette.swissWhite) {
        obj.material = palette.bodySlate
      } else {
        obj.material = palette.bodySlateDark
      }
    })
    consolidateUntexturedStaticMeshes(shell, {
      preserveMaterials: new Set<THREE.Material>([
        palette.bodySlate,
        palette.bodySlateDark,
        palette.swissRed,
        winBandMat
      ])
    })
    mergeStaticMeshesByMaterial(shell)
    shell.updateMatrixWorld(true)

    const parts: InstancedPartSpec[] = []
    let idx = 0
    let usedWinMat = false
    shell.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.geometry) return
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
      if (!mat) return
      const geom = obj.geometry.clone()
      geom.applyMatrix4(obj.matrixWorld)
      if (!obj.userData?.sharedAssetGeom) obj.geometry.dispose()
      if (mat === winBandMat) usedWinMat = true
      parts.push({
        name: `PassingCoach_Part_${idx++}`,
        geometry: geom,
        material: mat,
        ownedMaterial: mat === winBandMat
      })
    })
    if (!usedWinMat) winBandMat.dispose()
    if (parts.length > 0) return parts
  }

  // Lean fallback 4-part coach silhouette
  const hull = new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.04, 2.52, CARRIAGE_LENGTH_M - 0.08)
  hull.translate(0, CARRIAGE_FLOOR_Y + 1.24, 0)
  const winRibbon = new THREE.BoxGeometry(CARRIAGE_WIDTH_M + 0.01, 1.02, CARRIAGE_LENGTH_M - 1.6)
  winRibbon.translate(0, CARRIAGE_FLOOR_Y + 1.56, 0)
  const doors = new THREE.BoxGeometry(CARRIAGE_WIDTH_M + 0.02, 2.02, 1.25)
  doors.translate(0, CARRIAGE_FLOOR_Y + 1.02, CARRIAGE_LENGTH_M * 0.38)
  const underframe = new THREE.BoxGeometry(2.35, 0.72, CARRIAGE_LENGTH_M - 1.2)
  underframe.translate(0, 0.56, 0)
  return [
    { name: 'PassingCoach_FallbackHull', geometry: hull, material: palette.bodySlate },
    { name: 'PassingCoach_FallbackWindows', geometry: winRibbon, material: winBandMat, ownedMaterial: true },
    { name: 'PassingCoach_FallbackDoors', geometry: doors, material: palette.swissRed },
    { name: 'PassingCoach_FallbackBogies', geometry: underframe, material: palette.bodySlateDark }
  ]
}

/**
 * Lightweight GPU-instanced Oncoming SBB Giruno Express gliding along parallel Track 2 (`+4.20 m` mainline,
 * smoothly fanning to `+8.76 m` around even-station island platforms).
 *
 * - Total active draw calls: `<= 8` (4 instanced power-car parts × 2 ends + 4 instanced coach parts × 7 coaches)
 * - Total idle draw calls: `0` (`group.visible = false` between encounters)
 * - Zero runtime BufferGeometry/Material allocations (strict `geoDelta = 0, texDelta = 0`)
 * - Fires `triggeredWhoosh = true` right as the oncoming nose sweeps past the player's active carriage!
 */
export class PassingTrainSystem {
  public readonly group = new THREE.Group()
  private readonly locoParts: InstancedPartSpec[]
  private readonly locoMeshes: THREE.InstancedMesh[] = []
  private readonly coachParts: InstancedPartSpec[]
  private readonly coachMeshes: THREE.InstancedMesh[] = []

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

  constructor(palette: TrainMaterialPalette, assets?: AssetRegistry | null) {
    this.group.name = 'PassingOncomingTrainSystem'
    this.group.visible = false

    this.locoParts = buildCompactPowerCarParts(palette, assets)
    for (const part of this.locoParts) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, 2)
      im.name = part.name
      im.count = 2
      im.frustumCulled = false
      im.castShadow = false
      im.receiveShadow = true
      this.locoMeshes.push(im)
      this.group.add(im)
    }

    const coachCount = PASSING_TRAIN_CAR_COUNT - 2
    this.coachParts = buildCompactCoachParts(palette, assets)
    for (const part of this.coachParts) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, coachCount)
      im.name = part.name
      im.count = coachCount
      im.frustumCulled = false
      im.castShadow = false
      im.receiveShadow = true
      this.coachMeshes.push(im)
      this.group.add(im)
    }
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

  public getSnapshot(): PassingTrainStateSnapshot {
    return {
      active: this.active,
      headS: this.headS,
      speedKmh: this.active ? PASSING_TRAIN_SPEED_KMH : 0,
      carCount: PASSING_TRAIN_CAR_COUNT,
      drawCallCount: this.active ? this.getDrawCallCount() : 0,
      encountersCompleted: this.encountersCompleted,
      whooshesTriggered: this.whooshesTriggered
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
   * Deterministic showcase / test trigger placing the oncoming 9-car SBB Giruno on Track 2
   * `leadAheadM` ahead of the player's `trainS`.
   */
  public spawnNow(spline: WorldSpline, trainS: number, leadAheadM = 65): void {
    this.active = true
    this.headS = trainS + leadAheadM
    this.whooshFiredThisPass = leadAheadM < 18
    this.group.visible = true
    this.updateTransforms(spline)
  }

  public update(
    spline: WorldSpline,
    trainS: number,
    dt: number,
    playerSpeedMs: number,
    stationPhase: StationPhase
  ): PassingTrainUpdateResult {
    let triggeredWhoosh = false
    let whooshIntensity = 0

    if (!this.active) {
      // Spawn periodically while cruising on open mainline (safely suppressed during station dwells/approaches)
      const distStation = distanceToNearestStation(trainS)
      const canSpawn =
        stationPhase === 'cruising' &&
        playerSpeedMs >= 16.0 &&
        distStation >= 780
      if (canSpawn) {
        this.cooldownSec -= Math.max(0, dt)
        if (this.cooldownSec <= 0) {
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

  private updateTransforms(spline: WorldSpline): void {
    let coachIdx = 0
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

      if (i === 0) {
        for (let pi = 0; pi < this.locoMeshes.length; pi++) {
          this.locoMeshes[pi].setMatrixAt(0, this.tmpCarMat)
        }
      } else if (i === PASSING_TRAIN_CAR_COUNT - 1) {
        // Mirrored rear power car rotated 180 deg around local Y
        this.tmpCarMat.multiply(this.flipYMat)
        for (let pi = 0; pi < this.locoMeshes.length; pi++) {
          this.locoMeshes[pi].setMatrixAt(1, this.tmpCarMat)
        }
      } else {
        for (let pi = 0; pi < this.coachMeshes.length; pi++) {
          this.coachMeshes[pi].setMatrixAt(coachIdx, this.tmpCarMat)
        }
        coachIdx += 1
      }
    }

    for (let pi = 0; pi < this.locoMeshes.length; pi++) {
      this.locoMeshes[pi].instanceMatrix.needsUpdate = true
    }
    for (let pi = 0; pi < this.coachMeshes.length; pi++) {
      this.coachMeshes[pi].instanceMatrix.needsUpdate = true
    }
  }

  public dispose(): void {
    for (const p of this.locoParts) {
      p.geometry.dispose()
      if (p.ownedMaterial) p.material.dispose()
    }
    for (const p of this.coachParts) {
      p.geometry.dispose()
      if (p.ownedMaterial) p.material.dispose()
    }
    disposeObject3D(this.group)
  }
}
