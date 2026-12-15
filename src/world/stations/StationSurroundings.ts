import * as THREE from 'three/webgpu'
import { withAssetVersion } from '../../core/assetVersion'
import { computeStationYardLayout } from '../../stations/StationYardArchitect'
import { GLOBAL_STATIONS, getStationIndexById, getStationPlatformSideAtS } from '../GlobalRailNetwork'
import { RING1_GRID_STEP_M, RING2_GRID_STEP_M } from '../UnifiedWorldSurface'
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
  buildRingC,
  buildRingD,
  buildGround,
  buildRoads,
  newAcc
} from './StationKitGeometry'
import { type StationKitMaterials, createStationKitMaterials } from './StationKitMaterials'
import { STATION_KIT_LOAD_M, STATION_KIT_RELEASE_M, alongFromStop, nearestStationKit } from './stationKits'

type Node = any

const BUILD_BUDGET_MS = 3
const REVEAL_SECONDS = 2.5
const RING_B_CHUNK_M = 2_000
const ROAD_MAX_DIST_M = 2_000
const TRACK_MIN_LEFT = -12
const TRACK_MAX_LEFT = 8
const YARD_ALONG: [number, number] = [-600, 320]
const YARD_MARGIN_M = 6

export interface StationSplineLike {
  sampleLocal(s: number): { worldPos: THREE.Vector3; tangent: THREE.Vector3; flatLeft: THREE.Vector3 }
  readonly originOffset: THREE.Vector3
}

export interface StationSurfaceLike {
  sampleTerrainHeight(wx: number, wz: number): number
  sampleGridTriangleHeight(wx: number, wz: number, gridStep: number): { y: number }
  evaluateWorldSurface(wx: number, wz: number): { nearestS: number; lateralM: number }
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
  buildMs: number
  /** Slowest single build slice on the main thread (milliseconds). */
  worstStepMs: number
  reveal: number
  rings: Record<RingId | 'roads', StationKitRingStat>
  error?: string
}

export interface StationSurroundingsDiagnostics {
  rings: Record<RingId, boolean>
  stations: StationKitDiagnostics[]
}

export interface StationLayoutExport {
  id: string
  /** Scene placements turned back into the straight track-local frame of the stop (the frame of osm/<id>.json). */
  placements: { ring: RingId; index: number; heightM: number; local: [number, number][] }[]
}

/** Track-local exclusion for one station: the main line plus the StationBuilder yard, platforms and house. */
export function stationExclusion(stationId: string, stopS: number): KitExclusion {
  const st = GLOBAL_STATIONS[getStationIndexById(stationId) - 1]
  const yard = computeStationYardLayout(st.stationTier, getStationPlatformSideAtS(stopS) as 1 | -1)
  const left0 = Math.min(yard.yardMinX, yard.houseLocalX - 12) - YARD_MARGIN_M
  const left1 = Math.max(yard.yardMaxX, yard.houseLocalX + 12) + YARD_MARGIN_M
  return { trackMinLeft: TRACK_MIN_LEFT, trackMaxLeft: TRACK_MAX_LEFT, boxes: [{ along0: YARD_ALONG[0], along1: YARD_ALONG[1], left0, left1 }] }
}

