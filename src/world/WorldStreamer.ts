import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  abs,
  attribute,
  cameraPosition,
  cameraViewMatrix,
  color,
  cos,
  float,
  fwidth,
  int,
  mix,
  normalWorld,
  positionWorld,
  pow,
  sin,
  smoothstep,
  step,
  texture,
  transformNormalByViewMatrix,
  uniform,
  uv,
  vec2,
  vec3
} from 'three/tsl'
import { tslFbm3, tslFbm3Pair, tslRidgedFbm2, tslTriplanarFbm } from '../core/tslNoise'
import {
  computeWaterOpticsState,
  createCinematicWaterMaterial,
  syncSharedWaterOpticsUniforms
} from './waterOptics'
import { getProceduralTextureLibrary } from '../core/proceduralPbr'
import { clonePbrSetWithRepeat, getLoadedPbrLibrary, type PbrMaterialLibrary } from '../core/pbrLibrary'
import { GROUND_PBR_SPECS, getLoadedGroundPbr, groundSurfaceNodes, planarXzNormalWorld } from '../core/groundPbr'
import {
  TERRAIN_LAYER_GRANITE,
  TERRAIN_LAYER_GROUND,
  TERRAIN_LAYER_SNOW,
  buildTerrainPbrArrays,
  groundSurfaceArrayNodes,
  type TerrainPbrArrayPack
} from './terrainTextureArray'
import {
  computeCloudShadowOffset,
  computeCloudShadowStrength,
  terrainCloudShadowNode
} from './terrainCloudShadows'
import { disposeChunkOwnedResources, disposeObject3D } from '../core/disposeUtils'
import {
  mergeStaticMeshesByMaterial,
  type AssetRegistry,
  type ModelKey
} from '../core/Assets'
import {
  TERRAIN_LATERAL_OFFSETS,
  isCityCover,
  isBelowWaterPlane,
  isSurveyedCorridor,
  isSurveyedCover,
  evaluateElevation,
  evaluateSurveyLift,
  WorldSpline,
  evaluateTrack2LateralOffset,
  getSegmentLevelCrossingS,
  type SplineSample
} from './WorldSpline'
import { surveyedSecondTrackDrop } from './surveyedRail'
import { lineJoined } from './lineJoins'
import {
  DOUBLE_TRACK_CENTER_LAT_M,
  DOUBLE_TRACK_SPACING_M,
  getLegAtDistance,
  getStationPlatformSideAtS
} from './GlobalRailNetwork'
import { CACHE_HALF_SPAN_S, RING2_HALF_EXTENT_M, UnifiedWorldSurface } from './UnifiedWorldSurface'
import { COVER_CEILING_M } from './stations/trackside'
import { ConcentricTerrainSystem, type ConcentricTerrainStats } from './ConcentricTerrainSystem'
import { sampleBiomeAt } from './BiomeRegistry'
import { SEASON_UNIFORMS } from './SeasonUniforms'
import { FENCE_MIN_BUILT, legLakeOverStop, legLineAt, legScapeCover, legScapePast, legScapeStopS } from './legScape'
import { sampleLandformWeights, sampleSettlementDensity } from './TerrainPatchField'
import { ForestLodSystem, type ForestLodStats, type GroundContactAudit } from './ForestLodSystem'
import { GroundCoverRing } from './GroundCoverRing'
import { BALLAST_BUMP, BALLAST_SHOULDER_IN_M, BALLAST_SHOULDER_OUT_M, BALLAST_SHOULDER_RISE_M, BALLAST_TROUGH_HALF_M, BRIDGE_BED_Y, SLEEPER_PITCH_M, ballastSurface, sharedSleeperGeometry, sleeper3dOpacity, sleeperCoverage } from './trackBedPattern'
import {
  buildBiomeLandmark,
  buildCableStayedBridge,
  buildLevelCrossing,
  buildMountainTunnelSegment,
  buildSettlementApproachCluster,
  buildSnowShedSegment,
  buildSteelTrussBridge,
  buildSubseaTunnelSegment,
  createStructureMaterials,
  type AnimatedBeacon,
  type AnimatedCrossing,
  type StructureSharedMaterials
} from './WorldStructures'
import type { LodState, RenderFoundationUniforms, ZoomShadowPolicy } from '../engine/RenderFoundation'
import { REGION_FIELD_UNIFORMS, REGION_PALETTE_UNIFORMS, updateRegionPaletteUniforms } from './regions/RegionPaletteUniforms'
import { paddyFieldNodes } from './regions/FieldPatternNodes'
import { openFieldColor, openFieldShare } from './openFields'
import { sampleRegionScalar, sampleRegionWeights } from './regions/RegionSampler'
import { RegionAssetStreamer, regionsWantedAt, type RegionAssetStats } from './regions/RegionAssetStreamer'
import type { HubSkylineStats, HubSkylineSystem, WaterTownStats, WaterTownSystem } from './regions/jiangnan/WaterTownKit'
import type { YardTrainBinder } from './stations/yardTrains'
import type { StationLayoutExport, StationSurroundingsDiagnostics, StationSurroundingsSystem } from './stations/StationSurroundings'
import type { RingId } from './stations/StationKitGeometry'
import {
  STATION_KIT_LOAD_M,
  insideStationKitCity,
  stationKitsInRange,
  stationKitTerrain,
  stationTerrainProjectionRange,
  stationTerrainRadius,
  stationKitCorridorCover,
  nearestStationKit,
  stationKitPanorama,
  stationKitTerrainVersion,
  stationPacksIfReady,
  underYardGantry,
  yardGantriesVersion
} from './stations/stationKits'
import type { HorizonBandAtmosphereNodes, HorizonBandStat, HorizonBandSystem } from './regions/horizons/HorizonBandSystem'
import { REGION_REGISTRY } from './regions/RegionRegistry'
import { SNOW_BAND_ABOVE_M, SNOW_BAND_BELOW_M } from '../atmosphere/seasonalSnow'
import { batchBostonCovers } from './boston/BostonCoverBatches'
import { THROAT_S } from './boston/BostonDeparture'
import { HouseFootprints, setLegHouses } from './stations/houseFootprints'
import type { PortlandRoute } from './boston/portland/route'
import type { Leg } from './boston/portland/track'
import { PortlandStationScenes } from './boston/portland/StationScenes'
import { TERMINUS_CAR_PITCH_M as CARRIAGE_PITCH_M, isConsistReversedAtS, isTerminusReturnS, terminusFoldNear } from './terminus'
import type { Trackside } from './trackside'
import { trainWindowSpillNode, uTrainCenter, uTrainForward, uTrainSpill, uTrainSpillShiftM } from './trainWindowSpill'
import { CONCRETE_SLEEPER_TINT, TIMBER_SLEEPER_TINT, concreteSleeperWeightAtS } from './trackside/sleepers'
import { buildBoxGirderBridge, createBoxGirderMaterial } from './regions/BoxGirderBridge'
import { dominantRegion, type RegionWeights } from './regions/RegionSampler'
import type { RegionId } from './regions/RegionSpec'
import { worldXZ } from '../core/worldAnchor'
import { shiftYardGround, yardGroundColor, yardGroundShare } from './stations/yardGround'
import { setDrawnRoadSplat } from './stations/roadSplat'

export const CHUNK_LENGTH_M = 60
/** Brightness the near band carried before the photo scan, so regional palettes keep their tuned level. */
const CODE_RETRY_MS = 15_000
const NEAR_GROUND_GAIN = vec3(1.32, 1.36, 1.12)
const MACRO_RELIEF_FREQ = 0.012
const FAR_ROCK_SCALE = 1 / 80
const HILL_SCAN_SCALE = 0.42
const WIDE_HILL_SCAN_SCALE = 0.10
const SOIL_SCAN_TILE_M = 2.4
const MACRO_RELIEF_STEP_M = 6
const MACRO_RELIEF_GAIN = 9.0
export const CHUNK_BACK_COUNT = 16 // -960m behind train (structures/viaducts/tunnels/bridges)
export const CHUNK_AHEAD_COUNT = 32 // +1,980m ahead of train
export const RING0_BACK_CHUNKS = 12 // -720m Ring 0 high-detail corridor terrain
export const RING0_AHEAD_CHUNKS = 23 // +1,440m Ring 0 high-detail corridor terrain
export const RAIL_GAUGE_M = 1.435
export const HALF_GAUGE_M = RAIL_GAUGE_M * 0.5
const STRUCTURE_SHADOW_DIST_M = 150

/**
 * Full 301m 16-car consist level-crossing occupancy check:
 * `trainS` is Car 02 Lounge (+18.85m behind Loco prow, +273m ahead of Car 16 Tail).
 * Gates lower 180m ahead of Car 02 and stay down until Car 16 Tail clears the crossing (`trainS - 305 <= cr.s`)!
 */
export function isLevelCrossingActiveForConsist(trainS: number, crossingS: number): boolean {
  return trainS + 180 >= crossingS && trainS - 305 <= crossingS
}

export const ADAPTIVE_RAIL_BACK_M = 960
export const ADAPTIVE_RAIL_AHEAD_M = 2432
export const ADAPTIVE_RAIL_TOTAL_SPAN_M = ADAPTIVE_RAIL_BACK_M + ADAPTIVE_RAIL_AHEAD_M // 3,392 m (> 3.1 km!)

/**
 * Adaptive continuous longitudinal sampling offsets relative to anchorS:
 * - [-960..-560]: 16.0m steps (far rear horizon)
 * - [-560..-320]: 6.0m steps (mid rear)
 * - [-320..+420]: 2.0m steps (silky-smooth C2 rails around the entire 301m train + close ahead/behind!)
 * - [+420..+1152]: 6.0m steps (mid ahead)
 * - [+1152..+2432]: 16.0m steps (far ahead horizon)
 */
export function buildAdaptiveRailOffsets(): number[] {
  const offs: number[] = []
  let cur = -ADAPTIVE_RAIL_BACK_M
  offs.push(cur)
  const addRange = (end: number, step: number) => {
    while (cur < end - 1e-6) {
      cur = Math.min(end, cur + step)
      offs.push(cur)
    }
  }
  addRange(-560, 16)
  addRange(-320, 6)
  addRange(420, 2)
  addRange(1152, 6)
  addRange(ADAPTIVE_RAIL_AHEAD_M, 16)
  return offs
}

const ADAPTIVE_RAIL_OFFSETS: readonly number[] = buildAdaptiveRailOffsets()
const ADAPTIVE_RAIL_ROWS = ADAPTIVE_RAIL_OFFSETS.length
// Each crown banks about its own centre. Join the two just outside the 1.3 m sleeper ends.
const BALLAST_TROUGH_Y = -0.2
const BALLAST_SHOULDER_Y = BALLAST_TROUGH_Y + BALLAST_SHOULDER_RISE_M
/** Outer side of one track: [distance from its centre, height, outward lean of the normal, cess]. */
const BALLAST_OUTER_SIDE: readonly (readonly [number, number, number, number])[] = [
  [4.45, -0.52, 0.02, 1],
  [3.12, -0.5, 0.02, 1],
  [3.06, -0.5, 0.3, 0],
  [BALLAST_SHOULDER_OUT_M, BALLAST_SHOULDER_Y, 0.16, 0],
  [BALLAST_SHOULDER_IN_M, BALLAST_SHOULDER_Y, -0.2, 0],
  [BALLAST_TROUGH_HALF_M, BALLAST_TROUGH_Y, -0.2, 0]
]
const BALLAST_INNER_SIDE = BALLAST_OUTER_SIDE.slice(4)
const BALLAST_PROFILE = [
  ...BALLAST_OUTER_SIDE.map(([d, h, n, c]) => [-d, h, -n, c]),
  ...[...BALLAST_INNER_SIDE].reverse(),
  ...BALLAST_INNER_SIDE.map(([d, h, n, c]) => [-d, h, -n, c]),
  ...[...BALLAST_OUTER_SIDE].reverse()
]
const BALLAST_PROFILE_LAT = BALLAST_PROFILE.map((p) => p[0])
const BALLAST_PROFILE_H = BALLAST_PROFILE.map((p) => p[1])
const BALLAST_PROFILE_NR = BALLAST_PROFILE.map((p) => p[2])
const BALLAST_PROFILE_CESS = BALLAST_PROFILE.map((p) => p[3])
const BALLAST_UV_SCALE = 0.42
const BALLAST_UV_ORIGIN_STEP_M = 600

// Keep the full train plus the 90 m fade band in both directions. A reversal retraces
// inbound track, so fetch those physical chunks once, even if outside the scenery pool.
// 15 route chunks plus at most two partial mirror chunks fit the existing 3400 instances.
export function visibleSleeperChunks(centerChunk: number): Set<number> {
  const first = centerChunk - 7
  const last = centerChunk + 7
  const chunks = new Set<number>()
  const fold = terminusFoldNear(centerChunk * CHUNK_LENGTH_M, 8 * CHUNK_LENGTH_M)
  for (let i = first; i <= last; i++) {
    const start = i * CHUNK_LENGTH_M
    const end = start + CHUNK_LENGTH_M
    if (!fold || start <= fold.foldS || end > fold.throatS) chunks.add(i)
    if (!fold || end <= fold.foldS || start >= fold.throatS) continue
    const lo = 2 * fold.foldS - Math.min(fold.throatS, end)
    const hi = 2 * fold.foldS - Math.max(fold.foldS, start)
    for (let j = Math.floor(lo / CHUNK_LENGTH_M); j <= Math.floor(hi / CHUNK_LENGTH_M); j++) chunks.add(j)
  }
  return chunks
}

const MAX_SLEEPERS = 3400
const TERMINAL_MARGIN_M = 60
/** Depth that hides the rails of a second track where a model holds that track. */
const HIDDEN_RAIL_M = 1.5
const MAX_MASTS = 40
const CATENARY_NEAR_BAND_M = 270
/** The track and the land that each leg of the Portland route has past the switch at Worcester. */
const ARM_BUILD_M = 6_000
const ARM_SHOW_M = 3_500
/** Drawn inside the middle ring of land. */
const ARM_LAND_REACH_M = 1_440
const ARM_BED_HALF_M = 4.6
const ARM_RAIL_DROP_M = 0.012
/** Added to the number of a chunk on the north leg past the switch. */
const NORTH_CHUNK = 1e8
/** Until the two tracks are this far apart, one long sleeper carries both. */
const SWITCH_SLEEPER_M = 2.6
const SWITCH_MOTOR_M = 2.3
/** No fence stands this far past the switch. */
const FORK_FENCE_GAP_M = 130
const MAX_SNOW_FENCES = 260
const MAX_CRAGS_PER_VARIANT = 300
const TOTAL_RING0_CHUNKS = RING0_BACK_CHUNKS + RING0_AHEAD_CHUNKS + 1
const STEPS_PER_CHUNK = 10
const ROW_M = CHUNK_LENGTH_M / STEPS_PER_CHUNK
const ARM_ROWS = RING0_AHEAD_CHUNKS * STEPS_PER_CHUNK + 1
const POOLED_CORRIDOR_ROWS = TOTAL_RING0_CHUNKS * STEPS_PER_CHUNK + 1

interface CachedCragItem {
  variant: 0 | 1
  wx: number
  y: number
  wz: number
  basis9: [number, number, number, number, number, number, number, number, number]
  radius: number
}

const LATERAL_OFFSETS = TERRAIN_LATERAL_OFFSETS

interface StreamedChunk {
  index: number
  sStart: number
  sEnd: number
  sMid: number
  midWorldPos: THREE.Vector3
  group: THREE.Group
  shadowTargets: THREE.Mesh[]
  crossings: AnimatedCrossing[]
  beacons: AnimatedBeacon[]
  settlementClusters: THREE.Group[]
  hasSubseaTunnel: boolean
  isTunnelPortalChunk: boolean
}

interface CatenaryMastInstance {
  position: THREE.Vector3
  baseMatrix: THREE.Matrix4
  hidden: boolean
}

function hash2D(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123
  return n - Math.floor(n)
}

function buildFallbackCragGeometry(seed = 1): THREE.BufferGeometry {
  const geom = new THREE.DodecahedronGeometry(1.0, 1)
  const pos = geom.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const warp = 0.8 + 0.3 * Math.sin(x * 3.1 + y * 2.7 + seed) * Math.cos(z * 2.9 - seed)
    pos.setXYZ(i, x * warp * 1.24, y * warp * 0.74, z * warp * 1.06)
  }
  geom.computeVertexNormals()
  return geom
}

/**
 * Authentic European Double-Track Steel Lattice Portal Gantry (`localX = +2.85 m` left of Track 1
 * to `localX = -7.05 m` right of Track 2, spanning `4.20 m` double-track centerlines symmetrically
 * with twin contact-wire registration arms at `localX = 0` and `localX = -4.20`).
 */
const MAST_LEFT_X = 2.85
const MAST_RIGHT_X = -DOUBLE_TRACK_SPACING_M - 2.85
const MAST_COLLISION_BOXES: readonly (readonly [number, number, number, number, number, number])[] = [
  [MAST_LEFT_X - 0.23, -0.2, -0.23, MAST_LEFT_X + 0.23, 7.35, 0.23],
  [MAST_RIGHT_X - 0.23, -0.2, -0.23, MAST_RIGHT_X + 0.23, 7.35, 0.23],
  [MAST_RIGHT_X - 0.2, 5.25, -0.1, MAST_LEFT_X + 0.2, 7.05, 0.1]
]
const MAST_COLLISION_REACH_M = Math.hypot(MAST_LEFT_X - MAST_RIGHT_X, 7.35)

function buildMergedMastGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const leftX = MAST_LEFT_X
  const rightX = MAST_RIGHT_X
  const midX = (leftX + rightX) * 0.5 // -2.10 m
  const spanW = leftX - rightX + 0.36 // 10.26 m

  // Twin vertical galvanized steel H-columns + concrete footings
  for (const cx of [leftX, rightX]) {
    const col = new THREE.BoxGeometry(0.22, 7.45, 0.22)
    col.translate(cx, 3.62, 0)
    parts.push(col)
    const foot = new THREE.BoxGeometry(0.46, 0.45, 0.46)
    foot.translate(cx, 0.08, 0)
    parts.push(foot)
  }

  // Twin horizontal portal truss chords spanning cleanly over BOTH tracks
  const lowerChord = new THREE.BoxGeometry(spanW, 0.14, 0.16)
  lowerChord.translate(midX, 6.38, 0)
  parts.push(lowerChord)

  const upperChord = new THREE.BoxGeometry(spanW, 0.12, 0.14)
  upperChord.translate(midX, 6.96, 0)
  parts.push(upperChord)

  // Crisp Warren lattice truss verticals & diagonals along the cross-beam
  const numBays = 8
  const bayW = (leftX - rightX) / numBays
  for (let bi = 0; bi <= numBays; bi++) {
    const bx = rightX + bi * bayW
    const vert = new THREE.BoxGeometry(0.06, 0.58, 0.08)
    vert.translate(bx, 6.67, 0)
    parts.push(vert)
    if (bi < numBays) {
      const diag = new THREE.BoxGeometry(Math.hypot(bayW, 0.58), 0.055, 0.06)
      diag.rotateZ((bi % 2 === 0 ? 1 : -1) * Math.atan2(0.58, bayW))
      diag.translate(bx + bayW * 0.5, 6.67, 0)
      parts.push(diag)
    }
  }

  // Twin vertical registration droppers + ceramic insulator stacks over Track 1 (0) and Track 2 (-4.20)
  for (const tx of [0, -DOUBLE_TRACK_SPACING_M]) {
    const dropper = new THREE.BoxGeometry(0.07, 0.78, 0.07)
    dropper.translate(tx, 6.02, 0)
    parts.push(dropper)
    const steadyArm = new THREE.BoxGeometry(0.48, 0.055, 0.06)
    steadyArm.translate(tx, 5.68, 0)
    parts.push(steadyArm)
  }

  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  if (!merged) return new THREE.BoxGeometry(0.22, 7.45, 0.22)
  return merged
}

const SNOW_FENCE_BAY_M = CHUNK_LENGTH_M / 6
const SNOW_FENCE_POSTS_PER_BAY = 4

function buildMergedSnowFenceGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < SNOW_FENCE_POSTS_PER_BAY; i++) {
    const post = new THREE.BoxGeometry(0.12, 1.35, 0.12)
    post.translate(0, 0.62, (i * SNOW_FENCE_BAY_M) / SNOW_FENCE_POSTS_PER_BAY)
    parts.push(post)
  }

  for (const y of [0.96, 0.56]) {
    const rail = new THREE.BoxGeometry(0.06, 0.14, SNOW_FENCE_BAY_M + 0.06)
    rail.translate(0.06, y, SNOW_FENCE_BAY_M / 2)
    parts.push(rail)
  }

  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  if (!merged) return new THREE.BoxGeometry(0.12, 1.35, 0.12)
  return merged
}

function smoothBoulderNormals(geom: THREE.BufferGeometry): void {
  const pos = geom.getAttribute('position')
  const norm = geom.getAttribute('normal')
  if (!pos || !norm) {
    geom.computeVertexNormals()
    return
  }
  const accum = new Map<string, [number, number, number]>()
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 200)},${Math.round(pos.getY(i) * 200)},${Math.round(pos.getZ(i) * 200)}`
    const cur = accum.get(key)
    const nx = norm.getX(i)
    const ny = norm.getY(i)
    const nz = norm.getZ(i)
    if (cur) {
      cur[0] += nx
      cur[1] += ny
      cur[2] += nz
    } else {
      accum.set(key, [nx, ny, nz])
    }
  }
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 200)},${Math.round(pos.getY(i) * 200)},${Math.round(pos.getZ(i) * 200)}`
    const cur = accum.get(key)
    if (!cur) continue
    const len = Math.hypot(cur[0], cur[1], cur[2]) || 1
    const sx = cur[0] / len
    const sy = cur[1] / len
    const sz = cur[2] / len
    const bx = norm.getX(i) * 0.22 + sx * 0.78
    const by = norm.getY(i) * 0.22 + sy * 0.78
    const bz = norm.getZ(i) * 0.22 + sz * 0.78
    const bl = Math.hypot(bx, by, bz) || 1
    norm.setXYZ(i, bx / bl, by / bl, bz / bl)
  }
  norm.needsUpdate = true
}

function extractFirstMeshGeometry(
  assets: AssetRegistry | null | undefined,
  key: ModelKey,
  fallbackSeed: number
): { geometry: THREE.BufferGeometry; owned: boolean } {
  if (assets && assets.hasModel(key)) {
    const clone = assets.cloneModel(key, { cloneMaterials: false })
    let found: THREE.BufferGeometry | null = null
    clone.traverse((obj) => {
      if (!found && obj instanceof THREE.Mesh && obj.geometry) {
        const clonedGeom = obj.geometry.clone()
        obj.updateMatrixWorld(true)
        clonedGeom.applyMatrix4(obj.matrixWorld)
        found = clonedGeom
      }
    })
    if (found) return { geometry: found, owned: true }
  }
  return { geometry: buildFallbackCragGeometry(fallbackSeed), owned: true }
}


const WATER_VIEW_M = 4_000

/** One leg of the Portland route just past the switch at Worcester. */
interface ForkArm {
  leg: Leg
  origin: THREE.Vector3
  land: THREE.Mesh
  ballast: THREE.Mesh
  rails: THREE.Mesh
  /** World position of the track at each row of the land. */
  rows: { s: number; x: number; z: number }[]
}

export class WorldStreamer {
  public readonly group = new THREE.Group()
  private readonly chunksGroup = new THREE.Group()
  private readonly pooledPropsGroup = new THREE.Group()
  private readonly pooledRailRibbonGroup = new THREE.Group()
  private readonly pooledTerrainGroup = new THREE.Group()
  private readonly spline: WorldSpline
  private readonly assets: AssetRegistry | null
  private readonly chunks = new Map<number, StreamedChunk>()

  public readonly unifiedSurface: UnifiedWorldSurface
  public readonly concentricTerrain: ConcentricTerrainSystem
  public readonly forestLod: ForestLodSystem
  public readonly groundCover: GroundCoverRing
  public onChunksChanged?: () => void

  // Shared PBR + TSL materials
  private terrainPbrArrays: TerrainPbrArrayPack | null = null
  private readonly terrainMat: THREE.MeshStandardNodeMaterial
  private readonly ballastMat: THREE.MeshStandardNodeMaterial
  private readonly railMat: THREE.MeshStandardNodeMaterial
  private readonly sleeperMat: THREE.MeshStandardNodeMaterial
  private readonly concreteSleeperMat: THREE.MeshStandardNodeMaterial
  private readonly viaductStoneMat: THREE.MeshStandardNodeMaterial
  private readonly catenarySteelMat: THREE.MeshStandardNodeMaterial
  private readonly boulderMat: THREE.MeshStandardNodeMaterial
  private readonly fenceWoodMat: THREE.MeshStandardNodeMaterial
  private readonly warmLampMat: THREE.MeshStandardNodeMaterial
  private readonly structureMats: StructureSharedMaterials

