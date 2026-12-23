import * as THREE from 'three/webgpu'
import { mergeStaticMeshesByMaterial, type AssetRegistry, type ModelKey } from '../core/Assets'
import { PASSING_SHAPE_MODELS, type ParkedTrainModelSpec, type YardTrainModel } from '../rolling-stock/TrainModelRegistry'
import type { TrainModelSpec } from '../rolling-stock/TrainModelSpec'
import { ensurePaintLiftAttribute, type PassingLiveryMaterials } from '../train-exterior/PassingTrainLivery'

export const PARKED_TRAIN_CAR_COUNT = 6 // Lead power car + 4 coaches + mirrored rear power car
export const PARKED_TRAIN_PITCH_M = 18.85
export const PARKED_TRAIN_START_Z = -18.0
/** Camera distance (m) beyond which a parked regional express swaps from full LOD0 to sculpted `coach-lounge-lod.glb`. */
export const PARKED_TRAIN_LOD_DIST_M = 120.0

/** Shortest Euclidean distance (m) from a world camera position to the 6-car parked consist centerline segment. */
export function computeParkedTrainLodDistance(
  cameraWorldPos: THREE.Vector3,
  headWorldPos: THREE.Vector3,
  tailWorldPos: THREE.Vector3
): number {
  const vx = tailWorldPos.x - headWorldPos.x
  const vy = tailWorldPos.y - headWorldPos.y
  const vz = tailWorldPos.z - headWorldPos.z
  const lenSq = vx * vx + vy * vy + vz * vz
  const px = cameraWorldPos.x - headWorldPos.x
  const py = cameraWorldPos.y - headWorldPos.y
  const pz = cameraWorldPos.z - headWorldPos.z
  const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, (px * vx + py * vy + pz * vz) / lenSq)) : 0
  return Math.hypot(px - vx * t, py - vy * t, pz - vz * t)
}

export interface ParkedNeighborTrainResult {
  group: THREE.Group
  shape: string
  spec: TrainModelSpec
  drawCallCount: number
}

interface ExtractedPart {
  geometry: THREE.BufferGeometry
  material: THREE.Material
}

function isInsideWindowNode(obj: THREE.Object3D, stopAt: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj
  while (cur && cur !== stopAt) {
    if (cur.name === 'window_left' || cur.name === 'window_right') return true
    cur = cur.parent
  }
  return false
}

/** Cabin fittings of the passenger coach: hidden behind the opaque windows of a standing train. */
const isCabinMaterial = (key: string): boolean =>
  key.startsWith('theme_') || key === 'frosted_glass' || key === 'glass_clear' || key === 'cove_led_warm' || key === 'floor_led_dot'

function extractParkedCarParts(
  assets: AssetRegistry,
  modelKey: ModelKey,
  liveryMats: PassingLiveryMaterials
): ExtractedPart[] {
  const clone = assets.cloneModel(modelKey, { cloneMaterials: false })
  const isLod = modelKey === 'coach-lounge-lod'
  const cabin: THREE.Object3D[] = []
  clone.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    obj.userData.sharedAssetGeom = true
    const src = Array.isArray(obj.material) ? obj.material[0] : obj.material
    const key = (src?.name || '').toLowerCase().replace(/\.\d+$/, '')
    if (!isLod && isCabinMaterial(key)) cabin.push(obj)
    if (isLod && (key.includes('glass') || key.includes('window'))) {
      obj.material = liveryMats.dark
    } else if (isInsideWindowNode(obj, clone) || key.includes('glass') || key.includes('window')) {
      obj.material = liveryMats.windows
    } else if (key === 'ext_swiss_red') {
      obj.material = liveryMats.accent
    } else if (key === 'headlamp_lens') {
      obj.material = liveryMats.headlamp
    } else if (key === 'ext_slate' || key === 'ext_ivory' || key === 'ext_swiss_white') {
      obj.material = liveryMats.body
    } else {
      obj.material = liveryMats.dark
    }
  })
  for (const obj of cabin) obj.removeFromParent()

  mergeStaticMeshesByMaterial(clone)
  clone.updateMatrixWorld(true)

  const parts: ExtractedPart[] = []
  clone.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
    if (!mat) return
    const geom = obj.geometry.clone()
    geom.applyMatrix4(obj.matrixWorld)
    if (!obj.userData?.sharedAssetGeom) obj.geometry.dispose()
    ensurePaintLiftAttribute(geom)
    parts.push({ geometry: geom, material: mat })
  })
  return parts
}

