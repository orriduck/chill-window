import * as THREE from 'three/webgpu'
import { castFromAbove } from '../../atmosphere/castFromAbove'
import { loadKtx2Texture } from '../../core/ktx2Loader'
import { legLakeOverStop, legLineAt, legScapeCover, legScapeStopS } from '../legScape'
import type { GreatBridge, LegLandmark, MeasuredLine, TownData } from '../measuredLine'
import { registerSceneryPoint } from '../sceneryRegistration'
import { crossingsOf, decodeCrossings, mouthsOf, openingOf, portlandCrossingsVersion, type Crossing, type CrossingData, type TunnelMouth } from '../crossings'
import { secondTrackAt } from '../secondTrack'
import { evaluateElevation, evaluateTrack2LateralOffset } from '../WorldSpline'
import { RING0_MAX_LATERAL_M } from '../UnifiedWorldSurface'
import { HouseFootprints, setLegHouses, stopGroundNear } from './houseFootprints'
import { buildGreatBridge } from './greatBridge'
import { riverSpot, riversOfLine, type River } from '../rivers'
import { riverGeometry } from '../water/riverMesh'
import { waterGeometry, waterMesh } from '../water/waterMaterial'
import { LINE_BRIDGE_ABUTMENT_M, type CrossingPlace } from './legCrossings'
import { bedOfLine, buildTownRoadSteps, layStreetSteps, buildTownRoadJunctionsSteps, decodeRoads, roadFenceSteps, giveWayToCrossings, onRails, PORTAL_NEAR_M, prepareRoadTileLayoutSteps, roadGround, roadRings, roadsBetween, type RoadData, type RoadTileLayout, type TownRoad, type TownRoads } from './legRoads'
import { clearRoadClearancePrefix, setRoadClearance } from '../roadClearance'
import { HighwayFurnitureCollector } from './highwayFurniture'
import { EuropeHighwayFurniture, SignAtlas } from './europeHighwayFurniture'
import type { GradeSample } from './highwayGrade'
import { accToGeometry, box, buildTownHouse, newAcc, SURF_PLAIN, type Acc, type TownLook } from './StationKitGeometry'
import type { FootprintObb2D } from './usUrbanMatch'
import type { UsTownLots } from './usTownLots'
import { EU_YARD_REACH_M, EuHousePieces } from './euHousePieces'
import { loadNortheast, northeast, NortheastKit } from './northeastKit'
import { TOWN_LOOKS } from './townLooks'
import { roadMarkingColours, type RoadMarkingColours } from './roadMarkingRules'
import { GLOBAL_STATIONS, getStationIndexById } from '../GlobalRailNetwork'
import { layCityHouses, underOutline } from './cityHouses'
import { laySideRails } from './sideRails'
import { PAVED_KINDS, layCityLots, onDrives, parkedCars, type CityLand } from './cityLots'
import type { StreetPropGeometries } from './streetPropGeometry'
import { buildGroundPolyMesh, createGroundPolyMaterial, loadLegGroundPolys, type GroundPolyEntry } from './legGroundPolys'
import { nearStationKitTrack, setLegTreeWater, setLegTreesFor, stationKitStops, stationKitTerrain, stationKitTerrainLoadedIds, stationKitTerrainVersion, stationKitTracksVersion, stationTerrainRadius } from './stationKits'
import type { Leg } from '../boston/portland/track'
import type { StationSplineLike, StationSurfaceLike } from './StationSurroundings'

/** One tile is one mesh, so the towns cost two or three draw calls in view. */
/** Points of the line under the tracks beside it. */
const LINE_STEP_M = 6
const TILE_M = 3_000
const SHOW_M = 5_000
export const TOWN_REACH_M = 6_500
/** The streets of a line start 2 km from its stop, and its measured land up to 8 km: the data load at the stop. */
const LINE_LEAD_M = 8_100
/** Outside this distance from the line a house stands on one height sample. */
const CORNERS_WITHIN_M = 750
/** Closer houses have a window row on each floor, and eaves and balconies where the region has them. */
const DETAIL_WITHIN_M = 600
const BED_CLEAR_M = 13
/** Where the line of the game bends otherwise than the map, a far house can come down beside another stretch of the line. It is left out this near to it. */
const STRAY_WITHIN_M = 600
const STRAY_M = 50
/** Radius of the crown of a city tree at scale 1. */
const CROWN_M = 5
/** A house does not stand on ground that falls more than this share of its length. */
const MAX_FALL = 0.45
/** Maximum total terrain drop across a house footprint before skipping the site (preserves the previous 3 m foot + 9 m floors cap). */
export const MAX_SLOPE_PLINTH_M = 12

/**
 * Computes the ground-floor window datum (`top`) and extra height (`floors`) for a building on
 * sloped terrain spanning `[base, top]`. Keeping `top` at the uphill ground stops slopes, snow
 * banks, and approach roads from cutting across ground-floor windows while the solid foundation
 * skirt extends down to `base - foot` so the downhill side never floats.
 */
export function computeHouseSlopeFit(base: number, top: number): { top: number; floors: number } | null {
  if (top - base > MAX_SLOPE_PLINTH_M) return null
  return { top, floors: 0 }
}
const FOOT_M = 1.6
const BASE_WALL: [number, number, number] = [0.3, 0.28, 0.26]
const FAR_FOOT_M = 5
/** Farther out the drawn land is a coarse grid, which can lie well under the corner of a house on a slope. */
const FINE_LAND_M = RING0_MAX_LATERAL_M - 24
/** From the centre of a stair house to a house. */
const STAIR_CLEAR_M = 3
const REVEAL_SECONDS = 1.6
const RETRY_MS = 15_000
const HOUSES_PER_CLOCK_CHECK = 8
/** Trees reach 700 m from the line, and a house reaches beyond its centre. */
const TREE_REACH_M = 760
const HOUSE_REACH_ALONG_M = 150
/** Grass reaches 92 m from the line. The outlines of the streets there are kept for a piece of the line. */
const GRASS_REACH_M = 130
const GRASS_PIECE_M = 120
const GRASS_PIECES = 24
const ROADS_PER_CLOCK_CHECK = 2
/** The heights of a highway depend on the land this far beyond the tile. */
const HIGHWAY_REACH_M = 1_500
/** A street over a bored part of the line lies this high over the rails. */
const OVER_BORE_M = 7.6
const OVER_RIVER_M = 1.5

/** A line with houses. It is the same object for the whole ride. */
export interface TownLine {
  id?: string
  /** Starting station id, used to resolve country road markings & facade masonry rules when not overridden. */
  from?: string
  to?: string
  towns?: () => Promise<TownData>
  /** Streets between the houses. */
  roads?: () => Promise<RoadData>
  filterRoads?: (roads: TownRoads, world?: (past: number, lateralM: number) => { x: number; z: number }) => TownRoads
  filterHouses?: (houses: TownHouse[], place: (h: TownHouse) => { x: number; z: number; ux: number; uz: number }) => TownHouse[]
  /** Optional world-XZ predicate suppressing cobra streetlight poles inside baked ramps/overpasses. */
  excludeLight?: (worldX: number, worldZ: number) => boolean
  /** Rivers of a measured line (world/rivers.ts). */
  rivers?: MeasuredLine['rivers']
  alpine?: true
  /** Bridges, underpasses and level crossings of the streets. */
  crossings?: CrossingData
  /** Lazy-loaded crossing data (keeps per-leg crossings out of initial JS). */
  loadCrossings?: () => Promise<CrossingData>
  /** Branches may have already registered their decoded streets for terrain grading. */
  registeredCrossings?: () => readonly Crossing[]
  /** Surveyed approach profiles for bridges between the streets of a branch. */
  fitBridges?: (bridges: RoadTileLayout['bridges']) => void
  /** Whether overhead catenary wires run above the tracks (adds wire-protection screens on overbridges). Defaults to true. */
  electrified?: boolean
  greatBridges?: readonly GreatBridge[]
  /** Dedicated per-leg landmark GLBs mounted in place of generic towns.ts boxes. */
  landmarks?: () => Promise<readonly LegLandmark[]>
  roadPaint?: RoadMarkingColours
  /** Share [0..1] of brick/ashlar/clapboard facade detail on open-line buildings (defaults from `from` country). */
  brickShare?: number
  look?: TownLook
  looks?: MeasuredLine['looks']
  /** No house stands on lower ground: water covers it. */
  dryM?: number
  /** Outlines in the world of baked streets between two places on the leg. No tree or grass stands on them. */
  paved?: (fromPast: number, toPast: number) => readonly (readonly number[])[]
  /** The ground, the large buildings and the trees between the streets of a city (cityLots.ts). */
  land?: () => Promise<CityLand>
}

function lineCountry(line: TownLine | null): string | undefined {
  if (!line?.from) return undefined
  const idx = getStationIndexById(line.from)
  return idx > 0 ? GLOBAL_STATIONS[idx - 1]?.country : undefined
}

function isBrickCountry(country: string | undefined): boolean {
  return country === 'USA' || country === 'Canada' || country === 'United Kingdom'
}
export interface CrossingResources {
  assets: import('../../core/Assets').AssetRegistry | null
  secondElsewhere(s: number): boolean
}

/** One leg of a route that is not at its place on the world loop. `on` runs with the line of the leg. */
export interface TownLeg {
  leg: Leg
  place: (s: number) => TownPlace
  on: <T>(fn: () => T) => T
  /** Whether this leg draws the land between two distances for the leg of the caller. */
  serves: (fromS: number, toS: number) => boolean
}
export type TownPlace = { line: TownLine; past: number; toGame: (dataM: number) => number }

export interface TownHouse {
  past: number
  lateralM: number
  /** Long axis, clockwise from the heading of the line. */
  turn: number
  lengthM: number
  widthM: number
  heightM: number
  /** Optional packed OSM tags: bits 0..1 roof (0 auto, 1 flat, 2 gabled, 3 hipped), 2..4 kind, 5..6 material, 7 a wing. */
  flags?: number
  /** A wing: the index of its house, whose colours and roof it takes. */
  wingOf?: number
}

