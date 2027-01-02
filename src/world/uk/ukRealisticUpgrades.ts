/**
 * Lazy-loaded UK First Landing (`/realistic` WebGPU) material, lighting, signage,
 * vehicle, customs-hall, coastal-water, and Scottish moorland flora upgrades for
 * `lerwick` (Shetland Customs) and `thurso` (Caithness Stone Terminus).
 *
 * Strictly loaded via dynamic `import('./ukRealisticUpgrades')` inside
 * `UkFirstLandingStreamer` when approaching UK stations (0.0 KB added to initial JS).
 * Never mutates shared `polar-checkpoint.glb` on disk, never adds runtime `PointLight`s
 * (uses pure TSL analytical local tungsten light pools + decals), and never touches
 * Iceland, Faroe, Greenland, Northern Canada, or shared station kit builders.
 */

import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  abs,
  attribute,
  cameraPosition,
  color,
  dot,
  float,
  floor,
  fract,
  instanceIndex,
  mix,
  normalLocal,
  normalWorld,
  positionLocal,
  positionWorld,
  pow,
  sin,
  smoothstep,
  step,
  texture,
  uniform,
  vec2,
  vec3
} from 'three/tsl'
import { getLoadedPbrLibrary } from '../../core/pbrLibrary'
import { getLoadedGroundPbr } from '../../core/groundPbr'
import { getSharedTslNoiseTexture } from '../../core/tslNoise'

type Node = any

export interface UkEnvUniforms {
  uDaylight: THREE.UniformNode<'float', number>
  uWetness: THREE.UniformNode<'float', number>
  uClock: THREE.UniformNode<'float', number>
}

export interface UkUpgradeBundle {
  group: THREE.Group
  materials: THREE.Material[]
  textures: THREE.Texture[]
  geometries: THREE.BufferGeometry[]
  dispose(): void
}

function makeBundle(name: string): UkUpgradeBundle {
  const group = new THREE.Group()
  group.name = name
  const materials: THREE.Material[] = []
  const textures: THREE.Texture[] = []
  const geometries: THREE.BufferGeometry[] = []
  return {
    group,
    materials,
    textures,
    geometries,
    dispose() {
      group.clear()
      for (const m of materials) m.dispose()
      for (const t of textures) t.dispose()
      for (const g of geometries) g.dispose()
      materials.length = 0
      textures.length = 0
      geometries.length = 0
    }
  }
}

function seeded(seed: number): () => number {
  let s = seed | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------------------------------------------------------------------------
// Analytical TSL local tungsten light pools (zero PointLights, zero shadow cost)
// ---------------------------------------------------------------------------

interface LocalLamp {
  x: number
  y: number
  z: number
  radius: number
  strength: number
}

function buildAnalyticalLocalGlow(
  posNode: Node,
  nrmNode: Node,
  uDaylight: Node,
  lamps: readonly LocalLamp[],
  albedoNode: Node
): Node {
  const night = float(1.0).sub(smoothstep(float(0.14), float(0.62), uDaylight))
  let accum: Node = float(0.0)
  for (const l of lamps) {
    const dVec = vec3(l.x, l.y, l.z).sub(posNode)
    const distSq = dot(dVec, dVec).add(1.1)
    const dist = distSq.sqrt()
    const lDir = dVec.div(dist)
    const ndl = dot(nrmNode, lDir).mul(0.68).add(0.32).clamp(0.08, 1.0)
    const atten = float(1.0).sub(smoothstep(float(l.radius * 0.12), float(l.radius), dist))
    const falloff = atten.mul(atten).div(distSq.mul(0.14).add(1.0))
    accum = accum.add(falloff.mul(ndl).mul(l.strength))
  }
  const warmTint = color('#ffb866')
  return albedoNode.mul(warmTint).mul(accum.clamp(0.0, 2.2)).mul(night)
}

// ---------------------------------------------------------------------------
// 1. THURSO HERO PBR MATERIAL UPGRADES (zero extra downloads, reuses KTX2 cache)
// ---------------------------------------------------------------------------

const THURSO_LAMPS: readonly LocalLamp[] = [
  // Under-canopy pendant globes illuminating platform, timber soffit & waiting-room wall
  { x: -3.65, y: 3.35, z: 31.0, radius: 13.5, strength: 1.85 },
  { x: -3.65, y: 3.35, z: 45.4, radius: 13.5, strength: 1.85 },
  { x: -3.65, y: 3.35, z: 54.0, radius: 11.5, strength: 1.55 },
  // Trough light illuminating South Gable THURSO sign & clock
  { x: -2.0, y: 6.72, z: 20.5, radius: 10.0, strength: 1.65 },
  // Station Square entrance portico lanterns & parking standards
  { x: -13.2, y: 3.2, z: 2.3, radius: 15.5, strength: 2.1 },
  { x: -15.8, y: 3.7, z: -10.0, radius: 16.0, strength: 1.9 },
  { x: -15.8, y: 3.7, z: 14.5, radius: 16.0, strength: 1.9 },
  { x: -28.0, y: 4.8, z: 26.0, radius: 26.0, strength: 2.35 },
  { x: -28.0, y: 4.8, z: 48.0, radius: 26.0, strength: 2.35 },
  { x: -28.0, y: 4.8, z: 68.0, radius: 26.0, strength: 2.35 },
  { x: -44.0, y: 4.8, z: 38.0, radius: 24.0, strength: 2.1 },
  // Open Platform 1 heritage lampposts
  { x: -3.05, y: 4.3, z: 61.5, radius: 13.0, strength: 1.55 },
  { x: -3.05, y: 4.3, z: 81.5, radius: 13.0, strength: 1.45 }
]

export function upgradeThursoHeroMaterials(
  hero: THREE.Object3D,
  env: UkEnvUniforms,
  bundle: UkUpgradeBundle
): void {
  const pbr = getLoadedPbrLibrary()
  const gPbr = getLoadedGroundPbr()
  const noiseTex = getSharedTslNoiseTexture()

  // Shared triplanar UVs from local coordinates (seamless 1 m metric mapping with 0 GLB UV bloat)
  const buildTriplanarUv = (scale: number): Node => {
    const n = abs(normalLocal)
    const p = positionLocal.mul(scale)
    const uvX = vec2(p.z, p.y)
    const uvY = vec2(p.x, p.z)
    const uvZ = vec2(p.x, p.y)
    const useY = step(n.x.max(n.z), n.y)
    const useX = step(n.z, n.x).mul(float(1.0).sub(useY))
    return mix(mix(uvZ, uvX, useX), uvY, useY)
  }

  // 1) Caithness Flagstone & Granite Ashlar Masonry (2-layer PBR + rising damp + moss/lichen + sill drips + twilight glow)
  const stoneMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 })
  stoneMat.name = 'ThursoCaithnessStonePbr'
  const vColS = attribute('color', 'vec3')
  const stoneUv1 = buildTriplanarUv(0.32)
  const stoneUv2 = buildTriplanarUv(0.11)
  const macroNoise = texture(noiseTex, positionLocal.xz.add(positionLocal.xy.mul(0.5)).mul(0.035)).rgba
  const dripNoise = texture(noiseTex, vec2(positionLocal.x.add(positionLocal.z).mul(0.45), positionLocal.y.mul(0.06))).rgba

  const ashlarAlb = pbr ? texture(pbr.ashlarStone.albedo, stoneUv1).rgb : vec3(0.55, 0.53, 0.49)
  const granAlb = pbr ? texture(pbr.alpineGranite.albedo, stoneUv2).rgb : vec3(0.42, 0.43, 0.45)
  const ashlarRough = pbr ? texture(pbr.ashlarStone.roughness, stoneUv1).g : float(0.86)

  // Procedural coursed flagstone mortar joints & block variation for crisp close-up stonework
  const courseY = fract(positionLocal.y.mul(3.4))
  const rowIdx = floor(positionLocal.y.mul(3.4))
  const alongU = positionLocal.x.add(positionLocal.z).mul(1.15).add(rowIdx.mul(0.47))
  const blockX = fract(alongU)
  const blockHash = fract(sin(floor(alongU).mul(12.9898).add(rowIdx.mul(78.233))).mul(43758.5453))
  const mortarH = float(1.0).sub(smoothstep(float(0.0), float(0.065), courseY).mul(smoothstep(float(0.0), float(0.065), float(1.0).sub(courseY))))
  const mortarV = float(1.0).sub(smoothstep(float(0.0), float(0.045), blockX).mul(smoothstep(float(0.0), float(0.045), float(1.0).sub(blockX))))
  const mortar = mortarH.max(mortarV).mul(float(1.0).sub(step(float(0.72), abs(normalLocal.y))))

  const stoneBlend = mix(ashlarAlb, granAlb, float(0.34).add(macroNoise.g.mul(0.26)))
  // Normalize linear KTX2 stone albedo around ~1.0 so dressed Caithness stone & buff sandstone quoins keep true luminance!
  const stoneDetailMod = stoneBlend.mul(3.65).clamp(0.68, 1.52)
  const stoneCourseVar = mix(float(0.88), float(1.14), blockHash)
  const baseStone = vColS.mul(1.72).mul(stoneDetailMod).mul(stoneCourseVar)
  const coursedStone = mix(baseStone, baseStone.mul(0.60), mortar.mul(0.52))

  // Vertical rising damp near ground/platform plinth + moss/lichen in damp stone hollows + sill drips
  const risingDamp = float(1.0).sub(smoothstep(float(-0.55), float(1.15), positionLocal.y)).mul(0.26)
  const mossMask = smoothstep(float(0.60), float(0.86), macroNoise.r.mul(0.58).add(dripNoise.g.mul(0.42)))
    .mul(float(1.0).sub(smoothstep(float(0.2), float(3.4), positionLocal.y)))
    .mul(0.28)
  const sillDrip = smoothstep(float(0.62), float(0.88), dripNoise.b).mul(smoothstep(float(1.0), float(4.2), positionLocal.y)).mul(0.14)
  const wetDark = float(1.0).sub(env.uWetness.mul(0.20)).sub(risingDamp).sub(sillDrip)
  const stoneAlbed = mix(coursedStone.mul(wetDark), color('#364628'), mossMask)

  stoneMat.colorNode = stoneAlbed
  stoneMat.roughnessNode = ashlarRough.mul(0.65).add(0.28).sub(risingDamp.mul(0.35)).sub(env.uWetness.mul(0.28)).clamp(0.36, 0.96)
  stoneMat.emissiveNode = buildAnalyticalLocalGlow(positionLocal, normalLocal, env.uDaylight, THURSO_LAMPS, stoneAlbed)
  bundle.materials.push(stoneMat)

  // 2) Wet Scottish Slate Roofs (coursed slate overlap shimmer + damp coastal twilight glint 0.35-0.55!)
  const slateMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.08 })
  slateMat.name = 'ThursoScottishSlatePbr'
  const vColR = attribute('color', 'vec3')
  const slateU = positionLocal.z.mul(2.85)
  const slateV = positionLocal.y.mul(4.1).add(abs(positionLocal.x).mul(1.8))
  const slateRow = floor(slateV)
  const slateCol = floor(slateU.add(fract(slateRow.mul(0.5))))
  const slateTileHash = fract(sin(slateCol.mul(19.31).add(slateRow.mul(91.7))).mul(43758.5453))
  const slateEdgeV = smoothstep(float(0.0), float(0.12), fract(slateV))
  const slateEdgeU = smoothstep(float(0.0), float(0.06), fract(slateU.add(fract(slateRow.mul(0.5)))))
  const slateMacro = texture(noiseTex, positionLocal.xz.mul(0.08)).rgba
  const slateRock = pbr ? texture(pbr.alpineGranite.albedo, positionLocal.xz.mul(0.45)).rgb : vec3(0.38, 0.41, 0.46)
  const slateTone = mix(color('#1d232b'), color('#363f4a'), slateTileHash.mul(0.65).add(slateMacro.g.mul(0.35)))
  const slateWithGrain = slateTone.mul(slateRock.mul(1.45).clamp(0.65, 1.35)).mul(mix(float(0.76), float(1.06), slateEdgeV.mul(slateEdgeU)))
  // Preserve terracotta chimney pots (vColR.r > vColR.b + 0.12) while upgrading dark slates!
  const isPot = smoothstep(float(0.08), float(0.20), vColR.x.sub(vColR.z))
  const roofFinalAlb = mix(slateWithGrain, vColR.mul(mix(float(0.85), float(1.12), slateMacro.r)), isPot)
  const duskDamp = float(1.0).sub(smoothstep(float(0.25), float(0.75), env.uDaylight)).mul(0.24).add(env.uWetness.mul(0.45)).clamp(0.0, 1.0)
  slateMat.colorNode = roofFinalAlb
  slateMat.roughnessNode = mix(
    mix(float(0.56), float(0.34), duskDamp.mul(0.75).add(slateTileHash.mul(0.25))),
    float(0.82),
    isPot
  ).clamp(0.28, 0.88)
  slateMat.emissiveNode = buildAnalyticalLocalGlow(positionLocal, normalLocal, env.uDaylight, THURSO_LAMPS, roofFinalAlb).mul(0.45)
  bundle.materials.push(slateMat)

  // 3) Weathered Platform Paving & Station Square Forecourt Apron (asphalt/granite + puddles + analytical lamp pools)
  const pavingMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 })
  pavingMat.name = 'ThursoPlatformPavingPbr'
  const vColP = attribute('color', 'vec3')
  const pUv = positionLocal.xz.mul(0.38)
  const pMacro = texture(noiseTex, positionLocal.xz.mul(0.045)).rgba
  const pMicro = texture(noiseTex, positionLocal.xz.mul(0.42)).rgba
  const asphAlb = gPbr ? texture(gPbr.asphalt.albedo, pUv).rgb : vec3(0.14, 0.15, 0.16)
  const asphRough = gPbr ? texture(gPbr.asphalt.roughness, pUv).g : float(0.84)
  const isBrightMark = smoothstep(float(0.36), float(0.62), vColP.x.max(vColP.y).max(vColP.z))
  const tarmac = mix(color('#1f2226'), color('#36393e'), pMacro.g.mul(0.62).add(pMicro.r.mul(0.38)))
    .mul(asphAlb.mul(5.2).clamp(0.65, 1.38))
  // Damp coastal twilight puddles reflecting sky & lamps (roughness ~0.08!)
  const puddleMask = smoothstep(float(0.64), float(0.82), pMacro.b.mul(0.68).add(pMicro.g.mul(0.32)))
    .mul(float(1.0).sub(isBrightMark))
    .mul(env.uWetness.mul(0.75).add(float(1.0).sub(env.uDaylight).mul(0.52)).clamp(0.18, 1.0))
  const pavAlb = mix(tarmac, vColP.mul(mix(float(0.84), float(1.12), pMicro.r)), isBrightMark)
    .mul(float(1.0).sub(puddleMask.mul(0.34)))
  pavingMat.colorNode = pavAlb
  pavingMat.roughnessNode = mix(asphRough.mul(0.75).add(0.16), float(0.08), puddleMask).clamp(0.08, 0.94)
  pavingMat.emissiveNode = buildAnalyticalLocalGlow(positionLocal, normalLocal, env.uDaylight, THURSO_LAMPS, pavAlb.max(vec3(0.06, 0.06, 0.06)))
  bundle.materials.push(pavingMat)

  // 4) Victorian Timber Canopy & Platform Furniture (warm soffit bounce at twilight!)
  const timberMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.66, metalness: 0.04 })
  timberMat.name = 'ThursoTimberPbr'
  const vColT = attribute('color', 'vec3')
  const woodGrain = pbr ? texture(pbr.smokedWalnut.albedo, buildTriplanarUv(0.65)).rgb : vec3(0.5, 0.45, 0.4)
  const timbAlb = vColT.mul(woodGrain.mul(1.25).add(0.35).clamp(0.72, 1.28))
  timberMat.colorNode = timbAlb
  timberMat.roughnessNode = float(0.68).sub(env.uWetness.mul(0.22)).clamp(0.32, 0.85)
  // Boost warm upward bounce onto canopy soffit & rafters at twilight so underside never goes pitch black
  timberMat.emissiveNode = buildAnalyticalLocalGlow(positionLocal, normalLocal, env.uDaylight, THURSO_LAMPS, timbAlb.max(vec3(0.10, 0.08, 0.06))).mul(1.45)
  bundle.materials.push(timberMat)

  // 5) Cast-Iron Columns, Brackets, Gutters & Lampposts
  const ironMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.40, metalness: 0.72 })
  ironMat.name = 'ThursoCastIronPbr'
  const vColI = attribute('color', 'vec3')
  ironMat.colorNode = vColI
  ironMat.emissiveNode = buildAnalyticalLocalGlow(positionLocal, normalLocal, env.uDaylight, THURSO_LAMPS, vColI.max(vec3(0.05, 0.05, 0.06))).mul(0.8)
  bundle.materials.push(ironMat)

  // 6) Dynamic Warm Lamp Globes & Trough Bar (bright amber at twilight, restrained in daylight)
  const glowMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.05 })
  glowMat.name = 'ThursoLampGlowDynamic'
  const vColG = attribute('color', 'vec3')
  const nightG = float(1.0).sub(smoothstep(float(0.18), float(0.66), env.uDaylight))
  glowMat.colorNode = vColG
  glowMat.emissiveNode = color('#ffb85c').mul(mix(float(0.18), float(2.15), nightG))
  bundle.materials.push(glowMat)

  hero.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const nm = obj.name
    if (nm === 'ThursoHeadhouse') {
      obj.material = stoneMat
      // Eliminate grazing shadow-acne striping on the long Platform 1 boundary wall
      obj.receiveShadow = true
      obj.castShadow = true
    } else if (nm === 'ThursoRoofs') {
      obj.material = slateMat
    } else if (nm === 'ThursoPlatform') {
      obj.material = pavingMat
    } else if (nm === 'ThursoTimberCanopy' || nm === 'ThursoPlatformFurniture') {
      obj.material = timberMat
    } else if (nm === 'ThursoIronwork') {
      obj.material = ironMat
    } else if (nm === 'ThursoWarmGlow') {
      obj.material = glowMat
    } else if (nm === 'ThursoSignsAndClock') {
      const oldMat = obj.material as THREE.MeshStandardMaterial
      if (oldMat?.map) {
        oldMat.map.anisotropy = 8
        const nightSign = float(1.0).sub(smoothstep(float(0.16), float(0.64), env.uDaylight))
        const signMat = new THREE.MeshStandardNodeMaterial({
          map: oldMat.map,
          roughness: 0.30,
          metalness: 0.06
        })
        signMat.name = 'ThursoSignTroughLit'
        const texSample = texture(oldMat.map)
        signMat.colorNode = texSample.rgb
        // Warm overhead trough-light illumination on THURSO sign & clock face at twilight
        signMat.emissiveNode = texSample.rgb.mul(vec3(1.0, 0.92, 0.78)).mul(mix(float(0.10), float(0.82), nightSign))
        obj.material = signMat
        bundle.materials.push(signMat)
      }
    }
  })
}

