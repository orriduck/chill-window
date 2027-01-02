import * as THREE from 'three/webgpu'
import { finishSteps, type Steps } from '../core/slicedWork'
import { isTerminusReturnS } from './terminus'
import {
  attribute,
  cameraPosition,
  cameraViewMatrix,
  color,
  cos,
  exp,
  float,
  mix,
  normalViewGeometry,
  positionGeometry,
  positionLocal,
  positionWorld,
  pow,
  sin,
  smoothstep,
  transformNormalByViewMatrix,
  uniform,
  vec3
} from 'three/tsl'
import { tslNoise2D } from '../core/tslNoise'
import { REGION_PALETTE_UNIFORMS } from './regions/RegionPaletteUniforms'
import { type AssetRegistry } from '../core/Assets'
import { disposeObject3D } from '../core/disposeUtils'
import { aboveTreeLine, countryAtS, getLegAtDistance, getStationPlatformSideAtS, sceneryIndex, sceneryS } from './GlobalRailNetwork'
import { davisMetres, lengthM as davisLengthM } from './polar/davisRoute'
import { sampleLandformWeights, sampleSettlementDensity } from './TerrainPatchField'
import { fieldGrass, openFieldShare } from './openFields'
import {
  WorldSpline,
  evaluateTrack2LateralOffset,
  getSegmentLevelCrossingS
} from './WorldSpline'
import { UnifiedWorldSurface } from './UnifiedWorldSurface'
import { BEACH_M, RIVER_BARE_M, legWaterY } from './legScape'
import { riverSpot } from './rivers'
import { REED_NEAR_LATERAL_M, buildReedFarGeometry, extractMergedReedGeometry } from './ReedLod'
import { STATION_KIT_LOAD_M, insideLegWater, insideStationKitCity, insideStationKitWater, nearestStationKit, stationKitBuiltUpChangedStops, stationKitBuiltUpVersion, stationKitTerrainVersion } from './stations/stationKits'
import { SEASON_UNIFORMS } from './SeasonUniforms'
import { legGroundNear, legHousesVersion } from './stations/houseFootprints'
import { trackClearanceVersion, trackGrassShare } from './trackClearance'
import { roadBlocksGreenery } from './roadClearance'
import { worldXZ } from '../core/worldAnchor'

function seededRand(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function hash2D(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123
  return n - Math.floor(n)
}

/**
 * Organic multi-blade arched alpine sedge / heather / autumn fern tuft geometry.
 * Slender gracefully drooping blades with asymmetrical natural silhouette (ZERO uniform spiky V-fans!).
 */
export function buildGrassTuftGeometry(bladeCount = 9, segments = 3): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  const rand = seededRand(bladeCount * 977 + segments * 131 + 17)
  const goldenAngle = 2.399963229728653
  let vOff = 0

  for (let b = 0; b < bladeCount; b++) {
    const isInner = b < Math.ceil(bladeCount * 0.35)
    const ang = b * goldenAngle + (rand() - 0.5) * 0.62
    const rOff = isInner ? 0.015 + rand() * 0.055 : 0.06 + rand() * 0.17
    const h = isInner ? 0.28 + rand() * 0.20 : 0.16 + rand() * 0.18
    const lean = isInner ? 0.14 + rand() * 0.14 : 0.24 + rand() * 0.22
    const droop = isInner ? 0.05 + rand() * 0.05 : 0.09 + rand() * 0.08
    const baseW = 0.036 + rand() * 0.018
    const rootEmbed = -0.045

    const dx = Math.cos(ang)
    const dz = Math.sin(ang)
    const sx = -dz
    const sz = dx
    const ox = dx * rOff
    const oz = dz * rOff
    const nLen = Math.hypot(dx * 0.22, 0.97, dz * 0.22)
    const bnx = (dx * 0.22) / nLen
    const bny = 0.97 / nLen
    const bnz = (dz * 0.22) / nLen

    for (let s = 0; s < segments; s++) {
      const t = s / segments
      const arch = lean * Math.pow(t, 1.55)
      const y = rootEmbed + (h - rootEmbed) * t - droop * t * t * t
      const hw = baseW * (1.0 - t * 0.78) * 0.5
      const cx = ox + dx * arch
      const cz = oz + dz * arch

      positions.push(cx - sx * hw, y, cz - sz * hw, cx + sx * hw, y, cz + sz * hw)
      const nMix = t * 0.62
      normals.push(
        bnx * nMix,
        1.0 - nMix + bny * nMix,
        bnz * nMix,
        bnx * nMix,
        1.0 - nMix + bny * nMix,
        bnz * nMix
      )
    }

    positions.push(ox + dx * lean, h - droop * 1.15, oz + dz * lean)
    normals.push(bnx, bny, bnz)

    for (let s = 0; s < segments - 1; s++) {
      const r0 = vOff + s * 2
      const r1 = r0 + 2
      indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1)
    }
    indices.push(vOff + (segments - 1) * 2, vOff + (segments - 1) * 2 + 1, vOff + segments * 2)
    vOff += segments * 2 + 1
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setIndex(indices)
  return g
}

/**
 * Organic alpine heather / coastal juniper / autumn bracken shrub cluster
 * built from 16 slender arched woody sprigs & feathery sprays (ZERO cup-petal blobs!).
 */
export function buildShrubClumpGeometry(): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  const rand = seededRand(8123)
  const golden = 2.399963229728653
  let vOff = 0

  for (let i = 0; i < 16; i++) {
    const isCore = i < 6
    const a = i * golden + (rand() - 0.5) * 0.45
    const dx = Math.cos(a)
    const dz = Math.sin(a)
    const sx = -dz
    const sz = dx
    const rOff = isCore ? 0.03 + rand() * 0.09 : 0.11 + rand() * 0.18
    const ox = dx * rOff
    const oz = dz * rOff
    const len = isCore ? 0.16 + rand() * 0.14 : 0.28 + rand() * 0.24
    const h = isCore ? 0.48 + rand() * 0.24 : 0.30 + rand() * 0.22
    const hw = 0.042 + rand() * 0.024

    // 3-segment gracefully arched slender sprig (full near-object fidelity preserved)
    const segs = 3
    for (let s = 0; s < segs; s++) {
      const t = s / segs
      const arch = len * t * t
      const y = -0.05 + (h + 0.05) * t
      const w = hw * (1.0 - t * 0.65)
      const cx = ox + dx * arch
      const cz = oz + dz * arch
      positions.push(cx - sx * w, y, cz - sz * w, cx + sx * w, y, cz + sz * w)
      normals.push(dx * 0.35, 0.92, dz * 0.35, dx * 0.35, 0.92, dz * 0.35)
    }
    positions.push(ox + dx * len, h * 0.95, oz + dz * len)
    normals.push(dx * 0.35, 0.92, dz * 0.35)

    for (let s = 0; s < segs - 1; s++) {
      const r0 = vOff + s * 2
      const r1 = r0 + 2
      indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1)
    }
    indices.push(vOff + (segs - 1) * 2, vOff + (segs - 1) * 2 + 1, vOff + segs * 2)
    vOff += segs * 2 + 1
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setIndex(indices)
  return g
}

const MAX_GRASS_INSTANCES = 10000
const MAX_FAR_GRASS_INSTANCES = 6000
const MAX_SHRUB_INSTANCES = 960
const MAX_REED_INSTANCES = 1000
const RING_STEP_M = 12
const FAR_STEP_M = 24
const FORWARD_LEAD_M = 72
const NEAR_SHOULDER_EDGE_M = 4.5
const NEAR_GRASS_LATERAL_MAX_M = 22
const MAX_GRASS_DISTANCE_M = 240
const FAR_TAPER_START_M = 180
const FAR_TAPER_END_M = MAX_GRASS_DISTANCE_M
const NEAR_RING_MAX_DIST_M = 92
const INSTANCE_FRUSTUM_PAD_M = 2.8