/** Placer for a kit anchored at the stop's world position (geometry is built relative to it). */
export function makePlacer(spline: StationSplineLike, surface: StationSurfaceLike, stopS: number, anchor: THREE.Vector3): KitPlacer {
  const smp = spline.sampleLocal(stopS)
  const fl = Math.hypot(smp.tangent.x, smp.tangent.z) || 1
  return {
    fx: smp.tangent.x / fl,
    fz: smp.tangent.z / fl,
    lx: smp.flatLeft.x,
    lz: smp.flatLeft.z,
    track(x: number, z: number): [number, number] {
      const w = surface.evaluateWorldSurface(x + anchor.x, z + anchor.z)
      return [alongFromStop(w.nearestS, stopS), -w.lateralM]
    },
    ground(x: number, z: number) {
      const wx = x + anchor.x
      const wz = z + anchor.z
      const mid = surface.sampleTerrainHeight(wx, wz)
      const t1 = surface.sampleGridTriangleHeight(wx, wz, RING1_GRID_STEP_M).y
      const t2 = surface.sampleGridTriangleHeight(wx, wz, RING2_GRID_STEP_M).y
      return { low: Math.min(mid, t1, t2) - anchor.y, mid: mid - anchor.y, high: Math.max(mid, t1, t2) - anchor.y }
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
  buildMs: number
  worstStepMs: number
  anchor: THREE.Vector3
  job: Generator<void, void, void> | null
  group: THREE.Group
  ringMeshes: Record<RingId | 'roads', THREE.Mesh[]>
  ringStats: Record<RingId | 'roads', StationKitRingStat>
  placements: KitPlacement[]
  releasing: boolean
  error?: string
  aborted: boolean
}

function emptyStats(): Record<RingId | 'roads', StationKitRingStat> {
  return { A: { triangles: 0, meshes: 0, buildings: 0 }, B: { triangles: 0, meshes: 0, buildings: 0 }, C: { triangles: 0, meshes: 0, buildings: 0 }, D: { triangles: 0, meshes: 0, buildings: 0 }, roads: { triangles: 0, meshes: 0, buildings: 0 } }
}

/**
 * Real surroundings of kit stations (rings A–D of docs/landscape/stations). Fetches `public/stations/<id>.json`
 * when the train is within STATION_KIT_LOAD_M of the stop, builds the geometry a few milliseconds per frame,
 * compiles it off the frame, then fades it in; frees it beyond STATION_KIT_RELEASE_M.
 */
export class StationSurroundingsSystem {
  public readonly group = new THREE.Group()
  private readonly mats: StationKitMaterials
  private kit: ActiveKit | null = null
  private reveal = 0
  private readonly ringOn: Record<RingId, boolean> = { A: true, B: true, C: true, D: true }

  constructor(
    private readonly spline: StationSplineLike,
    private readonly surface: StationSurfaceLike,
    uniforms: { uDaylight: Node; uWetness: Node; uSnowCover: Node },
    private readonly compile: ((obj: THREE.Object3D) => Promise<void>) | null = null,
    private readonly fetchKit: (url: string) => Promise<string> = (url) => fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
  ) {
    this.group.name = 'StationSurroundings'
    this.mats = createStationKitMaterials(uniforms.uDaylight, uniforms.uWetness, uniforms.uSnowCover)
  }

  update(trainS: number, dt: number): void {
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
    }
  }

  setRingVisible(flags: Partial<Record<RingId, boolean>>): void {
    for (const r of RING_IDS) if (typeof flags[r] === 'boolean') this.ringOn[r] = flags[r]!
    this.applyRingVisibility()
  }

  getDiagnostics(): StationSurroundingsDiagnostics {
    const k = this.kit
    return {
      rings: { ...this.ringOn },
      stations: k
        ? [{ id: k.id, state: k.state, stopS: k.stopS, bytes: k.bytes, fetchMs: Math.round(k.fetchMs), buildMs: Math.round(k.buildMs), worstStepMs: Math.round(k.worstStepMs * 10) / 10, reveal: Math.round(this.reveal * 100) / 100, rings: JSON.parse(JSON.stringify(k.ringStats)), ...(k.error ? { error: k.error } : {}) }]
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
        return { ring: p.ring, index: p.index, heightM: p.heightM, local }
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
      buildMs: 0,
      worstStepMs: 0,
      anchor: smp.worldPos.clone(),
      job: null,
      group,
      ringMeshes: { A: [], B: [], C: [], D: [], roads: [] },
      ringStats: emptyStats(),
      placements: [],
      releasing: false,
      aborted: false
    }
    this.kit = kit
    this.reveal = 0
    this.fetchKit(withAssetVersion(`/stations/${id}.json`)).then(
      (text) => {
        if (kit.aborted) return
        kit.bytes = text.length
        kit.fetchMs = performance.now() - kit.fetchStart
        kit.data = JSON.parse(text) as StationKitData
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
    const accs: Record<RingId | 'roads', Acc[]> = { A: [], B: [], C: [], D: [], roads: [] }
    const a = newAcc()
    yield* buildRingA(data, placer, ex, a, kit.placements, { stationBuilding: true })
    accs.A.push(a)
    const paved = newAcc()
    yield* buildGround(placer, ex, paved, ROAD_MAX_DIST_M)
    yield* buildRoads(data, placer, ex, paved, ROAD_MAX_DIST_M)
    accs.roads.push(paved)
    const bChunks = new Map<string, Acc>()
    yield* buildRingB(data, placer, ex, RING_B_CHUNK_M, bChunks, kit.placements)
    accs.B.push(...bChunks.values())
    const c = newAcc()
    yield* buildRingC(data, placer, ex, c, kit.placements)
    accs.C.push(c)
    const d = newAcc()
    yield* buildRingD(data, placer, ex, d, kit.placements)
    accs.D.push(d)
    for (const ring of [...RING_IDS, 'roads'] as const) {
      for (const acc of accs[ring]) {
        if (acc.idx.length === 0) continue
        const mesh = new THREE.Mesh(accToGeometry(acc), ring === 'roads' ? this.mats.road : this.mats.facade)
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
    while (performance.now() - t0 < BUILD_BUDGET_MS) {
      if (kit.job!.next().done) {
        done = true
        break
      }
    }
    const spent = performance.now() - t0
    kit.buildMs += spent
    kit.worstStepMs = Math.max(kit.worstStepMs, spent)
    if (!done) return
    kit.job = null
    kit.data = null
    this.applyRingVisibility()
    if (!this.compile) {
      this.finish(kit)
      return
    }
    kit.state = 'compiling'
    this.compile(kit.group).then(
      () => this.finish(kit),
      () => this.finish(kit)
    )
  }

  private finish(kit: ActiveKit): void {
    if (kit.aborted) return
    kit.state = 'ready'
    this.group.add(kit.group)
    const o = this.spline.originOffset
    kit.group.position.set(kit.anchor.x - o.x, kit.anchor.y - o.y, kit.anchor.z - o.z)
  }

  private applyRingVisibility(): void {
    const k = this.kit
    if (!k) return
    for (const r of RING_IDS) for (const m of k.ringMeshes[r]) m.visible = this.ringOn[r]
    for (const m of k.ringMeshes.roads) m.visible = this.ringOn.A
  }

  private free(): void {
    const k = this.kit
    if (!k) return
    k.aborted = true
    for (const list of Object.values(k.ringMeshes)) for (const m of list) m.geometry.dispose()
    k.group.removeFromParent()
    this.kit = null
    this.reveal = 0
    this.mats.uReveal.value = 0
  }
}
