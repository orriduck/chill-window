import { splitHedges } from './hedgeBatch'
import { southOrigin } from '../boston/ProvidenceApproach'
import { appendAll } from '../../core/stackSafe'
import * as THREE from 'three/webgpu'
import type { PortlandRoute } from '../boston/portland/route'
import type { Leg } from '../boston/portland/track'
import { portlandLeg } from '../boston/portland/towns'
import { LegTowns } from './LegTowns'
import type { UsUrbanSlot } from './usUrbanMatch'
import { EU_HOUSE_REACH_M, EU_YARD_REACH_M, EuHousePieces } from './euHousePieces'
import { HouseFootprints } from './houseFootprints'
import type { TownLookName } from './townLooks'
import type { River } from '../rivers'
import { takeKitWater } from '../water/kitWater'
import { waterMesh, type WaterKind } from '../water/waterMaterial'
import { attribute, color, dot, float, floor, fract, instanceIndex, mix, normalWorld, screenCoordinate, sin, smoothstep, step, uniform, vec2, vec3 } from 'three/tsl'
import { WORLD_ANCHOR_PERIOD_M } from '../../core/worldAnchor'
import { buildBostonHarbour, type BostonHarbour } from './BostonHarbour'
import { pennWestGallery } from './PennWestGallery'
import { computeStationYardLayout } from '../../stations/StationYardArchitect'
import { throughContinuationEndZ, yardTrackGraphFor } from '../../stations/yardTrackGeometry'
import { DOUBLE_TRACK_SPACING_M, GLOBAL_STATIONS, getStationIndexById, getStationPlatformSideAtS, sceneryFloor } from '../GlobalRailNetwork'
import { CACHE_GRID_SNAP_S, CACHE_HALF_SPAN_S, RING0_MAX_LATERAL_M, RING1_GRID_STEP_M, RING1_HALF_EXTENT_M, RING2_GRID_STEP_M } from '../UnifiedWorldSurface'
import {
  type Acc,
  type KitExclusion,
  type KitPlacement,
  type KitPlacer,
  type RingId,
  type StationKitData,
  RING_IDS,
  accToGeometry,
  buildRingA,
  buildRingB,
  buildRingBFar,
  kitObstacles,
  type KitHomes,
  buildRingC,
  buildRingD,
  buildGround,
  buildSurfacePads,
  groundClasses,
  railYardAt,
  railYardSteps,
  emitBufferStops,
  kitTrackInput,
  pieceGeometry,
  takeKitTracks,
  buildRailWorks,
  buildRoads,
  buildTram,
  buildStreetProps,
  type StreetProps,
  type RooftopProps,
  newRooftopProps,
  bakedRoofPropSteps,
  parkingLotCarSteps,
  buildTrackside,
  buildWater,
  collectStreetTrees,
  extractKitRoadClearanceSegments,
  kitWater,
  newAcc,
  ROAD_LIFT_M,
  ROAD_SPLAT_HANDOFF_CUTOFF_M,
  TRAM_DETAIL_MAX_DIST_M,
  splitAccByGridSteps,
  splitBakedRoadGeometry
} from './StationKitGeometry'
import { STATION_KIT_B_LOD_M, type StationKitMaterials, createStationKitMaterials } from './StationKitMaterials'
import terminalTrackPoints from '../boston/terminalTracks.json'
import { buildTrackMeshes } from '../trackMeshes'
import { LineJoins, setLineJoins } from '../lineJoins'
import { setTrackClearance } from '../trackClearance'
import { setRoadClearance } from '../roadClearance'
import { SLEEPER_PATTERN_COLOUR, createSleeperField, disposeTracks, trackMaterials, type TrackPathPoint } from '../trackGeometry'
import { sleeperKindAtS, type SleeperKind } from '../trackside/sleepers'
import { roadMarkingColours } from './roadMarkingRules'
import {
  type ActiveRoadSplat,
  type RoadSplatAsset,
  type RoadSplatMeta,
  computeRoadSplatUvTransform,
  decodeRoadSplatTexture,
  disposeRoadSplatTexture,
  stationKitRoadSplat
} from './roadSplat'
import { hasOverheadLine } from '../electrification'
import { buildYardCatenary, newYardWires, yardWireGeometry } from './yardCatenary'
import { type YardTrainBinder, type YardTrainCar, placeYardTrains } from './yardTrains'
import { buildKitTrackGraph, type KitLineRow, type KitTrackGraph } from './kitTrackGraph'
import { setYardGround, yardGroundTexture } from './yardGround'
import { startKitTracks } from './kitTrackJob'
import { sidingDeckAt } from '../crossings'
import { LANGSTRASSE, LANGSTRASSE_ROOF, onLangstrasseRoof } from './langstrasse'
import { castFromAbove } from '../../atmosphere/castFromAbove'
import { CSM_SHADOW_ONLY_LAYER } from '../../atmosphere/RailCSMShadowNode'
import { viaductDeck } from './viaduct'
import { WIRE_FADE_END_M, createCatenaryWireMaterial, wirePxScale } from '../trackside/catenaryWire'
import {
  ROOFTOP_HVAC_COLOURS,
  ROOFTOP_PENTHOUSE_COLOURS,
  ROOFTOP_WATER_TOWER_COLOURS,
  type RooftopPropGeometries,
  type StreetPropGeometries,
  createRooftopPropGeometries,
  createStreetPropGeometries,
  lampFurniture,
  streetPropColourHex
} from './streetPropGeometry'
import { PANORAMA_WIDTH, paintStationPanorama, panoramaShapeSteps } from './StationPanorama'
import { evaluateElevation, evaluateTrack2LateralOffset, isSurveyedCover } from '../WorldSpline'
import { legLakeOverStop, legScapeCover, legScapeShare, legScapeStopS } from '../legScape'
import { secondTrackAt, type LinePoints } from '../secondTrack'
import { TERMINUS_JUNCTION_M, TERMINUS_STUB_M, reversalFoldAlong, terminusEndAlong } from '../terminus'
import { levelAt } from './levelGround'
import { coverRoof, hasTrackside, openingAway, tracksideHeight, type Trackside } from './trackside'
import { MEASURED_KIT_RELEASE_M, POLAR_NUNAVIK_STATIONS, STATION_KIT_CITY_TILE_COVER, STATION_KIT_LOAD_M, STATION_KIT_RELEASE_M, alongFromStop, builtUpTileKey, decodeLandCover, hasHeroStation, isStationKitCurtainActive, kitDrawsStationHouse, prepareStationKitPrereqs, setStationKitTerrainSourceWater, setStationKitTerrain, setStationKitBuiltUpFor, setStationKitGrass, setStationKitOverpassesFor, setStationKitPanoramaFor, setStationKitTracksFor, setStationKitTreesFor, setStationKitWater, setBesideTracks, setSimpleStation, setYardGantries, stationKitCorridor, stationKitCorridorCover, stationKitHero, stationKitInActiveRange, stationKitLandmarks, stationKitScene, stationKitTerrain, stationKitTerrainVersion, stationKitText, stationKitsInRange, type StationKitStop } from './stationKits'
import { kitFootprints } from './houseFootprints'
import { unpackKitRows } from './kitRows'
import { prepareStationSource } from './prepareStationSource'
import { finishSteps, liveMs, LOADING_SLICE_MS, type Steps } from '../../core/slicedWork'
import { stationSourceMapping } from './kitSourceMapping'
import { setStationTerrainSourceMapping } from './kitSourceCoordinates'
import { yardGrassOf } from './yardGrass'
import { OVERPASS_RAY_LENGTH_Y, OVERPASS_RAY_START_OFFSET_Y, overpassGridSteps, type OverpassSpatialGrid } from './overpassGrid'

type Node = any

let gltfParserPromise: Promise<{ parseAsync(data: ArrayBuffer, path: string): Promise<{ scene: THREE.Group }> }> | null = null

function getKitGltfParser() {
  gltfParserPromise ??= Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js')
  ]).then(async ([{ GLTFLoader }, { MeshoptDecoder }]) => {
    await MeshoptDecoder.ready
    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    return loader
  })
  return gltfParserPromise
}

export const BUILD_BUDGET_MS = 3
const KIT_LEAST_MS = 0.5
export const JUMP_CURTAIN_BUILD_BUDGET_MS = LOADING_SLICE_MS
export const BOOT_BUILD_BUDGET_MS = LOADING_SLICE_MS
const REVEAL_SECONDS = 2.5
/** Distance beyond which small hero platform furniture (`hero_detail`) projects < 0.25 px and culls smoothly. */
const HERO_DETAIL_CULL_M = 750
/** Chunks are centred on the stop: each ring of blocks inside 2 km is one draw call. */
/** Look of the houses beside a stop, by country. */
const HOME_LOOKS: Record<string, TownLookName> = { Switzerland: 'zurichsee', Austria: 'tirol', Germany: 'bavaria' }
const YARD_TRACK_CLEAR_M = 2.5
/** A box fills at least this share of an outline that a model may replace. */
const HOME_MIN_FILL = 0.8
const HOME_BED_CLEAR_M = 9
export const RING_B_CHUNK_M = 4_000
export const RING_B_FAR_CHUNK_M = 4_000
/** Corridor near blocks (2-10 km along the line): wide chunks bound the draw calls. */
const CORRIDOR_NEAR_CHUNK_M = 10_000
/** Corridor far blocks (2-10 km along the line) in bigger chunks: seen mostly from afar, one draw call each. */
const CORRIDOR_FAR_CHUNK_M = 10_000
/** Spatial chunk size (m) for runtime OSM rail beds & turnouts (the yard is one draw call). */
export const KIT_RAIL_CHUNK_M = 5_600
/** The tracks along the line reach 10 km out; a few wide chunks hold the far ones. */
const KIT_RAIL_FAR = { fromM: KIT_RAIL_CHUNK_M / 2, chunkM: 2 * KIT_RAIL_CHUNK_M }
/** Centre lines of the 13 terminal tracks in the frame of the station, as [x, rail height, z, cant]. */
const terminalTracks = terminalTrackPoints as unknown as TrackPathPoint[][]
const KIT_RAIL_3D_CHUNK_M = 1_000
/** Number of radial wedges inside 2 km for baked `roads_outer` (one mesh for the city, one for the corridor). */
export const KIT_ROAD_OUTER_SECTORS = 1
/** Spatial chunk size (m) for unbaked fallback street geometry. */
export const KIT_ROAD_OUTER_CHUNK_M = 1_500
/** Distance beyond which sub-pixel 3D kit rail heads (< 0.35 px) defer to `StationKitMaterials`'s `railCov` shader. */
export const KIT_RAIL_3D_CULL_M = 450
/** Distance beyond which instanced city street furniture (`lamps`/`cars`/`bollards`/`signals`) culls cleanly. */
export const KIT_STREET_PROP_CULL_M = 450
const STREET_PROP_REPACK_STEP_M = 15
const ROAD_MAX_DIST_M = 2_000
const TRACK_MIN_LEFT = -12
const TRACK_MAX_LEFT = 8
const YARD_ALONG: [number, number] = [-600, 320]
const TERMINUS_HALL_AHEAD_M = 4
/** Past a terminus's buffers the straight frame holds within this radius (the hall and the city ahead of it). */
const TERMINUS_STRAIGHT_M = 2_000
/** `along` given to points near a terminus's departure line beyond the junction: before the yard, so only the line corridor applies. */
const DEPARTURE_ALONG_M = 100_000
/** Farther than the ground the kit keeps clear beside a line. */
const DEPARTURE_SIDE_M = 120
const YARD_MARGIN_M = 6
/** The main platform's outer end; surveyed tracks stop this far before platforms and sidings. */
const PLATFORM_ALONG_M = -300
const PLATFORM_END_ALONG_M = 40
const THROAT_CLEAR_M = 12
const MAIN_TRACK_LEFTS = [0, -DOUBLE_TRACK_SPACING_M]
const MAIN_BALLAST_LEFT: [number, number] = [-DOUBLE_TRACK_SPACING_M - 4.8, 4.5]

export interface StationSplineLike {
  readonly bostonDeparture?: boolean
  readonly portland?: PortlandRoute | null
  sampleLocal(s: number): { worldPos: THREE.Vector3; tangent: THREE.Vector3; flatLeft: THREE.Vector3; stationFactor?: number; tunnelFactor?: number }
  readonly originOffset: THREE.Vector3
  getAnchorS(): number
  getRebaseVersion?(): number
  getFrameVersion?(): number
}

export interface StationSurfaceLike {
  sampleTerrainHeight(wx: number, wz: number): number
  sampleGridTriangleHeight(wx: number, wz: number, gridStep: number, memo?: Map<number, number>): { y: number }
  sampleRing0TriangleHeight?(s: number, lateralM: number, memo?: Map<number, number>, leg?: Leg): { y: number; slope: number }
  evaluateWorldSurface(wx: number, wz: number): { nearestS: number; lateralM: number; height?: number; leg?: Leg }
  riverY?(river: River, at: number, baseS: number): number
  riverNear?(wx: number, wz: number): { out: number; y: number } | null
  swapCache?(next: unknown): unknown
  ensureCacheAround?(focusS: number): void
}

const HARBOUR_WALLS_M = 1_900
/** Water at a stop that is not a river or a harbour between walls. */
const KIT_WATER: Partial<Record<string, WaterKind>> = { menihek: 'lake', 'boston-south': 'sea', 'new-haven-union': 'sea', 'portland-me': 'sea', iqaluit: 'sea', pangnirtung: 'lake', qikiqtarjuaq: 'sea', cleveland: 'lake', erie: 'lake', 'albany-rensselaer': 'river', poughkeepsie: 'river', toledo: 'river', 'south-bend': 'river', brunswick: 'river', sargans: 'river', 'innsbruck-hbf': 'river', 'salzburg-hbf': 'river', providence: 'creek', kuujjuaq: 'river', kangirsuk: 'sea', 'quaqtaq-portal': 'sea', kimmirut: 'sea' }

/** `withCacheFocus` keeps the live window when the point is this far inside its edge. */
const FOCUS_EDGE_M = 1_500
const FOCUS_CACHE_MAX = 8
const focusCaches = new WeakMap<StationSurfaceLike, Map<number, { anchorS: number; centerS: number; rebaseVersion?: number }>>()

/**
 * Runs `fn` with the surface's projection cache centred on `focusS`, then puts the live cache back. A kit is built
 * once, wherever the train is, but must sample the ground the terrain will draw when the train gets there: a point
 * outside the live window projects onto its edge and gets the wrong corridor blend (houses floated 9 km out).
 */
function withCacheFocus<T>(surface: StationSurfaceLike, anchorS: number, rebaseVersion: number, focusS: number, fn: () => T): T {
  if (!surface.swapCache || !surface.ensureCacheAround) return fn()
  const live = surface.swapCache(null) as { anchorS: number; centerS: number; rebaseVersion?: number } | null
  if (live && live.anchorS === anchorS && live.rebaseVersion === rebaseVersion && Math.abs(focusS - live.centerS) <= CACHE_HALF_SPAN_S - FOCUS_EDGE_M) {
    surface.swapCache(live)
    return fn()
  }
  let byKey = focusCaches.get(surface)
  if (!byKey) focusCaches.set(surface, (byKey = new Map()))
  const key = sceneryFloor(focusS, CACHE_GRID_SNAP_S)
  let c = byKey.get(key)
  if (!c || c.anchorS !== anchorS || c.rebaseVersion !== rebaseVersion) {
    surface.ensureCacheAround(focusS)
    c = surface.swapCache(null) as { anchorS: number; centerS: number; rebaseVersion?: number }
    byKey.set(key, c)
    if (byKey.size > FOCUS_CACHE_MAX) byKey.delete(byKey.keys().next().value!)
  }
  surface.swapCache(c)
  try {
    return fn()
  } finally {
    surface.swapCache(live)
  }
}

export type KitState = 'loading' | 'building' | 'compiling' | 'ready' | 'error'

export interface StationKitRingStat {
  triangles: number
  meshes: number
  buildings: number
}

export interface StationKitDiagnostics {
  id: string
  state: KitState
  stopS: number
  bytes: number
  fetchMs: number
  /** Main-thread JSON.parse of the kit text plus the built-up registration (milliseconds). */
  parseMs: number
  buildMs: number
  /** Slowest single build slice on the main thread (milliseconds). */
  worstStepMs: number
  /** Most placer samples between two yields of the build job (deterministic work per step). */
  worstStepSamples: number
  reveal: number
  rings: Record<KitMeshGroup, StationKitRingStat>
  error?: string
}

export interface StationSurroundingsDiagnostics {
  rings: Record<RingId, boolean>
  stations: StationKitDiagnostics[]
}

export interface StationLayoutExport {
  id: string
  /** Scene placements turned back into the straight track-local frame of the stop (the frame of osm/<id>.json). */
  placements: { ring: RingId; index: number; heightM: number; clearM?: number; local: [number, number][] }[]
}