// ---------------------------------------------------------------------------
// 2. MID-POLY (~1.8k TRIS) UK HATCHBACK / ESTATE CAR GEOMETRY (InstancedMesh)
// ---------------------------------------------------------------------------

function makeBoxGeo(w: number, h: number, d: number, x: number, y: number, z: number, rgb: [number, number, number]): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed()
  if (g.hasAttribute('uv')) g.deleteAttribute('uv')
  g.translate(x, y, z)
  const n = g.getAttribute('position').count
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    col[i * 3] = rgb[0]
    col[i * 3 + 1] = rgb[1]
    col[i * 3 + 2] = rgb[2]
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

function makeCylGeo(rTop: number, rBot: number, len: number, segs: number, rotZ: number, x: number, y: number, z: number, rgb: [number, number, number]): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBot, len, segs).toNonIndexed()
  if (g.hasAttribute('uv')) g.deleteAttribute('uv')
  if (rotZ) g.rotateZ(rotZ)
  g.translate(x, y, z)
  const n = g.getAttribute('position').count
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    col[i * 3] = rgb[0]
    col[i * 3 + 1] = rgb[1]
    col[i * 3 + 2] = rgb[2]
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

/** Smoothly lofted automotive body profile with curved tumblehome, wheel-arch cutouts & sloped hatchback/estate rear. */
function buildSculptedSectionLoft(
  stations: readonly { z: number; yBot: number; yMid: number; yTop: number; wBot: number; wMid: number; wTop: number }[],
  rgb: [number, number, number]
): THREE.BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const pushTri = (a: number[], b: number[], c: number[]) => {
    pos.push(...a, ...b, ...c)
    for (let k = 0; k < 3; k++) col.push(rgb[0], rgb[1], rgb[2])
  }
  const ringOf = (s: typeof stations[number]) => [
    [-s.wBot, s.yBot, s.z],
    [-s.wMid, s.yMid, s.z],
    [-s.wTop, s.yTop, s.z],
    [s.wTop, s.yTop, s.z],
    [s.wMid, s.yMid, s.z],
    [s.wBot, s.yBot, s.z]
  ]
  const rings = stations.map(ringOf)
  for (let i = 0; i + 1 < rings.length; i++) {
    const r0 = rings[i]
    const r1 = rings[i + 1]
    for (let j = 0; j < r0.length; j++) {
      const k = (j + 1) % r0.length
      pushTri(r0[j], r1[j], r1[k])
      pushTri(r0[j], r1[k], r0[k])
    }
  }
  // End caps (front & rear)
  const cap = (r: number[][], flip: boolean) => {
    for (let j = 1; j + 1 < r.length; j++) {
      if (flip) pushTri(r[0], r[j + 1], r[j])
      else pushTri(r[0], r[j], r[j + 1])
    }
  }
  cap(rings[0], true)
  cap(rings[rings.length - 1], false)

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

/**
 * Mid-poly (~1.8k tris) UK Hatchback / Estate vehicle geometry (+Z forward, Y=0 ground contact).
 * Vertex color channels encode PBR material roles decoded in TSL:
 * - PAINT (1,1,1): multiplied by instanceColor (clearcoat specular automotive paint)
 * - GLASS (0.07,0.10,0.15): dark tinted reflective windows
 * - TRIM (0.12,0.12,0.13): bumper valances, recessed wheel wells, grille, window pillars
 * - TYRE (0.045,0.045,0.05): matte rubber tread & sidewall
 * - ALLOY (0.64,0.66,0.70): metallic 5-spoke hub & rim
 * - PLATE_FRONT (0.94,0.95,0.96) / PLATE_REAR (0.96,0.82,0.18): authentic UK white front / yellow rear plates
 * - HEAD_RECESS (0.98,0.92,0.72) / TAIL_RECESS (0.95,0.09,0.05): properly recessed lenses
 */
function createUkHatchbackGeometry(): THREE.BufferGeometry {
  const PAINT: [number, number, number] = [1.0, 1.0, 1.0]
  const GLASS: [number, number, number] = [0.07, 0.10, 0.15]
  const TRIM: [number, number, number] = [0.12, 0.12, 0.13]
  const TYRE: [number, number, number] = [0.045, 0.045, 0.05]
  const ALLOY: [number, number, number] = [0.64, 0.66, 0.70]
  const PLATE_F: [number, number, number] = [0.92, 0.93, 0.95]
  const PLATE_R: [number, number, number] = [0.94, 0.78, 0.14]
  const HEAD: [number, number, number] = [0.98, 0.92, 0.72]
  const TAIL: [number, number, number] = [0.95, 0.09, 0.05]

  const parts: THREE.BufferGeometry[] = []

  // Sculpted lower body loft (sleek modern UK hatchback / estate proportions, rounded nose & sloped rear!)
  parts.push(
    buildSculptedSectionLoft(
      [
        { z: -2.14, yBot: 0.28, yMid: 0.56, yTop: 0.86, wBot: 0.74, wMid: 0.85, wTop: 0.76 },
        { z: -1.94, yBot: 0.22, yMid: 0.58, yTop: 0.90, wBot: 0.84, wMid: 0.91, wTop: 0.83 },
        { z: -1.25, yBot: 0.21, yMid: 0.60, yTop: 0.92, wBot: 0.87, wMid: 0.92, wTop: 0.85 },
        { z: 0.00, yBot: 0.20, yMid: 0.59, yTop: 0.90, wBot: 0.87, wMid: 0.92, wTop: 0.85 },
        { z: 0.96, yBot: 0.21, yMid: 0.57, yTop: 0.87, wBot: 0.86, wMid: 0.91, wTop: 0.83 },
        { z: 1.58, yBot: 0.22, yMid: 0.54, yTop: 0.79, wBot: 0.84, wMid: 0.89, wTop: 0.79 },
        { z: 2.04, yBot: 0.24, yMid: 0.50, yTop: 0.68, wBot: 0.78, wMid: 0.84, wTop: 0.71 },
        { z: 2.20, yBot: 0.28, yMid: 0.44, yTop: 0.56, wBot: 0.68, wMid: 0.74, wTop: 0.63 }
      ],
      PAINT
    )
  )

  // Sleek tapered glazed greenhouse (raked windscreen & sloped hatchback rear window)
  parts.push(
    buildSculptedSectionLoft(
      [
        { z: -1.86, yBot: 0.90, yMid: 0.94, yTop: 0.95, wBot: 0.76, wMid: 0.73, wTop: 0.70 },
        { z: -1.32, yBot: 0.91, yMid: 1.18, yTop: 1.36, wBot: 0.80, wMid: 0.71, wTop: 0.61 },
        { z: -0.25, yBot: 0.90, yMid: 1.20, yTop: 1.39, wBot: 0.81, wMid: 0.72, wTop: 0.63 },
        { z: 0.34, yBot: 0.89, yMid: 1.16, yTop: 1.36, wBot: 0.80, wMid: 0.70, wTop: 0.60 },
        { z: 1.06, yBot: 0.87, yMid: 0.90, yTop: 0.91, wBot: 0.79, wMid: 0.76, wTop: 0.73 }
      ],
      GLASS
    )
  )

  // Sleek body-colored curved roof cap
  parts.push(
    buildSculptedSectionLoft(
      [
        { z: -1.36, yBot: 1.34, yMid: 1.38, yTop: 1.40, wBot: 0.62, wMid: 0.59, wTop: 0.50 },
        { z: -0.22, yBot: 1.38, yMid: 1.41, yTop: 1.43, wBot: 0.64, wMid: 0.61, wTop: 0.53 },
        { z: 0.36, yBot: 1.35, yMid: 1.38, yTop: 1.40, wBot: 0.61, wMid: 0.58, wTop: 0.49 }
      ],
      PAINT
    )
  )

  // Black A/B/C pillars, roof rails & lower skirt cladding
  for (const sx of [-1, 1]) {
    parts.push(makeBoxGeo(0.04, 0.44, 0.08, sx * 0.73, 1.14, -0.32, TRIM)) // B-pillar
    parts.push(makeBoxGeo(0.04, 0.42, 0.14, sx * 0.71, 1.14, -1.24, PAINT)) // C-pillar
    parts.push(makeBoxGeo(0.04, 0.04, 1.55, sx * 0.54, 1.43, -0.52, TRIM)) // roof rail
    // Sculpted wing mirrors on stalks
    parts.push(makeBoxGeo(0.18, 0.10, 0.13, sx * 0.95, 0.98, 0.54, PAINT))
    parts.push(makeBoxGeo(0.13, 0.06, 0.04, sx * 0.86, 0.96, 0.54, TRIM))
    // Subtle door handle accents
    parts.push(makeBoxGeo(0.03, 0.035, 0.16, sx * 0.92, 0.80, 0.06, TRIM))
    parts.push(makeBoxGeo(0.03, 0.035, 0.16, sx * 0.92, 0.80, -0.78, TRIM))
  }
  // Lower sills, front radiator grille, rear diffuser
  parts.push(makeBoxGeo(1.70, 0.10, 4.18, 0, 0.21, 0, TRIM))
  parts.push(makeBoxGeo(0.92, 0.18, 0.06, 0, 0.50, 2.21, TRIM))
  parts.push(makeBoxGeo(0.84, 0.06, 0.07, 0, 0.52, 2.22, ALLOY)) // chrome grille bar
  parts.push(makeBoxGeo(1.36, 0.14, 0.08, 0, 0.28, -2.19, TRIM))

  // Authentic UK License Plates (White front, Yellow rear!)
  parts.push(makeBoxGeo(0.52, 0.11, 0.03, 0, 0.38, 2.23, PLATE_F))
  parts.push(makeBoxGeo(0.52, 0.11, 0.03, 0, 0.56, -2.21, PLATE_R))

  // Properly recessed headlamp & taillight housings (dark bezel + recessed optical cluster)
  for (const sx of [-1, 1]) {
    parts.push(makeBoxGeo(0.36, 0.14, 0.10, sx * 0.62, 0.60, 2.13, TRIM))
    parts.push(makeBoxGeo(0.30, 0.09, 0.05, sx * 0.62, 0.60, 2.18, HEAD))
    parts.push(makeBoxGeo(0.38, 0.15, 0.10, sx * 0.64, 0.78, -2.14, TRIM))
    parts.push(makeBoxGeo(0.32, 0.10, 0.05, sx * 0.64, 0.78, -2.19, TAIL))
  }

  // 4 recessed wheel wells + 14-segment profiled tyres + metallic multi-spoke alloy hubs
  for (const wz of [1.36, -1.34]) {
    for (const sx of [-1, 1]) {
      // Deep dark wheel-well arch pocket
      parts.push(makeCylGeo(0.38, 0.38, 0.26, 12, Math.PI / 2, sx * 0.78, 0.34, wz, TRIM))
      // Rubber tyre
      parts.push(makeCylGeo(0.32, 0.32, 0.22, 16, Math.PI / 2, sx * 0.83, 0.32, wz, TYRE))
      // Alloy rim + hub
      parts.push(makeCylGeo(0.21, 0.21, 0.235, 14, Math.PI / 2, sx * 0.83, 0.32, wz, ALLOY))
      parts.push(makeCylGeo(0.08, 0.08, 0.245, 10, Math.PI / 2, sx * 0.83, 0.32, wz, TRIM))
    }
  }

  const merged = mergeGeometries(parts, false)!
  for (const p of parts) p.dispose()
  merged.computeBoundingSphere()
  return merged
}

