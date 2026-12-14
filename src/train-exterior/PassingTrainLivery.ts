import * as THREE from 'three/webgpu'
import { color, float } from 'three/tsl'
import type { TrainModelId, TrainModelSpec } from '../rolling-stock/TrainModelSpec'
import type { TrainMaterialPalette } from '../train/TrainMaterials'

export interface PassingLiveryMaterials {
  body: THREE.MeshStandardNodeMaterial
  accent: THREE.MeshStandardNodeMaterial
  dark: THREE.MeshStandardNodeMaterial
  headlamp: THREE.MeshStandardNodeMaterial
  windows: THREE.MeshStandardNodeMaterial
  activeModelId: TrainModelId
}

/**
 * Create a single pooled set of GPU-instanced PBR materials for oncoming Track 2 passing trains.
 * Regional national liveries (SBB Giruno, CR400BF Fuxing, JR E5 Shinkansen, TGV Lyria, Amtrak Acela)
 * mutate `.color` / `.metalness` / `.roughness` on this exact pool with ZERO extra draw calls and
 * ZERO runtime WebGPU shader recompilations.
 */
export function createPassingLiveryMaterials(
  palette: TrainMaterialPalette,
  initialSpec: TrainModelSpec
): PassingLiveryMaterials {
  const body = new THREE.MeshStandardNodeMaterial({
    color: initialSpec.exteriorLivery.bodyHex,
    map: palette.bodySlate.map,
    normalMap: palette.bodySlate.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: palette.bodySlate.roughnessMap,
    roughness: palette.bodySlate.roughnessMap ? 0.90 : initialSpec.exteriorLivery.bodyRoughness,
    metalness: initialSpec.exteriorLivery.bodyMetalness
  })

  const accent = new THREE.MeshStandardNodeMaterial({
    color: initialSpec.exteriorLivery.accentStripeHex,
    map: palette.swissRed.map,
    normalMap: palette.swissRed.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: palette.swissRed.roughnessMap,
    roughness: palette.swissRed.roughnessMap ? 0.86 : 0.22,
    metalness: initialSpec.exteriorLivery.accentMetalness
  })

  const dark = new THREE.MeshStandardNodeMaterial({
    color: initialSpec.exteriorLivery.windowBandHex,
    map: palette.bodySlateDark.map,
    normalMap: palette.bodySlateDark.normalMap,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: palette.bodySlateDark.roughnessMap,
    roughness: palette.bodySlateDark.roughnessMap ? 1.0 : 0.28,
    metalness: 0.20
  })

  const headlamp = new THREE.MeshStandardNodeMaterial({
    color: initialSpec.exteriorLivery.headlampHex,
    emissive: initialSpec.exteriorLivery.headlampHex,
    emissiveIntensity: 3.2,
    roughness: 0.12,
    metalness: 0.06
  })

  const duskRibbon = float(1.0).sub(palette.shared.uDaylight).clamp(0.0, 1.0)
  const windows = new THREE.MeshStandardNodeMaterial({
    color: '#10151c',
    roughness: 0.16,
    metalness: 0.28
  })
  windows.emissiveNode = color('#ffb85c').mul(
    palette.shared.uInteriorGlow.mul(duskRibbon.mul(0.86).add(0.03))
  )

  return {
    body,
    accent,
    dark,
    headlamp,
    windows,
    activeModelId: initialSpec.id
  }
}

/**
 * In-place livery tinting for oncoming Track 2 passing trains (zero allocations, zero shader rebuilds).
 */
export function applyPassingTrainLivery(
  mats: PassingLiveryMaterials,
  spec: TrainModelSpec
): boolean {
  if (mats.activeModelId === spec.id) return false
  const liv = spec.exteriorLivery
  mats.body.color.set(liv.bodyHex)
  mats.body.metalness = liv.bodyMetalness
  if (!mats.body.roughnessMap) {
    mats.body.roughness = liv.bodyRoughness
  }

  mats.accent.color.set(liv.accentStripeHex)
  mats.accent.metalness = liv.accentMetalness

  mats.dark.color.set(liv.windowBandHex)

  mats.headlamp.color.set(liv.headlampHex)
  mats.headlamp.emissive.set(liv.headlampHex)

  mats.activeModelId = spec.id
  return true
}

export function disposePassingLiveryMaterials(mats: PassingLiveryMaterials): void {
  mats.body.dispose()
  mats.accent.dispose()
  mats.dark.dispose()
  mats.headlamp.dispose()
  mats.windows.dispose()
}
