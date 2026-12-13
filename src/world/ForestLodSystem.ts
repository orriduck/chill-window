import * as THREE from 'three/webgpu'
import {
  cameraPosition,
  cameraViewMatrix,
  color,
  cos,
  float,
  fract,
  mix,
  modelWorldMatrix,
  normalViewGeometry,
  normalWorld,
  positionGeometry,
  positionLocal,
  positionWorld,
  pow,
  screenCoordinate,
  sin,
  smoothstep,
  step,
  texture,
  transformNormalByViewMatrix,
  uniform,
  uv,
  vec2,
  vec3,
  vec4
} from 'three/tsl'
import { tslNoise2D } from '../core/tslNoise'
import type { AssetRegistry, ModelKey } from '../core/Assets'
import { disposeObject3D } from '../core/disposeUtils'
import type { TreeSpeciesId } from './FoliageLibrary'
import { STATION_SPACING_M, sampleBiomeAt } from './BiomeRegistry'
import { sampleLandformWeights, sampleSettlementDensity } from './TerrainPatchField'
import {
  WorldSpline,
  getSegmentLevelCrossingS
} from './WorldSpline'
import {
  RING1_GRID_STEP_M,
  RING1_HALF_EXTENT_M,
  RING2_GRID_STEP_M,
  UnifiedWorldSurface,
  WATER_LEVEL_Y
} from './UnifiedWorldSurface'

export const FOREST_LOD_THRESHOLDS = {
  nearShadowMaxM: 55,
  nearFadeOutStartM: 100,
  nearFadeOutEndM: 130,
  midFadeInStartM: 96,
  midFadeInEndM: 124,
  midFadeOutStartM: 455,
  midFadeOutEndM: 520,
  farFadeInStartM: 440,
  farFadeInEndM: 510,
  farMaxM: 1450
} as const

export const FOREST_SPAWN_MAX_RADIUS_M = 1380

export interface ForestLodStats {
  near: number
  mid: number
  far: number
  shadowCasting: number
}

export interface GroundContactAudit {
  floatingTreeCount: number
  outOfTerrainBoundsTrees: number
  maxTreeGapM: number
  checkedTrees: number
  byTier: { near: number; mid: number; far: number }
}

/**
 * Interleaved Gradient Noise (IGN) in screen space for temporal-stable dithered LOD handoffs.
 */
export function tslScreenIgn() {
  const sc = screenCoordinate.xy
  return fract(sin(sc.x.mul(0.06711056).add(sc.y.mul(0.00583715)).mul(52.9829189)).mul(43758.5453))
}

interface SpeciesVisualSpec {
  id: TreeSpeciesId
  modelKey: ModelKey
  isConifer: boolean
  barkHex: string
  leafBaseHex: string
  leafTipHex: string
  leafAltHex: string
  translucencyHex: string
  translucencyWeight: number
  snowRetention: number
  heightM: number
  radiusM: number
}

const SPECIES_LIST: readonly SpeciesVisualSpec[] = [
  {
    id: 'nordic-spruce',
    modelKey: 'tree-nordic-spruce',
    isConifer: true,
    barkHex: '#3c281c',
    leafBaseHex: '#13281e',
    leafTipHex: '#2b523b',
    leafAltHex: '#1b3e2e',
    translucencyHex: '#569c64',
    translucencyWeight: 0.34,
    snowRetention: 0.72,
    heightM: 13.8,
    radiusM: 3.15
  },
  {
    id: 'scots-pine',
    modelKey: 'tree-scots-pine',
    isConifer: true,
    barkHex: '#583924',
    leafBaseHex: '#152e20',
    leafTipHex: '#305b38',
    leafAltHex: '#214832',
    translucencyHex: '#76b05a',
    translucencyWeight: 0.38,
    snowRetention: 0.30,
    heightM: 12.6,
    radiusM: 3.25
  },
  {
    id: 'autumn-maple',
    modelKey: 'tree-autumn-maple',
    isConifer: false,
    barkHex: '#3b3028',
    leafBaseHex: '#4f0906',
    leafTipHex: '#a81e0c',
    leafAltHex: '#c8580e',
    translucencyHex: '#ff6e14',
    translucencyWeight: 0.90,
    snowRetention: 0.02,
    heightM: 12.2,
    radiusM: 3.65
  },
  {
    id: 'silver-birch',
    modelKey: 'tree-silver-birch',
    isConifer: false,
    barkHex: '#ded9ce',
    leafBaseHex: '#59420a',
    leafTipHex: '#d49012',
    leafAltHex: '#b8640e',
    translucencyHex: '#ffc838',
    translucencyWeight: 0.86,
    snowRetention: 0.14,
    heightM: 11.6,
    radiusM: 2.95
  },
  {
    id: 'tundra-pine',
    modelKey: 'tree-tundra-pine',
    isConifer: true,
    barkHex: '#3b322a',
    leafBaseHex: '#122722',
    leafTipHex: '#294f42',
    leafAltHex: '#193b34',
    translucencyHex: '#4c8c78',
    translucencyWeight: 0.30,
    snowRetention: 0.70,
    heightM: 10.2,
    radiusM: 2.65
  },
  {
    id: 'riparian-willow',
    modelKey: 'tree-riparian-willow',
    isConifer: false,
    barkHex: '#42362a',
    leafBaseHex: '#233f22',
    leafTipHex: '#4e7538',
    leafAltHex: '#385c2d',
    translucencyHex: '#88bf5c',
    translucencyWeight: 0.72,
    snowRetention: 0.08,
    heightM: 11.2,
    radiusM: 4.15
  }
]

function hash2D(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123
  return n - Math.floor(n)
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function norm3(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z)
  return l > 1e-6 ? [x / l, y / l, z / l] : [0, 1, 0]
}

interface CardAcc {
  positions: number[]
  normals: number[]
  uvs: number[]
  indices: number[]
}

