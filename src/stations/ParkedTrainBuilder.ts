import * as THREE from 'three/webgpu'
import { mergeStaticMeshesByMaterial, type AssetRegistry, type ModelKey } from '../core/Assets'
import { PASSING_SHAPE_MODELS, type ParkedTrainModelSpec } from '../rolling-stock/TrainModelRegistry'
import type { PassingShapeId } from '../rolling-stock/TrainModelSpec'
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
  shape: PassingShapeId
  spec: ParkedTrainModelSpec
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

function extractParkedCarParts(
  assets: AssetRegistry,
  modelKey: ModelKey,
  liveryMats: PassingLiveryMaterials
): ExtractedPart[] {
  const clone = assets.cloneModel(modelKey, { cloneMaterials: false })
  clone.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    obj.userData.sharedAssetGeom = true
    const src = Array.isArray(obj.material) ? obj.material[0] : obj.material
    const key = (src?.name || '').toLowerCase().replace(/\.\d+$/, '')
    if (isInsideWindowNode(obj, clone) || key.includes('glass') || key.includes('window')) {
      obj.material = liveryMats.windows
    } else if (key === 'ext_swiss_red') {
      obj.material = liveryMats.accent
    } else if (key === 'headlamp_lens') {
      obj.material = liveryMats.headlamp
    } else if (key === 'ext_slate' || key === 'ext_ivory') {
      obj.material = liveryMats.body
    } else {
      obj.material = liveryMats.dark
    }
  })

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
  const keys = PASSING_SHAPE_MODELS[spec.passingShape]
  if (!assets.hasModel(keys.loco) || !assets.hasModel(keys.coach)) {
    return null
  }

  const locoParts = extractParkedCarParts(assets, keys.loco, liveryMats)
  const coachParts = extractParkedCarParts(assets, keys.coach, liveryMats)
  if (locoParts.length === 0 && coachParts.length === 0) {
    return null
  }

  const group = new THREE.Group()
  group.name = `ParkedNeighborTrain_${spec.passingShape}`
  group.userData.parkedShape = spec.passingShape
  group.userData.parkedModelId = spec.id

  const carCount = PARKED_TRAIN_CAR_COUNT
  const coachCount = carCount - 2
  const mat4 = new THREE.Matrix4()
  const rotYPi = new THREE.Matrix4().makeRotationY(Math.PI)

  // Canonical per-car transforms (single source of truth shared identically by LOD0 & sculpted LOD-far pools).
  const carMatrices: THREE.Matrix4[] = []
  for (let i = 0; i < carCount; i++) {
    const z = PARKED_TRAIN_START_Z - i * PARKED_TRAIN_PITCH_M
    const m = new THREE.Matrix4()
    if (i === carCount - 1) m.copy(rotYPi).setPosition(trackLocalX, 0, z)
    else m.makeTranslation(trackLocalX, 0, z)
    carMatrices.push(m)
  }

  const locoMeshes: THREE.InstancedMesh[] = []
  const coachMeshes: THREE.InstancedMesh[] = []
  for (let pi = 0; pi < locoParts.length; pi++) {
    const part = locoParts[pi]
    const im = new THREE.InstancedMesh(part.geometry, part.material, 2)
    im.name = `ParkedLoco_${spec.passingShape}_${pi}`
    im.userData.sharedAssetGeom = false
    im.castShadow = false
    im.receiveShadow = true
    // Lead power car (i = 0): nose facing +Z toward the platform headhouse / buffer stops
    im.setMatrixAt(0, carMatrices[0])
    // Tail power car (i = carCount - 1): mirrored 180 deg around Y, nose facing -Z toward approach throat
    im.setMatrixAt(1, carMatrices[carCount - 1])
    im.instanceMatrix.needsUpdate = true
    im.computeBoundingSphere()
    im.frustumCulled = true
    locoMeshes.push(im)
  }

  for (let pi = 0; pi < coachParts.length; pi++) {
    const part = coachParts[pi]
    const im = new THREE.InstancedMesh(part.geometry, part.material, coachCount)
    im.name = `ParkedCoach_${spec.passingShape}_${pi}`
    im.userData.sharedAssetGeom = false
    im.castShadow = false
    im.receiveShadow = true
    for (let ci = 0; ci < coachCount; ci++) {
      im.setMatrixAt(ci, carMatrices[ci + 1])
    }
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
      lodFarGroup.name = `ParkedTrainLodFar_${spec.passingShape}`
      lodFarGroup.visible = false
      const lodFarMeshes: THREE.InstancedMesh[] = []
      for (let pi = 0; pi < lodParts.length; pi++) {
        const part = lodParts[pi]
        const im = new THREE.InstancedMesh(part.geometry, part.material, carCount)
        im.name = `ParkedLod_${spec.passingShape}_${pi}`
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

      const localCarCenters = Array.from(
        { length: carCount },
        (_, i) => new THREE.Vector3(trackLocalX, 2.0, PARKED_TRAIN_START_Z - i * PARKED_TRAIN_PITCH_M)
      )
      const tmpCam = new THREE.Vector3()
      const tmpCar = new THREE.Vector3()
      const lodDistSq = PARKED_TRAIN_LOD_DIST_M * PARKED_TRAIN_LOD_DIST_M
      let lastFarMask = 0 // bitmask of cars currently routed to sculpted LOD-far (0 = all LOD0)

      const lodController = new THREE.LOD()
      lodController.name = 'ParkedTrainLodController'
      lodController.autoUpdate = true
      lodController.update = (camera: THREE.Camera) => {
        if ((camera as THREE.OrthographicCamera).isOrthographicCamera) return
        tmpCam.setFromMatrixPosition(camera.matrixWorld)
        let farMask = 0
        for (let i = 0; i < carCount; i++) {
          tmpCar.copy(localCarCenters[i]).applyMatrix4(group.matrixWorld)
          if (tmpCar.distanceToSquared(tmpCam) > lodDistSq) {
            farMask |= 1 << i
          }
        }
        if (farMask === lastFarMask) return
        lastFarMask = farMask

        let locoNearCount = 0
        let coachNearCount = 0
        let farCount = 0
        for (let i = 0; i < carCount; i++) {
          const isFar = (farMask & (1 << i)) !== 0
          const m = carMatrices[i]
          if (isFar) {
            for (let pi = 0; pi < lodFarMeshes.length; pi++) {
              lodFarMeshes[pi].setMatrixAt(farCount, m)
            }
            farCount++
          } else if (i === 0 || i === carCount - 1) {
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
      void mat4
      return {
        group,
        shape: spec.passingShape,
        spec,
        drawCallCount: locoParts.length + coachParts.length
      }
    }
  }

  for (const im of locoMeshes) group.add(im)
  for (const im of coachMeshes) group.add(im)
  void mat4

  return {
    group,
    shape: spec.passingShape,
    spec,
    drawCallCount: locoParts.length + coachParts.length
  }
}
