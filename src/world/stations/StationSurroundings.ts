import * as THREE from 'three/webgpu'
import { computeStationYardLayout } from '../../stations/StationYardArchitect'
import { yardTrackGraphFor } from '../../stations/yardTrackGeometry'
import { DOUBLE_TRACK_SPACING_M, GLOBAL_STATIONS, getStationIndexById, getStationPlatformSideAtS } from '../GlobalRailNetwork'
import { CACHE_GRID_SNAP_S, CACHE_HALF_SPAN_S, RING1_GRID_STEP_M, RING2_GRID_STEP_M } from '../UnifiedWorldSurface'
import {
  type Acc,
  type KitExclusion,
  type KitPlacement,
  type KitPlacer,
  type RingId,
  type StationKitData,
  RING_IDS,
  accToGeometry,
  accTriangles,
  buildRingA,
  buildRingB,
  buildRingBFar,
  buildRingC,
  buildRingD,
  buildGround,
  groundClasses,
  buildRails,
  buildRoads,
  buildTram,
  buildStreetProps,
  type StreetProps,
  buildTrackside,
  buildWater,
  collectStreetTrees,
  kitWater,
  newAcc,
  ROAD_LIFT_M
} from './StationKitGeometry'
import { STATION_KIT_B_LOD_M, type StationKitMaterials, createStationKitMaterials } from './StationKitMaterials'
import { roadMarkingColours } from './roadMarkingRules'
import { createStreetPropGeometries } from './streetPropGeometry'

const CAR_COLOURS = [0xe8e8e6, 0x1d1f22, 0x8a8e92, 0x5b6066, 0x2c3e5a, 0x7a1e1e, 0xb9bcbf, 0x2f4a3a, 0x3a3a3c, 0xc8c0b0]
import { PANORAMA_WIDTH, paintStationPanorama, stationPanoramaShapes } from './StationPanorama'
import { TERMINUS_JUNCTION_M, TERMINUS_STUB_M, terminusEndAlong } from '../terminus'
import { STATION_KIT_CITY_TILE_COVER, STATION_KIT_LOAD_M, STATION_KIT_RELEASE_M, alongFromStop, builtUpTileKey, decodeLandCover, kitDrawsStationHouse, nearestStationKit, prepareStationKitPrereqs, setStationKitBuiltUp, setStationKitPanorama, setStationKitTrees, stationKitText } from './stationKits'

type Node = any

const BUILD_BUDGET_MS = 3
const BOOT_BUILD_BUDGET_MS = 14
const REVEAL_SECONDS = 2.5
const RING_B_CHUNK_M = 2_000
const RING_B_FAR_CHUNK_M = 2_000
/** Corridor far blocks (2-10 km along the line) in bigger chunks: seen mostly from afar, one draw call each. */
const CORRIDOR_FAR_CHUNK_M = 4_000
const ROAD_MAX_DIST_M = 2_000
const TRACK_MIN_LEFT = -12
const TRACK_MAX_LEFT = 8
const YARD_ALONG: [number, number] = [-600, 320]
const TERMINUS_HALL_AHEAD_M = 4
/** Past a terminus's buffers the straight frame holds within this radius (the hall and the city ahead of it). */
const TERMINUS_STRAIGHT_M = 2_000
/** `along` given to points near a terminus's departure line beyond the junction: before the yard, so only the line corridor applies. */
const DEPARTURE_ALONG_M = 100_000
const YARD_MARGIN_M = 6
const MAIN_TRACK_LEFTS = [0, -DOUBLE_TRACK_SPACING_M]
const MAIN_BALLAST_LEFT: [number, number] = [-DOUBLE_TRACK_SPACING_M - 4.8, 4.5]

export interface StationSplineLike {
  sampleLocal(s: number): { worldPos: THREE.Vector3; tangent: THREE.Vector3; flatLeft: THREE.Vector3 }
  readonly originOffset: THREE.Vector3
  getAnchorS(): number
}

