import * as THREE from 'three/webgpu'
import type { TrainModelSpec } from '../rolling-stock/TrainModelSpec'
import { instanceCarParts, type TrainCarPart, type TrainExterior } from '../train/TrainExteriors'

export const PARKED_TRAIN_CAR_COUNT = 6 // Lead power car + 4 coaches + mirrored rear power car
export const PARKED_TRAIN_PITCH_M = 18.85
export const PARKED_TRAIN_START_Z = -18.0

/** One standing car: rail-top centre, nose of a driving car along +Z. */
export interface ParkedCar {
  matrix: THREE.Matrix4
  part: TrainCarPart
}

/** A 6-car regional express on the Track 3 siding of a Tier-3 hub. */
export function buildParkedNeighborTrain(trackLocalX: number, spec: TrainModelSpec, exterior: TrainExterior): THREE.Group {
  const last = PARKED_TRAIN_CAR_COUNT - 1
  const cars = Array.from({ length: PARKED_TRAIN_CAR_COUNT }, (_, i): ParkedCar => ({
    matrix: new THREE.Matrix4()
      .makeRotationY(i === last ? Math.PI : 0)
      .setPosition(trackLocalX, 0, PARKED_TRAIN_START_Z - i * PARKED_TRAIN_PITCH_M),
    part: i === 0 ? 'lead' : i === last ? 'rear' : 'coach'
  }))
  const group = buildParkedCars(cars, spec, exterior)
  group.name = `ParkedNeighborTrain_${spec.id}`
  return group
}

/** Any number of standing trains of one type in one set of instanced meshes. */
export function buildParkedCars(cars: readonly ParkedCar[], spec: TrainModelSpec, exterior: TrainExterior): THREE.Group {
  const group = new THREE.Group()
  group.userData.parkedModelId = spec.id
  for (const part of ['lead', 'coach', 'rear'] as const) {
    const poses = cars.filter((c) => c.part === part)
    if (poses.length === 0) continue
    for (const mesh of instanceCarParts(exterior[part], poses.length, `Parked_${part}_${spec.id}`)) {
      poses.forEach((c, i) => mesh.setMatrixAt(i, c.matrix))
      mesh.computeBoundingSphere()
      group.add(mesh)
    }
  }
  return group
}

/** Frees the instance buffers. The geometry and materials belong to `TrainExteriors`. */
export function disposeParkedCars(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) obj.dispose()
  })
}