/** Track-local exclusion for one station: the main line plus the StationBuilder yard, platforms and house. */
export function stationExclusion(stationId: string, stopS: number, spline?: LinePoints): KitExclusion {
  const st = GLOBAL_STATIONS[getStationIndexById(stationId) - 1]
  const yard = computeStationYardLayout(st.stationTier, getStationPlatformSideAtS(stopS) as 1 | -1)
  const house = kitDrawsStationHouse(stationId) ? [yard.yardMinX, yard.yardMaxX] : [yard.houseLocalX - 12, yard.houseLocalX + 12]
  const left0 = Math.min(yard.yardMinX, house[0]) - YARD_MARGIN_M
  const left1 = Math.max(yard.yardMaxX, house[1]) + YARD_MARGIN_M
  const end = terminusEndAlong(stopS)
  const foldAlong = reversalFoldAlong(stopS)
  if (stationId === 'quebec-city') {
    // The four platform roads and freight line belong to the source kit. The
    // generic six-track hub's negative-side pad covered Joseph-Samson's cut.
    return {
      trackMinLeft: TRACK_MIN_LEFT, trackMaxLeft: TRACK_MAX_LEFT, trackEndAlong: end,
      boxes: [
        { along0: 80, along1: 163, left0: -58, left1: 34 },
        { along0: 30, along1: 80, left0: -14, left1: 7 },
        { along0: -186, along1: 30, left0: -7.08, left1: -1.68 }
      ],
      rails: [{ along0: -Infinity, along1: end, left: 0 }],
      ballast: [{ along0: -Infinity, along1: end, left0: -4.5, left1: 4.5, shared: true }],
      nativeBranches: [0], tracksAt: () => [0]
    }
  }
  const yardLayout = stationId === 'chicago-union'
    ? { ...yard, extraTrackLocalXs: [], parkedTrainTrackLocalX: null }
    : yard
  const yardGraph = yardTrackGraphFor({ ...yardLayout, terminusEndZ: Number.isFinite(end) ? end : undefined })
  const mainEnd = Number.isFinite(end) ? end : Number.isFinite(foldAlong) ? throughContinuationEndZ(yardLayout, yardGraph) : Infinity
  const all: [number, number] = [-Infinity, mainEnd]
  const yardAlong: [number, number] = [YARD_ALONG[0], Math.min(YARD_ALONG[1], end + TERMINUS_HALL_AHEAD_M)]
  // Platforms and straight sidings own their ballast. In the throat before them the surveyed tracks join in.
  const throat = Math.max(yardAlong[0], Math.min(...yardGraph.sidings.map((sd) => sd.z0), ...yard.extraPlatforms.map((p) => p.centerZ - p.length / 2), PLATFORM_ALONG_M) - THROAT_CLEAR_M)
  const farThroat = Math.max(...yardGraph.sidings.map((sd) => sd.z1), ...yard.extraPlatforms.map((p) => p.centerZ + p.length / 2), PLATFORM_END_ALONG_M) + THROAT_CLEAR_M
  const yardLeft = { left0: yard.yardMinX - 2.5, left1: Math.max(yard.yardMaxX, MAIN_BALLAST_LEFT[1]) }
  // Rochester's south wing ends at +86 m. East of it the CSX sidings
  // fan north, away from the warehouses beside the second main track.
  const boxes = stationId === 'rochester' ? [
    { along0: yardAlong[0], along1: 90, left0, left1 },
    { along0: -30, along1: 30, left0: -44, left1 },
    { along0: 90, along1: yardAlong[1], left0: -18, left1 },
    // Keep the usual main-line setback outside the surveyed industrial strip.
    { along0: -Infinity, along1: yardAlong[0], left0: TRACK_MIN_LEFT, left1: TRACK_MAX_LEFT },
    { along0: 1200, along1: end, left0: TRACK_MIN_LEFT, left1: TRACK_MAX_LEFT }
  ] : stationId === 'omaha' ? [
    // The two south sidings end at +81 m. West of their throat the
    // industrial lots on Mason Street run up to the second main track.
    { along0: -280, along1: 85, left0: -20, left1 },
    { along0: -19, along1: 17, left0: 8, left1: 26.5 }
  ] : [{ along0: yardAlong[0], along1: yardAlong[1], left0, left1 }]
  return {
    ...(stationId === 'zurich-hb' ? { onSlab: onLangstrasseRoof } : {}),
    trackMinLeft: stationId === 'rochester' ? -9.5 : TRACK_MIN_LEFT,
    trackMaxLeft: TRACK_MAX_LEFT,
    trackEndAlong: end,
    boxes,
    rails: [
      ...MAIN_TRACK_LEFTS.map((left) => ({ along0: all[0], along1: all[1], left })),
      ...yardGraph.sidings.map((sd) => ({ along0: sd.z0, along1: Math.min(sd.z1, end), left: sd.x }))
    ],
    ballast: [
      { along0: all[0], along1: all[1], left0: MAIN_BALLAST_LEFT[0], left1: MAIN_BALLAST_LEFT[1], shared: true },
      { along0: yardAlong[0], along1: throat, ...yardLeft, shared: true },
      { along0: throat, along1: Math.min(yardAlong[1], mainEnd, farThroat), ...yardLeft },
      ...(farThroat < Math.min(yardAlong[1], mainEnd) ? [{ along0: farThroat, along1: yardAlong[1], ...yardLeft, shared: true }] : [])
    ],
    turnouts: yardGraph.turnouts.map((t) => {
      const parent = t.parent < 0 ? MAIN_TRACK_LEFTS[1] : yardGraph.sidings[t.parent].x, child = yardGraph.sidings[t.child].x
      return t.zParent < t.zChild ? { along0: t.zParent, along1: t.zChild, left0: parent, left1: child } : { along0: t.zChild, along1: t.zParent, left0: child, left1: parent }
    })
  }
}

/** Terrain and track samples taken by kit placers: a machine-independent measure of build work. */
const placerWork = { samples: 0 }

const YARD_ROW_REACH_M = 1_950
/** Along a surveyed line the sidings of its stations need masts too. */
const SURVEYED_ROW_REACH_M = 10_700
const PATH_REACH_M = 10_600
const PATH_STEP_M = 8
const PATH_CELL_M = 250
const PATH_PAD_M = 750
const PATH_COARSE_STRIDE = 8

/**
 * The game path through a kit stop, relative to the kit anchor, with a nearest-point lookup. It spans the whole
 * kit reach (inbound, and for a terminus the departure line past the throat) whatever the train's position,
 * unlike the terrain cache, which only covers a window around the train.
 */
export const kitGamePath = (...on: Parameters<typeof kitGamePathSteps>) => finishSteps(kitGamePathSteps(...on))

function* kitGamePathSteps(spline: StationSplineLike, stopS: number, anchor: THREE.Vector3, departureM = PATH_REACH_M, branches: 'both' | 'inbound' = 'both'): Steps<(x: number, z: number) => { s: number; left: number; distance:number; otherS?: number }> {
  const foldAlong = reversalFoldAlong(stopS)
  const ranges: [number, number][] = Number.isFinite(foldAlong)
    ? [[stopS - PATH_REACH_M, stopS + foldAlong], ...(branches === 'both' ? [[stopS + foldAlong + TERMINUS_STUB_M, stopS + foldAlong + TERMINUS_STUB_M + departureM] as [number, number]] : [])]
    : [[stopS - PATH_REACH_M, stopS + PATH_REACH_M]]
  const xs: number[] = [], zs: number[] = [], ss: number[] = [], brk: boolean[] = []
  for (const [s0, s1] of ranges) {
    for (let s = s0; s <= s1 + 1e-6; s += PATH_STEP_M) {
      if (xs.length % 64 === 63) yield
      const p = spline.sampleLocal(s).worldPos
      xs.push(p.x - anchor.x)
      zs.push(p.z - anchor.z)
      ss.push(s)
      brk.push(s === s0)
    }
  }
  let branch = 0
  const run = brk.map((b) => (b ? ++branch : branch))
  const cells = new Map<number, number[]>()
  const key = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096)
  for (let k = 1; k < xs.length; k++) {
    if (brk[k]) continue
    const i0 = Math.floor((Math.min(xs[k - 1], xs[k]) - PATH_PAD_M) / PATH_CELL_M), i1 = Math.floor((Math.max(xs[k - 1], xs[k]) + PATH_PAD_M) / PATH_CELL_M)
    const j0 = Math.floor((Math.min(zs[k - 1], zs[k]) - PATH_PAD_M) / PATH_CELL_M), j1 = Math.floor((Math.max(zs[k - 1], zs[k]) + PATH_PAD_M) / PATH_CELL_M)
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const list = cells.get(key(i, j))
      if (list) list.push(k)
      else cells.set(key(i, j), [k])
    }
  }
  const valid = Array.from({ length: xs.length - 1 }, (_, k) => k + 1).filter((k) => !brk[k])
  const coarse = valid.filter((_, i) => i % PATH_COARSE_STRIDE === 0)
  const far = (x: number, z: number): number[] => {
    let best = Infinity, at = 0
    for (let i = 0; i < coarse.length; i++) {
      const d = (xs[coarse[i]] - x) ** 2 + (zs[coarse[i]] - z) ** 2
      if (d < best) { best = d; at = i }
    }
    const k0 = valid.indexOf(coarse[at])
    return valid.slice(Math.max(0, k0 - PATH_COARSE_STRIDE * 2), k0 + PATH_COARSE_STRIDE * 2 + 1)
  }
  return (x, z) => {
    const list = cells.get(key(Math.floor(x / PATH_CELL_M), Math.floor(z / PATH_CELL_M))) ?? far(x, z)
    let best = Infinity, bs = stopS, bl = 0, bestRun = 0
    let best1 = Infinity, bs1 = stopS, best2 = Infinity, bs2 = stopS
    for (let i = 0; i < list.length; i++) {
      const k = list[i]
      const ax = xs[k - 1], az = zs[k - 1], dx = xs[k] - ax, dz = zs[k] - az
      const q = dx * dx + dz * dz
      const t = q > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / q)) : 0
      const px = x - ax - t * dx, pz = z - az - t * dz
      const d = px * px + pz * pz
      const segS = ss[k - 1] + (ss[k] - ss[k - 1]) * t
      const r = run[k]
      if (r === 1 && d < best1) {
        best1 = d
        bs1 = segS
      } else if (r === 2 && d < best2) {
        best2 = d
        bs2 = segS
      }
      if (d < best) {
        best = d
        bs = segS
        bestRun = r
        const len = Math.sqrt(q) || 1
        bl = (px * dz - pz * dx) / len
      } else {
        // Points lie at most PATH_STEP_M apart, so the next few segments cannot come closer than this branch's best one.
        const branchBest = r === 1 ? best1 : r === 2 ? best2 : best
        const skip = Math.floor((Math.sqrt(d) - Math.sqrt(branchBest)) / PATH_STEP_M) - 1
        if (skip > 0) {
          const end = Math.min(list.length - 1, i + skip)
          if (list[end] - k === end - i && run[list[end]] === r) i = end
        }
      }
    }
    const maxAltD2 = PATH_PAD_M * PATH_PAD_M
    const outsideYard = Math.abs(bs - stopS) > 2_000
    const otherS = !outsideYard
      ? undefined
      : bestRun === 1
        ? (best2 <= maxAltD2 ? bs2 : undefined)
        : bestRun === 2
          ? (best1 <= maxAltD2 ? bs1 : undefined)
          : undefined
    return otherS !== undefined ? { s: bs, left: bl, distance:Math.sqrt(best), otherS } : { s: bs, left: bl, distance:Math.sqrt(best) }
  }
}

const SURVEYED_ROW_M = 8
const SURVEYED_CELL_INDEX_M = 48
/** Near its ends the measured ground fades into the rest. */
const SURVEYED_END_M = 400

/** Nearest point of the surveyed line within 48 m, by the distances of its measured ground. */
function* departureIndex(spline: StationSplineLike, startS: number, anchor: THREE.Vector3, side: Trackside, reversal: boolean): Steps<(x: number, z: number) => { past: number; left: number; railY: number } | null> {
  const cells = new Map<string, { x: number; z: number; lx: number; lz: number; y: number; past: number }[]>()
  let rows = 0
  for (let past = side.startM; past <= side.startM + (side.rows - 1) * side.stepM; past += SURVEYED_ROW_M) {
    if (reversal && past < TERMINUS_STUB_M) continue
    if (++rows % 32 === 0) yield
    const p = spline.sampleLocal(startS + past), row = { x: p.worldPos.x - anchor.x, z: p.worldPos.z - anchor.z, lx: p.flatLeft.x, lz: p.flatLeft.z, y: p.worldPos.y - anchor.y, past }
    const key = `${Math.floor(row.x / SURVEYED_CELL_INDEX_M)},${Math.floor(row.z / SURVEYED_CELL_INDEX_M)}`
    const list = cells.get(key)
    if (list) list.push(row)
    else cells.set(key, [row])
  }
  return (x, z) => {
    let best = SURVEYED_CELL_INDEX_M ** 2, at: { x: number; z: number; lx: number; lz: number; y: number; past: number } | null = null
    const i = Math.floor(x / SURVEYED_CELL_INDEX_M), j = Math.floor(z / SURVEYED_CELL_INDEX_M)
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const r of cells.get(`${a},${b}`) ?? []) {
      const d = (r.x - x) ** 2 + (r.z - z) ** 2
      if (d < best) { best = d; at = r }
    }
    if (!at) return null
    const dx = x - at.x, dz = z - at.z
    return { past: at.past + dx * -at.lz + dz * at.lx, left: dx * at.lx + dz * at.lz, railY: at.y }
  }
}

/** A coarser ground grid turns a bank into a false cliff. No house of the kit may stand on it. */
const SURVEYED_CELL_M = 75

/** Placer for a kit anchored at the stop's world position (geometry is built relative to it). */
export const makePlacer = (...on: Parameters<typeof placerSteps>): KitPlacer => finishSteps(placerSteps(...on))