/**
 * Static GPU-instanced 6-car parked regional express resting on Track 3 siding at Tier-3 hubs.
 * Reuses the dedicated passing rolling-stock GLBs (`passing-{tgv-m,cr220j,avelia-liberty}-{power,coach}.glb`)
 * via `AssetRegistry` with shared `PassingLiveryMaterials` (<= 8 draw calls, zero per-frame work,
 * station-owned geometries disposed cleanly on station unload).
 */
export function buildParkedNeighborTrain(
  trackLocalX: number,
  spec: ParkedTrainModelSpec,
  assets: AssetRegistry,
  liveryMats: PassingLiveryMaterials
): ParkedNeighborTrainResult | null {
  const cars: ParkedCar[] = []
  for (let i = 0; i < PARKED_TRAIN_CAR_COUNT; i++) {
    const matrix = i === PARKED_TRAIN_CAR_COUNT - 1 ? new THREE.Matrix4().makeRotationY(Math.PI) : new THREE.Matrix4()
    cars.push({ matrix: matrix.setPosition(trackLocalX, 0, PARKED_TRAIN_START_Z - i * PARKED_TRAIN_PITCH_M), power: i === 0 || i === PARKED_TRAIN_CAR_COUNT - 1 })
  }
  return buildParkedCars(cars, { spec, ...PASSING_SHAPE_MODELS[spec.passingShape] }, assets, liveryMats)
}

/** One standing car: rail-top centre, nose along +Z. `power` cars carry the cab. */
export interface ParkedCar {
  matrix: THREE.Matrix4
  power: boolean
}