function pushCard(
  acc: CardAcc,
  origin: [number, number, number],
  dir: [number, number, number],
  upHint: [number, number, number],
  width: number,
  length: number,
  droop: number,
  crownCenter: [number, number, number]
): void {
  const [fx, fy, fz] = norm3(dir[0], dir[1], dir[2])
  let rx = fy * upHint[2] - fz * upHint[1]
  let ry = fz * upHint[0] - fx * upHint[2]
  let rz = fx * upHint[1] - fy * upHint[0]
  if (Math.hypot(rx, ry, rz) < 1e-4) {
    rx = -fz
    ry = 0
    rz = fx
  }
  ;[rx, ry, rz] = norm3(rx, ry, rz)
  const ux = ry * fz - rz * fy
  const uy = rz * fx - rx * fz
  const uz = rx * fy - ry * fx

  const hw = width * 0.5
  const baseIdx = acc.positions.length / 3
  const corners: [number, number, number, number, number][] = [
    [origin[0] - rx * hw, origin[1] - ry * hw, origin[2] - rz * hw, 0, 1],
    [origin[0] + rx * hw, origin[1] + ry * hw, origin[2] + rz * hw, 1, 1],
    [
      origin[0] + fx * length - rx * hw - ux * droop,
      origin[1] + fy * length - ry * hw - uy * droop,
      origin[2] + fz * length - rz * hw - uz * droop,
      0,
      0
    ],
    [
      origin[0] + fx * length + rx * hw - ux * droop,
      origin[1] + fy * length + ry * hw - uy * droop,
      origin[2] + fz * length + rz * hw - uz * droop,
      1,
      0
    ]
  ]

  for (const [px, py, pz, u, v] of corners) {
    acc.positions.push(px, py, pz)
    const [dx, dy, dz] = norm3(
      px - crownCenter[0],
      (py - crownCenter[1]) * 0.85 + 2.4,
      pz - crownCenter[2]
    )
    const [nx, ny, nz] = norm3(ux * 0.25 + dx * 0.75, uy * 0.25 + dy * 0.75, uz * 0.25 + dz * 0.75)
    acc.normals.push(nx, ny, nz)
    acc.uvs.push(u, v)
  }
  acc.indices.push(baseIdx, baseIdx + 1, baseIdx + 3, baseIdx, baseIdx + 3, baseIdx + 2)
}

function finalizeCardGeom(acc: CardAcc): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uvs, 2))
  g.setIndex(acc.indices)
  return g
}

function buildMidFoliageGeom(spec: SpeciesVisualSpec): THREE.BufferGeometry {
  const acc: CardAcc = { positions: [], normals: [], uvs: [], indices: [] }
  const rand = seededRand(spec.isConifer ? 4101 : 5201)
  const h = spec.heightM
  const r = spec.radiusM
  const crownCenter: [number, number, number] = [0, h * (spec.isConifer ? 0.52 : 0.66), 0]

  if (spec.isConifer) {
    for (let p = 0; p < 3; p++) {
      const a = (p / 3) * Math.PI + 0.25
      pushCard(acc, [0, 1.3, 0], [0, 1, 0], [-Math.sin(a), 0.2, Math.cos(a)], r * 1.48, h * 0.56, 0, crownCenter)
      pushCard(acc, [0, h * 0.45, 0], [0, 1, 0], [-Math.sin(a), 0.2, Math.cos(a)], r * 0.96, h * 0.52, 0, crownCenter)
    }
    const tiers = 5
    for (let ti = 0; ti < tiers; ti++) {
      const tt = ti / (tiers - 1)
      const y = h * 0.16 + tt * (h * 0.68)
      const envR = r * Math.pow(1 - tt * 0.78, 0.9)
      const count = 4
      for (let bi = 0; bi < count; bi++) {
        const a = ti * 2.4 + (bi / count) * Math.PI * 2 + (rand() - 0.5) * 0.25
        pushCard(
          acc,
          [Math.cos(a) * 0.12, y, Math.sin(a) * 0.12],
          [Math.cos(a), -0.42, Math.sin(a)],
          [0, 1, 0],
          Math.max(1.5, envR * 1.25),
          Math.max(1.7, envR * 1.2),
          envR * 0.18,
          crownCenter
        )
      }
    }
  } else {
    for (let i = 0; i < 8; i++) {
      const phi = (i / 8) * Math.PI * 2 + rand() * 0.4
      const elev = 0.05 + (i % 3) * 0.34
      const dir: [number, number, number] = [
        Math.cos(phi) * Math.cos(elev),
        Math.sin(elev) + 0.32,
        Math.sin(phi) * Math.cos(elev)
      ]
      pushCard(
        acc,
        [Math.cos(phi) * 0.45, h * 0.46 + (i % 3) * 1.05, Math.sin(phi) * 0.45],
        dir,
        [0, 1, 0],
        r * 1.35,
        r * 1.25,
        0.22,
        crownCenter
      )
    }
  }
  return finalizeCardGeom(acc)
}

function buildFarImpostorGeom(spec: SpeciesVisualSpec): THREE.BufferGeometry {
  const acc: CardAcc = { positions: [], normals: [], uvs: [], indices: [] }
  const h = spec.heightM
  const w = spec.radiusM * (spec.isConifer ? 1.85 : 2.15)
  const crownCenter: [number, number, number] = [0, h * 0.55, 0]
  // 3 radial crossed foliage cards = 6 triangles per distant tree!
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI
    pushCard(
      acc,
      [0, spec.isConifer ? 0.9 : h * 0.22, 0],
      [0, 1, 0],
      [-Math.sin(a), 0.12, Math.cos(a)],
      w,
      spec.isConifer ? h * 0.92 : h * 0.78,
      0.0,
      crownCenter
    )
  }
  return finalizeCardGeom(acc)
}

function buildMidTrunkGeom(spec: SpeciesVisualSpec): THREE.BufferGeometry {
  const h = spec.heightM * (spec.isConifer ? 0.72 : 0.56)
  const g = new THREE.CylinderGeometry(0.08, 0.28, h, 4, 1, true)
  g.translate(0, h * 0.5 - 0.3, 0)
  return g
}

interface ExtractedTree {
  trunkGeom: THREE.BufferGeometry
  canopyGeom: THREE.BufferGeometry
  barkMap: THREE.Texture | null
  barkNormalMap: THREE.Texture | null
  leafMap: THREE.Texture | null
  leafNormalMap: THREE.Texture | null
  leafRoughMap: THREE.Texture | null
}