function* placerSteps(spline: StationSplineLike, surface: StationSurfaceLike, stopS: number, anchor: THREE.Vector3): Steps<KitPlacer> {
  const smp = spline.sampleLocal(stopS)
  const fl = Math.hypot(smp.tangent.x, smp.tangent.z) || 1
  const foldAlong = reversalFoldAlong(stopS)
  const surveyS = Number.isFinite(foldAlong) ? stopS + foldAlong : stopS
  const stationId = stationKitsInRange(stopS, 1)[0]?.id ?? ''
  const terrain = stationKitTerrain(stationId), sourceYard = stationId === 'quebec-city'
  const fx = smp.tangent.x / fl, fz = smp.tangent.z / fl
  const side = terrain?.trackside, surveyedM = side ? side.startM + (side.rows - 1) * side.stepM : 0
  const nearestPath = yield* kitGamePathSteps(spline, stopS, anchor, Math.max(PATH_REACH_M, surveyedM), sourceYard ? 'inbound' : 'both')
  // Source rail offsets and switch nodes stay in the inbound survey frame.
  // Steel and sleepers must also be visible from the departing train.
  const sightLine = sourceYard ? yield* kitGamePathSteps(spline, stopS, anchor, Math.max(PATH_REACH_M, surveyedM)) : null
  let pathX=NaN,pathZ=NaN,pathValue:ReturnType<typeof nearestPath>
  const path=(x:number,z:number)=>{
    if(x!==pathX||z!==pathZ) {pathX=x;pathZ=z;pathValue=nearestPath(x,z)}
    return pathValue
  }
  /** The departure line of a terminus can bend round the head of the station, into the ground ahead of the buffers. */
  const onDeparture = (x: number, z: number): { s: number; left: number } | null => {
    const w = path(x, z)
    return Math.abs(w.left) < DEPARTURE_SIDE_M && alongFromStop(w.s, stopS) > foldAlong + TERMINUS_STUB_M + TERMINUS_JUNCTION_M && !isSurveyedCover(w.s) ? w : null
  }
  /** Side offsets of the departure line as if its second track lay at the usual spacing, where the track lists of the kit have it. */
  const departureLeft = (s: number, left: number): number => {
    const spacing = evaluateTrack2LateralOffset(s)
    if (left >= 0 || spacing === DOUBLE_TRACK_SPACING_M) return left
    return left < -spacing ? left + spacing - DOUBLE_TRACK_SPACING_M : (left * DOUBLE_TRACK_SPACING_M) / spacing
  }
  // Neighbouring points share the corners of one terrain triangle.
  const ring0Memo = new Map<number, number>(), ring1Memo = new Map<number, number>(), ring2Memo = new Map<number, number>()
  const sampleGround = (x: number, z: number): ReturnType<KitPlacer['ground']> => {
    const wx = x + anchor.x
    const wz = z + anchor.z
    const w = path(x, z)
    placerWork.samples += 3
    // Where the arrival line runs beside a surveyed departure line, the ground belongs to the departure line.
    const own = surveyedRow?.(x, z)
    const survey = own && side && surface.sampleRing0TriangleHeight && Math.abs(own.left) < side.offsets[side.offsets.length - 1] && hasTrackside(side, own.past, SURVEYED_END_M) ? own : null
    const sample = () => {
      if (survey) {
        placerWork.samples++
        const y = surface.sampleRing0TriangleHeight!(surveyS + survey.past, -survey.left, ring0Memo).y - anchor.y
        return { low: y, mid: y, high: y }
      }
      const ev = surface.evaluateWorldSurface(wx, wz)
      const mid = typeof ev.height === 'number' ? ev.height : surface.sampleTerrainHeight(wx, wz)
      const t1 = surface.sampleGridTriangleHeight(wx, wz, RING1_GRID_STEP_M, ring1Memo).y
      const t2 = surface.sampleGridTriangleHeight(wx, wz, RING2_GRID_STEP_M, ring2Memo).y
      const absLat = Math.abs(ev.lateralM)
      const inRing0 = absLat <= RING0_MAX_LATERAL_M && Boolean(surface.sampleRing0TriangleHeight)
      const t0 = inRing0 ? surface.sampleRing0TriangleHeight!(ev.nearestS, ev.lateralM, ring0Memo).y : mid
      if (inRing0) placerWork.samples++
      // Match the actual rendered concentric ring rather than lifting Ring 1 valleys up to coarse Ring 2 triangles.
      let rendered = t1
      if (absLat <= RING0_MAX_LATERAL_M - 24) {
        rendered = t0
      } else if (absLat <= RING0_MAX_LATERAL_M) {
        rendered = Math.max(t0, t1)
      } else if (absLat > RING1_HALF_EXTENT_M - 160) {
        rendered = Math.max(t1, t2)
      }
      return {
        low: Math.min(mid, t0, t1, t2) - anchor.y,
        mid: mid - anchor.y,
        high: rendered - anchor.y
      }
    }
    const anchorS = spline.getAnchorS()
    const rebaseVersion = spline.getRebaseVersion?.() ?? 0
    const primary = withCacheFocus(surface, anchorS, rebaseVersion, w.s, sample)
    if (w.otherS === undefined) return primary
    const alt = withCacheFocus(surface, anchorS, rebaseVersion, w.otherS, sample)
    return {
      low: Math.min(primary.low, alt.low),
      mid: Math.min(primary.mid, alt.mid),
      high: primary.high
    }
  }
  const corners: ({ x: number; z: number; y: ReturnType<KitPlacer['ground']> } | undefined)[] = new Array(4096)
  let cornersVersion = stationKitTerrainVersion()
  const surveyedRow = side ? yield* departureIndex(spline, surveyS, anchor, side, Number.isFinite(foldAlong)) : null
  const placer: KitPlacer = {
    stationId,
    fx,
    fz,
    ...(side && surveyedRow ? {
      surveyed(x: number, z: number) {
        const w = surveyedRow(x, z)
        if (!w || Math.abs(w.left) > side.offsets[side.offsets.length - 1] || !hasTrackside(side, w.past, SURVEYED_END_M)) return null
        const cover = isSurveyedCover(surveyS + w.past)
        const openM = openingAway(side, w.past), over = openM > 0 ? tracksideHeight(side, w.past, -w.left) : 0
        return { railY: w.railY, left: w.left, over: cover && coverRoof(-w.left) === coverRoof(0) ? Math.max(over, coverRoof(0)) : over, cover, openM }
      }
    } : {}),
    ...(terrain && terrain.cellM > SURVEYED_CELL_M ? { maxSlope: 0.36 } : {}),
    lx: smp.flatLeft.x,
    lz: smp.flatLeft.z,
    ...(sourceYard?{runningDistance:(x:number,z:number)=>path(x,z).distance}:{}),
    track(x: number, z: number): [number, number] {
      placerWork.samples++
      if (sourceYard) { const w = path(x, z); return [w.s - stopS, w.left] }
      const a = fx * x + fz * z
      const straight = smp.flatLeft.x * x + smp.flatLeft.z * z
      if (a > foldAlong && Math.hypot(x, z) < TERMINUS_STRAIGHT_M) {
        const w = onDeparture(x, z)
        return w ? [-DEPARTURE_ALONG_M, departureLeft(w.s, w.left)] : [a, straight]
      }
      const w = path(x, z)
      const along = alongFromStop(w.s, stopS)
      if (along < foldAlong) return [along, w.left]
      if (a <= foldAlong) return [a, departureLeft(w.s, w.left)]
      return along > foldAlong + TERMINUS_STUB_M + TERMINUS_JUNCTION_M ? [-DEPARTURE_ALONG_M, departureLeft(w.s, w.left)] : [a, straight]
    },
    ground(x: number, z: number) {
      const level = terrain?.levels ? levelAt(terrain.levels, fx * x + fz * z, smp.flatLeft.x * x + smp.flatLeft.z * z) : null
      return level === null ? placer.openGround!(x, z) : { low: level, mid: level, high: level }
    },
    openGround(x: number, z: number) {
      if (cornersVersion !== stationKitTerrainVersion()) { cornersVersion = stationKitTerrainVersion(); corners.fill(undefined) }
      const slot = (Math.imul((x * 64) | 0, 0x9e3779b1) ^ Math.imul((z * 64) | 0, 0x85ebca6b)) >>> 20, hit = corners[slot]
      if (hit && hit.x === x && hit.z === z) return hit.y
      const y = sampleGround(x, z)
      corners[slot] = { x, z, y }
      return y
    },
    farBlocked(x: number, z: number, radiusM: number, corridor?: boolean): boolean {
      const wx = x + anchor.x, wz = z + anchor.z
      const w = path(x, z)
      return withCacheFocus(surface, spline.getAnchorS(), spline.getRebaseVersion?.() ?? 0, w.s, () => {
        const ev = surface.evaluateWorldSurface(wx, wz)
        const lake = legLakeOverStop(ev.nearestS)
        const waterY = lake != null ? evaluateElevation(legScapeStopS(ev.nearestS)) + lake : null
        if (legScapeCover(ev.nearestS, ev.lateralM)?.lake) return true
        if (waterY != null && typeof ev.height === 'number' && ev.height < waterY + 0.5) return true
        if (legScapeShare(ev.nearestS) > 0.5) {
          const along = Math.abs(alongFromStop(ev.nearestS, stopS))
          if (along > (corridor ? MEASURED_KIT_RELEASE_M : radiusM + 2_000)) return true
          // Beyond the station's 2 km inner kit, yield Ring B/C/D fillers in the near-track corridor (±200 m) to the open leg's own roads, overbridges and towns, while keeping measured corridor buildings (`kit.e`/`kit.ef`).
          if (!corridor && along > 2_000 && Math.abs(ev.lateralM) < 200) return true
        }
        return false
      })
    },
    line(along: number) {
      placerWork.samples++
      if (Number.isFinite(foldAlong) && along > foldAlong) {
        return { x: fx * along, z: fz * along, lx: smp.flatLeft.x, lz: smp.flatLeft.z, y: 0 }
      }
      const p = spline.sampleLocal(stopS + along)
      return { x: p.worldPos.x - anchor.x, z: p.worldPos.z - anchor.z, lx: p.flatLeft.x, lz: p.flatLeft.z, y: p.worldPos.y - anchor.y }
    },
    foldS: surveyS,
    departure(pastFoldM: number) {
      const p = spline.sampleLocal(surveyS + pastFoldM)
      return { x: p.worldPos.x - anchor.x, z: p.worldPos.z - anchor.z, lx: p.flatLeft.x, lz: p.flatLeft.z, y: p.worldPos.y - anchor.y }
    },
    routeS: (x: number, z: number) => path(x, z).s,
    lineSideM: (x: number, z: number) => sightLine ? sightLine(x, z).distance : Math.abs(path(x, z).left),
    committed: spline.bostonDeparture === true,
    rows(first: number, pitchM: number) {
      const out: KitLineRow[] = []
      const ranges: [number, number][] = Number.isFinite(foldAlong)
        ? [[-YARD_ROW_REACH_M, foldAlong], [foldAlong + TERMINUS_STUB_M, foldAlong + TERMINUS_STUB_M + (side ? Math.max(SURVEYED_ROW_REACH_M, surveyedM) : YARD_ROW_REACH_M)]]
        : [[-YARD_ROW_REACH_M, YARD_ROW_REACH_M]]
      ranges.forEach(([a0, a1], branch) => {
        for (let s = Math.ceil((stopS + a0 - first) / pitchM) * pitchM + first; s <= stopS + a1; s += pitchM) {
          placerWork.samples++
          const p = spline.sampleLocal(s), t2 = secondTrackAt(spline as LinePoints, s)
          out.push({ s, branch, x: p.worldPos.x - anchor.x, z: p.worldPos.z - anchor.z, lx: p.flatLeft.x, lz: p.flatLeft.z, railY: p.worldPos.y - anchor.y, secondTrackM: t2?.m ?? 0, secondUpM: t2?.up ?? 0 })
        }
      })
      return out
    },
    railY(x: number, z: number, ga: number) {
      placerWork.samples++
      if (sourceYard) return spline.sampleLocal(path(x, z).s).worldPos.y - anchor.y
      const a = fx * x + fz * z
      if (Number.isFinite(foldAlong) && ((a > foldAlong && Math.hypot(x, z) < TERMINUS_STRAIGHT_M) || ga > foldAlong)) {
        const d = a > foldAlong ? onDeparture(x, z) : null
        return d ? spline.sampleLocal(d.s).worldPos.y - anchor.y : 0
      }
      const w = path(x, z)
      return spline.sampleLocal(w.s).worldPos.y - anchor.y
    }
  }
  if (stationId === 'denver-union') {
    placer.sidingDeck = (along, left) => {
      // The station slab already spans 20th. Carry its shoulders across
      // the terrain taper too, so the ballast never falls to the roadway.
      if (along >= 380 && along <= 516 && Math.abs(left) < 18) return 'shared'
      const over = sidingDeckAt(stopS + along, left)
      return over === 'separate' ? 'separate' : over === 'under' ? 'shared' : undefined
    }
    placer.underpass = (along, left, margin, forPier) => {
      // Keep piers out of the trail and the river, including the RTD N spans
      // to the right of the main tracks and the upstream B/G flyover.
      if (left > 220 && left < 315 && along > 1245 && along < 1325) return true
      // Leave the whole cut open in the ground mesh. Piers can stand on
      // the banks, outside the diagonal trail and the adjacent water channel.
      if (forPier && Math.abs(left) < 35) {
        const trail = 1508 - left * (left > 0 ? 1.25 : 0.85)
        return along > trail - 6 - margin && along < trail + 49 + margin
      }
      return along > 1460 - margin && along < 1605 + margin && Math.abs(left) < 35
    }
  }
  if (stationId === 'rochester' || stationId === 'new-haven-union') placer.sidingDeck = (along, left) => {
    const over = sidingDeckAt(stopS + along, left)
    return over === 'water' ? 'separate' : over === 'under' ? 'shared' : undefined
  }
  if (stationId === 'omaha') {
    placer.sidingDeck = (along, left) => {
      const over = sidingDeckAt(stopS + along, left)
      return over === 'separate' ? 'separate' : over === 'under' ? 'shared' : undefined
    }
    placer.underpass = (along, left, margin) => sidingDeckAt(stopS + along, left, margin) !== undefined
  }
  if (side?.viaduct) placer.deckY = viaductDeck(side, placer)
  return placer
}

const sourceTerrainRegistrations=new WeakMap<object,{water:StationKitData['water'];radius:number|undefined}>()
export const hasSourceFrame = (id: string) => id === 'quebec-city'
/** Called before any geometry/terrain sample, in the bake and ordinary load. */
export function* prepareKitSourceFrame(data: StationKitData, placer: KitPlacer): Generator<void,void,void> {
  if(data.id==='quebec-city'&&data.railGuide) {
    const terrain=stationKitTerrain(data.id)
    if(terrain) {
      const changed=setStationTerrainSourceMapping(terrain,stationSourceMapping(data.railGuide,placer.line))
      const water=data.sourceWater??data.water,previous=sourceTerrainRegistrations.get(terrain)
      const waterChanged=water!==previous?.water||data.rM!==previous?.radius
      if(waterChanged&&water&&data.rM!==undefined) {
        setStationKitTerrainSourceWater(data.id,water,data.rM,1,false)
        sourceTerrainRegistrations.set(terrain,{water,radius:data.rM})
      }
      if(changed||waterChanged) setStationKitTerrain(data.id,terrain,true)
    }
    yield* prepareStationSource(data,placer)
  }
}

interface StreetPropCullCache {
  mesh: THREE.InstancedMesh
  /** True when the prop mesh lives under `bakedRoot` (rotated by `bakedRoot.rotation.y`), false when under `group`. */
  inBakedRoot: boolean
  totalCount: number
  matrices: Float32Array
  colors: Float32Array | null
  positions: Float32Array
  lastCamX: number
  lastCamY: number
  lastCamZ: number
  dirty: boolean
}

function boxMinDist(box: THREE.Box3, lx: number, ly: number, lz: number): number {
  const dx = lx < box.min.x ? box.min.x - lx : lx > box.max.x ? lx - box.max.x : 0
  const dy = ly < box.min.y ? box.min.y - ly : ly > box.max.y ? ly - box.max.y : 0
  const dz = lz < box.min.z ? box.min.z - lz : lz > box.max.z ? lz - box.max.z : 0
  return Math.hypot(dx, dy, dz)
}

function boxMaxDist(box: THREE.Box3, lx: number, ly: number, lz: number): number {
  const dx = Math.max(Math.abs(lx - box.min.x), Math.abs(lx - box.max.x))
  const dy = Math.max(Math.abs(ly - box.min.y), Math.abs(ly - box.max.y))
  const dz = Math.max(Math.abs(lz - box.min.z), Math.abs(lz - box.max.z))
  return Math.hypot(dx, dy, dz)
}

interface ActiveKit {
  key: string
  id: string
  stopS: number
  state: KitState
  data: (StationKitData & { harbour?: BostonHarbour }) | null
  bytes: number
  fetchStart: number
  fetchMs: number
  parseMs: number
  buildMs: number
  worstStepMs: number
  worstStepSamples: number
  anchor: THREE.Vector3
  basis: { fx: number; fz: number; lx: number; lz: number }
  frameVersion: number | undefined
  /** Yields `true` while it waits for the worker. */
  job: Generator<boolean | void, void, void> | null
  group: THREE.Group
  bakedRoot: THREE.Group
  heroRoot: THREE.Object3D | null
  heroDetailGroup: THREE.Object3D | null
  heroMeshes: THREE.Mesh[]
  heroCleanup: (() => void) | null
  yardTrains: YardTrainCar[]
  trainCleanup: (() => void) | null
  roadSplatTexture: THREE.Texture | null
  roadSplatMeta: RoadSplatMeta | null
  yardGround: THREE.Texture | null
  /** Tests for the mapped water of the kit. */
  waters: ((x: number, z: number) => boolean)[]
  banks: number[][]
  ringMeshes: Record<KitMeshGroup, THREE.Mesh[]>
  homes?: { pieces: EuHousePieces; group: THREE.Group }
  streetPropCaches: StreetPropCullCache[]
  ringStats: Record<KitMeshGroup, StationKitRingStat>
  placements: KitPlacement[]
  roadPaint: { zebra: number; centre: number; lane: number; dashPitch: number; motorwayPitch: number; dashDuty: number; doubleCentre: boolean; sleeper: number }
  country?: string
  brickShare: number
  sleeperKind: SleeperKind
  reveal: number
  releasing: boolean
  error?: string
  aborted: boolean
  progress: number
}

type KitRangeLookup = (s: number, rangeM: number) => { id: string; stopS: number; along: number }[]

type KitMeshGroup = RingId | 'Bfar' | 'roads'
const MESH_GROUPS: readonly KitMeshGroup[] = ['A', 'B', 'Bfar', 'C', 'D', 'roads']

function propDitherMask(uReveal: Node): Node {
  const ign = fract(float(52.9829189).mul(fract(dot(floor(screenCoordinate.xy), vec2(0.06711056, 0.00583715)))))
  return uReveal.greaterThanEqual(0.999).or(ign.lessThan(uReveal))
}

/** Lightweight 0-texture PBR vehicle material: glossy clearcoat paint, reflective glass, matte tyres, subtle dusk taillights & headlights. */
function createVehicleMaterial(uDaylight: Node, uWetness: Node, uSnowCover: Node, uReveal: Node, parkedLot: boolean): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25 })
  mat.name = parkedLot ? 'StationKitLotVehicles' : 'StationKitStreetVehicles'
  const vCol = attribute('color', 'vec3')
  const isTaillight = step(float(0.85), vCol.x).mul(step(vCol.y, float(0.22))).mul(step(vCol.z, float(0.22)))
  const isHeadlight = step(float(0.90), vCol.x).mul(step(float(0.84), vCol.y)).mul(step(vCol.z, float(0.78)))
  const isGlass = step(vCol.x, float(0.16)).mul(step(float(0.11), vCol.z)).mul(step(vCol.x.add(0.02), vCol.z))
  const isBody = step(float(0.85), vCol.x).mul(step(float(0.85), vCol.y)).mul(step(float(0.85), vCol.z))
  const isAlloy = step(float(0.45), vCol.x).mul(step(vCol.x, float(0.74)))
  const topSnow = smoothstep(float(0.68), float(0.92), normalWorld.y).mul(uSnowCover.mul(0.55)).clamp(0, 0.55)
  mat.colorNode = mix(vec3(1, 1, 1), vec3(0.92, 0.95, 0.99), topSnow)
  const baseRough = mix(float(0.86), float(0.22), isBody)
  const roughGlass = mix(baseRough, float(0.09), isGlass)
  mat.roughnessNode = mix(roughGlass, float(0.28), isAlloy).sub(uWetness.mul(0.14)).clamp(0.06, 0.92)
  mat.metalnessNode = isBody.mul(0.32).max(isAlloy.mul(0.72)).max(isGlass.mul(0.18))
  // Strictly ascending smoothstep edges for WGSL conformance: night = 0 at midday, 1 at dusk/night.
  const night = float(1).sub(smoothstep(float(0.16), float(0.62), uDaylight))
  const instHash = fract(sin(float(instanceIndex).mul(19.193).add(parkedLot ? 7.31 : 1.17)).mul(43758.5453))
  const tailLit = step(float(parkedLot ? 0.70 : 0.22), instHash)
  const headLit = step(float(parkedLot ? 0.88 : 0.58), instHash)
  const dayTail = color('#680c08').mul(isTaillight).mul(0.28)
  // ACES-tuned subtle ruby-red LED taillights & warm headlights at dusk/night (0 in daylight)
  const duskTail = color('#ff381c').mul(isTaillight).mul(tailLit).mul(night).mul(parkedLot ? 4.8 : 5.6)
  const duskHead = color('#fff1cc').mul(isHeadlight).mul(headLit).mul(night).mul(parkedLot ? 2.4 : 3.2)
  mat.emissiveNode = dayTail.add(duskTail).add(duskHead)
  mat.maskNode = propDitherMask(uReveal)
  return mat
}

/** Lightweight 0-texture PBR material for instanced 3D rooftop mechanicals (HVAC chillers, penthouses, timber water towers). */
function createRooftopMaterial(uWetness: Node, uSnowCover: Node, uReveal: Node): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.14 })
  mat.name = 'StationKitRooftopProps'
  const topSnow = smoothstep(float(0.62), float(0.90), normalWorld.y).mul(uSnowCover.mul(0.72)).clamp(0, 0.75)
  mat.colorNode = mix(vec3(1, 1, 1), vec3(0.90, 0.94, 0.99), topSnow)
  mat.roughnessNode = float(0.78).sub(uWetness.mul(0.24)).clamp(0.25, 0.92)
  mat.maskNode = propDitherMask(uReveal)
  return mat
}

function emptyStats(): Record<KitMeshGroup, StationKitRingStat> {
  const z = () => ({ triangles: 0, meshes: 0, buildings: 0 })
  return { A: z(), B: z(), Bfar: z(), C: z(), D: z(), roads: z() }
}

/**
 * Real surroundings of kit stations (rings A–D of docs/landscape/stations). Holds one or more loaded/built station
 * kits simultaneously (for close stops < 62 km apart), takes each kit from its station pack (StationPackLoader, usually
 * prefetched) when the train is within STATION_KIT_LOAD_M of the stop, builds geometry within a shared per-frame time
 * budget prioritized nearest-first, compiles it off the frame, fades each kit independently, and frees it beyond
 * STATION_KIT_RELEASE_M.
 */
