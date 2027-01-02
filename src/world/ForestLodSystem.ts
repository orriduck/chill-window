import { davisTundra } from './polar/davisRoute'
import { groundShadeBySurface } from './ForestGroundShade'
import { framesWhileHidden } from '../core/hiddenFrames'
import * as THREE from 'three/webgpu'
import { finishSteps, type Steps } from '../core/slicedWork'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { isTerminusReturnS, terminusWindowMinS } from './terminus'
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
  positionGeometry,
  positionLocal,
  positionWorld,
  pow,
  referenceAttribute,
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
import { SEASON_UNIFORMS } from './SeasonUniforms'
import { sampleBiomeAt } from './BiomeRegistry'
import { getLegAtDistance, getStationPlatformSideAtS, countryAtS, sceneryIndex, sceneryS } from './GlobalRailNetwork'
import { legScapeCover, RIVER_BARE_M } from './legScape'
import { beforeRiver, riverSpot } from './rivers'
import { fieldRowTrees, openFieldShare } from './openFields'
import { sampleLandformWeights, sampleSettlementDensity } from './TerrainPatchField'
import { insideActiveTown } from './regions/WaterTownLayout'
import { MAPPED_TREE_HOUSE_CLEAR_M, TREE_HOUSE_CLEAR_M, legHousesNear, legHousesVersion } from './stations/houseFootprints'
import { STATION_KIT_LOAD_M, besideStationKitWater, insideLegWater, insideStationKitCity, insideStationKitWater, insideStationKitYard, nearStationKitHouse, nearestStationKit, stationKitBuiltUpChangedStops, stationKitBuiltUpCover, stationKitBuiltUpVersion, stationKitLandAt, stationKitTreeKeep, stationKitTrees, legTrees } from './stations/stationKits'
import { roadBlocksGreenery, roadClearanceVersion } from './roadClearance'

/** Built-up kit tiles beyond the city: share of trees dropped per unit footprint cover, and the cap (city centres keep few trees). */
const BUILT_UP_THIN_PER_COVER = 1.6
const BUILT_UP_MAX_THIN = 0.66
/** From this share of houses on the ground, the trees of a measured town are garden trees: most have leaves, and they are smaller. */
const GARDEN_COVER = 0.03
const GARDEN_BROADLEAF = 0.85
const GARDEN_TREE_SIZE = 0.6
const BUILT_UP_REACH_M = 12_000
/** Beside a measured line the forest share of the land decides; meadows keep a few single trees. */
const LAND_FOREST_FILL = 1.1
/** Trees line the banks of a mapped river this far from its water. */
const BANK_TREES_M = 9
/** Share of the trees that stay between the line and a river, so that the water shows. */
const RIVER_VIEW_TREES = 0.18
const LAND_LONE_TREES = 0.05
const LAND_GARDEN_TREES = 0.28
/** Tree rows between fields: not beside the track, so the view stays open. */
const FIELD_ROW_CLEAR_M = 34
const FIELD_ROW_REACH_M = 260
const LAND_TREELINE_M = 1_300
/** About 52 degrees: spruce and pine hold the sides of the Arlberg valleys. */
const STEEP_FOREST_SLOPE = 1.3
/** Broadleaf species for OSM street trees and for park trees inside a kit city. */
const CITY_TREE_SPECIES: TreeSpeciesId = 'street-linden'
/** Tall street/forest trees must also stay clear under elevated road decks whose soffit sits within canopy height. */
const TREE_DECK_CLEARANCE_M = 16
import { buildWeepingWillowLeafTexture, buildWeepingWillowMid, buildWeepingWillowNear } from './WeepingWillowGeometry'
import {
  WorldSpline,
  getSegmentLevelCrossingS
} from './WorldSpline'
import {
  TRACK_CLEAR_M,
  computeBridgeApproachFactor,
  computeTreeScale,
  evaluateScenicClearing,
  isNearSignalOnSide,
  isTreeClearOfCorridor,
  pickFramingSpecies,
  sampleRegionFraming,
  signalClearanceSitesInRange
} from './ForestFraming'
import {
  RING1_GRID_STEP_M,
  RING2_GRID_STEP_M,
  UnifiedWorldSurface,
  WATER_LEVEL_Y
} from './UnifiedWorldSurface'
import type { RenderFoundationUniforms } from '../engine/RenderFoundation'
import { CSM_FROM_ABOVE_LAYER, CSM_SHADOW_ONLY_LAYER } from '../atmosphere/RailCSMShadowNode'
import { REGION_PALETTE_UNIFORMS } from './regions/RegionPaletteUniforms'
import { REGION_REGISTRY } from './regions/RegionRegistry'
import { pickRegion, regionGrowsSpecies, sampleRegionScalar, sampleRegionWeights } from './regions/RegionSampler'
import { anchoredXZ, worldXZ } from '../core/worldAnchor'
import type { TreeJsForestLayer } from './treejs/TreeJsForestLayer'

export const FOREST_LOD_THRESHOLDS = {
  // Tree shadows come from a box along the track that follows the camera view. A shadow shrinks to nothing
  // in the fade bands, and the pack range ends past them by more than one repack step.
  shadowSideFadeStartM: 32,
  shadowSideFadeEndM: 40,
  shadowAlongFadeStartM: 50,
  shadowAlongFadeEndM: 64,
  shadowPackSlackM: 2.5,
  shadowLookAheadM: 22,
  nearFadeOutStartM: 58,
  nearFadeOutEndM: 74,
  midFadeInStartM: 54,
  midFadeInEndM: 72,
  midFadeOutStartM: 350,
  midFadeOutEndM: 405,
  farFadeInStartM: 335,
  farFadeInEndM: 395,
  farMaxM: 1800
} as const

export const FOREST_SPAWN_MAX_RADIUS_M = FOREST_LOD_THRESHOLDS.farMaxM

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
  weeping?: boolean
  /** Street tree: the mid tier draws a round crown on crossed cards over a trunk. */
  rounded?: boolean
}