  // Pooled global InstancedMeshes -> drops ~200+ per-chunk draw calls down to 5!
  private readonly sleeperGeom: THREE.BoxGeometry
  private readonly sleeperMesh: THREE.InstancedMesh
  private readonly concreteSleeperMesh: THREE.InstancedMesh
  private readonly mastGeom: THREE.BufferGeometry
  private readonly mastMesh: THREE.InstancedMesh
  private readonly mastInstances: CatenaryMastInstance[] = []
  private trackside: Trackside | null = null
  private readonly tracksideCtx = {
    sampleLocal: (s: number) => this.spline.sampleLocal(s),
    track2LateralM: evaluateTrack2LateralOffset,
    // The global signal blocks face the opposite way. Don't show an invented
    // aspect or speed board for the unsignalled local route.
    skip: (s: number, smp: SplineSample) => this.spline.bostonDeparture || isTerminusReturnS(s) || smp.tunnelFactor > 0.2 || smp.viaductFactor > 0.3 || smp.snowShedFactor > 0.2,
    sampleGroundY: (smp: SplineSample, lat: number) => this.unifiedSurface.evaluateCorridorPoint(smp, lat).height,
    nearLevelCrossing: (s: number) => {
      const crS = getSegmentLevelCrossingS(getLegAtDistance(s).segIndex)
      return crS !== null && Math.abs(s - crS) < 26
    },
    insideCity: (s: number, wx: number, wz: number) =>
      Boolean(insideStationKitCity(s, wx, wz, this.unifiedSurface.getStopWorldPos()) || stationKitCorridorCover(wx, wz)),
    isTerminusReturn: (s: number) => this.outsideBostonRail(s) || this.besideSwitch(s) || (!this.spline.portland && isTerminusReturnS(s)),
    hasOverhead: (s: number) => this.spline.portland?.overhead(s) ?? true,
    stationFence: (s: number, side: -1 | 1) => this.spline.portland?.stationFence(s, side) ?? false,
    catenarySteelMat: undefined as THREE.Material | undefined
  }
  private tracksideRange: [number, number, number] | null = null
  private tracksideDisposed = false
  private readonly fenceGeom: THREE.BufferGeometry
  private readonly fenceMesh: THREE.InstancedMesh
  private readonly cragGeomA: THREE.BufferGeometry
  private readonly cragGeomB: THREE.BufferGeometry
  private readonly cragMeshA: THREE.InstancedMesh
  private readonly cragMeshB: THREE.InstancedMesh
  private readonly cragChunkCache = new Map<number, CachedCragItem[]>()
  private readonly sleeperChunkCache = new Map<number, { count: number; worldXYZ: Float64Array; basis9: Float32Array; concrete: Uint8Array; single: Uint8Array }>()
  private lastPooledMinChunk = Number.NaN
  private cachedCorridorSamples: SplineSample[] = []
  private cragsNeedRepack = true
  private readonly cragFrustum = new THREE.Frustum()
  private readonly cragProjScreen = new THREE.Matrix4()
  private readonly cragSphere = new THREE.Sphere()
  private readonly lastCragCamPos = new THREE.Vector3(Number.NaN, Number.NaN, Number.NaN)
  private readonly lastCragCamDir = new THREE.Vector3(0, 0, -1)
  private readonly tmpCragCamDir = new THREE.Vector3()

  // Pre-allocated dynamic pooled corridor meshes (ZERO runtime BufferGeometry allocations/leaks!)
  private readonly arms: ForkArm[] = []
  private readonly armsGroup = new THREE.Group()
  private lastRibbonEndS = Infinity
  private liveRibbonEndS = Infinity
  private readonly pooledTerrainMesh: THREE.Mesh
  private readonly pooledBallastMesh: THREE.Mesh
  private readonly pooledRailsMesh: THREE.Mesh