const WING_FLAG = 128
const WING_REACH_M = 150

/** The house of a wing: the nearest one with the same height and tags. */
function houseOfWing(houses: readonly TownHouse[], i: number): number {
  const w = houses[i]
  let best = i, near = Infinity
  for (const step of [-1, 1]) {
    for (let k = i + step; k >= 0 && k < houses.length && Math.abs(houses[k].past - w.past) < WING_REACH_M; k += step) {
      const h = houses[k], d = Math.hypot(h.past - w.past, h.lateralM - w.lateralM)
      if (d < near && h.heightM === w.heightM && h.flags === w.flags! - WING_FLAG) [best, near] = [k, d]
    }
  }
  return best
}

export function decodeTowns(d: TownData): TownHouse[] {
  const b = Uint8Array.from(atob(d.data), (c) => c.charCodeAt(0)), n = d.count
  const fl = d.flags ? Uint8Array.from(atob(d.flags), (c) => c.charCodeAt(0)) : null
  const out: TownHouse[] = []
  let along = 0
  for (let i = 0; i < n; i++) {
    along += b[i]
    out.push({
      past: d.firstM + along * d.alongM,
      lateralM: (((b[n + i] | (b[2 * n + i] << 8)) << 16) >> 16) * d.sideM,
      turn: ((b[3 * n + i] + 0.5) / 256) * Math.PI,
      lengthM: b[4 * n + i] * d.sizeM,
      widthM: b[5 * n + i] * d.sizeM,
      heightM: b[6 * n + i] * d.heightM,
      ...(fl ? { flags: fl[i] } : {})
    })
  }
  for (let i = 0; i < n; i++) if (out[i].flags! & WING_FLAG) out[i].wingOf = houseOfWing(out, i)
  if (d.registration) {
    const placed = out.map((h, old) => { const p = registerSceneryPoint(d.registration, h.past, h.lateralM); return { old, house: { ...h, past: p.past, lateralM: p.right, turn: h.turn - p.turn } } }).sort((a, b) => a.house.past - b.house.past)
    const indices = new Map(placed.map((h, i) => [h.old, i]))
    return placed.map(({ house }) => ({ ...house, ...(house.wingOf === undefined ? {} : { wingOf: indices.get(house.wingOf) }) }))
  }
  return out
}

/** The houses that stay, with each wing on its own house again. A wing stands alone when its house is gone. */
function withWings(all: readonly TownHouse[], kept: TownHouse[]): TownHouse[] {
  if (kept.length === all.length) return kept
  const at = new Map(kept.map((h, i) => [h, i]))
  return kept.map((h) => h.wingOf === undefined ? h : { ...h, wingOf: at.get(all[h.wingOf]) })
}

function firstHouse(houses: TownHouse[], past: number): number {
  let lo = 0, hi = houses.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (houses[m].past < past) lo = m + 1
    else hi = m
  }
  return lo
}

/** World height of the lake beside the line. */
function lakeY(s: number): number {
  const over = legLakeOverStop(s)
  return over == null ? -Infinity : evaluateElevation(legScapeStopS(s)) + over
}

/** World centre of a house and its long axis. */
function placeHouse(spline: StationSplineLike, baseS: number, h: TownHouse): { x: number; z: number; ux: number; uz: number } {
  const p = spline.sampleLocal(baseS + h.past)
  const rx = -p.flatLeft.x, rz = -p.flatLeft.z, fx = rz, fz = -rx
  return {
    x: p.worldPos.x + rx * h.lateralM,
    z: p.worldPos.z + rz * h.lateralM,
    ux: fx * Math.cos(h.turn) + rx * Math.sin(h.turn),
    uz: fz * Math.cos(h.turn) + rz * Math.sin(h.turn)
  }
}

const DECK_SIDE_M = 2
let landmarkLoaderPromise: Promise<import('three/addons/loaders/GLTFLoader.js').GLTFLoader> | null = null
const landmarkTemplates = new Map<string, Promise<THREE.Group>>()
const landmarkKtx2Cache = new Map<string, Promise<THREE.Texture>>()

function loadLandmarkKtx2(url: string, srgb: boolean, repeat?: readonly [number, number]): Promise<THREE.Texture> {
  const key = `${url}|${srgb ? 's' : 'l'}|${repeat ? `${repeat[0]}x${repeat[1]}` : ''}`
  let pending = landmarkKtx2Cache.get(key)
  if (!pending) {
    pending = loadKtx2Texture(url).then((tex) => {
      tex.wrapS = THREE.RepeatWrapping
      tex.wrapT = THREE.RepeatWrapping
      tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
      tex.anisotropy = 8
      if (repeat) tex.repeat.set(repeat[0], repeat[1])
      tex.needsUpdate = true
      return tex
    })
    pending.catch(() => { landmarkKtx2Cache.delete(key) })
    landmarkKtx2Cache.set(key, pending)
  }
  return pending
}

export function curveLandmarkAlongSpline(
  inst: THREE.Group,
  spline: StationSplineLike,
  anchorS: number,
  anchor: THREE.Vector3
): void {
  inst.updateMatrixWorld(true)
  const sampleCache = new Map<number, ReturnType<StationSplineLike['sampleLocal']>>()
  const sampleAt = (vz: number) => {
    // Cache repeated glTF cross sections exactly. Rounding to 25 cm collapses thin posts and lacing.
    let s = sampleCache.get(vz)
    if (!s) {
      s = spline.sampleLocal(anchorS + vz)
      sampleCache.set(vz, s)
    }
    return s
  }
  const v = new THREE.Vector3()
  const n = new THREE.Vector3()
  const normalMat = new THREE.Matrix3()
  const meshes: THREE.Mesh[] = []
  inst.traverse((obj) => {
    if (obj instanceof THREE.Mesh) meshes.push(obj)
  })
  for (const mesh of meshes) {
    const mw = mesh.matrixWorld.clone()
    normalMat.getNormalMatrix(mw)
    const geo = mesh.geometry.clone()
    const pos = geo.getAttribute('position') as THREE.BufferAttribute
    const norm = geo.getAttribute('normal') as THREE.BufferAttribute | undefined
    const posArr = new Float32Array(pos.count * 3)
    const normArr = norm ? new Float32Array(norm.count * 3) : null
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mw)
      const q = sampleAt(v.z)
      posArr[i * 3] = q.worldPos.x + q.flatLeft.x * v.x - anchor.x
      posArr[i * 3 + 1] = q.worldPos.y + v.y - anchor.y
      posArr[i * 3 + 2] = q.worldPos.z + q.flatLeft.z * v.x - anchor.z
      if (norm && normArr) {
        n.fromBufferAttribute(norm, i).applyMatrix3(normalMat).normalize()
        const lx = q.flatLeft.x, lz = q.flatLeft.z
        const hx = lx * n.x - lz * n.z
        const hy = n.y
        const hz = lz * n.x + lx * n.z
        const len = Math.hypot(hx, hy, hz) || 1
        normArr[i * 3] = hx / len
        normArr[i * 3 + 1] = hy / len
        normArr[i * 3 + 2] = hz / len
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3))
    if (normArr) geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3))
    geo.computeBoundingBox()
    geo.computeBoundingSphere()
    mesh.geometry = geo
  }
  inst.traverse((obj) => {
    obj.position.set(0, 0, 0)
    obj.rotation.set(0, 0, 0)
    obj.scale.set(1, 1, 1)
    obj.updateMatrix()
  })
}

function loadLandmarkTemplate(url: string, textures?: LegLandmark['textures']): Promise<THREE.Group> {
  let pending = landmarkTemplates.get(url)
  if (!pending) {
    landmarkLoaderPromise ??= Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js')
    ]).then(async ([{ GLTFLoader }, { MeshoptDecoder }]) => {
      await MeshoptDecoder.ready
      const loader = new GLTFLoader()
      loader.setMeshoptDecoder(MeshoptDecoder)
      return loader
    })
    pending = landmarkLoaderPromise.then(async (loader) => {
      const gltf = await loader.loadAsync(url)
      const bindJobs: Promise<void>[] = []
      gltf.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
          const skipShadow = mats.some((m) => {
            const key = (m.name || '').toLowerCase().replace(/\.\d+$/, '')
            return (
              m.transparent ||
              key.includes('glass') ||
              key.includes('window_glow') ||
              key.includes('lamp_glow') ||
              key.includes('emissive')
            )
          })
          obj.castShadow = !skipShadow
          obj.receiveShadow = true
          if (textures) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
            for (const m of mats) {
              if (!(m instanceof THREE.MeshStandardMaterial)) continue
              const key = (m.name || '').replace(/\.\d+$/, '')
              const binding = textures[key]
              if (!binding) continue
              if (binding.albedo) {
                bindJobs.push(loadLandmarkKtx2(binding.albedo, true, binding.repeat).then((tex) => {
                  m.map = tex
                  m.color.setHex(0xffffff)
                  m.needsUpdate = true
                }, () => {}))
              }
              if (binding.normal) {
                bindJobs.push(loadLandmarkKtx2(binding.normal, false, binding.repeat).then((tex) => {
                  m.normalMap = tex
                  m.normalScale.set(0.85, 0.85)
                  m.needsUpdate = true
                }, () => {}))
              }
              if (binding.roughness) {
                bindJobs.push(loadLandmarkKtx2(binding.roughness, false, binding.repeat).then((tex) => {
                  m.roughnessMap = tex
                  m.roughness = 1.0
                  m.needsUpdate = true
                }, () => {}))
              }
            }
          }
        }
      })
      if (bindJobs.length) await Promise.all(bindJobs)
      return gltf.scene
    })
    pending.catch(() => { landmarkTemplates.delete(url) })
    landmarkTemplates.set(url, pending)
  }
  return pending
}

function withCrossings({ roads, longestM }: TownRoads, crossings: readonly Crossing[]): TownRoads {
  const more = crossings.map((c): TownRoad => ({ cls: c.cls, oneway: c.oneway, halfM: c.halfM + (c.kind === 'over' ? DECK_SIDE_M : 0), points: c.points.map((p) => [p.past, p.lat]), from: c.from, to: c.to }))
  return { roads: [...roads, ...more].sort((a, b) => a.from - b.from), longestM: more.reduce((m, r) => Math.max(m, r.to - r.from), longestM) }
}