function createUkCarMaterial(env: UkEnvUniforms): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.32 })
  mat.name = 'UkRealisticHatchbackPbr'
  const vCol = attribute('color', 'vec3')
  const isBody = step(float(0.95), vCol.x).mul(step(float(0.95), vCol.y)).mul(step(float(0.95), vCol.z))
  const isGlass = step(vCol.x, float(0.11)).mul(step(float(0.11), vCol.z))
  const isAlloy = step(float(0.55), vCol.x).mul(step(vCol.x, float(0.75)))
  const isHead = step(float(0.93), vCol.x).mul(step(float(0.86), vCol.y)).mul(step(vCol.z, float(0.80)))
  const isTail = step(float(0.88), vCol.x).mul(step(vCol.y, float(0.18))).mul(step(vCol.z, float(0.14)))

  // Crisp Fresnel sky reflection boost on automotive clearcoat & dark glass
  const viewDirW = cameraPosition.sub(positionWorld).normalize()
  const fresnel = pow(float(1.0).sub(abs(dot(normalWorld, viewDirW)).clamp(0.0, 1.0)), float(4.0))
  const skySpec = color('#8aa6c4').mul(fresnel).mul(isGlass.mul(0.55).add(isBody.mul(0.28))).mul(env.uDaylight.mul(0.75).add(0.25))

  mat.colorNode = vec3(1.0, 1.0, 1.0)
  mat.roughnessNode = mix(
    mix(mix(float(0.84), float(0.16), isBody), float(0.06), isGlass),
    float(0.22),
    isAlloy
  ).sub(env.uWetness.mul(0.10)).clamp(0.05, 0.90)
  mat.metalnessNode = isBody.mul(0.38).max(isAlloy.mul(0.84)).max(isGlass.mul(0.22))

  // Per-instance light discipline: instance 0 = recessed headlights only, instance 1 = recessed taillights only,
  // instances 2+ = parked unlit (eliminates opposing front+rear glowing neon pills in d3!).
  const night = float(1.0).sub(smoothstep(float(0.16), float(0.62), env.uDaylight))
  const idxF = float(instanceIndex)
  const headActive = step(idxF, float(0.5))
  const tailActive = step(float(0.5), idxF).mul(step(idxF, float(1.5)))
  const headEm = color('#ffe8ba').mul(isHead).mul(night).mul(headActive).mul(2.1)
  const tailEm = color('#e82414').mul(isTail).mul(night).mul(tailActive).mul(2.4)
  mat.emissiveNode = skySpec.add(headEm).add(tailEm)
  return mat
}

// ---------------------------------------------------------------------------
// 3. CANVAS DECAL GENERATORS (Car park lines, soft warm twilight pools, UK signs)
// ---------------------------------------------------------------------------

function makeSoftLightPoolTexture(r: number, g: number, b: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')
  if (!ctx) return null
  const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 124)
  grad.addColorStop(0.0, `rgba(${r},${g},${b},0.68)`)
  grad.addColorStop(0.38, `rgba(${r},${g},${b},0.34)`)
  grad.addColorStop(0.72, `rgba(${r},${g},${b},0.10)`)
  grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function makeDirectionalSpillTexture(r: number, g: number, b: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')
  if (!ctx) return null
  // Cone extending downward along +V (mapped to +Z car forward or -Z car rear)
  const grad = ctx.createRadialGradient(128, 22, 6, 128, 120, 130)
  grad.addColorStop(0.0, `rgba(${r},${g},${b},0.55)`)
  grad.addColorStop(0.45, `rgba(${r},${g},${b},0.22)`)
  grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`)
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.moveTo(96, 8)
  ctx.lineTo(160, 8)
  ctx.lineTo(244, 248)
  ctx.lineTo(12, 248)
  ctx.closePath()
  ctx.fill()
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function makeCarParkDecalTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 1024
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.clearRect(0, 0, 1024, 1024)

  // Weathered white UK car park bay markings (two rows of commuter bays + central aisle)
  ctx.strokeStyle = 'rgba(226, 224, 214, 0.72)'
  ctx.lineWidth = 7
  // West row bays (x: 40..280) & East row bays (x: 680..920)
  for (const [bx0, bx1] of [[50, 290], [670, 910]] as const) {
    ctx.beginPath()
    ctx.moveTo(bx0, 70)
    ctx.lineTo(bx0, 950)
    ctx.stroke()
    for (let y = 70; y <= 950; y += 73.3) {
      ctx.beginPath()
      ctx.moveTo(bx0, y)
      ctx.lineTo(bx1, y)
      ctx.stroke()
      // Subtle oil / tyre wear stain in each bay center
      const ox = (bx0 + bx1) * 0.5
      const oy = y + 36
      const og = ctx.createRadialGradient(ox, oy, 4, ox, oy, 38)
      og.addColorStop(0, 'rgba(14, 15, 17, 0.34)')
      og.addColorStop(1, 'rgba(14, 15, 17, 0.0)')
      ctx.fillStyle = og
      ctx.fillRect(ox - 40, oy - 40, 80, 80)
    }
  }
  // UK double-yellow no-waiting kerb lines along station drop-off edge (right side)
  ctx.strokeStyle = 'rgba(218, 174, 46, 0.78)'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(976, 30); ctx.lineTo(976, 994)
  ctx.moveTo(990, 30); ctx.lineTo(990, 994)
  ctx.stroke()

  // Subtle weathered white directional aisle arrows
  ctx.fillStyle = 'rgba(222, 220, 212, 0.52)'
  for (const ay of [260, 560, 820]) {
    ctx.fillRect(468, ay, 14, 58)
    ctx.beginPath()
    ctx.moveTo(475, ay - 26)
    ctx.lineTo(446, ay + 6)
    ctx.lineTo(504, ay + 6)
    ctx.closePath()
    ctx.fill()
  }

  // Distress/scuff breaks so lines look weathered rather than crisp vector stickers
  ctx.globalCompositeOperation = 'destination-out'
  const rng = seeded(1874)
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.12 + rng() * 0.35})`
    ctx.beginPath()
    ctx.arc(rng() * 1024, rng() * 1024, 3 + rng() * 12, 0, Math.PI * 2)
    ctx.fill()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}

function makeCustomsFloorDecalTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 1024
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.clearRect(0, 0, 512, 1024)

  // Subtle foot-traffic wear lanes leading toward passport control booths
  for (let lane = 0; lane < 5; lane++) {
    const y = 140 + lane * 185
    const g = ctx.createLinearGradient(40, y, 470, y)
    g.addColorStop(0, 'rgba(18, 22, 28, 0.04)')
    g.addColorStop(0.5, 'rgba(18, 22, 28, 0.22)')
    g.addColorStop(1, 'rgba(18, 22, 28, 0.06)')
    ctx.fillStyle = g
    ctx.fillRect(40, y - 34, 430, 68)

    // Crisp yellow/white customs queue directional arrow pointing toward booths (+X)
    ctx.fillStyle = 'rgba(224, 190, 58, 0.76)'
    ctx.fillRect(140, y - 7, 72, 14)
    ctx.beginPath()
    ctx.moveTo(246, y)
    ctx.lineTo(206, y - 24)
    ctx.lineTo(206, y + 24)
    ctx.closePath()
    ctx.fill()

    // Heavy ribbed dark rubber entrance mat just in front of each e-gate
    ctx.fillStyle = 'rgba(20, 23, 28, 0.88)'
    ctx.fillRect(310, y - 42, 130, 84)
    ctx.strokeStyle = 'rgba(54, 60, 68, 0.75)'
    ctx.lineWidth = 3
    for (let rx = 318; rx < 434; rx += 10) {
      ctx.beginPath()
      ctx.moveTo(rx, y - 38)
      ctx.lineTo(rx, y + 38)
      ctx.stroke()
    }
  }

  // Yellow safety border line along platform edge
  ctx.fillStyle = 'rgba(228, 184, 42, 0.82)'
  ctx.fillRect(18, 16, 16, 992)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}

function makeUkBannerTexture(primary: string, secondary: string, showHeraldry = true): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 256
  const ctx = c.getContext('2d')
  if (!ctx) return null

  // Deep UK Border Force navy enamel backdrop with subtle brushed sheen
  const grad = ctx.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0, '#0a2342')
  grad.addColorStop(0.5, '#0d2c52')
  grad.addColorStop(1, '#081b34')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 2048, 256)

  // Crimson & highland-blue heraldry accent strips top & bottom
  ctx.fillStyle = '#c8102e'
  ctx.fillRect(0, 0, 2048, 14)
  ctx.fillStyle = '#005eb8'
  ctx.fillRect(0, 240, 2048, 16)

  // Crisp inner white hairline frame
  ctx.strokeStyle = 'rgba(240, 245, 252, 0.72)'
  ctx.lineWidth = 4
  ctx.strokeRect(18, 22, 2012, 210)

  if (showHeraldry) {
    // Left: Scottish Saltire badge
    const sx = 52, sy = 56, sw = 156, sh = 104
    ctx.fillStyle = '#005eb8'
    ctx.fillRect(sx, sy, sw, sh)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 20
    ctx.beginPath()
    ctx.moveTo(sx, sy); ctx.lineTo(sx + sw, sy + sh)
    ctx.moveTo(sx + sw, sy); ctx.lineTo(sx, sy + sh)
    ctx.stroke()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 3
    ctx.strokeRect(sx, sy, sw, sh)

    // Right: Union Flag badge
    const ux = 1840, uy = 56, uw = 156, uh = 104
    ctx.fillStyle = '#012169'
    ctx.fillRect(ux, uy, uw, uh)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 18
    ctx.beginPath()
    ctx.moveTo(ux, uy); ctx.lineTo(ux + uw, uy + uh)
    ctx.moveTo(ux + uw, uy); ctx.lineTo(ux, uy + uh)
    ctx.stroke()
    ctx.strokeStyle = '#c8102e'
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(ux, uy); ctx.lineTo(ux + uw, uy + uh)
    ctx.moveTo(ux + uw, uy); ctx.lineTo(ux, uy + uh)
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(ux, uy + 38, uw, 28)
    ctx.fillRect(ux + 64, uy, 28, uh)
    ctx.fillStyle = '#c8102e'
    ctx.fillRect(ux, uy + 44, uw, 16)
    ctx.fillRect(ux + 70, uy, 16, uh)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 3
    ctx.strokeRect(ux, uy, uw, uh)
  }

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#f6f8fc'
  ctx.font = '700 66px "Helvetica Neue", Helvetica, Arial, sans-serif'
  ctx.fillText(primary, 1024, 102, 1540)

  ctx.fillStyle = '#c7d8ea'
  ctx.font = '600 32px "Helvetica Neue", Helvetica, Arial, sans-serif'
  ctx.fillText(secondary, 1024, 178, 1540)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}