/** Any number of standing trains of one type in one set of instanced meshes. */
export function buildParkedCars(
  cars: readonly ParkedCar[],
  model: YardTrainModel,
  assets: AssetRegistry,
  liveryMats: PassingLiveryMaterials
): ParkedNeighborTrainResult | null {
  const { spec, ...keys } = model
  const shape = spec.passingShape ?? spec.id
  if (!assets.hasModel(keys.loco) || !assets.hasModel(keys.coach)) {
    return null
  }

  const locoParts = extractParkedCarParts(assets, keys.loco, liveryMats)
  const coachParts = extractParkedCarParts(assets, keys.coach, liveryMats)
  if (locoParts.length === 0 && coachParts.length === 0) {
    return null
  }

  const group = new THREE.Group()
  group.name = `ParkedNeighborTrain_${shape}`
  group.userData.parkedShape = shape
  group.userData.parkedModelId = spec.id

  // One car order for LOD0 and the far pool.
  const carCount = cars.length
  const carMatrices = cars.map((c) => c.matrix)
  const powerIdx = cars.flatMap((c, i) => (c.power ? [i] : []))
  const coachIdx = cars.flatMap((c, i) => (c.power ? [] : [i]))

  const locoMeshes: THREE.InstancedMesh[] = []
  const coachMeshes: THREE.InstancedMesh[] = []
  for (let pi = 0; pi < locoParts.length; pi++) {
    const part = locoParts[pi]
    const im = new THREE.InstancedMesh(part.geometry, part.material, powerIdx.length)
    im.name = `ParkedLoco_${shape}_${pi}`
    im.userData.sharedAssetGeom = false
    im.castShadow = false
    im.receiveShadow = true
    powerIdx.forEach((ci, k) => im.setMatrixAt(k, carMatrices[ci]))
    im.instanceMatrix.needsUpdate = true
    im.computeBoundingSphere()
    im.frustumCulled = true
    locoMeshes.push(im)
  }

  for (let pi = 0; pi < coachParts.length; pi++) {
    const part = coachParts[pi]
    const im = new THREE.InstancedMesh(part.geometry, part.material, coachIdx.length)
    im.name = `ParkedCoach_${shape}_${pi}`
    im.userData.sharedAssetGeom = false
    im.castShadow = false
    im.receiveShadow = true
    coachIdx.forEach((ci, k) => im.setMatrixAt(k, carMatrices[ci]))
    im.instanceMatrix.needsUpdate = true
    im.computeBoundingSphere()
    im.frustumCulled = true
    coachMeshes.push(im)
  }

  // Sculpted per-car distance LOD (> 120 m from camera): swaps each distant car from LOD0 to `coach-lounge-lod.glb`
  // using the exact same regional `PassingLiveryMaterials` (0 extra shader compilations) and identical canonical
  // 6-car matrices (single source of truth). Cars <= 120 m remain full LOD0; when all 6 cars are > 120 m, LOD0
  // hides completely (0 LOD0 draw calls). Mounted via a `THREE.LOD` controller as the first child of `group`.
  if (assets.hasModel('coach-lounge-lod')) {
    const lodParts = extractParkedCarParts(assets, 'coach-lounge-lod', liveryMats)
    if (lodParts.length > 0) {
      const lodFarGroup = new THREE.Group()
      lodFarGroup.name = `ParkedTrainLodFar_${shape}`
      lodFarGroup.visible = false
      const lodFarMeshes: THREE.InstancedMesh[] = []
      for (let pi = 0; pi < lodParts.length; pi++) {
        const part = lodParts[pi]
        const im = new THREE.InstancedMesh(part.geometry, part.material, carCount)
        im.name = `ParkedLod_${shape}_${pi}`
        im.userData.sharedAssetGeom = false
        im.castShadow = false
        im.receiveShadow = true
        for (let ci = 0; ci < carCount; ci++) {
          im.setMatrixAt(ci, carMatrices[ci])
        }
        im.instanceMatrix.needsUpdate = true
        im.computeBoundingSphere()
        im.frustumCulled = true
        lodFarMeshes.push(im)
        lodFarGroup.add(im)
      }

      const localCarCenters = carMatrices.map((m) => new THREE.Vector3().setFromMatrixPosition(m).setY(m.elements[13] + 2))
      const tmpCam = new THREE.Vector3()
      const tmpCar = new THREE.Vector3()
      const lodDistSq = PARKED_TRAIN_LOD_DIST_M * PARKED_TRAIN_LOD_DIST_M
      const isFar = new Uint8Array(carCount)

      const lodController = new THREE.LOD()
      lodController.name = 'ParkedTrainLodController'
      lodController.autoUpdate = true
      lodController.update = (camera: THREE.Camera) => {
        if ((camera as THREE.OrthographicCamera).isOrthographicCamera) return
        tmpCam.setFromMatrixPosition(camera.matrixWorld)
        let changed = false
        for (let i = 0; i < carCount; i++) {
          tmpCar.copy(localCarCenters[i]).applyMatrix4(group.matrixWorld)
          const far = tmpCar.distanceToSquared(tmpCam) > lodDistSq ? 1 : 0
          if (far !== isFar[i]) {
            isFar[i] = far
            changed = true
          }
        }
        if (!changed) return

        let locoNearCount = 0
        let coachNearCount = 0
        let farCount = 0
        for (let i = 0; i < carCount; i++) {
          const m = carMatrices[i]
          if (isFar[i]) {
            for (let pi = 0; pi < lodFarMeshes.length; pi++) {
              lodFarMeshes[pi].setMatrixAt(farCount, m)
            }
            farCount++
          } else if (cars[i].power) {
            for (let pi = 0; pi < locoMeshes.length; pi++) {
              locoMeshes[pi].setMatrixAt(locoNearCount, m)
            }
            locoNearCount++
          } else {
            for (let pi = 0; pi < coachMeshes.length; pi++) {
              coachMeshes[pi].setMatrixAt(coachNearCount, m)
            }
            coachNearCount++
          }
        }
        for (let pi = 0; pi < locoMeshes.length; pi++) {
          const im = locoMeshes[pi]
          im.count = locoNearCount
          im.visible = locoNearCount > 0
          if (locoNearCount > 0) im.instanceMatrix.needsUpdate = true
        }
        for (let pi = 0; pi < coachMeshes.length; pi++) {
          const im = coachMeshes[pi]
          im.count = coachNearCount
          im.visible = coachNearCount > 0
          if (coachNearCount > 0) im.instanceMatrix.needsUpdate = true
        }
        lodFarGroup.visible = farCount > 0
        for (let pi = 0; pi < lodFarMeshes.length; pi++) {
          const im = lodFarMeshes[pi]
          im.count = farCount
          im.visible = farCount > 0
          if (farCount > 0) im.instanceMatrix.needsUpdate = true
        }
      }
      group.add(lodController)
      for (const im of locoMeshes) group.add(im)
      for (const im of coachMeshes) group.add(im)
      group.add(lodFarGroup)
      return {
        group,
        shape,
        spec,
        drawCallCount: locoParts.length + coachParts.length
      }
    }
  }

  for (const im of locoMeshes) group.add(im)
  for (const im of coachMeshes) group.add(im)

  return {
    group,
    shape,
    spec,
    drawCallCount: locoParts.length + coachParts.length
  }
}

/** Frees the station-owned geometries of standing cars. The livery materials are shared and stay. */
export function disposeParkedCars(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if (!(obj instanceof THREE.InstancedMesh)) return
    obj.geometry.dispose()
    obj.dispose()
  })
}