/** No tree stands this near to the mouth of a road tunnel. */
const PORTAL_CLEAR_M = 11
const HOUSE_SETBACK_M = 0.45
const HOUSE_OVERLAP_TRIGGER_M = 0.85
const MIN_HOUSE_DIM_M = 4.0
const MAX_HOUSE_NUDGE_M = 12.0

interface StreetSeg2D {
  ax: number
  az: number
  bx: number
  bz: number
  halfM: number
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

/**
 * Deterministically trims or nudges US open-line building bounding boxes away from overlapping
 * streets and crossings (`cls <= 10`) without ever deleting a building. Large OSM buildings often
 * encode L/U-shaped footprints as a single oriented bbox that swallows adjacent driveways or narrow
 * streets; trimming the encroached half-face preserves the building on its real lot side.
 */
export function resolveHouseStreetOverlaps(
  houses: TownHouse[],
  roads: readonly TownRoad[],
  crossings: readonly Crossing[] = []
): number {
  const CELL = 40
  const cells = new Map<string, StreetSeg2D[]>()
  const addSeg = (ax: number, az: number, bx: number, bz: number, halfM: number) => {
    const seg: StreetSeg2D = {
      ax, az, bx, bz, halfM,
      minX: Math.min(ax, bx) - halfM,
      maxX: Math.max(ax, bx) + halfM,
      minZ: Math.min(az, bz) - halfM,
      maxZ: Math.max(az, bz) + halfM
    }
    const x0 = Math.floor((seg.minX - 2) / CELL), x1 = Math.floor((seg.maxX + 2) / CELL)
    const z0 = Math.floor((seg.minZ - 2) / CELL), z1 = Math.floor((seg.maxZ + 2) / CELL)
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const key = `${x},${z}`
        const list = cells.get(key)
        if (list) list.push(seg)
        else cells.set(key, [seg])
      }
    }
  }
  for (const r of roads) {
    if (r.cls > 10 || r.points.length < 2) continue
    for (let i = 1; i < r.points.length; i++) {
      addSeg(r.points[i - 1][0], r.points[i - 1][1], r.points[i][0], r.points[i][1], r.halfM)
    }
  }
  for (const c of crossings) {
    if (c.kind === 'water' || c.cls > 10 || c.points.length < 2) continue
    for (let i = 1; i < c.points.length; i++) {
      addSeg(c.points[i - 1].past, c.points[i - 1].lat, c.points[i].past, c.points[i].lat, c.halfM)
    }
  }
  if (cells.size === 0) return 0

  const gatherSegs = (cx: number, cz: number, reach: number): StreetSeg2D[] => {
    const out: StreetSeg2D[] = []
    const seen = new Set<StreetSeg2D>()
    const x0 = Math.floor((cx - reach) / CELL), x1 = Math.floor((cx + reach) / CELL)
    const z0 = Math.floor((cz - reach) / CELL), z1 = Math.floor((cz + reach) / CELL)
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const list = cells.get(`${x},${z}`)
        if (!list) continue
        for (const seg of list) {
          if (seen.has(seg)) continue
          seen.add(seg)
          if (seg.maxX < cx - reach || seg.minX > cx + reach || seg.maxZ < cz - reach || seg.minZ > cz + reach) continue
          out.push(seg)
        }
      }
    }
    return out
  }

  /** Computes sample points of `seg` (in house local coords) overlapping `[u0,u1]x[v0,v1]` expanded by `seg.halfM`. */
  const hitPoints = (
    seg: StreetSeg2D,
    px: number,
    pz: number,
    cos: number,
    sin: number,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    margin: number
  ): { pts: [number, number][]; maxDepth: number } | null => {
    const r = seg.halfM + margin
    const len = Math.hypot(seg.bx - seg.ax, seg.bz - seg.az)
    const n = Math.max(1, Math.ceil(len / 1.0))
    const dx = (seg.bx - seg.ax) / n, dz = (seg.bz - seg.az) / n
    const pts: [number, number][] = []
    let maxDepth = -Infinity
    for (let k = 0; k <= n; k++) {
      const sx = seg.ax + dx * k - px
      const sz = seg.az + dz * k - pz
      const u = sx * cos + sz * sin
      const v = sz * cos - sx * sin
      if (u <= u0 - r || u >= u1 + r || v <= v0 - r || v >= v1 + r) continue
      const du = Math.max(u0 - u, u - u1)
      const dv = Math.max(v0 - v, v - v1)
      const depth = seg.halfM - (du > 0 && dv > 0 ? Math.hypot(du, dv) : Math.max(du, dv))
      if (depth > maxDepth) maxDepth = depth
      pts.push([u, v])
    }
    return pts.length > 0 ? { pts, maxDepth } : null
  }

  const maxDepthAgainst = (
    segs: readonly StreetSeg2D[],
    px: number,
    pz: number,
    cos: number,
    sin: number,
    u0: number,
    u1: number,
    v0: number,
    v1: number
  ): number => {
    let worst = -Infinity
    for (const seg of segs) {
      const hit = hitPoints(seg, px, pz, cos, sin, u0, u1, v0, v1, 0)
      if (hit && hit.maxDepth > worst) worst = hit.maxDepth
    }
    return worst
  }

  let adjusted = 0
  for (const h of houses) {
    if (!h.lengthM || !h.widthM) continue
    const origMinLen = Math.min(MIN_HOUSE_DIM_M, h.lengthM)
    const origMinWid = Math.min(MIN_HOUSE_DIM_M, h.widthM)
    const reach = Math.hypot(h.lengthM, h.widthM) * 0.5 + MAX_HOUSE_NUDGE_M + 2
    const segs = gatherSegs(h.past, h.lateralM, reach)
    if (segs.length === 0) continue

    const cos = Math.cos(h.turn), sin = Math.sin(h.turn)
    let u0 = -h.lengthM * 0.5, u1 = h.lengthM * 0.5
    let v0 = -h.widthM * 0.5, v1 = h.widthM * 0.5
    let cx = h.past, cz = h.lateralM
    let changed = false
    const origSign = Math.sign(h.lateralM) || 1
    const origTrackEdge = Math.abs(h.lateralM) - (Math.abs(sin) * h.lengthM + Math.abs(cos) * h.widthM) * 0.5

    for (let pass = 0; pass < 4; pass++) {
      let bestSeg: StreetSeg2D | null = null
      let bestPts: [number, number][] = []
      let bestDepth = HOUSE_OVERLAP_TRIGGER_M
      for (const seg of segs) {
        const hit = hitPoints(seg, cx, cz, cos, sin, u0, u1, v0, v1, HOUSE_SETBACK_M)
        if (hit && hit.maxDepth > bestDepth) {
          bestDepth = hit.maxDepth
          bestSeg = seg
          bestPts = hit.pts
        }
      }
      if (!bestSeg) break

      const r = bestSeg.halfM + HOUSE_SETBACK_M
      let cutU1 = u1, cutU0 = u0, cutV1 = v1, cutV0 = v0
      for (const [pu, pv] of bestPts) {
        if (pu - r < cutU1) cutU1 = pu - r
        if (pu + r > cutU0) cutU0 = pu + r
        if (pv - r < cutV1) cutV1 = pv - r
        if (pv + r > cutV0) cutV0 = pv + r
      }
      const curL = u1 - u0, curW = v1 - v0
      const candidates: { area: number; u0: number; u1: number; v0: number; v1: number }[] = []
      if (cutU1 - u0 >= origMinLen) candidates.push({ area: (cutU1 - u0) * curW, u0, u1: cutU1, v0, v1 })
      if (u1 - cutU0 >= origMinLen) candidates.push({ area: (u1 - cutU0) * curW, u0: cutU0, u1, v0, v1 })
      if (cutV1 - v0 >= origMinWid) candidates.push({ area: curL * (cutV1 - v0), u0, u1, v0, v1: cutV1 })
      if (v1 - cutV0 >= origMinWid) candidates.push({ area: curL * (v1 - cutV0), u0, u1, v0: cutV0, v1 })

      // Prefer a gentle full-size nudge for compact houses when the shift clears the street without hitting another one.
      let nudged = false
      if (Math.max(curL, curW) <= 18 || candidates.length === 0) {
        const shifts: { du: number; dv: number; dist: number }[] = [
          { du: cutU1 - u1, dv: 0, dist: Math.abs(cutU1 - u1) },
          { du: cutU0 - u0, dv: 0, dist: Math.abs(cutU0 - u0) },
          { du: 0, dv: cutV1 - v1, dist: Math.abs(cutV1 - v1) },
          { du: 0, dv: cutV0 - v0, dist: Math.abs(cutV0 - v0) }
        ].filter((s) => s.dist > 0.05 && s.dist <= MAX_HOUSE_NUDGE_M).sort((a, b) => a.dist - b.dist)
        for (const s of shifts) {
          const ncx = cx + s.du * cos - s.dv * sin
          const ncz = cz + s.du * sin + s.dv * cos
          const newEdge = Math.abs(ncz) - (Math.abs(sin) * curL + Math.abs(cos) * curW) * 0.5
          if (Math.sign(ncz) !== origSign || (origTrackEdge >= BED_CLEAR_M && newEdge < BED_CLEAR_M)) continue
          if (maxDepthAgainst(segs, ncx, ncz, cos, sin, u0, u1, v0, v1) < bestDepth - 0.5) {
            cx = ncx
            cz = ncz
            nudged = true
            changed = true
            break
          }
        }
      }
      if (nudged) continue

      if (candidates.length > 0) {
        candidates.sort((a, b) => b.area - a.area)
        const best = candidates[0]
        u0 = best.u0
        u1 = best.u1
        v0 = best.v0
        v1 = best.v1
        changed = true
      } else {
        // Sandwiched tightly on all sides: clamp to the best edge preserving minimum building size (never delete).
        const fallback = [
          { dist: Math.abs(u1 - cutU1), u0, u1: Math.max(u0 + origMinLen, cutU1), v0, v1 },
          { dist: Math.abs(cutU0 - u0), u0: Math.min(u1 - origMinLen, cutU0), u1, v0, v1 },
          { dist: Math.abs(v1 - cutV1), u0, u1, v0, v1: Math.max(v0 + origMinWid, cutV1) },
          { dist: Math.abs(v0 - cutV0), u0, u1, v0: Math.min(v1 - origMinWid, cutV0), v1 }
        ].sort((a, b) => a.dist - b.dist)[0]
        if (Math.abs((fallback.u1 - fallback.u0) - curL) < 0.05 && Math.abs((fallback.v1 - fallback.v0) - curW) < 0.05) break
        u0 = fallback.u0
        u1 = fallback.u1
        v0 = fallback.v0
        v1 = fallback.v1
        changed = true
      }
    }

    if (changed) {
      const du = (u0 + u1) * 0.5
      const dv = (v0 + v1) * 0.5
      h.past = cx + du * cos - dv * sin
      h.lateralM = cz + du * sin + dv * cos
      h.lengthM = u1 - u0
      h.widthM = v1 - v0
      adjusted++
    }
  }
  return adjusted
}