function extractTreeFromAssets(assets: AssetRegistry | null | undefined, spec: SpeciesVisualSpec): ExtractedTree {
  if (assets && assets.hasModel(spec.modelKey)) {
    const tpl = assets.getTemplate(spec.modelKey)
    let trunkMesh: THREE.Mesh | null = null
    let canopyMesh: THREE.Mesh | null = null
    tpl.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      const n = (obj.name || '').toLowerCase()
      if (n.includes('trunk') || n.includes('bark')) trunkMesh = obj
      else if (n.includes('canopy') || n.includes('leaf') || n.includes('foliage')) canopyMesh = obj
    })
    if (trunkMesh && canopyMesh) {
      const tm = trunkMesh as THREE.Mesh
      const cm = canopyMesh as THREE.Mesh
      tpl.updateMatrixWorld(true)
      const trunkGeom = tm.geometry.clone()
      trunkGeom.applyMatrix4(tm.matrixWorld)
      const canopyGeom = cm.geometry.clone()
      canopyGeom.applyMatrix4(cm.matrixWorld)
      const tMat = (Array.isArray(tm.material) ? tm.material[0] : tm.material) as THREE.MeshStandardNodeMaterial
      const cMat = (Array.isArray(cm.material) ? cm.material[0] : cm.material) as THREE.MeshStandardNodeMaterial
      return {
        trunkGeom,
        canopyGeom,
        barkMap: tMat?.map ?? null,
        barkNormalMap: tMat?.normalMap ?? null,
        leafMap: cMat?.map ?? null,
        leafNormalMap: cMat?.normalMap ?? null,
        leafRoughMap: cMat?.roughnessMap ?? null
      }
    }
  }
  // Minimal unit-test fallback geometry when GLBs aren't loaded via HTTP
  const trunkGeom = new THREE.CylinderGeometry(0.10, 0.28, spec.heightM * 0.7, 5)
  trunkGeom.translate(0, spec.heightM * 0.35, 0)
  const canopyGeom = spec.isConifer
    ? new THREE.ConeGeometry(spec.radiusM, spec.heightM * 0.78, 7)
    : new THREE.IcosahedronGeometry(spec.radiusM * 0.9, 1)
  canopyGeom.translate(0, spec.heightM * 0.58, 0)
  return {
    trunkGeom,
    canopyGeom,
    barkMap: null,
    barkNormalMap: null,
    leafMap: null,
    leafNormalMap: null,
    leafRoughMap: null
  }
}

interface SpeciesPool {
  spec: SpeciesVisualSpec
  nearShadowCanopy: THREE.InstancedMesh
  nearTrunk: THREE.InstancedMesh
  nearUnshadowCanopy: THREE.InstancedMesh
  midTrunk: THREE.InstancedMesh
  midCanopy: THREE.InstancedMesh
  farImpostor: THREE.InstancedMesh
  ownedGeoms: THREE.BufferGeometry[]
  ownedMats: THREE.Material[]
}

const MAX_NEAR_SHADOW = 160
const MAX_NEAR_UNSHADOW = 1150
const MAX_MID = 3000
const MAX_FAR = 3800
const TREE_SLICE_STEP_M = 60

/**
 * Overland-Grade 3-Tier GPU-Instanced Forest LOD System (`ForestLodSystem`):
 * - Near Shadowed (`<= 55m`): 3D baked GLB trees casting shadows into CSM Cascade 0/1
 * - Near (`55–130m`): 3D baked GLB trees (zero shadow casting) with screen-space IGN dither fade-out
 * - Mid (`100–520m`): Multi-plane textured foliage clusters + 4-sided trunks (zero shadow casting)
 * - Far (`440–1580m`): 3-card radial textured impostors with aerial perspective horizon blend
 *
 * Uses global per-species pooled `InstancedMesh` buffers so 3,500+ dense forest trees render in
 * ~25-30 draw calls TOTAL across the entire 1.6 km corridor!
 */
export class ForestLodSystem {
  public readonly group = new THREE.Group()

  private readonly spline: WorldSpline
  private readonly surface: UnifiedWorldSurface
  private readonly pools = new Map<TreeSpeciesId, SpeciesPool>()

  private readonly uWindTime = uniform(0.0)
  private readonly uSnowCover = uniform(0.85)
  private readonly uFocusPos = uniform(new THREE.Vector3())
  private readonly uSkyHorizon = uniform(new THREE.Color('#c2dcf0'))
  private readonly uSunDir = uniform(new THREE.Vector3(0.55, 0.35, 0.62).normalize())
  private readonly uSunColor = uniform(new THREE.Color('#ffe5b4'))
  private readonly uDaylight = uniform(0.85)

  private lastCenterSlice = Number.NaN
  private stats: ForestLodStats = { near: 0, mid: 0, far: 0, shadowCasting: 0 }

  // Compact zero-GC active tree world-coordinate buffer for `auditGroundContact()`
  private readonly maxTrackedTrees = 28000
  private readonly activeTreeWorldXYZ: Float64Array
  private readonly activeTreeTierMask: Uint8Array
  private activeTreeCount = 0

  constructor(spline: WorldSpline, assets?: AssetRegistry | null, surface?: UnifiedWorldSurface) {
    this.spline = spline
    this.surface = surface ?? new UnifiedWorldSurface(spline)
    this.group.name = 'ForestLodSystem'
    this.activeTreeWorldXYZ = new Float64Array(this.maxTrackedTrees * 3)
    this.activeTreeTierMask = new Uint8Array(this.maxTrackedTrees)

    for (const spec of SPECIES_LIST) {
      const pool = this.createSpeciesPool(spec, assets)
      this.pools.set(spec.id, pool)
    }
  }