export const GROUND_COVER_CONFIG = Object.freeze({
  nearLateralMaxM: NEAR_GRASS_LATERAL_MAX_M,
  nearStepM: RING_STEP_M,
  farStepM: FAR_STEP_M,
  forwardLeadM: FORWARD_LEAD_M,
  maxDistanceM: MAX_GRASS_DISTANCE_M,
  farTaperStartM: FAR_TAPER_START_M,
  farTaperEndM: FAR_TAPER_END_M,
  nearBladeCount: 10,
  nearBladeSegments: 3,
  farBladeCount: 4,
  farBladeSegments: 1,
  shrubSprigCount: 16,
  shrubSprigSegments: 3,
  maxGrassInstances: MAX_GRASS_INSTANCES,
  maxFarGrassInstances: MAX_FAR_GRASS_INSTANCES,
  maxShrubInstances: MAX_SHRUB_INSTANCES,
  maxReedInstances: MAX_REED_INSTANCES
})

interface CachedCoverSubBucket {
  kind: Uint8Array // 0 = near grass, 1 = shrub, 2 = reed near, 3 = reed far, 4 = far grass
  worldXYZ: Float64Array // [wx, y, wz] * count
  basis9: Float32Array // column-major 3x3 * count
  count: number
  sphereWX: number
  sphereWY: number
  sphereWZ: number
  sphereRadius: number
}

interface CachedCoverStep {
  stepIdx: number
  left: CachedCoverSubBucket
  right: CachedCoverSubBucket
}

/**
 * Overland-Grade Streaming Near-Field Ground Cover Ring (`GroundCoverRing`):
 * Populates lush alpine grass tufts, coastal heather, autumn ferns, frost-tipped snow sedge,
 * trackside shrubbery, AND sculpted Blender wetland marsh reeds & cattails (`marsh-reeds.glb`)
 * within +/-68m longitudinal × +/-52m lateral of the moving train.
 * 2 draw calls outside wetlands, +2 inside marshes/river-forests (near and far reed clumps), no shadows.
 */
export class GroundCoverRing {
  public readonly group = new THREE.Group()

  private readonly spline: WorldSpline
  private readonly surface: UnifiedWorldSurface
  private readonly grassGeom: THREE.BufferGeometry
  private readonly grassFarGeom: THREE.BufferGeometry
  private readonly shrubGeom: THREE.BufferGeometry
  private readonly reedGeom: THREE.BufferGeometry | null = null
  private readonly grassMat: THREE.MeshStandardNodeMaterial
  private readonly grassFarMat: THREE.MeshStandardNodeMaterial
  private readonly shrubMat: THREE.MeshStandardNodeMaterial
  private readonly reedMat: THREE.MeshStandardNodeMaterial | null = null
  private readonly grassMesh: THREE.InstancedMesh
  private readonly grassFarMesh: THREE.InstancedMesh
  private readonly shrubMesh: THREE.InstancedMesh
  private readonly reedMesh: THREE.InstancedMesh | null = null
  private readonly reedFarGeom: THREE.BufferGeometry | null = null
  private readonly reedFarMesh: THREE.InstancedMesh | null = null

  private readonly uWindTime = uniform(0.0)
  private readonly uFocusPos = uniform(new THREE.Vector3())
  private readonly uSnowCover = uniform(0.85)
  private readonly uMarshReed = uniform(0.0)
  private readonly uSteppeGold = uniform(0.0)

  private readonly stepCache = new Map<number, CachedCoverStep>()
  private readonly farStepCache = new Map<number, CachedCoverStep>()
  private readonly pendingSteps: number[] = []
  private readonly pendingFarSteps: number[] = []
  private readonly dirtySteps = new Set<number>()
  private readonly dirtyFarSteps = new Set<number>()
  private readonly nearKWX = new Float64Array(7)
  private readonly nearKWZ = new Float64Array(7)
  private readonly nearKRX = new Float32Array(7)
  private readonly nearKRZ = new Float32Array(7)
  private readonly nearKViad = new Float32Array(7)
  private readonly nearKTun = new Float32Array(7)
  private readonly nearKShed = new Float32Array(7)
  private readonly nearKStat = new Float32Array(7)
  private readonly nearKSnow = new Float32Array(7)
  private readonly farKWX = new Float64Array(5)
  private readonly farKWZ = new Float64Array(5)
  private readonly farKRX = new Float32Array(5)
  private readonly farKRZ = new Float32Array(5)
  private readonly farKViad = new Float32Array(5)
  private readonly farKTun = new Float32Array(5)
  private readonly farKShed = new Float32Array(5)
  private readonly farKStat = new Float32Array(5)
  private readonly farKSnow = new Float32Array(5)
  private groundVersion = legHousesVersion() + trackClearanceVersion()
  private builtUpVersion = stationKitBuiltUpVersion()
  private routeLeg: string | null = null
  private lastRingStep = Number.NaN
  private lastFarRingStep = Number.NaN
  private activeCount = 0
  private workFrame = ''
  private nearWork: { key: number; steps: Steps<CachedCoverStep> } | null = null
  private farWork: { key: number; steps: Steps<CachedCoverStep> } | null = null
  private needsRepack = true
  private readonly frustum = new THREE.Frustum()
  private readonly projScreen = new THREE.Matrix4()
  private readonly tmpSphere = new THREE.Sphere()
  private readonly lastPackCamPos = new THREE.Vector3(Number.NaN, Number.NaN, Number.NaN)
  private readonly lastPackCamDir = new THREE.Vector3(0, 0, -1)
  private readonly tmpCamDir = new THREE.Vector3()
  private readonly resolvedCenter = new THREE.Vector3()
  private readonly headingXZ = new THREE.Vector2(0, -1)
  private grassSuppressed = false

  constructor(spline: WorldSpline, assets?: AssetRegistry | null, surface?: UnifiedWorldSurface) {
    this.spline = spline
    this.surface = surface ?? new UnifiedWorldSurface(spline)
    this.group.name = 'GroundCoverRing'

    // Near grass (|lat| < 22m): full original 10-blade 3-segment arched tufts (50 tris/tuft — zero near-object cut).
    // Far grass (|lat| >= 22m and 240m continuity ring): lean 4-blade 1-segment tapered tufts (4 tris/tuft),
    // chosen once at placement for zero LOD hard-swaps.
    this.grassGeom = buildGrassTuftGeometry(GROUND_COVER_CONFIG.nearBladeCount, GROUND_COVER_CONFIG.nearBladeSegments)
    this.grassFarGeom = buildGrassTuftGeometry(GROUND_COVER_CONFIG.farBladeCount, GROUND_COVER_CONFIG.farBladeSegments)
    this.shrubGeom = buildShrubClumpGeometry()

    this.grassMat = this.createGroundCoverMaterial(0.55, false, false)
    this.grassFarMat = this.createGroundCoverMaterial(0.55, false, true)
    this.shrubMat = this.createGroundCoverMaterial(0.72, true, false)

    this.grassMesh = new THREE.InstancedMesh(this.grassGeom, this.grassMat, MAX_GRASS_INSTANCES)
    this.grassMesh.name = 'NearFieldGrassTufts'
    this.grassMesh.count = 0
    this.grassMesh.frustumCulled = false
    this.grassMesh.castShadow = false
    this.grassMesh.receiveShadow = true

    this.grassFarMesh = new THREE.InstancedMesh(this.grassFarGeom, this.grassFarMat, MAX_FAR_GRASS_INSTANCES)
    this.grassFarMesh.name = 'NearFieldGrassTuftsFar'
    this.grassFarMesh.count = 0
    this.grassFarMesh.frustumCulled = false
    this.grassFarMesh.castShadow = false
    this.grassFarMesh.receiveShadow = true

    this.shrubMesh = new THREE.InstancedMesh(this.shrubGeom, this.shrubMat, MAX_SHRUB_INSTANCES)
    this.shrubMesh.name = 'TracksideHeatherShrubs'
    this.shrubMesh.count = 0
    this.shrubMesh.frustumCulled = false
    this.shrubMesh.castShadow = false
    this.shrubMesh.receiveShadow = true

    this.group.add(this.grassMesh, this.grassFarMesh, this.shrubMesh)

    // Optional single-draw-call sculpted Blender marsh reed & cattail cluster (`marsh-reeds.glb`)
    if (assets && assets.hasModel('marsh-reeds')) {
      const reedRoot = assets.cloneModel('marsh-reeds', { cloneMaterials: false })
      const extracted = extractMergedReedGeometry(reedRoot)
      if (extracted) {
        this.reedGeom = extracted
        const rMat = new THREE.MeshStandardNodeMaterial({
          side: THREE.DoubleSide,
          roughness: 0.82,
          metalness: 0.0
        })
        const rH = positionGeometry.y.div(1.6).clamp(0.0, 1.0)
        const rBend = rH.mul(rH)
        const rWind = sin(this.uWindTime.mul(1.65).add(worldXZ().x.mul(0.22)).add(worldXZ().y.mul(0.18)))
        const rDist = positionWorld.xz.sub(this.uFocusPos.xz).length()
        const rFade = float(1.0).sub(smoothstep(float(52.0), float(68.0), rDist))
        const rSink = float(1.0).sub(rFade).mul(1.8)
        rMat.positionNode = positionLocal.add(vec3(rWind.mul(0.11).mul(rBend), rSink.negate(), rWind.mul(0.06).mul(rBend)))
        const vCol = (extracted as THREE.BufferGeometry).getAttribute('color')
          ? attribute('color', 'vec3')
          : color('#4a5b34').rgb
        rMat.colorNode = mix(vCol.mul(0.85), vCol.mul(1.12), rH)
        this.reedMat = rMat

        this.reedMesh = new THREE.InstancedMesh(this.reedGeom, this.reedMat, MAX_REED_INSTANCES)
        this.reedMesh.name = 'WetlandMarshReeds'
        this.reedMesh.count = 0
        this.reedMesh.visible = false
        this.reedMesh.frustumCulled = false
        this.reedMesh.castShadow = false
        this.reedMesh.receiveShadow = true
        this.group.add(this.reedMesh)

        // Reeds 30 m or more from the track take a light clump (same parts, same bounds), chosen once at placement
        this.reedFarGeom = buildReedFarGeometry(this.reedGeom)
        this.reedFarMesh = new THREE.InstancedMesh(this.reedFarGeom, this.reedMat, MAX_REED_INSTANCES)
        this.reedFarMesh.name = 'WetlandMarshReedsFar'
        this.reedFarMesh.count = 0
        this.reedFarMesh.visible = false
        this.reedFarMesh.frustumCulled = false
        this.reedFarMesh.castShadow = false
        this.reedFarMesh.receiveShadow = true
        this.group.add(this.reedFarMesh)
      }
    }
  }

