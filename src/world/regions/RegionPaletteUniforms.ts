import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import { createPaletteTint, sampleRegionPaletteTint, sampleRegionWeights, type RegionWeights } from './RegionSampler'

export const REGION_PALETTE_UNIFORMS = {
  uGrassTint: uniform(new THREE.Vector3(1, 1, 1)),
  uSoilTint: uniform(new THREE.Vector3(1, 1, 1)),
  uRockTint: uniform(new THREE.Vector3(1, 1, 1)),
  uFoliageTint: uniform(new THREE.Vector3(1, 1, 1))
}

const scratch = createPaletteTint()

export function updateRegionPaletteUniforms(trainS: number): RegionWeights {
  const w = sampleRegionWeights(trainS)
  const t = sampleRegionPaletteTint(w, scratch)
  const u = REGION_PALETTE_UNIFORMS
  u.uGrassTint.value.fromArray(t.grass)
  u.uSoilTint.value.fromArray(t.soil)
  u.uRockTint.value.fromArray(t.rock)
  u.uFoliageTint.value.fromArray(t.foliage)
  return w
}