  private createSpeciesPool(spec: SpeciesVisualSpec, assets?: AssetRegistry | null): SpeciesPool {
    const ext = extractTreeFromAssets(assets, spec)
    const ownedGeoms: THREE.BufferGeometry[] = []
    const ownedMats: THREE.Material[] = []

    const midTrunkGeom = buildMidTrunkGeom(spec)
    const midCanopyGeom = buildMidFoliageGeom(spec)
    const farGeom = buildFarImpostorGeom(spec)
    ownedGeoms.push(midTrunkGeom, midCanopyGeom, farGeom)

    // 1. Near Bark Material (root moss AO + IGN dither fade-out)
    const nearBarkMat = new THREE.MeshStandardNodeMaterial({
      roughness: 0.90,
      metalness: 0.02,
      alphaTest: 0.48
    })
    if (ext.barkNormalMap) {
      ext.barkNormalMap.colorSpace = THREE.NoColorSpace
      nearBarkMat.normalMap = ext.barkNormalMap
      nearBarkMat.normalScale = new THREE.Vector2(0.85, 0.85)
    }
    const rootAO = mix(float(0.36), float(1.0), smoothstep(float(0.0), float(3.2), positionGeometry.y))
    const mossTint = mix(
      color('#243321'),
      color('#ffffff'),
      smoothstep(float(0.0), float(2.1), positionGeometry.y).mul(0.56).add(0.44)
    )
    const barkDist = positionWorld.xz.sub(this.uFocusPos.xz).length()
    const barkNearW = float(1.0).sub(
      smoothstep(
        float(FOREST_LOD_THRESHOLDS.nearFadeOutStartM),
        float(FOREST_LOD_THRESHOLDS.nearFadeOutEndM),
        barkDist
      )
    )
    nearBarkMat.opacityNode = step(tslScreenIgn(), barkNearW)
    if (ext.barkMap) {
      ext.barkMap.colorSpace = THREE.SRGBColorSpace
      nearBarkMat.colorNode = texture(ext.barkMap, uv()).rgb.mul(mossTint).mul(rootAO)
    } else {
      nearBarkMat.colorNode = color(spec.barkHex).rgb.mul(mossTint).mul(rootAO)
    }

    // 2. Cinema-Grade Foliage Canopy Material (Near, Mid & Far LOD):
    //    - 3D Crown-Sphere Normal Blending (eliminating flat billboard cards!)
    //    - Warm sunlit tops/sides vs cool alpine-blue shadowed undersides
    //    - View-dependent Golden Backlit Subsurface Translucency
    //    - Per-instance micro hue/value variation + root-to-ground AO + crisp upper-bough snow cushions
    const makeCanopyMaterial = (tier: 'near' | 'mid' | 'far') => {
      const mat = new THREE.MeshStandardNodeMaterial({
        side: THREE.DoubleSide,
        roughness: 0.88,
        metalness: 0.0,
        envMapIntensity: 0.36,
        alphaTest: tier === 'far' ? 0.22 : 0.28
      })
      if (tier !== 'far' && ext.leafNormalMap) {
        ext.leafNormalMap.colorSpace = THREE.NoColorSpace
        mat.normalMap = ext.leafNormalMap
        mat.normalScale = new THREE.Vector2(tier === 'near' ? 0.72 : 0.48, tier === 'near' ? 0.72 : 0.48)
      }
      if (tier === 'near' && ext.leafRoughMap) {
        ext.leafRoughMap.colorSpace = THREE.NoColorSpace
        mat.roughnessMap = ext.leafRoughMap
      }

      // Per-instance crown center in world space -> cohesive 3D outward crown-dome normal + per-tree color seed!
      const crownCenterLocalY = float(spec.heightM * (spec.isConifer ? 0.52 : 0.66))
      const crownOriginWorld = modelWorldMatrix
        .mul(vec4(float(0.0), crownCenterLocalY, float(0.0), float(1.0)))
        .xyz
      const domeVecWorld = positionWorld
        .sub(crownOriginWorld)
        .add(vec3(float(0.0), float(spec.heightM * 0.16), float(0.0)))
        .normalize()
      const domeView = transformNormalByViewMatrix(domeVecWorld, cameraViewMatrix).normalize()
      const domeBlend = tier === 'near' ? float(0.56) : tier === 'mid' ? float(0.78) : float(0.92)
      mat.normalNode = mix(normalViewGeometry, domeView, domeBlend).normalize()

      // Root-to-ground AO darkening so every tree sits deeply anchored into the slope
      const canopyAO = mix(
        float(0.46),
        float(1.14),
        smoothstep(float(0.9), float(spec.heightM * 0.86), positionGeometry.y)
      )
      // Per-instance micro hue & value variation (distinct individual trees inside groves)
      const instHue = tslNoise2D(crownOriginWorld.xz.mul(0.19))
      const instVal = tslNoise2D(crownOriginWorld.xz.mul(0.37).add(vec2(19.3, 7.1)))
      const groveHue = tslNoise2D(positionWorld.xz.mul(0.028))
      const tipGrad = float(1.0).sub(uv().y)
      const tipCol = mix(color(spec.leafTipHex), color(spec.leafAltHex), instHue.mul(0.72).add(groveHue.mul(0.28)))
      const gradCol = mix(color(spec.leafBaseHex), tipCol, tipGrad.mul(0.58).add(instHue.mul(0.24)).add(0.18))
        .mul(mix(float(0.84), float(1.16), instVal))

      const dist = positionWorld.xz.sub(this.uFocusPos.xz).length()
      const ign = tslScreenIgn()
      let ditherMask
      if (tier === 'near') {
        const fadeOut = float(1.0).sub(
          smoothstep(float(FOREST_LOD_THRESHOLDS.nearFadeOutStartM), float(FOREST_LOD_THRESHOLDS.nearFadeOutEndM), dist)
        )
        ditherMask = step(ign, fadeOut)
      } else if (tier === 'mid') {
        const fadeIn = smoothstep(float(FOREST_LOD_THRESHOLDS.midFadeInStartM), float(FOREST_LOD_THRESHOLDS.midFadeInEndM), dist)
        const fadeOut = float(1.0).sub(
          smoothstep(float(FOREST_LOD_THRESHOLDS.midFadeOutStartM), float(FOREST_LOD_THRESHOLDS.midFadeOutEndM), dist)
        )
        ditherMask = step(float(1.0).sub(ign), fadeIn).mul(step(ign, fadeOut))
      } else {
        const fadeIn = smoothstep(float(FOREST_LOD_THRESHOLDS.farFadeInStartM), float(FOREST_LOD_THRESHOLDS.farFadeInEndM), dist)
        const fadeOut = float(1.0).sub(smoothstep(float(1280.0), float(FOREST_LOD_THRESHOLDS.farMaxM), dist))
        ditherMask = step(float(1.0).sub(ign), fadeIn).mul(step(ign, fadeOut))
      }

      const mipBoost =
        tier === 'near'
          ? float(1.06)
          : tier === 'mid'
            ? mix(float(1.12), float(1.56), smoothstep(float(120.0), float(480.0), dist))
            : float(1.72)

      let baseCol
      if (ext.leafMap) {
        ext.leafMap.colorSpace = THREE.SRGBColorSpace
        const sample = texture(ext.leafMap, uv())
        mat.opacityNode = sample.a.mul(mipBoost).clamp(0.0, 1.0).mul(ditherMask)
        baseCol = gradCol.mul(sample.rgb).mul(canopyAO)
      } else {
        const cUv = uv().sub(0.5)
        const rDist = cUv.x.mul(cUv.x).mul(1.3).add(cUv.y.mul(cUv.y)).sqrt()
        mat.opacityNode = smoothstep(float(0.54), float(0.32), rDist).mul(ditherMask)
        baseCol = gradCol.mul(canopyAO)
      }

      // Cohesive 3D crown lighting: sunlit tops & warm sun-facing sides vs cool deep alpine-blue shadowed undersides!
      const sunDot = domeVecWorld.dot(this.uSunDir)
      const sunlitFac = smoothstep(float(-0.35), float(0.72), sunDot).mul(this.uDaylight)
      const topLitFac = smoothstep(float(-0.42), float(0.75), domeVecWorld.y)
      const crownShade = mix(
        color('#364c69'),
        color('#fff3db'),
        sunlitFac.mul(0.62).add(topLitFac.mul(0.38)).clamp(0.0, 1.0)
      )
      baseCol = baseCol.mul(mix(vec3(1.0, 1.0, 1.0), crownShade, tier === 'near' ? float(0.46) : float(0.66)))

      // Crisp bright alpine snow cushions strictly on upper bough faces so deep emerald pine needles shine underneath!
      const boughUp = mix(normalWorld.y, domeVecWorld.y, tier === 'near' ? float(0.28) : float(0.62))
      const snowClump = tslNoise2D(positionWorld.xz.mul(0.35).add(vec2(positionGeometry.y.mul(0.4), float(0.0))))
      const upSnow = smoothstep(float(0.50), float(0.82), boughUp.add(snowClump.mul(0.20).sub(0.08)))
        .mul(smoothstep(float(2.8), float(spec.heightM * 0.82), positionGeometry.y).mul(0.62).add(0.38))
        .mul(this.uSnowCover)
        .mul(spec.snowRetention)
        .clamp(0.0, tier === 'near' ? 0.72 : 0.64)
      const snowShaded = mix(color('#c6d9ed'), color('#f3f8fe'), sunlitFac.mul(0.65).add(topLitFac.mul(0.35)))
      let finalCol = mix(baseCol, snowShaded, upSnow)

      // Subtle atmospheric perspective horizon softening on Mid & Far tiers (preserving rich chroma!)
      if (tier !== 'near') {
        const camD = cameraPosition.sub(positionWorld).length()
        const aerial = smoothstep(float(tier === 'mid' ? 460.0 : 640.0), float(1560.0), camD).mul(
          tier === 'mid' ? 0.10 : 0.24
        )
        finalCol = mix(finalCol, mix(color('#58758c'), this.uSkyHorizon, float(0.35)), aerial)
      }

      mat.colorNode = finalCol

      // Subsurface Back-Scattering (Golden-hour backlit translucency glowing through leaves & snow-dusted needles!)
      const viewDir = cameraPosition.sub(positionWorld).normalize()
      const backScatter = pow(viewDir.negate().dot(this.uSunDir).clamp(0.0, 1.0), float(3.0))
      const outerCrown = smoothstep(float(-0.18), float(0.86), domeVecWorld.y.add(tipGrad.mul(0.48)))
      const sssGlow = backScatter
        .mul(outerCrown)
        .mul(float(1.0).sub(upSnow.mul(0.82)))
        .mul(this.uDaylight)
        .mul(float(spec.translucencyWeight))
      mat.emissiveNode = color(spec.translucencyHex)
        .rgb.mul(this.uSunColor.rgb)
        .mul(sssGlow.mul(tier === 'far' ? 0.36 : 0.56))

      if (tier === 'near') {
        const hWeight = smoothstep(float(1.5), float(spec.heightM), positionGeometry.y)
        const sx = sin(this.uWindTime.mul(1.65).add(positionWorld.x.mul(0.16)).add(positionWorld.z.mul(0.13)))
          .mul(0.20)
          .mul(hWeight)
        const sz = cos(this.uWindTime.mul(1.28).add(positionWorld.z.mul(0.18))).mul(0.15).mul(hWeight)
        mat.positionNode = positionLocal.add(vec3(sx, float(0), sz))
      }

      return mat
    }

    const nearCanopyMat = makeCanopyMaterial('near')
    const midCanopyMat = makeCanopyMaterial('mid')
    const farCanopyMat = makeCanopyMaterial('far')

    const midBarkMat = new THREE.MeshStandardNodeMaterial({
      color: spec.barkHex,
      roughness: 0.90,
      metalness: 0.0,
      alphaTest: 0.48
    })
    const midRootAO = mix(float(0.42), float(1.0), smoothstep(float(0.0), float(3.0), positionGeometry.y))
    if (ext.barkMap) {
      midBarkMat.colorNode = texture(ext.barkMap, uv()).rgb.mul(midRootAO)
    } else {
      midBarkMat.colorNode = color(spec.barkHex).rgb.mul(midRootAO)
    }
    const mDist = positionWorld.xz.sub(this.uFocusPos.xz).length()
    const mIgn = tslScreenIgn()
    const mIn = smoothstep(float(FOREST_LOD_THRESHOLDS.midFadeInStartM), float(FOREST_LOD_THRESHOLDS.midFadeInEndM), mDist)
    const mOut = float(1.0).sub(smoothstep(float(FOREST_LOD_THRESHOLDS.midFadeOutStartM), float(FOREST_LOD_THRESHOLDS.midFadeOutEndM), mDist))
    midBarkMat.opacityNode = step(float(1.0).sub(mIgn), mIn).mul(step(mIgn, mOut))

    ownedMats.push(nearBarkMat, nearCanopyMat, midBarkMat, midCanopyMat, farCanopyMat)

    const makeInst = (
      name: string,
      geom: THREE.BufferGeometry,
      mat: THREE.Material,
      maxCount: number,
      castShadow: boolean,
      receiveShadow: boolean
    ) => {
      const m = new THREE.InstancedMesh(geom, mat, maxCount)
      m.name = name
      m.count = 0
      m.frustumCulled = false
      m.castShadow = castShadow
      m.receiveShadow = receiveShadow
      this.group.add(m)
      return m
    }

    return {
      spec,
      nearShadowCanopy: makeInst(`ForestNearShadCanopy_${spec.id}`, ext.canopyGeom, nearCanopyMat, MAX_NEAR_SHADOW, true, true),
      nearTrunk: makeInst(`ForestNearTrunk_${spec.id}`, ext.trunkGeom, nearBarkMat, MAX_NEAR_SHADOW + MAX_NEAR_UNSHADOW, false, true),
      nearUnshadowCanopy: makeInst(`ForestNearCanopy_${spec.id}`, ext.canopyGeom, nearCanopyMat, MAX_NEAR_UNSHADOW, false, true),
      midTrunk: makeInst(`ForestMidTrunk_${spec.id}`, midTrunkGeom, midBarkMat, MAX_MID, false, false),
      midCanopy: makeInst(`ForestMidCanopy_${spec.id}`, midCanopyGeom, midCanopyMat, MAX_MID, false, false),
      farImpostor: makeInst(`ForestFarImp_${spec.id}`, farGeom, farCanopyMat, MAX_FAR, false, false),
      ownedGeoms,
      ownedMats
    }
  }