  // Beer-Lambert Fjord, River & Frozen Mirror Lake Water + Night Carriage Spill
  private readonly waterMesh: THREE.Mesh
  private readonly uWaterTime = uniform(0.0)
  private readonly uSunDir = uniform(new THREE.Vector3(0.5, 0.4, 0.6))
  private readonly uSkyHorizon = uniform(new THREE.Color('#c2dcf0'))
  private readonly uSkyZenith = uniform(new THREE.Color('#1f59a4'))
  private readonly uSunColor = uniform(new THREE.Color('#fff2cf'))
  private readonly uDaylight = uniform(0.85)
  private readonly uGlobalSnowBoost = uniform(0.85)
  private readonly uWetness = uniform(0.05)
  private readonly uFrozenLake = uniform(0.0)
  private readonly uAuroraVisibility = uniform(0.0)
  private readonly uMarshWater = uniform(0.0)
  private readonly uWaterActive = uniform(0.0)
  private readonly uWaterWind = uniform(0.45)
  private readonly uWaterOvercast = uniform(0.08)
  private readonly uWaterCalm = uniform(0.28)
  private readonly uWaterFoam = uniform(0.20)
  private readonly uTrainCenter = uTrainCenter
  /** Render-space x, z of a kit stop with real terrain, and its radius (0 = none): the real hills get no altitude snow line. */
  private readonly uSnowLineM = uniform(4000)
  private readonly uElevDatumM = uniform(0)
  private readonly uFreshSnow = uniform(0)
  private readonly uTrainForward = uTrainForward
  private readonly uTrainSpill = uTrainSpill
  private readonly uTrainSpillShiftM = uTrainSpillShiftM
  private readonly uBridgeShadowActive = uniform(0.0)
  private readonly uAerialHazeBoost: THREE.UniformNode<'float', number>
  // Road Stage B2: dedicated 1x1 zero placeholder + scene-space corridor road-splat SDF uniforms (0 extra draw calls)
  private readonly roadSplatPlaceholder = (() => {
    const tex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat)
    tex.name = 'TerrainRoadSplatPlaceholder'
    tex.colorSpace = THREE.NoColorSpace
    tex.flipY = false
    tex.wrapS = THREE.ClampToEdgeWrapping
    tex.wrapT = THREE.ClampToEdgeWrapping
    tex.minFilter = THREE.LinearFilter
    tex.magFilter = THREE.LinearFilter
    tex.generateMipmaps = false
    tex.needsUpdate = true
    return tex
  })()
  private roadSplatTexNode: ReturnType<typeof texture> | null = null
  private activeRoadSplatTex: THREE.Texture | null = null
  private readonly uRoadSplatOrigin = uniform(new THREE.Vector2(0, 0))
  private readonly uRoadSplatAxisU = uniform(new THREE.Vector2(0, 0))
  private readonly uRoadSplatAxisV = uniform(new THREE.Vector2(0, 0))
  private readonly uRoadSplatBias = uniform(new THREE.Vector2(-1, -1))
  private readonly uRoadSplatActive = uniform(0.0)
  // Zero-texture world-anchored procedural moving cloud shadows across mid/far terrain
  private readonly uCloudShadowOffset = uniform(new THREE.Vector2(0, 0))
  private readonly uCloudShadowStrength = uniform(0.0)
  private readonly regionAssets: RegionAssetStreamer | null
  private waterTowns: WaterTownSystem | null = null
  private hubSkyline: HubSkylineSystem | null = null
  private readonly portlandStations = new PortlandStationScenes()
  private stationSurroundings: StationSurroundingsSystem | null = null
  private stationSurroundingsLoading = false
  private heroStationBinder: ((id: string, heroRoot: THREE.Object3D) => () => void) | null = null
  private yardTrainBinder: YardTrainBinder | null = null
  private stationKitBooting = false
  private stationRingFlags: Partial<Record<RingId, boolean>> = {}
  private asyncCompile: ((obj: THREE.Object3D, distinct?: boolean) => Promise<void>) | null = null
  private lastKitElapsed = -1
  private lastKitTerrainVersion = stationKitTerrainVersion()
  private horizonBands: HorizonBandSystem | null = null
  private horizonBandsLoading = false
  private horizonAtmosphere: HorizonBandAtmosphereNodes | null = null
  private boxGirderMat: THREE.MeshStandardNodeMaterial | null = null
  private waterTownsLoading = false
  private regionKitCheckS = Number.NaN
  private wantWaterTowns = false
  private disposed = false
  private lastRegionWeights: RegionWeights | null = null
  private lastUpdateElapsed = -1

  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0)
  private readonly tmpMastMat = new THREE.Matrix4()
  private readonly tmpBoomSeg = new THREE.Line3()
  private readonly tmpMastCenter = new THREE.Vector3()
  private readonly tmpMastClosest = new THREE.Vector3()
  private readonly tmpMastPoint = new THREE.Vector3()
  private lastCenterChunk = Number.NaN
  private yardGantryVersion = yardGantriesVersion()
  private pendingCorridorStage: 0 | 1 | 2 | 3 | 4 = 0
  private pendingCorridorMeta: {
    centerChunk: number
    minChunk: number
    maxChunk: number
    landmarksChanged: boolean
    pendingBuildChunks: number[]
    adaptiveSamples: SplineSample[] | null
  } | null = null
  public readonly lastTimings = {
    concentricTerrainMs: 0,
    forestLodMs: 0,
    groundCoverMs: 0,
    chunkRebuildMs: 0,
    miscMs: 0
  }

  private readonly terrainArraySize: number | undefined

  constructor(
    spline: WorldSpline,
    assets?: AssetRegistry | null,
    renderUniforms?: RenderFoundationUniforms,
    options?: { terrainArraySize?: number }
  ) {
    this.spline = spline
    this.assets = assets ?? null
    this.terrainArraySize = options?.terrainArraySize
    this.uAerialHazeBoost = renderUniforms?.uAerialHazeBoost ?? uniform(0.0)
    this.group.name = 'WorldStreamer'
    this.chunksGroup.name = 'StreamedChunks'
    this.pooledPropsGroup.name = 'PooledCorridorProps'
    this.pooledRailRibbonGroup.name = 'PooledRailRibbon'
    this.pooledTerrainGroup.name = 'PooledCorridorTerrainGroup'
    this.group.add(this.chunksGroup, this.pooledPropsGroup, this.pooledRailRibbonGroup, this.pooledTerrainGroup, this.armsGroup)

    const pbr = getProceduralTextureLibrary()
    const webp = getLoadedPbrLibrary()

    // Single Authoritative Continuous World Surface (shared by Ring 0/1/2, ForestLod, GroundCover & props!)
    this.unifiedSurface = new UnifiedWorldSurface(spline)

    // 1. Upgraded Triplanar WebP PBR + TSL Multi-Biome Terrain Material (shared across Ring 0, Ring 1, Ring 2!)
    this.terrainMat = this.createTerrainMaterial(pbr, webp)

    // 2-Ring Seamless Outer Terrain System (Ring 1 Mid ±1,200m + Ring 2 Far ±3,800m -> 2 draw calls!)
    this.concentricTerrain = new ConcentricTerrainSystem(spline, this.unifiedSurface, this.terrainMat)
    this.group.add(this.concentricTerrain.group)

    // Overland-Grade 3-Tier Forest LOD & Streaming Near-Field Ground Cover Ring
    this.forestLod = new ForestLodSystem(spline, this.assets, this.unifiedSurface, renderUniforms)
    this.groundCover = new GroundCoverRing(spline, this.assets, this.unifiedSurface)
    this.group.add(this.forestLod.group, this.groundCover.group)

    const registry = this.assets
    this.regionAssets = registry
      ? new RegionAssetStreamer({
          load: (url) => registry.loadRegionAsset(url),
          release: (url) => registry.releaseRegionAsset(url)
        })
      : null

    const buildTrainWindowSpill = trainWindowSpillNode

    // 2. Crushed Granite Ballast, Brushed Steel Rails & Timber Sleepers (Shared WebP PBR + weather-wetness reactive!)
    const railMetalSet = clonePbrSetWithRepeat(webp?.brushedMetal, 0.6, 0.6)
    const sleeperWoodSet = clonePbrSetWithRepeat(webp?.smokedWalnut, 0.8, 0.8)
    const sleeperConcreteSet = clonePbrSetWithRepeat(webp?.archConcrete, 0.8, 0.8)
    const ashlarSet = clonePbrSetWithRepeat(webp?.ashlarStone, 0.25, 0.25)
    const cragRockSet = clonePbrSetWithRepeat(webp?.alpineGranite, 0.35, 0.35)

    const bedLat = uv().x.div(BALLAST_UV_SCALE)
    const bedAcross = abs(bedLat).min(abs(bedLat.sub(attribute('aTrack2Lat', 'float'))))
    const sleeperCov = sleeperCoverage(bedAcross, uv().y.div(BALLAST_UV_SCALE))
    const sleeperUv = vec2(bedAcross, uv().y.div(BALLAST_UV_SCALE)).mul(0.8)
    const timberAlbedo = sleeperWoodSet.albedo ? texture(sleeperWoodSet.albedo, sleeperUv).rgb.mul(color(TIMBER_SLEEPER_TINT)) : color('#3a2c22')
    const concreteAlbedo = sleeperConcreteSet.albedo ? texture(sleeperConcreteSet.albedo, sleeperUv).rgb.mul(color(CONCRETE_SLEEPER_TINT)) : color('#8f8b83')
    const sleeperAlbedo = mix(timberAlbedo, concreteAlbedo, attribute('aConcrete', 'float'))

    const groundScans = getLoadedGroundPbr()
    if (groundScans) {
      this.ballastMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.94, metalness: 0.04 })
      const cessW = attribute('aCess', 'float')
      const ballastScan = ballastSurface(worldXZ(), bedAcross)
      const cessScan = groundSurfaceNodes(groundScans.cess, worldXZ())
      const luma = vec3(0.2126, 0.7152, 0.0722)
      const cessGrain = cessScan.albedo.dot(luma).div(vec3(...GROUND_PBR_SPECS.cess.meanLinear).dot(luma))
      const cessCol = mix(cessScan.albedo, yardGroundColor(cessGrain), yardGroundShare())
      const bedDry = mix(mix(ballastScan.albedo, cessCol, cessW), sleeperAlbedo, sleeperCov)
      this.ballastMat.colorNode = mix(bedDry, bedDry.mul(0.60), this.uWetness.mul(0.75))
      const bedNormalTS = vec3(mix(ballastScan.normalTS, cessScan.normalTS, cessW)).normalize()
      const bedNormalWorld = planarXzNormalWorld(bedNormalTS, normalWorld, mix(float(BALLAST_BUMP), float(1.1), cessW))
      this.ballastMat.normalNode = transformNormalByViewMatrix(bedNormalWorld, cameraViewMatrix).normalize()
      const bedRough = mix(ballastScan.roughness, cessScan.roughness, cessW)
      this.ballastMat.roughnessNode = mix(mix(bedRough, float(0.9), sleeperCov), float(0.26), this.uWetness.mul(0.84))
    } else {
      this.ballastMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.94, metalness: 0.04 })
      this.ballastMat.colorNode = mix(color('#6b6560'), sleeperAlbedo, sleeperCov)
    }
    this.ballastMat.emissiveNode = buildTrainWindowSpill(4.6, 0.44)

    this.railMat = new THREE.MeshStandardNodeMaterial({
      color: '#b4bec9',
      normalMap: railMetalSet.normal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.22,
      metalness: 0.9
    })
    this.railMat.roughnessNode = mix(float(0.22), float(0.09), this.uWetness.mul(0.85))
    this.railMat.emissiveNode = buildTrainWindowSpill(3.2, 0.56)

    this.sleeperMat = new THREE.MeshStandardNodeMaterial({
      color: TIMBER_SLEEPER_TINT,
      map: sleeperWoodSet.albedo,
      normalMap: sleeperWoodSet.normal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: sleeperWoodSet.roughness,
      roughness: sleeperWoodSet.roughness ? 0.96 : 0.88,
      metalness: 0.05,
      alphaTest: 0.5
    })
    this.sleeperMat.opacityNode = sleeper3dOpacity(cameraPosition.sub(positionWorld).length())
    this.concreteSleeperMat = new THREE.MeshStandardNodeMaterial({
      color: CONCRETE_SLEEPER_TINT,
      map: sleeperConcreteSet.albedo,
      normalMap: sleeperConcreteSet.normal,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: sleeperConcreteSet.roughness,
      roughness: 0.9,
      metalness: 0.02,
      alphaTest: 0.5
    })
    this.concreteSleeperMat.name = 'TrackSleeperConcrete'
    this.concreteSleeperMat.opacityNode = sleeper3dOpacity(cameraPosition.sub(positionWorld).length())

    // 3. Weathered Ashlar Stone Masonry Viaduct (1024px WebP PBR + TSL Snow Coping + Wet Waterline Piers + Night Window Spill!)
    const stoneNormalMap = ashlarSet.normal ?? pbr?.ashlarStone.normal ?? null
    const stoneRoughMap = ashlarSet.roughness ?? pbr?.ashlarStone.roughness ?? null
    const stoneAlbedoMap = ashlarSet.albedo ?? pbr?.ashlarStone.albedo ?? null
    this.viaductStoneMat = new THREE.MeshStandardNodeMaterial({
      color: '#889099',
      normalMap: stoneNormalMap,
      normalScale: new THREE.Vector2(1.32, 1.32),
      roughnessMap: stoneRoughMap,
      roughness: 0.86,
      metalness: 0.05
    })
    const stoneUv = vec2(positionWorld.x.add(positionWorld.z).mul(0.16), positionWorld.y.mul(0.18))
    const stoneGrain = tslTriplanarFbm(positionWorld, normalWorld, 0.22)
    const stoneBase = stoneAlbedoMap
      ? texture(stoneAlbedoMap, stoneUv).rgb.mul(mix(float(0.84), float(1.14), stoneGrain))
      : mix(color('#5e646d'), color('#939aa3'), stoneGrain)
    // Dark capillary-rise wet waterline band & subtle tidal moss right where stone piers meet water (y = 0..3.2m)!
    const wetPierMask = float(1.0)
      .sub(smoothstep(float(0.1), float(3.25), positionWorld.y.add(stoneGrain.mul(1.05).sub(0.35))))
      .mul(this.uWaterActive)
      .clamp(0.0, 1.0)
    const algaeBand = float(1.0)
      .sub(smoothstep(float(0.1), float(1.45), positionWorld.y.add(stoneGrain.mul(0.5))))
      .mul(this.uWaterActive)
      .mul(float(1.0).sub(this.uFrozenLake))
    const wetStone = mix(stoneBase.mul(0.34), color('#182824'), algaeBand.mul(0.46))
    const rainDarkStone = mix(stoneBase, stoneBase.mul(0.64), this.uWetness.mul(0.68))
    const stoneWithWet = mix(rainDarkStone, wetStone, wetPierMask.mul(0.95))

    const stoneSnowTop = smoothstep(float(0.68), float(0.92), normalWorld.y)
      .mul(this.uGlobalSnowBoost)
      .mul(float(1.0).sub(wetPierMask))
      .mul(0.84)
    this.viaductStoneMat.colorNode = mix(stoneWithWet, color('#e6eef6'), stoneSnowTop)
    const stoneTexRough = stoneRoughMap ? texture(stoneRoughMap, stoneUv).r : float(0.86)
    const rainStoneRough = mix(stoneTexRough, float(0.20), this.uWetness.mul(0.88))
    this.viaductStoneMat.roughnessNode = mix(
      mix(rainStoneRough, float(0.68), stoneSnowTop),
      float(0.14),
      wetPierMask.mul(0.95)
    )
    this.viaductStoneMat.emissiveNode = buildTrainWindowSpill(4.5, 0.48)

    this.catenarySteelMat = new THREE.MeshStandardNodeMaterial({
      color: '#434d58',
      normalMap: railMetalSet.normal,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: railMetalSet.roughness,
      roughness: railMetalSet.roughness ? 0.92 : 0.45,
      metalness: 0.72
    })
    // Gently soften dark gantry steel against bright alpine slopes at far horizon zoom so lattice trusses don't shimmer
    this.catenarySteelMat.colorNode = mix(
      color('#434d58'),
      color('#687482'),
      this.uAerialHazeBoost.mul(0.45)
    )
    this.tracksideCtx.catenarySteelMat = this.catenarySteelMat
    this.fenceWoodMat = new THREE.MeshStandardNodeMaterial({
      color: '#735a46',
      map: sleeperWoodSet.albedo,
      normalMap: sleeperWoodSet.normal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: sleeperWoodSet.roughness,
      roughness: sleeperWoodSet.roughness ? 0.96 : 0.88,
      metalness: 0.04
    })
    this.warmLampMat = new THREE.MeshStandardNodeMaterial({
      color: '#fff1d0',
      emissive: '#ffc464',
      emissiveIntensity: 3.2,
      roughness: 0.2
    })

    // 4. Weathered Granite Crag Material (softened vertex normals + 0.55 normalScale eliminating stark black/white wireframe boulders!)
    this.boulderMat = new THREE.MeshStandardNodeMaterial({
      color: '#67717c',
      normalMap: cragRockSet.normal ?? pbr?.ashlarStone.normal ?? null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: cragRockSet.roughness,
      roughness: 0.88,
      metalness: 0.03
    })
    const rockPattern = tslTriplanarFbm(positionWorld, normalWorld, 0.30)
    const rockStrata = sin(positionWorld.y.mul(1.65).add(rockPattern.mul(3.6))).mul(0.5).add(0.5)
    const rockBaseProc = mix(
      mix(color('#49535f'), color('#7b8694'), rockPattern),
      color('#626d78'),
      rockStrata.mul(0.32)
    )
    const rockUv = vec2(positionWorld.x.add(positionWorld.z).mul(0.22), positionWorld.y.mul(0.24))
    const rockBase = cragRockSet.albedo
      ? mix(rockBaseProc, rockBaseProc.mul(texture(cragRockSet.albedo, rockUv).rgb.mul(1.14)), float(0.42))
      : rockBaseProc
    const rockMoss = smoothstep(float(0.38), float(0.74), normalWorld.y).mul(
      float(1.0).sub(this.uGlobalSnowBoost.mul(0.85))
    )
    const rockSnow = smoothstep(float(0.52), float(0.84), normalWorld.y)
      .mul(this.uGlobalSnowBoost)
      .mul(0.78)
    const rockWithMoss = mix(rockBase, color('#3b4e38'), rockMoss.mul(0.42))
    const rockRainDark = mix(rockWithMoss, rockWithMoss.mul(0.66), this.uWetness.mul(0.60))
    this.boulderMat.colorNode = mix(rockRainDark, color('#dfe9f4'), rockSnow)
    const boulderBaseRough = cragRockSet.roughness ? texture(cragRockSet.roughness, rockUv).r : float(0.86)
    this.boulderMat.roughnessNode = mix(
      mix(boulderBaseRough, float(0.22), this.uWetness.mul(0.86)),
      float(0.72),
      rockSnow
    )

    this.structureMats = createStructureMaterials(pbr, this.viaductStoneMat, this.warmLampMat, {
      uWetness: this.uWetness,
      uSnowCover: this.uGlobalSnowBoost
    })

    // Global Pooled Corridor InstancedMeshes
    this.sleeperGeom = sharedSleeperGeometry()
    this.sleeperMesh = new THREE.InstancedMesh(this.sleeperGeom, this.sleeperMat, MAX_SLEEPERS)
    this.sleeperMesh.name = 'PooledSleepers'
    this.sleeperMesh.count = 0
    this.sleeperMesh.frustumCulled = false
    this.sleeperMesh.receiveShadow = true
    this.sleeperMesh.castShadow = false
    this.concreteSleeperMesh = new THREE.InstancedMesh(this.sleeperGeom, this.concreteSleeperMat, MAX_SLEEPERS)
    this.concreteSleeperMesh.name = 'PooledSleepersConcrete'
    this.concreteSleeperMesh.count = 0
    this.concreteSleeperMesh.visible = false
    this.concreteSleeperMesh.frustumCulled = false
    this.concreteSleeperMesh.receiveShadow = true
    this.concreteSleeperMesh.castShadow = false

    this.mastGeom = buildMergedMastGeometry()
    this.mastMesh = new THREE.InstancedMesh(this.mastGeom, this.catenarySteelMat, MAX_MASTS)
    this.mastMesh.name = 'PooledCatenaryMasts'
    this.mastMesh.count = 0
    this.mastMesh.frustumCulled = false
    this.mastMesh.receiveShadow = false
    this.mastMesh.castShadow = false

    this.fenceGeom = buildMergedSnowFenceGeometry()
    this.fenceMesh = new THREE.InstancedMesh(this.fenceGeom, this.fenceWoodMat, MAX_SNOW_FENCES)
    this.fenceMesh.name = 'PooledSnowFences'
    this.fenceMesh.count = 0
    this.fenceMesh.frustumCulled = false
    this.fenceMesh.receiveShadow = true
    this.fenceMesh.castShadow = false

    this.cragGeomA = extractFirstMeshGeometry(this.assets, 'boulder-crag-a', 1).geometry
    this.cragGeomB = extractFirstMeshGeometry(this.assets, 'boulder-crag-b', 2).geometry
    smoothBoulderNormals(this.cragGeomA)
    smoothBoulderNormals(this.cragGeomB)
    this.cragMeshA = new THREE.InstancedMesh(this.cragGeomA, this.boulderMat, MAX_CRAGS_PER_VARIANT)
    this.cragMeshA.name = 'PooledGraniteCragsA'
    this.cragMeshA.count = 0
    this.cragMeshA.frustumCulled = false
    this.cragMeshA.castShadow = false
    this.cragMeshA.receiveShadow = true

    this.cragMeshB = new THREE.InstancedMesh(this.cragGeomB, this.boulderMat, MAX_CRAGS_PER_VARIANT)
    this.cragMeshB.name = 'PooledGraniteCragsB'
    this.cragMeshB.count = 0
    this.cragMeshB.frustumCulled = false
    this.cragMeshB.castShadow = false
    this.cragMeshB.receiveShadow = true

    this.pooledTerrainMesh = this.allocatePooledTerrainMesh()
    this.pooledBallastMesh = this.allocatePooledBallastMesh()
    this.pooledRailsMesh = this.allocatePooledRailsMesh()

    this.pooledPropsGroup.add(
      this.sleeperMesh,
      this.concreteSleeperMesh,
      this.mastMesh,
      this.fenceMesh,
      this.cragMeshA,
      this.cragMeshB
    )
    void import('./trackside').then(({ Trackside }) => {
      if (this.tracksideDisposed) return
      this.trackside = new Trackside()
      this.pooledPropsGroup.add(...this.trackside.groups)
      if (this.tracksideRange) {
        this.trackside.rebuild(this.tracksideRange[0], this.tracksideRange[1], this.tracksideCtx, this.tracksideRange[2])
      }
    })
    this.pooledTerrainGroup.add(this.pooledTerrainMesh)
    this.pooledRailRibbonGroup.add(
      this.pooledBallastMesh,
      this.pooledRailsMesh
    )

    // 5. Beer-Lambert Fjord / River / Frozen Mirror Lake Surface
    this.waterMesh = this.createWaterMesh()
    this.group.add(this.waterMesh)
  }

  private createTerrainMaterial(
    pbr: ReturnType<typeof getProceduralTextureLibrary>,
    webp: PbrMaterialLibrary | null
  ): THREE.MeshStandardNodeMaterial {
    const mat = new THREE.MeshStandardNodeMaterial({
      roughness: 0.88,
      metalness: 0.02
    })

    // aBiomeData: x=snowCover, y=coastWeight, z=autumnWeight, w=marshWeight
    // aPatchData: x=riverForestWeight, y=steppeWeight, z=settlementDensity, w=share of open fields
    const biomeAttr = attribute('aBiomeData', 'vec4')
    const patchAttr = attribute('aPatchData', 'vec4')
    const snowCover = this.uGlobalSnowBoost
    const coastWeight = biomeAttr.y
    const { uDry, uDormant, uLitter } = SEASON_UNIFORMS
    const autumnWeight = biomeAttr.z.mul(uLitter)
    const seasonGrass = (green: THREE.Node<'vec3'>, dry: THREE.Node<'vec3'>, dormant: THREE.Node<'vec3'>) => mix(mix(green, dry, uDry), dormant, uDormant)
    const marshWeight = biomeAttr.w
    const riverWeight = patchAttr.x
    const steppeWeight = patchAttr.y
    const waterLandWeight = coastWeight.add(riverWeight).add(marshWeight).clamp(0.0, 1.0)

    const worldY = positionWorld.y
    const slope = float(1.0).sub(normalWorld.y.clamp(0.0, 1.0))
    const camDist = cameraPosition.sub(positionWorld).length()
    const farContinuity = smoothstep(float(140.0), float(720.0), camDist)

    // Multi-scale domain-warped fBM + ridged granite strata via single-fetch seamless noise LUT!
    const warpOffset = tslFbm3Pair(worldXZ().mul(0.011)).mul(22.0)
    const warpedXZ = positionWorld.xz.add(warpOffset)
    const macroNoise = tslFbm3(warpedXZ.mul(0.018))
    const midNoise = tslFbm3(warpedXZ.mul(0.055))
    const detailNoise = tslFbm3(worldXZ().mul(0.14))
    const rockRidges = tslRidgedFbm2(warpedXZ.mul(0.046))
    const triRock = tslTriplanarFbm(positionWorld, normalWorld, 0.085)

    // True World-Space Triplanar WebP PBR Sampling for Alpine Granite (zero UV stretching on steep cliffs!)
    const triWeightsRaw = pow(abs(normalWorld).add(vec3(0.001, 0.001, 0.001)), vec3(4.0, 4.0, 4.0))
    const triWeightSum = triWeightsRaw.x.add(triWeightsRaw.y).add(triWeightsRaw.z)
    const triW = triWeightsRaw.div(triWeightSum)
    const triUvX = positionWorld.zy.mul(0.024)
    const triUvY = worldXZ().mul(0.024)
    const triUvZ = positionWorld.xy.mul(0.024)

    // Pack all 7 terrain PBR maps (granite + snow + forest-ground) into TWO 2D DataArrayTextures
    // (1 sRGB albedo array + 1 linear normal/roughness array) -> frees 5 WebGPU fragment slots (15/16 -> 10/16)!
    const groundScans = getLoadedGroundPbr()
    const arrays = buildTerrainPbrArrays({ webp, pbr, groundScans, size: this.terrainArraySize })
    this.terrainPbrArrays = arrays
    const { albedoArray, normalRoughArray } = arrays
    const graniteLayer = int(TERRAIN_LAYER_GRANITE)
    const snowLayer = int(TERRAIN_LAYER_SNOW)
    const groundLayer = int(TERRAIN_LAYER_GROUND)

    const triGraniteRgb = arrays.hasGraniteAlbedo
      ? texture(albedoArray, triUvX)
          .depth(graniteLayer)
          .rgb.mul(triW.x)
          .add(texture(albedoArray, triUvY).depth(graniteLayer).rgb.mul(triW.y))
          .add(texture(albedoArray, triUvZ).depth(graniteLayer).rgb.mul(triW.z))
      : null

    const triGraniteNorm = arrays.hasGraniteNormal
      ? texture(normalRoughArray, triUvX)
          .depth(graniteLayer)
          .rgb.mul(triW.x)
          .add(texture(normalRoughArray, triUvY).depth(graniteLayer).rgb.mul(triW.y))
          .add(texture(normalRoughArray, triUvZ).depth(graniteLayer).rgb.mul(triW.z))
      : null

    // Derive cliff micro-roughness from triplanar granite albedo + rock ridges
    const triGraniteRough = triGraniteRgb
      ? mix(float(0.68), float(0.90), rockRidges.mul(0.5).add(triGraniteRgb.r.mul(0.5)))
      : float(0.78)

    // Steep craggy stratified granite cliff faces (organic horizontal strata + fractured dark crevices + triplanar WebP granite!)
    const strataBand = sin(worldY.mul(1.05).add(macroNoise.mul(6.4)).add(midNoise.mul(2.8)))
      .mul(0.5)
      .add(0.5)
    const creviceMask = smoothstep(float(0.52), float(0.86), rockRidges)
    const graniteCliffProc = mix(
      mix(
        mix(color('#2d3743'), color('#465464'), farContinuity.mul(0.55)),
        color('#758190'),
        triRock.mul(0.56).add(rockRidges.mul(0.44))
      ),
      color('#535e6b'),
      strataBand.mul(0.46)
    ).mul(mix(float(1.0), mix(float(0.64), float(0.84), farContinuity), creviceMask))
    const graniteCliffBase = triGraniteRgb
      ? mix(graniteCliffProc, graniteCliffProc.mul(triGraniteRgb.mul(1.42)), mix(float(0.72), float(0.46), farContinuity))
      : graniteCliffProc
    // Mossy slate ledges clinging to horizontal granite shelves on non-snow cliffs (softened at distance for Ring 0/1/2 continuity)
    const ledgeMossMask = smoothstep(float(0.55), float(0.85), strataBand)
      .mul(smoothstep(float(0.28), float(0.68), midNoise))
      .mul(float(1.0).sub(snowCover.mul(0.82)))
      .mul(float(1.0).sub(farContinuity.mul(0.42)))
    const graniteCliff = mix(graniteCliffBase, color('#2a422b'), ledgeMossMask.mul(0.48)).mul(REGION_PALETTE_UNIFORMS.uRockTint)

    // Expose rocky slate outcrops naturally on moderate-to-steep slopes & ridges!
    const cliffMask = smoothstep(
      float(0.13),
      float(0.36),
      slope.add(rockRidges.mul(0.20).sub(0.06))
    )

    // Wind-rippled snowfield with WebP sastrugi drifts & micro-sparkle roughness
    const snowUv = worldXZ().mul(0.038)
    const snowSample = arrays.hasSnowAlbedo ? texture(albedoArray, snowUv).depth(snowLayer).rgb : color('#edf3f9')
    const driftBand = sin(worldXZ().x.mul(0.18).add(worldXZ().y.mul(0.11)).add(midNoise.mul(4.5)))
      .mul(0.5)
      .add(0.5)
    const snowField = mix(
      color('#c8d7e8'),
      color('#f7fbff'),
      macroNoise.mul(0.42).add(detailNoise.mul(0.36)).add(driftBand.mul(0.22))
    ).mul(mix(vec3(0.92, 0.94, 0.98), snowSample, float(0.58)))

    // Rich forest-duff / moss / alpine meadow micro-variation (deep pine duff + mossy heather + slate rock veins)
    const microFleck = tslFbm3(worldXZ().mul(0.36))
    const litterSpeck = tslFbm3(worldXZ().mul(0.78))
    const duffUv = worldXZ().mul(0.085)
    const duffDetailMod = arrays.hasGroundScan
      ? texture(albedoArray, duffUv)
          .depth(groundLayer)
          .rgb.div(vec3(...GROUND_PBR_SPECS.ground.meanLinear))
          .clamp(0.68, 1.32)
      : vec3(1.0, 1.0, 1.0)
    const pineDuff = seasonGrass(
      mix(color('#1d2d1a'), color('#3a4d2a'), midNoise.mul(0.60).add(microFleck.mul(0.40))).mul(REGION_PALETTE_UNIFORMS.uGrassTint),
      mix(color('#333a1f'), color('#5c5f34'), midNoise),
      mix(color('#3f3322'), color('#665437'), midNoise)
    )
    const mossyHeather = seasonGrass(
      mix(color('#34502b'), color('#62723f'), detailNoise.mul(0.58).add(microFleck.mul(0.42))).mul(REGION_PALETTE_UNIFORMS.uGrassTint),
      mix(color('#5f6636'), color('#8b8549'), detailNoise),
      mix(color('#6c5a39'), color('#96804f'), detailNoise)
    )
    const coastalMeadow = mix(
      mix(pineDuff, mossyHeather, smoothstep(float(0.22), float(0.76), macroNoise)),
      color('#3e4750'),
      smoothstep(float(0.58), float(0.86), rockRidges).mul(0.68)
    )

    // Rich Karelia Autumn Forest Floor: dark humus forest-duff, vibrant fallen crimson/russet/amber leaf-litter,
    // deep emerald boreal moss patches & exposed mossy slate rock outcrops (ZERO flat tan-beige clay!)
    const humusDuff = mix(color('#23160f'), color('#3e2315'), midNoise.mul(0.65).add(litterSpeck.mul(0.35))).mul(REGION_PALETTE_UNIFORMS.uSoilTint)
    const leafLitter = mix(
      mix(mix(color('#6b1f10'), color('#a33f14'), microFleck), color('#4a3322'), uDormant.mul(0.75)),
      mix(color('#be721e'), color('#7a5a38'), uDormant.mul(0.75)),
      smoothstep(float(0.42), float(0.82), litterSpeck)
    )
    const borealMoss = mix(color('#1a301a'), color('#2f4b27'), detailNoise)
    const autumnDuffAndLeaves = mix(
      humusDuff,
      leafLitter,
      smoothstep(float(0.28), float(0.76), macroNoise.mul(0.55).add(detailNoise.mul(0.45)))
    )
    const autumnWithMoss = mix(
      autumnDuffAndLeaves,
      borealMoss,
      smoothstep(float(0.52), float(0.82), midNoise).mul(0.62)
    )
    // Exposed mossy slate rock pockets scattered across the autumn hillsides
    const autumnFloor = mix(
      autumnWithMoss,
      graniteCliff,
      smoothstep(float(0.54), float(0.84), rockRidges).mul(0.64)
    )

    // Wetland Marsh (沼泽): dark saturated peat humus, olive-ochre bog moss & standing bog rims!
    const marshPeat = mix(color('#181f17'), color('#2f3923'), midNoise.mul(0.60).add(microFleck.mul(0.40))).mul(REGION_PALETTE_UNIFORMS.uSoilTint)
    const marshMoss = mix(color('#3d4c26'), color('#666c32'), detailNoise.mul(0.65).add(litterSpeck.mul(0.35)))
    const marshFloor = mix(marshPeat, marshMoss, smoothstep(float(0.32), float(0.78), macroNoise))

    // Riparian River-Forest (河林): rich alluvial loam + vibrant riverside emerald moss + cobble banks
    const riverLoam = mix(color('#1c261c'), color('#364d2b'), midNoise.mul(0.55).add(detailNoise.mul(0.45)))
    const riverCobble = mix(color('#3b444c'), color('#58636b'), triRock)
    const riverBankMask = float(1.0).sub(smoothstep(float(0.1), float(3.2), worldY.add(detailNoise.mul(0.9))))
    const riverFloor = mix(riverLoam, riverCobble, riverBankMask.mul(0.65))

    // Open Steppe (草原): golden ochre wheat-grass sweeps & warm dry canyon earth!
    const steppeGrass = mix(color('#6b6338'), color('#ad9654'), macroNoise.mul(0.52).add(midNoise.mul(0.48)))
    const steppeEarth = mix(color('#7b5b3c'), color('#a87e52'), rockRidges)
    const steppeFloor = mix(steppeGrass, steppeEarth, smoothstep(float(0.50), float(0.84), rockRidges).mul(0.55))

    let groundVegetated = mix(coastalMeadow, autumnFloor, autumnWeight)
    groundVegetated = mix(groundVegetated, marshFloor, marshWeight.mul(0.92))
    groundVegetated = mix(groundVegetated, riverFloor, riverWeight.mul(0.76))
    groundVegetated = mix(groundVegetated, steppeFloor, steppeWeight.mul(0.92))
    groundVegetated = mix(groundVegetated, groundVegetated.mul(duffDetailMod), float(0.55))

    const nearFade = float(1.0).sub(smoothstep(float(36.0), float(135.0), camDist))
    const groundSpec = GROUND_PBR_SPECS.ground
    const nearScan = arrays.hasGroundScan
      ? groundSurfaceArrayNodes(albedoArray, normalRoughArray, TERRAIN_LAYER_GROUND, groundSpec.tileM, groundSpec.meanLinear, worldXZ())
      : null
    if (nearScan) {
      const meanLuma = vec3(...groundSpec.meanLinear).dot(vec3(0.2126, 0.7152, 0.0722))
      const fineLuma = texture(albedoArray, worldXZ().div(0.65))
        .depth(groundLayer)
        .rgb.dot(vec3(0.2126, 0.7152, 0.0722))
        .div(meanLuma)
      const nearDetail = nearScan.detail.mul(mix(float(1.0), fineLuma, float(0.5))).mul(NEAR_GROUND_GAIN).clamp(0.3, 2.8)
      groundVegetated = mix(groundVegetated, groundVegetated.mul(nearDetail), nearFade.mul(float(1.0).sub(REGION_FIELD_UNIFORMS.uPaddy.mul(0.7))))
    }

    const yardScan = arrays.hasGroundScan ? texture(albedoArray, worldXZ().div(1.9)).depth(groundLayer).rgb.dot(vec3(0.2126, 0.7152, 0.0722)).div(vec3(...groundSpec.meanLinear).dot(vec3(0.2126, 0.7152, 0.0722))) : float(1.0)
    const yardGrain = mix(float(1.0), yardScan, float(1.6)).clamp(0.35, 2.2)

    // Mid and far hills: sharper mid-ground grass/soil scans + macro colour patches, bare soil and rock by slope.
    const midFar = smoothstep(float(40.0), float(145.0), camDist)
    const wideMix = smoothstep(float(220.0), float(760.0), camDist)
    const meadowScan = arrays.hasGroundScan
      ? groundSurfaceArrayNodes(albedoArray, normalRoughArray, TERRAIN_LAYER_GROUND, groundSpec.tileM, groundSpec.meanLinear, worldXZ().mul(HILL_SCAN_SCALE))
      : null
    const meadowWide = arrays.hasGroundScan
      ? groundSurfaceArrayNodes(albedoArray, normalRoughArray, TERRAIN_LAYER_GROUND, groundSpec.tileM, groundSpec.meanLinear, worldXZ().mul(WIDE_HILL_SCAN_SCALE))
      : null
    const soilUv = vec2(
      worldXZ().x.mul(0.82).sub(worldXZ().y.mul(0.57)),
      worldXZ().x.mul(0.57).add(worldXZ().y.mul(0.82))
    ).div(SOIL_SCAN_TILE_M)
    const soilDetail = arrays.hasGroundScan
      ? texture(albedoArray, soilUv)
          .depth(groundLayer)
          .rgb.div(vec3(...groundSpec.meanLinear))
          .clamp(0.45, 1.75)
      : vec3(1.0, 1.0, 1.0)
    const soilNormalTS = arrays.hasGroundScan
      ? texture(normalRoughArray, soilUv)
          .depth(groundLayer)
          .rgb.mul(2.0)
          .sub(1.0)
          .mul(vec3(1.0, -1.0, 1.0))
          .normalize()
      : null
    const cragAlbedo = arrays.hasGraniteAlbedo
      ? texture(albedoArray, worldXZ().mul(FAR_ROCK_SCALE)).depth(graniteLayer).rgb
      : null
    const macroHue = tslFbm3(worldXZ().mul(0.0021))
    const macroTone = tslFbm3(worldXZ().mul(0.0062).add(vec2(17.3, 5.1)))
    if (meadowScan && meadowWide) {
      const meadowDetail = mix(meadowScan.detail, meadowWide.detail, wideMix).sub(1.0).mul(1.65).add(1.0).clamp(0.45, 1.85)
      groundVegetated = mix(groundVegetated, groundVegetated.mul(meadowDetail), midFar)
    }
    const dryPatch = smoothstep(float(0.42), float(0.74), macroHue).mul(midFar)
    const lushPatch = float(1.0).sub(smoothstep(float(0.26), float(0.5), macroHue)).mul(midFar)
    groundVegetated = mix(groundVegetated, groundVegetated.mul(vec3(1.14, 1.05, 0.84)), dryPatch.mul(0.6))
    groundVegetated = mix(groundVegetated, groundVegetated.mul(vec3(0.76, 0.86, 0.78)), lushPatch.mul(0.55))
    const hillSoil = mix(color('#4a3a28'), color('#6e5639'), midNoise).mul(REGION_PALETTE_UNIFORMS.uSoilTint).mul(soilDetail)
    const soilPatch = smoothstep(float(0.62), float(0.86), macroTone.add(slope.mul(1.4))).mul(midFar)
    groundVegetated = mix(groundVegetated, hillSoil, soilPatch.mul(0.6))

    // Region paddy grid on the flat delta plain (Jiangnan): flat, low, away from towns and cliffs.
    const paddy = paddyFieldNodes(positionWorld.xz, camDist)
    const paddyMask = REGION_FIELD_UNIFORMS.uPaddy.mul(smoothstep(float(1.2), float(1.6), worldY))
      .mul(float(1.0).sub(smoothstep(float(3.4), float(4.2), worldY)))
      .mul(float(1.0).sub(smoothstep(float(0.02), float(0.06), slope)))
      .mul(float(1.0).sub(smoothstep(float(0.25), float(0.6), patchAttr.z)))
    groundVegetated = mix(groundVegetated, paddy.color, paddyMask)

    const fieldMask = abs(patchAttr.w).mul(float(1.0).sub(smoothstep(float(0.03), float(0.09), slope)))
    groundVegetated = mix(groundVegetated, openFieldColor(groundVegetated, patchAttr.w, camDist), fieldMask)

    const realElevM = worldY.add(this.uElevDatumM).add(macroNoise.mul(140.0).sub(70.0)).add(rockRidges.mul(60.0))
    const lyingSnow = smoothstep(this.uSnowLineM.sub(SNOW_BAND_BELOW_M), this.uSnowLineM.add(SNOW_BAND_ABOVE_M), realElevM)
    const effectiveSnow = lyingSnow
      .max(this.uFreshSnow)
      .sub(slope.mul(1.08))
      .sub(marshWeight.mul(0.28))
      .add(macroNoise.mul(0.28).sub(0.14))
      .clamp(0.0, 1.0)
    const snowMask = smoothstep(float(0.32), float(0.66), effectiveSnow)

    // Wet darkened tidal / river / marsh shoreline band (y <= 3.2m in water-bearing landforms)
    const wetShoreMask = float(1.0)
      .sub(smoothstep(float(0.1), float(3.2), worldY.add(detailNoise.mul(1.1))))
      .mul(waterLandWeight)
      .mul(float(1.0).sub(REGION_FIELD_UNIFORMS.uPaddy.mul(smoothstep(float(0.7), float(1.2), worldY))))
      .clamp(0.0, 1.0)
    const wetShoreRock = mix(color('#182127'), color('#36434c'), triRock)

    let col = mix(groundVegetated, snowField, snowMask)
    col = mix(col, graniteCliff, cliffMask.mul(0.95))
    const farRock = smoothstep(float(0.3), float(0.55), slope.add(rockRidges.mul(0.2).sub(0.1)).add(macroTone.mul(0.12)))
      .mul(midFar)
      .mul(float(1.0).sub(snowMask))
    if (cragAlbedo) {
      const cragDetail = cragAlbedo.dot(vec3(0.2126, 0.7152, 0.0722)).mul(2.2).clamp(0.6, 1.4)
      col = mix(col, graniteCliffProc.mul(REGION_PALETTE_UNIFORMS.uRockTint).mul(cragDetail), farRock.mul(0.7))
    }
    col = mix(col, wetShoreRock, wetShoreMask.mul(0.90))
    const yard = yardGroundShare().mul(float(1.0).sub(snowMask.mul(0.7))).toVar()
    col = mix(col, yardGroundColor(yardGrain), yard)
    // Global weather wetness darkens exposed non-snow terrain rock & earth realistically during rain/mist!
    const rainSurfaceWet = this.uWetness.mul(float(1.0).sub(snowMask.mul(0.85)))
    col = mix(col, col.mul(0.66), rainSurfaceWet.mul(0.58))

    // Road Stage B2: conformal 2–10.5 km corridor Road-Splat SDF sampled directly in the shared terrain shader
    // (0 extra draw calls; +1 texture sample, dedicated 1x1 zero placeholder when no station pack splat is active).
    const splatRel = positionWorld.xz.sub(this.uRoadSplatOrigin)
    const splatU = splatRel.dot(this.uRoadSplatAxisU).add(this.uRoadSplatBias.x)
    const splatV = splatRel.dot(this.uRoadSplatAxisV).add(this.uRoadSplatBias.y)
    const splatUv = vec2(splatU, splatV)
    const roadSplatTexNode = texture(this.roadSplatPlaceholder, splatUv)
    this.roadSplatTexNode = roadSplatTexNode
    const splatInBounds = step(float(0.001), splatU)
      .mul(step(splatU, float(0.999)))
      .mul(step(float(0.001), splatV))
      .mul(step(splatV, float(0.999)))
    // Smoothly feather in across 1985–2005 m so 0–2 km opaque 3D vector roads hand off with zero seam or double-darkening.
    const splatInnerFade = smoothstep(float(1985.0), float(2005.0), splatRel.length())
    const splatSlopeOk = float(1.0).sub(smoothstep(float(0.32), float(0.58), slope))
    const splatWeight = this.uRoadSplatActive.mul(splatInBounds).mul(splatInnerFade).mul(splatSlopeOk)
    const roadSdf = roadSplatTexNode.r
    const sdfFw = fwidth(roadSdf).max(float(0.035)).min(float(0.35))
    const roadAsphaltMask = smoothstep(float(0.5).sub(sdfFw), float(0.5).add(sdfFw), roadSdf).mul(splatWeight)
    const roadShoulderMask = smoothstep(float(0.10), float(0.48), roadSdf)
      .mul(float(1.0).sub(roadAsphaltMask))
      .mul(splatWeight)
    const roadMajorCenter = smoothstep(float(0.76), float(0.92), roadSdf)
      .mul(float(1.0).sub(smoothstep(float(350.0), float(1400.0), camDist)))
      .mul(roadAsphaltMask)
    // Match StationKitMaterials asphalt tone with subtle gravel shoulder, arterial centre cue, rain & snow.
    col = mix(col, col.mul(vec3(0.68, 0.67, 0.64)), roadShoulderMask.mul(0.52))
    const roadAsphaltBase = vec3(0.088, 0.091, 0.098).mul(float(0.86).add(detailNoise.mul(0.24)))
    const roadAsphaltLit = mix(roadAsphaltBase, vec3(0.165, 0.165, 0.16), roadMajorCenter.mul(0.26))
    const roadAsphaltWet = mix(roadAsphaltLit, roadAsphaltLit.mul(0.62), rainSurfaceWet.mul(0.65))
    const roadAsphaltSnow = mix(roadAsphaltWet, snowField, snowMask.mul(0.55))
    col = mix(col, roadAsphaltSnow, roadAsphaltMask)

    // Zero-texture world-anchored moving procedural cloud shadows across mid/far sunlit terrain
    const cloudShadow = terrainCloudShadowNode({
      uOffset: this.uCloudShadowOffset,
      uStrength: this.uCloudShadowStrength,
      camDist
    })
    col = col.mul(mix(vec3(1.0, 1.0, 1.0), vec3(0.68, 0.73, 0.82), cloudShadow))

    mat.colorNode = col

    // Crisp multi-scale TSL + WebP Triplanar Normal Relief (alpine granite strata + snow sastrugi + forest duff!)
    const strataGrad = cos(worldY.mul(1.05).add(macroNoise.mul(6.4)).add(midNoise.mul(2.8)))
    const reliefStrength = mix(float(0.28), float(0.52), cliffMask).mul(float(1.0).sub(snowMask.mul(0.55)))
    const baseRelief = vec3(
      midNoise.sub(0.5).mul(reliefStrength).add(rockRidges.sub(0.5).mul(cliffMask.mul(0.45))),
      strataGrad.mul(cliffMask.mul(0.32)),
      detailNoise.sub(0.5).mul(reliefStrength).add(microFleck.sub(0.5).mul(0.20))
    )
    const rockRelief = triGraniteNorm
      ? (() => {
          const rockN = triGraniteNorm.sub(vec3(0.5, 0.5, 0.5)).mul(cliffMask.mul(0.62))
          return vec3(rockN.x, rockN.y.mul(0.6), rockN.z)
        })()
      : vec3(0.0, 0.0, 0.0)
    const snowRelief = arrays.hasSnowNormal
      ? (() => {
          const sN = texture(normalRoughArray, snowUv).depth(snowLayer).rgb.sub(vec3(0.5, 0.5, 0.5)).mul(snowMask.mul(0.42))
          return vec3(sN.x, float(0.0), sN.y)
        })()
      : vec3(0.0, 0.0, 0.0)
    const duffNrSample = arrays.hasGroundScan ? texture(normalRoughArray, duffUv).depth(groundLayer) : null
    const duffRelief = duffNrSample
      ? (() => {
          const dN = duffNrSample
            .rgb.sub(vec3(0.5, 0.5, 0.5))
            .mul(float(1.0).sub(snowMask).mul(float(1.0).sub(cliffMask)).mul(0.38))
          return vec3(dN.x, float(0.0), dN.y)
        })()
      : vec3(0.0, 0.0, 0.0)
    const nearOpenGround = nearFade.mul(float(1.0).sub(snowMask)).mul(float(1.0).sub(cliffMask))
    const reliefWorld = normalWorld.add(baseRelief).add(rockRelief).add(snowRelief).add(duffRelief).normalize()
    const perturbedWorld = nearScan
      ? mix(reliefWorld, planarXzNormalWorld(nearScan.normalTS, normalWorld, float(1.0)), nearOpenGround).normalize()
      : reliefWorld
    const perturbedView = transformNormalByViewMatrix(perturbedWorld, cameraViewMatrix).normalize()
    // Low-frequency relief survives distance: a macro height-noise slope plus the aerial scans' normals.
    const farReliefFade = float(1.0).sub(smoothstep(float(450.0), float(1200.0), camDist))
    const macroP = worldXZ().mul(MACRO_RELIEF_FREQ)
    const macroH0 = tslFbm3(macroP)
    const macroHx = tslFbm3(macroP.add(vec2(MACRO_RELIEF_STEP_M * MACRO_RELIEF_FREQ, 0.0)))
    const macroHz = tslFbm3(macroP.add(vec2(0.0, MACRO_RELIEF_STEP_M * MACRO_RELIEF_FREQ)))
    const mesoP = worldXZ().mul(MACRO_RELIEF_FREQ * 3.7).add(vec2(41.0, 13.0))
    const mesoH0 = tslFbm3(mesoP)
    const mesoHx = tslFbm3(mesoP.add(vec2(MACRO_RELIEF_STEP_M * MACRO_RELIEF_FREQ * 3.7, 0.0)))
    const mesoHz = tslFbm3(mesoP.add(vec2(0.0, MACRO_RELIEF_STEP_M * MACRO_RELIEF_FREQ * 3.7)))
    const macroTilt = vec3(macroH0.sub(macroHx), float(0.0), macroH0.sub(macroHz))
      .mul(MACRO_RELIEF_GAIN)
      .add(vec3(mesoH0.sub(mesoHx), float(0.0), mesoH0.sub(mesoHz)).mul(MACRO_RELIEF_GAIN * 0.35))
      .mul(midFar)
      .mul(farReliefFade)
    let farWorld = normalWorld.add(macroTilt).normalize()
    if (meadowScan && meadowWide) {
      const grassN = mix(meadowScan.normalTS, meadowWide.normalTS, wideMix)
      const scanN = soilNormalTS ? mix(grassN, soilNormalTS, soilPatch.mul(float(1.0).sub(wideMix)).mul(0.7)).normalize() : grassN
      farWorld = mix(farWorld, planarXzNormalWorld(scanN, farWorld, float(1.0)), midFar.mul(farReliefFade).mul(float(1.0).sub(snowMask)).mul(0.78)).normalize()
    }
    const farView = transformNormalByViewMatrix(farWorld, cameraViewMatrix).normalize()
    // Attenuate high-frequency normal perturbation smoothly across Ring 1/2 to eliminate grazing-angle terrain shimmer
    const normalBlend = mix(float(0.76), float(0.38), farContinuity)
    const terrainNormalView = mix(farView, perturbedView, normalBlend).normalize()
    const smoothRoadView = transformNormalByViewMatrix(normalWorld, cameraViewMatrix).normalize()
    mat.normalNode = mix(terrainNormalView, smoothRoadView, roadAsphaltMask.mul(0.82)).normalize()

    // Snow sastrugi sparkle micro-roughness (derived from snowSample + detailNoise)
    const snowSparkleRough = mix(float(0.66), float(0.86), snowSample.r.mul(0.55).add(detailNoise.mul(0.45)))
    const duffRoughProc = mix(float(0.92), float(0.68), smoothstep(float(0.52), float(0.84), midNoise))
    const duffRough = duffNrSample
      ? mix(duffRoughProc, duffNrSample.a, float(0.65))
      : duffRoughProc
    const marshDampRough = mix(duffRough, float(0.28), marshWeight.mul(0.72))
    const nearRough = nearScan ? mix(marshDampRough, nearScan.roughness, nearFade) : marshDampRough
    const baseRough = mix(nearRough, snowSparkleRough, snowMask)
    const rockRough = mix(baseRough, triGraniteRough, cliffMask)
    const rainWetRough = mix(rockRough, float(0.20), rainSurfaceWet.mul(0.84))
    const farMatte = smoothstep(float(300.0), float(900.0), camDist).mul(float(1.0).sub(rainSurfaceWet))
    const terrainRough = mix(mix(mix(rainWetRough, paddy.roughness, paddyMask), float(0.97), farMatte), float(0.16), wetShoreMask.mul(0.94))
    const roadSplatRough = mix(float(0.88), float(0.24), rainSurfaceWet.mul(0.85))
    mat.roughnessNode = mix(terrainRough, roadSplatRough, roadAsphaltMask)

    return mat
  }

  private createWaterMesh(): THREE.Mesh {
    const geom = new THREE.PlaneGeometry(10800, 10800, 1, 1)
    geom.rotateX(-Math.PI / 2)

    const mat = createCinematicWaterMaterial({
      uTime: this.uWaterTime,
      uSunDir: this.uSunDir,
      uSkyHorizon: this.uSkyHorizon,
      uSkyZenith: this.uSkyZenith,
      uSunColor: this.uSunColor,
      uDaylight: this.uDaylight,
      uFrozenLake: this.uFrozenLake,
      uAuroraVisibility: this.uAuroraVisibility,
      uMarshWater: this.uMarshWater,
      uWindStrength: this.uWaterWind,
      uOvercast: this.uWaterOvercast,
      uCalm: this.uWaterCalm,
      uFoamEnergy: this.uWaterFoam,
      uBridgeCenter: this.uTrainCenter,
      uBridgeForward: this.uTrainForward,
      uBridgeShadowActive: this.uBridgeShadowActive
    })

    const mesh = new THREE.Mesh(geom, mat)
    mesh.name = 'FjordWaterPlane'
    mesh.position.y = 0.0
    mesh.frustumCulled = false
    mesh.receiveShadow = false
    mesh.castShadow = false
    return mesh
  }

  public applyOriginShift(delta: THREE.Vector3): void {
    for (const chunk of this.chunks.values()) {
      chunk.group.position.sub(delta)
    }
    this.pooledPropsGroup.position.sub(delta)
    this.pooledRailRibbonGroup.position.sub(delta)
    for (const arm of this.armsGroup.children) arm.position.sub(delta)
    // Shift pooled Ring 0 terrain vertices & cached spline samples in-place (~0.03 ms!) so
    // `canSlidePlusOne` stays TRUE across every 400 m floating-origin recenter (zero 50 ms rebuild spikes!)
    const tPosAttr = this.pooledTerrainMesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const tArr = tPosAttr.array as Float32Array
    const dx = delta.x
    const dz = delta.z
    for (let i = 0; i < tArr.length; i += 3) {
      tArr[i] -= dx
      tArr[i + 2] -= dz
    }
    tPosAttr.needsUpdate = true
    this.pooledTerrainGroup.position.set(0, 0, 0)
    for (let i = 0; i < this.cachedCorridorSamples.length; i++) {
      this.cachedCorridorSamples[i].pos.sub(delta)
    }
    if (this.pendingCorridorMeta?.adaptiveSamples) {
      const arr = this.pendingCorridorMeta.adaptiveSamples
      for (let i = 0; i < arr.length; i++) {
        if (arr[i]) arr[i].pos.sub(delta)
      }
    }
    this.waterMesh.position.x -= dx
    this.waterMesh.position.z -= dz
    this.lastCragCamPos.sub(delta)
    this.cragsNeedRepack = true
    this.concentricTerrain.applyOriginShift(delta)
    this.forestLod.applyOriginShift(delta)
    this.groundCover.applyOriginShift(delta)
    this.uRoadSplatOrigin.value.x -= dx
    this.uRoadSplatOrigin.value.y -= dz
    shiftYardGround(dx, dz)
  }

  /** Largest boom fraction `<= maxFrac` whose lens point keeps `clearM` from every tree and catenary mast. */
  public clearBoomFraction(eye: THREE.Vector3, target: THREE.Vector3, maxFrac: number, clearM: number, minBoomM: number): number {
    let f = maxFrac
    for (let iter = 0; iter < 6; iter++) {
      const afterTrees = this.forestLod.clearBoomFraction(eye, target, f, clearM, minBoomM)
      const afterMasts = this.clearMastBoomFraction(eye, target, afterTrees, clearM, minBoomM)
      if (afterMasts === f) return f
      f = afterMasts
    }
    return f
  }

  private clearMastBoomFraction(eye: THREE.Vector3, target: THREE.Vector3, maxFrac: number, clearM: number, minBoomM: number): number {
    const boomLen = eye.distanceTo(target)
    if (boomLen <= minBoomM || this.mastMesh.count === 0) return maxFrac
    this.mastMesh.updateWorldMatrix(true, false)
    const seg = this.tmpBoomSeg.set(target, eye)
    const inverses: THREE.Matrix4[] = []
    for (let i = 0; i < this.mastMesh.count; i++) {
      this.mastMesh.getMatrixAt(i, this.tmpMastMat)
      if (this.tmpMastMat.elements[0] === 0 && this.tmpMastMat.elements[5] === 0) continue
      this.tmpMastMat.premultiply(this.mastMesh.matrixWorld)
      this.tmpMastCenter.setFromMatrixPosition(this.tmpMastMat)
      seg.closestPointToPoint(this.tmpMastCenter, true, this.tmpMastClosest)
      if (this.tmpMastClosest.distanceTo(this.tmpMastCenter) > MAST_COLLISION_REACH_M + clearM) continue
      inverses.push(this.tmpMastMat.clone().invert())
    }
    if (inverses.length === 0) return maxFrac
    const blocked = (f: number) => {
      for (const inv of inverses) {
        this.tmpMastPoint.lerpVectors(target, eye, f).applyMatrix4(inv)
        for (const b of MAST_COLLISION_BOXES) {
          if (
            this.tmpMastPoint.x > b[0] - clearM && this.tmpMastPoint.x < b[3] + clearM &&
            this.tmpMastPoint.y > b[1] - clearM && this.tmpMastPoint.y < b[4] + clearM &&
            this.tmpMastPoint.z > b[2] - clearM && this.tmpMastPoint.z < b[5] + clearM
          ) return true
        }
      }
      return false
    }
    const minFrac = minBoomM / boomLen
    const stepFrac = 0.25 / boomLen
    for (let f = maxFrac; f > minFrac; f -= stepFrac) if (!blocked(f)) return f
    return maxFrac
  }

  public getRegionDiagnostics(): {
    weights: RegionWeights | null
    dominant: RegionId | null
    assets: RegionAssetStats | null
    waterTowns: WaterTownStats | null
    skyline: HubSkylineStats | null
    horizonBands: HorizonBandStat[] | null
  } {
    const w = this.lastRegionWeights
    return {
      weights: w ? { ...w } : null,
      dominant: w ? dominantRegion(w) : null,
      assets: this.regionAssets?.getStats() ?? null,
      waterTowns: this.waterTowns?.getStats() ?? null,
      skyline: this.hubSkyline?.getStats() ?? null,
      horizonBands: this.horizonBands?.getStats() ?? null
    }
  }

  /** The loaded Jiangnan water-town kit, or `null` while Jiangnan is far away. */
  public getWaterTowns(): WaterTownSystem | null {
    return this.waterTowns
  }

  /** Scene fog and light nodes the far horizon bands haze and light themselves with (from Atmosphere). */
  public setHorizonBandAtmosphere(nodes: HorizonBandAtmosphereNodes): void {
    this.horizonAtmosphere = nodes
  }

  /** Lets lazily built kits compile their pipelines off the frame before they are first drawn (set by Engine). */
  public setAsyncCompiler(fn: ((obj: THREE.Object3D, distinct?: boolean) => Promise<void>) | null): void {
    this.asyncCompile = fn
    if (this.arms.length === 2) void fn?.(this.armsGroup)
  }

  /** Connects StationManager's shared PBR material & socket binder to streamed Pack v2 `hero-station.glb` assets. */
  private besideSwitch(s: number): boolean {
    const past = s - (this.spline.portland?.forkS ?? Infinity)
    return past > -SWITCH_SLEEPER_M && past < FORK_FENCE_GAP_M
  }

  /** The terminal model of Boston South holds the tracks beside the line up to the end of its throat. */
  private secondTrackInModel(s: number): boolean {
    return this.spline.bostonDeparture && (!this.spline.portland || s > THROAT_S - TERMINAL_MARGIN_M)
  }

  private outsideBostonRail(s: number): boolean {
    const route = this.spline.portland
    return route ? route.railExtent(s) !== s : this.spline.bostonDeparture && s > THROAT_S
  }

  public setHeroStationBinder(binder: ((id: string, heroRoot: THREE.Object3D) => () => void) | null): void {
    this.heroStationBinder = binder
    this.stationSurroundings?.setHeroBinder(binder)
  }

  public setYardTrainBinder(binder: YardTrainBinder | null): void {
    this.yardTrainBinder = binder
    this.stationSurroundings?.setYardTrainBinder(binder)
  }

  public getStationSurroundingsDiagnostics(): StationSurroundingsDiagnostics | null {
    return this.stationSurroundings?.getDiagnostics() ?? null
  }

  public getStationLayout(id: string): StationLayoutExport | null {
    return this.stationSurroundings?.getLayout(id) ?? null
  }

  /** Test-only: the horizon band and station kit groups, for isolated landscape scoring renders. */
  /** Test hooks of the station kit surroundings (road masks, projection), or null before any kit system exists. */
  public getStationSurroundingsForTest(): StationSurroundingsSystem | null {
    return this.stationSurroundings ?? null
  }

  public getLandscapeLayersForTest(): { horizon: THREE.Object3D | null; stationKits: THREE.Object3D | null } {
    return { horizon: this.horizonBands?.group ?? null, stationKits: this.stationSurroundings?.group ?? null }
  }

  /** P1 per-ring cost: turn rings of the station kits on or off (test hook). */
  /** Loading-screen mode for the station kit: build in bigger slices and show it at once when ready. */
  public setStationKitBooting(on: boolean): void {
    this.stationKitBooting = on
    this.stationSurroundings?.setBooting(on)
  }

  /** Whether the station kit near `trainS` is still loading, building or compiling, and its progress (0..1). */
  public getStationKitBootState(trainS: number): { pending: boolean; progress: number; terminalError?: boolean } {
    if (this.stationSurroundings) return this.stationSurroundings.bootState(trainS)
    return nearestStationKit(trainS, STATION_KIT_LOAD_M) ? { pending: true, progress: 0 } : { pending: false, progress: 1 }
  }

  /** True while a scenery chunk (station kit, water towns, horizon bands) is still being fetched. */
  public sceneryChunksLoading(): boolean {
    return this.stationSurroundingsLoading || this.waterTownsLoading || this.horizonBandsLoading
  }

  public setStationRings(flags: Partial<Record<RingId, boolean>>): void {
    this.stationRingFlags = { ...this.stationRingFlags, ...flags }
    this.stationSurroundings?.setRingVisible(this.stationRingFlags)
  }

  /** Loads the station surroundings chunk near a kit station (docs/landscape/stations) and frees it far from all of them. */
  private updateStationSurroundings(trainS: number, elapsed: number, cameraPos: THREE.Vector3 | null, speedMs = 0, camera?: THREE.Camera): void {
    if (elapsed < this.lastKitElapsed) this.stationSurroundings?.dropUnlessNear(trainS)
    const dt = this.lastKitElapsed >= 0 ? Math.min(0.1, Math.max(0, elapsed - this.lastKitElapsed)) : 0
    this.lastKitElapsed = elapsed
    stationPacksIfReady()?.update(trainS, speedMs)
    this.portlandStations.update(this.group, this.spline, this.heroStationBinder)
    const wanted = nearestStationKit(trainS, STATION_KIT_LOAD_M) !== null || legScapePast(trainS, 0) !== null || this.spline.portland !== null
    if (wanted && !this.stationSurroundings && !this.stationSurroundingsLoading) {
      this.stationSurroundingsLoading = true
      void import('./stations/StationSurroundings').then(
        (m) => {
          this.stationSurroundingsLoading = false
          if (this.disposed) return
          this.stationSurroundings = new m.StationSurroundingsSystem(
            this.spline,
            this.unifiedSurface,
            {
              uDaylight: this.uDaylight,
              uWetness: this.uWetness,
              uSnowCover: this.uGlobalSnowBoost,
              uSnowLineM: this.uSnowLineM,
              uElevDatumM: this.uElevDatumM,
              uFreshSnow: this.uFreshSnow
            },
            (obj) => (this.asyncCompile ? this.asyncCompile(obj) : Promise.resolve()),
            undefined,
            undefined,
            (s, radius) => stationKitsInRange(s, radius).filter(k => this.spline.portland
              ? this.spline.portland.leg === 'worcester' && k.id === 'boston-south'
              : k.id !== 'boston-south' || this.spline.bostonDeparture),
            undefined,
            undefined,
            this.heroStationBinder,
            undefined,
            undefined,
            (tex) => this.releaseTerrainRoadSplat(tex)
          )
          this.stationSurroundings.setYardTrainBinder(this.yardTrainBinder)
          this.stationSurroundings.setRingVisible(this.stationRingFlags)
          this.stationSurroundings.setBooting(this.stationKitBooting)
          this.group.add(this.stationSurroundings.group, this.stationSurroundings.towns.group, this.stationSurroundings.northTowns.group)
        },
        () => {
          setTimeout(() => { this.stationSurroundingsLoading = false }, CODE_RETRY_MS)
        }
      )
    }
    this.stationSurroundings?.update(trainS, dt, cameraPos, camera)
    this.syncTerrainRoadSplat()
  }

  private syncTerrainRoadSplat(): void {
    const active = this.stationSurroundings?.getActiveRoadSplat() ?? null
    if (!active) {
      this.releaseTerrainRoadSplat()
      return
    }
    if (this.activeRoadSplatTex !== active.texture) {
      this.activeRoadSplatTex = active.texture
      if (this.roadSplatTexNode) this.roadSplatTexNode.value = active.texture
      setDrawnRoadSplat(active, this.spline.originOffset)
    }
    this.uRoadSplatOrigin.value.set(active.originX, active.originZ)
    this.uRoadSplatAxisU.value.set(active.axisUx, active.axisUz)
    this.uRoadSplatAxisV.value.set(active.axisVx, active.axisVz)
    this.uRoadSplatBias.value.set(active.biasU, active.biasV)
    this.uRoadSplatActive.value = active.reveal
  }

  private releaseTerrainRoadSplat(releasedTex?: THREE.Texture): void {
    if (releasedTex && this.activeRoadSplatTex !== releasedTex) return
    this.activeRoadSplatTex = null
    setDrawnRoadSplat(null)
    if (this.roadSplatTexNode) this.roadSplatTexNode.value = this.roadSplatPlaceholder
    this.uRoadSplatActive.value = 0
  }

  /** Loads region kits (separate JS chunks) when their region is within the preload window and frees them after. */
  private updateRegionKits(trainS: number): void {
    if (!(Math.abs(trainS - this.regionKitCheckS) < 500)) {
      this.regionKitCheckS = trainS
      const wanted = regionsWantedAt(trainS)
      this.wantWaterTowns = REGION_REGISTRY.jiangnan.art && wanted.includes('jiangnan')
    }
    this.updateHorizonBandKit()
    if (this.wantWaterTowns && !this.waterTowns && !this.waterTownsLoading) {
      this.waterTownsLoading = true
      void import('./regions/jiangnan/WaterTownKit').then(
        (m) => {
          this.waterTownsLoading = false
          if (!this.wantWaterTowns || this.disposed) return
          this.waterTowns = new m.WaterTownSystem(this.unifiedSurface, this.spline, this.uDaylight, this.waterMesh.material as THREE.Material)
          this.group.add(this.waterTowns.group)
          this.hubSkyline = new m.HubSkylineSystem(this.unifiedSurface, this.spline, this.uDaylight, this.uSkyHorizon)
          this.group.add(this.hubSkyline.group)
        },
        () => {
          setTimeout(() => { this.waterTownsLoading = false }, CODE_RETRY_MS)
        }
      )
    } else if (!this.wantWaterTowns && this.waterTowns) {
      this.waterTowns.dispose()
      this.waterTowns = null
      this.hubSkyline?.dispose()
      this.hubSkyline = null
    }
    this.waterTowns?.update(trainS)
    this.hubSkyline?.update(trainS)
  }

  private updateHorizonBandKit(): void {
    const assets = this.assets
    const regionAssets = this.regionAssets
    const atm = this.horizonAtmosphere
    if (!assets || !regionAssets || !atm) return
    if (!this.horizonBands && !this.horizonBandsLoading) {
      this.horizonBandsLoading = true
      void import('./regions/horizons/HorizonBandSystem').then(
        (m) => {
          this.horizonBandsLoading = false
          if (this.disposed) return
          this.horizonBands = new m.HorizonBandSystem(
            this.spline,
            this.unifiedSurface,
            { texture: (path) => assets.getRegionTexture(path), isRegionReady: (id) => regionAssets.isRegionReady(id), cityPanorama: stationKitPanorama },
            { ...atm, sunDir: this.uSunDir }
          )
          this.group.add(this.horizonBands.group)
        },
        () => {
          setTimeout(() => { this.horizonBandsLoading = false }, CODE_RETRY_MS)
        }
      )
    }
  }

  public getForestStats(): ForestLodStats {
    return this.forestLod.getStats()
  }

  public auditGroundContact(): GroundContactAudit {
    return this.forestLod.auditGroundContact()
  }

  public getConcentricTerrainStats(): ConcentricTerrainStats {
    return this.concentricTerrain.getStats()
  }

  public getGroundCoverCount(): number {
    return this.groundCover.getInstanceCount()
  }

  /** Read-only terrain material & TextureArray diagnostics for unit tests and verification. */
  public getTerrainMaterialDiagnostics(): {
    terrainMat: THREE.MeshStandardNodeMaterial
    arrays: TerrainPbrArrayPack | null
    roadSplatPlaceholder: THREE.DataTexture
    cloudShadowStrength: number
    cloudShadowOffset: THREE.Vector2
  } {
    return {
      terrainMat: this.terrainMat,
      arrays: this.terrainPbrArrays,
      roadSplatPlaceholder: this.roadSplatPlaceholder,
      cloudShadowStrength: this.uCloudShadowStrength.value,
      cloudShadowOffset: this.uCloudShadowOffset.value
    }
  }

  /**
   * Return all deferred world structure materials (viaducts, tunnels, bridges, chalets, beacons)
   * so Engine boot warmup compiles their WebGPU pipelines ONCE at startup (zero mid-cruise compile stalls!).
   */
  public getDeferredWarmupMaterials(): THREE.Material[] {
    const sm = this.structureMats
    return [
      this.viaductStoneMat,
      sm.concreteMat,
      sm.steelBridgeMat,
      sm.timberMat,
      sm.snowCapMat,
      sm.tunnelRockMat,
      sm.subseaConcreteMat,
      sm.subseaLedStripMat,
      sm.subseaExitGreenMat,
      sm.warmLampMat,
      sm.redPaintMat,
      sm.whitePaintMat,
      sm.windowGlowMat,
      sm.urbanFacadeMat,
      ...sm.urbanRegionalMats,
      sm.urbanAccentMat,
      sm.pierFoamMat,
      sm.beaconConeMat,
      ...sm.chaletWallMats
    ]
  }

  private lateTerrainIntersectsRings(): boolean {
    const surface = this.unifiedSurface
    const bounds = surface.getCacheBounds()
    if (!bounds) return false
    // Only stops reachable from a cached projection can affect applyStationKitFlatten.
    // Paris route km 19 is inside the 10 km disk. Test the actual snapped Ring 2
    // square enclosing the existing terrain, forest and ground cover after a jump.
    for (const { id, stopS } of stationKitsInRange(bounds.centerS, CACHE_HALF_SPAN_S + STATION_KIT_LOAD_M)) {
      if (stationKitTerrainVersion(id) <= this.lastKitTerrainVersion) continue
      const terrain = stationKitTerrain(id)
      if (!terrain) continue
      const radius = stationTerrainRadius(terrain)
      const reach = stationTerrainProjectionRange(radius)
      if (stopS < bounds.minS - reach || stopS > bounds.maxS + reach) continue
      const stop = this.spline.sampleWorldPosition(stopS)
      const dx = Math.max(0, Math.abs(stop.x - surface.ring2CenterWX) - RING2_HALF_EXTENT_M)
      const dz = Math.max(0, Math.abs(stop.z - surface.ring2CenterWZ) - RING2_HALF_EXTENT_M)
      if (Math.hypot(dx, dz) < radius) return true
    }
    return false
  }

  public update(
    trainS: number,
    elapsed: number,
    atmosphereInfo: {
      sunDir: THREE.Vector3
      skyHorizon: THREE.Color
      skyZenith: THREE.Color
      sunColor: THREE.Color
      daylightFactor: number
      exteriorLuminance?: number
      wetness?: number
      snowCover?: number
      snowLineM?: number
      trackElevationM?: number
      seasonSnow?: number
      cloudCover?: number
      auroraVisibility?: number
      cabinLampsOn?: boolean
      focusPos: THREE.Vector3
      speedMs?: number
      cameraMode?: string
      cameraPos?: THREE.Vector3
      camera?: THREE.Camera
      carriagePos?: THREE.Vector3
      shadowPolicy?: ZoomShadowPolicy
      lodState?: LodState
    }
  ): void {
    this.uWaterTime.value = elapsed
    this.uSunDir.value.copy(atmosphereInfo.sunDir)
    this.uSkyHorizon.value.copy(atmosphereInfo.skyHorizon)
    this.uSkyZenith.value.copy(atmosphereInfo.skyZenith)
    this.uSunColor.value.copy(atmosphereInfo.sunColor)
    this.uDaylight.value = atmosphereInfo.daylightFactor
    this.uAuroraVisibility.value = atmosphereInfo.auroraVisibility ?? 0.0

    const biomeNow = sampleBiomeAt(trainS)
    const liveSnow = typeof atmosphereInfo.snowCover === 'number' ? atmosphereInfo.snowCover : biomeNow.snowCover
    const liveWetness = typeof atmosphereInfo.wetness === 'number' ? atmosphereInfo.wetness : 0.05
    this.uGlobalSnowBoost.value = liveSnow
    this.uSnowLineM.value = atmosphereInfo.snowLineM ?? 4000
    this.uFreshSnow.value = Math.max(0, liveSnow - (atmosphereInfo.seasonSnow ?? liveSnow))
    this.uWetness.value = liveWetness
    computeCloudShadowOffset(elapsed, this.uCloudShadowOffset.value)
    this.uCloudShadowStrength.value = computeCloudShadowStrength({
      daylightFactor: atmosphereInfo.daylightFactor,
      sunElev: atmosphereInfo.sunDir.y,
      wetness: liveWetness,
      mistFactor: this.horizonAtmosphere?.mist.value ?? 0,
      freshSnow: this.uFreshSnow.value,
      cloudCover: atmosphereInfo.cloudCover
    })
    this.uFrozenLake.value = biomeNow.frozenLake
    this.lastRegionWeights = updateRegionPaletteUniforms(trainS)
    this.regionAssets?.update(trainS)

    // Live train carriage position & direction for dusk/night/rain/tunnel golden window light spill onto viaduct parapet & rails!
    const trainSmp = this.spline.sampleLocal(trainS)
    this.uElevDatumM.value = (atmosphereInfo.trackElevationM ?? 0) - trainSmp.pos.y
    this.updateRegionKits(trainS)
    this.updateStationSurroundings(trainS, elapsed, atmosphereInfo.cameraPos ?? null, atmosphereInfo.speedMs ?? 0, atmosphereInfo.camera)
    this.uTrainCenter.value.copy(trainSmp.pos)
    this.uTrainForward.value.set(trainSmp.tangent.x, 0, trainSmp.tangent.z).normalize()
    const aheadBridgeSmp = this.spline.sampleLocal(trainS + 90)
    const behindBridgeSmp = this.spline.sampleLocal(Math.max(0, trainS - 90))
    const bridgeShadowLevel = Math.max(
      trainSmp.viaductFactor,
      aheadBridgeSmp.viaductFactor * 0.85,
      behindBridgeSmp.viaductFactor * 0.85
    )
    this.uBridgeShadowActive.value = THREE.MathUtils.clamp(bridgeShadowLevel, 0, 1)
    const extLum = atmosphereInfo.exteriorLuminance ?? atmosphereInfo.daylightFactor
    const duskSpill = THREE.MathUtils.clamp((0.72 - extLum) / 0.52, 0, 1)
    const wetSpillBoost = 1.0 + liveWetness * 0.45
    this.uTrainSpill.value = (atmosphereInfo.cabinLampsOn === false ? 0.08 : 1.0) * duskSpill * wetSpillBoost
    this.uTrainSpillShiftM.value = !this.spline.bostonDeparture && isConsistReversedAtS(trainS) ? -2 * CARRIAGE_PITCH_M : 0

    // Update Concentric Outer Terrain Rings (Ring 1 ±1,600m + Ring 2 ±5,200m) FIRST so UnifiedWorldSurface bounds stay exact!
    const t0 = performance.now()
    const centerChunkNow = Math.floor(trainS / CHUNK_LENGTH_M)
    this.prepareArms(centerChunkNow, false)
    if (centerChunkNow !== this.lastCenterChunk) {
      this.placeArmLand(centerChunkNow, trainSmp.worldPos)
      this.liveRibbonEndS = this.ribbonEndS(centerChunkNow)
    }
    const ring0MinS = (centerChunkNow - RING0_BACK_CHUNKS) * CHUNK_LENGTH_M
    const ring0MaxS = Math.min((centerChunkNow + RING0_AHEAD_CHUNKS + 1) * CHUNK_LENGTH_M, this.liveRibbonEndS)
    const terrainVersion = stationKitTerrainVersion()
    if (terrainVersion !== this.lastKitTerrainVersion && this.lateTerrainIntersectsRings()) {
      this.rebuildAround(trainS, atmosphereInfo.camera)
    } else {
      this.lastKitTerrainVersion = terrainVersion
      this.concentricTerrain.update(trainS, trainSmp.worldPos, ring0MinS, ring0MaxS)
    }
    const t1 = performance.now()

    // Update Overland-grade 3-tier Forest LOD & Streaming Near-Field Ground Cover Ring
    this.forestLod.update(
      trainS,
      elapsed,
      liveSnow,
      atmosphereInfo.focusPos,
      atmosphereInfo.skyHorizon,
      atmosphereInfo.sunDir,
      atmosphereInfo.sunColor,
      atmosphereInfo.daylightFactor,
      atmosphereInfo.camera
    )
    const t2 = performance.now()
    this.groundCover.update(
      trainS,
      elapsed,
      liveSnow,
      atmosphereInfo.focusPos,
      atmosphereInfo.camera
    )
    const t3 = performance.now()
    this.lastTimings.concentricTerrainMs = t1 - t0
    this.lastTimings.forestLodMs = t2 - t1
    this.lastTimings.groundCoverMs = t3 - t2
    this.lastTimings.chunkRebuildMs = 0

    // Never over the lower land that is still in view.
    const waterY = Math.min(evaluateSurveyLift(trainS), evaluateSurveyLift(trainS - WATER_VIEW_M), evaluateSurveyLift(trainS + WATER_VIEW_M))
    this.waterMesh.position.set(atmosphereInfo.focusPos.x, waterY, atmosphereInfo.focusPos.z)
    const wLeft = sampleLandformWeights(trainS, -45)
    const wAhead = sampleLandformWeights(trainS + 320, -45)
    const wBehind = sampleLandformWeights(Math.max(0, trainS - 200), -45)
    const maxCoastRiverMarsh = Math.max(
      wLeft.coast + wLeft.riverForest + wLeft.marsh,
      wAhead.coast + wAhead.riverForest + wAhead.marsh,
      wBehind.coast + wBehind.riverForest + wBehind.marsh,
      biomeNow.fjordWeight * 0.65
    )
    const lake = legLakeOverStop(trainS)
    if (lake === undefined) {
      this.waterMesh.visible = maxCoastRiverMarsh > 0.06 && !isBelowWaterPlane(trainS)
      this.uWaterActive.value = THREE.MathUtils.clamp(maxCoastRiverMarsh * 1.4, 0, 1)
    } else {
      this.waterMesh.visible = lake !== null
      this.waterMesh.position.y = lake === null ? waterY : evaluateElevation(legScapeStopS(trainS)) + lake
      this.uWaterActive.value = lake === null ? 0 : 1
    }
    const marshShare =
      wLeft.marsh / Math.max(0.05, wLeft.marsh + wLeft.coast + wLeft.riverForest)
    this.uMarshWater.value = THREE.MathUtils.clamp(marshShare * (wLeft.marsh > 0.14 ? 1.0 : 0.0), 0, 1)
    const waterEnv = computeWaterOpticsState({
      wetness: liveWetness,
      cloudCover: atmosphereInfo.cloudCover,
      mistFactor: this.horizonAtmosphere?.mist.value ?? 0,
      coastWeight: Math.max(wLeft.coast, wAhead.coast, wBehind.coast),
      riverWeight: Math.max(wLeft.riverForest, wAhead.riverForest, wBehind.riverForest),
      marshWeight: this.uMarshWater.value,
      fjordWeight: biomeNow.fjordWeight,
      frozenLake: biomeNow.frozenLake
    })
    this.uWaterWind.value = waterEnv.windStrength
    this.uWaterOvercast.value = waterEnv.overcast
    this.uWaterCalm.value = waterEnv.calmFactor
    this.uWaterFoam.value = waterEnv.foamEnergy
    syncSharedWaterOpticsUniforms({
      time: elapsed,
      sunDir: atmosphereInfo.sunDir,
      skyHorizon: atmosphereInfo.skyHorizon,
      skyZenith: atmosphereInfo.skyZenith,
      sunColor: atmosphereInfo.sunColor,
      daylight: atmosphereInfo.daylightFactor,
      env: waterEnv
    })

    // Animate crossings (framerate-independent 1 - exp(-4.5 * dt)), lighthouse beacons, and enforce < 150m shadow-caster culling
    const dt =
      this.lastUpdateElapsed >= 0
        ? Math.min(0.1, Math.max(0.001, elapsed - this.lastUpdateElapsed))
        : 1 / 60
    this.lastUpdateElapsed = elapsed
    if (this.horizonBands && atmosphereInfo.cameraPos) {
      this.horizonBands.update(trainS, atmosphereInfo.cameraPos, dt, liveSnow, {
        snowLineM: this.uSnowLineM.value,
        trackElevationM: atmosphereInfo.trackElevationM ?? 0,
        elevDatumM: this.uElevDatumM.value,
        freshSnow: this.uFreshSnow.value
      })
    }
    const gateAlpha = 1 - Math.exp(-4.5 * dt)
    const flashA = Math.sin(elapsed * 7.5) > 0
    this.trackside?.updateCamera(atmosphereInfo.camera)

    const shadowBackM = atmosphereInfo.shadowPolicy?.structureShadowBackM ?? Math.max(STRUCTURE_SHADOW_DIST_M, 325)
    const shadowAheadM = atmosphereInfo.shadowPolicy?.structureShadowAheadM ?? Math.max(STRUCTURE_SHADOW_DIST_M, 185)
    for (const chunk of this.chunks.values()) {
      const dChunk = chunk.sMid - trainS
      if (chunk.hasSubseaTunnel && !chunk.isTunnelPortalChunk) {
        // Distance-cull non-portal interior subsea tunnel bore chunks beyond [-360m .. +480m]:
        // keeps coastal portals visible out to 1.5+ km while capping subsea draw calls cleanly below 160!
        chunk.group.visible = dChunk >= -360 && dChunk <= 480
      }
      this.updateSettlementVisibility(chunk, dChunk, atmosphereInfo.camera)
      const inShadowRange = dChunk >= -shadowBackM && dChunk <= shadowAheadM
      for (const sh of chunk.shadowTargets) {
        sh.castShadow = inShadowRange
      }
      for (const cr of chunk.crossings) {
        // Keep level crossing gates down across the ENTIRE 301m 16-car consist (Loco +45m .. Car 16 Tail -295m)!
        const active = isLevelCrossingActiveForConsist(trainS, cr.s)
        const targetAngle = active ? 0 : Math.PI * 0.44
        cr.gateL.rotation.x = THREE.MathUtils.lerp(cr.gateL.rotation.x, -targetAngle, gateAlpha)
        cr.gateR.rotation.x = THREE.MathUtils.lerp(cr.gateR.rotation.x, targetAngle, gateAlpha)
        cr.lampA.emissiveIntensity = active && flashA ? 4.2 : 0.08
        cr.lampB.emissiveIntensity = active && !flashA ? 4.2 : 0.08
      }
      for (const b of chunk.beacons) {
        b.rotor.rotation.y = elapsed * 0.42
      }
    }

    // O(N) Cabin cutaway catenary pole anti-occlusion on the pooled mast InstancedMesh!
    this.updateCatenaryAntiOcclusion(
      atmosphereInfo.cameraMode,
      atmosphereInfo.cameraPos,
      atmosphereInfo.carriagePos
    )

    const centerChunk = Math.floor(trainS / CHUNK_LENGTH_M)
    if (centerChunk !== this.lastCenterChunk) {
      const tChunk0 = performance.now()
      this.lastCenterChunk = centerChunk

      const minChunk = centerChunk - CHUNK_BACK_COUNT
      const maxChunk = centerChunk + CHUNK_AHEAD_COUNT

      let changed = false
      let landmarksChanged = Boolean(this.pendingCorridorMeta?.landmarksChanged)
      for (const [idx, chunk] of this.chunks.entries()) {
        if (idx < minChunk || idx > maxChunk) {
          if (chunk.group.children.length > 0) landmarksChanged = true
          this.chunksGroup.remove(chunk.group)
          this.disposeChunkUniqueGeometry(chunk.group)
          this.chunks.delete(idx)
          this.cragChunkCache.delete(idx)
          this.cragChunkCache.delete(idx + NORTH_CHUNK)
          changed = true
        }
      }

      const pendingBuildChunks: number[] = []
      for (let idx = minChunk; idx <= maxChunk; idx++) {
        if (!this.chunks.has(idx)) {
          pendingBuildChunks.push(idx)
          changed = true
        }
      }

      if (changed) {
        // Stage 0 (this frame): Fast Ring 0 terrain +1 sliding-window update (~0.5ms!)
        this.rebuildPooledTerrainOnly(centerChunk)
        // Amortize adaptive rail ribbon (Stages 1-2), instanced props (Stage 3), and new chunk builds (Stage 4)!
        this.pendingCorridorStage = 1
        this.pendingCorridorMeta = {
          centerChunk,
          minChunk,
          maxChunk,
          landmarksChanged,
          pendingBuildChunks,
          adaptiveSamples: new Array(ADAPTIVE_RAIL_ROWS)
        }
      }
      this.lastTimings.chunkRebuildMs = performance.now() - tChunk0
    } else if (this.pendingCorridorStage === 1 && this.pendingCorridorMeta) {
      // Stage 1: Sample first half of 3.39km adaptive rail spline (~1.2ms)
      const tChunk0 = performance.now()
      const meta = this.pendingCorridorMeta
      const railAnchorS = meta.centerChunk * CHUNK_LENGTH_M
      const mid = Math.ceil(ADAPTIVE_RAIL_ROWS / 2)
      const arr = meta.adaptiveSamples ?? new Array(ADAPTIVE_RAIL_ROWS)
      meta.adaptiveSamples = arr
      for (let i = 0; i < mid; i++) {
        arr[i] = this.spline.sampleCorridor(railAnchorS + ADAPTIVE_RAIL_OFFSETS[i])
      }
      this.pendingCorridorStage = 2
      this.lastTimings.chunkRebuildMs = performance.now() - tChunk0
    } else if (this.pendingCorridorStage === 2 && this.pendingCorridorMeta) {
      // Stage 2: Sample second half of adaptive rail spline + update ballast/rails/wire buffers (~1.6ms)
      const tChunk0 = performance.now()
      const meta = this.pendingCorridorMeta
      const railAnchorS = meta.centerChunk * CHUNK_LENGTH_M
      const mid = Math.ceil(ADAPTIVE_RAIL_ROWS / 2)
      const arr = meta.adaptiveSamples ?? new Array(ADAPTIVE_RAIL_ROWS)
      for (let i = mid; i < ADAPTIVE_RAIL_ROWS; i++) {
        arr[i] = this.spline.sampleCorridor(railAnchorS + ADAPTIVE_RAIL_OFFSETS[i])
      }
      this.pooledRailRibbonGroup.position.set(0, 0, 0)
      this.updateTrackRibbons(arr, railAnchorS)
      meta.adaptiveSamples = null
      this.pendingCorridorStage = 3
      this.lastTimings.chunkRebuildMs = performance.now() - tChunk0
    } else if (this.pendingCorridorStage === 3 && this.pendingCorridorMeta) {
      // Stage 3: Update pooled sleepers, catenary masts, snow fences & crags (~1.2ms)
      const tChunk0 = performance.now()
      const meta = this.pendingCorridorMeta
      this.rebuildPooledInstancesOnly(meta.centerChunk, meta.minChunk, meta.maxChunk, atmosphereInfo.camera)
      if (meta.pendingBuildChunks.length > 0) {
        this.pendingCorridorStage = 4
      } else {
        this.pendingCorridorStage = 0
        this.pendingCorridorMeta = null
        if (meta.landmarksChanged) this.onChunksChanged?.()
      }
      this.lastTimings.chunkRebuildMs = performance.now() - tChunk0
    } else if (this.pendingCorridorStage === 4 && this.pendingCorridorMeta) {
      // Stage 4: Build at most 1 new far-horizon structure chunk (+1,980m ahead) per frame!
      const tChunk0 = performance.now()
      const meta = this.pendingCorridorMeta
      const nextIdx = meta.pendingBuildChunks.shift()
      if (typeof nextIdx === 'number' && !this.chunks.has(nextIdx)) {
        const chunk = this.buildChunk(nextIdx)
        const dChunk = chunk.sMid - trainS
        if (chunk.hasSubseaTunnel && !chunk.isTunnelPortalChunk) {
          chunk.group.visible = dChunk >= -360 && dChunk <= 480
        }
        this.updateSettlementVisibility(chunk, dChunk, atmosphereInfo.camera)
        if (chunk.group.children.length > 0) meta.landmarksChanged = true
        this.chunks.set(nextIdx, chunk)
        this.chunksGroup.add(chunk.group)
        if (this.spline.bostonDeparture && this.spline.portland?.leg !== 'north') batchBostonCovers(this.chunks, nextIdx)
        void this.asyncCompile?.(chunk.group, true)
      }
      if (meta.pendingBuildChunks.length === 0) {
        this.pendingCorridorStage = 0
        this.pendingCorridorMeta = null
        if (meta.landmarksChanged) this.onChunksChanged?.()
      }
      this.lastTimings.chunkRebuildMs = performance.now() - tChunk0
    } else if (this.yardGantryVersion !== yardGantriesVersion()) {
      this.yardGantryVersion = yardGantriesVersion()
      this.rebuildPooledInstancesOnly(centerChunk, centerChunk - CHUNK_BACK_COUNT, centerChunk + CHUNK_AHEAD_COUNT, atmosphereInfo.camera)
    } else if (atmosphereInfo.camera) {
      atmosphereInfo.camera.getWorldDirection(this.tmpCragCamDir)
      if (
        this.cragsNeedRepack ||
        atmosphereInfo.camera.position.distanceToSquared(this.lastCragCamPos) > 9.0 ||
        this.tmpCragCamDir.dot(this.lastCragCamDir) < 0.9985
      ) {
        this.packVisibleCrags(atmosphereInfo.camera)
      }
    }
  }

  private updateSettlementVisibility(chunk: StreamedChunk, dChunk: number, camera?: THREE.Camera): void {
    if (!chunk.settlementClusters.length) return
    const rearRange = 220
    let visible = dChunk >= -rearRange && dChunk <= 360
    // A trailing window can still face a block the train reference has already passed.
    if (dChunk < -rearRange && camera) {
      const origin = this.spline.originOffset
      const dx = camera.position.x + origin.x - chunk.midWorldPos.x
      const dz = camera.position.z + origin.z - chunk.midWorldPos.z
      visible = dx * dx + dz * dz <= rearRange * rearRange
    }
    for (const cluster of chunk.settlementClusters) cluster.visible = visible
  }

  public rebuildAround(trainS: number, camera?: THREE.Camera): void {
    this.stationSurroundings?.dropUnlessNear(trainS)
    for (const chunk of this.chunks.values()) {
      this.chunksGroup.remove(chunk.group)
      this.disposeChunkUniqueGeometry(chunk.group)
    }
    this.chunks.clear()
    this.cragChunkCache.clear()
    this.sleeperChunkCache.clear()
    this.lastPooledMinChunk = Number.NaN
    this.cachedCorridorSamples.length = 0
    this.lastCenterChunk = Number.NaN
    this.pendingCorridorStage = 0
    this.pendingCorridorMeta = null

    const centerChunk = Math.floor(trainS / CHUNK_LENGTH_M)
    this.lastCenterChunk = centerChunk
    const minChunk = centerChunk - CHUNK_BACK_COUNT
    const maxChunk = centerChunk + CHUNK_AHEAD_COUNT
    const ring0MinS = (centerChunk - RING0_BACK_CHUNKS) * CHUNK_LENGTH_M
    const focusSmp = this.spline.sampleLocal(trainS)
    this.unifiedSurface.ensureCacheAround(trainS)
    this.prepareArms(centerChunk, true)
    this.placeArmLand(centerChunk, focusSmp.worldPos)
    this.liveRibbonEndS = this.ribbonEndS(centerChunk)
    const ring0MaxS = Math.min((centerChunk + RING0_AHEAD_CHUNKS + 1) * CHUNK_LENGTH_M, this.liveRibbonEndS)

    // Sync UnifiedWorldSurface & Concentric Rings FIRST so Ring 0, ForestLod & GroundCover share exact bounds!
    this.lastKitTerrainVersion = stationKitTerrainVersion()
    this.concentricTerrain.rebuildAround(trainS, focusSmp.worldPos, ring0MinS, ring0MaxS)

    for (let idx = minChunk; idx <= maxChunk; idx++) {
      const chunk = this.buildChunk(idx)
      const dChunk = chunk.sMid - trainS
      if (chunk.hasSubseaTunnel && !chunk.isTunnelPortalChunk) {
        chunk.group.visible = dChunk >= -360 && dChunk <= 480
      }
      this.updateSettlementVisibility(chunk, dChunk, camera)
      this.chunks.set(idx, chunk)
      this.chunksGroup.add(chunk.group)
      if (this.spline.bostonDeparture && this.spline.portland?.leg !== 'north') batchBostonCovers(this.chunks, idx)
    }

    void this.asyncCompile?.(this.chunksGroup, true)
    this.rebuildPooledCorridorProps(centerChunk, minChunk, maxChunk, camera)

    this.forestLod.rebuildAround(trainS, focusSmp.pos, camera)
    this.groundCover.rebuildAround(trainS, focusSmp.pos, camera)
    this.onChunksChanged?.()
  }

  public getActiveChunkCount(): number {
    return this.chunks.size
  }

  private updateCatenaryAntiOcclusion(
    _cameraMode?: string,
    _camP?: THREE.Vector3,
    _carP?: THREE.Vector3
  ): void {
    const hideOccluding = false
    let dirty = false
    const mastWorld = new THREE.Vector3()
    const poolOff = this.pooledPropsGroup.position

    for (let i = 0; i < this.mastInstances.length; i++) {
      const inst = this.mastInstances[i]
      const shouldHide = hideOccluding
      void mastWorld
      void poolOff
      if (shouldHide !== inst.hidden) {
        inst.hidden = shouldHide
        this.mastMesh.setMatrixAt(i, shouldHide ? this.zeroMatrix : inst.baseMatrix)
        dirty = true
      }
    }
    if (dirty && this.mastMesh.count > 0) {
      this.mastMesh.instanceMatrix.needsUpdate = true
    }
  }

  /**
   * Populate all global pooled corridor `InstancedMesh`es (sleepers, catenary masts, snow fences,
   * sculpted Blender granite crags A/B) in ONE clean pass whenever the chunk window steps!
   */
  private rebuildPooledCorridorProps(
    centerChunk: number,
    minChunk: number,
    maxChunk: number,
    camera?: THREE.Camera
  ): void {
    this.rebuildPooledInstancesOnly(centerChunk, minChunk, maxChunk, camera)
    this.rebuildPooledTerrainOnly(centerChunk)
    this.rebuildPooledRailRibbonOnly(centerChunk)
  }

  /** The box that moves the switch, in the free end of the rail mesh. */
  private addSwitchMotor(rails: THREE.BufferGeometry, track: SplineSample[]): void {
    const box = new THREE.BoxGeometry(1.1, 0.34, 0.62), { pos, right, heading } = track[1], firstVertex = track.length * 16
    box.rotateY(heading).translate(pos.x - right.x * SWITCH_MOTOR_M, pos.y - 0.12, pos.z - right.z * SWITCH_MOTOR_M)
    for (const name of ['position', 'normal', 'uv']) {
      const from = box.getAttribute(name)
      ;(rails.getAttribute(name) as THREE.BufferAttribute).array.set(from.array, firstVertex * from.itemSize)
    }
    const index = rails.getIndex()!, used = rails.drawRange.count, corners = box.getIndex()!.array
    for (let i = 0; i < corners.length; i++) index.array[used + i] = corners[i] + firstVertex
    rails.setDrawRange(0, used + corners.length)
    box.dispose()
  }

  private keepGrassOffArms(forkS: number): void {
    const beds = new HouseFootprints(1)
    for (const { rows } of this.arms) for (let i = 1; i < rows.length; i++) {
      const [a, b] = [rows[i - 1], rows[i]], n = Math.hypot(b.x - a.x, b.z - a.z) || 1
      const x = ((b.z - a.z) / n) * ARM_BED_HALF_M, z = ((a.x - b.x) / n) * ARM_BED_HALF_M
      beds.add([a.x + x, a.z + z, b.x + x, b.z + z, b.x - x, b.z - z, a.x - x, a.z - z])
    }
    setLegHouses(null, (_, toS) => (toS > forkS ? beds : null), 'switch')
  }

  private dropArms(): void {
    setLegHouses(null, null, 'switch')
    this.armsGroup.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose() })
    this.armsGroup.clear()
    this.arms.length = 0
  }

  /** Builds the arms a part at a time, long before the train reaches the switch. */
  private prepareArms(centerChunk: number, atOnce: boolean): void {
    const route = this.spline.portland, past = route ? Math.abs(centerChunk * CHUNK_LENGTH_M - route.forkS) : Infinity
    if (!route || past > ARM_BUILD_M) {
      if (this.arms.length && past > ARM_BUILD_M + 1_000) this.dropArms()
      return
    }
    while (this.arms.length < 2) {
      this.arms.push(this.buildArm(route, this.arms.length ? 'north' : 'worcester'))
      if (this.arms.length === 2) {
        this.keepGrassOffArms(route.forkS)
        void this.asyncCompile?.(this.armsGroup)
      }
      if (!atOnce) return
    }
  }

  private buildArm(route: PortlandRoute, leg: Leg): ForkArm {
    return route.onLeg(leg, () => {
      const { forkS } = route, origin = this.spline.sampleWorldPosition(forkS).setY(0)
      const at = (s: number): SplineSample => {
        const smp = this.spline.sampleLocal(s)
        return { ...smp, pos: smp.worldPos.clone().sub(origin) }
      }
      const firstRow = Math.floor(forkS / ROW_M) + 1
      const rows = Array.from({ length: ARM_ROWS }, (_, i) => at(i ? (firstRow + i - 1) * ROW_M : forkS))
      const land = this.allocatePooledTerrainMesh(ARM_ROWS), ballast = this.allocatePooledBallastMesh(), rails = this.allocatePooledRailsMesh()
      const track = ADAPTIVE_RAIL_OFFSETS.filter((off) => off >= 0).map((off) => at(forkS + off))
      this.updatePooledTerrainGeometry(rows, false, land)
      this.updatePooledBallastGeometry(track, -1, ballast)
      this.updatePooledRailsGeometry(track, -1, rails)
      if (leg === 'worcester') this.addSwitchMotor(rails.geometry, track)
      const arm: ForkArm = { leg, origin, land, ballast, rails, rows: rows.map(({ s, pos }) => ({ s, x: pos.x + origin.x, z: pos.z + origin.z })) }
      for (const mesh of [land, ballast, rails]) {
        mesh.name = `Arm_${leg}_${mesh.name}`
        mesh.visible = false
        mesh.position.copy(origin).sub(this.spline.originOffset)
        this.armsGroup.add(mesh)
      }
      return arm
    })
  }

  /** On the shared track both arms show, and past the switch only the arm that the train does not use. */
  private armShows(arm: ForkArm, centerChunk: number): boolean {
    const route = this.spline.portland
    if (!route || this.arms.length < 2) return false
    const past = centerChunk * CHUNK_LENGTH_M - route.forkS
    return Math.abs(past) < ARM_SHOW_M && (past < 0 || arm.leg !== route.leg)
  }

  /** The end of the ribbon beside the train: it stops at the switch while the train is on the shared track. */
  private ribbonEndS(centerChunk: number): number {
    return this.arms.some((arm) => arm.leg === this.spline.portland?.leg && this.armShows(arm, centerChunk)) ? this.spline.portland!.forkS : Infinity
  }

  private placeArmLand(centerChunk: number, trainPos: THREE.Vector3): void {
    const ends = this.unifiedSurface.armEndS
    ends.worcester = ends.north = -Infinity
    for (const arm of this.arms) {
      let rows = 0
      if (this.armShows(arm, centerChunk)) {
        while (rows < arm.rows.length && Math.max(Math.abs(arm.rows[rows].x - trainPos.x), Math.abs(arm.rows[rows].z - trainPos.z)) < ARM_LAND_REACH_M) rows++
      }
      arm.land.visible = rows > 1
      if (rows <= 1) continue
      ends[arm.leg] = arm.rows[rows - 1].s
      arm.land.geometry.setDrawRange(0, (rows - 1) * (LATERAL_OFFSETS.length + 1) * 6)
    }
  }

  private rebuildPooledTerrainOnly(centerChunk: number): void {
    this.pooledTerrainGroup.position.set(0, 0, 0)
    const ring0MinChunk = centerChunk - RING0_BACK_CHUNKS
    const canSlidePlusOne =
      ring0MinChunk === this.lastPooledMinChunk + 1 &&
      this.cachedCorridorSamples.length === POOLED_CORRIDOR_ROWS &&
      this.lastRibbonEndS === this.liveRibbonEndS
    this.lastRibbonEndS = this.liveRibbonEndS
    let allSamples: SplineSample[]
    if (canSlidePlusOne) {
      allSamples = this.cachedCorridorSamples
      const keepRows = POOLED_CORRIDOR_ROWS - STEPS_PER_CHUNK
      for (let i = 0; i < keepRows; i++) {
        allSamples[i] = allSamples[i + STEPS_PER_CHUNK]
      }
      for (let i = keepRows; i < POOLED_CORRIDOR_ROWS; i++) {
        const s = ring0MinChunk * CHUNK_LENGTH_M + (i / STEPS_PER_CHUNK) * CHUNK_LENGTH_M
        allSamples[i] = this.spline.sampleCorridor(Math.min(s, this.liveRibbonEndS))
      }
    } else {
      allSamples = new Array(POOLED_CORRIDOR_ROWS)
      for (let i = 0; i < POOLED_CORRIDOR_ROWS; i++) {
        const s = ring0MinChunk * CHUNK_LENGTH_M + (i / STEPS_PER_CHUNK) * CHUNK_LENGTH_M
        allSamples[i] = this.spline.sampleCorridor(Math.min(s, this.liveRibbonEndS))
      }
      this.cachedCorridorSamples = allSamples
    }

    this.updatePooledTerrainGeometry(allSamples, canSlidePlusOne)
    this.lastPooledMinChunk = ring0MinChunk
  }

  private rebuildPooledRailRibbonOnly(centerChunk: number): void {
    this.pooledRailRibbonGroup.position.set(0, 0, 0)
    const railAnchorS = centerChunk * CHUNK_LENGTH_M
    const adaptiveSamples: SplineSample[] = new Array(ADAPTIVE_RAIL_ROWS)
    for (let i = 0; i < ADAPTIVE_RAIL_ROWS; i++) {
      adaptiveSamples[i] = this.spline.sampleCorridor(railAnchorS + ADAPTIVE_RAIL_OFFSETS[i])
    }
    this.updateTrackRibbons(adaptiveSamples, railAnchorS)
  }

  private updateTrackRibbons(samples: SplineSample[], anchor: number): void {
    if (this.spline.bostonDeparture) {
      // The 13 terminal roads, including the running rails, are already in the surveyed GLB.
      const route = this.spline.portland
      samples = samples.map(sample => {
        const s = route ? Math.min(route.railExtent(sample.s), this.liveRibbonEndS) : Math.min(sample.s, THROAT_S)
        return s === sample.s ? sample : this.spline.sampleLocal(s)
      })
    }
    // Return rows retrace the inbound road in reverse. Order them by physical chainage
    // so their faces point up. Never stretch a triangle from the buffers to the throat.
    const fold = terminusFoldNear(anchor, ADAPTIVE_RAIL_AHEAD_M)
    let split = -1
    if (fold && anchor + ADAPTIVE_RAIL_AHEAD_M >= fold.foldS && anchor - ADAPTIVE_RAIL_BACK_M <= fold.throatS) {
      samples.sort((a, b) => a.s - b.s)
      for (let i = 0; i < samples.length; i++) {
        // At the cusp the train tangent has already reversed. The platform has not.
        if (samples[i].s === fold.foldS) samples[i] = this.spline.sampleLocal(fold.foldS - 0.001)
        if (i > 0 && samples[i - 1].s <= fold.foldS && samples[i].s >= fold.throatS) split = i - 1
      }
    }
    this.updatePooledBallastGeometry(samples, split)
    this.updatePooledRailsGeometry(samples, split)
    for (const arm of this.arms) {
      arm.ballast.visible = arm.rails.visible = this.armShows(arm, anchor / CHUNK_LENGTH_M)
      // The beds of both legs cross here.
      arm.ballast.position.y = arm.rails.position.y = this.liveRibbonEndS < Infinity && arm.leg === 'worcester' ? 0 : -ARM_RAIL_DROP_M
    }
  }

  /** The legs whose track lies in a chunk, with the key of the chunk on each. */
  private legsInChunk(idx: number): { key: number; leg: Leg | null }[] {
    const route = this.spline.portland
    if (!route || (idx + 1) * CHUNK_LENGTH_M <= route.forkS) return [{ key: idx, leg: null }]
    const legs: Leg[] = this.arms.length === 2 ? ['worcester', 'north'] : [route.leg]
    return legs.map((leg) => ({ key: leg === 'north' ? idx + NORTH_CHUNK : idx, leg }))
  }

  private onLeg<T>(leg: Leg | null, fn: () => T): T {
    return leg && this.spline.portland ? this.spline.portland.onLeg(leg, fn) : fn()
  }

  /** Metres to the track of the other leg just past the switch. */
  private toNorthTrack(s: number): THREE.Vector3 | null {
    const route = this.spline.portland, past = s - (route?.forkS ?? Infinity)
    if (!route || past <= 0 || past > FORK_FENCE_GAP_M) return null
    const at = (leg: Leg) => route.onLeg(leg, () => this.spline.sampleWorldPosition(s))
    return at('north').sub(at('worcester'))
  }

  private rebuildSleepers(centerChunk: number): void {
    let sleeperCount = 0
    const sleeperArr = this.sleeperMesh.instanceMatrix.array as Float32Array
    const concreteArr = this.concreteSleeperMesh.instanceMatrix.array as Float32Array
    let concreteCount = 0
    const originX = this.spline.originOffset.x
    const originZ = this.spline.originOffset.z

    const sleeperChunks = visibleSleeperChunks(centerChunk)
    const fold = terminusFoldNear(centerChunk * CHUNK_LENGTH_M, 8 * CHUNK_LENGTH_M)
    for (const idx of this.sleeperChunkCache.keys()) {
      if (!sleeperChunks.has(idx > NORTH_CHUNK / 2 ? idx - NORTH_CHUNK : idx)) this.sleeperChunkCache.delete(idx)
    }
    for (const idx of sleeperChunks) for (const { key, leg } of this.legsInChunk(idx)) {
      const sStart = idx * CHUNK_LENGTH_M
      let slCache = this.sleeperChunkCache.get(key)
      if (!slCache) this.onLeg(leg, () => {
        const nPairs = Math.round(CHUNK_LENGTH_M / SLEEPER_PITCH_M)
        const firstIndex = Math.round(sStart / SLEEPER_PITCH_M)
        const totalSleepers = nPairs * 2
        const worldXYZ = new Float64Array(totalSleepers * 3)
        const basis9 = new Float32Array(totalSleepers * 9)
        const concrete = new Uint8Array(totalSleepers), single = new Uint8Array(nPairs)
        let kept = 0
        for (let i = 0; i < nPairs; i++) {
          const s = (firstIndex + i) * SLEEPER_PITCH_M
          if (this.outsideBostonRail(s) || (leg === 'north' && s <= this.spline.portland!.forkS)) continue
          const toNorth = leg && this.toNorthTrack(s), gapM = toNorth?.length() ?? Infinity
          if (gapM < SWITCH_SLEEPER_M && leg === 'north') continue
          const wide = gapM < SWITCH_SLEEPER_M ? 1 + gapM / SWITCH_SLEEPER_M : 1
          if (fold && s > fold.foldS && s < fold.throatS) continue
          const smp = this.spline.sampleLocal(s === fold?.foldS ? s - 0.001 : s)
          const t2Lat = evaluateTrack2LateralOffset(s)
          const t2Drop = surveyedSecondTrackDrop(s)
          // Track 1 (lat = 0) and parallel Track 2 (lat = +t2Lat along flatRight)
          const pairIdx = kept++
          single[pairIdx] = this.secondTrackInModel(s) ? 1 : 0
          const isConcrete = concreteSleeperWeightAtS(s) > 0.5 ? 1 : 0
          for (let tr = 0; tr < 2; tr++) {
            const outIdx = pairIdx * 2 + tr
            concrete[outIdx] = isConcrete
            const lat = tr === 0 ? 0 : t2Lat
            worldXYZ[outIdx * 3] = smp.worldPos.x + smp.flatRight.x * lat - smp.up.x * 0.17 + (wide > 1 ? toNorth!.x / 2 : 0)
            worldXYZ[outIdx * 3 + 1] = smp.worldPos.y - smp.up.y * 0.17 - (tr ? t2Drop : 0)
            worldXYZ[outIdx * 3 + 2] = smp.worldPos.z + smp.flatRight.z * lat - smp.up.z * 0.17 + (wide > 1 ? toNorth!.z / 2 : 0)
            const bOff = outIdx * 9
            basis9[bOff] = smp.left.x * wide; basis9[bOff + 1] = smp.left.y * wide; basis9[bOff + 2] = smp.left.z * wide
            basis9[bOff + 3] = smp.up.x; basis9[bOff + 4] = smp.up.y; basis9[bOff + 5] = smp.up.z
            basis9[bOff + 6] = smp.tangent.x; basis9[bOff + 7] = smp.tangent.y; basis9[bOff + 8] = smp.tangent.z
          }
        }
        slCache = { count: kept * 2, worldXYZ, basis9, concrete, single }
        this.sleeperChunkCache.set(key, slCache)
      })
      if (!slCache) continue
      const wxyz = slCache.worldXYZ
      const b9 = slCache.basis9
      for (let i = 0; i < slCache.count; i++) {
        const isConcrete = slCache.concrete[i] === 1
        if (i % 2 && slCache.single[i >> 1]) continue
        if (isConcrete ? concreteCount >= MAX_SLEEPERS : sleeperCount >= MAX_SLEEPERS) continue
        const arr = isConcrete ? concreteArr : sleeperArr
        const o = (isConcrete ? concreteCount++ : sleeperCount++) * 16
        const bOff = i * 9
        const pOff = i * 3
        arr[o] = b9[bOff]; arr[o + 1] = b9[bOff + 1]; arr[o + 2] = b9[bOff + 2]; arr[o + 3] = 0
        arr[o + 4] = b9[bOff + 3]; arr[o + 5] = b9[bOff + 4]; arr[o + 6] = b9[bOff + 5]; arr[o + 7] = 0
        arr[o + 8] = b9[bOff + 6]; arr[o + 9] = b9[bOff + 7]; arr[o + 10] = b9[bOff + 8]; arr[o + 11] = 0
        arr[o + 12] = wxyz[pOff] - originX; arr[o + 13] = wxyz[pOff + 1]; arr[o + 14] = wxyz[pOff + 2] - originZ; arr[o + 15] = 1
      }
    }

    this.sleeperMesh.count = sleeperCount
    this.sleeperMesh.visible = sleeperCount > 0
    if (sleeperCount > 0) this.sleeperMesh.instanceMatrix.needsUpdate = true
    this.concreteSleeperMesh.count = concreteCount
    this.concreteSleeperMesh.visible = concreteCount > 0
    if (concreteCount > 0) this.concreteSleeperMesh.instanceMatrix.needsUpdate = true
  }

  private rebuildPooledInstancesOnly(
    centerChunk: number,
    minChunk: number,
    maxChunk: number,
    camera?: THREE.Camera
  ): void {
    this.pooledPropsGroup.position.set(0, 0, 0)
    this.mastInstances.length = 0

    let mastCount = 0
    let fenceCount = 0
    const centerS = centerChunk * CHUNK_LENGTH_M

    const mat = new THREE.Matrix4()
    const basis = new THREE.Matrix4()
    const pos = new THREE.Vector3()
    const quat = new THREE.Quaternion()
    const scale = new THREE.Vector3()
    const up = new THREE.Vector3(0, 1, 0)
    const fwdFlat = new THREE.Vector3()
    const leftFlat = new THREE.Vector3()

    const originX = this.spline.originOffset.x
    const originZ = this.spline.originOffset.z
    this.rebuildSleepers(centerChunk)

    const fenceMinChunk = centerChunk - 6
    const fenceMaxChunk = centerChunk + 10
    const cragMinChunk = centerChunk - 7
    const cragMaxChunk = centerChunk + 11

    for (let idx = minChunk; idx <= maxChunk; idx++) {
      const sStart = idx * CHUNK_LENGTH_M
      const sEnd = sStart + CHUNK_LENGTH_M
      const midSmp = this.spline.sampleLocal(sStart + CHUNK_LENGTH_M * 0.5)

      // Catenary portals use one near/far pass below.
      const hasTunnel =
        this.spline.sampleLocal(sStart + 10).tunnelFactor > 0.32 ||
        midSmp.tunnelFactor > 0.32 ||
        this.spline.sampleLocal(sEnd - 10).tunnelFactor > 0.32

      // Alpine Timber Snow Fences on open snowy embankments (1 draw call total!)
      const isBridge = midSmp.viaductFactor > 0.35
      if (
        idx >= fenceMinChunk &&
        idx <= fenceMaxChunk &&
        !isBridge &&
        !hasTunnel &&
        midSmp.stationFactor < 0.2 &&
        midSmp.snowCover > 0.55 &&
        !insideStationKitCity(midSmp.s, midSmp.worldPos.x, midSmp.worldPos.z, this.unifiedSurface.getStopWorldPos())
      ) {
        for (let step = 1; step < 12 && fenceCount < MAX_SNOW_FENCES; step += 2) {
          const s = sStart + (step / 12) * CHUNK_LENGTH_M
          if ((this.outsideBostonRail(s)) || isTerminusReturnS(s) || isSurveyedCorridor(s) || (legScapeCover(s, -60)?.built ?? 0) >= FENCE_MIN_BUILT || legLineAt(s, 1)?.line.fieldFence === false) continue
          const smp = this.spline.sampleLocal(s)
          const lat = -8.4
          const py = this.unifiedSurface.evaluateCorridorPoint(smp, lat).height
          pos.set(smp.pos.x + smp.flatRight.x * lat, py, smp.pos.z + smp.flatRight.z * lat)
          const next = this.spline.sampleLocal(s + SNOW_FENCE_BAY_M)
          const nextY = this.unifiedSurface.evaluateCorridorPoint(next, lat).height
          fwdFlat
            .set(next.pos.x + next.flatRight.x * lat - pos.x, nextY - py, next.pos.z + next.flatRight.z * lat - pos.z)
            .divideScalar(SNOW_FENCE_BAY_M)
          leftFlat.set(fwdFlat.z, 0, -fwdFlat.x).normalize()
          basis.makeBasis(leftFlat, up, fwdFlat)
          mat.copy(basis).setPosition(pos)
          this.fenceMesh.setMatrixAt(fenceCount++, mat)
        }
      }

      // Sculpted Blender Granite Crag Outcrops cached per chunk (only computed ONCE per chunk!)
      if (idx >= cragMinChunk && idx <= cragMaxChunk) for (const { key, leg } of this.legsInChunk(idx)) if (!this.cragChunkCache.has(key)) this.onLeg(leg, () => {
        const items: CachedCragItem[] = []
        const candidateRocks = 22
        for (let i = 0; i < candidateRocks; i++) {
          const r1 = hash2D(idx * 9.31 + i * 1.37, 21.1)
          const r2 = hash2D(idx * 4.17 + i * 2.29, 33.7)
          const r3 = hash2D(idx * 6.91 + i * 0.87, 47.3)
          const r4 = hash2D(idx * 2.71 + i * 3.13, 59.9)

          const s = sStart + r1 * CHUNK_LENGTH_M
          const side = r2 < 0.5 ? -1 : 1
          const minLat = side > 0 ? 11.4 : 8.2
          const lateral = side * (minLat + Math.pow(r3, 1.32) * 125.0)

          if (r4 >= sampleRegionScalar(sampleRegionWeights(s, lateral), 'rockDensityScale')) continue
          if ((this.outsideBostonRail(s)) || isTerminusReturnS(s)) continue
          const smp = this.spline.sampleLocal(s)
          const platLat = lateral * -getStationPlatformSideAtS(s)
          if (smp.stationFactor > 0.10 && (Math.abs(lateral) < 42 || (platLat > -24 && platLat < 78))) continue
          if (smp.viaductFactor > 0.25 && Math.abs(lateral) < 26) continue
          const segIdx = getLegAtDistance(s).segIndex
          const crS = getSegmentLevelCrossingS(segIdx)
          if (crS !== null && Math.abs(s - crS) < 24 && Math.abs(lateral) < 32) continue

          if (leg) {
            const land = this.unifiedSurface.evaluateWorldSurface(smp.worldPos.x + smp.flatRight.x * lateral, smp.worldPos.z + smp.flatRight.z * lateral)
            if (land.leg && (land.leg !== leg || Math.abs(land.lateralM) < minLat)) continue
          }

          const groundTri = this.unifiedSurface.sampleRing0TriangleHeight(s, lateral)
          const y = groundTri.y
          if (smp.fjordWeight > 0.25 && y < -0.5) continue

          const slopeApprox = groundTri.slope
          const land = legScapeCover(s, lateral)
          if (land && (land.lake || slopeApprox < 0.3)) continue
          const isHeadland = smp.fjordWeight > 0.25 && y < 4.5
          if (slopeApprox < 0.14 && !isHeadland && r4 > 0.36) continue

          const sc = slopeApprox > 0.36 ? 1.25 + r3 * 2.5 : 0.78 + r3 * 1.75
          const embedDepth = (0.58 + slopeApprox * 1.35) * sc
          const wx = smp.pos.x + smp.flatRight.x * lateral + originX
          const wz = smp.pos.z + smp.flatRight.z * lateral + originZ
          if (insideStationKitCity(s, smp.worldPos.x + smp.flatRight.x * lateral, smp.worldPos.z + smp.flatRight.z * lateral, this.unifiedSurface.getStopWorldPos())) continue
          const py = y - embedDepth
          quat.setFromAxisAngle(up, r2 * Math.PI * 2)
          scale.set(sc * (0.95 + r1 * 0.32), sc * (1.08 + r4 * 0.52), sc * (0.92 + r2 * 0.28))
          pos.set(0, 0, 0)
          mat.compose(pos, quat, scale)
          const me = mat.elements
          items.push({
            variant: i % 2 === 0 ? 0 : 1,
            wx,
            y: py,
            wz,
            basis9: [me[0], me[1], me[2], me[4], me[5], me[6], me[8], me[9], me[10]],
            radius: sc * 2.8 + 2.0
          })
        }
        this.cragChunkCache.set(key, items)
      })
    }

    // Near sculpted catenary portals within ±270 m (far low-poly mast queue & overhead wires live in lazy Trackside)
    const nearStartS = Math.floor((centerS - CATENARY_NEAR_BAND_M) / 60) * 60 + 15
    const nearEndS = centerS + CATENARY_NEAR_BAND_M
    for (let ms = nearStartS; ms <= nearEndS; ms += 30) {
      if (mastCount >= MAX_MASTS) break
      if (Math.abs(ms - centerS) > CATENARY_NEAR_BAND_M || (this.outsideBostonRail(ms) || (this.spline.portland && !this.spline.portland.overhead(ms))) || isTerminusReturnS(ms)) continue
      const smp = this.spline.sampleLocal(ms)
      if (smp.tunnelFactor > 0.25 || smp.stationFactor > 0.08 || underYardGantry(ms)) continue
      if (smp.viaductFactor > 0.35 && (smp.bridgeVariant === 'steel-truss' || smp.bridgeVariant === 'cable-stayed')) continue
      pos.set(smp.pos.x, smp.pos.y - 0.3, smp.pos.z)
      fwdFlat.set(smp.tangent.x, 0, smp.tangent.z).normalize()
      leftFlat.crossVectors(up, fwdFlat).normalize()
      basis.makeBasis(leftFlat, up, fwdFlat)
      const mastMat = basis.clone().setPosition(pos)
      this.mastMesh.setMatrixAt(mastCount++, mastMat)
      this.mastInstances.push({
        position: pos.clone().addScaledVector(smp.flatRight, DOUBLE_TRACK_CENTER_LAT_M),
        baseMatrix: mastMat,
        hidden: false
      })
    }

    this.mastMesh.count = mastCount
    this.mastMesh.visible = mastCount > 0
    if (mastCount > 0) this.mastMesh.instanceMatrix.needsUpdate = true

    this.fenceMesh.count = fenceCount
    this.fenceMesh.visible = fenceCount > 0
    if (fenceCount > 0) this.fenceMesh.instanceMatrix.needsUpdate = true

    this.tracksideRange = [minChunk * CHUNK_LENGTH_M, (maxChunk + 1) * CHUNK_LENGTH_M, centerS]
    this.trackside?.rebuild(this.tracksideRange[0], this.tracksideRange[1], this.tracksideCtx, centerS)

    this.cragsNeedRepack = true
    this.packVisibleCrags(camera)
  }

  private packVisibleCrags(camera?: THREE.Camera): void {
    this.cragsNeedRepack = false
    const useFrustum = Boolean(camera)
    if (camera) {
      camera.updateMatrixWorld()
      this.cragProjScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      this.cragFrustum.setFromProjectionMatrix(this.cragProjScreen)
      this.lastCragCamPos.copy(camera.position)
      camera.getWorldDirection(this.lastCragCamDir)
    }

    const originX = this.spline.originOffset.x + this.pooledPropsGroup.position.x
    const originZ = this.spline.originOffset.z + this.pooledPropsGroup.position.z
    const arrA = this.cragMeshA.instanceMatrix.array as Float32Array
    const arrB = this.cragMeshB.instanceMatrix.array as Float32Array
    let countA = 0
    let countB = 0

    for (const items of this.cragChunkCache.values()) {
      for (let i = 0; i < items.length; i++) {
        const it = items[i]
        const lx = it.wx - originX
        const lz = it.wz - originZ
        if (useFrustum) {
          this.cragSphere.center.set(lx + this.pooledPropsGroup.position.x, it.y + it.radius * 0.35, lz + this.pooledPropsGroup.position.z)
          this.cragSphere.radius = it.radius + 6.0
          if (!this.cragFrustum.intersectsSphere(this.cragSphere)) continue
        }
        const b = it.basis9
        if (it.variant === 0 && countA < MAX_CRAGS_PER_VARIANT) {
          const o = countA++ * 16
          arrA[o] = b[0]; arrA[o + 1] = b[1]; arrA[o + 2] = b[2]; arrA[o + 3] = 0
          arrA[o + 4] = b[3]; arrA[o + 5] = b[4]; arrA[o + 6] = b[5]; arrA[o + 7] = 0
          arrA[o + 8] = b[6]; arrA[o + 9] = b[7]; arrA[o + 10] = b[8]; arrA[o + 11] = 0
          arrA[o + 12] = lx; arrA[o + 13] = it.y; arrA[o + 14] = lz; arrA[o + 15] = 1
        } else if (it.variant === 1 && countB < MAX_CRAGS_PER_VARIANT) {
          const o = countB++ * 16
          arrB[o] = b[0]; arrB[o + 1] = b[1]; arrB[o + 2] = b[2]; arrB[o + 3] = 0
          arrB[o + 4] = b[3]; arrB[o + 5] = b[4]; arrB[o + 6] = b[5]; arrB[o + 7] = 0
          arrB[o + 8] = b[6]; arrB[o + 9] = b[7]; arrB[o + 10] = b[8]; arrB[o + 11] = 0
          arrB[o + 12] = lx; arrB[o + 13] = it.y; arrB[o + 14] = lz; arrB[o + 15] = 1
        }
      }
    }

    this.cragMeshA.count = countA
    this.cragMeshA.visible = countA > 0
    if (countA > 0) this.cragMeshA.instanceMatrix.needsUpdate = true

    this.cragMeshB.count = countB
    this.cragMeshB.visible = countB > 0
    if (countB > 0) this.cragMeshB.instanceMatrix.needsUpdate = true
  }

  private disposeChunkUniqueGeometry(group: THREE.Group): void {
    group.userData.skipPrecompile = true
    disposeChunkOwnedResources(group)
  }

  private buildChunk(chunkIndex: number): StreamedChunk {
    const sStart = chunkIndex * CHUNK_LENGTH_M
    const sEnd = sStart + CHUNK_LENGTH_M
    const group = new THREE.Group()
    group.name = `WorldChunk_${chunkIndex}`
    const crossings: AnimatedCrossing[] = []
    const beacons: AnimatedBeacon[] = []
    const shadowTargets: THREE.Mesh[] = []

    const longSteps = 20 // Smooth 3.0m longitudinal steps for curved viaducts, bridges & tunnels
    const samples: SplineSample[] = []
    for (let i = 0; i <= longSteps; i++) {
      const s = sStart + (i / longSteps) * CHUNK_LENGTH_M
      samples.push(this.spline.sampleLocal(s))
    }

    const midSample = samples[Math.floor(longSteps / 2)]

    // 1. Corridor terrain & ballast are globally pooled in `pooledPropsGroup` (2 draw calls total!)
    // 2. Trackbed bridges (Stone-Arch Viaduct, Steel Warren Truss Bridge, or Cable-Stayed Rail Bridge)
    const isBridge = midSample.viaductFactor > 0.35
    if (isBridge) {
      const bridge =
        midSample.bridgeVariant === 'cable-stayed'
          ? buildCableStayedBridge(samples, this.structureMats, this.assets)
          : midSample.bridgeVariant === 'box-girder'
            ? buildBoxGirderBridge(samples, (this.boxGirderMat ??= createBoxGirderMaterial()), DOUBLE_TRACK_CENTER_LAT_M)
            : midSample.bridgeVariant === 'steel-truss'
            ? buildSteelTrussBridge(samples, this.structureMats)
            : this.buildViaductAssembly(samples)
      group.add(bridge)
    }

    // 3. Sculpted Mountain Tunnels, Modern Pressurized Subsea Bored Tunnels & Alpine Snow-Sheds!
    const hasTunnel = samples.some((sp) => sp.tunnelFactor > 0.32)
    let hasSubseaTunnel = false
    let isTunnelPortalChunk = false
    if (hasTunnel && !this.spline.portland?.hall(midSample.s)) {
      const isSubseaTunnel = samples.some((sp) => sp.tunnelStyle === 'subsea')
      hasSubseaTunnel = isSubseaTunnel
      isTunnelPortalChunk = samples.some((sp) => sp.tunnelFactor < 0.45)
      group.add(
        isSubseaTunnel
          ? buildSubseaTunnelSegment(samples, this.structureMats)
          : buildMountainTunnelSegment(samples, this.structureMats, this.assets, this.spline.bostonDeparture || isCityCover(midSample.s), this.spline.bostonDeparture || !isCityCover(midSample.s) ? 0 : COVER_CEILING_M)
      )
    }
    const hasSnowShed = samples.some((sp) => sp.snowShedFactor > 0.35)
    if (hasSnowShed) {
      group.add(buildSnowShedSegment(samples, this.structureMats))
    }

    // 4 & 5. Twin steel rails, sleepers, catenary masts & contact wire are globally pooled in `pooledPropsGroup`!

    // 6. Sculpted Blender Animated Railway Level Crossing if this chunk contains one!
    const midLegLookup = getLegAtDistance(midSample.s)
    const crossingS = getSegmentLevelCrossingS(midLegLookup.segIndex)
    if (!this.spline.bostonDeparture && crossingS !== null && crossingS >= sStart && crossingS < sEnd) {
      const crSmp = this.spline.sampleLocal(crossingS)
      const built = buildLevelCrossing(crSmp, this.structureMats, this.assets)
      group.add(built.group)
      crossings.push(built.animated)
    }

    // 7. Station-Tier-Adaptive Distance-to-Station Settlement Progression
    //    - hub (Tier 3): dense urban core (0-1.5 km) -> mid-rise suburbs (1.5-4.5 km) -> countryside (> 4.5 km)
    //    - regional (Tier 2): Nordic/regional town (0-1.1 km) -> town edge (1.1-2.2 km) -> wilderness (> 2.2 km)
    //    - halt (Tier 1): sparse rustic cabins (0-0.6 km) -> open wilderness (> 0.6 km), ZERO city blocks!
    const settlement = sampleSettlementDensity(midSample.s)
    const localS = midLegLookup.localS
    const landW = sampleLandformWeights(midSample.s, -45)
    const settlementClusters: THREE.Group[] = []

    if (!this.spline.bostonDeparture && !isBridge && !hasTunnel && midSample.stationFactor < 0.25 && !insideStationKitCity(midSample.s, midSample.worldPos.x, midSample.worldPos.z, this.unifiedSurface.getStopWorldPos()) && !stationKitCorridorCover(midSample.worldPos.x, midSample.worldPos.z)) {
      const tier = settlement.stationTier
      if (settlement.zone === 'approach') {
        const cadence = tier === 'hub' ? 3 : tier === 'regional' ? 5 : 6
        if (Math.abs(chunkIndex) % cadence === 0) {
          const platSide = getStationPlatformSideAtS(midSample.s)
          const avoidWater = landW.coast > 0.32 || landW.riverForest > 0.32
          const primarySide = avoidWater ? 1 : chunkIndex % 2 === 0 ? -platSide : platSide
          const lateral = primarySide * (tier === 'hub' ? 34 : tier === 'regional' ? 30 : 28)
          const cluster = buildSettlementApproachCluster(
            settlement.scale,
            settlement.nearestStation.stationStyle,
            midSample,
            lateral,
            this.structureMats,
            this.assets,
            Math.abs(chunkIndex),
            tier
          )
          // For Tier 3 metropolitan hubs inside dense city core (< 1.2 km), frame BOTH sides with urban avenues!
          // Merge both clusters into one single settlement root so paired avenues cost zero extra draw calls!
          if (tier === 'hub' && !avoidWater && settlement.distanceToStationM < 1200 && Math.abs(chunkIndex) % 6 === 0) {
            const oppCluster = buildSettlementApproachCluster(
              settlement.scale,
              settlement.nearestStation.stationStyle,
              midSample,
              -primarySide * 38,
              this.structureMats,
              this.assets,
              Math.abs(chunkIndex) + 17,
              tier
            )
            const pairRoot = new THREE.Group()
            pairRoot.name = 'SettlementApproachPair'
            pairRoot.add(cluster, oppCluster)
            mergeStaticMeshesByMaterial(pairRoot)
            group.add(pairRoot)
            settlementClusters.push(pairRoot)
          } else {
            group.add(cluster)
            settlementClusters.push(cluster)
          }
        }
      } else if (settlement.zone === 'outskirts') {
        if (tier === 'hub' && Math.abs(chunkIndex) % 5 === 0) {
          const avoidWater = landW.coast > 0.32 || landW.riverForest > 0.32
          const subSide = avoidWater ? 1 : chunkIndex % 2 === 0 ? 1 : -1
          // Mid-rise suburban edge tapering from city blocks (1.5-2.6 km) to town homes (2.6-4.5 km)
          const subScale = settlement.distanceToStationM < 2600 ? 'city' : 'town'
          const subTier = settlement.distanceToStationM < 2600 ? 'regional' : 'regional'
          const cluster = buildSettlementApproachCluster(
            subScale,
            settlement.nearestStation.stationStyle,
            midSample,
            subSide * 36,
            this.structureMats,
            this.assets,
            Math.abs(chunkIndex),
            subTier
          )
          group.add(cluster)
          settlementClusters.push(cluster)
        } else if (tier === 'regional' && Math.abs(chunkIndex) % 8 === 0) {
          const fh = buildBiomeLandmark('farmhouse', midSample, 42, this.structureMats, this.assets)
          group.add(fh.group)
          settlementClusters.push(fh.group)
        }
        // Tier 1 halt outskirts stay strictly natural wilderness (0 urban blocks!)
      }
    }

    if (landW.coast > 0.28 && !legScapeCover(midSample.s, 60) && settlement.zone === 'wilderness' && !settlement.isWildernessCorridor) {
      const coastalPhase = localS % 6000
      if (coastalPhase >= 2400 && coastalPhase < 2460) {
        const lm = buildBiomeLandmark('lighthouse', midSample, 52, this.structureMats, this.assets)
        group.add(lm.group)
        if (lm.beacon) beacons.push(lm.beacon)
      }
      if (coastalPhase >= 4200 && coastalPhase < 4260) {
        const bh = buildBiomeLandmark('boathouse', midSample, -42, this.structureMats, this.assets)
        group.add(bh.group)
      }
    }

    // Collect shadow-casting structure meshes for dynamic < 240m distance culling
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.castShadow) {
        shadowTargets.push(obj)
      }
    })

    return {
      index: chunkIndex,
      sStart,
      sEnd,
      sMid: sStart + CHUNK_LENGTH_M * 0.5,
      midWorldPos: midSample.worldPos,
      group,
      shadowTargets,
      crossings,
      beacons,
      settlementClusters,
      hasSubseaTunnel,
      isTunnelPortalChunk
    }
  }

  private allocatePooledTerrainMesh(rows = POOLED_CORRIDOR_ROWS): THREE.Mesh {
    const cols = LATERAL_OFFSETS.length + 2
    const vertCount = rows * cols
    const positions = new Float32Array(vertCount * 3)
    const normals = new Float32Array(vertCount * 3)
    const uvs = new Float32Array(vertCount * 2)
    const biomeData = new Float32Array(vertCount * 4)
    const patchData = new Float32Array(vertCount * 4)
    const indices = new Uint16Array((rows - 1) * (cols - 1) * 6)
    let iPtr = 0
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const i0 = r * cols + c
        const i1 = i0 + 1
        const i2 = i0 + cols
        const i3 = i2 + 1
        indices[iPtr++] = i0
        indices[iPtr++] = i1
        indices[iPtr++] = i2
        indices[iPtr++] = i1
        indices[iPtr++] = i3
        indices[iPtr++] = i2
      }
    }
    const geom = new THREE.BufferGeometry()
    const posA = new THREE.BufferAttribute(positions, 3)
    const normA = new THREE.BufferAttribute(normals, 3)
    const uvA = new THREE.BufferAttribute(uvs, 2)
    const bioA = new THREE.BufferAttribute(biomeData, 4)
    const patA = new THREE.BufferAttribute(patchData, 4)
    geom.setAttribute('position', posA)
    geom.setAttribute('normal', normA)
    geom.setAttribute('uv', uvA)
    geom.setAttribute('aBiomeData', bioA)
    geom.setAttribute('aPatchData', patA)
    const indexAttr = new THREE.BufferAttribute(indices, 1)
    geom.setIndex(indexAttr)
    const mesh = new THREE.Mesh(geom, this.terrainMat)
    mesh.name = 'PooledCorridorTerrain'
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.castShadow = false
    return mesh
  }

  private updatePooledTerrainGeometry(samples: SplineSample[], slidePlusOne = false, mesh = this.pooledTerrainMesh): void {
    const geom = mesh.geometry
    const rows = samples.length
    const baseCols = LATERAL_OFFSETS.length
    const cols = baseCols + 2
    const posAttr = geom.getAttribute('position') as THREE.BufferAttribute
    const nAttr = geom.getAttribute('normal') as THREE.BufferAttribute
    const uvAttr = geom.getAttribute('uv') as THREE.BufferAttribute
    const bioAttr = geom.getAttribute('aBiomeData') as THREE.BufferAttribute
    const patAttr = geom.getAttribute('aPatchData') as THREE.BufferAttribute
    const positions = posAttr.array as Float32Array
    const normals = nAttr.array as Float32Array
    const uvs = uvAttr.array as Float32Array
    const biomeData = bioAttr.array as Float32Array
    const patchData = patAttr.array as Float32Array

    /** 1 where the land belongs to the other leg. */
    const foreign: Uint8Array = (mesh.userData.foreign ??= new Uint8Array(rows * cols))
    const leg = this.spline.portland?.leg
    let startRow = 0
    if (slidePlusOne) {
      foreign.copyWithin(0, STEPS_PER_CHUNK * cols)
      const keepRows = rows - STEPS_PER_CHUNK
      const srcRowOff = STEPS_PER_CHUNK * cols
      const endOff = rows * cols
      positions.copyWithin(0, srcRowOff * 3, endOff * 3)
      normals.copyWithin(0, srcRowOff * 3, endOff * 3)
      uvs.copyWithin(0, srcRowOff * 2, endOff * 2)
      biomeData.copyWithin(0, srcRowOff * 4, endOff * 4)
      patchData.copyWithin(0, srcRowOff * 4, endOff * 4)
      startRow = keepRows
    }

    let pIdx = startRow * cols * 3
    let uvIdx = startRow * cols * 2
    let bIdx = startRow * cols * 4
    let paIdx = startRow * cols * 4
    for (let r = startRow; r < rows; r++) {
      const smp = samples[r]
      const settleD = sampleSettlementDensity(smp.s).density
      for (let c = 0; c < cols; c++) {
        const isLeftSkirt = c === 0
        const isRightSkirt = c === cols - 1
        const lat = isLeftSkirt
          ? LATERAL_OFFSETS[0]
          : isRightSkirt
            ? LATERAL_OFFSETS[baseCols - 1]
            : LATERAL_OFFSETS[c - 1]
        const px = smp.pos.x + smp.flatRight.x * lat
        const pz = smp.pos.z + smp.flatRight.z * lat
        const surf = this.unifiedSurface.evaluateCorridorPoint(smp, lat)
        const py = isLeftSkirt || isRightSkirt ? surf.height - 4.0 : surf.height
        foreign[r * cols + c] = surf.leg && surf.leg !== leg && smp.s > this.spline.portland!.forkS ? 1 : 0

        positions[pIdx++] = px
        positions[pIdx++] = py
        positions[pIdx++] = pz

        uvs[uvIdx++] = lat * 0.24
        uvs[uvIdx++] = (smp.s - Math.floor(samples[0].s / 1000) * 1000) * 0.24

        biomeData[bIdx++] = surf.snowCover
        biomeData[bIdx++] = surf.coast
        biomeData[bIdx++] = surf.autumnWeight
        biomeData[bIdx++] = surf.marsh

        patchData[paIdx++] = surf.riverForest
        patchData[paIdx++] = surf.steppe
        patchData[paIdx++] = settleD
        patchData[paIdx++] = openFieldShare(smp.s, lat)
      }
    }

    // Punch crisp 3D double-track tunnel portal openings across columns `[-4.0..0, 0..+4.0, +4.0..+7.5]` (`c = 12, 13, 14`)
    // right where the mountain hood transitions from roadbed to overhead massif behind `tunnel-portal.glb`!
    const indexAttr = geom.getIndex()
    if (indexAttr) {
      const idxArr = indexAttr.array as Uint16Array
      const quadsPerRow = cols - 1
      const cCenterLeft = 12 // LATERAL_OFFSETS[11] = -4.0 -> LATERAL_OFFSETS[12] = 0
      const cCenterRight = 13 // LATERAL_OFFSETS[12] = 0 -> LATERAL_OFFSETS[13] = +4.0
      const cTrack2Right = 14 // LATERAL_OFFSETS[13] = +4.0 -> LATERAL_OFFSETS[14] = +7.5
      const cSubseaRight = 15 // LATERAL_OFFSETS[14] = +7.5 -> LATERAL_OFFSETS[15] = +11.5
      const shared = foreign.includes(1)
      if (shared || mesh.userData.shared) {
        for (let i0 = 0, iPtr = 0; i0 < (rows - 1) * cols; i0++) {
          if (i0 % cols === cols - 1) continue
          const i1 = i0 + 1, i2 = i0 + cols, i3 = i2 + 1, drop = foreign[i0] && foreign[i1] && foreign[i2] && foreign[i3]
          for (const v of drop ? [i0, i0, i0, i0, i0, i0] : [i0, i1, i2, i1, i3, i2]) idxArr[iPtr++] = v
        }
        mesh.userData.shared = shared
      }
      for (let r = 0; r < rows - 1; r++) {
        const tfA = samples[r].tunnelFactor
        const tfB = samples[r + 1].tunnelFactor
        const isSubseaRow = samples[r].tunnelStyle === 'subsea' || samples[r + 1].tunnelStyle === 'subsea'
        // Open strictly the portal transition row-pair framed by tunnel portal (zero sagging snow veil inside arch!)
        const city = (tfA > 0.3 || tfB > 0.3) && isCityCover(samples[r].s)
        const openPortal = city
          ? isSurveyedCover(samples[r].s) !== isSurveyedCover(samples[r + 1].s)
          : (tfA < 0.46 && tfB >= 0.36) || (tfA >= 0.36 && tfB < 0.46)
        const portalCols = isSubseaRow
          ? [cCenterLeft, cCenterRight, cTrack2Right, cSubseaRight]
          : [cCenterLeft, cCenterRight, cTrack2Right]
        for (const c of [cCenterLeft, cCenterRight, cTrack2Right, cSubseaRight]) {
          const iPtr = (r * quadsPerRow + c) * 6
          const i0 = r * cols + c
          if (shared && foreign[i0] && foreign[i0 + 1] && foreign[i0 + cols] && foreign[i0 + cols + 1]) continue
          if (openPortal && portalCols.includes(c)) {
            idxArr[iPtr] = i0
            idxArr[iPtr + 1] = i0
            idxArr[iPtr + 2] = i0
            idxArr[iPtr + 3] = i0
            idxArr[iPtr + 4] = i0
            idxArr[iPtr + 5] = i0
          } else {
            const i1 = i0 + 1
            const i2 = i0 + cols
            const i3 = i2 + 1
            idxArr[iPtr] = i0
            idxArr[iPtr + 1] = i1
            idxArr[iPtr + 2] = i2
            idxArr[iPtr + 3] = i1
            idxArr[iPtr + 4] = i3
            idxArr[iPtr + 5] = i2
          }
        }
      }
      indexAttr.needsUpdate = true
    }

    posAttr.needsUpdate = true
    uvAttr.needsUpdate = true
    bioAttr.needsUpdate = true
    patAttr.needsUpdate = true

    if (slidePlusOne && startRow > 1) {
      // Fast incremental tail-strip vertex normals: only recompute [startRow - 2 .. rows - 1] (30x faster than full mesh!)
      const normStartRow = Math.max(0, startRow - 2)
      const zeroFrom = normStartRow * cols * 3
      normals.fill(0, zeroFrom)

      const triStartRow = Math.max(0, normStartRow - 1)
      const accumulateTri = (a: number, b: number, c: number) => {
        const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2]
        const bx = positions[b * 3], by = positions[b * 3 + 1], bz = positions[b * 3 + 2]
        const cx = positions[c * 3], cy = positions[c * 3 + 1], cz = positions[c * 3 + 2]
        const e1x = bx - ax, e1y = by - ay, e1z = bz - az
        const e2x = cx - ax, e2y = cy - ay, e2z = cz - az
        const nx = e1y * e2z - e1z * e2y
        const ny = e1z * e2x - e1x * e2z
        const nz = e1x * e2y - e1y * e2x
        if (a * 3 >= zeroFrom) {
          normals[a * 3] += nx; normals[a * 3 + 1] += ny; normals[a * 3 + 2] += nz
        }
        if (b * 3 >= zeroFrom) {
          normals[b * 3] += nx; normals[b * 3 + 1] += ny; normals[b * 3 + 2] += nz
        }
        if (c * 3 >= zeroFrom) {
          normals[c * 3] += nx; normals[c * 3 + 1] += ny; normals[c * 3 + 2] += nz
        }
      }

      for (let r = triStartRow; r < rows - 1; r++) {
        const row0 = r * cols
        const row1 = row0 + cols
        for (let c = 0; c < cols - 1; c++) {
          const i0 = row0 + c
          const i1 = i0 + 1
          const i2 = row1 + c
          const i3 = i2 + 1
          accumulateTri(i0, i1, i2)
          accumulateTri(i1, i3, i2)
        }
      }
      for (let v = normStartRow * cols; v < rows * cols; v++) {
        const o = v * 3
        const nx = normals[o], ny = normals[o + 1], nz = normals[o + 2]
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz)
        if (len > 1e-6) {
          const inv = 1.0 / len
          normals[o] = nx * inv
          normals[o + 1] = ny * inv
          normals[o + 2] = nz * inv
        } else {
          normals[o] = 0; normals[o + 1] = 1; normals[o + 2] = 0
        }
      }
      for (let r = normStartRow; r < rows; r++) {
        const base = r * cols
        const lx = nAttr.getX(base + 2), ly = nAttr.getY(base + 2), lz = nAttr.getZ(base + 2)
        nAttr.setXYZ(base + 1, lx, ly, lz)
        nAttr.setXYZ(base, lx, ly, lz)
        const rx = nAttr.getX(base + cols - 3), ry = nAttr.getY(base + cols - 3), rz = nAttr.getZ(base + cols - 3)
        nAttr.setXYZ(base + cols - 2, rx, ry, rz)
        nAttr.setXYZ(base + cols - 1, rx, ry, rz)
      }
      nAttr.needsUpdate = true
    } else {
      geom.computeVertexNormals()
      // Preserve clean terrain-surface normals on Ring 0's outer top edge (prevent vertical skirt from tilting normals)
      for (let r = 0; r < rows; r++) {
        const base = r * cols
        const lx = nAttr.getX(base + 2)
        const ly = nAttr.getY(base + 2)
        const lz = nAttr.getZ(base + 2)
        nAttr.setXYZ(base + 1, lx, ly, lz)
        nAttr.setXYZ(base, lx, ly, lz)

        const rx = nAttr.getX(base + cols - 3)
        const ry = nAttr.getY(base + cols - 3)
        const rz = nAttr.getZ(base + cols - 3)
        nAttr.setXYZ(base + cols - 2, rx, ry, rz)
        nAttr.setXYZ(base + cols - 1, rx, ry, rz)
      }
      nAttr.needsUpdate = true
    }
  }

  private allocatePooledBallastMesh(): THREE.Mesh {
    const rows = ADAPTIVE_RAIL_ROWS
    const cols = BALLAST_PROFILE_LAT.length
    const vertCount = rows * cols
    const positions = new Float32Array(vertCount * 3)
    const normals = new Float32Array(vertCount * 3)
    const uvs = new Float32Array(vertCount * 2)
    const indices = new Uint16Array((rows - 1) * (cols - 1) * 6)
    const geom = new THREE.BufferGeometry()
    const posA = new THREE.BufferAttribute(positions, 3)
    const normA = new THREE.BufferAttribute(normals, 3)
    const uvA = new THREE.BufferAttribute(uvs, 2)
    const idxA = new THREE.BufferAttribute(indices, 1)
    geom.setAttribute('position', posA)
    geom.setAttribute('normal', normA)
    geom.setAttribute('uv', uvA)
    const cessA = new THREE.BufferAttribute(new Float32Array(vertCount), 1)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) cessA.array[r * cols + c] = BALLAST_PROFILE_CESS[c]
    }
    geom.setAttribute('aCess', cessA)
    const t2A = new THREE.BufferAttribute(new Float32Array(vertCount), 1)
    geom.setAttribute('aTrack2Lat', t2A)
    geom.setAttribute('aConcrete', new THREE.BufferAttribute(new Float32Array(vertCount), 1))
    geom.setIndex(idxA)
    geom.setDrawRange(0, 0)
    const mesh = new THREE.Mesh(geom, this.ballastMat)
    mesh.name = 'PooledBallast'
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.castShadow = false
    return mesh
  }

  private updatePooledBallastGeometry(samples: SplineSample[], split: number, mesh = this.pooledBallastMesh): void {
    // Widened double-track crushed-granite ballast bed dynamically hugging Track 1 (0) & Track 2 (+track2Lat)
    const geom = mesh.geometry
    const rows = samples.length
    const cols = BALLAST_PROFILE_LAT.length
    const posAttr = geom.getAttribute('position') as THREE.BufferAttribute
    const normAttr = geom.getAttribute('normal') as THREE.BufferAttribute
    const uvAttr = geom.getAttribute('uv') as THREE.BufferAttribute
    const idxAttr = geom.getIndex() as THREE.BufferAttribute
    const positions = posAttr.array as Float32Array
    const normals = normAttr.array as Float32Array
    const uvs = uvAttr.array as Float32Array
    const indices = idxAttr.array as Uint16Array
    const sOriginUv = Math.floor(samples[0].s / BALLAST_UV_ORIGIN_STEP_M) * BALLAST_UV_ORIGIN_STEP_M
    const t2Attr = geom.getAttribute('aTrack2Lat') as THREE.BufferAttribute
    const t2Arr = t2Attr.array as Float32Array
    const concreteAttr = geom.getAttribute('aConcrete') as THREE.BufferAttribute
    const concreteArr = concreteAttr.array as Float32Array

    let pIdx = 0
    let nIdx = 0
    let uvIdx = 0
    for (let r = 0; r < rows; r++) {
      const smp = samples[r]
      const relS = smp.s - sOriginUv
      const px = smp.pos.x, py = smp.pos.y, pz = smp.pos.z
      const rx = smp.right.x, ry = smp.right.y, rz = smp.right.z
      const ux = smp.up.x, uy = smp.up.y, uz = smp.up.z
      const t2Lat = evaluateTrack2LateralOffset(smp.s)
      const t2Drop = surveyedSecondTrackDrop(smp.s)
      const concreteW = concreteSleeperWeightAtS(smp.s)

      for (let c = 0; c < cols; c++) {
        concreteArr[r * cols + c] = concreteW
        const center = c >= cols / 2 ? t2Lat : 0
        const lat = BALLAST_PROFILE_LAT[c]
        const ridge = BALLAST_PROFILE_H[c] === BALLAST_SHOULDER_Y && lineJoined(smp.s, c >= cols / 2, lat < 0), h = ridge ? BALLAST_TROUGH_Y : BALLAST_PROFILE_H[c]
        const nr = BALLAST_PROFILE_NR[c]
        const nu = Math.sqrt(1 - nr * nr)
        positions[pIdx++] = px + smp.flatRight.x * center + rx * lat + ux * h
        positions[pIdx++] = py + ry * lat + uy * h - (c >= cols / 2 ? t2Drop : 0)
        positions[pIdx++] = pz + smp.flatRight.z * center + rz * lat + uz * h
        normals[nIdx++] = rx * nr + ux * nu
        normals[nIdx++] = ry * nr + uy * nu
        normals[nIdx++] = rz * nr + uz * nu
        t2Arr[r * cols + c] = t2Lat
        uvs[uvIdx++] = (center + lat) * BALLAST_UV_SCALE
        uvs[uvIdx++] = relS * BALLAST_UV_SCALE
      }
    }

    // Bridges still need both patterned crowns when the close 3D sleepers fade. Omit only the outer cess.
    let iPtr = 0
    for (let r = 0; r < rows - 1; r++) {
      if (r === split) continue
      const inset = samples[r].viaductFactor > 0.42 && samples[r + 1].viaductFactor > 0.42 ? 2 : 0
      const end = surveyedSecondTrackDrop(samples[r].s) > 0 || surveyedSecondTrackDrop(samples[r + 1].s) > 0 ? cols / 2 : cols
      for (let c = inset; c < end - 1 - inset; c++) {
        const i0 = r * cols + c
        const i1 = i0 + 1
        const i2 = i0 + cols
        const i3 = i2 + 1
        indices[iPtr++] = i0
        indices[iPtr++] = i1
        indices[iPtr++] = i2
        indices[iPtr++] = i1
        indices[iPtr++] = i3
        indices[iPtr++] = i2
      }
    }

    posAttr.needsUpdate = true
    normAttr.needsUpdate = true
    uvAttr.needsUpdate = true
    t2Attr.needsUpdate = true
    concreteAttr.needsUpdate = true
    idxAttr.needsUpdate = true
    geom.setDrawRange(0, iPtr)
    mesh.visible = iPtr > 0
  }

  private allocatePooledRailsMesh(): THREE.Mesh {
    // 4 continuous steel rails (Track 1 + parallel Track 2) packed into ONE single draw call!
    const railCount = 4
    const rows = ADAPTIVE_RAIL_ROWS
    const cols = 4
    const vertCount = railCount * rows * cols
    const positions = new Float32Array(vertCount * 3)
    const normals = new Float32Array(vertCount * 3)
    const uvs = new Float32Array(vertCount * 2)
    const indices = new Uint16Array(railCount * (rows - 1) * (cols - 1) * 6)
    const geom = new THREE.BufferGeometry()
    const posA = new THREE.BufferAttribute(positions, 3)
    const normA = new THREE.BufferAttribute(normals, 3)
    const uvA = new THREE.BufferAttribute(uvs, 2)
    geom.setAttribute('position', posA)
    geom.setAttribute('normal', normA)
    geom.setAttribute('uv', uvA)
    const indexAttr = new THREE.BufferAttribute(indices, 1)
    geom.setIndex(indexAttr)
    const mesh = new THREE.Mesh(geom, this.railMat)
    mesh.name = 'PooledDoubleTrackRails'
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.castShadow = false
    return mesh
  }

  private updatePooledRailsGeometry(samples: SplineSample[], split: number, mesh = this.pooledRailsMesh): void {
    const hw = 0.045
    const railProfile: [number, number, number, number][] = [
      [-hw, -0.16, -1.0, 0.0],
      [-hw, 0.0, -0.55, 0.835],
      [hw, 0.0, 0.55, 0.835],
      [hw, -0.16, 1.0, 0.0]
    ]
    const geom = mesh.geometry
    const rows = samples.length
    const cols = railProfile.length
    // The index layout is static except while passing a reversal.
    const single = this.spline.bostonDeparture && !this.spline.portland, layoutKey = single ? -2 : split
    if (mesh.userData.railLayout !== layoutKey) {
      const index = geom.getIndex()!
      const indices = index.array
      let iPtr = 0
      for (let railIdx = 0; railIdx < (single ? 2 : 4); railIdx++) {
        const baseVert = railIdx * rows * cols
        for (let r = 0; r < rows - 1; r++) {
          if (r === split) continue
          for (let c = 0; c < cols - 1; c++) {
            const i0 = baseVert + r * cols + c
            const i1 = i0 + 1
            const i2 = i0 + cols
            const i3 = i2 + 1
            indices[iPtr++] = i0
            indices[iPtr++] = i1
            indices[iPtr++] = i2
            indices[iPtr++] = i1
            indices[iPtr++] = i3
            indices[iPtr++] = i2
          }
        }
      }
      geom.setDrawRange(0, iPtr)
      index.needsUpdate = true
      mesh.userData.railLayout = layoutKey
    }
    const posAttr = geom.getAttribute('position') as THREE.BufferAttribute
    const normAttr = geom.getAttribute('normal') as THREE.BufferAttribute
    const uvAttr = geom.getAttribute('uv') as THREE.BufferAttribute
    const positions = posAttr.array as Float32Array
    const normals = normAttr.array as Float32Array
    const uvs = uvAttr.array as Float32Array
    const sOriginUv = Math.floor(samples[0].s / 1000) * 1000

    let pIdx = 0
    let nIdx = 0
    let uvIdx = 0
    for (let railIdx = 0; railIdx < 4; railIdx++) {
      const isTrack2 = railIdx >= 2
      const gaugeOff = railIdx % 2 === 0 ? -HALF_GAUGE_M : HALF_GAUGE_M
      for (let r = 0; r < rows; r++) {
        const smp = samples[r]
        const relS = smp.s - sOriginUv
        const rx = smp.right.x, ry = smp.right.y, rz = smp.right.z
        const ux = smp.up.x, uy = smp.up.y, uz = smp.up.z
        const center = isTrack2 ? evaluateTrack2LateralOffset(smp.s) : 0
        const drop = isTrack2 ? (this.secondTrackInModel(smp.s) ? HIDDEN_RAIL_M : surveyedSecondTrackDrop(smp.s)) : 0
        for (let c = 0; c < cols; c++) {
          const [dx, dy, nr, nu] = railProfile[c]
          const lat = gaugeOff + dx
          positions[pIdx++] = smp.pos.x + smp.flatRight.x * center + rx * lat + ux * dy
          positions[pIdx++] = smp.pos.y + ry * lat + uy * dy - drop
          positions[pIdx++] = smp.pos.z + smp.flatRight.z * center + rz * lat + uz * dy
          normals[nIdx++] = rx * nr + ux * nu
          normals[nIdx++] = ry * nr + uy * nu
          normals[nIdx++] = rz * nr + uz * nu
          uvs[uvIdx++] = c * 0.25
          uvs[uvIdx++] = relS * 0.6
        }
      }
    }
    posAttr.needsUpdate = true
    normAttr.needsUpdate = true
    uvAttr.needsUpdate = true
  }

  private buildViaductAssembly(samples: SplineSample[]): THREE.Group {
    const g = new THREE.Group()
    g.name = 'StoneArchViaduct'

    // Symmetric double-track stone-arch viaduct deck centered on DOUBLE_TRACK_CENTER_LAT_M (+2.10 m, width 10.5 m)
    const cLat = DOUBLE_TRACK_CENTER_LAT_M
    const deckProfile: [number, number][] = [
      [cLat - 5.25, -1.65],
      [cLat - 5.25, 0.68],
      [cLat - 5.38, 0.78],
      [cLat - 4.72, 0.78],
      [cLat - 4.80, 0.68],
      [cLat - 4.80, BRIDGE_BED_Y],
      [cLat + 4.80, BRIDGE_BED_Y],
      [cLat + 4.80, 0.68],
      [cLat + 4.72, 0.78],
      [cLat + 5.38, 0.78],
      [cLat + 5.25, 0.68],
      [cLat + 5.25, -1.65]
    ]
    const rows = samples.length
    const cols = deckProfile.length
    const positions = new Float32Array(rows * cols * 3)
    const uvs = new Float32Array(rows * cols * 2)
    const indices: number[] = []
    let pIdx = 0
    let uvIdx = 0
    const sOriginUv = Math.floor((samples[0]?.s ?? 0) / 1000) * 1000
    for (let r = 0; r < rows; r++) {
      const smp = samples[r]
      for (let c = 0; c < cols; c++) {
        const [lat, dy] = deckProfile[c]
        positions[pIdx++] = smp.pos.x + smp.flatRight.x * lat
        positions[pIdx++] = smp.pos.y + dy
        positions[pIdx++] = smp.pos.z + smp.flatRight.z * lat
        uvs[uvIdx++] = (smp.s - sOriginUv) * 0.16
        uvs[uvIdx++] = (lat + dy) * 0.18
      }
    }
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const i0 = r * cols + c
        const i1 = i0 + 1
        const i2 = i0 + cols
        const i3 = i2 + 1
        indices.push(i0, i1, i2, i1, i3, i2)
      }
    }
    const deckGeom = new THREE.BufferGeometry()
    deckGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    deckGeom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    deckGeom.setIndex(indices)
    deckGeom.computeVertexNormals()
    const deckMesh = new THREE.Mesh(deckGeom, this.viaductStoneMat)
    deckMesh.castShadow = true
    deckMesh.receiveShadow = true
    g.add(deckMesh)

    const spanCount = 4
    const stepIdx = Math.floor((rows - 1) / spanCount)
    const pierGeom = new THREE.BoxGeometry(10.2, 28, 2.8)
    const pierCapGeom = new THREE.BoxGeometry(10.8, 0.72, 3.3)
    const pierCollarGeom = new THREE.BoxGeometry(11.2, 2.6, 3.6)
    const pierFoamGeom = new THREE.PlaneGeometry(13.6, 6.2)
    pierFoamGeom.rotateX(-Math.PI * 0.5)

    const archSpanHalf = 6.4
    const archWallH = 7.2
    const archRadius = 5.4
    const spandrelShape = new THREE.Shape()
    spandrelShape.moveTo(-archSpanHalf, 0)
    spandrelShape.lineTo(archSpanHalf, 0)
    spandrelShape.lineTo(archSpanHalf, -archWallH)
    spandrelShape.lineTo(archRadius, -archWallH)
    spandrelShape.absarc(0, -archWallH, archRadius, 0, Math.PI, false)
    spandrelShape.lineTo(-archSpanHalf, -archWallH)
    spandrelShape.closePath()
    const archWallGeom = new THREE.ExtrudeGeometry(spandrelShape, {
      depth: 9.8,
      bevelEnabled: false,
      curveSegments: 16
    })
    archWallGeom.translate(0, 0, -4.9)
    archWallGeom.rotateY(Math.PI / 2)

    const mat4 = new THREE.Matrix4()
    const up = new THREE.Vector3(0, 1, 0)
    const tmpFwd = new THREE.Vector3()
    const tmpLeft = new THREE.Vector3()

    for (let i = 0; i < spanCount; i++) {
      const smp = samples[i * stepIdx]
      const smpMid = samples[Math.min(rows - 1, i * stepIdx + Math.floor(stepIdx / 2))]
      const cx = smp.pos.x + smp.flatRight.x * cLat
      const cz = smp.pos.z + smp.flatRight.z * cLat
      const cmx = smpMid.pos.x + smpMid.flatRight.x * cLat
      const cmz = smpMid.pos.z + smpMid.flatRight.z * cLat

      const pier = new THREE.Mesh(pierGeom, this.viaductStoneMat)
      tmpFwd.set(smp.tangent.x, 0, smp.tangent.z).normalize()
      tmpLeft.crossVectors(up, tmpFwd).normalize()
      mat4.makeBasis(tmpLeft, up, tmpFwd)
      pier.quaternion.setFromRotationMatrix(mat4)
      pier.position.set(cx, smp.pos.y - 15.2, cz)
      pier.castShadow = true
      pier.receiveShadow = true
      g.add(pier)

      const pierCap = new THREE.Mesh(pierCapGeom, this.viaductStoneMat)
      pierCap.quaternion.copy(pier.quaternion)
      pierCap.position.set(cx, smp.pos.y - 8.4, cz)
      g.add(pierCap)

      // Cutwater masonry plinth & subtle foam collar right at waterline (y = 0) when bridging river/fjord water!
      if (smp.pos.y > 1.5 && (smp.fjordWeight > 0.1 || smp.landformWeights.coast + smp.landformWeights.riverForest + smp.landformWeights.marsh > 0.12)) {
        const collar = new THREE.Mesh(pierCollarGeom, this.viaductStoneMat)
        collar.quaternion.copy(pier.quaternion)
        collar.position.set(cx, 0.18, cz)
        collar.receiveShadow = true
        g.add(collar)

        if (smp.frozenLake < 0.5) {
          const foam = new THREE.Mesh(pierFoamGeom, this.structureMats.pierFoamMat)
          foam.quaternion.copy(pier.quaternion)
          foam.position.set(cx, 0.08, cz)
          g.add(foam)
        }
      }

      const spandrel = new THREE.Mesh(archWallGeom, this.viaductStoneMat)
      tmpFwd.set(smpMid.tangent.x, 0, smpMid.tangent.z).normalize()
      tmpLeft.crossVectors(up, tmpFwd).normalize()
      mat4.makeBasis(tmpLeft, up, tmpFwd)
      spandrel.quaternion.setFromRotationMatrix(mat4)
      spandrel.position.set(cmx, smpMid.pos.y - 1.4, cmz)
      spandrel.castShadow = true
      spandrel.receiveShadow = true
      g.add(spandrel)
    }

    // Merge viaduct pieces by material (1 stone draw call + optional 1 waterline foam draw call!)
    mergeStaticMeshesByMaterial(g)
    deckGeom.dispose()
    pierGeom.dispose()
    pierCapGeom.dispose()
    pierCollarGeom.dispose()
    pierFoamGeom.dispose()
    archWallGeom.dispose()
    return g
  }

  public dispose(): void {
    for (const chunk of this.chunks.values()) {
      this.disposeChunkUniqueGeometry(chunk.group)
    }
    this.chunks.clear()
    this.cragChunkCache.clear()
    this.sleeperChunkCache.clear()
    this.pooledRailsMesh.geometry.dispose()
    this.pooledTerrainMesh.geometry.dispose()
    this.pooledBallastMesh.geometry.dispose()
    this.dropArms()
    this.concentricTerrain.dispose()
    this.forestLod.dispose()
    this.groundCover.dispose()
    this.horizonBands?.dispose()
    this.horizonBands = null
    this.regionAssets?.dispose()
    this.disposed = true
    this.waterTowns?.dispose()
    this.waterTowns = null
    this.hubSkyline?.dispose()
    this.hubSkyline = null
    this.releaseTerrainRoadSplat()
    this.portlandStations.dispose()
    this.stationSurroundings?.dispose()
    this.stationSurroundings = null
    this.roadSplatPlaceholder.dispose()
    this.terrainPbrArrays?.dispose()
    this.terrainPbrArrays = null
    this.boxGirderMat?.dispose()
    this.sleeperGeom.dispose()
    this.mastGeom.dispose()
    this.tracksideDisposed = true
    this.trackside?.dispose()
    this.fenceGeom.dispose()
    this.cragGeomA.dispose()
    this.cragGeomB.dispose()
    disposeObject3D(this.group)
  }
}
