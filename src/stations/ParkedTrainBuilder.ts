import * as THREE from 'three/webgpu'
import { mergeStaticMeshesByMaterial, type AssetRegistry, type ModelKey } from '../core/Assets'
import { PASSING_SHAPE_MODELS, type ParkedTrainModelSpec } from '../rolling-stock/TrainModelRegistry'
import type { PassingShapeId } from '../rolling-stock/TrainModelSpec'
import { PAINT_LIFT_ATTRIBUTE, type PassingLiveryMaterials } from '../train-exterior/PassingTrainLivery'

export const PARKED_TRAIN_CAR_COUNT = 6 // Lead power car + 4 coaches + mirrored rear power car
export const PARKED_TRAIN_PITCH_M = 18.85
export const PARKED_TRAIN_START_Z = -18.0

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
    } else if (key === 'ext_slate') {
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
    if (!geom.getAttribute(PAINT_LIFT_ATTRIBUTE)) {
      const count = geom.getAttribute('position')?.count ?? 0
      geom.setAttribute(PAINT_LIFT_ATTRIBUTE, new THREE.BufferAttribute(new Float32Array(count), 1))
    }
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

  for (let pi = 0; pi < locoParts.length; pi++) {
    const part = locoParts[pi]
    const im = new THREE.InstancedMesh(part.geometry, part.material, 2)
    im.name = `ParkedLoco_${spec.passingShape}_${pi}`
    im.userData.sharedAssetGeom = false
    im.castShadow = false
    im.receiveShadow = true
    // Lead power car (i = 0): nose facing +Z toward the platform headhouse / buffer stops
    mat4.makeTranslation(trackLocalX, 0, PARKED_TRAIN_START_Z)
    im.setMatrixAt(0, mat4)
    // Tail power car (i = carCount - 1): mirrored 180 deg around Y, nose facing -Z toward approach throat
    mat4.copy(rotYPi).setPosition(trackLocalX, 0, PARKED_TRAIN_START_Z - (carCount - 1) * PARKED_TRAIN_PITCH_M)
    im.setMatrixAt(1, mat4)
    im.instanceMatrix.needsUpdate = true
    im.computeBoundingSphere()
    im.frustumCulled = true
    group.add(im)
  }

  for (let pi = 0; pi < coachParts.length; pi++) {
    const part = coachParts[pi]
    const im = new THREE.InstancedMesh(part.geometry, part.material, coachCount)
    im.name = `ParkedCoach_${spec.passingShape}_${pi}`
    im.userData.sharedAssetGeom = false
    im.castShadow = false
    im.receiveShadow = true
    for (let ci = 0; ci < coachCount; ci++) {
      mat4.makeTranslation(trackLocalX, 0, PARKED_TRAIN_START_Z - (ci + 1) * PARKED_TRAIN_PITCH_M)
      im.setMatrixAt(ci, mat4)
    }
    im.instanceMatrix.needsUpdate = true
    im.computeBoundingSphere()
    im.frustumCulled = true
    group.add(im)
  }

  return {
    group,
    shape: spec.passingShape,
    spec,
    drawCallCount: locoParts.length + coachParts.length
  }
}