export interface StationSurfaceLike {
  sampleTerrainHeight(wx: number, wz: number): number
  sampleGridTriangleHeight(wx: number, wz: number, gridStep: number): { y: number }
  evaluateWorldSurface(wx: number, wz: number): { nearestS: number; lateralM: number }
  swapCache?(next: unknown): unknown
  ensureCacheAround?(focusS: number): void
}

/** `withCacheFocus` keeps the live window when the point is this far inside its edge. */
const FOCUS_EDGE_M = 1_500
const FOCUS_CACHE_MAX = 8
const focusCaches = new WeakMap<StationSurfaceLike, Map<number, { anchorS: number; centerS: number }>>()

/**
 * Runs `fn` with the surface's projection cache centred on `focusS`, then puts the live cache back. A kit is built
 * once, wherever the train is, but must sample the ground the terrain will draw when the train gets there: a point
 * outside the live window projects onto its edge and gets the wrong corridor blend (houses floated 9 km out).
 */
function withCacheFocus<T>(surface: StationSurfaceLike, anchorS: number, focusS: number, fn: () => T): T {
  if (!surface.swapCache || !surface.ensureCacheAround) return fn()
  const live = surface.swapCache(null) as { anchorS: number; centerS: number } | null
  if (live && live.anchorS === anchorS && Math.abs(focusS - live.centerS) <= CACHE_HALF_SPAN_S - FOCUS_EDGE_M) {
    surface.swapCache(live)
    return fn()
  }
  let byKey = focusCaches.get(surface)
  if (!byKey) focusCaches.set(surface, (byKey = new Map()))
  const key = Math.floor(focusS / CACHE_GRID_SNAP_S)
  let c = byKey.get(key)
  if (!c || c.anchorS !== anchorS) {
    surface.ensureCacheAround(focusS)
    c = surface.swapCache(null) as { anchorS: number; centerS: number }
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
export function stationExclusion(stationId: string, stopS: number): KitExclusion {
  const st = GLOBAL_STATIONS[getStationIndexById(stationId) - 1]
  const yard = computeStationYardLayout(st.stationTier, getStationPlatformSideAtS(stopS) as 1 | -1)
  const house = kitDrawsStationHouse(stationId) ? [yard.yardMinX, yard.yardMaxX] : [yard.houseLocalX - 12, yard.houseLocalX + 12]
  const left0 = Math.min(yard.yardMinX, house[0]) - YARD_MARGIN_M
  const left1 = Math.max(yard.yardMaxX, house[1]) + YARD_MARGIN_M
  const end = terminusEndAlong(stopS)
  const all: [number, number] = [-Infinity, end]
  const yardAlong: [number, number] = [YARD_ALONG[0], Math.min(YARD_ALONG[1], end + TERMINUS_HALL_AHEAD_M)]
  return {
    trackMinLeft: TRACK_MIN_LEFT,
    trackMaxLeft: TRACK_MAX_LEFT,
    trackEndAlong: end,
    boxes: [{ along0: yardAlong[0], along1: yardAlong[1], left0, left1 }],
    rails: [
      ...MAIN_TRACK_LEFTS.map((left) => ({ along0: all[0], along1: all[1], left })),
      ...yardTrackGraphFor({ ...yard, terminusEndZ: Number.isFinite(end) ? end : undefined }).sidings.map((sd) => ({ along0: sd.z0, along1: Math.min(sd.z1, end), left: sd.x }))
    ],
    ballast: [
      { along0: all[0], along1: all[1], left0: MAIN_BALLAST_LEFT[0], left1: MAIN_BALLAST_LEFT[1] },
      { along0: yardAlong[0], along1: Math.min(yardAlong[1], end), left0: yard.yardMinX - 2.5, left1: Math.max(yard.yardMaxX, MAIN_BALLAST_LEFT[1]) }
    ]
  }
}

/** Terrain and track samples taken by kit placers: a machine-independent measure of build work. */
const placerWork = { samples: 0 }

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
export function kitGamePath(spline: StationSplineLike, stopS: number, anchor: THREE.Vector3): (x: number, z: number) => { s: number; left: number } {
  const end = terminusEndAlong(stopS)
  const ranges: [number, number][] = Number.isFinite(end)
    ? [[stopS - PATH_REACH_M, stopS + end], [stopS + end + TERMINUS_STUB_M, stopS + end + TERMINUS_STUB_M + PATH_REACH_M]]
    : [[stopS - PATH_REACH_M, stopS + PATH_REACH_M]]
  const xs: number[] = [], zs: number[] = [], ss: number[] = [], brk: boolean[] = []
  for (const [s0, s1] of ranges) {
    for (let s = s0; s <= s1 + 1e-6; s += PATH_STEP_M) {
      const p = spline.sampleLocal(s).worldPos
      xs.push(p.x - anchor.x)
      zs.push(p.z - anchor.z)
      ss.push(s)
      brk.push(s === s0)
    }
  }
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
    let best = Infinity, bs = stopS, bl = 0
    for (const k of list) {
      const ax = xs[k - 1], az = zs[k - 1], dx = xs[k] - ax, dz = zs[k] - az
      const q = dx * dx + dz * dz
      const t = q > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / q)) : 0
      const px = x - ax - t * dx, pz = z - az - t * dz
      const d = px * px + pz * pz
      if (d < best) {
        best = d
        bs = ss[k - 1] + (ss[k] - ss[k - 1]) * t
        const len = Math.sqrt(q) || 1
        bl = (px * dz - pz * dx) / len
      }
    }
    return { s: bs, left: bl }
  }
}