const SPECIES_LIST: readonly SpeciesVisualSpec[] = [
  {
    id: 'nordic-spruce',
    modelKey: 'tree-nordic-spruce',
    isConifer: true,
    barkHex: '#3c281c',
    leafBaseHex: '#1d3a2c',
    leafTipHex: '#39684c',
    leafAltHex: '#27523e',
    translucencyHex: '#5ea86e',
    translucencyWeight: 0.36,
    snowRetention: 0.78,
    heightM: 13.8,
    radiusM: 3.15
  },
  {
    id: 'scots-pine',
    modelKey: 'tree-scots-pine',
    isConifer: true,
    barkHex: '#583924',
    leafBaseHex: '#21412f',
    leafTipHex: '#3f704a',
    leafAltHex: '#2d5c42',
    translucencyHex: '#7cb862',
    translucencyWeight: 0.40,
    snowRetention: 0.42,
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
    leafBaseHex: '#1c3932',
    leafTipHex: '#366556',
    leafAltHex: '#255046',
    translucencyHex: '#569a86',
    translucencyWeight: 0.34,
    snowRetention: 0.76,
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
  },
  {
    id: 'street-linden',
    modelKey: 'tree-silver-birch',
    isConifer: false,
    barkHex: '#4a4036',
    leafBaseHex: '#2c4824',
    leafTipHex: '#5c8a3c',
    leafAltHex: '#46703a',
    translucencyHex: '#8cc060',
    translucencyWeight: 0.7,
    snowRetention: 0.05,
    heightM: 10.5,
    radiusM: 3.6,
    rounded: true
  },
  {
    id: 'weeping-willow',
    modelKey: 'tree-riparian-willow',
    isConifer: false,
    barkHex: '#4a4034',
    leafBaseHex: '#435e1c',
    leafTipHex: '#9db64c',
    leafAltHex: '#71903a',
    translucencyHex: '#c6e070',
    translucencyWeight: 0.8,
    snowRetention: 0.04,
    heightM: 9.4,
    radiusM: 4.4,
    weeping: true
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

function pushTaperedCard(
  acc: CardAcc,
  origin: [number, number, number],
  dir: [number, number, number],
  upHint: [number, number, number],
  baseWidth: number,
  topWidth: number,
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

  const hwBase = baseWidth * 0.5
  const hwTop = topWidth * 0.5
  const baseIdx = acc.positions.length / 3
  const corners: [number, number, number, number, number][] = [
    [origin[0] - rx * hwBase, origin[1] - ry * hwBase, origin[2] - rz * hwBase, 0, 1],
    [origin[0] + rx * hwBase, origin[1] + ry * hwBase, origin[2] + rz * hwBase, 1, 1],
    [
      origin[0] + fx * length - rx * hwTop - ux * droop,
      origin[1] + fy * length - ry * hwTop - uy * droop,
      origin[2] + fz * length - rz * hwTop - uz * droop,
      0.12,
      0
    ],
    [
      origin[0] + fx * length + rx * hwTop - ux * droop,
      origin[1] + fy * length + ry * hwTop - uy * droop,
      origin[2] + fz * length + rz * hwTop - uz * droop,
      0.88,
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

function buildRoundCrownGeom(spec: SpeciesVisualSpec, cards: number, flat: boolean): THREE.BufferGeometry {
  const acc: CardAcc = { positions: [], normals: [], uvs: [], indices: [] }
  const r = spec.radiusM
  const cy = spec.heightM * 0.56
  const center: [number, number, number] = [0, cy, 0]
  for (let i = 0; i < cards; i++) {
    const a = (i / cards) * Math.PI + 0.3
    pushTaperedCard(acc, [0, cy - r * 1.05, 0], [0, 1, 0], [Math.cos(a), 0, Math.sin(a)], r * 2, r * 2, r * 2.1, 0, center)
  }
  if (flat) pushTaperedCard(acc, [0, cy + r * 0.2, -r], [0, 0, 1], [0, 1, 0], r * 2, r * 2, r * 2, 0, center)
  return finalizeCardGeom(acc)
}

function buildMidFoliageGeom(spec: SpeciesVisualSpec): THREE.BufferGeometry {
  if (spec.weeping) return buildWeepingWillowMid({ heightM: spec.heightM, radiusM: spec.radiusM })
  if (spec.rounded) return buildRoundCrownGeom(spec, 3, true)
  const acc: CardAcc = { positions: [], normals: [], uvs: [], indices: [] }
  const rand = seededRand(spec.isConifer ? 4101 : 5201)
  const h = spec.heightM
  const r = spec.radiusM
  const crownCenter: [number, number, number] = [0, h * (spec.isConifer ? 0.50 : 0.64), 0]

  if (spec.isConifer) {
    // 2 crossed tapered conical spire profiles (eliminating blocky rectangular toothpick pillars!)
    // + 5 staggered conical bough whorls tapering naturally to the crown leader (14 cards = 28 tris!)
    for (let p = 0; p < 2; p++) {
      const a = (p / 2) * Math.PI + 0.35
      pushTaperedCard(
        acc,
        [0, h * 0.12, 0],
        [0, 1, 0],
        [-Math.sin(a), 0.14, Math.cos(a)],
        r * 1.62,
        r * 0.20,
        h * 0.88,
        0,
        crownCenter
      )
    }
    const tiers = 4
    for (let ti = 0; ti < tiers; ti++) {
      const tt = ti / (tiers - 1)
      const y = h * 0.16 + tt * (h * 0.62)
      const envR = r * Math.pow(1 - tt * 0.74, 0.92)
      const count = 3
      for (let bi = 0; bi < count; bi++) {
        const a = ti * 2.15 + (bi / count) * Math.PI * 2 + (rand() - 0.5) * 0.25
        pushTaperedCard(
          acc,
          [Math.cos(a) * 0.08, y, Math.sin(a) * 0.08],
          [Math.cos(a), -0.34 - tt * 0.08, Math.sin(a)],
          [0, 1, 0],
          Math.max(1.25, envR * 1.12),
          Math.max(0.45, envR * 0.52),
          Math.max(1.55, envR * 1.24),
          envR * 0.16,
          crownCenter
        )
      }
    }
  } else {
    // Fuller rounded 8-card volumetric deciduous canopy dome (eliminating flat starfish silhouettes!)
    for (let i = 0; i < 8; i++) {
      const phi = (i / 8) * Math.PI * 2 + rand() * 0.35
      const ring = i % 2
      const elev = ring === 0 ? 0.18 : 0.62
      const dir: [number, number, number] = [
        Math.cos(phi) * Math.cos(elev),
        Math.sin(elev) + 0.26,
        Math.sin(phi) * Math.cos(elev)
      ]
      pushTaperedCard(
        acc,
        [Math.cos(phi) * (ring === 0 ? 0.36 : 0.20), h * (ring === 0 ? 0.44 : 0.58), Math.sin(phi) * (ring === 0 ? 0.36 : 0.20)],
        dir,
        [0, 1, 0],
        r * 1.38,
        r * 0.96,
        r * (ring === 0 ? 1.24 : 1.05),
        0.18,
        crownCenter
      )
    }
  }
  return finalizeCardGeom(acc)
}

function buildFarImpostorGeom(spec: SpeciesVisualSpec): THREE.BufferGeometry {
  if (spec.rounded) return buildRoundCrownGeom(spec, 1, false)
  const acc: CardAcc = { positions: [], normals: [], uvs: [], indices: [] }
  const h = spec.heightM
  const w = spec.radiusM * (spec.isConifer ? 1.88 : 2.18)
  pushTaperedCard(
    acc,
    [0, spec.isConifer ? h * 0.10 : h * 0.22, 0],
    [0, 1, 0],
    [0, 0, 1],
    w,
    spec.isConifer ? w * 0.18 : spec.weeping ? w * 0.5 : w * 0.72,
    spec.isConifer ? h * 0.90 : spec.weeping ? h * 0.84 : h * 0.78,
    0,
    [0, h * 0.52, 0]
  )
  return finalizeCardGeom(acc)
}

function buildMidTrunkGeom(spec: SpeciesVisualSpec): THREE.BufferGeometry {
  const h = spec.heightM * (spec.isConifer ? 0.72 : 0.56)
  const g = spec.rounded ? new THREE.CylinderGeometry(0.2, 0.32, h, 5, 1, true) : new THREE.CylinderGeometry(0.08, 0.28, h, 4, 1, true)
  g.translate(0, h * 0.5 - 0.3, 0)
  return g
}

function withRootFlare(trunk: THREE.BufferGeometry, spec: SpeciesVisualSpec): THREE.BufferGeometry {
  const scale = spec.heightM / 13
  const top = 2.6
  const flare = new THREE.CylinderGeometry(1, 1, top + 0.8, 10, 4, true)
  const pos = flare.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + (top - 0.8) * 0.5
    const a = Math.atan2(pos.getZ(i), pos.getX(i))
    const t = Math.min(1, Math.max(0, y / top))
    const root = Math.exp(-Math.max(0, y) * 2.4) * (0.17 + 0.09 * Math.max(0, Math.cos(a * 5)))
    const rad = (0.21 - 0.07 * t + root) * scale
    pos.setXYZ(i, Math.cos(a) * rad, y, Math.sin(a) * rad)
  }
  flare.computeVertexNormals()
  const base = trunk.index ? trunk.toNonIndexed() : trunk
  const parts = [base, flare.toNonIndexed()]
  for (const g of parts) {
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name)
    }
  }
  if (!base.getAttribute('uv') || !base.getAttribute('normal')) return trunk
  const merged = mergeGeometries(parts, false)
  return merged ?? trunk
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
      const glbTrunk = tm.geometry.clone()
      glbTrunk.applyMatrix4(tm.matrixWorld)
      const trunkGeom = spec.isConifer ? withRootFlare(glbTrunk, spec) : glbTrunk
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
  shadowProxy: THREE.InstancedMesh
  nearTrunk: THREE.InstancedMesh
  nearUnshadowCanopy: THREE.InstancedMesh
  midTrunk: THREE.InstancedMesh
  midCanopy: THREE.InstancedMesh
  farImpostor: THREE.InstancedMesh
  fromAbove: THREE.InstancedMesh
  ownedGeoms: THREE.BufferGeometry[]
  ownedMats: THREE.Material[]
  ownedTextures: THREE.Texture[]
}

const MAX_SHADOW_PROXY = 400
const MAX_FROM_ABOVE = 6000
/** A tree this far outside the picture can still throw its shadow into it. */
const SHADOW_INTO_VIEW_M = 90
const MAX_NEAR_UNSHADOW = 1400
const MAX_MID = 5200
const MAX_FAR = 12800
const TREE_SLICE_STEP_M = 60
/** Base far-fill span for open plains; mountain/forest regions stretch deeper with shadow-free impostors. */
const FAR_FILL_BASE_MIN_LATERAL_M = 120.0
const FAR_FILL_BASE_SPAN_M = 400.0
const FAR_FILL_FRAMED_MIN_LATERAL_M = 140.0
const FAR_FILL_FRAMED_SPAN_M = 520.0
const FOREGROUND_BAND_SPAN_M = 44.0
const CANOPY_PROFILE_BINS = 12

interface CanopyProfile {
  minY: number
  binH: number
  radii: Float32Array
  maxR: number
}

/** Largest radius from the trunk axis per height bin, in tree-local units. */
function canopyProfileOf(geoms: readonly THREE.BufferGeometry[]): CanopyProfile {
  let minY = Number.POSITIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const g of geoms) {
    const pos = g.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  const binH = Math.max(1e-3, (maxY - minY) / CANOPY_PROFILE_BINS)
  const radii = new Float32Array(CANOPY_PROFILE_BINS)
  for (const g of geoms) {
    const pos = g.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const bin = Math.min(CANOPY_PROFILE_BINS - 1, Math.floor((pos.getY(i) - minY) / binH))
      radii[bin] = Math.max(radii[bin], Math.hypot(pos.getX(i), pos.getZ(i)))
    }
  }
  return { minY, binH, radii, maxR: Math.max(...radii) }
}
const MAX_RETAINED_SLICES_BEHIND = 80
/** Added to the number of a slice on the north leg of the Portland route, past the switch at Allston. */
const NORTH_SLICE = 1e7
const sliceNumber = (key: number): number => (key > NORTH_SLICE / 2 ? key - NORTH_SLICE : key)
/** New slices grow on both legs until the switch is this far behind. */
const FORK_SLICES = 21
// Keep the lateral extension out of tree.js storage, shadow bounds and near LOD work.
const DETAIL_BUCKETS = 4
const BUCKETS_PER_SLICE = DETAIL_BUCKETS + 2

interface CachedTreeBucket {
  count: number
  speciesIdx: Uint8Array
  worldXYZ: Float64Array // [wx, placedY, wz] * count
  basis9: Float32Array // [m00, m01, m02, m10, m11, m12, m20, m21, m22] * count (column-major)
  sphereWX: number
  sphereWY: number
  sphereWZ: number
  sphereRadius: number
}

interface CachedTreeSlice {
  sliceIdx: number
  buckets: CachedTreeBucket[]
  totalTrees: number
  hadLegHouses?: boolean
}

/**
 * Overland-Grade 3-Tier GPU-Instanced Forest LOD System (`ForestLodSystem`):
 * - Near Shadowed (`<= 46m`): 3D baked GLB trees casting shadows into CSM Cascade 0/1
 * - Near (`46–86m`): 3D baked GLB trees (zero shadow casting) with screen-space IGN dither fade-out
 * - Mid (`64–420m`): Lean volumetric multi-plane textured foliage clusters (zero shadow casting)
 * - Far (`335–1800m`): upright camera-facing impostors with aerial perspective horizon blend
 * - From above: every tree in the shadow ranges throws a shadow from one card that faces the sun (`packFromAbove`)
 *
 * Uses per-slice cached placement (`Map<number, CachedTreeSlice>`), 1-slice-per-frame incremental
 * cruising build (<2ms/frame!), and 4-quadrant spatial frustum culling so off-screen trees never
 * enter the WebGPU vertex or shadow pipeline!
 */
/** Lowest tree slice to keep: near a terminus the window reaches back to the inbound line beside the outbound one. */
function forestMinSlice(minSlice: number, maxSlice: number): number {
  return Math.floor(terminusWindowMinS(minSlice * TREE_SLICE_STEP_M, (maxSlice + 1) * TREE_SLICE_STEP_M) / TREE_SLICE_STEP_M)
}

export class ForestLodSystem {
  public readonly group = new THREE.Group()

  private readonly spline: WorldSpline
  private readonly surface: UnifiedWorldSurface
  private readonly pools = new Map<TreeSpeciesId, SpeciesPool>()
  private readonly poolList: SpeciesPool[] = []
  private readonly speciesIndexById = new Map<TreeSpeciesId, number>()

  private readonly uWindTime = uniform(0.0)
  private readonly uSnowCover = uniform(0.85)
  private readonly uFocusPos = uniform(new THREE.Vector3())
  // The canopy shadow box: xy = its centre on the track (scene xz), zw = the track direction there
  private readonly uShadowTrack = uniform(new THREE.Vector4(0, 0, 0, 1))
  private readonly uSunDir = uniform(new THREE.Vector3(0.55, 0.35, 0.62).normalize())
  private readonly uSunColor = uniform(new THREE.Color('#ffe5b4'))
  private readonly uDaylight = uniform(0.85)
  private readonly uFoliageSoftness: THREE.UniformNode<'float', number>

  private readonly sliceCache = new Map<number, CachedTreeSlice>()
  private builtUpVersion = stationKitBuiltUpVersion()
  private housesVersion = legHousesVersion()
  private roadVersion = roadClearanceVersion()
  private readonly staleSlices = new Set<number>()
  private kitTreesBySlice = new Map<number, number[]>()
  private legTreesBySlice = new Map<number, number[]>()
  private pendingSliceQueue: number[] = []
  private lastCenterSlice = Number.NaN
  private needsRepack = true
  private needsShadowRepack = false
  private canopyProfiles: CanopyProfile[] | null = null
  private stats: ForestLodStats = { near: 0, mid: 0, far: 0, shadowCasting: 0 }

  // Reusable zero-GC scratch objects for frustum culling & matrix packing
  private readonly frustum = new THREE.Frustum()
  private readonly projScreenMat = new THREE.Matrix4()
  private readonly tmpSphere = new THREE.Sphere()
  private readonly lastPackCamPos = new THREE.Vector3(Number.NaN, Number.NaN, Number.NaN)
  private readonly lastPackCamDir = new THREE.Vector3(0, 0, -1)
  private readonly tmpCamWorldPos = new THREE.Vector3()
  private readonly tmpCamDir = new THREE.Vector3()
  private readonly tmpTrackA = new THREE.Vector3()
  private readonly tmpTrackB = new THREE.Vector3()
  private shadowCenterS = 0
  private lastPackShadowCenterS = 0
  private readonly packCounters: { nearS: number; nearU: number; nearT: number; mid: number; far: number }[] = []
  /** How far from a high camera the trees throw shadows; 0 in every other view. */
  public fromAboveM = 0
  private lastFromAboveM = 0
  private treeJs: TreeJsForestLayer | null = null
  private treeJsHandled: boolean[] = []
  private leaves = 0.25

  constructor(
    spline: WorldSpline,
    assets?: AssetRegistry | null,
    surface?: UnifiedWorldSurface,
    renderUniforms?: RenderFoundationUniforms
  ) {
    this.spline = spline
    this.surface = surface ?? new UnifiedWorldSurface(spline)
    this.group.name = 'ForestLodSystem'
    this.uFoliageSoftness = renderUniforms?.uFoliageSoftness ?? uniform(0.0)

    for (let i = 0; i < SPECIES_LIST.length; i++) {
      const spec = SPECIES_LIST[i]
      const pool = this.createSpeciesPool(spec, assets)
      this.pools.set(spec.id, pool)
      this.poolList.push(pool)
      this.speciesIndexById.set(spec.id, i)
      this.packCounters.push({ nearS: 0, nearU: 0, nearT: 0, mid: 0, far: 0 })
    }
  }

  /** Draws the species tree.js knows with tree.js Forests (WebGPU only: its Detail Levels need compute and indirect draws). */
  public async enableTreeJs(): Promise<void> {
    if (this.treeJs) return
    const { TreeJsForestLayer } = await import('./treejs/TreeJsForestLayer')
    const layer = new TreeJsForestLayer(SPECIES_LIST, () => this.spline.originOffset, this.uSunDir)
    await framesWhileHidden(() => layer.build())
    this.attachTreeJsLayer(layer)
  }

  /** Test seam for wiring a stubbed TreeJsForestLayer without WebGPU compute pipelines. */
  public attachTreeJsForTest(layer: TreeJsForestLayer): void {
    this.attachTreeJsLayer(layer)
  }

  private attachTreeJsLayer(layer: TreeJsForestLayer): void {
    this.treeJs = layer
    this.treeJsHandled = SPECIES_LIST.map((_, i) => layer.handles(i))
    this.canopyProfiles = this.poolList.map((p, i) => this.speciesProfile(p, i))
    this.group.add(layer.group)
    for (const [sl, slice] of this.sliceCache) layer.setSlice(sl, slice.buckets.slice(0, DETAIL_BUCKETS))
    this.needsRepack = true
  }


  /** Leaf state of the season at the train, in tree.js Season. */
  public setLeaves(leaves: number): void {
    this.leaves = leaves
  }

  /** The slices around the train, and both legs near the switch at Allston. */
  /** The long side of the window lies ahead. The west leg runs toward smaller `s`, and near its switch both sides are ahead. */
  private sliceWindow(centerSlice: number): [min: number, max: number] {
    const route = this.spline.portland, west = route?.leg === 'west', max = centerSlice + (west && !route.nearFork() ? 8 : 19)
    return [forestMinSlice(centerSlice - (west || route?.nearFork() ? 19 : 8), max), max]
  }

  private wantedSlices(minSlice: number, maxSlice: number, centerSlice: number): Set<number> {
    const wanted = new Set<number>(), route = this.spline.portland, fork = route ? Math.floor(route.forkS / TREE_SLICE_STEP_M) : Infinity
    const both = route?.nearFork() && centerSlice - fork <= FORK_SLICES
    for (let sl = minSlice; sl <= maxSlice; sl++) {
      for (const leg of sl < fork ? [route?.sharedLeg] : both ? ['west', 'north'] : [route?.leg]) wanted.add(leg === 'north' ? sl + NORTH_SLICE : sl)
    }
    if (both && route) for (let sl = fork; sl < fork + FORK_SLICES && maxSlice >= fork + FORK_SLICES; sl++) wanted.add(route.leg === 'north' ? sl : sl + NORTH_SLICE)
    return wanted
  }

  private storeSlice(sl: number, slice: CachedTreeSlice): void {
    const shade = groundShadeBySurface.get(this.surface)
    if (shade) shade.dirty = true
    this.sliceCache.set(sl, slice)
    this.treeJs?.setSlice(sl, slice.buckets.slice(0, DETAIL_BUCKETS))
  }

  private dropSlice(sl: number): void {
    const shade = groundShadeBySurface.get(this.surface)
    if (shade) shade.dirty = true
    this.sliceCache.delete(sl)
    this.treeJs?.dropSlice(sl)
  }

  private createSpeciesPool(spec: SpeciesVisualSpec, assets?: AssetRegistry | null): SpeciesPool {
    const ext = extractTreeFromAssets(assets, spec)
    if (spec.weeping) {
      ext.trunkGeom.dispose()
      ext.canopyGeom.dispose()
      const near = buildWeepingWillowNear({ heightM: spec.heightM, radiusM: spec.radiusM })
      ext.trunkGeom = near.trunk
      ext.canopyGeom = near.canopy
    }
    const ownedGeoms: THREE.BufferGeometry[] = []
    const ownedMats: THREE.Material[] = []
    const ownedTextures: THREE.Texture[] = []
    if (spec.weeping) {
      const willowLeaf = buildWeepingWillowLeafTexture()
      if (willowLeaf) {
        ext.leafMap = willowLeaf
        ext.leafNormalMap = null
        ext.leafRoughMap = null
        ownedTextures.push(willowLeaf)
      }
    }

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
    const swayWeight = smoothstep(float(1.5), float(spec.heightM), positionGeometry.y)
    const swayX = sin(this.uWindTime.mul(1.65).add(worldXZ().x.mul(0.16)).add(worldXZ().y.mul(0.13)))
      .mul(0.20)
      .mul(swayWeight)
    const swayZ = cos(this.uWindTime.mul(1.28).add(worldXZ().y.mul(0.18))).mul(0.15).mul(swayWeight)
    const windSwayed = positionLocal.add(vec3(swayX, float(0), swayZ))

    const makeCanopyMaterial = (tier: 'near' | 'mid' | 'far') => {
      const mat = new THREE.MeshStandardNodeMaterial({
        side: THREE.DoubleSide,
        roughness: tier === 'far' ? 1 : 0.88,
        metalness: 0.0,
        envMapIntensity: 0.58,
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
      const crownCenterLocalY = float(spec.heightM * (spec.isConifer ? 0.52 : spec.rounded ? 0.56 : 0.66))
      const crownInstanceMatrix = referenceAttribute('instanceMatrix', 'mat4') as unknown as THREE.Node<'mat4'>
      const crownOriginWorld = modelWorldMatrix
        .mul(crownInstanceMatrix.mul(vec4(float(0.0), crownCenterLocalY, float(0.0), float(1.0))))
        .xyz
      const crownSeedXZ = anchoredXZ(crownOriginWorld.xz)
      const crownOffsetWorld = positionWorld.sub(crownOriginWorld)
      const crownRadialFrac = crownOffsetWorld.length().div(float(Math.max(1.0, spec.radiusM))).clamp(0.0, 1.0)
      // A single billboard has no depth. Restore the front of the crown so
      // its upper half doesn't face straight up and catch the whole sky.
      const crownSurface = tier === 'far'
        ? crownOffsetWorld.add(cameraPosition.sub(crownOriginWorld).normalize().mul(spec.radiusM))
        : crownOffsetWorld
      const domeVecWorld = crownSurface
        .add(vec3(float(0.0), float(spec.heightM * 0.16), float(0.0)))
        .normalize()
      // Travelling world-space wind-gust wave subtly ripples canopy normals & sunlit highlight sheen
      const gustPhase = this.uWindTime.mul(1.85).add(worldXZ().x.mul(0.065)).add(worldXZ().y.mul(0.048))
      const gustRipple = sin(gustPhase).mul(0.5).add(0.5)
      const gustTilt = vec3(
        sin(gustPhase.mul(1.3)).mul(0.085),
        float(0.0),
        cos(gustPhase.mul(1.1)).mul(0.075)
      ).mul(tier === 'far' ? float(0.0) : smoothstep(float(1.2), float(spec.heightM * 0.8), positionGeometry.y))
      const windDomeWorld = domeVecWorld.add(gustTilt).normalize()
      const domeView = transformNormalByViewMatrix(windDomeWorld, cameraViewMatrix).normalize()
      const domeBlend = spec.rounded && tier !== 'near' ? float(1.0) : tier === 'near' ? float(0.68) : tier === 'mid' ? float(0.76) : float(0.84)
      mat.normalNode = mix(normalViewGeometry, domeView, domeBlend).normalize()

      // Localize foliage softness by per-fragment distance from camera so foreground trees in the
      // bottom corners remain rich deep botanical green even at 190-340 m far zoom, while distant
      // hillside conifers soften gracefully into atmospheric alpine haze!
      const fragCamDist = positionWorld.sub(cameraPosition).length()
      const localFoliageSoftness = this.uFoliageSoftness.mul(
        smoothstep(float(45.0), float(260.0), fragCamDist)
      )

      // 3D Hemispheric Crown Ambient Occlusion: darker inner/bottom canopy crevices, luminous sunlit upper shell
      const aoFloor = tier === 'near' ? float(0.38) : mix(float(0.45), float(0.70), localFoliageSoftness)
      const verticalAO = smoothstep(float(0.9), float(spec.heightM * 0.88), positionGeometry.y)
      const hemiDomeAO = smoothstep(float(-0.55), float(0.85), domeVecWorld.y).mul(0.60).add(crownRadialFrac.mul(0.40))
      const canopyAO = mix(
        aoFloor,
        float(1.24),
        verticalAO.mul(0.54).add(hemiDomeAO.mul(0.46)).clamp(0.0, 1.0)
      )
      // Per-instance micro hue & value variation (distinct individual trees inside groves)
      const instHue = tslNoise2D(crownSeedXZ.mul(0.19))
      const instVal = tslNoise2D(crownSeedXZ.mul(0.37).add(vec2(19.3, 7.1)))
      const groveHue = tslNoise2D(worldXZ().mul(0.028))
      const tipGrad = float(1.0).sub(uv().y)
      const tipCol = mix(color(spec.leafTipHex), color(spec.leafAltHex), instHue.mul(0.72).add(groveHue.mul(0.28)))
      const leafHeight = tipGrad.mul(0.58).add(instHue.mul(0.24)).add(0.18)
      const leafTint = mix(float(0.84), float(1.16), instVal).mul(REGION_PALETTE_UNIFORMS.uFoliageTint)
      const gradCol = mix(color(spec.leafBaseHex), tipCol, leafHeight).mul(leafTint)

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
        const fadeOut = float(1.0).sub(smoothstep(float(1450.0), float(FOREST_LOD_THRESHOLDS.farMaxM), dist))
        ditherMask = step(float(1.0).sub(ign), fadeIn).mul(step(ign, fadeOut))
      }

      const mipBoost =
        tier === 'near'
          ? float(1.06)
          : tier === 'mid'
            ? mix(float(1.12), float(1.56), smoothstep(float(120.0), float(480.0), dist))
            : float(1.72)

      let baseCol
      if (ext.leafMap && !(spec.rounded && tier !== 'near')) {
        ext.leafMap.colorSpace = THREE.SRGBColorSpace
        const sample = texture(ext.leafMap, uv())
        mat.opacityNode = sample.a.mul(mipBoost).clamp(0.0, 1.0).mul(ditherMask)
        // Avoid double-darkening already-pigmented foliage albedo maps: preserve authentic alpine emerald/sage
        const leafRgb = spec.weeping ? mix(sample.rgb, sample.rgb.div(sample.a.max(0.25)).min(1.0), float(0.6)) : sample.rgb
        const modulated = spec.isConifer
          ? mix(sample.rgb.mul(0.86), gradCol.mul(sample.rgb).mul(2.55), float(0.68))
          : gradCol.mul(leafRgb)
        baseCol = modulated.mul(canopyAO)
      } else if (spec.rounded) {
        const cUv = uv().sub(0.5)
        const clump = tslNoise2D(uv().mul(7.0).add(crownSeedXZ.mul(0.11)))
        const rDist = cUv.length().add(clump.sub(0.5).mul(0.16))
        mat.opacityNode = smoothstep(float(0.5), float(0.4), rDist).mul(ditherMask)
        baseCol = gradCol.mul(canopyAO).mul(mix(float(0.72), float(1.12), clump))
      } else {
        const cUv = uv().sub(0.5)
        const rDist = cUv.x.mul(cUv.x).mul(1.3).add(cUv.y.mul(cUv.y)).sqrt()
        mat.opacityNode = smoothstep(float(0.54), float(0.32), rDist).mul(ditherMask)
        baseCol = gradCol.mul(canopyAO)
      }

      // The horizon also draws maple and birch among the spruce. Their maps
      // and pigments both contain autumn colour, unlike the seasonal tree.js
      // crowns. Keep the card silhouette and use the fall pigment only in fall.
      if (tier === 'far' && (spec.id === 'autumn-maple' || spec.id === 'silver-birch')) {
        const summer = mix(color('#244323'), color('#4b7139'), leafHeight).mul(leafTint).mul(canopyAO)
        const fade = smoothstep(float(FOREST_LOD_THRESHOLDS.farFadeInStartM), float(FOREST_LOD_THRESHOLDS.farFadeInEndM), dist)
        baseCol = mix(baseCol, summer, fade.mul(float(1).sub(SEASON_UNIFORMS.uColour)))
      }

      // Cohesive 3D crown lighting identical across Near/Mid/Far so LOD handoffs are visually invisible!
      const sunDot = windDomeWorld.dot(this.uSunDir)
      const sunlitFac = smoothstep(float(-0.32), float(0.70), sunDot).mul(this.uDaylight)
      const topLitFac = smoothstep(float(-0.38), float(0.76), windDomeWorld.y)
      const shadowCoolTint = mix(color('#3d5446'), color('#5e7664'), localFoliageSoftness.mul(0.65))
      const crownShade = mix(
        shadowCoolTint,
        color('#fff8e4'),
        sunlitFac.mul(0.64).add(topLitFac.mul(0.36)).clamp(0.0, 1.0)
      )
      // Subtle wind-gust sunlit sheen rippling across upper/outer leaf faces
      const gustSheen = gustRipple
        .mul(sunlitFac)
        .mul(crownRadialFrac)
        .mul(tier === 'far' ? float(0.04) : float(0.115))
      baseCol = baseCol.mul(mix(vec3(1.0, 1.0, 1.0), crownShade, float(0.58))).mul(gustSheen.add(1.04))

      // Unified world-space snow math across ALL 3 LOD tiers (Near/Mid/Far):
      // Smoothly catches soft sunlit snow cushions on alpine upper boughs when terrain is snow-covered
      // while remaining 0.0 in summer biomes (uSnowCover == 0)!
      const boughUp = domeVecWorld.y
      const crownHeightFrac = positionGeometry.y.div(float(Math.max(1.0, spec.heightM))).clamp(0.0, 1.0)
      const snowCatchDir = spec.isConifer ? boughUp.max(crownHeightFrac.mul(0.66)) : boughUp
      const snowClump = tslNoise2D(worldXZ().mul(0.30).add(vec2(positionGeometry.y.mul(0.36), float(0.0))))
      const effectiveTreeSnow = smoothstep(float(0.04), float(0.28), this.uSnowCover)
        .mul(0.38)
        .add(this.uSnowCover.mul(0.62))
      const upSnow = smoothstep(float(0.10), float(0.66), snowCatchDir.add(snowClump.mul(0.24).sub(0.04)))
        .mul(smoothstep(float(1.8), float(spec.heightM * 0.78), positionGeometry.y).mul(0.58).add(0.42))
        .mul(effectiveTreeSnow)
        .mul(spec.snowRetention)
        .clamp(0.0, 0.54)
      const snowShaded = mix(color('#cfe0f2'), color('#f5f9ff'), sunlitFac.mul(0.62).add(topLitFac.mul(0.38)))
      // Atmosphere applies distance and height fog to the lit crown. Mixing sky
      // into albedo first lights the haze twice and bleaches the horizon cards.
      mat.colorNode = mix(baseCol, snowShaded, upSnow)

      // Dual-lobe sun-aligned subsurface back-scattering:
      // broad thin-leaf wrap scatter + tight golden rim glow through backlit outer boughs!
      const viewDir = cameraPosition.sub(positionWorld).normalize()
      const backCos = viewDir.negate().dot(this.uSunDir).clamp(0.0, 1.0)
      const backBroad = pow(backCos, float(2.2)).mul(0.55)
      const backRim = pow(backCos, float(6.0)).mul(0.85)
      const outerCrown = smoothstep(float(-0.18), float(0.86), windDomeWorld.y.add(tipGrad.mul(0.44)).add(crownRadialFrac.mul(0.28)))
      const sssGlow = backBroad
        .add(backRim)
        .mul(outerCrown)
        .mul(float(1.0).sub(upSnow.mul(0.82)))
        .mul(this.uDaylight)
        .mul(float(spec.translucencyWeight))
      // A distant card represents an entire crown, not one translucent leaf.
      const scatter = tier === 'far' ? baseCol : color(spec.translucencyHex).rgb.mul(0.68)
      const transmitted = scatter.mul(this.uSunColor.rgb).mul(sssGlow)
      // Native near/mid cards also lose the sky on downward normals. Leave
      // the atmospheric far impostor and its single fog pass unchanged.
      const bounce = topLitFac.oneMinus().mul(sunlitFac.oneMinus()).mul(this.uDaylight).mul(0.24)
      mat.emissiveNode = tier === 'far' ? transmitted : transmitted.add(baseCol.mul(bounce))

      if (tier === 'near') {
        mat.positionNode = windSwayed
      } else if (tier === 'far') {
        // positionLocal already includes the instance transform. Keep its height and
        // tapered half-width, rotating only the horizontal axis around the trunk.
        const pivot = crownInstanceMatrix.mul(vec4(0, 0, 0, 1)).xz
        const eye = cameraPosition.xz.sub(crownOriginWorld.xz)
        const right = vec2(eye.y, eye.x.negate()).div(eye.length().max(0.001))
        const width = positionLocal.xz.sub(pivot).length().mul(uv().x.sub(0.5).sign())
        const point = pivot.add(right.mul(width))
        mat.positionNode = vec3(point.x, positionLocal.y, point.y)
      }

      return mat
    }

    const nearCanopyMat = makeCanopyMaterial('near')
    const midCanopyMat = makeCanopyMaterial('mid')
    const farCanopyMat = makeCanopyMaterial('far')

    // Shadow-only leaf cards that shrink into the crown centre at the edge of the shadow box.
    const shadowProxyMat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.28 })
    const proxyUv = uv().sub(0.5)
    const proxyAlpha = ext.leafMap
      ? texture(ext.leafMap, uv()).a
      : smoothstep(float(0.54), float(0.32), proxyUv.x.mul(proxyUv.x).mul(1.3).add(proxyUv.y.mul(proxyUv.y)).sqrt())
    shadowProxyMat.colorNode = vec4(vec3(0.0, 0.0, 0.0), proxyAlpha)
    const instanceMatrix = referenceAttribute('instanceMatrix', 'mat4') as unknown as THREE.Node<'mat4'>
    const crownLocal = instanceMatrix
      .mul(vec4(float(0.0), float(spec.heightM * (spec.isConifer ? 0.5 : 0.64)), float(0.0), float(1.0)))
      .xyz
    const fromBox = modelWorldMatrix.mul(vec4(crownLocal, float(1.0))).xz.sub(this.uShadowTrack.xy)
    const alongDist = fromBox.dot(this.uShadowTrack.zw).abs()
    const sideDist = fromBox.x.mul(this.uShadowTrack.w).sub(fromBox.y.mul(this.uShadowTrack.z)).abs()
    const sideFade = smoothstep(
      float(FOREST_LOD_THRESHOLDS.shadowSideFadeStartM),
      float(FOREST_LOD_THRESHOLDS.shadowSideFadeEndM),
      sideDist
    )
    const alongFade = smoothstep(
      float(FOREST_LOD_THRESHOLDS.shadowAlongFadeStartM),
      float(FOREST_LOD_THRESHOLDS.shadowAlongFadeEndM),
      alongDist
    )
    shadowProxyMat.castShadowPositionNode = mix(
      crownLocal,
      windSwayed,
      float(1.0).sub(sideFade).mul(float(1.0).sub(alongFade))
    )

    const midBarkMat = new THREE.MeshStandardNodeMaterial({
      color: spec.barkHex,
      roughness: 0.90,
      metalness: 0.0,
      alphaTest: 0.48
    })
    const midRootAO = mix(float(0.42), float(1.0), smoothstep(float(0.0), float(3.0), positionGeometry.y))
    if (ext.barkMap && !spec.rounded) {
      midBarkMat.colorNode = texture(ext.barkMap, uv()).rgb.mul(midRootAO)
    } else {
      midBarkMat.colorNode = color(spec.barkHex).rgb.mul(midRootAO)
    }
    const mDist = positionWorld.xz.sub(this.uFocusPos.xz).length()
    const mIgn = tslScreenIgn()
    const mIn = smoothstep(float(FOREST_LOD_THRESHOLDS.midFadeInStartM), float(FOREST_LOD_THRESHOLDS.midFadeInEndM), mDist)
    const mOut = float(1.0).sub(smoothstep(float(FOREST_LOD_THRESHOLDS.midFadeOutStartM), float(FOREST_LOD_THRESHOLDS.midFadeOutEndM), mDist))
    midBarkMat.opacityNode = step(float(1.0).sub(mIgn), mIn).mul(step(mIgn, mOut))

    // From above, one upright card per tree that faces the sun.
    const fromAboveMat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.28 })
    fromAboveMat.colorNode = vec4(vec3(0.0, 0.0, 0.0), proxyAlpha)
    const stem = instanceMatrix.mul(vec4(0, 0, 0, 1)).xz
    const acrossSun = vec2(this.uSunDir.z, this.uSunDir.x.negate()).div(this.uSunDir.xz.length().max(0.001))
    const cardPoint = stem.add(acrossSun.mul(positionLocal.xz.sub(stem).length().mul(uv().x.sub(0.5).sign())))
    fromAboveMat.castShadowPositionNode = vec3(cardPoint.x, positionLocal.y, cardPoint.y)

    ownedMats.push(nearBarkMat, nearCanopyMat, midBarkMat, midCanopyMat, farCanopyMat, shadowProxyMat, fromAboveMat)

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

    const shadowProxy = makeInst(`ForestShadowProxy_${spec.id}`, midCanopyGeom, shadowProxyMat, MAX_SHADOW_PROXY, true, false)
    shadowProxy.layers.set(CSM_SHADOW_ONLY_LAYER)
    const fromAbove = makeInst(`ForestFromAbove_${spec.id}`, farGeom, fromAboveMat, MAX_FROM_ABOVE, true, false)
    fromAbove.layers.set(CSM_FROM_ABOVE_LAYER)

    return {
      spec,
      shadowProxy,
      fromAbove,
      nearTrunk: makeInst(`ForestNearTrunk_${spec.id}`, ext.trunkGeom, nearBarkMat, MAX_NEAR_UNSHADOW, false, true),
      nearUnshadowCanopy: makeInst(`ForestNearCanopy_${spec.id}`, ext.canopyGeom, nearCanopyMat, MAX_NEAR_UNSHADOW, false, true),
      midTrunk: makeInst(`ForestMidTrunk_${spec.id}`, midTrunkGeom, midBarkMat, MAX_MID, false, false),
      midCanopy: makeInst(`ForestMidCanopy_${spec.id}`, midCanopyGeom, midCanopyMat, MAX_MID, false, false),
      farImpostor: makeInst(`ForestFarImp_${spec.id}`, farGeom, farCanopyMat, MAX_FAR, false, false),
      ownedGeoms,
      ownedMats,
      ownedTextures
    }
  }

  private speciesProfile(pool: SpeciesPool, spIdx: number): CanopyProfile {
    const treeJsGeoms = this.treeJsHandled[spIdx] ? this.treeJs?.geometries(spIdx) : null
    return canopyProfileOf(treeJsGeoms ?? [pool.nearUnshadowCanopy.geometry, pool.nearTrunk.geometry, pool.midCanopy.geometry])
  }

  /**
   * Largest fraction `f <= maxFrac` of the boom from `target` to `eye` (local space) whose point keeps `clearM` from
   * every placed tree's height-binned trunk/canopy radius, never shortening the boom below `minBoomM`.
   * Returns `maxFrac` unchanged when no clear point exists on the boom.
   */
  public clearBoomFraction(eye: THREE.Vector3, target: THREE.Vector3, maxFrac: number, clearM: number, minBoomM: number): number {
    const boomX = eye.x - target.x
    const boomY = eye.y - target.y
    const boomZ = eye.z - target.z
    const boomLen = Math.hypot(boomX, boomY, boomZ)
    if (boomLen <= minBoomM) return maxFrac
    const minFrac = minBoomM / boomLen
    const ox = this.spline.originOffset.x
    const oz = this.spline.originOffset.z
    const midX = target.x + boomX * 0.5 + ox
    const midZ = target.z + boomZ * 0.5 + oz
    const reach = boomLen * 0.5 + clearM + 40

    const profiles = (this.canopyProfiles ??= this.poolList.map((p, i) => this.speciesProfile(p, i)))
    const near: { x: number; y: number; z: number; sH: number; sY: number; p: CanopyProfile }[] = []
    const horizLenSq = Math.max(1e-6, boomX * boomX + boomZ * boomZ)
    for (const slice of this.sliceCache.values()) {
      for (const bucket of slice.buckets) {
        if (bucket.count === 0) continue
        if (Math.hypot(bucket.sphereWX - midX, bucket.sphereWZ - midZ) > bucket.sphereRadius + reach) continue
        const xyz = bucket.worldXYZ
        const basis = bucket.basis9
        for (let i = 0; i < bucket.count; i++) {
          const tx = xyz[i * 3] - ox
          const tz = xyz[i * 3 + 2] - oz
          const spIdx = bucket.speciesIdx[i]
          const prof = profiles[spIdx]
          const sH = this.treeJsHandled[spIdx] ? basis[i * 9 + 4] : Math.hypot(basis[i * 9], basis[i * 9 + 2])
          const segT = THREE.MathUtils.clamp(((tx - target.x) * boomX + (tz - target.z) * boomZ) / horizLenSq, 0, 1)
          if (Math.hypot(target.x + boomX * segT - tx, target.z + boomZ * segT - tz) > prof.maxR * sH + clearM) continue
          near.push({ x: tx, y: xyz[i * 3 + 1], z: tz, sH, sY: basis[i * 9 + 4], p: prof })
        }
      }
    }
    if (near.length === 0) return maxFrac

    const isClear = (px: number, py: number, pz: number) => {
      for (const t of near) {
        const lo = (py - clearM - t.y) / t.sY - t.p.minY
        const hi = (py + clearM - t.y) / t.sY - t.p.minY
        const b0 = Math.max(0, Math.floor(lo / t.p.binH))
        const b1 = Math.min(t.p.radii.length - 1, Math.floor(hi / t.p.binH))
        if (b0 > b1) continue
        let r = 0
        for (let k = b0; k <= b1; k++) r = Math.max(r, t.p.radii[k])
        if (Math.hypot(px - t.x, pz - t.z) <= r * t.sH + clearM) return false
      }
      return true
    }
    const stepFrac = 0.25 / boomLen
    for (let f = maxFrac; f > minFrac; f -= stepFrac) {
      if (isClear(target.x + boomX * f, target.y + boomY * f, target.z + boomZ * f)) return f
    }
    return maxFrac
  }

  public applyOriginShift(delta: THREE.Vector3): void {
    this.group.position.sub(delta)
    this.uFocusPos.value.sub(delta)
    this.uShadowTrack.value.x -= delta.x
    this.uShadowTrack.value.y -= delta.z
    this.lastPackCamPos.sub(delta)
    this.needsRepack = true
  }

  public getStats(): ForestLodStats {
    return { ...this.stats }
  }

  /** The tree shadow box in scene space: its centre on the track and the track direction there. */
  public getShadowBox(): { x: number; z: number; dirX: number; dirZ: number } {
    const t = this.uShadowTrack.value
    return { x: t.x, z: t.y, dirX: t.z, dirZ: t.w }
  }

  public async prepareTreeJsForWarmup(
    renderer: THREE.WebGPURenderer,
    scene: THREE.Scene,
    camera: THREE.Camera
  ): Promise<void> {
    await this.treeJs?.prepareDetailLevelsForWarmup(renderer, scene, camera)
  }

  /**
   * Temporarily mark all 6 tree species' Near/Shadow/Mid/Far InstancedMeshes visible (count >= 1)
   * during Engine boot warmup so every species' WebGPU + CSM shadow pipeline compiles ONCE at boot!
   */
  public forceAllSpeciesVisibleForWarmup(): void {
    for (let i = 0; i < this.poolList.length; i++) {
      const p = this.poolList[i]
      for (const im of [p.shadowProxy, p.fromAbove, p.nearTrunk, p.nearUnshadowCanopy, p.midCanopy, p.farImpostor, ...(p.spec.isConifer ? [] : [p.midTrunk])]) {
        if (im.count === 0) im.count = 1
        im.visible = true
      }
    }
    this.needsRepack = true
  }

  /**
   * Automated Ground-Contact Audit across ALL active Near, Mid, and Far tree instances:
   * Verifies every single placed tree sits strictly inside rendered terrain ring bounds
   * (inside the active forest radius and Ring 0/1/2 mesh coverage) and is embedded into
   * the rendered triangle underneath it (`placedY <= renderedTerrainY + 0.02m`).
   */
  public auditGroundContact(): GroundContactAudit {
    const focusWX = this.uFocusPos.value.x + this.spline.originOffset.x
    const focusWZ = this.uFocusPos.value.z + this.spline.originOffset.z
    const maxRadiusSq = (FOREST_LOD_THRESHOLDS.farMaxM + 0.5) ** 2
    const farSpawnMaxSq = FOREST_SPAWN_MAX_RADIUS_M ** 2
    const nearMaxSq = FOREST_LOD_THRESHOLDS.nearFadeOutEndM ** 2
    const midMinSq = (FOREST_LOD_THRESHOLDS.midFadeInStartM - 10) ** 2
    const midMaxSq = FOREST_LOD_THRESHOLDS.midFadeOutEndM ** 2
    const farMinSq = (FOREST_LOD_THRESHOLDS.farFadeInStartM - 15) ** 2

    let floatingTreeCount = 0
    let outOfTerrainBoundsTrees = 0
    let maxPositiveGap = 0
    let nearChecked = 0
    let midChecked = 0
    let farChecked = 0
    let checkedTrees = 0

    for (const slice of this.sliceCache.values()) {
      for (let b = 0; b < BUCKETS_PER_SLICE; b++) {
        const bucket = slice.buckets[b]
        const wxyz = bucket.worldXYZ
        for (let i = 0; i < bucket.count; i++) {
          const off = i * 3
          const wx = wxyz[off]
          const placedY = wxyz[off + 1]
          const wz = wxyz[off + 2]
          const dx = wx - focusWX
          const dz = wz - focusWZ
          const distSq = dx * dx + dz * dz
          if (distSq > farSpawnMaxSq) continue

          checkedTrees++
          if (distSq <= nearMaxSq) nearChecked++
          if (distSq >= midMinSq && distSq <= midMaxSq) midChecked++
          if (distSq >= farMinSq) farChecked++

          const ground = this.surface.sampleRenderedTerrainHeight(wx, wz)
          if (!ground.inBounds || distSq > maxRadiusSq) {
            outOfTerrainBoundsTrees++
          }

          let gap = placedY - ground.y
          if (gap > 0.02) {
            const kitY = stationKitLandAt(
              this.surface.evaluateWorldSurface(wx, wz).nearestS,
              wx,
              wz,
              this.surface.getStopWorldPos()
            )
            if (kitY !== null) gap = placedY - Math.max(ground.y, kitY)
          }
          if (gap > maxPositiveGap) maxPositiveGap = gap
          if (gap > 0.02) {
            floatingTreeCount++
          }
        }
      }
    }

    return {
      floatingTreeCount,
      outOfTerrainBoundsTrees,
      maxTreeGapM: Math.round(maxPositiveGap * 1000) / 1000,
      checkedTrees,
      byTier: { near: nearChecked, mid: midChecked, far: farChecked }
    }
  }

  public rebuildAround(trainS: number, focusPos: THREE.Vector3, camera?: THREE.Camera): void {
    finishSteps(this.rebuildSteps(trainS, focusPos, camera))
  }

  /** Slices that still wait for their trees. */
  public get pending(): boolean {
    return this.pendingSliceQueue.length > 0 || this.sliceWork !== null
  }

  public *rebuildSteps(trainS: number, focusPos: THREE.Vector3, camera?: THREE.Camera): Steps {
    this.sliceWork = null
    this.group.position.set(0, 0, 0)
    this.uFocusPos.value.copy(focusPos)
    this.sliceCache.clear()
    this.treeJs?.clear()
    this.pendingSliceQueue.length = 0
    this.staleSlices.clear()
    this.builtUpVersion = stationKitBuiltUpVersion()
    this.housesVersion = legHousesVersion()
    this.roadVersion = roadClearanceVersion()
    this.indexKitTrees()
    this.lastCenterSlice = Math.floor(trainS / TREE_SLICE_STEP_M)
    this.surface.ensureCacheAround(trainS)

    const [minSlice, maxSlice] = this.sliceWindow(this.lastCenterSlice)
    for (const sl of this.wantedSlices(minSlice, maxSlice, this.lastCenterSlice)) {
      this.storeSlice(sl, yield* this.buildSlice(sl))
      yield
    }
    this.updateShadowBox(trainS, camera)
    this.needsRepack = true
    this.packVisibleInstances(focusPos, camera)
  }

  public update(
    trainS: number,
    elapsed: number,
    snowCover: number,
    focusPos: THREE.Vector3,
    _skyHorizon: THREE.Color,
    sunDir?: THREE.Vector3,
    sunColor?: THREE.Color,
    daylightFactor?: number,
    camera?: THREE.Camera,
    sliceMs = 3
  ): void {
    this.uWindTime.value = elapsed
    this.uSnowCover.value = snowCover
    this.uFocusPos.value.copy(focusPos)
    if (sunDir) this.uSunDir.value.copy(sunDir).normalize()
    if (sunColor) this.uSunColor.value.copy(sunColor)
    if (typeof daylightFactor === 'number') this.uDaylight.value = daylightFactor
    this.updateShadowBox(trainS, camera)

    const centerSlice = Math.floor(trainS / TREE_SLICE_STEP_M)
    const builtVersion = stationKitBuiltUpVersion(), housesVersion = legHousesVersion(), roadVersion = roadClearanceVersion()
    if (builtVersion !== this.builtUpVersion || housesVersion !== this.housesVersion || roadVersion !== this.roadVersion) {
      const housesChanged = housesVersion !== this.housesVersion
      const roadsChanged = roadVersion !== this.roadVersion
      const changedStops = builtVersion !== this.builtUpVersion ? stationKitBuiltUpChangedStops(this.builtUpVersion) : []
      this.housesVersion = housesVersion
      this.builtUpVersion = builtVersion
      this.roadVersion = roadVersion
      this.indexKitTrees()
      this.requeueSliceWork()
      for (const [sl, slice] of this.sliceCache) {
        if (this.staleSlices.has(sl)) continue
        const sStart = sliceNumber(sl) * TREE_SLICE_STEP_M
        const kitAffected =
          changedStops === null
            ? Boolean(nearestStationKit(sStart, BUILT_UP_REACH_M))
            : changedStops.some((stopS) => Math.abs(sStart - stopS) <= BUILT_UP_REACH_M)
        const housesAffected =
          housesChanged && (Boolean(slice.hadLegHouses) || legHousesNear(sStart, sStart + TREE_SLICE_STEP_M) !== null)
        if (kitAffected || housesAffected || roadsChanged) {
          this.staleSlices.add(sl)
          this.pendingSliceQueue.push(sl)
        }
      }
    }
    if (centerSlice !== this.lastCenterSlice) {
      this.lastCenterSlice = centerSlice
      const inWork = this.sliceWork?.sl
      this.surface.ensureCacheAround(trainS)
      const [minSlice, maxSlice] = this.sliceWindow(centerSlice)
      const wanted = this.wantedSlices(minSlice, maxSlice, centerSlice)
      for (const [key, slice] of this.sliceCache) {
        const sl = sliceNumber(key)
        if (!wanted.has(key) && ((sl >= minSlice && !this.onOtherArm(key)) || !this.sliceReachesFocus(slice, focusPos, centerSlice - sl))) {
          this.dropSlice(key)
          this.needsRepack = true
        }
      }
      // Enqueue missing slices nearest-first so foreground fills immediately
      this.pendingSliceQueue.length = 0
      for (const sl of wanted) {
        if (sl !== inWork && (!this.sliceCache.has(sl) || this.staleSlices.has(sl))) {
          this.pendingSliceQueue.push(sl)
        }
      }
      if (this.pendingSliceQueue.length > 1) {
        this.pendingSliceQueue.sort((a, b) => Math.abs(sliceNumber(a) - centerSlice) - Math.abs(sliceNumber(b) - centerSlice))
      }
    }

    // One slice at a time. Beside a mapped shore a slice takes many frames of `sliceMs`.
    if (!this.sliceWork && this.pendingSliceQueue.length > 0) {
      const nextSl = this.pendingSliceQueue.shift()!
      if (!this.sliceCache.has(nextSl) || this.staleSlices.delete(nextSl)) this.sliceWork = { sl: nextSl, steps: this.buildSlice(nextSl) }
    }
    if (this.sliceWork) {
      const end = performance.now() + sliceMs, { sl, steps } = this.sliceWork
      do {
        const r = steps.next()
        this.stepsDone++
        if (!r.done) continue
        this.storeSlice(sl, r.value)
        this.needsRepack = true
        this.sliceWork = null
      } while (this.sliceWork && performance.now() < end)
    }

    if (this.fromAboveM !== this.lastFromAboveM) {
      this.lastFromAboveM = this.fromAboveM
      this.needsRepack = true
    }

    // Re-pack frustum-visible tree instances whenever slices change or camera moves/rotates noticeably
    if (!this.needsRepack && camera) {
      camera.getWorldDirection(this.tmpCamDir)
      const camMovedSq = camera.position.distanceToSquared(this.lastPackCamPos)
      const camDirDot = this.tmpCamDir.dot(this.lastPackCamDir)
      if (camMovedSq > 6.25 || camDirDot < 0.9992) {
        this.needsRepack = true
      }
    }
    if (Math.abs(this.shadowCenterS - this.lastPackShadowCenterS) > 1.5) {
      this.needsShadowRepack = true
    }

    if (this.needsRepack) {
      this.needsShadowRepack = false
      this.packVisibleInstances(focusPos, camera)
    } else if (this.needsShadowRepack) {
      this.needsShadowRepack = false
      this.packShadowProxiesOnly()
    }
    // Use the same cached placements for both renderers, including trees just outside the frustum.
    const shade = groundShadeBySurface.get(this.surface)
    const eye = camera ? this.tmpCamWorldPos : focusPos
    const origin = this.spline.originOffset
    if (shade?.begin(eye.x, eye.z, origin.x, origin.z, this.group.visible)) {
      for (const slice of this.sliceCache.values()) {
        for (let b = 0; b < DETAIL_BUCKETS; b++) {
          const { count, worldXYZ, speciesIdx, basis9 } = slice.buckets[b]
          for (let i = 0; i < count; i++) {
            shade.stamp(worldXYZ[3 * i], worldXYZ[3 * i + 2], SPECIES_LIST[speciesIdx[i]].radiusM * basis9[9 * i + 4])
          }
        }
      }
    }
    if (this.treeJs) {
      if (this.treeJs.syncOrigin()) {
        this.treeJs.clear()
        for (const [sl, slice] of this.sliceCache) this.treeJs.setSlice(sl, slice.buckets.slice(0, DETAIL_BUCKETS))
      }
      this.treeJs.update(this.leaves, snowCover, elapsed, camera)
    }
  }

  /** Writes the track point (scene xz) and its ground direction at `s` into `out` as (x, z, dirX, dirZ). */
  private sampleTrack(s: number, out: THREE.Vector4): THREE.Vector4 {
    const a = this.spline.sampleWorldPosition(s - 1, this.tmpTrackA)
    const b = this.spline.sampleWorldPosition(s + 1, this.tmpTrackB)
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1
    return out.set(
      (a.x + b.x) * 0.5 - this.spline.originOffset.x,
      (a.z + b.z) * 0.5 - this.spline.originOffset.z,
      (b.x - a.x) / len,
      (b.z - a.z) / len
    )
  }

  private updateShadowBox(trainS: number, camera?: THREE.Camera): void {
    const track = this.sampleTrack(trainS, this.uShadowTrack.value)
    this.shadowCenterS = 0
    if (!camera) return

    camera.getWorldDirection(this.tmpCamDir)
    const dirAlong = this.tmpCamDir.x * track.z + this.tmpCamDir.z * track.w
    const dirSide = this.tmpCamDir.x * track.w - this.tmpCamDir.z * track.z
    const cx = camera.position.x - track.x
    const cz = camera.position.z - track.y
    const camAlong = cx * track.z + cz * track.w
    const camSide = cx * track.w - cz * track.z
    // An outside camera centres the box where its view meets the track, so a zoom does not move the box.
    const lookAhead = FOREST_LOD_THRESHOLDS.shadowLookAheadM
    const side = Math.abs(camSide)
    const toTrack = camSide * dirSide < 0 ? Math.min(side / Math.abs(dirSide), lookAhead + 4 * side) : lookAhead
    const outside = THREE.MathUtils.smoothstep(side, 2.5, 6)
    this.shadowCenterS = camAlong + THREE.MathUtils.lerp(lookAhead, toTrack, outside) * dirAlong
    this.sampleTrack(trainS + this.shadowCenterS, track)
  }

  /** Past a switch, the arm that the train does not take still lies close beside it. */
  private onOtherArm(key: number): boolean {
    const route = this.spline.portland
    return Boolean(route) && sliceNumber(key) >= Math.floor(route!.forkS / TREE_SLICE_STEP_M) && (key > NORTH_SLICE / 2) !== (route!.leg === 'north')
  }

  private sliceReachesFocus(slice: CachedTreeSlice, focusPos: THREE.Vector3, slicesBehind: number): boolean {
    if (slicesBehind > MAX_RETAINED_SLICES_BEHIND) return false
    const keepSq = (FOREST_SPAWN_MAX_RADIUS_M + TREE_SLICE_STEP_M) ** 2
    const fx = focusPos.x + this.spline.originOffset.x
    const fz = focusPos.z + this.spline.originOffset.z
    for (const bucket of slice.buckets) {
      const xyz = bucket.worldXYZ
      for (let i = 0; i < bucket.count; i++) {
        const dx = xyz[i * 3] - fx
        const dz = xyz[i * 3 + 2] - fz
        if (dx * dx + dz * dz <= keepSq) return true
      }
    }
    return false
  }

  private indexKitTrees(): void {
    this.kitTreesBySlice = new Map()
    this.legTreesBySlice = new Map()
    const put = (into: Map<number, number[]>, t: Float64Array) => {
      for (let i = 0; i + 3 < t.length; i += 4) {
        const sl = Math.floor(t[i + 2] / TREE_SLICE_STEP_M), list = into.get(sl)
        if (list) list.push(t[i], t[i + 1], t[i + 3])
        else into.set(sl, [t[i], t[i + 1], t[i + 3]])
      }
    }
    const kit = stationKitTrees()
    if (kit) put(this.kitTreesBySlice, kit)
    for (const t of legTrees()) put(this.legTreesBySlice, t)
  }

  public stepsDone = 0
  private sliceWork: { sl: number; steps: Steps<CachedTreeSlice> } | null = null

  private requeueSliceWork(): void {
    if (!this.sliceWork) return
    this.pendingSliceQueue.unshift(this.sliceWork.sl)
    if (this.sliceCache.has(this.sliceWork.sl)) this.staleSlices.add(this.sliceWork.sl)
    this.sliceWork = null
  }

  private *buildSlice(key: number): Steps<CachedTreeSlice> {
    const route = this.spline.portland, sl = sliceNumber(key)
    if (!route) return yield* this.plantSlice(sl)
    const leg = key !== sl ? 'north' : route.nearFork() ? 'west' : route.leg
    const steps = this.plantSlice(sl)
    for (;;) {
      const next = route.onLeg(leg, () => steps.next())
      if (next.done) return next.value
      yield
    }
  }

  private *plantSlice(sl: number): Steps<CachedTreeSlice> {
    const route = this.spline.portland
    const sStart = sl * TREE_SLICE_STEP_M, seed = sceneryIndex(sl, TREE_SLICE_STEP_M)
    const sMid = sStart + TREE_SLICE_STEP_M * 0.5
    // The Portland line shares numeric distances with Providence. Only South Station belongs to both routes.
    const usesKit = !route || (route.leg === 'west' && nearestStationKit(sMid, STATION_KIT_LOAD_M)?.id === 'boston-south')
    // River beds continue through the land-cover fade at stops. The Portland
    // branch shares route distances with another line, so only use its world masks.
    const inRiver = (x: number, z: number, s: number, lat: number, checkedRiver = false) =>
      insideLegWater(x, z) ||
      (!route && !checkedRiver && (riverSpot(s, lat)?.out ?? Infinity) < RIVER_BARE_M)
    const biomeMid = sampleBiomeAt(sMid)
    const regionMidW = sampleRegionWeights(sMid)
    const framingMid = sampleRegionFraming(regionMidW)
    // Neither procedural forests nor mapped street rows grow above the tree line.
    const treeless = biomeMid.primary.treeDensity === 0 || (!route && davisTundra(sMid) === 1)
    const candidates = treeless ? 0 : Math.round(
      370 * biomeMid.primary.treeDensity * sampleRegionScalar(regionMidW, 'treeDensityScale')
    )
    const legLookup = getLegAtDistance(sMid)
    const segIdx = legLookup.segIndex
    const leg = legLookup.leg
    const crS = getSegmentLevelCrossingS(segIdx)
    const signalSites = signalClearanceSitesInRange(
      sStart - TRACK_CLEAR_M.signalAlongClearM,
      sStart + TREE_SLICE_STEP_M + TRACK_CLEAR_M.signalAlongClearM
    )

    const legHouses = legHousesNear(sStart, sStart + TREE_SLICE_STEP_M)

    // Pre-sample spline 31 times (every 2m) along this 60m slice -> 12x fewer spline allocations!
    const KNOTS = 30
    const knotStep = TREE_SLICE_STEP_M / KNOTS
    const kWX = new Float64Array(KNOTS + 1)
    const kWZ = new Float64Array(KNOTS + 1)
    const kRX = new Float32Array(KNOTS + 1)
    const kRZ = new Float32Array(KNOTS + 1)
    const kCurv = new Float32Array(KNOTS + 1)
    const kViad = new Float32Array(KNOTS + 1)
    const kTun = new Float32Array(KNOTS + 1)
    const kShed = new Float32Array(KNOTS + 1)
    const kStat = new Float32Array(KNOTS + 1)
    for (let k = 0; k <= KNOTS; k++) {
      const smp = this.spline.sampleLocal(sStart + k * knotStep)
      kWX[k] = smp.worldPos.x
      kWZ[k] = smp.worldPos.z
      kRX[k] = smp.flatRight.x
      kRZ[k] = smp.flatRight.z
      kCurv[k] = smp.curvature
      kViad[k] = smp.viaductFactor
      kTun[k] = smp.tunnelFactor
      kShed[k] = smp.snowShedFactor
      kStat[k] = smp.stationFactor
    }

    const bSpecies: number[][] = Array.from({ length: BUCKETS_PER_SLICE }, () => [])
    const bWorldXYZ: number[][] = Array.from({ length: BUCKETS_PER_SLICE }, () => [])
    const bBasis9: number[][] = Array.from({ length: BUCKETS_PER_SLICE }, () => [])

    const extraFarCandidates = Math.round(candidates * framingMid.farCanopyRatio)
    const fgCandidates = framingMid.framingStrength > 0.001 ? Math.round(candidates * framingMid.foregroundDensityBoost) : 0
    const farEndIdx = candidates + extraFarCandidates
    // Append a separate seed range so foreground, clearing and signal positions
    // never change when the outer band is tuned.
    const horizonStart = farEndIdx + fgCandidates
    const totalCandidates = horizonStart + extraFarCandidates
    const framedActive = framingMid.framingStrength > 0.001
    const farMinLat = framedActive ? FAR_FILL_FRAMED_MIN_LATERAL_M : FAR_FILL_BASE_MIN_LATERAL_M
    const farSpan = framedActive ? FAR_FILL_FRAMED_SPAN_M : FAR_FILL_BASE_SPAN_M

    for (let i = 0; i < totalCandidates; i++) {
      if (i % 4 === 3) yield
      const horizon = i >= horizonStart
      const isFarFill = (i >= candidates && i < farEndIdx) || horizon
      const isForegroundPass = i >= farEndIdx && !horizon
      const r1 = hash2D(seed * 3.17 + i * 0.73, 1.91)
      const r2 = hash2D(seed * 5.71 + i * 1.13, 4.33)
      const r3 = hash2D(seed * 2.31 + i * 1.97, 8.71)
      const r4 = hash2D(seed * 7.13 + i * 0.41, 13.17)
      const rSp = hash2D(seed * 11.3 + i * 2.17, 5.13)
      const rClear = hash2D(seed * 4.91 + i * 1.63, 17.53)

      const s = sStart + r1 * TREE_SLICE_STEP_M
      if (isTerminusReturnS(s)) continue
      const side: -1 | 1 = r2 < 0.5 ? -1 : 1
      const minLat = side > 0 ? 16.5 : 13.0
      const tallMinLat = side > 0 ? TRACK_CLEAR_M.tallRightMinM : TRACK_CLEAR_M.tallLeftMinM
      const lateral = horizon
        ? side * (farMinLat + farSpan + r3 * (framedActive ? 940 : 780))
        : isForegroundPass
          ? side * (tallMinLat + Math.pow(r3, 1.32) * FOREGROUND_BAND_SPAN_M)
          : isFarFill
            ? side * (farMinLat + Math.pow(r3, framedActive ? 1.12 : 1.15) * farSpan)
            : side * (minLat + Math.pow(r3, 1.55) * 504.0)

      if (horizon && r3 > 0.8 && rClear > (1 - r3) * 5) continue

      const at = sceneryS(s)
      const grove =
        0.56 +
        0.26 * Math.sin(at * 0.011 + lateral * 0.017) +
        0.18 * Math.cos(at * 0.023 - lateral * 0.029)
      if (!isForegroundPass && r4 > grove + (isFarFill && framedActive ? 0.36 : 0.28)) continue
      if (isForegroundPass && r4 > grove + 0.34) continue

      const fIdx = r1 * KNOTS
      const k0 = Math.min(KNOTS - 1, Math.floor(fIdx))
      const kt = fIdx - k0
      const curvature = kCurv[k0] + (kCurv[k0 + 1] - kCurv[k0]) * kt
      const viaductFactor = kViad[k0] + (kViad[k0 + 1] - kViad[k0]) * kt
      const tunnelFactor = kTun[k0] + (kTun[k0 + 1] - kTun[k0]) * kt
      const snowShedFactor = kShed[k0] + (kShed[k0 + 1] - kShed[k0]) * kt
      const stationFactor = kStat[k0] + (kStat[k0 + 1] - kStat[k0]) * kt

      const platLat = lateral * -getStationPlatformSideAtS(s)
      if (
        !isTreeClearOfCorridor({
          s,
          lateralM: lateral,
          platLatM: platLat,
          isTallFraming: isForegroundPass,
          isFarFill,
          viaductFactor,
          tunnelFactor,
          snowShedFactor,
          stationFactor,
          levelCrossingS: crS,
          signalSites
        })
      ) {
        continue
      }

      const lw = sampleLandformWeights(s, Math.max(-220, Math.min(220, lateral)))
      const settle = sampleSettlementDensity(s)
      if (settle.zone === 'approach' && Math.abs(lateral) < 58 && r4 > 0.24) continue
      if (settle.zone === 'outskirts' && Math.abs(lateral) < 32 && r4 > 0.58) continue

      const bridgeApproachFactor = framedActive ? computeBridgeApproachFactor(s - leg.startS, leg.viaductRangeInLeg) : 0
      const preClearing = framedActive
        ? evaluateScenicClearing({
            s,
            lateralM: lateral,
            curvature,
            viaductFactor,
            bridgeApproachFactor,
            stationFactor,
            settlementZone: settle.zone,
            landform: lw,
            relElevM: null,
            aboveWaterM: null,
            clearingBias: framingMid.clearingBias
          })
        : { openness: 0, reason: 'none' as const }

      // Open scenic breathing windows (呼吸口) in the foreground corridor without balding distant hillsides
      if (framedActive && preClearing.openness > 0.08) {
        if (isForegroundPass && rClear > 1 - preClearing.openness * 0.94) continue
        if (!isForegroundPass && !isFarFill && Math.abs(lateral) < 58 && rClear > 1 - preClearing.openness * 0.82) continue
      }

      const landformTreeAffinity =
        lw.woodland * 1.18 +
        lw.riverForest * 1.24 +
        lw.mountain * 0.86 +
        lw.coast * 0.72 +
        lw.marsh * 0.42 +
        lw.steppe * 0.18
      const affinityBoost = isFarFill && framedActive ? 0.2 : 0.12
      if (r4 > landformTreeAffinity + affinityBoost) continue

      const baseWX = kWX[k0] + (kWX[k0 + 1] - kWX[k0]) * kt
      const baseWZ = kWZ[k0] + (kWZ[k0 + 1] - kWZ[k0]) * kt
      const rx = kRX[k0] + (kRX[k0 + 1] - kRX[k0]) * kt
      const rz = kRZ[k0] + (kRZ[k0 + 1] - kRZ[k0]) * kt
      const wx = baseWX + rx * lateral
      const wz = baseWZ + rz * lateral

      const surface = this.surface.evaluateWorldSurface(wx, wz)
      if (surface.leg && surface.leg !== (s > route!.forkS ? route!.leg : route!.sharedLeg)) continue
      const projLat = surface.lateralM
      // A bend can fold an offset back beside the line. Never put an impostor
      // inside the mid tier, even when another segment is the closest one.
      if (horizon && Math.abs(projLat) < FOREST_LOD_THRESHOLDS.midFadeOutEndM + 40) continue
      const land = route ? null : legScapeCover(surface.nearestS, projLat)
      const onBank = usesKit && besideStationKitWater(wx, wz, BANK_TREES_M)
      if (land && !onBank && (land.lake || hash2D(seed * 1.61 + i * 2.17, 17.9) >= land.forest * LAND_FOREST_FILL + LAND_LONE_TREES + land.built * LAND_GARDEN_TREES)) continue
      if (land && beforeRiver(surface.nearestS, projLat) && hash2D(seed * 2.77 + i * 1.91, 4.3) > RIVER_VIEW_TREES) continue
      const absProjLat = Math.abs(projLat)

      // Double-guard spline exclusion using projected nearest spline coordinates (catches curved loops, Track 2 & signals!)
      const projPlatLat = projLat * -getStationPlatformSideAtS(surface.nearestS)
      if (
        !isTreeClearOfCorridor({
          s: surface.nearestS,
          lateralM: projLat,
          platLatM: projPlatLat,
          isTallFraming: isForegroundPass,
          isFarFill,
          viaductFactor: surface.viaductFactor,
          tunnelFactor,
          snowShedFactor,
          stationFactor: surface.stationFactor,
          levelCrossingS: crS,
          signalSites
        })
      ) {
        continue
      }
      if (insideActiveTown(surface.nearestS, projLat)) continue
      // Kit water uses world coordinates, including the bank across the fork.
      if (insideStationKitWater(wx, wz) || inRiver(wx, wz, surface.nearestS, projLat, !!land && !onBank)) continue
      const inKitCity = usesKit && insideStationKitCity(surface.nearestS, wx, wz, this.surface.getStopWorldPos(), hash2D(seed * 1.73 + i * 3.07, 21.7))
      if (inKitCity && insideStationKitYard(wx, wz)) continue
      if (route && hash2D(seed * 1.61 + i * 2.23, 17.9) > this.surface.treeShare(wx, wz)) continue
      const townCover = legHouses?.cover?.(wx, wz) ?? 0, builtCover = Math.max(usesKit ? stationKitBuiltUpCover(wx, wz) : 0, townCover)
      // Coarse built-up tiles thin the forest, but only local house footprints
      // identify garden trees. Shrinking a whole tile also shortens near shadows.
      const garden = townCover > GARDEN_COVER
      if (builtCover > 0 && hash2D(seed * 2.11 + i * 1.37, 9.1) < Math.min(BUILT_UP_MAX_THIN, builtCover * BUILT_UP_THIN_PER_COVER)) continue
      const treeKeep = usesKit ? stationKitTreeKeep(wx, wz, inKitCity) : 1
      if (treeKeep < 1 && hash2D(seed * 1.29 + i * 2.53, 13.3) >= treeKeep) continue
      if (legHouses?.near(wx, wz, TREE_HOUSE_CLEAR_M) || (usesKit && nearStationKitHouse(wx, wz, TREE_HOUSE_CLEAR_M))) continue

      // Unconditionally anchor against min(tri1, tri2) (and tri0 inside |lat| <= 220m)!
      // Guarantees 100% mathematically ZERO floating trees across ALL 3 rings & all 420 km!
      const tri1 = this.surface.sampleGridTriangleHeight(wx, wz, RING1_GRID_STEP_M)
      const tri2 = this.surface.sampleGridTriangleHeight(wx, wz, RING2_GRID_STEP_M)
      let anchorY = Math.min(tri1.y, tri2.y)
      if (roadBlocksGreenery(wx, wz, anchorY, undefined, TREE_DECK_CLEARANCE_M)) continue
      let effectiveSlope = Math.max(tri1.slope, tri2.slope)
      const isRing2Band = absProjLat >= 220.0

      if (absProjLat <= 220.0) {
        const tri0 = this.surface.sampleRing0TriangleHeight(surface.nearestS, projLat)
        anchorY = Math.min(anchorY, tri0.y)
        effectiveSlope = Math.max(effectiveSlope, tri0.slope)
      }
      if (usesKit) anchorY = stationKitLandAt(surface.nearestS, wx, wz, this.surface.getStopWorldPos()) ?? anchorY

      const hasWaterNearby = lw.coast + lw.riverForest + lw.marsh > 0.16
      const minGroundY = hasWaterNearby && lw.marsh <= 0.25 ? WATER_LEVEL_Y + 0.95 : WATER_LEVEL_Y + 0.45
      if (anchorY <= minGroundY) continue
      if (anchorY - surface.trackElev > (land ? LAND_TREELINE_M : 142)) continue
      if (effectiveSlope > (land?.steep ? STEEP_FOREST_SLOPE : 0.94)) continue

      const regionW = sampleRegionWeights(s, projLat)
      const framing = framedActive ? sampleRegionFraming(regionW) : framingMid
      const fullClearing =
        framing.framingStrength > 0.001
          ? evaluateScenicClearing({
              s: surface.nearestS,
              lateralM: projLat,
              curvature,
              viaductFactor: Math.max(viaductFactor, surface.viaductFactor),
              bridgeApproachFactor,
              stationFactor: Math.max(stationFactor, surface.stationFactor),
              settlementZone: settle.zone,
              landform: lw,
              relElevM: anchorY - surface.trackElev,
              aboveWaterM: anchorY - WATER_LEVEL_Y,
              clearingBias: framing.clearingBias
            })
          : preClearing

      // Apply terrain-aware waterfront & downhill mountain-shelf overlooks
      if (framing.framingStrength > 0.001 && fullClearing.openness > preClearing.openness + 0.04) {
        if (isForegroundPass && rClear > 1 - fullClearing.openness * 0.94) continue
        if (!isForegroundPass && !isFarFill && absProjLat < 58 && rClear > 1 - fullClearing.openness * 0.82) continue
      }

      const biome = sampleBiomeAt(s).primary
      let chosen: TreeSpeciesId = biome.treeSpecies[0][0]
      const regionMix = REGION_REGISTRY[pickRegion(regionW, hash2D(seed * 3.71 + i * 1.93, 29.3))].treeMix
      if (regionMix) {
        let acc = 0
        chosen = regionMix[0][0]
        for (const [sp, w] of regionMix) {
          acc += w
          if (rSp <= acc) {
            chosen = sp
            break
          }
        }
      } else if (lw.riverForest + lw.marsh > 0.24 && anchorY < 6.5 && rSp < 0.44) {
        chosen = 'riparian-willow'
      } else if (lw.marsh > 0.36 && rSp < 0.68) {
        chosen = rSp < 0.56 ? 'silver-birch' : 'tundra-pine'
      } else if (lw.riverForest > 0.36 && anchorY < 4.5 && rSp < 0.62) {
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
      if (!regionMix && !inKitCity) {
        chosen = pickFramingSpecies(chosen, biome.treeSpecies, framing, isForegroundPass, hash2D(seed * 9.17 + i * 1.43, 23.1))
      }
      if (chosen === 'riparian-willow' && regionGrowsSpecies(regionW, 'weeping-willow')) chosen = 'weeping-willow'
      if (inKitCity) chosen = CITY_TREE_SPECIES
      else if (garden && hash2D(seed * 4.3 + i * 2.9, 5.7) < GARDEN_BROADLEAF) chosen = hash2D(seed * 6.1 + i * 1.3, 8.9) < 0.6 ? CITY_TREE_SPECIES : 'silver-birch'

      const spIdx = this.speciesIndexById.get(chosen) ?? 0
      const spec = SPECIES_LIST[spIdx]
      const rootEmbed = (isRing2Band ? 0.85 : 0.58) + effectiveSlope * 0.98
      const placedY = anchorY - rootEmbed
      const forestLandformWeight = Math.min(1, (lw.woodland + lw.mountain * 0.95 + lw.riverForest * 0.85) * 1.35)
      const nearSignal = isNearSignalOnSide(surface.nearestS, projLat, signalSites)
      const size = garden ? GARDEN_TREE_SIZE : 1
      const full = computeTreeScale({
        speciesId: spec.id,
        isConifer: spec.isConifer,
        lateralM: projLat,
        isForegroundPass,
        isFarFill,
        nearSignal,
        framing: inKitCity ? { ...framing, framingStrength: 0 } : framing,
        forestLandformWeight,
        clearingOpenness: fullClearing.openness,
        r1,
        r3,
        r4
      })
      const sx = full.sx * size, sy = full.sy * size, sz = full.sz * size
      const yaw = r2 * Math.PI * 2
      const cy = Math.cos(yaw)
      const syaw = Math.sin(yaw)

      // Column-major 3x3 for Ry(yaw) * S(sx, sy, sz):
      // col0 = (cy*sx, 0, -syaw*sx), col1 = (0, sy, 0), col2 = (syaw*sz, 0, cy*sz)
      const bIdx = horizon ? (lateral < 0 ? 4 : 5) : lateral < -110 ? 0 : lateral < 0 ? 1 : lateral <= 110 ? 2 : 3
      bSpecies[bIdx].push(spIdx)
      bWorldXYZ[bIdx].push(wx, placedY, wz)
      bBasis9[bIdx].push(cy * sx, 0, -syaw * sx, 0, sy, 0, syaw * sz, 0, cy * sz)
    }

    const cityIdx = this.speciesIndexById.get(CITY_TREE_SPECIES) ?? 0
    const citySpruceIdx = this.speciesIndexById.get('nordic-spruce') ?? cityIdx
    const cityPineIdx = this.speciesIndexById.get('scots-pine') ?? cityIdx
    const treeStation = usesKit && this.kitTreesBySlice.has(sl) ? nearestStationKit(sMid, 700)?.id : undefined
    const boreal = treeStation === 'oreway' || treeStation === 'emeril-junction' || treeStation === 'menihek' || treeStation === 'schefferville' || treeStation === 'thurso'
    const plant = (wx: number, wz: number, scale: number, projLat: number, nearestS: number) => {
      const c = countryAtS(nearestS)
      if (treeless || c === 'Greenland' || c === 'Iceland' || c === 'Faroe Islands' || treeStation === 'lerwick') return
      if (insideStationKitWater(wx, wz) || inRiver(wx, wz, nearestS, projLat)) return
      const tri1 = this.surface.sampleGridTriangleHeight(wx, wz, RING1_GRID_STEP_M)
      const tri2 = this.surface.sampleGridTriangleHeight(wx, wz, RING2_GRID_STEP_M)
      let anchorY = Math.min(tri1.y, tri2.y)
      if (Math.abs(projLat) <= 220.0) anchorY = Math.min(anchorY, this.surface.sampleRing0TriangleHeight(nearestS, projLat).y)
      anchorY = stationKitLandAt(nearestS, wx, wz, this.surface.getStopWorldPos()) ?? anchorY
      if (roadBlocksGreenery(wx, wz, anchorY, undefined, TREE_DECK_CLEARANCE_M)) return
      const mixH = hash2D(wx * 0.13 + 7.1, wz * 0.17 + 3.3)
      // Blend ~35% evergreens into urban parks/boulevards so cities retain crisp year-round greenery even in winter.
      const spIdx = boreal ? (mixH < 0.8 ? citySpruceIdx : cityPineIdx) : mixH < 0.20 ? cityPineIdx : mixH < 0.36 ? citySpruceIdx : cityIdx
      // Replace the urban park mix with 18–28 m conifers above the buried roots.
      const spScale = boreal ? (18.58 + 10 * Math.min(1, Math.max(0, (scale - 0.7) / 0.3))) / SPECIES_LIST[spIdx].heightM
        : spIdx === cityIdx ? scale : scale * 0.72
      const yaw = hash2D(wx * 0.37, wz * 0.53) * Math.PI * 2
      const cy = Math.cos(yaw)
      const syaw = Math.sin(yaw)
      const bIdx = projLat < -110 ? 0 : projLat < 0 ? 1 : projLat <= 110 ? 2 : 3
      bSpecies[bIdx].push(spIdx)
      bWorldXYZ[bIdx].push(wx, anchorY - 0.58, wz)
      bBasis9[bIdx].push(cy * spScale, 0, -syaw * spScale, 0, spScale, 0, syaw * spScale, 0, cy * spScale)
    }
    // Field rows and street infill bypass the procedural candidate count.
    const mapped = treeless ? [] : [...usesKit ? this.kitTreesBySlice.get(sl) ?? [] : [], ...this.legTreesBySlice.get(sl) ?? []]
    for (let t = 0; t < mapped.length; t += 3) {
      yield
      const wx = mapped[t], wz = mapped[t + 1]
      if (legHouses?.near(wx, wz, MAPPED_TREE_HOUSE_CLEAR_M) || (usesKit && nearStationKitHouse(wx, wz, MAPPED_TREE_HOUSE_CLEAR_M))) continue
      const surface = this.surface.evaluateWorldSurface(wx, wz)
      plant(wx, wz, mapped[t + 2], surface.lateralM, surface.nearestS)
    }
    const midK = KNOTS / 2
    for (const [wx, wz] of !treeless && legScapeCover(sMid, -60) ? fieldRowTrees(kWX[midK], kWZ[midK], FIELD_ROW_REACH_M) : []) {
      const { nearestS, lateralM } = this.surface.evaluateWorldSurface(wx, wz)
      if (Math.floor(nearestS / TREE_SLICE_STEP_M) !== sl || Math.abs(lateralM) < FIELD_ROW_CLEAR_M || Math.abs(openFieldShare(nearestS, lateralM)) < 0.6) continue
      if (legHouses?.near(wx, wz, TREE_HOUSE_CLEAR_M) || (usesKit && nearStationKitHouse(wx, wz, TREE_HOUSE_CLEAR_M))) continue
      plant(wx, wz, 0.75 + 0.5 * hash2D(wx * 0.19, wz * 0.71), lateralM, nearestS)
    }

    const finalizeBucket = (bIdx: number): CachedTreeBucket => {
      const spArr = bSpecies[bIdx]
      const count = spArr.length
      const speciesIdx = new Uint8Array(spArr)
      const worldXYZ = new Float64Array(bWorldXYZ[bIdx])
      const basis9 = new Float32Array(bBasis9[bIdx])

      if (count === 0) {
        return { count: 0, speciesIdx, worldXYZ, basis9, sphereWX: 0, sphereWY: 0, sphereWZ: 0, sphereRadius: 0 }
      }

      let minX = Number.POSITIVE_INFINITY
      let maxX = Number.NEGATIVE_INFINITY
      let minY = Number.POSITIVE_INFINITY
      let maxY = Number.NEGATIVE_INFINITY
      let minZ = Number.POSITIVE_INFINITY
      let maxZ = Number.NEGATIVE_INFINITY
      for (let i = 0; i < count; i++) {
        const x = worldXYZ[i * 3]
        const y = worldXYZ[i * 3 + 1]
        const z = worldXYZ[i * 3 + 2]
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
        if (z < minZ) minZ = z
        if (z > maxZ) maxZ = z
      }
      const cx = (minX + maxX) * 0.5
      const cy = (minY + maxY) * 0.5 + 12.0
      const cz = (minZ + maxZ) * 0.5
      let maxR2 = 0
      for (let i = 0; i < count; i++) {
        const dx = worldXYZ[i * 3] - cx
        const dy = worldXYZ[i * 3 + 1] + 12.0 - cy
        const dz = worldXYZ[i * 3 + 2] - cz
        const d2 = dx * dx + dy * dy + dz * dz
        if (d2 > maxR2) maxR2 = d2
      }
      return {
        count,
        speciesIdx,
        worldXYZ,
        basis9,
        sphereWX: cx,
        sphereWY: cy,
        sphereWZ: cz,
        sphereRadius: Math.sqrt(maxR2) + 26.0
      }
    }

    const buckets = Array.from({ length: BUCKETS_PER_SLICE }, (_, i) => finalizeBucket(i))
    const totalTrees = buckets.reduce((sum, bucket) => sum + bucket.count, 0)
    return { sliceIdx: sl, buckets, totalTrees, hadLegHouses: legHouses !== null }
  }

  private markInstanceMatrixRange(attr: THREE.InstancedBufferAttribute, count: number): void {
    if (typeof attr.clearUpdateRanges === 'function') {
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, count * 16)
    }
    attr.needsUpdate = true
  }

  private packShadowProxiesOnly(): void {
    const poolCount = this.poolList.length
    const shadowArrs: Float32Array[] = new Array(poolCount)
    for (let i = 0; i < poolCount; i++) {
      this.packCounters[i].nearS = 0
      shadowArrs[i] = this.poolList[i].shadowProxy.instanceMatrix.array as Float32Array
    }

    const originX = this.spline.originOffset.x
    const originZ = this.spline.originOffset.z
    const boxX = this.uShadowTrack.value.x
    const boxZ = this.uShadowTrack.value.y
    const boxTx = this.uShadowTrack.value.z
    const boxTz = this.uShadowTrack.value.w
    const boxSideMax = FOREST_LOD_THRESHOLDS.shadowSideFadeEndM + FOREST_LOD_THRESHOLDS.shadowPackSlackM
    const boxAlongMax = FOREST_LOD_THRESHOLDS.shadowAlongFadeEndM + FOREST_LOD_THRESHOLDS.shadowPackSlackM
    this.lastPackShadowCenterS = this.shadowCenterS

    for (const slice of this.sliceCache.values()) {
      for (let b = 0; b < DETAIL_BUCKETS; b++) {
        const bucket = slice.buckets[b]
        if (bucket.count === 0) continue

        const bx = bucket.sphereWX - originX - boxX
        const bz = bucket.sphereWZ - originZ - boxZ
        if (
          Math.abs(bx * boxTx + bz * boxTz) > boxAlongMax + bucket.sphereRadius ||
          Math.abs(bx * boxTz - bz * boxTx) > boxSideMax + bucket.sphereRadius
        ) {
          continue
        }

        const wxyz = bucket.worldXYZ
        const basis = bucket.basis9
        const spArr = bucket.speciesIdx
        for (let i = 0; i < bucket.count; i++) {
          const spIdx = spArr[i]
          if (this.treeJsHandled[spIdx]) continue
          const c = this.packCounters[spIdx]
          if (c.nearS >= MAX_SHADOW_PROXY) continue
          const pOff = i * 3
          const lx = wxyz[pOff] - originX
          const ly = wxyz[pOff + 1]
          const lz = wxyz[pOff + 2] - originZ
          if (
            Math.abs((lx - boxX) * boxTx + (lz - boxZ) * boxTz) <= boxAlongMax &&
            Math.abs((lx - boxX) * boxTz - (lz - boxZ) * boxTx) <= boxSideMax
          ) {
            const arr = shadowArrs[spIdx]
            const o = c.nearS++ * 16
            const bOff = i * 9
            arr[o] = basis[bOff]
            arr[o + 1] = basis[bOff + 1]
            arr[o + 2] = basis[bOff + 2]
            arr[o + 3] = 0
            arr[o + 4] = basis[bOff + 3]
            arr[o + 5] = basis[bOff + 4]
            arr[o + 6] = basis[bOff + 5]
            arr[o + 7] = 0
            arr[o + 8] = basis[bOff + 6]
            arr[o + 9] = basis[bOff + 7]
            arr[o + 10] = basis[bOff + 8]
            arr[o + 11] = 0
            arr[o + 12] = lx
            arr[o + 13] = ly
            arr[o + 14] = lz
            arr[o + 15] = 1
          }
        }
      }
    }

    let totalShadow = 0
    for (let i = 0; i < poolCount; i++) {
      const pool = this.poolList[i]
      const count = this.packCounters[i].nearS
      pool.shadowProxy.count = count
      pool.shadowProxy.visible = count > 0
      if (count > 0) this.markInstanceMatrixRange(pool.shadowProxy.instanceMatrix, count)
      totalShadow += count
    }
    this.stats.shadowCasting = totalShadow
  }

  private packVisibleInstances(focusPos: THREE.Vector3, camera?: THREE.Camera): void {
    this.group.position.set(0, 0, 0)
    this.needsRepack = false

    const useFrustum = Boolean(camera)
    if (camera) {
      camera.updateMatrixWorld()
      this.projScreenMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      this.frustum.setFromProjectionMatrix(this.projScreenMat)
      this.lastPackCamPos.copy(camera.position)
      camera.getWorldPosition(this.tmpCamWorldPos)
      camera.getWorldDirection(this.lastPackCamDir)
    }

    for (let i = 0; i < this.packCounters.length; i++) {
      const c = this.packCounters[i]
      c.nearS = 0
      c.nearU = 0
      c.nearT = 0
      c.mid = 0
      c.far = 0
    }

    const originX = this.spline.originOffset.x
    const originZ = this.spline.originOffset.z
    const focusX = focusPos.x
    const focusZ = focusPos.z
    const treeRefX = camera ? this.tmpCamWorldPos.x : focusPos.x
    const treeRefY = camera ? this.tmpCamWorldPos.y : focusPos.y
    const treeRefZ = camera ? this.tmpCamWorldPos.z : focusPos.z
    const treeJsLod = this.treeJs?.lodConfig
    const treeJsLightM = treeJsLod?.lightM ?? 40
    const treeJsImpostorM = treeJsLod?.impostorM ?? 120
    const treeJsMaxSq = (treeJsLod?.maxDistanceM ?? FOREST_SPAWN_MAX_RADIUS_M) ** 2
    let treeJsNear = 0
    let treeJsMid = 0
    let treeJsFar = 0
    let treeJsShadow = 0

    const boxX = this.uShadowTrack.value.x
    const boxZ = this.uShadowTrack.value.y
    const boxTx = this.uShadowTrack.value.z
    const boxTz = this.uShadowTrack.value.w
    const boxSideMax = FOREST_LOD_THRESHOLDS.shadowSideFadeEndM + FOREST_LOD_THRESHOLDS.shadowPackSlackM
    const boxAlongMax = FOREST_LOD_THRESHOLDS.shadowAlongFadeEndM + FOREST_LOD_THRESHOLDS.shadowPackSlackM
    this.lastPackShadowCenterS = this.shadowCenterS
    const nearMaxSq = FOREST_LOD_THRESHOLDS.nearFadeOutEndM ** 2
    const midMinSq = (FOREST_LOD_THRESHOLDS.midFadeInStartM - 8) ** 2
    const midMaxSq = FOREST_LOD_THRESHOLDS.midFadeOutEndM ** 2
    const farMinSq = (FOREST_LOD_THRESHOLDS.farFadeInStartM - 12) ** 2
    const farSpawnMaxSq = FOREST_SPAWN_MAX_RADIUS_M ** 2

    const writeInstance = (
      arr: Float32Array,
      instIdx: number,
      basis: Float32Array,
      bOff: number,
      lx: number,
      ly: number,
      lz: number
    ) => {
      const o = instIdx * 16
      arr[o] = basis[bOff]
      arr[o + 1] = basis[bOff + 1]
      arr[o + 2] = basis[bOff + 2]
      arr[o + 3] = 0
      arr[o + 4] = basis[bOff + 3]
      arr[o + 5] = basis[bOff + 4]
      arr[o + 6] = basis[bOff + 5]
      arr[o + 7] = 0
      arr[o + 8] = basis[bOff + 6]
      arr[o + 9] = basis[bOff + 7]
      arr[o + 10] = basis[bOff + 8]
      arr[o + 11] = 0
      arr[o + 12] = lx
      arr[o + 13] = ly
      arr[o + 14] = lz
      arr[o + 15] = 1
    }

    for (const slice of this.sliceCache.values()) {
      for (let b = 0; b < BUCKETS_PER_SLICE; b++) {
        const bucket = slice.buckets[b]
        if (bucket.count === 0) continue

        const sx = bucket.sphereWX - originX
        const sz = bucket.sphereWZ - originZ
        const bx = sx - boxX
        const bz = sz - boxZ
        const reachesShadowBox = b < DETAIL_BUCKETS &&
          Math.abs(bx * boxTx + bz * boxTz) <= boxAlongMax + bucket.sphereRadius &&
          Math.abs(bx * boxTz - bz * boxTx) <= boxSideMax + bucket.sphereRadius
        let shadowOnly = false
        if (useFrustum) {
          this.tmpSphere.center.set(sx, bucket.sphereWY, sz)
          this.tmpSphere.radius = bucket.sphereRadius + 24.0
          if (!this.frustum.intersectsSphere(this.tmpSphere)) {
            if (!reachesShadowBox) continue
            shadowOnly = true
          }
        }

        const wxyz = bucket.worldXYZ
        const basis = bucket.basis9
        const spArr = bucket.speciesIdx

        for (let i = 0; i < bucket.count; i++) {
          const pOff = i * 3
          const lx = wxyz[pOff] - originX
          const ly = wxyz[pOff + 1]
          const lz = wxyz[pOff + 2] - originZ
          const dx = lx - focusX
          const dz = lz - focusZ
          const distSq = dx * dx + dz * dz
          if (distSq > farSpawnMaxSq) continue

          const spIdx = spArr[i]
          const bOff = i * 9
          if (b >= DETAIL_BUCKETS) {
            const pool = this.poolList[spIdx], c = this.packCounters[spIdx]
            if (distSq >= farMinSq && c.far < MAX_FAR) {
              writeInstance(pool.farImpostor.instanceMatrix.array as Float32Array, c.far++, basis, bOff, lx, ly, lz)
            }
            continue
          }
          if (this.treeJsHandled[spIdx]) {
            const scale = basis[bOff + 4]
            const tdx = lx - treeRefX
            const tdy = ly - treeRefY
            const tdz = lz - treeRefZ
            const treeDistSq = tdx * tdx + tdy * tdy + tdz * tdz
            const lightDist = treeJsLightM * scale
            const lightDistSq = lightDist * lightDist
            if (shadowOnly) {
              if (treeDistSq <= lightDistSq) treeJsShadow++
              continue
            }
            if (treeDistSq <= lightDistSq) {
              treeJsNear++
              treeJsShadow++
            } else {
              const impDist = treeJsImpostorM * scale
              if (treeDistSq <= impDist * impDist) {
                treeJsMid++
              } else if (treeDistSq <= treeJsMaxSq) {
                treeJsFar++
              }
            }
            continue
          }
          const pool = this.poolList[spIdx]
          const c = this.packCounters[spIdx]

          if (
            reachesShadowBox &&
            c.nearS < MAX_SHADOW_PROXY &&
            Math.abs((lx - boxX) * boxTx + (lz - boxZ) * boxTz) <= boxAlongMax &&
            Math.abs((lx - boxX) * boxTz - (lz - boxZ) * boxTx) <= boxSideMax
          ) {
            writeInstance(pool.shadowProxy.instanceMatrix.array as Float32Array, c.nearS++, basis, bOff, lx, ly, lz)
          }
          if (shadowOnly) continue

          // Tier 1: Near 3D Baked GLB Trees
          if (distSq <= nearMaxSq && c.nearU < MAX_NEAR_UNSHADOW) {
            writeInstance(pool.nearUnshadowCanopy.instanceMatrix.array as Float32Array, c.nearU++, basis, bOff, lx, ly, lz)
            writeInstance(pool.nearTrunk.instanceMatrix.array as Float32Array, c.nearT++, basis, bOff, lx, ly, lz)
          }

          // Tier 2: Mid Textured Multi-Plane Foliage Clusters
          if (distSq >= midMinSq && distSq <= midMaxSq && c.mid < MAX_MID) {
            if (!pool.spec.isConifer) writeInstance(pool.midTrunk.instanceMatrix.array as Float32Array, c.mid, basis, bOff, lx, ly, lz)
            writeInstance(pool.midCanopy.instanceMatrix.array as Float32Array, c.mid++, basis, bOff, lx, ly, lz)
          }

          // Tier 3: Far billboards
          if (distSq >= farMinSq && distSq <= farSpawnMaxSq && c.far < MAX_FAR) {
            writeInstance(pool.farImpostor.instanceMatrix.array as Float32Array, c.far++, basis, bOff, lx, ly, lz)
          }
        }
      }
    }

    let totalNear = treeJsNear
    let totalMid = treeJsMid
    let totalFar = treeJsFar
    let totalShadow = treeJsShadow

    for (let i = 0; i < this.poolList.length; i++) {
      const pool = this.poolList[i]
      const c = this.packCounters[i]

      pool.shadowProxy.count = c.nearS
      pool.shadowProxy.visible = c.nearS > 0
      if (c.nearS > 0) this.markInstanceMatrixRange(pool.shadowProxy.instanceMatrix, c.nearS)

      pool.nearTrunk.count = c.nearT
      pool.nearTrunk.visible = c.nearT > 0
      if (c.nearT > 0) this.markInstanceMatrixRange(pool.nearTrunk.instanceMatrix, c.nearT)

      pool.nearUnshadowCanopy.count = c.nearU
      pool.nearUnshadowCanopy.visible = c.nearU > 0
      if (c.nearU > 0) this.markInstanceMatrixRange(pool.nearUnshadowCanopy.instanceMatrix, c.nearU)

      const midTrunks = pool.spec.isConifer ? 0 : c.mid
      pool.midTrunk.count = midTrunks
      pool.midTrunk.visible = midTrunks > 0
      if (midTrunks > 0) this.markInstanceMatrixRange(pool.midTrunk.instanceMatrix, midTrunks)
      pool.midCanopy.count = c.mid
      pool.midCanopy.visible = c.mid > 0
      if (c.mid > 0) this.markInstanceMatrixRange(pool.midCanopy.instanceMatrix, c.mid)

      pool.farImpostor.count = c.far
      pool.farImpostor.visible = c.far > 0
      if (c.far > 0) this.markInstanceMatrixRange(pool.farImpostor.instanceMatrix, c.far)

      totalShadow += c.nearS
      totalNear += c.nearU
      totalMid += c.mid
      totalFar += c.far
    }

    this.stats.near = totalNear
    this.stats.mid = totalMid
    this.stats.far = totalFar
    this.stats.shadowCasting = totalShadow
    this.packFromAbove()
  }

  private packFromAbove(): void {
    const counts = new Array<number>(this.poolList.length).fill(0)
    const { x: ox, z: oz } = this.spline.originOffset, eye = this.tmpCamWorldPos, reach = this.fromAboveM
    if (reach > 0) for (const slice of this.sliceCache.values()) for (const bucket of slice.buckets) {
      if (bucket.count === 0) continue
      this.tmpSphere.center.set(bucket.sphereWX - ox, bucket.sphereWY, bucket.sphereWZ - oz)
      this.tmpSphere.radius = bucket.sphereRadius + SHADOW_INTO_VIEW_M
      if (this.tmpSphere.distanceToPoint(eye) > reach || !this.frustum.intersectsSphere(this.tmpSphere)) continue
      const { worldXYZ, basis9, speciesIdx } = bucket
      for (let i = 0; i < bucket.count; i++) {
        const sp = speciesIdx[i], n = counts[sp]
        if (n >= MAX_FROM_ABOVE) continue
        counts[sp]++
        const out = this.poolList[sp].fromAbove.instanceMatrix.array as Float32Array, o = n * 16, b = i * 9
        for (let c = 0; c < 3; c++) {
          for (let r = 0; r < 3; r++) out[o + c * 4 + r] = basis9[b + c * 3 + r]
          out[o + c * 4 + 3] = 0
        }
        out[o + 12] = worldXYZ[i * 3] - ox
        out[o + 13] = worldXYZ[i * 3 + 1]
        out[o + 14] = worldXYZ[i * 3 + 2] - oz
        out[o + 15] = 1
      }
    }
    for (const [i, { fromAbove }] of this.poolList.entries()) {
      fromAbove.count = counts[i]
      fromAbove.visible = counts[i] > 0
      if (counts[i] > 0) this.markInstanceMatrixRange(fromAbove.instanceMatrix, counts[i])
    }
  }

  public dispose(): void {
    this.treeJs?.dispose()
    this.treeJs?.group.removeFromParent()
    this.sliceCache.clear()
    this.pendingSliceQueue.length = 0
    for (const pool of this.pools.values()) {
      for (const g of pool.ownedGeoms) g.dispose()
      for (const m of pool.ownedMats) m.dispose()
      for (const t of pool.ownedTextures) t.dispose()
    }
    this.pools.clear()
    disposeObject3D(this.group)
  }
}