/** `base` is the lowest ground under the house, `top` the height of its ground floor, `floors` more wall below for a slope. */
interface StandingHouse { x: number; z: number; ux: number; uz: number; base: number; top: number; floors: number; /** Depth of the base wall under `base`. */ foot: number; /** Stands on a roof over the rails: its base wall goes down beside them only. */ overRail?: boolean }

interface TownTile {
  /** World position of the group. */
  anchor: THREE.Vector3
  group: THREE.Group
  job: Generator<void, void, void> | null
  reveal: number
  midS: number
  water?: HouseFootprints
  lots?: UsTownLots
  homes?: EuHousePieces
}

/** The real houses beside a measured open line, in the facade material of the station kits. */
export class LegTowns {
  private static nextClearanceId = 0
  private readonly roadClearancePrefix = `leg-towns-${LegTowns.nextClearanceId++}:`
  readonly group = new THREE.Group()
  private readonly tiles = new Map<number, TownTile>()
  private readonly pendingTiles = new Map<number, TownTile>()
  private usa?: typeof import('./usTownLots')
  private houses: TownHouse[] | null = null
  private roads: TownRoads | null = null
  private rivers: readonly River[] = []
  private crossings: readonly Crossing[] = []
  private mouths: readonly TunnelMouth[] = []
  private northeastParts?: Awaited<ReturnType<typeof loadNortheast>>
  private builder: typeof import('./legCrossings') | null = null
  /** Trees and grass keep off the streets and off their crossings. */
  private clearings: TownRoads | null = null
  private bridges: (GreatBridge & { past: number })[] = []
  private landmarks: (LegLandmark & { past: number })[] = []
  private readonly grassPieces = new Map<number, HouseFootprints>()
  private line: TownLine | null = null
  private loading = false
  private retryAt = 0
  private frame = ''
  private lastKitTerrainVersion = stationKitTerrainVersion()
  private lastKitTracksVersion = stationKitTracksVersion()

  private signs: SignAtlas | null | undefined
  private gradeSeen = new WeakMap<TownRoad, GradeSample[]>()
  private groundPolys: GroundPolyEntry[] = []
  private groundPolyMaterial: THREE.Material | null = null
  private city: CityLand | null = null
  private readonly treeKey = `leg-trees-${LegTowns.nextClearanceId}`

  constructor(
    private readonly spline: StationSplineLike,
    private readonly surface: StationSurfaceLike,
    private readonly material: THREE.Material,
    private readonly roadMaterial: THREE.Material | null = null,
    /** null for the world loop, and `false` while the route has no use for these houses. */
    private readonly ownLeg: () => TownLeg | false | null = () => null,
    private readonly layer: 'line' | 'fork' = 'line',
    private readonly uDaylight?: THREE.Node<'float'>,
    private readonly cars?: () => { geos: StreetPropGeometries; material: THREE.Material },
    private readonly crossingResources?: CrossingResources
  ) {
    this.group.name = 'LegTowns'
  }

  private placeAt(s: number): TownPlace | null {
    const own = this.ownLeg()
    return own ? own.place(s) : own === null ? legLineAt(s, LINE_LEAD_M) : null
  }

  stepsDone = 0
  private step(job: Generator<void, void, void>): boolean {
    this.stepsDone++
    return Boolean(job.next().done)
  }

  tilesDone(): [done: number, all: number] {
    let done = 0
    for (const t of this.tiles.values()) if (!t.job) done++
    return [done, this.tiles.size]
  }

  /** True while the houses and streets around the train still load or build. */
  get pending(): boolean {
    if (this.loading && !this.houses) return true
    if (this.pendingTiles.size > 0) return true
    for (const t of this.tiles.values()) if (t.job) return true
    return false
  }

  update(trainS: number, dt: number, budgetMs: number): void {
    const own = this.ownLeg()
    if (own) own.on(() => this.stream(trainS, dt, budgetMs))
    else this.stream(trainS, dt, budgetMs)
  }

  private stream(trainS: number, dt: number, budgetMs: number): void {
    const at = this.placeAt(trainS)
    if (!at?.line.towns) {
      this.clear()
      this.forget()
      return
    }
    const { line, past, toGame } = at
    if (line !== this.line) {
      this.clear()
      this.forget(true)
      this.line = line
    }
    if (!this.houses) {
      this.load(line, toGame, trainS - past)
      return
    }
    const baseS = trainS - past
    const frame = `${this.spline.getAnchorS()}:${this.spline.getRebaseVersion?.() ?? 0}:${portlandCrossingsVersion()}`
    if (frame !== this.frame) {
      this.clear()
      this.gradeSeen = new WeakMap()
      this.grassPieces.clear()
      this.lastKitTerrainVersion = stationKitTerrainVersion()
      this.lastKitTracksVersion = stationKitTracksVersion()
    }
    this.frame = frame

    // Only refresh tiles whose route span actually intersects a newly loaded station terrain grid,
    // building replacements in the background so already-visible houses/roads never vanish mid-window!
    const kitTerrainVer = stationKitTerrainVersion()
    if (kitTerrainVer !== this.lastKitTerrainVersion) {
      const loadedIds = stationKitTerrainLoadedIds(this.lastKitTerrainVersion)
      this.lastKitTerrainVersion = kitTerrainVer
      this.gradeSeen = new WeakMap()
      const changedRanges: [number, number][] = []
      let unknownLoaded = loadedIds === null
      if (loadedIds) {
        const stops = stationKitStops()
        for (const id of loadedIds) {
          const terrain = stationKitTerrain(id)
          if (!terrain) continue
          const stop = stops.find((st) => st.id === id)
          if (!stop) {
            unknownLoaded = true
            continue
          }
          const r = stationTerrainRadius(terrain)
          changedRanges.push([stop.stopS - r, stop.stopS + r])
        }
      }
      if (unknownLoaded || changedRanges.length > 0) {
        this.grassPieces.clear()
        for (const k of this.tiles.keys()) {
          const t0 = baseS + k * TILE_M
          const t1 = t0 + TILE_M
          if (unknownLoaded || changedRanges.some(([r0, r1]) => t1 >= r0 && t0 <= r1)) {
            this.dropPending(k)
            this.pendingTiles.set(k, this.start(k, baseS, true))
          }
        }
      }
    }

    const kitTracksVer = stationKitTracksVersion()
    if (kitTracksVer !== this.lastKitTracksVersion) {
      this.lastKitTracksVersion = kitTracksVer
      for (const k of this.tiles.keys()) {
        this.dropPending(k)
        this.pendingTiles.set(k, this.start(k, baseS, true))
      }
    }

    const away = (k: number) => Math.max(0, k * TILE_M - past, past - (k + 1) * TILE_M)
    for (const [k, t] of this.tiles) {
      if (away(k) > TOWN_REACH_M) {
        this.drop(k, t)
        this.dropPending(k)
      }
    }
    const here = Math.floor(past / TILE_M), reach = Math.ceil(SHOW_M / TILE_M)
    for (let k = here - reach; k <= here + reach; k++) {
      if (k >= 0 && !this.tiles.has(k) && away(k) <= SHOW_M) this.tiles.set(k, this.start(k, baseS))
    }
    if (budgetMs <= 0) return
    const end = performance.now() + budgetMs
    for (const [, t] of [...this.tiles].sort(([a], [b]) => away(a) - away(b))) {
      while (t.job && performance.now() < end) if (this.step(t.job)) {
        t.job = null
        if (t.water) setLegTreeWater(t.midS, t.water, true)
      }
    }
    for (const [k, pt] of [...this.pendingTiles].sort(([a], [b]) => away(a) - away(b))) {
      while (pt.job && performance.now() < end) if (this.step(pt.job)) pt.job = null
      if (!pt.job) {
        this.pendingTiles.delete(k)
        const old = this.tiles.get(k)
        if (old) this.drop(k, old)
        pt.reveal = 1
        if (pt.water) setLegTreeWater(pt.midS, pt.water, true)
        this.tiles.set(k, pt)
        this.group.add(pt.group)
      }
    }
    const o = this.spline.originOffset, train = this.spline.sampleLocal(trainS).worldPos
    for (const t of this.tiles.values()) {
      if (!t.job) t.reveal = Math.min(1, t.reveal + dt / REVEAL_SECONDS)
      t.group.position.copy(t.anchor).sub(o)
      for (const m of t.group.children) m.userData.kitReveal = t.reveal
      t.lots?.show(train.x - t.anchor.x, train.z - t.anchor.z)
      t.homes?.show(train.x - t.anchor.x, train.z - t.anchor.z)
    }
  }

  dispose(): void {
    this.clear()
    this.forget()
    this.group.removeFromParent()
  }

