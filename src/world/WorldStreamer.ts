import { DavisCrossing } from './polar/DavisCrossing'
import type { NorthAtlanticStationStreamer } from './northAtlantic/NorthAtlanticStationStreamer'
import { UkFirstLandingStreamer } from './uk/UkFirstLandingStreamer'
import type { ExternalHeroPoolRegistration } from '../stations/StationBuilder'
import { borderM, davisMetres, davisTundra, lengthM as davisLength } from './polar/davisRoute'
import { buildBaffinTerrainColor, buildBaffinTerrainRoughness, canadianArcticWeight } from './polar/baffinTerrainShading'
import { VAULT, davisHalfBore } from './polar/davisDesign'
import { belowLangstrasse } from './stations/langstrasse'
import * as THREE from 'three/webgpu'
import { highView } from '../atmosphere/castFromAbove'
import { InstanceStage } from '../core/instanceStage'
import { breathe, finishSteps, liveMs, LOADING_SLICE_MS, runSteps, spareMs, type Steps } from '../core/slicedWork'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  Fn,
  If,
  abs,
  attribute,
  cameraPosition,
  cameraViewMatrix,
  color,
  dFdx,
  dFdy,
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
import { tslFbm3, tslFbm3Grad, tslFbm3Pair, tslRidgedFbm2, tslTriplanarFbm } from '../core/tslNoise'
import { ShoreDressing } from './water/ShoreDressing'
import { ShoreMap, landMask } from './water/ShoreMap'
import { shoreGround, uShoreSand } from './water/shoreGround'
import { WATER_ENV, WATER_LOOKS, measuredLineWaterKind, openWaterGeometry, setWaterWeather, waterMesh, type WaterKind } from './water/waterMaterial'
import { getProceduralTextureLibrary } from '../core/proceduralPbr'
import { clonePbrSetWithRepeat, getLoadedPbrLibrary, type PbrMaterialLibrary } from '../core/pbrLibrary'
import { GROUND_PBR_SPECS, getLoadedGroundPbr, planarXzNormalWorld } from '../core/groundPbr'
import {
  TERRAIN_LAYER_GRANITE,
  TERRAIN_LAYER_GRASS,
  TERRAIN_LAYER_GROUND,
  TERRAIN_LAYER_SNOW,
  buildHeightBlendMask,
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
import { type AssetRegistry, type ModelKey, regionModelKeys } from '../core/Assets'
import { mergeStaticMeshesByMaterial } from '../core/staticMerge'
import {
  TERRAIN_LATERAL_OFFSETS,
  isCityCover,
  onChicagoSouthApproach,
  onPennEastApproach,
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
import {
  GLOBAL_LOOP_LENGTH_M,
  GLOBAL_STATIONS,
  DOUBLE_TRACK_CENTER_LAT_M,
  getLegAtDistance,
  getStationIndexById,
  getStationPlatformSideAtS,
  getStationStopS,
  sceneryFloor,
  sceneryIndex
} from './GlobalRailNetwork'
import { CACHE_HALF_SPAN_S, RING2_HALF_EXTENT_M, UnifiedWorldSurface } from './UnifiedWorldSurface'
import { COVER_CEILING_M } from './stations/trackside'
import { ConcentricTerrainSystem, type ConcentricTerrainStats } from './ConcentricTerrainSystem'
import { sampleBiomeAt } from './BiomeRegistry'
import { SEASON_UNIFORMS } from './SeasonUniforms'
import { roadClearanceVersion } from './roadClearance'
import { trackClearanceVersion } from './trackClearance'
import { FENCE_MIN_BUILT, isEarthCover, isFreeCover, legLakeOverStop, legLineAt, legScapeCover, legScapePast, legScapeStopS, legWaterY } from './legScape'
import { crossingBreaksFence, portlandCrossingsVersion } from './crossings'
import { hasOverheadLine } from './electrification'
import { MAST_LAT_M, buildCatenaryMastGeometry, catenarySiteSteps } from './trackside/catenaryMast'
import { sampleLandformWeights, sampleSettlementDensity } from './TerrainPatchField'
import { ForestLodSystem, type ForestLodStats, type GroundContactAudit } from './ForestLodSystem'
import { GroundCoverRing } from './GroundCoverRing'
import { BRIDGE_BED_Y, uTrackWet } from './trackBedPattern'
import { LineTracks } from './lineTracks'
import { lineMaterials } from './trackGeometry'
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
  stationKitInActiveRange,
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
  stationKitOverpassesVersion,
  yardGantriesVersion
} from './stations/stationKits'
import type { HorizonBandAtmosphereNodes, HorizonBandStat, HorizonBandSystem } from './regions/horizons/HorizonBandSystem'
import { REGION_REGISTRY } from './regions/RegionRegistry'
import { SNOW_BAND_ABOVE_M, SNOW_BAND_BELOW_M } from '../atmosphere/seasonalSnow'
import { batchBostonCovers } from './boston/BostonCoverBatches'
import { THROAT_S, SOUTH_S } from './boston/BostonDeparture'
import { HouseFootprints, legHousesNear, setLegHouses } from './stations/houseFootprints'
import type { PortlandRoute } from './boston/portland/route'
import type { Leg } from './boston/portland/track'
import { LegDownload } from './legDownload'
import { PortlandStationScenes } from './boston/portland/StationScenes'
import { TERMINUS_CAR_COUNT, TERMINUS_CAR_PITCH_M as CARRIAGE_PITCH_M, isConsistReversedAtS, isTerminusReturnS, terminusFoldNear } from './terminus'
import { isStationOpen } from './openStations'
import type { Trackside } from './trackside'
import { trainWindowSpillNode, uTrainCenter, uTrainForward, uTrainSpill, uTrainSpillShiftM } from './trainWindowSpill'
import { buildBoxGirderBridge, createBoxGirderMaterial } from './regions/BoxGirderBridge'
import {
  buildMicroDetailPerturb,
  buildTriplanarNormalDelta,
  buildWallGroundAndEaveAo,
  buildWeatherWetnessAlbedo,
  buildWeatherWetnessRoughness
} from './surfaceShading'
import {
  buildArcticNormalDelta,
  buildArcticTerrainColor,
  buildArcticTerrainRoughness,
  createArcticSharedCache
} from './arcticTerrainShading'
import {
  buildNorthAtlanticTerrainColor,
  buildNorthAtlanticTerrainRoughness,
  northAtlanticBiomeWeights
} from './northAtlanticTerrainShading'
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
const HILL_SCAN_SCALE = 0.42
const WIDE_HILL_SCAN_SCALE = 0.10
const SOIL_SCAN_TILE_M = 2.4
const MACRO_RELIEF_STEP_M = 6
const MACRO_RELIEF_GAIN = 9.0
export const CHUNK_BACK_COUNT = 16 // -960m behind train (structures/viaducts/tunnels/bridges)
export const CHUNK_AHEAD_COUNT = 32 // +1,980m ahead of train
export const RING0_BACK_CHUNKS = 12 // -720m Ring 0 high-detail corridor terrain
export const RING0_AHEAD_CHUNKS = 23 // +1,440m Ring 0 high-detail corridor terrain
const STRUCTURE_SHADOW_DIST_M = 150
/** From the first coach back past the end of the train, also after a terminus reversal. */
const CONSIST_CLEAR_M = TERMINUS_CAR_COUNT * CARRIAGE_PITCH_M + 10

/**
 * Level-crossing check for the whole train: `trainS` is the first coach behind the lead power car.
 * The gates lower 180 m before that coach (the same distance before the last car on the way back) and stay down until
 * the train has cleared the crossing.
 */
export function isLevelCrossingActiveForConsist(trainS: number, crossingS: number, heading: 1 | -1 = 1): boolean {
  const [before, after] = heading > 0 ? [180, CONSIST_CLEAR_M] : [45, CONSIST_CLEAR_M + 135]
  return trainS + before >= crossingS && trainS - after <= crossingS
}

const TERMINAL_MARGIN_M = 60
/** Width of the path beside the running lines, from the centre of the track. */
const LINE_CESS_M = 3.6
/** Time per frame for the tracks that come into range. */
const LINE_TRACK_MS = 1
const MAX_MASTS = 240
const CATENARY_BACK_M = 960
const CATENARY_AHEAD_M = 2_400
/** The track and the land that each leg of the Portland route has past the switch at Allston. */
const ARM_BUILD_M = 6_000
const ARM_SHOW_M = 3_500
/** Drawn inside the middle ring of land. */
const ARM_LAND_REACH_M = 1_440
const ARM_BED_HALF_M = 4.6
/** Added to the number of a chunk on the north leg past the switch. */
const NORTH_CHUNK = 1e8
/** No fence stands this far past the switch. */
const FORK_FENCE_GAP_M = 130
const MAX_SNOW_FENCES = 260
/** Past this share of the chunk a moving train keeps the work on hand. Roads and tracks that arrive then get their own build after the edge. */
const PROPS_EDGE_NEAR = 0.6
const PROPS_MOVING_MS = 3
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

// Reuse the filtered triplanar grain and warped fractures. Driving either pigment or
// normal tilt with a wave in world Y draws the same contour across unrelated faces.
export function cliffStrata(grain: THREE.Node<'float'>, fractures: THREE.Node<'float'>) {
  return {
    band: grain.mul(0.72).add(fractures.mul(0.28)),
    tilt: grain.sub(0.5).mul(0.48)
  }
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

/** Column and cantilever of `buildCatenaryMastGeometry`, for the camera boom. */
const MAST_COLLISION_BOXES: readonly (readonly [number, number, number, number, number, number])[] = [
  [MAST_LAT_M - 0.2, -0.5, -0.2, MAST_LAT_M + 0.2, 7.8, 0.2],
  [-0.6, 5.6, -0.1, MAST_LAT_M, 7.15, 0.1]
]
const MAST_COLLISION_REACH_M = Math.hypot(MAST_LAT_M, 7.8)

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
const SHORE_STEP_S = 1 / 45
/** What trees and houses on a bank look like in the water. */
const BANK_GREEN = new THREE.Color('#2b3a22'), BANK_BARE = new THREE.Color('#4a4032'), BANK_SNOW = new THREE.Color('#8d99a4'), BANK_ARCTIC_SLATE = new THREE.Color('#485563')

/** One leg of the Portland route just past the switch at Allston. */
interface PropsJob {
  centerChunk: number
  minChunk: number
  frame: string
  scene: string
  origin: THREE.Vector3
  steps: Steps<() => void>
  show: (() => void) | null
}

interface ForkArm {
  leg: Leg
  origin: THREE.Vector3
  land: THREE.Mesh
  /** World position of the track at each row of the land. */
  rows: { s: number; x: number; z: number }[]
}

function townShare(towns: readonly { tilesDone(): [number, number] }[]): number {
  let done = 0, all = 0
  for (const t of towns) { const [d, n] = t.tilesDone(); done += d; all += n }
  return all ? done / all : 0
}

export class WorldStreamer {
  public readonly group = new THREE.Group()
  private readonly chunksGroup = new THREE.Group()
  private readonly pooledPropsGroup = new THREE.Group()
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
  private readonly viaductStoneMat: THREE.MeshStandardNodeMaterial
  private readonly catenarySteelMat: THREE.MeshStandardNodeMaterial
  private readonly boulderMat: THREE.MeshStandardNodeMaterial
  private readonly fenceWoodMat: THREE.MeshStandardNodeMaterial
  private readonly warmLampMat: THREE.MeshStandardNodeMaterial
  private readonly structureMats: StructureSharedMaterials

  // Pooled global InstancedMeshes -> drops ~200+ per-chunk draw calls down to 5!
  private readonly mastGeom: THREE.BufferGeometry
  private readonly mastMesh: THREE.InstancedMesh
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
      return (crS !== null && Math.abs(s - crS) < 26) || crossingBreaksFence(s) || Boolean(this.spline.portland?.crossingBreaksFence(s) || this.spline.portland?.bridge(s))
    },
    insideCity: (s: number, wx: number, wz: number) =>
      Boolean(insideStationKitCity(s, wx, wz, this.unifiedSurface.getStopWorldPos()) || stationKitCorridorCover(wx, wz)),
    isTerminusReturn: (s: number) => this.outsideBostonRail(s) || this.besideSwitch(s) || (!this.spline.portland && isTerminusReturnS(s)),
    hasOverhead: (s: number) => this.spline.portland?.overhead(s) ?? (this.spline.bostonDeparture || hasOverheadLine(s)),
    stationFence: (s: number, side: -1 | 1) => this.spline.portland?.stationFence(s, side) ?? false
  }
  private props: PropsJob | null = null
  private shownProps: PropsJob | null = null
  private tracksideDisposed = false
  private readonly fenceGeom: THREE.BufferGeometry
  private readonly fenceMesh: THREE.InstancedMesh
  private readonly stagedMasts: InstanceStage
  private readonly stagedFences: InstanceStage
  private readonly cragGeomA: THREE.BufferGeometry
  private readonly cragGeomB: THREE.BufferGeometry
  private readonly cragMeshA: THREE.InstancedMesh
  private readonly cragMeshB: THREE.InstancedMesh
  private readonly cragChunkCache = new Map<number, CachedCragItem[]>()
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
  private armForkS: number | null = null
  private armKitTerrainVersion = -1
  private armPortlandCrossingsVersion = -1
  private lastRibbonEndS = Infinity
  private liveRibbonEndS = Infinity
  private readonly pooledTerrainMesh: THREE.Mesh
  private readonly lineTracks: LineTracks

  /** The lake, the sea or the general water level around the train. */
  private readonly waterMesh: THREE.Mesh
  private readonly davis: DavisCrossing | null
  private northAtlanticStations: NorthAtlanticStationStreamer | null = null
  private northAtlanticStationsLoading = false
  private readonly northAtlanticStopS: readonly number[]
  private externalHeroPoolBinder: {
    onSet: (entry: ExternalHeroPoolRegistration) => void
    onClear: (stationId: string) => void
  } | null = null
  private readonly ukLanding: UkFirstLandingStreamer | null
  private lastStreamerTrainS = NaN
  private readonly trench = uniform(new THREE.Vector4(0, 0, 1, 0))
  private readonly trenchHalf = uniform(new THREE.Vector2((VAULT + 130) / 2 + 1, 10))
  private trenchWater?: THREE.MeshBasicNodeMaterial
  private openWater?: THREE.Material | THREE.Material[]
  private readonly shoreMap = new ShoreMap(() => this.shoreSources())
  private readonly shoreDressing: ShoreDressing
  private readonly shoreFocus = new THREE.Vector3()
  /** World height of the water plane. */
  private readonly uWaterY = uniform(0.0)
  private readonly uSunDir = uniform(new THREE.Vector3(0.5, 0.4, 0.6))
  private readonly uSkyHorizon = uniform(new THREE.Color('#c2dcf0'))
  private readonly uSkyZenith = uniform(new THREE.Color('#1f59a4'))
  private readonly uSunColor = uniform(new THREE.Color('#fff2cf'))
  private readonly uDaylight = uniform(0.85)
  private readonly uGlobalSnowBoost = uniform(0.85)
  private readonly uWetness = uniform(0.05)
  private readonly uTundra = uniform(0)
  private readonly uIcelandVolcanic = uniform(0)
  private readonly uAtlanticMoorland = uniform(0)
  private readonly uCanadianArctic = uniform(0)
  private readonly uFrozenLake = uniform(0.0)
  private readonly uAuroraVisibility = uniform(0.0)
  private readonly uWaterActive = uniform(0.0)
  private readonly uTrainCenter = uTrainCenter
  /** Render-space x, z of a kit stop with real terrain, and its radius (0 = none): the real hills get no altitude snow line. */
  private readonly uDavisTundra = uniform(0)
  private readonly uSnowLineM = uniform(4000)
  private readonly uElevDatumM = uniform(0)
  private readonly uFreshSnow = uniform(0)
  private readonly uTrainForward = uTrainForward
  private readonly uTrainSpill = uTrainSpill
  private readonly uTrainSpillShiftM = uTrainSpillShiftM
  private readonly uBridgeShadowActive = uniform(0.0)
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
  private lastRegionModelCheckS = Number.NaN
  private waterTowns: WaterTownSystem | null = null
  private hubSkyline: HubSkylineSystem | null = null
  readonly legDownload = new LegDownload()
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
  private lastPortlandCrossingsVersion = portlandCrossingsVersion()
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

  private readonly tmpMastMat = new THREE.Matrix4()
  private readonly tmpBoomSeg = new THREE.Line3()
  private readonly tmpMastCenter = new THREE.Vector3()
  private readonly tmpMastClosest = new THREE.Vector3()
  private readonly tmpMastPoint = new THREE.Vector3()
  private lastCenterChunk = Number.NaN
  /** The long side of the loaded window lies this way. */
  private windowHeading: 1 | -1 = 1
  private get chunksBack(): number { return this.windowHeading > 0 ? CHUNK_BACK_COUNT : CHUNK_AHEAD_COUNT }
  private get chunksAhead(): number { return this.windowHeading > 0 ? CHUNK_AHEAD_COUNT : CHUNK_BACK_COUNT }
  private get ring0Back(): number { return this.windowHeading > 0 ? RING0_BACK_CHUNKS : RING0_AHEAD_CHUNKS }
  private get ring0Ahead(): number { return this.windowHeading > 0 ? RING0_AHEAD_CHUNKS : RING0_BACK_CHUNKS }
  private pendingCorridorStage: 0 | 3 | 4 = 0
  private pendingCorridorMeta: {
    centerChunk: number
    minChunk: number
    maxChunk: number
    landmarksChanged: boolean
    pendingBuildChunks: number[]
  } | null = null
  public readonly lastTimings = {
    concentricTerrainMs: 0,
    forestLodMs: 0,
    groundCoverMs: 0,
    chunkRebuildMs: 0,
    lineTracksMs: 0,
    shoreDressingMs: 0,
    stationSurroundingsMs: 0,
    cragPackMs: 0,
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
    this.davis = assets ? new DavisCrossing(assets) : null
    if (this.davis) this.group.add(this.davis.group)
    this.northAtlanticStopS = assets
      ? (['reykjavik', 'hofn', 'torshavn'] as const).map((id) => getStationStopS(getStationIndexById(id)))
      : []
    this.ukLanding = assets ? new UkFirstLandingStreamer(assets) : null
    if (this.ukLanding) this.group.add(this.ukLanding.group)
    this.terrainArraySize = options?.terrainArraySize
    this.group.name = 'WorldStreamer'
    this.chunksGroup.name = 'StreamedChunks'
    this.pooledPropsGroup.name = 'PooledCorridorProps'
    this.pooledTerrainGroup.name = 'PooledCorridorTerrainGroup'
    this.group.add(this.chunksGroup, this.pooledPropsGroup, this.pooledTerrainGroup, this.armsGroup)

    const pbr = getProceduralTextureLibrary()
    const webp = getLoadedPbrLibrary()

    // Single Authoritative Continuous World Surface (shared by Ring 0/1/2, ForestLod, GroundCover & props!)
    this.unifiedSurface = new UnifiedWorldSurface(spline)

    // 1. Upgraded Triplanar KTX2 PBR + TSL Multi-Biome Terrain Material (shared across Ring 0, Ring 1, Ring 2!)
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

    // 2. Shared KTX2 PBR sets
    const sleeperWoodSet = clonePbrSetWithRepeat(webp?.smokedWalnut, 0.8, 0.8)
    const ashlarSet = clonePbrSetWithRepeat(webp?.ashlarStone, 0.25, 0.25)
    const cragRockSet = clonePbrSetWithRepeat(webp?.alpineGranite, 0.35, 0.35)

    // 3. Weathered Ashlar Stone Masonry Viaduct (KTX2 PBR + TSL Snow Coping + Wet Waterline Piers + Night Window Spill!)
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
    // Box-projected world-space stone UVs prevent stretching on flat aprons (normal.y) and diagonal walls (x + z ≈ const).
    const stoneNAbs = abs(normalWorld)
    const stoneIsTop = stoneNAbs.y.greaterThan(stoneNAbs.x.max(stoneNAbs.z))
    const stoneIsXFace = stoneNAbs.x.greaterThan(stoneNAbs.z)
    const stoneUv = stoneIsTop.select(
      vec2(positionWorld.x.mul(0.16), positionWorld.z.mul(0.16)),
      vec2(stoneIsXFace.select(positionWorld.z, positionWorld.x).mul(0.16), positionWorld.y.mul(0.18))
    )
    const stoneGrain = tslTriplanarFbm(positionWorld, normalWorld, 0.22)
    const stoneBase = stoneAlbedoMap
      ? texture(stoneAlbedoMap, stoneUv).rgb.mul(mix(float(0.84), float(1.14), stoneGrain))
      : mix(color('#5e646d'), color('#939aa3'), stoneGrain)
    // Dark capillary-rise wet waterline band & subtle tidal moss right where stone piers meet water (y = 0..3.2m)!
    const pierAboveWater = positionWorld.y.sub(this.uWaterY)
    const wetPierMask = float(1.0)
      .sub(smoothstep(float(0.1), float(3.25), pierAboveWater.add(stoneGrain.mul(1.05).sub(0.35))))
      .mul(this.uWaterActive)
      .clamp(0.0, 1.0)
    const algaeBand = float(1.0)
      .sub(smoothstep(float(0.1), float(1.45), pierAboveWater.add(stoneGrain.mul(0.5))))
      .mul(this.uWaterActive)
      .mul(float(1.0).sub(this.uFrozenLake))
    const stoneSnowTop = smoothstep(float(0.68), float(0.92), normalWorld.y)
      .mul(this.uGlobalSnowBoost)
      .mul(float(1.0).sub(wetPierMask))
      .mul(0.84)
    this.viaductStoneMat.colorNode = Fn(() => {
      const grounded = buildWallGroundAndEaveAo(stoneBase, {
        heightAboveBase: pierAboveWater.max(float(0.0)),
        normalY: normalWorld.y,
        uWetness: this.uWetness,
        tilePitchM: 10.0,
        baseDarken: 0.40,
        baseDesat: 0.30,
        overhangDarken: 0.38,
        tonalAmp: 0.16
      }).toVar()
      const rainDark = buildWeatherWetnessAlbedo(grounded, {
        uWetness: this.uWetness,
        snowMask: stoneSnowTop,
        sheenNoise: stoneGrain,
        darkenStrength: 0.34
      })
      const wetStone = mix(grounded.mul(0.30), color('#182824'), algaeBand.mul(0.50))
      const withWaterline = mix(rainDark, wetStone, wetPierMask.mul(0.95))
      return mix(withWaterline, color('#e6eef6'), stoneSnowTop)
    })()
    const stoneTexRough = stoneRoughMap ? texture(stoneRoughMap, stoneUv).r : float(0.86)
    this.viaductStoneMat.roughnessNode = Fn(() => {
      const stoneCamDist = cameraPosition.sub(positionWorld).length()
      const micro = buildMicroDetailPerturb(stoneUv.mul(6.0), stoneCamDist, {
        freq: 3.6,
        normalStrength: 0.0,
        roughStrength: 0.08,
        fadeStartM: 16,
        fadeEndM: 60
      })
      const rainStoneRough = buildWeatherWetnessRoughness(stoneTexRough.add(micro.dRough).clamp(0.32, 0.98), {
        uWetness: this.uWetness,
        snowMask: stoneSnowTop,
        sheenNoise: stoneGrain,
        wetRoughMin: 0.12,
        wetRoughMax: 0.24
      })
      return mix(
        mix(rainStoneRough, float(0.68), stoneSnowTop),
        float(0.10),
        wetPierMask.mul(0.95)
      )
    })()
    this.viaductStoneMat.emissiveNode = buildTrainWindowSpill(6.5, 0.48)

    this.catenarySteelMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.3 })
    this.catenarySteelMat.name = 'CatenaryMast'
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
    this.mastGeom = buildCatenaryMastGeometry()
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
    this.stagedMasts = new InstanceStage(this.mastMesh)
    this.stagedFences = new InstanceStage(this.fenceMesh)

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
    this.lineTracks = new LineTracks({ spline: this.spline, outside: (s) => this.outsideBostonRail(s), secondElsewhere: (s) => this.secondTrackInModel(s) }, lineMaterials())
    this.group.add(this.lineTracks.group)

    this.pooledPropsGroup.add(
      this.mastMesh,
      this.fenceMesh,
      this.cragMeshA,
      this.cragMeshB
    )
    void import('./trackside').then(({ Trackside }) => {
      if (this.tracksideDisposed) return
      this.trackside = new Trackside()
      this.pooledPropsGroup.add(...this.trackside.groups)
      if (this.shownProps && Number.isFinite(this.lastCenterChunk)) this.rebuildPooledInstancesOnly(this.lastCenterChunk)
    })
    this.pooledTerrainGroup.add(this.pooledTerrainMesh)

    this.waterMesh = this.createWaterMesh()
    this.shoreDressing = new ShoreDressing(this.spline, this.unifiedSurface, [this.cragGeomA, this.cragGeomB])
    this.group.add(this.waterMesh, this.shoreDressing.group)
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
    const { uDry, uDormant, uLitter } = SEASON_UNIFORMS
    const autumnWeight = biomeAttr.z.mul(uLitter)
    const seasonGrass = (green: THREE.Node<'vec3'>, dry: THREE.Node<'vec3'>, dormant: THREE.Node<'vec3'>) => mix(mix(green, dry, uDry), dormant, uDormant)
    const marshWeight = biomeAttr.w
    const riverWeight = patchAttr.x
    const steppeWeight = patchAttr.y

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
    const strata = cliffStrata(triRock, rockRidges)

    // True World-Space Triplanar WebP PBR Sampling for Steep Cliffs, Gorge Cuts & Embankments (zero UV stretching!):
    // Sample the real photo-scanned ground/rock layer triplanarly with horizontal sedimentary strata aspect (no Voronoi cells!)
    const triWeightsRaw = pow(abs(normalWorld).add(vec3(0.001, 0.001, 0.001)), vec3(6.0, 6.0, 6.0))
    const triWeightSum = triWeightsRaw.x.add(triWeightsRaw.y).add(triWeightsRaw.z)
    const triW = triWeightsRaw.div(triWeightSum)
    const triUvX = vec2(positionWorld.z.mul(0.095), positionWorld.y.mul(0.095))
    const triUvY = worldXZ().mul(0.095)
    const triUvZ = vec2(positionWorld.x.mul(0.095), positionWorld.y.mul(0.095))

    // Pack all 7 terrain PBR maps (granite + snow + forest-ground) into TWO 2D DataArrayTextures
    // (1 sRGB albedo array + 1 linear normal/roughness array) -> frees 5 WebGPU fragment slots (15/16 -> 10/16)!
    const groundScans = getLoadedGroundPbr()
    const arrays = buildTerrainPbrArrays({
      webp,
      pbr,
      groundScans,
      size: this.terrainArraySize,
      anisotropy: this.assets?.getTargetAnisotropy() ?? 8
    })
    this.terrainPbrArrays = arrays
    const { albedoArray, normalRoughArray } = arrays
    const graniteLayer = int(TERRAIN_LAYER_GRANITE)
    const snowLayer = int(TERRAIN_LAYER_SNOW)
    const groundLayer = int(TERRAIN_LAYER_GROUND)
    const grassLayer = int(TERRAIN_LAYER_GRASS)
    const triRockLayer = arrays.hasGraniteAlbedo ? graniteLayer : groundLayer
    const hasTriRockAlbedo = arrays.hasGraniteAlbedo || arrays.hasGroundScan
    const hasTriRockNormal = arrays.hasGraniteNormal || arrays.hasGroundScan
    const triRockMeanLuma = arrays.hasGraniteAlbedo ? 0.080 : 0.145

    const triGraniteRgb = hasTriRockAlbedo
      ? texture(albedoArray, triUvX)
          .depth(triRockLayer)
          .rgb.mul(triW.x)
          .add(texture(albedoArray, triUvY).depth(triRockLayer).rgb.mul(triW.y))
          .add(texture(albedoArray, triUvZ).depth(triRockLayer).rgb.mul(triW.z))
      : null

    const triGraniteNormX = hasTriRockNormal
      ? texture(normalRoughArray, triUvX).depth(triRockLayer).rgb
      : null
    const triGraniteNormY = hasTriRockNormal
      ? texture(normalRoughArray, triUvY).depth(triRockLayer).rgb
      : null
    const triGraniteNormZ = hasTriRockNormal
      ? texture(normalRoughArray, triUvZ).depth(triRockLayer).rgb
      : null

    // Derive cliff micro-roughness from triplanar granite albedo + rock ridges
    const triGraniteRough = triGraniteRgb
      ? mix(float(0.68), float(0.90), rockRidges.mul(0.5).add(triGraniteRgb.r.mul(0.5)))
      : float(0.78)

    // Expose rocky slate outcrops naturally on moderate-to-steep slopes & ridges!
    const pavedM = smoothstep(float(1.2), float(1.7), patchAttr.z)
    const cliffMask = smoothstep(
      float(0.13),
      float(0.36),
      slope.add(rockRidges.mul(0.20).sub(0.06))
    ).mul(float(1.0).sub(pavedM))

    // Wind-rippled snowfield with WebP sastrugi drifts & micro-sparkle roughness
    const snowUv = worldXZ().mul(0.038)
    const snowSample = arrays.hasSnowAlbedo ? texture(albedoArray, snowUv).depth(snowLayer).rgb : color('#edf3f9')

    // Rich forest-duff / moss / alpine meadow micro-variation (deep pine duff + mossy heather + slate rock veins)
    const microFleck = tslFbm3(worldXZ().mul(0.36))
    const litterSpeck = tslFbm3(worldXZ().mul(0.78))
    const duffUv = worldXZ().mul(0.085)

    // Road Stage B2: conformal 2–10.5 km corridor Road-Splat SDF sampled directly in the shared terrain shader
    // (0 extra draw calls; +1 texture sample, dedicated 1x1 zero placeholder when no station pack splat is active).
    const splatRel = positionWorld.xz.sub(this.uRoadSplatOrigin)
    const splatU = splatRel.dot(this.uRoadSplatAxisU).add(this.uRoadSplatBias.x)
    const splatV = splatRel.dot(this.uRoadSplatAxisV).add(this.uRoadSplatBias.y)
    const splatUv = vec2(splatU, splatV)
    const roadSplatTexNode = texture(this.roadSplatPlaceholder, splatUv)
    this.roadSplatTexNode = roadSplatTexNode

    // Build shared scalar masks cleanly once; compute the deep multi-layer biome/ground/snow/road/cloud color,
    // normal, and roughness chains inside TSL Fn() stacks with `.toVar()` / `.assign()` so Three.js Node.build()
    // stays O(1) stack depth on iOS JavaScriptCore instead of recursing ~77 levels deep.
    const fillMask = yardGroundShare(uv().x)
    mat.maskNode = landMask(positionWorld.xz).or(fillMask.greaterThan(0.2))

    const groundSpec = GROUND_PBR_SPECS.ground
    const grassSpec = GROUND_PBR_SPECS.grass
    const activeGrassLayerId = arrays.hasGrassScan ? TERRAIN_LAYER_GRASS : TERRAIN_LAYER_GROUND
    const activeGrassLayer = arrays.hasGrassScan ? grassLayer : groundLayer
    const activeGrassSpec = arrays.hasGrassScan ? grassSpec : groundSpec
    const hasMeadowSurfaceScan = arrays.hasGrassScan || arrays.hasGroundScan
    const realElevM = worldY.add(this.uElevDatumM).add(macroNoise.mul(140.0).sub(70.0)).add(rockRidges.mul(60.0))
    const lyingSnow = smoothstep(this.uSnowLineM.sub(SNOW_BAND_BELOW_M), this.uSnowLineM.add(SNOW_BAND_ABOVE_M), realElevM)
    const windScour = rockRidges.mul(0.55).add(detailNoise.mul(0.30)).sub(0.18).max(0.0).mul(this.uDavisTundra).mul(0.52)
    const effectiveSnow = lyingSnow
      .max(this.uFreshSnow)
      .sub(slope.mul(1.08))
      .sub(marshWeight.mul(0.28))
      .sub(windScour)
      .add(macroNoise.mul(0.28).sub(0.14))
      .clamp(0.0, 1.0)
    const snowMask = smoothstep(float(0.32), float(0.66), effectiveSnow)
    const rainSurfaceWet = this.uWetness.mul(float(1.0).sub(snowMask.mul(0.85)))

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

    const nearFade = float(1.0).sub(smoothstep(float(55.0), float(165.0), camDist))
    const midFar = smoothstep(float(48.0), float(155.0), camDist)
    const wideMix = smoothstep(float(220.0), float(760.0), camDist)
    const nearScan = hasMeadowSurfaceScan
      ? groundSurfaceArrayNodes(albedoArray, normalRoughArray, activeGrassLayerId, activeGrassSpec.tileM, activeGrassSpec.meanLinear, worldXZ())
      : null
    const meadowScan = hasMeadowSurfaceScan
      ? groundSurfaceArrayNodes(albedoArray, normalRoughArray, activeGrassLayerId, activeGrassSpec.tileM, activeGrassSpec.meanLinear, worldXZ().mul(HILL_SCAN_SCALE))
      : null
    const meadowWide = hasMeadowSurfaceScan
      ? groundSurfaceArrayNodes(albedoArray, normalRoughArray, activeGrassLayerId, activeGrassSpec.tileM, activeGrassSpec.meanLinear, worldXZ().mul(WIDE_HILL_SCAN_SCALE))
      : null
    const soilUv = vec2(
      worldXZ().x.mul(0.82).sub(worldXZ().y.mul(0.57)),
      worldXZ().x.mul(0.57).add(worldXZ().y.mul(0.82))
    ).div(SOIL_SCAN_TILE_M)
    const soilNormalTS = arrays.hasGroundScan
      ? texture(normalRoughArray, soilUv)
          .depth(groundLayer)
          .rgb.mul(2.0)
          .sub(1.0)
          .mul(vec3(1.0, -1.0, 1.0))
          .normalize()
      : null
    const macroHue = tslFbm3(worldXZ().mul(0.0021))
    const macroTone = tslFbm3(worldXZ().mul(0.0062).add(vec2(17.3, 5.1)))
    const soilPatch = smoothstep(float(0.62), float(0.86), macroTone.add(slope.mul(1.4))).mul(midFar)
    const paddy = paddyFieldNodes(positionWorld.xz, camDist)
    const paddyMask = REGION_FIELD_UNIFORMS.uPaddy.mul(smoothstep(float(1.2), float(1.6), worldY))
      .mul(float(1.0).sub(smoothstep(float(3.4), float(4.2), worldY)))
      .mul(float(1.0).sub(smoothstep(float(0.02), float(0.06), slope)))
      .mul(float(1.0).sub(smoothstep(float(0.25), float(0.6), patchAttr.z)))
    // Shared once-per-fragment Arctic geological & sastrugi cache (reused across color, normal & roughness!)
    const arcticWShared = this.uDavisTundra.max(this.uTundra).clamp(0.0, 1.0)
    const northAtlanticWShared = this.uIcelandVolcanic.add(this.uAtlanticMoorland).clamp(0.0, 1.0)
    const arcticCache = createArcticSharedCache({
      slope,
      worldY,
      uElevDatumM: this.uElevDatumM,
      uSnowLineM: this.uSnowLineM,
      uFreshSnow: this.uFreshSnow,
      uSunDir: this.uSunDir,
      uWaterY: this.uWaterY,
      uWaterActive: this.uWaterActive
    })

    mat.colorNode = Fn(() => {
      const macroN = macroNoise.toVar()
      const midN = midNoise.toVar()
      const detailN = detailNoise.toVar()
      const ridges = rockRidges.toVar()
      const farCont = farContinuity.toVar()
      const snowM = snowMask.toVar()
      const wetM = rainSurfaceWet.toVar()
      const cliffM = cliffMask.toVar()
      const roadAsphM = roadAsphaltMask.toVar()
      const fleck = microFleck.toVar()
      const speck = litterSpeck.toVar()

      const strataBand = strata.band.toVar()
      const creviceMask = smoothstep(float(0.48), float(0.84), ridges).toVar()
      const graniteCliffProc = mix(
        mix(
          mix(color('#29333f'), color('#455364'), farCont.mul(0.55)),
          color('#7a8796'),
          triRock.mul(0.54).add(ridges.mul(0.46))
        ),
        color('#525e6d'),
        strataBand.mul(0.52)
      ).mul(mix(float(1.0), mix(float(0.58), float(0.82), farCont), creviceMask)).toVar()
      const triScanDetail = triGraniteRgb
        ? triGraniteRgb.dot(vec3(0.2126, 0.7152, 0.0722)).div(float(triRockMeanLuma)).clamp(0.55, 1.55)
        : float(1.0)
      const graniteCliffBase = (triGraniteRgb
        ? mix(graniteCliffProc, graniteCliffProc.mul(triScanDetail), mix(float(0.76), float(0.46), farCont))
        : graniteCliffProc
      ).toVar()
      const ledgeMossMask = smoothstep(float(0.55), float(0.85), strataBand)
        .mul(smoothstep(float(0.28), float(0.68), midN))
        .mul(float(1.0).sub(snowCover.mul(0.82)))
        .mul(float(1.0).sub(farCont.mul(0.42)))
      const graniteCliff = mix(graniteCliffBase, color('#2a422b'), ledgeMossMask.mul(0.48)).mul(REGION_PALETTE_UNIFORMS.uRockTint).toVar()

      const driftBand = sin(worldXZ().x.mul(0.18).add(worldXZ().y.mul(0.11)).add(midN.mul(4.5))).mul(0.5).add(0.5)
      const snowField = mix(
        color('#c8d7e8'),
        color('#f7fbff'),
        macroN.mul(0.42).add(detailN.mul(0.36)).add(driftBand.mul(0.22))
      ).mul(mix(vec3(0.92, 0.94, 0.98), snowSample, float(0.58))).toVar()

      const duffDetailMod = (arrays.hasGroundScan
        ? texture(albedoArray, duffUv)
            .depth(groundLayer)
            .rgb.div(vec3(...groundSpec.meanLinear))
            .clamp(0.68, 1.32)
        : vec3(1.0, 1.0, 1.0)
      ).toVar()
      const pineDuff = seasonGrass(
        mix(color('#1d2d1a'), color('#3a4d2a'), midN.mul(0.60).add(fleck.mul(0.40))).mul(REGION_PALETTE_UNIFORMS.uGrassTint),
        mix(color('#333a1f'), color('#5c5f34'), midN),
        mix(color('#3f3322'), color('#665437'), midN)
      ).toVar()
      const mossyHeather = seasonGrass(
        mix(color('#34502b'), color('#62723f'), detailN.mul(0.58).add(fleck.mul(0.42))).mul(REGION_PALETTE_UNIFORMS.uGrassTint),
        mix(color('#5f6636'), color('#8b8549'), detailN),
        mix(color('#6c5a39'), color('#96804f'), detailN)
      ).toVar()
      const coastalMeadow = mix(
        mix(pineDuff, mossyHeather, smoothstep(float(0.22), float(0.76), macroN)),
        color('#3e4750'),
        smoothstep(float(0.58), float(0.86), ridges).mul(0.68)
      ).toVar()

      const humusDuff = mix(color('#23160f'), color('#3e2315'), midN.mul(0.65).add(speck.mul(0.35))).mul(REGION_PALETTE_UNIFORMS.uSoilTint).toVar()
      const leafLitter = mix(
        mix(mix(color('#6b1f10'), color('#a33f14'), fleck), color('#4a3322'), uDormant.mul(0.75)),
        mix(color('#be721e'), color('#7a5a38'), uDormant.mul(0.75)),
        smoothstep(float(0.42), float(0.82), speck)
      ).toVar()
      const borealMoss = mix(color('#1a301a'), color('#2f4b27'), detailN)
      const autumnFloor = mix(
        humusDuff,
        leafLitter,
        smoothstep(float(0.28), float(0.76), macroN.mul(0.55).add(detailN.mul(0.45)))
      ).toVar()
      autumnFloor.assign(mix(autumnFloor, borealMoss, smoothstep(float(0.52), float(0.82), midN).mul(0.62)))
      autumnFloor.assign(mix(autumnFloor, graniteCliff, smoothstep(float(0.54), float(0.84), ridges).mul(0.64)))

      const marshPeat = mix(color('#181f17'), color('#2f3923'), midN.mul(0.60).add(fleck.mul(0.40))).mul(REGION_PALETTE_UNIFORMS.uSoilTint)
      const marshMoss = mix(color('#3d4c26'), color('#666c32'), detailN.mul(0.65).add(speck.mul(0.35)))
      const marshFloor = mix(marshPeat, marshMoss, smoothstep(float(0.32), float(0.78), macroN)).toVar()

      const riverLoam = mix(color('#1c261c'), color('#364d2b'), midN.mul(0.55).add(detailN.mul(0.45)))
      const riverCobble = mix(color('#3b444c'), color('#58636b'), triRock)
      const riverBankMask = float(1.0).sub(smoothstep(float(0.1), float(3.2), worldY.add(detailN.mul(0.9))))
      const riverFloor = mix(riverLoam, riverCobble, riverBankMask.mul(0.65)).toVar()

      const steppeGrass = mix(color('#6b6338'), color('#ad9654'), macroN.mul(0.52).add(midN.mul(0.48)))
      const steppeEarth = mix(color('#7b5b3c'), color('#a87e52'), ridges)
      const steppeFloor = mix(steppeGrass, steppeEarth, smoothstep(float(0.50), float(0.84), ridges).mul(0.55)).toVar()

      const planarOk = float(1.0).sub(smoothstep(float(0.14), float(0.38), slope)).toVar()
      const groundVegetated = mix(coastalMeadow, autumnFloor, autumnWeight).toVar()
      groundVegetated.assign(mix(groundVegetated, marshFloor, marshWeight.mul(0.92)))
      groundVegetated.assign(mix(groundVegetated, riverFloor, riverWeight.mul(0.76)))
      groundVegetated.assign(mix(groundVegetated, steppeFloor, steppeWeight.mul(0.92)))
      groundVegetated.assign(mix(groundVegetated, groundVegetated.mul(duffDetailMod), planarOk.mul(0.55)))

      if (nearScan) {
        const baseDetail = pow(nearScan.detail.clamp(0.32, 2.2), vec3(1.52, 1.52, 1.52))
        // Subtle meso-scale (5.7 m) turf variation — avoids cloudy camouflage blotches while breaking exact tiling.
        const mesoClump = meadowScan
          ? pow(meadowScan.detail.clamp(0.60, 1.55), vec3(1.18, 1.18, 1.18))
          : vec3(1.0, 1.0, 1.0)
        // Carry crisp organic blade/thatch grain further into the mid-field so foreground turf never smears into flat paint.
        const thatchFade = float(1.0).sub(smoothstep(float(95.0), float(310.0), camDist)).toVar()
        const microContrast = mix(float(0.78), float(1.22), smoothstep(float(0.24), float(0.76), fleck)).toVar()
        const speckContrast = mix(float(0.80), float(1.20), smoothstep(float(0.22), float(0.78), speck)).toVar()
        const thatchGrain = mix(float(1.0), microContrast.mul(speckContrast), thatchFade).toVar()
        // Color-matched to BladeGrassField/GroundCoverRing (linear Y ~ 0.065–0.070, deep chlorophyll blue).
        const nearGain = arrays.hasGrassScan ? vec3(0.92, 0.96, 0.82) : NEAR_GROUND_GAIN
        const nearDetail = baseDetail.mul(mix(vec3(1.0, 1.0, 1.0), mesoClump, float(0.38))).mul(thatchGrain).mul(nearGain).clamp(0.38, 2.1).toVar()
        const grassTarget = arrays.hasGrassScan
          ? mix(
              groundVegetated.mul(nearDetail),
              nearScan.albedo.mul(REGION_PALETTE_UNIFORMS.uGrassTint).mul(vec3(0.68, 0.72, 0.56)).mul(mix(vec3(1.0, 1.0, 1.0), mesoClump, float(0.35))).mul(thatchGrain),
              float(0.48).mul(float(1.0).sub(autumnWeight)).mul(float(1.0).sub(uDormant))
            )
          : groundVegetated.mul(nearDetail)
        groundVegetated.assign(mix(groundVegetated, grassTarget, nearFade.max(thatchFade.mul(0.55)).mul(planarOk).mul(float(1.0).sub(REGION_FIELD_UNIFORMS.uPaddy.mul(0.7)))))
      }

      const soilDetail = arrays.hasGroundScan
        ? texture(albedoArray, soilUv)
            .depth(groundLayer)
            .rgb.div(vec3(...groundSpec.meanLinear))
            .clamp(0.45, 1.75)
        : vec3(1.0, 1.0, 1.0)
      if (meadowScan && meadowWide) {
        const meadowDetail = mix(meadowScan.detail, meadowWide.detail, wideMix).sub(1.0).mul(1.35).add(1.0).clamp(0.72, 1.34).toVar()
        groundVegetated.assign(mix(groundVegetated, groundVegetated.mul(meadowDetail), midFar.mul(planarOk)))
      }
      const dryPatch = smoothstep(float(0.34), float(0.74), macroHue).mul(midFar).toVar()
      const lushPatch = float(1.0).sub(smoothstep(float(0.22), float(0.58), macroHue)).mul(midFar).toVar()
      groundVegetated.assign(mix(groundVegetated, groundVegetated.mul(vec3(1.10, 1.05, 0.88)), dryPatch.mul(0.42)))
      groundVegetated.assign(mix(groundVegetated, groundVegetated.mul(vec3(0.84, 0.92, 0.84)), lushPatch.mul(0.38)))
      // Subtle botanical tuft/hollow breakup (restrained range avoids cloudy camouflage blobs on flat slopes).
      const tuftHollow = smoothstep(float(0.20), float(0.82), midN.mul(0.55).add(detailN.mul(0.45))).toVar()
      const tuftMod = mix(vec3(0.86, 0.90, 0.85), vec3(1.10, 1.07, 0.96), tuftHollow).toVar()
      groundVegetated.assign(mix(groundVegetated, groundVegetated.mul(tuftMod), planarOk.mul(float(1.0).sub(farCont.mul(0.48))).mul(0.38)))
      // Broad 100 m – 3 km world-space mineral/botanical tonal breakup so vast hills & plains never read flat
      const broadWave = macroHue.mul(0.58).add(macroTone.mul(0.42)).toVar()
      const broadFade = smoothstep(float(100.0), float(420.0), camDist).toVar()
      const broadTint = mix(vec3(0.90, 0.97, 0.91), vec3(1.10, 1.04, 0.88), smoothstep(float(0.26), float(0.76), broadWave)).toVar()
      groundVegetated.assign(mix(groundVegetated, groundVegetated.mul(broadTint), broadFade.mul(0.48)))

      // Height-modulated soil splat: natural organic feathering where soil settles subtly in crevices/dips
      // (uses normalized noise micro-height — never mismatched albedo luminance — so zero hard-edged dirt islands!)
      const triSoilDetail = mix(vec3(0.72).add(triRock.mul(0.56)), soilDetail, planarOk).toVar()
      const hillSoil = mix(color('#4a3a28'), color('#6e5639'), midN).mul(REGION_PALETTE_UNIFORMS.uSoilTint).mul(triSoilDetail).toVar()
      const turfMicroH = detailN.mul(0.52).add(fleck.mul(0.48)).toVar()
      const soilMicroH = float(1.0).sub(midN).mul(0.55).add(float(1.0).sub(triRock).mul(0.45)).toVar()
      const soilHeightBlend = buildHeightBlendMask(turfMicroH, soilMicroH, soilPatch.mul(0.60), 0.36).mul(soilPatch.mul(0.78).max(float(0.0)).clamp(0.0, 1.0))
      groundVegetated.assign(mix(groundVegetated, hillSoil, soilHeightBlend))
      // Keep farmland/paddy patterns strictly outside the railway ballast & cess corridor (`|lat| > BED_HALF_M + margin`).
      // `uv().x` is `LINE_CESS_M (3.6) - distFromOuterTrackEdge`, so `-8.4` is 12 m and `-12.4` is 16 m beyond the outer rail.
      const corridorClear = float(1.0).sub(smoothstep(float(-12.4), float(-8.4), uv().x)).toVar()
      groundVegetated.assign(mix(groundVegetated, paddy.color, paddyMask.mul(corridorClear)))
      const fieldMask = abs(patchAttr.w).mul(float(1.0).sub(smoothstep(float(0.03), float(0.09), slope))).mul(corridorClear)
      groundVegetated.assign(mix(groundVegetated, openFieldColor(groundVegetated, patchAttr.w, camDist), fieldMask))

      // Wind-scoured granite and low heath beneath the seasonal snow.
      const heath = mix(color('#574c3e'), color('#676040'), fleck)
      const scree = mix(graniteCliffBase.mul(0.72), heath, smoothstep(float(0.48), float(0.78), midN).mul(0.55))
      groundVegetated.assign(mix(groundVegetated, scree, this.uTundra))

      // Yards and lots of a mapped city: worn asphalt, concrete, and a lawn here and there.
      const lot = smoothstep(float(0.40), float(0.60), tslFbm3(worldXZ().mul(0.031).add(vec2(9.1, 3.7)))).toVar()
      const paving = mix(vec3(0.098, 0.099, 0.102), vec3(0.215, 0.205, 0.187), lot).mul(float(0.80).add(fleck.mul(0.22)).add(speck.mul(0.18))).toVar()
      const lawn = smoothstep(float(0.60), float(0.68), midN).mul(0.8)
      groundVegetated.assign(mix(groundVegetated, paving, pavedM.mul(float(1.0).sub(lawn))))

      // Dark Precambrian Baffin granite scree & muted Arctic lichen/heath beneath wind-scoured snowdrifts.
      const arcticRock = mix(color('#2b3138'), color('#51565c'), ridges.mul(0.55).add(triRock.mul(0.45)))
        .mul(triScanDetail.mul(0.55).add(0.45))
      const arcticHeath = mix(color('#3d3b32'), color('#575244'), midN)
      const davisScree = mix(arcticRock, arcticHeath, smoothstep(float(0.52), float(0.84), macroN).mul(0.48))
        .mul(float(0.82).add(fleck.mul(0.36)))
      groundVegetated.assign(mix(groundVegetated, davisScree, this.uDavisTundra))

      // Height-modulated snow & cliff splats: snow catches drifts/ridges first; stratified rock breaks crisply through turf
      const snowMicroH = driftBand.mul(0.42).add(macroN.mul(0.36)).add(snowSample.r.mul(0.22)).toVar()
      const snowHeightBlend = buildHeightBlendMask(turfMicroH.mul(0.62).add(ridges.mul(0.38)), snowMicroH, snowM, 0.22)
      const col = mix(groundVegetated, snowField, snowHeightBlend).toVar()
      const rockMicroH = ridges.mul(0.64).add(triRock.mul(0.36)).toVar()
      const cliffHeightBlend = buildHeightBlendMask(turfMicroH, rockMicroH, cliffM.mul(0.95), 0.19)
      col.assign(mix(col, graniteCliff, cliffHeightBlend))
      const farRock = smoothstep(float(0.28), float(0.52), slope.add(ridges.mul(0.2).sub(0.1)).add(macroTone.mul(0.12)))
        .mul(midFar)
        .mul(float(1.0).sub(snowM))
      if (triGraniteRgb) {
        const cragDetail = triGraniteRgb.dot(vec3(0.2126, 0.7152, 0.0722)).div(float(triRockMeanLuma)).add(triRock.sub(0.5).mul(0.32)).clamp(0.52, 1.52)
        col.assign(mix(col, graniteCliffProc.mul(REGION_PALETTE_UNIFORMS.uRockTint).mul(cragDetail), farRock.mul(0.72)))
      }
      // Greenland / High-Arctic icefield, Precambrian gneiss, sastrugi, glacial blue-ice & layered aerial perspective
      const naW = northAtlanticWShared.toVar()
      const arcticW = arcticWShared.mul(float(1.0).sub(naW)).toVar()
      const arcticSurface = buildArcticTerrainColor({
        cache: arcticCache,
        slope,
        camDist,
        worldY,
        triScanDetail,
        snowScanRgb: snowSample,
        uSunDir: this.uSunDir,
        uDaylight: this.uDaylight,
        uSkyHorizon: this.uSkyHorizon,
        uSkyZenith: this.uSkyZenith,
        uWetness: this.uWetness,
        uRockTint: REGION_PALETTE_UNIFORMS.uRockTint,
        detailNoise: detailN,
        microFleck: fleck,
        pavedMask: pavedM.mul(float(1.0).sub(lawn)),
        pavedColor: paving
      })
      col.assign(mix(col, arcticSurface, arcticW))
      // Northern Canada (Nunavut / Nunavik / Baffin Island): 3-zone snow/slush/rock blending + triplanar cut strata
      const caW = this.uCanadianArctic.mul(float(1.0).sub(naW)).toVar()
      const baffinSurface = buildBaffinTerrainColor({
        cache: arcticCache,
        slope,
        camDist,
        worldY,
        triScanDetail,
        triRock,
        snowScanRgb: snowSample,
        uSunDir: this.uSunDir,
        uDaylight: this.uDaylight,
        uSkyHorizon: this.uSkyHorizon,
        uSkyZenith: this.uSkyZenith,
        uWetness: this.uWetness,
        uWaterY: this.uWaterY,
        uWaterActive: this.uWaterActive,
        detailNoise: detailN,
        microFleck: fleck,
        pavedMask: pavedM.mul(float(1.0).sub(lawn)),
        pavedColor: paving
      })
      col.assign(mix(col, baffinSurface, caW))
      // North Atlantic maritime islands (Iceland volcanic basalt/moss; Faroe & Shetland wind-swept moorland/slate)
      const naGrassMod = nearScan ? nearScan.detail.clamp(0.55, 1.55) : vec3(1.0, 1.0, 1.0)
      const naSurface = buildNorthAtlanticTerrainColor({
        uIcelandVolcanic: this.uIcelandVolcanic,
        uAtlanticMoorland: this.uAtlanticMoorland,
        slope,
        worldY,
        camDist,
        macroN,
        midN,
        detailN,
        fleck,
        speck,
        ridges,
        triRock,
        triScanDetail,
        macroHue,
        macroTone,
        nearFade,
        midFar,
        nearGrassMod: naGrassMod,
        snowField,
        snowHeightBlend,
        pavedMask: pavedM.mul(float(1.0).sub(lawn)),
        pavedColor: paving,
        uWetness: this.uWetness,
        uWaterY: this.uWaterY,
        uWaterActive: this.uWaterActive,
        uDaylight: this.uDaylight,
        uSkyHorizon: this.uSkyHorizon,
        uSkyZenith: this.uSkyZenith
      })
      col.assign(mix(col, naSurface, naW))
      const shore = shoreGround(col, float(1), slope)
      // On Arctic frozen coasts, keep shoreGround for submerged fjord beds & immediate wave line,
      // but prevent its isotropic 200 m wet-cobble blobs from punching through coastal snow benches.
      const arcticShoreSuppress = arcticW.max(caW).mul(smoothstep(float(-0.15), float(0.45), worldY.sub(this.uWaterY))).toVar()
      col.assign(mix(col, shore.color, float(1.0).sub(arcticShoreSuppress)))
      const yardScan = arrays.hasGroundScan
        ? texture(albedoArray, worldXZ().div(1.9)).depth(groundLayer).rgb.dot(vec3(0.2126, 0.7152, 0.0722)).div(vec3(...groundSpec.meanLinear).dot(vec3(0.2126, 0.7152, 0.0722)))
        : float(1.0)
      const yardGrain = mix(float(1.0), yardScan, float(1.6)).clamp(0.35, 2.2)
      const yard = fillMask.mul(float(1.0).sub(snowM.mul(0.7))).toVar()
      col.assign(mix(col, yardGroundColor(yardGrain), yard))
      // Global weather wetness darkens exposed non-snow terrain rock & earth realistically during rain/mist!
      // (Arctic & North Atlantic branches apply their own rainRockWet darkening above so we avoid double-darkening.)
      col.assign(mix(col, col.mul(0.66), wetM.mul(0.58).mul(float(1.0).sub(arcticW.add(naW).clamp(0.0, 1.0)))))

      // Match StationKitMaterials asphalt tone with subtle gravel shoulder, arterial centre cue, rain & snow.
      col.assign(mix(col, col.mul(vec3(0.68, 0.67, 0.64)), roadShoulderMask.mul(0.52)))
      const roadAsphaltBase = vec3(0.088, 0.091, 0.098).mul(float(0.86).add(detailN.mul(0.24))).toVar()
      const roadAsphaltLit = mix(roadAsphaltBase, vec3(0.165, 0.165, 0.16), roadMajorCenter.mul(0.26))
      const roadAsphaltWet = mix(roadAsphaltLit, roadAsphaltLit.mul(0.62), wetM.mul(0.65))
      const roadAsphaltSnow = mix(roadAsphaltWet, snowField, snowM.mul(0.55))
      col.assign(mix(col, roadAsphaltSnow, roadAsphM))

      // Zero-texture world-anchored moving procedural cloud shadows across mid/far sunlit terrain
      const cloudShadow = terrainCloudShadowNode({
        uOffset: this.uCloudShadowOffset,
        uStrength: this.uCloudShadowStrength,
        camDist
      })
      col.assign(col.mul(mix(vec3(1.0, 1.0, 1.0), vec3(0.68, 0.73, 0.82), cloudShadow)))
      return col
    })()

    // Crisp multi-scale TSL + KTX2 Triplanar Normal Relief (alpine granite strata + snow sastrugi + meadow grass!)
    const duffNrSample = hasMeadowSurfaceScan ? texture(normalRoughArray, duffUv).depth(activeGrassLayer) : null
    mat.normalNode = Fn(() => {
      const snowM = snowMask.toVar()
      const cliffM = cliffMask.toVar()
      const reliefStrength = mix(float(0.28), float(0.52), cliffM).mul(float(1.0).sub(snowM.mul(0.55))).toVar()
      const baseRelief = vec3(
        midNoise.sub(0.5).mul(reliefStrength).add(rockRidges.sub(0.5).mul(cliffM.mul(0.45))),
        strata.tilt.mul(cliffM),
        detailNoise.sub(0.5).mul(reliefStrength).add(microFleck.sub(0.5).mul(0.20))
      ).toVar()
      const rockRelief = (triGraniteNormX && triGraniteNormY && triGraniteNormZ
        ? buildTriplanarNormalDelta(triGraniteNormX, triGraniteNormY, triGraniteNormZ, triW, cliffM.mul(0.76))
        : vec3(0.0, 0.0, 0.0)
      ).toVar()
      const planarNMask = float(1.0).sub(smoothstep(float(0.14), float(0.38), slope)).toVar()
      const snowRelief = arrays.hasSnowNormal
        ? (() => {
            const sN = texture(normalRoughArray, snowUv).depth(snowLayer).rgb.sub(vec3(0.5, 0.5, 0.5)).mul(snowM.mul(0.42))
            return vec3(sN.x, float(0.0), sN.y)
          })()
        : vec3(0.0, 0.0, 0.0)
      const duffRelief = duffNrSample
        ? (() => {
            const dN = duffNrSample
              .rgb.sub(vec3(0.5, 0.5, 0.5))
              .mul(float(1.0).sub(snowM).mul(float(1.0).sub(cliffM)).mul(planarNMask).mul(0.38))
            return vec3(dN.x, float(0.0), dN.y)
          })()
        : vec3(0.0, 0.0, 0.0)
      const nearOpenGround = nearFade.mul(planarNMask).mul(float(1.0).sub(snowM)).mul(float(1.0).sub(cliffM))
      const reliefWorld = normalWorld.add(baseRelief).add(rockRelief).add(snowRelief).add(duffRelief).normalize().toVar()
      const perturbedWorld = (nearScan
        ? mix(reliefWorld, planarXzNormalWorld(nearScan.normalTS, normalWorld, float(arrays.hasGrassScan ? 1.58 : 1.0)), nearOpenGround).normalize()
        : reliefWorld
      ).toVar()
      // Arctic anisotropic sastrugi snow-wave & Precambrian gneiss rock-strata relief (zero extra LUT fetches!)
      const arcticWN = arcticWShared.mul(float(1.0).sub(northAtlanticWShared)).toVar()
      const arcticDeltaN = buildArcticNormalDelta({
        cache: arcticCache,
        slope,
        camDist
      })
      const nearRockN = float(1.0).sub(smoothstep(float(100.0), float(340.0), camDist)).toVar()
      const nearSnowN = float(1.0).sub(smoothstep(float(22.0), float(80.0), camDist)).toVar()
      const arcticSnowN = arcticCache.masksA.x.toVar()
      const arcticWorldN = normalWorld
        .add(arcticDeltaN)
        .add(snowRelief.mul(nearSnowN).mul(arcticSnowN).mul(0.85))
        .add(rockRelief.mul(nearRockN).mul(float(1.0).sub(arcticSnowN.mul(0.85))))
        .normalize()
        .toVar()
      perturbedWorld.assign(mix(perturbedWorld, arcticWorldN, arcticWN).normalize())
      const perturbedView = transformNormalByViewMatrix(perturbedWorld, cameraViewMatrix).normalize().toVar()
      // Low-frequency relief survives distance: a macro height-noise slope plus the aerial scans' normals.
      // Compute screen-space gradients outside the branch so WGSL/GLSL stays in uniform control flow,
      // then skip all 6 tslFbm3Grad fetches when near (< 48m) or far (>= 1200m) weight is zero.
      const farReliefFade = float(1.0).sub(smoothstep(float(450.0), float(1200.0), camDist)).toVar()
      const macroTiltW = midFar.mul(farReliefFade).toVar()
      const macroP = worldXZ().mul(MACRO_RELIEF_FREQ).toVar()
      const macroGx = dFdx(macroP).toVar()
      const macroGy = dFdy(macroP).toVar()
      const macroTilt = vec3(0.0, 0.0, 0.0).toVar()
      If(macroTiltW.greaterThan(float(0.002)), () => {
        const macroH0 = tslFbm3Grad(macroP, macroGx, macroGy).toVar()
        const macroHx = tslFbm3Grad(macroP.add(vec2(MACRO_RELIEF_STEP_M * MACRO_RELIEF_FREQ, 0.0)), macroGx, macroGy)
        const macroHz = tslFbm3Grad(macroP.add(vec2(0.0, MACRO_RELIEF_STEP_M * MACRO_RELIEF_FREQ)), macroGx, macroGy)
        const mesoP = worldXZ().mul(MACRO_RELIEF_FREQ * 3.7).add(vec2(41.0, 13.0)).toVar()
        const mesoGx = macroGx.mul(3.7).toVar()
        const mesoGy = macroGy.mul(3.7).toVar()
        const mesoH0 = tslFbm3Grad(mesoP, mesoGx, mesoGy).toVar()
        const mesoHx = tslFbm3Grad(mesoP.add(vec2(MACRO_RELIEF_STEP_M * MACRO_RELIEF_FREQ * 3.7, 0.0)), mesoGx, mesoGy)
        const mesoHz = tslFbm3Grad(mesoP.add(vec2(0.0, MACRO_RELIEF_STEP_M * MACRO_RELIEF_FREQ * 3.7)), mesoGx, mesoGy)
        macroTilt.assign(
          vec3(macroH0.sub(macroHx), float(0.0), macroH0.sub(macroHz))
            .mul(MACRO_RELIEF_GAIN)
            .add(vec3(mesoH0.sub(mesoHx), float(0.0), mesoH0.sub(mesoHz)).mul(MACRO_RELIEF_GAIN * 0.35))
            .mul(macroTiltW)
        )
      })
      const farWorld = normalWorld.add(macroTilt).add(arcticDeltaN.mul(arcticWN).mul(0.55)).normalize().toVar()
      if (meadowScan && meadowWide) {
        const grassN = mix(meadowScan.normalTS, meadowWide.normalTS, wideMix)
        const scanN = soilNormalTS ? mix(grassN, soilNormalTS, soilPatch.mul(float(1.0).sub(wideMix)).mul(0.7)).normalize() : grassN
        farWorld.assign(mix(farWorld, planarXzNormalWorld(scanN, farWorld, float(1.0)), midFar.mul(farReliefFade).mul(planarNMask).mul(float(1.0).sub(snowM)).mul(float(1.0).sub(arcticWN)).mul(0.78)).normalize())
      }
      const farView = transformNormalByViewMatrix(farWorld, cameraViewMatrix).normalize().toVar()
      // Attenuate high-frequency normal perturbation smoothly across Ring 1/2 to eliminate grazing-angle terrain shimmer
      const normalBlend = mix(float(0.76), float(0.38), farContinuity)
      const terrainNormalView = mix(farView, perturbedView, normalBlend).normalize().toVar()
      const smoothRoadView = transformNormalByViewMatrix(normalWorld, cameraViewMatrix).normalize()
      return mix(terrainNormalView, smoothRoadView, roadAsphaltMask.mul(0.82)).normalize()
    })()

    // Snow sastrugi sparkle micro-roughness + anti-plastic matte botanical soil/grass floor (>= 0.86 when dry!)
    mat.roughnessNode = Fn(() => {
      const snowM = snowMask.toVar()
      const wetM = rainSurfaceWet.toVar()
      const snowSparkleRough = mix(float(0.66), float(0.86), snowSample.r.mul(0.55).add(detailNoise.mul(0.45)))
      const duffRoughProc = mix(float(0.99), float(0.95), smoothstep(float(0.52), float(0.84), midNoise))
      const duffRough = duffNrSample ? mix(duffRoughProc, duffNrSample.a.max(float(0.95)), float(0.55)) : duffRoughProc
      const rough = mix(duffRough, float(0.32), marshWeight.mul(0.72)).toVar()
      if (nearScan) rough.assign(mix(rough, nearScan.roughness.max(float(0.96)), nearFade))
      rough.assign(mix(rough, snowSparkleRough, snowM))
      rough.assign(mix(rough, triGraniteRough.max(float(0.80)), cliffMask))
      rough.assign(mix(rough, float(0.22), wetM.mul(0.84)))
      const farMatte = smoothstep(float(220.0), float(750.0), camDist).mul(float(1.0).sub(wetM))
      rough.assign(mix(rough, paddy.roughness, paddyMask))
      // Arctic micro-roughness separation (zero extra LUT fetches — reads shared cache!)
      const naWR = northAtlanticWShared.toVar()
      const arcticWR = arcticWShared.mul(float(1.0).sub(naWR)).toVar()
      const arcticRough = buildArcticTerrainRoughness({
        cache: arcticCache,
        uWetness: this.uWetness,
        snowScanR: snowSample.r,
        detailNoise
      })
      rough.assign(mix(rough, arcticRough, arcticWR))
      const caWR = this.uCanadianArctic.mul(float(1.0).sub(naWR)).toVar()
      const baffinRough = buildBaffinTerrainRoughness({
        cache: arcticCache,
        slope,
        worldY,
        uWaterY: this.uWaterY,
        uWaterActive: this.uWaterActive,
        uWetness: this.uWetness,
        snowScanR: snowSample.r,
        detailNoise
      })
      rough.assign(mix(rough, baffinRough, caWR))
      const naRough = buildNorthAtlanticTerrainRoughness({
        uIcelandVolcanic: this.uIcelandVolcanic,
        uAtlanticMoorland: this.uAtlanticMoorland,
        slope,
        worldY,
        detailN: detailNoise,
        ridges: rockRidges,
        snowHeightBlend: snowM,
        uWetness: this.uWetness,
        uWaterY: this.uWaterY,
        uWaterActive: this.uWaterActive
      })
      rough.assign(mix(rough, naRough, naWR))
      rough.assign(mix(rough, float(0.98), farMatte.mul(float(1.0).sub(arcticWR.mul(0.75)))))
      const shore = shoreGround(vec3(0.0, 0.0, 0.0), float(1), slope)
      const arcticShoreSuppressR = arcticWR.mul(smoothstep(float(-0.15), float(0.55), worldY.sub(this.uWaterY))).toVar()
      rough.assign(mix(rough, shore.roughness, shore.share.mul(float(1.0).sub(arcticShoreSuppressR))))
      const roadSplatRough = mix(float(0.88), float(0.24), wetM.mul(0.85))
      rough.assign(mix(rough, roadSplatRough, roadAsphaltMask))
      return rough
    })()

    mat.emissiveNode = trainWindowSpillNode(8.5, 0.34)

    return mat
  }

  /** Clip the open sheet inside armoured subsea portal trenches (Davis Strait & Hudson Strait) without changing the shared water shader. */
  private updateTrench(s: number, m: number): void {
    let a: THREE.Vector3 | null = null
    let b: THREE.Vector3 | null = null
    let halfAlong = (VAULT + 130) / 2 + 1
    let halfAcross = 10
    const centre = (atS: number) => {
      const p = this.spline.sampleLocal(atS)
      return p.pos.clone().addScaledVector(p.flatRight, DOUBLE_TRACK_CENTER_LAT_M)
    }
    const side = m < borderM ? -1 : 1
    const mouth = borderM + side * davisHalfBore(side)
    const portal = mouth + side * VAULT
    if (Math.abs(m - portal) <= 4000) {
      a = centre(s - m + mouth)
      b = centre(s - m + portal + side * 130)
    } else {
      const { leg, localS } = getLegAtDistance(s)
      if (leg.fromStationId === 'quaqtaq-portal' && leg.tunnelRangeInLeg) {
        const [p0, p1] = leg.tunnelRangeInLeg
        const near0 = Math.abs(localS - p0) <= 3200
        const near1 = Math.abs(localS - p1) <= 3200
        if (near0 || near1) {
          const p = near0 ? p0 : p1
          const into = near0 ? 1 : -1
          // Span the full above-water dive throat inside the armoured granite mole (p-25..p+1250 m)
          // so sea level y=0 never slices through the bore between the portal and belowSubsea cutoff.
          a = centre(s - localS + p - into * 25)
          b = centre(s - localS + p + into * 1250)
          halfAlong = 640
          halfAcross = 9.5
        }
      }
    }
    if (!a || !b) {
      if (this.openWater) this.waterMesh.material = this.openWater
      return
    }
    if (!this.trenchWater) {
      this.openWater = this.waterMesh.material
      const mat = this.trenchWater = (this.openWater as THREE.MeshBasicNodeMaterial).clone()
      const rel = positionWorld.xz.sub(this.trench.xy)
      const along = rel.dot(this.trench.zw)
      const across = rel.x.mul(this.trench.w).sub(rel.y.mul(this.trench.z))
      // Clip the open water inside the armoured portal vault and descending ramp throat.
      mat.maskNode = abs(along).greaterThan(this.trenchHalf.x).or(abs(across).greaterThan(this.trenchHalf.y))
    }
    this.waterMesh.material = this.trenchWater
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1
    this.trench.value.set((a.x + b.x) / 2, (a.z + b.z) / 2, (b.x - a.x) / length, (b.z - a.z) / length)
    this.trenchHalf.value.set(halfAlong, halfAcross)
  }

  private createWaterMesh(): THREE.Mesh {
    const mesh = waterMesh(openWaterGeometry(5400), 'lake', 'FjordWaterPlane')
    mesh.frustumCulled = false
    return mesh
  }

  /** All land and all water that the shore map draws from above. */
  private shoreSources(): { land: THREE.Mesh[]; water: THREE.Mesh[] } {
    const { ring1, ring2 } = this.concentricTerrain, land = [this.pooledTerrainMesh, ring1.mesh, ring2.mesh], water: THREE.Mesh[] = []
    for (const o of this.armsGroup.children) if (o instanceof THREE.Mesh) land.push(o)
    ;(this.group.parent ?? this.group).traverseVisible((o) => { if (o.userData.water) water.push(o as THREE.Mesh) })
    return { land, water }
  }

  /** Call before the scene is drawn. */
  public updateShoreMap(renderer: THREE.WebGPURenderer): void {
    this.shoreMap.update(renderer, this.shoreFocus, this.spline.originOffset, this.shoreFocus.y)
  }

  public applyOriginShift(delta: THREE.Vector3): void {
    for (const chunk of this.chunks.values()) {
      chunk.group.position.sub(delta)
    }
    this.pooledPropsGroup.position.sub(delta)
    this.lineTracks.place()
    for (const arm of this.armsGroup.children) arm.position.sub(delta)
    // Shift pooled Ring 0 terrain vertices & cached spline samples in-place so
    // `canSlidePlusOne` stays TRUE across every 400 m floating-origin recenter
    const tPosAttr = this.pooledTerrainMesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const tArr = tPosAttr.array as Float32Array
    const dx = delta.x
    const dz = delta.z
    if (Math.hypot(dx, dz) >= 2000 && Number.isFinite(this.lastCenterChunk)) {
      // A multi-km jump/rebase delta would cast pooled Ring 0 vertices far off-origin in float32
      // (leaving Ring 1's inner sawtooth mask exposed as sky/void). Rebuild Ring 0 cleanly at the new origin.
      this.lastPooledMinChunk = Number.NaN
      this.cachedCorridorSamples = []
      this.rebuildPooledTerrainOnly(this.lastCenterChunk)
    } else {
      for (let i = 0; i < tArr.length; i += 3) {
        tArr[i] -= dx
        tArr[i + 2] -= dz
      }
      tPosAttr.needsUpdate = true
      for (let i = 0; i < this.cachedCorridorSamples.length; i++) {
        this.cachedCorridorSamples[i].pos.sub(delta)
      }
    }
    this.pooledTerrainGroup.position.set(0, 0, 0)
    this.shoreFocus.sub(delta)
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
    return past > -2.6 && past < FORK_FENCE_GAP_M
  }

  /** The terminal model of Boston South holds the tracks beside the line up to the end of its throat. */
  private secondTrackInModel(s: number): boolean {
    if (!this.spline.bostonDeparture) return s % GLOBAL_LOOP_LENGTH_M > THROAT_S - TERMINAL_MARGIN_M && s % GLOBAL_LOOP_LENGTH_M < SOUTH_S + 3_000
    return !this.spline.portland || s > THROAT_S - TERMINAL_MARGIN_M
  }

  private outsideBostonRail(s: number): boolean {
    const route = this.spline.portland
    if (!this.spline.bostonDeparture) return s % GLOBAL_LOOP_LENGTH_M > THROAT_S && s % GLOBAL_LOOP_LENGTH_M < SOUTH_S + 3_000
    return route ? route.railExtent(s) !== s : s > THROAT_S
  }

  public setHeroStationBinder(binder: ((id: string, heroRoot: THREE.Object3D) => () => void) | null): void {
    this.heroStationBinder = binder
    this.stationSurroundings?.setHeroBinder(binder)
  }

  public setExternalHeroPoolBinder(
    onSet: (entry: ExternalHeroPoolRegistration) => void,
    onClear: (stationId: string) => void
  ): void {
    this.externalHeroPoolBinder = { onSet, onClear }
    this.northAtlanticStations?.setPoolCallbacks(onSet, onClear)
  }

  private nearNorthAtlanticHeroStop(s: number): boolean {
    for (const stopS of this.northAtlanticStopS) {
      const d = s - stopS
      const wrapped = d - Math.round(d / GLOBAL_LOOP_LENGTH_M) * GLOBAL_LOOP_LENGTH_M
      if (Math.abs(wrapped) <= 5_000) return true
    }
    return false
  }

  private updateNorthAtlanticStations(trainS: number, daylightFactor: number): void {
    if (!this.assets || this.northAtlanticStopS.length === 0) return
    if (this.northAtlanticStations) {
      this.northAtlanticStations.update(this.spline, trainS, daylightFactor)
      return
    }
    if (this.northAtlanticStationsLoading || !this.nearNorthAtlanticHeroStop(trainS)) return
    this.northAtlanticStationsLoading = true
    void import('./northAtlantic/NorthAtlanticStationStreamer')
      .then((m) => {
        this.northAtlanticStationsLoading = false
        if (this.disposed || !this.assets) return
        const streamer = new m.NorthAtlanticStationStreamer(this.assets)
        if (this.externalHeroPoolBinder) {
          streamer.setPoolCallbacks(this.externalHeroPoolBinder.onSet, this.externalHeroPoolBinder.onClear)
        }
        this.northAtlanticStations = streamer
        this.group.add(streamer.group)
        if (Number.isFinite(this.lastStreamerTrainS)) {
          streamer.update(this.spline, this.lastStreamerTrainS, this.uDaylight.value)
        }
      })
      .catch((err) => {
        this.northAtlanticStationsLoading = false
        console.warn('NorthAtlanticStationStreamer unavailable', err)
      })
  }

  public isBranchStationReady(packId: string): boolean {
    return this.portlandStations.isStationReady(packId)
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
    const near = nearestStationKit(trainS, STATION_KIT_LOAD_M)
    return near && stationKitInActiveRange(near.id, near.stopS, trainS, STATION_KIT_LOAD_M)
      ? { pending: true, progress: 0 }
      : { pending: false, progress: 1 }
  }

  /** True while a scenery chunk (station kit, water towns, horizon bands, or nearby regional hero GLB) is still being fetched. */
  public sceneryChunksLoading(): boolean {
    const naLoading =
      this.northAtlanticStationsLoading ||
      (Number.isFinite(this.lastStreamerTrainS) && (this.northAtlanticStations?.isLoadingNear(this.lastStreamerTrainS) ?? false))
    return this.stationSurroundingsLoading || this.waterTownsLoading || this.horizonBandsLoading || naLoading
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
    stationPacksIfReady()?.update(trainS, speedMs, this.spline.heading)
    this.portlandStations.update(this.group, this.spline, this.heroStationBinder, trainS)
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
              ? this.spline.portland.leg === 'west' && k.id === 'boston-south'
              : true),
            undefined,
            undefined,
            this.heroStationBinder,
            undefined,
            undefined,
            (tex) => this.releaseTerrainRoadSplat(tex),
            undefined, undefined,
            { assets: this.assets, secondElsewhere: s => this.secondTrackInModel(s) }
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
          this.waterTowns = new m.WaterTownSystem(this.unifiedSurface, this.spline, this.uDaylight)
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
      sm.dryConcreteMat,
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
      temperatureC?: number
      cloudCover?: number
      auroraVisibility?: number
      cabinLampsOn?: boolean
      cabinPowerFactor?: number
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
    this.uDavisTundra.value = davisTundra(trainS)
    this.uSnowLineM.value = atmosphereInfo.snowLineM ?? 4000
    this.uFreshSnow.value = Math.max(0, liveSnow - (atmosphereInfo.seasonSnow ?? liveSnow))
    this.uWetness.value = uTrackWet.value = liveWetness
    computeCloudShadowOffset(elapsed, this.uCloudShadowOffset.value)
    this.uCloudShadowStrength.value = computeCloudShadowStrength({
      daylightFactor: atmosphereInfo.daylightFactor,
      sunElev: atmosphereInfo.sunDir.y,
      wetness: liveWetness,
      mistFactor: this.horizonAtmosphere?.mist.value ?? 0,
      freshSnow: this.uFreshSnow.value,
      cloudCover: atmosphereInfo.cloudCover
    })
    const primaryTundra = biomeNow.primary.treeDensity === 0 ? 1 : 0
    const secondaryTundra = biomeNow.secondary.treeDensity === 0 ? 1 : 0
    this.uTundra.value = primaryTundra + (secondaryTundra - primaryTundra) * biomeNow.blend
    const naWeights = northAtlanticBiomeWeights(biomeNow.primary.stationId, biomeNow.secondary.stationId, biomeNow.blend)
    this.uIcelandVolcanic.value = naWeights.iceland
    this.uAtlanticMoorland.value = naWeights.moorland
    this.uCanadianArctic.value = canadianArcticWeight(biomeNow.primary.stationId, biomeNow.secondary.stationId, biomeNow.blend)
    // Seasonally modulate sea/river ice from live temperature so summer Arctic waterways
    // (Koksoak, Ungava Bay, Hudson Strait, Baffin fjords) render as open pelagic water
    // instead of static ice camo, while freezing naturally in winter.
    const tempC = atmosphereInfo.temperatureC
    const seasonalFreeze = typeof tempC === 'number' ? THREE.MathUtils.smoothstep(2 - tempC, 0, 6) : 1
    const liveFrozen = biomeNow.frozenLake * seasonalFreeze
    this.uFrozenLake.value = liveFrozen
    this.lastStreamerTrainS = trainS
    this.lastRegionWeights = updateRegionPaletteUniforms(trainS)
    this.regionAssets?.update(trainS)
    this.davis?.update(this.spline, trainS)
    this.updateNorthAtlanticStations(trainS, atmosphereInfo.daylightFactor)
    this.ukLanding?.update(this.spline, trainS)
    if (this.assets && this.regionAssets && (!Number.isFinite(this.lastRegionModelCheckS) || Math.abs(trainS - this.lastRegionModelCheckS) >= 500)) {
      this.lastRegionModelCheckS = trainS
      for (const regionId of this.regionAssets.getStats().wantedRegions) {
        const keys = regionModelKeys(regionId)
        if (keys.length > 0 && !this.assets.hasModels(keys)) {
          void this.assets.loadModels(keys)
        }
      }
    }

    const tUpdateStart = performance.now()
    this.lastTimings.lineTracksMs = 0
    this.lastTimings.shoreDressingMs = 0
    this.lastTimings.stationSurroundingsMs = 0
    this.lastTimings.cragPackMs = 0
    this.lastTimings.miscMs = 0
    // Live train carriage position & direction for dusk/night/rain/tunnel golden window light spill onto viaduct parapet & rails!
    const trainSmp = this.spline.sampleLocal(trainS)
    this.uElevDatumM.value = (atmosphereInfo.trackElevationM ?? 0) - trainSmp.pos.y
    this.updateRegionKits(trainS)
    const tSurr0 = performance.now()
    this.updateStationSurroundings(trainS, elapsed, atmosphereInfo.cameraPos ?? null, atmosphereInfo.speedMs ?? 0, atmosphereInfo.camera)
    this.lastTimings.stationSurroundingsMs = performance.now() - tSurr0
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
    const spillPowerScale = THREE.MathUtils.lerp(0.18, 1.0, THREE.MathUtils.clamp(atmosphereInfo.cabinPowerFactor ?? 1, 0, 1))
    this.uTrainSpill.value = (atmosphereInfo.cabinLampsOn === false ? 0.08 : spillPowerScale) * duskSpill * wetSpillBoost
    this.uTrainSpillShiftM.value = !this.spline.bostonDeparture && isConsistReversedAtS(trainS) ? -2 * CARRIAGE_PITCH_M : 0

    // Update Concentric Outer Terrain Rings (Ring 1 ±1,600m + Ring 2 ±5,200m) FIRST so UnifiedWorldSurface bounds stay exact!
    const t0 = performance.now()
    const centerChunkNow = Math.floor(trainS / CHUNK_LENGTH_M)
    if (this.spline.heading !== this.windowHeading) {
      this.windowHeading = this.spline.heading
      this.lastCenterChunk = Number.NaN
    }
    const armsChanged = this.prepareArms(centerChunkNow, false)
    if (armsChanged || centerChunkNow !== this.lastCenterChunk) {
      this.placeArmLand(centerChunkNow, trainSmp.worldPos)
      this.liveRibbonEndS = this.ribbonEndS(centerChunkNow)
    }
    const ring0MinS = (centerChunkNow - this.ring0Back) * CHUNK_LENGTH_M
    const ring0MaxS = Math.min((centerChunkNow + this.ring0Ahead + 1) * CHUNK_LENGTH_M, this.liveRibbonEndS)
    const terrainVersion = stationKitTerrainVersion()
    const portlandVer = portlandCrossingsVersion()
    if (
      (terrainVersion !== this.lastKitTerrainVersion && this.lateTerrainIntersectsRings()) ||
      (portlandVer !== this.lastPortlandCrossingsVersion && Boolean(this.spline.portland))
    ) {
      this.rebuildAround(trainS, atmosphereInfo.camera)
    } else if (!this.rebuild) {
      this.lastKitTerrainVersion = terrainVersion
      this.lastPortlandCrossingsVersion = portlandVer
      this.concentricTerrain.update(trainS, trainSmp.worldPos, ring0MinS, ring0MaxS)
    }
    if (this.stationSurroundings) this.stationSurroundings.held = this.rebuild !== null
    if (this.rebuild) {
      if (!this.stationSurroundingsLoading && !this.stationSurroundings?.sourceFramePending(trainS)) {
        this.rebuild.done++
        if (runSteps(this.rebuild.steps, LOADING_SLICE_MS)) this.rebuild = null
      }
      return
    }
    const t1 = performance.now()

    // Update Overland-grade 3-tier Forest LOD & Streaming Near-Field Ground Cover Ring
    highView.on = Boolean(atmosphereInfo.shadowPolicy?.nearestM)
    this.forestLod.fromAboveM = highView.on ? atmosphereInfo.shadowPolicy!.maxFarM : 0
    this.forestLod.update(
      trainS,
      elapsed,
      liveSnow,
      atmosphereInfo.focusPos,
      atmosphereInfo.skyHorizon,
      atmosphereInfo.sunDir,
      atmosphereInfo.sunColor,
      atmosphereInfo.daylightFactor,
      atmosphereInfo.camera,
      this.covered ? LOADING_SLICE_MS / 2 : undefined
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
    const tLine0 = performance.now()
    this.lineTracks.step(this.covered ? LOADING_SLICE_MS / 3 : liveMs(LINE_TRACK_MS))
    this.lastTimings.lineTracksMs = performance.now() - tLine0

    // Never over the lower land that is still in view.
    const waterY = Math.min(evaluateSurveyLift(trainS), evaluateSurveyLift(trainS - WATER_VIEW_M), evaluateSurveyLift(trainS + WATER_VIEW_M))
    this.shoreFocus.copy(atmosphereInfo.focusPos)
    const tShore0 = performance.now()
    if (!this.spline.bostonDeparture) this.shoreDressing.update(trainS, `${this.spline.getAnchorS()}:${this.spline.getRebaseVersion()}`, this.spline.originOffset)
    this.lastTimings.shoreDressingMs = performance.now() - tShore0
    const snapWaterX = Math.round(atmosphereInfo.focusPos.x / 16) * 16
    const snapWaterZ = Math.round(atmosphereInfo.focusPos.z / 16) * 16
    this.waterMesh.position.set(snapWaterX, waterY, snapWaterZ)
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
    let activeMeasuredLake = false
    if (lake === undefined) {
      this.waterMesh.visible = maxCoastRiverMarsh > 0.06 && !isBelowWaterPlane(trainS)
      this.uWaterActive.value = THREE.MathUtils.clamp(maxCoastRiverMarsh * 1.4, 0, 1)
    } else if (lake === null) {
      const prevLake = legLakeOverStop(trainS - 60)
      const nextLake = legLakeOverStop(trainS + 60)
      if (typeof prevLake === 'number' && typeof nextLake === 'number') {
        activeMeasuredLake = true
        this.waterMesh.visible = true
        this.waterMesh.position.y = evaluateElevation(legScapeStopS(trainS + 60)) + nextLake
        this.uWaterActive.value = 1
      } else {
        this.waterMesh.visible = false
        this.waterMesh.position.y = waterY
        this.uWaterActive.value = 0
      }
    } else {
      activeMeasuredLake = true
      const seaY = evaluateElevation(legScapeStopS(trainS)) + lake
      const belowSubsea = evaluateElevation(trainS) < seaY - 3.5 && this.spline.sampleLocal(trainS).tunnelStyle === 'subsea'
      this.waterMesh.visible = !belowSubsea
      this.waterMesh.position.y = seaY
      this.uWaterActive.value = belowSubsea ? 0 : 1
    }
    const davisM = davisMetres(trainS)
    if (davisM >= 0 && davisM <= davisLength) {
      this.waterMesh.visible = true
      this.waterMesh.position.y = 0
      this.uWaterActive.value = 1
    }
    this.updateTrench(trainS, davisM)
    this.uWaterY.value = this.waterMesh.position.y
    const measured = legLineAt(trainS, 1)?.line, kind: WaterKind = activeMeasuredLake
      ? measuredLineWaterKind(measured)
      : wLeft.marsh > Math.max(0.14, wLeft.coast, wLeft.riverForest) ? 'still' : wLeft.riverForest > wLeft.coast ? 'river' : 'sea'
    this.waterMesh.userData.water = WATER_LOOKS[kind]
    const arcticShore = Math.max(this.uDavisTundra.value, this.uTundra.value)
    const shoreSandTarget = (measured ? (kind === 'sea' ? 1 : kind === 'lake' ? 0.35 : 0) : THREE.MathUtils.clamp(wLeft.coast * 1.3, 0, 0.7) * (1 - liveSnow)) * (1 - arcticShore)
    uShoreSand.value = THREE.MathUtils.damp(uShoreSand.value, shoreSandTarget, 0.4, SHORE_STEP_S)
    const fx = this.uTrainForward.value.x
    const fz = this.uTrainForward.value.z
    const fLen = Math.hypot(fx, fz) || 1
    WATER_ENV.uRiverFlow.value.set((fx / fLen) * 1.35, (fz / fLen) * 1.35)
    setWaterWeather({
      elapsed,
      sunDir: atmosphereInfo.sunDir,
      skyHorizon: atmosphereInfo.skyHorizon,
      skyZenith: atmosphereInfo.skyZenith,
      sunColor: atmosphereInfo.sunColor,
      daylight: atmosphereInfo.daylightFactor,
      wetness: liveWetness,
      cloudCover: atmosphereInfo.cloudCover ?? 0,
      mist: this.horizonAtmosphere?.mist.value ?? 0,
      frozen: liveFrozen,
      aurora: atmosphereInfo.auroraVisibility ?? 0
    })
    WATER_ENV.uBank.value
      .copy(BANK_GREEN)
      .lerp(BANK_BARE, SEASON_UNIFORMS.uDormant.value * 0.75)
      .lerp(BANK_ARCTIC_SLATE, arcticShore)
      .lerp(BANK_SNOW, liveSnow * 0.7)
    WATER_ENV.uBridgeCentre.value.copy(this.uTrainCenter.value)
    WATER_ENV.uBridgeAlong.value.copy(this.uTrainForward.value)
    WATER_ENV.uBridge.value = this.uBridgeShadowActive.value

    // Animate crossings (framerate-independent 1 - exp(-4.5 * dt)), lighthouse beacons, and enforce < 150m shadow-caster culling
    const dt =
      this.lastUpdateElapsed >= 0
        ? Math.min(0.1, Math.max(0.001, elapsed - this.lastUpdateElapsed))
        : 1 / 60
    this.lastUpdateElapsed = elapsed
    if (this.horizonBands && atmosphereInfo.cameraPos) {
      const naHorizonWeight = Math.min(1, this.uIcelandVolcanic.value + this.uAtlanticMoorland.value)
      this.horizonBands.update(trainS, atmosphereInfo.cameraPos, dt, liveSnow, {
        snowLineM: this.uSnowLineM.value,
        trackElevationM: atmosphereInfo.trackElevationM ?? 0,
        elevDatumM: this.uElevDatumM.value,
        freshSnow: this.uFreshSnow.value,
        arcticFactor: Math.max(this.uDavisTundra.value, this.uTundra.value) * (1 - naHorizonWeight)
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
        const active = isLevelCrossingActiveForConsist(trainS, cr.s, this.spline.heading)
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


    const centerChunk = Math.floor(trainS / CHUNK_LENGTH_M)
    if (centerChunk !== this.lastCenterChunk) {
      const tChunk0 = performance.now()
      this.lastCenterChunk = centerChunk

      const minChunk = centerChunk - this.chunksBack
      const maxChunk = centerChunk + this.chunksAhead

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
        this.moveLineTracks(centerChunk)
        // Stage 0 (this frame): Ring 0 terrain +1 sliding-window update
        this.rebuildPooledTerrainOnly(centerChunk)
        // Amortize instanced props (Stage 3) and new chunk builds (Stage 4)!
        this.pendingCorridorStage = 3
        this.pendingCorridorMeta = {
          centerChunk,
          minChunk,
          maxChunk,
          landmarksChanged,
          pendingBuildChunks
        }
      }
      this.lastTimings.chunkRebuildMs = performance.now() - tChunk0
    } else if (this.pendingCorridorStage === 3 && this.pendingCorridorMeta) {
      // Stage 3: show the masts, fences, crags and trackside of the new window
      const tChunk0 = performance.now()
      const meta = this.pendingCorridorMeta
      this.moveProps(meta.centerChunk, atmosphereInfo.camera)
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
    } else if (atmosphereInfo.camera) {
      atmosphereInfo.camera.getWorldDirection(this.tmpCragCamDir)
      if (
        this.cragsNeedRepack ||
        atmosphereInfo.camera.position.distanceToSquared(this.lastCragCamPos) > 9.0 ||
        this.tmpCragCamDir.dot(this.lastCragCamDir) < 0.9985
      ) {
        const tCrag0 = performance.now()
        this.packVisibleCrags(atmosphereInfo.camera)
        this.lastTimings.cragPackMs = performance.now() - tCrag0
      }
    }
    if (this.pendingCorridorStage !== 3) {
      const tProps0 = performance.now()
      this.stepProps(trainS, atmosphereInfo.speedMs ?? 0, tProps0 - tUpdateStart, atmosphereInfo.camera)
      this.lastTimings.chunkRebuildMs += performance.now() - tProps0
    }
    this.lastTimings.miscMs = Math.max(
      0,
      performance.now() -
        tUpdateStart -
        this.lastTimings.concentricTerrainMs -
        this.lastTimings.forestLodMs -
        this.lastTimings.groundCoverMs -
        this.lastTimings.chunkRebuildMs -
        this.lastTimings.lineTracksMs -
        this.lastTimings.shoreDressingMs -
        this.lastTimings.stationSurroundingsMs -
        this.lastTimings.cragPackMs
    )
  }

  private updateSettlementVisibility(chunk: StreamedChunk, dChunk: number, camera?: THREE.Camera): void {
    if (!chunk.settlementClusters.length) return
    const rearRange = 320
    let visible = dChunk >= -rearRange && dChunk <= 680
    // A trailing window can still face a block the train reference has already passed.
    if (dChunk < -rearRange && camera) {
      const origin = this.spline.originOffset
      const dx = camera.position.x + origin.x - chunk.midWorldPos.x
      const dz = camera.position.z + origin.z - chunk.midWorldPos.z
      visible = dx * dx + dz * dz <= rearRange * rearRange
    }
    for (const cluster of chunk.settlementClusters) cluster.visible = visible
  }

  /** Behind the loading cover the land is built a slice per frame. Without the cover nobody may see it half done. */
  private covered = false
  private rebuild: { steps: Steps; done: number } | null = null

  public setCovered(on: boolean): void {
    if (this.covered === on) return
    this.covered = on
    if (on || !this.rebuild) return
    finishSteps(this.rebuild.steps)
    this.rebuild = null
  }

  /** Work that a rider would still see arrive after the cover lifts. */
  public sceneryPending(): boolean {
    return this.rebuild !== null || this.pendingCorridorStage !== 0 || (this.props !== null && this.props.centerChunk === this.lastCenterChunk) || this.forestLod.pending || this.groundCover.pending ||
      this.lineTracks.pending || Boolean(this.stationSurroundings?.towns.pending || this.stationSurroundings?.northTowns.pending)
  }

  /** What is done so far: `land` and `towns` rise from 0 to 1, `work` changes with every piece of land, trees or houses. */
  public sceneryProgress(): { land: number; towns: number; work: string } {
    const s = this.stationSurroundings
    return {
      land: this.rebuild ? 1 - Math.exp(-this.rebuild.done / 60) : 1,
      towns: s ? townShare([s.towns, s.northTowns]) : 0,
      work: `${this.rebuild?.done ?? '-'}:${this.forestLod.stepsDone}:${s ? s.towns.stepsDone + s.northTowns.stepsDone : 0}`
    }
  }

  /** At start-up, before the first frame: whole when the promise resolves, but never one long task. */
  public async firstBuild(trainS: number, stopped: () => boolean): Promise<void> {
    const steps = this.rebuildSteps(trainS)
    while (!stopped() && !runSteps(steps, LOADING_SLICE_MS)) await breathe()
  }

  public rebuildAround(trainS: number, camera?: THREE.Camera): void {
    const steps = this.rebuildSteps(trainS, camera)
    if (!this.covered) {
      this.rebuild = null
      finishSteps(steps)
      return
    }
    // The first step sets the bounds that the camera and the platforms read.
    steps.next()
    this.rebuild = { steps, done: 0 }
    if (this.stationSurroundings) this.stationSurroundings.held = true
  }

  private *rebuildSteps(trainS: number, camera?: THREE.Camera): Steps {
    this.stationSurroundings?.dropUnlessNear(trainS)
    for (const chunk of this.chunks.values()) {
      this.chunksGroup.remove(chunk.group)
      this.disposeChunkUniqueGeometry(chunk.group)
    }
    this.chunks.clear()
    this.cragChunkCache.clear()
    this.lastPooledMinChunk = Number.NaN
    this.cachedCorridorSamples.length = 0
    this.windowHeading = this.spline.heading
    this.pendingCorridorStage = 0
    this.pendingCorridorMeta = null

    const centerChunk = Math.floor(trainS / CHUNK_LENGTH_M)
    this.lastCenterChunk = centerChunk
    const minChunk = centerChunk - this.chunksBack
    const maxChunk = centerChunk + this.chunksAhead
    const ring0MinS = (centerChunk - this.ring0Back) * CHUNK_LENGTH_M
    const focusSmp = this.spline.sampleLocal(trainS)
    this.unifiedSurface.ensureCacheAround(trainS)
    this.prepareArms(centerChunk, true)
    this.placeArmLand(centerChunk, focusSmp.worldPos)
    this.liveRibbonEndS = this.ribbonEndS(centerChunk)
    const ring0MaxS = Math.min((centerChunk + this.ring0Ahead + 1) * CHUNK_LENGTH_M, this.liveRibbonEndS)

    // Sync UnifiedWorldSurface & Concentric Rings FIRST so Ring 0, ForestLod & GroundCover share exact bounds!
    this.lastKitTerrainVersion = stationKitTerrainVersion()
    this.lastPortlandCrossingsVersion = portlandCrossingsVersion()
    yield* this.concentricTerrain.rebuildSteps(trainS, focusSmp.worldPos, ring0MinS, ring0MaxS)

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
      yield
    }

    void this.asyncCompile?.(this.chunksGroup, true)
    this.rebuildPooledCorridorProps(centerChunk, camera)

    yield
    yield* this.forestLod.rebuildSteps(trainS, focusSmp.pos, camera)
    yield* this.groundCover.rebuildSteps(trainS, focusSmp.pos, camera)
    this.onChunksChanged?.()
  }

  public getActiveChunkCount(): number {
    return this.chunks.size
  }

  /**
   * Populate all global pooled corridor `InstancedMesh`es (sleepers, catenary masts, snow fences,
   * sculpted Blender granite crags A/B) in ONE clean pass whenever the chunk window steps!
   */
  private rebuildPooledCorridorProps(
    centerChunk: number,
    camera?: THREE.Camera
  ): void {
    this.rebuildPooledInstancesOnly(centerChunk, camera)
    this.rebuildPooledTerrainOnly(centerChunk)
    this.moveLineTracks(centerChunk)
    this.lineTracks.finish()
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
    this.armForkS = null
    this.armKitTerrainVersion = -1
    this.armPortlandCrossingsVersion = -1
  }

  /** Builds the arms a part at a time, long before the train reaches the switch. */
  private prepareArms(centerChunk: number, atOnce: boolean): boolean {
    const route = this.spline.portland, past = route ? Math.abs(centerChunk * CHUNK_LENGTH_M - route.forkS) : Infinity
    let changed = false
    if (!route || past > ARM_BUILD_M) {
      if (this.arms.length && (!route || this.armForkS !== route.forkS || past > ARM_BUILD_M + 1_000)) {
        this.dropArms()
        changed = true
      }
      return changed
    }
    const kitVer = stationKitTerrainVersion()
    const portlandVer = portlandCrossingsVersion()
    if (
      this.arms.length &&
      (this.armForkS !== route.forkS ||
        this.armKitTerrainVersion !== kitVer ||
        this.armPortlandCrossingsVersion !== portlandVer)
    ) {
      this.dropArms()
      changed = true
    }
    while (this.arms.length < 2) {
      if (this.arms.length === 0) {
        this.armForkS = route.forkS
        this.armKitTerrainVersion = kitVer
        this.armPortlandCrossingsVersion = portlandVer
      }
      this.arms.push(this.buildArm(route, this.arms.length ? 'north' : 'west'))
      changed = true
      if (this.arms.length === 2) {
        this.keepGrassOffArms(route.forkS)
        void this.asyncCompile?.(this.armsGroup)
      }
      if (!atOnce) return changed
    }
    return changed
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
      const land = this.allocatePooledTerrainMesh(ARM_ROWS)
      this.updatePooledTerrainGeometry(rows, 0, land)
      const arm: ForkArm = { leg, origin, land, rows: rows.map(({ s, pos }) => ({ s, x: pos.x + origin.x, z: pos.z + origin.z })) }
      land.name = `Arm_${leg}_${land.name}`
      land.visible = false
      land.position.copy(origin).sub(this.spline.originOffset)
      this.armsGroup.add(land)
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
    // At Gare du Palais there is no departing corridor past the buffers.
    // Mirroring the remaining rows back over the apron reverses their
    // winding and cancels the normals. Sample just inside the inbound
    // tangent at the cusp, in step with UnifiedWorldSurface's cache.
    const centerS = centerChunk * CHUNK_LENGTH_M
    const fold = terminusFoldNear(centerS, (this.ring0Ahead + 1) * CHUNK_LENGTH_M)
    if (fold && centerS <= fold.throatS && GLOBAL_STATIONS[fold.stationIndex1Based - 1].id === 'quebec-city' &&
        !isStationOpen(fold.stationIndex1Based)) return fold.foldS - 0.001
    return this.arms.some((arm) => arm.leg === this.spline.portland?.leg && this.armShows(arm, centerChunk)) ? this.spline.portland!.forkS : Infinity
  }

  private placeArmLand(centerChunk: number, trainPos: THREE.Vector3): void {
    const ends = this.unifiedSurface.armEndS
    ends.west = ends.north = -Infinity
    for (const arm of this.arms) {
      let rows = 0
      if (this.armShows(arm, centerChunk)) {
        while (rows < arm.rows.length && Math.max(Math.abs(arm.rows[rows].x - trainPos.x), Math.abs(arm.rows[rows].z - trainPos.z)) < ARM_LAND_REACH_M) rows++
      }
      arm.land.visible = rows > 1
      if (rows <= 1) continue
      arm.land.position.copy(arm.origin).sub(this.spline.originOffset)
      ends[arm.leg] = arm.rows[rows - 1].s
      arm.land.geometry.setDrawRange(0, (rows - 1) * (LATERAL_OFFSETS.length + 1) * 6)
    }
  }

  private rebuildPooledTerrainOnly(centerChunk: number): void {
    this.pooledTerrainGroup.position.set(0, 0, 0)
    const ring0MinChunk = centerChunk - this.ring0Back
    const canSlidePlusOne =
      ring0MinChunk === this.lastPooledMinChunk + 1 &&
      this.cachedCorridorSamples.length === POOLED_CORRIDOR_ROWS &&
      this.lastRibbonEndS === this.liveRibbonEndS
    const canSlideBack =
      ring0MinChunk === this.lastPooledMinChunk - 1 &&
      this.cachedCorridorSamples.length === POOLED_CORRIDOR_ROWS &&
      this.lastRibbonEndS === Infinity && this.liveRibbonEndS === Infinity
    this.lastRibbonEndS = this.liveRibbonEndS
    let allSamples: SplineSample[]
    if (canSlideBack) {
      allSamples = this.cachedCorridorSamples
      allSamples.copyWithin(STEPS_PER_CHUNK, 0, POOLED_CORRIDOR_ROWS - STEPS_PER_CHUNK)
      for (let i = 0; i < STEPS_PER_CHUNK; i++) allSamples[i] = this.spline.sampleCorridor(ring0MinChunk * CHUNK_LENGTH_M + i * ROW_M)
    } else if (canSlidePlusOne) {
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

    this.updatePooledTerrainGeometry(allSamples, canSlideBack ? -1 : canSlidePlusOne ? 1 : 0)
    this.lastPooledMinChunk = ring0MinChunk
  }

  private moveLineTracks(centerChunk: number): void {
    this.lineTracks.moveTo(centerChunk * CHUNK_LENGTH_M, this.arms.some((arm) => arm.leg !== this.spline.portland?.leg && this.armShows(arm, centerChunk)), this.windowHeading)
  }

  /** The legs whose track lies in a chunk, with the key of the chunk on each. */
  private legsInChunk(idx: number): { key: number; leg: Leg | null }[] {
    const route = this.spline.portland
    if (!route || (idx + 1) * CHUNK_LENGTH_M <= route.forkS) return [{ key: idx, leg: null }]
    const legs: Leg[] = this.arms.length === 2 ? ['west', 'north'] : [route.leg]
    return legs.map((leg) => ({ key: leg === 'north' ? idx + NORTH_CHUNK : idx, leg }))
  }

  private onLeg<T>(leg: Leg | null, fn: () => T): T {
    return leg && this.spline.portland ? this.spline.portland.onLeg(leg, fn) : fn()
  }

  private propsFrame(): string {
    return `${this.spline.getRebaseVersion()}:${this.spline.getFrameVersion()}:${this.spline.portland?.leg}:${this.arms.length}`
  }

  /** Roads, tracks and bridges that arrived after a build may cut its fences and lines. */
  private propsScene(): string {
    return `${trackClearanceVersion()}:${roadClearanceVersion()}:${yardGantriesVersion()}:${stationKitOverpassesVersion()}`
  }

  private startProps(centerChunk: number): void {
    const minChunk = centerChunk - this.chunksBack, maxChunk = centerChunk + this.chunksAhead
    this.props = {
      centerChunk, minChunk, frame: this.propsFrame(), scene: this.propsScene(), origin: this.spline.originOffset.clone(),
      steps: this.pooledInstanceSteps(centerChunk, minChunk, maxChunk), show: null
    }
  }

  private showProps(camera?: THREE.Camera): void {
    const job = this.props!
    job.show ??= finishSteps(job.steps)
    job.show()
    this.pooledPropsGroup.position.copy(job.origin).sub(this.spline.originOffset)
    this.shownProps = job
    this.props = null
    this.cragsNeedRepack = true
    this.packVisibleCrags(camera)
  }

  /** True if the work on hand fits the window of `centerChunk` as it is now. */
  private propsFit(centerChunk: number): boolean {
    const job = this.props
    return job !== null && job.centerChunk === centerChunk && job.minChunk === centerChunk - this.chunksBack &&
      job.frame === this.propsFrame() && (job.show !== null || job.origin.equals(this.spline.originOffset))
  }

  /** The window moved to `centerChunk`. Its props are ready as a rule: `stepProps` builds them while the train is still in the chunk before. */
  private moveProps(centerChunk: number, camera?: THREE.Camera): void {
    if (this.propsFit(centerChunk)) this.showProps(camera)
    // At a turn the same places stay in view: only the far ends of the window change places.
    else if (this.shownProps?.centerChunk === centerChunk && this.shownProps.frame === this.propsFrame()) this.startProps(centerChunk)
    else this.rebuildPooledInstancesOnly(centerChunk, camera)
  }

  private stepProps(trainS: number, speedMs: number, usedMs: number, camera?: THREE.Camera): void {
    const here = this.lastCenterChunk, shown = this.shownProps
    if (!shown || shown.centerChunk !== here) return
    const along = trainS / CHUNK_LENGTH_M - here, due = this.windowHeading > 0 ? along : 1 - along, next = here + this.windowHeading
    const scene = this.propsScene(), edgeNear = due > PROPS_EDGE_NEAR && speedMs > PROPS_MOVING_MS
    if (this.props && (!this.propsFit(this.props.centerChunk) || (this.props.scene !== scene && !edgeNear))) this.props = null
    if (!this.props) {
      const old = shown.scene !== scene || shown.minChunk !== here - this.chunksBack
      this.startProps(old && !edgeNear ? here : next)
    }
    const job = this.props!
    if (!job.show) {
      const end = performance.now() + spareMs(usedMs, due)
      do {
        const step = job.steps.next()
        if (step.done) job.show = step.value
      } while (!job.show && performance.now() < end)
    }
    if (job.show && job.centerChunk === here) this.showProps(camera)
  }

  private rebuildPooledInstancesOnly(centerChunk: number, camera?: THREE.Camera): void {
    this.startProps(centerChunk)
    this.showProps(camera)
  }

  /** Builds out of view. Nothing changes on the screen before the function that this returns is called. */
  private *pooledInstanceSteps(centerChunk: number, minChunk: number, maxChunk: number): Steps<() => void> {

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

    const fenceMinChunk = centerChunk - 6
    const fenceMaxChunk = centerChunk + 10
    const cragMinChunk = centerChunk - 7
    const cragMaxChunk = centerChunk + 11

    for (let idx = Math.max(minChunk, cragMinChunk); idx <= Math.min(maxChunk, cragMaxChunk); idx++) {
      yield
      const sStart = idx * CHUNK_LENGTH_M
      const sEnd = sStart + CHUNK_LENGTH_M
      const midSmp = this.spline.sampleLocal(sStart + CHUNK_LENGTH_M * 0.5)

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
          yield
          const s = sStart + (step / 12) * CHUNK_LENGTH_M
          if ((this.outsideBostonRail(s)) || isTerminusReturnS(s) || isSurveyedCorridor(s) || (legScapeCover(s, -60)?.built ?? 0) >= FENCE_MIN_BUILT || legLineAt(s, 1)?.line.fieldFence === false || [0, 0.5, 1].some((f) => crossingBreaksFence(s + f * SNOW_FENCE_BAY_M))) continue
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
          this.stagedFences.setMatrixAt(fenceCount++, mat)
        }
      }

      // Sculpted Blender Granite Crag Outcrops cached per chunk (only computed ONCE per chunk!)
      for (const { key, leg } of this.legsInChunk(idx)) if (!this.cragChunkCache.has(key)) {
        const items: CachedCragItem[] = []
        const candidateRocks = 22, seed = sceneryIndex(idx, CHUNK_LENGTH_M)
        const placeRock = (i: number): void => {
          const r1 = hash2D(seed * 9.31 + i * 1.37, 21.1)
          const r2 = hash2D(seed * 4.17 + i * 2.29, 33.7)
          const r3 = hash2D(seed * 6.91 + i * 0.87, 47.3)
          const r4 = hash2D(seed * 2.71 + i * 3.13, 59.9)

          const s = sStart + r1 * CHUNK_LENGTH_M
          const side = r2 < 0.5 ? -1 : 1
          const minLat = side > 0 ? 11.4 : 8.2
          const lateral = side * (minLat + Math.pow(r3, 1.32) * 125.0)

          if (r4 >= sampleRegionScalar(sampleRegionWeights(s, lateral), 'rockDensityScale')) return
          if ((this.outsideBostonRail(s)) || isTerminusReturnS(s)) return
          const smp = this.spline.sampleLocal(s)
          // Never float boulders over/near a tunnel portal cut where the Ring 0 mesh drops away.
          if (smp.tunnelFactor > 0.25) return
          const platLat = lateral * -getStationPlatformSideAtS(s)
          if (smp.stationFactor > 0.10 && (Math.abs(lateral) < 42 || (platLat > -24 && platLat < 78))) return
          if (smp.viaductFactor > 0.25 && Math.abs(lateral) < 26) return
          const segIdx = getLegAtDistance(s).segIndex
          const crS = getSegmentLevelCrossingS(segIdx)
          if (crS !== null && Math.abs(s - crS) < 24 && Math.abs(lateral) < 32) return

          if (leg) {
            const land = this.unifiedSurface.evaluateWorldSurface(smp.worldPos.x + smp.flatRight.x * lateral, smp.worldPos.z + smp.flatRight.z * lateral)
            if (land.leg && (land.leg !== leg || Math.abs(land.lateralM) < minLat)) return
          }

          if (this.unifiedSurface.paved(smp.worldPos.x + smp.flatRight.x * lateral, smp.worldPos.z + smp.flatRight.z * lateral)) return

          const groundTri = this.unifiedSurface.sampleRing0TriangleHeight(s, lateral)
          const y = groundTri.y
          if (smp.fjordWeight > 0.25 && y < -0.5) return
          const waterY = legWaterY(s)
          if (Number.isFinite(waterY) && y <= waterY + 0.4) return

          const slopeApprox = groundTri.slope
          const land = legScapeCover(s, lateral)
          if (land && (land.lake || slopeApprox < 0.3)) return
          const isHeadland = smp.fjordWeight > 0.25 && y < 4.5
          if (slopeApprox < 0.14 && !isHeadland && r4 > 0.36) return

          const sc = slopeApprox > 0.36 ? 1.25 + r3 * 2.5 : 0.78 + r3 * 1.75
          const footR = sc * 2.0
          if (land) {
            let overWater = false
            for (const [ds, dl] of [[-footR, 0], [footR, 0], [0, -footR], [0, footR]] as const) {
              if (legScapeCover(s + ds, lateral + dl)?.lake) { overWater = true; break }
            }
            if (overWater) return
          }
          const embedDepth = (0.58 + slopeApprox * 1.35) * sc
          const wx = smp.pos.x + smp.flatRight.x * lateral + originX
          const wz = smp.pos.z + smp.flatRight.z * lateral + originZ
          const rx = smp.worldPos.x + smp.flatRight.x * lateral
          const rz = smp.worldPos.z + smp.flatRight.z * lateral
          if (insideStationKitCity(s, rx, rz, this.unifiedSurface.getStopWorldPos())) return
          if (legHousesNear(s, s)?.near(rx, rz, sc * 2.8 + 2.0)) return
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
        for (let i = 0; i < candidateRocks; i++) {
          yield
          this.onLeg(leg, () => placeRock(i))
        }
        this.cragChunkCache.set(key, items)
      }
    }

    // One mast beside each track; the wires of the lazy trackside chunk hang on the same places.
    for (const { smp, right } of yield* catenarySiteSteps(this.tracksideCtx, centerS - CATENARY_BACK_M, centerS + CATENARY_AHEAD_M)) {
      fwdFlat.set(smp.tangent.x, 0, smp.tangent.z).normalize()
      leftFlat.crossVectors(up, fwdFlat).normalize()
      for (const side of right === null ? [1] : [1, -1]) {
        if (mastCount >= MAX_MASTS) break
        pos.copy(smp.pos)
        if (side < 0) {
          pos.addScaledVector(smp.flatRight, right!)
          leftFlat.negate()
          fwdFlat.negate()
        }
        this.stagedMasts.setMatrixAt(mastCount++, basis.makeBasis(leftFlat, up, fwdFlat).setPosition(pos))
      }
    }

    const trackside = this.trackside && (yield* this.trackside.rebuildSteps(minChunk * CHUNK_LENGTH_M, (maxChunk + 1) * CHUNK_LENGTH_M, this.tracksideCtx, centerS))
    return () => {
      this.stagedMasts.show(mastCount)
      this.stagedFences.show(fenceCount)
      trackside?.()
    }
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
    const sStart = chunkIndex * CHUNK_LENGTH_M, seed = sceneryIndex(chunkIndex, CHUNK_LENGTH_M)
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
    const davis = getLegAtDistance(midSample.s).leg.fromStationId === 'qikiqtarjuaq'
    if (isBridge && !davis) {
      const bridge =
        midSample.bridgeVariant === 'cable-stayed'
          ? buildCableStayedBridge(samples, this.structureMats, this.assets)
          : midSample.bridgeVariant === 'box-girder'
            ? buildBoxGirderBridge(samples, (this.boxGirderMat ??= createBoxGirderMaterial(this.uWetness)), DOUBLE_TRACK_CENTER_LAT_M)
            : midSample.bridgeVariant === 'steel-truss'
            ? buildSteelTrussBridge(samples, this.structureMats)
            : this.buildViaductAssembly(samples)
      group.add(bridge)
    }

    // 3. Sculpted Mountain Tunnels, Modern Pressurized Subsea Bored Tunnels & Alpine Snow-Sheds!
    const hasTunnel = samples.some((sp) => sp.tunnelFactor > 0.32)
    let hasSubseaTunnel = false
    let isTunnelPortalChunk = false
    if (hasTunnel && !davis && !this.spline.portland?.hall(midSample.s)) {
      const isSubseaTunnel = samples.some((sp) => sp.tunnelStyle === 'subsea')
      hasSubseaTunnel = isSubseaTunnel
      isTunnelPortalChunk = samples.some((sp) => sp.tunnelFactor < 0.45)
      const freeCover = !this.spline.bostonDeparture && samples.some((sp) => isFreeCover(sp.s))
      const earthCover = freeCover && samples.some((sp) => isEarthCover(sp.s))
      group.add(
        isSubseaTunnel
          ? buildSubseaTunnelSegment(samples, this.structureMats)
          : buildMountainTunnelSegment(samples, this.structureMats, this.assets, this.spline.bostonDeparture || isCityCover(midSample.s) || freeCover, !this.spline.bostonDeparture && (freeCover || isCityCover(midSample.s)) ? COVER_CEILING_M : 0, (freeCover && !earthCover) || onChicagoSouthApproach(midSample.s) || onPennEastApproach(midSample.s), this.spline.portland?.coverCeiling(midSample.s))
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

    const hasMeasuredScenery = davis || Boolean(this.spline.portland) || legLineAt(midSample.s, 0) !== null

    if (!this.spline.bostonDeparture && !hasMeasuredScenery && !isBridge && !hasTunnel && midSample.stationFactor < 0.25 && !insideStationKitCity(midSample.s, midSample.worldPos.x, midSample.worldPos.z, this.unifiedSurface.getStopWorldPos()) && !stationKitCorridorCover(midSample.worldPos.x, midSample.worldPos.z)) {
      const tier = settlement.stationTier
      if (settlement.zone === 'approach') {
        const cadence = tier === 'hub' ? 3 : tier === 'regional' ? 5 : 6
        if (Math.abs(seed) % cadence === 0) {
          const platSide = getStationPlatformSideAtS(midSample.s)
          const avoidWater = landW.coast > 0.32 || landW.riverForest > 0.32
          const primarySide = avoidWater ? 1 : seed % 2 === 0 ? -platSide : platSide
          const lateral = primarySide * (tier === 'hub' ? 34 : tier === 'regional' ? 30 : 28)
          const cluster = buildSettlementApproachCluster(
            settlement.scale,
            settlement.nearestStation.stationStyle,
            midSample,
            lateral,
            this.structureMats,
            this.assets,
            Math.abs(seed),
            tier
          )
          // For Tier 3 metropolitan hubs inside dense city core (< 1.2 km), frame BOTH sides with urban avenues!
          // Merge both clusters into one single settlement root so paired avenues cost zero extra draw calls!
          if (tier === 'hub' && !avoidWater && settlement.distanceToStationM < 1200 && Math.abs(seed) % 6 === 0) {
            const oppCluster = buildSettlementApproachCluster(
              settlement.scale,
              settlement.nearestStation.stationStyle,
              midSample,
              -primarySide * 38,
              this.structureMats,
              this.assets,
              Math.abs(seed) + 17,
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
        if (tier === 'hub' && Math.abs(seed) % 5 === 0) {
          const avoidWater = landW.coast > 0.32 || landW.riverForest > 0.32
          const subSide = avoidWater ? 1 : seed % 2 === 0 ? 1 : -1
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
            Math.abs(seed),
            subTier
          )
          group.add(cluster)
          settlementClusters.push(cluster)
        } else if (tier === 'regional' && Math.abs(seed) % 8 === 0) {
          const fh = buildBiomeLandmark('farmhouse', midSample, 42, this.structureMats, this.assets)
          group.add(fh.group)
          settlementClusters.push(fh.group)
        }
        // Tier 1 halt outskirts stay strictly natural wilderness (0 urban blocks!)
      }
    }

    if (!hasMeasuredScenery && landW.coast > 0.28 && !legScapeCover(midSample.s, 60) && settlement.zone === 'wilderness' && !settlement.isWildernessCorridor) {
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

  private updatePooledTerrainGeometry(samples: SplineSample[], slide: -1 | 0 | 1 = 0, mesh = this.pooledTerrainMesh): void {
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
    const route = this.spline.portland
    const leg = route?.leg
    const maskForeign = Boolean(route) && (mesh !== this.pooledTerrainMesh || (this.armForkS === route!.forkS && this.arms.length === 2))
    let startRow = 0, endRow = rows
    if (slide < 0) {
      const shift = STEPS_PER_CHUNK * cols, keep = (rows - STEPS_PER_CHUNK) * cols
      foreign.copyWithin(shift, 0, keep)
      for (const [array, size] of [[positions, 3], [normals, 3], [uvs, 2], [biomeData, 4], [patchData, 4]] as const) array.copyWithin(shift * size, 0, keep * size)
      endRow = STEPS_PER_CHUNK
    } else if (slide > 0) {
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

    const stop = stationKitTerrain('zurich-hb') && nearestStationKit(samples[startRow].s, STATION_KIT_LOAD_M)
    const zurich = stop?.id === 'zurich-hb' ? this.spline.sampleLocal(stop.stopS) : null
    let pIdx = startRow * cols * 3
    let uvIdx = startRow * cols * 2
    let bIdx = startRow * cols * 4
    let paIdx = startRow * cols * 4
    for (let r = startRow; r < endRow; r++) {
      const smp = samples[r]
      const settleD = sampleSettlementDensity(smp.s).density, track2M = evaluateTrack2LateralOffset(smp.s)
      const offsets = this.unifiedSurface.rowColumns(smp.s)
      for (let c = 0; c < cols; c++) {
        const isLeftSkirt = c === 0
        const isRightSkirt = c === cols - 1
        const lat = isLeftSkirt
          ? offsets[0]
          : isRightSkirt
            ? offsets[baseCols - 1]
            : offsets[c - 1]
        const px = smp.pos.x + smp.flatRight.x * lat
        const pz = smp.pos.z + smp.flatRight.z * lat
        const surf = this.unifiedSurface.evaluateCorridorPoint(smp, lat)
        let py = isLeftSkirt || isRightSkirt ? surf.height - 4.0 : surf.height
        if (zurich) {
          const dx = px - zurich.pos.x, dz = pz - zurich.pos.z, left = zurich.flatLeft
          if (belowLangstrasse(dz * left.x - dx * left.z, dx * left.x + dz * left.z)) py = Math.min(py, zurich.pos.y - 6.5)
        }
        foreign[r * cols + c] = maskForeign && surf.leg && surf.leg !== leg && smp.s > route!.forkS ? 1 : 0

        positions[pIdx++] = px
        positions[pIdx++] = py
        positions[pIdx++] = pz

        uvs[uvIdx++] = smp.tunnelFactor >= 0.45 ? -99 : LINE_CESS_M - Math.max(-lat, lat - track2M)
        uvs[uvIdx++] = (smp.s - sceneryFloor(samples[0].s, 1000)) * 0.24

        biomeData[bIdx++] = surf.snowCover
        biomeData[bIdx++] = surf.coast
        biomeData[bIdx++] = surf.autumnWeight
        biomeData[bIdx++] = surf.marsh

        patchData[paIdx++] = surf.riverForest
        patchData[paIdx++] = surf.steppe
        patchData[paIdx++] = Math.max(settleD, surf.settlementDensity)
        patchData[paIdx++] = openFieldShare(smp.s, lat)
      }
    }

    // Punch crisp 3D double-track tunnel portal openings across columns `[-4.0..0, 0..+4.0, +4.0..+7.5]`
    // right where the mountain hood transitions from roadbed to overhead massif behind `tunnel-portal.glb`!
    const indexAttr = geom.getIndex()
    if (indexAttr) {
      const idxArr = indexAttr.array as Uint16Array
      const quadsPerRow = cols - 1
      const cCenterLeft = LATERAL_OFFSETS.indexOf(0) // -4.0 -> 0
      const cCenterRight = cCenterLeft + 1 // 0 -> +4.0
      const cTrack2Right = cCenterLeft + 2 // +4.0 -> +7.5
      const cSubseaRight = cCenterLeft + 3 // +7.5 -> +11.5
      const besideRail = Array.from({ length: cCenterLeft - 1 }, (_, i) => i + 1)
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
        // Open strictly the single portal crossing row matching WorldStructures (tunnelFactor crossing 0.45),
        // so the row immediately outside the portal stays solid right up to the stone headwall (zero ground void).
        const city = (tfA > 0.3 || tfB > 0.3) && isCityCover(samples[r].s)
        const openPortal = city
          ? route ? (tfA >= 0.45) !== (tfB >= 0.45) || route.coverLand(samples[r].s) !== route.coverLand(samples[r + 1].s) : isSurveyedCover(samples[r].s) !== isSurveyedCover(samples[r + 1].s)
          : ((tfA < 0.45 && tfB >= 0.45) || (tfA >= 0.45 && tfB < 0.45)) && [samples[r].s, samples[r + 1].s].every((s) => !isFreeCover(s) || isEarthCover(s))
        const portalCols = isSubseaRow
          ? [cCenterLeft, cCenterRight, cTrack2Right, cSubseaRight]
          : [cCenterLeft, cCenterRight, cTrack2Right]
        // The columns beside the rail that a road tunnel passes through. They close again when the row moves on.
        const bore = city && openPortal ? route?.roadBore(samples[r].s) : undefined, columns = bore && this.unifiedSurface.rowColumns(samples[r].s)
        const inBore = (c: number) => !!bore && !!columns && Math.min(columns[c], bore[1]) - Math.max(columns[c - 1], bore[0]) > 1
        for (const c of [...(route ? besideRail : []), cCenterLeft, cCenterRight, cTrack2Right, cSubseaRight]) {
          const iPtr = (r * quadsPerRow + c) * 6
          const i0 = r * cols + c
          if (shared && foreign[i0] && foreign[i0 + 1] && foreign[i0 + cols] && foreign[i0 + cols + 1]) continue
          if ((openPortal && portalCols.includes(c)) || inBore(c)) {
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

    if (slide !== 0) {
      // Fast incremental strip vertex normals: only the new rows and the two next to them (30x faster than full mesh!)
      const normStartRow = Math.max(0, startRow - 2), normEndRow = Math.min(rows, endRow + 2)
      const zeroFrom = normStartRow * cols * 3, zeroTo = normEndRow * cols * 3
      normals.fill(0, zeroFrom, zeroTo)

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
        if (a * 3 >= zeroFrom && a * 3 < zeroTo) {
          normals[a * 3] += nx; normals[a * 3 + 1] += ny; normals[a * 3 + 2] += nz
        }
        if (b * 3 >= zeroFrom && b * 3 < zeroTo) {
          normals[b * 3] += nx; normals[b * 3 + 1] += ny; normals[b * 3 + 2] += nz
        }
        if (c * 3 >= zeroFrom && c * 3 < zeroTo) {
          normals[c * 3] += nx; normals[c * 3 + 1] += ny; normals[c * 3 + 2] += nz
        }
      }

      for (let r = triStartRow; r < Math.min(rows - 1, normEndRow); r++) {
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
      for (let v = normStartRow * cols; v < normEndRow * cols; v++) {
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
      for (let r = normStartRow; r < normEndRow; r++) {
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
    // The land at the foot and the top of a wall is flat. The wall between them has its own mesh.
    for (let r = Math.max(0, startRow - 2); r < Math.min(rows, endRow + 2); r++) {
      const offsets = this.unifiedSurface.rowColumns(samples[r].s)
      if (offsets === LATERAL_OFFSETS) continue
      for (let c = 0; c < baseCols; c++) if (offsets[c] !== LATERAL_OFFSETS[c]) nAttr.setXYZ(r * cols + c + 1, 0, 1, 0)
    }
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
    const sOriginUv = sceneryFloor(samples[0]?.s ?? 0, 1000)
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

      // Cutwater masonry plinth at the waterline (y = 0) when bridging river/fjord water!
      if (smp.pos.y > 1.5 && (smp.fjordWeight > 0.1 || smp.landformWeights.coast + smp.landformWeights.riverForest + smp.landformWeights.marsh > 0.12)) {
        const collar = new THREE.Mesh(pierCollarGeom, this.viaductStoneMat)
        collar.quaternion.copy(pier.quaternion)
        collar.position.set(cx, 0.18, cz)
        collar.receiveShadow = true
        g.add(collar)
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

    // Merge viaduct pieces by material (1 stone draw call)
    mergeStaticMeshesByMaterial(g)
    deckGeom.dispose()
    pierGeom.dispose()
    pierCapGeom.dispose()
    pierCollarGeom.dispose()
    archWallGeom.dispose()
    return g
  }

  public dispose(): void {
    for (const chunk of this.chunks.values()) {
      this.disposeChunkUniqueGeometry(chunk.group)
    }
    this.chunks.clear()
    this.cragChunkCache.clear()
    this.pooledTerrainMesh.geometry.dispose()
    this.lineTracks.dispose()
    this.dropArms()
    this.concentricTerrain.dispose()
    this.forestLod.dispose()
    this.groundCover.dispose()
    this.horizonBands?.dispose()
    this.horizonBands = null
    this.regionAssets?.dispose()
    this.disposed = true
    this.shoreMap.dispose()
    this.shoreDressing.dispose()
    this.davis?.dispose()
    this.northAtlanticStations?.dispose()
    this.northAtlanticStations = null
    this.ukLanding?.dispose()
    this.trenchWater?.dispose()
    this.waterMesh.geometry.dispose()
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
    this.mastGeom.dispose()
    this.tracksideDisposed = true
    this.trackside?.dispose()
    this.fenceGeom.dispose()
    this.cragGeomA.dispose()
    this.cragGeomB.dispose()
    disposeObject3D(this.group)
  }
}