  private createGroundCoverMaterial(
    maxH: number,
    isShrub: boolean,
    isFarGrass: boolean
  ): THREE.MeshStandardNodeMaterial {
    const mat = new THREE.MeshStandardNodeMaterial({
      side: THREE.DoubleSide,
      roughness: isShrub ? 0.86 : 0.84,
      metalness: 0.0
    })

    const hFrac = positionGeometry.y.div(maxH).clamp(0.0, 1.0)
    const bend = hFrac.mul(hFrac)

    // Multi-wave wind sway + smooth exponential far-edge taper (180–240 m for far grass so it melts into terrain with zero bald ring!)
    const windA = sin(this.uWindTime.mul(1.9).add(worldXZ().x.mul(0.24)).add(worldXZ().y.mul(0.18)))
    const windB = cos(this.uWindTime.mul(1.15).add(worldXZ().x.mul(0.09)).sub(worldXZ().y.mul(0.12)))
    const amp = isShrub ? 0.055 : isFarGrass ? 0.062 : 0.088
    const wx = windA.mul(amp).add(windB.mul(amp * 0.45)).mul(bend)
    const wz = windA.mul(amp * 0.6).sub(windB.mul(amp * 0.35)).mul(bend)

    const dist = positionWorld.xz.sub(this.uFocusPos.xz).length()
    if (isFarGrass) {
      // Exponential height taper across [180, 240] m reaching exact 0 at 240 m
      const farT = smoothstep(float(FAR_TAPER_START_M), float(FAR_TAPER_END_M), dist)
      const expTaper = exp(farT.mul(farT).mul(-3.8)).mul(float(1.0).sub(farT))
      const scaledY = positionLocal.y.mul(expTaper).sub(float(1.0).sub(expTaper).mul(0.06))
      mat.positionNode = vec3(positionLocal.x.add(wx.mul(expTaper)), scaledY, positionLocal.z.add(wz.mul(expTaper)))
    } else if (isShrub) {
      const ringFade = float(1.0).sub(smoothstep(float(62.0), float(88.0), dist))
      const sinkY = float(1.0).sub(ringFade).mul(maxH * 1.15)
      mat.positionNode = positionLocal.add(vec3(wx, sinkY.negate(), wz))
    } else {
      // Near grass hands off smoothly across [64, 90] m into the continuous 240 m far grass field
      const nearT = smoothstep(float(64.0), float(90.0), dist)
      const nearTaper = exp(nearT.mul(nearT).mul(-2.8)).mul(float(1.0).sub(nearT))
      const scaledY = positionLocal.y.mul(nearTaper).sub(float(1.0).sub(nearTaper).mul(0.05))
      mat.positionNode = vec3(positionLocal.x.add(wx.mul(nearTaper)), scaledY, positionLocal.z.add(wz.mul(nearTaper)))
    }

    // Biome-driven natural ground cover palette matched to WorldStreamer.ts terrain PBR green patches
    // (`pineDuff #1d2d1a/#3a4d2a`, `mossyHeather #34502b/#62723f`, multiplied by REGION_PALETTE_UNIFORMS.uGrassTint):
    const patchNoise = tslNoise2D(worldXZ().mul(0.068))
    const microHue = tslNoise2D(worldXZ().mul(0.26))

    const coastalBase = (isShrub ? color('#1b3320').rgb : color('#25391f').rgb).mul(REGION_PALETTE_UNIFORMS.uGrassTint)
    const coastalTip = (
      isShrub
        ? mix(color('#365434'), color('#61445c'), smoothstep(float(0.56), float(0.86), patchNoise))
        : mix(color('#3d572d'), color('#62723f'), patchNoise)
    ).mul(REGION_PALETTE_UNIFORMS.uGrassTint)

    const { uDry, uDormant, uColour } = SEASON_UNIFORMS
    const dryBase = isShrub ? color('#22351f') : color('#3d4224')
    const dryTip = isShrub ? color('#4c5a35') : mix(color('#75783c'), color('#928c4c'), patchNoise)
    const dormantBase = isShrub ? color('#33281e') : color('#4d3f28')
    const dormantTip = isShrub
      ? mix(color('#574636'), color('#6b5540'), patchNoise)
      : mix(color('#8a7448'), color('#a48d5c'), patchNoise)

    // Soft frost-tipped winter sedge (bleached wheat-gold, muted sage & heather-taupe) + frosted rime tips!
    const winterBase = isShrub
      ? mix(color('#24382c'), color('#3b3430'), microHue)
      : mix(color('#5e5342'), color('#6e614e'), microHue)
    const winterBodyTip = isShrub
      ? mix(color('#3c5746'), color('#6c565c'), patchNoise)
      : mix(color('#9c8c72'), color('#c0b197'), patchNoise)
    const frostTipMask = smoothstep(float(0.56), float(0.96), hFrac.add(microHue.mul(0.18).sub(0.08)))
    const winterTip = mix(winterBodyTip, color('#dce7f2'), frostTipMask.mul(isShrub ? 0.58 : 0.72))

    const vegBase = mix(mix(coastalBase, dryBase, uDry), dormantBase, uDormant)
    const seasonTip = mix(mix(coastalTip, dryTip, uDry), dormantTip, uDormant)
    const vegTip = isShrub ? mix(seasonTip, mix(color('#963419'), color('#bf541d'), patchNoise), uColour.mul(0.8)) : seasonTip

    // Marsh reeds & sedge + golden steppe grass aligned with WorldStreamer terrain tones
    const marshBase = color('#1d281a')
    const marshTip = mix(color('#4e5d2b'), color('#7f7a3c'), patchNoise)
    const steppeBase = color('#635a33')
    const steppeTip = mix(color('#9b8644'), color('#b9a35d'), patchNoise)

    const vegWithMarsh = mix(vegBase, marshBase, this.uMarshReed.mul(0.88))
    const tipWithMarsh = mix(vegTip, marshTip, this.uMarshReed.mul(0.88))
    const vegWithSteppe = mix(vegWithMarsh, steppeBase, this.uSteppeGold.mul(0.86))
    const tipWithSteppe = mix(tipWithMarsh, steppeTip, this.uSteppeGold.mul(0.86))

    const finalBase = mix(vegWithSteppe, winterBase, this.uSnowCover.mul(0.88))
    const finalTip = mix(tipWithSteppe, winterTip, this.uSnowCover.mul(0.88))

    // Root AO grounding + warm grazing rim sheen + seamless far color blend into terrain PBR green patches
    const rootAo = mix(float(0.66), float(1.0), smoothstep(float(0.0), float(0.48), hFrac))
    const viewDir = cameraPosition.sub(positionWorld).normalize()
    const grazing = pow(float(1.0).sub(viewDir.y.abs().clamp(0.0, 1.0)), float(2.4)).mul(hFrac).mul(isFarGrass ? 0.14 : 0.24)
    let litCol = mix(finalBase, finalTip, hFrac).mul(rootAo).add(finalTip.mul(grazing))
    if (isFarGrass) {
      const terrainBlend = smoothstep(float(95.0), float(225.0), dist)
      const terrainTarget = mix(finalBase, finalTip, float(0.46))
      litCol = mix(litCol, terrainTarget, terrainBlend.mul(0.72))
    }
    mat.colorNode = litCol

    // Soft upward-blended normals for lush backlit meadow shading
    const worldUpView = transformNormalByViewMatrix(vec3(0.0, 1.0, 0.0), cameraViewMatrix)
    mat.normalNode = mix(normalViewGeometry, worldUpView, float(0.58)).normalize()

    return mat
  }