/** Placer for a kit anchored at the stop's world position (geometry is built relative to it). */
export function makePlacer(spline: StationSplineLike, surface: StationSurfaceLike, stopS: number, anchor: THREE.Vector3): KitPlacer {
  const smp = spline.sampleLocal(stopS)
  const fl = Math.hypot(smp.tangent.x, smp.tangent.z) || 1
  const end = terminusEndAlong(stopS)
  const fx = smp.tangent.x / fl, fz = smp.tangent.z / fl
  const path = kitGamePath(spline, stopS, anchor)
  return {
    fx: smp.tangent.x / fl,
    fz: smp.tangent.z / fl,
    lx: smp.flatLeft.x,
    lz: smp.flatLeft.z,
    track(x: number, z: number): [number, number] {
      placerWork.samples++
      const a = fx * x + fz * z
      const straight = smp.flatLeft.x * x + smp.flatLeft.z * z
      if (a > end && Math.hypot(x, z) < TERMINUS_STRAIGHT_M) return [a, straight]
      const w = path(x, z)
      const along = alongFromStop(w.s, stopS)
      if (along < end) return a > end ? [a, straight] : [along, w.left]
      if (a <= end) return [a, w.left]
      return along > end + TERMINUS_STUB_M + TERMINUS_JUNCTION_M ? [-DEPARTURE_ALONG_M, w.left] : [a, straight]
    },
    ground(x: number, z: number) {
      const wx = x + anchor.x
      const wz = z + anchor.z
      placerWork.samples += 3
      const sample = () => {
        const mid = surface.sampleTerrainHeight(wx, wz)
        const t1 = surface.sampleGridTriangleHeight(wx, wz, RING1_GRID_STEP_M).y
        const t2 = surface.sampleGridTriangleHeight(wx, wz, RING2_GRID_STEP_M).y
        return { low: Math.min(mid, t1, t2) - anchor.y, mid: mid - anchor.y, high: Math.max(mid, t1, t2) - anchor.y }
      }
      return withCacheFocus(surface, spline.getAnchorS(), path(x, z).s, sample)
    },
    line(along: number) {
      placerWork.samples++
      const p = spline.sampleLocal(stopS + along)
      return { x: p.worldPos.x - anchor.x, z: p.worldPos.z - anchor.z, lx: p.flatLeft.x, lz: p.flatLeft.z, y: p.worldPos.y - anchor.y }
    }
  }
}