function makePlatformNumberTexture(num: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#0a2342'
  ctx.fillRect(0, 0, 256, 256)
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 8
  ctx.strokeRect(12, 12, 232, 232)
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '700 156px "Helvetica Neue", Helvetica, Arial, sans-serif'
  ctx.fillText(num, 128, 136)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

// ---------------------------------------------------------------------------
// 4. SCOTTISH MOORLAND FLORA (Heather, Gorse, Bracken, Ballast Weeds) & DRY-STONE DYKES
// ---------------------------------------------------------------------------

function makeMoorlandClumpGeometry(blades: number, radius: number, height: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI
    const g = new THREE.PlaneGeometry(radius * 2, height)
    g.translate(0, height * 0.42, 0)
    g.rotateY(a)
    parts.push(g)
  }
  const merged = mergeGeometries(parts, false)!
  for (const p of parts) p.dispose()
  // Upward-transferred foliage normals so crossed tufts match moorland turf lighting without harsh dark X-shadows!
  const nrm = merged.getAttribute('normal') as THREE.BufferAttribute
  for (let i = 0; i < nrm.count; i++) {
    nrm.setXYZ(i, 0, 1, 0)
  }
  nrm.needsUpdate = true
  merged.computeBoundingSphere()
  return merged
}

function makeFloraCutoutTexture(kind: 'heather' | 'gorse' | 'bracken'): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.clearRect(0, 0, 128, 128)
  const rng = seeded(kind === 'heather' ? 101 : kind === 'gorse' ? 202 : 303)

  // Feathered, sunlit muted heather-olive / sage / golden-gorse sprays that blend naturally into moorland turf
  for (let i = 0; i < 40; i++) {
    const bx = 64 + (rng() - 0.5) * 86
    const tx = bx + (rng() - 0.5) * 48
    const ty = 40 + rng() * 54
    ctx.strokeStyle = kind === 'bracken' ? 'rgba(136, 118, 76, 0.85)' : 'rgba(104, 122, 74, 0.85)'
    ctx.lineWidth = 1.6 + rng() * 1.4
    ctx.beginPath()
    ctx.moveTo(bx, 126)
    ctx.quadraticCurveTo((bx + tx) * 0.5, 98, tx, ty)
    ctx.stroke()

    const dots = kind === 'bracken' ? 4 : 5
    for (let d = 0; d < dots; d++) {
      const t = 0.25 + (d / dots) * 0.75
      const px = bx + (tx - bx) * t + (rng() - 0.5) * 12
      const py = 122 + (ty - 122) * t + (rng() - 0.5) * 8
      if (kind === 'heather') {
        ctx.fillStyle = rng() < 0.52 ? (rng() < 0.5 ? '#a88996' : '#967c85') : '#7d8e5c'
      } else if (kind === 'gorse') {
        ctx.fillStyle = rng() < 0.42 ? (rng() < 0.5 ? '#d8c058' : '#c6ae4a') : '#748854'
      } else {
        ctx.fillStyle = rng() < 0.50 ? '#a8885c' : '#85915b'
      }
      ctx.beginPath()
      ctx.arc(px, py, 2.4 + rng() * 3.2, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function makeDryStoneDykeSegmentGeometry(): THREE.BufferGeometry {
  // Traditional Scottish battered dry-stone wall segment (3.6 m long, 0.72 m base, 0.50 m top, 1.15 m tall + cope stones)
  const parts: THREE.BufferGeometry[] = []
  const base = buildSculptedSectionLoft(
    [
      { z: -1.80, yBot: -0.25, yMid: 0.45, yTop: 0.96, wBot: 0.38, wMid: 0.33, wTop: 0.26 },
      { z: 0.00, yBot: -0.25, yMid: 0.46, yTop: 0.98, wBot: 0.39, wMid: 0.34, wTop: 0.27 },
      { z: 1.80, yBot: -0.25, yMid: 0.45, yTop: 0.96, wBot: 0.38, wMid: 0.33, wTop: 0.26 }
    ],
    [0.48, 0.47, 0.44]
  )
  parts.push(base)
  // Upright Caithness cope stones along ridge
  for (let i = 0; i < 10; i++) {
    const z = -1.62 + i * 0.36
    const h = 0.20 + (i % 3) * 0.03
    parts.push(makeBoxGeo(0.48, h, 0.31, 0, 0.96 + h * 0.45, z, [0.56, 0.54, 0.50]))
  }
  const merged = mergeGeometries(parts, false)!
  for (const p of parts) p.dispose()
  merged.computeBoundingSphere()
  return merged
}

function addMoorlandFloraAndDykes(
  bundle: UkUpgradeBundle,
  dykePlacements: readonly { x: number; y: number; z: number; rotY: number; scaleZ?: number }[],
  floraBounds: readonly { x0: number; x1: number; z0: number; z1: number; y: number; count: number }[],
  seedNum: number
): void {
  const rng = seeded(seedNum)
  const pbr = getLoadedPbrLibrary()

  // 1) Dry-stone boundary dykes (1 InstancedMesh draw call)
  if (dykePlacements.length > 0) {
    const dykeGeo = makeDryStoneDykeSegmentGeometry()
    const dykeMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02 })
    dykeMat.name = 'UkDryStoneDykePbr'
    const vColD = attribute('color', 'vec3')
    const stoneTex = pbr ? texture(pbr.ashlarStone.albedo, positionWorld.xz.add(positionWorld.xy).mul(0.55)).rgb : vec3(0.6, 0.58, 0.55)
    dykeMat.colorNode = vColD.mul(stoneTex.mul(1.55).clamp(0.55, 1.35))
    const inst = new THREE.InstancedMesh(dykeGeo, dykeMat, dykePlacements.length)
    inst.name = 'UkDryStoneDykes'
    inst.castShadow = true
    inst.receiveShadow = true
    const dummy = new THREE.Object3D()
    dykePlacements.forEach((d, idx) => {
      dummy.position.set(d.x, d.y, d.z)
      dummy.rotation.set(0, d.rotY, 0)
      dummy.scale.set(1, 1, d.scaleZ ?? 1)
      dummy.updateMatrix()
      inst.setMatrixAt(idx, dummy.matrix)
    })
    inst.instanceMatrix.needsUpdate = true
    bundle.group.add(inst)
    bundle.geometries.push(dykeGeo)
    bundle.materials.push(dykeMat)
  }

  // 2) GPU-instanced alpha-cutout Heather, Gorse & Bracken tufts (3 InstancedMesh draw calls total)
  const kinds: readonly ('heather' | 'gorse' | 'bracken')[] = ['heather', 'gorse', 'bracken']
  for (const kind of kinds) {
    const pts: { x: number; y: number; z: number; s: number; r: number }[] = []
    for (const box of floraBounds) {
      const share = kind === 'heather' ? 0.52 : kind === 'bracken' ? 0.30 : 0.18
      const clusters = Math.max(3, Math.round((box.count * share) / 4))
      for (let c = 0; c < clusters; c++) {
        const cx = box.x0 + rng() * (box.x1 - box.x0)
        const cz = box.z0 + rng() * (box.z1 - box.z0)
        for (let k = 0; k < 4; k++) {
          pts.push({
            x: cx + (rng() - 0.5) * 3.4,
            y: box.y,
            z: cz + (rng() - 0.5) * 3.4,
            s: 0.85 + rng() * 0.85,
            r: rng() * Math.PI * 2
          })
        }
      }
    }
    if (pts.length === 0) continue
    const tex = makeFloraCutoutTexture(kind)
    if (!tex) continue
    const geo = makeMoorlandClumpGeometry(3, kind === 'gorse' ? 1.05 : 1.15, kind === 'gorse' ? 0.56 : 0.42)
    const mat = new THREE.MeshStandardNodeMaterial({
      map: tex,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.92,
      metalness: 0.0
    })
    mat.name = `UkMoorland_${kind}`
    const inst = new THREE.InstancedMesh(geo, mat, pts.length)
    inst.name = `UkFlora_${kind}`
    inst.receiveShadow = true
    const dummy = new THREE.Object3D()
    pts.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z)
      dummy.rotation.set(0, p.r, 0)
      dummy.scale.set(p.s, p.s * (0.85 + rng() * 0.3), p.s)
      dummy.updateMatrix()
      inst.setMatrixAt(idx, dummy.matrix)
    })
    inst.instanceMatrix.needsUpdate = true
    bundle.group.add(inst)
    bundle.textures.push(tex)
    bundle.geometries.push(geo)
    bundle.materials.push(mat)
  }
}

// ---------------------------------------------------------------------------
// 5. THURSO CAR PARK, DECALS, MID-POLY CARS, SEA LOCH WATER & FLORA
// ---------------------------------------------------------------------------