  public applyOriginShift(delta: THREE.Vector3): void {
    this.nearWork = this.farWork = null
    this.lastRingStep = this.lastFarRingStep = Number.NaN
    this.group.position.sub(delta)
    this.uFocusPos.value.sub(delta)
    this.lastPackCamPos.sub(delta)
    this.needsRepack = true
  }

  public setGrassSuppressed(suppressed: boolean): void {
    if (this.grassSuppressed === suppressed) return
    this.grassSuppressed = suppressed
    this.needsRepack = true
  }

  public getInstanceCount(): number {
    return this.activeCount
  }

  /**
   * Resolves the ground-cover ring center from the active camera when it sits along the consist
   * (e.g. a reversed Car 02/04 window seat up to ~300 m behind trainS) so near grass, shrubs, and reeds
   * always populate the visible window corridor instead of spawning 265 m ahead at the locomotive.
   */
  private resolveCenter(trainS: number, focusPos: THREE.Vector3, camera?: THREE.Camera): number {
    if (camera) {
      const origin = this.spline.originOffset
      const gx = camera.position.x + origin.x
      const gz = camera.position.z + origin.z
      const proj = this.surface.projectWorldXZToSpline(gx, gz)
      if (Number.isFinite(proj.s) && Math.abs(proj.s - trainS) <= 350 && Math.abs(proj.lateralM) <= 120) {
        this.resolvedCenter.set(camera.position.x, focusPos.y, camera.position.z)
        return proj.s
      }
    }
    this.resolvedCenter.copy(focusPos)
    return trainS
  }

  public rebuildAround(trainS: number, focusPos: THREE.Vector3, camera?: THREE.Camera): void {
    finishSteps(this.rebuildSteps(trainS, focusPos, camera))
  }

  public get pending(): boolean {
    return this.nearWork !== null || this.farWork !== null || this.pendingSteps.length > 0 || this.pendingFarSteps.length > 0
  }

  public *rebuildSteps(trainS: number, focusPos: THREE.Vector3, camera?: THREE.Camera): Steps {
    this.group.position.set(0, 0, 0)
    const centerS = this.resolveCenter(trainS, focusPos, camera)
    this.syncHeading(centerS)
    this.uFocusPos.value.copy(this.resolvedCenter)
    this.groundVersion = legHousesVersion() + trackClearanceVersion()
    this.builtUpVersion = stationKitBuiltUpVersion()
    this.routeLeg = this.spline.portland?.leg ?? null
    this.nearWork = this.farWork = null
    this.stepCache.clear()
    this.farStepCache.clear()
    this.pendingSteps.length = 0
    this.pendingFarSteps.length = 0
    this.dirtySteps.clear()
    this.dirtyFarSteps.clear()
    const centerStep = Math.floor(centerS / RING_STEP_M)
    this.lastRingStep = centerStep
    for (let st = centerStep - 5; st <= centerStep + 7; st++) {
      this.stepCache.set(st, this.buildStep(st))
      yield
    }
    const farCenterStep = Math.floor((centerS + FORWARD_LEAD_M) / FAR_STEP_M)
    this.lastFarRingStep = farCenterStep
    for (let fst = farCenterStep - 6; fst <= farCenterStep + 7; fst++) {
      this.farStepCache.set(fst, this.buildFarStep(fst))
      yield
    }
    this.needsRepack = true
    this.packVisibleInstances(this.resolvedCenter, camera)
  }

  private syncHeading(centerS: number): void {
    const smp = this.spline.sampleLocal(centerS)
    const tx = smp.tangent.x
    const tz = smp.tangent.z
    const len = Math.hypot(tx, tz)
    if (len > 1e-5) {
      this.headingXZ.set(tx / len, tz / len)
    }
  }

  public update(
    trainS: number,
    elapsed: number,
    snowCover: number,
    focusPos: THREE.Vector3,
    camera?: THREE.Camera
  ): void {
    this.uWindTime.value = elapsed
    this.uSnowCover.value = snowCover
    const centerS = this.resolveCenter(trainS, focusPos, camera)
    this.syncHeading(centerS)
    this.uFocusPos.value.copy(this.resolvedCenter)
    const lwNow = sampleLandformWeights(centerS, -24)
    this.uMarshReed.value = Math.min(1, lwNow.marsh * 1.6 + lwNow.riverForest * 0.65)
    this.uSteppeGold.value = Math.min(1, lwNow.steppe * 1.5)

    const groundVersion = legHousesVersion() + trackClearanceVersion()
    const builtUpVersion = stationKitBuiltUpVersion()
    const routeLeg = this.spline.portland?.leg ?? null
    if (this.routeLeg !== routeLeg) {
      this.dropStationSteps()
    } else if (this.groundVersion !== groundVersion) {
      this.groundVersion = groundVersion
      this.builtUpVersion = builtUpVersion
      this.markStepsDirty(centerS)
    } else if (this.builtUpVersion !== builtUpVersion) {
      const changed = stationKitBuiltUpChangedStops(this.builtUpVersion)
      this.builtUpVersion = builtUpVersion
      if (!changed || changed.some((stopS) => Math.abs(centerS - stopS) <= STATION_KIT_LOAD_M)) {
        this.markStepsDirty(centerS)
      }
    }

    const frame = `${this.spline.getAnchorS()}:${this.spline.getRebaseVersion()}:${stationKitTerrainVersion()}`
    if (frame !== this.workFrame) {
      this.workFrame = frame
      if (this.nearWork) this.pendingSteps.unshift(this.nearWork.key)
      if (this.farWork) this.pendingFarSteps.unshift(this.farWork.key)
      this.nearWork = this.farWork = null
    }
    const centerStep = Math.floor(centerS / RING_STEP_M)
    if (centerStep !== this.lastRingStep) {
      this.lastRingStep = centerStep
      const minSt = centerStep - 5
      const maxSt = centerStep + 7
      for (const st of this.stepCache.keys()) {
        if (st < minSt || st > maxSt) {
          this.stepCache.delete(st)
          this.dirtySteps.delete(st)
          this.needsRepack = true
        }
      }
      this.pendingSteps.length = 0
      for (let st = minSt; st <= maxSt; st++) {
        if (!this.stepCache.has(st) || this.dirtySteps.has(st)) {
          this.pendingSteps.push(st)
        }
      }
      if (this.pendingSteps.length > 1) {
        this.pendingSteps.sort((a, b) => Math.abs(a - centerStep) - Math.abs(b - centerStep))
      }
    }

    // Forward-biased (+72 m along heading) 240 m far grass continuity ring (-72 m behind .. +240 m ahead)
    const farCenterStep = Math.floor((centerS + FORWARD_LEAD_M) / FAR_STEP_M)
    if (farCenterStep !== this.lastFarRingStep) {
      this.lastFarRingStep = farCenterStep
      const minF = farCenterStep - 6
      const maxF = farCenterStep + 7
      for (const fst of this.farStepCache.keys()) {
        if (fst < minF || fst > maxF) {
          this.farStepCache.delete(fst)
          this.dirtyFarSteps.delete(fst)
          this.needsRepack = true
        }
      }
      this.pendingFarSteps.length = 0
      for (let fst = minF; fst <= maxF; fst++) {
        if (!this.farStepCache.has(fst) || this.dirtyFarSteps.has(fst)) {
          this.pendingFarSteps.push(fst)
        }
      }
      if (this.pendingFarSteps.length > 1) {
        this.pendingFarSteps.sort((a, b) => Math.abs(a - farCenterStep) - Math.abs(b - farCenterStep))
      }
    }

    // Publish only completed steps. Existing cover stays mounted while its replacement builds.
    const end = performance.now() + 3
    for (let band = 0; band < 2; band++) {
      const far = band === 1
      const queue = far ? this.pendingFarSteps : this.pendingSteps
      const cache = far ? this.farStepCache : this.stepCache
      const dirty = far ? this.dirtyFarSteps : this.dirtySteps
      let work = far ? this.farWork : this.nearWork
      const center = far ? farCenterStep : centerStep
      if (work && (work.key < center - (far ? 6 : 5) || work.key > center + 7)) work = null
      while (performance.now() < end) {
        if (!work) {
          const key = queue.shift()
          if (key === undefined) break
          if (cache.has(key) && !dirty.has(key)) continue
          work = { key, steps: far ? this.buildFarStepSteps(key) : this.buildStepSteps(key) }
        }
        const next = work.steps.next()
        if (next.done) {
          cache.set(work.key, next.value)
          dirty.delete(work.key)
          this.needsRepack = true
          work = null
        }
      }
      if (far) this.farWork = work
      else this.nearWork = work
    }

    if (!this.needsRepack && camera) {
      camera.getWorldDirection(this.tmpCamDir)
      if (
        camera.position.distanceToSquared(this.lastPackCamPos) > 4.0 ||
        this.tmpCamDir.dot(this.lastPackCamDir) < 0.999
      ) {
        this.needsRepack = true
      }
    }

    if (this.needsRepack) {
      this.packVisibleInstances(this.resolvedCenter, camera)
    }
  }

