import * as THREE from 'three/webgpu'
import { abs, attribute, color, float, materialEmissive, mix, positionGeometry, positionWorld, smoothstep, texture, uniform } from 'three/tsl'
import type { TrainModelId, TrainModelSpec } from '../rolling-stock/TrainModelSpec'
import type { TrainMaterialPalette } from '../train/TrainMaterials'

/** Per-vertex rise of the lower paint split (glTF `_PAINTLIFT`, e.g. the TGV M swoosh); 0 on every other part. */
export const PAINT_LIFT_ATTRIBUTE = '_paintlift'

/**
 * Ensures `geom` has a 1-component float `_paintlift` vertex attribute so TSL `AttributeNode`
 * bindings on `PassingLiveryMaterials` (`body`, `accent`) never warn or fall back to a constant.
 * Preserves any authored per-vertex swoosh lift already present on the geometry.
 */
export function ensurePaintLiftAttribute(geom: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geom.getAttribute(PAINT_LIFT_ATTRIBUTE)) {
    const count = geom.getAttribute('position')?.count ?? 0
    geom.setAttribute(PAINT_LIFT_ATTRIBUTE, new THREE.BufferAttribute(new Float32Array(count), 1))
  }
  return geom
}

export interface PassingLiveryMaterials {
  body: THREE.MeshStandardNodeMaterial
  accent: THREE.MeshStandardNodeMaterial
  dark: THREE.MeshStandardNodeMaterial
  headlamp: THREE.MeshStandardNodeMaterial
  /** Scene position of the leading power car; lamps farther than one car from it glow red. */
  uLeadCarPos: THREE.UniformNode<'vec3', THREE.Vector3>
  windows: THREE.MeshStandardNodeMaterial
  bands: PaintBandUniforms
  activeModelId: TrainModelId
}

interface PaintBandUniforms {
  upper: THREE.UniformNode<'color', THREE.Color>
  lower: THREE.UniformNode<'color', THREE.Color>
  split: THREE.UniformNode<'float', number>
  stripe: THREE.UniformNode<'color', THREE.Color>
  stripeCenter: THREE.UniformNode<'float', number>
  stripeHalfWidth: THREE.UniformNode<'float', number>
  accent: THREE.UniformNode<'color', THREE.Color>
  accentFollowsBody: THREE.UniformNode<'float', number>
}