export function buildThursoSurroundingsUpgrade(env: UkEnvUniforms): UkUpgradeBundle {
  const bundle = makeBundle('ThursoRealisticUpgrades')
  const gPbr = getLoadedGroundPbr()
  const noiseTex = getSharedTslNoiseTexture()
  const GROUND_Y = -0.58

  // 1) Weathered Scottish Asphalt Station Square Car Park Pad (sloped cleanly above rising kit paving!)
  // Covers X in [-58, -16.6], Z in [-28, 92] so 100% of the foreground left car park in d2/d3 has zero 3m square grid!
  const carParkYAtZ = (z: number) => GROUND_Y + 0.08 + Math.max(0, z - 8.0) * 0.0085
  const lotGeo = new THREE.PlaneGeometry(41.4, 120.0, 2, 16)
  lotGeo.rotateX(-Math.PI / 2)
  {
    const lp = lotGeo.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < lp.count; i++) {
      const wz = lp.getZ(i) + 32.0
      lp.setY(i, carParkYAtZ(wz))
    }
    lp.needsUpdate = true
    lotGeo.computeVertexNormals()
  }
  const lotMat = new THREE.MeshStandardNodeMaterial({
    roughness: 0.82,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3
  })
  lotMat.name = 'ThursoCarParkAsphaltPbr'
  const lotUv = positionLocal.xz.mul(0.32)
  const lotMacro = texture(noiseTex, positionLocal.xz.mul(0.032)).rgba
  const lotMid = texture(noiseTex, positionLocal.xz.mul(0.14)).rgba
  const lotMicro = texture(noiseTex, positionLocal.xz.mul(0.65)).rgba
  const asphTex = gPbr ? texture(gPbr.asphalt.albedo, lotUv).rgb : vec3(0.14, 0.15, 0.16)
  const asphRough = gPbr ? texture(gPbr.asphalt.roughness, lotUv).g : float(0.84)
  const lotTone = mix(color('#22262c'), color('#363b42'), lotMacro.g.mul(0.55).add(lotMid.r.mul(0.30)).add(lotMicro.g.mul(0.15)))
  const lotBase = lotTone.mul(asphTex.mul(5.4).clamp(0.72, 1.38))
  // Soft coastal damp puddles (subtle in daylight, glistening sky/lamp reflections at twilight!)
  const puddle = smoothstep(float(0.58), float(0.88), lotMacro.b.mul(0.62).add(lotMid.a.mul(0.38)))
    .mul(env.uWetness.mul(0.70).add(float(1.0).sub(env.uDaylight).mul(0.65)).clamp(0.14, 1.0))
  const lotFinal = lotBase.mul(float(1.0).sub(puddle.mul(0.24)))
  const lotWorldLocal = positionLocal.add(vec3(-37.3, 0.0, 32.0))
  lotMat.colorNode = lotFinal
  lotMat.roughnessNode = mix(asphRough.mul(0.72).add(0.20), float(0.08), puddle).clamp(0.08, 0.94)
  lotMat.emissiveNode = buildAnalyticalLocalGlow(lotWorldLocal, vec3(0, 1, 0), env.uDaylight, THURSO_LAMPS, lotFinal.max(vec3(0.09, 0.09, 0.10))).mul(1.65)

  const lotMesh = new THREE.Mesh(lotGeo, lotMat)
  lotMesh.name = 'ThursoStationSquareAsphalt'
  lotMesh.position.set(-37.3, 0.0, 32.0)
  lotMesh.receiveShadow = true
  bundle.group.add(lotMesh)
  bundle.geometries.push(lotGeo)
  bundle.materials.push(lotMat)

  // Raised dressed Caithness granite kerbstones following the car park slope (zero jagged grass edge!)
  const kerbParts: THREE.BufferGeometry[] = [
    makeBoxGeo(0.42, 0.65, 120.4, -16.6, GROUND_Y + 0.32, 32.0, [0.58, 0.55, 0.50]), // east station kerb
    makeBoxGeo(0.42, 0.65, 120.4, -58.0, GROUND_Y + 0.32, 32.0, [0.56, 0.53, 0.48]), // west perimeter kerb
    makeBoxGeo(41.8, 0.65, 0.42, -37.3, GROUND_Y + 0.45, 92.1, [0.56, 0.53, 0.48]),  // south kerb
    makeBoxGeo(41.8, 0.40, 0.42, -37.3, GROUND_Y + 0.06, -28.1, [0.56, 0.53, 0.48]), // north kerb
    // Rubber ribbed portico entrance mat
    makeBoxGeo(1.45, 0.03, 3.4, -13.65, GROUND_Y + 0.03, 2.3, [0.06, 0.065, 0.07])
  ]
  const kerbGeo = mergeGeometries(kerbParts, false)!
  for (const p of kerbParts) p.dispose()
  const kerbMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 })
  const kerbMesh = new THREE.Mesh(kerbGeo, kerbMat)
  kerbMesh.name = 'ThursoCarParkKerbs'
  kerbMesh.receiveShadow = true
  kerbMesh.castShadow = true
  bundle.group.add(kerbMesh)
  bundle.geometries.push(kerbGeo)
  bundle.materials.push(kerbMat)

  // 2) Parking Bay Stripes, UK Double-Yellow Kerbs & Oil-Scuff Decal Plane (matched to car park slope!)
  const bayTex = makeCarParkDecalTexture()
  if (bayTex) {
    const bayGeo = new THREE.PlaneGeometry(39.0, 114.0, 2, 16)
    bayGeo.rotateX(-Math.PI / 2)
    const bp = bayGeo.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < bp.count; i++) {
      const wz = bp.getZ(i) + 32.0
      bp.setY(i, carParkYAtZ(wz) + 0.022)
    }
    bp.needsUpdate = true
    bayGeo.computeVertexNormals()
    const bayMat = new THREE.MeshStandardNodeMaterial({
      map: bayTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.82,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5
    })
    bayMat.name = 'ThursoParkingBayDecals'
    const bayMesh = new THREE.Mesh(bayGeo, bayMat)
    bayMesh.position.set(-37.0, 0.0, 32.0)
    bayMesh.receiveShadow = true
    bundle.group.add(bayMesh)
    bundle.textures.push(bayTex)
    bundle.geometries.push(bayGeo)
    bundle.materials.push(bayMat)
  }

  // 3) Baked/Static Soft Warm Amber Twilight Ground-Light Pool Decals (under canopy, portico, car park standards)
  const poolTex = makeSoftLightPoolTexture(255, 184, 96)
  if (poolTex) {
    const poolSpots: readonly { x: number; y: number; z: number; sx: number; sz: number }[] = [
      // Platform 1 under-canopy warm pools
      { x: -3.9, y: 0.932, z: 31.0, sx: 6.2, sz: 11.0 },
      { x: -3.9, y: 0.932, z: 45.4, sx: 6.2, sz: 11.0 },
      { x: -3.9, y: 0.932, z: 54.0, sx: 5.5, sz: 8.0 },
      // Platform 1 open lamp pools
      { x: -3.5, y: 0.932, z: 61.5, sx: 6.0, sz: 9.0 },
      { x: -3.5, y: 0.932, z: 81.5, sx: 6.0, sz: 9.0 },
      // Station Square entrance portico & lamppost pools
      { x: -14.5, y: GROUND_Y + 0.08, z: 2.3, sx: 11.0, sz: 11.0 },
      { x: -16.0, y: GROUND_Y + 0.08, z: -10.0, sx: 10.5, sz: 10.5 },
      { x: -16.0, y: carParkYAtZ(14.5) + 0.035, z: 14.5, sx: 11.5, sz: 11.5 },
      // Car park lighting standards warm pools (fixes pitch-black left car park in d3!)
      { x: -28.0, y: carParkYAtZ(26.0) + 0.035, z: 26.0, sx: 18.0, sz: 18.0 },
      { x: -28.0, y: carParkYAtZ(48.0) + 0.035, z: 48.0, sx: 19.0, sz: 19.0 },
      { x: -28.0, y: carParkYAtZ(68.0) + 0.035, z: 68.0, sx: 19.0, sz: 19.0 },
      { x: -44.0, y: carParkYAtZ(38.0) + 0.035, z: 38.0, sx: 17.0, sz: 17.0 }
    ]
    const nightPool = float(1.0).sub(smoothstep(float(0.16), float(0.62), env.uDaylight))
    const poolMat = new THREE.MeshBasicNodeMaterial({
      map: poolTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
    poolMat.name = 'ThursoTwilightLightPools'
    poolMat.opacityNode = texture(poolTex).a.mul(nightPool).mul(0.82)
    const poolGeo = new THREE.PlaneGeometry(1, 1)
    poolGeo.rotateX(-Math.PI / 2)
    const poolInst = new THREE.InstancedMesh(poolGeo, poolMat, poolSpots.length)
    poolInst.name = 'ThursoLightPoolDecals'
    const d = new THREE.Object3D()
    poolSpots.forEach((p, idx) => {
      d.position.set(p.x, p.y, p.z)
      d.rotation.set(0, 0, 0)
      d.scale.set(p.sx, 1, p.sz)
      d.updateMatrix()
      poolInst.setMatrixAt(idx, d.matrix)
    })
    poolInst.instanceMatrix.needsUpdate = true
    bundle.group.add(poolInst)
    bundle.textures.push(poolTex)
    bundle.geometries.push(poolGeo)
    bundle.materials.push(poolMat)

    // Matching tall dark cast-iron parking standards on the left car park so light pools have physical luminaires
    const stdSites = [[-28.0, 26.0], [-28.0, 48.0], [-28.0, 68.0], [-44.0, 38.0]] as const
    const stdParts: THREE.BufferGeometry[] = []
    for (const [lx, lz] of stdSites) {
      const by = carParkYAtZ(lz)
      stdParts.push(makeCylGeo(0.08, 0.14, 5.2, 8, 0, lx, by + 2.6, lz, [0.06, 0.065, 0.075]))
      stdParts.push(makeBoxGeo(0.55, 0.14, 0.28, lx + 0.2, by + 5.22, lz, [0.05, 0.055, 0.065]))
    }
    const stdGeo = mergeGeometries(stdParts, false)!
    for (const p of stdParts) p.dispose()
    const stdMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.7 })
    const stdMesh = new THREE.Mesh(stdGeo, stdMat)
    stdMesh.castShadow = true
    bundle.group.add(stdMesh)
    bundle.geometries.push(stdGeo)
    bundle.materials.push(stdMat)

    // Warm luminaire diffusers on the 4 car park standards
    const diffParts: THREE.BufferGeometry[] = []
    for (const [lx, lz] of stdSites) {
      const by = carParkYAtZ(lz)
      diffParts.push(makeBoxGeo(0.46, 0.08, 0.22, lx + 0.2, by + 5.13, lz, [1.0, 0.85, 0.55]))
    }
    const diffGeo = mergeGeometries(diffParts, false)!
    for (const p of diffParts) p.dispose()
    const diffMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.2 })
    diffMat.emissiveNode = color('#ffb85c').mul(mix(float(0.15), float(2.4), nightPool))
    bundle.group.add(new THREE.Mesh(diffGeo, diffMat))
    bundle.geometries.push(diffGeo)
    bundle.materials.push(diffMat)
  }

  // 4) Mid-Poly UK Hatchback / Estate Cars parked cleanly in Station Square bays (replaces blocky toy-wedges!)
  const ukCars: readonly { x: number; z: number; yaw: number; hex: number; headOn?: boolean; tailOn?: boolean }[] = [
    // Foreground vehicles cleanly framed in d2/d3 (never cropped at bottom edge!)
    { x: -23.2, z: 61.5, yaw: Math.PI * 0.5, hex: 0x1e3c2d, headOn: true },   // British racing green hatchback (warm forward spill only)
    { x: -23.2, z: 54.5, yaw: -Math.PI * 0.5, hex: 0x761f24, tailOn: true },  // Deep Scottish claret hatchback (soft rear spill only)
    { x: -23.2, z: 43.0, yaw: Math.PI * 0.5, hex: 0x263b54 },                  // Slate navy hatchback (parked unlit)
    { x: -23.2, z: 25.0, yaw: Math.PI * 0.5, hex: 0x9aa0a6 },                  // Metallic silver estate
    { x: -48.5, z: 50.0, yaw: -Math.PI * 0.5, hex: 0x3f454c },                 // Graphite grey hatchback
    { x: -48.5, z: 34.0, yaw: -Math.PI * 0.5, hex: 0xdcded9 }                  // Pearl white hatchback
  ]
  const carGeo = createUkHatchbackGeometry()
  const carMat = createUkCarMaterial(env)
  const carInst = new THREE.InstancedMesh(carGeo, carMat, ukCars.length)
  carInst.name = 'ThursoUkHatchbackCars'
  carInst.castShadow = true
  carInst.receiveShadow = true
  const dummy = new THREE.Object3D()
  const tmpCol = new THREE.Color()
  ukCars.forEach((c, idx) => {
    dummy.position.set(c.x, carParkYAtZ(c.z) + 0.01, c.z)
    dummy.rotation.set(0, c.yaw, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    carInst.setMatrixAt(idx, dummy.matrix)
    tmpCol.setHex(c.hex)
    carInst.setColorAt(idx, tmpCol)
  })
  carInst.instanceMatrix.needsUpdate = true
  if (carInst.instanceColor) carInst.instanceColor.needsUpdate = true
  bundle.group.add(carInst)
  bundle.geometries.push(carGeo)
  bundle.materials.push(carMat)

  // Properly aligned directional ground-spill decals strictly along actual car facing axis (+Z head / -Z tail)
  const headSpillTex = makeDirectionalSpillTexture(255, 236, 190)
  const tailSpillTex = makeDirectionalSpillTexture(235, 38, 22)
  const nightSpill = float(1.0).sub(smoothstep(float(0.16), float(0.62), env.uDaylight))
  if (headSpillTex && tailSpillTex) {
    const spillGeo = new THREE.PlaneGeometry(3.2, 5.2)
    spillGeo.rotateX(-Math.PI / 2)
    const addCarSpill = (car: typeof ukCars[number], isHead: boolean) => {
      const tex = isHead ? headSpillTex : tailSpillTex
      const mat = new THREE.MeshBasicNodeMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
      mat.opacityNode = texture(tex).a.mul(nightSpill).mul(isHead ? 0.56 : 0.44)
      const m = new THREE.Mesh(spillGeo, mat)
      const dir = isHead ? 1 : -1
      const fwdX = Math.sin(car.yaw) * dir
      const fwdZ = Math.cos(car.yaw) * dir
      const sx = car.x + fwdX * 4.4
      const sz = car.z + fwdZ * 4.4
      m.position.set(sx, carParkYAtZ(sz) + 0.032, sz)
      m.rotation.y = car.yaw + (isHead ? 0 : Math.PI)
      bundle.group.add(m)
      bundle.materials.push(mat)
    }
    for (const c of ukCars) {
      if (c.headOn) addCarSpill(c, true)
      if (c.tailOn) addCarSpill(c, false)
    }
    bundle.textures.push(headSpillTex, tailSpillTex)
    bundle.geometries.push(spillGeo)
  }

  // 4b) Platform 1 Lounge-Window Bay Furniture & Crisp THURSO Running-In Nameplate (fixes d4 seat view!)
  const platPropParts: THREE.BufferGeometry[] = []
  for (const bz of [98.0, 106.5]) {
    // Heritage timber & green cast-iron bench flush at PLATFORM_TOP_Y = 0.915 m
    for (const sd of [-0.95, 0.95]) {
      platPropParts.push(makeBoxGeo(0.56, 0.44, 0.09, -5.85, 0.915 + 0.22, bz + sd, [0.06, 0.16, 0.10]))
      platPropParts.push(makeBoxGeo(0.12, 0.48, 0.09, -6.08, 0.915 + 0.66, bz + sd, [0.06, 0.16, 0.10]))
    }
    platPropParts.push(makeBoxGeo(0.48, 0.05, 2.25, -5.82, 0.915 + 0.46, bz, [0.22, 0.13, 0.07]))
    platPropParts.push(makeBoxGeo(0.06, 0.34, 2.25, -6.04, 0.915 + 0.72, bz, [0.22, 0.13, 0.07]))
  }
  // Flanking oak barrel planters with heather blooms at Z=94.8, 101.2
  for (const pz of [94.8, 101.2]) {
    platPropParts.push(makeCylGeo(0.42, 0.36, 0.56, 10, 0, -5.90, 0.915 + 0.28, pz, [0.24, 0.14, 0.08]))
    platPropParts.push(makeCylGeo(0.28, 0.40, 0.26, 8, 0, -5.90, 0.915 + 0.68, pz, [0.18, 0.26, 0.12]))
    platPropParts.push(makeCylGeo(0.12, 0.28, 0.20, 7, 0, -5.90, 0.915 + 0.86, pz, [0.46, 0.28, 0.36]))
  }
  // Cast-iron posts for freestanding THURSO running-in board at Z=98.0
  platPropParts.push(makeCylGeo(0.045, 0.045, 1.82, 8, 0, -6.48, 0.915 + 0.91, 96.75, [0.06, 0.07, 0.08]))
  platPropParts.push(makeCylGeo(0.045, 0.045, 1.82, 8, 0, -6.48, 0.915 + 0.91, 99.25, [0.06, 0.07, 0.08]))
  const platPropGeo = mergeGeometries(platPropParts, false)!
  for (const p of platPropParts) p.dispose()
  const platPropMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.12 })
  const platPropMesh = new THREE.Mesh(platPropGeo, platPropMat)
  platPropMesh.castShadow = true
  platPropMesh.receiveShadow = true
  bundle.group.add(platPropMesh)
  bundle.geometries.push(platPropGeo)
  bundle.materials.push(platPropMat)

  const thursoRunInTex = makeUkBannerTexture('THURSO   ·   Inbhir Theòrsa', 'PLATFORM 1   ·   FAR NORTH LINE   ·   SCOTRAIL', true)
  if (thursoRunInTex) {
    const rbGeo = new THREE.PlaneGeometry(2.65, 0.64)
    const rbMat = new THREE.MeshStandardNodeMaterial({ map: thursoRunInTex, roughness: 0.32, metalness: 0.06 })
    const rbMesh = new THREE.Mesh(rbGeo, rbMat)
    rbMesh.position.set(-6.42, 0.915 + 1.44, 98.0)
    rbMesh.rotation.y = Math.PI * 0.5
    bundle.group.add(rbMesh)
    bundle.textures.push(thursoRunInTex)
    bundle.geometries.push(rbGeo)
    bundle.materials.push(rbMat)
  }

  // 5) Dry-Stone Boundary Dykes & GPU-Instanced Heather / Gorse / Bracken along Station Square & Track Edge
  const dykes: { x: number; y: number; z: number; rotY: number }[] = []
  for (let z = 47.0; z <= 86.0; z += 3.6) {
    dykes.push({ x: -16.1, y: carParkYAtZ(z) - 0.12, z, rotY: 0 })
  }
  for (let z = -22.0; z <= 86.0; z += 3.6) {
    dykes.push({ x: -58.6, y: carParkYAtZ(z) - 0.12, z, rotY: 0 })
  }
  for (let z = 22.0; z <= 104.0; z += 3.6) {
    dykes.push({ x: 9.8, y: GROUND_Y, z, rotY: 0 })
  }

  addMoorlandFloraAndDykes(
    bundle,
    dykes,
    [
      // Verge between Station Square car park kerb and station/platform wall
      { x0: -15.6, x1: -10.8, z0: 47.0, z1: 86.0, y: GROUND_Y + 0.15, count: 40 },
      { x0: -15.6, x1: -11.2, z0: 20.0, z1: 46.5, y: GROUND_Y + 0.05, count: 24 },
      // Along west dry-stone boundary wall
      { x0: -64.0, x1: -59.0, z0: -20.0, z1: 86.0, y: GROUND_Y + 0.12, count: 44 },
      // East trackside ballast weeds & moorland heather/gorse border
      { x0: 7.4, x1: 18.0, z0: 22.0, z1: 112.0, y: GROUND_Y, count: 52 }
    ],
    1874
  )

  // 6) Rippled Normal-Mapped Scottish Sea Loch Horizon Overlay (Pentland Firth / Thurso Bay for d5 & d2!)
  // Covers the northern Thurso Bay / Pentland Firth sea basin (+Z in Thurso local coords, seen across upper third of d5!)
  const seaGeo = new THREE.PlaneGeometry(14000, 6200, 1, 1)
  seaGeo.rotateX(-Math.PI / 2)
  const seaMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: true })
  seaMat.name = 'ThursoPentlandSeaLoch'
  const wp = positionWorld.xz
  const t = env.uClock
  const w1 = texture(noiseTex, wp.mul(0.0014).add(vec2(t.mul(0.010), t.mul(-0.007)))).rg.sub(0.5)
  const w2 = texture(noiseTex, wp.mul(0.0052).add(vec2(t.mul(-0.014), t.mul(0.011)))).rg.sub(0.5)
  const w3 = texture(noiseTex, wp.mul(0.018).add(vec2(t.mul(0.020), t.mul(0.016)))).rg.sub(0.5)
  const rippleN = vec3(
    w1.x.mul(0.28).add(w2.x.mul(0.20)).add(w3.x.mul(0.11)),
    float(1.0),
    w1.y.mul(0.28).add(w2.y.mul(0.20)).add(w3.y.mul(0.11))
  ).normalize()
  const seaViewW = cameraPosition.sub(positionWorld).normalize()
  const fres = pow(float(1.0).sub(abs(dot(rippleN, seaViewW)).clamp(0.0, 1.0)), float(2.8)).clamp(0.08, 0.85)
  const deepSea = mix(color('#0a2436'), color('#1b495f'), w1.x.add(0.55).clamp(0.0, 1.0))
  const skyReflDay = mix(color('#4e7594'), color('#b6cde0'), fres)
  const skyReflDusk = mix(color('#122236'), color('#385270'), fres)
  const skyRefl = mix(skyReflDusk, skyReflDay, smoothstep(float(0.18), float(0.75), env.uDaylight))
  const waveCrest = smoothstep(float(0.10), float(0.26), w2.x.add(w3.y)).mul(0.26).mul(env.uDaylight.mul(0.6).add(0.4))
  // Rocky headland surf foam band along the near coast edge (positionLocal.z near -3100)
  const nearEdge = float(1.0).sub(smoothstep(float(-3080.0), float(-2680.0), positionLocal.z))
  const shoreFoam = smoothstep(float(0.38), float(0.74), nearEdge.add(w2.x.mul(0.75))).mul(0.65)
  const seaCol = mix(
    mix(deepSea, skyRefl, fres.mul(0.64)).add(vec3(waveCrest, waveCrest, waveCrest)),
    color('#dce6ec'),
    shoreFoam
  )
  seaMat.colorNode = seaCol
  seaMat.opacityNode = smoothstep(float(-3100.0), float(-2980.0), positionLocal.z).mul(0.96)
  // Northern Thurso Bay / Pentland Firth (+Z = north in Thurso local coords, seen directly in d5!)
  const northSeaMesh = new THREE.Mesh(seaGeo, seaMat)
  northSeaMesh.name = 'ThursoPentlandFirthSea'
  northSeaMesh.position.set(600, -13.5, 4200)
  bundle.group.add(northSeaMesh)
  // Also place rippled sea sheen on far -Z horizon behind Thurso headhouse (visible in d2!)
  const farHorizonSea = new THREE.Mesh(seaGeo, seaMat)
  farHorizonSea.name = 'CaithnessSeaLochHorizon'
  farHorizonSea.rotation.y = Math.PI
  farHorizonSea.position.set(0, -13.5, -4200)
  bundle.group.add(farHorizonSea)
  bundle.geometries.push(seaGeo)
  bundle.materials.push(seaMat)

  return bundle
}