  private load(line: TownLine, toGame: (surveyPastM: number) => number, baseS: number): void {
    if (this.loading || performance.now() < this.retryAt) return
    this.loading = true
    void Promise.all([
      line.towns!(),
      line.roads?.(),
      line.loadCrossings?.() ?? Promise.resolve(line.crossings),
      (line.crossings || line.loadCrossings) && import('./legCrossings'),
      line.landmarks?.(),
      lineCountry(line) === 'USA' ? import('./usTownLots').catch(() => undefined) : undefined,
      loadLegGroundPolys(line.id).catch(() => []),
      line.land?.(),
      northeast(line.from) && (!line.to || northeast(line.to)) ? loadNortheast(this.crossingResources?.assets) : undefined
    ]).then(
      ([d, roads, crossingData, builder, landmarks, usa, groundPolys, city, northeastParts]) => {
        if (line !== this.line) return
        this.usa = usa
        this.groundPolys = groundPolys ?? []
        this.city = city ?? null
        this.northeastParts = northeastParts
        const own = this.ownLeg()
        const runInLeg = <T>(fn: () => T): T => (own ? own.on(fn) : fn())
        // world(), placeHouse() and tile anchors already use absolute worldPos.
        // Only render positions are relative to the moving spline origin.
        const surveyWorld = this.world(baseS)
        this.roads = roads ? decodeRoads(roads, toGame) : null
        if (this.roads && line.filterRoads) {
          const decodedRoads = this.roads
          this.roads = runInLeg(() => line.filterRoads!(decodedRoads, surveyWorld))
        }
        const registered = line.crossings ? crossingsOf(line.crossings) : crossingData ? line.registeredCrossings?.() ?? crossingsOf(crossingData) : []
        this.crossings = registered.length > 0 ? registered : crossingData ? decodeCrossings(crossingData, toGame) : []
        this.mouths = mouthsOf(line.crossings)
        this.builder = builder ?? null
        if (this.roads) this.roads = giveWayToCrossings(this.roads, this.crossings)
        this.clearings = this.roads && withCrossings(this.roads, this.crossings)
        let houses = decodeTowns(d).map((h) => ({ ...h, past: toGame(h.past) }))
        if (lineCountry(line) === 'USA' && this.roads) {
          resolveHouseStreetOverlaps(houses, this.roads.roads, this.crossings)
        }
        const all = houses
        if (line.filterHouses) {
          houses = runInLeg(() =>
            line.filterHouses!(houses, (h) => placeHouse(this.spline, baseS, h))
          )
        }
        if (city) {
          const outlined = underOutline(city.houses)
          houses = runInLeg(() => houses.filter((h) => {
            const { x, z } = placeHouse(this.spline, baseS, h)
            return !outlined(h.past, x, z)
          }))
        }
        houses = withWings(all, houses)
        this.houses = houses
        if (city) setLegTreesFor(this.treeKey, runInLeg(() => this.cityTrees(city.trees)))
        this.bridges = (line.greatBridges ?? []).map((b) => ({ ...b, past: toGame(b.midM) }))
        this.landmarks = (landmarks ?? []).map((lm) => ({ ...lm, past: toGame(lm.pastM) }))
        this.rivers = riversOfLine(line, toGame)
        const clearings = this.clearings
        const served = <T>(find: (fromS: number, toS: number) => T) => (fromS: number, toS: number): T | null => {
          const own = this.ownLeg()
          return !own ? find(fromS, toS) : own.serves(fromS, toS) ? own.on(() => find(fromS, toS)) : null
        }
        setLegHouses(served((fromS, toS) => this.footprints(houses, fromS, toS)), clearings ? served((fromS, toS) => this.grassFree(clearings, (fromS + toS) / 2)) : null, this.layer)
      },
      () => {
        if (line !== this.line) return
        this.loading = false
        this.retryAt = performance.now() + RETRY_MS
      }
    )
  }

  /** The street trees of a city for the forest: x, z, distance and size of each. */
  private cityTrees(at: readonly number[]): Float64Array {
    const out = new Float64Array(at.length / 3 * 4)
    for (let i = 0, k = 0; i < at.length; i += 3, k += 4) out.set([at[i], at[i + 1], this.surface.evaluateWorldSurface(at[i], at[i + 1]).nearestS, at[i + 2] / CROWN_M], k)
    return out
  }

  private forget(keepHousesMask = false): void {
    if (this.houses && !keepHousesMask) setLegHouses(null, null, this.layer)
    this.usa = undefined
    this.line = null
    this.houses = null
    this.city = null
    setLegTreesFor(this.treeKey, null)
    this.roads = null
    this.signs?.dispose()
    this.signs = undefined
    this.gradeSeen = new WeakMap()
    this.rivers = []
    this.crossings = []
    this.mouths = []
    this.clearings = null
    this.bridges = []
    this.landmarks = []
    this.grassPieces.clear()
    this.loading = false
    this.retryAt = 0
  }