  public applyOriginShift(delta: THREE.Vector3): void {
    this.group.position.sub(delta)
    this.uFocusPos.value.sub(delta)
  }

  public getStats(): ForestLodStats {
    return { ...this.stats }
  }

  /**
   * Automated Ground-Contact Audit across ALL active Near, Mid, and Far tree instances:
   * Verifies every single placed tree sits strictly inside rendered terrain ring bounds
   * (`<= 1,450m` from focus and inside Ring 0/1/2 mesh coverage) and is embedded into
   * the rendered triangle underneath it (`placedY <= renderedTerrainY + 0.02m`).
   */
  public auditGroundContact(): GroundContactAudit {
    const focusWX = this.uFocusPos.value.x + this.spline.originOffset.x
    const focusWZ = this.uFocusPos.value.z + this.spline.originOffset.z
    const maxRadiusSq = (FOREST_LOD_THRESHOLDS.farMaxM + 0.5) ** 2

    let floatingTreeCount = 0
    let outOfTerrainBoundsTrees = 0
    let maxPositiveGap = 0
    let nearChecked = 0
    let midChecked = 0
    let farChecked = 0

    for (let i = 0; i < this.activeTreeCount; i++) {
      const off = i * 3
      const wx = this.activeTreeWorldXYZ[off]
      const placedY = this.activeTreeWorldXYZ[off + 1]
      const wz = this.activeTreeWorldXYZ[off + 2]
      const mask = this.activeTreeTierMask[i]

      if (mask & 1) nearChecked++
      if (mask & 2) midChecked++
      if (mask & 4) farChecked++

      const dx = wx - focusWX
      const dz = wz - focusWZ
      const ground = this.surface.sampleRenderedTerrainHeight(wx, wz)

      if (!ground.inBounds || dx * dx + dz * dz > maxRadiusSq) {
        outOfTerrainBoundsTrees++
      }

      const gap = placedY - ground.y
      if (gap > maxPositiveGap) maxPositiveGap = gap
      if (gap > 0.02) {
        floatingTreeCount++
      }
    }

    return {
      floatingTreeCount,
      outOfTerrainBoundsTrees,
      maxTreeGapM: Math.round(maxPositiveGap * 1000) / 1000,
      checkedTrees: this.activeTreeCount,
      byTier: { near: nearChecked, mid: midChecked, far: farChecked }
    }
  }