// ---------------------------------------------------------------------------
// 6. LERWICK SHETLAND CUSTOMS UPGRADES (Signage, Booths, Officers, Ribbons, Floor, Moorland)
// ---------------------------------------------------------------------------

/** Filter out rigid flat horizontal red barrier strap triangles from cloned PassportControl mesh (non-destructive!). */
function stripRigidBarrierBarsFromClone(cp: THREE.Object3D): void {
  const passport = cp.getObjectByName('PassportControl')
  if (!passport) return
  passport.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const pos = obj.geometry.getAttribute('position') as THREE.BufferAttribute | undefined
    if (!pos) return
    const idx = obj.geometry.index
    const geom = obj.geometry.clone()
    obj.geometry = geom
    const keep: number[] = []
    const getTriVert = (t: number) => (idx ? idx.getX(t) : t)
    const total = idx ? idx.count : pos.count
    for (let i = 0; i < total; i += 3) {
      const a = getTriVert(i), b = getTriVert(i + 1), c = getTriVert(i + 2)
      const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3
      const cx = Math.abs((pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3)
      const cz = Math.abs((pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3)
      // Rigid horizontal red bars in polar_crossing.py sit at y_up=1.83, |x| in [6.4, 9.8], |z| <= 12.2
      const isRigidStrap = Math.abs(cy - 1.83) < 0.065 && cx > 6.55 && cx < 9.65 && cz < 12.3
      if (!isRigidStrap) keep.push(a, b, c)
    }
    if (keep.length < total) {
      geom.setIndex(keep)
    }
  })
}

function createOfficerAndChairGeometry(): { officer: THREE.BufferGeometry; chair: THREE.BufferGeometry; clutter: THREE.BufferGeometry } {
  const NAVY: [number, number, number] = [0.04, 0.08, 0.16]
  const SHIRT: [number, number, number] = [0.78, 0.82, 0.86]
  const SKIN: [number, number, number] = [0.68, 0.50, 0.40]
  const HAIR: [number, number, number] = [0.09, 0.07, 0.06]
  const BADGE: [number, number, number] = [0.82, 0.72, 0.28]

  const op: THREE.BufferGeometry[] = [
    // Seated UK Border Force officer positioned cleanly behind desk window so silhouette reads sharply through glass!
    makeBoxGeo(0.24, 0.58, 0.46, -0.34, 2.08, 0, NAVY),
    makeBoxGeo(0.18, 0.12, 0.22, -0.40, 2.34, 0, SHIRT),
    makeBoxGeo(0.04, 0.09, 0.07, -0.47, 2.22, 0.11, BADGE),
    makeCylGeo(0.06, 0.065, 0.10, 8, 0, -0.34, 2.41, 0, SKIN),
    makeCylGeo(0.11, 0.10, 0.23, 10, 0, -0.34, 2.56, 0, SKIN),
    // Peaked Border Force cap
    makeCylGeo(0.122, 0.112, 0.09, 10, 0, -0.34, 2.68, 0, NAVY),
    makeBoxGeo(0.11, 0.025, 0.15, -0.45, 2.65, 0, HAIR),
    // Forearms reaching onto desk/passport scanner
    makeBoxGeo(0.32, 0.09, 0.10, -0.56, 2.15, -0.20, NAVY),
    makeBoxGeo(0.32, 0.09, 0.10, -0.56, 2.15, 0.20, NAVY)
  ]
  const officer = mergeGeometries(op, false)!
  for (const p of op) p.dispose()

  const DARK: [number, number, number] = [0.06, 0.07, 0.08]
  const CHROME: [number, number, number] = [0.58, 0.62, 0.66]
  const cp: THREE.BufferGeometry[] = [
    // Office task chair (5-star base, gas lift, padded seat & contoured backrest)
    makeCylGeo(0.28, 0.30, 0.05, 8, 0, 0.16, 1.00, 0, DARK),
    makeCylGeo(0.035, 0.04, 0.48, 8, 0, 0.16, 1.24, 0, CHROME),
    makeBoxGeo(0.46, 0.08, 0.46, 0.14, 1.50, 0, DARK),
    makeBoxGeo(0.08, 0.56, 0.44, 0.34, 1.80, 0, DARK)
  ]
  const chair = mergeGeometries(cp, false)!
  for (const p of cp) p.dispose()

  // Desk clutter: backlit optical passport scanner, keyboard, desk lamp, clipboard & UK stamp pad
  const SCAN_GLOW: [number, number, number] = [0.16, 0.78, 0.68]
  const PAPER: [number, number, number] = [0.88, 0.87, 0.82]
  const cl: THREE.BufferGeometry[] = [
    // Passport scanner unit + glowing cyan scan glass
    makeBoxGeo(0.22, 0.10, 0.28, -0.78, 2.11, 0.36, DARK),
    makeBoxGeo(0.16, 0.02, 0.22, -0.78, 2.165, 0.36, SCAN_GLOW),
    // Keyboard & mouse
    makeBoxGeo(0.16, 0.025, 0.42, -0.42, 2.08, -0.02, DARK),
    makeBoxGeo(0.09, 0.025, 0.06, -0.42, 2.08, -0.32, DARK),
    // Clipboard & stamped arrival form
    makeBoxGeo(0.24, 0.018, 0.18, -0.58, 2.075, -0.48, PAPER),
    // Articulated desk task lamp
    makeCylGeo(0.07, 0.08, 0.04, 8, 0, -0.38, 2.08, 0.56, DARK),
    makeCylGeo(0.015, 0.015, 0.36, 6, 0, -0.38, 2.26, 0.56, CHROME),
    makeBoxGeo(0.16, 0.05, 0.10, -0.44, 2.43, 0.52, DARK)
  ]
  const clutter = mergeGeometries(cl, false)!
  for (const p of cl) p.dispose()

  return { officer, chair, clutter }
}

/** 5-segment catenary sagging red barrier ribbon between two stanchions along X. */
function createSaggingRibbonGeometry(spanM: number, sagM: number): THREE.BufferGeometry {
  const segs = 5
  const h = 0.068
  const thick = 0.012
  const parts: THREE.BufferGeometry[] = []
  const RED: [number, number, number] = [0.64, 0.09, 0.14]
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs
    const t1 = (i + 1) / segs
    const x0 = -spanM * 0.5 + spanM * t0
    const x1 = -spanM * 0.5 + spanM * t1
    const y0 = -4 * sagM * t0 * (1 - t0)
    const y1 = -4 * sagM * t1 * (1 - t1)
    const dx = x1 - x0
    const dy = y1 - y0
    const len = Math.hypot(dx, dy) + 0.004
    const g = makeBoxGeo(len, h, thick, 0, 0, 0, RED)
    g.rotateZ(Math.atan2(dy, dx))
    g.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, 0)
    parts.push(g)
  }
  const merged = mergeGeometries(parts, false)!
  for (const p of parts) p.dispose()
  return merged
}