  /** Marks existing cached steps dirty for budgeted in-place replacement so ground cover never vanishes for a frame. */
  private markStepsDirty(centerS: number): void {
    this.nearWork = this.farWork = null
    const centerStep = Math.floor(centerS / RING_STEP_M)
    const minSt = centerStep - 5
    const maxSt = centerStep + 7
    this.pendingSteps.length = 0
    for (let st = minSt; st <= maxSt; st++) {
      this.dirtySteps.add(st)
      this.pendingSteps.push(st)
    }
    this.pendingSteps.sort((a, b) => Math.abs(a - centerStep) - Math.abs(b - centerStep))

    const farCenterStep = Math.floor((centerS + FORWARD_LEAD_M) / FAR_STEP_M)
    const minF = farCenterStep - 6
    const maxF = farCenterStep + 7
    this.pendingFarSteps.length = 0
    for (let fst = minF; fst <= maxF; fst++) {
      this.dirtyFarSteps.add(fst)
      this.pendingFarSteps.push(fst)
    }
    this.pendingFarSteps.sort((a, b) => Math.abs(a - farCenterStep) - Math.abs(b - farCenterStep))
  }

  /** A route leg change clears stale cached steps from the previous leg. */
  private dropStationSteps(): void {
    this.groundVersion = legHousesVersion() + trackClearanceVersion()
    this.builtUpVersion = stationKitBuiltUpVersion()
    this.routeLeg = this.spline.portland?.leg ?? null
    this.nearWork = this.farWork = null
    this.stepCache.clear()
    this.farStepCache.clear()
    this.pendingSteps.length = 0
    this.pendingFarSteps.length = 0
    this.dirtySteps.clear()
    this.dirtyFarSteps.clear()
    this.lastRingStep = this.lastFarRingStep = Number.NaN
    this.needsRepack = true
  }

  private buildStep(st: number): CachedCoverStep {
    return finishSteps(this.buildStepSteps(st))
  }