interface ActiveKit {
  id: string
  stopS: number
  state: KitState
  data: StationKitData | null
  bytes: number
  fetchStart: number
  fetchMs: number
  parseMs: number
  buildMs: number
  worstStepMs: number
  worstStepSamples: number
  anchor: THREE.Vector3
  frameAnchorS: number
  job: Generator<void, void, void> | null
  group: THREE.Group
  ringMeshes: Record<KitMeshGroup, THREE.Mesh[]>
  ringStats: Record<KitMeshGroup, StationKitRingStat>
  placements: KitPlacement[]
  releasing: boolean
  error?: string
  aborted: boolean
  progress: number
}

type KitMeshGroup = RingId | 'Bfar' | 'roads'
const MESH_GROUPS: readonly KitMeshGroup[] = ['A', 'B', 'Bfar', 'C', 'D', 'roads']

function emptyStats(): Record<KitMeshGroup, StationKitRingStat> {
  const z = () => ({ triangles: 0, meshes: 0, buildings: 0 })
  return { A: z(), B: z(), Bfar: z(), C: z(), D: z(), roads: z() }
}

/**
 * Real surroundings of kit stations (rings A–D of docs/landscape/stations). Takes the kit from its station pack
 * (StationPackLoader, usually prefetched) when the train is within STATION_KIT_LOAD_M of the stop, builds the geometry a few milliseconds per frame,
 * compiles it off the frame, then fades it in; frees it beyond STATION_KIT_RELEASE_M.
 */
export class StationSurroundingsSystem {
  public readonly group = new THREE.Group()
  private readonly mats: StationKitMaterials
  private kit: ActiveKit | null = null
  private reveal = 0
  private readonly ringOn: Record<RingId, boolean> = { A: true, B: true, C: true, D: true }
  private cameraPos: THREE.Vector3 | null = null
  private readonly tmpCentre = new THREE.Vector3()
  private roadIsolation: 0 | 1 | 2 = 0
  private booting = false

  constructor(
    private readonly spline: StationSplineLike,
    private readonly surface: StationSurfaceLike,
    uniforms: { uDaylight: Node; uWetness: Node; uSnowCover: Node },
    private readonly compile: ((obj: THREE.Object3D) => Promise<void>) | null = null,
    private readonly fetchKit: (id: string) => Promise<string> = stationKitText,
    private readonly preparePrereqs: (id: string) => Promise<void> = fetchKit === stationKitText ? prepareStationKitPrereqs : async () => {}
  ) {
    this.group.name = 'StationSurroundings'
    this.mats = createStationKitMaterials(uniforms.uDaylight, uniforms.uWetness, uniforms.uSnowCover)
  }

  update(trainS: number, dt: number, cameraPos: THREE.Vector3 | null = null): void {
    if (this.kit && this.kit.frameAnchorS !== this.spline.getAnchorS()) this.free()
    const k = this.kit
    if (k) {
      const keep = nearestStationKit(trainS, STATION_KIT_RELEASE_M)
      k.releasing = !keep || keep.id !== k.id || Math.abs(keep.stopS - k.stopS) > 1
    } else {
      const near = nearestStationKit(trainS, STATION_KIT_LOAD_M)
      if (near) this.start(near.id, near.stopS)
    }

    const cur = this.kit
    if (!cur) return
    if (cur.state === 'building' && cur.job) this.stepBuild(cur)
    if (cur.state === 'ready' || cur.releasing) {
      const target = cur.releasing ? 0 : 1
      const step = dt / REVEAL_SECONDS
      this.reveal = target > this.reveal ? Math.min(target, this.reveal + step) : Math.max(target, this.reveal - step)
      if (cur.releasing && (this.reveal <= 0 || cur.state !== 'ready')) this.free()
    }
    this.mats.uReveal.value = this.reveal
    if (this.kit) {
      const o = this.spline.originOffset
      this.kit.group.position.set(this.kit.anchor.x - o.x, this.kit.anchor.y - o.y, this.kit.anchor.z - o.z)
      this.cameraPos = cameraPos
      this.applyRingVisibility()
    }
  }