function setBands(b: PaintBandUniforms, spec: TrainModelSpec): void {
  const liv = spec.exteriorLivery
  b.upper.value.set(liv.bodyHex)
  b.lower.value.set(liv.paintBands.lowerHex)
  b.split.value = liv.paintBands.splitHeightM
  b.stripe.value.set(liv.paintBands.stripeHex)
  b.stripeCenter.value = liv.paintBands.stripeCenterM
  b.stripeHalfWidth.value = liv.paintBands.stripeWidthM / 2
  b.accent.value.set(liv.accentStripeHex)
  b.accentFollowsBody.value = liv.paintBands.accentFollowsBody ? 1 : 0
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
  const bands: PaintBandUniforms = {
    upper: uniform(new THREE.Color()),
    lower: uniform(new THREE.Color()),
    split: uniform(0),
    stripe: uniform(new THREE.Color()),
    stripeCenter: uniform(0),
    stripeHalfWidth: uniform(0),
    accent: uniform(new THREE.Color()),
    accentFollowsBody: uniform(0)
  }
  setBands(bands, initialSpec)
  const y = positionGeometry.y
  const edge = float(0.006)
  const split = bands.split.add(attribute(PAINT_LIFT_ATTRIBUTE, 'float'))
  const banded = mix(bands.lower, bands.upper, smoothstep(split.sub(edge), split.add(edge), y))
  const inStripe = float(1).sub(smoothstep(bands.stripeHalfWidth.sub(edge), bands.stripeHalfWidth.add(edge), abs(y.sub(bands.stripeCenter))))
  const bodyPaint = mix(banded, bands.stripe, inStripe.mul(bands.stripeHalfWidth.greaterThan(0).select(float(1), float(0))))
  const paintMap = palette.bodySlate.map

  const body = new THREE.MeshStandardNodeMaterial({
    color: initialSpec.exteriorLivery.bodyHex,
    map: palette.bodySlate.map,
    normalMap: palette.bodySlate.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: palette.bodySlate.roughnessMap,
    roughness: palette.bodySlate.roughnessMap ? 0.90 : initialSpec.exteriorLivery.bodyRoughness,
    metalness: initialSpec.exteriorLivery.bodyMetalness
  })
  body.colorNode = paintMap ? bodyPaint.mul(texture(paintMap).rgb) : bodyPaint
  body.userData.requiredAttributes = { [PAINT_LIFT_ATTRIBUTE]: 1 }

  const accent = new THREE.MeshStandardNodeMaterial({
    color: initialSpec.exteriorLivery.accentStripeHex,
    map: palette.swissRed.map,
    normalMap: palette.swissRed.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: palette.swissRed.roughnessMap,
    roughness: palette.swissRed.roughnessMap ? 0.86 : 0.22,
    metalness: initialSpec.exteriorLivery.accentMetalness
  })
  const accentPaint = mix(bands.accent, bodyPaint, bands.accentFollowsBody)
  accent.colorNode = paintMap ? accentPaint.mul(texture(paintMap).rgb) : accentPaint
  accent.userData.requiredAttributes = { [PAINT_LIFT_ATTRIBUTE]: 1 }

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
  const uLeadCarPos = uniform(new THREE.Vector3(0, -1e5, 0))
  const isTail = smoothstep(float(14.0), float(16.0), positionWorld.sub(uLeadCarPos).length())
  headlamp.emissiveNode = mix(materialEmissive, color('#ff3026').mul(float(3.0)), isTail)

  const duskRibbon = float(1.0).sub(palette.shared.uDaylight).clamp(0.0, 1.0)
  const windows = new THREE.MeshStandardNodeMaterial({
    color: '#10151c',
    roughness: 0.16,
    metalness: 0.28
  })
  windows.emissiveNode = color('#ffb85c').mul(
    palette.shared.uInteriorGlow.mul(duskRibbon.mul(0.86))
  )

  return {
    body,
    accent,
    dark,
    headlamp,
    uLeadCarPos,
    windows,
    bands,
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
  setBands(mats.bands, spec)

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

/**
 * Create pooled livery materials for parked hub-station rolling stock.
 * Shares textures, daylight/glow uniforms and TSL shader pipelines with `PassingTrainSystem`
 * when `palette` is supplied, falling back to lightweight flat PBR materials in palette-less tests.
 */
export function createParkedLiveryMaterials(
  spec: TrainModelSpec,
  palette?: TrainMaterialPalette | null
): PassingLiveryMaterials {
  if (palette) {
    return createPassingLiveryMaterials(palette, spec)
  }
  const bands: PaintBandUniforms = {
    upper: uniform(new THREE.Color()),
    lower: uniform(new THREE.Color()),
    split: uniform(0),
    stripe: uniform(new THREE.Color()),
    stripeCenter: uniform(0),
    stripeHalfWidth: uniform(0),
    accent: uniform(new THREE.Color()),
    accentFollowsBody: uniform(0)
  }
  setBands(bands, spec)
  const liv = spec.exteriorLivery
  return {
    body: new THREE.MeshStandardNodeMaterial({
      color: liv.bodyHex,
      roughness: liv.bodyRoughness,
      metalness: liv.bodyMetalness
    }),
    accent: new THREE.MeshStandardNodeMaterial({
      color: liv.accentStripeHex,
      roughness: 0.22,
      metalness: liv.accentMetalness
    }),
    dark: new THREE.MeshStandardNodeMaterial({
      color: liv.windowBandHex,
      roughness: 0.28,
      metalness: 0.2
    }),
    headlamp: new THREE.MeshStandardNodeMaterial({
      color: liv.headlampHex,
      emissive: '#ff3026',
      emissiveIntensity: 2.4,
      roughness: 0.12,
      metalness: 0.06
    }),
    uLeadCarPos: uniform(new THREE.Vector3(0, -1e5, 0)),
    windows: new THREE.MeshStandardNodeMaterial({
      color: '#10151c',
      roughness: 0.16,
      metalness: 0.28
    }),
    bands,
    activeModelId: spec.id
  }
}