  private *buildStepSteps(st: number): Steps<CachedCoverStep> {
    const s0 = st * RING_STEP_M, seed = sceneryIndex(st, RING_STEP_M)
    const ground = legGroundNear(s0, s0 + RING_STEP_M)
    // Reuse exact Ring 0 vertex heights only within this step. Later builds may see new terrain.
    const heights = new Map<number, number>()
    const location = getLegAtDistance(s0 + RING_STEP_M * 0.5)
    const tundra = aboveTreeLine(location)
    const grassPerStep = tundra ? 0 : 480
    const nearPerStep = tundra ? 0 : 640
    const shrubPerStep = tundra ? 14 : 68
    const segIdx = location.segIndex
    const crS = getSegmentLevelCrossingS(segIdx)
    const route = this.spline.portland
    const usesKit = !route || (route.leg === 'west' && nearestStationKit(s0 + RING_STEP_M * 0.5, STATION_KIT_LOAD_M)?.id === 'boston-south')

    // Pre-sample spline 7 times across this 12m step into reusable scratch buffers (zero GC!)
    const KNOTS = 6
    const knotStep = RING_STEP_M / KNOTS
    const kWX = this.nearKWX
    const kWZ = this.nearKWZ
    const kRX = this.nearKRX
    const kRZ = this.nearKRZ
    const kViad = this.nearKViad
    const kTun = this.nearKTun
    const kShed = this.nearKShed
    const kStat = this.nearKStat
    const kSnow = this.nearKSnow
    for (let k = 0; k <= KNOTS; k++) {
      const smp = this.spline.sampleLocal(s0 + k * knotStep)
      kWX[k] = smp.worldPos.x
      kWZ[k] = smp.worldPos.z
      kRX[k] = smp.flatRight.x
      kRZ[k] = smp.flatRight.z
      kViad[k] = smp.viaductFactor
      kTun[k] = smp.tunnelFactor
      kShed[k] = smp.snowShedFactor
      kStat[k] = smp.stationFactor
      kSnow[k] = smp.snowCover
    }

    const kinds: [number[], number[]] = [[], []]
    const wxyzs: [number[], number[]] = [[], []]
    const bases: [number[], number[]] = [[], []]

    const up = new THREE.Vector3(0, 1, 0)
    const normal = new THREE.Vector3()
    const tiltQ = new THREE.Quaternion()
    const yawQ = new THREE.Quaternion()
    const scaleV = new THREE.Vector3()
    const zeroPos = new THREE.Vector3()
    const mat4 = new THREE.Matrix4()

    for (let i = 0; i < grassPerStep + shrubPerStep + nearPerStep; i++) {
      if (i % 8 === 7) yield
      const isShrub = i >= grassPerStep && i < grassPerStep + shrubPerStep
      const isNear = i >= grassPerStep + shrubPerStep
      const salt = isShrub ? 1 : isNear ? 2 : 0
      const r1 = hash2D(seed * 4.13 + i * 0.67, [7.3, 31.7, 83.1][salt])
      const r2 = hash2D(seed * 7.29 + i * 1.19, [19.9, 47.1, 91.3][salt])
      const r3 = hash2D(seed * 2.83 + i * 1.71, [29.1, 61.3, 97.7][salt])
      const r4 = hash2D(seed * 9.17 + i * 0.53, [41.7, 73.9, 103.9][salt])

      const s = s0 + r1 * RING_STEP_M
      const dm = davisMetres(s)
      if (isTerminusReturnS(s) || countryAtS(s) === 'Greenland' || (dm >= 68 && dm <= davisLengthM - 490)) continue
      const side = r2 < 0.5 ? -1 : 1
      const minLat = side > 0 ? 8.2 : 4.4
      const lateral = isNear
        ? side < 0
          ? -(NEAR_SHOULDER_EDGE_M + Math.pow(r3, 1.7) * 16.0)
          : evaluateTrack2LateralOffset(s) + NEAR_SHOULDER_EDGE_M + Math.pow(r3, 1.7) * 16.0
        : side * (minLat + Math.pow(r3, 1.38) * 44.0)

      const fIdx = r1 * KNOTS
      const k0 = Math.min(KNOTS - 1, Math.floor(fIdx))
      const kt = fIdx - k0
      const viaductFactor = kViad[k0] + (kViad[k0 + 1] - kViad[k0]) * kt
      const tunnelFactor = kTun[k0] + (kTun[k0 + 1] - kTun[k0]) * kt
      const snowShedFactor = kShed[k0] + (kShed[k0 + 1] - kShed[k0]) * kt
      const stationFactor = kStat[k0] + (kStat[k0 + 1] - kStat[k0]) * kt
      const snowCover = kSnow[k0] + (kSnow[k0 + 1] - kSnow[k0]) * kt

      const platLat = lateral * -getStationPlatformSideAtS(s)
      if (viaductFactor > 0.22 && Math.abs(lateral) < 32) continue
      if (tunnelFactor > 0.14 && (Math.abs(lateral) < 22 || (location.leg.legKind === 'subsea-tunnel' && Math.abs(lateral) < 62))) continue
      if (snowShedFactor > 0.14 && Math.abs(lateral) < 18) continue
      if (!ground && stationFactor > 0.10 && (Math.abs(lateral) < 44 || (platLat > -42 && platLat < 78))) continue
      if (crS !== null && Math.abs(s - crS) < 12 && Math.abs(lateral) < 56) continue

      const at = sceneryS(s)
      const clumpField =
        0.5 +
        0.32 * Math.sin(at * 0.14 + lateral * 0.19) +
        0.22 * Math.cos(at * 0.27 - lateral * 0.23)
      if (snowCover > 0.82 && r4 > clumpField * (isShrub ? 0.50 : 0.52)) continue

      const lw = sampleLandformWeights(s, lateral)
      const settle = sampleSettlementDensity(s)
      if (settle.zone === 'approach' && Math.abs(lateral) < 42 && r4 > 0.35) continue

      const groundTri = this.surface.sampleRing0TriangleHeight(s, lateral, heights)
      const y = groundTri.y
      if (y < legWaterY(s) + BEACH_M || (riverSpot(s, lateral)?.out ?? Infinity) < RIVER_BARE_M) continue
      const isWetlandEdge = lw.marsh + lw.riverForest > 0.26
      if (isWetlandEdge) {
        if (y < 0.04) continue
      } else if (lw.coast > 0.20 && y < 1.35) {
        continue
      }

      const slopeApprox = groundTri.slope
      if (slopeApprox > 0.78) continue

      const rx = kRX[k0] + (kRX[k0 + 1] - kRX[k0]) * kt
      const rz = kRZ[k0] + (kRZ[k0 + 1] - kRZ[k0]) * kt
      const wx = kWX[k0] + (kWX[k0 + 1] - kWX[k0]) * kt + rx * lateral
      const wz = kWZ[k0] + (kWZ[k0 + 1] - kWZ[k0]) * kt + rz * lateral
      if (insideStationKitWater(wx, wz) || (route && insideLegWater(wx, wz))) continue
      if (usesKit && insideStationKitCity(s, wx, wz, this.surface.getStopWorldPos())) continue
      if (this.surface.paved(wx, wz)) continue
      if (ground?.near(wx, wz, 0.35) || trackGrassShare(wx, wz) < 1) continue
      if (isShrub && roadBlocksGreenery(wx, wz, y)) continue
      if (r3 >= fieldGrass(openFieldShare(s, lateral), wx, wz)) continue

      normal.set(-rx * slopeApprox * 0.28, 1.0, -rz * slopeApprox * 0.28).normalize()
      tiltQ.setFromUnitVectors(up, normal)
      yawQ.setFromAxisAngle(up, r4 * Math.PI * 2)
      tiltQ.multiply(yawQ)

      const isReed =
        Boolean(this.reedMesh) &&
        !isShrub &&
        lw.marsh + lw.riverForest > 0.22 &&
        y <= 3.2 &&
        r4 > 0.54

      if (isReed) {
        const rScale = 0.78 + r1 * 0.62
        scaleV.set(rScale, rScale * (0.85 + r2 * 0.45), rScale)
      } else {
        const reedBoost = isWetlandEdge && y < 2.4 && !isShrub ? 1.85 : 1.0
        const tussock = isNear && r4 > 0.72
        const scale = isShrub
          ? (tundra ? 0.22 + r4 * 0.31 : 0.58 + r4 * 0.88)
          : isNear
            ? (tussock ? 1.35 + r1 * 0.75 : 0.85 + Math.pow(r4, 1.2) * 0.7)
            : 0.48 + Math.pow(r4, 1.35) * 0.92
        const heightMult = (0.68 + r2 * 0.56) * reedBoost
        scaleV.set(scale * (0.85 + r1 * 0.35), scale * heightMult, scale * (0.85 + r3 * 0.35))
      }

      mat4.compose(zeroPos, tiltQ, scaleV)
      const me = mat4.elements
      const bIdx = side < 0 ? 0 : 1
      const grassKind = Math.abs(lateral) < NEAR_GRASS_LATERAL_MAX_M ? 0 : 4
      kinds[bIdx].push(isReed ? (Math.abs(lateral) < REED_NEAR_LATERAL_M ? 2 : 3) : isShrub ? 1 : grassKind)
      wxyzs[bIdx].push(wx, y - 0.04, wz)
      bases[bIdx].push(me[0], me[1], me[2], me[4], me[5], me[6], me[8], me[9], me[10])
    }

    const finalize = (bIdx: number): CachedCoverSubBucket => {
      const kArr = kinds[bIdx]
      const count = kArr.length
      const kind = new Uint8Array(kArr)
      const worldXYZ = new Float64Array(wxyzs[bIdx])
      const basis9 = new Float32Array(bases[bIdx])
      if (count === 0) {
        return { kind, worldXYZ, basis9, count: 0, sphereWX: 0, sphereWY: 0, sphereWZ: 0, sphereRadius: 0 }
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
      const cy = (minY + maxY) * 0.5 + 0.5
      const cz = (minZ + maxZ) * 0.5
      const radius = Math.hypot(maxX - cx, maxY - cy, maxZ - cz) + 4.0
      return { kind, worldXYZ, basis9, count, sphereWX: cx, sphereWY: cy, sphereWZ: cz, sphereRadius: radius }
    }

    return { stepIdx: st, left: finalize(0), right: finalize(1) }
  }

  /**
   * Deterministic 24 m far-continuity grass step (lean 4-tri tufts, kind = 4) extending visual reach
   * out to 240 m ahead along the train heading (+72 m forward bias) and ±92 m laterally so there is
   * zero visible 68–96 m bald cutoff ring while keeping total triangle count dramatically lower.
   */
  private buildFarStep(fst: number): CachedCoverStep {
    return finishSteps(this.buildFarStepSteps(fst))
  }

  private *buildFarStepSteps(fst: number): Steps<CachedCoverStep> {
    const s0 = fst * FAR_STEP_M, seed = sceneryIndex(fst, FAR_STEP_M)
    const ground = legGroundNear(s0, s0 + FAR_STEP_M)
    const heights = new Map<number, number>()
    const location = getLegAtDistance(s0 + FAR_STEP_M * 0.5)
    const farCount = aboveTreeLine(location) ? 0 : 192
    const segIdx = location.segIndex
    const crS = getSegmentLevelCrossingS(segIdx)
    const route = this.spline.portland
    const usesKit = !route || (route.leg === 'west' && nearestStationKit(s0 + FAR_STEP_M * 0.5, STATION_KIT_LOAD_M)?.id === 'boston-south')

    const KNOTS = 4
    const knotStep = FAR_STEP_M / KNOTS
    const kWX = this.farKWX
    const kWZ = this.farKWZ
    const kRX = this.farKRX
    const kRZ = this.farKRZ
    const kViad = this.farKViad
    const kTun = this.farKTun
    const kShed = this.farKShed
    const kStat = this.farKStat
    const kSnow = this.farKSnow
    for (let k = 0; k <= KNOTS; k++) {
      const smp = this.spline.sampleLocal(s0 + k * knotStep)
      kWX[k] = smp.worldPos.x
      kWZ[k] = smp.worldPos.z
      kRX[k] = smp.flatRight.x
      kRZ[k] = smp.flatRight.z
      kViad[k] = smp.viaductFactor
      kTun[k] = smp.tunnelFactor
      kShed[k] = smp.snowShedFactor
      kStat[k] = smp.stationFactor
      kSnow[k] = smp.snowCover
    }

    const kinds: [number[], number[]] = [[], []]
    const wxyzs: [number[], number[]] = [[], []]
    const bases: [number[], number[]] = [[], []]

    const up = new THREE.Vector3(0, 1, 0)
    const normal = new THREE.Vector3()
    const tiltQ = new THREE.Quaternion()
    const yawQ = new THREE.Quaternion()
    const scaleV = new THREE.Vector3()
    const zeroPos = new THREE.Vector3()
    const mat4 = new THREE.Matrix4()

    for (let i = 0; i < farCount; i++) {
      if (i % 8 === 7) yield
      const r1 = hash2D(seed * 5.71 + i * 0.89, 137.3)
      const r2 = hash2D(seed * 8.13 + i * 1.31, 151.7)
      const r3 = hash2D(seed * 3.47 + i * 1.93, 173.9)
      const r4 = hash2D(seed * 11.23 + i * 0.61, 199.1)

      const s = s0 + r1 * FAR_STEP_M
      const dm = davisMetres(s)
      if (isTerminusReturnS(s) || countryAtS(s) === 'Greenland' || (dm >= 68 && dm <= davisLengthM - 490)) continue
      const side = r2 < 0.5 ? -1 : 1
      const minLat = side > 0 ? evaluateTrack2LateralOffset(s) + NEAR_SHOULDER_EDGE_M : NEAR_SHOULDER_EDGE_M
      const lateral = side * (minLat + Math.pow(r3, 1.35) * 86.0)

      const fIdx = r1 * KNOTS
      const k0 = Math.min(KNOTS - 1, Math.floor(fIdx))
      const kt = fIdx - k0
      const viaductFactor = kViad[k0] + (kViad[k0 + 1] - kViad[k0]) * kt
      const tunnelFactor = kTun[k0] + (kTun[k0 + 1] - kTun[k0]) * kt
      const snowShedFactor = kShed[k0] + (kShed[k0 + 1] - kShed[k0]) * kt
      const stationFactor = kStat[k0] + (kStat[k0 + 1] - kStat[k0]) * kt
      const snowCover = kSnow[k0] + (kSnow[k0 + 1] - kSnow[k0]) * kt

      const platLat = lateral * -getStationPlatformSideAtS(s)
      if (viaductFactor > 0.22 && Math.abs(lateral) < 32) continue
      if (tunnelFactor > 0.14 && (Math.abs(lateral) < 22 || (location.leg.legKind === 'subsea-tunnel' && Math.abs(lateral) < 62))) continue
      if (snowShedFactor > 0.14 && Math.abs(lateral) < 18) continue
      if (!ground && stationFactor > 0.10 && (Math.abs(lateral) < 44 || (platLat > -42 && platLat < 78))) continue
      if (crS !== null && Math.abs(s - crS) < 12 && Math.abs(lateral) < 56) continue
      if (snowCover > 0.82 && r4 > 0.42) continue

      const lw = sampleLandformWeights(s, lateral)
      const settle = sampleSettlementDensity(s)
      if (settle.zone === 'approach' && Math.abs(lateral) < 42 && r4 > 0.35) continue

      const groundTri = this.surface.sampleRing0TriangleHeight(s, lateral, heights)
      const y = groundTri.y
      if (y < legWaterY(s) + BEACH_M || (riverSpot(s, lateral)?.out ?? Infinity) < RIVER_BARE_M) continue
      const isWetlandEdge = lw.marsh + lw.riverForest > 0.26
      if (isWetlandEdge) {
        if (y < 0.04) continue
      } else if (lw.coast > 0.20 && y < 1.35) {
        continue
      }
      if (groundTri.slope > 0.78) continue

      const rx = kRX[k0] + (kRX[k0 + 1] - kRX[k0]) * kt
      const rz = kRZ[k0] + (kRZ[k0 + 1] - kRZ[k0]) * kt
      const wx = kWX[k0] + (kWX[k0 + 1] - kWX[k0]) * kt + rx * lateral
      const wz = kWZ[k0] + (kWZ[k0 + 1] - kWZ[k0]) * kt + rz * lateral
      if (insideStationKitWater(wx, wz) || (route && insideLegWater(wx, wz))) continue
      if (usesKit && insideStationKitCity(s, wx, wz, this.surface.getStopWorldPos())) continue
      if (this.surface.paved(wx, wz)) continue
      if (ground?.near(wx, wz, 0.35) || trackGrassShare(wx, wz) < 1) continue
      if (r3 >= fieldGrass(openFieldShare(s, lateral), wx, wz)) continue

      normal.set(-rx * groundTri.slope * 0.28, 1.0, -rz * groundTri.slope * 0.28).normalize()
      tiltQ.setFromUnitVectors(up, normal)
      yawQ.setFromAxisAngle(up, r4 * Math.PI * 2)
      tiltQ.multiply(yawQ)

      const scale = 0.78 + Math.pow(r4, 1.15) * 0.95
      const heightMult = 0.72 + r2 * 0.52
      scaleV.set(scale * (0.9 + r1 * 0.35), scale * heightMult, scale * (0.9 + r3 * 0.35))
      mat4.compose(zeroPos, tiltQ, scaleV)
      const me = mat4.elements
      const bIdx = side < 0 ? 0 : 1
      kinds[bIdx].push(4)
      wxyzs[bIdx].push(wx, y - 0.04, wz)
      bases[bIdx].push(me[0], me[1], me[2], me[4], me[5], me[6], me[8], me[9], me[10])
    }

    const finalize = (bIdx: number): CachedCoverSubBucket => {
      const kArr = kinds[bIdx]
      const count = kArr.length
      const kind = new Uint8Array(kArr)
      const worldXYZ = new Float64Array(wxyzs[bIdx])
      const basis9 = new Float32Array(bases[bIdx])
      if (count === 0) {
        return { kind, worldXYZ, basis9, count: 0, sphereWX: 0, sphereWY: 0, sphereWZ: 0, sphereRadius: 0 }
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
      const cy = (minY + maxY) * 0.5 + 0.5
      const cz = (minZ + maxZ) * 0.5
      const radius = Math.hypot(maxX - cx, maxY - cy, maxZ - cz) + 4.0
      return { kind, worldXYZ, basis9, count, sphereWX: cx, sphereWY: cy, sphereWZ: cz, sphereRadius: radius }
    }

    return { stepIdx: fst, left: finalize(0), right: finalize(1) }
  }

  private packVisibleInstances(focusPos: THREE.Vector3, camera?: THREE.Camera): void {
    this.group.position.set(0, 0, 0)
    this.needsRepack = false

    const useFrustum = Boolean(camera)
    let p0x = 0, p0y = 0, p0z = 0, p0d = 0
    let p1x = 0, p1y = 0, p1z = 0, p1d = 0
    let p2x = 0, p2y = 0, p2z = 0, p2d = 0
    let p3x = 0, p3y = 0, p3z = 0, p3d = 0
    let p4x = 0, p4y = 0, p4z = 0, p4d = 0
    let p5x = 0, p5y = 0, p5z = 0, p5d = 0
    if (camera) {
      camera.updateMatrixWorld()
      this.projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      this.frustum.setFromProjectionMatrix(this.projScreen)
      this.lastPackCamPos.copy(camera.position)
      camera.getWorldDirection(this.lastPackCamDir)
      const pl = this.frustum.planes
      p0x = pl[0].normal.x; p0y = pl[0].normal.y; p0z = pl[0].normal.z; p0d = pl[0].constant + INSTANCE_FRUSTUM_PAD_M
      p1x = pl[1].normal.x; p1y = pl[1].normal.y; p1z = pl[1].normal.z; p1d = pl[1].constant + INSTANCE_FRUSTUM_PAD_M
      p2x = pl[2].normal.x; p2y = pl[2].normal.y; p2z = pl[2].normal.z; p2d = pl[2].constant + INSTANCE_FRUSTUM_PAD_M
      p3x = pl[3].normal.x; p3y = pl[3].normal.y; p3z = pl[3].normal.z; p3d = pl[3].constant + INSTANCE_FRUSTUM_PAD_M
      p4x = pl[4].normal.x; p4y = pl[4].normal.y; p4z = pl[4].normal.z; p4d = pl[4].constant + INSTANCE_FRUSTUM_PAD_M
      p5x = pl[5].normal.x; p5y = pl[5].normal.y; p5z = pl[5].normal.z; p5d = pl[5].constant + INSTANCE_FRUSTUM_PAD_M
    }

    const originX = this.spline.originOffset.x
    const originZ = this.spline.originOffset.z
    const focusX = focusPos.x
    const focusZ = focusPos.z
    const maxNearDistSq = NEAR_RING_MAX_DIST_M * NEAR_RING_MAX_DIST_M
    const maxFarDistSq = MAX_GRASS_DISTANCE_M * MAX_GRASS_DISTANCE_M
    const headX = this.headingXZ.x
    const headZ = this.headingXZ.y

    const gArr = this.grassMesh.instanceMatrix.array as Float32Array
    const gfArr = this.grassFarMesh.instanceMatrix.array as Float32Array
    const sArr = this.shrubMesh.instanceMatrix.array as Float32Array
    const rArr = this.reedMesh ? (this.reedMesh.instanceMatrix.array as Float32Array) : null
    const rfArr = this.reedFarMesh ? (this.reedFarMesh.instanceMatrix.array as Float32Array) : null

    let gCount = 0
    let gfCount = 0
    let sCount = 0
    let rCount = 0
    let rfCount = 0

    const writeM = (
      dst: Float32Array,
      idx: number,
      basis: Float32Array,
      bOff: number,
      lx: number,
      ly: number,
      lz: number
    ) => {
      const o = idx * 16
      dst[o] = basis[bOff]
      dst[o + 1] = basis[bOff + 1]
      dst[o + 2] = basis[bOff + 2]
      dst[o + 3] = 0
      dst[o + 4] = basis[bOff + 3]
      dst[o + 5] = basis[bOff + 4]
      dst[o + 6] = basis[bOff + 5]
      dst[o + 7] = 0
      dst[o + 8] = basis[bOff + 6]
      dst[o + 9] = basis[bOff + 7]
      dst[o + 10] = basis[bOff + 8]
      dst[o + 11] = 0
      dst[o + 12] = lx
      dst[o + 13] = ly
      dst[o + 14] = lz
      dst[o + 15] = 1
    }

    for (const step of this.stepCache.values()) {
      for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
        const sub = sideIdx === 0 ? step.left : step.right
        if (sub.count === 0) continue

        if (useFrustum) {
          this.tmpSphere.center.set(sub.sphereWX - originX, sub.sphereWY, sub.sphereWZ - originZ)
          this.tmpSphere.radius = sub.sphereRadius + 6.0
          if (!this.frustum.intersectsSphere(this.tmpSphere)) continue
        }

        const wxyz = sub.worldXYZ
        const basis = sub.basis9
        const kind = sub.kind
        for (let i = 0; i < sub.count; i++) {
          const pOff = i * 3
          const lx = wxyz[pOff] - originX
          const ly = wxyz[pOff + 1]
          const lz = wxyz[pOff + 2] - originZ
          const dx = lx - focusX
          const dz = lz - focusZ
          const distSq = dx * dx + dz * dz
          if (distSq > maxNearDistSq) continue

          if (useFrustum) {
            if (
              p0x * lx + p0y * ly + p0z * lz + p0d < 0 ||
              p1x * lx + p1y * ly + p1z * lz + p1d < 0 ||
              p2x * lx + p2y * ly + p2z * lz + p2d < 0 ||
              p3x * lx + p3y * ly + p3z * lz + p3d < 0 ||
              p4x * lx + p4y * ly + p4z * lz + p4d < 0 ||
              p5x * lx + p5y * ly + p5z * lz + p5d < 0
            ) {
              continue
            }
          }

          const k = kind[i]
          const bOff = i * 9
          if (k === 2 && rArr && rCount < MAX_REED_INSTANCES) {
            if (distSq <= 68 * 68) writeM(rArr, rCount++, basis, bOff, lx, ly, lz)
          } else if (k === 3 && rfArr && rfCount < MAX_REED_INSTANCES) {
            if (distSq <= 68 * 68) writeM(rfArr, rfCount++, basis, bOff, lx, ly, lz)
          } else if (k === 1 && sCount < MAX_SHRUB_INSTANCES) {
            writeM(sArr, sCount++, basis, bOff, lx, ly, lz)
          } else if (k === 0 && !this.grassSuppressed && gCount < MAX_GRASS_INSTANCES) {
            writeM(gArr, gCount++, basis, bOff, lx, ly, lz)
          } else if (k === 4 && !this.grassSuppressed && gfCount < MAX_FAR_GRASS_INSTANCES) {
            writeM(gfArr, gfCount++, basis, bOff, lx, ly, lz)
          }
        }
      }
    }

    if (!this.grassSuppressed) {
      for (const step of this.farStepCache.values()) {
        for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
          const sub = sideIdx === 0 ? step.left : step.right
          if (sub.count === 0) continue

          if (useFrustum) {
            this.tmpSphere.center.set(sub.sphereWX - originX, sub.sphereWY, sub.sphereWZ - originZ)
            this.tmpSphere.radius = sub.sphereRadius + 6.0
            if (!this.frustum.intersectsSphere(this.tmpSphere)) continue
          }

          const wxyz = sub.worldXYZ
          const basis = sub.basis9
          for (let i = 0; i < sub.count; i++) {
            if (gfCount >= MAX_FAR_GRASS_INSTANCES) break
            const pOff = i * 3
            const lx = wxyz[pOff] - originX
            const ly = wxyz[pOff + 1]
            const lz = wxyz[pOff + 2] - originZ
            const dx = lx - focusX
            const dz = lz - focusZ
            const distSq = dx * dx + dz * dz
            if (distSq > maxFarDistSq) continue
            // Trim wasted far grass behind the train blind spot (> 84 m behind camera along heading)
            const alongHeading = dx * headX + dz * headZ
            if (alongHeading < -84) continue

            if (useFrustum) {
              if (
                p0x * lx + p0y * ly + p0z * lz + p0d < 0 ||
                p1x * lx + p1y * ly + p1z * lz + p1d < 0 ||
                p2x * lx + p2y * ly + p2z * lz + p2d < 0 ||
                p3x * lx + p3y * ly + p3z * lz + p3d < 0 ||
                p4x * lx + p4y * ly + p4z * lz + p4d < 0 ||
                p5x * lx + p5y * ly + p5z * lz + p5d < 0
              ) {
                continue
              }
            }

            writeM(gfArr, gfCount++, basis, i * 9, lx, ly, lz)
          }
        }
      }
    }

    const markRange = (attr: THREE.InstancedBufferAttribute, count: number) => {
      if (typeof attr.clearUpdateRanges === 'function') {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, count * 16)
      }
      attr.needsUpdate = true
    }