export function upgradeLerwickCheckpoint(
  cp: THREE.Object3D,
  env: UkEnvUniforms
): UkUpgradeBundle {
  const bundle = makeBundle('LerwickRealisticUpgrades')
  const pbr = getLoadedPbrLibrary()
  const gPbr = getLoadedGroundPbr()
  const noiseTex = getSharedTslNoiseTexture()

  // 1) Non-destructively remove rigid flat horizontal red barrier bars from cloned PassportControl
  stripRigidBarrierBarsFromClone(cp)

  // 2) Upgrade checkpoint materials: clearer Fresnel booth glass + mip-safe weathered poured concrete floor!
  const concreteFloorMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 })
  concreteFloorMat.name = 'LerwickCustomsConcretePbr'
  const vColC = attribute('color', 'vec3')
  const cUv = positionLocal.xz.mul(0.28)
  const cMacro = texture(noiseTex, positionLocal.xz.mul(0.038)).rgba
  const cMicro = texture(noiseTex, positionLocal.xz.mul(0.55)).rgba
  const concAlb = pbr ? texture(pbr.archConcrete.albedo, cUv).rgb : vec3(0.54, 0.55, 0.56)
  const concRough = pbr ? texture(pbr.archConcrete.roughness, cUv).g : float(0.78)
  const floorBase = vColC.mul(concAlb.mul(1.42).clamp(0.68, 1.32)).mul(mix(float(0.86), float(1.12), cMacro.g.mul(0.6).add(cMicro.r.mul(0.4))))
  // Subtle damp foot-traffic sheen near entrances & exterior platform rain puddles
  const isExterior = smoothstep(float(28.0), float(36.0), abs(positionLocal.z))
  const dampSheen = smoothstep(float(0.58), float(0.82), cMacro.b.mul(0.65).add(cMicro.g.mul(0.35)))
    .mul(isExterior.mul(0.65).add(0.22))
  concreteFloorMat.colorNode = floorBase.mul(float(1.0).sub(dampSheen.mul(0.22)))
  concreteFloorMat.roughnessNode = mix(concRough.mul(0.72).add(0.20), float(0.10), dampSheen).clamp(0.10, 0.92)
  bundle.materials.push(concreteFloorMat)

  const boothGlassMat = new THREE.MeshStandardNodeMaterial({
    color: '#d4e8f2',
    transparent: true,
    opacity: 0.16,
    roughness: 0.04,
    metalness: 0.14,
    depthWrite: false
  })
  boothGlassMat.name = 'LerwickFresnelBoothGlass'
  const boothViewW = cameraPosition.sub(positionWorld).normalize()
  const glassFres = pow(float(1.0).sub(abs(dot(normalWorld, boothViewW)).clamp(0.0, 1.0)), float(3.4))
  boothGlassMat.opacityNode = float(0.10).add(glassFres.mul(0.36)).clamp(0.09, 0.50)
  bundle.materials.push(boothGlassMat)

  cp.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const parentName = obj.parent?.name || obj.name
    // Hide UV-less BorderNames (turned solid blank blue!) — replaced below with crisp UV-mapped UK banners!
    if (obj.name === 'BorderNames' || parentName === 'BorderNames') {
      obj.visible = false
      return
    }
    if ((obj.name === 'BorderPlatforms' || parentName === 'BorderPlatforms') && (obj.material as THREE.Material)?.name === 'Paving') {
      obj.material = concreteFloorMat
    } else if ((obj.name === 'PassportControl' || parentName === 'PassportControl') && (obj.material as THREE.Material)?.name === 'Curtain') {
      obj.material = boothGlassMat
    }
  })

  // 3) Crisp High-Res UK Border Force & Shetland Customs Signage Boards (batched 1 draw/material per texture!)
  // NOTE: In polar_crossing.py, glTF coords are (x, y_up, z_along = -y_bl)
  const nightSign = float(1.0).sub(smoothstep(float(0.18), float(0.64), env.uDaylight))
  const signBuckets = new Map<THREE.CanvasTexture, THREE.BufferGeometry[]>()
  const queueSignBoard = (
    tex: THREE.CanvasTexture | null,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    rotY: number
  ) => {
    if (!tex) return
    const geo = new THREE.PlaneGeometry(w, h)
    if (rotY) geo.rotateY(rotY)
    geo.translate(x, y, z)
    let list = signBuckets.get(tex)
    if (!list) { list = []; signBuckets.set(tex, list) }
    list.push(geo)
  }

  const hallBannerTex = makeUkBannerTexture(
    'UK BORDER  ·  CUSTOMS  ·  WELCOME TO SHETLAND',
    'HM REVENUE & CUSTOMS   |   PASSPORT CONTROL   |   TOLLUR & PASSKONTROL',
    true
  )
  const gantryBannerTex = makeUkBannerTexture(
    'UK BORDER FORCE  ·  CUSTOMS  ·  LERWICK SHETLAND',
    'UNITED KINGDOM  ↔  FAROE ISLANDS   ·   TOLLUR & PASSKONTROL',
    true
  )
  const ukWingTex = makeUkBannerTexture('UNITED KINGDOM  ·  SCOTLAND', 'COMMON TRAVEL AREA  ·  SHETLAND ISLANDS', true)
  const foWingTex = makeUkBannerTexture('FØROYAR  ·  FAROE ISLANDS', 'NORDIC PASSPORT UNION  ·  TVØROYRI LINK', false)
  const plat1Tex = makePlatformNumberTexture('1')
  const plat2Tex = makePlatformNumberTexture('2')
  for (const t of [hallBannerTex, gantryBannerTex, ukWingTex, foWingTex, plat1Tex, plat2Tex]) {
    if (t) bundle.textures.push(t)
  }

  const beamBackParts: THREE.BufferGeometry[] = []
  for (const side of [-1, 1] as const) {
    const faceTrackRotY = side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5
    beamBackParts.push(makeBoxGeo(0.42, 1.06, 28.0, side * 11.96, 4.84, 0, [0.06, 0.12, 0.22]))
    queueSignBoard(hallBannerTex, 13.6, 1.00, side * 11.73, 4.84, -7.0, faceTrackRotY)
    queueSignBoard(hallBannerTex, 13.6, 1.00, side * 11.73, 4.84, 7.0, faceTrackRotY)

    // Side wing plaques (replacing CANADA / KALAALLIT NUNAAT!)
    queueSignBoard(ukWingTex, 14.2, 1.15, side * 11.73, 4.55, 23, faceTrackRotY)
    queueSignBoard(foWingTex, 14.2, 1.15, side * 11.73, 4.55, -23, faceTrackRotY)

    // Hall end walls (z = ±32.35)
    for (const end of [-1, 1] as const) {
      queueSignBoard(hallBannerTex, 10.2, 1.24, side * 17.53, 4.96, end * 32.36, end > 0 ? 0 : Math.PI)
    }

    // Platform number boards (1 / 2)
    const pTex = side < 0 ? plat1Tex : plat2Tex
    for (const pz of [-50, -20, 20, 50]) {
      queueSignBoard(pTex, 1.14, 1.10, side * 5.64, 5.41, pz + 0.08, 0)
      queueSignBoard(pTex, 1.14, 1.10, side * 5.64, 5.41, pz - 0.08, Math.PI)
    }
  }
  const mergedBeamBack = mergeGeometries(beamBackParts, false)!
  for (const p of beamBackParts) p.dispose()
  const beamMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.45 })
  bundle.group.add(new THREE.Mesh(mergedBeamBack, beamMat))
  bundle.geometries.push(mergedBeamBack)
  bundle.materials.push(beamMat)

  // Exterior Overhead Customs Gantry Fascia Boards (covers old "CUSTOMS / DOUANE" cleanly in d1!)
  for (const end of [-1, 1] as const) {
    const gz = end * 61.0
    queueSignBoard(gantryBannerTex, 13.5, 1.44, 0, 7.01, gz + 0.34, 0)
    queueSignBoard(gantryBannerTex, 13.5, 1.44, 0, 7.01, gz - 0.34, Math.PI)
  }

  for (const [tex, geos] of signBuckets) {
    const merged = mergeGeometries(geos, false)!
    for (const g of geos) g.dispose()
    const mat = new THREE.MeshStandardNodeMaterial({ map: tex, roughness: 0.28, metalness: 0.08 })
    const s = texture(tex)
    mat.colorNode = s.rgb
    mat.emissiveNode = s.rgb.mul(mix(float(0.24), float(0.65), nightSign))
    bundle.group.add(new THREE.Mesh(merged, mat))
    bundle.geometries.push(merged)
    bundle.materials.push(mat)
  }

  // 4) Customs Hall Liveness: Border Officers, Task Chairs & Desk Clutter inside ALL 12 Booths (d6!)
  const { officer: offGeo, chair: chGeo, clutter: clGeo } = createOfficerAndChairGeometry()
  const propMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.14 })
  propMat.name = 'LerwickCustomsBoothProps'
  const boothSites: { x: number; z: number; side: number; yawJitter: number }[] = []
  const rngB = seeded(6016)
  for (const side of [-1, 1] as const) {
    for (let bay = 0; bay < 6; bay++) {
      const z = 10 - 4 * bay
      boothSites.push({ x: side * 13.45, z, side, yawJitter: (rngB() - 0.5) * 0.24 })
    }
  }
  const offInst = new THREE.InstancedMesh(offGeo, propMat, boothSites.length)
  const chInst = new THREE.InstancedMesh(chGeo, propMat, boothSites.length)
  const clInst = new THREE.InstancedMesh(clGeo, propMat, boothSites.length)
  offInst.name = 'LerwickBorderOfficers'
  chInst.name = 'LerwickBoothChairs'
  clInst.name = 'LerwickBoothDeskClutter'
  const d = new THREE.Object3D()
  boothSites.forEach((b, idx) => {
    const rotY = b.side > 0 ? 0 : Math.PI
    d.position.set(b.x, 0, b.z)
    d.rotation.set(0, rotY + b.yawJitter, 0)
    d.scale.set(1, 1, 1)
    d.updateMatrix()
    offInst.setMatrixAt(idx, d.matrix)
    d.rotation.set(0, rotY, 0)
    d.updateMatrix()
    chInst.setMatrixAt(idx, d.matrix)
    clInst.setMatrixAt(idx, d.matrix)
  })
  offInst.instanceMatrix.needsUpdate = true
  chInst.instanceMatrix.needsUpdate = true
  clInst.instanceMatrix.needsUpdate = true
  bundle.group.add(offInst, chInst, clInst)
  bundle.geometries.push(offGeo, chGeo, clGeo)
  bundle.materials.push(propMat)

  // 5) Sagging 5-Segment Red Barrier Ribbons + Beveled Round Steel Stanchion Bases + Bolted Column Baseplates (d6!)
  const ribGeo = createSaggingRibbonGeometry(1.56, 0.085)
  const ribMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.04 })
  ribMat.name = 'LerwickSaggingRibbons'
  const ribSites: { x: number; y: number; z: number }[] = []
  const baseSites: { x: number; y: number; z: number }[] = []
  for (const side of [-1, 1] as const) {
    for (const z of [-12, -8, -4, 0, 4, 8, 12]) {
      ribSites.push({ x: side * 7.3, y: 1.84, z })
      ribSites.push({ x: side * 8.9, y: 1.84, z })
      for (const sx of [6.5, 8.1, 9.7]) {
        baseSites.push({ x: side * sx, y: 0.96, z })
      }
    }
  }
  const ribInst = new THREE.InstancedMesh(ribGeo, ribMat, ribSites.length)
  ribInst.name = 'LerwickCatenaryRibbons'
  ribInst.castShadow = true
  ribSites.forEach((r, i) => {
    d.position.set(r.x, r.y, r.z)
    d.rotation.set(0, 0, 0)
    d.scale.set(1, 1, 1)
    d.updateMatrix()
    ribInst.setMatrixAt(i, d.matrix)
  })
  ribInst.instanceMatrix.needsUpdate = true
  bundle.group.add(ribInst)
  bundle.geometries.push(ribGeo)
  bundle.materials.push(ribMat)

  // Beveled round dark-steel stanchion bases (covering old flat hexagonal pucks cleanly)
  const stParts: THREE.BufferGeometry[] = [
    makeCylGeo(0.185, 0.215, 0.055, 16, 0, 0, 0.028, 0, [0.10, 0.11, 0.13]),
    makeCylGeo(0.12, 0.18, 0.042, 16, 0, 0, 0.072, 0, [0.22, 0.24, 0.27]),
    makeCylGeo(0.055, 0.075, 0.035, 12, 0, 0, 0.105, 0, [0.45, 0.48, 0.52])
  ]
  const stBaseGeo = mergeGeometries(stParts, false)!
  for (const p of stParts) p.dispose()
  const metalMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.78 })
  const stInst = new THREE.InstancedMesh(stBaseGeo, metalMat, baseSites.length)
  stInst.name = 'LerwickStanchionBases'
  baseSites.forEach((b, i) => {
    d.position.set(b.x, b.y, b.z)
    d.rotation.set(0, 0, 0)
    d.scale.set(1, 1, 1)
    d.updateMatrix()
    stInst.setMatrixAt(i, d.matrix)
  })
  stInst.instanceMatrix.needsUpdate = true
  bundle.group.add(stInst)
  bundle.geometries.push(stBaseGeo)
  bundle.materials.push(metalMat)

  // Bolted steel column baseplates around every canopy column (x = ±8.8, z = -60..60 step 10)
  const bpParts: THREE.BufferGeometry[] = [
    makeBoxGeo(0.86, 0.055, 0.86, 0, 0.985, 0, [0.14, 0.16, 0.19])
  ]
  for (const bx of [-0.34, 0.34]) {
    for (const bz of [-0.34, 0.34]) {
      bpParts.push(makeCylGeo(0.026, 0.026, 0.05, 6, 0, bx, 1.03, bz, [0.58, 0.60, 0.64]))
    }
  }
  const bpGeo = mergeGeometries(bpParts, false)!
  for (const p of bpParts) p.dispose()
  const bpSites: { x: number; z: number }[] = []
  for (const side of [-1, 1] as const) {
    for (let z = -60; z <= 60; z += 10) bpSites.push({ x: side * 8.8, z })
  }
  const bpInst = new THREE.InstancedMesh(bpGeo, metalMat, bpSites.length)
  bpInst.name = 'LerwickBoltedBaseplates'
  bpSites.forEach((b, i) => {
    d.position.set(b.x, 0, b.z)
    d.rotation.set(0, 0, 0)
    d.scale.set(1, 1, 1)
    d.updateMatrix()
    bpInst.setMatrixAt(i, d.matrix)
  })
  bpInst.instanceMatrix.needsUpdate = true
  bundle.group.add(bpInst)
  bundle.geometries.push(bpGeo)

  // 6) Customs Hall Floor Decals (rubber entrance mats, yellow queue arrows, safety lines, scuff lanes!)
  const floorDecalTex = makeCustomsFloorDecalTexture()
  if (floorDecalTex) {
    const fGeo = new THREE.PlaneGeometry(7.2, 24.0)
    fGeo.rotateX(-Math.PI / 2)
    const fMat = new THREE.MeshStandardNodeMaterial({
      map: floorDecalTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.78,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    })
    for (const side of [-1, 1] as const) {
      const m = new THREE.Mesh(fGeo, fMat)
      m.position.set(side * 8.2, 0.978, 0)
      // Orient arrows & rubber entrance mats pointing OUTWARD from train toward booths (side > 0 -> +X, side < 0 -> -X)
      if (side > 0) m.rotation.y = 0
      else m.rotation.y = Math.PI
      m.receiveShadow = true
      bundle.group.add(m)
    }
    bundle.textures.push(floorDecalTex)
    bundle.geometries.push(fGeo)
    bundle.materials.push(fMat)
  }

  // 7) Lerwick East Customs Forecourt Asphalt Apron + Kerbs + Shetland Moorland Flora & Dry-Stone Dykes (fixes d1!)
  // NOTE: lerwickNode is placed at mid = lerwickBaseS - 94 with flip180=true:
  //   - world +left (east/town side, 4 bollards at left=18, along=-16..+16) maps to local X = -16, Z = -78..-110!
  //   - virtual access lane (along=+20..+29, left=18..85) maps to local Z = -114..-123, X = -16..-83!
  const apronGeo = new THREE.PlaneGeometry(16.0, 54.0)
  apronGeo.rotateX(-Math.PI / 2)
  const apronMat = new THREE.MeshStandardNodeMaterial({
    roughness: 0.80,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  })
  const aUv = positionLocal.xz.mul(0.35)
  const aMacro = texture(noiseTex, positionLocal.xz.mul(0.045)).rgba
  const aAsph = gPbr ? texture(gPbr.asphalt.albedo, aUv).rgb : vec3(0.14, 0.15, 0.16)
  const aPuddle = smoothstep(float(0.58), float(0.90), aMacro.b).mul(env.uWetness.mul(0.7).add(float(1.0).sub(env.uDaylight).mul(0.55)).clamp(0.12, 0.85))
  apronMat.colorNode = mix(color('#23272d'), color('#363b42'), aMacro.g).mul(aAsph.mul(5.2).clamp(0.72, 1.35)).mul(float(1.0).sub(aPuddle.mul(0.18)))
  apronMat.roughnessNode = mix(float(0.82), float(0.09), aPuddle)
  const apronMesh = new THREE.Mesh(apronGeo, apronMat)
  apronMesh.name = 'LerwickForecourtAsphalt'
  apronMesh.position.set(-20.5, -0.42, -98.0)
  apronMesh.receiveShadow = true
  bundle.group.add(apronMesh)
  bundle.geometries.push(apronGeo)
  bundle.materials.push(apronMat)

  // Granite kerbs framing the Lerwick forecourt around the 4 bollards & access lane
  const lkParts: THREE.BufferGeometry[] = [
    makeBoxGeo(0.36, 0.24, 42.0, -28.6, -0.38, -92.0, [0.56, 0.54, 0.50]),
    makeBoxGeo(16.4, 0.24, 0.36, -20.5, -0.38, -71.0, [0.56, 0.54, 0.50]),
    makeBoxGeo(16.4, 0.24, 0.36, -20.5, -0.38, -125.0, [0.56, 0.54, 0.50])
  ]
  const lkGeo = mergeGeometries(lkParts, false)!
  for (const p of lkParts) p.dispose()
  const lkMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.88 })
  bundle.group.add(new THREE.Mesh(lkGeo, lkMat))
  bundle.geometries.push(lkGeo)
  bundle.materials.push(lkMat)

  // 2 parked UK Border Force / Shetland commuter hatchbacks in the Lerwick customs forecourt
  const lCarGeo = createUkHatchbackGeometry()
  const lCarMat = createUkCarMaterial(env)
  const lCarInst = new THREE.InstancedMesh(lCarGeo, lCarMat, 2)
  lCarInst.name = 'LerwickForecourtVehicles'
  lCarInst.castShadow = true
  lCarInst.receiveShadow = true
  const lTmpCol = new THREE.Color()
  const lerwickCars = [
    { x: -23.5, z: -86.0, yaw: Math.PI * 0.5, hex: 0x1e2e42 },
    { x: -23.5, z: -96.0, yaw: Math.PI * 0.5, hex: 0x8f9499 }
  ]
  lerwickCars.forEach((c, idx) => {
    d.position.set(c.x, -0.40, c.z)
    d.rotation.set(0, c.yaw, 0)
    d.scale.set(1, 1, 1)
    d.updateMatrix()
    lCarInst.setMatrixAt(idx, d.matrix)
    lTmpCol.setHex(c.hex)
    lCarInst.setColorAt(idx, lTmpCol)
  })
  lCarInst.instanceMatrix.needsUpdate = true
  if (lCarInst.instanceColor) lCarInst.instanceColor.needsUpdate = true
  bundle.group.add(lCarInst)
  bundle.geometries.push(lCarGeo)
  bundle.materials.push(lCarMat)

  // Shetland dry-stone boundary dykes & rich heather / gorse / bracken across the bare moorland visible in d1!
  const lerwickDykes: { x: number; y: number; z: number; rotY: number }[] = []
  // Line the east side of the customs yard & both sides of the Norgaet access lane (Z = -114..-123)
  for (let z = -196; z <= -40; z += 3.6) {
    if (z > -126 && z < -111) continue // access lane opening
    lerwickDykes.push({ x: -29.2, y: -0.52, z, rotY: 0 })
  }
  for (let x = -82; x <= -31; x += 3.6) {
    lerwickDykes.push({ x, y: -0.52, z: -112.5, rotY: Math.PI * 0.5 })
    lerwickDykes.push({ x, y: -0.52, z: -125.5, rotY: Math.PI * 0.5 })
  }
  for (let z = -188; z <= -48; z += 3.6) {
    lerwickDykes.push({ x: 18.5, y: -0.52, z, rotY: 0 })
  }

  addMoorlandFloraAndDykes(
    bundle,
    lerwickDykes,
    [
      // Wide Shetland moorland left of customs yard (directly fills bare grass in d1!)
      { x0: -98.0, x1: -30.5, z0: -111.0, z1: -44.0, y: -0.55, count: 160 },
      { x0: -98.0, x1: -30.5, z0: -195.0, z1: -127.0, y: -0.55, count: 150 },
      { x0: -28.0, x1: -14.0, z0: -190.0, z1: -127.0, y: -0.55, count: 60 },
      // Right side moorland verge beyond track fence (visible right half of d1!)
      { x0: 19.5, x1: 78.0, z0: -195.0, z1: -50.0, y: -0.55, count: 150 }
    ],
    6016
  )

  return bundle
}