  public rebuildAround(trainS: number, focusPos: THREE.Vector3): void {
    this.group.position.set(0, 0, 0)
    this.uFocusPos.value.copy(focusPos)
    this.lastCenterSlice = Number.NaN
    this.populateCorridor(trainS, focusPos)
  }

  public update(
    trainS: number,
    elapsed: number,
    snowCover: number,
    focusPos: THREE.Vector3,
    skyHorizon: THREE.Color,
    sunDir?: THREE.Vector3,
    sunColor?: THREE.Color,
    daylightFactor?: number
  ): void {
    this.uWindTime.value = elapsed
    this.uSnowCover.value = snowCover
    this.uFocusPos.value.copy(focusPos)
    this.uSkyHorizon.value.copy(skyHorizon)
    if (sunDir) this.uSunDir.value.copy(sunDir).normalize()
    if (sunColor) this.uSunColor.value.copy(sunColor)
    if (typeof daylightFactor === 'number') this.uDaylight.value = daylightFactor

    const slice = Math.floor(trainS / TREE_SLICE_STEP_M)
    if (slice !== this.lastCenterSlice) {
      this.populateCorridor(trainS, focusPos)
    }
  }

  private populateCorridor(trainS: number, focusPos: THREE.Vector3): void {
    this.group.position.set(0, 0, 0)
    const centerSlice = Math.floor(trainS / TREE_SLICE_STEP_M)
    this.lastCenterSlice = centerSlice

    const counters = new Map<
      TreeSpeciesId,
      { nearS: number; nearU: number; nearT: number; mid: number; far: number }
    >()
    for (const sp of SPECIES_LIST) {
      counters.set(sp.id, { nearS: 0, nearU: 0, nearT: 0, mid: 0, far: 0 })
    }

    const mat4 = new THREE.Matrix4()
    const pos = new THREE.Vector3()
    const quat = new THREE.Quaternion()
    const sc = new THREE.Vector3()
    const yAxis = new THREE.Vector3(0, 1, 0)

    const nearShadowSq = FOREST_LOD_THRESHOLDS.nearShadowMaxM ** 2
    const nearMaxSq = FOREST_LOD_THRESHOLDS.nearFadeOutEndM ** 2
    const midMinSq = (FOREST_LOD_THRESHOLDS.midFadeInStartM - 10) ** 2
    const midMaxSq = FOREST_LOD_THRESHOLDS.midFadeOutEndM ** 2
    const farMinSq = (FOREST_LOD_THRESHOLDS.farFadeInStartM - 15) ** 2
    const farSpawnMaxSq = FOREST_SPAWN_MAX_RADIUS_M ** 2

    this.activeTreeCount = 0
    this.surface.ensureCacheAround(trainS)
    const originX = this.spline.originOffset.x
    const originZ = this.spline.originOffset.z

    // Cover -10 slices (-600m) behind train to +22 slices (+1320m) ahead; every tree is strictly
    // clamped inside <= 1,380m (deep inside Ring 1 + Ring 2's 3,800m solid mesh coverage)!
    const minSlice = centerSlice - 10
    const maxSlice = centerSlice + 22

    for (let sl = minSlice; sl <= maxSlice; sl++) {
      const sStart = sl * TREE_SLICE_STEP_M
      const sMid = sStart + TREE_SLICE_STEP_M * 0.5
      const biomeMid = sampleBiomeAt(sMid)
      const candidates = Math.round(370 * biomeMid.primary.treeDensity)

      for (let i = 0; i < candidates; i++) {
        const r1 = hash2D(sl * 3.17 + i * 0.73, 1.91)
        const r2 = hash2D(sl * 5.71 + i * 1.13, 4.33)
        const r3 = hash2D(sl * 2.31 + i * 1.97, 8.71)
        const r4 = hash2D(sl * 7.13 + i * 0.41, 13.17)
        const rSp = hash2D(sl * 11.3 + i * 2.17, 5.13)

        const s = sStart + r1 * TREE_SLICE_STEP_M
        const side = r2 < 0.5 ? -1 : 1
        // Layered lateral bands: clear trackside chase corridor (>=13m) + dense mountain flanks out to ±520m!
        const lateral = side * (13.0 + Math.pow(r3, 1.55) * 507.0)

        // Organic woodland grove clustering (lush stands with gentle rocky openings)
        const grove =
          0.56 +
          0.26 * Math.sin(s * 0.011 + lateral * 0.017) +
          0.18 * Math.cos(s * 0.023 - lateral * 0.029)
        if (r4 > grove + 0.28) continue

        const smp = this.spline.sampleLocal(s)
        if (smp.viaductFactor > 0.2 && Math.abs(lateral) < 34) continue
        if (smp.tunnelFactor > 0.12 && Math.abs(lateral) < 22) continue
        if (smp.snowShedFactor > 0.12 && Math.abs(lateral) < 18) continue
        if (smp.stationFactor > 0.12 && lateral > -18 && lateral < 82) continue
        const segIdx = Math.floor(Math.max(0, s) / STATION_SPACING_M)
        const crS = getSegmentLevelCrossingS(segIdx)
        if (crS !== null && Math.abs(s - crS) < 46 && Math.abs(lateral) < 46) continue

        const localX = smp.pos.x + smp.flatRight.x * lateral
        const localZ = smp.pos.z + smp.flatRight.z * lateral
        const dx = localX - focusPos.x
        const dz = localZ - focusPos.z
        const distSq = dx * dx + dz * dz
        if (distSq > farSpawnMaxSq) continue

        // Patch-driven landform tree density & settlement clearing
        const lw = sampleLandformWeights(s, Math.max(-220, Math.min(220, lateral)))
        const settle = sampleSettlementDensity(s)
        if (settle.zone === 'approach' && Math.abs(lateral) < 58 && r4 > 0.24) continue
        if (settle.zone === 'outskirts' && Math.abs(lateral) < 32 && r4 > 0.58) continue

        const landformTreeAffinity =
          lw.woodland * 1.18 +
          lw.riverForest * 1.24 +
          lw.mountain * 0.86 +
          lw.coast * 0.72 +
          lw.marsh * 0.42 +
          lw.steppe * 0.18
        if (r4 > landformTreeAffinity + 0.12) continue

        // Query authoritative rendered terrain ring triangle height at true global world `(wx, wz)`!
        const wx = localX + originX
        const wz = localZ + originZ
        const ground = this.surface.sampleRenderedTerrainHeight(wx, wz)
        if (!ground.inBounds) continue

        // Double-guard spline exclusion using projected nearest spline coordinates (catches curved loops!)
        if (Math.abs(ground.surface.lateralM) < 12.5) continue
        if (ground.surface.viaductFactor > 0.2 && Math.abs(ground.surface.lateralM) < 34) continue
        if (ground.surface.stationFactor > 0.12 && ground.surface.lateralM > -18 && ground.surface.lateralM < 82) continue

        // Strict water clearance: every tree sits strictly above water (y > waterLevel + 0.45m)!
        const hasWaterNearby = lw.coast + lw.riverForest + lw.marsh > 0.16
        const minGroundY = hasWaterNearby && lw.marsh <= 0.25 ? WATER_LEVEL_Y + 0.95 : WATER_LEVEL_Y + 0.45
        if (ground.y <= minGroundY) continue
        // Natural alpine treeline: leave soaring high granite/snow summits cleanly bare!
        if (ground.y - ground.surface.trackElev > 142) continue
        if (ground.slope > 0.94) continue

        // Landform-aware species selection (riparian-willow hugs riverbanks & marsh edges; 0 draws elsewhere!)
        const biome = sampleBiomeAt(s).primary
        let chosen: TreeSpeciesId = biome.treeSpecies[0][0]
        if (lw.riverForest + lw.marsh > 0.24 && ground.y < 6.5 && rSp < 0.44) {
          chosen = 'riparian-willow'
        } else if (lw.marsh > 0.36 && rSp < 0.68) {
          chosen = rSp < 0.56 ? 'silver-birch' : 'tundra-pine'
        } else if (lw.riverForest > 0.36 && ground.y < 4.5 && rSp < 0.62) {
          chosen = biome.autumnWeight > 0.35 ? 'autumn-maple' : 'silver-birch'
        } else {
          let acc = 0
          for (const [sp, w] of biome.treeSpecies) {
            acc += w
            if (rSp <= acc) {
              chosen = sp
              break
            }
          }
        }

        const pool = this.pools.get(chosen)!
        const c = counters.get(chosen)!
        const scale = 0.78 + r4 * 0.74

        // Triangle-exact slope-compensated root embedding (sinks trunk cleanly into steep chords -> ZERO floating trees!)
        // Across Ring 0<->1 and Ring 1<->2 transition bands, anchor against the minimum of adjacent ring triangles
        // so moving 0..60m between forest slice rebuilds NEVER exposes a root when a ring grid steps!
        let anchorY = ground.y
        let effectiveSlope = ground.slope
        if (
          ground.ring === 0 &&
          (ground.surface.nearestS < this.surface.ring0MinS + 80 ||
            ground.surface.nearestS > this.surface.ring0MaxS - 80 ||
            Math.abs(ground.surface.lateralM) > 188)
        ) {
          const tri1 = this.surface.sampleGridTriangleHeight(wx, wz, RING1_GRID_STEP_M)
          anchorY = Math.min(anchorY, tri1.y)
          effectiveSlope = Math.max(effectiveSlope, tri1.slope)
        }
        const maxD1 = Math.max(
          Math.abs(wx - this.surface.ring1CenterWX),
          Math.abs(wz - this.surface.ring1CenterWZ)
        )
        if (maxD1 >= RING1_HALF_EXTENT_M - 180) {
          const tri1 = this.surface.sampleGridTriangleHeight(wx, wz, RING1_GRID_STEP_M)
          const tri2 = this.surface.sampleGridTriangleHeight(wx, wz, RING2_GRID_STEP_M)
          anchorY = Math.min(anchorY, tri1.y, tri2.y)
          effectiveSlope = Math.max(effectiveSlope, tri1.slope, tri2.slope)
        }
        const rootEmbed = (ground.ring === 2 ? 0.85 : 0.55) + effectiveSlope * 0.95
        const placedY = anchorY - rootEmbed

        pos.set(localX, placedY, localZ)
        quat.setFromAxisAngle(yAxis, r2 * Math.PI * 2)
        sc.set(scale * (0.92 + r1 * 0.18), scale * (0.88 + r3 * 0.26), scale * (0.92 + r1 * 0.18))
        mat4.compose(pos, quat, sc)

        let tierMask = 0

        // Tier 1: Near 3D Baked GLB Trees (shadow-casting strictly within <= 55m, unified trunk InstancedMesh!)
        if (distSq <= nearShadowSq && c.nearS < MAX_NEAR_SHADOW) {
          pool.nearShadowCanopy.setMatrixAt(c.nearS, mat4)
          c.nearS++
          pool.nearTrunk.setMatrixAt(c.nearT++, mat4)
          tierMask |= 1
        } else if (distSq <= nearMaxSq && c.nearU < MAX_NEAR_UNSHADOW) {
          pool.nearUnshadowCanopy.setMatrixAt(c.nearU, mat4)
          c.nearU++
          pool.nearTrunk.setMatrixAt(c.nearT++, mat4)
          tierMask |= 1
        }

        // Tier 2: Mid Textured Multi-Plane Foliage Clusters (overlaps Near across 96-130m via IGN dither!)
        if (distSq >= midMinSq && distSq <= midMaxSq && c.mid < MAX_MID) {
          pool.midTrunk.setMatrixAt(c.mid, mat4)
          pool.midCanopy.setMatrixAt(c.mid, mat4)
          c.mid++
          tierMask |= 2
        }

        // Tier 3: Far 3-Card Radial Impostors (overlaps Mid across 440-520m up to 1.45km horizon!)
        if (distSq >= farMinSq && distSq <= farSpawnMaxSq && c.far < MAX_FAR) {
          pool.farImpostor.setMatrixAt(c.far, mat4)
          c.far++
          tierMask |= 4
        }

        if (tierMask !== 0 && this.activeTreeCount < this.maxTrackedTrees) {
          const tOff = this.activeTreeCount * 3
          this.activeTreeWorldXYZ[tOff] = wx
          this.activeTreeWorldXYZ[tOff + 1] = placedY
          this.activeTreeWorldXYZ[tOff + 2] = wz
          this.activeTreeTierMask[this.activeTreeCount] = tierMask
          this.activeTreeCount++
        }
      }
    }

    let totalNear = 0
    let totalMid = 0
    let totalFar = 0
    let totalShadow = 0

    for (const [id, pool] of this.pools.entries()) {
      const c = counters.get(id)!
      // Avoid spending 3 CSM cascade shadow draw calls on a sparse secondary species
      if (c.nearS > 0 && c.nearS < 18) {
        const tmpM = new THREE.Matrix4()
        for (let k = 0; k < c.nearS && c.nearU < MAX_NEAR_UNSHADOW; k++) {
          pool.nearShadowCanopy.getMatrixAt(k, tmpM)
          pool.nearUnshadowCanopy.setMatrixAt(c.nearU++, tmpM)
        }
        c.nearS = 0
      }

      pool.nearShadowCanopy.count = c.nearS
      pool.nearShadowCanopy.visible = c.nearS > 0
      if (c.nearS > 0) {
        pool.nearShadowCanopy.instanceMatrix.needsUpdate = true
      }

      pool.nearTrunk.count = c.nearT
      pool.nearTrunk.visible = c.nearT > 0
      if (c.nearT > 0) {
        pool.nearTrunk.instanceMatrix.needsUpdate = true
      }

      pool.nearUnshadowCanopy.count = c.nearU
      pool.nearUnshadowCanopy.visible = c.nearU > 0
      if (c.nearU > 0) {
        pool.nearUnshadowCanopy.instanceMatrix.needsUpdate = true
      }

      // Mid LOD (100-520m) renders full textured canopies cleanly without extra 1px trunk draw calls
      pool.midTrunk.count = 0
      pool.midCanopy.count = c.mid
      pool.midTrunk.visible = false
      pool.midCanopy.visible = c.mid > 0
      if (c.mid > 0) {
        pool.midCanopy.instanceMatrix.needsUpdate = true
      }

      pool.farImpostor.count = c.far
      pool.farImpostor.visible = c.far > 0
      if (c.far > 0) {
        pool.farImpostor.instanceMatrix.needsUpdate = true
      }

      totalShadow += c.nearS
      totalNear += c.nearS + c.nearU
      totalMid += c.mid
      totalFar += c.far
    }

    this.stats = { near: totalNear, mid: totalMid, far: totalFar, shadowCasting: totalShadow }
  }

  public dispose(): void {
    for (const pool of this.pools.values()) {
      for (const g of pool.ownedGeoms) g.dispose()
      for (const m of pool.ownedMats) m.dispose()
    }
    this.pools.clear()
    disposeObject3D(this.group)
  }
}