    this.grassMesh.count = gCount
    this.grassMesh.visible = gCount > 0
    if (gCount > 0) markRange(this.grassMesh.instanceMatrix, gCount)

    this.grassFarMesh.count = gfCount
    this.grassFarMesh.visible = gfCount > 0
    if (gfCount > 0) markRange(this.grassFarMesh.instanceMatrix, gfCount)

    this.shrubMesh.count = sCount
    this.shrubMesh.visible = sCount > 0
    if (sCount > 0) markRange(this.shrubMesh.instanceMatrix, sCount)

    if (this.reedMesh) {
      this.reedMesh.count = rCount
      this.reedMesh.visible = rCount > 0
      if (rCount > 0) markRange(this.reedMesh.instanceMatrix, rCount)
    }
    if (this.reedFarMesh) {
      this.reedFarMesh.count = rfCount
      this.reedFarMesh.visible = rfCount > 0
      if (rfCount > 0) markRange(this.reedFarMesh.instanceMatrix, rfCount)
    }

    this.activeCount = gCount + gfCount + sCount + rCount + rfCount
  }

  public dispose(): void {
    this.nearWork = this.farWork = null
    this.stepCache.clear()
    this.farStepCache.clear()
    this.grassGeom.dispose()
    this.grassFarGeom.dispose()
    this.shrubGeom.dispose()
    this.reedGeom?.dispose()
    this.reedFarGeom?.dispose()
    this.grassMat.dispose()
    this.grassFarMat.dispose()
    this.shrubMat.dispose()
    this.reedMat?.dispose()
    disposeObject3D(this.group)
  }
}