// ---------------------------------------------------------------------------
// 7. POST-PROCESS UK TOWN ROOFS (Dark Blue-Grey Slate + Gable Chimney Nubs)
//    & SUPPRESS BLOCKY FOREGROUND KIT CARS AT THURSO (0 edits to StationKitGeometry!)
// ---------------------------------------------------------------------------

const processedKits = new WeakSet<THREE.Object3D>()

export function enhanceUkStationKitInScene(
  rootScene: THREE.Object3D,
  stationId: 'lerwick' | 'thurso',
  thursoNodeWorldPos?: THREE.Vector3
): void {
  const targetName = `StationKit_${stationId}`
  let kitGroup: THREE.Object3D | null = null
  rootScene.traverse((o) => {
    if (!kitGroup && o.name === targetName) kitGroup = o
  })
  if (!kitGroup) return

  // Always suppress the blocky foreground kit cars near Thurso Station Square (re-checked after cull updates)
  if (stationId === 'thurso' && thursoNodeWorldPos) {
    const m = new THREE.Matrix4()
    const p = new THREE.Vector3()
    const q = new THREE.Quaternion()
    const sc = new THREE.Vector3()
    const zero = new THREE.Matrix4().makeScale(0, 0, 0)
    ;(kitGroup as THREE.Object3D).traverse((obj) => {
      if (!(obj instanceof THREE.InstancedMesh)) return
      const matName = (obj.material as THREE.Material)?.name || ''
      if (!matName.includes('Vehicles')) return
      obj.updateMatrixWorld(true)
      let hidden = 0
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, m)
        m.decompose(p, q, sc)
        if (sc.x === 0 && sc.y === 0 && sc.z === 0) continue
        p.applyMatrix4(obj.matrixWorld)
        if (p.distanceTo(thursoNodeWorldPos) < 115) {
          obj.setMatrixAt(i, zero)
          hidden++
        }
      }
      if (hidden > 0) obj.instanceMatrix.needsUpdate = true
    })
  }

  if (processedKits.has(kitGroup)) return

  const slatePalette: readonly [number, number, number][] = [
    [0.055, 0.068, 0.088], // deep wet Highland blue-slate (linear)
    [0.075, 0.086, 0.104], // dark grey-blue slate
    [0.042, 0.052, 0.068], // charcoal wet slate
    [0.095, 0.102, 0.115]  // weathered slate
  ]

  let touchedMeshes = 0
  const chimneySpots: { x: number; y: number; z: number }[] = []
  const rng = seeded(stationId === 'thurso' ? 901 : 902)

  ;(kitGroup as THREE.Object3D).traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) return

    if (!(obj instanceof THREE.Mesh)) return
    const tint = obj.geometry?.getAttribute('tint') as THREE.BufferAttribute | undefined
    const pos = obj.geometry?.getAttribute('position') as THREE.BufferAttribute | undefined
    const nrm = obj.geometry?.getAttribute('normal') as THREE.BufferAttribute | undefined
    if (!tint || !pos) return
    const ring = obj.userData?.ring
    if (ring !== 'A' && ring !== 'B') return

    let changed = false
    const vCount = tint.count
    for (let i = 0; i < vCount; i++) {
      const code = Math.round(tint.getW(i) * 255)
      const surf = code & 3
      // SURF_ROOF === 1: darken chalky light-grey linear roofs to authentic wet Scottish blue-grey slate!
      if (surf === 1) {
        const pick = slatePalette[Math.floor(Math.abs(Math.sin(Math.floor(pos.getX(i) * 0.25) * 12.7 + Math.floor(pos.getZ(i) * 0.25) * 31.1)) * slatePalette.length) % slatePalette.length]
        tint.setXYZ(i, pick[0], pick[1], pick[2])
        changed = true
        // Collect ridge vertices (pitched roof peaks) for subtle Scottish stone gable chimney nubs
        if (ring === 'A' && nrm && nrm.getY(i) > 0.35 && nrm.getY(i) < 0.96 && chimneySpots.length < 90 && (i % 37 === 0)) {
          const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i)
          if (Math.hypot(px, pz) < 380 && Math.hypot(px, pz) > 36 && rng() < 0.32) {
            chimneySpots.push({ x: px, y: py, z: pz })
          }
        }
      }
    }
    if (changed) {
      tint.needsUpdate = true
      touchedMeshes++
    }
  })

  // Mount subtle instanced Scottish gable chimney nubs on Ring A town roofs (1 draw call!)
  if (chimneySpots.length > 0) {
    const chParts: THREE.BufferGeometry[] = [
      makeBoxGeo(0.68, 1.35, 0.92, 0, 0.45, 0, [0.34, 0.32, 0.29]),
      makeBoxGeo(0.78, 0.14, 1.02, 0, 1.15, 0, [0.46, 0.43, 0.38]),
      makeCylGeo(0.11, 0.12, 0.44, 6, 0, 0, 1.42, -0.22, [0.48, 0.20, 0.12]),
      makeCylGeo(0.11, 0.12, 0.44, 6, 0, 0, 1.42, 0.22, [0.48, 0.20, 0.12])
    ]
    const chGeo = mergeGeometries(chParts, false)!
    for (const p of chParts) p.dispose()
    const chMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.90, metalness: 0.02 })
    chMat.name = `UkTownChimneys_${stationId}`
    const chInst = new THREE.InstancedMesh(chGeo, chMat, chimneySpots.length)
    chInst.name = `UkTownGableChimneys_${stationId}`
    const dummy = new THREE.Object3D()
    chimneySpots.forEach((c, idx) => {
      dummy.position.set(c.x, c.y, c.z)
      dummy.rotation.set(0, (idx % 4) * (Math.PI * 0.5), 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      chInst.setMatrixAt(idx, dummy.matrix)
    })
    chInst.instanceMatrix.needsUpdate = true
    ;(kitGroup as THREE.Group).add(chInst)
  }

  if (touchedMeshes > 0) {
    processedKits.add(kitGroup)
  }
}

export function createUkEnvUniforms(): UkEnvUniforms {
  return {
    uDaylight: uniform(0.85),
    uWetness: uniform(0.10),
    uClock: uniform(0.0)
  }
}