export class StationSurroundingsSystem {
  public readonly group = new THREE.Group()
  private readonly mats: StationKitMaterials
  private readonly uDaylight: Node
  private readonly kits = new Map<string, ActiveKit>()
  private readonly ringOn: Record<RingId, boolean> = { A: true, B: true, C: true, D: true }
  private cameraPos: THREE.Vector3 | null = null
  readonly towns: LegTowns
  /** The houses of the leg to Portland. Near Allston both legs have theirs. */
  readonly northTowns: LegTowns
  private lastTrainS = 0
  private roadIsolation: 0 | 1 | 2 = 0
  private booting = false
  private jumpCurtainActive = false
  private bindHero: ((id: string, heroRoot: THREE.Object3D) => () => void) | null
  private bindYardTrains: YardTrainBinder | null = null
  private readonly uWirePxScale = uniform(0.00075)
  private readonly wireMat = createCatenaryWireMaterial(this.uWirePxScale)
  private readonly vehicleMat: THREE.MeshStandardNodeMaterial
  private readonly lotVehicleMat: THREE.MeshStandardNodeMaterial
  private readonly rooftopMat: THREE.MeshStandardNodeMaterial
  private vehicleGeos: StreetPropGeometries | null = null
  private rooftopGeos: RooftopPropGeometries | null = null

  constructor(
    private readonly spline: StationSplineLike,
    private readonly surface: StationSurfaceLike,
    uniforms: {
      uDaylight: Node
      uWetness: Node
      uSnowCover: Node
      uSnowLineM?: Node
      uElevDatumM?: Node
      uFreshSnow?: Node
      uArcticFactor?: Node
    },
    private readonly compile: ((obj: THREE.Object3D) => Promise<void>) | null = null,
    private readonly fetchKit: (id: string) => Promise<string> = stationKitText,
    private readonly preparePrereqs: (id: string) => Promise<void> = fetchKit === stationKitText ? prepareStationKitPrereqs : async () => {},
    private readonly kitsInRange: KitRangeLookup = stationKitsInRange,
    private readonly fetchScene: (id: string) => Promise<ArrayBuffer | null> = fetchKit === stationKitText ? stationKitScene : async () => null,
    private readonly fetchHero: (id: string) => Promise<ArrayBuffer | null> = fetchKit === stationKitText ? stationKitHero : async () => null,
    bindHero: ((id: string, heroRoot: THREE.Object3D) => () => void) | null = null,
    private readonly fetchRoadSplat: (id: string) => Promise<RoadSplatAsset | null> = fetchKit === stationKitText ? stationKitRoadSplat : async () => null,
    private readonly decodeRoadSplat: (bytes: ArrayBuffer) => Promise<THREE.Texture | null> = decodeRoadSplatTexture,
    private readonly onRoadSplatRelease: ((tex: THREE.Texture) => void) | null = null,
    private readonly fetchCorridor = stationKitCorridor,
    private readonly fetchLandmarks: (id: string) => Promise<ArrayBuffer | null> = fetchKit === stationKitText ? stationKitLandmarks : async () => null,
    crossingResources?: import('./LegTowns').CrossingResources
  ) {
    this.group.name = 'StationSurroundings'
    this.uDaylight = uniforms.uDaylight
    this.mats = createStationKitMaterials(uniforms.uDaylight, uniforms.uWetness, uniforms.uSnowCover, {
      uSnowLineM: uniforms.uSnowLineM,
      uElevDatumM: uniforms.uElevDatumM,
      uFreshSnow: uniforms.uFreshSnow,
      uArcticFactor: uniforms.uArcticFactor
    })
    this.vehicleMat = createVehicleMaterial(uniforms.uDaylight, uniforms.uWetness, uniforms.uSnowCover, this.mats.uReveal, false)
    this.lotVehicleMat = createVehicleMaterial(uniforms.uDaylight, uniforms.uWetness, uniforms.uSnowCover, this.mats.uReveal, true)
    this.rooftopMat = createRooftopMaterial(uniforms.uWetness, uniforms.uSnowCover, this.mats.uReveal)
    const townCars = () => ({ geos: this.getVehicleGeos(), material: this.lotVehicleMat })
    this.towns = new LegTowns(spline, surface, this.mats.facade, this.mats.road, () => portlandLeg(spline.portland, 'west'), 'line', uniforms.uDaylight, townCars, crossingResources)
    this.northTowns = new LegTowns(spline, surface, this.mats.facade, this.mats.road, () => portlandLeg(spline.portland, 'north') ?? false, 'fork', uniforms.uDaylight, townCars, crossingResources)
    this.bindHero = bindHero
  }

  public setHeroBinder(binder: ((id: string, heroRoot: THREE.Object3D) => () => void) | null): void {
    this.bindHero = binder
  }

  public setYardTrainBinder(binder: YardTrainBinder | null): void {
    this.bindYardTrains = binder
    for (const k of this.kits.values()) if (k.state === 'ready') this.bindTrains(k)
  }

  private kitKey(id: string, stopS: number): string {
    return `${id}@${Math.round(stopS)}`
  }

  private matchesFrame(k: ActiveKit): boolean {
    return k.frameVersion === this.spline.getFrameVersion?.()
  }

  private activeKitsInRange(trainS: number, rangeM: number): readonly StationKitStop[] {
    return this.kitsInRange(trainS, rangeM).filter((k) => stationKitInActiveRange(k.id, k.stopS, trainS, rangeM))
  }

  update(trainS: number, dt: number, cameraPos: THREE.Vector3 | null = null, camera?: THREE.Camera): void {
    if (camera instanceof THREE.PerspectiveCamera) this.uWirePxScale.value = wirePxScale(camera)
    this.lastTrainS = trainS
    for (const k of [...this.kits.values()]) {
      if (!this.matchesFrame(k)) this.freeKit(k.key)
    }

    const keepList = this.activeKitsInRange(trainS, STATION_KIT_RELEASE_M)
    const keepKeys = new Set(keepList.map((k) => this.kitKey(k.id, k.stopS)))
    for (const k of this.kits.values()) {
      k.releasing = !keepKeys.has(k.key)
    }
    for (const near of this.activeKitsInRange(trainS, STATION_KIT_LOAD_M)) {
      const key = this.kitKey(near.id, near.stopS)
      if (!this.kits.has(key)) this.start(near.id, near.stopS)
    }

    // The cover waits for all of it: first the stations, then the houses of the line, in one budget.
    const covered = this.booting || this.isCurtainActive()
    const townMs = this.held || (covered && [...this.kits.values()].some((k) => k.state === 'building')) ? 0 : this.getBuildBudgetMs()
    const t0 = performance.now()
    this.towns.update(trainS, dt, townMs)
    this.northTowns.update(trainS, dt, covered && this.towns.pending ? 0 : townMs)

    if (this.kits.size === 0) {
      this.mats.uReveal.value = 0
      this.mats.setRoadSplat(null)
      setYardGround(null)
      return
    }

    const ordered = this.orderedKits(trainS)
    // One budget for the towns of the line and all building kits, nearest kit first. A kit always gets a step.
    let remainingMs = this.held ? 0 : Math.max(KIT_LEAST_MS, this.getBuildBudgetMs() - (covered ? 0 : performance.now() - t0))
    for (const k of ordered) {
      if (k.state === 'building' && k.job && remainingMs > 0) {
        remainingMs -= this.stepBuild(k, remainingMs)
      }
    }

    this.cameraPos = cameraPos
    const o = this.spline.originOffset
    let primaryReveal = 0
    let primarySet = false
    for (const k of ordered) {
      if (k.state === 'ready' || k.releasing) {
        const target = k.releasing ? 0 : 1
        const step = dt / REVEAL_SECONDS
        k.reveal = target > k.reveal ? Math.min(target, k.reveal + step) : Math.max(target, k.reveal - step)
        if (k.releasing && (k.reveal <= 0 || k.state !== 'ready')) {
          this.freeKit(k.key)
          continue
        }
      }
      if (!primarySet) {
        primaryReveal = k.reveal
        primarySet = true
      }
      this.syncKitReveal(k)
      k.group.position.set(k.anchor.x - o.x, k.anchor.y - o.y, k.anchor.z - o.z)
      this.applyRingVisibility(k)
      if (k.homes) {
        k.homes.group.visible = this.ringOn.B && !this.roadIsolation
        const train = this.spline.sampleLocal(trainS).worldPos
        k.homes.pieces.show(train.x - k.anchor.x, train.z - k.anchor.z)
        for (const m of k.homes.group.children) m.userData.kitReveal = k.reveal
      }
    }
    this.mats.uReveal.value = primaryReveal
    this.mats.setRoadSplat(this.getActiveRoadSplat())
    const yard = ordered.find((k) => k.yardGround && k.reveal > 0)
    setYardGround(yard?.yardGround ?? null, yard?.group.position.x, yard?.group.position.z, yard?.reveal)
  }

  /**
   * A jump or a clock reset: any kit the train is no longer near goes at once instead of fading out over
   * REVEAL_SECONDS, which would draw it for seconds around the new stop.
   */
  dropUnlessNear(trainS: number): void {
    const keepKeys = new Set(this.activeKitsInRange(trainS, STATION_KIT_RELEASE_M).map((k) => this.kitKey(k.id, k.stopS)))
    for (const k of [...this.kits.values()]) {
      // Dispose lights, road splats and vegetation masks before the streamer
      // rebuilds the same kilometre in a different frame, without a fade.
      if (k.releasing || !this.matchesFrame(k) || !keepKeys.has(k.key)) this.freeKit(k.key)
    }
  }

  /** While the initial boot loading screen is up: a bigger build slice per frame, and kits show at once when ready. */
  setBooting(on: boolean): void {
    this.booting = on
  }

  /** Strictly while the entry or station-jump curtain is active: raise build slice from 3 ms to 12 ms. */
  setJumpCurtainActive(on: boolean): void {
    this.jumpCurtainActive = on
  }

  isCurtainActive(): boolean {
    return this.jumpCurtainActive || isStationKitCurtainActive()
  }

  /** Active per-frame build budget (ms): 14 ms initial boot, 12 ms entry/jump curtain, 3 ms live driving. */
  getBuildBudgetMs(): number {
    if (this.booting) return BOOT_BUILD_BUDGET_MS
    if (this.isCurtainActive()) return JUMP_CURTAIN_BUILD_BUDGET_MS
    return liveMs(BUILD_BUDGET_MS)
  }

  /** Nothing is built on land that is still being made. Files go on loading. */
  held = false

  /** A station with its own source frame moves the land under it: the land waits for its file. */
  sourceFramePending(trainS: number): boolean {
    return this.activeKitsInRange(trainS, STATION_KIT_LOAD_M).some((near) => {
      if (!hasSourceFrame(near.id)) return false
      const k = this.kits.get(this.kitKey(near.id, near.stopS))
      return !k || (k.state === 'loading' && !k.data)
    })
  }

  /** Whether any kit near `trainS` still has work to do before it is drawn, and combined progress (0..1). */
  bootState(trainS: number): { pending: boolean; progress: number; terminalError?: boolean } {
    const wanted = this.activeKitsInRange(trainS, STATION_KIT_LOAD_M)
    if (wanted.length === 0) return { pending: false, progress: 1 }
    let pending = false
    let sum = 0
    for (const near of wanted) {
      const k = this.kits.get(this.kitKey(near.id, near.stopS))
      if (!k || !this.matchesFrame(k)) {
        pending = true
      } else if (k.state === 'error' && this.spline.bostonDeparture && k.id === 'boston-south') {
        return { pending: false, progress: 0, terminalError: true }
      } else if (k.state === 'ready' || k.state === 'error') {
        sum += 1
      } else {
        pending = true
        sum += k.state === 'compiling' ? 0.97 : k.progress
      }
    }
    return { pending, progress: sum / wanted.length }
  }

  setRingVisible(flags: Partial<Record<RingId, boolean>>): void {
    for (const r of RING_IDS) if (typeof flags[r] === 'boolean') this.ringOn[r] = flags[r]!
    for (const k of this.kits.values()) this.applyRingVisibility(k)
  }

  /** The first kit group fading out after the train left its range (test hook: a jump leaves it behind). */
  releasingGroupForTest(): THREE.Object3D | null {
    for (const k of this.kits.values()) if (k.releasing) return k.group
    return null
  }

  getDiagnostics(): StationSurroundingsDiagnostics {
    return {
      rings: { ...this.ringOn },
      stations: this.orderedKits(this.lastTrainS).map((k) => ({
        id: k.id,
        state: k.state,
        stopS: k.stopS,
        bytes: k.bytes,
        fetchMs: Math.round(k.fetchMs),
        parseMs: Math.round(k.parseMs * 10) / 10,
        buildMs: Math.round(k.buildMs),
        worstStepMs: Math.round(k.worstStepMs * 10) / 10,
        worstStepSamples: k.worstStepSamples,
        reveal: Math.round(k.reveal * 100) / 100,
        rings: JSON.parse(JSON.stringify(k.ringStats)),
        ...(k.error ? { error: k.error } : {})
      }))
    }
  }

  getLayout(id: string): StationLayoutExport | null {
    const k = this.findKitById(id, true)
    if (!k) return null
    const smp = this.spline.sampleLocal(k.stopS)
    const fl = Math.hypot(smp.tangent.x, smp.tangent.z) || 1
    const fx = smp.tangent.x / fl, fz = smp.tangent.z / fl
    const lx = smp.flatLeft.x, lz = smp.flatLeft.z
    const ox = smp.worldPos.x - k.anchor.x, oz = smp.worldPos.z - k.anchor.z
    return {
      id,
      placements: k.placements.map((p) => {
        const local: [number, number][] = []
        for (let i = 0; i < p.xz.length; i += 2) {
          const dx = p.xz[i] - ox, dz = p.xz[i + 1] - oz
          local.push([Math.round((dx * fx + dz * fz) * 100) / 100, Math.round((dx * lx + dz * lz) * 100) / 100])
        }
        return { ring: p.ring, index: p.index, heightM: p.heightM, ...(p.clearM ? { clearM: p.clearM } : {}), local }
      })
    }
  }

  /** Active corridor Road-Splat SDF texture + scene-space UV transform for the nearest revealed kit, or null. */
  getActiveRoadSplat(): ActiveRoadSplat | null {
    const o = this.spline.originOffset
    for (const k of this.orderedKits(this.lastTrainS)) {
      if (!k.roadSplatTexture || !k.roadSplatMeta || k.reveal <= 0) continue
      return {
        id: k.id,
        texture: k.roadSplatTexture,
        meta: k.roadSplatMeta,
        reveal: k.reveal,
        ...computeRoadSplatUvTransform(k.roadSplatMeta, k.anchor, o, k.basis)
      }
    }
    return null
  }

  dispose(): void {
    for (const key of [...this.kits.keys()]) this.freeKit(key)
    this.towns.dispose()
    this.northTowns.dispose()
    this.mats.dispose()
    this.wireMat.dispose()
    this.vehicleMat.dispose()
    this.lotVehicleMat.dispose()
    this.rooftopMat.dispose()
    if (this.vehicleGeos) {
      for (const g of Object.values(this.vehicleGeos)) g.dispose()
      this.vehicleGeos = null
    }
    if (this.rooftopGeos) {
      for (const g of Object.values(this.rooftopGeos)) g.dispose()
      this.rooftopGeos = null
    }
    this.group.removeFromParent()
  }

  private orderedKits(trainS: number): ActiveKit[] {
    return [...this.kits.values()].sort((a, b) => Math.abs(alongFromStop(trainS, a.stopS)) - Math.abs(alongFromStop(trainS, b.stopS)))
  }

  private findKitById(id: string, readyOnly = false): ActiveKit | null {
    for (const k of this.orderedKits(this.lastTrainS)) {
      if (k.id === id && (!readyOnly || k.state === 'ready')) return k
    }
    return null
  }