  /**
   * A jump or a clock reset: a kit the train is no longer near goes at once instead of fading out over
   * REVEAL_SECONDS, which would draw it for seconds around the new stop.
   */
  dropUnlessNear(trainS: number): void {
    const k = this.kit
    if (!k) return
    const keep = nearestStationKit(trainS, STATION_KIT_RELEASE_M)
    if (k.releasing || !keep || keep.id !== k.id || Math.abs(keep.stopS - k.stopS) > 1) this.free()
  }

  /** While the loading screen is up: a bigger build slice per frame, and the kit shows at once when ready. */
  setBooting(on: boolean): void {
    this.booting = on
  }

  /** Whether the kit near `trainS` still has work to do before it is drawn, and how far it got (0..1). */
  bootState(trainS: number): { pending: boolean; progress: number } {
    const near = nearestStationKit(trainS, STATION_KIT_LOAD_M)
    if (!near) return { pending: false, progress: 1 }
    const k = this.kit
    if (!k || k.id !== near.id) return { pending: true, progress: 0 }
    if (k.state === 'ready' || k.state === 'error') return { pending: false, progress: 1 }
    return { pending: true, progress: k.state === 'compiling' ? 0.97 : k.progress }
  }

  setRingVisible(flags: Partial<Record<RingId, boolean>>): void {
    for (const r of RING_IDS) if (typeof flags[r] === 'boolean') this.ringOn[r] = flags[r]!
    this.applyRingVisibility()
  }

  /** The kit group while it fades out after the train left its range (test hook: a jump leaves it behind). */
  releasingGroupForTest(): THREE.Object3D | null {
    return this.kit?.releasing ? this.kit.group : null
  }

  getDiagnostics(): StationSurroundingsDiagnostics {
    const k = this.kit
    return {
      rings: { ...this.ringOn },
      stations: k
        ? [{ id: k.id, state: k.state, stopS: k.stopS, bytes: k.bytes, fetchMs: Math.round(k.fetchMs), parseMs: Math.round(k.parseMs * 10) / 10, buildMs: Math.round(k.buildMs), worstStepMs: Math.round(k.worstStepMs * 10) / 10, worstStepSamples: k.worstStepSamples, reveal: Math.round(this.reveal * 100) / 100, rings: JSON.parse(JSON.stringify(k.ringStats)), ...(k.error ? { error: k.error } : {}) }]
        : []
    }
  }