  private footprints(houses: TownHouse[], fromS: number, toS: number): HouseFootprints | null {
    const past = this.placeAt(fromS)?.past
    if (past === undefined) return null
    const out = new HouseFootprints(), baseS = fromS - past, end = past + (toS - fromS) + HOUSE_REACH_ALONG_M
    for (let i = firstHouse(houses, past - HOUSE_REACH_ALONG_M); i < houses.length && houses[i].past < end; i++) {
      const h = houses[i]
      if (!h.lengthM || Math.abs(h.lateralM) > TREE_REACH_M) continue
      const { x, z, ux, uz } = placeHouse(this.spline, baseS, h), hu = h.lengthM / 2, hv = h.widthM / 2
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [x + ux * hu * a - uz * hv * b, z + uz * hu * a + ux * hv * b])
      if (this.line?.look || this.roads?.exits) out.addTown(ring, h.lengthM * h.widthM)
      else out.add(ring)
    }
    const reach = [past - HOUSE_REACH_ALONG_M, end] as const
    for (const lm of this.landmarks) {
      if (lm.past + lm.excludeAlongHalfM < reach[0] || lm.past - lm.excludeAlongHalfM > reach[1] || Math.abs(lm.lateralM) > TREE_REACH_M) continue
      const p = this.spline.sampleLocal(baseS + lm.past)
      const rx = -p.flatLeft.x, rz = -p.flatLeft.z, fx = rz, fz = -rx
      const cx = p.worldPos.x + rx * lm.lateralM, cz = p.worldPos.z + rz * lm.lateralM
      const hu = lm.excludeAlongHalfM, hv = lm.excludeSideHalfM
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [cx + fx * hu * a + rx * hv * b, cz + fz * hu * a + rz * hv * b])
      out.add(ring)
    }
    const world = this.world(baseS)
    for (const [at, side] of this.roads?.portals ?? []) {
      if (at < reach[0] || at > reach[1] || Math.abs(side) > TREE_REACH_M) continue
      const { x, z } = world(at, side)
      out.add([-1, -1, 1, -1, 1, 1, -1, 1].map((v, i) => (i % 2 ? z : x) + v * PORTAL_CLEAR_M))
    }
    if (this.clearings) for (const road of roadsBetween(this.clearings, ...reach)) for (const ring of roadRings(road, ...reach, TREE_REACH_M, world)) out.add(ring)
    for (const ring of this.line?.paved?.(...reach) ?? []) out.add([...ring])
    for (const { past: at, kind, rings } of this.city?.lots ?? []) if (at > reach[0] && at < reach[1] && !PAVED_KINDS.has(kind)) out.add(rings[0].flatMap((p) => [p.x, p.y]))
    for (const { past: at, low, xs, zs } of this.city?.houses ?? []) if (low === 0 && at > reach[0] && at < reach[1]) out.addTown(xs.flatMap((x, i) => [x, zs[i]]), 0)
    return out
  }

  private world(baseS: number): (past: number, lateralM: number) => { x: number; z: number } {
    return (past, lateralM) => {
      const p = this.spline.sampleLocal(baseS + past)
      return { x: p.worldPos.x - p.flatLeft.x * lateralM, z: p.worldPos.z - p.flatLeft.z * lateralM }
    }
  }

  /** The streets that grass keeps off. A stop without its own outlines keeps its bare ground. */
  private grassFree(roads: TownRoads, s: number): HouseFootprints | null {
    const past = this.placeAt(s)?.past
    if (past === undefined || (!stopGroundNear(s, s) && (this.spline.sampleLocal(s).stationFactor ?? 0) > 0.1)) return null
    const k = Math.floor(past / GRASS_PIECE_M), kept = this.grassPieces.get(k)
    if (kept) return kept
    const out = new HouseFootprints(1), from = (k - 0.5) * GRASS_PIECE_M, to = (k + 1.5) * GRASS_PIECE_M
    for (const road of roadsBetween(roads, from, to)) for (const ring of roadRings(road, from, to, GRASS_REACH_M, this.world(s - past))) out.add(ring)
    for (const ring of this.line?.paved?.(from, to) ?? []) out.add([...ring])
    for (const { past: at, rings } of this.city?.lots ?? []) if (at > from - GRASS_PIECE_M && at < to + GRASS_PIECE_M) out.add(rings[0].flatMap((p) => [p.x, p.y]))
    if (this.grassPieces.size >= GRASS_PIECES) this.grassPieces.delete(this.grassPieces.keys().next().value!)
    this.grassPieces.set(k, out)
    return out
  }

  private clear(): void {
    for (const [k, t] of this.tiles) this.drop(k, t)
    for (const k of [...this.pendingTiles.keys()]) this.dropPending(k)
    clearRoadClearancePrefix(this.roadClearancePrefix)
  }

  private drop(k: number, t: TownTile): void {
    if (t.water) setLegTreeWater(t.midS, t.water, false)
    setRoadClearance(`${this.roadClearancePrefix}${k}`, null)
    t.lots?.dispose()
    t.homes?.dispose()
    for (const m of t.group.children) {
      if (m.userData.ownedLandmarkGeo) {
        m.traverse((obj) => { if (obj instanceof THREE.Mesh) obj.geometry?.dispose() })
      } else if (!m.userData.isLegLandmark && !m.userData.sharedGeo) {
        (m as THREE.Mesh).geometry?.dispose()
      }
      if (m instanceof THREE.InstancedMesh) m.dispose()
    }
    t.group.removeFromParent()
    this.tiles.delete(k)
  }

  private dropPending(k: number): void {
    const pt = this.pendingTiles.get(k)
    if (!pt) return
    pt.lots?.dispose()
    pt.homes?.dispose()
    for (const m of pt.group.children) {
      if (m.userData.ownedLandmarkGeo) {
        m.traverse((obj) => { if (obj instanceof THREE.Mesh) obj.geometry?.dispose() })
      } else if (!m.userData.isLegLandmark && !m.userData.sharedGeo) {
        (m as THREE.Mesh).geometry?.dispose()
      }
      if (m instanceof THREE.InstancedMesh) m.dispose()
    }
    pt.group.removeFromParent()
    this.pendingTiles.delete(k)
  }

  private start(k: number, baseS: number, staged = false): TownTile {
    const midS = baseS + (k + 0.5) * TILE_M, mid = this.spline.sampleLocal(midS)
    const tile: TownTile = { midS, anchor: mid.worldPos.clone(), group: new THREE.Group(), job: null, reveal: staged ? 1 : 0 }
    tile.job = this.build(tile, k, baseS)
    if (!staged) this.group.add(tile.group)
    return tile
  }

  /** Where a house stands in the land and how much of it shows, or null where the ground has no place for it. */
  private standHouse(h: TownHouse, baseS: number): StandingHouse | null {
    const { dryM = -Infinity } = this.line!, leg = (this.ownLeg() || null)?.leg
    const { x, z, ux, uz } = placeHouse(this.spline, baseS, h)
    const own = this.surface.evaluateWorldSurface(x, z)
    if (own.leg && own.leg !== leg) return null
    const out = Math.abs(own.lateralM), meant = Math.abs(h.lateralM)
    if (out < Math.min(meant, BED_CLEAR_M) - 0.5 || (out < STRAY_WITHIN_M && meant - out > STRAY_M)) return null
    const waterY = Math.max(dryM, lakeY(own.nearestS))
    if (own.height! < waterY || legScapeCover(own.nearestS, own.lateralM)?.lake) return null
    let base = own.height!, top = base, floors = 0
    const near = Math.abs(own.lateralM) < CORNERS_WITHIN_M
    if (near) {
      for (const [a, b] of [
        [1, 1], [1, -1], [-1, 1], [-1, -1],
        [1, 0], [-1, 0], [0, 1], [0, -1]
      ]) {
        const du = (a * h.lengthM) / 2, dv = (b * h.widthM) / 2
        const y = this.surface.evaluateWorldSurface(x + ux * du - uz * dv, z + uz * du + ux * dv).height!
        base = Math.min(base, y)
        top = Math.max(top, y)
      }
      if (base < waterY || top - base > MAX_FALL * h.lengthM) return null
      const fit = computeHouseSlopeFit(base, top)
      if (!fit) return null
      top = fit.top
      floors = fit.floors
    }
    if (Math.abs(h.lateralM) - (Math.abs(Math.sin(h.turn)) * h.lengthM + Math.abs(Math.cos(h.turn)) * h.widthM) / 2 < BED_CLEAR_M && (this.spline.sampleLocal(own.nearestS).tunnelFactor ?? 0) > 0.45) {
      return { x, z, ux, uz, base: top, top, floors, foot: 0.2, overRail: true }
    }
    return { x, z, ux, uz, base, top, floors, foot: Math.abs(own.lateralM) < FINE_LAND_M ? FOOT_M : FAR_FOOT_M }
  }

  private baseWalls(acc: Acc, h: TownHouse, { x, z, ux, uz, base }: StandingHouse, anchor: THREE.Vector3): void {
    const hu = h.lengthM / 2, hv = h.widthM / 2
    for (const [du, dv, along] of [[0, -hv, hu], [0, hv, hu], [-hu, 0, hv], [hu, 0, hv]]) {
      const n = Math.ceil(along / 4), [ax, az] = dv ? [ux, uz] : [-uz, ux]
      for (let i = 0; i < n; i++) {
        const t = ((2 * i + 1) / n - 1) * along, wx = x + ux * du - uz * dv + ax * t, wz = z + uz * du + ux * dv + az * t
        const at = this.surface.evaluateWorldSurface(wx, wz)
        if (Math.abs(at.lateralM) < BED_CLEAR_M + 4 || at.height! > base) continue
        box(acc, wx - anchor.x, wz - anchor.z, ax, az, along / n, 0.15, at.height! - FOOT_M - anchor.y, base - anchor.y, BASE_WALL, SURF_PLAIN)
      }
    }
  }

  private *build(tile: TownTile, k: number, baseS: number): Generator<void, void, void> {
    const houses = this.houses!, acc = newAcc(), { anchor } = tile, { looks, dryM = -Infinity } = this.line!, leg = (this.ownLeg() || null)?.leg
    const isUsa = lineCountry(this.line) === 'USA'
    const euHouses = this.roads?.exits !== undefined
    const startIdx = firstHouse(houses, k * TILE_M)
    let endIdx = startIdx
    while (endIdx < houses.length && houses[endIdx].past < (k + 1) * TILE_M) endIdx++

    // Pre-collect standing house footprints & multi-part wing parents in this tile so US urban GLB
    // replacement never splits a multi-part building or clips sculpted awnings/arches into neighbors.
    const standing: { i: number; h: TownHouse; at: StandingHouse; obb: FootprintObb2D }[] = []
    const wingParents = new Set<number>()
    if (isUsa || euHouses) {
      for (let i = Math.max(0, startIdx - 64); i < Math.min(houses.length, endIdx + 64); i++) {
        const w = houses[i].wingOf
        if (w !== undefined) wingParents.add(w)
      }
    }
    for (let i = startIdx; i < endIdx; i++) {
      if (i % HOUSES_PER_CLOCK_CHECK === 0) yield
      const h = houses[i]
      if (!h.lengthM) continue
      if (this.landmarks.some((lm) => Math.abs(h.past - lm.past) <= lm.excludeAlongHalfM && Math.abs(h.lateralM - lm.lateralM) <= lm.excludeSideHalfM)) continue
      const at = this.standHouse(h, baseS)
      if (!at) continue
      standing.push({
        i,
        h,
        at,
        obb: { x: at.x - anchor.x, z: at.z - anchor.z, ux: at.ux, uz: at.uz, hu: h.lengthM / 2, hv: h.widthM / 2 }
      })
    }

    const pilot = this.usa?.hasHousing(this.line!.id)
    const lots = this.usa && new this.usa.UsTownLots(tile.group, `LegUsUrban_${k}`, this.uDaylight, !pilot ? undefined : (x, z) => {
      const wx = x + anchor.x, wz = z + anchor.z
      return this.usa!.ground(this.surface, wx, wz, baseS + k * TILE_M, TILE_M, leg, BED_CLEAR_M, dryM, lakeY, anchor.y)
    })
    if (lots) {
      for (const { obb } of standing) lots.grid.add(obb)
      if (pilot && this.clearings) {
        lots.boundaries(this.clearings, this.world(baseS), anchor, houses, firstHouse(houses, k * TILE_M - 150),
          startIdx, endIdx, k * TILE_M, (k + 1) * TILE_M, h => placeHouse(this.spline, baseS, h), wingParents, this.landmarks)
        yield
      }
    }

    const outlines = new HouseFootprints()
    const homes = !euHouses ? undefined : new EuHousePieces(tile.group, `LegHouses_${k}`, this.uDaylight, {
      free: (x: number, z: number, marginM: number) => !outlines.near(x, z, marginM),
      height: (x: number, z: number) => {
        const land = this.surface.evaluateWorldSurface(x + anchor.x, z + anchor.z)
        return Math.abs(land.lateralM) < BED_CLEAR_M || land.height! < Math.max(dryM, lakeY(land.nearestS)) + 0.3 ? null : land.height! - anchor.y
      }
    })
    if (euHouses) {
      for (const { obb: o } of standing) outlines.add([[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [o.x + o.ux * o.hu * a - o.uz * o.hv * b, o.z + o.uz * o.hu * a + o.ux * o.hv * b]))
      const world = this.world(baseS), reach = [k * TILE_M - HOUSE_REACH_ALONG_M, (k + 1) * TILE_M + HOUSE_REACH_ALONG_M] as const
      for (const road of roadsBetween(this.roads!, ...reach)) {
        for (const ring of roadRings(road, ...reach, EU_YARD_REACH_M + 60, world)) outlines.add(ring.map((v, j) => v - (j % 2 ? anchor.z : anchor.x)))
      }
      yield
    }

    for (let si = 0; si < standing.length; si++) {
      if (si % HOUSES_PER_CLOCK_CHECK === 0) yield
      const { i, h, at } = standing[si]
      const name = looks?.findLast(([from]) => h.past >= from)?.[1], look = name ? TOWN_LOOKS[name] : this.line!.look
      const { x, z, ux, uz, base, top, floors, foot } = at
      if (at.overRail) this.baseWalls(acc, h, at, anchor)
      const us = lots?.take(standing[si].obb, h, i, h.heightM + floors, base - anchor.y, top - anchor.y,
        h.wingOf !== undefined || wingParents.has(i), look, name === 'plains_town' || name === 'midwest_metro', foot)
      if (us) continue
      let into = acc, flags: number | undefined = h.flags
      if (homes) {
        const line = this.world(baseS)(h.past, 0), off = Math.hypot(line.x - x, line.z - z) || 1
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
        const home = homes.take({
          aside: h.lateralM, box: true, xs: corners.map(([a, b]) => x - anchor.x + (ux * a * h.lengthM - uz * b * h.widthM) / 2), zs: corners.map(([a, b]) => z - anchor.z + (uz * a * h.lengthM + ux * b * h.widthM) / 2), seed: h.wingOf ?? i, look: name, yard: h.wingOf === undefined && !wingParents.has(i), x: x - anchor.x, z: z - anchor.z, ux, uz,
          lengthM: h.lengthM, widthM: h.widthM, heightM: h.heightM + floors, baseY: base - anchor.y, groundY: top - anchor.y, flags: (h.flags ?? 0) & ~WING_FLAG, toLine: [(line.x - x) / off, (line.z - z) / off]
        })
        if (home) {
          into = home.acc
          flags = ((h.flags ?? 0) & ~3) | home.roofKind
        }
      }
      buildTownHouse(into, h.wingOf ?? i, x - anchor.x, z - anchor.z, ux, uz, h.lengthM / 2, h.widthM / 2, base - anchor.y - foot, top - anchor.y, h.heightM + floors, look, Math.abs(h.lateralM) < DETAIL_WITHIN_M, flags)
    }
    if (homes) {
      yield* homes.build((geometry, n) => {
        const far = new THREE.Mesh(geometry, this.material)
        far.name = `LegHousesFar_${n}`
        far.userData.kitBrickShare = 0
        castFromAbove(far)
        this.add(tile, far)
        return far
      })
      tile.homes = homes
    }
    if (lots) {
      lots.build(this.material)
      tile.lots = lots
      yield
    }
    const drawn = roadGround(this.surface, leg)
    for (const [i, river] of this.rivers.entries()) {
      const water = riverGeometry(river, k * TILE_M, (k + 1) * TILE_M, baseS, this.world(baseS), this.surface, drawn, anchor)
      if (water) this.add(tile, waterMesh(water, river.alpine ? 'river' : 'creek', `LegRiver_${k}_${i}`))
      yield
    }
    for (const bridge of this.bridges) {
      if (bridge.past < k * TILE_M || bridge.past >= (k + 1) * TILE_M) continue
      buildGreatBridge(acc, bridge, (along, right, up) => {
        const p = this.spline.sampleLocal(baseS + bridge.past + along)
        return new THREE.Vector3(p.worldPos.x - p.flatLeft.x * right - anchor.x, p.worldPos.y + up - anchor.y, p.worldPos.z - p.flatLeft.z * right - anchor.z)
      }, (x, z) => this.surface.evaluateWorldSurface(x + anchor.x, z + anchor.z).height! - anchor.y)
      yield
    }
    for (const lm of this.landmarks) {
      if (lm.past < k * TILE_M || lm.past >= (k + 1) * TILE_M) continue
      const p = this.spline.sampleLocal(baseS + lm.past)
      const wx = p.worldPos.x - p.flatLeft.x * lm.lateralM + p.tangent.x * (lm.beyondM ?? 0)
      const wz = p.worldPos.z - p.flatLeft.z * lm.lateralM + p.tangent.z * (lm.beyondM ?? 0)
      let wy: number
      if (lm.anchor === 'rail') {
        wy = p.worldPos.y
      } else if (lm.anchor === 'water') {
        const w = lakeY(baseS + lm.past)
        wy = Number.isFinite(w) ? w : (this.surface.evaluateWorldSurface(wx, wz).height ?? p.worldPos.y)
      } else {
        const centerY = this.surface.evaluateWorldSurface(wx, wz).height ?? p.worldPos.y
        const tx = p.tangent.x, tz = p.tangent.z, lx = p.flatLeft.x, lz = p.flatLeft.z
        const hx = Math.min(45, lm.excludeSideHalfM * 0.7), hz = Math.min(85, lm.excludeAlongHalfM * 0.8)
        let minCornerY = centerY
        for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const cy = this.surface.evaluateWorldSurface(wx + lx * hx * sx + tx * hz * sz, wz + lz * hx * sx + tz * hz * sz).height
          if (cy !== undefined) minCornerY = Math.min(minCornerY, cy)
        }
        // Keep the -6 m stone plinth firmly buried on slopes without sinking facade windows.
        wy = Math.min(centerY, minCornerY + 4.5)
      }
      const rotY = Math.atan2(p.tangent.x, p.tangent.z) + THREE.MathUtils.degToRad(lm.yawDeg)
      void loadLandmarkTemplate(lm.url, lm.textures).then((template) => {
        if (this.tiles.get(k) !== tile && this.pendingTiles.get(k) !== tile) return
        const inst = template.clone(true)
        inst.name = `LegLandmark_${lm.id}`
        inst.userData.isLegLandmark = true
        if (lm.followTrack && lm.anchor === 'rail') {
          curveLandmarkAlongSpline(inst, this.spline, baseS + lm.past, anchor)
          inst.userData.ownedLandmarkGeo = true
        } else {
          inst.position.set(wx - anchor.x, wy - anchor.y, wz - anchor.z)
          inst.rotation.set(0, rotY, 0)
        }
        tile.group.add(inst)
      }, () => {})
      yield
    }
    if (this.city) yield* layCityHouses(acc, this.city.houses.filter(({ past }) => past >= k * TILE_M && past < (k + 1) * TILE_M), roadGround(this.surface, leg), anchor)
    if (acc.idx.length > 0) {
      yield
      this.show(tile, acc, this.material, `LegTowns_${k}`)
    }
    if (!this.roads || !this.roadMaterial) return
    const streets = newAcc(), ground = roadGround(this.surface, leg), world = this.world(baseS), from = k * TILE_M
    const river = this.rivers.length > 0 && this.surface.riverNear ? (x: number, z: number) => this.surface.riverNear!(x, z) : undefined
    const railY = (past: number) => this.spline.sampleLocal(baseS + past).worldPos.y, track2 = (past: number) => evaluateTrack2LateralOffset(baseS + past)
    const contextRoads = roadsBetween(this.roads, from - 600, from + TILE_M + 600)
    const tileCrossings = this.crossings.filter((c) => c.to >= from - 600 && c.from <= from + TILE_M + 600)
    const tileDryM = Math.max(dryM, lakeY(baseS + from), lakeY(baseS + from + TILE_M * 0.5), lakeY(baseS + from + TILE_M))
    const pierExcludes = this.landmarks
      .filter((lm) => lm.excludePiers && lm.past >= from - 600 && lm.past <= from + TILE_M + 600)
      .map((lm) => {
        const p = this.spline.sampleLocal(baseS + lm.past)
        return {
          cx: p.worldPos.x - p.flatLeft.x * lm.lateralM,
          cz: p.worldPos.z - p.flatLeft.z * lm.lateralM,
          tx: p.tangent.x,
          tz: p.tangent.z,
          lx: p.flatLeft.x,
          lz: p.flatLeft.z,
          alongH: lm.excludeAlongHalfM,
          sideH: lm.excludeSideHalfM
        }
      })
    const drives = this.city && onDrives(this.city.lots.filter((l) => l.past >= from - 600 && l.past <= from + TILE_M + 600))
    const excludePier = pierExcludes.length || drives
      ? (x: number, z: number) => Boolean(drives?.(x, z)) || pierExcludes.some((ex) => {
          const dx = x - ex.cx, dz = z - ex.cz
          return Math.abs(dx * ex.tx + dz * ex.tz) <= ex.alongH && Math.abs(dx * ex.lx + dz * ex.lz) <= ex.sideH
        })
      : undefined
    // The lines with exit signs in their data are the ones whose motorways follow the rules of Switzerland, Austria and Germany.
    const europe = this.roads.exits !== undefined
    if (europe) {
      const have = new Set(contextRoads)
      for (const r of roadsBetween(this.roads, from - HIGHWAY_REACH_M, from + TILE_M + HIGHWAY_REACH_M)) if ((r.cls <= 1 || (r.cls === 5 && r.oneway)) && !have.has(r)) contextRoads.push(r)
    }
    const mouthsAt = (this.roads.portals ?? []).filter(([past]) => past > from - HIGHWAY_REACH_M && past < from + TILE_M + HIGHWAY_REACH_M).map(([past, side]) => world(past, side))
    const layout = yield* prepareRoadTileLayoutSteps(contextRoads, world, ground, tileCrossings, railY, tileDryM, excludePier, europe ? {
      cover: (x, z) => { const at = this.surface.evaluateWorldSurface(x, z) as { lateralM: number; tunnelFactor?: number; trackElev?: number }; return (at.tunnelFactor ?? 0) > 0.3 && Math.abs(at.lateralM) < 9.5 && at.trackElev !== undefined ? at.trackElev + OVER_BORE_M : -Infinity },
      water: (x, z) => { const r = river?.(x, z); return r && r.out < 0.5 ? r.y + OVER_RIVER_M : -Infinity },
      seen: this.gradeSeen,
      portals: mouthsAt
    } : undefined, (c) => c.low ? undefined : this.builder?.crossingHeights(c, crossingPlace(c)), onRails(this.surface),
    (c) => this.builder?.crossingRoadFaces(c, crossingPlace(c)) ?? [])
    if (this.line?.id === 'south-bend-toledo') {
      // Pigeon Street and South Hawley Street have surveyed dry abutments
      // just inside the river buffer. Keep the deck joined to the bank roads.
      for (const [road, profile] of layout.bridges) {
        const [past] = road.points[0]
        if (Math.abs(past - 67607) < 2 || Math.abs(past - 239043) < 2) profile.joinBanks = true
      }
    }
    this.line?.fitBridges?.(layout.bridges)
    const crossingPlace = (c: Crossing): CrossingPlace => ({ world, railY, track2, ground, river, anchor, dryM: Math.max(dryM, lakeY(baseS + c.points[c.mid].past)), joints: layout.crossingJoints(c) })
    const levels = [...(this.roads.levels ?? []), ...this.crossings.filter((c) => c.kind === 'level').map((c) => c.points[c.mid].past)]
    const onBed = bedOfLine(this.surface, levels, baseS), offBed = (x: number, z: number) => { const y = ground(x, z); return onBed(x, z, y) ? -Infinity : y }
    const tileRoads = roadsBetween(this.roads, from, from + TILE_M)
    const local = (past: number, side: number) => { const p = world(past, side); return { x: p.x - anchor.x, z: p.z - anchor.z } }
    if (europe && this.signs === undefined) this.signs = SignAtlas.of(this.roads.exits!)
    const europeFurniture = europe ? new EuropeHighwayFurniture(this.signs, this.roads.exits!.filter((e) => e.past >= from && e.past < from + TILE_M).map((sign) => ({ ...local(sign.past, sign.lateralM), sign }))) : undefined
    const excludeWorldLight = this.line?.excludeLight
    const excludeLight = excludeWorldLight
      ? (lx: number, lz: number) => excludeWorldLight(lx + anchor.x, lz + anchor.z)
      : undefined
    const furniture = europeFurniture ?? (lineCountry(this.line) === 'USA' ? new HighwayFurnitureCollector(excludeLight) : undefined)
    for (const [i, road] of tileRoads.entries()) {
      if (i % ROADS_PER_CLOCK_CHECK === 0) yield
      if (road.from < from) continue
      const roadDryM = Math.max(dryM, lakeY(baseS + road.from))
      yield* layStreetSteps(road, world, ground, roadDryM, river, layout, onBed)
      yield* buildTownRoadSteps(streets, road, world, ground, anchor, roadDryM, river, layout, onBed, furniture, this.roads.portals)
    }
    yield
    setRoadClearance(
      `${this.roadClearancePrefix}${k}`,
      yield* roadFenceSteps(tileRoads, from, world, ground, layout)
    )
    yield
    yield* buildTownRoadJunctionsSteps(streets, roadsBetween(this.roads, from - 40, from + TILE_M + 40), from, from + TILE_M, world, offBed, anchor, Math.max(dryM, lakeY(baseS + from)), river, layout)
    const stream = (position: number[], index: number[], flow: number[]) => this.add(tile, waterMesh(waterGeometry(position, index, flow), this.line?.alpine ? 'river' : 'creek', `LegStream_${k}`))
    const kit = this.northeastParts && new NortheastKit(this.northeastParts)
    const runningTrack = (past: number) => this.crossingResources?.secondElsewhere(baseS + past)
      ? 0 : secondTrackAt(this.spline, baseS + past)?.m ?? 0
    const steelBridges = isBrickCountry(lineCountry(this.line))
    const electrified = this.line?.electrified
    for (const c of this.crossings) {
      const { past } = c.points[c.mid]
      if (past < from || past >= from + TILE_M) continue
      // Omaha station kit already owns the parallel Abbott/10th St underpass near past=316/323 m;
      // skipping the duplicate open-line under-crossing eliminates the dark cutout under the train
      // and the two stranded inter-track gray slabs across the parallel yard tracks.
      if (this.line?.id === 'omaha-osceola' && c.kind === 'under' && past >= 305 && past <= 335) continue
      yield
      const [cOff0, cOff1] = openingOf(c)
      const cStart = past + cOff0 - LINE_BRIDGE_ABUTMENT_M, cEnd = past + cOff1 + LINE_BRIDGE_ABUTMENT_M
      const skipLineBridgeRanges = this.landmarks
        .filter((lm) => lm.anchor === 'rail' && Math.abs(lm.lateralM) <= 5)
        .map((lm) => {
          const half = lm.bridgeDeckHalfM ?? lm.excludeAlongHalfM
          return [lm.past - half, lm.past + half] as const
        })
        .filter(([s0, s1]) => s1 > cStart && s0 < cEnd)
      // The station's continuous tidal polygons already cross the railway
      // at West and Mill. Keep the cut and deck, omit the short second sheet.
      // The Baffin spans use the same 32 m screened box girders across
      // braided channels. A transverse stream per deck slice would repeat
      // across the bay and overwrite the continuous kit water.
      const baffin = this.line?.id === 'quaqtaq-portal-kimmirut' || this.line?.id === 'kimmirut-iqaluit' ||
        this.line?.id === 'iqaluit-pangnirtung' || this.line?.id === 'pangnirtung-qikiqtarjuaq'
      const kitChannel = c.kind === 'water' && (baffin ||
        (this.line?.id === 'penn-new-haven' && Math.abs(past - 119183.5) < 2) ||
        (this.line?.id === 'new-haven-providence' && Math.abs(past - 2510.5) < 2))
      // Project only the local crossing context. Sampling the opposite end of a
      // long leg can rebase the spline while this tile still uses its old anchor.
      const place = crossingPlace(c)
      if (kit && c.kind === 'level' && !c.stationJoin) {
        place.northeast = kit
        place.track2 = runningTrack
      }
      const tidalSpan = (baffin || this.line?.id === 'port-cartier-sept-iles') && c.kind === 'water' && !!c.span
      const openA = past + cOff0, openB = past + cOff1
      const joinStart = tidalSpan && this.crossings.some((o) => o !== c && o.kind === 'water' && !!o.span && Math.abs(o.points[o.mid].past + openingOf(o)[1] - openA) < 2.5)
      const joinEnd = tidalSpan && this.crossings.some((o) => o !== c && o.kind === 'water' && !!o.span && Math.abs(o.points[o.mid].past + openingOf(o)[0] - openB) < 2.5)
      this.builder?.buildCrossing(streets, c, tileCrossings, { ...place, steelBridges, tidalSpan, joinStart, joinEnd, electrified, skipLineBridgeRanges, stream: kitChannel || riverSpot(baseS + past, 0) ? undefined : stream, furniture, clearForPier: (x, z, deckY) => layout.clearForPier(null, x, z, deckY) && !nearStationKitTrack(x, z, 2.1) && !(europe && (river?.(x, z)?.out ?? 1) < 0.5), tunnelAt: (x, z) => mouthsAt.some((p) => Math.hypot(p.x - x, p.z - z) < PORTAL_NEAR_M) })
    }
    kit?.mount(tile.group)
    for (const m of this.mouths) {
      if (m.past < from || m.past >= from + TILE_M || (m.kind === 'stairs' && houses.some((h) => Math.hypot(h.past - m.past, h.lateralM - m.lat) < Math.max(h.lengthM, h.widthM) / 2 + STAIR_CLEAR_M))) continue
      yield
      this.builder?.buildMouth(streets, m, { world, railY, track2, ground, anchor, dryM: Math.max(dryM, lakeY(baseS + m.past)) })
    }
    const areas = this.city?.lots.filter(({ past }) => past >= from && past < from + TILE_M) ?? []
    if (areas.length) {
      yield* layCityLots(streets, areas, offBed, anchor, tileDryM)
      const cars = this.cars?.()
      if (cars) for (const mesh of parkedCars(areas, ground, anchor, cars.geos, cars.material)) tile.group.add(mesh)
    }
    const inTile = ({ past }: { past: number }) => past >= from && past < from + TILE_M, beside = this.city?.rails.filter(inTile) ?? [], bridges = this.city?.decks.filter(inTile) ?? []
    if (beside.length || bridges.length) {
      const line = Array.from({ length: TILE_M / LINE_STEP_M + 1 }, (_, i): [number, number, number] => { const p = world(from + i * LINE_STEP_M, 0); return [p.x - anchor.x, railY(from + i * LINE_STEP_M) - anchor.y, p.z - anchor.z] })
      const lineAt = (x: number, z: number) => { const { nearestS, lateralM } = this.surface.evaluateWorldSurface(x, z); return { y: railY(nearestS - baseS), asideM: Math.abs(lateralM) } }
      const tracks = beside.length ? yield* laySideRails(`LegBeside_${k}_`, streets, beside, line, { ground, anchor, line: lineAt }) : null
      for (const mesh of tracks ? [tracks.ballast, tracks.bed, tracks.rail, tracks.sleepers] : []) if (mesh) tile.group.add(mesh)
      if (bridges.length) {
        const railY = (x: number, z: number) => lineAt(x, z).y
        yield* this.city!.layDecks(streets, bridges, [line, ...beside.map(({ points }) => points.map(([x, z, h]): [number, number, number] => [x - anchor.x, railY(x, z) + h - anchor.y, z - anchor.z]))], { ground, railY, anchor, free: (x, z, deckY) => layout.clearForPier(null, x, z, deckY) })
      }
    }
    if (streets.idx.length === 0) return
    yield
    this.show(tile, streets, this.roadMaterial, `LegRoads_${k}`)
    if (this.groundPolys.length > 0) {
      this.groundPolyMaterial ??= createGroundPolyMaterial()
      const polyMesh = buildGroundPolyMesh(this.groundPolys, from, from + TILE_M, world, offBed, anchor, Math.max(dryM, lakeY(baseS + from)), this.groundPolyMaterial, `LegGroundPolys_${k}`)
      if (polyMesh) tile.group.add(polyMesh)
    }
    if (europeFurniture) for (const [i, w] of (this.roads.walls ?? []).entries()) {
      if (w.from < from || w.from >= from + TILE_M) continue
      europeFurniture.addWall(w.points.map(([past, side]) => local(past, side)), w.highM, (x, z) => ground(x + anchor.x, z + anchor.z) - anchor.y, i)
    }
    if (furniture && !furniture.empty) {
      for (const m of furniture.buildMeshes(this.uDaylight)) tile.group.add(m)
    }
  }

  private show(tile: TownTile, acc: Acc, material: THREE.Material, name: string): void {
    const mesh = new THREE.Mesh(accToGeometry(acc), material)
    mesh.name = name
    mesh.receiveShadow = material === this.roadMaterial
    const country = lineCountry(this.line)
    if (mesh.receiveShadow) mesh.userData.kitRoadPaint = this.line!.roadPaint ?? roadMarkingColours(country)
    else {
      mesh.userData.kitBrickShare = this.line!.brickShare ?? (isBrickCountry(country) ? 1 : 0)
      castFromAbove(mesh)
    }
    this.add(tile, mesh)
  }

  private add(tile: TownTile, mesh: THREE.Mesh): void {
    if (mesh.userData.water && mesh.geometry.index) {
      const water = tile.water ??= new HouseFootprints(0.01)
      const pos = mesh.geometry.getAttribute('position'), index = mesh.geometry.index
      for (let i = 0; i < index.count; i += 3) {
        water.add([index.getX(i), index.getX(i + 1), index.getX(i + 2)].flatMap(v =>
          [pos.getX(v) + tile.anchor.x, pos.getZ(v) + tile.anchor.z]))
      }
    }
    mesh.userData.kitReveal = 0
    mesh.matrixAutoUpdate = false
    tile.group.add(mesh)
  }
}
