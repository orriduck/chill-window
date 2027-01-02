import { finishSteps, type Steps } from '../../core/slicedWork'
import { GREENLAND_CLAPBOARD_HEX, buildPaamiutAccessRoadLocal } from '../greenland/GreenlandStationMount'
import { LANGSTRASSE, LANGSTRASSE_ROOF } from './langstrasse'
import {
  DENVER_20TH_TERRAIN_MARGIN_A_M,
  DENVER_20TH_TERRAIN_MARGIN_L_M,
  DENVER_20TH_UNDERPASS_A_MAX,
  DENVER_20TH_UNDERPASS_A_MIN,
  DENVER_20TH_UNDERPASS_CENTER_L,
  DENVER_20TH_UNDERPASS_RAMP_END_L,
  DENVER_20TH_UNDERPASS_TROUGH_HALF_L,
  POLAR_NUNAVIK_STATIONS,
  RAIL_BED_HALF_M,
  TRACKSIDE_HALF_M,
  TRACKSIDE_STEP_M,
  STATION_KIT_TREE_CORE_M,
  denver20thTerrainDrop,
  denver20thUnderpassDrop
} from './stationKits'
import { buildMappedDecks, buildStays, layOnDecks, mappedDecks, MAPPED_DECK_DEPTH_M, type MappedDeck } from './mappedDecks'
import { QUAY_DROP_M } from '../water/ShoreMap'
import { TERMINUS_TRACK_SPACING_M } from '../terminus'
import * as THREE from 'three/webgpu'
import { inlayFrontages } from './StationFrontage'
import { photo } from './townLooks'
import { SLEEPER_PITCH_M } from '../trackBedPattern'
import { GAUGE_HALF_M, SLEEPER_POSE, trackNodes, type SleeperPoses, type TrackNode } from '../trackSection'
import { TrackNetwork, type NetTrack } from '../trackNetwork'
import {roadRailCrossings,crossingRailSurface,formCrossingPavement,cutPaving,type RoadRailCrossing} from './roadLevelCrossings'
import { gridKey, layKitTracks, packKitTracks, type KitTrackInput, type KitTrackOptions, type KitTrackResult, type TrackPiece } from './kitTrackLay'
import { DOUBLE_TRACK_SPACING_M, GLOBAL_STATIONS } from '../GlobalRailNetwork'
import type { LineJoins } from '../lineJoins'
import { KIT_TRACK_STEP_M, RAIL_STACK_M, buildKitTrackGraph, gameTracksAt, kitFlatY, type KitTrackGraph, type KitLineRow } from './kitTrackGraph'
import { alignKitRailPoint } from './kitRailAlignment'
import { prepareStationRoadGraph } from './prepareStationSource'
import { matchUsUrbanSlot, obbsOverlap2D, type FootprintObb2D, type UsUrbanSlot } from './usUrbanMatch'
import { registeredRoadSurfaces, type RoadSurfaceSurvey } from './roadSurfaceSurvey'
import { openRoadParapets, type RoadParapet } from './roadParapets'
import { roadSupportLayout, type RoadSupportPlan } from './roadSupportLayout'
import { junctionBoundaryPoint, junctionRingHeights, junctionTriangles, type RoadBoundary } from './roadJunctionSurface'
import { ROAD_GREENERY_MARGIN_M, type RoadClearanceSegment } from '../roadClearance'

/** Kit file v1 (tools/station-refs/lib/kit.mjs). Positions are in the track-local frame [along, left]. */
export interface StationKitData {
  v: number
  id: string
  name: string
  attribution: string
  license: string
  travelBearingDeg: number
  platformSideInGame: 'left' | 'right'
  tileM: number
  /** Station building outline; parts: OSM building:part rows [heightDm, minHeightDm, roof, x0, y0, ...] decimetres. */
  station: { h: number; pts: number[]; parts?: number[][]; roof?: number } | null
  /** Facade palette measured from the station's reference photos: [0xRRGGBB, share per mille, ...]. */
  pal?: number[]
  canopies: number[][]
  /** OSM platforms within 350 m: [surfaceCode, covered (0|1), ref, x0, y0, ...] decimetres. */
  platforms?: (number | string)[][]
  a: number[][]
  /** Offline join to this exact Ring A row. [building:levels, stable OSM way id]. */
  apartmentFronts?: Record<number, [number, number]>
  /** Ring A row, wall edge, entrance along/left and outward distance to road axis (m). */
  frontageSections?: [number, number, number, number, number][]
  b: number[][]
  /** Ring B far blocks: merged hulls [heightDm, x0, y0, ...] metres. */
  bf?: number[][]
  /** Built-up 250 m tiles beyond the city: [i along, j left, footprint %]. */
  bt?: number[][]
  /** OSM land cover 0-10 km: 100 m cells, run-length coded class letters (tools/station-refs/lib/outer.mjs). */
  lc?: { cellM: number; n: number; rle: string }
  /** Water areas: [[outer x0, y0, ...], [hole ...], ...] decimetres. */
  water?: number[][][]
  /** Flat source lake levels over the station rail datum, paired with water polygons. */
  waterLevelsM?: number[]
  /** Parks, woods, cemeteries: outer ring [x0, y0, ...] decimetres. */
  green?: number[][]
  /** Optional class per `green` row: 0 = park/forest/cemetery, 1 = pitch, 2 = playground. */
  greenClasses?: number[]
  /** Surface `amenity=parking` polygons (>= 120 m², <= 1.2 km): outer ring [x0, y0, ...] decimetres. */
  parking?: number[][]
  /** Ring A `highway=footway` polylines (<= 500 m): [x0, y0, x1, y1, ...] decimetres. */
  footways?: number[][]
  /** Pedestrian spans between landings, same units as footways. */
  footbridges?: number[][]
  /** Built share of a block up to which its open ground is gardens; small towns are greener than cities. */
  gardenCover?: number
  /** Street and park trees near the stop: [x0, y0, x1, y1, ...] decimetres. */
  trees?: number[]
  /** Zero-based point indices in trees that overlap baked pavement or water. */
  excludedTreeIndices?: number[]
  /** Trees on the rim of a surveyed cutting, added by the pack bake (railEdges.ts); same form as `trees`. */
  rimTrees?: number[]
  /** Deterministic verge street trees precomputed before trimming road and lot geometry; same form as `trees`. */
  vergeTrees?: number[]
  c: number[][]
  d: number[][]
  roads: number[][]
  /** Original arterial and elevated road rows for greenery clearance after the pavement is baked. */
  deckRoads?: number[][]
  rails?: number[][]
  railGuide?: import('./kitRailAlignment').KitRailGuide
  /** Local source coordinates prepared once through the surveyed rail frame. */
  sourceFrame?: 1
  /** Untransformed source water rings for terrain classification (decimetres). */
  sourceWater?: number[][][]
  /** Source rows owned by the unchanged running line, rather than a second copy. */
  railMain?: number[]
  /** Actual source-node joins to the player-owned main: [row,end]. */
  railJoins?: [number, number][]
  /** Per `rails` row: 0 running line, 1 yard or siding, 2 crossover or spur. */
  railUse?: number[]
  /** Ends of `rails` rows [row, 0 first or 1 last point] where the track goes into a tunnel. */
  railMouths?: [number, number][]
  /** Short surveyed spans use [row, bed height over the stop rail in cm]. Long railway bridges use [row, metres to the ramp foot from each end (negative beyond the foot), then per abutment x, y in decimetres and its share of the ground level at the two points in 1/1000]. */
  railDecks?: number[][]
  /** Outlines of wide road bridges [x0, y0, ...] decimetres; each is drawn as one deck. */
  decks?: number[][]
  /** Towers of a cable-stayed bridge [x0, y0, ...] decimetres, their height over the deck, and the cables to each side of a tower. */
  stays?: { aboveM: number; cables: number; reachM: number; towers: number[] }
  /** Radius (m) to which the tracks beside the line go on past the city disk. */
  railM?: number
  /** OSM tram lines outside tunnels: [x0, y0, ...] decimetres. */
  tram?: number[][]
  /** OSM traffic signal nodes: [x0, y0, x1, y1, ...] decimetres. */
  signals?: number[]
  /** Corridor massing 2-10 km along the real line: [heightDm, x0, y0, ...] metres (same as `b`). */
  e?: number[][]
  /** Rows of `a` near an alpine line that the pack does not draw: the runtime draws a model there. */
  ha?: number[][]
  /** Streets near an alpine line, as [half width, points] in decimetres. */
  hr?: number[][]
  /** Corridor far blocks: merged hulls [heightDm, x0, y0, ...] metres (same as `bf`). */
  ef?: number[][]
  /** Corridor 250 m tiles that hold drawn buildings: [i along, j left, footprint %]. */
  ct?: number[][]
  /** Radius (m) to which roads, water and city ground are drawn; 2 km when absent. */
  rM?: number
  /** Cells beside the surveyed tracks where blade grass may stand (tools/station-packs/yardGrass.mjs). */
  grass?: { cellM: number; rows: number[][] }
  /** Set when the outline rows are stored as steps (kitRows.ts). */
  delta?: number
  skyline: { far: (number | null)[]; outer: (number | null)[]; terrain: (number | null)[]; mountains?: number[] }
  /** Rings and layers pre-baked into the station pack's meshopt GLB (`scene.glb`). */
  bakedRings?: readonly string[]
  /** Building counts of the rings pre-baked into `scene.glb` (for diagnostics). */
  bakedBuildings?: Partial<Record<RingId, number>>
}

export type RingId = 'A' | 'B' | 'C' | 'D'
export const RING_IDS: readonly RingId[] = ['A', 'B', 'C', 'D']

/** Surface class in the alpha byte of the `tint` attribute; the facade material reads it. */
export const SURF_WALL = 0
export const SURF_ROOF = 1
export const SURF_GLASS = 2
export const SURF_PLAIN = 3
/** Second `span` value of city ground whose first one is its share of full paving: it breaks up next to open land. */
export const PAD_EDGE_SPAN = 300
/** Window styles packed above the two surface-class bits of the tint alpha byte (see StationKitMaterials). */
export const FACADE_STYLES = 16
/** Facade style of monumental sandstone walls: tall round-arched windows, no shop ground floor. */
export const ARCH_STYLE = 63
/** Slots 16..60 encode 2..10 tagged storeys with five stable variants each. */
export const APARTMENT_VARIANTS = 5
export const APARTMENT_MAX_LEVELS = 10
export function apartmentStyle(front?: [number, number]): number | null {
  if (!front) return null
  const [levels, way] = front
  if (!Number.isInteger(levels) || levels < 2 || levels > APARTMENT_MAX_LEVELS || !Number.isSafeInteger(way) || way <= 0) return null
  return FACADE_STYLES + (levels - 2) * APARTMENT_VARIANTS + way % APARTMENT_VARIANTS
}
const SURF_ARCH_WALL = SURF_WALL + 4 * ARCH_STYLE
export const wallSurf = (i: number) => SURF_WALL + 4 * (Math.floor(hash(i * 3.7 + 11) * FACADE_STYLES) % FACADE_STYLES)

const ROOF_PITCHED = new Set([1, 2, 3, 4, 5, 7, 11])
const ROOF_HIPPED = new Set([2, 3, 7, 11])
const MATERIAL_GLASS = new Set([6, 7])
const KIND_CHURCH = 7
const KIND_TRAIN_STATION = 10
const KIND_ROOF = 11
const KIND_MUSEUM = 18

/**
 * Where kit points land. The kit keeps the real layout: the OSM frame [along, left] is laid rigidly on the stop
 * (anchor at the stop, forward and left from the track heading there), so every footprint keeps its true
 * position, shape and spacing. The game line may curve away from the real one; `track` says where it is.
 */
export interface KitPlacer {
  readonly stationId?: string
  readonly fx: number
  readonly fz: number
  readonly lx: number
  readonly lz: number
  /** No building stands on a steeper slope. */
  readonly maxSlope?: number
  /** Game-line coordinates of anchor-relative XZ: route distance from the stop and signed offset to the left of the line. */
  track(x: number, z: number): [number, number]
  /** Distance to the finite running path, including the residual beyond its
   * buffers. A clamped route coordinate alone must not extend its ballast. */
  runningDistance?(x:number,z:number):number
  /** Height of the drawn terrain at anchor-relative XZ: `low` never above any terrain ring, `high` never below one, `mid` the analytic surface. */
  ground(x: number, z: number): { low: number; mid: number; high: number }
  /** The same without the surveyed levels of an interchange. */
  openGround?(x: number, z: number): { low: number; mid: number; high: number }
  /** Anchor-relative XZ of the game line `along` metres from the stop, its flat left direction and rail top height there. */
  line(along: number): { x: number; z: number; lx: number; lz: number; y?: number }
  /** True game rail-top height at anchor-relative XZ (resolves inbound vs outbound branch on reversing stations). */
  railY?(x: number, z: number, ga: number): number | undefined
  /** Rail top on the deck of a viaduct at line coordinates [along, left], undefined beside it. */
  deckY?(along: number, left: number): number | undefined
  /** A siding shares a road underpass or needs its own deck beside a river truss. */
  sidingDeck?(along: number, left: number): 'shared' | 'separate' | undefined
  /** Clearance under independent freight spans, including sidewalks. */
  underpass?(along: number, left: number, margin: number, forPier?: boolean): boolean
  /** Beside a surveyed line: its rail top, metres to its left, how far the measured ground stands over the rail, and whether the line is in a cover. */
  surveyed?(x: number, z: number): { railY: number; left: number; over: number; cover: boolean; openM?: number } | null
  /** Level of a mapped river at station coordinates. */
  waterY?(a: number, l: number): number | undefined
  /** The one height of a whole area of water, where the land has a bed for it. */
  waterLevel?(area: WaterArea): number | undefined
  /** The surveyed line by the distances of its `trackside` data, like `line`: past the fold `foldS` of a reversing station, else along from the stop. */
  foldS?: number
  departure?(pastFoldM: number): { x: number; z: number; lx: number; lz: number; y: number }
  /** Cross-sections of every line branch near the stop, at route metres `first + k * pitchM`. */
  /** True when a far Ring D tower lands in an open-line lake/estuary or on a distant open-line bend curled back across this station's disk. */
  farBlocked?(x: number, z: number, radiusM: number, corridor?: boolean): boolean
  rows?(first: number, pitchM: number): KitLineRow[]
  /** The kit is a committed file (Boston): house feet and ground pieces stay as they are in it. */
  readonly committed?: boolean
  /** Route metre of the nearest point of the game line. */
  routeS?(x: number, z: number): number
  /** Metres to the game line, also where it runs in a covered stretch and `track` does not count it. */
  lineSideM?(x: number, z: number): number
}

/** Corridor the kit never builds into, in game-line coordinates [route distance from the stop, left offset] (metres). */
export interface KitExclusion {
  /** A covered street supports the ballast at grade in station coordinates. */
  onSlab?(along: number, left: number): boolean
  nativeBranches?: readonly number[]
  /** Native cross-section centres where a reversing station has no template yard. */
  tracksAt?(along: number): number[]
  /** Main line: no footprint may reach into `left` in [minLeft, maxLeft] anywhere. */
  trackMinLeft: number
  trackMaxLeft: number
  /** Route distance from the stop where the main line ends at terminus buffers (Infinity on through stations). */
  trackEndAlong: number
  /** Station yard, platforms and house built by StationBuilder: [along0, along1] x [left0, left1] boxes. */
  boxes: { along0: number; along1: number; left0: number; left1: number }[]
  /** Track centre lines whose sleepers stay clear of kit ground (main line everywhere, yard tracks in the yard). */
  rails: { along0: number; along1: number; left: number }[]
  /** Ballast beside and between the tracks: no paving or streets there. Surveyed tracks cross `shared` ballast. */
  ballast: { along0: number; along1: number; left0: number; left1: number; shared?: boolean }[]
  /** Game turnouts between the tracks of `rails` (kitTrackGraph.ts). */
  turnouts?: { along0: number; along1: number; left0: number; left1: number }[]
}

export interface KitPlacement {
  ring: RingId
  /** Index into the kit's ring array (`a`, `b`, `c`, `d`), or -1 for the station building. */
  index: number
  /** Footprint in the OSM track-local frame (the kit input). */
  local: [number, number][]
  heightM: number
  /** Clear height under the part (a hall span over the tracks); absent for parts standing on the ground. */
  clearM?: number
  /** Outline as placed in the scene, anchor-relative XZ pairs (flattened). */
  xz: number[]
}

export interface Acc {
  pos: number[]
  nrm: number[]
  tint: number[]
  /** Wall base and eave height per vertex (kit-local metres) so the facade material can place the ground floor and cornice. */
  span: number[]
  idx: number[]
  /** The cell of a split mesh. */
  key?: number
}

export function newAcc(): Acc {
  return { pos: [], nrm: [], tint: [], span: [], idx: [] }
}

const SWISS_PLASTER = [0xf1ebdc, 0xe9dcc0, 0xebd4a0, 0xd8c3a0, 0xc9b48a, 0xdcb8a0, 0xc8ccbd, 0xb9bdba, 0xa9a59d, 0xe6d2b4, 0xd6a58a, 0xe3e0d4]
const SWISS_OFFICE = [0xc6cacb, 0xb7bcbf, 0xd2d2cc, 0xa9b0b5]
const ROOF_TILE = photo(0x8e4b3b, 0x7c4334, 0x9a5a45, 0x6b3d33)
const ROOF_SLATE = [0x55595c, 0x4a4e52, 0x62666a]
/** North American dark asphalt shingle & slate roofs in linear light (matching townLooks photo-calibrated shingles). */
const ROOF_SHINGLE_NA = [0x0d0e10, 0x131416, 0x090a0c, 0x191715, 0x101113]
const ROOF_GREENLAND_METAL = photo(0x2f343a, 0x3b4148, 0x454c54, 0x5c342e, 0x262b30)
const ROOF_FAROE_TURF_SLATE = photo(0x3b5e3c, 0x486942, 0x26292e, 0x343940, 0x4a5248)
const ICELAND_CORRUGATED_WALLS = photo(0xb9382d, 0x245eaa, 0xe89d1c, 0xf2efe9, 0x287f99, 0x50816b, 0xd1d8e3, 0x3b4248)
const FAROE_CLAPBOARD_WALLS = photo(0x232629, 0xb9382d, 0x245eaa, 0xd99b26, 0xf2efe9, 0x2f343a, 0x9c3227, 0x3b6fa0)
const SCOTLAND_STONE_WALLS = photo(0x7c7a74, 0x8f8a80, 0x6e6d68, 0xb8b2a6, 0xd2cdc2, 0x9a9284, 0x73767a, 0xc7c2b8)
/** Authentic Nunavik / Inuit Arctic settlement corrugated & timber siding and standing-seam metal roofs (linear light). */
const NUNAVIK_WALLS = photo(0xb4392c, 0x9c3227, 0xd49c2e, 0xc98a22, 0x2f5e8c, 0x3b6e9e, 0x2e706b, 0x3d7e75, 0xe4dfd3, 0xd8d2c4)
const NUNAVIK_ROOFS = photo(0x2f363d, 0x3c4d5c, 0x7a2f26, 0x454c52, 0x646e75)
const NUNAVIK_STILT_HEX = photo(0x3a3733)[0]
const NUNAVIK_SUBFRAME_HEX = photo(0x26282a)[0]
const NUNAVIK_STILT_LIFT_M = 0.60
const ROOF_FLAT_GREY = [0x8c8a85, 0x7d7b77, 0x969590]
/** Standing-seam Arctic metal roofs & dark permafrost steel-pile/cribbing foundation plinth for Nunavut communities. */
const NUNAVUT_STATIONS = new Set(['iqaluit', 'pangnirtung', 'qikiqtarjuaq'])
const ROOF_ARCTIC_METAL = photo(0x3a434c, 0x525c66, 0x2d3c4a, 0x62352e, 0x454a4f)
const PERMAFROST_PLINTH_HEX = photo(0x282e35)[0]
const PERMAFROST_STILT_M = 0.95
const isNorthAmerica = (country?: string) => country === 'USA' || country === 'Canada'
const treelessStations = new Set(GLOBAL_STATIONS.filter(st => st.treeDensity === 0).map(st => st.id))
const isGreenland = (country?: string) => country === 'Greenland'
const isIceland = (country?: string) => country === 'Iceland'
const isFaroe = (country?: string) => country === 'Faroe Islands'
const isScotlandUk = (country?: string) => country === 'Scotland, UK'
const isNorthAtlanticIsland = (country?: string) => isGreenland(country) || isIceland(country) || isFaroe(country) || isScotlandUk(country)
const stationCountryById = new Map<string, string>(GLOBAL_STATIONS.map((s) => [s.id, s.country]))
/** Minimum building height (m) that receives procedural facade windows/courses instead of blank `SURF_PLAIN`. */
export const FACADE_WALL_MIN_H_M = 2.6
/** Warm US residential brick (r-b >= 0.06 -> brick courses) and clapboard siding (r-b < 0.06 -> horizontal clapboard) for gray-skewed `kit.pal`. */
const US_RESIDENTIAL_WARM_WALLS = [
  0xb37b67,
  0x9f6b5c,
  0xc4a282,
  0xab866e,
  0xe2ded6,
  0xd2cec6,
  0xc1c7bc,
  0xb9c1c8
] as const
const FLAT_ROOF_KINDS = new Set([1, 2, 3, 4, 8, 9, 13, 14, 15, 16, 17, 18])
const GLASS = 0x7f97a6
const CANOPY = 0x9fa3a3
const CANOPY_POST = 0x5d6163
const STATION_STONE = 0xcdbf9f

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

export function pick<T>(list: readonly T[], n: number): T {
  return list[Math.floor(hash(n) * list.length) % list.length]
}

const plasterCache = new WeakMap<StationKitData, readonly number[]>()
const graySkewCache = new WeakMap<StationKitData, boolean>()

/** True when >= 50% of a kit's measured palette weight is desaturated neutral gray (chroma < 0.08). */
export function isGraySkewedPalette(pal?: readonly number[]): boolean {
  if (!pal || pal.length < 2) return false
  let total = 0
  let gray = 0
  for (let i = 0; i + 1 < pal.length; i += 2) {
    const hex = pal[i], w = Math.max(1, pal[i + 1])
    const r = ((hex >> 16) & 255) / 255
    const g = ((hex >> 8) & 255) / 255
    const b = (hex & 255) / 255
    total += w
    if (Math.max(r, g, b) - Math.min(r, g, b) < 0.08) gray += w
  }
  return total > 0 && gray / total >= 0.5
}

function kitHasGraySkewedPalette(kit: StationKitData): boolean {
  let v = graySkewCache.get(kit)
  if (v === undefined) {
    v = isGraySkewedPalette(kit.pal)
    graySkewCache.set(kit, v)
  }
  return v
}

/** Wall colours for untagged buildings: the kit's measured palette (weighted by share), Greenland Nordic clapboard, else the Swiss pack. */
function plasterOf(kit: StationKitData): readonly number[] {
  const pal = kit.pal
  if (!pal || pal.length < 2) {
    const c = stationCountryById.get(kit.id)
    if (isGreenland(c)) return GREENLAND_CLAPBOARD_HEX
    if (isIceland(c)) return ICELAND_CORRUGATED_WALLS
    if (isFaroe(c)) return FAROE_CLAPBOARD_WALLS
    if (isScotlandUk(c)) return SCOTLAND_STONE_WALLS
    return SWISS_PLASTER
  }
  let list = plasterCache.get(kit)
  if (!list) {
    const out: number[] = []
    for (let i = 0; i + 1 < pal.length; i += 2) for (let k = Math.max(1, Math.round(pal[i + 1] / 25)); k > 0; k--) out.push(pal[i])
    plasterCache.set(kit, (list = out))
  }
  return list
}

function untaggedWallHex(kit: StationKitData, seed: number, na: boolean, h: number, kind = 0): number {
  const c = stationCountryById.get(kit.id)
  if (isGreenland(c)) return pick(GREENLAND_CLAPBOARD_HEX, seed * 13 + 7)
  if (isIceland(c)) return pick(ICELAND_CORRUGATED_WALLS, seed * 13 + 7)
  if (isFaroe(c)) return pick(FAROE_CLAPBOARD_WALLS, seed * 13 + 7)
  if (isScotlandUk(c)) return pick(SCOTLAND_STONE_WALLS, seed * 11 + 5)
  if (POLAR_NUNAVIK_STATIONS.has(kit.id)) return pick(NUNAVIK_WALLS, seed * 7 + 3)
  if (na && kind === 0 && h <= 11.5 && kitHasGraySkewedPalette(kit) && hash(seed * 5.13 + 0.7) < 0.58) {
    return pick(US_RESIDENTIAL_WARM_WALLS, seed * 11 + 5)
  }
  return pick(plasterOf(kit), seed * 7 + 3)
}

/**
 * Permafrost piling & insulated sub-frame foundation for Nunavik / Inuit Arctic settlement buildings:
 * raises the heated floor above frozen ground on dark steel/timber posts anchored deep below slope base.
 */
function emitPermafrostStilts(acc: Acc, xs: number[], zs: number[], baseY: number, floorY: number): void {
  const n = xs.length
  if (n < 3) return
  const subC = rgb(NUNAVIK_SUBFRAME_HEX)
  const postC = rgb(NUNAVIK_STILT_HEX)
  const sillBottom = floorY - 0.24
  const postFoot = baseY - 3.5
  walls(acc, xs, zs, sillBottom, () => floorY, subC, SURF_PLAIN, sillBottom)
  capDown(acc, xs, zs, sillBottom, subC, SURF_PLAIN)
  let emitted = 0
  const maxPosts = 16
  for (let i = 0; i < n && emitted < maxPosts; i++) {
    const j = (i + 1) % n
    const ax = xs[i], az = zs[i], bx = xs[j], bz = zs[j]
    const len = Math.hypot(bx - ax, bz - az)
    if (len < 0.4) continue
    const ux = (bx - ax) / len, uz = (bz - az) / len
    const steps = Math.max(1, Math.min(4, Math.round(len / 4.8)))
    for (let s = 0; s < steps && emitted < maxPosts; s++) {
      const t = s / steps
      const px = ax + (bx - ax) * t, pz = az + (bz - az) * t
      box(acc, px, pz, ux, uz, 0.18, 0.18, postFoot, sillBottom + 0.04, postC, SURF_PLAIN)
      emitted++
    }
  }
}

/** Compact Arctic Nunavik/Nunavut corrugated-timber station support huts on permafrost stilts beside gravel forecourts. */
function arcticForecourtHuts(kitId: string, placer: KitPlacer, acc: Acc): void {
  // [along, left, lengthM, widthM, wallH, roofRiseM, wallHexLinear, roofHexLinear, yawRad]
  const specs: readonly [number, number, number, number, number, number, number, number, number][] =
    kitId === 'kuujjuaq'
      ? [
          [-46, 36, 10.5, 6.4, 3.6, 1.8, NUNAVIK_WALLS[2], NUNAVIK_ROOFS[0], 0.12],
          [38, 44, 9.0, 5.6, 3.4, 1.6, NUNAVIK_WALLS[4], NUNAVIK_ROOFS[1], -0.08]
        ]
      : kitId === 'kangirsuk'
        ? [
            [-46, -34, 11.0, 6.6, 3.6, 1.9, NUNAVIK_WALLS[2], NUNAVIK_ROOFS[0], 0.06],
            [36, -42, 9.6, 6.0, 3.5, 1.7, NUNAVIK_WALLS[6], NUNAVIK_ROOFS[1], -0.1],
            [56, -68, 12.0, 7.2, 3.8, 2.0, NUNAVIK_WALLS[0], NUNAVIK_ROOFS[0], 0.18]
          ]
        : kitId === 'quaqtaq-portal'
          ? [
              [-48, 34, 12.4, 7.2, 4.0, 2.1, NUNAVIK_WALLS[2], NUNAVIK_ROOFS[0], 0.05],
              [34, 48, 10.5, 6.4, 3.8, 1.8, NUNAVIK_WALLS[4], NUNAVIK_ROOFS[1], -0.06],
              [-14, 54, 9.6, 5.8, 3.5, 1.7, NUNAVIK_WALLS[0], NUNAVIK_ROOFS[2], 0.14],
              [-86, 56, 9.2, 5.8, 3.4, 1.7, NUNAVIK_WALLS[6], NUNAVIK_ROOFS[0], 0.28]
            ]
          : kitId === 'kimmirut'
            ? [
                [-46, 34, 11.2, 6.6, 3.6, 1.9, NUNAVIK_WALLS[6], NUNAVIK_ROOFS[0], 0.08],
                [34, 48, 9.8, 6.0, 3.5, 1.8, NUNAVIK_WALLS[2], NUNAVIK_ROOFS[1], -0.05],
                [-12, 52, 10.2, 6.0, 3.5, 1.7, NUNAVIK_WALLS[0], NUNAVIK_ROOFS[2], 0.12]
              ]
            : []
  for (let i = 0; i < specs.length; i++) {
    const [a, l, lenM, widM, wallH, riseM, wallHex, roofHex, yaw] = specs[i]
    const cx = placer.fx * a + placer.lx * l, cz = placer.fz * a + placer.lz * l
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const ux = placer.fx * c + placer.lx * s, uz = placer.fz * c + placer.lz * s
    const vx = -uz, vz = ux
    const hu = lenM / 2, hv = widM / 2
    const xs = [-1, 1, 1, -1].map((su, k) => cx + ux * hu * su + vx * hv * (k < 2 ? -1 : 1))
    const zs = [-1, 1, 1, -1].map((su, k) => cz + uz * hu * su + vz * hv * (k < 2 ? -1 : 1))
    const g = groundSpan(placer, xs, zs, cx, cz, true)
    const floorY = g.top + NUNAVIK_STILT_LIFT_M
    const eave = floorY + wallH
    const wallC = rgb(wallHex), roofC = rgb(roofHex)
    emitPermafrostStilts(acc, xs, zs, g.base, floorY)
    walls(acc, xs, zs, floorY, () => eave, wallC, wallSurf(i + 3), floorY)
    const ob = { cx, cz, ux, uz, hu, hv, fill: 1 }
    pitchedRoof(acc, ob, eave, eave + riseM, false, roofC, wallC, xs, zs)
  }
}

export function rgb(hex: number): [number, number, number] {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]
}

export function pushVert(acc: Acc, x: number, y: number, z: number, nx: number, ny: number, nz: number, c: [number, number, number], surf: number, base = y, top = y): number {
  const i = acc.pos.length / 3
  acc.pos.push(x, y, z)
  acc.nrm.push(nx, ny, nz)
  acc.tint.push(c[0], c[1], c[2], surf / 255)
  acc.span.push(base, top)
  return i
}

function signedArea(xs: number[], zs: number[]): number {
  let a = 0
  for (let i = 0, n = xs.length; i < n; i++) {
    const j = (i + 1) % n
    a += xs[i] * zs[j] - xs[j] * zs[i]
  }
  return a / 2
}

/** Vertical walls between y0 and y1(i) around a closed outline (any winding); normals point outward. */
export function walls(acc: Acc, xs: number[], zs: number[], y0: number, y1: (i: number) => number, c: [number, number, number], surf: number, street: number | ((i: number, j: number) => number) = y0): void {
  const n = xs.length
  const ccw = signedArea(xs, zs) > 0
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const ex = xs[j] - xs[i]
    const ez = zs[j] - zs[i]
    const len = Math.hypot(ex, ez)
    if (len < 0.05) continue
    // In XZ with y up, the outward normal of a counter-clockwise (seen from above, x right z down) edge is (ez, -ex).
    const s = ccw ? 1 : -1
    const nx = (s * ez) / len
    const nz = (-s * ex) / len
    const top = Math.min(y1(i), y1(j))
    const foot = typeof street === 'number' ? street : street(i, j)
    const strip = (from: number, to: number, code: number) => {
      if (to <= from) return
      const x0 = xs[i] + ex * from, z0 = zs[i] + ez * from
      const x1 = to === 1 ? xs[j] : xs[i] + ex * to, z1 = to === 1 ? zs[j] : zs[i] + ez * to
      const a = pushVert(acc, x0, y0, z0, nx, 0, nz, c, code, foot, top)
      const b = pushVert(acc, x1, y0, z1, nx, 0, nz, c, code, foot, top)
      const t1 = pushVert(acc, x1, y1(j), z1, nx, 0, nz, c, code, foot, top)
      const t0 = pushVert(acc, x0, y1(i), z0, nx, 0, nz, c, code, foot, top)
      if (ccw) acc.idx.push(a, t1, b, a, t0, t1)
      else acc.idx.push(a, b, t1, a, t1, t0)
    }
    const style = surf / 4
    if (style < FACADE_STYLES || style >= ARCH_STYLE) {
      strip(0, 1, surf)
      continue
    }
    // The shader projects onto the quantised GLB normal. Leave incomplete bays solid at both returns.
    const bay = 2.4 + ((style * 0.618 + 0.13) % 1) * 1.4
    const u = (k: number) => (zs[k] * Math.round(nx * 127) - xs[k] * Math.round(nz * 127)) / 127
    const lo = Math.min(u(i), u(j)), hi = Math.max(u(i), u(j))
    const start = Math.ceil((lo - 0.08) / bay) * bay, end = Math.floor((hi + 0.08) / bay) * bay
    if (start >= end) {
      strip(0, 1, surf + SURF_PLAIN)
      continue
    }
    const left = Math.max(0, (ccw ? start - lo : hi - end) / (hi - lo))
    const right = Math.min(1, (ccw ? end - lo : hi - start) / (hi - lo))
    strip(0, left, surf + SURF_PLAIN)
    strip(left, right, surf)
    strip(right, 1, surf + SURF_PLAIN)
  }
}

const v2: THREE.Vector2[] = []

/** Flat cap at height y (normal up). */
const HALL_SPAN_DEPTH_M = 3
/** A station building that spans the line (a through train shed) gets a roof over the corridor only above this clearance. */
const SHED_MIN_CLEAR_M = 7
const HALL_SOFFIT = 0x6f6a62

export function capDown(acc: Acc, xs: number[], zs: number[], y: number, c: [number, number, number], surf: number): void {
  const n = xs.length
  v2.length = 0
  for (let i = 0; i < n; i++) v2.push(new THREE.Vector2(xs[i], zs[i]))
  const tris = n === 3 ? [[0, 1, 2]] : n === 4 ? [[0, 1, 2], [0, 2, 3]] : THREE.ShapeUtils.triangulateShape(v2, [])
  const base = acc.pos.length / 3
  for (let i = 0; i < n; i++) pushVert(acc, xs[i], y, zs[i], 0, -1, 0, c, surf)
  for (const [i0, i1, i2] of tris) {
    const ax = xs[i1] - xs[i0], az = zs[i1] - zs[i0]
    const bx = xs[i2] - xs[i0], bz = zs[i2] - zs[i0]
    if (az * bx - ax * bz > 0) acc.idx.push(base + i0, base + i2, base + i1)
    else acc.idx.push(base + i0, base + i1, base + i2)
  }
}

export function cap(acc: Acc, xs: number[], zs: number[], y: number, c: [number, number, number], surf: number): void {
  const n = xs.length
  v2.length = 0
  for (let i = 0; i < n; i++) v2.push(new THREE.Vector2(xs[i], zs[i]))
  const tris = n === 3 ? [[0, 1, 2]] : n === 4 ? [[0, 1, 2], [0, 2, 3]] : THREE.ShapeUtils.triangulateShape(v2, [])
  const base = acc.pos.length / 3
  for (let i = 0; i < n; i++) pushVert(acc, xs[i], y, zs[i], 0, 1, 0, c, surf)
  for (const [i0, i1, i2] of tris) {
    const ax = xs[i1] - xs[i0], az = zs[i1] - zs[i0]
    const bx = xs[i2] - xs[i0], bz = zs[i2] - zs[i0]
    // Upward face: cross((a),(b)).y = az*bx - ax*bz > 0.
    if (az * bx - ax * bz > 0) acc.idx.push(base + i0, base + i1, base + i2)
    else acc.idx.push(base + i0, base + i2, base + i1)
  }
}

/** One flat triangle; its normal is turned to face away from `inside`. */
export function tri(acc: Acc, p: number[][], c: [number, number, number], surf: number, inside: number[]): void {
  let [a, b, d] = p
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
  const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]
  let nx = uy * vz - uz * vy
  let ny = uz * vx - ux * vz
  let nz = ux * vy - uy * vx
  const mx = (a[0] + b[0] + d[0]) / 3 - inside[0]
  const my = (a[1] + b[1] + d[1]) / 3 - inside[1]
  const mz = (a[2] + b[2] + d[2]) / 3 - inside[2]
  if (nx * mx + ny * my + nz * mz < 0) {
    ;[b, d] = [d, b]
    nx = -nx
    ny = -ny
    nz = -nz
  }
  const i0 = pushVert(acc, a[0], a[1], a[2], 0, 0, 0, c, surf)
  pushVert(acc, b[0], b[1], b[2], 0, 0, 0, c, surf)
  pushVert(acc, d[0], d[1], d[2], 0, 0, 0, c, surf)
  setLastNormals(acc, 3, nx, ny, nz)
  acc.idx.push(i0, i0 + 1, i0 + 2)
}

function setLastNormals(acc: Acc, count: number, nx: number, ny: number, nz: number): void {
  const l = Math.hypot(nx, ny, nz) || 1
  for (let k = acc.nrm.length - count * 3; k < acc.nrm.length; k += 3) {
    acc.nrm[k] = nx / l
    acc.nrm[k + 1] = ny / l
    acc.nrm[k + 2] = nz / l
  }
}

/** Minimum-area bounding rectangle of a convex-ish outline: centre, unit axis of the long side, half sizes. */
function orientedBox(xs: number[], zs: number[]): { cx: number; cz: number; ux: number; uz: number; hu: number; hv: number; fill: number } {
  let best = { cx: 0, cz: 0, ux: 1, uz: 0, hu: 0, hv: 0, area: Infinity }
  const n = xs.length
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const ex = xs[j] - xs[i]
    const ez = zs[j] - zs[i]
    const len = Math.hypot(ex, ez)
    if (len < 0.5) continue
    const ux = ex / len, uz = ez / len
    let u0 = Infinity, u1 = -Infinity, w0 = Infinity, w1 = -Infinity
    for (let k = 0; k < n; k++) {
      const u = xs[k] * ux + zs[k] * uz
      const w = -xs[k] * uz + zs[k] * ux
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); w0 = Math.min(w0, w); w1 = Math.max(w1, w)
    }
    const area = (u1 - u0) * (w1 - w0)
    if (area < best.area) {
      const um = (u0 + u1) / 2, wm = (w0 + w1) / 2
      best = { cx: um * ux - wm * uz, cz: um * uz + wm * ux, ux, uz, hu: (u1 - u0) / 2, hv: (w1 - w0) / 2, area }
    }
  }
  if (best.hv > best.hu) best = { ...best, ux: -best.uz, uz: best.ux, hu: best.hv, hv: best.hu }
  const fill = Math.abs(signedArea(xs, zs)) / Math.max(1e-6, best.area)
  return { cx: best.cx, cz: best.cz, ux: best.ux, uz: best.uz, hu: best.hu, hv: best.hv, fill }
}

/** Gabled or hipped roof over the oriented box, eave at y0, ridge at y1. */
const ARCH_OPEN_HALF_M = 6
const ARCH_PIER_M = 4
const ARCH_PIER_TOP_M = 18
const ARCH_ATTIC_TOP_M = 25
const ARCH_SLICES = 16

/** Triumphal-arch portal on the head of a terminus hall, facing the square past the buffers (Zurich HB on Bahnhofplatz). */
function triumphalArch(acc: Acc, placer: KitPlacer, local: [number, number][]): void {
  const a1 = Math.max(...local.map(([a]) => a))
  const end = local.filter(([a]) => a > a1 - 4).map(([, l]) => l)
  const lc = (Math.min(...end) + Math.max(...end)) / 2
  const ground = placer.ground(placer.fx * a1 + placer.lx * lc, placer.fz * a1 + placer.lz * lc).mid
  const stone = rgb(STATION_STONE)
  const box = (a0: number, a2: number, l0: number, l1: number, y0: number, y1: number, c: [number, number, number], surf: number) => {
    const corners: [number, number][] = [[a0, l0], [a2, l0], [a2, l1], [a0, l1]]
    const xs = corners.map(([a, l]) => placer.fx * a + placer.lx * l)
    const zs = corners.map(([a, l]) => placer.fz * a + placer.lz * l)
    walls(acc, xs, zs, ground + y0, () => ground + y1, c, surf, ground + y0)
    cap(acc, xs, zs, ground + y1, c, SURF_PLAIN)
  }
  const o = ARCH_OPEN_HALF_M, w = ARCH_PIER_M
  box(a1 - 2, a1 + 3, lc - o - w, lc - o, -1.2, ARCH_PIER_TOP_M, stone, SURF_PLAIN)
  box(a1 - 2, a1 + 3, lc + o, lc + o + w, -1.2, ARCH_PIER_TOP_M, stone, SURF_PLAIN)
  box(a1 - 2, a1 + 3, lc - o - w, lc + o + w, ARCH_PIER_TOP_M, ARCH_ATTIC_TOP_M, stone, SURF_PLAIN)
  box(a1 + 0.05, a1 + 0.35, lc - o, lc + o, -1.2, ARCH_PIER_TOP_M, rgb(0x2c2a27), SURF_GLASS)
  const spring = ARCH_PIER_TOP_M - o
  for (let k = 0; k < ARCH_SLICES; k++) {
    const x0 = -o + (2 * o * k) / ARCH_SLICES, x1 = -o + (2 * o * (k + 1)) / ARCH_SLICES
    const xm = Math.max(Math.abs(x0), Math.abs(x1))
    const y = spring + Math.sqrt(Math.max(0, o * o - xm * xm))
    if (y < ARCH_PIER_TOP_M - 0.05) box(a1 - 2, a1 + 3, lc + x0, lc + x1, y, ARCH_PIER_TOP_M, stone, SURF_PLAIN)
  }
}

const TOWER_HALF_M = 4.5
const TOWER_SPACING_M = 45

/** Corner towers with steep slate spires on a large museum block (the castle-like Landesmuseum silhouette). */
function castleTowers(acc: Acc, xs: number[], zs: number[], ground: number, eave: number, wallC: [number, number, number]): void {
  const n = xs.length
  const cx = xs.reduce((s, x) => s + x, 0) / n, cz = zs.reduce((s, z) => s + z, 0) / n
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.hypot(xs[b] - cx, zs[b] - cz) - Math.hypot(xs[a] - cx, zs[a] - cz))
  const picked: number[] = []
  for (const i of order) {
    if (picked.length >= 4) break
    if (picked.some((j) => Math.hypot(xs[i] - xs[j], zs[i] - zs[j]) < TOWER_SPACING_M)) continue
    picked.push(i)
  }
  picked.forEach((i, k) => {
    const d = Math.hypot(xs[i] - cx, zs[i] - cz) || 1
    const tx = xs[i] - ((xs[i] - cx) / d) * TOWER_HALF_M, tz = zs[i] - ((zs[i] - cz) / d) * TOWER_HALF_M
    const half = k === 0 ? TOWER_HALF_M * 1.3 : TOWER_HALF_M
    const top = eave + (k === 0 ? 18 : 9)
    const qx = [tx - half, tx + half, tx + half, tx - half], qz = [tz - half, tz - half, tz + half, tz + half]
    walls(acc, qx, qz, ground - 1.2, () => top, wallC, SURF_WALL, ground)
    pitchedRoof(acc, { cx: tx, cz: tz, ux: 1, uz: 0, hu: half + 0.4, hv: half + 0.4, fill: 1 }, top, top + half * 2.6, true, rgb(ROOF_SLATE[1]), wallC)
  })
}

/** An outline that fills its box at least this much gets the plain box roof. */
const ROOF_BOX_FILL = 0.985

/** The same roof cut to an outline that does not fill its box; the walls rise to meet it, so no edge hangs in the air. */
function outlineRoof(acc: Acc, ob: ReturnType<typeof orientedBox>, y0: number, y1: number, hipped: boolean, c: [number, number, number], gableC: [number, number, number], xs: number[], zs: number[]): void {
  const { cx, cz, ux, uz, hu, hv } = ob
  type P2 = [number, number]
  const r = Math.max(0, hu - hv)
  const pts = xs.map((x, i): P2 => [(x - cx) * ux + (zs[i] - cz) * uz, -(x - cx) * uz + (zs[i] - cz) * ux])
  const at = ([u, v]: P2, y: number) => [cx + ux * u - uz * v, y, cz + uz * u + ux * v]
  const roofY = ([u, v]: P2) => y0 + (y1 - y0) * Math.max(0, Math.min(1, (hv - Math.abs(v)) / hv, hipped ? (hu - Math.abs(u)) / hv : 1))
  const v0 = (p: P2) => p[1], d0 = (p: P2) => p[0] - r - p[1], d1 = (p: P2) => p[0] - r + p[1], d2 = (p: P2) => p[0] + r + p[1], d3 = (p: P2) => p[0] + r - p[1]
  const neg = (f: (p: P2) => number) => (p: P2) => -f(p)
  const faces = hipped ? [[v0, neg(d0), d2], [neg(v0), neg(d1), d3], [d0, d1], [neg(d2), neg(d3)]] : [[v0], [neg(v0)]]
  const cross = (a: P2, b: P2, fa: number, fb: number): P2 => [a[0] + ((b[0] - a[0]) * fa) / (fa - fb), a[1] + ((b[1] - a[1]) * fa) / (fa - fb)]
  const cut = (poly: P2[], f: (p: P2) => number) => poly.flatMap((a, i): P2[] => {
    const b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b)
    return [...(fa >= 0 ? [a] : []), ...(fa * fb < 0 ? [cross(a, b, fa, fb)] : [])]
  })
  const inside = [cx, y0 - 1000, cz]
  const turns = pts.map((q, i) => {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]
    return Math.sign((q[0] - a[0]) * (b[1] - q[1]) - (q[1] - a[1]) * (b[0] - q[0]))
  })
  const convex = !(turns.includes(1) && turns.includes(-1))
  const pieces = convex ? [pts] : THREE.ShapeUtils.triangulateShape(pts.map(([u, v]) => new THREE.Vector2(u, v)), []).map((t) => t.map((i) => pts[i]))
  for (const piece of pieces)
    for (const face of faces) {
      const poly = face.reduce(cut, piece)
      for (let k = 2; k < poly.length; k++) tri(acc, [poly[0], poly[k - 1], poly[k]].map((q) => at(q, roofY(q))), c, SURF_ROOF, inside)
    }
  const out = signedArea(pts.map((q) => q[0]), pts.map((q) => q[1])) > 0 ? 1 : -1
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (len < 0.01) return
    const on = (t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    const stops = [0, 1, ...(hipped ? [v0, d0, d1, d2, d3] : [v0]).flatMap((f) => (f(a) * f(b) < 0 ? [f(a) / (f(a) - f(b))] : []))].sort((x, y) => x - y)
    for (let k = 1; k < stops.length; k++) {
      const p = on(stops[k - 1]), q = on(stops[k]), yp = roofY(p), yq = roofY(q)
      const behind = at([(p[0] + q[0]) / 2 - (out * (b[1] - a[1])) / len, (p[1] + q[1]) / 2 + (out * (b[0] - a[0])) / len], y0)
      if (yq - y0 > 0.02) tri(acc, [at(p, y0), at(q, y0), at(q, yq)], gableC, SURF_PLAIN, behind)
      if (yp - y0 > 0.02) tri(acc, [at(p, y0), at(q, yq), at(p, yp)], gableC, SURF_PLAIN, behind)
    }
  })
}

function pitchedRoof(
  acc: Acc,
  ob: ReturnType<typeof orientedBox>,
  y0: number,
  y1: number,
  hipped: boolean,
  c: [number, number, number],
  gableC: [number, number, number],
  xs?: number[],
  zs?: number[],
  overhangM = 0,
  chimneySeed = -1
): void {
  if (xs && zs && ob.fill < ROOF_BOX_FILL) return outlineRoof(acc, ob, y0, y1, hipped, c, gableC, xs, zs)
  const { cx, cz, ux, uz, hu, hv } = ob
  const vx = -uz, vz = ux
  const P = (u: number, v: number, y: number) => [cx + ux * u + vx * v, y, cz + uz * u + vz * v]
  const slopeDrop = overhangM > 0 && hv > 0.2 ? ((y1 - y0) / hv) * overhangM : 0
  const ohu = hu + overhangM
  const ohv = hv + overhangM
  const oy0 = y0 - slopeDrop
  const r = hipped ? Math.max(0, ohu - ohv) : ohu
  const c00 = P(-ohu, -ohv, oy0), c10 = P(ohu, -ohv, oy0), c11 = P(ohu, ohv, oy0), c01 = P(-ohu, ohv, oy0)
  const r0 = P(-r, 0, y1), r1 = P(r, 0, y1)
  const inside = [cx, oy0 - 1, cz]
  tri(acc, [c00, c10, r1], c, SURF_ROOF, inside)
  tri(acc, [c00, r1, r0], c, SURF_ROOF, inside)
  tri(acc, [c11, c01, r0], c, SURF_ROOF, inside)
  tri(acc, [c11, r0, r1], c, SURF_ROOF, inside)
  const endSurf = hipped ? SURF_ROOF : SURF_PLAIN
  const endC = hipped ? c : gableC
  const g00 = P(-hu, -hv, y0), g10 = P(hu, -hv, y0), g11 = P(hu, hv, y0), g01 = P(-hu, hv, y0)
  const gr0 = P(-hu, 0, y1), gr1 = P(hu, 0, y1)
  tri(acc, hipped ? [c10, c11, r1] : [g10, g11, gr1], endC, endSurf, [cx, y0, cz])
  tri(acc, hipped ? [c01, c00, r0] : [g01, g00, gr0], endC, endSurf, [cx, y0, cz])
  // Nordic / Greenlandic stove flue chimney cap near the ridge on gabled residential roofs
  if (chimneySeed >= 0 && !hipped && hu > 2.2 && hv > 1.8 && hash(chimneySeed * 3.7 + 1.1) < 0.72) {
    const chU = (hash(chimneySeed * 5.3 + 2.7) - 0.5) * hu * 0.9
    const chV = (hash(chimneySeed * 7.1 + 0.9) < 0.5 ? -1 : 1) * Math.min(hv * 0.32, 0.9)
    const chX = cx + ux * chU + vx * chV
    const chZ = cz + uz * chU + vz * chV
    const chBase = y0 + (y1 - y0) * Math.max(0.25, 1 - Math.abs(chV) / Math.max(0.5, hv)) - 0.25
    const chTop = y1 + 0.85
    box(acc, chX, chZ, ux, uz, 0.32, 0.32, chBase, chTop, rgb(0x3a3f46), SURF_PLAIN)
    box(acc, chX, chZ, ux, uz, 0.42, 0.42, chTop, chTop + 0.12, rgb(0x282c31), SURF_PLAIN)
  }
}

/** Box from a centre, unit forward axis and half sizes (used by rings C and D and the far skyline). */
export function box(acc: Acc, cx: number, cz: number, ux: number, uz: number, hu: number, hv: number, y0: number, y1: number, c: [number, number, number], surf: number): void {
  const vx = -uz, vz = ux
  const xs = [cx - ux * hu - vx * hv, cx + ux * hu - vx * hv, cx + ux * hu + vx * hv, cx - ux * hu + vx * hv]
  const zs = [cz - uz * hu - vz * hv, cz + uz * hu - vz * hv, cz + uz * hu + vz * hv, cz - uz * hu + vz * hv]
  walls(acc, xs, zs, y0, () => y1, c, surf)
  cap(acc, xs, zs, y1, c, SURF_ROOF)
}

function outlineFromFlat(flat: number[], start: number, scale: number): [number, number][] {
  const out: [number, number][] = []
  for (let i = start; i + 1 < flat.length; i += 2) out.push([flat[i] * scale, flat[i + 1] * scale])
  return out
}

function flatXZ(xs: number[], zs: number[]): number[] {
  const out: number[] = []
  for (let i = 0; i < xs.length; i++) out.push(Math.round(xs[i] * 100) / 100, Math.round(zs[i] * 100) / 100)
  return out
}

export function blocked(local: [number, number][], ex: KitExclusion): boolean {
  let a0 = Infinity, a1 = -Infinity, l0 = Infinity, l1 = -Infinity
  for (const [a, l] of local) {
    a0 = Math.min(a0, a); a1 = Math.max(a1, a); l0 = Math.min(l0, l); l1 = Math.max(l1, l)
  }
  if (a0 < ex.trackEndAlong && l0 < ex.trackMaxLeft && l1 > ex.trackMinLeft) return true
  for (const b of ex.boxes) if (a0 < b.along1 && a1 > b.along0 && l0 < b.left1 && l1 > b.left0) return true
  return false
}

/** Footprint centroid (area-weighted, falls back to the vertex mean). */
function centroid(local: [number, number][]): [number, number] {
  let a = 0, cx = 0, cy = 0
  for (let i = 0, n = local.length; i < n; i++) {
    const [x0, y0] = local[i]
    const [x1, y1] = local[(i + 1) % n]
    const cr = x0 * y1 - x1 * y0
    a += cr
    cx += (x0 + x1) * cr
    cy += (y0 + y1) * cr
  }
  if (Math.abs(a) < 1e-6) {
    const m = local.reduce((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0])
    return [m[0] / local.length, m[1] / local.length]
  }
  return [cx / (3 * a), cy / (3 * a)]
}

/** Lays an OSM-frame outline on the scene with the stop's straight frame. */
function placeOutline(local: [number, number][], placer: KitPlacer): { xs: number[]; zs: number[]; cx: number; cz: number; radius: number } {
  const [ca, cl] = centroid(local)
  const cx = placer.fx * ca + placer.lx * cl
  const cz = placer.fz * ca + placer.lz * cl
  const xs: number[] = []
  const zs: number[] = []
  let radius = 0
  for (const [a, l] of local) {
    xs.push(placer.fx * a + placer.lx * l)
    zs.push(placer.fz * a + placer.lz * l)
    radius = Math.max(radius, Math.hypot(a - ca, l - cl))
  }
  return { xs, zs, cx, cz, radius }
}

/** Game-line coordinates of a placed outline: its vertices, points every 10 m along long edges, and the centroid. */
function trackOutline(placer: KitPlacer, xs: number[], zs: number[], cx: number, cz: number): [number, number][] {
  const out: [number, number][] = [placer.track(cx, cz)]
  for (let i = 0, n = xs.length; i < n; i++) {
    const j = (i + 1) % n
    const len = Math.hypot(xs[j] - xs[i], zs[j] - zs[i])
    const steps = Math.max(1, Math.ceil(len / 10))
    for (let k = 0; k < steps; k++) out.push(placer.track(xs[i] + ((xs[j] - xs[i]) * k) / steps, zs[i] + ((zs[j] - zs[i]) * k) / steps))
  }
  return out
}

const STRADDLE_MAX_LEFT_M = 60
const STRADDLE_MAX_STEP_M = 40

/** True when the segment (a0,l0)-(a1,l1) intersects the strict interior of AABB `b` (Liang-Barsky). */
function segmentHitsBox(
  a0: number,
  l0: number,
  a1: number,
  l1: number,
  b: { along0: number; along1: number; left0: number; left1: number }
): boolean {
  let t0 = 0
  let t1 = 1
  const da = a1 - a0
  const dl = l1 - l0
  const checks: [number, number][] = [
    [-da, a0 - b.along0],
    [da, b.along1 - a0],
    [-dl, l0 - b.left0],
    [dl, b.left1 - l0]
  ]
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-12) {
      if (q <= 0) return false
    } else {
      const t = q / p
      if (p < 0) {
        if (t > t1) return false
        if (t > t0) t0 = t
      } else {
        if (t < t0) return false
        if (t < t1) t1 = t
      }
    }
  }
  return t0 < t1
}

/**
 * True when a placed outline reaches into the exclusion, straddles a line (two neighbouring edge samples on
 * opposite sides of the same stretch of track), or has an edge diagonally clipping a reserve box. Each sample
 * is tested on its own: where two lines run near each other (a junction, a terminus's inbound and departure
 * lines) the samples of one footprint can project onto different lines, so a box around all of them would
 * span the track and drop every building between the lines.
 */
export function placedBlocked(placer: KitPlacer, xs: number[], zs: number[], cx: number, cz: number, ex: KitExclusion): boolean {
  const pts = trackOutline(placer, xs, zs, cx, cz)
  const inBox = (a: number, l: number) => ex.boxes.some((b) => a < b.along1 && a > b.along0 && l < b.left1 && l > b.left0)
  for (const [a, l] of pts) {
    if (a < ex.trackEndAlong && l < ex.trackMaxLeft && l > ex.trackMinLeft) return true
    if (inBox(a, l)) return true
  }
  const ring = pts.slice(1)
  let contiguous = ring.length >= 3
  for (let i = 0; i < ring.length; i++) {
    const [a0, l0] = ring[i]
    const [a1, l1] = ring[(i + 1) % ring.length]
    const sameBranch = Math.abs(a1 - a0) < STRADDLE_MAX_STEP_M && Math.abs(l1 - l0) < STRADDLE_MAX_LEFT_M * 2
    if (!sameBranch) {
      contiguous = false
      continue
    }
    if (a0 < ex.trackEndAlong && a1 < ex.trackEndAlong) {
      if (Math.sign(l0) !== Math.sign(l1) && Math.abs(l0) < STRADDLE_MAX_LEFT_M && Math.abs(l1) < STRADDLE_MAX_LEFT_M) return true
    } else if (a0 < ex.trackEndAlong || a1 < ex.trackEndAlong) {
      if (
        Math.abs(l0) < STRADDLE_MAX_LEFT_M &&
        Math.abs(l1) < STRADDLE_MAX_LEFT_M &&
        segmentHitsBox(a0, l0, a1, l1, { along0: -1e9, along1: ex.trackEndAlong, left0: ex.trackMinLeft, left1: ex.trackMaxLeft })
      ) {
        return true
      }
    }
    for (const b of ex.boxes) {
      if (segmentHitsBox(a0, l0, a1, l1, b)) return true
    }
  }
  if (contiguous && ex.boxes.length > 0) {
    for (const b of ex.boxes) {
      if (ringContains(ring, (b.along0 + b.along1) * 0.5, (b.left0 + b.left1) * 0.5)) return true
    }
  }
  return false
}

const tooSteep = (placer: KitPlacer, g: { base: number; top: number }, radius: number, limit = Infinity) => g.top - g.base - 1.2 > (placer.maxSlope ?? limit) * radius

/** The boxes of ring C stand at made-up places in their tile, so even true ground does not prove a house on a cliff. */
const TILE_BOX_MAX_SLOPE = 0.36

/** Window sills stand this far over the floor: ground may rise so much along a wall before it covers glass. */
const SILL_M = 0.7

/** Floor of the ground storey per wall: on a slope each side of a house has its windows over its own ground. */
const wallFoot = (placer: KitPlacer, xs: number[], zs: number[], top: number) => placer.committed ? top : (i: number, j: number) =>
  Math.max(top - FOOT_DROP_M, Math.min(top + FOOT_RISE_M, Math.max(placer.ground(xs[i], zs[i]).high, placer.ground(xs[j], zs[j]).high) - SILL_M))
const FOOT_DROP_M = 6
const FOOT_RISE_M = 3

function groundSpan(placer: KitPlacer, xs: number[], zs: number[], cx: number, cz: number, corners: boolean): { base: number; top: number } {
  const g = placer.ground(cx, cz)
  let low = g.low
  if (corners) {
    const step = xs.length <= 16 ? 1 : Math.max(1, Math.floor(xs.length / 16))
    for (let i = 0; i < xs.length; i += step) {
      low = Math.min(low, placer.ground(xs[i], zs[i]).low)
      const j = (i + step) % xs.length
      if (Math.hypot(xs[j] - xs[i], zs[j] - zs[i]) > 14) {
        low = Math.min(low, placer.ground((xs[i] + xs[j]) * 0.5, (zs[i] + zs[j]) * 0.5).low)
      }
    }
  }
  return { base: low - 1.2, top: g.mid }
}

export interface FootprintBox {
  along0: number
  along1: number
  left0: number
  left1: number
}

/** A mapped house beside the line: its outline, and the box around it that it fills to `fill`. */
export interface KitHome {
  seed: number
  xs: number[]
  zs: number[]
  cx: number
  cz: number
  ux: number
  uz: number
  hu: number
  hv: number
  fill: number
  heightM: number
  base: number
  top: number
}

/** Takes a house that a model replaces: the plain house then goes into the returned `Acc`. */
export type KitHomes = (house: KitHome) => Acc | null

export interface RingAOptions {
  /** Offered the ordinary buildings first. */
  homes?: KitHomes

  /** Draw the OSM station building (false when a sculpted hero GLB draws the station instead). */
  stationBuilding: boolean
  /** Skip OSM canopies and station-hall footprints overlapping these track-local box(es) (used when a hero GLB owns the footprint). */
  skipCanopiesInBox?: FootprintBox | FootprintBox[]
  /** Suppress Ring A buildings (including over-line spans) whose centroid falls inside dedicated landmark exclusion sockets. */
  skipLandmarksInBox?: FootprintBox | FootprintBox[]
  /** Whether the line lies in a tunnel or under a roof at this distance from the stop. */
  covered?: (alongM: number) => boolean
  /** Station country (e.g. 'USA', 'Canada'), used for regional roof palette and pitch rules. */
  country?: string
  /** Optional collector for pure-instanced 3D rooftop mechanical props on flat roofs. */
  rooftops?: RooftopProps
}

const OVER_LINE_MIN_M2 = 3_000
/** Under side of a building over the line: free of the box around the tracks. */
const OVER_LINE_SOFFIT_M = 8.4
/** Estimated height of such a building where the map has none. */
const OVER_LINE_HEIGHT_M = 20
const OVER_LINE_CLEAR_M = 11
const OVER_LINE_PANEL_M = 6

/** A large building over the covered line. It stands on the ground at its sides, and the tracks and a river pass below it. Beside the open line it steps back. */
function buildOverLine(acc: Acc, placer: KitPlacer, covered: (alongM: number) => boolean, local: [number, number][], h: number, water: ReturnType<typeof kitWater>, wall: [number, number, number], surf: number, roof: [number, number, number]): number {
  const fine: [number, number][] = local.flatMap(([a, l], i) => {
    const [b, m] = local[(i + 1) % local.length], n = Math.max(1, Math.ceil(Math.hypot(b - a, m - l) / OVER_LINE_PANEL_M))
    return Array.from({ length: n }, (_, k): [number, number] => [a + ((b - a) * k) / n, l + ((m - l) * k) / n])
  })
  const p = placeOutline(fine, placer), beside = Math.sign(placer.track(p.cx, p.cz)[1]) || 1
  fine.forEach(([a, l], i) => {
    const [at, left] = placer.track(p.xs[i], p.zs[i]), back = beside * OVER_LINE_CLEAR_M - left
    if (covered(at) || back * beside <= 0 || Math.abs(left) > 3 * OVER_LINE_CLEAR_M) return
    fine[i] = [a, l + back]
    p.xs[i] += placer.lx * back
    p.zs[i] += placer.lz * back
  })
  const g = groundSpan(placer, p.xs, p.zs, p.cx, p.cz, true)
  const soffit = g.top + OVER_LINE_SOFFIT_M, top = g.top + Math.max(h, OVER_LINE_HEIGHT_M), side = signedArea(p.xs, p.zs) > 0 ? 1 : -1
  fine.forEach(([a, l], i) => {
    const j = (i + 1) % fine.length, ex = p.xs[j] - p.xs[i], ez = p.zs[j] - p.zs[i], len = Math.hypot(ex, ez)
    if (len < 0.05) return
    const open = Math.abs(placer.track(p.xs[i] + ex / 2, p.zs[i] + ez / 2)[1]) < OVER_LINE_CLEAR_M || water.contains((a + fine[j][0]) / 2, (l + fine[j][1]) / 2)
    const foot = open ? soffit : g.base, nx = (side * ez) / len, nz = (-side * ex) / len
    const [q0, q1, q2, q3] = [[i, foot], [j, foot], [j, top], [i, top]].map(([k, y]) => pushVert(acc, p.xs[k], y, p.zs[k], nx, 0, nz, wall, surf, open ? soffit : g.top, top))
    if (side > 0) acc.idx.push(q0, q2, q1, q0, q3, q2)
    else acc.idx.push(q0, q1, q2, q0, q2, q3)
  })
  capDown(acc, p.xs, p.zs, soffit, wall, SURF_PLAIN)
  cap(acc, p.xs, p.zs, top, roof, SURF_ROOF)
  return top - g.top
}

/** Whether a footprint is large and lies over a covered part of the line. */
function spansCoveredLine(placer: KitPlacer, p: { xs: number[]; zs: number[]; cx: number; cz: number }, covered?: (alongM: number) => boolean): boolean {
  if (!covered || Math.abs(signedArea(p.xs, p.zs)) < OVER_LINE_MIN_M2) return false
  return trackOutline(placer, p.xs, p.zs, p.cx, p.cz).slice(1).some(([a, l]) => Math.abs(l) < OVER_LINE_CLEAR_M && covered(a))
}

function outlineBox(local: [number, number][]): FootprintBox {
  let along0 = Infinity, along1 = -Infinity, left0 = Infinity, left1 = -Infinity
  for (const [a, l] of local) {
    if (a < along0) along0 = a
    if (a > along1) along1 = a
    if (l < left0) left0 = l
    if (l > left1) left1 = l
  }
  return { along0, along1, left0, left1 }
}

function outlineOverlapsBox(local: [number, number][], box: FootprintBox): boolean {
  const b = outlineBox(local)
  return b.along1 >= box.along0 && b.along0 <= box.along1 && b.left1 >= box.left0 && b.left0 <= box.left1
}

function outlineOverlapsBoxes(local: [number, number][], boxOrBoxes: FootprintBox | FootprintBox[]): boolean {
  return Array.isArray(boxOrBoxes)
    ? boxOrBoxes.some((box) => outlineOverlapsBox(local, box))
    : outlineOverlapsBox(local, boxOrBoxes)
}

function centroidInBox(local: [number, number][], box: FootprintBox): boolean {
  if (!local.length) return false
  let a = 0, l = 0
  for (const [pa, pl] of local) { a += pa; l += pl }
  a /= local.length
  l /= local.length
  return a >= box.along0 && a <= box.along1 && l >= box.left0 && l <= box.left1
}

function centroidInBoxes(local: [number, number][], boxOrBoxes: FootprintBox | FootprintBox[]): boolean {
  return Array.isArray(boxOrBoxes)
    ? boxOrBoxes.some((box) => centroidInBox(local, box))
    : centroidInBox(local, boxOrBoxes)
}

function boxesNearlyEqual(a: FootprintBox, b: FootprintBox, tol = 2.0): boolean {
  return (
    Math.abs(a.along0 - b.along0) <= tol &&
    Math.abs(a.along1 - b.along1) <= tol &&
    Math.abs(a.left0 - b.left0) <= tol &&
    Math.abs(a.left1 - b.left1) <= tol
  )
}

/** A kiosk, a shaft or a vent. With storeys and a shop window drawn on it, it reads as a toy house. */
const HOUSE_MIN_M2 = 10

const EMERIL_LANE_LEFT_M = -19

/** Estimated equipment huts, set back from the island and the diverging ore line. */
function relaySheds(placer: KitPlacer, acc: Acc, sites: [number, number, number][]) {
  for (const [a, l, side] of sites) {
    const cx = placer.fx * a + placer.lx * l, cz = placer.fz * a + placer.lz * l
    const { low, high } = placer.ground(cx, cz)
    const part = (along: number, left: number, length: number, width: number, bottom: number, top: number, colour: number) =>
      box(acc, cx + placer.fx * along + placer.lx * left * side, cz + placer.fz * along + placer.lz * left * side,
        placer.fx, placer.fz, length / 2, width / 2, high + bottom, high + top, rgb(colour), SURF_PLAIN)
    part(0, 0, 7.2, 4.2, low - high - 1.5, .25, 0x655f57)
    part(0, 0, 7, 4, .25, 3.15, 0x9eaaa9)
    part(0, 0, 7.5, 4.5, 3.15, 3.39, 0x384453)
    part(0, 0, 7.04, 4.04, 2.78, 3.1, 0x923c28)
    part(-1.9, 2.04, 1.25, .12, .24, 2.5, 0x87382b)
    part(-1.9, 2.29, 1.65, .55, -.8, .22, 0x797468)
    for (const z of [.3, 1.65]) {
      part(z, 2.03, 1.3, .12, 1.18, 2.47, 0xd5d1bd)
      part(z, 2.1, 1.1, .05, 1.28, 2.37, 0x364756)
    }
    part(1.9, -.65, .36, .36, 3.38, 4.32, 0x48525b)
    part(1.9, -.65, .53, .53, 4.32, 4.43, 0x29333a)
  }
}

/** Illustrative service yard and mapped dam crest. All heights relative to the halt. */
function menihekWorks(placer: KitPlacer, acc: Acc) {
  relaySheds(placer, acc, [[-68, -37, 1], [58, -31, 1]])
  const { fx, fz, lx, lz } = placer
  const part = (a: number, l: number, length: number, width: number, base: number, top: number, colour: number) =>
    box(acc, fx * a + lx * l, fz * a + lz * l, fx, fz, length / 2, width / 2, base, top, rgb(colour), SURF_PLAIN)
  const a = -78, l = -37, x = fx * a + lx * l, z = fz * a + lz * l
  const { low, high } = placer.ground(x, z)
  part(a, l, 4, 4, low - 1, high + .25, 0x70685c)
  // Eight-sided painted fuel tank with a red safety stripe and filler cap.
  for (const angle of [0, Math.PI / 4]) {
    const u = Math.cos(angle), v = Math.sin(angle)
    for (const [base, top, r, colour] of [[.25, 3, 1.55, 0xcec8b5], [2.25, 2.52, 1.57, 0xa53d22], [3, 3.12, 1.59, 0x4a504d]]) {
      box(acc, x, z, u, v, r * .414, r, high + base, high + top, rgb(colour), SURF_PLAIN)
      box(acc, x, z, u, v, r, r * .414, high + base, high + top, rgb(colour), SURF_PLAIN)
    }
  }
  part(a, l, .45, .45, high + 3.12, high + 3.55, 0x545557)
  // The mapped dyke runs up the west side of the powerhouse. Keep the
  // crest clear for the northbound track built by the next leg.
  for (let i = 0; i < 12; i++) {
    const at = 1595 + 15 * i, left = 111.5 + .095 * i
    part(at, left, 15.1, 12, -3.4, -1.2, 0x857f76)
    part(at, left, 2.8, 24, -30, -3.4, 0x9d9789)
    part(at + 7.5, left, 12.2, 1, -26, -3.4, 0x534f48)
    part(at, left - 10, 2.8, 3.6, -3.4, 1.2, 0xb5ad99)
    part(at, left - 10, 3.2, 4, 1.2, 1.65, 0x55524a)
  }
  part(1801, 91, 68, 28, -29, -1.4, 0x817f78)
  part(1801, 91, 65, 26, -1.4, 11, 0xc2bbaa)
  part(1801, 91, 66, 27, 11, 12, 0x8f4931)
  for (let i = -28; i <= 28; i += 4) part(1801 + i, 78, 3, .3, 1, 9, 0x36444d)
}

/** Ring A: per-building footprint, height, roof shape and colour; the station building; platform canopies. */
export function* buildRingA(kit: StationKitData, placer: KitPlacer, ex: KitExclusion, ringAcc: Acc, out: KitPlacement[], opts: RingAOptions): Generator<void, void, void> {
  if (kit.id === 'emeril-junction') relaySheds(placer, ringAcc, [[8, -25, 1], [-73, 19, -1]])
  if (kit.id === 'menihek') menihekWorks(placer, ringAcc)
  const polarNunavik = POLAR_NUNAVIK_STATIONS.has(kit.id)
  if (polarNunavik) arcticForecourtHuts(kit.id, placer, ringAcc)
  const stationBox = kit.station?.pts?.length ? outlineBox(outlineFromFlat(kit.station.pts, 0, 0.1)) : null
  const water = kitWater(kit)
  for (let i = 0; i < kit.a.length; i++) {
    const row = kit.a[i]
    const [hDm, roof, colour, material, kind] = row
    if (kind === KIND_ROOF) continue
    const local = outlineFromFlat(row, 5, 0.1)
    // The former Burlington station's projecting bay (OSM 1084268195)
    // would clip the outer siding. Set back just its two front corners.
    if (kit.id === 'omaha' && row[5] === -266 && row[6] === -423) {
      for (const point of local) point[1] = Math.min(point[1], -20.2)
    }
    if (isSliver(local) || outlineArea(local) < HOUSE_MIN_M2) continue
    if (opts.skipLandmarksInBox && centroidInBoxes(local, opts.skipLandmarksInBox)) continue
    if (!opts.stationBuilding && kind === KIND_TRAIN_STATION) continue
    // Prevent duplicate `kind=10` (building=train_station) polygons in `kit.a` (e.g. linz-hbf `a[10]`) from double-rendering over `kit.station.pts`
    if (opts.stationBuilding && kind === KIND_TRAIN_STATION && stationBox && boxesNearlyEqual(outlineBox(local), stationBox)) continue
    let acc = ringAcc
    const h = Math.max(2.5, hDm / 10)
    const p = placeOutline(local, placer), over = spansCoveredLine(placer, p, opts.covered)
    if (!over && !opts.stationBuilding && opts.skipCanopiesInBox && outlineOverlapsBoxes(local, opts.skipCanopiesInBox)) continue
    if (placedBlocked(placer, p.xs, p.zs, p.cx, p.cz, ex)) {
      if (!over) continue
      const heightM = buildOverLine(acc, placer, opts.covered!, local, h, water, rgb(colour >= 0 ? colour : pick(plasterOf(kit), i * 7 + 3)), wallSurf(i), rgb(pick(ROOF_FLAT_GREY, i)))
      out.push({ ring: 'A', index: i, local, heightM, clearM: OVER_LINE_SOFFIT_M, xz: flatXZ(p.xs, p.zs) })
      continue
    }
    const g = groundSpan(placer, p.xs, p.zs, p.cx, p.cz, true)
    const glass = MATERIAL_GLASS.has(material)
    const na = isNorthAmerica(opts.country)
    const nunavut = NUNAVUT_STATIONS.has(kit.id)
    const wallHex = kind === KIND_MUSEUM && colour < 0 ? STATION_STONE : colour >= 0 ? colour : glass ? GLASS : !nunavut && (kind === 1 || kind === 2) ? pick(SWISS_OFFICE, i) : placer.committed || nunavut ? pick(plasterOf(kit), i * 7 + 3) : untaggedWallHex(kit, i, na, h, kind)
    const wallC = rgb(wallHex)
    const ob = orientedBox(p.xs, p.zs)
    if (opts.homes && !glass && kind !== KIND_CHURCH && kind !== KIND_MUSEUM && kind !== KIND_TRAIN_STATION && !kit.apartmentFronts?.[i]) {
      acc = opts.homes({ ...ob, xs: p.xs, zs: p.zs, seed: i, heightM: h, base: g.base, top: g.top }) ?? ringAcc
    }
    // The bridge enters the 8 m Burlington annex at +5.3 m. A procedural
    // residential gable would put the doorway above the eaves.
    const burlingtonAnnex = kit.id === 'omaha' && row[5] === 26 && row[6] === -521
    const untaggedPitch = !burlingtonAnnex && roof === 0 && (polarNunavik
      ? h <= 12.5 && outlineArea(local) < 420 && ob.hv < 13 && !FLAT_ROOF_KINDS.has(kind) && hash(i * 1.31 + 5) < 0.9
      : nunavut
        ? h <= 12.0 && outlineArea(local) < 420 && ob.hv < 11.5 && !FLAT_ROOF_KINDS.has(kind) && hash(i * 1.31 + 5) < 0.82
        : na
          ? h <= 11.5 && outlineArea(local) < 260 && ob.hv < 9.5 && !FLAT_ROOF_KINDS.has(kind) && hash(i * 1.31 + 5) < 0.72
          : h <= RING_B_PITCH_MAX_H && hash(i * 1.31 + 5) < RING_B_PITCHED_SHARE)
    const pitched = (ROOF_PITCHED.has(roof) || untaggedPitch) && ob.fill > (polarNunavik ? 0.65 : 0.72) && ob.hv > 2 && ob.hv < 18 && kind !== KIND_CHURCH
    const roofH = pitched
      ? placer.committed
        ? Math.min(ob.hv * 0.7, Math.max(2.2, h * 0.28))
        : Math.min(ob.hv * (polarNunavik ? 0.55 : 0.7), h < 4.8 ? Math.min(Math.max(0.8, h * 0.28), Math.max(0.4, h - 2.2)) : Math.max(2.2, h * (polarNunavik ? 0.34 : 0.28)))
      : 0
    const stiltM = nunavut && !glass && h >= 3.2 ? PERMAFROST_STILT_M : 0
    const stilts = polarNunavik && outlineArea(local) < 500 && h <= 12.5 && kind !== KIND_CHURCH && kind !== KIND_MUSEUM
    const floorY = stilts ? g.top + NUNAVIK_STILT_LIFT_M : g.top + stiltM
    const eave = floorY + h - roofH
    const apartment = kind === 4 ? apartmentStyle(kit.apartmentFronts?.[i]) : null
    const wallMinH = placer.committed ? 4.5 : FACADE_WALL_MIN_H_M
    const surf = glass ? SURF_GLASS : h < wallMinH ? SURF_PLAIN : kind === KIND_MUSEUM ? SURF_ARCH_WALL
      : apartment === null ? wallSurf(i) : SURF_WALL + 4 * apartment
    if (stilts) {
      emitPermafrostStilts(acc, p.xs, p.zs, g.base, floorY)
      walls(acc, p.xs, p.zs, floorY, () => eave, wallC, surf, floorY)
    } else if (stiltM > 0) {
      walls(acc, p.xs, p.zs, g.base, () => floorY, rgb(PERMAFROST_PLINTH_HEX), SURF_PLAIN, g.base)
      walls(acc, p.xs, p.zs, floorY, () => eave, wallC, surf, floorY)
    } else if (isGreenland(opts.country)) {
      const glBase = g.base - Math.max(4.5, Math.max(0, g.top - g.base) * 1.1 + 3.0)
      walls(acc, p.xs, p.zs, glBase, () => g.top, rgb(0x3a3f46), SURF_PLAIN, glBase)
      walls(acc, p.xs, p.zs, g.top, () => eave, wallC, surf, g.top)
    } else {
      walls(acc, p.xs, p.zs, g.base, () => eave, wallC, surf, wallFoot(placer, p.xs, p.zs, g.top))
    }
    if (pitched) {
      const glOnly = isGreenland(opts.country)
      const gl = glOnly || isIceland(opts.country)
      const fo = isFaroe(opts.country)
      const sc = isScotlandUk(opts.country)
      const roofHex = fo ? pick(ROOF_FAROE_TURF_SLATE, i * 3 + 1) : gl ? pick(ROOF_GREENLAND_METAL, i * 3 + 1) : sc ? pick(ROOF_SLATE, i * 3 + 1) : polarNunavik ? pick(NUNAVIK_ROOFS, i * 3 + 1) : nunavut ? pick(ROOF_ARCTIC_METAL, i * 3 + 1) : na ? pick(ROOF_SHINGLE_NA, i * 3 + 1) : roof === 4 || (untaggedPitch && hash(i * 4.1 + 2) < SLATE_SHARE) ? pick(ROOF_SLATE, i) : pick(ROOF_TILE, i * 3 + 1)
      pitchedRoof(acc, ob, eave, eave + roofH, gl || fo || sc || polarNunavik ? false : ROOF_HIPPED.has(roof), rgb(roofHex), wallC, p.xs, p.zs, glOnly ? 0.42 : 0, glOnly ? i : -1)
    } else {
      cap(acc, p.xs, p.zs, eave, rgb(pick(polarNunavik ? NUNAVIK_ROOFS : nunavut ? ROOF_ARCTIC_METAL : ROOF_FLAT_GREY, i)), SURF_ROOF)
      if (opts.rooftops && kind !== KIND_CHURCH && kind !== KIND_MUSEUM) {
        emitFlatRoofProps(p.xs, p.zs, ob, eave, h, opts.country, i * 17 + 3, opts.rooftops)
      }
    }
    if (kind === KIND_MUSEUM && ob.hu > 25) castleTowers(acc, p.xs, p.zs, g.top, eave, wallC)
    out.push({ ring: 'A', index: i, local, heightM: h, xz: flatXZ(p.xs, p.zs) })
    if ((i & 7) === 7) yield
  }
  const acc = ringAcc
  if (opts.stationBuilding && kit.station) {
    const local = outlineFromFlat(kit.station.pts, 0, 0.1)
    // The game line and its station yard run through the real station: keep the wings outside the yard (the stop frame is straight there).
    const yard = ex.boxes[0]
    const cut0 = Math.min(ex.trackMinLeft, yard?.left0 ?? 0)
    const cut1 = Math.max(ex.trackMaxLeft, yard?.left1 ?? 0)
    const endAlong = Number.isFinite(ex.trackEndAlong) ? Math.max(ex.trackEndAlong, yard?.along1 ?? -Infinity) : Infinity
    const stone = rgb(STATION_STONE)
    const slate = rgb(ROOF_SLATE[0])
    const terminus = Number.isFinite(ex.trackEndAlong)
    const lefts = local.map((q) => q[1])
    const shed = !terminus && Math.min(...lefts) < ex.trackMinLeft && Math.max(...lefts) > ex.trackMaxLeft && kit.station.h - HALL_SPAN_DEPTH_M >= SHED_MIN_CLEAR_M
    for (const sp of stationParts(kit.station, local)) {
      for (const part of splitByCorridor(sp.local, cut0, cut1, endAlong)) {
        if (part.length < 3) continue
        const p = placeOutline(part, placer)
        if (placedBlocked(placer, p.xs, p.zs, p.cx, p.cz, ex)) continue
        const g = groundSpan(placer, p.xs, p.zs, p.cx, p.cz, true)
        const hall = orientedBox(p.xs, p.zs)
        const tagged = sp.roof > 0 && ROOF_PITCHED.has(sp.roof)
        const pitched = sp.roof < 0 ? hall.fill > 0.75 && hall.hv > 8 : tagged && hall.fill > 0.6 && hall.hv > 2
        const roofH = pitched ? Math.min(sp.h - sp.minH, sp.roof < 0 ? Math.min(hall.hv * 0.45, 10) : Math.min(hall.hv * 0.6, Math.max(2.5, sp.h * 0.3))) : 0
        const vaulted = shed && !pitched && sp.minH <= 0
        const eave = g.top + (sp.roof < 0 ? sp.h : sp.h - roofH) - (vaulted ? shedWingRise(sp.h) : 0)
        walls(acc, p.xs, p.zs, sp.minH > 0 ? g.top + sp.minH : g.base, () => eave, stone, SURF_ARCH_WALL, g.top)
        if (sp.minH > 0) capDown(acc, p.xs, p.zs, g.top + sp.minH, stone, SURF_PLAIN)
        cap(acc, p.xs, p.zs, eave, slate, SURF_ROOF)
        if (pitched) pitchedRoof(acc, hall, eave, eave + roofH, ROOF_HIPPED.has(sp.roof), slate, stone, p.xs, p.zs)
        else if (vaulted) shedSpans(acc, placer, part, eave + shedWingRise(sp.h), shedWingRise(sp.h), kit.station.roof ?? -1)
        out.push({ ring: 'A', index: -1, local: part, heightM: sp.h, xz: flatXZ(p.xs, p.zs) })
      }
    }
    const stationH = kit.station.h
    const stationRoof = kit.station.roof ?? -1
    if (terminus || shed) {
      const span = corridorSpan(local, cut0, cut1, terminus ? Math.max(ex.trackEndAlong, yard?.along1 ?? -Infinity) : Infinity)
      if (span.length >= 3) {
        const p = placeOutline(span, placer)
        const g = groundSpan(placer, p.xs, p.zs, p.cx, p.cz, true)
        const top = g.top + kit.station.h
        const soffit = top - HALL_SPAN_DEPTH_M
        if (terminus) {
          walls(acc, p.xs, p.zs, soffit, () => top, rgb(STATION_STONE), SURF_PLAIN, soffit)
          cap(acc, p.xs, p.zs, top, rgb(ROOF_SLATE[0]), SURF_ROOF)
          capDown(acc, p.xs, p.zs, soffit, rgb(HALL_SOFFIT), SURF_PLAIN)
        }
        const spring = terminus ? soffit : shedRoof(acc, placer, span, top, (w) => Math.min(SHED_MAX_RISE_M, w * SHED_RISE_PER_SPAN, stationH - SHED_MIN_CLEAR_M), stationRoof)
        out.push({ ring: 'A', index: -1, local: span, heightM: kit.station.h, clearM: spring - g.top, xz: flatXZ(p.xs, p.zs) })
      }
      if (terminus) triumphalArch(acc, placer, local)
    }
  }
  for (let i = 0; i < kit.canopies.length; i++) {
    const row = kit.canopies[i]
    const local = outlineFromFlat(row, 1, 0.1)
    if (local.length < 3) continue
    if (opts.skipCanopiesInBox && outlineOverlapsBoxes(local, opts.skipCanopiesInBox)) continue
    const p = placeOutline(local, placer)
    if (placedBlocked(placer, p.xs, p.zs, p.cx, p.cz, ex)) continue
    const g = placer.ground(p.cx, p.cz)
    const ob = orientedBox(p.xs, p.zs)
    const minDim = Math.min(ob.hu, ob.hv) * 2
    let canopyH = Math.max(4, row[0] / 10)
    if (ALPINE_OPEN_STATIONS.has(kit.id)) {
      // Narrow untagged OSM building=roof strips (e.g. 0.7-1.9 m bus/stair edges defaulted to 7 m)
      // extrude into floating concrete U-bracket tables over roads and tracks.
      if (minDim < 2.0) continue
      if (minDim < 2.8 && row[0] >= 65) canopyH = 3.2
    }
    const y1 = g.mid + canopyH
    walls(acc, p.xs, p.zs, y1 - 0.6, () => y1, rgb(CANOPY), SURF_PLAIN)
    cap(acc, p.xs, p.zs, y1, rgb(CANOPY), SURF_PLAIN)
    canopyPosts(acc, placer, ob, y1 - 0.6)
  }
}

/** Train-shed vault: rise per metre of span, and its cap. */
const SHED_RISE_PER_SPAN = 0.28
const SHED_MAX_RISE_M = 12
const SHED_SLICES = 12
const SHED_SHELL_M = 0.5
const SHED_RIB_SPACING_M = 9
const SHED_IRON = 0x4a4f52
/** Share of the span, centred on the crown, glazed (the smoke-vent and skylight band of iron-and-glass sheds). */
const SHED_GLAZED_SHARE = 0.5
const ROOF_RIDGED = new Set([1, 2, 3, 5, 11])

const SHED_SPAN_M = 25

/** The station wings of a through train shed: parallel vaults across the tracks, one per span of about SHED_SPAN_M. */
function shedWingRise(h: number): number {
  return Math.min(SHED_SPAN_M * SHED_RISE_PER_SPAN, h * 0.4)
}

function shedSpans(acc: Acc, placer: KitPlacer, part: [number, number][], crown: number, rise: number, roof: number): void {
  let l0 = Infinity, l1 = -Infinity
  for (const q of part) {
    l0 = Math.min(l0, q[1]); l1 = Math.max(l1, q[1])
  }
  const n = Math.max(1, Math.round((l1 - l0) / SHED_SPAN_M))
  for (let k = 0; k < n; k++) {
    const b0 = l0 + ((l1 - l0) * k) / n
    const b1 = l0 + ((l1 - l0) * (k + 1)) / n
    const band = clipHalf(clipHalf(part, 1, (l) => l >= b0, b0), 1, (l) => l <= b1, b1)
    if (band.length >= 3) shedRoof(acc, placer, band, crown, () => rise, roof)
  }
}

/**
 * Roof over the corridor of a through train shed: a vault across the tracks (ridged when OSM tags a gabled or hipped
 * roof, round otherwise), a glazed band along the crown, iron ribs, and glazed end screens above the springing line.
 */
function shedRoof(acc: Acc, placer: KitPlacer, span: [number, number][], crown: number, riseFor: (spanM: number) => number, roof: number): number {
  let a0 = Infinity, a1 = -Infinity, l0 = Infinity, l1 = -Infinity
  for (const [a, l] of span) {
    a0 = Math.min(a0, a); a1 = Math.max(a1, a); l0 = Math.min(l0, l); l1 = Math.max(l1, l)
  }
  const w = l1 - l0
  const rise = Math.max(0, riseFor(w))
  const spring = crown - rise
  if (!(w > 2 && a1 - a0 > 2)) return spring
  const ridged = ROOF_RIDGED.has(roof)
  const prof = (t: number) => (ridged ? 1 - Math.abs(2 * t - 1) : Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)))
  const P = (a: number, l: number, y: number) => [placer.fx * a + placer.lx * l, y, placer.fz * a + placer.lz * l]
  const n = ridged ? 2 : SHED_SLICES
  const ls: number[] = []
  const ys: number[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    ls.push(l0 + w * t)
    ys.push(spring + rise * prof(t))
  }
  const mid = (a0 + a1) / 2
  const below = P(mid, (l0 + l1) / 2, spring - 50)
  const above = P(mid, (l0 + l1) / 2, spring + rise + 50)
  const slate = rgb(ROOF_SLATE[0])
  const glass = rgb(GLASS)
  const iron = rgb(SHED_IRON)
  const soffit = rgb(HALL_SOFFIT)
  const glazed0 = 0.5 - SHED_GLAZED_SHARE / 2
  const glazed1 = 0.5 + SHED_GLAZED_SHARE / 2
  const bands = ridged ? [0, glazed0, glazed1, 1] : null
  const strips: [number, number, boolean][] = []
  if (bands) {
    for (let k = 0; k < 3; k++) strips.push([bands[k], bands[k + 1], k === 1])
  } else for (let i = 0; i < n; i++) strips.push([i / n, (i + 1) / n, (i + 0.5) / n > glazed0 && (i + 0.5) / n < glazed1])
  const at = (t: number) => {
    const l = l0 + w * t
    return [l, spring + rise * prof(t)] as const
  }
  for (const [t0, t1, isGlass] of strips) {
    const [la, ya] = at(t0)
    const [lb, yb] = at(t1)
    const q = [P(a0, la, ya), P(a1, la, ya), P(a1, lb, yb), P(a0, lb, yb)]
    const c = isGlass ? glass : slate
    const s = isGlass ? SURF_GLASS : SURF_ROOF
    tri(acc, [q[0], q[1], q[2]], c, s, below)
    tri(acc, [q[0], q[2], q[3]], c, s, below)
    const d = q.map((v) => [v[0], v[1] - SHED_SHELL_M, v[2]])
    tri(acc, [d[0], d[1], d[2]], isGlass ? glass : soffit, isGlass ? SURF_GLASS : SURF_PLAIN, above)
    tri(acc, [d[0], d[2], d[3]], isGlass ? glass : soffit, isGlass ? SURF_GLASS : SURF_PLAIN, above)
  }
  const ribs = Math.max(2, Math.round((a1 - a0) / SHED_RIB_SPACING_M) + 1)
  for (let r = 0; r < ribs; r++) {
    const a = a0 + ((a1 - a0) * r) / (ribs - 1)
    for (let i = 0; i < ls.length - 1; i++) {
      const o = [P(a - 0.2, ls[i], ys[i] - SHED_SHELL_M), P(a + 0.2, ls[i], ys[i] - SHED_SHELL_M), P(a + 0.2, ls[i + 1], ys[i + 1] - SHED_SHELL_M), P(a - 0.2, ls[i + 1], ys[i + 1] - SHED_SHELL_M)]
      const d = o.map((v) => [v[0], v[1] - 0.6, v[2]])
      tri(acc, [d[0], d[1], d[2]], iron, SURF_PLAIN, above)
      tri(acc, [d[0], d[2], d[3]], iron, SURF_PLAIN, above)
      tri(acc, [o[3], o[0], d[0]], iron, SURF_PLAIN, P(a + 5, ls[i], ys[i]))
      tri(acc, [o[3], d[0], d[3]], iron, SURF_PLAIN, P(a + 5, ls[i], ys[i]))
      tri(acc, [o[1], o[2], d[2]], iron, SURF_PLAIN, P(a - 5, ls[i], ys[i]))
      tri(acc, [o[1], d[2], d[1]], iron, SURF_PLAIN, P(a - 5, ls[i], ys[i]))
    }
  }
  for (const [a, out] of [[a0, -1], [a1, 1]] as const) {
    const base = P(a, (l0 + l1) / 2, spring)
    const inside = P(a - out * 5, (l0 + l1) / 2, spring + rise / 2)
    for (let i = 0; i < ls.length - 1; i++) tri(acc, [base, P(a, ls[i], ys[i]), P(a, ls[i + 1], ys[i + 1])], glass, SURF_GLASS, inside)
    const e = [P(a, l0, spring - 0.8), P(a, l1, spring - 0.8), P(a, l1, spring), P(a, l0, spring)]
    tri(acc, [e[0], e[1], e[2]], iron, SURF_PLAIN, inside)
    tri(acc, [e[0], e[2], e[3]], iron, SURF_PLAIN, inside)
  }
  return spring
}

const CANOPY_POST_SPACING_M = 12
const CANOPY_POST_HALF_M = 0.2

/** Posts along the long axis of a canopy, so the roof stands on the ground instead of floating. */
function canopyPosts(acc: Acc, placer: KitPlacer, ob: ReturnType<typeof orientedBox>, top: number): void {
  const n = Math.max(2, Math.round((ob.hu * 2) / CANOPY_POST_SPACING_M) + 1)
  const rows = ob.hv > 4 ? [-ob.hv * 0.6, ob.hv * 0.6] : [0]
  const post = rgb(CANOPY_POST)
  for (const v of rows) {
    for (let i = 0; i < n; i++) {
      const u = -ob.hu * 0.9 + (ob.hu * 1.8 * i) / (n - 1)
      const cx = ob.cx + ob.ux * u - ob.uz * v
      const cz = ob.cz + ob.uz * u + ob.ux * v
      const h = CANOPY_POST_HALF_M
      const xs = [cx - h, cx + h, cx + h, cx - h]
      const zs = [cz - h, cz - h, cz + h, cz + h]
      walls(acc, xs, zs, placer.ground(cx, cz).low - 0.3, () => top, post, SURF_PLAIN)
    }
  }
}

/** Splits an outline into the parts left and right of the band minLeft < left < maxLeft (Sutherland–Hodgman per side). */
function clipHalf(pts: [number, number][], axis: 0 | 1, keep: (v: number) => boolean, edge: number): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]
    const q = pts[(i + 1) % pts.length]
    const pin = keep(p[axis])
    const qin = keep(q[axis])
    if (pin) out.push(p)
    if (pin !== qin) {
      const t = (edge - p[axis]) / (q[axis] - p[axis])
      out.push(axis === 1 ? [p[0] + (q[0] - p[0]) * t, edge] : [edge, p[1] + (q[1] - p[1]) * t])
    }
  }
  return out
}

/**
 * The station building as drawn: the whole outline at the building height (roof -1: shape from the outline), plus the
 * OSM building:part rows that rise above it, from the outline top up. OSM parts often cover only some of the outline.
 */
export function stationParts(station: NonNullable<StationKitData['station']>, outline: [number, number][]): { local: [number, number][]; h: number; minH: number; roof: number }[] {
  const out = [{ local: outline, h: station.h, minH: 0, roof: -1 }]
  for (const row of station.parts ?? []) {
    const h = row[0] / 10
    const local = outlineFromFlat(row, 3, 0.1)
    if (local.length >= 3 && h > station.h + 0.5) out.push({ local, h, minH: Math.max(row[1] / 10, station.h), roof: row[2] })
  }
  return out
}

export function splitByCorridor(local: [number, number][], minLeft: number, maxLeft: number, endAlong = Infinity): [number, number][][] {
  const beyond = Number.isFinite(endAlong) ? clipHalf(local, 0, (a) => a >= endAlong, endAlong) : []
  const before = Number.isFinite(endAlong) ? clipHalf(local, 0, (a) => a <= endAlong, endAlong) : local
  return [beyond, clipHalf(before, 1, (l) => l >= maxLeft, maxLeft), clipHalf(before, 1, (l) => l <= minLeft, minLeft)].filter((p) => p.length >= 3)
}

/** The part of a footprint over the corridor before `endAlong`: a terminus hall spans the track ends there. */
export function corridorSpan(local: [number, number][], minLeft: number, maxLeft: number, endAlong: number): [number, number][] {
  const before = clipHalf(local, 0, (a) => a <= endAlong, endAlong)
  return clipHalf(clipHalf(before, 1, (l) => l >= minLeft, minLeft), 1, (l) => l <= maxLeft, maxLeft)
}

const RING_B_PITCH_MAX_H = 22
/** Share of pitched roofs in grey slate rather than red tile (central Zurich mixes both about evenly). */
const SLATE_SHARE = 0.45
/** Share of low, boxy ring B buildings with a gabled or hipped roof (Zurich card: about 6 in 10 tagged roofs are pitched). */
const RING_B_PITCHED_SHARE = 0.6
const TOWN_PITCHED_SHARE = 0.85
/** A flat roof this large is a hall or a mall: gravel or sheet metal, never tiles. */
export const LARGE_FLAT_ROOF_M2 = 800

/** A small house whose outline lost its corners in the kit: it would stand as a bare wall. */
const MIN_HOUSE_M2 = 2
const isSliver = (p: [number, number][]) => p.length < 3 || outlineArea(p) < MIN_HOUSE_M2

const outlineArea = (p: [number, number][]) => Math.abs(p.reduce((s, [a, l], i) => { const [b, m] = p[(i + 1) % p.length]; return s + a * m - b * l }, 0)) / 2

function inOutline(p: [number, number][], [a, l]: [number, number]): boolean {
  let inside = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > l !== p[j][1] > l && a < p[i][0] + ((p[j][0] - p[i][0]) * (l - p[i][1])) / (p[j][1] - p[i][1])) inside = !inside
  return inside
}

/** A far hull takes the grey of a large flat roof when such buildings fill most of it, not when it joins many houses. */
function largeRoofShare(near: number[][]): (hull: [number, number][]) => boolean {
  const large = near.flatMap((row) => { const p = outlineFromFlat(row, 1, 1), areaM2 = outlineArea(p); return areaM2 >= LARGE_FLAT_ROOF_M2 ? [{ at: centroid(p), areaM2 }] : [] })
  return (hull) => {
    const area = outlineArea(hull)
    return area >= LARGE_FLAT_ROOF_M2 && large.reduce((s, b) => (inOutline(hull, b.at) ? s + b.areaM2 : s), 0) > area / 2
  }
}

/** Ring B: per-building massing, pitched or flat roofs. Split into square chunks so each chunk frustum-culls on its own. */
/** Ring B / corridor-near US urban upgrade reach (m from stop), visible during the 2-minute dwell and approach. */
const RING_B_US_URBAN_REACH_M = 1200
const RING_B_US_URBAN_MIN_FILL = 0.84

export function* buildRingB(kit: StationKitData, placer: KitPlacer, ex: KitExclusion, chunkM: number, accs: Map<string, Acc>, out: KitPlacement[], rows = kit.b, indexBase = 0, country?: string, rooftops?: RooftopProps, urbanSlots?: UsUrbanSlot[], homes?: KitHomes): Generator<void, void, void> {
  const na = isNorthAmerica(country)
  // For US Ring B urban replacement, index neighboring footprint OBBs once so sculpted GLBs
  // (awnings, pilasters, cornices) never collide into adjacent procedural/OSM buildings.
  const OB_CELL_M = 32
  const ringObbs: (FootprintObb2D | null)[] | null = urbanSlots && country === 'USA' ? new Array(rows.length).fill(null) : null
  const ringGrid = ringObbs ? new Map<string, number[]>() : null
  if (ringObbs && ringGrid) {
    for (let n = 0; n < rows.length; n++) {
      const local = outlineFromFlat(rows[n], 1, 1)
      if (isSliver(local)) continue
      const [ca, cl] = centroid(local)
      if (Math.hypot(ca, cl) > RING_B_US_URBAN_REACH_M + 40) continue
      const p = placeOutline(local, placer)
      const ob = orientedBox(p.xs, p.zs)
      if (!ob) continue
      const fo: FootprintObb2D = { x: ob.cx, z: ob.cz, ux: ob.ux, uz: ob.uz, hu: ob.hu, hv: ob.hv }
      ringObbs[n] = fo
      const r = Math.hypot(fo.hu, fo.hv) + 1.0
      const x0 = Math.floor((fo.x - r) / OB_CELL_M), x1 = Math.floor((fo.x + r) / OB_CELL_M)
      const z0 = Math.floor((fo.z - r) / OB_CELL_M), z1 = Math.floor((fo.z + r) / OB_CELL_M)
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const k = `${gx},${gz}`
          const list = ringGrid.get(k)
          if (list) list.push(n)
          else ringGrid.set(k, [n])
        }
      }
    }
  }
  const ringHasCollision = (n: number, fo: FootprintObb2D): boolean => {
    if (!ringObbs || !ringGrid) return false
    const r = Math.hypot(fo.hu, fo.hv) + 1.0
    const x0 = Math.floor((fo.x - r) / OB_CELL_M), x1 = Math.floor((fo.x + r) / OB_CELL_M)
    const z0 = Math.floor((fo.z - r) / OB_CELL_M), z1 = Math.floor((fo.z + r) / OB_CELL_M)
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const list = ringGrid.get(`${gx},${gz}`)
        if (!list) continue
        for (const oi of list) {
          if (oi === n) continue
          const other = ringObbs[oi]
          if (other && obbsOverlap2D(fo, other, 0.75)) return true
        }
      }
    }
    return false
  }
  for (let n = 0; n < rows.length; n++) {
    const row = rows[n]
    if ((n & 3) === 3) yield
    const i = n + indexBase
    const local = outlineFromFlat(row, 1, 1)
    if (isSliver(local)) continue
    const h = Math.max(2.5, row[0] / 10)
    const p = placeOutline(local, placer)
    if (placedBlocked(placer, p.xs, p.zs, p.cx, p.cz, ex)) continue
    const [ca, cl] = centroid(local)
    if (placer.farBlocked?.(p.cx, p.cz, Math.hypot(ca, cl), indexBase >= kit.b.length)) continue
    const key = `${Math.round(ca / chunkM)},${Math.round(cl / chunkM)}`
    let acc = accs.get(key)
    if (!acc) accs.set(key, (acc = newAcc()))
    const g = groundSpan(placer, p.xs, p.zs, p.cx, p.cz, true)
    if (tooSteep(placer, g, p.radius)) continue
    const area = outlineArea(local)
    if (urbanSlots && country === 'USA' && h >= 5.2 && Math.hypot(ca, cl) <= RING_B_US_URBAN_REACH_M) {
      const urbanOb = orientedBox(p.xs, p.zs)
      const fo = urbanOb ? { x: urbanOb.cx, z: urbanOb.cz, ux: urbanOb.ux, uz: urbanOb.uz, hu: urbanOb.hu, hv: urbanOb.hv } : null
      if (urbanOb && fo && urbanOb.fill >= RING_B_US_URBAN_MIN_FILL && !ringHasCollision(n, fo)) {
        const slot = matchUsUrbanSlot({
          seed: i,
          x: urbanOb.cx,
          z: urbanOb.cz,
          ux: urbanOb.ux,
          uz: urbanOb.uz,
          lengthM: urbanOb.hu * 2,
          widthM: urbanOb.hv * 2,
          heightM: h,
          baseY: g.base,
          groundY: g.top
        })
        if (slot) {
          urbanSlots.push(slot)
          out.push({ ring: 'B', index: i, local, heightM: h, xz: flatXZ(p.xs, p.zs) })
          continue
        }
      }
    }
    acc = homes?.({ ...orientedBox(p.xs, p.zs), xs: p.xs, zs: p.zs, seed: i, heightM: h, base: g.base, top: g.top }) ?? acc
    const nunavut = NUNAVUT_STATIONS.has(kit.id)
    const polarNunavik = POLAR_NUNAVIK_STATIONS.has(kit.id)
    const wallC = rgb(!nunavut && h > 30 ? pick(SWISS_OFFICE, i) : nunavut ? pick(plasterOf(kit), i * 7 + 3) : untaggedWallHex(kit, i, na, h, 0))
    const ob = h <= (polarNunavik ? 12.5 : na ? 12.0 : RING_B_PITCH_MAX_H) ? orientedBox(p.xs, p.zs) : null
    const pitched = polarNunavik
      ? ob !== null && area < 420 && ob.fill > 0.65 && ob.hv > 2.2 && ob.hv < 13 && hash(i * 1.31 + 5) < 0.9
      : nunavut
        ? ob !== null && area < 420 && ob.fill > 0.72 && ob.hv > 2.2 && ob.hv < 11.5 && hash(i * 1.31 + 5) < 0.82
        : na
          ? ob !== null && area < 260 && ob.fill > 0.72 && ob.hv > 2.5 && ob.hv < 9.5 && hash(i * 1.31 + 5) < 0.72
          : ob !== null && ob.fill > 0.72 && ob.hv > 2.5 && ob.hv < 14 && hash(i * 1.31 + 5) < RING_B_PITCHED_SHARE
    const roofH = pitched
      ? Math.min(ob!.hv * (polarNunavik ? 0.55 : 0.7), h < 4.8 ? Math.min(Math.max(0.8, h * 0.28), Math.max(0.4, h - 2.2)) : Math.max(2.2, h * (polarNunavik ? 0.34 : 0.28)))
      : 0
    const stiltM = nunavut && h >= 3.2 ? PERMAFROST_STILT_M : 0
    const stilts = polarNunavik && area < 500 && h <= 12.5 && Math.hypot(ca, cl) <= 1300
    const floorY = stilts ? g.top + NUNAVIK_STILT_LIFT_M : g.top + stiltM
    const eave = floorY + h - roofH
    const resLevels = (na || polarNunavik) && pitched && h >= 4.5 ? Math.max(2, Math.min(3, Math.round((eave - floorY) / 3.0))) : 0
    const surf = h < FACADE_WALL_MIN_H_M ? SURF_PLAIN : resLevels > 0 ? SURF_WALL + 4 * apartmentStyle([resLevels, i + 1])! : wallSurf(i)
    const glOnly = isGreenland(country)
    const naSlopeExtra = (glOnly || isFaroe(country) || isIceland(country) || kit.id === 'lerwick')
      ? Math.max(glOnly ? 4.5 : 3.5, Math.max(0, g.top - g.base) * (glOnly ? 1.1 : 0.8) + (glOnly ? 3.0 : 2.5))
      : 0
    if (stilts) {
      emitPermafrostStilts(acc, p.xs, p.zs, g.base, floorY)
      walls(acc, p.xs, p.zs, floorY, () => eave, wallC, surf, floorY)
    } else if (stiltM > 0) {
      walls(acc, p.xs, p.zs, g.base - p.radius * 0.15, () => floorY, rgb(PERMAFROST_PLINTH_HEX), SURF_PLAIN, g.base)
      walls(acc, p.xs, p.zs, floorY, () => eave, wallC, surf, floorY)
    } else if (glOnly) {
      const glBase = g.base - Math.max(p.radius * 0.18, naSlopeExtra)
      walls(acc, p.xs, p.zs, glBase, () => g.top, rgb(0x3a3f46), SURF_PLAIN, glBase)
      walls(acc, p.xs, p.zs, g.top, () => eave, wallC, surf, g.top)
    } else {
      walls(acc, p.xs, p.zs, g.base - Math.max(p.radius * 0.15, naSlopeExtra), () => eave, wallC, surf, wallFoot(placer, p.xs, p.zs, g.top))
    }
    const gl = glOnly || isIceland(country)
    const fo = isFaroe(country)
    const sc = isScotlandUk(country)
    if (pitched) pitchedRoof(acc, ob!, eave, eave + roofH, gl || fo || sc || polarNunavik ? false : hash(i * 2.7 + 1) < (nunavut ? 0.05 : na ? 0.16 : 0.35), rgb(fo ? pick(ROOF_FAROE_TURF_SLATE, i * 3 + 1) : gl ? pick(ROOF_GREENLAND_METAL, i * 3 + 1) : sc ? pick(ROOF_SLATE, i * 3 + 1) : polarNunavik ? pick(NUNAVIK_ROOFS, i * 3 + 1) : nunavut ? pick(ROOF_ARCTIC_METAL, i * 3 + 1) : na ? pick(ROOF_SHINGLE_NA, i * 3 + 1) : hash(i * 4.1 + 2) < SLATE_SHARE ? pick(ROOF_SLATE, i) : pick(ROOF_TILE, i * 3 + 1)), wallC, p.xs, p.zs, glOnly ? 0.38 : 0, glOnly ? i : -1)
    else {
      cap(acc, p.xs, p.zs, eave, rgb(pick(polarNunavik ? NUNAVIK_ROOFS : nunavut ? ROOF_ARCTIC_METAL : fo ? ROOF_FAROE_TURF_SLATE : sc ? ROOF_SLATE : !na && !gl && h < 14 && area < LARGE_FLAT_ROOF_M2 ? ROOF_TILE : ROOF_FLAT_GREY, i)), SURF_ROOF)
      if (rooftops && area >= 52 && h >= 5.0 && Math.hypot(p.cx, p.cz) <= ROOFTOP_MAX_RADIUS_M) {
        emitFlatRoofProps(p.xs, p.zs, ob ?? orientedBox(p.xs, p.zs), eave, h, country, i * 29 + 11, rooftops)
      }
    }
    out.push({ ring: 'B', index: i, local, heightM: h, xz: flatXZ(p.xs, p.zs) })
  }
}

/** The house list has no kind: legtowns.py keeps smaller outlines only for barns and sheds. */
const TOWN_BARN_M2 = 40
const BARN_TIMBER = 0x6a513a

/** Building colours of a country, for the houses beside an open line. */
export interface TownLook {
  walls: readonly number[]
  /** Optional OSM-material / building-kind wall palettes (brick, clapboard, industrial/commercial). */
  brickWalls?: readonly number[]
  clapboardWalls?: readonly number[]
  industrialWalls?: readonly number[]
  roofs: readonly number[]
  /** Share of gable roofs with a hip. */
  hipped: number
  /** Share of flat roofs. */
  flat?: number
  flatRoofs?: readonly number[]
  timber?: readonly number[]
  alpine?: AlpineRoof
}

/** A low gable roof with wide eaves. Shares are of the houses with such a roof. */
export interface AlpineRoof {
  /** Height of the ridge over half the width. */
  rise: number
  eavesM: number
  /** Share of nearly square houses with the ridge across the long side. */
  across: number
  /** Share of gables in dark timber. */
  timberGables: number
  balcony: number
}

/** A house with walls of this height has two floors. The storeys of the wall styles would leave the upper one without windows. */
const TWO_FLOORS_M = [4.6, 7.6] as const
const BALCONY_FROM_M = 5

function alpineRoof(acc: Acc, ob: ReturnType<typeof orientedBox>, y0: number, y1: number, look: AlpineRoof, c: [number, number, number], wallC: [number, number, number], woods: readonly number[], wallH: number, i: number): void {
  const { cx, cz, ux, uz, hu, hv } = ob, vx = -uz, vz = ux, slope = (y1 - y0) / hv
  const P = (u: number, v: number, y: number) => [cx + ux * u + vx * v, y, cz + uz * u + vz * v], inside = [cx, y0 - 2, cz], over = [cx, y1 + 50, cz]
  const long = hu + look.eavesM, wide = hv + look.eavesM, low = y0 - slope * look.eavesM
  const timber = hash(i * 5.3 + 7) < look.timberGables ? rgb(pick(woods, i)) : wallC, wood = rgb(pick(woods, i + 1))
  const quad = (p: number[][], colour: [number, number, number], surf: number, from: number[]) => { tri(acc, [p[0], p[1], p[2]], colour, surf, from); tri(acc, [p[0], p[2], p[3]], colour, surf, from) }
  for (const v of [-1, 1]) {
    quad([P(-long, v * wide, low), P(long, v * wide, low), P(long, 0, y1), P(-long, 0, y1)], c, SURF_ROOF, inside)
    quad([P(-long, v * wide, low), P(long, v * wide, low), P(long, v * hv, y0), P(-long, v * hv, y0)], wood, SURF_PLAIN, over)
  }
  for (const u of [-1, 1]) {
    tri(acc, [P(u * hu, -hv, y0), P(u * hu, hv, y0), P(u * hu, 0, y1)], timber, SURF_PLAIN, [cx, y0, cz])
    for (const v of [-1, 1]) quad([P(u * hu, v * hv, y0), P(u * long, v * hv, y0), P(u * long, 0, y1 - 0.02), P(u * hu, 0, y1 - 0.02)], wood, SURF_PLAIN, over)
  }
  if (wallH < BALCONY_FROM_M || hash(i * 6.1 + 3) >= look.balcony) return
  const side = hash(i * 7.7 + 2) < 0.5 ? -1 : 1, at = side * (hu + BALCONY_M / 2)
  box(acc, cx + ux * at, cz + uz * at, ux, uz, BALCONY_M / 2, hv * 0.86, y0 - 2.75, y0 - 1.75, wood, SURF_PLAIN)
}
const BALCONY_M = 1.1

/** A house beside the open line in the walls and roofs of ring B: a box with a gable, a hip or a flat roof. */
export function buildTownHouse(acc: Acc, i: number, cx: number, cz: number, ux: number, uz: number, hu: number, hv: number, foot: number, ground: number, h: number, look?: TownLook, near = true, flags?: number): void {
  const xs: number[] = [], zs: number[] = []
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    xs.push(cx + ux * hu * a - uz * hv * b)
    zs.push(cz + uz * hu * a + ux * hv * b)
  }
  const area = 4 * hu * hv
  const roofTag = flags !== undefined ? flags & 3 : 0
  const kindTag = flags !== undefined ? (flags >> 2) & 7 : 0
  const matTag = flags !== undefined ? (flags >> 5) & 3 : 0
  const utility = kindTag === 5
  const industrial = kindTag === 4 || matTag === 3
  const commercial = kindTag === 3
  const residential = kindTag === 1
  const barn = utility || (!look && area < TOWN_BARN_M2)
  const largeFootprint = area > 420 || hv >= 10 || h > 13
  let pitched: boolean
  let hipped: boolean
  if (roofTag === 1) {
    pitched = false
    hipped = false
  } else if (roofTag === 2 || roofTag === 3) {
    pitched = hv > 1.8 && hv < 16
    hipped = roofTag === 3
  } else if (flags !== undefined) {
    // Untagged building=yes on tagged NEC legs: separate large flat commercial/industrial blocks from pitched small houses.
    const smallHouse = !largeFootprint && area <= 260 && hv < 9 && h <= 11
    const pitchShare = smallHouse ? Math.max(0.76, look?.flat === undefined ? TOWN_PITCHED_SHARE : 1 - look.flat * 0.5) : largeFootprint ? 0 : (look?.flat === undefined ? TOWN_PITCHED_SHARE : 1 - look.flat)
    pitched = barn || (hv > 2 && hv < 12 && hash(i * 1.31 + 5) < pitchShare)
    hipped = hash(i * 2.7 + 1) < (look?.hipped ?? 0.2)
  } else {
    pitched = barn || (hv > 2 && hv < 14 && hash(i * 1.31 + 5) < (look?.flat === undefined ? TOWN_PITCHED_SHARE : 1 - look.flat))
    hipped = hash(i * 2.7 + 1) < (look?.hipped ?? 0.2)
  }
  const wallPalette =
    utility ? (look?.timber ?? [BARN_TIMBER])
      : matTag === 1 && look?.brickWalls ? look.brickWalls
      : matTag === 2 && look?.clapboardWalls ? look.clapboardWalls
      : (industrial || (!pitched && largeFootprint)) && look?.industrialWalls ? look.industrialWalls
      : commercial && look?.brickWalls ? look.brickWalls
      : residential && look?.clapboardWalls ? look.clapboardWalls
      : look?.walls ?? SWISS_PLASTER
  const wallC = rgb(barn && !utility ? BARN_TIMBER : pick(wallPalette, i * 7 + 3))
  const alpine = near && !hipped ? look?.alpine : undefined, across = alpine && hu < hv * 1.4 && hash(i * 3.9 + 4) < alpine.across
  const roofH = !pitched ? 0 : look?.alpine ? Math.min((across ? hu : hv) * look.alpine.rise, h * 0.45) : Math.min(hv * 0.65, Math.max(2.0, h * 0.34))
  const eave = ground + h - roofH
  const wallH = eave - ground, twoFloors = near && wallH > TWO_FLOORS_M[0] && wallH < TWO_FLOORS_M[1]
  const houseWindows = near && !utility && !commercial && !industrial && (residential || (kindTag === 0 && pitched && area < 320)) && h >= 4.5
  const surf = h < 4.5 || utility
    ? SURF_PLAIN
    : twoFloors
      ? SURF_WALL + 4 * apartmentStyle([2, i + 1])!
      : houseWindows
        ? SURF_WALL + 4 * apartmentStyle([Math.max(2, Math.min(4, Math.round(wallH / 3.0))), i + 1])!
        : wallSurf(i)
  walls(acc, xs, zs, foot, () => eave, wallC, surf, ground)
  const ob = across ? { cx, cz, ux: -uz, uz: ux, hu: hv, hv: hu, fill: 1 } : { cx, cz, ux, uz, hu, hv, fill: 1 }
  if (pitched && alpine) alpineRoof(acc, ob, eave, eave + roofH, alpine, rgb(pick(look!.roofs, i * 3 + 1)), wallC, look!.timber ?? [BARN_TIMBER], wallH, i)
  else if (pitched) pitchedRoof(acc, ob, eave, eave + roofH, hipped, rgb(look ? pick(look.roofs, i * 3 + 1) : hash(i * 4.1 + 2) < SLATE_SHARE ? pick(ROOF_SLATE, i) : pick(ROOF_TILE, i * 3 + 1)), wallC)
  else cap(acc, xs, zs, eave, rgb(pick(look?.flatRoofs ?? ROOF_FLAT_GREY, i)), SURF_ROOF)
}

/** Ring B far blocks: merged hulls in the same chunks as the near massing, drawn beyond STATION_KIT_B_LOD_M. */
export function* buildRingBFar(kit: StationKitData, placer: KitPlacer, ex: KitExclusion, chunkM: number, accs: Map<string, Acc>, rows = kit.bf ?? [], indexBase = 0, near: number[][] = [], country?: string): Generator<void, void, void> {
  const na = isNorthAmerica(country)
  const largeRoof = largeRoofShare(near)
  for (let n = 0; n < rows.length; n++) {
    const row = rows[n]
    if ((n & 3) === 3) yield
    const i = n + indexBase
    const local = outlineFromFlat(row, 1, 1)
    if (local.length < 3) continue
    const h = Math.max(2.5, row[0] / 10)
    const p = placeOutline(local, placer)
    if (placedBlocked(placer, p.xs, p.zs, p.cx, p.cz, ex)) continue
    const [ca, cl] = centroid(local)
    if (placer.farBlocked?.(p.cx, p.cz, Math.hypot(ca, cl), indexBase >= (kit.bf?.length ?? 0))) continue
    const key = `${Math.round(ca / chunkM)},${Math.round(cl / chunkM)}`
    let acc = accs.get(key)
    if (!acc) accs.set(key, (acc = newAcc()))
    const g = groundSpan(placer, p.xs, p.zs, p.cx, p.cz, true)
    if (tooSteep(placer, g, p.radius)) continue
    const polarNunavik = POLAR_NUNAVIK_STATIONS.has(kit.id)
    const naSlopeExtra = (isFaroe(country) || isIceland(country) || kit.id === 'lerwick')
      ? Math.max(4.5, Math.max(0, g.top - g.base) * 0.9 + 3.0)
      : 0
    const wallC = rgb(h > 30 ? pick(SWISS_OFFICE, i) : polarNunavik ? pick(NUNAVIK_WALLS, i * 5 + 1) : isIceland(country) ? pick(ICELAND_CORRUGATED_WALLS, i * 5 + 1) : isFaroe(country) ? pick(FAROE_CLAPBOARD_WALLS, i * 5 + 1) : isScotlandUk(country) ? pick(SCOTLAND_STONE_WALLS, i * 5 + 1) : pick(plasterOf(kit), i * 5 + 1))
    walls(acc, p.xs, p.zs, g.base - Math.max(p.radius * 0.1, naSlopeExtra), () => g.top + h, wallC, wallSurf(i + 7), g.top)
    cap(acc, p.xs, p.zs, g.top + h, rgb(pick(polarNunavik ? NUNAVIK_ROOFS : isFaroe(country) ? ROOF_FAROE_TURF_SLATE : isScotlandUk(country) ? ROOF_SLATE : !na && !isNorthAtlanticIsland(country) && h < 16 && !largeRoof(local) ? ROOF_TILE : ROOF_FLAT_GREY, i)), SURF_ROOF)
  }
}

const TILE_BLOCK_TRIES = 24
const TAKEN_CELL_M = 5

/** Cells that the mapped houses and streets take, and the water test: a made-up block stands clear of them all. */
function takenGround(kit: StationKitData): (ring: [number, number][]) => boolean {
  const taken = new Set<number>(), water = kitWater(kit)
  const key = (a: number, l: number) => Math.floor(a / TAKEN_CELL_M) * 65_536 + Math.floor(l / TAKEN_CELL_M)
  const line = (a0: number, l0: number, a1: number, l1: number, half: number) => {
    const long = Math.hypot(a1 - a0, l1 - l0), n = Math.max(1, Math.ceil(long / TAKEN_CELL_M)), ua = long ? (l0 - l1) / long : 0, ul = long ? (a1 - a0) / long : 0
    for (let k = 0; k <= n; k++) for (let d = -half; ; d = Math.min(half, d + TAKEN_CELL_M)) {
      taken.add(key(a0 + ((a1 - a0) * k) / n + ua * d, l0 + ((l1 - l0) * k) / n + ul * d))
      if (d >= half) break
    }
  }
  for (const rows of [kit.b, kit.bf, kit.e, kit.ef]) for (const row of rows ?? []) {
    const ring = outlineFromFlat(row, 1, 1)
    ring.forEach(([a, l], i) => { const [b, m] = ring[(i + 1) % ring.length]; line(a, l, b, m, 0) })
    taken.add(key(ring.reduce((t, p) => t + p[0], 0) / ring.length, ring.reduce((t, p) => t + p[1], 0) / ring.length))
  }
  for (const row of kit.roads) {
    const { coordOffset, halfWidthM } = decodeKitRoad(row), way = outlineFromFlat(row, coordOffset, 0.1)
    for (let i = 1; i < way.length; i++) line(...way[i - 1], ...way[i], halfWidthM + 2)
  }
  return (ring) => {
    let a0 = Infinity, a1 = -Infinity, l0 = Infinity, l1 = -Infinity
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i][0], l = ring[i][1]
      if (a < a0) a0 = a
      if (a > a1) a1 = a
      if (l < l0) l0 = l
      if (l > l1) l1 = l
    }
    for (let a = a0; a <= a1 + TAKEN_CELL_M; a += TAKEN_CELL_M) for (let l = l0; l <= l1 + TAKEN_CELL_M; l += TAKEN_CELL_M) {
      const x = Math.min(a, a1), y = Math.min(l, l1)
      if (taken.has(key(x, y)) || water.contains(x, y)) return true
    }
    return false
  }
}

/** Ring C: blocks for the 250 m tiles seen from the track. One block at the tile p90 height, up to three at the mean. */
export function* buildRingC(kit: StationKitData, placer: KitPlacer, ex: KitExclusion, acc: Acc, out: KitPlacement[]): Generator<void, void, void> {
  const half = kit.tileM / 2, taken = takenGround(kit)
  const corridorTiles = new Set((kit.ct ?? []).map(([ti, tj]) => `${ti},${tj}`))
  for (let i = 0; i < kit.c.length; i++) {
    const [along, left, foot, meanDm, p90Dm, , count] = kit.c[i]
    const naIsland = kit.id === 'torshavn' || kit.id === 'hofn' || kit.id === 'lerwick' || kit.id === 'reykjavik'
    if (naIsland && count < 4) continue
    if (corridorTiles.size > 0 && corridorTiles.has(`${Math.floor(along / kit.tileM)},${Math.floor(left / kit.tileM)}`)) continue
    const n = Math.max(1, Math.min(4, Math.round(count / 6)))
    const full = Math.min(half * 0.9, Math.sqrt(foot / n))
    for (let k = 0; k < n; k++) {
      let side = full, local: [number, number][] | null = null
      for (let t = 0; t < TILE_BLOCK_TRIES && !local; t++) {
        side = full * (1 - (0.6 * t) / TILE_BLOCK_TRIES)
        const middle = n === 1 && t === 0 ? 0 : kit.tileM - side * 1.2
        const a = along + (hash(i * 13 + k + t * 7_919) - 0.5) * middle
        const l = left + (hash(i * 29 + k + 5 + t * 7_919) - 0.5) * middle
        const ring: [number, number][] = [[a - side / 2, l - side / 2], [a + side / 2, l - side / 2], [a + side / 2, l + side / 2], [a - side / 2, l + side / 2]]
        if (!taken(ring)) local = ring
      }
      if (!local) continue
      const p = placeOutline(local, placer)
      if (placedBlocked(placer, p.xs, p.zs, p.cx, p.cz, ex)) continue
      if (placer.farBlocked?.(p.cx, p.cz, Math.hypot(along, left))) continue
      const h = Math.max(4, (k === 0 ? p90Dm : meanDm) / 10)
      const g = groundSpan(placer, p.xs, p.zs, p.cx, p.cz, true)
      if (tooSteep(placer, g, p.radius, TILE_BOX_MAX_SLOPE)) continue
      if (naIsland && g.top - g.base - 1.2 > 0.12 * p.radius) continue
      const naHillSkirt = naIsland
        ? Math.max(8.0, Math.max(0, g.top - g.base) * 1.1 + 5.0)
        : 1.8
      box(acc, p.cx, p.cz, placer.fx, placer.fz, side / 2, side / 2, g.base - naHillSkirt, g.top + h, rgb(pick(plasterOf(kit), i * 5 + k)), SURF_WALL)
      out.push({ ring: 'C', index: i, local, heightM: h, xz: flatXZ(p.xs, p.zs) })
    }
    if ((i & 15) === 15) yield
  }
}

/** Ring D: one slim box per tall building and landmark (5–10 km and far landmarks of ring C). */
export function* buildRingD(kit: StationKitData, placer: KitPlacer, ex: KitExclusion, acc: Acc, out: KitPlacement[]): Generator<void, void, void> {
  for (let i = 0; i < kit.d.length; i++) {
    const [along, left, h, area] = kit.d[i]
    if (!(typeof h === 'number' && h > 0)) continue
    const side = Math.max(8, Math.min(60, Math.sqrt(area || 200)))
    const local: [number, number][] = [[along - side / 2, left - side / 2], [along + side / 2, left - side / 2], [along + side / 2, left + side / 2], [along - side / 2, left + side / 2]]
    const p = placeOutline(local, placer)
    if (placedBlocked(placer, p.xs, p.zs, p.cx, p.cz, ex)) continue
    if (placer.farBlocked?.(p.cx, p.cz, Math.hypot(along, left))) continue
    const g = groundSpan(placer, p.xs, p.zs, p.cx, p.cz, true)
    if (tooSteep(placer, g, p.radius)) continue
    const naHillSkirt = (kit.id === 'torshavn' || kit.id === 'hofn' || kit.id === 'lerwick' || kit.id === 'reykjavik')
      ? Math.max(8.0, Math.max(0, g.top - g.base) * 1.1 + 5.0)
      : 2.8
    box(acc, p.cx, p.cz, placer.fx, placer.fz, side / 2, side / 2, g.base - naHillSkirt, g.top + h, rgb(pick(SWISS_OFFICE, i)), SURF_WALL)
    out.push({ ring: 'D', index: i, local, heightM: h, xz: flatXZ(p.xs, p.zs) })
    if ((i & 15) === 15) yield
  }
}

const ROAD_WIDTH_M = [16, 13, 11, 9.5, 8, 6.5, 6, 5, 6, 4, 6]
export const ROAD_HALF_WIDTH_M = ROAD_WIDTH_M.map((w) => w / 2)
export const KIT_ROAD_FLAG_BRIDGE = 1
export const KIT_ROAD_FLAG_ONEWAY = 2
export const KIT_ROAD_FLAG_NO_BALLAST_CUT = 32
export const KIT_ROAD_FLAG_PAIRED_DUAL = 64

export interface SerializedRoadGraph {
  v: number
  /** [cls, flags, halfWidthDm, x0Dm, y0Dm, ...] setback-trimmed edge polylines. */
  edges: number[][]
  /** [dominantCls, flags, x0Dm, y0Dm, ...] CCW junction fill polygons. */
  junctions: number[][]
  /** [xDm, yDm, angleDeg, halfWidthDm, kindCode] setback & mid-block crossings. */
  crossings: number[][]
  /** [edgeIdx, obstacleCode, clearanceDm, deckStartDm, deckEndDm, rampStartDm, rampEndDm]. */
  bridges: number[][]
  /** [along dm, left dm, direction degrees, half width dm, class, optional tunnel layer]. */
  portals: number[][]
  /** [edgeAIdx, edgeBIdx, separationDm] paired opposite-direction dual-carriageway edges. */
  duals: number[][]
  surfaceSurvey?: RoadSurfaceSurvey
  /** Mapped paths through separate arches or on their own elevated deck, in the station frame. */
  paths?: { points: [number, number][]; halfM: number; deckM?: number }[]
}

/** One side of a raised road: end points in anchor-relative XZ with their road heights. */
export interface RampSide {
  a: [number, number]
  b: [number, number]
  y: [number, number]
}

export interface BuildRoadsOptions {
  roadGraph?: SerializedRoadGraph | null
  /** Road Stage B2: omit > 2 km corridor 3D ribbons when the pack ships a terrain road-splat SDF (`roads.png`). */
  omitCorridorRoads?: boolean
  /** Where the open line draws its own streets (legRoads.ts): the kit leaves out those that pass under the line. */
  modelledStreets?: (x: number, z: number) => boolean
  /** The kit has surveyed ground beside the line: carry bridges from rim to rim of a cutting. */
  surveyedCutting?: (along: number) => boolean
  /** Receives both sides of every ramp behind a deck, for its railings. */
  rampSides?: RampSide[]
  /** Receives the crossings beyond the near graph; `acc` without it. */
  farCrossings?: Acc
  /** Optional predicate skipping shared Ring A service-road curb aprons (e.g. inside surveyed footway ranges). */
  skipServiceAprons?: (a: number, l: number) => boolean
  /** Optional extra pier-exclusion boxes (station-local metres: along0..along1, left0..left1) where outer yard tracks lie beyond ex.boxes. */
  pierExcludeBoxes?: readonly { along0: number; along1: number; left0: number; left1: number }[]
}

export interface BuildStreetPropsOptions {
  /** Quantized pavement and water can extend past the source road edges. */
  poleBlocked?: (x: number, z: number, baseY: number) => boolean
  roadGraph?: SerializedRoadGraph | null
}

export interface DecodedKitRoad {
  cls: number
  flags: number
  bridge: boolean
  oneway: boolean
  layer: number
  noBallastCut: boolean
  pairedDual: boolean
  halfWidthM: number
  coordOffset: number
}

function decodeFlagsLayer(flags: number): number {
  const rawLayer = (flags >> 2) & 7
  return rawLayer >= 4 ? rawLayer - 8 : rawLayer
}

/** Decodes a v2 road row `[cls, flags, halfWidthDm, x0, y0, ...]` or legacy v1 `[cls, bridge, x0, y0, ...]`. */
export function decodeKitRoad(row: number[]): DecodedKitRoad {
  if (row.length % 2 === 1 && row.length >= 7) {
    const cls = row[0]
    const flags = row[1]
    return {
      cls,
      flags,
      bridge: Boolean(flags & KIT_ROAD_FLAG_BRIDGE),
      oneway: Boolean(flags & KIT_ROAD_FLAG_ONEWAY),
      layer: decodeFlagsLayer(flags),
      noBallastCut: Boolean(flags & KIT_ROAD_FLAG_NO_BALLAST_CUT),
      pairedDual: Boolean(flags & KIT_ROAD_FLAG_PAIRED_DUAL),
      halfWidthM: row[2] / 10,
      coordOffset: 3
    }
  }
  const cls = row[0]
  const bridge = Boolean(row[1])
  return {
    cls,
    flags: bridge ? KIT_ROAD_FLAG_BRIDGE : 0,
    bridge,
    oneway: false,
    layer: 0,
    noBallastCut: false,
    pairedDual: false,
    halfWidthM: (ROAD_WIDTH_M[cls] ?? 6) / 2,
    coordOffset: 2
  }
}

export const ROAD_LIFT_M = 0.18
/** Per-class vertical micro-offset so major roads cleanly win depth over minor roads at crossings (no coplanar z-fighting). */
export const ROAD_CLASS_LIFT_STEP_M = 0.003
export const ROAD_LIFT_MAX_M = ROAD_LIFT_M + 10 * ROAD_CLASS_LIFT_STEP_M
export function roadLiftM(cls: number): number {
  return ROAD_LIFT_M + Math.max(0, Math.min(10, 10 - cls)) * ROAD_CLASS_LIFT_STEP_M
}
export const ROAD_NEAR_MAX_M = 2_000
/** Radius (m) strictly past StationKitMaterials' 1985–2005 m Road Stage B2 SDF feather band. */
export const ROAD_SPLAT_HANDOFF_CUTOFF_M = 2_005
/** High-detail near street radius (m), matching NEAR_STREET_RADIUS_M in bakeGlb.mjs. */
const ROAD_DETAIL_MAX_M = 600
const ZEBRA_MAX_DIST_M = 600
export const ROAD_STEP_NEAR_M = 10
export const ROAD_STEP_CORRIDOR_M = 16
export const ROAD_SKIRT_BURY_M = 0.15
const ROAD_SKIRT_MIN_DROP_M = 0.15
/** Minimum gap (m) between road edge bottom and lowest terrain ring before emitting a skirt quad on that side. */
const ROAD_SKIRT_GAP_NEAR_M = 0.12
const ROAD_SKIRT_GAP_OUTER_M = 1.25
const ROAD_SKIRT_COLOUR = 0x35373a
export const ROAD_PROP_JUNCTION_MARGIN_M = 4
const GROUND_LIFT_M = 0.04
const WATER_LIFT_M = 0.02

/** Roads within 2 km as flat ribbons laid on the terrain, cut where they would cross the track corridor. */
interface RibbonBand {
  /** Wider unmarked deck carrying a painted carriageway. */
  sidewalkDeck?: boolean
  half: number
  colour: [number, number, number]
  lift: number
  oneway?: boolean
  /** Optional stop-bar mode on `ROAD_ZEBRA_CODE` ribbons: approaching half (`approach`) or full oneway width (`full`). */
  stopBar?: 'approach' | 'full'
}

interface RibbonOptions {
  supports?: RoadSupportPlan[]
  endSections?: Map<number, (RoadBoundary & {x:number;z:number})[]>
  endFrames?: ReadonlyMap<string, readonly [number,number]>
  endCuts?: RoadSurfaceSurvey['cutSections']
  sourceSections?: RoadSurfaceSurvey['roadSections']
  levelCrossings?:readonly RoadRailCrossing[]
  endWidths?: ReadonlyMap<number, readonly [number | undefined,number | undefined]>
  endLifts?: ReadonlyMap<number, readonly [number | undefined,number | undefined]>
  pierExcludeBoxes?: readonly { along0: number; along1: number; left0: number; left1: number }[]
  parapets?: RoadParapet[]
  rampSides?: RampSide[]
  /** True where the road passes over a track: a carried road is a deck there, with no fill or abutment. */
  overTrack?: (x: number, z: number) => boolean
  /** True where a mapped track lies near (x, z): keeps bridge piers clear of ALL kit.rails as well as ex.rails. */
  pierBlocked?: (x: number, z: number) => boolean
  /** Returns the lower ground-level drivable carriageway hit by a pier at (x, z), for straddle-bent conversion. */
  lowerRoadAt?: (x: number, z: number, half: number) => { cx: number; cz: number; tx: number; tz: number; half: number; y: number } | null
  /** True between two tracks: a street at ground level ends there, also when it goes on under or over the yard. */
  inYard?: (x: number, z: number, roadY?:number) => boolean
  requireLevelCrosswalk?: boolean
  corridorStep?: number
  skirts?: boolean
}

/** Height-aware collinear decimation tolerance (m): keeps full 10 m / 16 m sampling wherever terrain curves > 2 cm near / 6 cm corridor. */
const ROAD_CHORD_TOL_NEAR_M = 0.02
const ROAD_CHORD_TOL_CORRIDOR_M = 0.16

/** Pushes a road-skirt vertex with zeroed _SPAN (unused by SURF_PLAIN) so meshopt + gzip compress cleanly. */
export function pushSkirtVert(acc: Acc, x: number, y: number, z: number, nx: number, ny: number, nz: number, c: [number, number, number]): number {
  return pushVert(acc, x, y, z, nx, ny, nz, c, SURF_PLAIN, 0, 0)
}

interface RibbonPath {
  atGrade?: boolean
  plainRuns?: [number, number][]
  flareEnd?: number
  edge?: number
  surveyed?: boolean
  gradeKnots?:readonly number[]
  pts: [number, number][]
  bands: RibbonBand[]
  mark?: number
  noBallastCut?: boolean
  /** Optional vertical bridge/ramp offset (m) above terrain as a function of cumulative polyline distance `s`. */
  dyAt?: (s: number, totalLen: number) => number
  /** Emit concrete bridge deck fascia, parapets, soffit, and non-ballast piers where `dy >= BRIDGE_PARAPET_MIN_DY_M`. */
  isBridge?: boolean
  /** True for rail overpasses (always keep underside soffit & clearance even beyond 600 m). */
  isRailBridge?: boolean
  /** Lowest height of the road by distance `s`: a deck from rim to rim of a cutting, and the fill behind its abutments. */
  floorAt?: (s: number, totalLen: number) => number
  /** The start and the end run on as a bridge, so no abutment stands there. */
  joined?: readonly [boolean, boolean]
  /** Height of the mapped deck that carries this piece: the road is only paint on it. */
  deckY?: (a: number, l: number) => number
  /** A continuous observed road surface, registered to the rail datum. */
  heightAt?: (s: number, totalLen: number) => number
}

/** Between two decks too near for this grade a motorway keeps its height. */
const MOTORWAY_DIP_GRADE = 0.03
const BRIDGE_MAX_RAMP_GRADE = 0.06
const BRIDGE_PARAPET_MIN_DY_M = 0.65
const RAMP_HEAD_DY_M = 4
const BRIDGE_PIER_MIN_DY_M = 2.0
const BRIDGE_PIER_STEP_M = 28
const BRIDGE_DECK_DEPTH_M = 0.55
const BRIDGE_PARAPET_H_M = 0.85
/** A side of a raised street higher than this is a stone wall, not a kerb. */
const STREET_WALL_MIN_M = 0.6
export const STREET_WALL_COLOUR = 0x8c867a
const ABUTMENT_LEN_M = 1.4
const DECK_PAINT_STEP_M = 8
/** Pavement and quay beside the lanes of a street deck. */
const DECK_PAVING_COLOUR = 0x86837b
const MOTORWAY_CLASS_MAX = 2
const TRACK_CLEAR_M = 3
/** Below the ground at the bank: the wall of a quay goes down here. */
const ABUTMENT_FOOT_M = 2.6
/** Deck over a surveyed cutting: beam depth, and the free height the game's contact line needs under it. */
const CUTTING_DECK_DEPTH_M = 0.8
const CUTTING_CLEAR_M = 5.8
const CUTTING_MIN_RISE_M = 2
/** The rim of a cutting lies at most this far behind the mapped end of the bridge. */
const CUTTING_RIM_REACH_M = 30
const CUTTING_RAMP_GRADE = 0.08
const CUTTING_FILL_MIN_M = 1.2
const RAMP_RAIL_MIN_M = 0.8
const SERVICE_ROAD_CLS = 9
/** Past the fold, where the measured ground beside the line starts. */
const CUTTING_WALL_COLOUR = 0x85827b
const BRIDGE_PIER_HALF_M = 0.62
const BRIDGE_CONCRETE_COLOUR = 0xa8a49c
export const BRIDGE_SOFFIT_COLOUR = 0x676561
const PORTAL_HEADWALL_COLOUR = 0x8d8982
const RAIL_BORE_COLOUR = 0x3b3a37
const PORTAL_MOUTH_COLOUR = 0x141517

/** Emits a chamfered octagonal concrete prism from `y0` to `y1` with outward normals. */
function emitOctagonalShaft(acc: Acc, cx: number, cz: number, ux: number, uz: number, half: number, y0: number, y1: number, col: [number, number, number]): void {
  if (y1 - y0 < 0.08) return
  const vx = -uz, vz = ux
  const c = half * 0.42
  const pts: [number, number][] = [
    [-half, -c], [-c, -half], [c, -half], [half, -c],
    [half, c], [c, half], [-c, half], [-half, c]
  ]
  const xs = pts.map(([u, v]) => cx + ux * u + vx * v)
  const zs = pts.map(([u, v]) => cz + uz * u + vz * v)
  const ccw = signedArea(xs, zs) > 0
  const s = ccw ? 1 : -1
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) & 7
    const ex = xs[j] - xs[i], ez = zs[j] - zs[i]
    const len = Math.hypot(ex, ez) || 1
    const nx = (s * ez) / len, nz = (-s * ex) / len
    const a = pushSkirtVert(acc, xs[i], y0, zs[i], nx, 0, nz, col)
    const b = pushSkirtVert(acc, xs[j], y0, zs[j], nx, 0, nz, col)
    const t1 = pushSkirtVert(acc, xs[j], y1, zs[j], nx, 0, nz, col)
    const t0 = pushSkirtVert(acc, xs[i], y1, zs[i], nx, 0, nz, col)
    if (ccw) acc.idx.push(a, t1, b, a, t0, t1)
    else acc.idx.push(a, b, t1, a, t1, t0)
  }
}

/** Emits a solid 4-sided rectangular concrete collar/cap with optional top and underside faces. */
function emitPierBox(acc: Acc, cx: number, cz: number, ux: number, uz: number, half: number, y0: number, y1: number, col: [number, number, number], topCap: boolean, botCap: boolean, halfDepth = half): void {
  if (y1 - y0 < 0.08) return
  const vx = -uz, vz = ux
  const xs = [cx - ux * half - vx * halfDepth, cx + ux * half - vx * halfDepth, cx + ux * half + vx * halfDepth, cx - ux * half + vx * halfDepth]
  const zs = [cz - uz * half - vz * halfDepth, cz + uz * half - vz * halfDepth, cz + uz * half + vz * halfDepth, cz - uz * half + vz * halfDepth]
  const ccw = signedArea(xs, zs) > 0
  const s = ccw ? 1 : -1
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) & 3
    const ex = xs[j] - xs[i], ez = zs[j] - zs[i]
    const len = Math.hypot(ex, ez) || 1
    const nx = (s * ez) / len, nz = (-s * ex) / len
    const a = pushSkirtVert(acc, xs[i], y0, zs[i], nx, 0, nz, col)
    const b = pushSkirtVert(acc, xs[j], y0, zs[j], nx, 0, nz, col)
    const t1 = pushSkirtVert(acc, xs[j], y1, zs[j], nx, 0, nz, col)
    const t0 = pushSkirtVert(acc, xs[i], y1, zs[i], nx, 0, nz, col)
    if (ccw) acc.idx.push(a, t1, b, a, t0, t1)
    else acc.idx.push(a, b, t1, a, t1, t0)
  }
  if (topCap) {
    const vt = [0, 1, 2, 3].map((k) => pushSkirtVert(acc, xs[k], y1, zs[k], 0, 1, 0, col))
    upTri(acc, vt[0], vt[1], vt[2])
    upTri(acc, vt[0], vt[2], vt[3])
  }
  if (botCap) {
    const vb = [0, 1, 2, 3].map((k) => pushSkirtVert(acc, xs[k], y0, zs[k], 0, -1, 0, col))
    orientTri(acc, vb[0], vb[2], vb[1], [0, -1, 0])
    orientTri(acc, vb[0], vb[3], vb[2], [0, -1, 0])
  }
}

/** Emits a solid chamfered concrete pier with stepped footing collar and overhanging pier cap. */
function emitBridgePier(acc: Acc, cx: number, cz: number, ux: number, uz: number, half: number, y0: number, y1: number, col: [number, number, number]): void {
  const h = y1 - y0
  if (h < 0.4) return
  const footH = Math.min(1.05, h * 0.28)
  const capH = Math.min(0.56, h * 0.24)
  const hasFooting = footH >= 0.35 && h >= 1.6
  const hasCap = capH >= 0.28 && h >= 1.2
  const shaftY0 = hasFooting ? y0 + footH - 0.04 : y0
  const shaftY1 = hasCap ? y1 - capH + 0.04 : y1
  if (hasFooting) emitPierBox(acc, cx, cz, ux, uz, half + 0.22, y0, y0 + footH, col, true, false)
  emitOctagonalShaft(acc, cx, cz, ux, uz, half, shaftY0, shaftY1, col)
  if (hasCap) emitPierBox(acc, cx, cz, ux, uz, half + 0.16, y1 - capH, y1, col, true, true)
}

/** Strips of constant width along OSM polylines, lifted above the ground; cut on the game's ballast (unless `noBallastCut`) and beyond `maxDistM`. */
/** Place of a street point beside the tracks. The street on the roof of a covered stretch is on no track. */
function streetTrack(placer: KitPlacer, x: number, z: number): [number, number] {
  return placer.surveyed?.(x, z)?.cover ? [Infinity, Infinity] : placer.track(x, z)
}

/** No pier or bank wall stands here: a track or its ballast is too near. */
function besideRails(placer: KitPlacer, ex: KitExclusion, x: number, z: number, skipSharedBallast = false): boolean {
  const [ga, gl] = placer.track(x, z)
  return runningNear(placer,x,z,TRACK_CLEAR_M)&&Math.abs(gl) < TRACK_CLEAR_M ||
    ex.ballast.some((b) => runningNear(placer,x,z,Math.max(Math.abs(b.left0),Math.abs(b.left1))+2.2) && (!skipSharedBallast || !b.shared) && ga > b.along0 - 2 && ga < b.along1 + 2 && gl > b.left0 - 2.2 && gl < b.left1 + 2.2) ||
    ex.rails.some((r) => runningNear(placer,x,z,Math.abs(r.left)+TRACK_CLEAR_M) && ga > r.along0 - 2 && ga < r.along1 + 2 && Math.abs(gl - r.left) < TRACK_CLEAR_M)
}

function runningNear(placer:KitPlacer,x:number,z:number,reach:number):boolean {
  return !placer.runningDistance||placer.runningDistance(x,z)<=reach
}

function* ribbons(placer: KitPlacer, ex: KitExclusion, acc: Acc, paths: RibbonPath[], maxDistM: number, step: number, opts?: RibbonOptions): Generator<void, void, void> {
  const corridorStep = opts?.corridorStep ?? step
  const ballastReach=Math.max(0,...ex.ballast.map(b=>Math.max(Math.abs(b.left0),Math.abs(b.left1))))
  const emitSkirts = Boolean(opts?.skirts)
  const skirtCol = rgb(ROAD_SKIRT_COLOUR)
  const concreteCol = rgb(BRIDGE_CONCRETE_COLOUR)
  const soffitCol = rgb(BRIDGE_SOFFIT_COLOUR)
  let work = 0
  for (const { plainRuns, flareEnd, edge, pts, bands, mark, noBallastCut, dyAt, isBridge, isRailBridge, floorAt, joined, deckY, heightAt, surveyed, gradeKnots } of paths) {
    const pavingStart=acc.idx.length
    const deckDepth = floorAt ? CUTTING_DECK_DEPTH_M : BRIDGE_DECK_DEPTH_M
    if (pts.length < 2) continue
    // The street behind a deck is a ramp or a fill: it goes on over the wide ballast areas of a yard.
    const skipBallast = Boolean(noBallastCut) || floorAt !== undefined
    const w = Math.max(...bands.map((b) => b.half))
    const dense: [number, number][] = []
    const isOrig: boolean[] = []
    let pathAlong=0
    for (let i = 0; i < pts.length - 1; i++) {
      const [a0, l0] = pts[i]
      const [a1, l1] = pts[i + 1]
      const segDist = Math.min(Math.hypot(a0, l0), Math.hypot(a1, l1))
      const segStep = deckY ? DECK_PAINT_STEP_M : segDist <= ROAD_DETAIL_MAX_M ? step : corridorStep
      const distance=Math.hypot(a1-a0,l1-l0),n=Math.max(1,Math.ceil(distance/segStep))
      const at=Array.from({length:n},(_,k)=>({t:k/n,pinned:k===0}))
      for(const knot of gradeKnots??[]) if(knot>pathAlong+1e-6&&knot<pathAlong+distance-1e-6) at.push({t:(knot-pathAlong)/(distance||1),pinned:true})
      at.sort((a,b)=>a.t-b.t)
      for(let k=0;k<at.length;k++) {
        const p=at[k]
        if(k&&Math.abs(p.t-at[k-1].t)<1e-8) {isOrig[isOrig.length-1] ||= p.pinned;continue}
        dense.push([a0+(a1-a0)*p.t,l0+(l1-l0)*p.t]);isOrig.push(p.pinned)
      }
      pathAlong+=distance
    }
    dense.push(pts[pts.length - 1])
    isOrig.push(true)

    let totalLen = 0
    for (let i = 1; i < dense.length; i++) totalLen += Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1])

    interface RibbonBandSample {
      half: number
      lx: number; lz: number; yL: number; lowL: number; toeYL: number; toeLX: number; toeLZ: number; dropL: number; outL: number
      rx: number; rz: number; yR: number; lowR: number; toeYR: number; toeRX: number; toeRZ: number; dropR: number; outR: number
    }
    interface RibbonStation {
      cx: number; cz: number; px: number; pz: number; gl: number; tx: number; tz: number; along: number; dy: number; orig: boolean
      cut: boolean; over: boolean; deck: boolean; bands: RibbonBandSample[]
    }

    const stations: RibbonStation[] = []
    let along = 0
    let prevGl: number | null = null
    for (let i = 0; i < dense.length; i++) {
      if (++work % 48 === 0) yield
      const [a, l] = dense[i]
      if (i > 0) along += Math.hypot(a - dense[i - 1][0], l - dense[i - 1][1])
      const j = Math.min(dense.length - 1, i + 1)
      const k = Math.max(0, i - 1)
      const ta = dense[j][0] - dense[k][0]
      const tl = dense[j][1] - dense[k][1]
      const tlen = Math.hypot(ta, tl) || 1
      const ua = ta / tlen
      const ul = tl / tlen
      let pa = -ul, pl = ua
      const frame=(i===0||i===dense.length-1)?opts?.endFrames?.get(`${Math.round(a*100)},${Math.round(l*100)}`):undefined
      if (flareEnd && i === dense.length - 1) {
        // Match the first surveyed deck segment, including its skew.
        const d = Math.hypot(35, 0.5)
        pa = 0.5 / d
        pl = 35 / d
      }
      if(frame) {
        const cosine=frame[0]*pa+frame[1]*pl
        if(Math.abs(cosine)>.5) {pa=frame[0]/cosine;pl=frame[1]/cosine}
      }
      const cx = placer.fx * a + placer.lx * l
      const cz = placer.fz * a + placer.lz * l
      const [ga, gl] = streetTrack(placer, cx, cz)
      let dy = dyAt ? Math.max(0, dyAt(along, totalLen)) : 0
      const observedY = heightAt?.(along, totalLen)
      const roadY=observedY===undefined?undefined:observedY+.02
      // The head of a ramp is in the air beside the ballast: it goes on up to its deck.
      const overRails = gl - w < GAUGE_ROAD_M && gl + w > -TERMINUS_TRACK_SPACING_M - GAUGE_ROAD_M
      const onBallast = !skipBallast && (dy < RAMP_HEAD_DY_M || overRails) && runningNear(placer,cx,cz,w+1+ballastReach)
      const crosses = onBallast && prevGl !== null && ex.ballast.some((b) => ga > b.along0 && ga < b.along1 && Math.min(prevGl!, gl) < b.left1 + 1 + w && Math.max(prevGl!, gl) > b.left0 - 1 - w)
      const cut = crosses || Math.hypot(a, l) > maxDistM || (onBallast && ex.ballast.some((b) => ga > b.along0 && ga < b.along1 && gl - w < b.left1 + 1 && gl + w > b.left0 - 1)) || (!skipBallast && !isBridge && opts?.inYard?.(cx, cz,roadY) === true)
      if (cut) {
        prevGl = null
        stations.push({ cx, cz, px: 0, pz: 0, gl, tx: 0, tz: 0, along, dy: 0, orig: isOrig[i], cut: true, over: false, deck: false, bands: [] })
        continue
      }
      prevGl = gl
      const floor = floorAt ? floorAt(along, totalLen) + dy : -Infinity
      const px = placer.fx * pa + placer.lx * pl
      const pz = placer.fz * pa + placer.lz * pl
      const tx = placer.fx * ua + placer.lx * ul
      const tz = placer.fz * ua + placer.lz * ul
      const source=edge===undefined?undefined:opts?.sourceSections?.[edge]
      const sourceSection=(()=>{
        if(!source?.length) return undefined
        let j=1
        while(j<source.length-1&&source[j].along<along) j++
        const p=source[Math.max(0,j-1)],q=source[Math.min(source.length-1,j)],t=Math.max(0,Math.min(1,(along-p.along)/(q.along-p.along||1)))
        return {left:p.left.map((v,k)=>v+(q.left[k]-v)*t),right:p.right.map((v,k)=>v+(q.right[k]-v)*t),half:p.half+(q.half-p.half)*t}
      })()
      const curBands: RibbonBandSample[] = bands.map((band) => {
        let pavingLift = surveyed ? 0.02 : band.lift
        if(!surveyed&&edge!==undefined) for(const end of [0,1] as const) {
          const target=opts?.endLifts?.get(edge)?.[end]
          if(target===undefined) continue
          const t=Math.min(1,Math.max(0,(end?totalLen-along:along)/4)),blend=1-t*t*(3-2*t)
          pavingLift+=(target-band.lift)*blend
        }
        const profileHalf=(sourceSection?.half??w)*band.half/w
        let half=profileHalf
        if (flareEnd) half += (flareEnd - half) * Math.max(0, 1 - (totalLen - along) / 30)
        const widths=edge===undefined?undefined:opts?.endWidths?.get(edge)
        if(widths) for(const end of [0,1] as const) {
          const target=widths[end]
          if(target===undefined||target>=profileHalf) continue
          // Join the known narrower section inside the wider road's own
          // envelope, with a gradual shoulder transition on that arm.
          const reach=Math.min(totalLen/2,Math.max(10,(profileHalf-target)*15))
          const t=Math.min(1,(end?totalLen-along:along)/(reach||1)),blend=t*t*(3-2*t)
          half=Math.min(half,target+(profileHalf-target)*blend)
        }
        let lx = cx + px * half, lz = cz + pz * half
        let rx = cx - px * half, rz = cz - pz * half
        if(sourceSection) {
          const {left,right}=sourceSection
          const mx=(left[0]+right[0])/2,mz=(left[1]+right[1])/2,ratio=half/(sourceSection.half||w)
          const la=mx+(left[0]-mx)*ratio,ll=mz+(left[1]-mz)*ratio,ra=mx+(right[0]-mx)*ratio,rl=mz+(right[1]-mz)*ratio
          lx=placer.fx*la+placer.lx*ll;lz=placer.fz*la+placer.lz*ll
          rx=placer.fx*ra+placer.lx*rl;rz=placer.fz*ra+placer.lz*rl
        }
        if(source?.length) for(const end of [0,1]) {
          const p=pts[end?pts.length-1:0],q=pts[end?pts.length-2:1],frame=opts?.endFrames?.get(`${Math.round(p[0]*100)},${Math.round(p[1]*100)}`)
          if(!frame) continue
          const da=(p[0]-q[0])*(end?1:-1),dl=(p[1]-q[1])*(end?1:-1),n=Math.hypot(da,dl)||1,cosine=frame[0]*(-dl/n)+frame[1]*(da/n)
          if(Math.abs(cosine)<.5) continue
          const reach=Math.min(totalLen/2,Math.max(12,w*4)),t=Math.min(1,(end?totalLen-along:along)/(reach||1)),blend=1-t*t*t*(t*(6*t-15)+10)
          const x=(placer.fx*frame[0]+placer.lx*frame[1])*half/cosine,z=(placer.fz*frame[0]+placer.lz*frame[1])*half/cosine
          lx+=(cx+x-lx)*blend;lz+=(cz+z-lz)*blend;rx+=(cx-x-rx)*blend;rz+=(cz-z-rz)*blend
        }
        if(edge!==undefined) for(const end of [0,1]) {
          const section=opts?.endCuts?.[edge]?.[end]
          if(!section) continue
          const reach=Math.min(totalLen/2,Math.max(12,w*4)),t=Math.min(1,(end?totalLen-along:along)/(reach||1)),blend=1-t*t*t*(t*(6*t-15)+10)
          if(blend<=0) continue
          const p=pts[end?pts.length-1:0],ax=placer.fx*p[0]+placer.lx*p[1],az=placer.fz*p[0]+placer.lz*p[1]
          const endHalf=source?.[end?source.length-1:0]?.half??w
          const offsets=section.map(([a,l])=>[(placer.fx*a+placer.lx*l-ax)*half/endHalf,(placer.fz*a+placer.lz*l-az)*half/endHalf])
          lx+=(cx+offsets[0][0]-lx)*blend;lz+=(cz+offsets[0][1]-lz)*blend
          rx+=(cx+offsets[1][0]-rx)*blend;rz+=(cz+offsets[1][1]-rz)*blend
        }
        const gL = placer.ground(lx, lz)
        const gR = placer.ground(rx, rz)
        let yL = (deckY?.(a, l) ?? observedY ?? Math.max(kitFlatY(gL, gl) + (floorAt ? 0 : dy), floor)) + pavingLift
        let yR = (deckY?.(a, l) ?? observedY ?? Math.max(kitFlatY(gR, gl) + (floorAt ? 0 : dy), floor)) + pavingLift
        if(edge!==undefined&&observedY!==undefined) for(const crossing of opts?.levelCrossings??[]) {
          if(!crossing.edges.includes(edge)||Math.hypot(cx-crossing.x,cz-crossing.z)>20) continue
          const rail=crossing.nodes.reduce((p,q)=>Math.hypot(p.x-crossing.x,p.z-crossing.z)<Math.hypot(q.x-crossing.x,q.z-crossing.z)?p:q)
          const sideReach=Math.max(Math.abs((lx-cx)*rail.px+(lz-cz)*rail.pz),Math.abs((rx-cx)*rail.px+(rz-cz)*rail.pz))
          const center=crossingRailSurface(crossing,cx,cz),t=Math.max(0,Math.min(1,(center.distance-1.1-sideReach)/2)),weight=1-t*t*(3-2*t)
          // The longitudinal solve fixes the road centre. Its actual two
          // edges must also follow the railway's grade and cant: a sloping
          // railway is not a horizontal plane across an oblique road.
          yL+=(crossingRailSurface(crossing,lx,lz).y-center.y)*weight
          yR+=(crossingRailSurface(crossing,rx,rz).y-center.y)*weight
        }
        if (isBridge && !floorAt) {
          // Keep bridge deck flat across terrain valleys near tracks so it neither dips sharply toward the rail nor violates loading gauge.
          const overL = besideRails(placer, ex, lx, lz) || opts?.pierBlocked?.(lx, lz) === true
          const overR = besideRails(placer, ex, rx, rz) || opts?.pierBlocked?.(rx, rz) === true
          if (overL || overR) {
            const railYL = placer.railY?.(lx, lz, ga) ?? 0
            const railYR = placer.railY?.(rx, rz, ga) ?? 0
            const railBase = Math.max(railYL, railYR)
            const deckFloor = railBase + Math.max(dy, BRIDGE_DECK_DEPTH_M + 5.2) + band.lift
            if (observedY !== undefined) yL = yR = Math.max(yL, yR, railBase + BRIDGE_DECK_DEPTH_M + 5.2 + band.lift)
            else {
              if (overL) yL = Math.max(yL, deckFloor)
              if (overR) yR = Math.max(yR, deckFloor)
            }
          }
        }
        const toeYL = Math.min(gL.low - ROAD_SKIRT_BURY_M, yL - ROAD_SKIRT_MIN_DROP_M)
        const toeYR = Math.min(gR.low - ROAD_SKIRT_BURY_M, yR - ROAD_SKIRT_MIN_DROP_M)
        const dropL = Math.max(ROAD_SKIRT_MIN_DROP_M, yL - toeYL)
        const dropR = Math.max(ROAD_SKIRT_MIN_DROP_M, yR - toeYR)
        const outL = Math.min(0.5, dropL * 0.55)
        const outR = Math.min(0.5, dropR * 0.55)
        return {
          half,
          lx, lz, yL, lowL: gL.low, toeYL, toeLX: lx + px * outL, toeLZ: lz + pz * outL, dropL, outL,
          rx, rz, yR, lowR: gR.low, toeYR, toeRX: rx - px * outR, toeRZ: rz - pz * outR, dropR, outR
        }
      })
      if (bands[0].sidewalkDeck) {
        const deck = curBands[0], road = curBands[1]
        const y = Math.max(deck.yL, deck.yR, road.yL, road.yR)
        deck.yL = deck.yR = y
        road.yL = road.yR = y + 0.035
      }
      if (floorAt || heightAt) dy = Math.max(...curBands.map((b, bi) => Math.max(b.yL - b.lowL, b.yR - b.lowR) - bands[bi].lift))
      const over = floorAt !== undefined && opts?.overTrack !== undefined && [-w, 0, w].some((q) => opts.overTrack!(cx + px * q, cz + pz * q))
      stations.push({ cx, cz, px, pz, gl, tx, tz, along, dy, orig: isOrig[i], cut: false, over, deck: Boolean(isBridge) || over, bands: curBands })
    }
    // A crosswalk spanning a terrain break would leave only a few floating
    // bars. Keep the plain throat where there is no continuous seat for it.
    if (mark === ROAD_ZEBRA_CODE && opts?.requireLevelCrosswalk && stations.some(s => s.bands.some(b => Math.abs(b.yL - b.yR) > 0.2))) continue
    if(edge!==undefined && opts?.endSections) for(const st of [stations[0],stations.at(-1)!]) {
      const b=st?.bands[0]
      if(!b||st.cut) continue
      const sections=opts.endSections.get(edge)??[]
      sections.push({x:st.cx,z:st.cz,left:[b.lx,b.yL,b.lz],right:[b.rx,b.yR,b.rz]})
      opts.endSections.set(edge,sections)
    }
    const deckEnd = (i: number) => stations[i].deck !== stations[i - 1]?.deck || stations[i].deck !== stations[i + 1]?.deck

    // Smooth high-frequency DEM/triangle sawtooth on non-bridge, non-deck, non-surveyed terrain roads
    // while locking exact heights at endpoints, junctions (`orig`), cut boundaries, and bridge abutments.
    if (!isBridge && !deckY && !heightAt && mark !== undefined && mark >= ROAD_MARK_CODE && stations.length >= 3) {
      let runStart = -1
      for (let i = 0; i <= stations.length; i++) {
        const valid = i < stations.length && !stations[i].cut
        if (valid && runStart < 0) runStart = i
        else if (!valid && runStart >= 0) {
          const runLen = i - runStart
          if (runLen >= 3) {
            const rAlong = new Array<number>(runLen)
            const rLocked = new Array<boolean>(runLen)
            for (let k = 0; k < runLen; k++) {
              const idx = runStart + k
              rAlong[k] = stations[idx].along
              rLocked[k] = k === 0 || k === runLen - 1 || stations[idx].orig || deckEnd(idx)
            }
            for (let bi = 0; bi < bands.length; bi++) {
              const yL = new Array<number>(runLen)
              const yR = new Array<number>(runLen)
              const fL = new Array<number>(runLen)
              const fR = new Array<number>(runLen)
              for (let k = 0; k < runLen; k++) {
                const bs = stations[runStart + k].bands[bi]
                yL[k] = bs.yL; yR[k] = bs.yR
                fL[k] = bs.lowL + 0.02; fR[k] = bs.lowR + 0.02
              }
              smoothLockedVerticalProfile(rAlong, yL, rLocked, 0.085, fL)
              smoothLockedVerticalProfile(rAlong, yR, rLocked, 0.085, fR)
              for (let k = 0; k < runLen; k++) {
                const st = stations[runStart + k]
                const bs = st.bands[bi]
                if (rLocked[k]) continue
                bs.yL = yL[k]
                bs.yR = yR[k]
                bs.dropL = Math.max(ROAD_SKIRT_MIN_DROP_M, bs.yL - bs.toeYL)
                bs.dropR = Math.max(ROAD_SKIRT_MIN_DROP_M, bs.yR - bs.toeYR)
                bs.outL = Math.min(0.5, bs.dropL * 0.55)
                bs.outR = Math.min(0.5, bs.dropR * 0.55)
                bs.toeLX = bs.lx + st.px * bs.outL
                bs.toeLZ = bs.lz + st.pz * bs.outL
                bs.toeRX = bs.rx - st.px * bs.outR
                bs.toeRZ = bs.rz - st.pz * bs.outR
              }
            }
          }
          runStart = -1
        }
      }
    }

    // Height-aware RDP along straight OSM segments: drops redundant collinear flat vertices while preserving
    // every 10 m / 16 m sample wherever elevation or skirt depth deviates > 2 cm from a straight chord.
    const keep = new Uint8Array(stations.length)
    keep.fill(1)
    if (emitSkirts) {
      const rdp = (startLo: number, startHi: number) => {
        const stack: [number, number][] = [[startLo, startHi]]
        while (stack.length > 0) {
          const [lo, hi] = stack.pop()!
          if (hi - lo <= 1) continue
          const aSt = stations[lo], bSt = stations[hi]
          const span = bSt.along - aSt.along || 1
          let maxDev = 0
          let split = -1
          for (let m = lo + 1; m < hi; m++) {
            const mSt = stations[m]
            const t = (mSt.along - aSt.along) / span
            let dev = 0
            for (let bi = 0; bi < bands.length; bi++) {
              const ab = aSt.bands[bi], bb = bSt.bands[bi], mb = mSt.bands[bi]
              dev = Math.max(
                dev,
                opts?.endFrames?.size?Math.hypot(mb.lx-(ab.lx+(bb.lx-ab.lx)*t),mb.lz-(ab.lz+(bb.lz-ab.lz)*t)):0,
                opts?.endFrames?.size?Math.hypot(mb.rx-(ab.rx+(bb.rx-ab.rx)*t),mb.rz-(ab.rz+(bb.rz-ab.rz)*t)):0,
                Math.abs(mb.yL - (ab.yL + (bb.yL - ab.yL) * t)),
                Math.abs(mb.yR - (ab.yR + (bb.yR - ab.yR) * t)),
                Math.abs(mb.toeYL - (ab.toeYL + (bb.toeYL - ab.toeYL) * t)),
                Math.abs(mb.toeYR - (ab.toeYR + (bb.toeYR - ab.toeYR) * t))
              )
            }
            const tol = Math.hypot(mSt.cx, mSt.cz) <= ROAD_DETAIL_MAX_M ? ROAD_CHORD_TOL_NEAR_M : ROAD_CHORD_TOL_CORRIDOR_M
            if (dev > maxDev && dev > tol) { maxDev = dev; split = m }
          }
          if (split >= 0) {
            stack.push([split, hi], [lo, split])
          } else {
            for (let m = lo + 1; m < hi; m++) keep[m] = 0
          }
        }
      }
      let segStart = -1
      for (let i = 0; i < stations.length; i++) {
        if (stations[i].cut) { segStart = -1; continue }
        const pinned = stations[i].orig || deckEnd(i)
        const endOfSeg = i === stations.length - 1 || stations[i + 1].cut || pinned
        if (segStart < 0) {
          segStart = i
        } else if (endOfSeg) {
          rdp(segStart, i)
          segStart = pinned && i + 1 < stations.length && !stations[i + 1].cut ? i : -1
        }
      }
    }

    let prev: RibbonStation | null = null
    let prevSkirt: ({ topL: number; toeL: number; topR: number; toeR: number; ln: [number, number, number]; rn: [number, number, number] } | null)[] | null = null
    let prevTop: ({ l: number; r: number; nx: number; ny: number; nz: number } | null)[] | null = null
    for (let i = 0; i < stations.length; i++) {
      const cur = stations[i]
      if (cur.cut) { prev = null; prevSkirt = null; prevTop = null; continue }
      if (!keep[i]) continue
      if (prev) {
        const segLen = Math.hypot(cur.cx - prev.cx, cur.cz - prev.cz) || 1
        const nextSkirt: ({ topL: number; toeL: number; topR: number; toeR: number; ln: [number, number, number]; rn: [number, number, number] } | null)[] = new Array(bands.length).fill(null)
        const nextTop: ({ l: number; r: number; nx: number; ny: number; nz: number } | null)[] = new Array(bands.length).fill(null)
        const roadMark = mark
        for (let bi = 0; bi < bands.length; bi++) {
          const band = bands[bi]
          const mark = band.sidewalkDeck ? undefined : roadMark
          const pb = prev.bands[bi]
          const cb = cur.bands[bi]
          // Real sloped ribbon normal from along-road and across-road finite differences (exact (0,1,0) on flat ground).
          const dAlong = ((cb.yL + cb.yR) - (pb.yL + pb.yR)) * 0.5 / segLen
          const dAcross = ((pb.yL - pb.yR) + (cb.yL - cb.yR)) * 0.5 / (2 * band.half || 1)
          const rnx = dAcross * cur.tz - cur.pz * dAlong
          const rny = cur.pz * cur.tx - cur.px * cur.tz
          const rnz = cur.px * dAlong - dAcross * cur.tx
          let nx = 0, ny = 1, nz = 0
          if (Math.abs(rnx) > 1e-4 || Math.abs(rnz) > 1e-4) {
            const nl = Math.hypot(rnx, rny, rnz) || 1
            const s = rny >= 0 ? 1 / nl : -1 / nl
            nx = rnx * s; ny = rny * s; nz = rnz * s
          }
          const mid = (prev.along + cur.along) / 2
          const plain = plainRuns?.some(([a, b]) => mid >= a && mid < b)
          // Switch to the deck's three-lane pattern in a dash gap. Sampling
          // intermediate lane counts per pixel would kink both shoulder lines.
          const deckPaint = flareEnd !== undefined && totalLen - mid < 16
          const pHalf = deckPaint ? flareEnd : pb.half, cHalf = deckPaint ? flareEnd : cb.half
          // Align dash phase at the deck. A 10 cm span correction keeps the
          // shoulder 45 cm from the edge at the narrow end after quantization.
          const phase = flareEnd ? totalLen : 0
          const pSpan = deckPaint && pb.half < pHalf ? pHalf + 0.1 : pHalf
          const pt = plainRuns || deckPaint ? null : prevTop?.[bi]
          const stopCode = plain ? 1 : mark === ROAD_ZEBRA_CODE ? (band.stopBar === 'full' ? 1 : band.stopBar === 'approach' ? 0.5 : 0) : 0
          const pCol: [number, number, number] = mark === undefined ? band.colour : [Math.min(1, pHalf / 16), band.oneway ? 1 : 0, stopCode]
          const cCol: [number, number, number] = mark === undefined ? band.colour : [Math.min(1, cHalf / 16), band.oneway ? 1 : 0, stopCode]
          const surf = mark === undefined ? SURF_PLAIN : mark
          const pL = pt ? pt.l : mark === undefined ? pushSkirtVert(acc, pb.lx, pb.yL, pb.lz, nx, ny, nz, pCol) : pushVert(acc, pb.lx, pb.yL, pb.lz, nx, ny, nz, pCol, surf, pSpan, prev.along - phase)
          const pR = pt ? pt.r : mark === undefined ? pushSkirtVert(acc, pb.rx, pb.yR, pb.rz, nx, ny, nz, pCol) : pushVert(acc, pb.rx, pb.yR, pb.rz, nx, ny, nz, pCol, surf, -pSpan, prev.along - phase)
          const cL = mark === undefined ? pushSkirtVert(acc, cb.lx, cb.yL, cb.lz, nx, ny, nz, cCol) : pushVert(acc, cb.lx, cb.yL, cb.lz, nx, ny, nz, cCol, surf, cHalf, cur.along - phase)
          const cR = mark === undefined ? pushSkirtVert(acc, cb.rx, cb.yR, cb.rz, nx, ny, nz, cCol) : pushVert(acc, cb.rx, cb.yR, cb.rz, nx, ny, nz, cCol, surf, -cHalf, cur.along - phase)
          upTri(acc, pL, pR, cR)
          upTri(acc, pL, cR, cL)
          nextTop[bi] = { l: cL, r: cR, nx, ny, nz }

          if (emitSkirts && !deckY && (!bands[0].sidewalkDeck || bi === 0)) {
            const elevatedDeck = (prev.deck || cur.deck) && Math.max(prev.dy, cur.dy) >= BRIDGE_PARAPET_MIN_DY_M
            if (elevatedDeck) {
              const segDist = Math.hypot(cur.cx, cur.cz)
              const fullDetail = segDist <= ROAD_DETAIL_MAX_M || Boolean(isRailBridge) || !isBridge
              const pN: [number, number, number] = [cur.px, 0, cur.pz]
              const mN: [number, number, number] = [-cur.px, 0, -cur.pz]
              // Left outer deck fascia + parapet wall
              const lo0 = pushSkirtVert(acc, pb.lx, pb.yL - deckDepth, pb.lz, pN[0], 0, pN[2], concreteCol)
              const lo1 = pushSkirtVert(acc, cb.lx, cb.yL - deckDepth, cb.lz, pN[0], 0, pN[2], concreteCol)
              const lt1 = pushSkirtVert(acc, cb.lx, cb.yL + BRIDGE_PARAPET_H_M, cb.lz, pN[0], 0, pN[2], concreteCol)
              const lt0 = pushSkirtVert(acc, pb.lx, pb.yL + BRIDGE_PARAPET_H_M, pb.lz, pN[0], 0, pN[2], concreteCol)
              opts?.parapets?.push({ faces: [acc.idx.length / 3, acc.idx.length / 3 + 1], a: [pb.lx, pb.yL, pb.lz], b: [cb.lx, cb.yL, cb.lz] })
              orientTri(acc, lo0, lo1, lt1, pN)
              orientTri(acc, lo0, lt1, lt0, pN)
              // Right outer deck fascia + parapet wall
              const ro0 = pushSkirtVert(acc, pb.rx, pb.yR - deckDepth, pb.rz, mN[0], 0, mN[2], concreteCol)
              const ro1 = pushSkirtVert(acc, cb.rx, cb.yR - deckDepth, cb.rz, mN[0], 0, mN[2], concreteCol)
              const rt1 = pushSkirtVert(acc, cb.rx, cb.yR + BRIDGE_PARAPET_H_M, cb.rz, mN[0], 0, mN[2], concreteCol)
              const rt0 = pushSkirtVert(acc, pb.rx, pb.yR + BRIDGE_PARAPET_H_M, pb.rz, mN[0], 0, mN[2], concreteCol)
              opts?.parapets?.push({ faces: [acc.idx.length / 3, acc.idx.length / 3 + 1], a: [pb.rx, pb.yR, pb.rz], b: [cb.rx, cb.yR, cb.rz] })
              orientTri(acc, ro0, rt1, ro1, mN)
              orientTri(acc, ro0, rt0, rt1, mN)
              if (fullDetail) {
                // Left inner parapet face
                const li0 = pushSkirtVert(acc, pb.lx, pb.yL, pb.lz, mN[0], 0, mN[2], concreteCol)
                const li1 = pushSkirtVert(acc, cb.lx, cb.yL, cb.lz, mN[0], 0, mN[2], concreteCol)
                const lit1 = pushSkirtVert(acc, cb.lx, cb.yL + BRIDGE_PARAPET_H_M, cb.lz, mN[0], 0, mN[2], concreteCol)
                const lit0 = pushSkirtVert(acc, pb.lx, pb.yL + BRIDGE_PARAPET_H_M, pb.lz, mN[0], 0, mN[2], concreteCol)
                opts?.parapets?.push({ faces: [acc.idx.length / 3, acc.idx.length / 3 + 1], a: [pb.lx, pb.yL, pb.lz], b: [cb.lx, cb.yL, cb.lz] })
                orientTri(acc, li0, lit1, li1, mN)
                orientTri(acc, li0, lit0, lit1, mN)
                // Right inner parapet face
                const ri0 = pushSkirtVert(acc, pb.rx, pb.yR, pb.rz, pN[0], 0, pN[2], concreteCol)
                const ri1 = pushSkirtVert(acc, cb.rx, cb.yR, cb.rz, pN[0], 0, pN[2], concreteCol)
                const rit1 = pushSkirtVert(acc, cb.rx, cb.yR + BRIDGE_PARAPET_H_M, cb.rz, pN[0], 0, pN[2], concreteCol)
                const rit0 = pushSkirtVert(acc, pb.rx, pb.yR + BRIDGE_PARAPET_H_M, pb.rz, pN[0], 0, pN[2], concreteCol)
                opts?.parapets?.push({ faces: [acc.idx.length / 3, acc.idx.length / 3 + 1], a: [pb.rx, pb.yR, pb.rz], b: [cb.rx, cb.yR, cb.rz] })
                orientTri(acc, ri0, ri1, rit1, pN)
                orientTri(acc, ri0, rit1, rit0, pN)
                // Deck underside soffit (visible from train passing beneath overpass)
                const sL0 = pushSkirtVert(acc, pb.lx, pb.yL - deckDepth, pb.lz, 0, -1, 0, soffitCol)
                const sR0 = pushSkirtVert(acc, pb.rx, pb.yR - deckDepth, pb.rz, 0, -1, 0, soffitCol)
                const sR1 = pushSkirtVert(acc, cb.rx, cb.yR - deckDepth, cb.rz, 0, -1, 0, soffitCol)
                const sL1 = pushSkirtVert(acc, cb.lx, cb.yL - deckDepth, cb.lz, 0, -1, 0, soffitCol)
                orientTri(acc, sL0, sR1, sR0, [0, -1, 0])
                orientTri(acc, sL0, sL1, sR1, [0, -1, 0])
              }
            } else {
              if (floorAt && !isBridge && Math.min(prev.dy, cur.dy) > RAMP_RAIL_MIN_M) {
                opts?.rampSides?.push({ a: [pb.lx, pb.lz], b: [cb.lx, cb.lz], y: [pb.yL, cb.yL] }, { a: [pb.rx, pb.rz], b: [cb.rx, cb.rz], y: [pb.yR, cb.yR] })
              }
              const sideCol = floorAt && Math.min(prev.dy, cur.dy) > CUTTING_FILL_MIN_M ? rgb(CUTTING_WALL_COLOUR) : skirtCol
              const dist = Math.hypot(cur.cx, cur.cz)
              const minGap = dist <= 600 ? ROAD_SKIRT_GAP_NEAR_M : ROAD_SKIRT_GAP_OUTER_M
              const needL = Math.max(pb.yL - pb.lowL, cb.yL - cb.lowL) > band.lift + minGap
              const needR = Math.max(pb.yR - pb.lowR, cb.yR - cb.lowR) > band.lift + minGap
              const walled = !floorAt && Math.max(prev.dy, cur.dy) > STREET_WALL_MIN_M
              const side = (x: number, y: number, z: number, n: [number, number, number], at: number, foot: number) => walled
                ? pushVert(acc, x, y, z, ...n, rgb(STREET_WALL_COLOUR), EDGE_STONE_CODE, at, y - foot)
                : pushSkirtVert(acc, x, y, z, ...n, sideCol)
              const ps = prevSkirt?.[bi]
              if (needL) {
                const lDrop = (pb.dropL + cb.dropL) * 0.5
                const lOut = (pb.outL + cb.outL) * 0.5
                const lnl = Math.hypot(cur.px * lDrop, lOut, cur.pz * lDrop) || 1
                const ln: [number, number, number] = [(cur.px * lDrop) / lnl, lOut / lnl, (cur.pz * lDrop) / lnl]
                const shareL = Boolean(ps && ps.topL >= 0 && ps.ln[0] * ln[0] + ps.ln[1] * ln[1] + ps.ln[2] * ln[2] > 0.995)
                const lp0 = shareL ? ps!.topL : side(pb.lx, pb.yL, pb.lz, ln, prev.along, pb.toeYL)
                const lb0 = shareL ? ps!.toeL : side(pb.toeLX, pb.toeYL, pb.toeLZ, ln, prev.along, pb.toeYL)
                const lp1 = side(cb.lx, cb.yL, cb.lz, ln, cur.along, cb.toeYL)
                const lb1 = side(cb.toeLX, cb.toeYL, cb.toeLZ, ln, cur.along, cb.toeYL)
                orientTri(acc, lp0, lp1, lb1, ln)
                orientTri(acc, lp0, lb1, lb0, ln)
                nextSkirt[bi] = { topL: lp1, toeL: lb1, topR: -1, toeR: -1, ln, rn: [0, 1, 0] }
              }
              if (needR) {
                const rDrop = (pb.dropR + cb.dropR) * 0.5
                const rOut = (pb.outR + cb.outR) * 0.5
                const rnl = Math.hypot(cur.px * rDrop, rOut, cur.pz * rDrop) || 1
                const rn: [number, number, number] = [(-cur.px * rDrop) / rnl, rOut / rnl, (-cur.pz * rDrop) / rnl]
                const shareR = Boolean(ps && ps.topR >= 0 && ps.rn[0] * rn[0] + ps.rn[1] * rn[1] + ps.rn[2] * rn[2] > 0.995)
                const rp0 = shareR ? ps!.topR : side(pb.rx, pb.yR, pb.rz, rn, prev.along, pb.toeYR)
                const rb0 = shareR ? ps!.toeR : side(pb.toeRX, pb.toeYR, pb.toeRZ, rn, prev.along, pb.toeYR)
                const rp1 = side(cb.rx, cb.yR, cb.rz, rn, cur.along, cb.toeYR)
                const rb1 = side(cb.toeRX, cb.toeYR, cb.toeRZ, rn, cur.along, cb.toeYR)
                orientTri(acc, rp0, rb0, rb1, rn)
                orientTri(acc, rp0, rb1, rp1, rn)
                const curEntry = nextSkirt[bi]
                if (curEntry) {
                  curEntry.topR = rp1
                  curEntry.toeR = rb1
                  curEntry.rn = rn
                } else {
                  nextSkirt[bi] = { topL: -1, toeL: -1, topR: rp1, toeR: rb1, ln: [0, 1, 0], rn }
                }
              }
            }
          }
        }
        prevTop = nextTop
        prevSkirt = nextSkirt
      }
      prev = cur
    }

    if (floorAt) {
      const carried = (i: number) => i > 0 && i < stations.length && !stations[i - 1].cut && !stations[i].cut && (stations[i - 1].deck || stations[i].deck)
      for (let i = 0; i < stations.length; i++) {
        const st = stations[i], b = st.bands[0]
        if (!b || st.over || st.dy < CUTTING_FILL_MIN_M || carried(i) === carried(i + 1)) continue
        const out = carried(i + 1) ? 1 : -1
        const n: [number, number, number] = [st.tx * out, 0, st.tz * out]
        const v = [[b.lx, b.lowL - 0.5, b.lz], [b.rx, b.lowR - 0.5, b.rz], [b.rx, b.yR, b.rz], [b.lx, b.yL, b.lz]].map(([x, y, z]) => pushSkirtVert(acc, x, y, z, n[0], 0, n[2], rgb(CUTTING_WALL_COLOUR)))
        orientTri(acc, v[0], v[1], v[2], n)
        orientTri(acc, v[0], v[2], v[3], n)
      }
    }

    const onTrack = (x: number, z: number): boolean => opts?.overTrack?.(x, z) === true || opts?.pierBlocked?.(x, z) === true || besideRails(placer, ex, x, z)
    const abutmentOnTrack = (x: number, z: number): boolean => opts?.overTrack?.(x, z) === true || besideRails(placer, ex, x, z, true)
    const pierFootprintOnTrack = (cx: number, cz: number, tx: number, tz: number, half: number): boolean => {
      const px = -tz, pz = tx
      return onTrack(cx, cz) ||
        onTrack(cx - tx * half - px * half, cz - tz * half - pz * half) ||
        onTrack(cx + tx * half - px * half, cz + tz * half - pz * half) ||
        onTrack(cx + tx * half + px * half, cz + tz * half + pz * half) ||
        onTrack(cx - tx * half + px * half, cz - tz * half + pz * half)
    }
    if (emitSkirts && isBridge && !floorAt) {
      const high = (st: RibbonStation | undefined) => st !== undefined && !st.cut && st.dy >= BRIDGE_PARAPET_MIN_DY_M
      for (const [i, inward, runsOn] of [[0, 1, joined?.[0]], [stations.length - 1, -1, joined?.[1]]] as const) {
        const st = stations[i], b = st.bands[0]
        if (runsOn || !b || !high(st)) continue
        const x = st.cx + st.tx * inward * ABUTMENT_LEN_M * 0.5, z = st.cz + st.tz * inward * ABUTMENT_LEN_M * 0.5
        if ([-1, -0.5, 0, 0.5, 1].some((q) => [-1, 0, 1].some((u) => abutmentOnTrack(x + st.px * q * (bands[0].half + 0.4) + st.tx * u, z + st.pz * q * (bands[0].half + 0.4) + st.tz * u)))) continue
        const foot = Math.min(b.lowL, b.lowR) - ABUTMENT_FOOT_M, half = bands[0].half, top = Math.min(b.yL, b.yR)
        box(acc, x, z, st.tx, st.tz, ABUTMENT_LEN_M / 2, half + 0.3, foot, top - 0.08, rgb(STREET_WALL_COLOUR), EDGE_STONE_CODE)
        for (const q of [-1, 1]) box(acc, x + st.px * q * (half + 0.12), z + st.pz * q * (half + 0.12), st.tx, st.tz, ABUTMENT_LEN_M / 2, 0.24, foot, Math.max(b.yL, b.yR) + BRIDGE_PARAPET_H_M + 0.12, rgb(STREET_WALL_COLOUR), EDGE_STONE_CODE)
      }
    }

    // Emit periodic concrete piers along elevated bridge spans (near zone + rail overpasses), kept clear of rails.
    if (emitSkirts && isBridge && dyAt && !floorAt) {
      let nextPierS = BRIDGE_PIER_STEP_M * 0.5
      for (const st of stations) {
        if (st.cut || st.dy < BRIDGE_PIER_MIN_DY_M || st.along < nextPierS) continue
        if (!isRailBridge && Math.hypot(st.cx, st.cz) > ROAD_DETAIL_MAX_M) continue
        nextPierS = st.along + BRIDGE_PIER_STEP_M
        if (!opts?.supports && pierFootprintOnTrack(st.cx, st.cz, st.tx, st.tz, BRIDGE_PIER_HALF_M)) continue
        if (!opts?.supports && opts?.pierExcludeBoxes?.length) {
          const pa = placer.fx * st.cx + placer.fz * st.cz, pl = placer.lx * st.cx + placer.lz * st.cz
          if (opts.pierExcludeBoxes.some((b) => pa >= b.along0 && pa <= b.along1 && pl >= b.left0 && pl <= b.left1)) continue
        }
        const b0 = st.bands[0]
        if (!b0) continue
        const gC = placer.ground(st.cx, st.cz)
        const deckBot = (b0.yL + b0.yR) * 0.5 - deckDepth + 0.05
        if (opts?.supports) {
          const candidates:import('./roadSupportLayout').RoadSupport[] = []
          const atDistance=function*(distances:Iterable<number>) {
          for (const ds of distances) {
            const at = st.along + ds
            if (at < 0 || at > totalLen) continue
            const j = stations.findIndex(p => p.along >= at), a = stations[Math.max(0,j-1)], b = stations[Math.max(0,j)]
            if (!a?.bands[0] || !b?.bands[0] || a.cut || b.cut) continue
            const t = (at-a.along)/(b.along-a.along || 1)
            const sideRoom = Math.max(0,bands[0].half-1)
            for (const dl of [0, ...Array.from({length:Math.floor(sideRoom/1.5)},(_,k)=>1.5*(k+1)).flatMap(v=>[v,-v]), sideRoom, -sideRoom]) {
              const x = a.cx+(b.cx-a.cx)*t+st.px*dl, z=a.cz+(b.cz-a.cz)*t+st.pz*dl
              const topA=(a.bands[0].yL+a.bands[0].yR)*.5, topB=(b.bands[0].yL+b.bands[0].yR)*.5
              let foot:number|undefined
              yield {x,z,ux:st.tx,uz:st.tz,half:BRIDGE_PIER_HALF_M,get foot(){return foot??=placer.ground(x,z).low-.5},head:topA+(topB-topA)*t-deckDepth+.05,depth:deckDepth-.05}
            }
          }
          }
          candidates.push(...atDistance([0,2,-2,4,-4,6,-6,8,-8,10,-10,12,-12,14,-14,16,-16,18,-18,20,-20,22,-22,24,-24,26,-26,28,-28,30,-30]))
          // Search the same supported span continuously enough to find a
          // narrow clearance window between the original coarse stations.
          const refined=function*(){for(let i=1;i<=300;i++)if(i%20) {yield i/10;yield -i/10}}
          opts.supports.push({ candidates, refineCandidates:()=>atDistance(refined()), colour: concreteCol })
        } else {
          const hitRoad = opts?.lowerRoadAt?.(st.cx, st.cz, BRIDGE_PIER_HALF_M)
          if (hitRoad) {
            // Convert a lane-intruding pier into a straddle bent with outer columns past both kerbs.
            const clearH = deckBot - hitRoad.y
            const nx = -hitRoad.tz, nz = hitRoad.tx
            const off = hitRoad.half + BRIDGE_PIER_HALF_M + 0.9
            const lx = hitRoad.cx - nx * off, lz = hitRoad.cz - nz * off
            const rx = hitRoad.cx + nx * off, rz = hitRoad.cz + nz * off
            if (
              clearH >= 4.6 &&
              !pierFootprintOnTrack(lx, lz, hitRoad.tx, hitRoad.tz, BRIDGE_PIER_HALF_M) &&
              !pierFootprintOnTrack(rx, rz, hitRoad.tx, hitRoad.tz, BRIDGE_PIER_HALF_M)
            ) {
              const gL = placer.ground(lx, lz), gR = placer.ground(rx, rz)
              const capBot = deckBot - 0.85
              emitBridgePier(acc, lx, lz, hitRoad.tx, hitRoad.tz, BRIDGE_PIER_HALF_M, gL.low - 0.5, capBot + 0.06, concreteCol)
              emitBridgePier(acc, rx, rz, hitRoad.tx, hitRoad.tz, BRIDGE_PIER_HALF_M, gR.low - 0.5, capBot + 0.06, concreteCol)
              box(acc, hitRoad.cx, hitRoad.cz, nx, nz, off + BRIDGE_PIER_HALF_M + 0.25, BRIDGE_PIER_HALF_M + 0.12, capBot, deckBot + 0.05, concreteCol, SURF_PLAIN)
            }
          } else {
            emitBridgePier(acc, st.cx, st.cz, st.tx, st.tz, BRIDGE_PIER_HALF_M, gC.low - 0.5, deckBot, concreteCol)
          }
        }
      }
    }
    if(edge!==undefined) formCrossingPavement(acc,pavingStart,opts?.levelCrossings?.filter(c=>c.edges.includes(edge))??[],ROAD_MARK_CODE)
  }
}

/** Emits triangle `(i0, i1, i2)` oriented to face outward along `n`. */
export function orientTri(acc: Acc, i0: number, i1: number, i2: number, n: [number, number, number]): void {
  const p = acc.pos
  const e1x = p[i1 * 3] - p[i0 * 3], e1y = p[i1 * 3 + 1] - p[i0 * 3 + 1], e1z = p[i1 * 3 + 2] - p[i0 * 3 + 2]
  const e2x = p[i2 * 3] - p[i0 * 3], e2y = p[i2 * 3 + 1] - p[i0 * 3 + 1], e2z = p[i2 * 3 + 2] - p[i0 * 3 + 2]
  const cx = e1y * e2z - e1z * e2y, cy = e1z * e2x - e1x * e2z, cz = e1x * e2y - e1y * e2x
  if (cx * n[0] + cy * n[1] + cz * n[2] >= 0) acc.idx.push(i0, i1, i2)
  else acc.idx.push(i0, i2, i1)
}

const ASPHALT = 0x3b3d40

/** Tint alpha code of a marked street vertex: ROAD_MARK_CODE + OSM road class; the road material draws its markings. */
export const ROAD_MARK_CODE = 16
/** Tint alpha code of a zebra crossing strip. */
export const ROAD_ZEBRA_CODE = 15
const ALPINE_OPEN_STATIONS = new Set(['zurich-hb', 'sargans', 'innsbruck-hbf', 'salzburg-hbf'])
const ZEBRA_CLASS_MAX = 6
/** Crossings only where a street of this class or busier meets another (tertiary and up). */
const ZEBRA_MAJOR_MAX = 4
const ZEBRA_LEN_M = 3.2
/** Total crossing ribbon length when paired with a stop bar (0..3.2 m zebra, 3.2..4.15 m gap, 4.15..4.70 m stop line). */
const ZEBRA_STOP_TOTAL_M = 4.75
const ZEBRA_MIN_EDGE_LEN_M = 3.8

/** Road ends and inner points shared by two or more kit roads (OSM junction nodes), keyed by decimetre position. */
export function roadJunctions(kit: StationKitData): Map<string, number[]> {
  const at = new Map<string, number[]>()
  kit.roads.forEach((row, r) => {
    const { coordOffset } = decodeKitRoad(row)
    for (let i = coordOffset; i + 1 < row.length; i += 2) {
      const key = `${row[i]},${row[i + 1]}`
      const list = at.get(key)
      if (!list) at.set(key, [r])
      else if (list[list.length - 1] !== r) list.push(r)
    }
  })
  for (const [k, list] of at) if (list.length < 2) at.delete(k)
  return at
}

/** Oriented rectangle describing a crosswalk (+ optional stop bar) strip in 2D metres. */
export interface CrosswalkBox {
  mx: number
  my: number
  ux: number
  uy: number
  halfLen: number
  halfW: number
}

/**
 * Exact 2D Separating Axis Theorem overlap check between two crosswalk ribbons of arbitrary angle.
 * Positive `padM` expands both boxes slightly so strips never kiss or flicker at acute corners.
 */
export function crosswalkBoxesOverlap(a: CrosswalkBox, b: CrosswalkBox, padM = 0.25): boolean {
  const dx = b.mx - a.mx
  const dy = b.my - a.my
  const axes: readonly [number, number][] = [
    [a.ux, a.uy],
    [-a.uy, a.ux],
    [b.ux, b.uy],
    [-b.uy, b.ux]
  ]
  for (let i = 0; i < 4; i++) {
    const ax = axes[i][0]
    const ay = axes[i][1]
    const dist = Math.abs(dx * ax + dy * ay)
    const rA =
      Math.abs((a.ux * ax + a.uy * ay) * (a.halfLen + padM)) +
      Math.abs((-a.uy * ax + a.ux * ay) * (a.halfW + padM))
    const rB =
      Math.abs((b.ux * ax + b.uy * ay) * (b.halfLen + padM)) +
      Math.abs((-b.uy * ax + b.ux * ay) * (b.halfW + padM))
    if (dist > rA + rB) return false
  }
  return true
}

/**
 * Computes the setback distance from a junction centre along an arm so a perpendicular crosswalk
 * clears an intersecting road arm even at acute angles (`otherHalfM / sin(θ) + selfHalfM * |cot(θ)|`).
 * Clamped to avoid pushing crosswalks unreasonably far down near-parallel merges.
 */
export function acuteArmSetbackM(otherHalfM: number, selfHalfM: number, absCosAngle: number): number {
  if (absCosAngle <= 0.25) return otherHalfM + 1.5
  const clampedCos = Math.min(0.88, absCosAngle)
  const sinA = Math.sqrt(Math.max(0.05, 1 - clampedCos * clampedCos))
  const oblique = otherHalfM / sinA + (selfHalfM * clampedCos) / sinA + 1.0
  return Math.min(oblique, otherHalfM + selfHalfM + 12.0)
}

/**
 * Endpoint-locked vertical profile smoother + grade-rate clamp for non-bridge terrain roads.
 * Removes high-frequency DEM/triangle sawtooth while keeping exact heights at `locked` vertices
 * (junctions, level crossings, bridge abutments, cut boundaries).
 */
export function smoothLockedVerticalProfile(
  along: readonly number[],
  y: number[],
  locked: readonly boolean[],
  maxGrade = 0.085,
  floorY?: readonly number[],
  notch?: { reachM: number; raiseM: number }
): void {
  const n = y.length
  if (n < 3) return
  const orig = y.slice()
  const tmp = y.slice()
  // 4 passes of arc-length weighted Laplacian smoothing on free interior vertices only.
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 1; i < n - 1; i++) {
      if (locked[i]) {
        tmp[i] = orig[i]
        continue
      }
      const dPrev = Math.max(0.1, along[i] - along[i - 1])
      const dNext = Math.max(0.1, along[i + 1] - along[i])
      const interp = (y[i - 1] * dNext + y[i + 1] * dPrev) / (dPrev + dNext)
      let next = y[i] * 0.35 + interp * 0.65
      if (floorY && Number.isFinite(floorY[i]) && next < floorY[i]) next = floorY[i]
      tmp[i] = next
    }
    for (let i = 1; i < n - 1; i++) y[i] = tmp[i]
  }
  // Bilateral grade-rate clamp against locked endpoints so no single vertex spikes above maxGrade.
  if (maxGrade > 0) {
    const fwd = y.slice()
    const bwd = y.slice()
    for (let i = 1; i < n; i++) {
      if (locked[i]) {
        fwd[i] = orig[i]
        continue
      }
      const maxStep = Math.max(0.01, (along[i] - along[i - 1]) * maxGrade)
      fwd[i] = Math.max(fwd[i - 1] - maxStep, Math.min(fwd[i - 1] + maxStep, fwd[i]))
    }
    for (let i = n - 2; i >= 0; i--) {
      if (locked[i]) {
        bwd[i] = orig[i]
        continue
      }
      const maxStep = Math.max(0.01, (along[i + 1] - along[i]) * maxGrade)
      bwd[i] = Math.max(bwd[i + 1] - maxStep, Math.min(bwd[i + 1] + maxStep, bwd[i]))
    }
    // Distinguish a sustained hillside from a local trench, cliff or
    // abutment. A step steeper than a 1:1.4 bank breaks continuity.
    // Keep local notch treatment where the two approach zones overlap.
    // On a longer climb the bilateral average can lift the low end by half
    // the excess rise. Above the fill limit preserve the eased bank.
    let end = 0, hillside = false
    for (let i = 1; i < n - 1; i++) {
      if (locked[i]) continue
      if (floorY && notch && i >= end) {
        const start = i - 1
        end = start
        let continuous = true, bank = start, sustained = false
        // A flat summit or a second bank can hide a long climb in the
        // endpoint average. Measure the extra fill the grade clamp itself
        // would introduce, relative to the already eased road.
        let fill = 0, steepest = 0
        do {
          end++
          const run = along[end] - along[end - 1]
          fill = Math.max(fill, (fwd[end] + bwd[end]) * 0.5 - y[end])
          steepest = Math.max(steepest, Math.abs(y[end] - y[end - 1]) / run)
          // A cliff ends this climb, but cannot veto a separate sustained
          // bank between the same locks. Never count the step as bank rise.
          const step = floorY[end] - floorY[end - 1]
          const cliff = Math.abs(step) > 0.7 * run
          if (cliff) continuous = false
          if (cliff || Math.abs(step) <= maxGrade * run) bank = end
          else {
            if (step * (floorY[end - 1] - floorY[bank]) < 0) bank = end - 1
            const distance = along[end] - along[bank]
            const bankExcess = Math.abs(floorY[end] - floorY[bank]) - maxGrade * distance
            if (distance > 2 * notch.reachM && bankExcess > 2 * notch.raiseM) sustained = true
          }
        } while (end < n - 1 && !locked[end])
        const rise = Math.abs(floorY[end] - floorY[start])
        const length = along[end] - along[start]
        const excess = rise - maxGrade * length
        // Allow one notch of rise over an approach in addition to the
        // ordinary grade. Leave short trenches and cliff faces alone.
        const localClimb = fill > notch.raiseM / 2 && steepest <= maxGrade + notch.raiseM / notch.reachM
        // A discontinuous span also needs a net climb beyond the grade
        // budget. A bank beside a deep notch on a level road is not enough.
        const mixedClimb = sustained && excess > 0 && fill > notch.raiseM
        hillside = length > 2 * notch.reachM && Number.isFinite(excess) &&
          (continuous ? excess * 0.5 > notch.raiseM || localClimb : mixedClimb)
      }
      let next = (fwd[i] + bwd[i]) * 0.5
      if (floorY && Number.isFinite(floorY[i])) {
        if (hillside) next = Math.min(next, y[i])
        next = Math.max(floorY[i], next)
      }
      y[i] = next
    }
  }
}

/** Paint setbacks for streets without a compiled junction polygon. Split at
 * each stop so the baked zero spans of plain asphalt never skew a lane. */
export function junctionPaintGaps<T extends { pts: readonly (readonly number[])[] }>(
  roads: T[], halfWidth: (road: T) => number
): Map<T, [number, number][]> {
  type Arm = { road: T; at: number; sign: number; x: number; z: number }
  const nodes = new Map<string, Arm[]>(), gaps = new Map<T, [number, number][]>()
  for (const road of roads) {
    let at = 0
    road.pts.forEach(([x, z], i, pts) => {
      if (i) at += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1])
      const key = Math.round(x * 10) + ',' + Math.round(z * 10)
      const arms = nodes.get(key) ?? []
      for (const sign of [-1, 1]) {
        const p = pts[i + sign]
        if (!p) continue
        const d = Math.hypot(p[0] - x, p[1] - z)
        if (d > 0.1) arms.push({ road, at, sign, x: (p[0] - x) / d, z: (p[1] - z) / d })
      }
      nodes.set(key, arms)
    })
  }
  for (const arms of nodes.values()) {
    if (arms.length < 3) continue
    for (const a of arms) {
      let reach = 0
      for (const b of arms) {
        const cos = a.x * b.x + a.z * b.z
        if (a.road === b.road || cos < -0.92) continue
        reach = Math.max(reach, acuteArmSetbackM(halfWidth(b.road), halfWidth(a.road), Math.abs(cos)))
      }
      if (!reach) continue
      const runs = gaps.get(a.road) ?? []
      runs.push(a.sign > 0 ? [a.at, a.at + reach] : [a.at - reach, a.at])
      gaps.set(a.road, runs)
    }
  }
  return gaps
}

/** Zebra strips + stop lines on each street arm at a junction with a busier street, set back cleanly outside acute-angle aprons. */
const ZEBRA_DEDUPE_IDS = new Set([
  'boston-south',
  'quebec-city',
  'waterville-me',
  'saint-georges-qc',
  'jackman-me',
  'chicago-union',
  'galesburg',
  'osceola',
  'omaha',
  'lincoln-ne',
  'hastings-ne',
  'mccook',
  'fort-morgan'
])

const ZEPHYR_ZEBRA_DEDUPE_IDS = new Set([
  'chicago-union',
  'galesburg',
  'osceola',
  'omaha',
  'lincoln-ne',
  'hastings-ne',
  'mccook',
  'fort-morgan'
])

function sameArmCloseCrosswalk(a: CrosswalkBox, b: CrosswalkBox, maxDistM = 15): boolean {
  const dx = b.mx - a.mx, dy = b.my - a.my
  const parallel = Math.abs(a.ux * b.ux + a.uy * b.uy) > 0.96
  const sameArm = Math.abs(dx * a.uy - dy * a.ux) < Math.min(a.halfW, b.halfW)
  return parallel && sameArm && Math.hypot(dx, dy) < maxDistM
}

export function crossingPaths(kit: StationKitData, junctions: Map<string, number[]>): RibbonPath[] {
  interface Candidate extends CrosswalkBox {
    cls: number
    path: RibbonPath
  }
  const candidates: Candidate[] = []
  const decoded = kit.roads.map(decodeKitRoad)
  for (const [key, rows] of junctions) {
    const usable = rows.filter((r) => decoded[r].cls <= ZEBRA_CLASS_MAX && !decoded[r].bridge && decoded[r].layer === 0)
    if (usable.length < 2 || !usable.some((r) => decoded[r].cls <= ZEBRA_MAJOR_MAX)) continue
    const [jx, jy] = key.split(',').map((v) => Number(v) / 10)

    // Precompute outgoing arm unit vectors for oblique/acute setback calculation.
    const arms: { r: number; ux: number; uy: number; half: number }[] = []
    for (const r of usable) {
      const dec = decoded[r]
      const pts = outlineFromFlat(kit.roads[r], dec.coordOffset, 0.1)
      for (let i = 0; i < pts.length; i++) {
        if (Math.abs(pts[i][0] - jx) > 0.05 || Math.abs(pts[i][1] - jy) > 0.05) continue
        for (const k of [i - 1, i + 1]) {
          if (k < 0 || k >= pts.length) continue
          const dx = pts[k][0] - jx, dy = pts[k][1] - jy
          const len = Math.hypot(dx, dy)
          if (len > 0.1) arms.push({ r, ux: dx / len, uy: dy / len, half: dec.halfWidthM })
        }
      }
    }

    // The Penn survey splits Ninth at a width change 20 m north of
    // W 33rd. A through street with two arms has no side to cross here.
    if (kit.id === 'new-york-penn' && arms.length === 2 && jx > -445 && jx < -145 && Math.abs(jy) < 115 &&
        arms[0].ux * arms[1].ux + arms[0].uy * arms[1].uy < -0.96) continue
    for (const r of usable) {
      const row = kit.roads[r]
      const dec = decoded[r]
      const half = dec.halfWidthM
      const ribbonHalf = Math.max(0.5, half - 0.3)
      const pts = outlineFromFlat(row, dec.coordOffset, 0.1)
      for (let i = 0; i < pts.length; i++) {
        if (Math.abs(pts[i][0] - jx) > 0.05 || Math.abs(pts[i][1] - jy) > 0.05) continue
        for (const k of [i - 1, i + 1]) {
          if (k < 0 || k >= pts.length) continue
          const dx = pts[k][0] - jx, dy = pts[k][1] - jy
          const len = Math.hypot(dx, dy)
          if (len < 0.1) continue
          const ux = dx / len, uy = dy / len
          let s0 = 0
          for (const other of arms) {
            if (other.r === r) continue
            const absCos = Math.abs(other.ux * ux + other.uy * uy)
            // Ignore opposite through-arm of the same street continuation.
            if (absCos > 0.92 && other.ux * ux + other.uy * uy < 0) continue
            s0 = Math.max(s0, acuteArmSetbackM(other.half, half, absCos))
          }
          if (s0 <= 0) {
            const otherHalf = Math.max(...usable.filter((o) => o !== r).map((o) => decoded[o].halfWidthM))
            s0 = otherHalf + 1.5
          }
          if (len < s0 + ZEBRA_LEN_M + 2) continue
          const approaching = !dec.oneway || k === i - 1
          const farKey = `${Math.round(pts[k][0] * 10)},${Math.round(pts[k][1] * 10)}`
          const farIsJunc = junctions.has(farKey)
          const minStopLen = farIsJunc ? 2 * (s0 + ZEBRA_STOP_TOTAL_M) + 2 : s0 + ZEBRA_STOP_TOTAL_M + 2
          const hasStop = approaching && len >= minStopLen
          const stripLen = hasStop ? ZEBRA_STOP_TOTAL_M : ZEBRA_LEN_M
          const stopBar: RibbonBand['stopBar'] = hasStop ? (dec.oneway ? 'full' : 'approach') : undefined
          candidates.push({
            cls: dec.cls,
            mx: jx + ux * (s0 + stripLen * 0.5),
            my: jy + uy * (s0 + stripLen * 0.5),
            ux,
            uy,
            halfLen: stripLen * 0.5,
            halfW: ribbonHalf,
            path: {
              pts: [[jx + ux * s0, jy + uy * s0], [jx + ux * (s0 + stripLen), jy + uy * (s0 + stripLen)]],
              bands: [{ half: ribbonHalf, colour: [1, 1, 1], lift: ROAD_LIFT_MAX_M + 0.008, oneway: dec.oneway, stopBar }],
              mark: ROAD_ZEBRA_CODE
            }
          })
        }
      }
    }
  }
  // Keep higher-class / wider street crosswalks when acute corners or short stubs collide.
  candidates.sort((a, b) => a.cls - b.cls || b.halfW - a.halfW)
  const kept: Candidate[] = []
  for (const cand of candidates) {
    if (kept.some(e => {
      // A short link can put a second zebra directly behind the
      // first, or a few isolated bars beside the wider crossing.
      if (ZEBRA_DEDUPE_IDS.has(kit.id) || ALPINE_OPEN_STATIONS.has(kit.id)) {
        if (sameArmCloseCrosswalk(e, cand, 15)) return true
        if (cand.halfW < 2 && crosswalkBoxesOverlap(e, cand, 3)) return true
      }
      return crosswalkBoxesOverlap(e, cand, 0.5)
    })) continue
    kept.push(cand)
  }
  return kept.map((c) => c.path)
}

function polylineLen2D(pts: [number, number][]): number {
  let len = 0
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return len
}

/** Pinned Douglas-Peucker simplification keeping both endpoints fixed (for outer roads > 600 m). */
function simplifyPolyline2DPinned(pts: [number, number][], tolM: number): [number, number][] {
  if (pts.length <= 2 || tolM <= 0) return pts
  const keep = new Uint8Array(pts.length)
  keep[0] = 1
  keep[pts.length - 1] = 1
  const stack: [number, number][] = [[0, pts.length - 1]]
  while (stack.length > 0) {
    const [lo, hi] = stack.pop()!
    if (hi - lo <= 1) continue
    const [ax, ay] = pts[lo], [bx, by] = pts[hi]
    const dx = bx - ax, dy = by - ay
    const l2 = dx * dx + dy * dy
    let worst = -1, split = -1
    for (let i = lo + 1; i < hi; i++) {
      const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / l2)) : 0
      const d = Math.hypot(pts[i][0] - ax - dx * t, pts[i][1] - ay - dy * t)
      if (d > worst) { worst = d; split = i }
    }
    if (worst > tolM && split > lo && split < hi) {
      keep[split] = 1
      stack.push([split, hi], [lo, split])
    }
  }
  const out: [number, number][] = []
  for (let i = 0; i < pts.length; i++) if (keep[i]) out.push(pts[i])
  return out
}

/** Remove redundant collinear points from outer junctions without changing ribbon attachment boundaries. */
function simplifyOuterJunctionPoly(poly: [number, number][], maxVerts = 4): [number, number][] {
  if (poly.length <= maxVerts) return poly
  const ring = poly.slice()
  while (ring.length > maxVerts) {
    let bestI = -1
    let bestArea = Infinity
    const n = ring.length
    for (let i = 0; i < n; i++) {
      const p0 = ring[(i + n - 1) % n]
      const p1 = ring[i]
      const p2 = ring[(i + 1) % n]
      const area = Math.abs((p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0])) * 0.5
      const between = (p1[0] - p0[0]) * (p1[0] - p2[0]) + (p1[1] - p0[1]) * (p1[1] - p2[1])
      if (area <= 1e-6 && between <= 0 && area < bestArea) { bestArea = area; bestI = i }
    }
    // The vertex target never takes precedence over the original fill and its road-end connections.
    if (bestI < 0) break
    ring.splice(bestI, 1)
  }
  return ring
}

/** Clips a polyline to sub-polylines lying at or beyond `minRadiusM` (for corridor roads beyond 2 km roadGraph). */
function clipPolylineOutsideRadius(pts: [number, number][], minRadiusM: number): [number, number][][] {
  if (pts.length < 2) return []
  const r2 = minRadiusM * minRadiusM
  let anyOutside = false
  let anyInside = false
  for (const [a, l] of pts) {
    if (a * a + l * l > r2) anyOutside = true
    else anyInside = true
  }
  if (!anyOutside) return []
  if (!anyInside) return [pts]

  const out: [number, number][][] = []
  let cur: [number, number][] = []
  const circleCross = (p0: [number, number], p1: [number, number]): number[] => {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1]
    const a = dx * dx + dy * dy
    if (a < 1e-9) return []
    const b = 2 * (p0[0] * dx + p0[1] * dy)
    const c = p0[0] * p0[0] + p0[1] * p0[1] - r2
    const disc = b * b - 4 * a * c
    if (disc < 0) return []
    const s = Math.sqrt(disc)
    const ts: number[] = []
    for (const t of [(-b - s) / (2 * a), (-b + s) / (2 * a)]) {
      if (t > 1e-5 && t < 1 - 1e-5) ts.push(t)
    }
    ts.sort((u, v) => u - v)
    return ts
  }

  for (let i = 0; i + 1 < pts.length; i++) {
    const p0 = pts[i], p1 = pts[i + 1]
    const ts = [0, ...circleCross(p0, p1), 1]
    for (let k = 0; k + 1 < ts.length; k++) {
      const tm = (ts[k] + ts[k + 1]) * 0.5
      const mx = p0[0] + (p1[0] - p0[0]) * tm, my = p0[1] + (p1[1] - p0[1]) * tm
      if (mx * mx + my * my >= r2) {
        const q0: [number, number] = [p0[0] + (p1[0] - p0[0]) * ts[k], p0[1] + (p1[1] - p0[1]) * ts[k]]
        const q1: [number, number] = [p0[0] + (p1[0] - p0[0]) * ts[k + 1], p0[1] + (p1[1] - p0[1]) * ts[k + 1]]
        if (!cur.length) cur.push(q0)
        else {
          const prev = cur[cur.length - 1]
          if (Math.hypot(q0[0] - prev[0], q0[1] - prev[1]) > 0.05) cur.push(q0)
        }
        cur.push(q1)
      } else if (cur.length >= 2) {
        out.push(cur)
        cur = []
      } else {
        cur = []
      }
    }
  }
  if (cur.length >= 2) out.push(cur)
  return out
}

// North ends of the West 3rd and East 9th bridges, between setback lines.
const westThirdNorth = (l: number) => 5 - (l - 75.6) * 1.2 / 15.5
const eastNinthNorth = (l: number) => 6.4 - (l - 50.2) * 1.4 / 20.7

function lakefrontPropRise(a: number, l: number): number {
  if (Math.abs(a + 357) < 10 && Math.abs(l - 65) < 1) return 5
  if (Math.abs(a + 357) < 8 && l > 75.6 && l < 91.1) return westThirdNorth(l)
  if (Math.abs(a - 333) < 13 && l > 50.2 && l < 70.9) return eastNinthNorth(l)
  return 0
}

// The station apron is flat. West 3rd and East 9th instead reach the
// first intersections on high ground. Carry the bridge grade across the
// setback stubs (some under a metre) and down the adjoining streets.
function lakefrontApproaches(elev: SolvedRoadGraphElevations, edges: [number, number][][], junctions: [number, number][][]) {
  // Street intersections in the survey frame, with estimated rise above
  // the apron. The service lane through the port stays underneath.
  const landings = [
    [-357, 47, 5.5], [-357, 70, 5], [-357, 99, 3.8],
    [-351, -88, 2.9], [-351, -99, 2.9], [-351, -108, 2.9],
    [333, 39, 6.4], [332, 81, 5], [338, -60, 5.2]
  ]
  const rise = new Map<number, number>()
  junctions.forEach((poly, j) => {
    const landing = landings.find(([a, l]) => ringContains(poly, a, l))
    if (landing) {
      rise.set(j, landing[2])
      elev.junctionDy[j] = landing[2]
      // Road polygons stop at the kerbs. Continue both walks over the
      // two ramp mouths, then narrow to the north approach.
      if (landing[0] === -357 && landing[1] === 47) {
        junctions[j] = [[-369.6, 41.2], [-343.6, 41.8], [-344, 52.6], [-370, 52.6]]
      } else if (landing[0] === -357 && landing[1] === 70) {
        junctions[j] = [[-370, 65.2], [-344, 65.2], [-349.1, 75.6], [-365.1, 75.6]]
      } else if (landing[0] === 333) {
        junctions[j] = [[320.2, 27.7], [347.2, 28.6], [346.7, 42.8], [346.5, 47.2], [346.5, 50.8], [319.5, 49.6]]
      } else if (landing[0] === 332) {
        junctions[j] = [[318.7, 70.4], [345.7, 71.4], [343.4, 78.4], [342.7, 85], [339.4, 92.2], [323.2, 91.4], [320, 84], [318.7, 74.3]]
      }
    }
  })
  // A bridge end and its connector have the same point, even when the
  // bridge itself does not intersect the junction polygon.
  const endRise = ([a, l]: [number, number], j: number) => {
    if (Math.abs(a + 356.5) < 1 && Math.abs(l - 37.8) < 1) return 5.6
    if (Math.abs(a + 352.4) < 1 && Math.abs(l + 51.5) < 1) return 5
    if (Math.abs(a - 336.9) < 1 && Math.abs(l + 40.1) < 1) return 5.8
    if (Math.abs(a - 333.8) < 1 && Math.abs(l - 27.6) < 1) return 6.4
    if (Math.abs(a - 331) < 1 && l > 95 && l < 104) return 5
    return rise.get(j) ?? 0
  }
  edges.forEach((pts, i) => {
    if (pts.length < 2) return
    // Both Shoreway carriageways cross the south ramp of West 3rd.
    // Allow 3 m for the raised street, easing back to the mapped deck
    // over 100 m on either side of the crossing.
    if (elev.edgeIsBridge[i] && Math.abs(pts[0][0] - pts[pts.length - 1][0]) > 600) {
      let distance = 0
      for (let n = 1; n < pts.length; n++) {
        const [x, y] = pts[n - 1], [u, v] = pts[n]
        const length = Math.hypot(u - x, v - y)
        const t = (-352 - x) / (u - x)
        if (t >= 0 && t <= 1 && Math.abs(y + t * (v - y) + 79) < 8) {
          const crossing = distance + t * length
          const deck = elev.edgeDyAt[i]
          elev.edgeDyAt[i] = (s, len) => {
            const f = Math.min(1, Math.max(0, (Math.abs(s - crossing) - 18) / 100))
            return deck(s, len) + 3 * (1 - f * f * (3 - 2 * f))
          }
          return
        }
        distance += length
      }
    }
    const [j, k] = elev.edgeEndJunc[i]
    const a = endRise(pts[0], j), b = endRise(pts[pts.length - 1], k)
    if (!a && !b) return
    if (a && b) elev.edgeIsBridge[i] = true
    const original = elev.edgeDyAt[i]
    elev.edgeDyAt[i] = (s, len) => {
      const t = s / (len || 1)
      const ramp = a && b ? a + (b - a) * t : Math.max(0, a - s * 0.08, b - (len - s) * 0.08)
      return Math.max(ramp, original?.(s, len) ?? 0)
    }
  })
}

interface SolvedRoadGraphElevations {
  edgeDyAt: ((s: number, totalLen: number) => number)[]
  edgeIsBridge: boolean[]
  edgeIsRailBridge: boolean[]
  junctionDy: number[]
  edgeEndJunc: [number, number][]
}

/**
 * Computes continuous bridge deck, bridge-junction, and connected approach-ramp elevation profiles from a
 * serialized Road Stage B1 graph so overpasses clear rails/water cleanly and meet adjacent roads without vertical cliffs.
 */
function solveRoadGraphElevations(
  roadGraph: SerializedRoadGraph,
  edgePts: [number, number][][],
  edgeDecs: DecodedKitRoad[],
  junctionPolys: [number, number][][],
  railOver?: (a: number, l: number) => boolean
): SolvedRoadGraphElevations {
  const nEdges = edgePts.length
  const nJunc = junctionPolys.length
  const edgeLens = edgePts.map(polylineLen2D)
  const bridgeByEdge = new Map<number, number[]>()
  for (const b of roadGraph.bridges) {
    // If a water/terrain bridge (clear < 6.5 m) actually crosses an active yard/mainline rail,
    // upgrade its clearance to the standard 6.5 m rail-overpass height so trains clear cleanly.
    const ei = b[0]
    if (railOver && b[2] < 65 && edgePts[ei]?.length >= 2) {
      let crossesRail = false
      const pts = edgePts[ei]
      for (let i = 0; i < pts.length - 1 && !crossesRail; i++) {
        const [a0, l0] = pts[i], [a1, l1] = pts[i + 1]
        const n = Math.max(1, Math.ceil(Math.hypot(a1 - a0, l1 - l0) / 4))
        for (let k = 0; k <= n; k++) {
          const t = k / n
          if (railOver(a0 + (a1 - a0) * t, l0 + (l1 - l0) * t)) { crossesRail = true; break }
        }
      }
      if (crossesRail) {
        bridgeByEdge.set(ei, [b[0], 1, 65, b[3], b[4], b[5], b[6]])
        continue
      }
    }
    bridgeByEdge.set(ei, b)
  }

  const clamp01 = (t: number) => Math.max(0, Math.min(1, t))
  const evalRawBridge = (b: number[], s: number, len: number): number => {
    const clear = Math.max(0, b[2] / 10)
    let d0 = b[3] / 10
    let d1 = b[4] / 10
    let r0 = b[5] / 10
    let r1 = b[6] / 10
    // Re-align deck window if setback trimming shortened the edge past d1.
    if (d1 > len && d1 > 0.1) {
      const shift = Math.min(d0, d1 - len)
      d0 -= shift
      d1 -= shift
      r0 -= shift
      r1 -= shift
    }
    if (s >= d0 && s <= d1) return clear
    if (s < d0) return r0 < d0 ? clear * clamp01((s - r0) / (d0 - r0)) : clear
    return r1 > d1 ? clear * clamp01((r1 - s) / (r1 - d1)) : clear
  }

  // Spatial lookup for junctions (padded bbox + boundary proximity).
  const jMeta = junctionPolys.map((poly, ji) => {
    const flags = roadGraph.junctions[ji][1]
    const isBridge = Boolean(flags & KIT_ROAD_FLAG_BRIDGE) || decodeFlagsLayer(flags) > 0
    let a0 = Infinity, a1 = -Infinity, l0 = Infinity, l1 = -Infinity
    for (const [a, l] of poly) {
      if (a < a0) a0 = a; if (a > a1) a1 = a
      if (l < l0) l0 = l; if (l > l1) l1 = l
    }
    return { isBridge, a0: a0 - 1.5, a1: a1 + 1.5, l0: l0 - 1.5, l1: l1 + 1.5 }
  })
  const findJunctionAt = (a: number, l: number): number => {
    for (let ji = 0; ji < nJunc; ji++) {
      const m = jMeta[ji]
      if (a < m.a0 || a > m.a1 || l < m.l0 || l > m.l1) continue
      const poly = junctionPolys[ji]
      if (poly.length >= 3 && ringContains(poly, a, l)) return ji
      for (let k = 0; k < poly.length; k++) {
        const p0 = poly[k], p1 = poly[(k + 1) % poly.length]
        const dx = p1[0] - p0[0], dy = p1[1] - p0[1]
        const t = Math.max(0, Math.min(1, ((a - p0[0]) * dx + (l - p0[1]) * dy) / (dx * dx + dy * dy || 1)))
        if (Math.hypot(a - p0[0] - dx * t, l - p0[1] - dy * t) <= 1.2) return ji
      }
    }
    return -1
  }

  // Build endpoint index of non-bridge edges for degree-2 approach ramp propagation.
  const epKey = (a: number, l: number) => `${Math.round(a * 2)},${Math.round(l * 2)}`
  const nonBridgeEps = new Map<string, { ei: number; end: 0 | 1 }[]>()
  for (let ei = 0; ei < nEdges; ei++) {
    if (bridgeByEdge.has(ei) || edgeDecs[ei].bridge || edgeDecs[ei].layer > 0) continue
    const pts = edgePts[ei]
    if (pts.length < 2) continue
    for (const end of [0, 1] as const) {
      const p = end === 0 ? pts[0] : pts[pts.length - 1]
      const k = epKey(p[0], p[1])
      let list = nonBridgeEps.get(k)
      if (!list) nonBridgeEps.set(k, (list = []))
      list.push({ ei, end })
    }
  }

  // Step 1: Unify bridge junction heights across all incident bridge arms.
  const junctionDy = new Array<number>(nJunc).fill(0)
  const edgeEndJunc: [number, number][] = new Array(nEdges)
  for (let ei = 0; ei < nEdges; ei++) {
    const pts = edgePts[ei]
    if (pts.length < 2) { edgeEndJunc[ei] = [-1, -1]; continue }
    const j0 = roadGraph.surfaceSurvey?.endJunctions?.[ei]?.[0] ?? findJunctionAt(pts[0][0], pts[0][1])
    const j1 = roadGraph.surfaceSurvey?.endJunctions?.[ei]?.[1] ?? findJunctionAt(pts[pts.length - 1][0], pts[pts.length - 1][1])
    edgeEndJunc[ei] = [j0, j1]
    const b = bridgeByEdge.get(ei)
    if (!b) continue
    const len = edgeLens[ei]
    if (j0 >= 0 && jMeta[j0].isBridge) junctionDy[j0] = Math.max(junctionDy[j0], evalRawBridge(b, 0, len))
    if (j1 >= 0 && jMeta[j1].isBridge) junctionDy[j1] = Math.max(junctionDy[j1], evalRawBridge(b, len, len))
  }

  // Step 2: Propagate approach ramps from bridge endpoints along collinear non-bridge edges.
  const approachRamps = new Map<number, { fromEnd: 0 | 1; startDy: number; endDy: number; runM: number }[]>()
  const addApproach = (ei: number, ramp: { fromEnd: 0 | 1; startDy: number; endDy: number; runM: number }) => {
    let list = approachRamps.get(ei)
    if (!list) approachRamps.set(ei, (list = []))
    list.push(ramp)
  }
  const outwardDir = (pts: [number, number][], end: 0 | 1): [number, number] => {
    const p0 = end === 0 ? pts[0] : pts[pts.length - 1]
    const p1 = end === 0 ? pts[1] : pts[pts.length - 2]
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1]
    const len = Math.hypot(dx, dy) || 1
    return [dx / len, dy / len]
  }
  const traceApproach = (startEi: number, startEnd: 0 | 1, initDy: number, overTraffic: boolean, bridgeLenM: number): { linked: boolean; capEndDy: number } => {
    if (initDy <= 0.05) return { linked: false, capEndDy: initDy }
    let curEi = startEi
    let curEnd = startEnd
    let curDy = initDy
    let linkedAny = false
    let capEndDy = initDy
    const visited = new Set<number>([startEi])
    for (let hop = 0; hop < 3 && curDy > 0.05; hop++) {
      const pts = edgePts[curEi]
      const p = curEnd === 0 ? pts[0] : pts[pts.length - 1]
      const [inX, inY] = outwardDir(pts, curEnd) // points into curEi, so -in points out of curEnd
      const outX = -inX, outY = -inY
      const cands = nonBridgeEps.get(epKey(p[0], p[1])) ?? []
      let best: { ei: number; end: 0 | 1; dot: number } | null = null
      for (const c of cands) {
        if (visited.has(c.ei)) continue
        const nPts = edgePts[c.ei]
        const np = c.end === 0 ? nPts[0] : nPts[nPts.length - 1]
        if (Math.hypot(np[0] - p[0], np[1] - p[1]) > 0.6) continue
        const [nx, ny] = outwardDir(nPts, c.end)
        const dot = outX * nx + outY * ny
        if (dot > 0.45 && (!best || dot > best.dot)) best = { ...c, dot }
      }
      if (!best) break
      visited.add(best.ei)
      const nLen = edgeLens[best.ei]
      const otherEnd: 0 | 1 = best.end === 0 ? 1 : 0
      // A stub left by a junction setback is too short for a ramp: look past it, or let the bridge itself come down.
      // Over a railway or a street the bridge keeps its height to the end.
      if (nLen < 0.5) {
        curEi = best.ei
        curEnd = otherEnd
        linkedAny ||= overTraffic
        continue
      }
      linkedAny = true
      const hitsGroundJunction = edgeEndJunc[best.ei][otherEnd] >= 0 && !jMeta[edgeEndJunc[best.ei][otherEnd]].isBridge
      const needed = curDy / BRIDGE_MAX_RAMP_GRADE
      // On a water/terrain bridge meeting a short approach right before a ground intersection, share the descent across
      // the bridge deck itself so short connectors do not drop like a cliff (e.g. 3 m in 6.8 m = 44% grade).
      if (hop === 0 && !overTraffic && hitsGroundJunction && nLen < needed && bridgeLenM > 1) {
        capEndDy = initDy * (nLen / (bridgeLenM + nLen))
        curDy = capEndDy
      }
      const runM = hitsGroundJunction || hop === 2 ? Math.min(nLen, needed) : Math.min(nLen, needed)
      const endDy = hitsGroundJunction || hop === 2 ? 0 : Math.max(0, curDy - runM * BRIDGE_MAX_RAMP_GRADE)
      addApproach(best.ei, { fromEnd: best.end, startDy: curDy, endDy, runM: hitsGroundJunction || hop === 2 ? nLen : runM })
      curDy = endDy
      curEi = best.ei
      curEnd = otherEnd
    }
    return { linked: linkedAny, capEndDy }
  }

  // Step 3: Assemble final per-edge `dyAt(s, totalLen)` functions.
  const edgeDyAt: ((s: number, totalLen: number) => number)[] = new Array(nEdges)
  const edgeIsBridge = new Array<boolean>(nEdges).fill(false)
  const edgeIsRailBridge = new Array<boolean>(nEdges).fill(false)

  for (let ei = 0; ei < nEdges; ei++) {
    const b = bridgeByEdge.get(ei)
    if (!b) continue
    const obstacleCode = b[1]
    const isRail = obstacleCode === 1 || obstacleCode === 3
    const pts = edgePts[ei]
    const mid = pts[pts.length >> 1]
    const dist = Math.hypot(mid[0], mid[1])
    // Skip elevating terrain-only (obstacle=0) or far service bridges beyond 600 m (no rail/water/road obstacle).
    if (!isRail && dist > ROAD_DETAIL_MAX_M && (obstacleCode === 0 || edgeDecs[ei].cls >= 9)) continue
    edgeIsBridge[ei] = true
    edgeIsRailBridge[ei] = isRail
    const len = edgeLens[ei]
    const isRailOrRoad = isRail || obstacleCode === 4
    const [j0, j1] = edgeEndJunc[ei]
    const raw0 = evalRawBridge(b, 0, len)
    const raw1 = evalRawBridge(b, len, len)
    const j0Bridge = j0 >= 0 && jMeta[j0].isBridge
    const j1Bridge = j1 >= 0 && jMeta[j1].isBridge
    const pin0 = j0Bridge ? junctionDy[j0] : null
    const pin1 = j1Bridge ? junctionDy[j1] : null
    const app0 = j0Bridge ? { linked: false, capEndDy: raw0 } : traceApproach(ei, 0, raw0, isRailOrRoad, len)
    const app1 = j1Bridge ? { linked: false, capEndDy: raw1 } : traceApproach(ei, 1, raw1, isRailOrRoad, len)
    const linked0 = app0.linked
    const linked1 = app1.linked
    const cap0 = app0.capEndDy < raw0 - 0.05 ? app0.capEndDy : null
    const cap1 = app1.capEndDy < raw1 - 0.05 ? app1.capEndDy : null
    // Taper unlinked ground-meeting ends smoothly to 0 so water/terrain bridges arch gracefully from quay level.
    const taper0 = !j0Bridge && !linked0 && raw0 > 0.05 && (!isRailOrRoad || (b[3] / 10) > 2)
    const taper1 = !j1Bridge && !linked1 && raw1 > 0.05 && (!isRailOrRoad || len - (b[4] / 10) > 2)
    const taperLen0 = taper0 ? Math.min(24, isRailOrRoad ? Math.max(2, b[3] / 10) : len * 0.35) : 0
    const taperLen1 = taper1 ? Math.min(24, isRailOrRoad ? Math.max(2, len - b[4] / 10) : len * 0.35) : 0

    edgeDyAt[ei] = (s: number, totalLen: number) => {
      const L = totalLen > 1e-4 ? totalLen : len
      let dy = evalRawBridge(b, s, L)
      if (pin0 !== null && pin0 > dy) {
        const blendSpan = Math.min(L, Math.max(12, Math.abs(pin0 - dy) / BRIDGE_MAX_RAMP_GRADE))
        if (s < blendSpan) dy = pin0 + (dy - pin0) * clamp01(s / blendSpan)
      }
      if (pin1 !== null && pin1 > dy) {
        const blendSpan = Math.min(L, Math.max(12, Math.abs(pin1 - dy) / BRIDGE_MAX_RAMP_GRADE))
        const rem = L - s
        if (rem < blendSpan) dy = pin1 + (dy - pin1) * clamp01(rem / blendSpan)
      }
      if (cap0 !== null) {
        const t = clamp01(s / Math.max(1, L))
        dy = Math.min(dy, cap0 + (dy - cap0) * t)
      }
      if (cap1 !== null) {
        const t = clamp01((L - s) / Math.max(1, L))
        dy = Math.min(dy, cap1 + (dy - cap1) * t)
      }
      if (taperLen0 > 0 && s < taperLen0) {
        const u = clamp01(s / taperLen0)
        dy *= u * u * (3 - 2 * u)
      }
      if (taperLen1 > 0 && L - s < taperLen1) {
        const u = clamp01((L - s) / taperLen1)
        dy *= u * u * (3 - 2 * u)
      }
      return dy
    }
  }

  // Attach approach ramps onto connected non-bridge edges.
  for (const [ei, ramps] of approachRamps) {
    if (edgeDyAt[ei]) continue
    const from = [0, 1].map((end) => Math.max(0, ...ramps.filter((r) => r.fromEnd === end).map((r) => r.startDy)))
    const held = edgeDecs[ei].cls <= 1 && Math.min(...from) > 0.05 && edgeLens[ei] < (from[0] + from[1]) / MOTORWAY_DIP_GRADE
    edgeDyAt[ei] = (s: number, totalLen: number) => {
      let dy = held ? from[0] + (from[1] - from[0]) * clamp01(s / Math.max(1, totalLen)) : 0
      for (const r of ramps) {
        const d = r.fromEnd === 0 ? s : totalLen - s
        if (d <= r.runM && r.runM > 1e-4) {
          const t = clamp01(d / r.runM)
          dy = Math.max(dy, r.startDy + (r.endDy - r.startDy) * t)
        }
      }
      return dy
    }
  }

  return { edgeDyAt, edgeIsBridge, edgeIsRailBridge, junctionDy, edgeEndJunc }
}

// I-75 splits into short OSM ways between the rail decks and the next
// overpass. A 10 cm stub cannot take the 14 m drop. Carry both directions
// down the same grade, including the two branches of the south merge.
function toledoMotorway(pts: [number, number][][], rows: SerializedRoadGraph['edges'], elev: SolvedRoadGraphElevations): Set<number> {
  const decks = new Set<number>()
  // Distance along the south approach from the last rail span.
  const height = ([a, l]: [number, number]) => Math.max(0, 14 - BRIDGE_MAX_RAMP_GRADE * Math.max(0, (a + 230) * 0.77 - (l + 73) * 0.64))
  for (const [i, row] of pts.entries()) {
    if (rows[i][0] !== 0 || row.length < 2) continue
    const ends = [row[0], row[row.length - 1]]
    if (!ends.some(([a, l]) => a >= -231 && a < -120 && l >= -131 && l < -55)) continue
    const rise = ends.map((p, k) => {
      const j = elev.edgeEndJunc[i][k]
      if (j < 0 || p[0] > -120) return height(p)
      // The merge occupies the setback between the three arms.
      elev.junctionDy[j] = p[0] > -150 ? height([-130, -126]) : 14
      return elev.junctionDy[j]
    })
    if (Math.min(...rise) > 0) {
      elev.edgeIsBridge[i] = true
      decks.add(i)
      elev.edgeDyAt[i] = (s, len) => rise[0] + (rise[1] - rise[0]) * Math.min(1, s / Math.max(0.01, len))
    } else {
      elev.edgeDyAt[i] = (s, len) => Math.max(0, rise[0] - s * BRIDGE_MAX_RAMP_GRADE, rise[1] - (len - s) * BRIDGE_MAX_RAMP_GRADE)
    }
  }
  return decks
}

// OSM 202357968 ends over the displaced running line. Carry the deck
// across the last track, then descend through both short junction setbacks.
// Connected streets share the same rise at each landing.
function maumeeApproaches(pts: [number, number][][], elev: SolvedRoadGraphElevations): Set<number> {
  const ramps = new Set<number>()
  const span = pts.findIndex((row, i) => elev.edgeIsRailBridge[i] && row.some(([a, l]) => Math.hypot(a + 672, l + 160) < 2))
  if (span < 0) return ramps
  const links = new Map<string, number[]>(), rise = new Map<string, number>()
  const ends = pts.map((row, i) => !row.length ? [] : [0, 1].map(k => {
    const j = elev.edgeEndJunc[i][k], p = row[k ? row.length - 1 : 0]
    const key = j >= 0 ? 'j' + j : p.join(',')
    const edges = links.get(key) ?? []
    edges.push(i)
    links.set(key, edges)
    return key
  }))
  const queue = [...ends[span]]
  for (const key of queue) rise.set(key, 7.2)
  for (const key of queue) {
    if (key.startsWith('j')) elev.junctionDy[Number(key.slice(1))] = rise.get(key)!
    for (const i of links.get(key)!) {
      if (elev.edgeIsBridge[i]) continue
      ramps.add(i)
      const other = ends[i][ends[i][0] === key ? 1 : 0]
      const h = rise.get(key)! - polylineLen2D(pts[i]) * BRIDGE_MAX_RAMP_GRADE
      if (h > (rise.get(other) ?? 0)) {
        rise.set(other, h)
        queue.push(other)
      }
    }
  }
  for (const i of ramps) {
    const [start, end] = ends[i].map(key => rise.get(key) ?? 0)
    elev.edgeDyAt[i] = (s, len) => Math.max(0, start - s * BRIDGE_MAX_RAMP_GRADE, end - (len - s) * BRIDGE_MAX_RAMP_GRADE)
    // Only the arms touching the span need a clear soffit over the tracks.
    if (ends[i].some(key => ends[span].includes(key))) elev.edgeIsBridge[i] = elev.edgeIsRailBridge[i] = true
  }
  ramps.add(span)
  return ramps
}

/** Triangulates and emits unified CCW junction fill polygons with plain asphalt (no lane dashes / gutter). */
function emitJunctionPolygons(
  roadGraph: SerializedRoadGraph,
  junctionPolys: [number, number][][],
  junctionDy: number[],
  placer: KitPlacer,
  ex: KitExclusion,
  acc: Acc,
  maxDistM: number,
  floors?: ReadonlyMap<number, number>,
  pierBlocked?: (x: number, z: number) => boolean,
  surfaceHeights?: ReadonlyMap<number, number>,
  surfaceBridges?: ReadonlySet<number>,
  supports?: RoadSupportPlan[],
  junctionBoundaries?: ReadonlyMap<number, readonly RoadBoundary[]>,
  levelCrossings:readonly RoadRailCrossing[]=[],
  retainedJunctions?: ReadonlySet<number>
): void {
  const concreteCol = rgb(BRIDGE_CONCRETE_COLOUR)
  const soffitCol = rgb(BRIDGE_SOFFIT_COLOUR)
  for (let ji = 0; ji < roadGraph.junctions.length; ji++) {
    const poly = junctionPolys[ji]
    if (poly.length < 3) continue
    const row = roadGraph.junctions[ji]
    const dominantCls = row[0]
    const flags = row[1]
    const isBridge = Boolean(flags & KIT_ROAD_FLAG_BRIDGE) || decodeFlagsLayer(flags) > 0 || surfaceBridges?.has(ji)
    const noBallastCut = Boolean(flags & KIT_ROAD_FLAG_NO_BALLAST_CUT)
    const dy = junctionDy[ji] ?? 0
    const surfaceY = surfaceHeights?.get(ji)
    const [ca, cl] = centroid(poly)
    const dist = Math.hypot(ca, cl)
    if (!Number.isFinite(ca) || !Number.isFinite(cl) || dist > maxDistM) continue
    const simplified = surfaceY===undefined && dist > ROAD_DETAIL_MAX_M && !isBridge ? simplifyOuterJunctionPoly(poly, dominantCls >= 5 && poly.length <= 9 ? 3 : 4) : poly
    const usePoly=surfaceY===undefined?simplified:simplified.map(([a,l]):[number,number]=>{
      const [x,z]=junctionBoundaryPoint(placer.fx*a+placer.lx*l,placer.fz*a+placer.lz*l,junctionBoundaries?.get(ji)??[])
      return [placer.fx*x+placer.fz*z,placer.lx*x+placer.lz*z]
    })
    const ringY=surfaceY===undefined?[]:junctionRingHeights(usePoly.map(([a,l])=>[placer.fx*a+placer.lx*l,placer.fz*a+placer.lz*l]),junctionBoundaries?.get(ji)??[],surfaceY+.02)

    const xs: number[] = []
    const zs: number[] = []
    const ys: number[] = []
    let onBallast = false
    let crossesRail = false
    let maxRailY = -Infinity
    let maxGroundY = -Infinity
    const lift = roadLiftM(dominantCls) + dy
    for (const [a, l] of usePoly) {
      const x = placer.fx * a + placer.lx * l
      const z = placer.fz * a + placer.lz * l
      const [ga, gl] = streetTrack(placer, x, z)
      if (!isBridge && !noBallastCut && !floors?.has(ji) && ex.ballast.some((b) => runningNear(placer,x,z,Math.max(Math.abs(b.left0),Math.abs(b.left1))+.8) && ga > b.along0 && ga < b.along1 && gl > b.left0 - 0.8 && gl < b.left1 + 0.8)) {
        onBallast = true
        break
      }
      xs.push(x)
      zs.push(z)
      const gY = Math.max(kitFlatY(placer.ground(x, z), gl), floors?.get(ji) ?? -Infinity)
      if (gY > maxGroundY) maxGroundY = gY
      if (isBridge && (besideRails(placer, ex, x, z) || pierBlocked?.(x, z))) {
        crossesRail = true
        maxRailY = Math.max(maxRailY, placer.railY?.(x, z, ga) ?? 0)
      }
      ys.push(surfaceY === undefined ? gY + lift : ringY[ys.length])
    }
    if (onBallast) continue
    // Keep the entire bridge junction level above terrain valleys and train loading gauge when crossing a rail.
    if (isBridge && crossesRail) {
      const levelY = surfaceY === undefined
        ? Math.max(maxGroundY + lift, maxRailY + Math.max(dy, BRIDGE_DECK_DEPTH_M + 5.2) + roadLiftM(dominantCls))
        : Math.max(surfaceY, maxRailY + BRIDGE_DECK_DEPTH_M + 5.2) + roadLiftM(dominantCls)
      for (let k = 0; k < ys.length; k++) ys[k] = surfaceY===undefined?levelY:Math.max(ys[k],maxRailY+BRIDGE_DECK_DEPTH_M+5.2+.02)
    }
    if (floors?.has(ji)) {
      const out = signedArea(xs, zs) > 0 ? 1 : -1
      for (let k = 0; k < xs.length; k++) {
        const m = (k + 1) % xs.length
        const ex = xs[m] - xs[k], ez = zs[m] - zs[k], len = Math.hypot(ex, ez) || 1
        const n: [number, number, number] = [(out * ez) / len, 0, (-out * ex) / len]
        const v = [k, m, m, k].map((q, c) => pushSkirtVert(acc, xs[q], c < 2 ? placer.ground(xs[q], zs[q]).low - 0.3 : ys[q], zs[q], n[0], 0, n[2], rgb(CUTTING_WALL_COLOUR)))
        orientTri(acc, v[0], v[1], v[2], n)
        orientTri(acc, v[0], v[2], v[3], n)
      }
    }

    const contour = usePoly.map(([a, l]) => new THREE.Vector2(a, l))
    const initialTris = usePoly.length === 3 ? [[0, 1, 2]] : THREE.ShapeUtils.triangulateShape(contour, [])
    const tris = surfaceY===undefined?initialTris:junctionTriangles(usePoly,initialTris)
    if (!tris.length) continue

    // tint.z = 1 selects plain junction asphalt/pavers in StationKitMaterials (streetish=1, zero lane dashes/gutter).
    const jTint: [number, number, number] = [Math.min(1, 3.5 / 16), 0, 1]
    const surf = ROAD_MARK_CODE + dominantCls
    const pavingStart=acc.idx.length
    const base = acc.pos.length / 3
    for (let k = 0; k < usePoly.length; k++) {
      pushVert(acc, xs[k], ys[k], zs[k], 0, 1, 0, jTint, surf, 0, 0)
    }
    for (const [i0, i1, i2] of tris) {
      const ax = xs[i1] - xs[i0], az = zs[i1] - zs[i0]
      const bx = xs[i2] - xs[i0], bz = zs[i2] - zs[i0]
      if (Math.abs(az * bx - ax * bz) < 1e-4) continue
      upTri(acc, base + i0, base + i1, base + i2)
    }

    formCrossingPavement(acc,pavingStart,levelCrossings.filter(c=>c.edges.some(edge=>roadGraph.surfaceSurvey?.endJunctions?.[edge]?.includes(ji))),ROAD_MARK_CODE)
    // At a landward end the retained side streets meet a solid abutment.
    // Stop the masonry before the tracks and keep the span itself open.
    if (retainedJunctions?.has(ji) && !crossesRail) {
      const out = signedArea(xs, zs) > 0 ? 1 : -1
      for (let k = 0; k < xs.length; k++) {
        const m = (k + 1) % xs.length, dx = xs[m] - xs[k], dz = zs[m] - zs[k], len = Math.hypot(dx, dz)
        if (len < 0.01) continue
        const n: [number, number, number] = [out * dz / len, 0, -out * dx / len]
        const v = [k, m, m, k].map((q, c) => {
          const foot = placer.ground(xs[q], zs[q]).low - 0.35
          const y = c < 2 ? foot : ys[q]
          return pushVert(acc, xs[q], y, zs[q], ...n, rgb(STREET_WALL_COLOUR), EDGE_STONE_CODE, q === k ? 0 : len, y - foot)
        })
        orientTri(acc, v[0], v[1], v[2], n)
        orientTri(acc, v[0], v[2], v[3], n)
      }
      continue
    }
    // Elevated bridge junctions get a solid underside soffit cap and a central support pier (when off rail ballast).
    if (dy >= BRIDGE_PARAPET_MIN_DY_M) {
      const sBase = acc.pos.length / 3
      for (let k = 0; k < usePoly.length; k++) {
        pushSkirtVert(acc, xs[k], ys[k] - BRIDGE_DECK_DEPTH_M, zs[k], 0, -1, 0, soffitCol)
      }
      for (const [i0, i1, i2] of tris) {
        const ax = xs[i1] - xs[i0], az = zs[i1] - zs[i0]
        const bx = xs[i2] - xs[i0], bz = zs[i2] - zs[i0]
        if (Math.abs(az * bx - ax * bz) < 1e-4) continue
        orientTri(acc, sBase + i0, sBase + i1, sBase + i2, [0, -1, 0])
      }
      const out = signedArea(xs, zs) > 0 ? 1 : -1
      for (let k = 0; k < xs.length; k++) {
        const m = (k + 1) % xs.length, ex = xs[m] - xs[k], ez = zs[m] - zs[k], len = Math.hypot(ex, ez) || 1
        const n: [number, number, number] = [(out * ez) / len, 0, (-out * ex) / len]
        // Protect the outside edges of the Lakefront landings. The
        // Shoreway slip roads and the East 9th drive enter from the east.
        if (placer.stationId === 'cleveland' && Math.abs(usePoly[m][1] - usePoly[k][1]) > 5) {
          const west3 = Math.abs(ca + 357) < 2 && cl > 40 && cl < 75
          const east9 = Math.abs(ca - 334) < 5 && cl > 30 && cl < 50
          if ((west3 && usePoly[k][0] < ca) || east9) {
            const y = (ys[k] + ys[m]) / 2
            box(acc, (xs[k] + xs[m]) / 2, (zs[k] + zs[m]) / 2, ex / len, ez / len,
              len / 2, 0.12, y - 0.05, y + BRIDGE_PARAPET_H_M, concreteCol, SURF_PLAIN)
          }
        }
        const v = [k, m, m, k].map((q, c) => pushSkirtVert(acc, xs[q], ys[q] - (c < 2 ? BRIDGE_DECK_DEPTH_M : 0), zs[q], n[0], 0, n[2], concreteCol))
        orientTri(acc, v[0], v[1], v[2], n)
        orientTri(acc, v[0], v[2], v[3], n)
      }
      if (dy >= BRIDGE_PIER_MIN_DY_M) {
        const cx = placer.fx * ca + placer.lx * cl
        const cz = placer.fz * ca + placer.lz * cl
        const jHalf = BRIDGE_PIER_HALF_M * 1.25
        const isOnTrack = (px: number, pz: number) => {
          const [ga, gl] = placer.track(px, pz)
          return pierBlocked?.(px, pz) === true ||
            ex.ballast.some((b) => ga > b.along0 - 2 && ga < b.along1 + 2 && gl > b.left0 - 2.2 && gl < b.left1 + 2.2) ||
            ex.rails.some((r) => ga > r.along0 - 2 && ga < r.along1 + 2 && Math.abs(gl - r.left) < 3.0)
        }
        const onTrack = isOnTrack(cx, cz) ||
          isOnTrack(cx - jHalf, cz - jHalf) ||
          isOnTrack(cx + jHalf, cz - jHalf) ||
          isOnTrack(cx + jHalf, cz + jHalf) ||
          isOnTrack(cx - jHalf, cz + jHalf)
        if (supports || !onTrack) {
          const gC = placer.ground(cx, cz)
          const deckBot = (surfaceY === undefined ? kitFlatY(gC, placer.track(cx, cz)[1]) + lift : Math.min(...ys)) - BRIDGE_DECK_DEPTH_M + 0.05
          if (supports) {
            const candidates = []
            for (const r of [0,2,4,6,8,10,12,14,16,18,20,24,28,32]) for (let k=0;k<(r?24:1);k++) {
              const x=cx+r*Math.cos(k*Math.PI/12), z=cz+r*Math.sin(k*Math.PI/12)
              let top: number | undefined
              for (const [a,b,c] of tris) {
                const det=(zs[b]-zs[c])*(xs[a]-xs[c])+(xs[c]-xs[b])*(zs[a]-zs[c])
                if(Math.abs(det)<1e-9) continue
                const u=((zs[b]-zs[c])*(x-xs[c])+(xs[c]-xs[b])*(z-zs[c]))/det
                const v=((zs[c]-zs[a])*(x-xs[c])+(xs[a]-xs[c])*(z-zs[c]))/det
                if(u>=-1e-7&&v>=-1e-7&&u+v<=1+1e-7) { top=ys[a]*u+ys[b]*v+ys[c]*(1-u-v); break }
              }
              // A broad fork may be carried by the adjoining bridge arm;
              // final triangle coverage below rejects anything off that deck.
              candidates.push({x,z,ux:placer.fx,uz:placer.fz,half:jHalf,foot:placer.ground(x,z).low-.5,head:top===undefined?deckBot:top-BRIDGE_DECK_DEPTH_M+.05,depth:BRIDGE_DECK_DEPTH_M-.05})
            }
            supports.push({candidates,colour:concreteCol})
          } else emitBridgePier(acc, cx, cz, placer.fx, placer.fz, jHalf, gC.low - 0.5, deckBot, concreteCol)
        }
      }
    }
  }
}

/** Zebra crossing strips + crisp stop lines from Road Stage B1 setback & mid-block anchors (`[xDm, yDm, angleDeg, halfWidthDm, kindCode]`). */
export function roadGraphCrossingPaths(roadGraph: SerializedRoadGraph, maxDistM: number, stationId = ''): RibbonPath[] {
  const out: RibbonPath[] = []
  const capDistM = Math.min(maxDistM, ZEBRA_MAX_DIST_M)

  // Index edge endpoints & junction polygons when present so crossings stay off short stubs,
  // never intrude into adjacent junctions, and carry stop bars on approaching arms.
  const hasTopology = roadGraph.edges.length > 0
  const EP_CELL = 16
  interface EdgeEndEntry {
    x: number
    y: number
    outX: number
    outY: number
    len: number
    half: number
    oneway: boolean
    end: 0 | 1
    surface: boolean
  }
  const epGrid = new Map<string, EdgeEndEntry[]>()
  if (hasTopology) {
    for (const row of roadGraph.edges) {
      const dec = decodeKitRoad(row)
      const pts = outlineFromFlat(row, dec.coordOffset, 0.1)
      if (pts.length < 2) continue
      const len = polylineLen2D(pts)
      const surface = !dec.bridge && dec.layer === 0
      const addEnd = (x: number, y: number, nx: number, ny: number, end: 0 | 1) => {
        if (Math.hypot(x, y) > capDistM + 30) return
        const d = Math.hypot(nx - x, ny - y)
        if (d < 1e-4) return
        const k = `${Math.floor(x / EP_CELL)},${Math.floor(y / EP_CELL)}`
        let list = epGrid.get(k)
        if (!list) epGrid.set(k, (list = []))
        list.push({ x, y, outX: (nx - x) / d, outY: (ny - y) / d, len, half: dec.halfWidthM, oneway: dec.oneway, end, surface })
      }
      addEnd(pts[0][0], pts[0][1], pts[1][0], pts[1][1], 0)
      addEnd(pts[pts.length - 1][0], pts[pts.length - 1][1], pts[pts.length - 2][0], pts[pts.length - 2][1], 1)
    }
  }
  const J_CELL = 32
  const jGrid = new Map<string, { poly: [number, number][]; cx: number; cy: number; rad: number }[]>()
  if (hasTopology) {
    for (const jRow of roadGraph.junctions) {
      const flags = jRow[1]
      if ((flags & KIT_ROAD_FLAG_BRIDGE) !== 0 || decodeFlagsLayer(flags) !== 0) continue
      const poly = outlineFromFlat(jRow, 2, 0.1)
      if (poly.length < 3) continue
      const [cx, cy] = centroid(poly)
      if (Math.hypot(cx, cy) > capDistM + 40) continue
      let rad = 0
      for (const [px, py] of poly) rad = Math.max(rad, Math.hypot(px - cx, py - cy))
      for (let gx = Math.floor((cx - rad) / J_CELL); gx <= Math.floor((cx + rad) / J_CELL); gx++) {
        for (let gy = Math.floor((cy - rad) / J_CELL); gy <= Math.floor((cy + rad) / J_CELL); gy++) {
          const k = `${gx},${gy}`
          let list = jGrid.get(k)
          if (!list) jGrid.set(k, (list = []))
          list.push({ poly, cx, cy, rad })
        }
      }
    }
  }
  const inAnyJunction = (px: number, py: number) => {
    const list = jGrid.get(`${Math.floor(px / J_CELL)},${Math.floor(py / J_CELL)}`)
    if (!list) return false
    for (const j of list) {
      if (Math.hypot(px - j.cx, py - j.cy) <= j.rad + 0.5 && ringContains(j.poly, px, py)) return true
    }
    return false
  }
  const spanClearOfJunctions = (cx: number, cy: number, ux: number, uy: number, half: number, sEnd: number) => {
    const nx = -uy, ny = ux
    const w = Math.max(0.35, half - 0.1)
    for (const s of [0.3, sEnd * 0.5, sEnd]) {
      const bx = cx + ux * s, by = cy + uy * s
      if (inAnyJunction(bx, by) || inAnyJunction(bx + nx * w, by + ny * w) || inAnyJunction(bx - nx * w, by - ny * w)) return false
    }
    return true
  }

  // Deduplicate opposite-facing or overlapping setback strips at any angle using exact 2D OBB SAT.
  const kept: (CrosswalkBox & { kind: number; idx: number })[] = []
  for (const row of roadGraph.crossings) {
    const cx = row[0] / 10
    const cy = row[1] / 10
    if (Math.hypot(cx, cy) > capDistM) continue
    const rad = (row[2] * Math.PI) / 180
    const ux = Math.cos(rad)
    const uy = Math.sin(rad)
    const kind = row[4] ?? 4
    let half = Math.max(0.5, row[3] / 10 - 0.3)
    let stopBar: RibbonBand['stopBar'] = undefined
    let oneway = false

    if (hasTopology) {
      let host: EdgeEndEntry | null = null
      let bestD = 1.4
      const gx = Math.floor(cx / EP_CELL), gy = Math.floor(cy / EP_CELL)
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const ep of epGrid.get(`${gx + dx},${gy + dy}`) ?? []) {
            const d = Math.hypot(ep.x - cx, ep.y - cy)
            if (d < bestD && ep.outX * ux + ep.outY * uy > 0.72) {
              bestD = d
              host = ep
            }
          }
        }
      }
      if (host) {
        if (!host.surface || host.len < ZEBRA_MIN_EDGE_LEN_M) continue
        half = Math.max(0.5, host.half - 0.3)
        oneway = host.oneway
        if (!spanClearOfJunctions(cx, cy, ux, uy, half, 0.2 + ZEBRA_LEN_M)) continue
        const approaching = !host.oneway || host.end === 1
        const minStopEdgeM = host.oneway ? 0.2 + ZEBRA_STOP_TOTAL_M + 0.8 : 2 * (0.2 + ZEBRA_STOP_TOTAL_M) + 0.4
        if (approaching && host.len >= minStopEdgeM && spanClearOfJunctions(cx, cy, ux, uy, half, 0.2 + ZEBRA_STOP_TOTAL_M)) {
          stopBar = host.oneway ? 'full' : 'approach'
        }
      } else if (jGrid.size > 0 && !spanClearOfJunctions(cx, cy, ux, uy, half, 0.2 + ZEBRA_LEN_M)) {
        continue
      }
    }

    const stripLen = stopBar ? ZEBRA_STOP_TOTAL_M : ZEBRA_LEN_M
    const box: CrosswalkBox = {
      mx: cx + ux * (0.2 + stripLen * 0.5),
      my: cy + uy * (0.2 + stripLen * 0.5),
      ux,
      uy,
      halfLen: stripLen * 0.5,
      halfW: half
    }
    const path: RibbonPath = {
      pts: [
        [cx + ux * 0.2, cy + uy * 0.2],
        [cx + ux * (0.2 + stripLen), cy + uy * (0.2 + stripLen)]
      ],
      bands: [{ half, colour: [1, 1, 1], lift: ROAD_LIFT_MAX_M + 0.008, oneway, stopBar }],
      mark: ROAD_ZEBRA_CODE
    }
    // These short ramp mouths are on the West 3rd deck. Paint on the
    // adjoining ground would land on the port road below.
    if (stationId === 'cleveland' && Math.abs(cx + 357) < 10 && cy > 40 && cy < 76) {
      if (cy > 75) path.dyAt = s => westThirdNorth(cy + 0.2 + s) + 0.035
      else if (cy < 43) path.dyAt = s => 5.5 + (0.2 + s) * 0.1 / 3.8 + 0.035
      else path.dyAt = () => cy < 58 ? 5.5 : 5
    }
    const dedupeSameArm = ZEPHYR_ZEBRA_DEDUPE_IDS.has(stationId)
    const dup = kept.find((k) => crosswalkBoxesOverlap(k, box, 0.5) || (dedupeSameArm && sameArmCloseCrosswalk(k, box, 10)))
    if (dup) {
      // Prefer explicit OSM crossing tags (kind === 1) over generated junction setbacks (kind === 4).
      if (kind === 1 && dup.kind !== 1) {
        out[dup.idx] = path
        Object.assign(dup, box, { kind })
      }
      continue
    }
    kept.push({ ...box, kind, idx: out.length })
    out.push(path)
  }
  return out
}

const PORTAL_ROAD_CLASS_MAX = 6
const PORTAL_HEADWALL_H_M = 4.4
const PORTAL_LINTEL_H_M = 0.85
const PORTAL_JAMB_W_M = 0.55

/** Pairs opposite-facing flat-grade tunnel portals across a rail corridor so chopped approaches continue as level asphalt instead of dead-end stubs. */
function flatPortalConnectorPaths(roadGraph: SerializedRoadGraph, placer: KitPlacer, maxDistM: number): RibbonPath[] {
  const portals = roadGraph.portals.filter((r) => (r[4] ?? 5) <= PORTAL_ROAD_CLASS_MAX && (r[5] ?? 0) >= 0)
  const used = new Set<number>()
  const out: RibbonPath[] = []
  const asphalt = rgb(ASPHALT)
  const isFlat = (ca: number, cl: number, ua: number, ul: number, cls: number) => {
    const wx = placer.fx * ca + placer.lx * cl
    const wz = placer.fz * ca + placer.lz * cl
    const fx = placer.fx * ua + placer.lx * ul
    const fz = placer.fz * ua + placer.lz * ul
    const [, gl] = placer.track(wx, wz)
    const y0 = kitFlatY(placer.ground(wx, wz), gl) + roadLiftM(cls)
    const g10 = placer.ground(wx + fx * 10, wz + fz * 10)
    const g20 = placer.ground(wx + fx * 20, wz + fz * 20)
    return Math.max(g10.high, g20.high) - y0 < 2.5
  }
  for (let i = 0; i < portals.length; i++) {
    if (used.has(i)) continue
    const a = portals[i]
    const ax = a[0] / 10, ay = a[1] / 10, ar = (a[2] * Math.PI) / 180, ac = a[4] ?? 5
    const ahw = Math.max(1.8, a[3] / 10)
    if (Math.hypot(ax, ay) > maxDistM) continue
    const uax = Math.cos(ar), uay = Math.sin(ar)
    if (!isFlat(ax, ay, uax, uay, ac)) continue
    let best = -1, bestD = Infinity
    for (let j = i + 1; j < portals.length; j++) {
      if (used.has(j)) continue
      const b = portals[j]
      const bx = b[0] / 10, by = b[1] / 10, br = (b[2] * Math.PI) / 180, bc = b[4] ?? 5
      if (Math.abs(ac - bc) > 1 || Math.hypot(bx, by) > maxDistM) continue
      const dx = bx - ax, dy = by - ay, dist = Math.hypot(dx, dy)
      if (dist < 4 || dist > 220) continue
      const ubx = Math.cos(br), uby = Math.sin(br)
      const fwd = dx * uax + dy * uay
      const lat = Math.abs(-dx * uay + dy * uax)
      const opp = uax * ubx + uay * uby
      if (fwd > 2 && lat <= Math.max(15, dist * 0.12) && opp < -0.9 && dist < bestD && isFlat(bx, by, ubx, uby, bc)) {
        best = j; bestD = dist
      }
    }
    if (best < 0) continue
    const b = portals[best]
    const bx = b[0] / 10, by = b[1] / 10, bhw = Math.max(1.8, b[3] / 10)
    used.add(i); used.add(best)
    const half = Math.max(ahw, bhw)
    // Sample midpoint height too so a real ridge/hill crossing stays skipped.
    const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5
    const wx = placer.fx * mx + placer.lx * my, wz = placer.fz * mx + placer.lz * my
    const [, gl] = placer.track(wx, wz)
    const gMid = placer.ground(wx, wz)
    if (gMid.high - (kitFlatY(gMid, gl) + roadLiftM(ac)) >= 2.5) continue
    // Subdivide smoothly across long crossings so ribbon conforms to ground.
    const steps = Math.max(2, Math.ceil(bestD / 25))
    const pts: [number, number][] = []
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      pts.push([ax + (bx - ax) * t, ay + (by - ay) * t])
    }
    out.push({
      pts,
      bands: [{ half, colour: asphalt, lift: roadLiftM(ac), oneway: false }],
      mark: ROAD_MARK_CODE + ac,
      noBallastCut: true
    })
  }
  return out
}

/** Emits concrete grade-crossing deck panels, edge curbs, and white stop lines where a flat-grade portal connector crosses rail ballast/tracks (main line or `kit.rails`). */
function emitFlatPortalCrossings(connectors: readonly RibbonPath[], kit: StationKitData, placer: KitPlacer, ex: KitExclusion, acc: Acc): void {
  const panelCol = rgb(0x74777b)
  const curbCol = rgb(0x9a9da2)
  const stripeCol = rgb(0xe6e8ec)
  const yellowCol = rgb(0xd9b343)

  // Collect all aligned `kit.rails` segments (siding/branch/parallel lines outside `ex.rails`).
  const kitRailSegs: [number, number, number, number][] = []
  for (const rPts of alignedKitRailPaths(kit, placer)) {
    for (let i = 0; i + 1 < rPts.length; i++) {
      kitRailSegs.push([rPts[i][0], rPts[i][1], rPts[i + 1][0], rPts[i + 1][1]])
    }
  }

  const hitsTrack = (ca: number, cl: number): { hit: boolean; railY: number } => {
    const wx = placer.fx * ca + placer.lx * cl
    const wz = placer.fz * ca + placer.lz * cl
    const [ga, gl] = placer.track(wx, wz)
    const onBallast = ex.ballast.some((b) => ga > b.along0 - 0.5 && ga < b.along1 + 0.5 && gl > b.left0 - 0.8 && gl < b.left1 + 0.8)
    const onMainRail = ex.rails.some((r) => ga > r.along0 - 0.5 && ga < r.along1 + 0.5 && Math.abs(gl - r.left) < 3.0)
    const onKitRail = kitRailSegs.some(([a0, l0, a1, l1]) => pointToSegDist2D(ca, cl, a0, l0, a1, l1) < 2.8)
    if (!onBallast && !onMainRail && !onKitRail) return { hit: false, railY: NaN }
    const ry = onBallast || onMainRail ? placer.railY?.(wx, wz, ga) : NaN
    return { hit: true, railY: Number.isFinite(ry) ? (ry as number) : NaN }
  }

  const emitFlatQuad = (
    p0: [number, number],
    p1: [number, number],
    halfW: number,
    ta: number,
    tl: number,
    colour: [number, number, number],
    yAt: (a: number, l: number) => number
  ): void => {
    const pa = -tl, pl = ta
    const corners: [number, number][] = [
      [p0[0] + pa * halfW, p0[1] + pl * halfW],
      [p0[0] - pa * halfW, p0[1] - pl * halfW],
      [p1[0] - pa * halfW, p1[1] - pl * halfW],
      [p1[0] + pa * halfW, p1[1] + pl * halfW]
    ]
    const ids = corners.map(([ca, cl]) => {
      const wx = placer.fx * ca + placer.lx * cl
      const wz = placer.fz * ca + placer.lz * cl
      return pushSkirtVert(acc, wx, yAt(ca, cl), wz, 0, 1, 0, colour)
    })
    upTri(acc, ids[0], ids[1], ids[2])
    upTri(acc, ids[0], ids[2], ids[3])
  }

  for (const conn of connectors) {
    const pts = conn.pts
    if (pts.length < 2) continue
    const half = conn.bands[0]?.half ?? 4.0
    const lift = conn.bands[0]?.lift ?? 0.03
    const start = pts[0], end = pts[pts.length - 1]
    const dx = end[0] - start[0], dy = end[1] - start[1]
    const len = Math.hypot(dx, dy)
    if (len < 6) continue
    const ta = dx / len, tl = dy / len
    const pa = -tl, pl = ta

    const ptAt = (s: number): [number, number] => [start[0] + ta * s, start[1] + tl * s]
    const groundYAt = (ca: number, cl: number): number => {
      const wx = placer.fx * ca + placer.lx * cl
      const wz = placer.fz * ca + placer.lz * cl
      const [, gl] = placer.track(wx, wz)
      return kitFlatY(placer.ground(wx, wz), gl)
    }

    // Collect contiguous rail/ballast crossing spans along the connector centerline.
    const step = 0.75
    const spans: { s0: number; s1: number; railY: number }[] = []
    let curStart = -1, curEnd = -1, curRailY = -Infinity
    for (let s = 0; s <= len; s += step) {
      const [ca, cl] = ptAt(s)
      const { hit, railY } = hitsTrack(ca, cl)
      if (hit) {
        if (curStart < 0) curStart = s
        curEnd = s
        if (Number.isFinite(railY)) curRailY = Math.max(curRailY, railY)
      } else if (curStart >= 0) {
        spans.push({ s0: Math.max(0, curStart - 1.6), s1: Math.min(len, curEnd + 1.6), railY: curRailY })
        curStart = -1; curEnd = -1; curRailY = -Infinity
      }
    }
    if (curStart >= 0) spans.push({ s0: Math.max(0, curStart - 1.6), s1: Math.min(len, curEnd + 1.6), railY: curRailY })

    // Merge spans separated by a narrow gap (< 4 m) into one clean crossing apron.
    const merged: { s0: number; s1: number; railY: number }[] = []
    for (const sp of spans) {
      const prev = merged[merged.length - 1]
      if (prev && sp.s0 - prev.s1 < 4.0) {
        prev.s1 = sp.s1
        prev.railY = Math.max(prev.railY, sp.railY)
      } else {
        merged.push({ ...sp })
      }
    }
    if (!merged.length) continue

    for (const sp of merged) {
      // Concrete crossing deck sits cleanly above the asphalt ribbon / gravel transition but below the steel rail head.
      const deckY = (ca: number, cl: number): number => {
        const gY = groundYAt(ca, cl) + lift + 0.025
        if (!Number.isFinite(sp.railY)) return gY
        return Math.min(sp.railY - 0.04, Math.max(gY, sp.railY - 0.12))
      }
      // Subdivide crossing panel every ~3 m to follow subtle ground slope cleanly.
      const segs = Math.max(1, Math.ceil((sp.s1 - sp.s0) / 3))
      for (let k = 0; k < segs; k++) {
        const a = sp.s0 + ((sp.s1 - sp.s0) * k) / segs
        const b = sp.s0 + ((sp.s1 - sp.s0) * (k + 1)) / segs
        emitFlatQuad(ptAt(a), ptAt(b), half + 0.3, ta, tl, panelCol, deckY)
        // Outer concrete curb trims framing the crossing panel.
        for (const side of [-1, 1] as const) {
          const off = side * (half + 0.28)
          const p0: [number, number] = [ptAt(a)[0] + pa * off, ptAt(a)[1] + pl * off]
          const p1: [number, number] = [ptAt(b)[0] + pa * off, ptAt(b)[1] + pl * off]
          emitFlatQuad(p0, p1, 0.18, ta, tl, curbCol, (ca, cl) => deckY(ca, cl) + 0.015)
        }
      }

      // White transverse stop lines and yellow center-line continuity approaching both sides of the crossing.
      const markingY = (ca: number, cl: number): number => groundYAt(ca, cl) + lift + 0.032
      for (const side of [-1, 1] as const) {
        const stopS = side < 0 ? sp.s0 - 4.0 : sp.s1 + 4.0
        if (stopS > 1.5 && stopS < len - 1.5) {
          emitFlatQuad(ptAt(stopS - 0.28), ptAt(stopS + 0.28), Math.max(1.2, half - 0.4), ta, tl, stripeCol, markingY)
        }
        const warnS = side < 0 ? sp.s0 - 1.3 : sp.s1 + 1.3
        if (warnS > 1.0 && warnS < len - 1.0) {
          emitFlatQuad(ptAt(warnS - 0.14), ptAt(warnS + 0.14), Math.max(1.2, half - 0.35), ta, tl, stripeCol, markingY)
        }
        // Subtle dashed centerline leading up to the crossing deck.
        const dashFrom = side < 0 ? 1.5 : sp.s1 + 4.8
        const dashTo = side < 0 ? sp.s0 - 4.8 : len - 1.5
        for (let ds = dashFrom; ds + 3.0 < dashTo; ds += 7.0) {
          emitFlatQuad(ptAt(ds), ptAt(ds + 3.2), 0.12, ta, tl, yellowCol, markingY)
        }
      }
    }
  }
}

/** Subtle concrete tunnel portal headwall + recessed dark mouth where drivable surface roads enter tunnels. */
function emitTunnelPortals(roadGraph: SerializedRoadGraph, placer: KitPlacer, ex: KitExclusion, acc: Acc, maxDistM: number): void {
  const wallCol = rgb(PORTAL_HEADWALL_COLOUR)
  const mouthCol = rgb(PORTAL_MOUTH_COLOUR)
  for (const row of roadGraph.portals) {
    const cls = row[4] ?? 5
    if (cls > PORTAL_ROAD_CLASS_MAX) continue
    const ca = row[0] / 10
    const cl = row[1] / 10
    if (Math.hypot(ca, cl) > maxDistM) continue
    const wx = placer.fx * ca + placer.lx * cl
    const wz = placer.fz * ca + placer.lz * cl
    const [ga, gl] = placer.track(wx, wz)
    if (ex.ballast.some((b) => ga > b.along0 && ga < b.along1 && gl > b.left0 - 2 && gl < b.left1 + 2)) continue

    const rad = (row[2] * Math.PI) / 180
    const ua = Math.cos(rad), ul = Math.sin(rad) // points INTO tunnel
    const pa = -ul, pl = ua
    const fx = placer.fx * ua + placer.lx * ul
    const fz = placer.fz * ua + placer.lz * ul
    const px = placer.fx * pa + placer.lx * pl
    const pz = placer.fz * pa + placer.lz * pl
    const outN: [number, number, number] = [-fx, 0, -fz]
    const half = Math.max(1.8, row[3] / 10)
    const g = placer.ground(wx, wz)
    const y0 = kitFlatY(g, gl) + roadLiftM(cls)
    const g10 = placer.ground(wx + fx * 10, wz + fz * 10)
    const g20 = placer.ground(wx + fx * 20, wz + fz * 20)
    // Skip freestanding headwall billboards where terrain behind the portal stays flat (no hillside/embankment to enter).
    if (Math.max(g10.high, g20.high) - y0 < 2.5) continue
    const yBot = g.low - 0.3

    const emitQuad = (
      a: [number, number, number],
      b: [number, number, number],
      c: [number, number, number],
      d: [number, number, number],
      n: [number, number, number],
      col: [number, number, number]
    ) => {
      const v0 = pushSkirtVert(acc, a[0], a[1], a[2], n[0], n[1], n[2], col)
      const v1 = pushSkirtVert(acc, b[0], b[1], b[2], n[0], n[1], n[2], col)
      const v2 = pushSkirtVert(acc, c[0], c[1], c[2], n[0], n[1], n[2], col)
      const v3 = pushSkirtVert(acc, d[0], d[1], d[2], n[0], n[1], n[2], col)
      orientTri(acc, v0, v1, v2, n)
      orientTri(acc, v0, v2, v3, n)
    }
    const pt = (lat: number, y: number, inset: number): [number, number, number] => [
      wx + fx * inset + px * lat,
      y,
      wz + fz * inset + pz * lat
    ]
    const emitFace = (lat0: number, lat1: number, bot: number, top: number, inset: number, col: [number, number, number]) => {
      emitQuad(pt(lat0, bot, inset), pt(lat1, bot, inset), pt(lat1, top, inset), pt(lat0, top, inset), outN, col)
    }

    const boreTop = y0 + PORTAL_HEADWALL_H_M
    const headTop = boreTop + PORTAL_LINTEL_H_M
    const outerHalf = half + PORTAL_JAMB_W_M
    const recess = 0.35
    const cheek = 0.45
    const soffitCol = rgb(BRIDGE_SOFFIT_COLOUR)
    // Recessed dark mouth (slightly wider than jamb inner edge to seal quantization seams)
    emitFace(-(half + 0.04), half + 0.04, y0 - 0.1, boreTop + 0.04, recess, mouthCol)
    // Concrete headwall lintel + left/right jamb front faces
    emitFace(-outerHalf, outerHalf, boreTop - 0.08, headTop, 0.0, wallCol)
    emitFace(half, outerHalf, yBot, boreTop, 0.0, wallCol)
    emitFace(-outerHalf, -half, yBot, boreTop, 0.0, wallCol)
    // Inner jamb returns + lintel underside soffit closing the recess (prevents oblique side/top gaps)
    emitQuad(pt(half, yBot, 0.0), pt(half, yBot, recess), pt(half, boreTop, recess), pt(half, boreTop, 0.0), [-px, 0, -pz], soffitCol)
    emitQuad(pt(-half, yBot, recess), pt(-half, yBot, 0.0), pt(-half, boreTop, 0.0), pt(-half, boreTop, recess), [px, 0, pz], soffitCol)
    emitQuad(pt(-half, boreTop, 0.0), pt(half, boreTop, 0.0), pt(half, boreTop, recess), pt(-half, boreTop, recess), [0, -1, 0], soffitCol)
    // Headwall top coping + outer cheek returns into the embankment
    emitQuad(pt(-outerHalf, headTop, 0.0), pt(outerHalf, headTop, 0.0), pt(outerHalf, headTop, cheek), pt(-outerHalf, headTop, cheek), [0, 1, 0], wallCol)
    emitQuad(pt(outerHalf, yBot, 0.0), pt(outerHalf, yBot, cheek), pt(outerHalf, headTop, cheek), pt(outerHalf, headTop, 0.0), [px, 0, pz], wallCol)
    emitQuad(pt(-outerHalf, yBot, cheek), pt(-outerHalf, yBot, 0.0), pt(-outerHalf, headTop, 0.0), pt(-outerHalf, headTop, cheek), [-px, 0, -pz], wallCol)
  }
}

const RAIL_MOUTH_HALF_M = 2.9
const RAIL_MOUTH_CLEAR_M = 6.3
const RAIL_MOUTH_WING_M = 2.2
const RAIL_MOUTH_DEPTH_M = 14
const RAIL_MOUTH_BOX_M = 36
const CAST_WALL_COLOUR = 0x8b8880

/** Concrete headwall and a short dark bore where a mapped track goes into a tunnel. */
function emitRailMouth(acc: Acc, m: NonNullable<KitTrackGraph['mouths']>[number], placer: KitPlacer): void {
  const lx = m.dz, lz = -m.dx, rail = m.y + RAIL_STACK_M, top = rail + RAIL_MOUTH_CLEAR_M, out: [number, number, number] = [-m.dx, 0, -m.dz]
  const ground = (d: number, l: number) => placer.ground(m.x + m.dx * d + lx * l, m.z + m.dz * d + lz * l)
  const crest = Math.max(top + 0.9, Math.min(top + 3, ground(8, 0).high + 0.4)), foot = ground(0, 0).low - 0.6
  const at = (d: number, l: number, y: number): [number, number, number] => [m.x + m.dx * d + lx * l, y, m.z + m.dz * d + lz * l]
  const face = (p: [number, number, number][], n: [number, number, number], colour: number, from?: [number, number]) => {
    // Cast concrete takes the distance along the wall and the height over the rail.
    const v = p.map(([x, y, z], i) => from ? pushVert(acc, x, y, z, n[0], n[1], n[2], rgb(colour), EDGE_CONCRETE_CODE, from[i === 1 || i === 2 ? 1 : 0], y - rail) : pushSkirtVert(acc, x, y, z, n[0], n[1], n[2], rgb(colour)))
    orientTri(acc, v[0], v[1], v[2], n)
    orientTri(acc, v[0], v[2], v[3], n)
  }
  const half = RAIL_MOUTH_HALF_M, left = Math.max(half + 0.3, Math.min(half + RAIL_MOUTH_WING_M, m.room[0])), right = Math.max(half + 0.3, Math.min(half + RAIL_MOUTH_WING_M, m.room[1]))
  const front = (l0: number, l1: number, y0: number, y1: number) => face([at(0, l0, y0), at(0, l1, y0), at(0, l1, y1), at(0, l0, y1)], out, CAST_WALL_COLOUR, [l0 + 20, l1 + 20])
  front(-right, -half, foot, crest)
  front(half, left, foot, crest)
  front(-half, half, top, crest)
  face([at(0, -right, crest), at(0, left, crest), at(1.1, left, crest), at(1.1, -right, crest)], [0, 1, 0], PORTAL_HEADWALL_COLOUR)
  for (const f of [-1, 1]) face([at(0, f * half, foot), at(RAIL_MOUTH_DEPTH_M, f * half, foot), at(RAIL_MOUTH_DEPTH_M, f * half, top), at(0, f * half, top)], [-f * lx, 0, -f * lz], RAIL_BORE_COLOUR)
  face([at(0, -half, top), at(0, half, top), at(RAIL_MOUTH_DEPTH_M, half, top), at(RAIL_MOUTH_DEPTH_M, -half, top)], [0, -1, 0], RAIL_BORE_COLOUR)
  face([at(0, -half, m.y), at(0, half, m.y), at(RAIL_MOUTH_DEPTH_M, half, m.y), at(RAIL_MOUTH_DEPTH_M, -half, m.y)], [0, 1, 0], RAIL_BORE_COLOUR)
  // Where the hill is lower than the bore, the tunnel shows as a concrete box until the ground covers it.
  const outer = half + 0.3, roof = top + 0.6
  let deep = RAIL_MOUTH_DEPTH_M
  while (deep < RAIL_MOUTH_BOX_M && Math.min(ground(deep, outer).high, ground(deep, -outer).high) < roof) deep += 4
  for (const f of [-1, 1]) face([at(0, f * outer, foot), at(deep, f * outer, foot), at(deep, f * outer, roof), at(0, f * outer, roof)], [f * lx, 0, f * lz], CAST_WALL_COLOUR, [0, deep])
  face([at(0, -outer, roof), at(0, outer, roof), at(deep, outer, roof), at(deep, -outer, roof)], [0, 1, 0], PORTAL_HEADWALL_COLOUR)
  face([at(deep, -outer, foot), at(deep, outer, foot), at(deep, outer, roof), at(deep, -outer, roof)], [m.dx, 0, m.dz], CAST_WALL_COLOUR, [0, 2 * outer])
  face([at(RAIL_MOUTH_DEPTH_M, -half, foot), at(RAIL_MOUTH_DEPTH_M, half, foot), at(RAIL_MOUTH_DEPTH_M, half, top), at(RAIL_MOUTH_DEPTH_M, -half, top)], out, PORTAL_MOUTH_COLOUR)
}

const RAIL_DECK_HALF_M = 2.75
const RAIL_DECK_DEPTH_M = 1.5
const RAIL_DECK_MIN_RISE_M = 1.2
const RAIL_PIER_PITCH_M = 28
const RAIL_PIER_HALF_M = 0.7
/** A pier stands this far from the centre line of every track under the bridge. */
const RAIL_PIER_CLEAR_M = 3.4

/** Tunnel mouths and railway bridges of the mapped tracks. */
export function* buildRailWorks(graph: KitTrackGraph, placer: KitPlacer, ex: KitExclusion, acc: Acc): Generator<void, void, void> {
  for (const m of graph.mouths ?? []) emitRailMouth(acc, m, placer)
  yield
  emitRailWalls(acc, graph, placer)
  yield
  emitRailDecks(acc, graph, placer, ex)
}

/** Retaining walls beside tracks that run high over the line. */
function emitRailWalls(acc: Acc, graph: KitTrackGraph, placer: KitPlacer): void {
  const face = rgb(CAST_WALL_COLOUR), cap = rgb(BRIDGE_CONCRETE_COLOUR), out = RAIL_DECK_HALF_M + 0.6
  for (const { pts } of graph.runs) {
    const at = (k: number, f: number) => {
      const p = pts[k], a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = ((b.z - a.z) / l) * f, nz = (-(b.x - a.x) / l) * f
      return { p, nx, nz, foot: placer.ground(p.x + nx * out, p.z + nz * out).low - 0.6, top: p.y + 0.15 }
    }
    for (let k = 1; k < pts.length; k++) {
      const f = pts[k].wall ?? pts[k - 1].wall
      if (!f) continue
      const a = at(k - 1, f), b = at(k, f)
      const quad = (off: readonly [number, number], y: readonly [number, number, number, number], n: [number, number, number], c: [number, number, number], cast: boolean) => {
        const v = ([[a, off[0], y[0]], [b, off[0], y[1]], [b, off[1], y[2]], [a, off[1], y[3]]] as const).map(([e, l, h]) => pushVert(acc, e.p.x + e.nx * l, h, e.p.z + e.nz * l, ...n, c, cast ? EDGE_CONCRETE_CODE : SURF_PLAIN, cast ? e.p.along : 0, cast ? h - e.p.y + 2 : 0))
        orientTri(acc, v[0], v[1], v[2], n)
        orientTri(acc, v[0], v[2], v[3], n)
      }
      quad([out, out], [a.foot, b.foot, b.top, a.top], [a.nx, 0, a.nz], face, true)
      quad([out, out - 0.35], [a.top, b.top, b.top, a.top], [0, 1, 0], cap, false)
      quad([out - 0.35, out - 0.35], [a.top - 0.6, b.top - 0.6, b.top, a.top], [-a.nx, 0, -a.nz], cap, false)
    }
  }
}

/** Concrete deck and piers under the tracks of a railway bridge. */
function emitRailDecks(acc: Acc, graph: KitTrackGraph, placer: KitPlacer, ex: KitExclusion): void {
  railDecks(acc, graph.runs, (x, z) => placer.ground(x, z).low, (x, z) => {
    const [ga, gl] = placer.track(x, z)
    if (placer.underpass?.(ga, gl, RAIL_PIER_HALF_M, true)) return true
    if (placer.stationId === 'cleveland') {
      // Waterfront Line over Front Avenue (including both walks) and the
      // service drive. These are station streets, outside the line cuttings.
      const a = x * placer.fx + z * placer.fz, l = x * placer.lx + z * placer.lz
      const foot = RAIL_PIER_HALF_M + 0.22
      if (pointToSegDist2D(a, l, -956, -25.5, -902.6, -25.3) < 9 + foot ||
          pointToSegDist2D(a, l, -902.6, -25.3, -855.7, -32) < 9 + foot ||
          pointToSegDist2D(a, l, -957.7, -0.2, -941.6, 19.6) < 2 + foot) return true
    }
    if (gameTracksAt(ex, ga).some((t) => Math.abs(t - gl) < RAIL_PIER_CLEAR_M)) return true
    const own = placer.surveyed?.(x, z)
    return Boolean(own && own.left < RAIL_PIER_CLEAR_M && own.left > -RAIL_PIER_CLEAR_M - TERMINUS_TRACK_SPACING_M)
  })
}

export interface RailDeckPoint { x: number; y: number; z: number; along: number; /** Metres over the land. */ rise?: number; span?: boolean; surveyedSpan?: boolean }
/** The same for any tracks. `onLine` tells where the running line lies: no pier stands there. */
export function railDecks(acc: Acc, all: readonly { pts: readonly RailDeckPoint[] }[], foot: (x: number, z: number) => number, onLine: (x: number, z: number) => boolean): void {
  const onDeck = (p: RailDeckPoint) => p.span || (p.rise ?? 0) > RAIL_DECK_MIN_RISE_M
  const runs = all.filter((r) => r.pts.some(onDeck))
  if (!runs.length) return
  const cell = (v: number) => Math.floor(v / KIT_TRACK_STEP_M), low = new Map<string, [number, number][]>()
  for (const r of all) for (const p of r.pts) {
    if (onDeck(p)) continue
    const k = `${cell(p.x)},${cell(p.z)}`
    low.set(k, [...(low.get(k) ?? []), [p.x, p.z]])
  }
  const free = (x: number, z: number) => {
    if (onLine(x, z)) return false
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [px, pz] of low.get(`${cell(x) + i},${cell(z) + j}`) ?? []) if (Math.hypot(px - x, pz - z) < RAIL_PIER_CLEAR_M + 1) return false
    return true
  }
  const colour = rgb(BRIDGE_CONCRETE_COLOUR), soffit = rgb(BRIDGE_SOFFIT_COLOUR)
  for (const run of runs) {
    let next = RAIL_PIER_PITCH_M / 2
    for (let k = 1; k < run.pts.length; k++) {
      const a = run.pts[k - 1], b = run.pts[k]
      if (!onDeck(a) && !onDeck(b)) continue
      const perp = (i: number): [number, number] => {
        const p = run.pts[Math.max(0, i - 1)], q = run.pts[Math.min(run.pts.length - 1, i + 1)], l = Math.hypot(q.x - p.x, q.z - p.z) || 1
        return [(q.z - p.z) / l, -(q.x - p.x) / l]
      }
      const pa = perp(k - 1), pb = perp(k)
      const quad = (l0: number, y0: number, l1: number, y1: number, n: [number, number, number], c: [number, number, number], cast = false) => {
        const v = ([[a, pa, l0, y0], [b, pb, l0, y0], [b, pb, l1, y1], [a, pa, l1, y1]] as const).map(([p, q, l, y]) => pushVert(acc, p.x + q[0] * l, p.y + y, p.z + q[1] * l, n[0], n[1], n[2], c, cast ? EDGE_CONCRETE_CODE : SURF_PLAIN, cast ? p.along : 0, cast ? y + 2 : 0))
        orientTri(acc, v[0], v[1], v[2], n)
        orientTri(acc, v[0], v[2], v[3], n)
      }
      // Beside other tracks a parapet would stand in their ballast.
      const h = RAIL_DECK_HALF_M, top = a.span || b.span ? 0 : 0.45, under = -RAIL_DECK_DEPTH_M
      for (const f of [-1, 1]) {
        quad(f * h, under, f * h, top, [f * pa[0], 0, f * pa[1]], rgb(CAST_WALL_COLOUR), true)
        quad(f * (h - 0.25), 0, f * (h - 0.25), top, [-f * pa[0], 0, -f * pa[1]], colour)
        quad(f * h, top, f * (h - 0.25), top, [0, 1, 0], colour)
      }
      quad(-h, 0, h, 0, [0, 1, 0], colour)
      quad(-h, under, h, under, [0, -1, 0], soffit)
      if (a.surveyedSpan || b.surveyedSpan) {
        // The approach fill ends at the bearing. Close its cut face at each bank only.
        const abutment = (p: RailDeckPoint, axis: [number, number]) => {
          const bottom = Math.min(...[-h, 0, h].map(l => foot(p.x + axis[0] * l, p.z + axis[1] * l))) - 0.4
          if (bottom < p.y + under && !onLine(p.x, p.z)) {
            box(acc, p.x, p.z, ...axis, h, 0.45, bottom, p.y + under + 0.1, colour, EDGE_CONCRETE_CODE)
          }
        }
        if (k === 1) abutment(a, pa)
        if (k === run.pts.length - 1) abutment(b, pb)
        continue
      }
      while (next <= b.along) {
        const t = Math.max(0, (next - a.along) / (b.along - a.along || 1)), x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t
        if (!free(x, z)) {
          next += 4
          continue
        }
        emitBridgePier(acc, x, z, pa[1], -pa[0], RAIL_PIER_HALF_M, foot(x, z) - 0.5, y + under, colour)
        next += RAIL_PIER_PITCH_M
      }
      if (next < b.along) next = b.along
    }
  }
}

type RoadFloor = (s: number, totalLen: number) => number

/**
 * Bridges over a surveyed cutting. The map gives no heights, so the deck takes the height of the two rims and
 * keeps only the lift that the clearance over the rail still needs. The roads behind it stay level to the rim;
 * where the ground never gets that high they come down as a ramp, through junctions too.
 */
function carryDecksOverCuttings(rg: SerializedRoadGraph, edgePts: [number, number][][], edgeDecs: DecodedKitRoad[], endJunctions: [number, number][], placer: KitPlacer, survey: (along: number) => boolean): { graph: SerializedRoadGraph; floorAt: Map<number, RoadFloor>; junctionFloor: Map<number, number>; dropped: Set<number> } {
  const floorAt = new Map<number, RoadFloor>()
  const junctionFloor = new Map<number, number>()
  const xz = (a: number, l: number): [number, number] => [placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l]
  const ground = (p: [number, number]) => placer.ground(...xz(...p)).mid
  const endPoint = (ei: number, end: number) => edgePts[ei][end ? edgePts[ei].length - 1 : 0]
  const nodeOf = (ei: number, end: number) => {
    const j = endJunctions[ei]?.[end] ?? -1
    const p = endPoint(ei, end)
    return j >= 0 ? `j${j}` : `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`
  }
  const arms = new Map<string, [number, number][]>()
  edgePts.forEach((pts, ei) => {
    if (pts.length > 1) for (const end of [0, 1]) arms.set(nodeOf(ei, end), [...(arms.get(nodeOf(ei, end)) ?? []), [ei, end]])
  })
  /** By road node: the level deck height, and that height plus the fall over the level part still to come. */
  const nodes = new Map<string, { cap: number; head: number }>()
  const isService = (ei: number) => edgeDecs[ei].cls >= SERVICE_ROAD_CLS
  const serviceRamps = new Set<number>()
  const heading = (ei: number, end: number): [number, number] => {
    const pts = edgePts[ei], p = endPoint(ei, end), q = end ? pts[pts.length - 2] : pts[1], len = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1
    return [(p[0] - q[0]) / len, (p[1] - q[1]) / len]
  }
  /** The arm that goes on in the direction in which edge `ei` arrives at the node. */
  const straightOn = (node: string, ei: number, end: number) => {
    const [da, dl] = heading(ei, end)
    let best = -1, bestDot = 0.5
    for (const [arm, armEnd] of arms.get(node) ?? []) {
      if (arm === ei) continue
      const [a, l] = heading(arm, armEnd), dot = -(a * da + l * dl)
      if (dot > bestDot) { bestDot = dot; best = arm }
    }
    return best
  }
  const runDown = (from: number, end: number, cap: number, level: number) => {
    const queue: [string, number, number, number][] = [[nodeOf(from, end), cap + level * CUTTING_RAMP_GRADE, from, end]]
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [node, head, inEdge, inEnd] = next
      if ((nodes.get(node)?.head ?? -Infinity) >= head) continue
      nodes.set(node, { cap, head })
      for (const [arm, armEnd] of arms.get(node) ?? []) {
        if (edgeDecs[arm].bridge) continue
        if (isService(arm)) {
          if (!isService(from) || arm !== straightOn(node, inEdge, inEnd)) continue
          serviceRamps.add(arm)
        }
        const left = head - polylineLen2D(edgePts[arm]) * CUTTING_RAMP_GRADE
        if (left > ground(endPoint(arm, 1 - armEnd)) + 0.15) queue.push([nodeOf(arm, 1 - armEnd), left, arm, 1 - armEnd])
      }
    }
  }
  const unbanked: number[] = []
  const besideLine = (p: [number, number]) => {
    const [x, z] = xz(...p)
    return Math.abs(placer.track(x, z)[1]) < CUTTING_RIM_REACH_M + 5 && placer.foldS !== undefined && placer.routeS !== undefined && survey(placer.routeS(x, z) - placer.foldS)
  }
  const bridges = rg.bridges.map((row) => {
    if (row[1] !== 1 && row[1] !== 3) return row
    const pts = edgePts[row[0]]
    let low = Infinity
    let rail = -Infinity
    const crossed: [number, number][] = []
    let run = 0, last: [number, number] | null = null
    walkPolyline(pts, 2, (a, l) => {
      if (last) run += Math.hypot(a - last[0], l - last[1])
      last = [a, l]
      const [x, z] = xz(a, l)
      const [ga, gl] = placer.track(x, z)
      low = Math.min(low, placer.ground(x, z).mid)
      if (Math.abs(gl) >= 8) return
      crossed.push([run, placer.railY?.(x, z, ga) ?? -Infinity])
      if (Math.abs(gl) < 6) rail = Math.max(rail, crossed[crossed.length - 1][1])
    })
    const rims = [0, 1].map((end) => {
      const p = end ? pts[pts.length - 1] : pts[0]
      const q = end ? pts[pts.length - 2] : pts[1]
      const len = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1
      let top = ground(p), at = 0
      for (let d = 3; d <= CUTTING_RIM_REACH_M; d += 3) {
        const g = ground([p[0] + ((p[0] - q[0]) * d) / len, p[1] + ((p[1] - q[1]) * d) / len])
        if (g > top + 0.1) { top = g; at = d }
      }
      return [top, at]
    })
    const [[h0, d0], [h1, d1]] = rims
    if (rail === -Infinity || Math.min(h0, h1) - low < CUTTING_MIN_RISE_M || Math.min(h0, h1) < rail) {
      if (isService(row[0]) && [0, 1].every((end) => besideLine(endPoint(row[0], end)))) unbanked.push(row[0])
      return row
    }
    const lift = Math.max(0, ...crossed.map(([s, y]) => y + CUTTING_CLEAR_M + CUTTING_DECK_DEPTH_M - h0 - ((h1 - h0) * s) / (run || 1)))
    floorAt.set(row[0], (s, L) => h0 + lift + ((h1 - h0) * s) / (L || 1))
    runDown(row[0], 0, h0 + lift, d0)
    runDown(row[0], 1, h1 + lift, d1)
    return [row[0], row[1], 0, 0, Math.round(polylineLen2D(pts) * 10), ...row.slice(5)]
  })
  // The survey would show the bank of a service road that climbs to a deck. Without one the road cannot be placed: it and the pieces
  // that only it leads to stay out.
  const dropped = new Set<number>(unbanked)
  for (const [node, { cap, head }] of nodes) for (const [arm, armEnd] of arms.get(node)!) {
    if (!edgeDecs[arm].bridge && isService(arm) && !serviceRamps.has(arm) && Math.min(cap, head) - ground(endPoint(arm, armEnd)) > RAMP_RAIL_MIN_M) dropped.add(arm)
  }
  for (const start of [...dropped]) for (const end of [0, 1]) {
    let ei = start, at = nodeOf(start, end)
    for (;;) {
      const next = (arms.get(at) ?? []).filter(([arm]) => arm !== ei)
      if (next.length !== 1 || !isService(next[0][0]) || floorAt.has(next[0][0]) || dropped.has(next[0][0])) break
      ei = next[0][0]
      dropped.add(ei)
      at = nodeOf(ei, 1 - next[0][1])
    }
  }
  for (const [node, { cap, head }] of nodes) {
    if (node[0] === 'j') junctionFloor.set(+node.slice(1), Math.min(cap, head))
    for (const [arm, armEnd] of arms.get(node)!) {
      if (edgeDecs[arm].bridge || dropped.has(arm)) continue
      const other = floorAt.get(arm)
      floorAt.set(arm, (s, L) => Math.max(other?.(s, L) ?? -Infinity, Math.min(cap, head - (armEnd ? L - s : s) * CUTTING_RAMP_GRADE)))
    }
  }
  return { graph: { ...rg, bridges }, floorAt, junctionFloor, dropped }
}

/** Most of a road that meets a bridge or passes under one is painted on the terrain; this much of it is modelled. */
const CROSSING_ROAD_M = 60

/** Roads beyond the near graph that cross the game line on a bridge or through an opening under it, as a small road graph. */
function corridorCrossings(kit: StationKitData, placer: KitPlacer, modelled?: (x: number, z: number) => boolean): { graph: SerializedRoadGraph; bridgeOf: Map<number, number> } {
  const bridgeOf = new Map<number, number>()
  const edges: number[][] = []
  const bridges: number[][] = []
  const flat = (row: number[], off: number, pts: [number, number][]) => [...row.slice(0, off), ...pts.flatMap(([a, l]) => [Math.round(a * 10), Math.round(l * 10)])]
  const rows = kit.roads.map((row) => ({ row, dec: decodeKitRoad(row) })).filter(({ dec }) => dec.layer >= 0 && dec.coordOffset === 3)
    .map(({ row, dec }) => ({ row, dec, pts: outlineFromFlat(row, 3, 0.1) }))
    .filter(({ pts }) => pts.length > 1 && pts.some(([a, l]) => Math.hypot(a, l) > ROAD_NEAR_MAX_M))
  const taken = new Set<unknown>()
  for (const road of rows) {
    let hit: [number, number] | null = null
    let prev: number | null = null
    for (let i = 0; i + 1 < road.pts.length && !hit; i++) {
      const [p, q] = [road.pts[i], road.pts[i + 1]]
      if (Math.min(Math.hypot(...p), Math.hypot(...q)) < ROAD_NEAR_MAX_M) continue
      walkPolyline([p, q], 4, (a, l) => {
        const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
        const [ga, gl] = placer.track(x, z)
        if (prev !== null && Math.abs(gl) < 8 && Math.abs(prev) < 8 && prev * gl <= 0 && !hit) {
          const over = placer.ground(x, z).mid - (placer.railY?.(x, z, ga) ?? 0)
          if (road.dec.bridge || (over < -CUTTING_MIN_RISE_M && !modelled?.(x, z))) hit = [a, l]
        }
        prev = gl
      })
    }
    if (!hit) continue
    if (!road.dec.bridge) {
      edges.push(flat(road.row, 3, aroundPoint(road.pts, hit, CROSSING_ROAD_M / 2)))
      continue
    }
    const bridge = edges.length
    bridges.push([bridge, 1, 65, 0, Math.round(polylineLen2D(road.pts) * 10), -1083, Math.round(polylineLen2D(road.pts) * 10) + 1083])
    edges.push(road.row)
    for (const p of [road.pts[0], road.pts[road.pts.length - 1]]) {
      for (const next of rows) {
        if (next === road || next.dec.bridge || taken.has(next)) continue
        if (![next.pts[0], next.pts[next.pts.length - 1]].some((e) => Math.hypot(e[0] - p[0], e[1] - p[1]) < 0.3)) continue
        taken.add(next)
        bridgeOf.set(edges.length, bridge)
        edges.push(flat(next.row, 3, aroundPoint(next.pts, p, CROSSING_ROAD_M)))
      }
    }
  }
  return { graph: { v: 1, edges, junctions: [], crossings: [], bridges, portals: [], duals: [] }, bridgeOf }
}

const WET_ROAD_MIN_M = 6
const FAR_BRIDGE_CLEAR_M = 3
const FAR_BRIDGE_BANK_M = 4
const FAR_BRIDGE_RAMP_M = 55
/** Nearer to the game line than this a far bridge gets its soffit, inner parapets and piers. */
const FAR_BRIDGE_DETAIL_M = 350

/** This far inside the near graph a bridge at its rim still belongs to the far streets. */
const FAR_BRIDGE_REACH_M = 400
const SAME_STREET_M = 4

/** The part of a near street that no far bridge has taken, with the distance from its old start. */
function besideFarBridges(far: readonly RibbonPath[], nearM = ROAD_NEAR_MAX_M): (pts: [number, number][]) => { pts: [number, number][]; fromM: number } | null {
  const cells = new Map<string, [number, number][]>(), cell = (a: number, l: number) => `${Math.floor(a / 20)},${Math.floor(l / 20)}`
  for (const { pts } of far) walkPolyline(pts, 4, (a, l) => { cells.set(cell(a, l), [...(cells.get(cell(a, l)) ?? []), [a, l]]) })
  const taken = (a: number, l: number) => [-1, 0, 1].some((u) => [-1, 0, 1].some((v) => cells.get(cell(a + u * 20, l + v * 20))?.some((p) => Math.hypot(p[0] - a, p[1] - l) < SAME_STREET_M)))
  return (pts) => {
    if (cells.size === 0 || !pts.some(([a, l]) => Math.hypot(a, l) > nearM - FAR_BRIDGE_REACH_M)) return { pts, fromM: 0 }
    const free: { pts: [number, number][]; fromM: number }[] = []
    let along = 0, last = pts[0], open = false, hit = 0, all = 0
    walkPolyline(pts, 4, (a, l) => {
      along += Math.hypot(a - last[0], l - last[1])
      last = [a, l]
      all++
      if (taken(a, l)) { open = false; hit++; return }
      if (!open) free.push({ pts: [], fromM: along })
      open = true
      free[free.length - 1].pts.push(last)
    })
    if (hit < 3 && hit < all / 2) return { pts, fromM: 0 }
    const best = free.sort((p, q) => q.pts.length - p.pts.length)[0]
    return best && best.pts.length > 2 ? best : null
  }
}

/** Beyond the near graph the streets are paint on the terrain, and paint has no place on water: there each street gets a deck and two ramps. */
function farWaterBridges(kit: StationKitData, placer: KitPlacer, drawn: ReadonlySet<number[]>, nearM = ROAD_NEAR_MAX_M): RibbonPath[] {
  const water = kitWater(kit)
  if (water.areas.length === 0) return []
  const key = ([a, l]: [number, number]) => `${Math.round(a * 2)},${Math.round(l * 2)}`
  const rows = kit.roads.filter((row) => !drawn.has(row)).map((row) => { const dec = decodeKitRoad(row); return { dec, pts: outlineFromFlat(row, dec.coordOffset, 0.1) } })
    .filter(({ dec, pts }) => dec.layer >= 0 && pts.length > 1 && pts.some(([a, l]) => Math.hypot(a, l) > nearM - FAR_BRIDGE_REACH_M))
  type Row = (typeof rows)[number]
  const ends = new Map<string, Row[]>()
  for (const row of rows) for (const p of [row.pts[0], row.pts[row.pts.length - 1]]) ends.set(key(p), [...(ends.get(key(p)) ?? []), row])
  const wetRun = (pts: [number, number][]) => {
    let along = 0, last = pts[0], from = Infinity, to = -Infinity
    walkPolyline(pts, 3, (a, l) => {
      along += Math.hypot(a - last[0], l - last[1])
      last = [a, l]
      if (water.contains(a, l)) { from = Math.min(from, along); to = Math.max(to, along) }
    })
    return { from, to, long: along }
  }
  const wet = rows.filter((row) => { const r = wetRun(row.pts); return r.to - r.from > WET_ROAD_MIN_M && row.pts.some(([a, l]) => Math.hypot(a, l) > nearM) }), used = new Set<Row>()
  const paths: RibbonPath[] = []
  /** The street that leads on from the end of a line, and only a street of the same kind. */
  const next = (line: [number, number][], dec: DecodedKitRoad): Row | null => {
    const p = line[line.length - 1], q = line[line.length - 2], dir = [p[0] - q[0], p[1] - q[1]], len = Math.hypot(dir[0], dir[1]) || 1
    let best: Row | null = null, straight = 0.7
    for (const row of ends.get(key(p)) ?? []) {
      if (used.has(row) || Math.abs(row.dec.halfWidthM - dec.halfWidthM) > 3) continue
      const [a, b] = key(row.pts[0]) === key(p) ? [row.pts[0], row.pts[1]] : [row.pts[row.pts.length - 1], row.pts[row.pts.length - 2]]
      const dot = ((b[0] - a[0]) * dir[0] + (b[1] - a[1]) * dir[1]) / (len * (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1))
      if (dot > straight) { straight = dot; best = row }
    }
    return best
  }
  for (const start of wet) {
    if (used.has(start)) continue
    used.add(start)
    let line = start.pts
    for (let side = 0; side < 2; side++) {
      for (let more = 0; more < 12; more++) {
        const { to, long } = wetRun(line)
        if (long - to > FAR_BRIDGE_RAMP_M + FAR_BRIDGE_BANK_M) break
        const row = next(line, start.dec)
        if (!row) break
        used.add(row)
        const on = key(row.pts[0]) === key(line[line.length - 1]) ? row.pts : [...row.pts].reverse()
        line = [...line, ...on.slice(1)]
      }
      line = [...line].reverse()
    }
    const { from, to, long } = wetRun(line)
    if (to - from < WET_ROAD_MIN_M) continue
    const dense: [number, number][] = [], at: number[] = []
    let last = line[0], along = 0, detail = false, before: number | null = null
    const crossed: number[] = []
    walkPolyline(line, 4, (a, l) => {
      along += Math.hypot(a - last[0], l - last[1])
      last = [a, l]
      dense.push(last)
      at.push(along)
      const [, gl] = placer.track(placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l)
      if (Math.abs(gl) < FAR_BRIDGE_DETAIL_M) detail = true
      if (Math.abs(gl) < 8 || (before !== null && before * gl < 0 && Math.abs(gl - before) < 40)) crossed.push(along)
      before = gl
    })
    const b0 = Math.max(0, from - FAR_BRIDGE_BANK_M), b1 = Math.min(long, to + FAR_BRIDGE_BANK_M), ramp0 = Math.min(b0, FAR_BRIDGE_RAMP_M, ...crossed.filter((s) => s < b0).map((s) => b0 - s - FAR_BRIDGE_BANK_M)), ramp1 = Math.min(long - b1, FAR_BRIDGE_RAMP_M, ...crossed.filter((s) => s > b1).map((s) => s - b1 - FAR_BRIDGE_BANK_M))
    if (crossed.some((s) => s >= b0 && s <= b1)) continue
    const cut = (s0: number, s1: number) => dense.filter((_, i) => at[i] > s0 - 0.01 && at[i] < s1 + 0.01)
    const mid0 = at.find((s) => s >= b0 - 0.01) ?? 0, mid1 = at.filter((s) => s <= b1 + 0.01).pop() ?? long
    const look = { bands: [{ half: start.dec.halfWidthM, colour: rgb(ASPHALT), lift: roadLiftM(start.dec.cls), oneway: start.dec.oneway }], mark: ROAD_MARK_CODE + start.dec.cls, noBallastCut: true }
    const deck = cut(mid0, mid1)
    if (deck.length < 2) continue
    const land = ([a, l]: [number, number]) => placer.ground(placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l).high
    const y0 = land(deck[0]), y1 = land(deck[deck.length - 1]), deep = Math.min(y0, y1) - Math.min(...deck.map(land))
    // Between high banks the deck runs from rim to rim, and the streets need no ramp.
    const rise = Math.max(0, FAR_BRIDGE_CLEAR_M - deep), rims = deep > 1 ? { floorAt: (s: number, L: number) => y0 + ((y1 - y0) * s) / (L || 1) } : {}
    paths.push({ ...look, pts: deck, dyAt: () => rise, isBridge: true, isRailBridge: detail, ...rims })
    if (ramp0 > 8 && rise > 0.05) paths.push({ ...look, pts: cut(mid0 - ramp0, mid0), dyAt: (s, L) => (rise * s) / (L || 1) })
    if (ramp1 > 8 && rise > 0.05) paths.push({ ...look, pts: cut(mid1, mid1 + ramp1), dyAt: (s, L) => rise * (1 - s / (L || 1)) })
  }
  return paths.filter((p) => p.pts.length > 1)
}

/** The part of a polyline within `reachM` along it of the place nearest to `at`. */
function aroundPoint(pts: [number, number][], at: [number, number], reachM: number): [number, number][] {
  const dense: [number, number][] = []
  walkPolyline(pts, 3, (a, l) => dense.push([a, l]))
  let near = 0
  dense.forEach((p, i) => { if (Math.hypot(p[0] - at[0], p[1] - at[1]) < Math.hypot(dense[near][0] - at[0], dense[near][1] - at[1])) near = i })
  const run = (step: number) => {
    let i = near
    for (let d = 0; i + step >= 0 && i + step < dense.length && d < reachM; i += step) d += Math.hypot(dense[i + step][0] - dense[i][0], dense[i + step][1] - dense[i][1])
    return i
  }
  return dense.slice(run(-1), run(1) + 1)
}

const GAUGE_ROAD_M = 3
const GAUGE_CELL_M = 20
/** Mapped tracks farther than this from the game line belong to other lines. */
const GAUGE_LINE_M = 30

const alignedRails = new WeakMap<KitPlacer, WeakMap<object, [number, number][][]>>()
/** The same source-to-native transform for paving masks and the Track Tool. */
export function alignedKitRailPaths(kit: Pick<StationKitData, 'rails' | 'railGuide' | 'railMain'>, placer?: KitPlacer): [number, number][][] {
  if (!kit.railGuide || !placer) return (kit.rails ?? []).map(r => outlineFromFlat(r, 0, 0.1))
  let cache = alignedRails.get(placer)
  if (!cache) { cache = new WeakMap(); alignedRails.set(placer, cache) }
  const known = cache.get(kit)
  if (known) return known
  const primary = new Set(kit.railMain)
  const paths = (kit.rails ?? []).filter((_, i) => !primary.has(i)).map(row => {
    const points: [number, number][] = []
    walkPolyline(outlineFromFlat(row, 0, 0.1), 4, (a, l) => {
      const p = alignKitRailPoint(a, l, kit.railGuide!, placer.line)
      points.push(p ? [p.x * placer.fx + p.z * placer.fz, p.x * placer.lx + p.z * placer.lz] : [a, l])
    })
    return points
  })
  cache.set(kit, paths)
  return paths
}

/** Whether a point lies within the clearance of a running track or of a mapped track beside it. */
function trackGauge(kit: StationKitData, placer: KitPlacer): (x: number, z: number) => boolean {
  const cells = new Map<string, [number, number][]>()
  for (const rail of alignedKitRailPaths(kit, placer)) walkPolyline(rail, 2, (a, l) => {
    const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l, key = `${Math.floor(x / GAUGE_CELL_M)},${Math.floor(z / GAUGE_CELL_M)}`
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key)!.push([x, z])
  })
  return (x, z) => {
    const left = placer.track(x, z)[1]
    if (runningNear(placer,x,z,GAUGE_ROAD_M+(kit.railGuide?0:TERMINUS_TRACK_SPACING_M)) && left < GAUGE_ROAD_M && left > -(kit.railGuide ? 0 : TERMINUS_TRACK_SPACING_M) - GAUGE_ROAD_M) return true
    if (!kit.railGuide && Math.abs(left) > GAUGE_LINE_M) return false
    const i = Math.floor(x / GAUGE_CELL_M), j = Math.floor(z / GAUGE_CELL_M)
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) if (cells.get(`${i + u},${j + v}`)?.some(([a, b]) => Math.hypot(a - x, b - z) < GAUGE_ROAD_M)) return true
    return false
  }
}

const YARD_GAP_M = 18

/** Whether a point lies between two mapped tracks that share their ground. */
function betweenTracks(kit: StationKitData, placer: KitPlacer,tracks?:readonly NetTrack[]): (x: number, z: number,roadY?:number) => boolean {
  const cells = new Map<string, [number, number,number,number][]>(), key = (i: number, j: number) => `${i},${j}`, at = (v: number) => Math.floor(v / YARD_GAP_M)
  const add=(x:number,z:number,y:number,owner:number)=>{
    const k=key(at(x),at(z)),list=cells.get(k),point:[number,number,number,number]=[x,z,y,owner]
    if(list) list.push(point)
    else cells.set(k,[point])
  }
  if(tracks) tracks.forEach((track,owner)=>{
    for(let i=1;i<track.nodes.length;i++) {
      const p=track.nodes[i-1],q=track.nodes[i],n=Math.max(1,Math.ceil(Math.hypot(q.x-p.x,q.z-p.z)/2))
      for(let k=0;k<=n;k++) {const t=k/n;add(p.x+(q.x-p.x)*t,p.z+(q.z-p.z)*t,p.y+(q.y-p.y)*t,owner)}
    }
  })
  else alignedKitRailPaths(kit, placer).forEach((rail,owner)=>walkPolyline(rail,2,(a,l)=>add(placer.fx*a+placer.lx*l,placer.fz*a+placer.lz*l,NaN,owner)))
  return (x, z,roadY) => {
    const byOwner=new Map<number,[number,number,number]>()
    const rawNear:[number,number,number][]=[]
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const [a, b,y,owner] of cells.get(key(at(x) + u, at(z) + v)) ?? []) {
      // A road below the entire rail stack passes under this owner. Its
      // projection between elevated tracks is not a ground-level yard cut.
      if(roadY!==undefined&&Number.isFinite(y)&&roadY<y-RAIL_STACK_M) continue
      const d = Math.hypot(a - x, b - z)
      if(d<YARD_GAP_M) {
        if(!tracks) rawNear.push([a-x,b-z,d])
        else if(d<(byOwner.get(owner)?.[2]??Infinity)) byOwner.set(owner,[a-x,b-z,d])
      }
    }
    const near=tracks?[...byOwner.values()]:rawNear
    if(near.length<2) return false
    const first = near.reduce((m, p) => (p[2] < m[2] ? p : m), near[0])
    return near.some(([a, b, d]) => d + first[2] < YARD_GAP_M && a * first[0] + b * first[1] < -0.9 * d * first[2])
  }
}

/** Deck half width outside each track, and the drawn bed the beams must hide. */
const LINE_DECK_SIDE_M = 4.7
const LINE_DECK_TOP_M = -0.62
const LINE_DECK_DEPTH_M = 1.1
const LINE_DECK_RAIL_M = 1.1
const LINE_PIER_PITCH_M = 20
/** Less than from a running track to the edge of its deck. */
const LINE_DECK_SHARED_M = 4.2
/** The wing wall beside an abutment holds the bank. It ends lower than the deck. */
const LINE_WING_M = 2.3

/** Bridges of the game line over the streets and streams of `openings` ([start, end, ground over the rail], along the line). No railing stands where a mapped track of `rails` shares the bridge. */
export function buildLineBridges(placer: KitPlacer, acc: Acc, openings: readonly (readonly [number, number, number])[], rails: StationKitData['rails'] = [], slabM = LINE_DECK_DEPTH_M): void {
  const beside = (x: number, z: number) => {
    const a = (x * placer.fx + z * placer.fz) * 10, l = (x * placer.lx + z * placer.lz) * 10
    return rails.some((r) => {
      for (let i = 2; i < r.length; i += 2) {
        const da = r[i] - r[i - 2], dl = r[i + 1] - r[i - 1], t = Math.min(1, Math.max(0, ((a - r[i - 2]) * da + (l - r[i - 1]) * dl) / (da * da + dl * dl || 1)))
        if (Math.hypot(a - r[i - 2] - da * t, l - r[i - 1] - dl * t) < LINE_DECK_SHARED_M * 10) return true
      }
      return false
    })
  }
  const concrete = rgb(CAST_WALL_COLOUR), steel = rgb(0x4d555a)
  const right = TERMINUS_TRACK_SPACING_M + LINE_DECK_SIDE_M
  const mid = (right - LINE_DECK_SIDE_M) / 2, half = (right + LINE_DECK_SIDE_M) / 2
  for (const [a, b, depth] of openings) {
    const n = Math.max(1, Math.ceil((b - a) / 10))
    const at = (s: number, rightM: number) => {
      const p = placer.departure!(s)
      return { x: p.x - p.lx * rightM, z: p.z - p.lz * rightM, y: p.y, dx: -p.lz, dz: p.lx }
    }
    for (let k = 0; k < n; k++) {
      const len = (b - a) / n
      const c = at(a + (k + 0.5) * len, mid)
      const bottom = c.y + LINE_DECK_TOP_M - slabM
      box(acc, c.x, c.z, c.dx, c.dz, len / 2 + 0.25, half, bottom, c.y + LINE_DECK_TOP_M, concrete, EDGE_CONCRETE_CODE)
      // A box has only walls and a roof. Close the underside of shallow footway spans.
      if (slabM < LINE_DECK_DEPTH_M) {
        const v = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => {
          const x = u * (len / 2 + 0.25), z = w * half
          return pushVert(acc, c.x + c.dx * x - c.dz * z, bottom, c.z + c.dz * x + c.dx * z, 0, -1, 0, rgb(BRIDGE_SOFFIT_COLOUR), SURF_PLAIN)
        })
        orientTri(acc, v[0], v[1], v[2], [0, -1, 0])
        orientTri(acc, v[0], v[2], v[3], [0, -1, 0])
      }
      for (const side of [-LINE_DECK_SIDE_M, right]) {
        const e = at(a + (k + 0.5) * len, side)
        if ([0, 0.5, 1].some((f) => { const q = at(a + (k + f) * len, side); return beside(q.x, q.z) })) continue
        box(acc, e.x, e.z, e.dx, e.dz, len / 2 + 0.25, 0.18, e.y + LINE_DECK_TOP_M, e.y - 0.1, concrete, EDGE_CONCRETE_CODE)
        for (const h of [0.45, LINE_DECK_RAIL_M]) box(acc, e.x, e.z, e.dx, e.dz, len / 2 + 0.25, 0.03, e.y + h - 0.16, e.y + h - 0.1, steel, SURF_PLAIN)
        for (let u = 0; u < len; u += 2) {
          const q = at(a + k * len + u, side)
          box(acc, q.x, q.z, q.dx, q.dz, 0.03, 0.03, q.y - 0.1, q.y + LINE_DECK_RAIL_M - 0.1, steel, SURF_PLAIN)
        }
      }
    }
    for (const s of [a, b]) {
      const c = at(s, mid)
      box(acc, c.x, c.z, c.dx, c.dz, 0.6, half + 0.2, c.y + depth - 0.6, c.y + LINE_DECK_TOP_M - 0.02, concrete, EDGE_CONCRETE_CODE)
      for (const side of [-LINE_DECK_SIDE_M - 0.2 - LINE_WING_M / 2, right + 0.2 + LINE_WING_M / 2]) {
        const w = at(s, side)
        box(acc, w.x, w.z, w.dx, w.dz, 0.3, LINE_WING_M / 2, w.y + depth - 0.6, w.y + LINE_DECK_TOP_M - 0.9, concrete, EDGE_CONCRETE_CODE)
      }
    }
    const piers = Math.floor((b - a) / LINE_PIER_PITCH_M)
    for (let k = 1; k <= piers && b - a > LINE_PIER_PITCH_M * 1.5; k++) {
      const c = at(a + ((b - a) * k) / (piers + 1), mid)
      const yFoot = c.y + depth - 0.6
      const yTop = c.y + LINE_DECK_TOP_M - slabM + 0.02
      const h = yTop - yFoot
      const footH = Math.min(1.2, h * 0.28)
      const capH = Math.min(0.68, h * 0.24)
      if (footH >= 0.35 && h >= 1.8) box(acc, c.x, c.z, c.dx, c.dz, 1.12, half - 0.85, yFoot, yFoot + footH, concrete, EDGE_CONCRETE_CODE)
      box(acc, c.x, c.z, c.dx, c.dz, 0.82, half - 1.15, yFoot + (footH >= 0.35 && h >= 1.8 ? footH - 0.04 : 0), yTop - (capH >= 0.28 && h >= 1.4 ? capH - 0.04 : 0), concrete, EDGE_CONCRETE_CODE)
      if (capH >= 0.28 && h >= 1.4) box(acc, c.x, c.z, c.dx, c.dz, 1.06, half - 0.92, yTop - capH, yTop, concrete, EDGE_CONCRETE_CODE)
    }
  }
}

function walkPolyline(pts: [number, number][], step: number, visit: (a: number, l: number) => void): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const n = Math.max(1, Math.ceil(Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) / step))
    for (let k = i ? 1 : 0; k <= n; k++) visit(pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * k) / n, pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * k) / n)
  }
}

const DETOUR_MAX_M = 75
const DETOUR_MIN_M = 6
const DETOUR_REACH_M = 90
const TURN_HEAD_M = 3.5

/**
 * A mapped junction on the tracks of the game is left out, and its streets end beside the railway. Neighbours on one side
 * of the tracks are joined there, so that no street ends in a lawn.
 */
function trackDetours(edgePts: [number, number][][], edgeDecs: DecodedKitRoad[], junctionPolys: [number, number][][], elev: SolvedRoadGraphElevations, floors: ReadonlyMap<number, number> | undefined, placer: KitPlacer, ex: KitExclusion): { links: RibbonPath[]; heads: { p: [number, number]; r: number; cls: number }[] } {
  const trackAt = (a: number, l: number) => streetTrack(placer, placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l)
  const onBallast = (a: number, l: number, w: number): boolean => {
    const [ga, gl] = trackAt(a, l)
    const x=placer.fx*a+placer.lx*l,z=placer.fz*a+placer.lz*l
    return ex.ballast.some((b) => runningNear(placer,x,z,Math.max(Math.abs(b.left0),Math.abs(b.left1))+w+1) && ga > b.along0 && ga < b.along1 && gl - w < b.left1 + 1 && gl + w > b.left0 - 1)
  }
  interface End { ei: number; p: [number, number]; inward: [number, number]; along: number; side: number; dy: number; dec: DecodedKitRoad }
  const ends = new Map<number, End[]>(), lost = junctionPolys.map((poly, ji) => !floors?.has(ji) && poly.length >= 3 && poly.some(([a, l]) => onBallast(a, l, 0)))
  edgePts.forEach((pts, ei) => {
    for (const end of [0, 1] as const) {
      const ji = elev.edgeEndJunc[ei]?.[end] ?? -1
      if (!lost[ji] || edgeDecs[ei].cls >= SERVICE_ROAD_CLS || elev.edgeIsRailBridge[ei]) continue
      const w = edgeDecs[ei].halfWidthM, walk = end === 0 ? pts : [...pts].reverse(), len = polylineLen2D(pts)
      let s = 0, found: { p: [number, number]; s: number; inward: [number, number] } | null = null
      for (let i = 1; i < walk.length && !found && s < DETOUR_REACH_M; i++) {
        const [p, q] = [walk[i - 1], walk[i]], d = Math.hypot(q[0] - p[0], q[1] - p[1])
        for (let k = 0; k <= d && !found; k += 1) {
          const at: [number, number] = [p[0] + ((q[0] - p[0]) * k) / (d || 1), p[1] + ((q[1] - p[1]) * k) / (d || 1)]
          if (!onBallast(at[0], at[1], w + 0.5)) found = { p: at, s: s + k, inward: [(q[0] - p[0]) / (d || 1), (q[1] - p[1]) / (d || 1)] }
        }
        s += d
      }
      if (!found) continue
      const [along, left] = trackAt(...found.p)
      if (!Number.isFinite(left)) continue
      const list = ends.get(ji) ?? ends.set(ji, []).get(ji)!
      list.push({ ei, p: found.p, inward: found.inward, along, side: Math.sign(left), dy: elev.edgeDyAt[ei]?.(end === 0 ? found.s : len - found.s, len) ?? 0, dec: edgeDecs[ei] })
    }
  })
  const links: RibbonPath[] = [], linked = new Set<End>()
  for (const list of ends.values()) for (const side of [-1, 1]) {
    const row = list.filter((e) => e.side === side).sort((p, q) => p.along - q.along)
    for (let i = 1; i < row.length; i++) {
      const [p, q] = [row[i - 1], row[i]], len = Math.hypot(q.p[0] - p.p[0], q.p[1] - p.p[1]), half = Math.min(p.dec.halfWidthM, q.dec.halfWidthM)
      if (len < DETOUR_MIN_M || len > DETOUR_MAX_M) continue
      if ([0.25, 0.5, 0.75].some((t) => onBallast(p.p[0] + (q.p[0] - p.p[0]) * t, p.p[1] + (q.p[1] - p.p[1]) * t, half))) continue
      const cls = Math.max(p.dec.cls, q.dec.cls)
      linked.add(p).add(q)
      links.push({ pts: [p.p, q.p], bands: [{ half, colour: rgb(ASPHALT), lift: roadLiftM(cls), oneway: false }], mark: ROAD_MARK_CODE + cls, noBallastCut: true, dyAt: (s, total) => p.dy + (q.dy - p.dy) * (s / (total || 1)) })
    }
  }
  const heads = [...ends.values()].flat().filter((e) => !linked.has(e) && !elev.edgeIsBridge[e.ei] && e.dy < 0.3).map((e) => {
    const r = e.dec.halfWidthM + TURN_HEAD_M
    return { p: [e.p[0] + e.inward[0] * TURN_HEAD_M, e.p[1] + e.inward[1] * TURN_HEAD_M] as [number, number], r, cls: e.dec.cls }
  })
  return { links, heads }
}

const TURN_HEAD_SIDES = 20
const RING_A_APRON_MAX_DIST_M = 500
const SERVICE_CURB_WIDTH_M = 1.35
const SERVICE_CURB_LIFT_M = ROAD_LIFT_M - 0.035
const SERVICE_CURB_TOP_COLOUR = 0x9c988f
const SERVICE_CURB_FACE_COLOUR = 0x7c7871
const SERVICE_STUB_PAD_EXTRA_M = 3.6
const SERVICE_STUB_LINK_DIST_M = 4.5
export const FOOTWAY_WIDTH_M = 1.6
export const FOOTWAY_HALF_M = FOOTWAY_WIDTH_M * 0.5
export const FOOTWAY_LIFT_M = ROAD_LIFT_M - 0.035
export const PARKING_LOT_LIFT_M = GROUND_LIFT_M + 0.02
export const PITCH_TURF_LIFT_M = GROUND_LIFT_M + 0.01

/**
 * Emits subtle 1.6 m raised concrete footway/curb ribbons for Ring A OSM `highway=footway` ways (`<= 500 m`),
 * sitting cleanly below drivable road asphalt (`FOOTWAY_LIFT_M < ROAD_LIFT_M`) and strictly clear of rail ballast,
 * yards, water, and drivable road carriageways.
 */
export function* buildFootways(
  kit: Pick<StationKitData, 'footways' | 'roads' | 'rails'> & { id?: string },
  placer: KitPlacer,
  ex: KitExclusion,
  acc: Acc,
  water: ReturnType<typeof kitWater>,
  inYard?: (x: number, z: number) => boolean
): Generator<void, void, void> {
  const reach = kit.id === 'cleveland' ? 1050 : RING_A_APRON_MAX_DIST_M
  const footways = kit.footways
  if (!footways?.length) return
  yield
  const yardCheck = inYard ?? betweenTracks(kit as StationKitData, placer)
  const topCol = rgb(SERVICE_CURB_TOP_COLOUR)
  const faceCol = rgb(SERVICE_CURB_FACE_COLOUR)

  const cellM = 20
  const roadGrid = new Map<string, [number, number, number, number, number][]>()
  for (const row of kit.roads ?? []) {
    const dec = decodeKitRoad(row)
    if (dec.bridge || dec.layer !== 0) continue
    const pts = outlineFromFlat(row, dec.coordOffset, 0.1)
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a0, l0] = pts[i], [a1, l1] = pts[i + 1]
      if (Math.min(Math.hypot(a0, l0), Math.hypot(a1, l1)) > reach + 30) continue
      const pad = dec.halfWidthM + 1
      const ga0 = Math.floor((Math.min(a0, a1) - pad) / cellM), ga1 = Math.floor((Math.max(a0, a1) + pad) / cellM)
      const gl0 = Math.floor((Math.min(l0, l1) - pad) / cellM), gl1 = Math.floor((Math.max(l0, l1) + pad) / cellM)
      const seg: [number, number, number, number, number] = [a0, l0, a1, l1, dec.halfWidthM]
      for (let ga = ga0; ga <= ga1; ga++) {
        for (let gl = gl0; gl <= gl1; gl++) {
          const k = `${ga},${gl}`
          let list = roadGrid.get(k)
          if (!list) roadGrid.set(k, (list = []))
          list.push(seg)
        }
      }
    }
  }

  const hitsRoad = (a: number, l: number): boolean => {
    const list = roadGrid.get(`${Math.floor(a / cellM)},${Math.floor(l / cellM)}`)
    if (!list) return false
    for (let i = 0; i < list.length; i++) {
      const [a0, l0, a1, l1, half] = list[i]
      if (pointToSegDist2D(a, l, a0, l0, a1, l1) < Math.max(0.5, half - 0.1)) return true
    }
    return false
  }

  const clearAt = (a: number, l: number): boolean => {
    if (Math.hypot(a, l) > reach + 2 || water.contains(a, l)) return false
    const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
    if (yardCheck(x, z)) return false
    const [ga, gl] = streetTrack(placer, x, z)
    if (ga < ex.trackEndAlong && gl > ex.trackMinLeft - 1.2 && gl < ex.trackMaxLeft + 1.2) return false
    if (ex.ballast.some((b) => ga > b.along0 - 1.2 && ga < b.along1 + 1.2 && gl > b.left0 - 1.2 && gl < b.left1 + 1.2)) return false
    if (ex.rails.some((r) => ga > r.along0 - 1.2 && ga < r.along1 + 1.2 && Math.abs(gl - r.left) < 3.4)) return false
    if (ex.boxes.some((b) => ga > b.along0 - 0.3 && ga < b.along1 + 0.3 && gl > b.left0 - 0.3 && gl < b.left1 + 0.3)) return false
    if (hitsRoad(a, l)) return false
    return true
  }

  const sample = (a: number, l: number) => {
    const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
    const g = placer.ground(x, z), y = kitFlatY(g, placer.track(x, z)[1]) + FOOTWAY_LIFT_M
    return { x, z, y, low: g.low - 0.05 }
  }

  let stepsDone = 0
  for (const flat of footways) {
    // Both East 9th sidewalks are carried by the deck below. The access
    // drive splits the OSM line but does not lower either end to the lawn.
    if (kit.id === 'cleveland' && flat.length === 4 &&
        flat[0] >= 3190 && flat[0] <= 3460 && flat[2] >= 3190 && flat[2] <= 3460 &&
        Math.min(flat[1], flat[3]) >= -415 && Math.max(flat[1], flat[3]) <= 710) continue
    // The South 10th Street sidewalks and Burlington entrance have their own decks.
    if (kit.id === 'omaha' && flat.length === 4 && (
      (flat[0] === -1616 && flat[1] === 4043) || (flat[0] === -427 && flat[1] === -196) ||
      (flat[0] === 128 && flat[1] === -698)
    )) continue
    const pts = outlineFromFlat(flat, 0, 0.1)
    if (pts.length < 2) continue
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a0, l0] = pts[i], [a1, l1] = pts[i + 1]
      const segLen = Math.hypot(a1 - a0, l1 - l0)
      if (segLen < 0.4 || Math.min(Math.hypot(a0, l0), Math.hypot(a1, l1)) > reach) continue
      // Resolve the short curb returns on both sides of the refuge island
      // under the Shoreway. A six-metre step drops a whole walk at the kerb.
      const refuge = kit.id === 'cleveland' && Math.abs(a0 + 906) < 2 && Math.abs(l0 + 176) < 15
      const steps = Math.max(1, Math.ceil(segLen / (refuge ? 0.5 : 6)))
      const ta = (a1 - a0) / segLen, tl = (l1 - l0) / segLen
      const pa = -tl, pl = ta
      const rNx = placer.fx * pa + placer.lx * pl
      const rNz = placer.fz * pa + placer.lz * pl
      for (let k = 0; k < steps; k++) {
        if (++stepsDone >= 24) { stepsDone = 0; yield }
        const t0 = k / steps, t1 = (k + 1) / steps
        const sa0 = a0 + (a1 - a0) * t0, sl0 = l0 + (l1 - l0) * t0
        const sa1 = a0 + (a1 - a0) * t1, sl1 = l0 + (l1 - l0) * t1
        const ma = (sa0 + sa1) * 0.5, ml = (sl0 + sl1) * 0.5
        if (!clearAt(ma, ml) || !clearAt(sa0, sl0) || !clearAt(sa1, sl1)) continue
        const pL0 = sample(sa0 - pa * FOOTWAY_HALF_M, sl0 - pl * FOOTWAY_HALF_M)
        const pR0 = sample(sa0 + pa * FOOTWAY_HALF_M, sl0 + pl * FOOTWAY_HALF_M)
        const pR1 = sample(sa1 + pa * FOOTWAY_HALF_M, sl1 + pl * FOOTWAY_HALF_M)
        const pL1 = sample(sa1 - pa * FOOTWAY_HALF_M, sl1 - pl * FOOTWAY_HALF_M)
        const vL0 = pushSkirtVert(acc, pL0.x, pL0.y, pL0.z, 0, 1, 0, topCol)
        const vR0 = pushSkirtVert(acc, pR0.x, pR0.y, pR0.z, 0, 1, 0, topCol)
        const vR1 = pushSkirtVert(acc, pR1.x, pR1.y, pR1.z, 0, 1, 0, topCol)
        const vL1 = pushSkirtVert(acc, pL1.x, pL1.y, pL1.z, 0, 1, 0, topCol)
        upTri(acc, vL0, vR0, vR1)
        upTri(acc, vL0, vR1, vL1)
        // Left & right raised concrete curb skirts
        const cR0 = pushSkirtVert(acc, pR0.x, pR0.y, pR0.z, rNx, 0, rNz, faceCol)
        const cRb0 = pushSkirtVert(acc, pR0.x, pR0.low, pR0.z, rNx, 0, rNz, faceCol)
        const cRb1 = pushSkirtVert(acc, pR1.x, pR1.low, pR1.z, rNx, 0, rNz, faceCol)
        const cR1 = pushSkirtVert(acc, pR1.x, pR1.y, pR1.z, rNx, 0, rNz, faceCol)
        orientTri(acc, cR0, cRb0, cRb1, [rNx, 0, rNz])
        orientTri(acc, cR0, cRb1, cR1, [rNx, 0, rNz])
        const cL0 = pushSkirtVert(acc, pL0.x, pL0.y, pL0.z, -rNx, 0, -rNz, faceCol)
        const cLb0 = pushSkirtVert(acc, pL0.x, pL0.low, pL0.z, -rNx, 0, -rNz, faceCol)
        const cLb1 = pushSkirtVert(acc, pL1.x, pL1.low, pL1.z, -rNx, 0, -rNz, faceCol)
        const cL1 = pushSkirtVert(acc, pL1.x, pL1.y, pL1.z, -rNx, 0, -rNz, faceCol)
        orientTri(acc, cL0, cLb0, cLb1, [-rNx, 0, -rNz])
        orientTri(acc, cL0, cLb1, cL1, [-rNx, 0, -rNz])
      }
    }
  }
}

/** A street that ends at the railway ends in a round place to turn. */
function emitTurnHeads(heads: readonly { p: [number, number]; r: number; cls: number }[], placer: KitPlacer, acc: Acc, maxDistM: number): void {
  for (const { p, r, cls } of heads) {
    if (Math.hypot(...p) > maxDistM) continue
    const at = (a: number, l: number) => {
      const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
      return pushVert(acc, x, kitFlatY(placer.ground(x, z), placer.track(x, z)[1]) + roadLiftM(cls) - 0.004, z, 0, 1, 0, [Math.min(1, 3.5 / 16), 0, 1], ROAD_MARK_CODE + cls, 0, 0)
    }
    const mid = at(...p), rim = Array.from({ length: TURN_HEAD_SIDES }, (_, k) => at(p[0] + Math.cos((k / TURN_HEAD_SIDES) * Math.PI * 2) * r, p[1] + Math.sin((k / TURN_HEAD_SIDES) * Math.PI * 2) * r))
    rim.forEach((v, k) => upTri(acc, mid, v, rim[(k + 1) % TURN_HEAD_SIDES]))
  }
}

/**
 * Shared Ring A concrete sidewalk/curb apron and dead-end loading turnaround pad for ground-level industrial/postal
 * `cls:9` service roads. Sits 3.5 cm below the lowest road asphalt (zero intersection z-fighting) and 10.5 cm above
 * surrounding lot ground with a clean vertical curb return, kept strictly clear of rail ballast, yards, and water.
 */
interface ServiceApronPath { pts:[number,number][]; half:number; surface?:(a:number,l:number)=>number }

/** Station-local metres from the Omaha street and footway surveys. */
function* omahaAccess(placer: KitPlacer, ex: KitExclusion, acc: Acc, maxDistM: number): Generator<void, void, void> {
  // Unpaved freight access ways omitted from the drivable graph.
  // OSM 1057465826 runs below 16th, 1556422506 leads to the 7th Street deck.
  const gravel: RibbonBand[] = [{ half: 1.5, colour: rgb(0x968e80), lift: FOOTWAY_LIFT_M }]
  yield* ribbons(placer, ex, acc, [
    { bands: gravel, noBallastCut: true, pts: [
      [-651, -323.1], [-683.7, -331.2], [-704.1, -372], [-738.3, -433.4], [-745.7, -439.9], [-756.2, -436.4]
    ] },
    { bands: gravel, noBallastCut: true, pts: [
      [133.3, 13.6], [186, 9.7], [210.4, 9.2], [230.1, 6.6], [237.8, 6.6]
    ] }
  ], maxDistM, ROAD_STEP_NEAR_M, { skirts: true })
  // Closed sections for the soffits seen from the lower roads and the
  // inclined stringers. box() is open underneath.
  const steel = rgb(0x39464c), concrete = rgb(0x87837b)
  const member = (x: number, z: number, ux: number, uz: number, length: number, width: number,
    y: number, depth: number, colour: typeof steel, rise = 0) => {
    const centre = [x + ux * length / 2, y + (rise - depth) / 2, z + uz * length / 2]
    const end = (t: number) => [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([side, down]) => [
      x + ux * t * length - uz * side * width / 2, y + t * rise - down * depth, z + uz * t * length + ux * side * width / 2
    ])
    const a = end(0), b = end(1)
    const face = (p: number[], q: number[], r: number[], s: number[]) => {
      tri(acc, [p, q, r], colour, SURF_PLAIN, centre)
      tri(acc, [r, s, p], colour, SURF_PLAIN, centre)
    }
    face(a[0], a[1], a[2], a[3])
    face(b[0], b[1], b[2], b[3])
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      face(a[i], b[i], b[j], a[j])
    }
  }
  const guard = (x: number, z: number, ux: number, uz: number, length: number, y: number, rise = 0) => {
    const count = Math.ceil(length / 2.5)
    for (let i = 0; i <= count; i++) {
      const t = i / count, foot = y + rise * t
      box(acc, x + ux * length * t, z + uz * length * t, ux, uz, 0.05, 0.05, foot - 0.1, foot + 1, steel, SURF_PLAIN)
    }
    for (const h of [0.54, 1.06]) member(x, z, ux, uz, length, 0.09, y + h, 0.09, steel, rise)
  }
  // The two branches over 14th share the west abutment. Reach the
  // shoulders beyond the cut, with bearings outside the mapped sidewalks.
  const span = (a: number, l: number, b: number, m: number, width: number, approach: number) => {
    const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
    const dx = placer.fx * (b - a) + placer.lx * (m - l), dz = placer.fz * (b - a) + placer.lz * (m - l)
    const cx = x + dx / 2, cz = z + dz / 2, length = Math.hypot(dx, dz)
    const y = (placer.line(placer.track(cx, cz)[0]).y ?? 0) - 0.26
    const ux = dx / length, uz = dz / length
    const startX = x - ux * approach, startZ = z - uz * approach, full = length + 2 * approach
    member(startX, startZ, ux, uz, full, width, y, 0.36, rgb(0x70695e))
    for (const side of [-1, 1]) {
      const edge = side * (width / 2 - 0.18)
      const sx = startX - uz * edge, sz = startZ + ux * edge
      member(sx, sz, ux, uz, full, 0.28, y - 0.36, 0.58, steel)
      guard(sx, sz, ux, uz, full, y)
      const bearing = side * (length / 2 + 4)
      const px = cx + ux * bearing, pz = cz + uz * bearing
      box(acc, px, pz, ux, uz, 0.5, width / 2 - 0.3, placer.ground(px, pz).low - 0.5, y - 1.3, concrete, SURF_PLAIN)
      box(acc, px, pz, ux, uz, 0.65, width / 2, y - 1.3, y - 0.94, concrete, SURF_PLAIN)
    }
  }
  span(-512.8, -58.3, -494.8, -44, 6, 39)
  span(268.2, 11.1, 294.2, 15.3, 3, 31)

  // OSM 1555165535 crosses the private drive to the former station.
  // 3DEP reads 321.2 m at the south landing and 315.9 m in the drive.
  // The flat kit omits the upper terrace, so join the sidewalk by steps.
  const x = placer.fx * 12.8 - placer.lx * 69.8, z = placer.fz * 12.8 - placer.lz * 69.8
  const length = Math.hypot(4.9, 17.4)
  const ux = (-4.9 * placer.fx + 17.4 * placer.lx) / length
  const uz = (-4.9 * placer.fz + 17.4 * placer.lz) / length
  const { fx, fz, lx, lz } = placer
  const low = placer.ground(x, z).mid, top = low + 5.3
  member(x, z, ux, uz, length + 0.25, 2.5, top, 0.45, concrete)
  for (const side of [-1, 1]) {
    guard(x - uz * side * 1.18, z + ux * side * 1.18, ux, uz, length, top)
  }
  // Door in the angled south wall of the annex, at the bridge threshold.
  const dx = x + ux * length, dz = z + uz * length
  const wall = Math.hypot(11.2, 0.7)
  const wx = (11.2 * fx - 0.7 * lx) / wall, wz = (11.2 * fz - 0.7 * lz) / wall
  box(acc, dx, dz, wx, wz, 1.1, 0.18, top, top + 2.35, rgb(0x202930), SURF_PLAIN)
  box(acc, dx, dz, wx, wz, 0.04, 0.21, top, top + 2.35, concrete, SURF_PLAIN)
  box(acc, dx, dz, wx, wz, 1.25, 0.35, top + 2.35, top + 2.5, concrete, SURF_PLAIN)
  // Keep the sidewalk through the landing clear. The stairs descend
  // alongside it on the drive side, outside the parking stalls.
  member(x - fx * 1.4 + lx * 0.5, z - fz * 1.4 + lz * 0.5, fx, fz, 2.8, 3.7, top, 0.45, concrete)
  guard(x - fx * 1.33 - lx * 1.27, z - fz * 1.33 - lz * 1.27, fx, fz, 2.66, top)
  guard(x - fx * 1.33 - lx * 1.27, z - fz * 1.33 - lz * 1.27, lx, lz, 1.27, top)
  guard(x + fx * 1.33 - lx * 1.27, z + fz * 1.33 - lz * 1.27, lx, lz, 1.9, top)
  for (const side of [-1, 1]) {
    const px = x + lx * side * 1.14, pz = z + lz * side * 1.14
    box(acc, px, pz, fx, fz, 0.22, 0.18, low - 0.2, top - 0.45, concrete, SURF_PLAIN)
  }
  const sx = x + fx * 1.4 + lx * 1.45, sz = z + fz * 1.4 + lz * 1.45
  const floor = low + 0.2, drop = top - floor, run = 9
  member(sx - fx * 2.8 - lx * 0.65, sz - fz * 2.8 - lz * 0.65, fx, fz, run + 4.4, 3.45, floor, 0.35, concrete)
  for (let i = 0; i < 30; i++) {
    const d = i * run / 30
    member(sx + d * fx, sz + d * fz, fx, fz, run / 30, 1.75, top - i * drop / 30, 0.18, concrete)
  }
  for (const side of [-1, 1]) {
    const px = sx + lx * side * 0.82, pz = sz + lz * side * 0.82
    member(px, pz, fx, fz, run, 0.16, top, 0.35, steel, -drop)
    guard(px, pz, fx, fz, run, top + 0.08, -drop)
  }
}

/**
 * Spatial-hashed guard returning true when kit-local `(a, l)` lies inside or within `pad` metres of any
 * Ring A (`kit.a`, offset 5, dm) or Ring B (`kit.b`, offset 1, m) building footprint within the apron radius.
 */
export function buildServiceBuildingGuard(
  kit: Pick<StationKitData, 'a' | 'b'>
): (a: number, l: number, pad?: number) => boolean {
  const reach = RING_A_APRON_MAX_DIST_M + 35
  const cellM = 20
  type BoxedPoly = { pts: [number, number][]; minA: number; maxA: number; minL: number; maxL: number }
  const grid = new Map<string, BoxedPoly[]>()
  const addPoly = (pts: [number, number][]) => {
    if (pts.length < 3) return
    let minA = Infinity, maxA = -Infinity, minL = Infinity, maxL = -Infinity
    for (const [a, l] of pts) {
      if (a < minA) minA = a; if (a > maxA) maxA = a
      if (l < minL) minL = l; if (l > maxL) maxL = l
    }
    if (maxA < -reach || minA > reach || maxL < -reach || minL > reach) return
    const bp: BoxedPoly = { pts, minA, maxA, minL, maxL }
    const c0 = Math.floor(minA / cellM) - 1, c1 = Math.floor(maxA / cellM) + 1
    const r0 = Math.floor(minL / cellM) - 1, r1 = Math.floor(maxL / cellM) + 1
    for (let ca = c0; ca <= c1; ca++) {
      for (let cl = r0; cl <= r1; cl++) {
        const k = `${ca},${cl}`
        let list = grid.get(k)
        if (!list) grid.set(k, (list = []))
        list.push(bp)
      }
    }
  }
  for (const row of kit.a ?? []) addPoly(outlineFromFlat(row, 5, 0.1))
  for (const row of kit.b ?? []) addPoly(outlineFromFlat(row, 1, 1))
  if (grid.size === 0) return () => false
  const inPoly = (px: number, py: number, pts: [number, number][]): boolean => {
    let inside = false
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1]
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside
    }
    return inside
  }
  return (a: number, l: number, pad = 0): boolean => {
    const list = grid.get(`${Math.floor(a / cellM)},${Math.floor(l / cellM)}`)
    if (!list) return false
    for (const bp of list) {
      if (a < bp.minA - pad || a > bp.maxA + pad || l < bp.minL - pad || l > bp.maxL + pad) continue
      if (inPoly(a, l, bp.pts)) return true
      if (pad > 0 && pointToPolyEdgeDist2D(a, l, bp.pts) <= pad) return true
    }
    return false
  }
}

function* emitRingAServiceAprons(
  servicePaths: readonly ServiceApronPath[],
  allRoadEndpoints: readonly [number, number][],
  placer: KitPlacer,
  ex: KitExclusion,
  water: ReturnType<typeof kitWater>,
  inYard: (x: number, z: number) => boolean,
  acc: Acc,
  skip?: (a: number, l: number) => boolean,
  inBuilding?: (a: number, l: number, pad?: number) => boolean,
  junctionConnectedEnds?: ReadonlySet<string>
): Generator<void, void, void> {
  if (!servicePaths.length) return
  yield
  const topCol = rgb(SERVICE_CURB_TOP_COLOUR)
  const faceCol = rgb(SERVICE_CURB_FACE_COLOUR)
  const clearOfRailAndWater = (a: number, l: number, pad = 1.4): boolean => {
    if (Math.hypot(a, l) > RING_A_APRON_MAX_DIST_M + 20 || water.contains(a, l) || skip?.(a, l)) return false
    const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
    if (inYard(x, z)) return false
    const [ga, gl] = streetTrack(placer, x, z)
    if (ex.ballast.some((b) => ga > b.along0 - pad && ga < b.along1 + pad && gl > b.left0 - pad && gl < b.left1 + pad)) return false
    if (ex.rails.some((r) => ga > r.along0 - pad && ga < r.along1 + pad && Math.abs(gl - r.left) < 3.2 + pad * 0.5)) return false
    return true
  }
  const endCellM = 10
  const endGrid = new Map<string, [number, number][]>()
  for (const p of allRoadEndpoints) {
    if (Math.hypot(p[0], p[1]) > RING_A_APRON_MAX_DIST_M + 30) continue
    const k = `${Math.floor(p[0] / endCellM)},${Math.floor(p[1] / endCellM)}`
    let list = endGrid.get(k)
    if (!list) endGrid.set(k, (list = []))
    list.push(p)
  }
  const isStubEnd = (p: [number, number]): boolean => {
    if (Math.hypot(p[0], p[1]) > RING_A_APRON_MAX_DIST_M) return false
    if (junctionConnectedEnds?.has(`${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`)) return false
    const ca = Math.floor(p[0] / endCellM), cl = Math.floor(p[1] / endCellM)
    let matches = 0
    for (let da = -1; da <= 1; da++) {
      for (let dl = -1; dl <= 1; dl++) {
        for (const q of endGrid.get(`${ca + da},${cl + dl}`) ?? []) {
          if (Math.hypot(q[0] - p[0], q[1] - p[1]) <= SERVICE_STUB_LINK_DIST_M) matches++
          if (matches > 1) return false
        }
      }
    }
    return matches === 1
  }

  let apronSamples = 0
  for (const { pts, half, surface } of servicePaths) {
    if (pts.length < 2) continue
    const innerOff = Math.max(0.4, half - 0.08)
    const outerOff = half + SERVICE_CURB_WIDTH_M
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a0, l0] = pts[i], [a1, l1] = pts[i + 1]
      const segLen = Math.hypot(a1 - a0, l1 - l0)
      if (segLen < 0.5 || Math.min(Math.hypot(a0, l0), Math.hypot(a1, l1)) > RING_A_APRON_MAX_DIST_M) continue
      const steps = Math.max(1, Math.ceil(segLen / 10))
      const ta = (a1 - a0) / segLen, tl = (l1 - l0) / segLen
      const pa = -tl, pl = ta
      for (const side of [-1, 1] as const) {
        const outNx = (placer.fx * pa + placer.lx * pl) * side
        const outNz = (placer.fz * pa + placer.lz * pl) * side
        for (let k = 0; k < steps; k++) {
          if (++apronSamples >= 24) { apronSamples = 0; yield }
          const t0 = k / steps, t1 = (k + 1) / steps
          const sa0 = a0 + (a1 - a0) * t0, sl0 = l0 + (l1 - l0) * t0
          const sa1 = a0 + (a1 - a0) * t1, sl1 = l0 + (l1 - l0) * t1
          const ia0 = sa0 + pa * side * innerOff, il0 = sl0 + pl * side * innerOff
          const oa0 = sa0 + pa * side * outerOff, ol0 = sl0 + pl * side * outerOff
          const ia1 = sa1 + pa * side * innerOff, il1 = sl1 + pl * side * innerOff
          const oa1 = sa1 + pa * side * outerOff, ol1 = sl1 + pl * side * outerOff
          if (
            !clearOfRailAndWater(oa0, ol0) || !clearOfRailAndWater(oa1, ol1) ||
            !clearOfRailAndWater(ia0, il0, 0.4) || !clearOfRailAndWater(ia1, il1, 0.4)
          ) continue
          const sample = (a: number, l: number) => {
            const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
            const g = placer.ground(x, z), y = surface?surface(a,l)+SERVICE_CURB_LIFT_M-roadLiftM(SERVICE_ROAD_CLS):kitFlatY(g, placer.track(x, z)[1]) + SERVICE_CURB_LIFT_M
            return { x, z, y, low: g.low - 0.05 }
          }
          const pi0 = sample(ia0, il0), po0 = sample(oa0, ol0), pi1 = sample(ia1, il1), po1 = sample(oa1, ol1)
          const vi0 = pushSkirtVert(acc, pi0.x, pi0.y, pi0.z, 0, 1, 0, topCol)
          const vo0 = pushSkirtVert(acc, po0.x, po0.y, po0.z, 0, 1, 0, topCol)
          const vo1 = pushSkirtVert(acc, po1.x, po1.y, po1.z, 0, 1, 0, topCol)
          const vi1 = pushSkirtVert(acc, pi1.x, pi1.y, pi1.z, 0, 1, 0, topCol)
          upTri(acc, vi0, vo0, vo1)
          upTri(acc, vi0, vo1, vi1)
          // Vertical outer curb return down into the lot surface
          const cf0 = pushSkirtVert(acc, po0.x, po0.y, po0.z, outNx, 0, outNz, faceCol)
          const cb0 = pushSkirtVert(acc, po0.x, po0.low, po0.z, outNx, 0, outNz, faceCol)
          const cb1 = pushSkirtVert(acc, po1.x, po1.low, po1.z, outNx, 0, outNz, faceCol)
          const cf1 = pushSkirtVert(acc, po1.x, po1.y, po1.z, outNx, 0, outNz, faceCol)
          orientTri(acc, cf0, cb0, cb1, [outNx, 0, outNz])
          orientTri(acc, cf0, cb1, cf1, [outNx, 0, outNz])
        }
      }
    }

    // Stubbed dead-end `cls:9` service roads terminate in a curbed industrial loading/turnaround apron.
    for (const endIdx of [0, pts.length - 1]) {
      const p = pts[endIdx]
      if (!isStubEnd(p)) continue
      yield
      const padR = half + SERVICE_STUB_PAD_EXTRA_M
      const curbR = padR + SERVICE_CURB_WIDTH_M
      if (!clearOfRailAndWater(p[0], p[1], 1.6)) continue
      if (inBuilding?.(p[0], p[1], curbR + 0.35)) continue
      let clearCircle = true
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2
        if (!clearOfRailAndWater(p[0] + Math.cos(ang) * curbR, p[1] + Math.sin(ang) * curbR, 1.0)) {
          clearCircle = false
          break
        }
      }
      if (!clearCircle) continue
      const atAsphalt = (a: number, l: number) => {
        const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
        const y=surface?surface(a,l):kitFlatY(placer.ground(x, z), placer.track(x, z)[1])+roadLiftM(SERVICE_ROAD_CLS)
        return pushVert(acc, x, y - 0.004, z, 0, 1, 0, [Math.min(1, 3.5 / 16), 0, 1], ROAD_MARK_CODE + SERVICE_ROAD_CLS, 0, 0)
      }
      const mid = atAsphalt(p[0], p[1])
      const rim = Array.from({ length: TURN_HEAD_SIDES }, (_, k) => {
        const ang = (k / TURN_HEAD_SIDES) * Math.PI * 2
        return atAsphalt(p[0] + Math.cos(ang) * padR, p[1] + Math.sin(ang) * padR)
      })
      rim.forEach((v, k) => upTri(acc, mid, v, rim[(k + 1) % TURN_HEAD_SIDES]))
      // Concrete curb apron ring around the turnaround pad
      const innerR = Math.max(0.5, padR - 0.08)
      const ringSamples = Array.from({ length: TURN_HEAD_SIDES }, (_, k) => {
        const ang = (k / TURN_HEAD_SIDES) * Math.PI * 2
        const ca = Math.cos(ang), cl = Math.sin(ang)
        const sample = (r: number) => {
          const a = p[0] + ca * r, l = p[1] + cl * r
          const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
          const g = placer.ground(x, z), y = surface?surface(a,l)+SERVICE_CURB_LIFT_M-roadLiftM(SERVICE_ROAD_CLS):kitFlatY(g, placer.track(x, z)[1]) + SERVICE_CURB_LIFT_M
          return { x, z, y, low: g.low - 0.05 }
        }
        return {
          inPt: sample(innerR),
          outPt: sample(curbR),
          nx: placer.fx * ca + placer.lx * cl,
          nz: placer.fz * ca + placer.lz * cl
        }
      })
      for (let k = 0; k < TURN_HEAD_SIDES; k++) {
        const s0 = ringSamples[k], s1 = ringSamples[(k + 1) % TURN_HEAD_SIDES]
        const vi0 = pushSkirtVert(acc, s0.inPt.x, s0.inPt.y, s0.inPt.z, 0, 1, 0, topCol)
        const vo0 = pushSkirtVert(acc, s0.outPt.x, s0.outPt.y, s0.outPt.z, 0, 1, 0, topCol)
        const vo1 = pushSkirtVert(acc, s1.outPt.x, s1.outPt.y, s1.outPt.z, 0, 1, 0, topCol)
        const vi1 = pushSkirtVert(acc, s1.inPt.x, s1.inPt.y, s1.inPt.z, 0, 1, 0, topCol)
        upTri(acc, vi0, vo0, vo1)
        upTri(acc, vi0, vo1, vi1)
        const nx = (s0.nx + s1.nx) * 0.5, nz = (s0.nz + s1.nz) * 0.5
        const nl = Math.hypot(nx, nz) || 1
        const fn: [number, number, number] = [nx / nl, 0, nz / nl]
        const cf0 = pushSkirtVert(acc, s0.outPt.x, s0.outPt.y, s0.outPt.z, fn[0], 0, fn[2], faceCol)
        const cb0 = pushSkirtVert(acc, s0.outPt.x, s0.outPt.low, s0.outPt.z, fn[0], 0, fn[2], faceCol)
        const cb1 = pushSkirtVert(acc, s1.outPt.x, s1.outPt.low, s1.outPt.z, fn[0], 0, fn[2], faceCol)
        const cf1 = pushSkirtVert(acc, s1.outPt.x, s1.outPt.y, s1.outPt.z, fn[0], 0, fn[2], faceCol)
        orientTri(acc, cf0, cb0, cb1, fn)
        orientTri(acc, cf0, cb1, cf1, fn)
      }
    }
  }
}

function* layMappedDecks(decks: readonly MappedDeck[], kit: StationKitData, placer: KitPlacer, ex: KitExclusion, acc: Acc): Generator<void, void, void> {
  const motorway = (d: MappedDeck) => kit.roads.some((row) => { const dec = decodeKitRoad(row); return dec.cls <= MOTORWAY_CLASS_MAX && outlineFromFlat(row, dec.coordOffset, 0.1).some(([a, l]) => d.contains(a, l)) })
  yield* buildStays(decks, kit, placer, acc)
  yield* buildMappedDecks(decks, kit, placer, acc, { paving: (d) => rgb(motorway(d) ? ASPHALT : DECK_PAVING_COLOUR), taper: motorway, concrete: rgb(BRIDGE_CONCRETE_COLOUR), soffit: rgb(BRIDGE_SOFFIT_COLOUR), blocked: (x, z) => besideRails(placer, ex, x, z) })
}

// State Street's enclosed crossing (OSM 60000093). The curb on a road
// bridge has no way down to the island. Put the lift between the two tracks.
function stateStreetWalk(placer: KitPlacer, acc: Acc, maxDistM: number): RibbonPath {
  const start: [number, number] = [921.4, 174.8], end: [number, number] = [915.1, 211.9]
  const span = Math.hypot(end[0] - start[0], end[1] - start[1])
  const da = (end[0] - start[0]) / span, dl = (end[1] - start[1]) / span
  const ux = placer.fx * da + placer.lx * dl, uz = placer.fz * da + placer.lz * dl
  const x = placer.fx * start[0] + placer.lx * start[1], z = placer.fz * start[0] + placer.lz * start[1]
  const at = (s: number, side: number, h: number) => [x + ux * s - uz * side, h, z + uz * s + ux * side]
  const steel = rgb(0x3c6375), roof = rgb(0x5895a2), glass = rgb(0x567181)
  const part = (s: number, side: number, half: number, width: number, bottom: number, top: number, colour: typeof steel) => {
    const [cx, , cz] = at(s, side, 0)
    box(acc, cx, cz, ux, uz, half, width, bottom, top, colour, SURF_PLAIN)
  }
  if (Math.max(Math.hypot(...start), Math.hypot(...end)) <= maxDistM) {
    for (const s of [0, span]) {
      const [cx, , cz] = at(s, 0, 0)
      part(s, 0, 1.55, 1.85, placer.ground(cx, cz).low - 0.5, 6.86, rgb(BRIDGE_CONCRETE_COLOUR))
      part(s, 0, 1.54, 1.84, 6.86, 10.65, glass)
      for (const side of [-1, 1]) for (const d of [-1.45, 0, 1.45]) part(s + d, side * 1.84, 0.08, 0.08, 6.8, 10.7, steel)
      part(s, 0, 1.9, 2.18, 10.65, 10.93, roof)
    }
    // The covered street landing projects along the station entrance.
    part(span + 1.4, 3.5, 2.25, 5.5, 9.85, 10.12, roof)
    for (const side of [2.5, 8.5]) for (const s of [span - 0.4, span + 3.2]) {
      const [cx, , cz] = at(s, side, 0)
      part(s, side, 0.12, 0.12, placer.ground(cx, cz).low - 0.2, 9.85, steel)
    }
    part(span / 2, 0, span / 2 - 1.5, 1.82, 9.58, 9.8, roof)
    const pitch = (span - 3.2) / 12
    for (const side of [-1.6, 1.6]) {
      for (let i = 0; i <= 12; i++) {
        const s = 1.6 + i * pitch
        part(s, side, 0.07, 0.07, 6.83, 9.6, steel)
        if (i === 12) continue
        const y0 = i % 2 ? 9.6 : 6.9, y1 = i % 2 ? 6.9 : 9.6
        const a = at(s - 0.1, side, y0), b = at(s + 0.1, side, y0)
        const c = at(s + pitch + 0.1, side, y1), d = at(s + pitch - 0.1, side, y1)
        for (const face of [-2, 2]) {
          tri(acc, [a, b, c], steel, SURF_PLAIN, at(s, face, 8))
          tri(acc, [a, c, d], steel, SURF_PLAIN, at(s, face, 8))
        }
      }
    }
  }
  return {
    pts: [start, end], bands: [{ colour: steel, lift: 0.08, half: 1.65 }],
    isBridge: true, isRailBridge: true, noBallastCut: true, joined: [true, true],
    heightAt: () => 6.8
  }
}

const OREWAY_LANE_LEFT_M = -17.5

export function* buildRoads(kit: StationKitData, placer: KitPlacer, ex: KitExclusion, acc: Acc, maxDistM: number, opts?: BuildRoadsOptions): Generator<void, void, void> {
  if (kit.id === 'denver-union') {
    const origGround = placer.ground
    const midA = (DENVER_20TH_UNDERPASS_A_MIN + DENVER_20TH_UNDERPASS_A_MAX) * 0.5
    const lLeft = DENVER_20TH_UNDERPASS_CENTER_L - DENVER_20TH_UNDERPASS_RAMP_END_L - DENVER_20TH_TERRAIN_MARGIN_L_M - 8
    const lRight = DENVER_20TH_UNDERPASS_CENTER_L + DENVER_20TH_UNDERPASS_RAMP_END_L + DENVER_20TH_TERRAIN_MARGIN_L_M + 8
    const gL = origGround(placer.fx * midA + placer.lx * lLeft, placer.fz * midA + placer.lz * lLeft)
    const gR = origGround(placer.fx * midA + placer.lx * lRight, placer.fz * midA + placer.lz * lRight)
    const undroppedY = (kitFlatY(gL, lLeft) + kitFlatY(gR, lRight)) * 0.5
    placer = {
      ...placer,
      ground: (x, z) => {
        const g = origGround(x, z)
        const a = x * placer.fx + z * placer.fz
        const l = x * placer.lx + z * placer.lz
        if (denver20thTerrainDrop(a, l) === null) return g
        const floorDrop = denver20thUnderpassDrop(a, l)
        return {
          low: floorDrop !== null ? Math.min(g.low, undroppedY + floorDrop - 0.5) : Math.max(g.low, undroppedY),
          mid: Math.max(g.mid, undroppedY),
          high: Math.max(g.high, undroppedY)
        }
      }
    }
  }
  const asphalt = rgb(ASPHALT)
  const rg = opts?.roadGraph ? prepareStationRoadGraph(opts.roadGraph,kit,placer) : null
  let inYard = betweenTracks(kit, placer)
  const water = kitWater(kit)
  const omitCorridor = Boolean(opts?.omitCorridorRoads)
  if (kit.id === 'sisimiut') {
    // PolarForecourt is centred at -94 m. The exporter subtracts 2.1 m
    // from X, so its 38 m exit is 35.9 m left of the rail. Run inland
    // of the two mapped houses, then meet the six-metre end of
    // Tiinasip Aqquserna (way 85811454) on its own tangent. No paint.
    const shoulderLift = 0.025
    const asphaltLift = 0.035 // ribbons raises asphalt above a sidewalk deck
    yield* ribbons(placer, ex, acc, [{
      pts: [
        [-70, 35.87], [-70, 36.9], [-69.6, 38.91], [-68.46, 40.61], [-66.76, 41.75],
        [-64.75, 42.15], [-59, 42.15], [-56.5, 41.85], [-54, 41], [-38, 33], [0, 26], [38, 22],
        [51, 22], [61, 23], [67, 25.5], [72, 30.5], [76, 37], [79, 41],
        [81.5, 42.9], [83.2, 43.6], [85, 43.69], [87.9, 43.1]
      ],
      bands: [
        { half: 3.45, colour: rgb(0x817d75), lift: shoulderLift, sidewalkDeck: true },
        { half: 3, colour: asphalt, lift: shoulderLift }
      ],
      mark: ROAD_MARK_CODE + SERVICE_ROAD_CLS,
      // Ease out of the 6 cm apron onto the normal residential road bed.
      dyAt: s => (roadLiftM(6) - shoulderLift - asphaltLift) * Math.min(1, s / 12)
    }], maxDistM, 2, { skirts: true })
  }
  if (kit.id === 'qikiqtarjuaq') {
    // Connect the Davis Strait customs inspection hall (along -126..-62, town-side wall at left -25.05)
    // via a compacted Arctic gravel forecourt apron and continuous access road onto Qikiqtarjuaq's
    // mapped town streets (road[20] at [-55, -210.2] and road[1] at [-85.5, -196.2]), zero isolated lots.
    const gravel = rgb(0x6e6a63), roadLift = roadLiftM(6)
    yield* ribbons(placer, ex, acc, [
      {
        pts: [[-122, -31.5], [-94, -31.5], [-66, -31.5]],
        bands: [
          { half: 6.2, colour: gravel, lift: roadLift - 0.015, sidewalkDeck: true },
          { half: 4.8, colour: asphalt, lift: roadLift }
        ],
        mark: ROAD_MARK_CODE + SERVICE_ROAD_CLS
      },
      {
        pts: [
          [-94, -33], [-80, -39], [-68, -52], [-63, -78], [-62, -118],
          [-64, -158], [-68, -184], [-74, -198], [-55, -210.2]
        ],
        bands: [
          { half: 4.0, colour: gravel, lift: roadLift - 0.015, sidewalkDeck: true },
          { half: 3.1, colour: asphalt, lift: roadLift }
        ],
        mark: ROAD_MARK_CODE + 6
      },
      {
        pts: [[-74, -198], [-85.5, -196.2]],
        bands: [
          { half: 3.8, colour: gravel, lift: roadLift - 0.015, sidewalkDeck: true },
          { half: 3.0, colour: asphalt, lift: roadLift }
        ],
        mark: ROAD_MARK_CODE + 6
      }
    ], maxDistM, 2, { skirts: true })
  }
  if (kit.id === 'pangnirtung') {
    // Connect the Pangnirtung Arctic station forecourt (left +18..+24 behind houseLocalX +11.4)
    // directly onto the mapped village fjord road (road[32] at [-10, 62.1]).
    const gravel = rgb(0x6e6a63), roadLift = roadLiftM(6)
    yield* ribbons(placer, ex, acc, [
      {
        pts: [[-26, 20.5], [0, 20.5], [14, 20.5]],
        bands: [
          { half: 4.5, colour: gravel, lift: roadLift - 0.015, sidewalkDeck: true },
          { half: 3.2, colour: asphalt, lift: roadLift }
        ],
        mark: ROAD_MARK_CODE + SERVICE_ROAD_CLS
      },
      {
        pts: [[2, 21.5], [-2, 32], [-6, 46], [-10, 62.1]],
        bands: [
          { half: 3.8, colour: gravel, lift: roadLift - 0.015, sidewalkDeck: true },
          { half: 3.0, colour: asphalt, lift: roadLift }
        ],
        mark: ROAD_MARK_CODE + 6
      }
    ], maxDistM, 2, { skirts: true })
  }
  if (kit.id === 'iqaluit') {
    // Connect the Iqaluit station forecourt (behind houseLocalX -38.2) to the Arctic town street grid
    // and east connector road toward downtown Iqaluit / Frobisher Bay (joining road[0] at [154.6, -970.3]).
    const gravel = rgb(0x6e6a63), roadLift = roadLiftM(6)
    const streetBands = [
      { half: 3.9, colour: gravel, lift: roadLift - 0.015, sidewalkDeck: true },
      { half: 3.0, colour: asphalt, lift: roadLift }
    ]
    yield* ribbons(placer, ex, acc, [
      {
        pts: [[-56, -48], [-12, -48], [32, -48]],
        bands: [
          { half: 5.4, colour: gravel, lift: roadLift - 0.015, sidewalkDeck: true },
          { half: 4.0, colour: asphalt, lift: roadLift }
        ],
        mark: ROAD_MARK_CODE + SERVICE_ROAD_CLS
      },
      {
        pts: [[-12, -48], [-12, -88], [-10, -155], [0, -225], [22, -350], [55, -500], [95, -680], [132, -840], [154.6, -970.3]],
        bands: [
          { half: 4.8, colour: gravel, lift: roadLift - 0.015, sidewalkDeck: true },
          { half: 3.8, colour: asphalt, lift: roadLift }
        ],
        mark: ROAD_MARK_CODE + 5
      },
      { pts: [[-195, -88], [-100, -88], [-12, -88], [85, -88], [165, -88]], bands: streetBands, mark: ROAD_MARK_CODE + 6 },
      { pts: [[-210, -155], [-105, -155], [-10, -155], [90, -155], [175, -155]], bands: streetBands, mark: ROAD_MARK_CODE + 6 },
      { pts: [[-175, -225], [-85, -225], [0, -225], [95, -225], [165, -225]], bands: streetBands, mark: ROAD_MARK_CODE + 6 },
      { pts: [[-155, -88], [-155, -155], [-155, -225]], bands: streetBands, mark: ROAD_MARK_CODE + 6 },
      { pts: [[-82, -88], [-82, -155], [-82, -225]], bands: streetBands, mark: ROAD_MARK_CODE + 6 },
      { pts: [[82, -88], [82, -155], [82, -225]], bands: streetBands, mark: ROAD_MARK_CODE + 6 },
      { pts: [[155, -88], [155, -155], [155, -225]], bands: streetBands, mark: ROAD_MARK_CODE + 6 }
    ], maxDistM, 2, { skirts: true })
  }
  if (!rg) {
    const effMaxDist = omitCorridor ? Math.min(maxDistM, ROAD_NEAR_MAX_M) : maxDistM
    const bridges = omitCorridor ? farWaterBridges(kit, placer, new Set(), 0) : [], freePart = besideFarBridges(bridges, 0)
    // A street in a tunnel has no place on the ground.
    const surfaceRows = kit.roads.filter((row) => decodeKitRoad(row).layer >= 0).map((row) => {
      const dec = decodeKitRoad(row)
      return { dec, pts: freePart(outlineFromFlat(row, dec.coordOffset, 0.1))?.pts ?? [] }
    })
    const paths: RibbonPath[] = surfaceRows.map(({ dec, pts }) => ({
      atGrade: !dec.bridge && dec.layer === 0,
      // Ninth Avenue passes over the buried tracks on a continuous street deck.
      noBallastCut: kit.id === 'new-york-penn' && dec.noBallastCut,
      pts,
      bands: [{ half: dec.halfWidthM, colour: asphalt, lift: roadLiftM(dec.cls), oneway: dec.oneway }],
      mark: ROAD_MARK_CODE + dec.cls
    }))
    const decks = mappedDecks(kit, placer, [...paths, ...bridges])
    const laid = layOnDecks(decks, paths, placer), laidFar = layOnDecks(decks, bridges, placer)
    if (kit.id === 'new-york-penn') {
      // Give both ends of the Ninth Avenue deck a clear junction centre.
      const ground = laid.filter(p => p.atGrade && p.pts.some(([a, l]) =>
        Math.hypot(a + 429.3, l - 84.4) < 0.2 || Math.hypot(a + 431.2, l + 72.7) < 0.2))
      for (const [path, runs] of junctionPaintGaps(ground, p => p.bands[0].half)) {
        path.plainRuns = runs
        path.gradeKnots = runs.flat()
      }
    }
    if (kit.id === 'boston-south') {
      const ground = laid.filter(p => p.atGrade && !p.deckY && !p.isBridge && (p.mark ?? Infinity) <= ROAD_MARK_CODE + 4)
      const gaps = junctionPaintGaps(ground, p => p.bands[0].half)
      for (const path of ground) {
        const length = polylineLen2D(path.pts)
        // Short links within a junction and duplicate survey-edge approaches
        // still carry asphalt, but have no space for a separate lane pattern.
        if (length < 10 || path.pts.some(([a, l]) => Math.hypot(a + 815.1, l - 129) < 0.2)) {
          gaps.set(path, [[0, length]])
        }
      }
      for (const [path, runs] of gaps) {
        path.plainRuns = runs
        path.gradeKnots = runs.flat()
      }
      // The two-lane approach flares into the wider #124S bridge throat.
      for (const path of ground) {
        const end = path.pts.at(-1)
        if (!end || Math.hypot(end[0] + 1591.73, end[1] - 139.72) > 0.15 || path.bands[0].half !== 3.3) continue
        path.flareEnd = 5.2
        // The survey stores centimetres and the kit uses decimetres.
        path.pts[path.pts.length - 1] = [-1591.73, 139.72]
        const length = polylineLen2D(path.pts)
        path.gradeKnots = [...(path.gradeKnots ?? []), length - 30, length - 16]
      }
    }
    yield* layMappedDecks(decks, kit, placer, ex, acc)
    yield* ribbons(placer, ex, acc, laid, effMaxDist, ROAD_STEP_NEAR_M, { corridorStep: ROAD_STEP_CORRIDOR_M, skirts: true, inYard })
    const crossings = crossingPaths(kit, roadJunctions(kit))
    // The plaza entrance has its own crossing above the buried tracks.
    if (kit.id === 'new-york-penn') crossings.push({
      pts: [[-430.21, 7.6], [-430.25, 4.4]], noBallastCut: true, mark: ROAD_ZEBRA_CODE,
      bands: [{ half: 6.2, colour: [1, 1, 1], lift: ROAD_LIFT_MAX_M + 0.015, oneway: true }]
    })
    yield* ribbons(placer, ex, acc, crossings, effMaxDist, ROAD_STEP_NEAR_M, { inYard, requireLevelCrosswalk: kit.id === 'boston-south' })
    const allEndpoints: [number, number][] = []
    const serviceApronPaths: ServiceApronPath[] = []
    for (const { dec, pts } of surfaceRows) {
      if (pts.length < 2) continue
      allEndpoints.push(pts[0], pts[pts.length - 1])
      if (dec.cls === SERVICE_ROAD_CLS && !dec.bridge && !decks.some((d) => pts.some(([a, l]) => d.contains(a, l)))) {
        serviceApronPaths.push({ pts, half: dec.halfWidthM })
      }
    }
    const inServiceBuilding = buildServiceBuildingGuard(kit)
    yield* emitRingAServiceAprons(serviceApronPaths, allEndpoints, placer, ex, water, inYard, acc, opts?.skipServiceAprons, inServiceBuilding)
    yield* buildFootways(kit, placer, ex, acc, water, inYard)
    if (omitCorridor) yield* ribbons(placer, ex, opts?.farCrossings ?? acc, laidFar, maxDistM, ROAD_STEP_NEAR_M, { corridorStep: ROAD_STEP_CORRIDOR_M, skirts: true })
    return
  }

  // Decode roadGraph edges and junction polygons cleanly once.
  const edgeDecs = rg.edges.map(decodeKitRoad)
  const edgePts = rg.edges.map((row, i) => {
    const pts=outlineFromFlat(row,edgeDecs[i].coordOffset,.1),cuts=rg.surfaceSurvey?.cutPoints?.[i]
    // At 20th Street the mapped service bridge ends above a traffic lane.
    // Carry it to the far retaining wall and start its approach at the same joint.
    if (kit.id === 'denver-union' && edgeDecs[i].cls === 9) {
      for (const p of pts) if (Math.abs(p[0] - 453.5) < 0.05 && Math.abs(p[1] + 55.5) < 0.05) {
        p[0] = DENVER_20TH_UNDERPASS_A_MAX + ABUTMENT_LEN_M + 0.5
        p[1] = -54.9
      }
    }
    if(cuts?.length===2&&pts.length>=2) {pts[0]=[...cuts[0]];pts[pts.length-1]=[...cuts[1]]}
    return pts
  })
  const junctionPolys = rg.junctions.map((row,i) => {
    const precise=rg.surfaceSurvey?.polygons?.[i]
    const raw:[number,number][]=precise?precise.map(p=>[...p]):outlineFromFlat(row, 2, 0.1)
    if (raw.length > 2 && Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]) < 0.05) {
      raw.pop()
    }
    return raw
  })

  const bridgeRailOver = (a: number, l: number): boolean => {
    const x = placer.fx * a + placer.lx * l
    const z = placer.fz * a + placer.lz * l
    const [ga, gl] = placer.track(x, z)
    return ex.rails.some((r) => ga > r.along0 - 2 && ga < r.along1 + 2 && Math.abs(gl - r.left) < 2.6)
  }
  const decks = opts?.surveyedCutting ? carryDecksOverCuttings(rg, edgePts, edgeDecs, solveRoadGraphElevations(rg, edgePts, edgeDecs, junctionPolys, bridgeRailOver).edgeEndJunc, placer, opts.surveyedCutting) : null
  const elev = solveRoadGraphElevations(decks?.graph ?? rg, edgePts, edgeDecs, junctionPolys, bridgeRailOver)
  if (kit.id === 'cleveland') lakefrontApproaches(elev, edgePts, junctionPolys)
  const motorway = kit.id === 'toledo' ? toledoMotorway(edgePts, rg.edges, elev) : undefined
  const maumee = kit.id === 'toledo' ? maumeeApproaches(edgePts, elev) : undefined
  const mappedTrack = trackGauge(kit, placer)
  let levelCrossings:RoadRailCrossing[]=[]
  if(kit.railGuide||rg.surfaceSurvey?.levelCrossings?.length) {
    const graph:KitTrackGraph={runs:[],buffers:[],stats:null as unknown as KitTrackGraph['stats']}
    yield* buildKitTrackGraph(kit.rails??[],placer,ex,kit.railM??maxDistM,graph,kit.railMouths,kit.railDecks,kit.railGuide,kit.railMain,kit.railJoins)
    const {tracks,runs}=kitTracks(graph,placer,ex),network=new TrackNetwork(tracks)
    network.resolveHeights()
    if(kit.railGuide) inYard=betweenTracks(kit,placer,tracks)
    levelCrossings=roadRailCrossings(rg.surfaceSurvey?.levelCrossings??[],graph,tracks,runs,placer,kit.railMain,{edges:edgePts,ends:rg.surfaceSurvey?.endPoints,halves:edgeDecs.map(d=>d.halfWidthM)})
  }
  const surfaces = registeredRoadSurfaces(rg.surfaceSurvey, placer, edgePts, elev.edgeEndJunc, junctionPolys, {
    levelCrossings, halfWidths: edgeDecs.map((d) => d.halfWidthM), bridges: edgeDecs.map((d,i) => d.bridge || d.layer > 0 || elev.edgeIsBridge[i]),
    fallbackHeight(edge, a, l) {
      const pts = edgePts[edge], p = pts[0], q = pts.at(-1)!, length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
      const pa = -(q[1] - p[1]) / length, pl = (q[0] - p[0]) / length, half = edgeDecs[edge].halfWidthM
      let best=Infinity,along=0,at=0,total=0
      for(let i=1;i<pts.length;i++) {
        const p=pts[i-1],q=pts[i],da=q[0]-p[0],dl=q[1]-p[1],len=Math.hypot(da,dl)
        const t=Math.max(0,Math.min(1,((a-p[0])*da+(l-p[1])*dl)/(len*len||1)))
        const d=(a-p[0]-da*t)**2+(l-p[1]-dl*t)**2
        if(d<best) {best=d;at=along+len*t}
        along+=len;total+=len
      }
      const rise=elev.edgeDyAt[edge]?.(at,total) ?? 0
      return rise+Math.max(...[-half, 0, half].map(off => {
        const x = placer.fx * (a + pa * off) + placer.lx * (l + pl * off), z = placer.fz * (a + pa * off) + placer.lz * (l + pl * off)
        const [, gl] = placer.track(x, z)
        return kitFlatY(placer.ground(x, z), gl)
      }))
    },
    railFloor(a, l, pa, pl, half) {
      let floor: number | null = null
      for (let k = 0; k <= Math.ceil(half * 2); k++) {
        const off = -half + half * 2 * k / Math.max(1, Math.ceil(half * 2)), aa = a + pa * off, ll = l + pl * off
        const x = placer.fx * aa + placer.lx * ll, z = placer.fz * aa + placer.lz * ll
        if (!besideRails(placer, ex, x, z) && !mappedTrack(x,z)) continue
        const [ga] = placer.track(x, z), y = (placer.railY?.(x, z, ga) ?? 0) + Math.max(BRIDGE_DECK_DEPTH_M, MAPPED_DECK_DEPTH_M) + 6.1
        floor = Math.max(floor ?? -Infinity, y)
      }
      return floor
    }
  })

  const overTrack = opts?.surveyedCutting ? mappedTrack : undefined

  const crossed = new Set(opts?.surveyedCutting && omitCorridor ? corridorCrossings(kit, placer, opts.modelledStreets).graph.edges : [])
  const farBridges = omitCorridor ? farWaterBridges(kit, placer, crossed) : [], freePart = besideFarBridges(farBridges)

  // 1. Setback-trimmed near road edges (0-2 km) with bridge clearance profiles & noBallastCut preservation.
  const paths: RibbonPath[] = []
  const absorbedRoads=new Set(rg.surfaceSurvey?.absorbedEdges??[])
  if (kit.id === 'zurich-hb' && maxDistM >= 880 && rg.portals.some((p) => p[5] === -1)) {
    const ramps = edgePts.flatMap((pts, i) => pts.some(([a, l]) =>
      LANGSTRASSE.slice(1, 3).some(([x, z]) => Math.hypot(a - x, l - z) < 0.1)) ? [i] : [])
    if (ramps.length === 2) {
      for (const i of ramps) absorbedRoads.add(i)
      emitLangstrasse(placer, acc, edgeDecs[ramps[0]].cls)
    }
  }
  for (let ei = 0; ei < rg.edges.length; ei++) {
    const rawPts = edgePts[ei]
    if (rawPts.length < 2 || decks?.dropped.has(ei) || absorbedRoads.has(ei)) continue
    const dec = edgeDecs[ei]
    // The leg draws both halves of South 7th up to the setbacks. Yield
    // only those two edges, keeping the junctions and the cross streets.
    if (kit.id === 'omaha' && dec.cls === 4 && dec.oneway &&
        rawPts.every(([a]) => a >= 240 && a <= 305) &&
        rawPts.some(([, l]) => l < -50) && rawPts.some(([, l]) => l > 100)) continue
    const isBridge = surfaces.edges.has(ei) ? surfaces.bridges.has(ei) : elev.edgeIsBridge[ei]
    let isRailBridge = elev.edgeIsRailBridge[ei]
    if (isBridge && kit.railGuide && !isRailBridge) {
      for (let i=1;i<rawPts.length&&!isRailBridge;i++) {
        const p=rawPts[i-1],q=rawPts[i],da=q[0]-p[0],dl=q[1]-p[1],length=Math.hypot(da,dl)||1,n=Math.ceil(length/4)
        for(let k=0;k<=n&&!isRailBridge;k++) for(const side of [-1,-.5,0,.5,1]) {
          const a=p[0]+da*k/n-dl/length*dec.halfWidthM*side,l=p[1]+dl*k/n+da/length*dec.halfWidthM*side
          if(mappedTrack(placer.fx*a+placer.lx*l,placer.fz*a+placer.lz*l)) {isRailBridge=true;break}
        }
      }
    }
    const minDist = Math.min(
      Math.hypot(rawPts[0][0], rawPts[0][1]),
      Math.hypot(rawPts[rawPts.length - 1][0], rawPts[rawPts.length - 1][1])
    )
    const free = freePart(rawPts)
    if (!free) continue
    const pts = !rg.surfaceSurvey && minDist > ROAD_DETAIL_MAX_M && !isBridge ? simplifyPolyline2DPinned(free.pts, 1.6) : free.pts, rise = elev.edgeDyAt[ei], whole = polylineLen2D(rawPts)
    // Chapel Street (OSM 94003135). The road graph has just the lanes.
    // Carry the two elevated sidewalks on the same grade, clear of the yard.
    if (kit.id === 'new-haven-union' && isRailBridge && rise && dec.cls === 3 &&
        pts.every(([a, l]) => a > 848 && a < 856 && l > 144 && l < 203)) {
      for (const side of [-1, 1]) {
        const half = 2.35
        paths.push({
          pts: offsetPath(pts, side * (dec.halfWidthM + half)),
          bands: [{ half, colour: rgb(BRIDGE_CONCRETE_COLOUR), lift: roadLiftM(dec.cls) + 0.12 }],
          dyAt: rise, isBridge: true, isRailBridge: true, noBallastCut: true
        })
      }
    }
    // The two Inner Loop decks span State Street. Measure the five-metre
    // rise at the approaches so neither deck dips into the cut below.
    let innerLoopHeight: RibbonPath['heightAt']
    if (kit.id === 'rochester' && isBridge && rise && dec.cls === 0 &&
        pts.every(([a, l]) => a >= -812 && a <= -772 && l >= -89 && l <= -77)) {
      const head = ([a, l]: [number, number], distance: number) => {
        const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
        return kitFlatY(placer.ground(x, z), placer.track(x, z)[1]) + rise(distance, whole)
      }
      const start = head(pts[0], 0), end = head(pts[pts.length - 1], whole)
      innerLoopHeight = (s, length) => start + (end - start) * s / length
    }
    const isDenver20th = kit.id === 'denver-union' && dec.cls === 3 && !isBridge && dec.layer === 0 &&
      pts.some((p, i) => {
        if (i === 0) return false
        const q = pts[i - 1]
        const segAMin = Math.min(q[0], p[0]), segAMax = Math.max(q[0], p[0])
        const segLMin = Math.min(q[1], p[1]), segLMax = Math.max(q[1], p[1])
        return segAMax >= DENVER_20TH_UNDERPASS_A_MIN - 2 && segAMin <= DENVER_20TH_UNDERPASS_A_MAX + 2 &&
          segLMin <= DENVER_20TH_UNDERPASS_CENTER_L + 40 && segLMax >= DENVER_20TH_UNDERPASS_CENTER_L - 40
      })
    let denver20thHeight: ((s: number, length: number) => number) | undefined
    if (isDenver20th) {
      const cum: number[] = [0]
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
      const refL = DENVER_20TH_UNDERPASS_CENTER_L + DENVER_20TH_UNDERPASS_RAMP_END_L + 4
      const rx = placer.fx * ((DENVER_20TH_UNDERPASS_A_MIN + DENVER_20TH_UNDERPASS_A_MAX) * 0.5) + placer.lx * refL
      const rz = placer.fz * ((DENVER_20TH_UNDERPASS_A_MIN + DENVER_20TH_UNDERPASS_A_MAX) * 0.5) + placer.lz * refL
      const baseGroundY = kitFlatY(placer.ground(rx, rz), refL)
      denver20thHeight = (s: number) => {
        let i = 1
        while (i < cum.length - 1 && cum[i] < s) i++
        const segLen = cum[i] - cum[i - 1] || 1
        const t = Math.max(0, Math.min(1, (s - cum[i - 1]) / segLen))
        const a = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t
        const l = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t
        const wx = placer.fx * a + placer.lx * l, wz = placer.fz * a + placer.lz * l
        const drop = denver20thUnderpassDrop(a, l)
        return drop !== null ? baseGroundY + drop : kitFlatY(placer.ground(wx, wz), placer.track(wx, wz)[1])
      }
    }
    const bands: RibbonBand[] = [{ half: dec.halfWidthM, colour: asphalt, lift: roadLiftM(dec.cls), oneway: dec.oneway }]
    // West 3rd spans the freight yard and the port access road. The
    // east walk (OSM 1285605628–34) runs 11–12 m from the road centre.
    if (kit.id === 'cleveland' && isBridge && dec.cls === 4 &&
        pts.every(([a, l]) => a >= -358 && a <= -352 && l >= -52 && l <= 66)) {
      bands.unshift({ half: 13, colour: rgb(BRIDGE_CONCRETE_COLOUR), lift: roadLiftM(dec.cls), sidewalkDeck: true })
    }
    if (kit.id === 'cleveland' && isBridge) {
      const east9 = dec.cls === 2 && pts.every(([a, l]) => a >= 332 && a <= 337 && l >= -41 && l <= 71)
      const west3 = dec.cls === 4 && pts.every(([a, l]) => Math.abs(a + 357) < 1 && l >= 75 && l <= 92)
      if (east9 || west3) bands.unshift({ half: east9 ? 13.5 : 8, colour: rgb(BRIDGE_CONCRETE_COLOUR), lift: roadLiftM(dec.cls), sidewalkDeck: true })
    }
    // West 22nd and the Park Avenue viaduct carry paths 230856906
    // and 305594144 outside the traffic lanes. Wewatta has walks on both arms.
    if (kit.id === 'denver-union' && isBridge) {
      const avenue = dec.cls === 2 && pts.every(([a, l]) => a >= 735 && a <= 1200 && l >= -245 && l <= 475)
      const wewatta = dec.cls === 4 && pts.every(([a, l]) => a >= 545 && a <= 1110 && l >= -8 && l <= 22)
      if (avenue || wewatta) bands.unshift({
        half: dec.halfWidthM + (avenue ? 5 : 3.5), colour: rgb(BRIDGE_CONCRETE_COLOUR), lift: roadLiftM(dec.cls), sidewalkDeck: true
      })
    }
    // The Broadway and Maumee Avenue sidewalks share the road soffit.
    if (kit.id === 'toledo' && isBridge) {
      const broadway = dec.cls === 2 && pts.every(([a]) => a > -430 && a < -290)
      const maumee = dec.cls === 4 && pts.every(([a]) => a > -690 && a < -645)
      if (broadway || maumee) bands.unshift({
        half: broadway ? 10.5 : 7.3, colour: rgb(BRIDGE_CONCRETE_COLOUR), lift: roadLiftM(dec.cls), sidewalkDeck: true
      })
    }
    // Omaha's viaducts carry sidewalks beyond the mapped driving lanes.
    // OSM 699559420 (10th) and 332485351 (16th), split at the cross streets.
    if (kit.id === 'omaha' && isBridge) {
      const tenth = dec.cls === 3 && pts.every(([a, l]) => a >= -155 && a <= -50 && l >= -21 && l <= 408)
      const sixteenth = dec.cls === 4 && pts.every(([a, l]) => a >= -730 && a <= -645 && l >= -421 && l <= -54)
      if (tenth || sixteenth) bands.unshift({
        half: tenth ? 10.6 : 6.2, colour: rgb(BRIDGE_CONCRETE_COLOUR), lift: roadLiftM(dec.cls), sidewalkDeck: true
      })
    }
    paths.push({
      edge: ei,
      pts,
      bands,
      mark: ROAD_MARK_CODE + dec.cls,
      noBallastCut: dec.noBallastCut || isBridge || isDenver20th,
      dyAt: free.pts === rawPts || !rise ? rise : (s) => rise(s + free.fromM, whole),
      isBridge,
      isRailBridge,
      surveyed: surfaces.edges.has(ei) || isDenver20th,
      gradeKnots:surfaces.knots.get(ei)?.map(s=>s-(free.pts===rawPts?0:free.fromM)),
      heightAt: innerLoopHeight ?? denver20thHeight ?? (surfaces.edges.has(ei) ? (s, length) => surfaces.edges.get(ei)!(s + (free.pts === rawPts ? 0 : free.fromM), whole || length) : undefined),
      joined: maumee?.has(ei) || motorway?.has(ei) ? [true, true] : [0, 1].map((k) => surfaces.joined.get(ei)?.[k] || (elev.junctionDy[elev.edgeEndJunc[ei]?.[k] ?? -1] ?? 0) > BRIDGE_PARAPET_MIN_DY_M) as [boolean, boolean],
      ...(decks?.floorAt.has(ei) ? { floorAt: decks.floorAt.get(ei) } : {})
    })
  }

  if (opts?.surveyedCutting && omitCorridor) {
    const { graph: far, bridgeOf } = corridorCrossings(kit, placer, opts.modelledStreets)
    const farPts = far.edges.map((row) => outlineFromFlat(row, 3, 0.1))
    const farDecs = far.edges.map(decodeKitRoad)
    const farDecks = carryDecksOverCuttings(far, farPts, farDecs, [], placer, opts.surveyedCutting)
    const farElev = solveRoadGraphElevations(farDecks.graph, farPts, farDecs, [])
    const kept = far.edges.map((_, ei) => ei).filter((ei) => !farDecks.dropped.has(ei) && (farDecks.floorAt.has(ei) || (!farDecs[ei].bridge && farDecks.floorAt.has(bridgeOf.get(ei) ?? ei) === bridgeOf.has(ei))))
    const farPaths: RibbonPath[] = kept.map((ei) => ({
      pts: farPts[ei],
      bands: [{ half: farDecs[ei].halfWidthM, colour: asphalt, lift: roadLiftM(farDecs[ei].cls), oneway: farDecs[ei].oneway }],
      mark: ROAD_MARK_CODE + farDecs[ei].cls,
      noBallastCut: true,
      dyAt: farElev.edgeDyAt[ei],
      isBridge: farElev.edgeIsBridge[ei],
      isRailBridge: farElev.edgeIsRailBridge[ei],
      ...(farDecks.floorAt.has(ei) ? { floorAt: farDecks.floorAt.get(ei) } : {})
    }))
    yield* ribbons(placer, ex, opts.farCrossings ?? acc, farPaths, maxDistM, ROAD_STEP_NEAR_M, { corridorStep: ROAD_STEP_NEAR_M, skirts: true, rampSides: opts.rampSides, overTrack })
  }

  if (kit.id === 'new-haven-union') {
    // State Street platform footbridge (60000093) and the shared path
    // beneath the two Oak Street Connector decks (249656849).
    const walk = { colour: rgb(BRIDGE_CONCRETE_COLOUR), lift: 0.08 }
    paths.push(stateStreetWalk(placer, acc, maxDistM), {
      pts: [[459.9, 98.3], [454.2, 98.6], [443.5, 96.5], [433.3, 92], [411.4, 76.9], [403.7, 71.8], [397.1, 67.9], [390.8, 65.7], [375.4, 65.3]],
      bands: [{ ...walk, half: 1.5 }]
    })
  }

  if (kit.id === 'toledo') {
    // OSM 1250578284, Emerald Sidepath passes beneath both ramps.
    paths.push({
      pts: [[-275.5, 58.8], [-279.7, 56.8], [-303.2, 50.5], [-333.1, 43.4], [-359.4, 28.5]],
      bands: [{ half: 1.6, colour: rgb(SERVICE_CURB_TOP_COLOUR), lift: FOOTWAY_LIFT_M }]
    })
  }
  for (const row of kit.footbridges ?? []) {
    const pts = outlineFromFlat(row, 0, 0.1)
    const height = (placer.line(pts[0][0]).y ?? 0) + 7
    const colour = rgb(BRIDGE_CONCRETE_COLOUR)
    paths.push({
      pts, bands: [{ half: 1.4, colour, lift: FOOTWAY_LIFT_M }],
      noBallastCut: true, isBridge: true, isRailBridge: true, dyAt: () => 7, heightAt: () => height
    })
    // Land the walks outside the yard with a flight of 30 cm treads.
    for (const end of [0, pts.length - 1]) {
      const [a, l] = pts[end], [b, m] = pts[end ? end - 1 : 1]
      const len = Math.hypot(a - b, l - m)
      const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
      // Turn the north stairs along Logan Street, away from each
      // other, so neither flight lands in a traffic lane.
      const turn = l > 0 ? (a < -248 ? -1 : 1) : 0
      const da = turn ? turn / Math.hypot(1, 0.34) : (a - b) / len
      const dl = turn ? da * 0.34 : (l - m) / len
      const ux = placer.fx * da + placer.lx * dl, uz = placer.fz * da + placer.lz * dl
      const base = placer.ground(x + 15 * ux, z + 15 * uz).high
      box(acc, x, z, ux, uz, 1.55, 1.55, height - 0.5, height + FOOTWAY_LIFT_M, colour, SURF_PLAIN)
      box(acc, x, z, ux, uz, 0.6, 0.9, placer.ground(x, z).low - 0.4, height - 0.45, colour, SURF_PLAIN)
      box(acc, x + 15 * ux, z + 15 * uz, ux, uz, 1.55, 1.55, base - 0.35, base + FOOTWAY_LIFT_M, colour, SURF_PLAIN)
      for (let i = 0; i < 40; i++) {
        const run = 1.5 + (i + 0.5) * 0.3, top = height + FOOTWAY_LIFT_M + (base - height) * i / 40
        box(acc, x + ux * run, z + uz * run, ux, uz, 0.15, 1.4, top - 0.45, top, colour, SURF_PLAIN)
        for (const side of [-1.32, 1.32]) {
          box(acc, x + ux * run - uz * side, z + uz * run + ux * side, ux, uz, 0.15, 0.08, top - 0.45, top + 0.95, colour, SURF_PLAIN)
        }
      }
    }
  }
  const mapped = mappedDecks(kit, placer, [...paths, ...farBridges])
  if (omitCorridor) yield* ribbons(placer, ex, opts?.farCrossings ?? acc, layOnDecks(mapped, farBridges, placer), maxDistM, ROAD_STEP_NEAR_M, { corridorStep: ROAD_STEP_CORRIDOR_M, skirts: true })

  // 2. Preserve 2-10.5 km corridor roads from kit.roads outside ROAD_NEAR_MAX_M unless replaced by the Road Stage B2 terrain splat.
  if (maxDistM > ROAD_NEAR_MAX_M && !omitCorridor) {
    for (const row of kit.roads) {
      const dec = decodeKitRoad(row)
      const clipped = clipPolylineOutsideRadius(outlineFromFlat(row, dec.coordOffset, 0.1), ROAD_NEAR_MAX_M)
      for (const seg of clipped) {
        paths.push({
          pts: simplifyPolyline2DPinned(seg, 2.0),
          bands: [{ half: dec.halfWidthM, colour: asphalt, lift: roadLiftM(dec.cls), oneway: dec.oneway }],
          mark: ROAD_MARK_CODE + dec.cls,
          noBallastCut: dec.noBallastCut || dec.bridge
        })
      }
    }
  }

  const parapets: RoadParapet[] | undefined = rg.surfaceSurvey ? [] : undefined
  const supports: RoadSupportPlan[] | undefined = rg.surfaceSurvey ? [] : undefined
  const endSections: Map<number,(RoadBoundary & {x:number;z:number})[]> | undefined = rg.surfaceSurvey || motorway ? new Map() : undefined
  const endFrames=new Map<string,readonly [number,number]>()
  const endWidths=new Map<number,[number|undefined,number|undefined]>()
  const endLifts=new Map<number,[number|undefined,number|undefined]>()
  if(rg.surfaceSurvey) {
    const ends=new Map<string,{edge:number;end:number;point:[number,number];normal:[number,number]}[]>()
    for(let edge=0;edge<edgePts.length;edge++) for(const end of [0,1]) {
      const key=rg.surfaceSurvey.endKeys?.[edge]?.[end],pts=edgePts[edge]
      if(!key||pts.length<2||(elev.edgeEndJunc[edge]?.[end]??-1)>=0) continue
      const p=pts[end?pts.length-1:0],q=pts[end?pts.length-2:1],da=(p[0]-q[0])*(end?1:-1),dl=(p[1]-q[1])*(end?1:-1),length=Math.hypot(da,dl)||1
      const at=ends.get(key)??[];at.push({edge,end,point:p,normal:[-dl/length,da/length]});ends.set(key,at)
    }
    for(const at of ends.values()) {
      if(at.length!==2) continue
      const [a,b]=at
      if(Math.hypot(a.point[0]-b.point[0],a.point[1]-b.point[1])>.02) continue
      const sign=a.normal[0]*b.normal[0]+a.normal[1]*b.normal[1]<0?-1:1,x=a.normal[0]+sign*b.normal[0],l=a.normal[1]+sign*b.normal[1],length=Math.hypot(x,l)||1
      endFrames.set(`${Math.round(a.point[0]*100)},${Math.round(a.point[1]*100)}`,[x/length,l/length])
      const half=Math.min(edgeDecs[a.edge].halfWidthM,edgeDecs[b.edge].halfWidthM)
      for(const arm of at) {
        const widths=endWidths.get(arm.edge)??[undefined,undefined];widths[arm.end]=half;endWidths.set(arm.edge,widths)
      }
      if(!surfaces.edges.has(a.edge)&&!surfaces.edges.has(b.edge)) {
        const lift=Math.max(roadLiftM(edgeDecs[a.edge].cls),roadLiftM(edgeDecs[b.edge].cls))
        for(const arm of at) {
          const lifts=endLifts.get(arm.edge)??[undefined,undefined];lifts[arm.end]=lift;endLifts.set(arm.edge,lifts)
        }
      }
    }
  }
/** The road, sidewalks and roof share the same sections, including the
 * two joins where the road disappears beneath the track bed. */
function emitLangstrasse(placer: KitPlacer, acc: Acc, cls: number): void {
  type Point = [number, number, number]
  const point = (i: number, offset: number, y: number): Point => {
    const [a, l] = LANGSTRASSE[i]
    return [placer.fx * (a + offset) + placer.lx * l, y, placer.fz * (a + offset) + placer.lz * l]
  }
  const face = (a: Point, b: Point, c: Point, d: Point, normal: Point, colour: number) => {
    const v = [a, b, c, d].map(([x, y, z]) => pushSkirtVert(acc, x, y, z, ...normal, rgb(colour)))
    orientTri(acc, v[0], v[1], v[2], normal)
    orientTri(acc, v[0], v[2], v[3], normal)
  }
  // The city surface includes parking lots and sidewalks. Remove only
  // the two ramp footprints, keeping the yard surface on top of the bore.
  for (const i of [0, 2]) {
    const corners = [point(i, -6.6, 0), point(i, 6.6, 0), point(i + 1, 6.6, 0), point(i + 1, -6.6, 0)]
    cutPaving(acc, corners.map(([x, , z]) => [x, z]))
  }
  const up: Point = [0, 1, 0]
  // Cap the last coarse terrain cell below each junction. The adjoining
  // streets and their markings already carry the intersection itself.
  for (const i of [0, 3]) {
    const extend = (offset: number): Point => {
      const [x, y, z] = point(i, offset, -0.55), d = i ? 42 : -36
      return [x + d * placer.lx, y, z + d * placer.lz]
    }
    face(point(i, -22, -0.46), point(i, 22, -0.46), extend(22), extend(-22), up, 0x77776b)
  }
  for (let i = 0; i < 3; i++) {
    const j = i + 1, y = LANGSTRASSE[i][2], end = LANGSTRASSE[j][2]
    const strip = (l: number, r: number, y0: number, y1: number, colour: number, n = up) =>
      face(point(i, l, y0), point(i, r, y0), point(j, r, y1), point(j, l, y1), n, colour)
    // Use the same street surface and continuous paint coordinates as the
    // adjoining roads. A plain dark pad would generate parking stalls.
    const slope = (end - y) / (LANGSTRASSE[j][1] - LANGSTRASSE[i][1])
    const ny = 1 / Math.hypot(1, slope)
    const normal: Point = [-placer.lx * slope * ny, ny, -placer.lz * slope * ny]
    const road = (k: number, offset: number) => pushVert(acc, ...point(k, offset, LANGSTRASSE[k][2]),
      ...normal, [4.9 / 16, 0, 0], ROAD_MARK_CODE + cls, offset, LANGSTRASSE[k][1])
    const a = road(i, -4.9), b = road(i, 4.9), c = road(j, 4.9), d = road(j, -4.9)
    orientTri(acc, a, b, c, normal)
    orientTri(acc, a, c, d, normal)
    if (i === 1) {
      strip(-6.5, 6.5, -1.2, -1.2, BRIDGE_SOFFIT_COLOUR, [0, -1, 0])
      strip(-6.5, 6.5, LANGSTRASSE_ROOF, LANGSTRASSE_ROOF, BRIDGE_CONCRETE_COLOUR)
    }
    for (const side of [-1, 1]) {
      const n: Point = [-side * placer.fx, 0, -side * placer.fz]
      const wall = (off: number, lo: number, hi: number, farLo: number, farHi: number, colour: number) =>
        face(point(i, off, lo), point(i, off, hi), point(j, off, farHi), point(j, off, farLo), n, colour)
      strip(side * 4.9, side * 6.5, y + 0.15, end + 0.15, 0x888783)
      wall(side * 4.9, y, y + 0.15, end, end + 0.15, CUTTING_WALL_COLOUR)
      wall(side * 6.5, y, -0.05, end, -0.05, i === 1 ? 0x474747 : CUTTING_WALL_COLOUR)
      strip(side * 6.5, side * 7, -0.05, -0.05, BRIDGE_CONCRETE_COLOUR)
      face(point(i, side * 7, -0.5), point(i, side * 7, -0.05), point(j, side * 7, -0.05), point(j, side * 7, -0.5),
        [-n[0], 0, -n[2]], CUTTING_WALL_COLOUR)
      strip(side * 6.5, side * 22, -0.46, -0.46, 0x77776b)
      if (i === 1) {
        const k = side < 0 ? i : j
        face(point(k, -7, -1.2), point(k, 7, -1.2), point(k, 7, -0.05), point(k, -7, -0.05),
          [side * placer.lx, 0, side * placer.lz], BRIDGE_CONCRETE_COLOUR)
      }
    }
  }
}

/**
 * Continuous retaining walls and solid concrete railway bridge deck slab spanning Denver Union's
 * real depressed 20th Street underpass (`road 2529` & `road 3458`, `l ∈ [-98, +98]`, `a ∈ [433.8, 458.2]`).
 * Walls follow the actual trench floor profile smoothly from street level down to `-5.65 m` below ground
 * (giving `>= 4.6 m` vertical clearance under the bridge deck soffit).
 */
function emitDenver20thUnderpassStructure(placer: KitPlacer, acc: Acc): void {
  const wallCol = rgb(CUTTING_WALL_COLOUR)
  const deckCol = rgb(BRIDGE_CONCRETE_COLOUR)
  const soffitCol = rgb(BRIDGE_SOFFIT_COLOUR)
  const copingCol = rgb(CUTTING_WALL_COLOUR)
  const floorCol = rgb(0x4a4d50)
  const vergeCol = rgb(GRASS[0])
  const aMin = DENVER_20TH_UNDERPASS_A_MIN
  const aMax = DENVER_20TH_UNDERPASS_A_MAX
  const troughL = DENVER_20TH_UNDERPASS_TROUGH_HALF_L
  const rampEndL = DENVER_20TH_UNDERPASS_RAMP_END_L
  const centerL = DENVER_20TH_UNDERPASS_CENTER_L
  const toWorld = (a: number, l: number): [number, number] => [placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l]
  const refPt = toWorld((aMin + aMax) * 0.5, centerL)
  const endPtL = toWorld((aMin + aMax) * 0.5, centerL - rampEndL - 4)
  const endPtR = toWorld((aMin + aMax) * 0.5, centerL + rampEndL + 4)
  const groundTop = (kitFlatY(placer.ground(endPtL[0], endPtL[1]), centerL - rampEndL - 4) + kitFlatY(placer.ground(endPtR[0], endPtR[1]), centerL + rampEndL + 4)) * 0.5
  const railY = Math.max(placer.ground(refPt[0], refPt[1]).high + 0.35, groundTop + 0.35)
  const deckTop = railY - 0.55
  const deckBot = railY - 1.25
  const floorY = (l: number) => groundTop + (denver20thUnderpassDrop((aMin + aMax) * 0.5, l) ?? 0)

  const emitWallQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    n: [number, number, number],
    col: [number, number, number]
  ) => {
    const i0 = pushSkirtVert(acc, p0[0], p0[1], p0[2], n[0], n[1], n[2], col)
    const i1 = pushSkirtVert(acc, p1[0], p1[1], p1[2], n[0], n[1], n[2], col)
    const i2 = pushSkirtVert(acc, p2[0], p2[1], p2[2], n[0], n[1], n[2], col)
    const i3 = pushSkirtVert(acc, p3[0], p3[1], p3[2], n[0], n[1], n[2], col)
    orientTri(acc, i0, i1, i2, n)
    orientTri(acc, i0, i2, i3, n)
  }

  // Depressed concrete/asphalt trench floor (shoulders + median between road 2529 & road 3458)
  // built as 3 continuous piecewise-linear quads (left ramp, flat trough, right ramp) sunk 0.14 m
  // below road surface to eliminate transverse ladder seams and z-fighting.
  const lSpans: readonly [number, number][] = [
    [centerL - rampEndL, centerL - troughL],
    [centerL - troughL, centerL + troughL],
    [centerL + troughL, centerL + rampEndL]
  ]
  for (const [l0, l1] of lSpans) {
    const f0 = floorY(l0) - 0.14, f1 = floorY(l1) - 0.14
    const p00 = toWorld(aMin, l0), p10 = toWorld(aMax, l0)
    const p11 = toWorld(aMax, l1), p01 = toWorld(aMin, l1)
    emitWallQuad([p00[0], f0, p00[1]], [p10[0], f0, p10[1]], [p11[0], f1, p11[1]], [p01[0], f1, p01[1]], [0, 1, 0], floorCol)
  }
  const capLMin = centerL - rampEndL - DENVER_20TH_TERRAIN_MARGIN_L_M - 16
  const capLMax = centerL + rampEndL + DENVER_20TH_TERRAIN_MARGIN_L_M + 16
  const capMarginA = DENVER_20TH_TERRAIN_MARGIN_A_M + 16
  const capY = groundTop - 0.03
  for (const [ca0, ca1] of [[aMin - capMarginA, aMin - 0.05], [aMax + 0.05, aMax + capMarginA]] as const) {
    const c00 = toWorld(ca0, capLMin), c10 = toWorld(ca1, capLMin)
    const c11 = toWorld(ca1, capLMax), c01 = toWorld(ca0, capLMax)
    emitWallQuad([c00[0], capY, c00[1]], [c10[0], capY, c10[1]], [c11[0], capY, c11[1]], [c01[0], capY, c01[1]], [0, 1, 0], vergeCol)
  }

  // Continuous sloped retaining walls along both trench sides (3 clean spans, facing inward)
  for (const [a, inward] of [[aMin, 1], [aMax, -1]] as const) {
    const nx = placer.fx * inward, nz = placer.fz * inward
    const tx = placer.lx, tz = placer.lz
    const top = groundTop + 0.18
    for (const [l0, l1] of lSpans) {
      const [x0, z0] = toWorld(a, l0)
      const [x1, z1] = toWorld(a, l1)
      const f0 = floorY(l0) - 0.5, f1 = floorY(l1) - 0.5
      emitWallQuad([x0, f0, z0], [x1, f1, z1], [x1, top, z1], [x0, top, z0], [nx, 0, nz], wallCol)
    }
    const [cx, cz] = toWorld(a - inward * 0.25, centerL)
    box(acc, cx, cz, tx, tz, rampEndL + 0.02, 0.28, groundTop - 0.25, top + 0.04, copingCol, EDGE_STONE_CODE)
  }

  // Solid concrete railway bridge deck slab spanning cleanly across the depressed 20th St trough (centered on tracks at centerL)
  const [dx, dz] = toWorld((aMin + aMax) * 0.5, centerL)
  const halfA = (aMax - aMin) * 0.5 + 0.45
  box(acc, dx, dz, placer.fx, placer.fz, halfA, troughL, deckBot, deckTop, deckCol, SURF_PLAIN)
  const s00 = toWorld(aMin - 0.3, centerL - troughL), s10 = toWorld(aMax + 0.3, centerL - troughL)
  const s11 = toWorld(aMax + 0.3, centerL + troughL), s01 = toWorld(aMin - 0.3, centerL + troughL)
  emitWallQuad(
    [s00[0], deckBot - 0.02, s00[1]],
    [s10[0], deckBot - 0.02, s10[1]],
    [s11[0], deckBot - 0.02, s11[1]],
    [s01[0], deckBot - 0.02, s01[1]],
    [0, -1, 0],
    soffitCol
  )
  for (const [lEnd, faceSign] of [[centerL - troughL, -1], [centerL + troughL, 1]] as const) {
    const [fx, fz] = toWorld((aMin + aMax) * 0.5, lEnd + faceSign * 0.25)
    box(acc, fx, fz, placer.fx, placer.fz, halfA, 0.3, deckBot - 0.08, railY + 0.15, copingCol, EDGE_STONE_CODE)
  }
}

  const laid = layOnDecks(mapped, paths, placer)
  const lowerSegs = new Map<string, { ax: number; az: number; bx: number; bz: number; tx: number; tz: number; half: number; y: number }[]>()
  const lrCell = 20
  for (let ei = 0; ei < rg.edges.length; ei++) {
    const dec = edgeDecs[ei]
    if (dec.cls > 6 || dec.bridge || dec.layer !== 0 || elev.edgeIsBridge[ei] || elev.edgeDyAt[ei] || decks?.dropped.has(ei)) continue
    const pts = edgePts[ei]
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1]
      const ax = placer.fx * a[0] + placer.lx * a[1], az = placer.fz * a[0] + placer.lz * a[1]
      const bx = placer.fx * b[0] + placer.lx * b[1], bz = placer.fz * b[0] + placer.lz * b[1]
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz)
      if (len < 0.5) continue
      const y = kitFlatY(placer.ground((ax + bx) * 0.5, (az + bz) * 0.5), placer.track((ax + bx) * 0.5, (az + bz) * 0.5)[1]) + roadLiftM(dec.cls)
      const seg = { ax, az, bx, bz, tx: dx / len, tz: dz / len, half: dec.halfWidthM, y }
      const pad = dec.halfWidthM + 4
      const x0 = Math.floor((Math.min(ax, bx) - pad) / lrCell), x1 = Math.floor((Math.max(ax, bx) + pad) / lrCell)
      const z0 = Math.floor((Math.min(az, bz) - pad) / lrCell), z1 = Math.floor((Math.max(az, bz) + pad) / lrCell)
      for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
        const k = `${gx},${gz}`
        let list = lowerSegs.get(k)
        if (!list) lowerSegs.set(k, (list = []))
        list.push(seg)
      }
    }
  }
  const lowerRoadAt = (x: number, z: number, half: number) => {
    const list = lowerSegs.get(`${Math.floor(x / lrCell)},${Math.floor(z / lrCell)}`)
    if (!list) return null
    let best: { cx: number; cz: number; tx: number; tz: number; half: number; y: number; dist: number } | null = null
    for (const s of list) {
      const dx = s.bx - s.ax, dz = s.bz - s.az, len2 = dx * dx + dz * dz || 1
      const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / len2))
      const cx = s.ax + dx * t, cz = s.az + dz * t
      const dist = Math.hypot(x - cx, z - cz)
      if (dist <= s.half + half + 0.35 && (!best || dist < best.dist)) {
        best = { cx, cz, tx: s.tx, tz: s.tz, half: s.half, y: s.y, dist }
      }
    }
    return best
  }
  yield* layMappedDecks(mapped, kit, placer, ex, acc)
  // The raised West 3rd approach is itself a deck, so the ground-road
  // lookup misses it. Keep the Shoreway supports outside both kerbs.
  const pierExcludeBoxes = kit.id === 'cleveland'
    ? [...(opts?.pierExcludeBoxes ?? []), { along0: -360, along1: -344, left0: -96, left1: -62 }]
    : opts?.pierExcludeBoxes
  yield* ribbons(placer, ex, acc, laid, maxDistM, ROAD_STEP_NEAR_M, { corridorStep: ROAD_STEP_CORRIDOR_M, skirts: true, rampSides: opts?.rampSides, overTrack, pierBlocked: mappedTrack, lowerRoadAt, inYard, parapets, supports, endSections, endFrames, endWidths, endLifts, endCuts:rg.surfaceSurvey?.cutSections, sourceSections:rg.surfaceSurvey?.roadSections, levelCrossings, pierExcludeBoxes })

  const detours = trackDetours(edgePts, edgeDecs, junctionPolys, elev, decks?.junctionFloor, placer, ex)
  emitTurnHeads(detours.heads, placer, acc, Math.min(maxDistM, ROAD_NEAR_MAX_M))
  yield* ribbons(placer, ex, acc, detours.links, maxDistM, ROAD_STEP_NEAR_M, { corridorStep: ROAD_STEP_CORRIDOR_M, skirts: true, overTrack, pierBlocked: mappedTrack, inYard })

  // Shared Ring A concrete sidewalk/curb aprons & stubbed loading turnarounds for ground-level cls:9 service roads.
  if (!kit.frontageSections?.length) {
    const allEndpoints: [number, number][] = []
    const junctionConnectedEnds = new Set<string>()
    const serviceApronPaths: ServiceApronPath[] = []
    for (let ei = 0; ei < rg.edges.length; ei++) {
      const pts = edgePts[ei]
      if (pts.length < 2 || decks?.dropped.has(ei) || absorbedRoads.has(ei)) continue
      allEndpoints.push(pts[0], pts[pts.length - 1])
      if ((elev.edgeEndJunc[ei]?.[0] ?? -1) >= 0) junctionConnectedEnds.add(`${Math.round(pts[0][0] * 10)},${Math.round(pts[0][1] * 10)}`)
      if ((elev.edgeEndJunc[ei]?.[1] ?? -1) >= 0) junctionConnectedEnds.add(`${Math.round(pts[pts.length - 1][0] * 10)},${Math.round(pts[pts.length - 1][1] * 10)}`)
      const dec = edgeDecs[ei]
      if (
        dec.cls === SERVICE_ROAD_CLS &&
        !elev.edgeIsBridge[ei] &&
        !elev.edgeDyAt[ei] &&
        !decks?.floorAt.has(ei) &&
        !mapped.some((d) => pts.some(([a, l]) => d.contains(a, l)))
      ) {
        const height=surfaces.edges.get(ei)
        serviceApronPaths.push({ pts, half: dec.halfWidthM, ...(height?{surface:(a:number,l:number)=>{
          let distance=Infinity,along=0,at=0
          for(let i=1;i<pts.length;i++) {
            const p=pts[i-1],q=pts[i],da=q[0]-p[0],dl=q[1]-p[1],length=Math.hypot(da,dl),t=Math.max(0,Math.min(1,((a-p[0])*da+(l-p[1])*dl)/(length*length||1))),d=Math.hypot(a-p[0]-da*t,l-p[1]-dl*t)
            if(d<distance) {distance=d;at=along+length*t}
            along+=length
          }
          return height(at,along)+.02
        }}:{}) })
      }
    }
    const inServiceBuilding = buildServiceBuildingGuard(kit)
    yield* emitRingAServiceAprons(serviceApronPaths, allEndpoints, placer, ex, water, inYard, acc, opts?.skipServiceAprons, inServiceBuilding, junctionConnectedEnds)
  }

  // 3. Unified non-overlapping CCW junction fill polygons (plain asphalt, zero centreline dashes).
  const surveyedBridgeJunctions = new Set([...surfaces.bridges].flatMap(ei => elev.edgeEndJunc[ei] ?? []))
  const retainedJunctions = new Set<number>()
  if (maumee) for (const edge of maumee) for (const j of elev.edgeEndJunc[edge]) {
    if (j >= 0 && elev.junctionDy[j] > 0) {
      surveyedBridgeJunctions.add(j)
      retainedJunctions.add(j)
    }
  }
  const junctionBoundaries = new Map<number,RoadBoundary[]>()
  for(const [edge,sections] of endSections??[]) for(const end of [0,1]) {
    const ji=elev.edgeEndJunc[edge]?.[end],point=edgePts[edge]?.[end?edgePts[edge].length-1:0]
    if(ji===undefined||ji<0||!point||!sections.length) continue
    const x=placer.fx*point[0]+placer.lx*point[1],z=placer.fz*point[0]+placer.lz*point[1]
    const closest=sections.reduce((a,b)=>Math.hypot(a.x-x,a.z-z)<Math.hypot(b.x-x,b.z-z)?a:b)
    if(Math.hypot(closest.x-x,closest.z-z)>.2) continue
    const arms=junctionBoundaries.get(ji)??[];arms.push(closest);junctionBoundaries.set(ji,arms)
  }
  // The fork over the yard meets three independently graded decks.
  // Match the actual ribbon corners instead of levelling the intersection
  // to the highest rail, and seat the ends on concrete diaphragms.
  const junctionHeights = motorway ? new Map(surfaces.junctions) : surfaces.junctions
  if (motorway) for (const [j, arms] of junctionBoundaries) {
    if (rg.junctions[j][0] !== 0 || elev.junctionDy[j] < 7) continue
    junctionHeights.set(j, elev.junctionDy[j])
    // Continue the parapet around the outside of the merge. Each arm
    // occupies a full edge of the setback polygon and must stay open.
    const ring = junctionPolys[j].map(([a, l]) => junctionBoundaryPoint(
      placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l, arms))
    const heights = junctionRingHeights(ring, arms, elev.junctionDy[j] + roadLiftM(0))
    for (const [k, a] of ring.entries()) {
      const m = (k + 1) % ring.length, b = ring[m]
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz)
      const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2
      if (len < 1 || arms.some(({ left, right }) =>
        pointToSegDist2D(x, z, left[0], left[2], right[0], right[2]) < 1)) continue
      emitPierBox(acc, x, z, dx / len, dz / len, len / 2, Math.min(heights[k], heights[m]) - 0.1,
        (heights[k] + heights[m]) / 2 + BRIDGE_PARAPET_H_M, rgb(BRIDGE_CONCRETE_COLOUR), true, false, 0.14)
    }
    for (const { left: a, right: b } of arms) {
      const dx = b[0] - a[0], dz = b[2] - a[2], width = Math.hypot(dx, dz)
      if (width < 1) continue
      const y = Math.min(a[1], b[1])
      emitPierBox(acc, (a[0] + b[0]) / 2, (a[2] + b[2]) / 2, dx / width, dz / width,
        width / 2, y - 1.05, y - 0.12, rgb(BRIDGE_CONCRETE_COLOUR), true, true, 0.65)
    }
  }
  emitJunctionPolygons(rg, junctionPolys, elev.junctionDy, placer, ex, acc, maxDistM, decks?.junctionFloor, mappedTrack, junctionHeights, surveyedBridgeJunctions, supports, junctionBoundaries, levelCrossings, retainedJunctions)
  yield

  openRoadParapets(acc, parapets ?? [], ROAD_MARK_CODE)

  // 4. Exact setback & mid-block crossings from roadGraph.crossings.
  yield* ribbons(placer, ex, acc, roadGraphCrossingPaths(rg, maxDistM, kit.id), maxDistM, ROAD_STEP_NEAR_M, { inYard })

  // 5. Subtle tunnel portal headwalls / recessed mouths, plus continuous connectors across flat-grade portal pairs.
  const flatConnectors = flatPortalConnectorPaths(rg, placer, maxDistM)
  yield* ribbons(placer, ex, acc, flatConnectors, maxDistM, ROAD_STEP_NEAR_M, { inYard })
  emitFlatPortalCrossings(flatConnectors, kit, placer, ex, acc)
  emitTunnelPortals(rg, placer, ex, acc, maxDistM)
  if (kit.id === 'denver-union') {
    emitDenver20thUnderpassStructure(placer, acc)
    // Ground walks beyond Ring A, in station metres. The viaducts
    // overhead must not clip the path or lift it to the traffic lanes.
    const walks: [number, number][][] = [
      // 326054647 under West 22nd and Park Avenue.
      [[709, -191.3], [722.4, -191.2], [778.9, -189.9], [1040.8, -193.3], [1176.7, -186.3], [1295.8, -190], [1308.2, -187.8], [1333.5, -191.3]],
      // South Platte bank by the ramps. 385389311, 1582122212, 325495521 and 325604280.
      [[1254.9, 621.1], [1280.4, 594.7]],
      [[1277, 645.7], [1274.1, 636.1], [1275.6, 631.5], [1285.5, 622.1], [1295.4, 615.3], [1296, 614.3],
        [1421.1, 730.7], [1421.3, 735.8], [1428.2, 736.4], [1514.9, 818.2], [1527.8, 840.6], [1521, 877.5]],
      [[1453.8, 702.5], [1456.9, 710.8], [1467.5, 721.7], [1541.7, 805.1], [1568.2, 831], [1570.9, 839.7],
        [1568.8, 855.5], [1573.9, 860.1], [1603.2, 870.4], [1624.4, 882.8], [1638.4, 886.3]]
    ]
    const bands = [{ half: 1.1, lift: FOOTWAY_LIFT_M, colour: rgb(SERVICE_CURB_TOP_COLOUR) }]
    yield* ribbons(placer, ex, acc, walks.map(pts => ({ pts, bands })), maxDistM, 6, { skirts: true })
  }
  if (kit.id === 'oreway') {
    // Unpaved approach skirting the camp, then the yard lane to the service shed.
    const pts: [number, number][] = [[-143, -310], [-144, -175], [-135, -121], [-112, -95],
      [-112, -39], [-100, -21], [-73, OREWAY_LANE_LEFT_M], [-10, OREWAY_LANE_LEFT_M], [20, OREWAY_LANE_LEFT_M], [35, -25]]
    const bands = [
      { half: 3, colour: rgb(0x746959), lift: FOOTWAY_LIFT_M },
      { half: 2.25, colour: rgb(0xa49a85), lift: FOOTWAY_LIFT_M + 0.025 }
    ]
    // The generic yard exclusion extends across the service lane. Its inner
    // edge stays 14.5 m from the main line, beyond the mapped boarding track.
    yield* ribbons(placer, ex, acc, [{ pts, bands, noBallastCut: true }], maxDistM, 5, { skirts: true })
  }
  if (kit.id === 'emeril-junction') {
    // Approximate the forest approach from the east. Stop on the yard side
    // of the island so the access lane never crosses an active track.
    const pts: [number, number][] = [[160, -160], [133, -142], [84, -125], [21, -102], [-20, -77],
      [-47, -46], [-54, -31], [-54, EMERIL_LANE_LEFT_M]]
    const lane: [number, number][] = [[-109, -24], [-96, EMERIL_LANE_LEFT_M], [25, EMERIL_LANE_LEFT_M], [34, -26]]
    const bands = [{ half: 3, colour: rgb(0x827563), lift: FOOTWAY_LIFT_M },
      { half: 2.25, colour: rgb(0xab9e88), lift: FOOTWAY_LIFT_M + .025 }]
    yield* ribbons(placer, ex, acc, [pts, lane].map(pts => ({ pts, bands, noBallastCut: true })), maxDistM, 5, { skirts: true })
  }
  if (kit.id === 'kuujjuaq') {
    // Proposed gravel spur from the last mapped street end to the west platform.
    const pts: [number, number][] = [[-4.5, 207.3], [-15, 188], [-22, 152], [-17, 112], [-24, 78],
      [-34, 50], [-35, 32], [-30, 23], [-19, 19], [21, 19], [29, 22], [32, 30], [26, 36], [15, 36], [6, 29], [3, 19]]
    const bands = [{ half: 3.6, colour: rgb(0x73685a), lift: FOOTWAY_LIFT_M },
      { half: 2.9, colour: rgb(0xae9f89), lift: FOOTWAY_LIFT_M + .025 }]
    yield* ribbons(placer, ex, acc, [{ pts, bands, noBallastCut: true }], maxDistM, 5, { skirts: true })
  }
  if (kit.id === 'kangirsuk') {
    // Gravel station access lane connecting mapped village street (54.7, -222.4) to the halt forecourt loop.
    const pts: [number, number][] = [[54.7, -222.4], [44, -165], [32, -110], [24, -64], [20, -34],
      [12, -23], [-28, -23], [-36, -30], [-28, -39], [-12, -39], [2, -30], [8, -23]]
    const bands = [{ half: 3.6, colour: rgb(0x73685a), lift: FOOTWAY_LIFT_M },
      { half: 2.9, colour: rgb(0xae9f89), lift: FOOTWAY_LIFT_M + .025 }]
    yield* ribbons(placer, ex, acc, [{ pts, bands, noBallastCut: true }], maxDistM, 5, { skirts: true })
  }
  if (kit.id === 'quaqtaq-portal') {
    // Compacted-gravel portal service access road and turnaround apron on the west (village-facing) rock shelf.
    const pts: [number, number][] = [[-310, 145], [-220, 105], [-135, 65], [-65, 36], [-28, 22],
      [26, 22], [35, 30], [26, 39], [10, 39], [-4, 28], [-12, 22]]
    const bands = [{ half: 3.6, colour: rgb(0x73685a), lift: FOOTWAY_LIFT_M },
      { half: 2.9, colour: rgb(0xae9f89), lift: FOOTWAY_LIFT_M + .025 }]
    yield* ribbons(placer, ex, acc, [{ pts, bands, noBallastCut: true }], maxDistM, 5, { skirts: true })
  }
  if (kit.id === 'kimmirut') {
    // Gravel harbour-view forecourt and landing access road on the west rock shelf facing Glasgow Inlet.
    const pts: [number, number][] = [[-160, 72], [-105, 48], [-56, 30], [-26, 22],
      [26, 22], [34, 30], [24, 38], [8, 38], [-6, 28], [-14, 22]]
    const bands = [{ half: 3.6, colour: rgb(0x73685a), lift: FOOTWAY_LIFT_M },
      { half: 2.9, colour: rgb(0xae9f89), lift: FOOTWAY_LIFT_M + .025 }]
    yield* ribbons(placer, ex, acc, [{ pts, bands, noBallastCut: true }], maxDistM, 5, { skirts: true })
  }
  if (kit.id === 'schefferville') {
    // Gravel drop-off apron from Chemin de la Gare to the hall's landside door.
    const pts: [number, number][] = [[120, -70.2], [139, -61], [164, -57], [184, -59], [205, -69.2]]
    const bands = [{ half: 3.7, colour: rgb(0x827563), lift: FOOTWAY_LIFT_M },
      { half: 2.9, colour: rgb(0xab9e88), lift: FOOTWAY_LIFT_M + .025 }]
    yield* ribbons(placer, ex, acc, [{ pts, bands, noBallastCut: true }], maxDistM, 5, { skirts: true })
  }
  if (kit.id === 'menihek') {
    // Approximate the gravel lane east of the two tracks from the aerial.
    const pts: [number, number][] = [[-360, -49], [-180, -48], [-96, -45], [-48, -47], [60, -43], [102, -33], [116, -18]]
    const bands = [{ half: 3, colour: rgb(0x827563), lift: FOOTWAY_LIFT_M },
      { half: 2.25, colour: rgb(0xab9e88), lift: FOOTWAY_LIFT_M + .025 }]
    yield* ribbons(placer, ex, acc, [{ pts, bands, noBallastCut: true }], maxDistM, 5, { skirts: true })
  }
  if (kit.id === 'paamiut') {
    // Lead from the rotated forecourt on the shared elevated kit to the
    // surveyed Paamiut connector into Qipoqqaq Aqq. (OSM way/182082469).
    const pts: [number, number][] = [
      [-118, -40.1], [-111, -47], [-95, -48], [-62, -48], [-42, -45],
      ...buildPaamiutAccessRoadLocal()
    ]
    const bands = [
      { half: 4.0, colour: rgb(0x52565a), lift: FOOTWAY_LIFT_M },
      { half: 3.1, colour: rgb(0x3f4348), lift: FOOTWAY_LIFT_M + 0.025 }
    ]
    yield* ribbons(placer, ex, acc, [{ pts, bands, noBallastCut: true }], maxDistM, 5, { skirts: true })
  }
  if (kit.id === 'omaha') yield* omahaAccess(placer, ex, acc, maxDistM)
  yield* buildFootways(kit, placer, ex, acc, water, inYard)
  if (rg.paths) {
    const walks = rg.paths.map(({ points, halfM, deckM }): RibbonPath => ({
      pts: points, noBallastCut: true,
      bands: [{ half: halfM, colour: rgb(SERVICE_CURB_TOP_COLOUR), lift: FOOTWAY_LIFT_M, oneway: false }],
      ...(deckM === undefined ? {} : { isBridge: true, isRailBridge: true, heightAt: () => deckM })
    }))
    yield* ribbons(placer, ex, acc, walks, maxDistM, 2, { skirts: true, pierBlocked: mappedTrack })
  }
  for (const {support:p,colour} of roadSupportLayout(acc, supports ?? [], ROAD_MARK_CODE, mappedTrack)) {
    emitBridgePier(acc,p.x,p.z,p.ux,p.uz,p.half,p.foot,p.head,colour)
    // The bearing wedge meets the actual downward triangles across its
    // complete footprint, including a grade change through the column top.
    for (const poly of p.bearing ?? []) {
      const ids=poly.map(([x,y,z])=>pushSkirtVert(acc,x,y,z,0,1,0,colour))
      for(let i=1;i+1<ids.length;i++) upTri(acc,ids[0],ids[i],ids[i+1])
      for(let i=0;i<poly.length;i++) {
        const a=poly[i],b=poly[(i+1)%poly.length],mx=(a[0]+b[0])*.5-p.x,mz=(a[2]+b[2])*.5-p.z
        if(Math.max(a[1],b[1])-p.head<1e-7) continue
        const u=mx*p.ux+mz*p.uz,v=-mx*p.uz+mz*p.ux
        if(Math.abs(Math.abs(u)-p.half)>1e-5&&Math.abs(Math.abs(v)-p.half)>1e-5) continue
        const length=Math.hypot(mx,mz)||1,n:[number,number,number]=[mx/length,0,mz/length]
        const verts=[[a[0],p.head,a[2]],[b[0],p.head,b[2]],b,a].map(([x,y,z])=>pushSkirtVert(acc,x,y,z,...n,colour))
        orientTri(acc,verts[0],verts[1],verts[2],n);orientTri(acc,verts[0],verts[2],verts[3],n)
      }
    }
  }
  if (import.meta.env.SSR && kit.frontageSections?.length) {
    inlayFrontages(kit, placer, ex, acc, (poly, reserve) => {
      const [cx, cz] = centroid(poly.map(([x, z]) => [x, z]))
      return placedBlocked(placer, poly.map(p => p[0]), poly.map(p => p[1]), cx, cz, reserve)
    })
  }
}

export interface StreetProps {
  /** [x, y, z, yaw] per instance, kit-local metres. */
  lamps: number[]
  cars: number[]
  bollards: number[]
  signals: number[]
  signalMasts?: number[]
}

const LAMP_STEP_M = 32
const CAR_STEP_M = 6.4
const PROPS_MAX_DIST_M = 800
const PROP_CLASS_LAMP_MAX = 7
const CAR_CLASSES = new Set([3, 4, 5, 6])
const MAX_CARS = 380
const MAX_LAMPS = 600
const MAX_BOLLARDS = 200
const MAX_SIGNALS = 700
const SIGNAL_MAX_DIST_M = 2_000
const SIGNAL_CELL_M = 25

const PROP_CELL_M = 20

/** Street lamps along drivable streets, parked cars along residential kerbs, bollards at pedestrian-street ends (by rule; OSM tags none of these in the kit). */
export function* buildStreetProps(kit: StationKitData, placer: KitPlacer, ex: KitExclusion, out: StreetProps, opts?: BuildStreetPropsOptions): Generator<void, void, void> {
  const clear = (x: number, z: number, w: number) => {
    const [ga, gl] = placer.track(x, z)
    return !ex.ballast.some((b) => ga > b.along0 - 4 && ga < b.along1 + 4 && gl - w < b.left1 + 3 && gl + w > b.left0 - 3)
  }
  const bollard = (a: number, l: number, lift: number) => {
    const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
    if (clear(x, z, 0.5)) out.bollards.push(x, kitFlatY(placer.ground(x, z), placer.track(x, z)[1]) + lift, z, 0)
  }
  if (kit.id === 'skjoldungen-halt' || kit.id === 'tasiilaq') {
    // Guard both shoulders of the forecourt drive beyond the apron.
    for (const a of [-73.6, -66.4]) bollard(a, 41, FOOTWAY_LIFT_M)
  } else if (kit.id === 'nuuk-greenland' || kit.id === 'sisimiut' || kit.id === 'kangerlussuaq' || kit.id === 'maniitsoq' || kit.id === 'paamiut' || kit.id === 'qaqortoq' || kit.id === 'prins-christian-sund') {
    // Instanced Greenland forecourt bollards & Nordic approach poles (preserves EXT_mesh_gpu_instancing with zero extra draw calls).
    const side = kit.id === 'nuuk-greenland' || kit.id === 'paamiut' || kit.id === 'qaqortoq' || kit.id === 'prins-christian-sund' ? -22 : 22
    for (const a of [-114, -102, -90, -78]) bollard(a, side, FOOTWAY_LIFT_M)
    for (const a of [-130, -96, -62]) {
      const x = placer.fx * a + placer.lx * (side * 1.3), z = placer.fz * a + placer.lz * (side * 1.3)
      if (clear(x, z, 1)) out.lamps.push(x, kitFlatY(placer.ground(x, z), placer.track(x, z)[1]) + FOOTWAY_LIFT_M, z, Math.atan2(placer.fx, placer.fz))
    }
  } else if (kit.id === 'reykjavik' || kit.id === 'hofn' || kit.id === 'torshavn' || kit.id === 'lerwick' || kit.id === 'thurso') {
    // Protective instanced forecourt bollards on the town-facing apron (also satisfies EXT_mesh_gpu_instancing).
    const side = kit.id === 'lerwick' ? 18 : -18
    for (const a of [-16, -8, 8, 16]) bollard(a, side, FOOTWAY_LIFT_M)
  } else if (kit.id === 'oreway') {
    // Guard the maintenance shed step (along 7–8.7 m) on the outer gravel
    // shoulder. This yard lane has no OSM street edges to seed furniture.
    for (const a of [6.5, 9.2]) bollard(a, OREWAY_LANE_LEFT_M - 2.65, FOOTWAY_LIFT_M)
  } else if (kit.id === 'quaqtaq-portal' || kit.id === 'kimmirut') {
    // Forecourt bollards and gravel-side lamps on the west (village/inlet-facing) apron.
    for (const a of [-22, -14, -6, 6, 14, 22]) bollard(a, 18.2, FOOTWAY_LIFT_M)
    for (const a of [-30, -10, 10, 30]) {
      const x = placer.fx * a + placer.lx * 26.2, z = placer.fz * a + placer.lz * 26.2
      if (clear(x, z, 1)) out.lamps.push(x, kitFlatY(placer.ground(x, z), placer.track(x, z)[1]) + FOOTWAY_LIFT_M, z, Math.atan2(placer.fx, placer.fz) + Math.PI)
    }
  } else if (kit.id === 'kangirsuk') {
    for (const a of [-22, -14, -6, 6, 14]) bollard(a, -18.8, FOOTWAY_LIFT_M)
    for (const a of [-28, -8, 12, 28]) {
      const x = placer.fx * a + placer.lx * -27.2, z = placer.fz * a + placer.lz * -27.2
      if (clear(x, z, 1)) out.lamps.push(x, kitFlatY(placer.ground(x, z), placer.track(x, z)[1]) + FOOTWAY_LIFT_M, z, Math.atan2(placer.fx, placer.fz))
    }
  } else if (kit.id === 'iqaluit') {
    // Protect the village-side walkway outside the wider Iqaluit hub yard.
    const left = Math.min(...ex.ballast.map(b => b.left0)) - 5
    for (const a of [-96, -92]) bollard(a, left, 0)
  } else if (kit.id === 'kuujjuaq') {
    for (const a of [-16, -10, -4, 8, 14, 20]) bollard(a, 15.1, FOOTWAY_LIFT_M)
    for (const a of [-26, -6, 14, 30]) {
      const x = placer.fx * a + placer.lx * 23.2, z = placer.fz * a + placer.lz * 23.2
      if (clear(x, z, 1)) out.lamps.push(x, kitFlatY(placer.ground(x, z), placer.track(x, z)[1]) + FOOTWAY_LIFT_M, z, Math.atan2(placer.fx, placer.fz) + Math.PI)
    }
  } else if (kit.id === 'schefferville') {
    for (const a of [154, 160, 166, 172]) bollard(a, -53.8, FOOTWAY_LIFT_M)
  } else if (kit.id === 'menihek') {
    for (const a of [-88, -80, -72, -64]) bollard(a, -48 - (a + 96) / 24, FOOTWAY_LIFT_M)
  } else if (kit.id === 'emeril-junction') {
    // Mark both shoulders where the forest access bends into the yard.
    for (const side of [-1, 1]) bollard(-50.5 + side * 2.4, -38.5 + side * 1.12, FOOTWAY_LIFT_M)
  }
  const rg = opts?.roadGraph ? prepareStationRoadGraph(opts.roadGraph,kit,placer) : null
  // Tree synthesis follows this pass in the bake. Keep its exact junctions
  // and widened edges available until the compact tree rows are emitted.
  if (rg) treeClearanceGraphs.set(kit, rg)
  else treeClearanceGraphs.delete(kit)
  const roadRows = rg ? rg.edges : kit.roads
  const decoded = roadRows.map(decodeKitRoad)
  const edgePts = roadRows.map((row, r) => outlineFromFlat(row, decoded[r].coordOffset, 0.1))
  const junctions = rg ? new Map<string, number[]>() : roadJunctions(kit)
  const jKey = (a: number, l: number) => `${Math.floor(a / PROP_CELL_M)},${Math.floor(l / PROP_CELL_M)}`
  const jGrid = new Map<string, { a: number; l: number; rows: number[]; maxHalf: number; poly?: [number, number][] }[]>()
  const GRID_CUTOFF_M = PROPS_MAX_DIST_M + 60
  if (rg) {
    for (const jRow of rg.junctions) {
      const poly = outlineFromFlat(jRow, 2, 0.1)
      if (poly.length < 3) continue
      const [ja, jl] = centroid(poly)
      if (Math.hypot(ja, jl) > GRID_CUTOFF_M) continue
      let rad = 0
      for (const [pa, pl] of poly) rad = Math.max(rad, Math.hypot(pa - ja, pl - jl))
      const ck = jKey(ja, jl)
      let list = jGrid.get(ck)
      if (!list) jGrid.set(ck, (list = []))
      list.push({ a: ja, l: jl, rows: [], maxHalf: rad, poly })
    }
  } else {
    for (const [key, rows] of junctions) {
      const [ja, jl] = key.split(',').map((v) => Number(v) / 10)
      if (Math.hypot(ja, jl) > GRID_CUTOFF_M) continue
      let maxHalf = 0
      for (const r of rows) maxHalf = Math.max(maxHalf, decoded[r].halfWidthM)
      const ck = jKey(ja, jl)
      let list = jGrid.get(ck)
      if (!list) jGrid.set(ck, (list = []))
      list.push({ a: ja, l: jl, rows, maxHalf })
    }
  }

  // Paired dual-carriageway median side (+1 suppresses +off side, -1 suppresses -off side).
  const medianSideByEdge = new Map<number, 1 | -1>()
  if (rg?.duals?.length) {
    const computeSide = (ei: number, ej: number) => {
      const ptsI = edgePts[ei], ptsJ = edgePts[ej]
      if (!ptsI || ptsI.length < 2 || !ptsJ || ptsJ.length < 2) return
      const midIdx = Math.floor((ptsI.length - 1) / 2)
      const p0 = ptsI[midIdx], p1 = ptsI[midIdx + 1]
      const ma = (p0[0] + p1[0]) * 0.5, ml = (p0[1] + p1[1]) * 0.5
      const segL = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1
      const ta = (p1[0] - p0[0]) / segL, tl = (p1[1] - p0[1]) / segL
      let bestD = Infinity, bestA = ptsJ[0][0], bestL = ptsJ[0][1]
      for (let k = 0; k + 1 < ptsJ.length; k++) {
        const qa = ptsJ[k][0], ql = ptsJ[k][1]
        const ux = ptsJ[k + 1][0] - qa, uy = ptsJ[k + 1][1] - ql
        const t = Math.max(0, Math.min(1, ((ma - qa) * ux + (ml - ql) * uy) / (ux * ux + uy * uy || 1)))
        const pa = qa + ux * t, pl = ql + uy * t
        const d = Math.hypot(ma - pa, ml - pl)
        if (d < bestD) { bestD = d; bestA = pa; bestL = pl }
      }
      const cross = ta * (bestL - ml) - tl * (bestA - ma)
      if (Math.abs(cross) > 0.1) medianSideByEdge.set(ei, cross > 0 ? 1 : -1)
    }
    for (const [edgeA, edgeB] of rg.duals) {
      computeSide(edgeA, edgeB)
      computeSide(edgeB, edgeA)
    }
  }

  const segGrid = new Map<string, [number, number, number, number, number, number][]>()
  roadRows.forEach((_row, r) => {
    const dec = decoded[r]
    const pts = edgePts[r]
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a0, l0] = pts[i]
      const [a1, l1] = pts[i + 1]
      if (Math.min(Math.hypot(a0, l0), Math.hypot(a1, l1)) > GRID_CUTOFF_M) continue
      const n = Math.max(1, Math.ceil(Math.hypot(a1 - a0, l1 - l0) / PROP_CELL_M))
      const seen = new Set<string>()
      for (let k = 0; k <= n; k++) {
        const ck = jKey(a0 + ((a1 - a0) * k) / n, l0 + ((l1 - l0) * k) / n)
        if (seen.has(ck)) continue
        seen.add(ck)
        let list = segGrid.get(ck)
        if (!list) segGrid.set(ck, (list = []))
        list.push([a0, l0, a1, l1, dec.halfWidthM, r])
      }
    }
  })
  const nearJunction = (a: number, l: number, selfRoad: number) => {
    const ca = Math.floor(a / PROP_CELL_M), cl = Math.floor(l / PROP_CELL_M)
    for (let da = -1; da <= 1; da++) {
      for (let dl = -1; dl <= 1; dl++) {
        for (const j of jGrid.get(`${ca + da},${cl + dl}`) ?? []) {
          if (j.poly && ringContains(j.poly, a, l)) return true
          let otherHalf = j.maxHalf
          if (!j.poly && j.rows.includes(selfRoad)) {
            otherHalf = 0
            for (const o of j.rows) if (o !== selfRoad) otherHalf = Math.max(otherHalf, decoded[o].halfWidthM)
          }
          const margin = j.poly ? 2.5 : ROAD_PROP_JUNCTION_MARGIN_M
          if (Math.hypot(a - j.a, l - j.l) < otherHalf + margin) return true
        }
      }
    }
    return false
  }
  const inOtherRoad = (a: number, l: number, selfRoad: number, margin: number) => {
    const ca = Math.floor(a / PROP_CELL_M), cl = Math.floor(l / PROP_CELL_M)
    for (let da = -1; da <= 1; da++) {
      for (let dl = -1; dl <= 1; dl++) {
        for (const seg of segGrid.get(`${ca + da},${cl + dl}`) ?? []) {
          if (seg[5] === selfRoad) continue
          const [a0, l0, a1, l1, half] = seg
          const ux = a1 - a0, uy = l1 - l0
          const t = Math.max(0, Math.min(1, ((a - a0) * ux + (l - l0) * uy) / (ux * ux + uy * uy || 1)))
          if (Math.hypot(a - a0 - ux * t, l - l0 - uy * t) < half + margin) return true
        }
      }
    }
    return false
  }
  const meetsTraffic = (row: number[], coordOffset: number, last: boolean, pts: [number, number][]) => {
    if (rg) {
      const p = last ? pts[pts.length - 1] : pts[0]
      const ca = Math.floor(p[0] / PROP_CELL_M), cl = Math.floor(p[1] / PROP_CELL_M)
      for (let da = -1; da <= 1; da++) for (let dl = -1; dl <= 1; dl++) {
        for (const j of jGrid.get(`${ca + da},${cl + dl}`) ?? []) {
          if (Math.hypot(p[0] - j.a, p[1] - j.l) <= j.maxHalf + 2.5) return true
        }
      }
      return false
    }
    return (junctions.get(last ? `${row[row.length - 2]},${row[row.length - 1]}` : `${row[coordOffset]},${row[coordOffset + 1]}`) ?? []).some((o) => decoded[o].cls < 8)
  }
  const junctionOtherHalf = (row: number[], coordOffset: number, last: boolean, selfRoad: number) => {
    if (rg) return 0
    let maxH = 0
    for (const o of junctions.get(last ? `${row[row.length - 2]},${row[row.length - 1]}` : `${row[coordOffset]},${row[coordOffset + 1]}`) ?? []) {
      if (o !== selfRoad) maxH = Math.max(maxH, decoded[o].halfWidthM)
    }
    return maxH
  }
  roadRows.forEach((row, r) => {
    const dec = decoded[r]
    const cls = dec.cls
    const half = dec.halfWidthM
    const lift = roadLiftM(cls)
    const pts = edgePts[r]
    const medianSide = dec.pairedDual ? (medianSideByEdge.get(r) ?? 0) : 0
    const isElevated = dec.bridge || dec.layer > 0
    let carry = hash(r * 1.7) * LAMP_STEP_M
    let carCarry = hash(r * 2.3) * CAR_STEP_M
    let side = 1
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a0, l0] = pts[i]
      const [a1, l1] = pts[i + 1]
      const len = Math.hypot(a1 - a0, l1 - l0)
      if (len < 0.5 || Math.hypot(a0, l0) > PROPS_MAX_DIST_M) { carry = 0; continue }
      const ta = (a1 - a0) / len, tl = (l1 - l0) / len
      const place = (d: number, off: number, list: number[], flip: boolean, margin: number) => {
        if (medianSide !== 0 && Math.sign(off) === medianSide) return
        const a = a0 + ta * d - tl * off, l = l0 + tl * d + ta * off
        if (Math.hypot(a, l) > PROPS_MAX_DIST_M || nearJunction(a, l, r) || inOtherRoad(a, l, r, margin)) return
        const x = placer.fx * a + placer.lx * l
        const z = placer.fz * a + placer.lz * l
        if (!clear(x, z, 1)) return
        const fx = placer.fx * ta + placer.lx * tl, fz = placer.fz * ta + placer.lz * tl
        const rise = kit.id === 'cleveland' ? lakefrontPropRise(a, l) : 0
        const y = kitFlatY(placer.ground(x, z), placer.track(x, z)[1]) + lift + rise
        if (list === out.lamps && opts?.poleBlocked?.(Math.fround(x), Math.fround(z), Math.fround(y))) return
        list.push(x, y, z, Math.atan2(fx, fz) + (flip ? Math.PI : 0))
      }
      if (cls <= PROP_CLASS_LAMP_MAX && cls !== 8 && !isElevated) {
        for (let d = carry; d < len && out.lamps.length < MAX_LAMPS * 4; d += LAMP_STEP_M) {
          const both = half >= 5 && medianSide === 0
          if (medianSide !== 0) {
            const outerSign = -medianSide
            // Local +x is the luminaire arm (road side); +left kerb needs Math.PI rotation so +x faces back toward the road.
            place(d, outerSign * (half + 0.9), out.lamps, outerSign > 0, 0.4)
          } else {
            if (both || side > 0) place(d, half + 0.9, out.lamps, true, 0.4)
            if (both || side < 0) place(d, -(half + 0.9), out.lamps, false, 0.4)
            side = -side
          }
        }
        carry = (((carry - len) % LAMP_STEP_M) + LAMP_STEP_M) % LAMP_STEP_M
      }
      if (!POLAR_NUNAVIK_STATIONS.has(kit.id) && CAR_CLASSES.has(cls) && half >= (cls === 3 ? 4.2 : 2.9) && !isElevated) {
        const step = cls === 3 ? CAR_STEP_M * 1.9 : CAR_STEP_M
        const skipProb = cls === 3 ? 0.56 : 0.45
        const kerbInset = cls === 3 ? 1.18 : 1.05
        for (let d = carCarry + 4.5; d < len - 4.5 && out.cars.length < MAX_CARS * 4; d += step) {
          const h = hash(r * 31.1 + i * 7.3 + d * 0.37)
          if (h < skipProb) continue
          const carSign = medianSide !== 0 ? -medianSide : (h > 0.72 ? -1 : 1)
          place(d, carSign * (half - kerbInset), out.cars, h > 0.86, 0.15)
        }
        carCarry = 0
      }
    }
    if (cls === 8 && pts.length >= 2) {
      for (const [e, n] of [[0, 1], [pts.length - 1, pts.length - 2]]) {
        if (Math.hypot(pts[e][0], pts[e][1]) > PROPS_MAX_DIST_M || out.bollards.length >= MAX_BOLLARDS * 4 || !meetsTraffic(row, dec.coordOffset, e > 0, pts)) continue
        const da = pts[n][0] - pts[e][0], dl = pts[n][1] - pts[e][1]
        const len = Math.hypot(da, dl) || 1
        const setback = rg ? 2.5 : junctionOtherHalf(row, dec.coordOffset, e > 0, r) + ROAD_PROP_JUNCTION_MARGIN_M + 0.5
        if (len < setback + 0.5) continue
        for (let k = -1.5; k <= 1.5; k += 1) {
          const a = pts[e][0] + (da / len) * setback - (dl / len) * k * 1.4
          const l = pts[e][1] + (dl / len) * setback + (da / len) * k * 1.4
          if (nearJunction(a, l, r) || inOtherRoad(a, l, r, 0.25)) continue
          bollard(a, l, lift)
        }
      }
    }
  })
  yield
  const crossings = rg ? roadGraphCrossingPaths(rg, SIGNAL_MAX_DIST_M, kit.id) : crossingPaths(kit, junctions)
  yield* placeSignals(kit, placer, clear, out, roadRows, rg, junctions, crossings, opts?.poleBlocked)
}

const SIGNAL_ROAD_CLEAR_M = 0.45
const SIGNAL_CROSSWALK_CLEAR_M = 0.45
const SIGNAL_MIN_SPACING_M = 5.0
const SIGNAL_MIN_APPROACH_LEN_M = 5.0
const SIGNAL_DRIVABLE_CLS_MAX = 6
const SIGNAL_DRIVABLE_MIN_HALF_M = 2.2

function pointToSegDist2D(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const ux = bx - ax, uy = by - ay
  const l2 = ux * ux + uy * uy
  const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((px - ax) * ux + (py - ay) * uy) / l2)) : 0
  return Math.hypot(px - ax - ux * t, py - ay - uy * t)
}

function pointToPolyEdgeDist2D(px: number, py: number, poly: [number, number][]): number {
  let best = Infinity
  for (let i = 0, n = poly.length; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n]
    const d = pointToSegDist2D(px, py, a[0], a[1], b[0], b[1])
    if (d < best) best = d
  }
  return best
}

function samplePolylineFromEnd(pts: [number, number][], distM: number, fromEnd: boolean): { a: number; l: number; outA: number; outL: number } {
  const n = pts.length
  let rem = Math.max(0, distM)
  if (!fromEnd) {
    for (let i = 0; i + 1 < n; i++) {
      const [a0, l0] = pts[i], [a1, l1] = pts[i + 1]
      const seg = Math.hypot(a1 - a0, l1 - l0)
      if (seg < 1e-6) continue
      if (rem <= seg || i === n - 2) {
        const t = Math.min(1, rem / seg)
        return { a: a0 + (a1 - a0) * t, l: l0 + (l1 - l0) * t, outA: (a1 - a0) / seg, outL: (l1 - l0) / seg }
      }
      rem -= seg
    }
    const seg = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) || 1
    return { a: pts[0][0], l: pts[0][1], outA: (pts[1][0] - pts[0][0]) / seg, outL: (pts[1][1] - pts[0][1]) / seg }
  }
  for (let i = n - 1; i > 0; i--) {
    const [a0, l0] = pts[i], [a1, l1] = pts[i - 1]
    const seg = Math.hypot(a1 - a0, l1 - l0)
    if (seg < 1e-6) continue
    if (rem <= seg || i === 1) {
      const t = Math.min(1, rem / seg)
      return { a: a0 + (a1 - a0) * t, l: l0 + (l1 - l0) * t, outA: (a1 - a0) / seg, outL: (l1 - l0) / seg }
    }
    rem -= seg
  }
  const seg = Math.hypot(pts[n - 2][0] - pts[n - 1][0], pts[n - 2][1] - pts[n - 1][1]) || 1
  return { a: pts[n - 1][0], l: pts[n - 1][1], outA: (pts[n - 2][0] - pts[n - 1][0]) / seg, outL: (pts[n - 2][1] - pts[n - 1][1]) / seg }
}

/**
 * Signal poles at outer kerb corners beside OSM `traffic_signals` nodes, placed behind crosswalks/stop lines,
 * cleared against ALL surface road edges, junction polygons and crosswalks, oriented into oncoming traffic,
 * and deduplicated so poles never stand in asphalt or clump back-to-back.
 */
function* placeSignals(
  kit: StationKitData,
  placer: KitPlacer,
  clear: (x: number, z: number, w: number) => boolean,
  out: StreetProps,
  roadRows: number[][] = kit.roads,
  rg: SerializedRoadGraph | null = null,
  legacyJunctions?: Map<string, number[]>,
  crossings: RibbonPath[] = [],
  poleBlocked?: BuildStreetPropsOptions['poleBlocked']
): Generator<void, void, void> {
  const sig = kit.signals ?? []
  if (!sig.length) return

  interface SignalSeg {
    a0: number; l0: number; a1: number; l1: number
    half: number; edgeIdx: number; cls: number; oneway: boolean; drivable: boolean
  }
  interface SurfaceEdge {
    pts: [number, number][]
    len: number
    half: number
    cls: number
    oneway: boolean
    drivable: boolean
  }
  interface SignalArm {
    edgeIdx: number
    end: 0 | 1
    pts: [number, number][]
    len: number
    half: number
    cls: number
    oneway: boolean
    baseSetback: number
  }
  interface SignalJunction {
    id: number
    cx: number
    cy: number
    rad: number
    maxHalf: number
    poly: [number, number][] | null
    arms: SignalArm[]
  }
  interface CrossBox {
    x0: number; y0: number; ux: number; uy: number; len: number; half: number
  }

  const key = (a: number, l: number) => `${Math.floor(a / SIGNAL_CELL_M)},${Math.floor(l / SIGNAL_CELL_M)}`
  const cells = new Map<string, SignalSeg[]>()
  const surfaceEdges: (SurfaceEdge | null)[] = new Array(roadRows.length).fill(null)

  for (let ei = 0; ei < roadRows.length; ei++) {
    const row = roadRows[ei]
    const dec = decodeKitRoad(row)
    if (dec.bridge || dec.layer !== 0) continue
    const pts = outlineFromFlat(row, dec.coordOffset, 0.1)
    if (pts.length < 2) continue
    const len = polylineLen2D(pts)
    const half = dec.halfWidthM
    const drivable = dec.cls <= SIGNAL_DRIVABLE_CLS_MAX && half >= SIGNAL_DRIVABLE_MIN_HALF_M
    surfaceEdges[ei] = { pts, len, half, cls: dec.cls, oneway: dec.oneway, drivable }
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a0, l0] = pts[i]
      const [a1, l1] = pts[i + 1]
      if (Math.min(Math.hypot(a0, l0), Math.hypot(a1, l1)) > SIGNAL_MAX_DIST_M + 60) continue
      const n = Math.max(1, Math.ceil(Math.hypot(a1 - a0, l1 - l0) / SIGNAL_CELL_M))
      const seen = new Set<string>()
      for (let k = 0; k <= n; k++) {
        const c = key(a0 + ((a1 - a0) * k) / n, l0 + ((l1 - l0) * k) / n)
        if (seen.has(c)) continue
        seen.add(c)
        let list = cells.get(c)
        if (!list) cells.set(c, (list = []))
        list.push({ a0, l0, a1, l1, half, edgeIdx: ei, cls: dec.cls, oneway: dec.oneway, drivable })
      }
    }
  }

  // Build full-range junction index (up to SIGNAL_MAX_DIST_M) with attached approaching arms.
  const juncList: SignalJunction[] = []
  const juncGrid = new Map<string, SignalJunction[]>()
  const addJuncToGrid = (j: SignalJunction) => {
    const r = j.rad + 4
    for (let gx = Math.floor((j.cx - r) / SIGNAL_CELL_M); gx <= Math.floor((j.cx + r) / SIGNAL_CELL_M); gx++) {
      for (let gy = Math.floor((j.cy - r) / SIGNAL_CELL_M); gy <= Math.floor((j.cy + r) / SIGNAL_CELL_M); gy++) {
        const ck = `${gx},${gy}`
        let list = juncGrid.get(ck)
        if (!list) juncGrid.set(ck, (list = []))
        list.push(j)
      }
    }
  }
  const edgeEndJunc = new Map<string, SignalJunction>()

  if (rg) {
    for (let ji = 0; ji < rg.junctions.length; ji++) {
      const jRow = rg.junctions[ji]
      const flags = jRow[1]
      if ((flags & KIT_ROAD_FLAG_BRIDGE) !== 0 || decodeFlagsLayer(flags) !== 0) continue
      const poly = outlineFromFlat(jRow, 2, 0.1)
      if (poly.length < 3) continue
      const [cx, cy] = centroid(poly)
      if (Math.hypot(cx, cy) > SIGNAL_MAX_DIST_M + 50) continue
      let rad = 0
      for (const [pa, pl] of poly) rad = Math.max(rad, Math.hypot(pa - cx, pl - cy))
      const j: SignalJunction = { id: juncList.length, cx, cy, rad, maxHalf: rad, poly, arms: [] }
      juncList.push(j)
      addJuncToGrid(j)
    }
    // Attach surface drivable edges whose trimmed endpoints meet a junction polygon boundary.
    for (let ei = 0; ei < surfaceEdges.length; ei++) {
      const e = surfaceEdges[ei]
      if (!e || !e.drivable) continue
      for (const end of [0, 1] as const) {
        const pt = end === 0 ? e.pts[0] : e.pts[e.pts.length - 1]
        const list = juncGrid.get(key(pt[0], pt[1]))
        if (!list) continue
        let bestJ: SignalJunction | null = null
        let bestD = 1.6
        for (const j of list) {
          if (!j.poly) continue
          if (Math.hypot(pt[0] - j.cx, pt[1] - j.cy) > j.rad + 2.5) continue
          const d = ringContains(j.poly, pt[0], pt[1]) ? 0 : pointToPolyEdgeDist2D(pt[0], pt[1], j.poly)
          if (d < bestD) { bestD = d; bestJ = j }
        }
        if (bestJ) {
          bestJ.arms.push({ edgeIdx: ei, end, pts: e.pts, len: e.len, half: e.half, cls: e.cls, oneway: e.oneway, baseSetback: 0 })
          edgeEndJunc.set(`${ei}:${end}`, bestJ)
        }
      }
    }
  } else {
    const jMap = legacyJunctions ?? roadJunctions(kit)
    for (const [k, rows] of jMap) {
      const [cx, cy] = k.split(',').map((v) => Number(v) / 10)
      if (Math.hypot(cx, cy) > SIGNAL_MAX_DIST_M + 50) continue
      const usable = rows.filter((r) => surfaceEdges[r] !== null)
      if (usable.length < 2) continue
      let maxHalf = 0
      for (const r of usable) maxHalf = Math.max(maxHalf, surfaceEdges[r]!.half)
      const arms: SignalArm[] = []
      for (const r of usable) {
        const e = surfaceEdges[r]!
        if (!e.drivable) continue
        let otherHalf = 0
        for (const o of usable) if (o !== r) otherHalf = Math.max(otherHalf, surfaceEdges[o]!.half)
        const baseSetback = otherHalf + 1.5
        for (let i = 0; i < e.pts.length; i++) {
          if (Math.abs(e.pts[i][0] - cx) > 0.05 || Math.abs(e.pts[i][1] - cy) > 0.05) continue
          if (i > 0) {
            const sub = e.pts.slice(0, i + 1)
            arms.push({ edgeIdx: r, end: 1, pts: sub, len: polylineLen2D(sub), half: e.half, cls: e.cls, oneway: e.oneway, baseSetback })
          }
          if (i + 1 < e.pts.length) {
            const sub = e.pts.slice(i)
            arms.push({ edgeIdx: r, end: 0, pts: sub, len: polylineLen2D(sub), half: e.half, cls: e.cls, oneway: e.oneway, baseSetback })
          }
        }
      }
      const j: SignalJunction = { id: juncList.length, cx, cy, rad: maxHalf + 1.5, maxHalf, poly: null, arms }
      juncList.push(j)
      addJuncToGrid(j)
      for (const arm of arms) edgeEndJunc.set(`${arm.edgeIdx}:${arm.end}`, j)
    }
  }

  // Index rendered crosswalks & stop lines as oriented bounding boxes so no pole lands in a crosswalk.
  const crossGrid = new Map<string, CrossBox[]>()
  for (const cp of crossings) {
    if (cp.pts.length < 2 || !cp.bands.length) continue
    const [x0, y0] = cp.pts[0], [x1, y1] = cp.pts[cp.pts.length - 1]
    const len = Math.hypot(x1 - x0, y1 - y0)
    if (len < 0.5) continue
    const box: CrossBox = { x0, y0, ux: (x1 - x0) / len, uy: (y1 - y0) / len, len, half: cp.bands[0].half }
    const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5
    const ck = key(cx, cy)
    let list = crossGrid.get(ck)
    if (!list) crossGrid.set(ck, (list = []))
    list.push(box)
  }

  // Spatial index of placed signal poles for >= SIGNAL_MIN_SPACING_M deduplication.
  const placedGrid = new Map<string, [number, number][]>()
  const totalPlaced = () => (out.signals.length + (out.signalMasts?.length ?? 0)) / 4

  const isPoleClear = (pa: number, pl: number, minSpacing = SIGNAL_MIN_SPACING_M): boolean => {
    const ca = Math.floor(pa / SIGNAL_CELL_M), cl = Math.floor(pl / SIGNAL_CELL_M)
    for (let da = -1; da <= 1; da++) {
      for (let dl = -1; dl <= 1; dl++) {
        const ck = `${ca + da},${cl + dl}`
        // 1. Minimum spacing from already-placed signal poles
        for (const [qa, ql] of placedGrid.get(ck) ?? []) {
          if (Math.hypot(pa - qa, pl - ql) < minSpacing) return false
        }
        // 2. Strictly outside every surface road edge's asphalt footprint
        for (const seg of cells.get(ck) ?? []) {
          if (pointToSegDist2D(pa, pl, seg.a0, seg.l0, seg.a1, seg.l1) < seg.half + SIGNAL_ROAD_CLEAR_M) return false
        }
        // 3. Strictly outside every surface junction polygon
        for (const j of juncGrid.get(ck) ?? []) {
          if (j.poly) {
            if (Math.hypot(pa - j.cx, pl - j.cy) <= j.rad + SIGNAL_ROAD_CLEAR_M + 1.0) {
              if (ringContains(j.poly, pa, pl) || pointToPolyEdgeDist2D(pa, pl, j.poly) < SIGNAL_ROAD_CLEAR_M) return false
            }
          } else {
            if (Math.hypot(pa - j.cx, pl - j.cy) < j.maxHalf + SIGNAL_ROAD_CLEAR_M) return false
          }
        }
        // 4. Strictly outside every crosswalk / stop-line box
        for (const cb of crossGrid.get(ck) ?? []) {
          const dx = pa - cb.x0, dy = pl - cb.y0
          const along = dx * cb.ux + dy * cb.uy
          if (along < -0.4 || along > cb.len + 0.4) continue
          const across = Math.abs(-dx * cb.uy + dy * cb.ux)
          if (across <= cb.half + SIGNAL_CROSSWALK_CLEAR_M) return false
        }
      }
    }
    const x = placer.fx * pa + placer.lx * pl, z = placer.fz * pa + placer.lz * pl
    return clear(x, z, 1)
  }

  const emitPole = (pa: number, pl: number, ta: number, tl: number, half: number, minSpacing = SIGNAL_MIN_SPACING_M): boolean => {
    if (totalPlaced() >= MAX_SIGNALS || !isPoleClear(pa, pl, minSpacing)) return false
    const x = placer.fx * pa + placer.lx * pl, z = placer.fz * pa + placer.lz * pl
    const fx = placer.fx * ta + placer.lx * tl, fz = placer.fz * ta + placer.lz * tl
    const deck = kit.id === 'cleveland' ? lakefrontPropRise(pa, pl) : 0
    const y = kitFlatY(placer.ground(x, z), placer.track(x, z)[1]) + ROAD_LIFT_M + deck
    if (poleBlocked?.(Math.fround(x), Math.fround(z), Math.fround(y))) return false
    // Pole stands on the right kerb of approach direction T=(ta,tl): yaw = atan2(fx, fz) + PI points +z lenses
    // toward oncoming traffic (-T) and aligns `signalMast`'s -x cantilever arm inward over the roadway.
    const yaw = Math.atan2(fx, fz) + Math.PI
    if (half >= 5.0 && out.signalMasts) {
      out.signalMasts.push(x, y, z, yaw)
    } else {
      out.signals.push(x, y, z, yaw)
    }
    const ck = key(pa, pl)
    let list = placedGrid.get(ck)
    if (!list) placedGrid.set(ck, (list = []))
    list.push([pa, pl])
    return true
  }

  yield

  // Sort signal nodes closest to the station first so near-station intersections always get full priority.
  const sigOrder: [number, number, number][] = []
  for (let i = 0; i + 1 < sig.length; i += 2) {
    const a = sig[i] / 10, l = sig[i + 1] / 10
    const d = Math.hypot(a, l)
    if (d <= SIGNAL_MAX_DIST_M) sigOrder.push([a, l, d])
  }
  sigOrder.sort((u, v) => u[2] - v[2])

  const handledJunctions = new Set<number>()
  const LAT_EXTRAS = [0.85, 1.25, 1.75, 2.3]
  const JUNC_SETBACKS = [4.9, 5.7, 6.6, 4.1, 7.8]
  const BACK_SHIFTS = [0, 1.4, 2.8, 4.2, 5.6, 7.2]

  for (let idx = 0; idx < sigOrder.length && totalPlaced() < MAX_SIGNALS; idx++) {
    const [a, l] = sigOrder[idx]
    const ca = Math.floor(a / SIGNAL_CELL_M), cl = Math.floor(l / SIGNAL_CELL_M)

    // Case 1: Signal node sits at or inside a junction -> place clean corner poles on each valid approaching arm.
    let hitJunc: SignalJunction | null = null
    let hitJuncD = Infinity
    for (let da = -1; da <= 1; da++) {
      for (let dl = -1; dl <= 1; dl++) {
        for (const j of juncGrid.get(`${ca + da},${cl + dl}`) ?? []) {
          const d = Math.hypot(a - j.cx, l - j.cy)
          const inside = j.poly ? ringContains(j.poly, a, l) : d <= j.maxHalf + 1.0
          if ((inside || d <= Math.max(3.5, j.rad * 0.45)) && d < hitJuncD) {
            hitJuncD = d
            hitJunc = j
          }
        }
      }
    }

    if (hitJunc) {
      if (handledJunctions.has(hitJunc.id)) continue
      handledJunctions.add(hitJunc.id)
      const approaches = hitJunc.arms
        .filter((arm) => (!arm.oneway || arm.end === 1) && arm.len >= arm.baseSetback + SIGNAL_MIN_APPROACH_LEN_M)
        .sort((u, v) => (u.cls - v.cls) || (v.half - u.half))
      for (const arm of approaches) {
        if (totalPlaced() >= MAX_SIGNALS) break
        let placed = false
        for (const sOff of JUNC_SETBACKS) {
          const s = arm.baseSetback + sOff
          if (s > arm.len - 0.4) continue
          const sp = samplePolylineFromEnd(arm.pts, s, arm.end === 1)
          const ta = -sp.outA, tl = -sp.outL
          for (const latExtra of LAT_EXTRAS) {
            const off = arm.half + latExtra
            if (emitPole(sp.a + tl * off, sp.l - ta * off, ta, tl, arm.half)) {
              placed = true
              break
            }
          }
          if (placed) break
        }
      }
      if ((idx & 31) === 0) yield
      continue
    }

    // Case 2: Signal node sits on an approach arm or mid-block -> snap to centerline, align with approach direction,
    // step behind any crosswalk/junction, and verify zero road/junction/crosswalk intrusion.
    let best: SignalSeg | null = null
    let bestD = 20
    let bestProjA = a
    let bestProjL = l
    for (let da = -1; da <= 1; da++) {
      for (let dl = -1; dl <= 1; dl++) {
        for (const seg of cells.get(`${ca + da},${cl + dl}`) ?? []) {
          if (!seg.drivable) continue
          const ux = seg.a1 - seg.a0, uy = seg.l1 - seg.l0
          const l2 = ux * ux + uy * uy
          const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((a - seg.a0) * ux + (l - seg.l0) * uy) / l2)) : 0
          const px = seg.a0 + ux * t, py = seg.l0 + uy * t
          const d = Math.hypot(a - px, l - py)
          if (d < bestD) { bestD = d; best = seg; bestProjA = px; bestProjL = py }
        }
      }
    }
    if (!best) continue

    const len = Math.hypot(best.a1 - best.a0, best.l1 - best.l0) || 1
    let ta = (best.a1 - best.a0) / len
    let tl = (best.l1 - best.l0) / len

    // For two-way streets near a junction, orient approach travel direction T TOWARD the nearest junction end
    // rather than following arbitrary OSM way digitization direction.
    if (!best.oneway) {
      const host = surfaceEdges[best.edgeIdx]
      if (host && host.pts.length >= 2) {
        const j0 = edgeEndJunc.get(`${best.edgeIdx}:0`)
        const j1 = edgeEndJunc.get(`${best.edgeIdx}:1`)
        const d0 = j0 ? Math.hypot(bestProjA - host.pts[0][0], bestProjL - host.pts[0][1]) : Infinity
        const d1 = j1 ? Math.hypot(bestProjA - host.pts[host.pts.length - 1][0], bestProjL - host.pts[host.pts.length - 1][1]) : Infinity
        if (Math.min(d0, d1) < 32) {
          if (d0 < d1) { ta = -ta; tl = -tl }
        }
      }
    }

    let placed = false
    for (const back of BACK_SHIFTS) {
      const ba = bestProjA - ta * back
      const bl = bestProjL - tl * back
      for (const latExtra of LAT_EXTRAS) {
        const off = best.half + latExtra
        if (emitPole(ba + tl * off, bl - ta * off, ta, tl, best.half, kit.id === 'quebec-city' ? 12.0 : SIGNAL_MIN_SPACING_M)) {
          placed = true
          break
        }
      }
      if (placed) break
    }
    if ((idx & 31) === 0) yield
  }
}

export { RAIL_BED_CODE, RAIL_STEEL_CODE } from './kitTrackLay'
/** Tint alpha codes of the edges beside a line (railEdges.ts); `span` is [along, height over the rail] in metres. */
export const EDGE_HEDGE_LEAF_CODE = 10
export const EDGE_STONE_CODE = 11
export const EDGE_RIB_CODE = 12
export const EDGE_CONCRETE_CODE = 13
export const EDGE_HEDGE_CODE = 14

export interface KitRailStats {
  bedM: number
  rail3dM: number
  sleepers3d: number
  turnoutSites?: number
  turnoutTris?: number
}

export interface KitRailDetailAccs {
  /** Optional separate accumulator for 3D rail steel within 150 m (for camera-distance LOD culling). */
  rail3dAcc?: Acc
  /** Takes the places where a track joins the running line. */
  joins?: LineJoins
  /** Takes the solid sleepers and the long ones of the switches. */
  sleepers?: SleeperPoses
}

export interface BakedRoadChunkOptions {
  /** Spatial grid cell size (m) in kit-local XZ. Ignored when `quadrantsOnly`, `halvesOnly`, or `angularSectors` is set. */
  chunkM: number
  /** Split into 2 origin-centered half-spaces (`x >= 0` / `x < 0`) for low-draw-call near-road frustum culling. */
  halvesOnly?: boolean
  /** Split into 4 origin-centered quadrants (`+-x, +-z`) for compact near-road frustum culling. */
  quadrantsOnly?: boolean
  /**
   * Split into `angularSectors` radial wedges inside `innerRadiusM` plus 1 outer corridor bucket beyond
   * `innerRadiusM` (bounded draw-call budget across 10 km kits with tight frustum culling).
   */
  angularSectors?: number
  /** Radial split (m) separating inner angular sectors from outer corridor buckets (default 2,000 m). */
  innerRadiusM?: number
  /**
   * When Road Stage B2 `roads.png` SDF is active, drop redundant 3D street-ribbon triangles
   * (`code >= ROAD_MARK_CODE`) whose vertices all lie at radius `>= dropOuterStreetsMinR`
   * (strictly outside the 1985–2005 m SDF feather band so the handoff stays seamless).
   */
  dropOuterStreetsMinR?: number
  /**
   * Drop sub-pixel outer grooved tram rail/bed triangles (`TRAM_BED`/`TRAM_RAIL`, 7 cm rails are < 0.1 px
   * beyond 600 m) whose vertices all lie at radius `>= dropOuterTramMinR`.
   */
  dropOuterTramMinR?: number
}

export interface BakedRoadChunkResult {
  geometries: THREE.BufferGeometry[]
  droppedOuterStreetTris: number
  droppedOuterTramTris: number
  keptTris: number
}

const SPLIT_STEP_IDX = 3 * 2_048

/** Splits a runtime `Acc` into spatial grid chunks of `chunkM` m (kit-local XZ, one centred on the stop) for tight frustum & LOD culling; past `far.fromM` from the stop the chunks are `far.chunkM` wide. */
export function* splitAccByGridSteps(acc: Acc, chunkM: number, far?: { fromM: number; chunkM: number }): Generator<void, Acc[], void> {
  if (acc.idx.length === 0) return []
  interface Chunk { acc: Acc; id: number; shared: Map<number, number> }
  const chunks = new Map<number, Chunk>()
  const { pos, nrm, tint, span, idx } = acc
  // Nearly every vertex belongs to one chunk: its first owner and place there need no map.
  const owner = new Int32Array(pos.length / 3).fill(-1), place = new Int32Array(pos.length / 3)
  const copyVert = (c: Chunk, vi: number): number => {
    if (owner[vi] === c.id) return place[vi]
    const known = owner[vi] >= 0 ? c.shared.get(vi) : undefined
    if (known !== undefined) return known
    const dst = c.acc, ni = dst.pos.length / 3
    if (owner[vi] < 0) {
      owner[vi] = c.id
      place[vi] = ni
    } else c.shared.set(vi, ni)
    const p = vi * 3, t = vi * 4, s = vi * 2
    dst.pos.push(pos[p], pos[p + 1], pos[p + 2])
    dst.nrm.push(nrm[p], nrm[p + 1], nrm[p + 2])
    dst.tint.push(tint[t], tint[t + 1], tint[t + 2], tint[t + 3])
    dst.span.push(span[s], span[s + 1])
    return ni
  }
  const cells = { chunkM: Math.max(1, chunkM), far }
  for (let i = 0; i < idx.length; i += 3) {
    if (i % SPLIT_STEP_IDX === 0 && i > 0) yield
    const i0 = idx[i], i1 = idx[i + 1], i2 = idx[i + 2]
    const cx = (pos[i0 * 3] + pos[i1 * 3] + pos[i2 * 3]) / 3
    const cz = (pos[i0 * 3 + 2] + pos[i1 * 3 + 2] + pos[i2 * 3 + 2]) / 3
    const key = gridKey(cx, cz, cells)
    let c = chunks.get(key)
    if (!c) chunks.set(key, (c = { acc: { ...newAcc(), key }, id: chunks.size, shared: new Map() }))
    c.acc.idx.push(copyVert(c, i0), copyVert(c, i1), copyVert(c, i2))
  }
  return [...chunks.values()].map((c) => c.acc)
}

type AnyVertexAttr = THREE.BufferAttribute | THREE.InterleavedBufferAttribute

function readRawAttrElem(attr: AnyVertexAttr, i: number, k: number): number {
  if ((attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) {
    const ib = attr as THREE.InterleavedBufferAttribute
    return ib.data.array[i * ib.data.stride + ib.offset + k]
  }
  return attr.array[i * attr.itemSize + k]
}

/**
 * Splits a baked quantized road/ground `THREE.Mesh` into spatially chunked `BufferGeometry` instances that
 * preserve the mesh's exact `position`/`scale`/`spanScale` quantization (including `InterleavedBufferAttribute`
 * 4-byte WebGPU alignment for Int16x3/Int8x3, bit-for-bit identical shading in `StationKitMaterials`) while
 * enabling tight frustum culling and dropping redundant `>= 2005 m` street ribbons already covered by the
 * Road Stage B2 `roads.png` SDF.
 */
export function splitBakedRoadGeometry(mesh: THREE.Mesh, opts: BakedRoadChunkOptions): BakedRoadChunkResult {
  const geom = mesh.geometry
  const posAttr = geom.getAttribute('position') as AnyVertexAttr | undefined
  if (!posAttr || posAttr.count === 0) return { geometries: [], droppedOuterStreetTris: 0, droppedOuterTramTris: 0, keptTris: 0 }
  const nrmAttr = geom.getAttribute('normal') as AnyVertexAttr | undefined
  const tintAttr = (geom.getAttribute('tint') ?? geom.getAttribute('_tint')) as AnyVertexAttr | undefined
  const spanAttr = (geom.getAttribute('span') ?? geom.getAttribute('_span')) as AnyVertexAttr | undefined
  const indexAttr = geom.getIndex()
  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3)
  if (triCount === 0) return { geometries: [], droppedOuterStreetTris: 0, droppedOuterTramTris: 0, keptTris: 0 }

  const tintBacking = tintAttr
    ? (tintAttr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute
      ? (tintAttr as THREE.InterleavedBufferAttribute).data.array
      : tintAttr.array
    : null
  const tintIsUint8 = tintBacking instanceof Uint8Array || tintBacking instanceof Uint8ClampedArray
  const sx = mesh.scale.x, sz = mesh.scale.z
  const tx = mesh.position.x, tz = mesh.position.z
  const dropR2 = typeof opts.dropOuterStreetsMinR === 'number' ? opts.dropOuterStreetsMinR * opts.dropOuterStreetsMinR : Infinity
  const dropTramR2 = typeof opts.dropOuterTramMinR === 'number' ? opts.dropOuterTramMinR * opts.dropOuterTramMinR : Infinity
  const invChunk = 1 / Math.max(1, opts.chunkM)

  const buckets = new Map<string, number[]>()
  let droppedOuterStreetTris = 0
  let droppedOuterTramTris = 0
  let keptTris = 0

  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2

    const x0 = readRawAttrElem(posAttr, i0, 0) * sx + tx, z0 = readRawAttrElem(posAttr, i0, 2) * sz + tz
    const x1 = readRawAttrElem(posAttr, i1, 0) * sx + tx, z1 = readRawAttrElem(posAttr, i1, 2) * sz + tz
    const x2 = readRawAttrElem(posAttr, i2, 0) * sx + tx, z2 = readRawAttrElem(posAttr, i2, 2) * sz + tz

    if (tintAttr && (Number.isFinite(dropR2) || Number.isFinite(dropTramR2))) {
      const rawW = readRawAttrElem(tintAttr, i0, 3)
      const code = tintIsUint8 ? rawW : Math.round(rawW * 255)
      if (Number.isFinite(dropR2) && code >= ROAD_MARK_CODE) {
        const r0 = x0 * x0 + z0 * z0
        const r1 = x1 * x1 + z1 * z1
        const r2 = x2 * x2 + z2 * z2
        if (r0 >= dropR2 && r1 >= dropR2 && r2 >= dropR2) {
          droppedOuterStreetTris++
          continue
        }
      } else if (Number.isFinite(dropTramR2) && code === SURF_PLAIN) {
        const r0 = x0 * x0 + z0 * z0
        const r1 = x1 * x1 + z1 * z1
        const r2 = x2 * x2 + z2 * z2
        if (r0 >= dropTramR2 && r1 >= dropTramR2 && r2 >= dropTramR2) {
          const rRaw = readRawAttrElem(tintAttr, i0, 0)
          const gRaw = readRawAttrElem(tintAttr, i0, 1)
          const bRaw = readRawAttrElem(tintAttr, i0, 2)
          const cr = tintIsUint8 ? rRaw : Math.round(rRaw * 255)
          const cg = tintIsUint8 ? gRaw : Math.round(gRaw * 255)
          const cb = tintIsUint8 ? bRaw : Math.round(bRaw * 255)
          const isTramBed = cr === 0x2c && cg === 0x2d && cb === 0x2f
          const isTramRail = cr === 0x8c && cg === 0x8a && cb === 0x86
          if (isTramBed || isTramRail) {
            const area2 = Math.abs((x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0))
            if (area2 < 120) {
              droppedOuterTramTris++
              continue
            }
          }
        }
      }
    }

    const cx = (x0 + x1 + x2) / 3
    const cz = (z0 + z1 + z2) / 3
    let key: string
    if (opts.halvesOnly) {
      key = cx >= 0 ? 'half_pos' : 'half_neg'
    } else if (opts.quadrantsOnly) {
      key = `${cx >= 0 ? 1 : 0},${cz >= 0 ? 1 : 0}`
    } else if (opts.angularSectors) {
      const innerR = opts.innerRadiusM ?? ROAD_NEAR_MAX_M
      const cr = Math.hypot(cx, cz)
      if (cr > innerR) {
        key = 'outer_corridor'
      } else {
        const ang = Math.atan2(cz, cx) + Math.PI // [0, 2*PI]
        const sector = Math.min(opts.angularSectors - 1, Math.floor((ang / (Math.PI * 2)) * opts.angularSectors))
        key = `sec_${sector}`
      }
    } else {
      key = `${Math.floor(cx * invChunk)},${Math.floor(cz * invChunk)}`
    }
    let list = buckets.get(key)
    if (!list) buckets.set(key, (list = []))
    list.push(i0, i1, i2)
    keptTris++
  }

  type TypedCtor =
    | Float32ArrayConstructor
    | Int16ArrayConstructor
    | Uint16ArrayConstructor
    | Int8ArrayConstructor
    | Uint8ArrayConstructor
    | Uint8ClampedArrayConstructor

  const copyAttrSlice = (attr: AnyVertexAttr, oldIndices: number[]): AnyVertexAttr => {
    const itemSize = attr.itemSize
    if ((attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) {
      const ib = attr as THREE.InterleavedBufferAttribute
      const stride = ib.data.stride
      const offset = ib.offset
      const src = ib.data.array
      const Ctor = src.constructor as TypedCtor
      const out = new Ctor(oldIndices.length * stride)
      for (let ni = 0; ni < oldIndices.length; ni++) {
        const oi = oldIndices[ni] * stride + offset
        const di = ni * stride
        for (let k = 0; k < itemSize; k++) out[di + k] = src[oi + k]
      }
      const newIb = new THREE.InterleavedBuffer(out, stride)
      return new THREE.InterleavedBufferAttribute(newIb, itemSize, 0, attr.normalized)
    }
    const src = attr.array
    const Ctor = src.constructor as TypedCtor
    const out = new Ctor(oldIndices.length * itemSize)
    for (let ni = 0; ni < oldIndices.length; ni++) {
      const oi = oldIndices[ni] * itemSize
      const di = ni * itemSize
      for (let k = 0; k < itemSize; k++) out[di + k] = src[oi + k]
    }
    return new THREE.BufferAttribute(out, itemSize, attr.normalized)
  }

  const geometries: THREE.BufferGeometry[] = []
  for (const triIndices of buckets.values()) {
    const remap = new Map<number, number>()
    const oldVerts: number[] = []
    const newIdx = new Array<number>(triIndices.length)
    for (let k = 0; k < triIndices.length; k++) {
      const oi = triIndices[k]
      let ni = remap.get(oi)
      if (ni === undefined) {
        ni = oldVerts.length
        remap.set(oi, ni)
        oldVerts.push(oi)
      }
      newIdx[k] = ni
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', copyAttrSlice(posAttr, oldVerts))
    if (nrmAttr) g.setAttribute('normal', copyAttrSlice(nrmAttr, oldVerts))
    if (tintAttr) g.setAttribute('tint', copyAttrSlice(tintAttr, oldVerts))
    if (spanAttr) g.setAttribute('span', copyAttrSlice(spanAttr, oldVerts))
    g.setIndex(
      oldVerts.length > 65535
        ? new THREE.Uint32BufferAttribute(newIdx, 1)
        : new THREE.Uint16BufferAttribute(newIdx, 1)
    )
    g.computeBoundingSphere()
    g.computeBoundingBox()
    geometries.push(g)
  }

  return { geometries, droppedOuterStreetTris, droppedOuterTramTris, keptTris }
}

/**
 * Every OSM railway track in the kit (not tram, not disused) in the shape of `trackGeometry.ts`. The bed also carries
 * the sleeper and rail pattern (filtered by the material, so it holds at any distance).
 * The ways are stitched into one graph against the game line first (`kitTrackGraph.ts`): tracks on the game's own
 * ballast are left to the game line, tracks that run into it end in a turnout, and real dead ends get a buffer stop.
 */
export function* buildRails(kit: StationKitData, placer: KitPlacer, ex: KitExclusion, acc: Acc, maxDistM: number, stats?: KitRailStats, graphOut?: KitTrackGraph, detail?: KitRailDetailAccs): Generator<void, void, void> {
  const graph: KitTrackGraph = graphOut ?? { runs: [], buffers: [], stats: null as unknown as KitTrackGraph['stats'] }
  yield* buildKitTrackGraph(kit.rails ?? [], placer, ex, maxDistM, graph, kit.railMouths, kit.railDecks, kit.railGuide, kit.railMain, kit.railJoins)
  const tracks = yield* kitTrackInput(graph, placer, ex, { sleepers: Boolean(detail?.sleepers), ...(detail?.rail3dAcc ? { railCells: { chunkM: Infinity } } : {}) })
  const laid = yield* layKitTracks(tracks.input)
  takeKitTracks(graph, tracks, laid, detail?.joins)
  for (const p of laid.beds) appendPiece(acc, p)
  for (const p of laid.rails) appendPiece(detail!.rail3dAcc!, p)
  for (const v of laid.sleepers.src) detail?.sleepers?.data.push(v)
  emitBufferStops(acc, graph)
  if (!stats) return
  stats.bedM += laid.bedM
  stats.rail3dM += laid.rail3dM
  stats.sleepers3d += laid.sleepers.src.length / SLEEPER_POSE
  stats.turnoutSites = laid.sites
  stats.turnoutTris = laid.siteTris
}

/** A rail this near to the ground stands on it, and not on a bridge or in a tunnel. */
const ON_GROUND_M = 2.2
const ON_GROUND_EVERY = 4

export interface KitTracks { input: KitTrackInput; lines: KitLine[] }
interface KitLine { s0: number; second: boolean }

/** The tracks of a stitched graph for `layKitTracks`. */
export function* kitTrackInput(graph: KitTrackGraph, placer: KitPlacer, ex: KitExclusion, { paint, ...rest }: KitTrackOptions & { /** Also make the map of the railway ground. */ paint?: boolean }): Generator<void, KitTracks> {
  const { tracks, runs, lines } = kitTracks(graph, placer, ex)
  yield
  if (paint) {
    const on: number[] = []
    let looked = 0
    for (const { nodes } of tracks) for (let i = 0, last = 0; i < nodes.length; i++) {
      const n = nodes[i]
      if (i % ON_GROUND_EVERY === 0) {
        last = Math.abs(placer.ground(n.x, n.z).mid - n.y) < ON_GROUND_M ? 1 : 0
        if (++looked % 24 === 0) yield
      }
      on.push(last)
    }
    rest.onGround = Uint8Array.from(on)
  }
  const sightLine = ex.nativeBranches ? placer.lineSideM : undefined
  const beside = graph.runs.filter((r) => r.pts.length > 1).flatMap((r) =>
    r.pts.map((p) => sightLine ? Math.min(Math.abs(p.gl), sightLine(p.x, p.z)) : Math.abs(p.gl)))
  return { input: packKitTracks(tracks, runs, beside, rest), lines }
}

/** Gives the graph the heights of the laid tracks, and the running lines the places where a track joins them. */
export function takeKitTracks(graph: KitTrackGraph, { lines }: KitTracks, { heights, joins: at, switches }: KitTrackResult, joins?: LineJoins): void {
  let o = 0
  for (const { pts } of graph.runs) if (pts.length > 1) for (const p of pts) p.y = heights[o++] - RAIL_STACK_M
  for (const bs of graph.buffers) {
    if (bs.run === undefined || bs.end === undefined) continue
    const pts = graph.runs[bs.run]?.pts
    if (pts?.length) bs.y = (bs.end === 0 ? pts[0] : pts[pts.length - 1]).y
  }
  if (!joins) return
  for (let i = 0; i < at.length; i += 3) {
    const line = lines[at[i]]
    if (line) joins.add(at[i + 1] + line.s0, line.second, at[i + 2] === 1)
  }
  for (let i = 0; i < switches.length; i += 3) {
    const line = lines[switches[i]]
    if (line && !line.second) joins.switches.push({ s: switches[i + 1] + line.s0, side: switches[i + 2] > 0 ? 1 : -1 })
  }
}

export function emitBufferStops(acc: Acc, graph: KitTrackGraph): void {
  for (const bs of graph.buffers) emitBufferStop(acc, bs)
}

function appendPiece(acc: Acc, { pos, nrm, tint, span, idx }: TrackPiece): void {
  const base = acc.pos.length / 3
  for (const v of pos) acc.pos.push(v)
  for (const v of nrm) acc.nrm.push(v)
  for (const v of tint) acc.tint.push(v / 255)
  for (const v of span) acc.span.push(v)
  for (const v of idx) acc.idx.push(base + v)
}

const BUFFER_RED: [number, number, number] = rgb(0xa8322a)
const BUFFER_STEEL: [number, number, number] = rgb(0x4a4844)
function emitBufferStop(acc: Acc, b: { x: number; z: number; y: number; dx: number; dz: number }): void {
  const railTop = b.y + RAIL_STACK_M
  const ux = -b.dz, uz = b.dx
  for (const side of [-1, 1]) {
    const cx = b.x + ux * side * GAUGE_HALF_M - b.dx * 0.6, cz = b.z + uz * side * GAUGE_HALF_M - b.dz * 0.6
    box(acc, cx, cz, b.dx, b.dz, 0.9, 0.09, railTop - 0.1, railTop + 0.25, BUFFER_STEEL, SURF_PLAIN)
  }
  box(acc, b.x - b.dx * 0.2, b.z - b.dz * 0.2, ux, uz, 1.35, 0.16, railTop + 0.35, railTop + 0.95, BUFFER_RED, SURF_PLAIN)
}

const LINE_ROW_M = 8
const FINE_LINE_M = 4

/** The mapped tracks of a kit after the running lines and the game sidings: those are the first `runs` tracks and are drawn elsewhere. */
export function kitTracks(graph: KitTrackGraph, placer: KitPlacer, ex: KitExclusion): { tracks: NetTrack[]; runs: number; lines: KitLine[] } {
  const fixed: NetTrack[] = [], lines: KitLine[] = []
  const rows = placer.rows?.(0, LINE_ROW_M) ?? [], s0 = Math.round((rows[0]?.s ?? 0) / SLEEPER_PITCH_M) * SLEEPER_PITCH_M
  for (const branch of new Set(rows.map((r) => r.branch).filter(b => !ex.nativeBranches || ex.nativeBranches.includes(b)))) for (const second of [0, 1]) {
    let open: TrackNode[] = []
    const close = () => { if (open.length > 1) { fixed.push({ nodes: open, fixed: true }); lines.push({ s0, second: second === 1 }) } open = [] }
    for (const r of rows) if (r.branch === branch) {
      const left = second ? -(r.secondTrackM ?? DOUBLE_TRACK_SPACING_M) : 0
      if (second && ex.tracksAt && !ex.tracksAt(placer.track(r.x, r.z)[0]).some(x => Math.abs(x - left) < 0.1)) { close(); continue }
      if (second && left > -0.1) { close(); continue }
      open.push({ x: r.x + r.lx * left, y: r.railY + (second ? r.secondUpM ?? 0 : 0), z: r.z + r.lz * left, px: r.lx, pz: r.lz, along: r.s - s0, toeY: r.railY })
    }
    close()
  }
  const siding = (along0: number, along1: number, left: (t: number) => number) => {
    const n = Math.max(1, Math.ceil((along1 - along0) / FINE_LINE_M))
    fixed.push({ fixed: true, nodes: trackNodes(Array.from({ length: n + 1 }, (_, i) => { const l = placer.line(along0 + ((along1 - along0) * i) / n), o = left(i / n); return [l.x + l.lx * o, l.y ?? 0, l.z + l.lz * o] })) })
  }
  for (const r of ex.rails) if (Number.isFinite(r.along0) && r.along1 > r.along0) siding(r.along0, r.along1, () => r.left)
  for (const t of ex.turnouts ?? []) siding(t.along0, Math.min(t.along1, ex.trackEndAlong), (s) => t.left0 + (t.left1 - t.left0) * s * s * s * (s * (s * 6 - 15) + 10))
  const drawn = graph.runs.filter((r) => r.pts.length > 1).map(({ pts }): NetTrack => ({
    nodes: pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1
      return { x: p.x, y: p.y + RAIL_STACK_M, z: p.z, px: (b.z - a.z) / l, pz: -(b.x - a.x) / l, along: p.along, toeY: p.y + p.toe + GROUND_LIFT_M + 0.01 }
    })
  }))
  return { tracks: [...fixed, ...drawn], runs: fixed.length, lines }
}

const TRAM_GAUGE_M = 1
const TRAM_BED = 0x2c2d2f
const TRAM_RAIL = 0x8c8a86
const TRAM_STEP_M = 20
/** Beyond 600 m, 7 cm grooved tram rails project < 0.1 px; keep full 3D tramways inside the 600 m near city band. */
export const TRAM_DETAIL_MAX_DIST_M = 600

function offsetPath(pts: [number, number][], d: number): [number, number][] {
  return pts.map(([a, l], i) => {
    const [a0, l0] = pts[Math.max(0, i - 1)]
    const [a1, l1] = pts[Math.min(pts.length - 1, i + 1)]
    const len = Math.hypot(a1 - a0, l1 - l0) || 1
    return [a - ((l1 - l0) / len) * d, l + ((a1 - a0) / len) * d]
  })
}

/** OSM tram lines laid into the street: a worn bed strip with the two grooved rails on it (metre gauge). */
export function* buildTram(kit: StationKitData, placer: KitPlacer, ex: KitExclusion, acc: Acc, maxDistM: number): Generator<void, void, void> {
  const bed = [{ half: 1.1, colour: rgb(TRAM_BED), lift: ROAD_LIFT_MAX_M + 0.012 }]
  const rail = [{ half: 0.07, colour: rgb(TRAM_RAIL), lift: ROAD_LIFT_MAX_M + 0.024 }]
  const paths: { pts: [number, number][]; bands: RibbonBand[] }[] = []
  for (const row of kit.tram ?? []) {
    const pts = outlineFromFlat(row, 0, 0.1)
    if (pts.length < 2) continue
    paths.push({ pts, bands: bed }, { pts: offsetPath(pts, TRAM_GAUGE_M / 2), bands: rail }, { pts: offsetPath(pts, -TRAM_GAUGE_M / 2), bands: rail })
  }
  yield* ribbons(placer, ex, acc, paths, Math.min(maxDistM, TRAM_DETAIL_MAX_DIST_M), TRAM_STEP_M)
}

export const WATER = 0x2f5a5e
const WATER_MAX_DIST_M = 2_300

export interface WaterArea {
  levelM?: number
  rings: [number, number][][]
  a0: number
  a1: number
  l0: number
  l1: number
}

export function ringContains(ring: [number, number][], a: number, l: number): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ai, li] = ring[i]
    const [aj, lj] = ring[j]
    if (li > l !== lj > l && a < ((aj - ai) * (l - li)) / (lj - li) + ai) inside = !inside
  }
  return inside
}

/** Water areas of the kit in the stop frame, with a point test (outer ring minus holes). */
export function kitWater(kit: StationKitData): { areas: WaterArea[]; contains(a: number, l: number): boolean } {
  const areas: WaterArea[] = []
  for (const [index, poly] of (kit.water ?? []).entries()) {
    const rings = poly.map((r) => outlineFromFlat(r, 0, 0.1))
    if (rings[0].length < 3) continue
    let a0 = Infinity, a1 = -Infinity, l0 = Infinity, l1 = -Infinity
    for (const [a, l] of rings[0]) { a0 = Math.min(a0, a); a1 = Math.max(a1, a); l0 = Math.min(l0, l); l1 = Math.max(l1, l) }
    const level = kit.waterLevelsM?.[index]
    areas.push({ rings, a0, a1, l0, l1, ...(Number.isFinite(level) ? { levelM: level } : {}) })
  }
  return {
    areas,
    contains(a: number, l: number): boolean {
      for (const w of areas) {
        if (a < w.a0 || a > w.a1 || l < w.l0 || l > w.l1) continue
        if (ringContains(w.rings[0], a, l) && !w.rings.slice(1).some((h) => ringContains(h, a, l))) return true
      }
      return false
    }
  }
}

const WATER_MAX_EDGE_M = 250
/** Over a bore of the line the water follows the ground on its roof more closely. */
const WATER_OVER_BORE_EDGE_M = 20
const WATER_OVER_BORE_STEP_M = 8

function overBore(water: WaterArea, placer: KitPlacer, reachM: number): boolean {
  if (!placer.surveyed || !placer.departure) return false
  for (let past = 0; past < reachM; past += WATER_OVER_BORE_STEP_M) {
    const p = placer.departure(past), a = placer.fx * p.x + placer.fz * p.z, l = placer.lx * p.x + placer.lz * p.z
    if (a < water.a0 || a > water.a1 || l < water.l0 || l > water.l1 || !placer.surveyed(p.x, p.z)?.cover) continue
    if (ringContains(water.rings[0], a, l)) return true
  }
  return false
}

/** Rivers, canals, lakes and coastal seas near the stop as sheets hugging the ground; large polygons refine long edges so water conforms to terrain ramps without floating or sinking. */
export function* buildWater(kit: StationKitData, placer: KitPlacer, acc: Acc, maxDistM = WATER_MAX_DIST_M): Generator<void, void, void> {
  const c = rgb(WATER)
  for (const w of kitWater(kit).areas) {
    // At Qikiqtarjuaq and Pangnirtung, WorldStreamer's open sea sheet owns Broughton Channel / Pangnirtung Fjord at y = 0;
    // omitting the duplicate kit sea polygon avoids straight polygon shoreline cuts while keeping inland ponds.
    if (kit.id === 'qikiqtarjuaq' && w.a1 - w.a0 > 4000) continue
    if (kit.id === 'pangnirtung' && w.a1 - w.a0 > 10_000) continue
    const ca = (w.a0 + w.a1) / 2, cl = (w.l0 + w.l1) / 2
    if (Math.hypot(ca, cl) > maxDistM) continue
    // Maumee River at the swing span. The wide water triangles sample
    // both banks and otherwise interpolate across the opening at rail height.
    const maumee = kit.id === 'toledo' && ringContains(w.rings[0], 1010, -241)
    const level = maumee ? -6.3 : w.levelM ?? placer.waterLevel?.(w)
    // Keep the Cuyahoga continuous over the deep bed cut. The mapped
    // river is a quay mesh, lowered another 1.1 m in the renderer.
    const lift = kit.id === 'cleveland' && ringContains(w.rings[0], -1227, 55)
    // Long triangles from the Genesee bridge cut to the banks can dip
    // under the floodplain. Resolve the short transition beyond the outer deck.
    const genesee = kit.id === 'rochester' && w.a0 < -400 && w.a1 > -650 && w.l0 < 80 && w.l1 > -100
    // West and Mill River share their water with the station. Long shore
    // triangles otherwise climb over one deck and sink below the other bed.
    const channel = kit.id !== 'new-haven-union' ? undefined
      : ringContains(w.rings[0], -1522, 329) ? placer.line(-1568.5)
      : ringContains(w.rings[0], 2289, -305) ? placer.line(2510.5) : undefined
    const platte = kit.id === 'denver-union' && ringContains(w.rings[0], 1390, 415)
    const iqaluitInland = kit.id === 'iqaluit' && w.a1 - w.a0 <= 10_000
    const maxE = channel || iqaluitInland ? 24 : genesee || platte ? 12 : overBore(w, placer, maxDistM) ? WATER_OVER_BORE_EDGE_M : WATER_MAX_EDGE_M
    const maxE2 = maxE * maxE
    const contour = w.rings[0].map(([a, l]) => new THREE.Vector2(a, l))
    const holes = w.rings.slice(1).map((r) => r.map(([a, l]) => new THREE.Vector2(a, l)))
    const tris = THREE.ShapeUtils.triangulateShape(contour, holes)
    const pts = [...w.rings[0], ...w.rings.slice(1).flat()]
    if (w.a1 - w.a0 <= maxE && w.l1 - w.l0 <= maxE) {
      const base = acc.pos.length / 3
      for (const [a, l] of pts) {
        const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
        pushVert(acc, x, (level ?? placer.waterY?.(a, l) ?? placer.ground(x, z).high + WATER_LIFT_M), z, 0, 1, 0, c, SURF_GLASS)
      }
      for (const [i, j, k] of tris) upTri(acc, base + i, base + j, base + k)
      yield
      continue
    }
    // Conforming midpoint refinement: every edge > WATER_MAX_EDGE_M is bisected identically by both incident triangles (0 T-junctions).
    const vertCache = new Map<string, number>()
    const vertOf = (a: number, l: number): number => {
      const key = `${Math.round(a * 10)},${Math.round(l * 10)}`
      let idx = vertCache.get(key)
      if (idx === undefined) {
        const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
        const inChannel = lift && Math.abs(a + 1227) < 100 && Math.abs(l - 55) < 80
        let y = inChannel ? -0.6 : level ?? placer.waterY?.(a, l) ?? placer.ground(x, z).high + WATER_LIFT_M
        if (channel?.y !== undefined) {
          const distance = Math.hypot(x - channel.x, z - channel.z)
          // Match the surveyed opening near the tracks and meet the rest of
          // the polygon gradually. The quay shader lowers the baked surface.
          y += (channel.y - 3.5 + QUAY_DROP_M - y) * THREE.MathUtils.smoothstep(170 - distance, 0, 110)
        }
        idx = pushVert(acc, x, y, z, 0, 1, 0, c, SURF_GLASS)
        vertCache.set(key, idx)
      }
      return idx
    }
    const long = (d2: number, a: [number, number], b: [number, number]) =>
      d2 > maxE2 || (lift && d2 > 12 ** 2 &&
        Math.min(a[0], b[0]) < -1137 && Math.max(a[0], b[0]) > -1317 &&
        Math.min(a[1], b[1]) < 105 && Math.max(a[1], b[1]) > 5)
    const refine = (p0: [number, number], p1: [number, number], p2: [number, number], depth: number): void => {
      const d01 = (p1[0] - p0[0]) ** 2 + (p1[1] - p0[1]) ** 2
      const d12 = (p2[0] - p1[0]) ** 2 + (p2[1] - p1[1]) ** 2
      const d20 = (p0[0] - p2[0]) ** 2 + (p0[1] - p2[1]) ** 2
      const l01 = long(d01, p0, p1), l12 = long(d12, p1, p2), l20 = long(d20, p2, p0)
      const count = (l01 ? 1 : 0) + (l12 ? 1 : 0) + (l20 ? 1 : 0)
      if (count === 0 || depth >= 8) {
        upTri(acc, vertOf(p0[0], p0[1]), vertOf(p1[0], p1[1]), vertOf(p2[0], p2[1]))
        return
      }
      const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5]
      if (count === 3) {
        const m01 = mid(p0, p1), m12 = mid(p1, p2), m20 = mid(p2, p0)
        refine(p0, m01, m20, depth + 1)
        refine(m01, p1, m12, depth + 1)
        refine(m20, m12, p2, depth + 1)
        refine(m01, m12, m20, depth + 1)
        return
      }
      if (count === 1) {
        const [a, b, d] = l01 ? [p0, p1, p2] : l12 ? [p1, p2, p0] : [p2, p0, p1]
        const m = mid(a, b)
        refine(a, m, d, depth + 1)
        refine(m, b, d, depth + 1)
        return
      }
      // Exactly 2 long edges: rotate so (a,b) and (b,d) are long and (d,a) is short.
      const [a, b, d] = !l20 ? [p0, p1, p2] : !l01 ? [p1, p2, p0] : [p2, p0, p1]
      const mab = mid(a, b), mbd = mid(b, d)
      refine(mab, b, mbd, depth + 1)
      const diag1 = (a[0] - mbd[0]) ** 2 + (a[1] - mbd[1]) ** 2
      const diag2 = (d[0] - mab[0]) ** 2 + (d[1] - mab[1]) ** 2
      if (diag1 <= diag2) {
        refine(a, mab, mbd, depth + 1)
        refine(a, mbd, d, depth + 1)
      } else {
        refine(a, mab, d, depth + 1)
        refine(mab, mbd, d, depth + 1)
      }
    }
    for (let t = 0; t < tris.length; t++) {
      const [i, j, k] = tris[t]
      refine(pts[i], pts[j], pts[k], 0)
      if ((t & 63) === 63) yield
    }
    yield
  }
}

const treeClearanceGraphs = new WeakMap<object, SerializedRoadGraph>()

/** Skip the offline search entirely in well mapped kits. */
export const STREET_TREE_SYNTH_MAX_OSM = 100
const VERGE_TREE_MAX_RADIUS_M = STATION_KIT_TREE_CORE_M
const VERGE_TREE_STEP_M = 22
const VERGE_TREE_MIN_SPACING_M = 12
const VERGE_TREE_MAX_COUNT = 2_000
const VERGE_TREE_ROAD_CLEAR_M = 3.0
const VERGE_TREE_BUILDING_CLEAR_M = 3.5
const VERGE_TREE_RAIL_CLEAR_M = 12
const VERGE_TREE_STOP_SIGHTLINE_M = 48
const PARK_TREE_STEP_M = 10.5
const PARK_TREE_MIN_SPACING_M = 7.5
const PARK_TREE_MAX_COUNT = 650
const PARK_TREE_EDGE_MARGIN_M = 1.5

function ringMinEdgeDist(ring: readonly [number, number][], a: number, l: number): number {
  let best = Infinity
  for (let i = 0, n = ring.length; i < n; i++) {
    const [a0, l0] = ring[i], [a1, l1] = ring[(i + 1) % n]
    const d = pointToSegDist2D(a, l, a0, l0, a1, l1)
    if (d < best) best = d
  }
  return best
}

/**
 * Synthesizes deterministic verge street trees (flat decimetre `[a0, l0, ...]` pairs) along ground-level `cls 4..6`
 * residential/collector roads and in the gardens behind them in sparsely mapped towns. Every tree is
 * kept strictly clear of rail ballast, yard/station sightlines, all drivable roads, footways, building footprints,
 * parking lots, and water.
 */
export function synthesizeVergeStreetTrees(
  kit: Partial<Pick<StationKitData, 'id' | 'trees' | 'rimTrees' | 'gardenCover' | 'railGuide' | 'railMain' | 'bf' | 'e' | 'tram' | 'decks' | 'roads' | 'footways' | 'a' | 'b' | 'station' | 'canopies' | 'platforms' | 'water' | 'parking' | 'rails' | 'green' | 'greenClasses'>>,
  placer: KitPlacer,
  ex: KitExclusion
): number[] {
  if (kit.id && treelessStations.has(kit.id)) return []
  const osmTreeCount = Math.floor((kit.trees?.length ?? 0) / 2)
  if (osmTreeCount >= STREET_TREE_SYNTH_MAX_OSM || (!kit.roads?.length && !kit.green?.length)) return []

  const cellM = 20
  const roadGrid = new Map<string, [number, number, number, number, number][]>()
  const eligibleRoads: { idx: number; halfWidthM: number; pts: [number, number][] }[] = []

  const addSegToGrid = (grid: Map<string, [number, number, number, number, number][]>, a0: number, l0: number, a1: number, l1: number, half: number, pad: number) => {
    const ga0 = Math.floor((Math.min(a0, a1) - pad) / cellM), ga1 = Math.floor((Math.max(a0, a1) + pad) / cellM)
    const gl0 = Math.floor((Math.min(l0, l1) - pad) / cellM), gl1 = Math.floor((Math.max(l0, l1) + pad) / cellM)
    const seg: [number, number, number, number, number] = [a0, l0, a1, l1, half]
    for (let ga = ga0; ga <= ga1; ga++) {
      for (let gl = gl0; gl <= gl1; gl++) {
        const k = `${ga},${gl}`
        let list = grid.get(k)
        if (!list) grid.set(k, (list = []))
        list.push(seg)
      }
    }
  }

  let residentialM = 0
  const graph = treeClearanceGraphs.get(kit)
  const addRoadSegs = (rows: number[][], clearanceOnly: boolean) => {
    for (let ri = 0; ri < rows.length; ri++) {
      const row = rows[ri]
      const dec = decodeKitRoad(row)
      if (dec.layer < 0) continue
      const eligible = !clearanceOnly && !dec.bridge && dec.layer === 0 && dec.cls >= 4 && dec.cls <= 6
      const pts = outlineFromFlat(row, dec.coordOffset, 0.1)
      if (pts.length < 2) continue
      let anyNear = false
      for (let i = 0; i + 1 < pts.length; i++) {
        const [a0, l0] = pts[i], [a1, l1] = pts[i + 1]
        if (pointToSegDist2D(0, 0, a0, l0, a1, l1) > VERGE_TREE_MAX_RADIUS_M + 40) continue
        anyNear = true
        if (eligible) residentialM += Math.hypot(a1 - a0, l1 - l0)
        addSegToGrid(roadGrid, a0, l0, a1, l1, dec.halfWidthM, dec.halfWidthM + VERGE_TREE_ROAD_CLEAR_M + 1)
      }
      if (anyNear && eligible) {
        eligibleRoads.push({ idx: ri, halfWidthM: dec.halfWidthM, pts })
      }
    }
  }
  addRoadSegs(kit.roads ?? [], false)
  if (graph) addRoadSegs(graph.edges, true)
  // A short street with forty mapped trees needs no fill. The same count on
  // twenty kilometres of streets leaves entire neighbourhoods empty.
  if (osmTreeCount >= 40 && residentialM < osmTreeCount * 100) return []
  const junctions = roadJunctions({ roads: kit.roads ?? [] } as StationKitData)
  for (const [key, rows] of junctions) {
    const [a, l] = key.split(',').map(v => Number(v) / 10)
    const radius = 7 + Math.max(...rows.map(i => decodeKitRoad(kit.roads![i]).halfWidthM))
    addSegToGrid(roadGrid, a, l, a, l, radius, radius + VERGE_TREE_ROAD_CLEAR_M)
  }

  const footGrid = new Map<string, [number, number, number, number, number][]>()
  for (const flat of kit.footways ?? []) {
    const pts = outlineFromFlat(flat, 0, 0.1)
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a0, l0] = pts[i], [a1, l1] = pts[i + 1]
      if (pointToSegDist2D(0, 0, a0, l0, a1, l1) > VERGE_TREE_MAX_RADIUS_M + 20) continue
      addSegToGrid(footGrid, a0, l0, a1, l1, FOOTWAY_HALF_M, FOOTWAY_HALF_M + 1.5)
    }
  }

  const railGrid = new Map<string, [number, number, number, number, number][]>()
  const yard = railYardAt(kit, placer)
  const paths = alignedKitRailPaths(kit, placer).concat((kit.tram ?? []).map(row => outlineFromFlat(row, 0, 0.1)))
  for (const pts of paths) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a0, l0] = pts[i], [a1, l1] = pts[i + 1]
      if (pointToSegDist2D(0, 0, a0, l0, a1, l1) > VERGE_TREE_MAX_RADIUS_M + 30) continue
      addSegToGrid(railGrid, a0, l0, a1, l1, VERGE_TREE_RAIL_CLEAR_M, VERGE_TREE_RAIL_CLEAR_M + 1)
    }
  }

  interface PolyItem { ring: [number, number][]; a0: number; a1: number; l0: number; l1: number; margin: number }
  const polyGrid = new Map<string, PolyItem[]>()
  const addPoly = (ring: [number, number][], margin: number) => {
    if (ring.length < 3) return
    let a0 = Infinity, a1 = -Infinity, l0 = Infinity, l1 = -Infinity
    for (const [a, l] of ring) {
      if (a < a0) a0 = a; if (a > a1) a1 = a
      if (l < l0) l0 = l; if (l > l1) l1 = l
    }
    const limit = VERGE_TREE_MAX_RADIUS_M + margin
    if (a0 > limit || a1 < -limit || l0 > limit || l1 < -limit) return
    const item: PolyItem = { ring, a0, a1, l0, l1, margin }
    const ga0 = Math.floor((a0 - margin) / cellM), ga1 = Math.floor((a1 + margin) / cellM)
    const gl0 = Math.floor((l0 - margin) / cellM), gl1 = Math.floor((l1 + margin) / cellM)
    for (let ga = ga0; ga <= ga1; ga++) {
      for (let gl = gl0; gl <= gl1; gl++) {
        const k = `${ga},${gl}`
        let list = polyGrid.get(k)
        if (!list) polyGrid.set(k, (list = []))
        list.push(item)
      }
    }
  }
  for (const row of kit.a ?? []) addPoly(outlineFromFlat(row, 5, 0.1), VERGE_TREE_BUILDING_CLEAR_M)
  for (const rows of [kit.b, kit.bf, kit.e]) {
    for (const row of rows ?? []) addPoly(outlineFromFlat(row, 1, 1), VERGE_TREE_BUILDING_CLEAR_M)
  }
  for (const row of graph?.junctions ?? []) addPoly(outlineFromFlat(row, 2, 0.1), VERGE_TREE_ROAD_CLEAR_M)
  for (const row of kit.decks ?? []) addPoly(outlineFromFlat(row, 0, 0.1), 3)
  kit.green?.forEach((row, i) => {
    if (kit.greenClasses?.[i]) addPoly(outlineFromFlat(row, 0, 0.1), 3)
  })
  if (kit.station?.pts?.length) addPoly(outlineFromFlat(kit.station.pts, 0, 0.1), VERGE_TREE_BUILDING_CLEAR_M + 2)
  for (const row of kit.canopies ?? []) addPoly(outlineFromFlat(row, 1, 0.1), VERGE_TREE_BUILDING_CLEAR_M)
  for (const row of kit.platforms ?? []) {
    const pts = outlineFromFlat(row.slice(3) as number[], 0, 0.1)
    if (pts.length >= 3) addPoly(pts, VERGE_TREE_BUILDING_CLEAR_M)
  }
  for (const flat of kit.parking ?? []) addPoly(outlineFromFlat(flat, 0, 0.1), 3)

  const water = kitWater(kit as StationKitData)
  const treeCellM = VERGE_TREE_MIN_SPACING_M
  const treeGrid = new Map<string, [number, number][]>()
  const registerTree = (a: number, l: number) => {
    const k = `${Math.floor(a / treeCellM)},${Math.floor(l / treeCellM)}`
    let list = treeGrid.get(k)
    if (!list) treeGrid.set(k, (list = []))
    list.push([a, l])
  }
  for (const src of [kit.trees, kit.rimTrees]) {
    if (!src) continue
    for (let i = 0; i + 1 < src.length; i += 2) registerTree(src[i] / 10, src[i + 1] / 10)
  }

  const hitsGridSeg = (grid: Map<string, [number, number, number, number, number][]>, a: number, l: number, extra: number): boolean => {
    const list = grid.get(`${Math.floor(a / cellM)},${Math.floor(l / cellM)}`)
    if (!list) return false
    for (let i = 0; i < list.length; i++) {
      const [a0, l0, a1, l1, half] = list[i]
      if (pointToSegDist2D(a, l, a0, l0, a1, l1) < half + extra) return true
    }
    return false
  }

  const hitsPoly = (a: number, l: number): boolean => {
    const list = polyGrid.get(`${Math.floor(a / cellM)},${Math.floor(l / cellM)}`)
    if (!list) return false
    for (let i = 0; i < list.length; i++) {
      const p = list[i]
      if (a < p.a0 - p.margin || a > p.a1 + p.margin || l < p.l0 - p.margin || l > p.l1 + p.margin) continue
      if (ringContains(p.ring, a, l) || ringMinEdgeDist(p.ring, a, l) < p.margin) return true
    }
    return false
  }

  const tooCloseToTree = (a: number, l: number, minSpacing = VERGE_TREE_MIN_SPACING_M): boolean => {
    const ca = Math.floor(a / treeCellM), cl = Math.floor(l / treeCellM)
    for (let da = -1; da <= 1; da++) {
      for (let dl = -1; dl <= 1; dl++) {
        const list = treeGrid.get(`${ca + da},${cl + dl}`)
        if (!list) continue
        for (let i = 0; i < list.length; i++) {
          if (Math.hypot(a - list[i][0], l - list[i][1]) < minSpacing) return true
        }
      }
    }
    return false
  }

  const canPlace = (a: number, l: number, minSpacing = VERGE_TREE_MIN_SPACING_M): boolean => {
    const dist = Math.hypot(a, l)
    if (dist < VERGE_TREE_STOP_SIGHTLINE_M || dist > VERGE_TREE_MAX_RADIUS_M) return false
    if (water.contains(a, l) || water.contains(a + 2, l) || water.contains(a - 2, l) || water.contains(a, l + 2) || water.contains(a, l - 2)) return false
    const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
    const [ga, gl] = placer.track(x, z)
    if (yard(a, l) || (ga < ex.trackEndAlong + 10 && Math.abs(gl) < (Math.abs(ga) < 250 ? 48 : 20))) return false
    if (ga < ex.trackEndAlong + 10 && gl > ex.trackMinLeft - 8 && gl < ex.trackMaxLeft + 8) return false
    if (ex.tracksAt?.(ga).some(left => Math.abs(gl - left) < 12)) return false
    if (ex.ballast.some((b) => ga > b.along0 - 6 && ga < b.along1 + 6 && gl > b.left0 - 6 && gl < b.left1 + 6)) return false
    if (ex.boxes.some((b) => ga > b.along0 - 8 && ga < b.along1 + 8 && gl > b.left0 - 8 && gl < b.left1 + 8)) return false
    if (ex.rails.some((r) => ga > r.along0 - 6 && ga < r.along1 + 6 && Math.abs(gl - r.left) < 10)) return false
    if (hitsGridSeg(railGrid, a, l, 0)) return false
    if (hitsGridSeg(roadGrid, a, l, VERGE_TREE_ROAD_CLEAR_M)) return false
    if (hitsGridSeg(footGrid, a, l, 0.9)) return false
    if (hitsPoly(a, l)) return false
    if (tooCloseToTree(a, l, minSpacing)) return false
    return true
  }

  // Stable shuffled order spreads a bounded supply across outer blocks too.
  eligibleRoads.sort((u, v) => hash(u.idx + 31) - hash(v.idx + 31))

  const out: number[] = []
  let placed = 0
  // Check exactly the decimetre coordinates that survive packing.
  const plant = (a: number, l: number, spacing = VERGE_TREE_MIN_SPACING_M) => {
    const x = Math.round(a * 10), y = Math.round(l * 10)
    if (!canPlace(x / 10, y / 10, spacing)) return
    registerTree(x / 10, y / 10)
    out.push(x, y)
    placed++
  }

  // 1. Prioritize deterministic park tree clusters inside OSM `green` polygons (class 0 = park/forest/cemetery only,
  // excluding sports pitches and playgrounds), keeping strictly clear of roads/paths, water, buildings, and rails.
  const green = kit.green ?? []
  const greenClasses = kit.greenClasses ?? []
  if (green.length) {
    const parks: { idx: number; ring: [number, number][]; a0: number; a1: number; l0: number; l1: number; dist: number }[] = []
    for (let gi = 0; gi < green.length; gi++) {
      if ((greenClasses[gi] ?? 0) !== 0) continue
      const ring = outlineFromFlat(green[gi], 0, 0.1)
      if (ring.length < 3) continue
      let a0 = Infinity, a1 = -Infinity, l0 = Infinity, l1 = -Infinity
      for (const [a, l] of ring) {
        if (a < a0) a0 = a; if (a > a1) a1 = a
        if (l < l0) l0 = l; if (l > l1) l1 = l
      }
      if (a1 - a0 < 6 || l1 - l0 < 6) continue
      const dist = Math.hypot((a0 + a1) * 0.5, (l0 + l1) * 0.5)
      if (dist > VERGE_TREE_MAX_RADIUS_M + 120) continue
      parks.push({ idx: gi, ring, a0, a1, l0, l1, dist })
    }
    parks.sort((u, v) => u.dist - v.dist || u.idx - v.idx)
    const parkCap = PARK_TREE_MAX_COUNT
    for (const park of parks) {
      if (placed >= parkCap) break
      const ga0 = Math.max(-VERGE_TREE_MAX_RADIUS_M, park.a0 + PARK_TREE_EDGE_MARGIN_M)
      const ga1 = Math.min(VERGE_TREE_MAX_RADIUS_M, park.a1 - PARK_TREE_EDGE_MARGIN_M)
      const gl0 = Math.max(-VERGE_TREE_MAX_RADIUS_M, park.l0 + PARK_TREE_EDGE_MARGIN_M)
      const gl1 = Math.min(VERGE_TREE_MAX_RADIUS_M, park.l1 - PARK_TREE_EDGE_MARGIN_M)
      for (let a = ga0; a <= ga1 && placed < parkCap; a += PARK_TREE_STEP_M) {
        for (let l = gl0; l <= gl1 && placed < parkCap; l += PARK_TREE_STEP_M) {
          const seed = park.idx * 131.7 + Math.round(a) * 11.3 + Math.round(l) * 7.9
          if (hash(seed) > 0.82) continue
          const ca = a + (hash(seed + 2.1) - 0.5) * PARK_TREE_STEP_M * 0.76
          const cl = l + (hash(seed + 5.7) - 0.5) * PARK_TREE_STEP_M * 0.76
          if (!ringContains(park.ring, ca, cl) || ringMinEdgeDist(park.ring, ca, cl) < PARK_TREE_EDGE_MARGIN_M) continue
          plant(ca, cl, PARK_TREE_MIN_SPACING_M)
        }
      }
    }
  }

  const streetCap = placed + Math.min(VERGE_TREE_MAX_COUNT, Math.ceil(residentialM / 11))
  for (const road of eligibleRoads) {
    if (placed >= streetCap) break
    let accum = hash(road.idx * 13.7 + 2.3) * VERGE_TREE_STEP_M
    for (let i = 0; i + 1 < road.pts.length && placed < streetCap; i++) {
      const [a0, l0] = road.pts[i], [a1, l1] = road.pts[i + 1]
      const segLen = Math.hypot(a1 - a0, l1 - l0)
      if (segLen < 6) continue
      const ta = (a1 - a0) / segLen, tl = (l1 - l0) / segLen
      const pa = -tl, pl = ta
      let s = VERGE_TREE_STEP_M - accum
      while (s < segLen - 3 && placed < streetCap) {
        const ba = a0 + ta * s, bl = l0 + tl * s
        for (const side of [-1, 1] as const) {
          if (placed >= streetCap) break
          const seed = road.idx * 97.3 + i * 19.1 + Math.round(s) * 3.7 + side * 5.3
          if (hash(seed) > 0.78) continue
          const off = road.halfWidthM + 4.2 + (hash(seed + 1.9) - 0.5) * 0.7
          const alongJit = (hash(seed + 4.1) - 0.5) * 3.0
          const ca = ba + pa * side * off + ta * alongJit
          const cl = bl + pl * side * off + tl * alongJit
          plant(ca, cl)
          // A second staggered row reaches gardens, with gaps for open lawns.
          if (placed < streetCap && hash(seed + 6) < 0.65) {
            const back = side * (road.halfWidthM + 15 + hash(seed + 8) * 26)
            plant(ba + pa * back, bl + pl * back)
          }
        }
        s += VERGE_TREE_STEP_M
      }
      accum = segLen - (s - VERGE_TREE_STEP_M)
      if (accum < 0 || accum > VERGE_TREE_STEP_M) accum = 0
    }
  }
  // A short side street rarely describes the back of its block. Use the
  // actual small house outlines in surveyed garden or wooded districts.
  if (kit.gardenCover || kit.rimTrees?.length) {
    const yardCap = placed + 1_400
    for (const rows of [kit.a, kit.b]) {
      const near = rows === kit.a
      for (const row of rows ?? []) {
        if (placed >= yardCap) break
        const ring = outlineFromFlat(row, near ? 5 : 1, near ? 0.1 : 1)
        if (ring.length < 3) continue
        const [a, l] = centroid(ring)
        if (Math.hypot(a, l) > VERGE_TREE_MAX_RADIUS_M) continue
        const radius = Math.max(...ring.map(([x, y]) => Math.hypot(x - a, y - l)))
        if (radius < 3 || radius > 16) continue
        const angle = hash(a * 13 + l * 37) * Math.PI * 2
        for (const side of [-1, 1]) {
          const d = side * (radius + 7 + 14 * hash(l * 37 + side))
          if (placed < yardCap) plant(a + d * Math.cos(angle), l + d * Math.sin(angle), 9)
        }
      }
    }
  }

  // Continue mapped woodland fringes in small groups, never across a field
  // just because its town has few mapped trees. Rim rows are in decimetres.
  const rim = kit.rimTrees ?? []
  const fringeCap = placed + Math.min(3_200, rim.length)
  for (let j = 0; j < 6 && placed < fringeCap; j++) {
    for (let i = 0; i + 1 < rim.length && placed < fringeCap; i += 2) {
      const seed = i * 7 + j, angle = hash(seed + 0.27) * Math.PI * 2
      const d = 12 + hash(seed + 0.83) * 85
      plant(rim[i] / 10 + Math.cos(angle) * d, rim[i + 1] / 10 + Math.sin(angle) * d, PARK_TREE_MIN_SPACING_M)
    }
  }
  return out
}

/** Extracts drivable station-kit roads as world-space `RoadClearanceSegment` entries for greenery/fence exclusion.
 *  When `includeElevated` is true, bridge/elevated decks (`bridge || layer > 0`) are also emitted with an estimated
 *  finite height above `anchor.y` so tall trees (`aboveM = 16`) stay out of viaduct decks without blocking low shrubs
 *  (`aboveM = 2.5`) or surface fences. */
export function extractKitRoadClearanceSegments(
  kit: Pick<StationKitData, 'roads' | 'deckRoads'>,
  placer: KitPlacer,
  anchor: { x: number; y?: number; z: number },
  includeElevated = false
): RoadClearanceSegment[] {
  const out: RoadClearanceSegment[] = []
  for (const row of kit.deckRoads ?? kit.roads ?? []) {
    const dec = decodeKitRoad(row)
    if (dec.cls > ZEBRA_CLASS_MAX || dec.layer < 0) continue
    const elevated = dec.bridge || dec.layer > 0
    if (elevated && !includeElevated) continue
    const deckY = elevated && Number.isFinite(anchor.y) ? (anchor.y as number) + Math.max(1, dec.layer) * 4.0 : Number.NaN
    // Elevated motorway/ramp decks carry parapets and shoulders wider than bare lane OSM tags.
    const halfM = elevated && dec.cls <= 1 ? Math.max(dec.halfWidthM, 3.0) : dec.halfWidthM
    const pts = outlineFromFlat(row, dec.coordOffset, 0.1)
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a0, l0] = pts[i], [a1, l1] = pts[i + 1]
      out.push({
        ax: placer.fx * a0 + placer.lx * l0 + anchor.x,
        az: placer.fz * a0 + placer.lz * l0 + anchor.z,
        bx: placer.fx * a1 + placer.lx * l1 + anchor.x,
        bz: placer.fz * a1 + placer.lz * l1 + anchor.z,
        yA: deckY,
        yB: deckY,
        halfM
      })
    }
  }
  return out
}

/** Street and park trees from OSM (plus deterministic fill in sparsely mapped blocks), kept off ballast AND road carriageways (+ curb clearance buffer). */
export function* collectStreetTrees(kit: StationKitData, placer: KitPlacer, ex: KitExclusion, anchor: { x: number; z: number }, stopS: number, out: number[]): Generator<void, void, void> {
  const synth =
    kit.vergeTrees !== undefined
      ? kit.vergeTrees
      : Math.floor((kit.trees?.length ?? 0) / 2) < STREET_TREE_SYNTH_MAX_OSM && (kit.roads?.length ?? 0) > 0
        ? synthesizeVergeStreetTrees(kit, placer, ex)
        : []
  // Build a fast spatial grid of surface drivable roads so baked/OSM/rim/verge trees never spawn inside asphalt.
  const cellM = 24
  const roadGrid = new Map<string, [number, number, number, number, number][]>()
  for (const row of kit.roads ?? []) {
    const dec = decodeKitRoad(row)
    if (dec.bridge || dec.layer !== 0 || dec.cls > ZEBRA_CLASS_MAX) continue
    const pts = outlineFromFlat(row, dec.coordOffset, 0.1)
    const pad = dec.halfWidthM + ROAD_GREENERY_MARGIN_M + 1
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a0, l0] = pts[i], [a1, l1] = pts[i + 1]
      const seg: [number, number, number, number, number] = [a0, l0, a1, l1, dec.halfWidthM]
      const ga0 = Math.floor((Math.min(a0, a1) - pad) / cellM)
      const ga1 = Math.floor((Math.max(a0, a1) + pad) / cellM)
      const gl0 = Math.floor((Math.min(l0, l1) - pad) / cellM)
      const gl1 = Math.floor((Math.max(l0, l1) + pad) / cellM)
      for (let ga = ga0; ga <= ga1; ga++) {
        for (let gl = gl0; gl <= gl1; gl++) {
          const k = `${ga},${gl}`
          let list = roadGrid.get(k)
          if (!list) roadGrid.set(k, (list = []))
          list.push(seg)
        }
      }
    }
  }
  const onCarriageway = (a: number, l: number): boolean => {
    const list = roadGrid.get(`${Math.floor(a / cellM)},${Math.floor(l / cellM)}`)
    if (!list) return false
    for (let i = 0; i < list.length; i++) {
      const [a0, l0, a1, l1, half] = list[i]
      if (pointToSegDist2D(a, l, a0, l0, a1, l1) < half + ROAD_GREENERY_MARGIN_M) return true
    }
    return false
  }
  const excluded = kit.excludedTreeIndices?.length ? new Set(kit.excludedTreeIndices) : null
  const trees = kit.trees ?? []
  const visible = excluded ? trees.filter((_, i) => !excluded.has(i >> 1)) : trees
  const pts = [...visible, ...(kit.rimTrees ?? []), ...synth]
  for (let i = 0; i + 1 < pts.length; i += 2) {
    if ((i & 127) === 126) yield
    const a = pts[i] / 10, l = pts[i + 1] / 10
    if (onCarriageway(a, l)) continue
    const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
    const [ga, gl] = placer.track(x, z)
    if (ex.ballast.some((b) => ga > b.along0 && ga < b.along1 && gl > b.left0 - 3 && gl < b.left1 + 3)) continue
    const infill = i >= pts.length - synth.length
    const scale = (infill ? 0.93 : 0.7) + hash(i * 0.85 + 3) * 0.3
    out.push(x + anchor.x, z + anchor.z, stopS + Math.min(ga, ex.trackEndAlong), scale)
  }
}

/** Ground reaches this far under the shoulder of the bed, so no terrain shows between them. */
const RAIL_BED_TUCK_M = 0.2
const TRACKSIDE_SPLIT_M = 20
/** Trackside paving within this distance of a track bed is railway ground whatever the city around it. */
const TRACKSIDE_YARD_M = 12
const BALLAST = [0x5c5852, 0x57534d]

function subtract(spans: [number, number][], cut: [number, number]): [number, number][] {
  const out: [number, number][] = []
  for (const [a, b] of spans) {
    if (cut[1] <= a || cut[0] >= b) out.push([a, b])
    else {
      if (cut[0] > a) out.push([a, cut[0]])
      if (cut[1] < b) out.push([cut[1], b])
    }
  }
  return out
}

const YARD_CELL_M = 8
const YARD_REACH_CELLS = 2
const YARD_REACH_M = 20
/** The ballast of a yard ends this far outside its outermost track. */
const YARD_SHOULDER_M = 6
/** Tracks closer than this are one track, a crossover or a switch. */
const YARD_TRACK_GAP_M = 3
const YARD_MIN_TRACKS = 3

export type RailYard = (a: number, l: number) => boolean

/** True between, and just outside, at least three surveyed tracks side by side within about 20 m: the ground of a railway yard. */
export const railYardAt = (...on: Parameters<typeof railYardSteps>): RailYard => finishSteps(railYardSteps(...on))

export function* railYardSteps(kit: Pick<StationKitData, 'rails' | 'railGuide'>, placer?: KitPlacer): Steps<RailYard> {
  const cells = new Map<string, Set<number>>()
  const segs: [number, number, number, number][] = []
  let paths = 0
  for (const points of alignedKitRailPaths(kit, placer)) {
    if (++paths % 48 === 0) yield
    for (let k = 0; k + 1 < points.length; k++) {
      const [a0, l0] = points[k], [a1, l1] = points[k + 1]
      const n = Math.max(1, Math.ceil(Math.hypot(a1 - a0, l1 - l0) / (YARD_CELL_M / 2)))
      for (let i = 0; i <= n; i++) {
        const key = `${Math.floor((a0 + ((a1 - a0) * i) / n) / YARD_CELL_M)},${Math.floor((l0 + ((l1 - l0) * i) / n) / YARD_CELL_M)}`
        const ids = cells.get(key) ?? new Set<number>()
        cells.set(key, ids.add(segs.length))
      }
      segs.push([a0, l0, a1, l1])
    }
  }
  yield
  const blocks = new Set<string>()
  const perBlock = (2 * GROUND_CELL_M) / YARD_CELL_M
  for (const key of cells.keys()) {
    const [ca, cl] = key.split(',').map(Number)
    for (const da of [-1, 1]) for (const dl of [-YARD_REACH_CELLS, YARD_REACH_CELLS]) blocks.add(`${Math.floor((ca + da) / perBlock)},${Math.floor((cl + dl) / perBlock)}`)
  }
  /** Tracks cut by the line across the nearest track: a way that the map splits, or a crossover, adds none. */
  const tracksAcross = (ca: number, cl: number) => {
    const near = new Set<number>()
    for (let i = -YARD_REACH_CELLS; i <= YARD_REACH_CELLS; i++) for (let j = -YARD_REACH_CELLS; j <= YARD_REACH_CELLS; j++) for (const id of cells.get(`${ca + i},${cl + j}`) ?? []) near.add(id)
    if (near.size < YARD_MIN_TRACKS) return 0
    const a = (ca + 0.5) * YARD_CELL_M, l = (cl + 0.5) * YARD_CELL_M
    let best = Infinity, ua = 1, ul = 0
    for (const id of near) {
      const [a0, l0, a1, l1] = segs[id]
      const da = a1 - a0, dl = l1 - l0, len2 = da * da + dl * dl
      if (len2 < 1e-6) continue
      const t = Math.max(0, Math.min(1, ((a - a0) * da + (l - l0) * dl) / len2))
      const d = Math.hypot(a0 + da * t - a, l0 + dl * t - l)
      if (d < best) [best, ua, ul] = [d, da / Math.sqrt(len2), dl / Math.sqrt(len2)]
    }
    const cuts: number[] = []
    for (const id of near) {
      const [a0, l0, a1, l1] = segs[id]
      const s0 = (a0 - a) * ua + (l0 - l) * ul, s1 = (a1 - a) * ua + (l1 - l) * ul
      if (s0 === s1 || s0 * s1 > 0) continue
      const t = s0 / (s0 - s1)
      const left = (a0 + (a1 - a0) * t - a) * -ul + (l0 + (l1 - l0) * t - l) * ua
      if (Math.abs(left) <= YARD_REACH_M) cuts.push(left)
    }
    if (Math.min(...cuts) > YARD_SHOULDER_M || Math.max(...cuts) < -YARD_SHOULDER_M) return 0
    let count = 0, last = -Infinity
    for (const left of cuts.sort((p, q) => p - q)) if (left - last >= YARD_TRACK_GAP_M) [count, last] = [count + 1, left]
    return count
  }
  const known = new Map<string, boolean>()
  return (a, l) => {
    const ca = Math.floor(a / YARD_CELL_M), cl = Math.floor(l / YARD_CELL_M)
    if (!blocks.has(`${Math.floor(ca / perBlock)},${Math.floor(cl / perBlock)}`)) return false
    const key = `${ca},${cl}`
    let yard = known.get(key)
    if (yard === undefined) known.set(key, (yard = tracksAcross(ca, cl) >= YARD_MIN_TRACKS))
    return yard
  }
}

const SURVEYED_BED_M = 6
const SURVEYED_BED_RIGHT_M = 12
const SURVEYED_BANK_M = 1

/**
 * Ground beside the game line inside the city: ballast next to and between the tracks, paving out to TRACKSIDE_HALF_M.
 * Rail beds stay clear. With `classOf`, paving farther than TRACKSIDE_YARD_M from any track takes the city ground class
 * instead (open fields keep the terrain), so a small station does not get a 200 m wide paved band. In a small town (`classOf.town`) the ground class starts at the ballast.
 */
export function* buildTrackside(placer: KitPlacer, ex: KitExclusion, acc: Acc, radiusM: number, water?: ReturnType<typeof kitWater>, classOf?: ReturnType<typeof groundClasses>): Generator<void, void, void> {
  const n = Math.ceil(radiusM / TRACKSIDE_STEP_M), yardM = classOf?.town ? TOWN_YARD_M : TRACKSIDE_YARD_M
  for (let k = -n; k < n; k++) {
    yield
    const a0 = k * TRACKSIDE_STEP_M
    const a1 = Math.min(a0 + TRACKSIDE_STEP_M, ex.trackEndAlong)
    if (a1 <= a0) continue
    const p0 = placer.line(a0), p1 = placer.line(a1)
    const far = Math.max(Math.hypot(p0.x, p0.z), Math.hypot(p1.x, p1.z))
    if (far > radiusM) continue
    const yard = ex.boxes[0], paved = (a: number) => !yard || (a > yard.along0 - FORECOURT_M && a < yard.along1 + FORECOURT_M), atPlatforms = paved((a0 + a1) / 2)
    let clear: [number, number][] = [[-TRACKSIDE_HALF_M, TRACKSIDE_HALF_M]]
    for (const r of ex.rails) if (r.along0 < a1 && r.along1 > a0) clear = subtract(clear, [r.left - RAIL_BED_HALF_M, r.left + RAIL_BED_HALF_M])
    let paving = clear
    const ballast: [number, number][] = []
    for (const b of ex.ballast) {
      if (b.along1 <= a0 || b.along0 >= a1) continue
      paving = subtract(paving, [b.left0, b.left1])
    }
    for (const [l0, l1] of clear) {
      let rest: [number, number][] = [[l0, l1]]
      for (const [p0l, p1l] of paving) rest = subtract(rest, [p0l, p1l])
      ballast.push(...rest)
    }
    const tracks: [number, number][] = [...ex.rails.filter((r) => r.along0 < a1 && r.along1 > a0).map((r): [number, number] => [r.left - RAIL_BED_HALF_M, r.left + RAIL_BED_HALF_M]), ...ballast]
    const nearTrack = (l: number) => tracks.some(([t0, t1]) => l > t0 - yardM && l < t1 + yardM)
    const local = (l: number): [number, number] => {
      const x = (p0.x + p1.x) / 2 + ((p0.lx + p1.lx) / 2) * l, z = (p0.z + p1.z) / 2 + ((p0.lz + p1.lz) / 2) * l
      return [x * placer.fx + z * placer.fz, x * placer.lx + z * placer.lz]
    }
    /** A piece of ground on four corners, cut in four again wherever the land rises through it. */
    const draped = (at: number[][], c: [number, number, number], open: boolean, full: readonly number[], depth = 0): void => {
      const mix = (u: number, v: number) => [0, 2].map((k) => (at[0][k] * (1 - u) + at[1][k] * u) * (1 - v) + (at[3][k] * (1 - u) + at[2][k] * u) * v)
      const on = (u: number, v: number) => {
        const [x, z] = mix(u, v)
        return [x, kitFlatY(placer.ground(x, z), placer.track(x, z)[1]) + GROUND_LIFT_M, z]
      }
      const planeY = (u: number, v: number) => (u > v ? at[0][1] + (at[1][1] - at[0][1]) * u + (at[2][1] - at[1][1]) * v : at[0][1] + (at[3][1] - at[0][1]) * v + (at[2][1] - at[3][1]) * u)
      if (open && depth < 2 && [0, 0.25, 0.5, 0.75, 1].some((u) => [0, 0.25, 0.5, 0.75, 1].some((v) => on(u, v)[1] > planeY(u, v) + TRACKSIDE_BULGE_M))) {
        const m = [0, 0.5, 1].map((u) => [0, 0.5, 1].map((v) => ((u === 0 || u === 1) && (v === 0 || v === 1) ? at[u === 0 ? (v === 0 ? 0 : 3) : v === 0 ? 1 : 2] : on(u, v))))
        for (const i of [0, 1]) for (const j of [0, 1]) draped([m[i][j], m[i + 1][j], m[i + 1][j + 1], m[i][j + 1]], c, true, [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([s, t]) => { const u = s / 2, v = t / 2; return (full[0] * (1 - u) + full[1] * u) * (1 - v) + (full[3] * (1 - u) + full[2] * u) * v }), depth + 1)
        return
      }
      const base = acc.pos.length / 3
      at.forEach(([x, y, z], k) => pushVert(acc, x, y, z, 0, 1, 0, c, SURF_PLAIN, full[k], PAD_EDGE_SPAN))
      upTri(acc, base, base + 1, base + 2)
      upTri(acc, base, base + 2, base + 3)
    }
    /** This strip follows the arrival line. The bed and the banks of a surveyed departure line in a cut stay free of it. */
    const overSurveyedCut = (la: number, lb: number): boolean => {
      if (!placer.surveyed) return false
      let low = Infinity, high = -Infinity
      for (const p of [p0, p1]) for (const l of [la, (la + lb) / 2, lb]) {
        const at = placer.surveyed(p.x + p.lx * l, p.z + p.lz * l)
        if (!at) continue
        if (at.left < SURVEYED_BED_M && at.left > -SURVEYED_BED_RIGHT_M) return true
        low = Math.min(low, at.over)
        high = Math.max(high, at.over)
      }
      return high - low > SURVEYED_BANK_M
    }
    const emit = (spans: [number, number][], colours: readonly number[]) => {
      for (const [l0, l1] of spans) {
        const parts = Math.max(1, Math.ceil((l1 - l0) / TRACKSIDE_SPLIT_M))
        const edge = (q: number) => {
          const cut = l0 + ((l1 - l0) * q) / parts
          const bed = ex.rails.find((r) => Math.abs(Math.abs(cut - r.left) - RAIL_BED_HALF_M) < 1e-6)
          const l = bed ? cut + Math.sign(bed.left - cut) * RAIL_BED_TUCK_M : cut
          return [p0, p1].map((p) => {
            const x = p.x + p.lx * l, z = p.z + p.lz * l
            return [x, kitFlatY(placer.ground(x, z), l) + GROUND_LIFT_M, z]
          })
        }
        const edges: number[][][] = []
        const classes: (readonly number[] | null)[] = []
        for (let q = 0; q < parts; q++) {
          const la = l0 + ((l1 - l0) * q) / parts, lb = l0 + ((l1 - l0) * (q + 1)) / parts
          const lm = (la + lb) / 2
          if (placer.underpass?.((a0 + a1) / 2, lm, TRACKSIDE_STEP_M / 2 + (lb - la) / 2)) {
            classes.push(null)
            continue
          }
          const [ma, ml] = local(lm)
          // The committed Boston district is baked with the distance along the line in place of the map position.
          const [ca, cl] = classOf?.town ? [ma, ml] : [(a0 + a1) / 2, lm]
          const beside = classOf?.town ? nearTrack(lm) : nearTrack(la) || nearTrack(lb)
          // Away from the platforms the land itself shows the railway ground, with a ragged edge (`yardGround.ts`).
          if (beside && classOf && !placer.committed && !atPlatforms && !classOf.laid?.((a0 + a1) / 2, lm)) { classes.push(null); continue }
          const cls = colours === PAVING && classOf && !beside ? classOf(ca, cl, Math.floor(ca / GROUND_CELL_M), Math.floor(cl / GROUND_CELL_M)) : colours
          classes.push(!cls || water?.contains(ma, ml) || overSurveyedCut(la, lb) ? null : cls)
        }
        for (let q = 0; q < parts; q++) {
          const cls = classes[q]
          if (!cls) continue
          edges[q] ??= edge(q)
          edges[q + 1] ??= edge(q + 1)
          const mid = l0 + ((l1 - l0) * (q + 0.5)) / parts, bare = (a: number, l: number) => Boolean(classOf) && !placer.committed && !(nearTrack(l) && paved(a)) && !classOf!(a, l, Math.floor(a / GROUND_CELL_M), Math.floor(l / GROUND_CELL_M))
          const [behind, ahead] = [a0 - TRACKSIDE_STEP_M / 2, a1 + TRACKSIDE_STEP_M / 2].map((a) => bare(a, mid))
          const end = (l: number) => Math.abs(l) > TRACKSIDE_HALF_M - 0.01 ? bare((a0 + a1) / 2, l + Math.sign(l) * TRACKSIDE_STEP_M) : !placer.committed && Boolean(classOf) && !ex.rails.some((r) => Math.abs(Math.abs(l - r.left) - RAIL_BED_HALF_M) < 1e-6)
          const right = q > 0 ? !classes[q - 1] : end(l0), left = q + 1 < parts ? !classes[q + 1] : end(l1)
          const full = [behind || right, ahead || right, ahead || left, behind || left].map((out) => (out ? 0 : 1))
          const c = rgb(pick(cls, k * 7 + Math.floor(l0 + ((l1 - l0) * q) / parts)))
          draped([edges[q][0], edges[q][1], edges[q + 1][1], edges[q + 1][0]], c, !placer.committed && cls !== BALLAST, full)
        }
      }
    }
    // Elsewhere the land under and between the tracks is painted (`yardGround.ts`).
    if (placer.committed) emit(ballast, BALLAST)
    emit(paving, PAVING)
  }
}

export const GROUND_CELL_M = 40
/** Paving next to open land breaks up over this width. */
const GROUND_EDGE_M = 7
const GROUND_BANK_M = 1.25
const GROUND_PROBE_M = 10
const GROUND_BULGE_M = 0.12
const TRACKSIDE_BULGE_M = 0.08
/** Farther from the line a patch of open ground between the houses is too small to see. */
const GROUND_FINE_M = 260
export const PAVING = [0x8e8a81, 0x87847c, 0x938f86, 0x8a877f]
/** Open ground classes under the city: OSM green (parks, woods, cemeteries) and gardens are grass; built-up blocks are paving or asphalt lots. */
export const GRASS = [0x5b6a3c, 0x55643a, 0x637042, 0x5f6b45]
export const GREEN_CLASS_PARK = 0
export const GREEN_CLASS_PITCH = 1
export const GREEN_CLASS_PLAYGROUND = 2
/** Subtle athletic-field (`leisure=pitch`) and playground (`leisure=playground`) turf accents (all stay inside `isGrassPad` in StationKitMaterials). */
export const PITCH_TURF = [0x4b7438, 0x517a3d, 0x476e34]
export const PLAYGROUND_TURF = [0x6e7d40, 0x738244, 0x69783e]
export const LOT_ASPHALT = [0x4c4d4f, 0x47484a, 0x515254]
const LOT_BLOCK_CELLS = 3
const LOT_SHARE = 0.4

/** Paving beside the outer tracks of a small town with gardens. */
const TOWN_YARD_M = 3
/** The paving of a station goes on this far past the ends of its yard. */
const FORECOURT_M = 80

/** Built-up share of the 3 x 3 cells around a ground cell below which the ground is gardens, not paving. */
export const GARDEN_COVER_MAX = 0.1
/** North American residential blocks keep lawns up to 24% 3x3 footprint cover when `kit.gardenCover` is unset. */
export const GARDEN_COVER_MAX_NA = 0.24

/** Effective garden-cover threshold for a kit: explicit `kit.gardenCover`, else 0.24 for US/CA kits (excluding committed Boston South district) and 0.10 elsewhere. */
export function defaultGardenCoverForKit(kit: Partial<Pick<StationKitData, 'id' | 'gardenCover'>> | null, country?: string): number {
  if (kit?.gardenCover !== undefined) return kit.gardenCover
  if (kit?.id === 'boston-south') return GARDEN_COVER_MAX
  const resolvedCountry = country ?? (kit?.id ? stationCountryById.get(kit.id) : undefined)
  return isNorthAmerica(resolvedCountry) ? GARDEN_COVER_MAX_NA : GARDEN_COVER_MAX
}

/**
 * Ground class colours at kit-local (along, left): OSM `kit.parking` polygons take priority as `LOT_ASPHALT`;
 * OSM `green` polygons and residential blocks under the garden threshold keep natural grass (or subtle pitch/playground
 * turf when laid); built-up blocks get paving (falling back to the `LOT_SHARE` hash only when `kit.parking` is empty).
 */
export function groundClasses(
  kit: Pick<StationKitData, 'green'> & Partial<Pick<StationKitData, 'id' | 'a' | 'b' | 'e' | 'gardenCover' | 'roads' | 'parking' | 'greenClasses'>> | null,
  laid?: (a: number, l: number) => boolean,
  country?: string
): ((a: number, l: number, i: number, j: number) => readonly number[] | null) & { town?: boolean; laid?: (a: number, l: number) => boolean } {
  const toBounds = (flat: number[]) => {
    const ring = outlineFromFlat(flat, 0, 0.1)
    let a0 = Infinity, a1 = -Infinity, l0 = Infinity, l1 = -Infinity
    for (const [a, l] of ring) {
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); l0 = Math.min(l0, l); l1 = Math.max(l1, l)
    }
    return { ring, a0, a1, l0, l1 }
  }
  const parkingRings = (kit?.parking ?? []).map(toBounds)
  const hasParking = parkingRings.length > 0
  const rings = (kit?.green ?? []).map((flat, idx) => ({
    ...toBounds(flat),
    cls: kit?.greenClasses?.[idx] ?? GREEN_CLASS_PARK
  }))
  const built = new Map<string, number>()
  const addFootprint = (ring: [number, number][]) => {
    let area = 0, ca = 0, cl = 0
    for (let k = 0; k < ring.length; k++) {
      const [a0, l0] = ring[k], [a1, l1] = ring[(k + 1) % ring.length]
      const c = a0 * l1 - a1 * l0
      area += c; ca += (a0 + a1) * c; cl += (l0 + l1) * c
    }
    if (Math.abs(area) < 1e-6) return
    const key = `${Math.floor(ca / (3 * area) / GROUND_CELL_M)},${Math.floor(cl / (3 * area) / GROUND_CELL_M)}`
    built.set(key, (built.get(key) ?? 0) + Math.abs(area) / 2)
  }
  for (const row of kit?.a ?? []) addFootprint(outlineFromFlat(row, 5, 0.1))
  for (const row of [...(kit?.b ?? []), ...(kit?.e ?? [])]) addFootprint(outlineFromFlat(row, 1, 1))
  // Ring A industrial/postal service-road lots (fallback when OSM `kit.parking` is empty).
  const serviceLotCells = new Set<string>()
  if (!hasParking) {
    for (const row of kit?.roads ?? []) {
      const dec = decodeKitRoad(row)
      if (dec.cls !== SERVICE_ROAD_CLS || dec.bridge || dec.layer < 0) continue
      const pts = outlineFromFlat(row, dec.coordOffset, 0.1)
      if (pts.length < 2) continue
      walkPolyline(pts, 20, (a, l) => {
        if (Math.hypot(a, l) > RING_A_APRON_MAX_DIST_M - 20) return
        const ci = Math.floor(a / GROUND_CELL_M), cj = Math.floor(l / GROUND_CELL_M)
        for (let di = -1; di <= 1; di++) {
          for (let dj = -1; dj <= 1; dj++) {
            const ca = (ci + di + 0.5) * GROUND_CELL_M, cl = (cj + dj + 0.5) * GROUND_CELL_M
            if (Math.hypot(ca, cl) <= RING_A_APRON_MAX_DIST_M) serviceLotCells.add(`${ci + di},${cj + dj}`)
          }
        }
      })
    }
  }
  const treeless = kit?.id && treelessStations.has(kit.id)
  const nunavut = Boolean(kit?.id && NUNAVUT_STATIONS.has(kit.id))
  const polarNunavik = Boolean(kit?.id && POLAR_NUNAVIK_STATIONS.has(kit.id))
  const measured = built.size > 0, gardens = defaultGardenCoverForKit(kit, country)
  const cover = (a: number, l: number) => {
    const ci = Math.floor(a / GROUND_CELL_M), cj = Math.floor(l / GROUND_CELL_M)
    let sum = 0
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) sum += built.get(`${ci + di},${cj + dj}`) ?? 0
    return sum / (9 * GROUND_CELL_M * GROUND_CELL_M)
  }
  const classOf = (a: number, l: number, i: number, j: number) => {
    for (const p of parkingRings) if (a >= p.a0 && a <= p.a1 && l >= p.l0 && l <= p.l1 && ringContains(p.ring, a, l)) return LOT_ASPHALT
    for (const g of rings) {
      if (a >= g.a0 && a <= g.a1 && l >= g.l0 && l <= g.l1 && ringContains(g.ring, a, l)) {
        if (treeless || !laid?.(a, l)) return null
        return g.cls === GREEN_CLASS_PITCH ? PITCH_TURF : g.cls === GREEN_CLASS_PLAYGROUND ? PLAYGROUND_TURF : GRASS
      }
    }
    if (polarNunavik) return null
    if (measured) {
      const c = cover(a, l)
      if (c < gardens) {
        if (laid?.(a, l)) return !treeless && c > 0 ? GRASS : null
        if (!hasParking && !nunavut && serviceLotCells.has(`${i},${j}`)) return LOT_ASPHALT
        return null
      }
    }
    if (hasParking || nunavut) return PAVING
    return hash(Math.floor(i / LOT_BLOCK_CELLS) * 7.31 + Math.floor(j / LOT_BLOCK_CELLS) * 91.7) < LOT_SHARE ? LOT_ASPHALT : PAVING
  }
  return Object.assign(classOf, { laid, ...(kit?.gardenCover ? { town: true } : {}) })
}

/** Height of the flat triangles that `acc` holds now, -Infinity beside them. */
function laidHeight(acc: Acc): (x: number, z: number) => number {
  const cellM = 20, cells = new Map<number, number[]>(), key = (i: number, j: number) => i * 65536 + j, end = acc.idx.length
  for (let t = 0; t < end; t += 3) {
    const [a, b, c] = [acc.idx[t] * 3, acc.idx[t + 1] * 3, acc.idx[t + 2] * 3], { pos } = acc
    const [i0, i1] = [Math.min, Math.max].map((f) => Math.floor(f(pos[a], pos[b], pos[c]) / cellM)), [j0, j1] = [Math.min, Math.max].map((f) => Math.floor(f(pos[a + 2], pos[b + 2], pos[c + 2]) / cellM))
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const list = cells.get(key(i, j))
      if (list) list.push(t)
      else cells.set(key(i, j), [t])
    }
  }
  return (x, z) => {
    let y = -Infinity
    for (const t of cells.get(key(Math.floor(x / cellM), Math.floor(z / cellM))) ?? []) {
      const [a, b, c] = [acc.idx[t] * 3, acc.idx[t + 1] * 3, acc.idx[t + 2] * 3], { pos } = acc
      const ux = pos[b] - pos[a], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vz = pos[c + 2] - pos[a + 2], area = ux * vz - uz * vx
      if (Math.abs(area) < 1e-6) continue
      const px = x - pos[a], pz = z - pos[a + 2], v = (px * vz - pz * vx) / area, w = (ux * pz - uz * px) / area
      if (v < -1e-4 || w < -1e-4 || v + w > 1.0001) continue
      y = Math.max(y, pos[a + 1] + v * (pos[b + 1] - pos[a + 1]) + w * (pos[c + 1] - pos[a + 1]))
    }
    return y
  }
}

/**
 * Emits exact triangulated OSM surface pads for `kit.parking` (`LOT_ASPHALT`, driving stall striping + parked lot cars)
 * and subtle `pitch`/`playground` turf accents from `kit.green` + `kit.greenClasses`, strictly clear of rail ballast,
 * station platform boxes, and water. Emits 0 triangles when neither `kit.parking` nor `pitch`/`playground` entries exist.
 */
export function* buildSurfacePads(
  kit: Partial<Pick<StationKitData, 'parking' | 'green' | 'greenClasses'>>,
  placer: KitPlacer,
  ex: KitExclusion,
  acc: Acc,
  water?: ReturnType<typeof kitWater>,
  maxDistM = 1200
): Generator<void, void, void> {
  const parking = kit.parking ?? []
  const green = kit.green ?? []
  const greenClasses = kit.greenClasses ?? []
  const kitId = (kit as Partial<Pick<StationKitData, 'id'>>).id
  const hasAccentGreen = !isGreenland(kitId ? stationCountryById.get(kitId) : undefined) &&
    !isIceland(kitId ? stationCountryById.get(kitId) : undefined) &&
    !isFaroe(kitId ? stationCountryById.get(kitId) : undefined) &&
    kitId !== 'lerwick' &&
    greenClasses.some((c) => c === GREEN_CLASS_PITCH || c === GREEN_CLASS_PLAYGROUND)
  if (!parking.length && !hasAccentGreen) return

  const parkingBounds = parking.map((flat) => {
    const ring = outlineFromFlat(flat, 0, 0.1)
    let a0 = Infinity, a1 = -Infinity, l0 = Infinity, l1 = -Infinity
    for (const [a, l] of ring) {
      if (a < a0) a0 = a; if (a > a1) a1 = a
      if (l < l0) l0 = l; if (l > l1) l1 = l
    }
    return { ring, a0, a1, l0, l1 }
  })

  const pointClear = (a: number, l: number, checkParking: boolean): boolean => {
    if (water?.contains(a, l)) return false
    if (checkParking) {
      for (const p of parkingBounds) {
        if (a >= p.a0 && a <= p.a1 && l >= p.l0 && l <= p.l1 && ringContains(p.ring, a, l)) return false
      }
    }
    const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
    const [ga, gl] = placer.track(x, z)
    if (ga < ex.trackEndAlong && gl > ex.trackMinLeft - 1.0 && gl < ex.trackMaxLeft + 1.0) return false
    if (ex.ballast.some((b) => ga > b.along0 - 1.2 && ga < b.along1 + 1.2 && gl > b.left0 - 1.2 && gl < b.left1 + 1.2)) return false
    if (ex.rails.some((r) => ga > r.along0 - 1.0 && ga < r.along1 + 1.0 && Math.abs(gl - r.left) < 3.2)) return false
    if (ex.boxes.some((b) => ga > b.along0 && ga < b.along1 && gl > b.left0 && gl < b.left1)) return false
    return true
  }

  // The paving under a pad is flat over a whole cell and stands off the land by some centimetres. A pad on the land alone sinks through it in saw teeth.
  const maxE2 = 8 * 8, under = laidHeight(acc)
  const emitPoly = (ring: [number, number][], liftM: number, c: [number, number, number], checkParking: boolean) => {
    if (ring.length < 3) return
    const contour = ring.map(([a, l]) => new THREE.Vector2(a, l))
    const tris = THREE.ShapeUtils.triangulateShape(contour, [])
    if (!tris.length) return
    const vertCache = new Map<string, number>()
    const vertOf = (a: number, l: number): number => {
      const k = `${Math.round(a * 10)},${Math.round(l * 10)}`
      let vi = vertCache.get(k)
      if (vi === undefined) {
        const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
        vi = pushVert(acc, x, Math.max(placer.ground(x, z).high + liftM, under(x, z) + liftM - GROUND_LIFT_M), z, 0, 1, 0, c, SURF_PLAIN)
        vertCache.set(k, vi)
      }
      return vi
    }
    const refine = (p0: [number, number], p1: [number, number], p2: [number, number], depth: number): void => {
      const d01 = (p1[0] - p0[0]) ** 2 + (p1[1] - p0[1]) ** 2
      const d12 = (p2[0] - p1[0]) ** 2 + (p2[1] - p1[1]) ** 2
      const d20 = (p0[0] - p2[0]) ** 2 + (p0[1] - p2[1]) ** 2
      const l01 = d01 > maxE2, l12 = d12 > maxE2, l20 = d20 > maxE2
      const count = (l01 ? 1 : 0) + (l12 ? 1 : 0) + (l20 ? 1 : 0)
      if (count === 0 || depth >= 6) {
        const ma = (p0[0] + p1[0] + p2[0]) / 3, ml = (p0[1] + p1[1] + p2[1]) / 3
        if (!pointClear(ma, ml, checkParking) || !pointClear(p0[0], p0[1], false) || !pointClear(p1[0], p1[1], false) || !pointClear(p2[0], p2[1], false)) return
        upTri(acc, vertOf(p0[0], p0[1]), vertOf(p1[0], p1[1]), vertOf(p2[0], p2[1]))
        return
      }
      const mid = (u: [number, number], v: [number, number]): [number, number] => [(u[0] + v[0]) * 0.5, (u[1] + v[1]) * 0.5]
      if (count === 3) {
        const m01 = mid(p0, p1), m12 = mid(p1, p2), m20 = mid(p2, p0)
        refine(p0, m01, m20, depth + 1)
        refine(m01, p1, m12, depth + 1)
        refine(m20, m12, p2, depth + 1)
        refine(m01, m12, m20, depth + 1)
        return
      }
      if (count === 1) {
        const [a, b, d] = l01 ? [p0, p1, p2] : l12 ? [p1, p2, p0] : [p2, p0, p1]
        const m = mid(a, b)
        refine(a, m, d, depth + 1)
        refine(m, b, d, depth + 1)
        return
      }
      const [a, b, d] = !l20 ? [p0, p1, p2] : !l01 ? [p1, p2, p0] : [p2, p0, p1]
      const mab = mid(a, b), mbd = mid(b, d)
      refine(mab, b, mbd, depth + 1)
      refine(a, mab, d, depth + 1)
      refine(mab, mbd, d, depth + 1)
    }
    for (const [i, j, k] of tris) refine(ring[i], ring[j], ring[k], 0)
  }

  // 1. Subtle pitch & playground turf accents
  if (hasAccentGreen) {
    for (let i = 0; i < green.length; i++) {
      const cls = greenClasses[i]
      if (cls !== GREEN_CLASS_PITCH && cls !== GREEN_CLASS_PLAYGROUND) continue
      const ring = outlineFromFlat(green[i], 0, 0.1)
      if (ring.length < 3) continue
      const [ca, cl] = centroid(ring)
      if (Math.hypot(ca, cl) > maxDistM) continue
      const col = rgb(pick(cls === GREEN_CLASS_PITCH ? PITCH_TURF : PLAYGROUND_TURF, i * 17 + 3))
      emitPoly(ring, PITCH_TURF_LIFT_M, col, true)
      if ((i & 7) === 7) yield
    }
  }

  // 2. Exact OSM amenity=parking surface pads (LOT_ASPHALT -> stall striping + extractParkingLotCars)
  for (let i = 0; i < parkingBounds.length; i++) {
    const { ring, a0, a1, l0, l1 } = parkingBounds[i]
    if (ring.length < 3) continue
    if (Math.hypot((a0 + a1) * 0.5, (l0 + l1) * 0.5) > maxDistM) continue
    emitPoly(ring, PARKING_LOT_LIFT_M, rgb(pick(LOT_ASPHALT, i * 23 + 5)), false)
    if ((i & 7) === 7) yield
  }
}

/**
 * City ground to `radiusM`: a 40 m grid laid just above the terrain under built-up cells, so the city does not stand on
 * open fields or snow. Cells with no building nearby, and cells that reach the game line or the station yard, are left
 * out; the rim thins out at random.
 */
export function* buildGround(placer: KitPlacer, ex: KitExclusion, acc: Acc, radiusM: number, water?: ReturnType<typeof kitWater>, classOf = groundClasses(null), beyond?: { radiusM: number; keep: (a: number, l: number) => boolean }): Generator<void, void, void> {
  const n = 2 * Math.ceil(Math.max(radiusM, beyond?.radiusM ?? 0) / (2 * GROUND_CELL_M))
  const ys = new Map<string, number>()
  const yAt = (i: number, j: number) => {
    const key = `${i},${j}`
    let y = ys.get(key)
    if (y === undefined) {
      const a = i * GROUND_CELL_M, l = j * GROUND_CELL_M
      y = placer.ground(placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l).high + GROUND_LIFT_M
      ys.set(key, y)
    }
    return y
  }
  const exWide: KitExclusion = { trackMinLeft: -TRACKSIDE_HALF_M + 4, trackMaxLeft: TRACKSIDE_HALF_M - 4, trackEndAlong: ex.trackEndAlong, boxes: [], rails: [], ballast: [] }
  const landAt = (a: number, l: number) => placer.ground(placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l).high + GROUND_LIFT_M
  /** Whether the land rises through the flat piece: there the ground of the open country would show as a patch. */
  const bulges = (a0: number, l0: number, sizeM: number, [y00, y10, y11, y01]: number[]): boolean => {
    if (placer.committed) return false
    const am = a0 + sizeM / 2, lm = l0 + sizeM / 2
    const x = placer.fx * am + placer.lx * lm, z = placer.fz * am + placer.lz * lm
    const sideM = placer.surveyed && placer.lineSideM ? placer.lineSideM(x, z) : Math.abs(placer.track(x, z)[1])
    if (sideM > GROUND_FINE_M + sizeM / 2) return false
    const n = Math.min(8, Math.round(sizeM / GROUND_PROBE_M))
    for (let u = 0; u <= n; u++)
      for (let v = 0; v <= n; v++) {
        const s = u / n, t = v / n
        const y = s > t ? y00 + (y10 - y00) * s + (y11 - y10) * t : y00 + (y01 - y00) * t + (y11 - y01) * s
        if (landAt(a0 + sizeM * s, l0 + sizeM * t) > y + GROUND_BULGE_M) return true
      }
    return false
  }
  const pieces = (a0: number, l0: number, sizeM: number, c: [number, number, number], full: (a: number, l: number) => number): void => {
    const at = [[a0, l0], [a0 + sizeM, l0], [a0 + sizeM, l0 + sizeM], [a0, l0 + sizeM]]
    const ys = at.map(([a, l]) => landAt(a, l))
    if (sizeM > GROUND_PROBE_M && bulges(a0, l0, sizeM, ys)) {
      for (const da of [0, 0.5]) for (const dl of [0, 0.5]) pieces(a0 + da * sizeM, l0 + dl * sizeM, sizeM / 2, c, full)
      return
    }
    const base = acc.pos.length / 3
    at.forEach(([a, l], k) => pushVert(acc, placer.fx * a + placer.lx * l, ys[k], placer.fz * a + placer.lz * l, 0, 1, 0, c, SURF_PLAIN, full(a, l), PAD_EDGE_SPAN))
    upTri(acc, base, base + 1, base + 2)
    upTri(acc, base, base + 2, base + 3)
  }
  /** A cell on the bank: squares that get smaller towards the water, so the paving ends under the coping of the quay. */
  const bankCell = (i: number, j: number, c: [number, number, number]): void => {
    const n = GROUND_CELL_M / GROUND_BANK_M, w = n + 1, a0 = i * GROUND_CELL_M, l0 = j * GROUND_CELL_M
    const dry = Array.from({ length: w * w }, (_, k) => !water!.contains(a0 + (k % w) * GROUND_BANK_M, l0 + Math.floor(k / w) * GROUND_BANK_M))
    const vertex = new Map<number, number>()
    const at = (x: number, y: number) => {
      let v = vertex.get(x + y * w)
      if (v === undefined) {
        const a = a0 + x * GROUND_BANK_M, l = l0 + y * GROUND_BANK_M
        vertex.set(x + y * w, v = pushVert(acc, placer.fx * a + placer.lx * l, landAt(a, l), placer.fz * a + placer.lz * l, 0, 1, 0, c, SURF_PLAIN))
      }
      return v
    }
    const lay = (x: number, y: number, size: number): void => {
      let wet = 0
      for (let v = y; v <= y + size; v++) for (let u = x; u <= x + size; u++) if (!dry[u + v * w]) wet++
      if (wet === 0) {
        upTri(acc, at(x, y), at(x + size, y), at(x + size, y + size))
        upTri(acc, at(x, y), at(x + size, y + size), at(x, y + size))
      } else if (size > 1 && wet < (size + 1) ** 2) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) lay(x + (u * size) / 2, y + (v * size) / 2, size / 2)
    }
    lay(0, 0, n)
  }
  const touchesWater = (i: number, j: number, size: number): boolean => {
    if (!water) return false
    for (let a = 0; a <= size * GROUND_CELL_M; a += 5) for (let l = 0; l <= size * GROUND_CELL_M; l += 5) if (water.contains(i * GROUND_CELL_M + a, j * GROUND_CELL_M + l)) return true
    return false
  }
  const quad = (i: number, j: number, size: number): boolean => {
    const corners: [number, number][] = [[i, j], [i + size, j], [i + size, j + size], [i, j + size]]
    const xs = corners.map(([a, b]) => placer.fx * a * GROUND_CELL_M + placer.lx * b * GROUND_CELL_M)
    const zs = corners.map(([a, b]) => placer.fz * a * GROUND_CELL_M + placer.lz * b * GROUND_CELL_M)
    const ca = (i + size / 2) * GROUND_CELL_M, cl = (j + size / 2) * GROUND_CELL_M
    const shore = touchesWater(i, j, size)
    if (shore && size > 1) return false
    if (placedBlocked(placer, xs, zs, placer.fx * ca + placer.lx * cl, placer.fz * ca + placer.lz * cl, exWide)) return false
    const cls = classOf(ca, cl, i, j)
    if (size > 1 && corners.some(([ci, cj]) => classOf((ci + (ci > i ? -0.25 : 0.25)) * GROUND_CELL_M, (cj + (cj > j ? -0.25 : 0.25)) * GROUND_CELL_M, i, j) !== cls)) return false
    if (!cls) return true
    const c = rgb(pick(cls, i * 131 + j * 17))
    if (shore) {
      bankCell(i, j, c)
      return true
    }
    const open = [[-1, 0], [size, 0], [0, -1], [0, size]].map(([di, dj]) => Array.from({ length: size }, (_, k) => [i + (di || k), j + (dj || k)])
      .some(([ci, cj]) => !classOf((ci + 0.5) * GROUND_CELL_M, (cj + 0.5) * GROUND_CELL_M, ci, cj)))
    const [a0, a1, l0, l1] = [i, i + size, j, j + size].map((v) => v * GROUND_CELL_M)
    const full = (a: number, l: number) => Math.max(0, Math.min(1, ...[a - a0, a1 - a, l - l0, l1 - l].map((d, k) => (open[k] ? d / GROUND_EDGE_M : 1))))
    if (bulges(i * GROUND_CELL_M, j * GROUND_CELL_M, size * GROUND_CELL_M, corners.map(([a, b]) => yAt(a, b)))) {
      if (size === 1) pieces(i * GROUND_CELL_M, j * GROUND_CELL_M, GROUND_CELL_M, c, full)
      return size === 1
    }
    if (open.some(Boolean)) {
      const y = corners.map(([a, b]) => yAt(a, b)), cuts = [0, GROUND_EDGE_M / (size * GROUND_CELL_M), 1 - GROUND_EDGE_M / (size * GROUND_CELL_M), 1]
      const at = cuts.map((s) => cuts.map((t) => {
        const a = a0 + (a1 - a0) * s, l = l0 + (l1 - l0) * t
        return pushVert(acc, placer.fx * a + placer.lx * l, s > t ? y[0] + (y[1] - y[0]) * s + (y[2] - y[1]) * t : y[0] + (y[3] - y[0]) * t + (y[2] - y[3]) * s, placer.fz * a + placer.lz * l, 0, 1, 0, c, SURF_PLAIN, full(a, l), PAD_EDGE_SPAN)
      }))
      for (let s = 0; s < 3; s++) for (let t = 0; t < 3; t++) {
        upTri(acc, at[s][t], at[s + 1][t], at[s + 1][t + 1])
        upTri(acc, at[s][t], at[s + 1][t + 1], at[s][t + 1])
      }
      return true
    }
    const base = acc.pos.length / 3
    for (let k = 0; k < 4; k++) pushVert(acc, xs[k], yAt(corners[k][0], corners[k][1]), zs[k], 0, 1, 0, c, SURF_PLAIN)
    upTri(acc, base, base + 1, base + 2)
    upTri(acc, base, base + 2, base + 3)
    return true
  }
  const rim = 3 * GROUND_CELL_M
  for (let i = -n; i < n; i += 2) {
    for (let j = -n; j < n; j += 2) {
      if ((j & 7) === 6) yield
      const r = Math.hypot((i + 1) * GROUND_CELL_M, (j + 1) * GROUND_CELL_M)
      const city = r <= radiusM && !(r > radiusM - rim && hash(i * 917 + j * 31) < (r - radiusM + rim) / rim)
      const built = city || (beyond !== undefined && r > radiusM - rim && r <= beyond.radiusM && beyond.keep((i + 1) * GROUND_CELL_M, (j + 1) * GROUND_CELL_M))
      if (!built) continue
      if (city) yield
      if (quad(i, j, 2)) continue
      for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [1, 1]]) quad(i + di, j + dj, 1)
    }
  }
}

export function upTri(acc: Acc, i0: number, i1: number, i2: number): void {
  const p = acc.pos
  const ax = p[i1 * 3] - p[i0 * 3], az = p[i1 * 3 + 2] - p[i0 * 3 + 2]
  const bx = p[i2 * 3] - p[i0 * 3], bz = p[i2 * 3 + 2] - p[i0 * 3 + 2]
  if (az * bx - ax * bz >= 0) acc.idx.push(i0, i1, i2)
  else acc.idx.push(i0, i2, i1)
}

/** One geometry of the laid tracks of a cell and of what else stands there. */
export function pieceGeometry(piece: TrackPiece, more?: Acc): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = piece.pos.length / 3
  const join = <T extends Float32Array | Uint8Array | Uint32Array>(a: T, b: readonly number[] | undefined, map?: (v: number) => number): T => {
    if (!b?.length) return a
    const out = new (a.constructor as new (n: number) => T)(a.length + b.length)
    out.set(a)
    for (let i = 0; i < b.length; i++) out[a.length + i] = map ? map(b[i]) : b[i]
    return out
  }
  g.setAttribute('position', new THREE.BufferAttribute(join(piece.pos, more?.pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(join(piece.nrm, more?.nrm), 3))
  g.setAttribute('tint', new THREE.BufferAttribute(join(piece.tint, more?.tint, (v) => Math.round(Math.min(1, Math.max(0, v)) * 255)), 4, true))
  g.setAttribute('span', new THREE.BufferAttribute(join(piece.span, more?.span), 2))
  const idx = join(piece.idx, more?.idx, (v) => v + n)
  g.setIndex(new THREE.BufferAttribute(g.getAttribute('position').count > 65_535 ? idx : Uint16Array.from(idx), 1))
  g.computeBoundingSphere()
  g.computeBoundingBox()
  return g
}

export function accToGeometry(acc: Acc): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.nrm, 3))
  const tint = new Uint8Array(acc.tint.length)
  for (let i = 0; i < acc.tint.length; i++) tint[i] = Math.round(Math.min(1, Math.max(0, acc.tint[i])) * 255)
  g.setAttribute('tint', new THREE.Uint8BufferAttribute(tint, 4, true))
  g.setAttribute('span', new THREE.Float32BufferAttribute(acc.span, 2))
  const vcount = acc.pos.length / 3
  g.setIndex(vcount > 65535 ? new THREE.Uint32BufferAttribute(acc.idx, 1) : new THREE.Uint16BufferAttribute(acc.idx, 1))
  g.computeBoundingSphere()
  g.computeBoundingBox()
  return g
}

/** Instanced 3D rooftop mechanicals on flat roofs: stride 7 [x, y, z, yaw, sx, sy, sz] in kit.group space. */
export interface RooftopProps {
  hvac: number[]
  penthouses: number[]
  waterTowers: number[]
}

export function newRooftopProps(): RooftopProps {
  return { hvac: [], penthouses: [], waterTowers: [] }
}

const ROOFTOP_MAX_RADIUS_M = 1_250
const MAX_ROOFTOP_HVAC = 700
const MAX_ROOFTOP_PENTHOUSES = 260
const MAX_ROOFTOP_WATER_TOWERS = 70
const ROOFTOP_EDGE_MARGIN_M = 0.85

function pointInXZ(xs: readonly number[], zs: readonly number[], x: number, z: number): boolean {
  let inside = false
  for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) {
    if (zs[i] > z !== zs[j] > z && x < ((xs[j] - xs[i]) * (z - zs[i])) / (zs[j] - zs[i]) + xs[i]) inside = !inside
  }
  return inside
}

function triHitXZ(
  ax: number, az: number, bx: number, bz: number, cx: number, cz: number,
  px: number, pz: number
): [number, number, number] | null {
  const v0x = cx - ax, v0z = cz - az
  const v1x = bx - ax, v1z = bz - az
  const v2x = px - ax, v2z = pz - az
  const d00 = v0x * v0x + v0z * v0z
  const d01 = v0x * v1x + v0z * v1z
  const d02 = v0x * v2x + v0z * v2z
  const d11 = v1x * v1x + v1z * v1z
  const d12 = v1x * v2x + v1z * v2z
  const denom = d00 * d11 - d01 * d01
  if (Math.abs(denom) < 1e-9) return null
  const inv = 1 / denom
  const u = (d11 * d02 - d01 * d12) * inv
  const v = (d00 * d12 - d01 * d02) * inv
  if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) return [1 - u - v, v, u]
  return null
}

function placeRoofMechanicals(
  ob: { cx: number; cz: number; ux: number; uz: number; hu: number; hv: number },
  area: number,
  eaveY: number,
  heightM: number,
  country: string | undefined,
  seed: number,
  contains: (x: number, z: number) => boolean,
  out: RooftopProps
): void {
  if (area < 50 || ob.hv < 3.0 || heightM < 5.0 || Math.hypot(ob.cx, ob.cz) > ROOFTOP_MAX_RADIUS_M) return
  const { cx, cz, ux, uz, hu, hv } = ob
  const vx = -uz, vz = ux
  // Local +X aligns with building long axis (ux, uz); rotation.y = atan2(-uz, ux)
  const yaw = Math.atan2(-uz, ux)
  const na = isNorthAmerica(country)
  const placed: [number, number, number][] = []

  const fits = (u: number, v: number, halfU: number, halfV: number, clearanceR: number): [number, number] | null => {
    const px = cx + ux * u + vx * v
    const pz = cz + uz * u + vz * v
    for (const [ox, oz, orad] of placed) {
      if (Math.hypot(px - ox, pz - oz) < orad + clearanceR) return null
    }
    const mu = halfU + ROOFTOP_EDGE_MARGIN_M
    const mv = halfV + ROOFTOP_EDGE_MARGIN_M
    if (!contains(px, pz)) return null
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      if (!contains(px + ux * (su * mu) + vx * (sv * mv), pz + uz * (su * mu) + vz * (sv * mv))) return null
    }
    if (halfU > 1.8) {
      for (const [su, sv] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        if (!contains(px + ux * (su * mu) + vx * (sv * mv), pz + uz * (su * mu) + vz * (sv * mv))) return null
      }
    }
    return [px, pz]
  }

  // 1. Stair / elevator bulkhead penthouse on mid-rises, warehouses & towers
  if (heightM >= 8.5 && area >= 95 && hv >= 4.0 && out.penthouses.length < MAX_ROOFTOP_PENTHOUSES * 7 && hash(seed + 1.7) < (na ? 0.72 : 0.58)) {
    const sx = Math.max(0.72, Math.min(1.55, (hu * 0.30) / 2.6))
    const sz = Math.max(0.72, Math.min(1.38, (hv * 0.38) / 2.0))
    const sy = (heightM > 24 ? 1.05 : 0.80) + hash(seed + 2.3) * 0.38
    const halfU = 2.6 * sx, halfV = 2.0 * sz
    const rad = Math.hypot(halfU, halfV) + 0.8
    const prefU = (hash(seed + 2.9) - 0.5) * Math.max(0, hu - halfU - 1.5) * 0.85
    const prefV = (hash(seed + 3.7) - 0.5) * Math.max(0, hv - halfV - 1.5) * 0.55
    const hit = fits(prefU, prefV, halfU, halfV, rad) ?? fits(0, 0, halfU, halfV, rad)
    if (hit) {
      out.penthouses.push(hit[0], eaveY, hit[1], yaw, sx, sy, sz)
      placed.push([hit[0], hit[1], rad])
    }
  }

  // 2. Classic North American cylindrical timber water towers on US brick mid-rises / loft warehouses / towers
  if (na && heightM >= 8.2 && area >= 115 && hv >= 4.4 && out.waterTowers.length < MAX_ROOFTOP_WATER_TOWERS * 7 && hash(seed + 5.9) < 0.30) {
    const s = 0.84 + hash(seed + 6.7) * 0.34
    const halfR = 1.85 * s
    const rad = halfR + 1.0
    const dirU = hash(seed + 7.3) < 0.5 ? -1 : 1
    const dirV = hash(seed + 8.1) < 0.5 ? -1 : 1
    const candidates: [number, number][] = [
      [dirU * Math.max(0, hu - halfR - 2.6) * 0.65, dirV * Math.max(0, hv - halfR - 2.4) * 0.52],
      [-dirU * Math.max(0, hu - halfR - 2.6) * 0.55, -dirV * Math.max(0, hv - halfR - 2.4) * 0.45],
      [0, 0]
    ]
    for (const [cu, cv] of candidates) {
      const hit = fits(cu, cv, halfR, halfR, rad)
      if (hit) {
        out.waterTowers.push(hit[0], eaveY, hit[1], hash(seed + 9.2) * Math.PI * 2, s, s, s)
        placed.push([hit[0], hit[1], rad])
        break
      }
    }
  }

  // 3. Packaged rooftop HVAC chillers (industrial rows on big warehouses, 1-3 neat units on mid-rises)
  if (out.hvac.length >= MAX_ROOFTOP_HVAC * 7) return
  if (area >= 320 && hu >= 11) {
    const stepU = 11.5 + hash(seed + 11.3) * 4.5
    const nU = Math.min(6, Math.max(2, Math.floor((hu * 1.55) / stepU)))
    const rowsV = hv >= 13.5 ? [-hv * 0.38, hv * 0.38] : [(hash(seed + 12.1) - 0.5) * hv * 0.45]
    for (const rv of rowsV) {
      for (let k = 0; k < nU && out.hvac.length < MAX_ROOFTOP_HVAC * 7; k++) {
        if (hash(seed + k * 7.3 + rv) < 0.16) continue
        const u = nU === 1 ? 0 : -hu * 0.62 + (hu * 1.24 * k) / (nU - 1)
        const sx = 0.88 + hash(seed + k * 3.1) * 0.45
        const sz = 0.88 + hash(seed + k * 5.7) * 0.36
        const sy = 0.86 + hash(seed + k * 8.9) * 0.36
        const halfU = 1.45 * sx, halfV = 0.96 * sz
        const rad = Math.hypot(halfU, halfV) + 0.7
        const hit = fits(u, rv, halfU, halfV, rad)
        if (hit) {
          out.hvac.push(hit[0], eaveY, hit[1], yaw, sx, sy, sz)
          placed.push([hit[0], hit[1], rad])
        }
      }
    }
  } else if (hash(seed + 14.7) < 0.80) {
    const count = area >= 150 ? 2 + (hash(seed + 15.1) > 0.55 ? 1 : 0) : 1
    for (let k = 0; k < count && out.hvac.length < MAX_ROOFTOP_HVAC * 7; k++) {
      const sx = 0.76 + hash(seed + k * 4.3 + 1) * 0.38
      const sz = 0.76 + hash(seed + k * 6.1 + 2) * 0.34
      const sy = 0.80 + hash(seed + k * 2.9 + 3) * 0.32
      const halfU = 1.45 * sx, halfV = 0.96 * sz
      const rad = Math.hypot(halfU, halfV) + 0.65
      const u = (hash(seed + k * 13.7 + 4) - 0.5) * Math.max(0, hu - halfU - 1.2) * 1.4
      const v = (hash(seed + k * 17.3 + 5) - 0.5) * Math.max(0, hv - halfV - 1.2) * 1.2
      const hit = fits(u, v, halfU, halfV, rad) ?? (k === 0 ? fits(0, 0, halfU, halfV, rad) : null)
      if (hit) {
        out.hvac.push(hit[0], eaveY, hit[1], yaw, sx, sy, sz)
        placed.push([hit[0], hit[1], rad])
      }
    }
  }
}

/** Places pure-instanced 3D mechanical units strictly inside a flat polygon roof. */
function emitFlatRoofProps(
  xs: readonly number[],
  zs: readonly number[],
  ob: { cx: number; cz: number; ux: number; uz: number; hu: number; hv: number },
  eaveY: number,
  heightM: number,
  country: string | undefined,
  seed: number,
  out: RooftopProps
): void {
  const area = Math.abs(signedArea(xs as number[], zs as number[]))
  placeRoofMechanicals(ob, area, eaveY, heightM, country, seed, (x, z) => pointInXZ(xs, zs, x, z), out)
}

/**
 * Extracts flat-roof clusters directly from a baked Ring A mesh (`StationKit_<id>_A` in `scene.glb`) and emits
 * grounded 3D HVAC chillers, stair/elevator penthouses, and (for North America) rooftop water towers.
 * Every unit's corners are verified against the exact flat-roof triangles so nothing overhangs or floats.
 */
export const extractBakedFlatRoofProps = (...on: Parameters<typeof bakedRoofPropSteps>): void => finishSteps(bakedRoofPropSteps(...on))

export function* bakedRoofPropSteps(
  mesh: THREE.Mesh,
  matrixToGroup: THREE.Matrix4,
  placer: KitPlacer,
  country: string | undefined,
  out: RooftopProps
): Steps {
  const geom = mesh.geometry
  const pos = geom.getAttribute('position')
  const nrm = geom.getAttribute('normal')
  const tint = geom.getAttribute('tint')
  if (!pos || !nrm || !tint) return
  const index = geom.index
  const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3)
  if (triCount === 0) return

  interface RoofTri {
    ax: number; az: number; bx: number; bz: number; cx: number; cz: number
    y: number; area: number
  }
  const roofTris: RoofTri[] = []
  const vertKeyToTri = new Map<string, number>()
  const parent: number[] = []
  const find = (i: number): number => {
    let r = i
    while (parent[r] !== r) r = parent[r]
    let c = i
    while (parent[c] !== r) { const n = parent[c]; parent[c] = r; c = n }
    return r
  }
  const union = (a: number, b: number) => {
    const ra = find(a), rb = find(b)
    if (ra !== rb) parent[rb] = ra
  }

  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3()
  for (let t = 0; t < triCount; t++) {
    if (t % 2000 === 1999) yield
    const i0 = index ? index.getX(t * 3) : t * 3
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2
    // Upward flat roof cap only (pitched roofs have ny < 0.94)
    if (nrm.getY(i0) < 0.96 || nrm.getY(i1) < 0.96 || nrm.getY(i2) < 0.96) continue
    const s0 = Math.round(tint.getW(i0) * 255) & 3
    const s1 = Math.round(tint.getW(i1) * 255) & 3
    const s2 = Math.round(tint.getW(i2) * 255) & 3
    if (s0 !== SURF_ROOF || s1 !== SURF_ROOF || s2 !== SURF_ROOF) continue

    va.fromBufferAttribute(pos, i0).applyMatrix4(matrixToGroup)
    vb.fromBufferAttribute(pos, i1).applyMatrix4(matrixToGroup)
    vc.fromBufferAttribute(pos, i2).applyMatrix4(matrixToGroup)
    if (Math.max(Math.abs(va.y - vb.y), Math.abs(va.y - vc.y)) > 0.25) continue
    const area = Math.abs((vb.x - va.x) * (vc.z - va.z) - (vc.x - va.x) * (vb.z - va.z)) * 0.5
    if (area < 0.05) continue

    const tid = roofTris.length
    const y = (va.y + vb.y + vc.y) / 3
    roofTris.push({ ax: va.x, az: va.z, bx: vb.x, bz: vb.z, cx: vc.x, cz: vc.z, y, area })
    parent.push(tid)
    const yq = Math.round(y * 4)
    for (const v of [va, vb, vc]) {
      const k = `${Math.round(v.x * 5)},${yq},${Math.round(v.z * 5)}`
      const prev = vertKeyToTri.get(k)
      if (prev !== undefined) union(prev, tid)
      else vertKeyToTri.set(k, tid)
    }
  }
  if (roofTris.length === 0) return

  const clusters = new Map<number, number[]>()
  for (let i = 0; i < roofTris.length; i++) {
    const r = find(i)
    let list = clusters.get(r)
    if (!list) clusters.set(r, (list = []))
    list.push(i)
  }

  let ci = 0
  for (const tids of clusters.values()) {
    if (++ci % 16 === 0) yield
    let area = 0, ySum = 0
    const xs: number[] = [], zs: number[] = []
    const seenV = new Set<string>()
    for (const tid of tids) {
      const tr = roofTris[tid]
      area += tr.area
      ySum += tr.y * tr.area
      for (const [x, z] of [[tr.ax, tr.az], [tr.bx, tr.bz], [tr.cx, tr.cz]]) {
        const vk = `${Math.round(x * 5)},${Math.round(z * 5)}`
        if (!seenV.has(vk)) { seenV.add(vk); xs.push(x); zs.push(z) }
      }
    }
    if (area < 50 || xs.length < 3) continue
    const eaveY = ySum / area
    const ob = orientedBox(xs, zs)
    if (ob.hv < 3.0 || Math.hypot(ob.cx, ob.cz) > ROOFTOP_MAX_RADIUS_M) continue
    const groundY = placer.ground(ob.cx, ob.cz).mid
    const heightM = eaveY - groundY
    if (heightM < 5.0) continue
    const contains = (px: number, pz: number): boolean => {
      for (let k = 0; k < tids.length; k++) {
        const tr = roofTris[tids[k]]
        if (triHitXZ(tr.ax, tr.az, tr.bx, tr.bz, tr.cx, tr.cz, px, pz)) return true
      }
      return false
    }
    placeRoofMechanicals(ob, area, eaveY, heightM, country, ci * 43 + 7, contains, out)
  }
}

export interface ParkedLotCars {
  cars: number[]
  suvs: number[]
  trucks: number[]
}

export interface ExtractParkingLotCarsOptions {
  roadMeshes: readonly { mesh: THREE.Mesh; matrix: THREE.Matrix4 }[]
  buildingMeshes: readonly { mesh: THREE.Mesh; matrix: THREE.Matrix4 }[]
  ringBPlacements: readonly KitPlacement[]
  waters: readonly ((x: number, z: number) => boolean)[]
  existingPropPositions: readonly Float32Array[]
  /** Optional OSM rail polylines (in kit.group XZ metres) and yard classifier so no lot car ever enters rail yards or sidings. */
  railPolylines?: readonly (readonly (readonly [number, number])[])[]
  railYard?: RailYard
  placer: KitPlacer
  ex: KitExclusion
  worldAnchorBaseX: number
  worldAnchorBaseZ: number
  maxCars?: number
}

/** Exact bay lattice matching `StationKitMaterials.ts` lines 724-730 (2.75 m bay width, 16.5 m double-row pitch). */
const LOT_BAY_W_M = 2.75
const LOT_ROW_PITCH_M = 16.5
const LOT_CAR_MAX_DIST_M = 420
const LOT_CELL_M = 20

/**
 * Populates sparsely and naturally clustered parked cars inside marked commuter parking lot bays (`LOT_ASPHALT` pads).
 * Aligns vehicles to the shader's `2.75 m x 16.5 m` stall stripes and guarantees strict clearance from all streets,
 * service roads, crosswalks, rail beds, bridges, buildings, hero stations, water, and existing street props.
 */
export const extractParkingLotCars = (opts: ExtractParkingLotCarsOptions): ParkedLotCars => finishSteps(parkingLotCarSteps(opts))

export function* parkingLotCarSteps(opts: ExtractParkingLotCarsOptions): Steps<ParkedLotCars> {
  const out: ParkedLotCars = { cars: [], suvs: [], trucks: [] }
  const maxCars = opts.maxCars ?? 420
  const maxDistSq = (LOT_CAR_MAX_DIST_M + 20) ** 2

  interface Tri3 {
    ax: number; ay: number; az: number
    bx: number; by: number; bz: number
    cx: number; cy: number; cz: number
    minX: number; maxX: number; minZ: number; maxZ: number
  }
  const lotGrid = new Map<string, Tri3[]>()
  const forbidGrid = new Map<string, Tri3[]>()
  const lotCells = new Set<string>()
  const addToGrid = (grid: Map<string, Tri3[]>, tr: Tri3, pad: number, trackKeys?: Set<string>) => {
    const x0 = Math.floor((tr.minX - pad) / LOT_CELL_M), x1 = Math.floor((tr.maxX + pad) / LOT_CELL_M)
    const z0 = Math.floor((tr.minZ - pad) / LOT_CELL_M), z1 = Math.floor((tr.maxZ + pad) / LOT_CELL_M)
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const k = `${gx},${gz}`
        let list = grid.get(k)
        if (!list) grid.set(k, (list = []))
        list.push(tr)
        trackKeys?.add(k)
      }
    }
  }

  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3()
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nVec = new THREE.Vector3()

  for (const { mesh, matrix } of opts.roadMeshes) {
    const geom = mesh.geometry
    const pos = geom.getAttribute('position')
    const tint = geom.getAttribute('tint')
    const span = geom.getAttribute('span')
    if (!pos || !tint) continue
    const index = geom.index
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3)
    const spanScale = typeof mesh.userData?.kitSpanScale === 'number' ? mesh.userData.kitSpanScale : 1
    for (let t = 0; t < triCount; t++) {
      if (t % 1000 === 999) yield
      const i0 = index ? index.getX(t * 3) : t * 3
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2
      va.fromBufferAttribute(pos, i0).applyMatrix4(matrix)
      vb.fromBufferAttribute(pos, i1).applyMatrix4(matrix)
      vc.fromBufferAttribute(pos, i2).applyMatrix4(matrix)
      const minX = Math.min(va.x, vb.x, vc.x), maxX = Math.max(va.x, vb.x, vc.x)
      const minZ = Math.min(va.z, vb.z, vc.z), maxZ = Math.max(va.z, vb.z, vc.z)
      const midX = (minX + maxX) * 0.5, midZ = (minZ + maxZ) * 0.5
      if (midX * midX + midZ * midZ > maxDistSq && minX * minX + minZ * minZ > maxDistSq) continue

      e1.subVectors(vb, va)
      e2.subVectors(vc, va)
      nVec.crossVectors(e1, e2)
      const nLen = nVec.length()
      if (nLen < 1e-6) continue
      const ny = Math.abs(nVec.y) / nLen

      const r = (tint.getX(i0) + tint.getX(i1) + tint.getX(i2)) / 3
      const g = (tint.getY(i0) + tint.getY(i1) + tint.getY(i2)) / 3
      const b = (tint.getZ(i0) + tint.getZ(i1) + tint.getZ(i2)) / 3
      const w0 = Math.round(tint.getW(i0) * 255)
      const w1 = Math.round(tint.getW(i1) * 255)
      const w2 = Math.round(tint.getW(i2) * 255)
      const isPlain = w0 === SURF_PLAIN && w1 === SURF_PLAIN && w2 === SURF_PLAIN
      const luma = 0.299 * r + 0.587 * g + 0.114 * b
      const isGrass = g - r > 0.015 && g - b > 0.08
      const isPaving = luma >= 0.42
      const isBallast = r - b >= 0.008
      const isRed = r - g >= 0.12
      let isRaggedEdge = false
      if (span) {
        const sy = ((span.getY(i0) + span.getY(i1) + span.getY(i2)) / 3) * spanScale
        const sx = ((span.getX(i0) + span.getX(i1) + span.getX(i2)) / 3) * spanScale
        if (sy > PAD_EDGE_SPAN - 60 && sx < 0.94) isRaggedEdge = true
      }
      const isLot = isPlain && ny > 0.96 && !isGrass && !isPaving && !isBallast && !isRed && !isRaggedEdge
      const tr: Tri3 = { ax: va.x, ay: va.y, az: va.z, bx: vb.x, by: vb.y, bz: vb.z, cx: vc.x, cy: vc.y, cz: vc.z, minX, maxX, minZ, maxZ }
      if (isLot) addToGrid(lotGrid, tr, 0, lotCells)
      else addToGrid(forbidGrid, tr, 2.2)
    }
  }
  if (lotCells.size === 0) return out

  // Add Ring A & hero building footprints into forbidGrid so no car touches any building or station overhang
  for (const { mesh, matrix } of opts.buildingMeshes) {
    const geom = mesh.geometry
    const pos = geom.getAttribute('position')
    if (!pos) continue
    const index = geom.index
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3)
    for (let t = 0; t < triCount; t++) {
      if (t % 1000 === 999) yield
      const i0 = index ? index.getX(t * 3) : t * 3
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2
      va.fromBufferAttribute(pos, i0).applyMatrix4(matrix)
      vb.fromBufferAttribute(pos, i1).applyMatrix4(matrix)
      vc.fromBufferAttribute(pos, i2).applyMatrix4(matrix)
      const minX = Math.min(va.x, vb.x, vc.x), maxX = Math.max(va.x, vb.x, vc.x)
      const minZ = Math.min(va.z, vb.z, vc.z), maxZ = Math.max(va.z, vb.z, vc.z)
      if ((minX + maxX) * (minX + maxX) * 0.25 + (minZ + maxZ) * (minZ + maxZ) * 0.25 > maxDistSq) continue
      const tr: Tri3 = { ax: va.x, ay: va.y, az: va.z, bx: vb.x, by: vb.y, bz: vb.z, cx: vc.x, cy: vc.y, cz: vc.z, minX, maxX, minZ, maxZ }
      addToGrid(forbidGrid, tr, 2.2)
    }
  }

  yield
  // Ring B building footprints within lot range
  interface PolyBox { xs: number[]; zs: number[]; minX: number; maxX: number; minZ: number; maxZ: number }
  const ringBGrid = new Map<string, PolyBox[]>()
  for (const p of opts.ringBPlacements) {
    if (p.xz.length < 6) continue
    const xs: number[] = [], zs: number[] = []
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
    for (let i = 0; i + 1 < p.xz.length; i += 2) {
      const x = p.xz[i], z = p.xz[i + 1]
      xs.push(x); zs.push(z)
      if (x < minX) minX = x; if (x > maxX) maxX = x
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z
    }
    const midX = (minX + maxX) * 0.5, midZ = (minZ + maxZ) * 0.5
    if (midX * midX + midZ * midZ > maxDistSq) continue
    const pb: PolyBox = { xs, zs, minX, maxX, minZ, maxZ }
    const x0 = Math.floor((minX - 2.5) / LOT_CELL_M), x1 = Math.floor((maxX + 2.5) / LOT_CELL_M)
    const z0 = Math.floor((minZ - 2.5) / LOT_CELL_M), z1 = Math.floor((maxZ + 2.5) / LOT_CELL_M)
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
      const k = `${gx},${gz}`
      let list = ringBGrid.get(k)
      if (!list) ringBGrid.set(k, (list = []))
      list.push(pb)
    }
  }

  // Existing street prop spatial hash (lamps, street cars, bollards, signals)
  const propGrid = new Map<string, number[]>()
  const PROP_CELL = 10
  for (const arr of opts.existingPropPositions) {
    for (let i = 0; i + 2 < arr.length; i += 3) {
      const x = arr[i], z = arr[i + 2]
      if (x * x + z * z > maxDistSq) continue
      const k = `${Math.floor(x / PROP_CELL)},${Math.floor(z / PROP_CELL)}`
      let list = propGrid.get(k)
      if (!list) propGrid.set(k, (list = []))
      list.push(x, z)
    }
  }

  yield
  // OSM rail sidings / yard tracks spatial hash (strict 6.5 m clearance so no parked car ever lands on or beside yard rails)
  const railGrid = new Map<string, [number, number, number, number][]>()
  const RAIL_CLEAR_M = 6.5
  for (const poly of opts.railPolylines ?? []) {
    for (let i = 0; i + 1 < poly.length; i++) {
      const [x0, z0] = poly[i], [x1, z1] = poly[i + 1]
      const minX = Math.min(x0, x1) - RAIL_CLEAR_M, maxX = Math.max(x0, x1) + RAIL_CLEAR_M
      const minZ = Math.min(z0, z1) - RAIL_CLEAR_M, maxZ = Math.max(z0, z1) + RAIL_CLEAR_M
      if (minX * minX + minZ * minZ > maxDistSq && maxX * maxX + maxZ * maxZ > maxDistSq) continue
      const gx0 = Math.floor(minX / LOT_CELL_M), gx1 = Math.floor(maxX / LOT_CELL_M)
      const gz0 = Math.floor(minZ / LOT_CELL_M), gz1 = Math.floor(maxZ / LOT_CELL_M)
      for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
        const k = `${gx},${gz}`
        let list = railGrid.get(k)
        if (!list) railGrid.set(k, (list = []))
        list.push([x0, z0, x1, z1])
      }
    }
  }

  const sampleLotY = (px: number, pz: number): number | null => {
    const list = lotGrid.get(`${Math.floor(px / LOT_CELL_M)},${Math.floor(pz / LOT_CELL_M)}`)
    if (!list) return null
    for (let i = 0; i < list.length; i++) {
      const tr = list[i]
      if (px < tr.minX - 0.01 || px > tr.maxX + 0.01 || pz < tr.minZ - 0.01 || pz > tr.maxZ + 0.01) continue
      const bary = triHitXZ(tr.ax, tr.az, tr.bx, tr.bz, tr.cx, tr.cz, px, pz)
      if (bary) return bary[0] * tr.ay + bary[1] * tr.by + bary[2] * tr.cy
    }
    return null
  }

  const hitsForbid = (px: number, pz: number, halfX: number, halfZ: number): boolean => {
    const minX = px - halfX, maxX = px + halfX, minZ = pz - halfZ, maxZ = pz + halfZ
    const gx0 = Math.floor(minX / LOT_CELL_M), gx1 = Math.floor(maxX / LOT_CELL_M)
    const gz0 = Math.floor(minZ / LOT_CELL_M), gz1 = Math.floor(maxZ / LOT_CELL_M)
    const margin = 2.0
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const list = forbidGrid.get(`${gx},${gz}`)
        if (list) {
          for (let i = 0; i < list.length; i++) {
            const tr = list[i]
            if (tr.maxX < minX - margin || tr.minX > maxX + margin || tr.maxZ < minZ - margin || tr.minZ > maxZ + margin) continue
            // Check car corners & center against triangle and its edges
            if (triHitXZ(tr.ax, tr.az, tr.bx, tr.bz, tr.cx, tr.cz, px, pz)) return true
            for (const [qx, qz] of [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]]) {
              if (triHitXZ(tr.ax, tr.az, tr.bx, tr.bz, tr.cx, tr.cz, qx, qz)) return true
              if (
                pointToSegDist2D(qx, qz, tr.ax, tr.az, tr.bx, tr.bz) < margin ||
                pointToSegDist2D(qx, qz, tr.bx, tr.bz, tr.cx, tr.cz) < margin ||
                pointToSegDist2D(qx, qz, tr.cx, tr.cz, tr.ax, tr.az) < margin
              ) return true
            }
            // Also check if a triangle vertex falls inside the expanded car footprint
            for (const [vx, vz] of [[tr.ax, tr.az], [tr.bx, tr.bz], [tr.cx, tr.cz]]) {
              if (vx >= minX - margin && vx <= maxX + margin && vz >= minZ - margin && vz <= maxZ + margin) return true
            }
          }
        }
        const bList = ringBGrid.get(`${gx},${gz}`)
        if (bList) {
          for (let i = 0; i < bList.length; i++) {
            const pb = bList[i]
            if (pb.maxX < minX - margin || pb.minX > maxX + margin || pb.maxZ < minZ - margin || pb.minZ > maxZ + margin) continue
            if (pointInXZ(pb.xs, pb.zs, px, pz)) return true
            for (const [qx, qz] of [[minX - margin, minZ - margin], [maxX + margin, minZ - margin], [maxX + margin, maxZ + margin], [minX - margin, maxZ + margin]]) {
              if (pointInXZ(pb.xs, pb.zs, qx, qz)) return true
            }
          }
        }
      }
    }
    return false
  }

  const hitsProp = (px: number, pz: number): boolean => {
    const cx = Math.floor(px / PROP_CELL), cz = Math.floor(pz / PROP_CELL)
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = propGrid.get(`${cx + dx},${cz + dz}`)
        if (!list) continue
        for (let i = 0; i + 1 < list.length; i += 2) {
          if (Math.hypot(px - list[i], pz - list[i + 1]) < 3.6) return true
        }
      }
    }
    return false
  }

  const hitsWaterOrTrack = (px: number, pz: number, halfX: number, halfZ: number): boolean => {
    for (const [qx, qz] of [[px, pz], [px - halfX, pz - halfZ], [px + halfX, pz - halfZ], [px + halfX, pz + halfZ], [px - halfX, pz + halfZ]]) {
      for (let w = 0; w < opts.waters.length; w++) if (opts.waters[w](qx, qz)) return true
    }
    const pad = Math.hypot(halfX, halfZ)
    const [ga, gl] = opts.placer.track(px, pz)
    if (ga < opts.ex.trackEndAlong + pad && gl > opts.ex.trackMinLeft - 3.5 - pad && gl < opts.ex.trackMaxLeft + 3.5 + pad) return true
    for (let b = 0; b < opts.ex.boxes.length; b++) {
      const bx = opts.ex.boxes[b]
      if (ga > bx.along0 - 3 - pad && ga < bx.along1 + 3 + pad && gl > bx.left0 - 3 - pad && gl < bx.left1 + 3 + pad) return true
    }
    for (let b = 0; b < opts.ex.ballast.length; b++) {
      const bl = opts.ex.ballast[b]
      if (ga > bl.along0 - 3 - pad && ga < bl.along1 + 3 + pad && gl > bl.left0 - 3.5 - pad && gl < bl.left1 + 3.5 + pad) return true
    }
    if (opts.railYard) {
      const a = px * opts.placer.fx + pz * opts.placer.fz
      const l = px * opts.placer.lx + pz * opts.placer.lz
      if (opts.railYard(a, l)) return true
    }
    if (railGrid.size > 0) {
      const gx = Math.floor(px / LOT_CELL_M), gz = Math.floor(pz / LOT_CELL_M)
      const segs = railGrid.get(`${gx},${gz}`)
      if (segs) {
        const clearR = RAIL_CLEAR_M + pad
        for (let i = 0; i < segs.length; i++) {
          const [x0, z0, x1, z1] = segs[i]
          if (pointToSegDist2D(px, pz, x0, z0, x1, z1) < clearR) return true
        }
      }
    }
    return false
  }

  const seenBay = new Set<string>()
  let total = 0
  const baseWx = opts.worldAnchorBaseX
  const baseWz = opts.worldAnchorBaseZ

  for (const ck of lotCells) {
    if (total >= maxCars) break
    yield
    const [gx, gz] = ck.split(',').map(Number)
    const lx0 = gx * LOT_CELL_M, lx1 = lx0 + LOT_CELL_M
    const lz0 = gz * LOT_CELL_M, lz1 = lz0 + LOT_CELL_M
    const bi0 = Math.floor((baseWx + lx0) / LOT_BAY_W_M)
    const bi1 = Math.ceil((baseWx + lx1) / LOT_BAY_W_M)
    const ri0 = Math.floor((baseWz + lz0) / LOT_ROW_PITCH_M)
    const ri1 = Math.ceil((baseWz + lz1) / LOT_ROW_PITCH_M)

    for (let ri = ri0; ri <= ri1 && total < maxCars; ri++) {
      for (let halfRow = 0; halfRow < 2 && total < maxCars; halfRow++) {
        const bayWz = (ri + (halfRow === 0 ? 0.33 : 0.67)) * LOT_ROW_PITCH_M
        const lz = bayWz - baseWz
        if (lz < lz0 - 0.5 || lz > lz1 + 0.5) continue
        for (let bi = bi0; bi <= bi1 && total < maxCars; bi++) {
          const bayWx = (bi + 0.5) * LOT_BAY_W_M
          const lx = bayWx - baseWx
          if (lx < lx0 - 0.5 || lx > lx1 + 0.5) continue
          const bk = `${bi},${ri},${halfRow}`
          if (seenBay.has(bk)) continue
          seenBay.add(bk)

          const dist = Math.hypot(lx, lz)
          if (dist < 14 || dist > LOT_CAR_MAX_DIST_M) continue

          // Natural commuter lot clustering: denser clusters nearer the station, realistic empty bays & quiet outer rows
          const macro = hash(Math.floor(bi / 6) * 17.31 + ri * 43.17 + halfRow * 7.91)
          const micro = hash(Math.floor(bi / 2) * 31.73 + ri * 11.37 + halfRow * 3.13)
          const rBay = hash(bi * 73.13 + ri * 19.71 + halfRow * 5.39)
          const baseFill = dist < 170 ? 0.48 : dist < 290 ? 0.36 : 0.22
          const chance = baseFill * (0.30 + 1.35 * (macro * 0.52 + micro * 0.48))
          if (rBay >= chance) continue

          const yC = sampleLotY(lx, lz)
          if (yC === null) continue
          const y00 = sampleLotY(lx - 1.15, lz - 2.50)
          const y10 = sampleLotY(lx + 1.15, lz - 2.50)
          const y11 = sampleLotY(lx + 1.15, lz + 2.50)
          const y01 = sampleLotY(lx - 1.15, lz + 2.50)
          if (y00 === null || y10 === null || y11 === null || y01 === null) continue
          const yMin = Math.min(yC, y00, y10, y11, y01)
          const yMax = Math.max(yC, y00, y10, y11, y01)
          if (yMax - yMin > 0.24) continue

          if (hitsForbid(lx, lz, 1.0, 2.35)) continue
          if (hitsWaterOrTrack(lx, lz, 1.1, 2.4)) continue
          if (hitsProp(lx, lz)) continue

          const tKind = hash(bi * 91.37 + ri * 7.19 + halfRow * 13.73)
          let kind: 'cars' | 'suvs' | 'trucks' = tKind < 0.56 ? 'cars' : tKind < 0.94 ? 'suvs' : 'trucks'
          if (kind === 'trucks') {
            // Only put an occasional work van/box truck in outer bays where extra 6.1 m length fits cleanly
            if (dist < 110 || sampleLotY(lx - 1.25, lz - 3.1) === null || sampleLotY(lx + 1.25, lz + 3.1) === null || hitsForbid(lx, lz, 1.2, 3.05)) {
              kind = 'suvs'
            }
          }

          // ~78% nose-in toward central spine, ~22% backed-in, with slight natural human parking imperfection
          const noseIn = hash(bi * 23.1 + ri * 59.3 + halfRow * 2.7) < 0.78
          const baseYaw = (halfRow === 0 ? 0 : Math.PI) + (noseIn ? 0 : Math.PI)
          const yaw = baseYaw + (hash(bi * 5.17 + ri * 2.93 + halfRow) - 0.5) * 0.068
          const jx = (hash(bi * 9.73 + ri * 4.31) - 0.5) * 0.16
          const jz = (hash(bi * 3.37 + ri * 8.19) - 0.5) * 0.22

          out[kind].push(lx + jx, yC + 0.015, lz + jz, yaw)
          total++
        }
      }
    }
  }
  return out
}

/** Outlines of the mapped houses and streets within `reachM` of the line, for things that must keep off them. */
export function* kitObstacles(kit: StationKitData, placer: KitPlacer, reachM: number, out: { add(ring: number[]): void }): Generator<void, void, void> {
  const near = (x: number, z: number) => Math.abs(placer.track(x, z)[1]) < reachM
  let n = 0
  for (const rows of [kit.b, kit.e]) for (const row of rows ?? []) {
    if ((++n & 63) === 0) yield
    const p = placeOutline(outlineFromFlat(row, 1, 1), placer)
    if (near(p.cx, p.cz)) out.add(flatXZ(p.xs, p.zs))
  }
  for (const row of kit.ha ?? []) {
    const p = placeOutline(outlineFromFlat(row, 5, 0.1), placer)
    out.add(flatXZ(p.xs, p.zs))
  }
  for (const row of kit.hr ?? []) {
    if ((++n & 63) === 0) yield
    const halfWidthM = row[0] / 10, { xs, zs } = placeOutline(outlineFromFlat(row, 1, 0.1), placer)
    for (let i = 1; i < xs.length; i++) {
      if (!near(xs[i], zs[i]) && !near(xs[i - 1], zs[i - 1])) continue
      const long = Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]) || 1, ox = ((zs[i] - zs[i - 1]) / long) * halfWidthM, oz = (-(xs[i] - xs[i - 1]) / long) * halfWidthM
      out.add([xs[i - 1] + ox, zs[i - 1] + oz, xs[i] + ox, zs[i] + oz, xs[i] - ox, zs[i] - oz, xs[i - 1] - ox, zs[i - 1] - oz])
    }
  }
}