  getLayout(id: string): StationLayoutExport | null {
    const k = this.kit
    if (!k || k.id !== id || k.state !== 'ready') return null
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

  dispose(): void {
    this.free()
    this.mats.dispose()
    this.group.removeFromParent()
  }

  private start(id: string, stopS: number): void {
    const smp = this.spline.sampleLocal(stopS)
    const group = new THREE.Group()
    group.name = `StationKit_${id}`
    const kit: ActiveKit = {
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
      anchor: smp.worldPos.clone(),
      frameAnchorS: this.spline.getAnchorS(),
      job: null,
      group,
      ringMeshes: { A: [], B: [], Bfar: [], C: [], D: [], roads: [] },
      ringStats: emptyStats(),
      placements: [],
      releasing: false,
      aborted: false,
      progress: 0
    }
    this.kit = kit
    this.reveal = 0
    Promise.all([this.fetchKit(id), this.preparePrereqs(id)]).then(
      ([text]) => {
        if (kit.aborted) return
        kit.bytes = text.length
        const t0 = performance.now()
        kit.fetchMs = t0 - kit.fetchStart
        kit.data = JSON.parse(text) as StationKitData
        this.registerBuiltUp(kit, kit.data)
        kit.parseMs = performance.now() - t0
        kit.job = this.buildJob(kit)
        kit.state = 'building'
      },
      (err: unknown) => {
        if (kit.aborted) return
        kit.state = 'error'
        kit.error = err instanceof Error ? err.message : String(err)
      }
    )
  }

  private *buildJob(kit: ActiveKit): Generator<void, void, void> {
    const data = kit.data!
    const placer = makePlacer(this.spline, this.surface, kit.stopS, kit.anchor)
    const ex = stationExclusion(kit.id, kit.stopS)
    const accs: Record<KitMeshGroup, Acc[]> = { A: [], B: [], Bfar: [], C: [], D: [], roads: [] }
    const a = newAcc()
    yield* buildRingA(data, placer, ex, a, kit.placements, { stationBuilding: true })
    accs.A.push(a)
    kit.progress = 0.1
    const trees: number[] = []
    yield* collectStreetTrees(data, placer, ex, kit.anchor, kit.stopS, trees)
    setStationKitTrees(Float64Array.from(trees))
    yield
    yield* this.registerPanorama(kit, data)
    kit.progress = 0.2
    const paved = newAcc()
    const water = kitWater(data)
    const reachM = Math.max(ROAD_MAX_DIST_M, data.rM ?? 0)
    const cityTiles = new Set((data.ct ?? []).filter(([, , pct]) => pct / 100 >= STATION_KIT_CITY_TILE_COVER).map(([i, j]) => builtUpTileKey(i, j)))
    const tileM = data.tileM
    yield* buildWater(data, placer, paved, reachM)
    const classOf = groundClasses(data)
    yield* buildTrackside(placer, ex, paved, ROAD_MAX_DIST_M, water, classOf)
    yield* buildGround(placer, ex, paved, ROAD_MAX_DIST_M, water, classOf, { radiusM: reachM, keep: (a, l) => cityTiles.has(builtUpTileKey(Math.floor(a / tileM), Math.floor(l / tileM))) })
    yield* buildRails(data, placer, ex, paved, ROAD_MAX_DIST_M)
    yield* buildRoads(data, placer, ex, paved, reachM)
    yield* buildTram(data, placer, ex, paved, ROAD_MAX_DIST_M)
    accs.roads.push(paved)
    kit.progress = 0.5
    const paint = roadMarkingColours(GLOBAL_STATIONS[getStationIndexById(kit.id) - 1]?.country)
    this.mats.uZebraColour.value.setHex(paint.zebra)
    this.mats.uCentreColour.value.setHex(paint.centre)
    this.mats.uLaneColour.value.setHex(paint.lane)
    const props: StreetProps = { lamps: [], cars: [], bollards: [], signals: [] }
    yield* buildStreetProps(data, placer, ex, props)
    this.addStreetProps(kit, props)
    kit.progress = 0.55
    const bChunks = new Map<string, Acc>()
    yield* buildRingB(data, placer, ex, RING_B_CHUNK_M, bChunks, kit.placements)
    kit.progress = 0.8
    if (data.e?.length) yield* buildRingB(data, placer, ex, RING_B_CHUNK_M, bChunks, kit.placements, data.e, data.b.length)
    const farChunks = new Map<string, Acc>()
    yield* buildRingBFar(data, placer, ex, RING_B_FAR_CHUNK_M, farChunks)
    const corridorFar = new Map<string, Acc>()
    if (data.ef?.length) yield* buildRingBFar(data, placer, ex, CORRIDOR_FAR_CHUNK_M, corridorFar, data.ef, data.bf?.length ?? 0)
    accs.B.push(...bChunks.values())
    accs.Bfar.push(...farChunks.values(), ...corridorFar.values())
    kit.progress = 0.88
    const c = newAcc()
    yield* buildRingC(data, placer, ex, c, kit.placements)
    accs.C.push(c)
    const d = newAcc()
    yield* buildRingD(data, placer, ex, d, kit.placements)
    accs.D.push(d)
    kit.progress = 0.92
    for (const ring of MESH_GROUPS) {
      for (const acc of accs[ring]) {
        if (acc.idx.length === 0) continue
        const mat = ring === 'roads' ? this.mats.road : ring === 'B' ? this.mats.facadeNear : ring === 'Bfar' ? this.mats.facadeFar : this.mats.facade
        const geom = accToGeometry(acc)
        geom.computeBoundingSphere()
        const mesh = new THREE.Mesh(geom, mat)
        mesh.name = `StationKit_${kit.id}_${ring}`
        mesh.castShadow = false
        mesh.receiveShadow = ring === 'A' || ring === 'roads'
        mesh.matrixAutoUpdate = false
        mesh.updateMatrix()
        kit.ringMeshes[ring].push(mesh)
        kit.ringStats[ring].triangles += accTriangles(acc)
        kit.ringStats[ring].meshes++
        kit.group.add(mesh)
        yield
      }
    }
    for (const p of kit.placements) if (p.ring !== 'A' || p.index >= 0) kit.ringStats[p.ring].buildings++
  }

  private stepBuild(kit: ActiveKit): void {
    const t0 = performance.now()
    let done = false
    const budget = this.booting ? BOOT_BUILD_BUDGET_MS : BUILD_BUDGET_MS
    while (performance.now() - t0 < budget) {
      const w0 = placerWork.samples
      done = Boolean(kit.job!.next().done)
      kit.worstStepSamples = Math.max(kit.worstStepSamples, placerWork.samples - w0)
      if (done) break
    }
    const spent = performance.now() - t0
    kit.buildMs += spent
    kit.worstStepMs = Math.max(kit.worstStepMs, spent)
    if (!done) return
    kit.job = null
    kit.data = null
    if (!this.compile) {
      this.applyRingVisibility()
      this.finish(kit)
      return
    }
    kit.state = 'compiling'
    this.applyRingVisibility()
    this.compile(kit.group).then(
      () => this.finish(kit),
      () => this.finish(kit)
    )
  }

  private finish(kit: ActiveKit): void {
    if (kit.aborted) return
    kit.state = 'ready'
    kit.progress = 1
    if (this.booting) this.reveal = 1
    this.group.add(kit.group)
    const o = this.spline.originOffset
    kit.group.position.set(kit.anchor.x - o.x, kit.anchor.y - o.y, kit.anchor.z - o.z)
    this.applyRingVisibility()
  }

  private addStreetProps(kit: ActiveKit, props: StreetProps): void {
    const geos = createStreetPropGeometries()
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const p = new THREE.Vector3()
    const one = new THREE.Vector3(1, 1, 1)
    const c = new THREE.Color()
    const lists: [string, THREE.BufferGeometry, number[], (i: number) => number][] = [
      ['lamps', geos.lamp, props.lamps, () => 0x3c4044],
      ['cars', geos.car, props.cars, (i) => CAR_COLOURS[Math.floor(Math.abs(Math.sin(i * 12.9898) * 43758.5453) % CAR_COLOURS.length)]],
      ['bollards', geos.bollard, props.bollards, () => 0x50545a],
      ['signals', geos.signal, props.signals, () => 0x2b2e31]
    ]
    for (const [name, geo, list, colour] of lists) {
      const n = list.length / 4
      if (!n) {
        geo.dispose()
        continue
      }
      const mesh = new THREE.InstancedMesh(geo, this.mats.props, n)
      mesh.name = `StationKit_${kit.id}_${name}`
      for (let i = 0; i < n; i++) {
        q.setFromAxisAngle(up, list[i * 4 + 3])
        mesh.setMatrixAt(i, m.compose(p.set(list[i * 4], list[i * 4 + 1], list[i * 4 + 2]), q, one))
        mesh.setColorAt(i, c.setHex(colour(i)))
      }
      mesh.computeBoundingSphere()
      mesh.castShadow = false
      mesh.receiveShadow = false
      mesh.matrixAutoUpdate = false
      mesh.updateMatrix()
      kit.ringMeshes.roads.push(mesh)
      kit.group.add(mesh)
    }
  }

  private applyRingVisibility(): void {
    const k = this.kit
    if (!k) return
    if (k.state === 'compiling') {
      for (const child of k.group.children) child.visible = true
      return
    }
    for (const r of RING_IDS) for (const m of k.ringMeshes[r]) m.visible = this.ringOn[r]
    for (const m of k.ringMeshes.roads) m.visible = this.ringOn.A
    const cam = this.cameraPos
    const near = (m: THREE.Mesh, sign: 1 | -1) => {
      const sph = m.geometry.boundingSphere!
      return this.tmpCentre.copy(sph.center).add(k.group.position).distanceTo(cam!) + sign * sph.radius
    }
    for (const m of k.ringMeshes.B) m.visible = this.ringOn.B && (!cam || near(m, -1) < STATION_KIT_B_LOD_M[1])
    for (const m of k.ringMeshes.Bfar) m.visible = this.ringOn.B && !!cam && near(m, 1) > STATION_KIT_B_LOD_M[0]
    if (this.roadIsolation) for (const child of k.group.children) child.visible = k.ringMeshes.roads.includes(child as THREE.Mesh) && !(child instanceof THREE.InstancedMesh)
  }

  /** Test hook: draw only the street surfaces (1) or only the zebra crossings (2) of the kit, or everything (0). */
  setRoadIsolationForTest(mode: 0 | 1 | 2): void {
    this.roadIsolation = mode
    this.mats.uRoadMask.value = mode
    this.applyRingVisibility()
  }

  /** Test hook: screen position (NDC x, y; NaN behind the camera) of kit-local [along, left] points on the drawn street surface. */
  projectForTest(id: string, flat: number[], camera: THREE.Camera): number[] | null {
    const k = this.kit
    if (!k || k.id !== id || k.state !== 'ready') return null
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

  /** Test hook: instance count of each street prop kind the loaded kit placed (lamps, cars, bollards, ...). */
  streetPropsForTest(): Record<string, number> {
    const out: Record<string, number> = {}
    for (const m of this.kit?.ringMeshes.roads ?? []) if (m instanceof THREE.InstancedMesh) out[m.name.split('_').pop()!] = m.count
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
      for (let i = 0; i + 1 < flat.length; i += 2) ring.push([flat[i] / 10, flat[i + 1] / 10])
      return { ring, a0: Math.min(...ring.map((p) => p[0])), a1: Math.max(...ring.map((p) => p[0])), l0: Math.min(...ring.map((p) => p[1])), l1: Math.max(...ring.map((p) => p[1])) }
    })
    setStationKitBuiltUp({ originX: kit.anchor.x, originZ: kit.anchor.z, fx: smp.tangent.x / fl, fz: smp.tangent.z / fl, lx: smp.flatLeft.x, lz: smp.flatLeft.z, tileM: data.tileM, cover, green, ...(corridor.size ? { corridor } : {}), landCover: data.lc ? decodeLandCover(data.lc) : undefined })
  }