  private start(id: string, stopS: number): void {
    const local = id === 'boston-south'
    const smp = this.spline.sampleLocal(stopS)
    const fl = Math.hypot(smp.tangent.x, smp.tangent.z) || 1
    const group = new THREE.Group()
    group.name = `StationKit_${id}`
    const bakedRoot = new THREE.Group()
    bakedRoot.name = `StationKit_${id}_Baked`
    bakedRoot.rotation.y = Math.atan2(smp.tangent.x / fl, smp.tangent.z / fl)
    bakedRoot.matrixAutoUpdate = false
    bakedRoot.updateMatrix()
    group.add(bakedRoot)
    const key = this.kitKey(id, stopS)
    const country = GLOBAL_STATIONS[getStationIndexById(id) - 1]?.country
    const sleeperKind = sleeperKindAtS(stopS)
    const roadPaint = { ...roadMarkingColours(country), sleeper: new THREE.Color(SLEEPER_PATTERN_COLOUR[sleeperKind]).getHex() }
    const brickShare = country === 'USA' || country === 'Canada' || country === 'United Kingdom' ? 1 : 0
    const kit: ActiveKit = {
      key,
      id,
      stopS,
      state: 'loading',
      data: null,
      bytes: 0,
      fetchStart: performance.now(),
      fetchMs: 0,
      parseMs: 0,
      buildMs: 0,
      worstStepMs: 0,
      worstStepSamples: 0,
      anchor: local ? southOrigin(smp.worldPos, smp.flatLeft) : smp.worldPos.clone(),
      basis: { fx: smp.tangent.x / fl, fz: smp.tangent.z / fl, lx: smp.flatLeft.x, lz: smp.flatLeft.z },
      frameVersion: this.spline.getFrameVersion?.(),
      job: null,
      group,
      bakedRoot,
      heroRoot: null,
      heroDetailGroup: null,
      heroMeshes: [],
      heroCleanup: null,
      yardTrains: [],
      trainCleanup: null,
      roadSplatTexture: null,
      roadSplatMeta: null,
      yardGround: null,
      waters: [],
      banks: [],
      ringMeshes: { A: [], B: [], Bfar: [], C: [], D: [], roads: [] },
      streetPropCaches: [],
      ringStats: emptyStats(),
      placements: [],
      roadPaint,
      country,
      brickShare,
      sleeperKind,
      reveal: 0,
      releasing: false,
      aborted: false,
      progress: 0
    }
    this.kits.set(key, kit)
    setSimpleStation(id, false)
    Promise.all([
      this.fetchKit(id),
      this.preparePrereqs(id),
      this.fetchScene(id),
      this.fetchHero(id),
      local ? this.fetchCorridor(id) : null,
      this.fetchRoadSplat(id).catch(() => null),
      this.fetchLandmarks(id).catch(() => null)
    ]).then(
      async ([text, , sceneBuf, heroBuf, corridorBuf, roadSplat, landmarksBuf]) => {
        if (kit.aborted) return
        if (local && (!sceneBuf?.byteLength || !heroBuf?.byteLength || !corridorBuf?.byteLength)) throw new Error('Incomplete Boston terminal')
        kit.bytes = text.length + (sceneBuf?.byteLength ?? 0) + (heroBuf?.byteLength ?? 0) + (corridorBuf?.byteLength ?? 0) + (roadSplat?.bytes.byteLength ?? 0) + (landmarksBuf?.byteLength ?? 0)
        const t0 = performance.now()
        kit.fetchMs = t0 - kit.fetchStart
        const data = unpackKitRows(JSON.parse(text) as NonNullable<ActiveKit['data']>)
        if(data.id==='quebec-city'&&data.railGuide) {
          // Wait for Engine's next frame to rebase WorldSpline onto the just-loaded track.bin
          // before caching stationSourceMapping (otherwise an un-rebased spline folds near -1800 m).
          if(typeof requestAnimationFrame==='function') await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
          if(kit.aborted) return
          for(const _ of prepareKitSourceFrame(data,makePlacer(this.spline,this.surface,kit.stopS,kit.anchor))) {
            if(kit.aborted) return
            await new Promise<void>(resolve=>setTimeout(resolve,0))
          }
        }
        if (id === 'boston-south' && data.harbour) data.lc ??= data.harbour.lc
        kit.data = data
        this.registerBuiltUp(kit, data)
        const disposeGltfScene = (sc: THREE.Object3D) => {
          sc.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.geometry.dispose()
              if (obj instanceof THREE.InstancedMesh) obj.dispose()
              const m = obj.material
              if (Array.isArray(m)) m.forEach((x) => x.dispose())
              else m?.dispose()
            }
          })
        }
        if (roadSplat && roadSplat.bytes.byteLength > 0) {
          const tex = await this.decodeRoadSplat(roadSplat.bytes).catch(() => null)
          if (kit.aborted) {
            if (tex) disposeRoadSplatTexture(tex)
            return
          }
          if (tex) {
            kit.roadSplatTexture = tex
            kit.roadSplatMeta = roadSplat.meta
          }
        }
        if (sceneBuf && sceneBuf.byteLength > 0) {
          const gltf = await (await getKitGltfParser()).parseAsync(sceneBuf, '')
          if (kit.aborted) {
            disposeGltfScene(gltf.scene)
            return
          }
          this.mountBakedScene(kit, gltf.scene, data)
        }
        if (heroBuf && heroBuf.byteLength > 0) {
          const gltf = await (await getKitGltfParser()).parseAsync(heroBuf, '')
          if (kit.aborted) {
            disposeGltfScene(gltf.scene)
            return
          }
          if (local && !gltf.scene.getObjectByName('socket_buffer_4')) {
            disposeGltfScene(gltf.scene)
            throw new Error('Boston terminal missing track 4')
          }
          if (corridorBuf) {
            // Keep one station transform and one material/culling pass for both parts.
            // They share the same Blender root, including its axis conversion.
            try {
              const corridor = await (await getKitGltfParser()).parseAsync(corridorBuf, '')
              const root = gltf.scene.getObjectByName('BostonSouth')
              const remote = corridor.scene.getObjectByName('BostonSouth')
              if (kit.aborted || !root || !remote || !remote.getObjectByName('NEC_Campus_edge')) {
                disposeGltfScene(corridor.scene)
                if (!kit.aborted) throw new Error('Invalid Boston corridor')
                disposeGltfScene(gltf.scene)
                return
              }
              for (const child of [...remote.children]) root.add(child)
            } catch (error) {
              disposeGltfScene(gltf.scene)
              throw error
            }
          }
          if (landmarksBuf && landmarksBuf.byteLength > 0) {
            const lm = await (await getKitGltfParser()).parseAsync(landmarksBuf, '')
            if (kit.aborted) {
              disposeGltfScene(lm.scene)
              disposeGltfScene(gltf.scene)
              return
            }
            for (const child of [...lm.scene.children]) gltf.scene.add(child)
          }
          this.mountHeroScene(kit, gltf.scene)
          if (id === 'boston-south') this.addTerminalTracks(kit)
        } else if (landmarksBuf && landmarksBuf.byteLength > 0) {
          const lm = await (await getKitGltfParser()).parseAsync(landmarksBuf, '')
          if (kit.aborted) {
            disposeGltfScene(lm.scene)
            return
          }
          this.mountHeroScene(kit, lm.scene)
        }
        kit.parseMs = performance.now() - t0
        kit.job = this.buildJob(kit)
        kit.state = 'building'
      }
    ).catch((err: unknown) => {
      if (kit.aborted) return
      kit.state = 'error'
      setSimpleStation(id, true)
      kit.error = err instanceof Error ? err.message : String(err)
    })
  }

  /** Moves the mapped water out of a street mesh into the water of the game. */
  private addWater(kit: ActiveKit, streets: THREE.BufferGeometry, matrix: THREE.Matrix4, name: string): void {
    // The Maumee already has a channel below the rail datum. Use the
    // terrain-following banks, without dropping its water a second time.
    const bedded = kit.id === 'toledo' || kit.id === 'boston-south' || kit.id === 'iqaluit' || kit.id === 'pangnirtung' || kit.id === 'qikiqtarjuaq' || kit.id === 'kimmirut' || kit.id === 'quaqtaq-portal' || Boolean(stationKitTerrain(kit.id)?.trackside?.rivers)
    const built = (x: number, z: number) => stationKitCorridorCover(kit.anchor.x + x, kit.anchor.z + z) >= STATION_KIT_CITY_TILE_COVER
    // The harbour of Boston stands between granite walls, the Inn and the Sill between earth banks.
    // An ordinary quay drops only 1.1 m. Carry the bank all the way from
    // the graded polar station pads to the mapped coastline at sea level.
    const polarNunavik = POLAR_NUNAVIK_STATIONS.has(kit.id)
    const polar = kit.id === 'qikiqtarjuaq' || polarNunavik || GLOBAL_STATIONS[getStationIndexById(kit.id) - 1].country === 'Greenland'
    const bankReachM = polarNunavik ? 2200 : 850
    const bankGrade = polar ? (x: number, z: number) => {
      if (Math.hypot(x, z) > bankReachM) return undefined
      return this.surface.sampleTerrainHeight(kit.anchor.x + x, kit.anchor.z + z) - kit.anchor.y
    // The dam separates two water levels by 18.5 m. Carry each shore up
    // to the local ground, including the high tailrace banks below the crest.
    } : kit.id === 'menihek' ? (x: number, z: number) => {
      if (Math.hypot(x, z) > 3000) return undefined
      const { height } = this.surface.evaluateWorldSurface(kit.anchor.x + x, kit.anchor.z + z)
      return height == null ? undefined : height - kit.anchor.y
    } : kit.id === 'new-haven-union' ? (x: number, z: number) => {
      const radius = Math.hypot(x, z)
      if (Math.abs(radius - 1557) > 180 && Math.abs(radius - 2310) > 180) return undefined
      const surface = this.surface.evaluateWorldSurface(kit.anchor.x + x, kit.anchor.z + z)
      const along = surface.nearestS - kit.stopS
      if (surface.height == null || Math.abs(surface.lateralM) > 170 ||
          (Math.abs(along + 1568.5) > 170 && Math.abs(along - 2510.5) > 170)) return undefined
      return surface.height - kit.anchor.y
    } : undefined
    const keepEdge = polar ? (x: number, z: number, ox: number, oz: number, y: number) => {
      // Never build shoreline berms or banks along clipped open-ocean kit square boundaries.
      const outY = this.surface.sampleTerrainHeight(kit.anchor.x + x + ox * 16, kit.anchor.z + z + oz * 16)
      return outY > kit.anchor.y + y + 0.15
    } : undefined
    const own = takeKitWater(streets, matrix, !bedded, !bedded ? built : (x, z) => kit.id === 'boston-south' && (Math.hypot(x, z) < HARBOUR_WALLS_M || built(x, z)), bankGrade, polar, keepEdge)
    if (!own) return
    kit.waters.push(own.contains)
    kit.banks.push(own.banks)
    setStationKitWater(kit.key, { originX: kit.anchor.x, originY: kit.anchor.y, originZ: kit.anchor.z, contains: kit.waters, banks: kit.banks })
    const add = (mesh: THREE.Mesh) => {
      mesh.matrixAutoUpdate = false
      mesh.userData.kitReveal = kit.reveal
      mesh.userData.kitRoadPaint = kit.roadPaint
      mesh.userData.kitBrickShare = kit.brickShare
      kit.ringMeshes.roads.push(mesh)
      kit.group.add(mesh)
    }
    const isGreenlandKit = GLOBAL_STATIONS[getStationIndexById(kit.id) - 1]?.country === 'Greenland'
    const arcticKit = kit.id === 'iqaluit' || kit.id === 'pangnirtung' || kit.id === 'qikiqtarjuaq' || kit.id === 'kimmirut' || kit.id === 'quaqtaq-portal' || isGreenlandKit
    // At Qikiqtarjuaq, Quaqtaq Portal, and Kimmirut, FjordWaterPlane renders the continuous ocean at sea level (y = 0).
    // At Kimmirut, the coarse 150 m DEM lifts the 77 km ocean polygon's shoreline triangles up to +20..+30 m right
    // across the Glasgow Inlet viaduct piers, so suppress the kit water mesh completely and let FjordWaterPlane own y = 0.
    // At Qikiqtarjuaq and Quaqtaq Portal, filter sea-level triangles so only elevated upland ponds draw from the kit.
    if (kit.id === 'kimmirut' && own.water.index) {
      own.water.setIndex([])
    } else if ((kit.id === 'qikiqtarjuaq' || kit.id === 'quaqtaq-portal') && own.water.index) {
      const pos = own.water.getAttribute('position')
      const idx = own.water.index
      const kept: number[] = []
      const seaCutoffLocalY = 0.45 - kit.anchor.y
      for (let k = 0; k < idx.count; k += 3) {
        const a = idx.getX(k), b = idx.getX(k + 1), c = idx.getX(k + 2)
        if (pos.getY(a) > seaCutoffLocalY || pos.getY(b) > seaCutoffLocalY || pos.getY(c) > seaCutoffLocalY) {
          kept.push(a, b, c)
        }
      }
      own.water.setIndex(kept)
    }
    const mesh = waterMesh(own.water, KIT_WATER[kit.id] ?? (polar ? 'sea' : 'city'), `${name.replace(/_water$/, '')}_water`, bedded || isGreenlandKit ? 'laid' : 'quay')
    // Baffin & Greenland coastal/tundra beds slope naturally into the water without vertical quay walls or landMask cutouts.
    if (arcticKit) mesh.userData.noLandCut = true
    if (!own.water.index || own.water.index.count > 0) add(mesh)
    else own.water.dispose()
    if (own.slopes && !arcticKit) add(own.slopes)
    if (!own.walls) return
    const walls = new THREE.Mesh(own.walls, this.mats.road)
    walls.name = `${name}_quays`
    walls.receiveShadow = true
    add(walls)
  }

  private registerStreetPropCache(kit: ActiveKit, mesh: THREE.InstancedMesh, inBakedRoot: boolean): void {
    const n = mesh.count
    mesh.userData.totalInstances = n
    if (n === 0) return
    const matArr = mesh.instanceMatrix.array as Float32Array
    const matrices = new Float32Array(n * 16)
    matrices.set(matArr.subarray(0, n * 16))
    const positions = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const o = i * 16
      positions[i * 3] = matrices[o + 12]
      positions[i * 3 + 1] = matrices[o + 13]
      positions[i * 3 + 2] = matrices[o + 14]
    }
    let colors: Float32Array | null = null
    if (mesh.instanceColor) {
      const colArr = mesh.instanceColor.array as Float32Array
      colors = new Float32Array(n * 3)
      colors.set(colArr.subarray(0, n * 3))
    }
    kit.streetPropCaches.push({
      mesh,
      inBakedRoot,
      totalCount: n,
      matrices,
      colors,
      positions,
      lastCamX: Number.POSITIVE_INFINITY,
      lastCamY: Number.POSITIVE_INFINITY,
      lastCamZ: Number.POSITIVE_INFINITY,
      dirty: true
    })
  }

  private mountBakedScene(kit: ActiveKit, scene: THREE.Group, data: StationKitData): void {
    const nodes: THREE.Mesh[] = []
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) nodes.push(obj)
    })
    for (const mesh of nodes) {
      const origMat = mesh.material
      const geom = mesh.geometry
      if (geom.hasAttribute('_tint')) {
        geom.setAttribute('tint', geom.getAttribute('_tint'))
        geom.deleteAttribute('_tint')
      }
      if (geom.hasAttribute('_span')) {
        geom.setAttribute('span', geom.getAttribute('_span'))
        geom.deleteAttribute('_span')
      }
      const rawRing = mesh.userData?.ring
      const ring: KitMeshGroup = rawRing === 'A' || rawRing === 'B' || rawRing === 'Bfar' || rawRing === 'C' || rawRing === 'D' || rawRing === 'roads' ? rawRing : 'A'
      const isInst = mesh instanceof THREE.InstancedMesh
      const { leafy, hedges } = mesh.userData.leafy ? { leafy: true } : splitHedges(mesh.name, geom)
      if (hedges) {
        delete mesh.userData.triangles
        const sibling = new THREE.Mesh(hedges)
        sibling.name = `${mesh.name}_hedges`
        sibling.position.copy(mesh.position)
        sibling.quaternion.copy(mesh.quaternion)
        sibling.scale.copy(mesh.scale)
        sibling.userData = { ...mesh.userData, leafy: true }
        nodes.push(sibling)
      }
      const propKind = mesh.userData?.prop
      const isSignal = propKind === 'signals' || propKind === 'signalMasts' || mesh.name.endsWith('_signals') || mesh.name.endsWith('_signalMasts')
      const isBakedCars = isInst && (propKind === 'cars' || mesh.name.endsWith('_cars'))
      const targetMat = isInst
        ? isSignal
          ? this.mats.signalProps
          : this.mats.props
        : ring === 'roads'
          ? leafy ? this.mats.hedge : this.mats.road
          : ring === 'B'
            ? this.mats.facadeNear
            : ring === 'Bfar'
              ? this.mats.facadeFar
              : this.mats.facade
      if (Array.isArray(origMat)) origMat.forEach((m) => m.dispose())
      else origMat?.dispose()

      // Upgrade baked street cars into crisp multi-silhouette sedan / SUV / box-truck InstancedMeshes with dusk taillights.
      if (isBakedCars) {
        this.mountUpgradedBakedCars(kit, mesh)
        geom.dispose()
        mesh.dispose()
        continue
      }

      // Upgrade baked streetlamps, signals, mast arms & bollards to refined architectural geometries at runtime
      // (and derive grounded sidewalk planters/benches beside kerbside lamps with zero re-bake needed).
      const bakedUpgradeKind = isInst
        ? propKind === 'lamps' || mesh.name.endsWith('_lamps')
          ? 'lamps'
          : propKind === 'bollards' || mesh.name.endsWith('_bollards')
            ? 'bollards'
            : propKind === 'signals' || mesh.name.endsWith('_signals')
              ? 'signals'
              : propKind === 'signalMasts' || mesh.name.endsWith('_signalMasts')
                ? 'signalMasts'
                : null
        : null
      if (isInst && bakedUpgradeKind) {
        this.mountUpgradedBakedProp(kit, mesh as THREE.InstancedMesh, bakedUpgradeKind, targetMat)
        geom.dispose()
        mesh.dispose()
        continue
      }

      // Split baked roads (`roads_outer` into the city and the corridor + drop
      // redundant >= 2005 m street ribbons already drawn by Road Stage B2 `roads.png` SDF) so frustum culling
      // discards behind-camera & off-screen road triangles with bit-for-bit identical quantization & shading.
      const isOuterRoad = !isInst && ring === 'roads' && mesh.name.endsWith('_roads_outer')
      mesh.updateMatrix()
      if (!isInst && ring === 'roads') this.addWater(kit, geom, kit.bakedRoot.matrix.clone().multiply(mesh.matrix), mesh.name)
      if (geom.index?.count === 0) { geom.dispose(); continue }
      if (isOuterRoad) {
        const split = splitBakedRoadGeometry(mesh, {
          chunkM: KIT_ROAD_OUTER_CHUNK_M,
          angularSectors: KIT_ROAD_OUTER_SECTORS,
          innerRadiusM: ROAD_MAX_DIST_M,
          dropOuterStreetsMinR: kit.roadSplatTexture ? ROAD_SPLAT_HANDOFF_CUTOFF_M : undefined,
          dropOuterTramMinR: TRAM_DETAIL_MAX_DIST_M
        })
        geom.dispose()
        for (let ci = 0; ci < split.geometries.length; ci++) {
          const cg = split.geometries[ci]
          const cm = new THREE.Mesh(cg, targetMat)
          cm.name = `${mesh.name}_${ci}`
          cm.position.copy(mesh.position)
          cm.rotation.copy(mesh.rotation)
          cm.scale.copy(mesh.scale)
          cm.castShadow = false
          cm.receiveShadow = true
          cm.matrixAutoUpdate = false
          cm.updateMatrix()
          cm.userData.kitReveal = kit.reveal
          cm.userData.kitRoadPaint = kit.roadPaint
          cm.userData.kitBrickShare = kit.brickShare
          if (typeof mesh.userData?.spanScale === 'number') cm.userData.kitSpanScale = mesh.userData.spanScale
          kit.ringMeshes.roads.push(cm)
          const tris = cg.index ? cg.index.count / 3 : cg.getAttribute('position').count / 3
          kit.ringStats.roads.triangles += tris
          kit.ringStats.roads.meshes++
          kit.bakedRoot.add(cm)
        }
        continue
      }

      mesh.material = targetMat
      if (isInst) mesh.computeBoundingSphere()
      else {
        if (!geom.boundingSphere) geom.computeBoundingSphere()
        if (!geom.boundingBox) geom.computeBoundingBox()
      }
      mesh.castShadow = false
      mesh.receiveShadow = !isInst && (ring === 'A' || ring === 'roads')
      mesh.matrixAutoUpdate = false
      mesh.updateMatrix()
      mesh.userData.kitReveal = kit.reveal
      mesh.userData.kitRoadPaint = kit.roadPaint
      mesh.userData.kitBrickShare = kit.brickShare
      if (typeof mesh.userData?.spanScale === 'number') mesh.userData.kitSpanScale = mesh.userData.spanScale
      if (!isInst && ring !== 'roads' && ring !== 'Bfar') castFromAbove(mesh)
      kit.ringMeshes[ring].push(mesh)
      if (isInst) {
        this.registerStreetPropCache(kit, mesh, true)
      } else {
        const tris = typeof mesh.userData?.triangles === 'number' ? mesh.userData.triangles : (geom.index ? geom.index.count / 3 : geom.getAttribute('position').count / 3)
        kit.ringStats[ring].triangles += tris
        kit.ringStats[ring].meshes++
      }
      kit.bakedRoot.add(mesh)
    }
    if (kit.id === 'zurich-hb') {
      // Baked streets receive shadows but do not cast them. Only the slab
      // above this road needs to enter the shadow maps, not the whole yard.
      const [a, l] = LANGSTRASSE[1], [b, r] = LANGSTRASSE[2]
      const slab = new THREE.BoxGeometry(r - l, LANGSTRASSE_ROOF + 1.2, 13)
      slab.applyMatrix4(new THREE.Matrix4().makeShear(0, (b - a) / (r - l), 0, 0, 0, 0))
      slab.translate((l + r) / 2, (LANGSTRASSE_ROOF - 1.2) / 2, (a + b) / 2)
      const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
      slab.addEventListener('dispose', () => mat.dispose())
      const shade = new THREE.Mesh(slab, mat)
      shade.name = 'LangstrasseRoofShadow'
      shade.layers.set(CSM_SHADOW_ONLY_LAYER)
      shade.castShadow = true
      kit.ringMeshes.roads.push(shade)
      kit.bakedRoot.add(shade)
    }
    if (data.bakedBuildings) {
      for (const r of RING_IDS) {
        const count = data.bakedBuildings[r]
        if (typeof count === 'number') kit.ringStats[r].buildings += count
      }
    }
  }

  private mountHeroScene(kit: ActiveKit, scene: THREE.Group): void {
    scene.name = `StationHero_${kit.id}`
    if (this.bindHero) {
      kit.heroCleanup = this.bindHero(kit.id, scene)
    }
    kit.heroRoot = scene
    kit.heroDetailGroup = scene.getObjectByName('hero_detail') ?? null
    scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere()
      obj.matrixAutoUpdate = false
      obj.updateMatrix()
      kit.heroMeshes.push(obj)
      const tris = obj.geometry.index ? obj.geometry.index.count / 3 : (obj.geometry.getAttribute('position')?.count ?? 0) / 3
      kit.ringStats.A.triangles += tris
      kit.ringStats.A.meshes++
    })
    kit.bakedRoot.add(scene)
  }

  /** The terminal model has the rails of its tracks; their ballast and ties are the shared ones. */
  private addTerminalTracks(kit: ActiveKit): void {
    const { bed, ballast, sleepers } = buildTrackMeshes('BostonSouth', terminalTracks, trackMaterials(kit.sleeperKind), { rails: false })
    kit.heroRoot!.add(bed, ballast, sleepers!)
  }

  private *buildJob(kit: ActiveKit): Generator<boolean | void, void, void> {
    const data = kit.data!
    const baked = new Set(data.bakedRings ?? [])
    const placer = yield* placerSteps(this.spline, this.surface, kit.stopS, kit.anchor)
    const ex = stationExclusion(kit.id, kit.stopS, this.spline)
    // The worker lays the tracks while the rest of the kit is built.
    const graph: KitTrackGraph = { runs: [], buffers: [], stats: null as unknown as KitTrackGraph['stats'] }, joins = new LineJoins()
    yield* buildKitTrackGraph(data.rails ?? [], placer, ex, data.railM ?? ROAD_MAX_DIST_M, graph, data.railMouths, data.railDecks, data.railGuide, data.railMain, data.railJoins)
    const bedCells = baked.has('streets') ? { chunkM: KIT_RAIL_CHUNK_M, far: KIT_RAIL_FAR } : { chunkM: KIT_ROAD_OUTER_CHUNK_M }
    const tracks = yield* kitTrackInput(graph, placer, ex, { sleepers: true, paint: true, bedCells, railCells: { chunkM: KIT_RAIL_3D_CHUNK_M } }), laidTracks = startKitTracks({ ...tracks.input, kind: kit.sleeperKind, fromS: tracks.lines[0]?.s0 ?? 0, country: kit.country })
    yield
    const accs: Record<KitMeshGroup, Acc[]> = { A: [], B: [], Bfar: [], C: [], D: [], roads: [] }
    const rooftops = newRooftopProps()
    if (!baked.has('A')) {
      const a = newAcc()
      yield* buildRingA(data, placer, ex, a, kit.placements, { stationBuilding: !hasHeroStation(kit.id) && !kit.heroRoot, country: kit.country, rooftops })
      accs.A.push(a)
    } else {
      for (const m of kit.ringMeshes.A) {
        const mat = m.parent === kit.bakedRoot ? kit.bakedRoot.matrix.clone().multiply(m.matrix) : m.matrix
        yield* bakedRoofPropSteps(m, mat, placer, kit.country, rooftops)
      }
    }
    if (kit.id === 'new-york-penn' && baked.has('A')) accs.A.push(yield* pennWestGallery(placer))
    kit.progress = 0.1
    const trees: number[] = []
    yield* collectStreetTrees(data, placer, ex, kit.anchor, kit.stopS, trees)
    setStationKitTreesFor(kit.key, Float64Array.from(trees))
    setRoadClearance(`kit:${kit.key}`, extractKitRoadClearanceSegments(data, placer, kit.anchor, true))
    yield
    yield* this.registerPanorama(kit, data)
    kit.progress = 0.2
    const paved = newAcc()
    if (kit.id === 'boston-south' && data.harbour) accs.roads.push(yield* buildBostonHarbour(data.harbour, placer))
    if (!baked.has('streets')) {
      const water = kitWater(data)
      const reachM = Math.max(ROAD_MAX_DIST_M, data.rM ?? 0)
      const cityTiles = new Set((data.ct ?? []).filter(([, , pct]) => pct / 100 >= STATION_KIT_CITY_TILE_COVER).map(([i, j]) => builtUpTileKey(i, j)))
      const tileM = data.tileM
      yield* buildWater(data, placer, paved, reachM)
      const classOf = groundClasses(data)
      yield* buildTrackside(placer, ex, paved, ROAD_MAX_DIST_M, water, classOf)
      yield* buildGround(placer, ex, paved, ROAD_MAX_DIST_M, water, classOf, { radiusM: reachM, keep: (a, l) => cityTiles.has(builtUpTileKey(Math.floor(a / tileM), Math.floor(l / tileM))) })
      yield* buildSurfacePads(data, placer, ex, paved, water)
      yield* buildRoads(data, placer, ex, paved, reachM, { omitCorridorRoads: Boolean(kit.roadSplatTexture) })
      yield* buildTram(data, placer, ex, paved, ROAD_MAX_DIST_M)
    }
    const laid = yield* laidTracks()
    takeKitTracks(graph, tracks, laid, joins)
    if (laid.ground) kit.yardGround = yardGroundTexture(laid.ground)
    emitBufferStops(paved, graph)
    yield* buildRailWorks(graph, placer, ex, paved)
    yield* this.buildYard(kit, data, graph, placer, ex, paved)
    appendAll(accs.roads, yield* splitAccByGridSteps(paved, bedCells.chunkM, 'far' in bedCells ? bedCells.far : undefined))
    if (laid.sleepers.src.length) {
      yield
      kit.group.add(createSleeperField(`StationKit_${kit.id}_sleepers`, laid.sleepers, trackMaterials(kit.sleeperKind).sleeper))
    }
    yield
    setLineJoins(kit.key, joins)
    setTrackClearance(kit.key, kit.anchor, [...graph.runs.map((run) => run.pts.map(({ x, z }) => [x, z] as const)), ...(kit.id === 'boston-south' ? terminalTracks.map((path) => path.map(([x, , z]) => [placer.fx * z + placer.lx * x, placer.fz * z + placer.lz * x] as const)) : [])])
    yield
    kit.progress = 0.5
    this.mats.uZebraColour.value.setHex(kit.roadPaint.zebra)
    this.mats.uCentreColour.value.setHex(kit.roadPaint.centre)
    this.mats.uLaneColour.value.setHex(kit.roadPaint.lane)
    this.mats.uDashPitch.value = kit.roadPaint.dashPitch
    this.mats.uMotorwayPitch.value = kit.roadPaint.motorwayPitch
    this.mats.uDashDuty.value = kit.roadPaint.dashDuty
    this.mats.uDoubleCentre.value = kit.roadPaint.doubleCentre ? 1 : 0
    if (!baked.has('props')) {
      const props: StreetProps = { lamps: [], cars: [], bollards: [], signals: [], signalMasts: [] }
      yield* buildStreetProps(data, placer, ex, props)
      this.addStreetProps(kit, props)
    }
    kit.progress = 0.55
    const bChunks = new Map<string, Acc>()
    const urbanSlots: UsUrbanSlot[] | undefined = kit.country === 'USA' ? [] : undefined
    const homes = yield* this.startHomes(kit, data, graph, placer)
    // State Street's mapped entrance and platform canopy are also recorded
    // as buildings. Reserve the street landing for the modelled lift and roof.
    // Both building LODs must also leave the 64 m Quinnipiac reach open.
    const buildingEx = kit.id === 'new-haven-union' ? {
      ...ex,
      boxes: [
        ...ex.boxes,
        { along0: 943, along1: 959, left0: 18, left1: 28 },
        { along0: 4240, along1: 4304, left0: -58, left1: 50 }
      ]
    } : ex
    yield* buildRingB(data, placer, buildingEx, RING_B_CHUNK_M, bChunks, kit.placements, data.b, 0, kit.country, rooftops, urbanSlots, homes?.take)
    kit.progress = 0.8
    this.addRooftopProps(kit, rooftops)
    const corridorNear = new Map<string, Acc>()
    if (data.e?.length) yield* buildRingB(data, placer, buildingEx, CORRIDOR_NEAR_CHUNK_M, corridorNear, kit.placements, data.e, data.b.length, kit.country, undefined, urbanSlots, homes?.take)
    if (data.ha?.length) {
      const a = newAcc()
      yield* buildRingA({ ...data, a: data.ha, station: null }, placer, ex, a, kit.placements, { stationBuilding: false, country: kit.country, rooftops, homes: homes?.take })
      accs.A.push(a)
    }
    if (homes) yield* homes.finish()
    if (urbanSlots && urbanSlots.length > 0) {
      const uDay = this.uDaylight
      void import('./usUrbanKit')
        .then(({ buildUsUrbanInstancedMeshes }) => buildUsUrbanInstancedMeshes(urbanSlots, uDay, `StationUsUrban_${kit.id}`))
        .then((meshes) => {
          if (kit.aborted) {
            for (const m of meshes) m.dispose()
            return
          }
          for (const m of meshes) {
            m.userData.kitReveal = kit.reveal
            kit.ringMeshes.B.push(m)
            kit.ringStats.B.meshes++
            kit.group.add(m)
          }
        }, (err) => { console.warn('[StationSurroundings] usUrbanKit failed:', err) })
    }
    const farChunks = new Map<string, Acc>()
    yield* buildRingBFar(data, placer, buildingEx, RING_B_FAR_CHUNK_M, farChunks, data.bf, 0, data.b, kit.country)
    const corridorFar = new Map<string, Acc>()
    if (data.ef?.length) yield* buildRingBFar(data, placer, buildingEx, CORRIDOR_FAR_CHUNK_M, corridorFar, data.ef, data.bf?.length ?? 0, data.e, kit.country)
    appendAll(accs.B, bChunks.values())
    appendAll(accs.B, corridorNear.values())
    appendAll(accs.Bfar, farChunks.values())
    appendAll(accs.Bfar, corridorFar.values())
    kit.progress = 0.88
    if (!baked.has('C')) {
      const c = newAcc()
      yield* buildRingC(data, placer, ex, c, kit.placements)
      accs.C.push(c)
    }
    if (!baked.has('D')) {
      const d = newAcc()
      yield* buildRingD(data, placer, ex, d, kit.placements)
      accs.D.push(d)
    }
    kit.progress = 0.92
    const add = (ring: KitMeshGroup, geom: THREE.BufferGeometry, mat: THREE.Material, name: string, cullM?: number) => {
      const mesh = new THREE.Mesh(geom, mat)
      mesh.name = `StationKit_${kit.id}_${name}`
      if (mat === this.mats.road) this.addWater(kit, geom, mesh.matrix, mesh.name)
      mesh.castShadow = false
      mesh.receiveShadow = ring === 'A' || ring === 'roads'
      mesh.matrixAutoUpdate = false
      mesh.updateMatrix()
      mesh.userData.kitReveal = kit.reveal
      mesh.userData.kitRoadPaint = kit.roadPaint
      mesh.userData.kitBrickShare = kit.brickShare
      if (cullM !== undefined) mesh.userData.kitDetailCullM = cullM
      if (ring !== 'roads' && ring !== 'Bfar') castFromAbove(mesh)
      kit.ringMeshes[ring].push(mesh)
      kit.ringStats[ring].triangles += geom.index!.count / 3
      kit.ringStats[ring].meshes++
      kit.group.add(mesh)
    }
    const beds = new Map(laid.beds.map((p) => [p.key, p]))
    for (const ring of MESH_GROUPS) {
      const mat = ring === 'roads' ? this.mats.road : ring === 'B' ? this.mats.facadeNear : ring === 'Bfar' ? this.mats.facadeFar : this.mats.facade
      for (const acc of accs[ring]) {
        if (acc.idx.length === 0) continue
        const bed = ring === 'roads' && acc.key !== undefined ? beds.get(acc.key) : undefined
        if (bed) beds.delete(bed.key)
        add(ring, bed ? pieceGeometry(bed, acc) : accToGeometry(acc), mat, ring)
        yield
      }
    }
    for (const bed of beds.values()) {
      add('roads', pieceGeometry(bed), this.mats.road, 'roads')
      yield
    }
    for (const [i, rails] of laid.rails.entries()) {
      add('roads', pieceGeometry(rails), this.mats.road, `rails3d_${i}`, KIT_RAIL_3D_CULL_M)
      yield
    }
    yield* this.addParkingLotCars(kit, data, graph, placer, ex)
    yield
    yield* this.overpassSteps(kit)
    for (const p of kit.placements) if (p.ring !== 'A' || p.index >= 0) kit.ringStats[p.ring].buildings++
  }

  /** Models for the houses near the line at a stop in the Alps. */
  private *startHomes(kit: ActiveKit, data: StationKitData, graph: KitTrackGraph, placer: KitPlacer): Generator<void, { take: KitHomes; finish: () => Generator<void, void, void> } | null, void> {
    const look = kit.country && HOME_LOOKS[kit.country]
    if (!look) return null
    const obstacles = new HouseFootprints(), group = new THREE.Group(), facade = this.mats.facadeNear
    const surfaceAt = (x: number, z: number) => {
      const along = placer.track(x, z)[0], focusS = kit.stopS + (Math.abs(along) > STATION_KIT_LOAD_M ? 0 : along)
      return withCacheFocus(this.surface, this.spline.getAnchorS(), this.spline.getRebaseVersion?.() ?? 0, focusS, () => this.surface.evaluateWorldSurface(x + kit.anchor.x, z + kit.anchor.z))
    }
    yield* kitObstacles(data, placer, EU_YARD_REACH_M + 60, obstacles)
    for (const run of graph.runs) {
      for (let i = 1; i < run.pts.length; i++) {
        const a = run.pts[i - 1], b = run.pts[i], long = Math.hypot(b.x - a.x, b.z - a.z) || 1, x = ((b.z - a.z) / long) * YARD_TRACK_CLEAR_M, z = (-(b.x - a.x) / long) * YARD_TRACK_CLEAR_M
        obstacles.add([a.x + x, a.z + z, b.x + x, b.z + z, b.x - x, b.z - z, a.x - x, a.z - z])
      }
      yield
    }
    const pieces = new EuHousePieces(group, `StationHomes_${kit.id}`, this.uDaylight, {
      free: (x, z, marginM) => !obstacles.near(x, z, marginM),
      height: (x, z) => Math.abs(surfaceAt(x, z).lateralM) < HOME_BED_CLEAR_M || kit.waters.some((wet) => wet(x, z)) ? null : placer.ground(x, z).mid
    }, STATION_KIT_B_LOD_M[1])
    return {
      take: (h) => {
        // Beside the departure line of a terminus the placer has no distance to the line.
        const own = surfaceAt(h.cx, h.cz), aside = own.lateralM
        if (Math.abs(aside) > EU_HOUSE_REACH_M) return null
        const line = this.spline.sampleLocal(own.nearestS).worldPos, x = line.x - kit.anchor.x - h.cx, z = line.z - kit.anchor.z - h.cz, off = Math.hypot(x, z) || 1
        return pieces.take({
          aside, seed: h.seed, look, yard: true, x: h.cx, z: h.cz, xs: h.xs, zs: h.zs, box: h.fill >= HOME_MIN_FILL, ux: h.ux, uz: h.uz, lengthM: h.hu * 2, widthM: h.hv * 2, heightM: h.heightM,
          baseY: h.base, groundY: h.top, flags: 0, toLine: [x / off, z / off]
        })?.acc ?? null
      },
      finish: function* (this: void) {
        yield* pieces.build((geometry, n) => {
          const far = new THREE.Mesh(geometry, facade)
          far.name = `StationHomesFar_${kit.id}_${n}`
          far.matrixAutoUpdate = false
          far.userData.kitReveal = kit.reveal
          far.userData.kitBrickShare = kit.brickShare
          castFromAbove(far)
          group.add(far)
          return far
        })
        kit.homes = { pieces, group }
        kit.group.add(group)
      }
    }
  }

  /** Gantries and wires over the yard tracks, and the trains that stand on them. */
  private *buildYard(kit: ActiveKit, data: StationKitData, graph: KitTrackGraph, placer: KitPlacer, ex: KitExclusion, steel: Acc): Generator<void, void, void> {
    const wires = newYardWires()
    const portals = new Set<number>()
    const beside = new Map<number, number[]>()
    const extraBesideRuns = kit.id === 'boston-south'
      ? terminalTracks.map((path) => path.map(([x, , z]) => ({ x: placer.fx * z + placer.lx * x, z: placer.fz * z + placer.lz * x })))
      : undefined
    const overpassHit = yield* this.overpassSteps(kit)
    yield* buildYardCatenary(graph, placer, ex, steel, wires, portals, beside, extraBesideRuns, overpassHit ? (x, z, y) => overpassHit(kit.anchor.x + x, kit.anchor.z + z, kit.anchor.y + y) : undefined, hasOverheadLine(kit.stopS))
    setYardGantries(kit.key, portals)
    setBesideTracks(kit.key, beside)
    const trackCellM = 12
    const trackCells = new Map<number, number[]>()
    const trackSegs: number[] = []
    const tKey = (i: number, j: number) => (i + 32_768) * 65_536 + (j + 32_768)
    for (const run of graph.runs) {
      for (let i = 1; i < run.pts.length; i++) {
        const a = run.pts[i - 1], b = run.pts[i]
        const segId = trackSegs.length
        trackSegs.push(a.x, a.z, b.x, b.z)
        const i0 = Math.floor((Math.min(a.x, b.x) - 3) / trackCellM)
        const i1 = Math.floor((Math.max(a.x, b.x) + 3) / trackCellM)
        const j0 = Math.floor((Math.min(a.z, b.z) - 3) / trackCellM)
        const j1 = Math.floor((Math.max(a.z, b.z) + 3) / trackCellM)
        for (let ci = i0; ci <= i1; ci++) for (let cj = j0; cj <= j1; cj++) {
          const ck = tKey(ci, cj)
          const list = trackCells.get(ck)
          if (list) list.push(segId)
          else trackCells.set(ck, [segId])
        }
      }
    }
    const anchorX = kit.anchor.x, anchorZ = kit.anchor.z
    setStationKitTracksFor(kit.key, (wx, wz, clearM) => {
      const lx = wx - anchorX, lz = wz - anchorZ
      const ci = Math.floor(lx / trackCellM), cj = Math.floor(lz / trackCellM)
      const clearSq = clearM * clearM
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const list = trackCells.get(tKey(ci + di, cj + dj))
        if (!list) continue
        for (const id of list) {
          const ax = trackSegs[id], az = trackSegs[id + 1], bx = trackSegs[id + 2], bz = trackSegs[id + 3]
          const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz
          const t = len2 > 1e-6 ? Math.max(0, Math.min(1, ((lx - ax) * dx + (lz - az) * dz) / len2)) : 0
          const px = lx - (ax + dx * t), pz = lz - (az + dz * t)
          if (px * px + pz * pz < clearSq) return true
        }
      }
      return false
    })
    if (wires.side.length > 0) {
      const mesh = new THREE.Mesh(yardWireGeometry(wires), this.wireMat)
      mesh.name = `StationKit_${kit.id}_wires`
      mesh.matrixAutoUpdate = false
      mesh.userData.kitDetailCullM = WIRE_FADE_END_M
      kit.ringMeshes.roads.push(mesh)
      kit.group.add(mesh)
    }
    yield
    setStationKitGrass(kit.key, yardGrassOf(data, graph.runs.map((run) => run.pts.map(({ x, z }) => [x * placer.fx + z * placer.fz, x * placer.lx + z * placer.lz] as const))))
    yield
    kit.yardTrains = yield* placeYardTrains(data.railUse ?? [], graph, ex)
  }

  private bindTrains(kit: ActiveKit): void {
    kit.trainCleanup?.()
    kit.trainCleanup = kit.yardTrains.length && this.bindYardTrains ? this.bindYardTrains(kit.id, kit.yardTrains, kit.group) : null
  }

  private stepBuild(kit: ActiveKit, budgetMs: number): number {
    const t0 = performance.now()
    let done = false
    while (performance.now() - t0 < budgetMs) {
      const w0 = placerWork.samples
      const step = kit.job!.next()
      done = Boolean(step.done)
      if (step.value) break
      kit.worstStepSamples = Math.max(kit.worstStepSamples, placerWork.samples - w0)
      if (done) break
    }
    const spent = performance.now() - t0
    kit.buildMs += spent
    kit.worstStepMs = Math.max(kit.worstStepMs, spent)
    if (!done) return spent
    kit.job = null
    kit.data = null
    if (!this.compile) {
      this.applyRingVisibility(kit)
      this.finish(kit)
      return spent
    }
    kit.state = 'compiling'
    this.applyRingVisibility(kit)
    this.compile(kit.group).then(
      () => this.finish(kit),
      () => this.finish(kit)
    )
    return spent
  }

  private finish(kit: ActiveKit): void {
    if (kit.aborted) return
    kit.state = 'ready'
    kit.progress = 1
    if (this.booting || this.isCurtainActive()) kit.reveal = 1
    this.syncKitReveal(kit)
    this.bindTrains(kit)
    this.group.add(kit.group)
    const o = this.spline.originOffset
    kit.group.position.set(kit.anchor.x - o.x, kit.anchor.y - o.y, kit.anchor.z - o.z)
    this.applyRingVisibility(kit)
  }

  private *overpassSteps(kit: ActiveKit): Steps<((wx: number, wz: number, railY: number) => boolean) | null> {
    const grids: OverpassSpatialGrid[] = []
    for (const m of kit.ringMeshes.roads) {
      if (m instanceof THREE.InstancedMesh || m.material !== this.mats.road) continue
      const prevPos = kit.group.position.clone()
      kit.group.position.set(0, 0, 0)
      m.updateWorldMatrix(true, false)
      const steps = overpassGridSteps(m)
      let step = steps.next()
      kit.group.position.copy(prevPos)
      m.updateWorldMatrix(true, false)
      for (; !step.done; step = steps.next()) yield
      if (step.value.triangleCount > 0) grids.push(step.value)
    }
    if (grids.length === 0) return null
    const anchorX = kit.anchor.x, anchorY = kit.anchor.y, anchorZ = kit.anchor.z
    const hitFn = (wx: number, wz: number, railY: number): boolean => {
      const lx = wx - anchorX
      const minY = railY - anchorY + OVERPASS_RAY_START_OFFSET_Y
      const maxY = minY + OVERPASS_RAY_LENGTH_Y
      const lz = wz - anchorZ
      for (let i = 0; i < grids.length; i++) {
        if (grids[i].hitVertical(lx, lz, minY, maxY)) return true
      }
      return false
    }
    setStationKitOverpassesFor(kit.key, hitFn)
    return hitFn
  }

  private syncKitReveal(kit: ActiveKit): void {
    for (const list of Object.values(kit.ringMeshes)) {
      for (const m of list) m.userData.kitReveal = kit.reveal
    }
  }

  private getVehicleGeos(): StreetPropGeometries {
    return (this.vehicleGeos ??= createStreetPropGeometries())
  }

  private getRooftopGeos(): RooftopPropGeometries {
    return (this.rooftopGeos ??= createRooftopPropGeometries())
  }

  private mountUpgradedBakedCars(kit: ActiveKit, src: THREE.InstancedMesh): void {
    const n = src.count
    if (n <= 0) return
    const geos = this.getVehicleGeos()
    const buckets: { kind: 'cars' | 'suvs' | 'trucks'; geo: THREE.BufferGeometry; idx: number[] }[] = [
      { kind: 'cars', geo: geos.car, idx: [] },
      { kind: 'suvs', geo: geos.suv, idx: [] },
      { kind: 'trucks', geo: geos.truck, idx: [] }
    ]
    for (let i = 0; i < n; i++) {
      const r = Math.abs(Math.sin(i * 41.31 + 1.7) * 43758.5453) % 1
      buckets[r < 0.56 ? 0 : r < 0.90 ? 1 : 2].idx.push(i)
    }
    const m = new THREE.Matrix4()
    const c = new THREE.Color()
    for (const b of buckets) {
      if (b.idx.length === 0) continue
      const mesh = new THREE.InstancedMesh(b.geo, this.vehicleMat, b.idx.length)
      mesh.name = `StationKit_${kit.id}_${b.kind}`
      mesh.position.copy(src.position)
      mesh.rotation.copy(src.rotation)
      mesh.scale.copy(src.scale)
      for (let k = 0; k < b.idx.length; k++) {
        const oi = b.idx[k]
        src.getMatrixAt(oi, m)
        mesh.setMatrixAt(k, m)
        if (b.kind === 'trucks') mesh.setColorAt(k, c.setHex(streetPropColourHex('trucks', oi)))
        else if (src.instanceColor) {
          src.getColorAt(oi, c)
          mesh.setColorAt(k, c)
        } else {
          mesh.setColorAt(k, c.setHex(streetPropColourHex(b.kind, oi)))
        }
      }
      mesh.computeBoundingSphere()
      mesh.castShadow = false
      mesh.receiveShadow = false
      mesh.matrixAutoUpdate = false
      mesh.updateMatrix()
      mesh.userData.sharedGeo = true
      mesh.userData.kitReveal = kit.reveal
      mesh.userData.kitRoadPaint = kit.roadPaint
      mesh.userData.kitBrickShare = kit.brickShare
      kit.ringMeshes.roads.push(mesh)
      this.registerStreetPropCache(kit, mesh, true)
      kit.bakedRoot.add(mesh)
    }
  }

  private mountUpgradedBakedProp(
    kit: ActiveKit,
    src: THREE.InstancedMesh,
    kind: 'lamps' | 'bollards' | 'signals' | 'signalMasts',
    mat: THREE.Material
  ): void {
    const n = src.count
    if (n <= 0) return
    const geos = this.getVehicleGeos()
    const geo = kind === 'lamps' ? geos.lamp : kind === 'bollards' ? geos.bollard : kind === 'signals' ? geos.signal : geos.signalMast
    const mesh = new THREE.InstancedMesh(geo, mat, n)
    mesh.name = `StationKit_${kit.id}_${kind}`
    mesh.position.copy(src.position)
    mesh.rotation.copy(src.rotation)
    mesh.scale.copy(src.scale)
    const m = new THREE.Matrix4()
    const c = new THREE.Color()
    const keepLampWhite = kind === 'lamps' || kind === 'bollards'
    for (let i = 0; i < n; i++) {
      src.getMatrixAt(i, m)
      mesh.setMatrixAt(i, m)
      // Preserve vertex-colour detail (diffusers, reflective collars, backplates, lenses) by multiplying with white.
      mesh.setColorAt(i, c.setHex(keepLampWhite ? 0xffffff : streetPropColourHex(kind, i)))
    }
    mesh.computeBoundingSphere()
    mesh.castShadow = false
    mesh.receiveShadow = false
    mesh.matrixAutoUpdate = false
    mesh.updateMatrix()
    mesh.userData.sharedGeo = true
    mesh.userData.kitReveal = kit.reveal
    mesh.userData.kitRoadPaint = kit.roadPaint
    mesh.userData.kitBrickShare = kit.brickShare
    kit.ringMeshes.roads.push(mesh)
    this.registerStreetPropCache(kit, mesh, true)
    kit.bakedRoot.add(mesh)

    // Populate grounded sidewalk planters (evergreen year-round greenery) & plaza benches along the lamp line (-x = sidewalk side).
    if (kind === 'lamps') {
      const planterMats: THREE.Matrix4[] = []
      const benchMats: THREE.Matrix4[] = []
      const offMat = new THREE.Matrix4()
      const rotY = new THREE.Matrix4()
      const excluded = new Set<number>(src.userData.excludedFurniture)
      for (const { i, planter, x, z } of lampFurniture(n)) {
        if (excluded.has(i)) continue
        src.getMatrixAt(i, m)
        offMat.makeTranslation(x, 0, z)
        if (planter) planterMats.push(m.clone().multiply(offMat))
        else benchMats.push(m.clone().multiply(offMat).multiply(rotY.makeRotationY(Math.PI * 0.5)))
      }
      const addFurniture = (fKind: 'planters' | 'benches', fGeo: THREE.BufferGeometry, mats: THREE.Matrix4[]) => {
        if (!mats.length) return
        const fm = new THREE.InstancedMesh(fGeo, this.mats.props, mats.length)
        fm.name = `StationKit_${kit.id}_${fKind}`
        fm.position.copy(src.position)
        fm.rotation.copy(src.rotation)
        fm.scale.copy(src.scale)
        for (let k = 0; k < mats.length; k++) {
          fm.setMatrixAt(k, mats[k])
          fm.setColorAt(k, c.setHex(0xffffff))
        }
        fm.computeBoundingSphere()
        fm.castShadow = false
        fm.receiveShadow = false
        fm.matrixAutoUpdate = false
        fm.updateMatrix()
        fm.userData.sharedGeo = true
        fm.userData.kitReveal = kit.reveal
        fm.userData.kitRoadPaint = kit.roadPaint
        fm.userData.kitBrickShare = kit.brickShare
        kit.ringMeshes.roads.push(fm)
        this.registerStreetPropCache(kit, fm, true)
        kit.bakedRoot.add(fm)
      }
      addFurniture('planters', geos.planter, planterMats)
      addFurniture('benches', geos.bench, benchMats)
    }
  }

  private addRooftopProps(kit: ActiveKit, rooftops: RooftopProps): void {
    const geos = this.getRooftopGeos()
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const p = new THREE.Vector3()
    const s = new THREE.Vector3()
    const c = new THREE.Color()
    const defs: [string, THREE.BufferGeometry, number[], readonly number[]][] = [
      ['rooftopHvac', geos.hvac, rooftops.hvac, ROOFTOP_HVAC_COLOURS],
      ['rooftopPenthouse', geos.penthouse, rooftops.penthouses, ROOFTOP_PENTHOUSE_COLOURS],
      ['rooftopWaterTower', geos.waterTower, rooftops.waterTowers, ROOFTOP_WATER_TOWER_COLOURS]
    ]
    for (const [name, geo, list, palette] of defs) {
      const n = Math.floor(list.length / 7)
      if (!n) continue
      const mesh = new THREE.InstancedMesh(geo, this.rooftopMat, n)
      mesh.name = `StationKit_${kit.id}_${name}`
      for (let i = 0; i < n; i++) {
        const o = i * 7
        q.setFromAxisAngle(up, list[o + 3])
        mesh.setMatrixAt(i, m.compose(p.set(list[o], list[o + 1], list[o + 2]), q, s.set(list[o + 4], list[o + 5], list[o + 6])))
        const hex = palette[Math.floor((Math.abs(Math.sin(i * 19.37 + 3.1) * 43758.5453) % 1) * palette.length) % palette.length]
        mesh.setColorAt(i, c.setHex(hex))
      }
      mesh.computeBoundingSphere()
      mesh.castShadow = false
      mesh.receiveShadow = true
      mesh.matrixAutoUpdate = false
      mesh.updateMatrix()
      mesh.userData.sharedGeo = true
      mesh.userData.kitReveal = kit.reveal
      mesh.userData.kitRoadPaint = kit.roadPaint
      mesh.userData.kitBrickShare = kit.brickShare
      kit.ringMeshes.A.push(mesh)
      kit.group.add(mesh)
    }
  }

  private *addParkingLotCars(kit: ActiveKit, data: StationKitData, graph: KitTrackGraph, placer: KitPlacer, ex: KitExclusion): Steps {
    kit.group.updateMatrixWorld(true)
    const invGroup = kit.group.matrixWorld.clone().invert()
    const toGroup = (obj: THREE.Object3D) => invGroup.clone().multiply(obj.matrixWorld)

    const roadMeshes: { mesh: THREE.Mesh; matrix: THREE.Matrix4 }[] = []
    for (const m of kit.ringMeshes.roads) {
      if (m instanceof THREE.InstancedMesh) continue
      if (m.name.endsWith('_water') || m.name.endsWith('_quays') || m.name.endsWith('_wires') || m.name.includes('_rails3d_')) continue
      roadMeshes.push({ mesh: m, matrix: toGroup(m) })
    }
    if (roadMeshes.length === 0) return

    const buildingMeshes: { mesh: THREE.Mesh; matrix: THREE.Matrix4 }[] = []
    for (const m of kit.ringMeshes.A) {
      if (m instanceof THREE.InstancedMesh) continue
      buildingMeshes.push({ mesh: m, matrix: toGroup(m) })
    }
    for (const m of kit.heroMeshes) {
      if (m instanceof THREE.InstancedMesh) continue
      buildingMeshes.push({ mesh: m, matrix: toGroup(m) })
    }

    const existingPropPositions: Float32Array[] = []
    const v = new THREE.Vector3()
    for (const cache of kit.streetPropCaches) {
      if (cache.totalCount === 0) continue
      const arr = new Float32Array(cache.totalCount * 3)
      if (cache.inBakedRoot) {
        const bm = kit.bakedRoot.matrix
        for (let i = 0; i < cache.totalCount; i++) {
          v.set(cache.positions[i * 3], cache.positions[i * 3 + 1], cache.positions[i * 3 + 2]).applyMatrix4(bm)
          arr[i * 3] = v.x; arr[i * 3 + 1] = v.y; arr[i * 3 + 2] = v.z
        }
      } else {
        arr.set(cache.positions)
      }
      existingPropPositions.push(arr)
    }

    if (POLAR_NUNAVIK_STATIONS.has(kit.id)) return
    const railPolylines = graph.runs.map((run) => run.pts.map(({ x, z }) => [x, z] as const))
    const o = this.spline.originOffset
    const wrap = (x: number) => ((x % WORLD_ANCHOR_PERIOD_M) + WORLD_ANCHOR_PERIOD_M) % WORLD_ANCHOR_PERIOD_M
    const railYard = yield* railYardSteps(data, placer)
    const lot = yield* parkingLotCarSteps({
      roadMeshes,
      buildingMeshes,
      ringBPlacements: kit.placements.filter((pl) => pl.ring === 'B'),
      waters: kit.waters,
      existingPropPositions,
      railPolylines,
      railYard,
      placer,
      ex,
      worldAnchorBaseX: kit.anchor.x - o.x + wrap(o.x),
      worldAnchorBaseZ: kit.anchor.z - o.z + wrap(o.z)
    })

    const geos = this.getVehicleGeos()
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const p = new THREE.Vector3()
    const one = new THREE.Vector3(1, 1, 1)
    const c = new THREE.Color()
    const kinds: ['lotCars' | 'lotSuvs' | 'lotTrucks', 'cars' | 'suvs' | 'trucks', THREE.BufferGeometry, number[]][] = [
      ['lotCars', 'cars', geos.car, lot.cars],
      ['lotSuvs', 'suvs', geos.suv, lot.suvs],
      ['lotTrucks', 'trucks', geos.truck, lot.trucks]
    ]
    for (const [name, colorKind, geo, list] of kinds) {
      const n = Math.floor(list.length / 4)
      if (!n) continue
      const mesh = new THREE.InstancedMesh(geo, this.lotVehicleMat, n)
      mesh.name = `StationKit_${kit.id}_${name}`
      for (let i = 0; i < n; i++) {
        q.setFromAxisAngle(up, list[i * 4 + 3])
        mesh.setMatrixAt(i, m.compose(p.set(list[i * 4], list[i * 4 + 1], list[i * 4 + 2]), q, one))
        mesh.setColorAt(i, c.setHex(streetPropColourHex(colorKind, i + 137)))
      }
      mesh.computeBoundingSphere()
      mesh.castShadow = false
      mesh.receiveShadow = false
      mesh.matrixAutoUpdate = false
      mesh.updateMatrix()
      mesh.userData.sharedGeo = true
      mesh.userData.kitReveal = kit.reveal
      mesh.userData.kitRoadPaint = kit.roadPaint
      mesh.userData.kitBrickShare = kit.brickShare
      kit.ringMeshes.roads.push(mesh)
      this.registerStreetPropCache(kit, mesh, false)
      kit.group.add(mesh)
    }
  }

  private addStreetProps(kit: ActiveKit, props: StreetProps): void {
    const geos = this.getVehicleGeos()
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const p = new THREE.Vector3()
    const one = new THREE.Vector3(1, 1, 1)
    const c = new THREE.Color()
    const sedans: number[] = [], suvs: number[] = [], trucks: number[] = []
    for (let i = 0; i + 3 < props.cars.length; i += 4) {
      const r = Math.abs(Math.sin((i / 4) * 41.31 + 1.7) * 43758.5453) % 1
      const dst = r < 0.56 ? sedans : r < 0.90 ? suvs : trucks
      dst.push(props.cars[i], props.cars[i + 1], props.cars[i + 2], props.cars[i + 3])
    }
    const lists: ['lamps' | 'cars' | 'suvs' | 'trucks' | 'bollards' | 'signals' | 'signalMasts', THREE.BufferGeometry, number[]][] = [
      ['lamps', geos.lamp, props.lamps],
      ['cars', geos.car, sedans],
      ['suvs', geos.suv, suvs],
      ['trucks', geos.truck, trucks],
      ['bollards', geos.bollard, props.bollards],
      ['signals', geos.signal, props.signals],
      ['signalMasts', geos.signalMast, props.signalMasts ?? []]
    ]
    for (const [name, geo, list] of lists) {
      const n = list.length / 4
      if (!n) continue
      const isVehicle = name === 'cars' || name === 'suvs' || name === 'trucks'
      const mat = name === 'signals' || name === 'signalMasts' ? this.mats.signalProps : isVehicle ? this.vehicleMat : this.mats.props
      const mesh = new THREE.InstancedMesh(geo, mat, n)
      mesh.name = `StationKit_${kit.id}_${name}`
      for (let i = 0; i < n; i++) {
        q.setFromAxisAngle(up, list[i * 4 + 3])
        mesh.setMatrixAt(i, m.compose(p.set(list[i * 4], list[i * 4 + 1], list[i * 4 + 2]), q, one))
        const keepWhite = name === 'lamps' || name === 'bollards'
        mesh.setColorAt(i, c.setHex(keepWhite ? 0xffffff : streetPropColourHex(name, i)))
      }
      mesh.computeBoundingSphere()
      mesh.castShadow = false
      mesh.receiveShadow = false
      mesh.matrixAutoUpdate = false
      mesh.updateMatrix()
      mesh.userData.sharedGeo = true
      mesh.userData.kitReveal = kit.reveal
      mesh.userData.kitRoadPaint = kit.roadPaint
      mesh.userData.kitBrickShare = kit.brickShare
      kit.ringMeshes.roads.push(mesh)
      this.registerStreetPropCache(kit, mesh, false)
      kit.group.add(mesh)
    }
  }

  private updateStreetPropCulling(k: ActiveKit, cam: THREE.Vector3 | null, forceAll: boolean): void {
    if (k.streetPropCaches.length === 0) return
    const cullSq = KIT_STREET_PROP_CULL_M * KIT_STREET_PROP_CULL_M
    const stepSq = STREET_PROP_REPACK_STEP_M * STREET_PROP_REPACK_STEP_M
    const cosY = Math.cos(-k.bakedRoot.rotation.y)
    const sinY = Math.sin(-k.bakedRoot.rotation.y)
    for (let ci = 0; ci < k.streetPropCaches.length; ci++) {
      const cache = k.streetPropCaches[ci]
      const mesh = cache.mesh
      if (forceAll || !cam) {
        if (mesh.count !== cache.totalCount || cache.dirty) {
          const dstMat = mesh.instanceMatrix.array as Float32Array
          dstMat.set(cache.matrices)
          mesh.instanceMatrix.needsUpdate = true
          if (cache.colors && mesh.instanceColor) {
            ;(mesh.instanceColor.array as Float32Array).set(cache.colors)
            mesh.instanceColor.needsUpdate = true
          }
          mesh.count = cache.totalCount
          cache.dirty = false
          cache.lastCamX = Number.POSITIVE_INFINITY
        }
        continue
      }
      const gx = cam.x - k.group.position.x
      const gy = cam.y - k.group.position.y
      const gz = cam.z - k.group.position.z
      const lx = cache.inBakedRoot ? gx * cosY + gz * sinY : gx
      const ly = gy
      const lz = cache.inBakedRoot ? -gx * sinY + gz * cosY : gz
      if (!cache.dirty) {
        const mdx = lx - cache.lastCamX
        const mdy = ly - cache.lastCamY
        const mdz = lz - cache.lastCamZ
        if (mdx * mdx + mdy * mdy + mdz * mdz < stepSq) continue
      }
      cache.lastCamX = lx
      cache.lastCamY = ly
      cache.lastCamZ = lz
      cache.dirty = false

      const dstMat = mesh.instanceMatrix.array as Float32Array
      const dstCol = cache.colors && mesh.instanceColor ? (mesh.instanceColor.array as Float32Array) : null
      const srcMat = cache.matrices
      const srcCol = cache.colors
      const pos = cache.positions
      let written = 0
      for (let i = 0; i < cache.totalCount; i++) {
        const dx = pos[i * 3] - lx
        const dy = pos[i * 3 + 1] - ly
        const dz = pos[i * 3 + 2] - lz
        if (dx * dx + dy * dy + dz * dz > cullSq) continue
        const sOff = i * 16
        const dOff = written * 16
        for (let e = 0; e < 16; e++) dstMat[dOff + e] = srcMat[sOff + e]
        if (dstCol && srcCol) {
          const cSrc = i * 3
          const cDst = written * 3
          dstCol[cDst] = srcCol[cSrc]
          dstCol[cDst + 1] = srcCol[cSrc + 1]
          dstCol[cDst + 2] = srcCol[cSrc + 2]
        }
        written++
      }
      mesh.count = written
      mesh.instanceMatrix.needsUpdate = true
      if (dstCol && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  private applyRingVisibility(k: ActiveKit): void {
    k.bakedRoot.visible = true
    if (k.state === 'compiling') {
      this.updateStreetPropCulling(k, null, true)
      for (const list of Object.values(k.ringMeshes)) for (const m of list) m.visible = true
      if (k.heroRoot) k.heroRoot.visible = true
      if (k.heroDetailGroup) k.heroDetailGroup.visible = true
      return
    }
    const cam = this.cameraPos
    this.updateStreetPropCulling(k, cam, false)
    for (const r of RING_IDS) for (const m of k.ringMeshes[r]) m.visible = this.ringOn[r]
    const gx = cam ? cam.x - k.group.position.x : 0
    const gy = cam ? cam.y - k.group.position.y : 0
    const gz = cam ? cam.z - k.group.position.z : 0
    const cosY = Math.cos(-k.bakedRoot.rotation.y)
    const sinY = Math.sin(-k.bakedRoot.rotation.y)
    const bx = gx * cosY + gz * sinY
    const bz = -gx * sinY + gz * cosY
    const localCamFor = (m: THREE.Mesh): [number, number, number] => {
      const inBaked = m.parent === k.bakedRoot
      return [(inBaked ? bx : gx) - m.position.x, gy - m.position.y, (inBaked ? bz : gz) - m.position.z]
    }
    const sphereDist = (m: THREE.Mesh, sign: 1 | -1) => {
      const sph = m.geometry.boundingSphere!
      const [mlx, mly, mlz] = localCamFor(m)
      return Math.hypot(sph.center.x - mlx, sph.center.y - mly, sph.center.z - mlz) + sign * sph.radius
    }
    for (const m of k.ringMeshes.roads) {
      if (!this.ringOn.A) {
        m.visible = false
        continue
      }
      if (m instanceof THREE.InstancedMesh) {
        m.visible = m.count > 0
        continue
      }
      const cullM = m.userData?.kitDetailCullM as number | undefined
      if (cam && typeof cullM === 'number') {
        const box = m.geometry.boundingBox
        if (box) {
          const [mlx, mly, mlz] = localCamFor(m)
          m.visible = boxMinDist(box, mlx, mly, mlz) <= cullM
        } else {
          m.visible = sphereDist(m, -1) <= cullM
        }
      } else {
        m.visible = true
      }
    }
    if (k.heroRoot) {
      k.heroRoot.visible = this.ringOn.A && !this.roadIsolation
      if (k.heroDetailGroup && k.heroRoot.visible) {
        k.heroDetailGroup.visible = !cam || k.group.position.distanceTo(cam) <= HERO_DETAIL_CULL_M
      }
    }
    for (const m of k.ringMeshes.B) {
      if (!this.ringOn.B) { m.visible = false; continue }
      if (!cam) { m.visible = true; continue }
      const box = m.geometry.boundingBox
      if (box) {
        const [mlx, mly, mlz] = localCamFor(m)
        m.visible = boxMinDist(box, mlx, mly, mlz) < STATION_KIT_B_LOD_M[1]
      } else {
        m.visible = sphereDist(m, -1) < STATION_KIT_B_LOD_M[1]
      }
    }
    for (const m of k.ringMeshes.Bfar) {
      if (!this.ringOn.B || !cam) { m.visible = false; continue }
      const box = m.geometry.boundingBox
      if (box) {
        const [mlx, mly, mlz] = localCamFor(m)
        m.visible = boxMaxDist(box, mlx, mly, mlz) > STATION_KIT_B_LOD_M[0]
      } else {
        m.visible = sphereDist(m, 1) > STATION_KIT_B_LOD_M[0]
      }
    }
    if (this.roadIsolation) {
      for (const list of Object.values(k.ringMeshes)) for (const m of list) m.visible = false
      for (const m of k.ringMeshes.roads) m.visible = !(m instanceof THREE.InstancedMesh)
    }
  }

  /** Test hook: draw only the street surfaces (1) or only the zebra crossings (2) of the kit, or everything (0). */
  setRoadIsolationForTest(mode: 0 | 1 | 2): void {
    this.roadIsolation = mode
    this.mats.uRoadMask.value = mode
    for (const k of this.kits.values()) this.applyRingVisibility(k)
  }

  /** Test hook: screen position (NDC x, y; NaN behind the camera) of kit-local [along, left] points on the drawn street surface. */
  projectForTest(id: string, flat: number[], camera: THREE.Camera): number[] | null {
    const k = this.findKitById(id, true)
    if (!k) return null
    const placer = makePlacer(this.spline, this.surface, k.stopS, k.anchor)
    const v = new THREE.Vector3()
    const out: number[] = []
    k.group.updateWorldMatrix(true, false)
    for (let i = 0; i + 1 < flat.length; i += 2) {
      const x = placer.fx * flat[i] + placer.lx * flat[i + 1]
      const z = placer.fz * flat[i] + placer.lz * flat[i + 1]
      v.set(x, placer.ground(x, z).high + ROAD_LIFT_M, z).applyMatrix4(k.group.matrixWorld)
      const behind = v.clone().applyMatrix4(camera.matrixWorldInverse).z > 0
      v.project(camera)
      out.push(behind ? NaN : v.x, behind ? NaN : v.y)
    }
    return out
  }

  /** Test hook: instance count of each street prop kind the nearest (or named) loaded kit placed (lamps, cars, bollards, ...). */
  streetPropsForTest(id?: string): Record<string, number> {
    const k = id ? this.findKitById(id) : this.orderedKits(this.lastTrainS)[0] ?? null
    const out: Record<string, number> = {}
    for (const m of k?.ringMeshes.roads ?? []) {
      if (m instanceof THREE.InstancedMesh) {
        out[m.name.split('_').pop()!] = typeof m.userData?.totalInstances === 'number' ? m.userData.totalInstances : m.count
      }
    }
    return out
  }

  private registerBuiltUp(kit: ActiveKit, data: StationKitData): void {
    const smp = this.spline.sampleLocal(kit.stopS)
    const fl = Math.hypot(smp.tangent.x, smp.tangent.z) || 1
    const cover = new Map<number, number>()
    for (const [i, j, pct] of data.bt ?? []) cover.set(builtUpTileKey(i, j), pct / 100)
    const corridor = new Map<number, number>()
    for (const [i, j, pct] of data.ct ?? []) {
      const key = builtUpTileKey(i, j)
      corridor.set(key, pct / 100)
      cover.set(key, Math.max(cover.get(key) ?? 0, pct / 100))
    }
    const green = (data.green ?? []).map((flat) => {
      const ring: [number, number][] = []
      let a0 = Infinity, a1 = -Infinity, l0 = Infinity, l1 = -Infinity
      for (let i = 0; i + 1 < flat.length; i += 2) {
        const a = flat[i] / 10, l = flat[i + 1] / 10
        ring.push([a, l])
        if (a < a0) a0 = a
        if (a > a1) a1 = a
        if (l < l0) l0 = l
        if (l > l1) l1 = l
      }
      return { ring, a0, a1, l0, l1 }
    })
    setStationKitBuiltUpFor(kit.key, { originX: kit.anchor.x, originZ: kit.anchor.z, fx: smp.tangent.x / fl, fz: smp.tangent.z / fl, lx: smp.flatLeft.x, lz: smp.flatLeft.z, tileM: data.tileM, cover, green, houses: kitFootprints(data), yardAt: railYardAt(data, makePlacer(this.spline, this.surface, kit.stopS, kit.anchor)), ...(corridor.size ? { corridor } : {}), landCover: data.lc ? decodeLandCover(data.lc) : undefined })
  }

  private *registerPanorama(kit: ActiveKit, data: StationKitData): Generator<void, void, void> {
    const smp = this.spline.sampleLocal(kit.stopS)
    const fl = Math.hypot(smp.tangent.x, smp.tangent.z) || 1
    const dem = stationKitTerrain(kit.id)
    const shapes = yield* panoramaShapeSteps(data, { fx: smp.tangent.x / fl, fz: smp.tangent.z / fl, lx: smp.flatLeft.x, lz: smp.flatLeft.z, travelBearingDeg: data.travelBearingDeg }, dem)
    const h = shapes.height
    const make = () => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(PANORAMA_WIDTH, h) : typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: PANORAMA_WIDTH, height: h }) : null)
    const albedo = make()
    const emissive = make()
    const ca = albedo?.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null | undefined
    const ce = emissive?.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null | undefined
    if (!albedo || !emissive || !ca || !ce) return
    yield
    yield* paintStationPanorama(shapes, ca, ce)
    const stopElevM = GLOBAL_STATIONS[getStationIndexById(kit.id) - 1]?.elevationM ?? 0
    setStationKitPanoramaFor(kit.key, { stopS: kit.stopS, albedo, emissive, maxElevDeg: shapes.maxElevDeg, groundV: shapes.groundV, profile: shapes.profile, stopElevM, ridgeDistM: shapes.ridgeDistM })
  }

  private freeKit(key: string): void {
    const k = this.kits.get(key)
    if (!k) return
    this.kits.delete(key)
    setStationKitBuiltUpFor(key, null)
    setStationKitTreesFor(key, null)
    setStationKitWater(key, null)
    setStationKitPanoramaFor(key, null)
    setYardGantries(key, null)
    setBesideTracks(key, null)
    setStationKitTracksFor(key, null)
    setStationKitOverpassesFor(key, null)
    setTrackClearance(key, null)
    setRoadClearance(`kit:${key}`, null)
    setLineJoins(key, null)
    disposeTracks(k.group)
    k.trainCleanup?.()
    k.trainCleanup = null
    k.aborted = true
    k.homes?.pieces.dispose()
    k.job = null
    k.data = null
    k.streetPropCaches.length = 0
    for (const list of Object.values(k.ringMeshes)) {
      for (const m of list) {
        if (!m.userData?.sharedGeo) m.geometry.dispose()
        if (m instanceof THREE.InstancedMesh) m.dispose()
      }
    }
    for (const m of k.heroMeshes) {
      m.geometry.dispose()
      if (m instanceof THREE.InstancedMesh) m.dispose()
    }
    k.heroMeshes.length = 0
    k.heroCleanup?.()
    k.heroCleanup = null
    k.heroRoot = null
    k.heroDetailGroup = null
    if (k.roadSplatTexture) {
      const tex = k.roadSplatTexture
      k.roadSplatTexture = null
      k.roadSplatMeta = null
      this.mats.setRoadSplat(null)
      this.onRoadSplatRelease?.(tex)
      disposeRoadSplatTexture(tex)
    } else {
      k.roadSplatMeta = null
    }
    if (k.yardGround) {
      setYardGround(null)
      k.yardGround.dispose()
      k.yardGround = null
    }
    k.group.removeFromParent()
    if (this.kits.size === 0) this.mats.uReveal.value = 0
  }
}