  private *registerPanorama(kit: ActiveKit, data: StationKitData): Generator<void, void, void> {
    const smp = this.spline.sampleLocal(kit.stopS)
    const fl = Math.hypot(smp.tangent.x, smp.tangent.z) || 1
    const shapes = stationPanoramaShapes(data, { fx: smp.tangent.x / fl, fz: smp.tangent.z / fl, lx: smp.flatLeft.x, lz: smp.flatLeft.z, travelBearingDeg: data.travelBearingDeg })
    const h = shapes.height
    const make = () => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(PANORAMA_WIDTH, h) : typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: PANORAMA_WIDTH, height: h }) : null)
    const albedo = make()
    const emissive = make()
    const ca = albedo?.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null | undefined
    const ce = emissive?.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null | undefined
    if (!albedo || !emissive || !ca || !ce) return
    yield
    yield* paintStationPanorama(shapes, ca, ce)
    setStationKitPanorama({ stopS: kit.stopS, albedo, emissive, maxElevDeg: shapes.maxElevDeg, groundV: shapes.groundV, profile: shapes.profile })
  }

  private free(): void {
    const k = this.kit
    if (!k) return
    setStationKitBuiltUp(null)
    setStationKitTrees(null)
    setStationKitPanorama(null)
    k.aborted = true
    for (const list of Object.values(k.ringMeshes)) for (const m of list) m.geometry.dispose()
    k.group.removeFromParent()
    this.kit = null
    this.reveal = 0
    this.mats.uReveal.value = 0
  }
}
