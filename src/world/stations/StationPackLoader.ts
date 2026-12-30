import type { RealTrackLine } from '../../generated/realTrack'
import { GLOBAL_LOOP_LENGTH_M } from '../GlobalRailNetwork'
import { decodeRealTrackBin, setRealTrackLine } from '../realTrack'
import type { RoadSplatAsset, RoadSplatMeta } from './roadSplat'
import { makeLevelGround, type LevelsMeta } from './levelGround'
import { makeTrackside, type TracksideJson } from './trackside'
import { STATION_KIT_RELEASE_M, activeStationKitIds, setStationKitTerrain, stationKitStops, type StationKitTerrain } from './stationKits'

/** One file of a station pack (tools/station-packs/bake.mjs). */
export interface StationPackFile {
  file: string
  bytes: number
  hash: string
  n?: number
  cellM?: number
  trackDatum?: boolean
  trackside?: TracksideJson
  levels?: LevelsMeta
  terminus?: boolean
  inbound?: number
  outbound?: number
  w?: number
  h?: number
  minA?: number
  maxA?: number
  minL?: number
  maxL?: number
}

export interface StationPackEntry {
  /** Actual baked soffits supporting station-yard contact wires. */
  yardCeilings?: readonly (readonly number[])[]
  id: string
  name: string
  lon: number
  lat: number
  routeKm: number
  path: string
  hash: string
  bytes: number
  files: { scene?: StationPackFile; roads?: StationPackFile; hero?: StationPackFile; landmarks?: StationPackFile; corridor?: StationPackFile; kit: StationPackFile; terrain?: StationPackFile; track?: StationPackFile }
}

export interface StationPackIndex {
  v: number
  shared: unknown[]
  packs: StationPackEntry[]
}

/**
 * Rings by route distance and ETA to the stop. Prefetch: kit, terrain.bin and track.bin download in the background
 * when the stop is within `max(PACK_PREFETCH_AHEAD_M, speedMs * PACK_PREFETCH_ETA_SECONDS)` (capped at
 * PACK_PREFETCH_MAX_AHEAD_M). Ready: StationSurroundings parses and builds the kit inside STATION_KIT_LOAD_M.
 * Evict: once the stop is more than STATION_KIT_RELEASE_M behind, the GPU kit is freed and held bytes, streamed
 * terrain and real-track lines are dropped.
 */
export const PACK_PREFETCH_AHEAD_M = 60_000
/** Lead time (seconds) for ETA-based prefetch on faster trains (e.g. 1200 s = 20 min -> 100 km at 300 km/h). */
export const PACK_PREFETCH_ETA_SECONDS = 1_200
/** Upper cap on the ETA prefetch horizon so extreme speeds never fetch the whole loop. */
export const PACK_PREFETCH_MAX_AHEAD_M = 250_000
export const PACK_KEEP_BEHIND_M = STATION_KIT_RELEASE_M
/** The rings are re-checked after the train moved (or the ETA prefetch horizon grew) by this much. */
const RING_CHECK_STEP_M = 250
const CACHE_NAME = 'chill-window-packs-v1'

/** Effective prefetch distance ahead of the train for its current speed (metres). */
export function prefetchAheadForSpeed(speedMs = 0): number {
  const safeSpeed = Number.isFinite(speedMs) && speedMs > 0 ? speedMs : 0
  return Math.min(PACK_PREFETCH_MAX_AHEAD_M, Math.max(PACK_PREFETCH_AHEAD_M, Math.round(safeSpeed * PACK_PREFETCH_ETA_SECONDS)))
}

type PackState = 'idle' | 'fetching' | 'held' | 'error'

interface PackSlot {
  entry: StationPackEntry
  state: PackState
  text: Promise<string> | null
  scenePromise: Promise<ArrayBuffer | null> | null
  sceneLoaded: boolean
  roadsPromise: Promise<RoadSplatAsset | null> | null
  roadsLoaded: boolean
  heroPromise: Promise<ArrayBuffer | null> | null
  heroLoaded: boolean
  landmarksPromise: Promise<ArrayBuffer | null> | null
  landmarksLoaded: boolean
  terrainPromise: Promise<StationKitTerrain | null> | null
  terrainLoaded: boolean
  trackPromise: Promise<RealTrackLine | null> | null
  trackLoaded: boolean
  fetches: number
  cacheHits: number
  lastBytes: number
  lastFetchMs: number
  requestedAheadM: number | null
  heldAheadM: number | null
  reason: 'prefetch' | 'demand' | null
  error?: string
}

export interface StationPackDiagnostics {
  indexLoaded: boolean
  prefetchAheadM: number
  packs: {
    id: string
    state: PackState
    sceneLoaded: boolean
    roadsLoaded: boolean
    heroLoaded: boolean
    trackLoaded: boolean
    terrainLoaded: boolean
    fetches: number
    cacheHits: number
    bytes: number
    fetchMs: number
    reason: 'prefetch' | 'demand' | null
    requestedAheadM: number | null
    heldAheadM: number | null
    etaSeconds: number | null
    error?: string
  }[]
}

const forward = (from: number, to: number): number => (((to - from) % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M

/**
 * Reads public/packs/index.json once, then streams station packs (kit, terrain.bin, track.bin) by route distance.
 * Pack files are content-hashed, so a copy in Cache Storage is always current and a second visit downloads nothing.
 */
export class StationPackLoader {
  private index: StationPackIndex | null = null
  private readonly slots = new Map<string, PackSlot>()
  private readonly inFlight = new Map<string, Promise<Response>>()
  private lastCheckS = Number.NaN
  private lastHeading: 1 | -1 = 1
  private lastPrefetchAheadM = PACK_PREFETCH_AHEAD_M
  private trainS = Number.NaN
  private trainSpeedMs = 0
  private cache: Promise<Cache | null> | null = null

  constructor(
    private readonly fetchFn: typeof fetch = (input, init) => fetch(input, init),
    private readonly cacheStorage: CacheStorage | null = typeof caches !== 'undefined' ? caches : null,
    private readonly base = '/packs/'
  ) {}

  async init(): Promise<void> {
    const res = await this.fetchFn(`${this.base}index.json`, { cache: 'no-cache' })
    if (!res.ok) throw new Error(`station pack index: HTTP ${res.status}`)
    this.index = (await res.json()) as StationPackIndex
    for (const entry of this.index.packs) {
      // An outdated index must never attach a through station to track 4.
      if (entry.id === 'boston-south' && (entry.files.hero?.file !== 'boston-terminal.glb' ||
          entry.files.scene?.file !== 'boston-district.glb' || entry.files.corridor?.file !== 'boston-corridor.glb')) continue
      this.slots.set(entry.id, {
        entry,
        state: 'idle',
        text: null,
        scenePromise: null,
        sceneLoaded: false,
        roadsPromise: null,
        roadsLoaded: false,
        heroPromise: null,
        heroLoaded: false,
        landmarksPromise: null,
        landmarksLoaded: false,
        terrainPromise: null,
        terrainLoaded: false,
        trackPromise: null,
        trackLoaded: false,
        fetches: 0,
        cacheHits: 0,
        lastBytes: 0,
        lastFetchMs: 0,
        requestedAheadM: null,
        heldAheadM: null,
        reason: null
      })
    }
    void this.pruneCache()
  }

  entry(id: string): StationPackEntry | null {
    return this.slots.get(id)?.entry ?? null
  }

  /** Puts every file of a pack in the browser cache. Nothing stays in memory. */
  downloads(id: string): Promise<unknown>[] {
    const entry = this.entry(id)
    return entry ? Object.values(entry.files).map((f) => this.get(this.url(entry, f)).then((res) => res.arrayBuffer())) : []
  }

  /** Call every frame with the train's route distance and speed (m/s); cheap until the train moved RING_CHECK_STEP_M. */
  update(trainS: number, speedMs = 0, heading: 1 | -1 = 1): void {
    if (!this.index || !Number.isFinite(trainS)) return
    this.trainS = trainS
    this.trainSpeedMs = Number.isFinite(speedMs) && speedMs > 0 ? speedMs : 0
    const aheadM = prefetchAheadForSpeed(this.trainSpeedMs)
    if (Math.abs(trainS - this.lastCheckS) < RING_CHECK_STEP_M && Math.abs(aheadM - this.lastPrefetchAheadM) < RING_CHECK_STEP_M && heading === this.lastHeading) return
    this.lastHeading = heading
    this.lastCheckS = trainS
    this.lastPrefetchAheadM = aheadM
    for (const { id, stopS } of stationKitStops()) {
      const slot = this.slots.get(id)
      if (!slot) continue
      const ahead = heading > 0 ? forward(trainS, stopS) : forward(stopS, trainS)
      const behind = heading > 0 ? forward(stopS, trainS) : forward(trainS, stopS)
      const wanted = ahead <= aheadM || behind <= PACK_KEEP_BEHIND_M
      if (wanted) {
        if (slot.state === 'idle') void this.loadKit(slot, 'prefetch').catch(() => {})
        // Global trains stop at Providence. Only demand the Boston scene on the NEC service.
        if (id !== 'boston-south') {
          if (!slot.scenePromise && slot.entry.files.scene) void this.loadScene(slot).catch(() => {})
          if (!slot.heroPromise && slot.entry.files.hero) void this.loadHero(slot).catch(() => {})
          if (!slot.landmarksPromise && slot.entry.files.landmarks) void this.loadLandmarks(slot).catch(() => {})
        }
        if (!slot.roadsPromise && slot.entry.files.roads) void this.loadRoads(slot).catch(() => {})
        if (!slot.trackPromise && slot.entry.files.track) void this.loadTrack(slot).catch(() => {})
        if (!slot.terrainPromise && slot.entry.files.terrain) void this.loadTerrain(slot).catch(() => {})
      } else if (slot.state === 'held' || slot.sceneLoaded || slot.roadsLoaded || slot.heroLoaded || slot.landmarksLoaded || slot.trackLoaded || slot.terrainLoaded) {
        this.evict(slot)
      }
    }
  }

  /**
   * Ensures `track.bin` and `terrain.bin` are loaded and registered for every active kit station inside the streaming
   * window around `trainS` (used at boot and on station jumps so only nearby stations download).
   */
  async ensureWindow(trainS: number, speedMs = 0): Promise<void> {
    if (!this.index || !Number.isFinite(trainS)) return
    this.trainS = trainS
    this.trainSpeedMs = Number.isFinite(speedMs) && speedMs > 0 ? speedMs : 0
    const aheadM = prefetchAheadForSpeed(this.trainSpeedMs)
    this.lastCheckS = trainS
    this.lastPrefetchAheadM = aheadM
    const pending: Promise<unknown>[] = []
    for (const { id, stopS } of stationKitStops()) {
      const slot = this.slots.get(id)
      if (!slot) continue
      const ahead = forward(trainS, stopS)
      const behind = forward(stopS, trainS)
      const wanted = ahead <= aheadM || behind <= PACK_KEEP_BEHIND_M
      if (wanted) {
        pending.push(this.ensurePrereqs(id))
      } else if (slot.state === 'held' || slot.sceneLoaded || slot.roadsLoaded || slot.heroLoaded || slot.landmarksLoaded || slot.trackLoaded || slot.terrainLoaded) {
        this.evict(slot)
      }
    }
    await Promise.all(pending)
  }

  /** Ensures `track.bin` and `terrain.bin` for one station are fetched and registered. */
  async ensurePrereqs(id: string): Promise<void> {
    const slot = this.slots.get(id)
    if (!slot) return
    await Promise.all([
      slot.entry.files.track ? this.loadTrack(slot).catch(() => null) : Promise.resolve(null),
      slot.entry.files.terrain ? this.loadTerrain(slot).catch(() => null) : Promise.resolve(null)
    ])
  }

  /** The kit JSON text: the prefetched copy when there is one, otherwise fetched now. */
  kitText(id: string): Promise<string> {
    const slot = this.slots.get(id)
    if (!slot) return Promise.reject(new Error(`no station pack for ${id}`))
    return slot.text ?? this.loadKit(slot, 'demand')
  }

  /** The baked meshopt + GPU-instanced glTF binary (`scene.glb`), or null when the pack has none. */
  kitScene(id: string): Promise<ArrayBuffer | null> {
    const slot = this.slots.get(id)
    if (!slot || !slot.entry.files.scene) return Promise.resolve(null)
    return this.loadScene(slot)
  }

  /** The baked corridor Road-Splat SDF PNG (`roads.png`) + track-local bbox metadata, or null when absent. */
  kitRoadSplat(id: string): Promise<RoadSplatAsset | null> {
    const slot = this.slots.get(id)
    if (!slot || !slot.entry.files.roads) return Promise.resolve(null)
    return this.loadRoads(slot)
  }

  /** The sculpted Tier 1 hero station glTF binary (`hero-station.glb`), or null when the pack has none. */
  kitHero(id: string): Promise<ArrayBuffer | null> {
    const slot = this.slots.get(id)
    if (!slot || !slot.entry.files.hero) return Promise.resolve(null)
    return this.loadHero(slot)
  }

  /** Dedicated sculpted station-area landmark glTF binary (`landmarks.glb`), or null when absent. */
  kitLandmarks(id: string): Promise<ArrayBuffer | null> {
    const slot = this.slots.get(id)
    if (!slot || !slot.entry.files.landmarks) return Promise.resolve(null)
    return this.loadLandmarks(slot)
  }

  async kitCorridor(id: string): Promise<ArrayBuffer | null> {
    const slot = this.slots.get(id)
    const file = slot?.entry.files.corridor
    if (!slot || !file) return null
    return (await this.get(this.url(slot.entry, file), slot)).arrayBuffer()
  }

  /** The real terrain grid of a pack, or null when the pack has none. */
  async terrain(id: string): Promise<StationKitTerrain | null> {
    const slot = this.slots.get(id)
    if (!slot || !slot.entry.files.terrain) return null
    return this.loadTerrain(slot)
  }

  /** The real-track curvature table of a pack, or null when the pack has none. */
  async track(id: string): Promise<RealTrackLine | null> {
    const slot = this.slots.get(id)
    if (!slot || !slot.entry.files.track) return null
    return this.loadTrack(slot)
  }

  diagnostics(): StationPackDiagnostics {
    const ids = new Set(activeStationKitIds())
    return {
      indexLoaded: this.index !== null,
      prefetchAheadM: this.lastPrefetchAheadM,
      packs: [...this.slots.values()]
        .filter((s) => ids.has(s.entry.id))
        .map((s) => {
          const ahead = this.aheadOf(s.entry.id)
          const etaSeconds = ahead !== null && this.trainSpeedMs > 0.5 ? Math.round(ahead / this.trainSpeedMs) : null
          return {
            id: s.entry.id,
            state: s.state,
            sceneLoaded: s.sceneLoaded,
            roadsLoaded: s.roadsLoaded,
            heroLoaded: s.heroLoaded,
            trackLoaded: s.trackLoaded,
            terrainLoaded: s.terrainLoaded,
            fetches: s.fetches,
            cacheHits: s.cacheHits,
            bytes: s.lastBytes,
            fetchMs: Math.round(s.lastFetchMs),
            reason: s.reason,
            requestedAheadM: s.requestedAheadM,
            heldAheadM: s.heldAheadM,
            etaSeconds,
            ...(s.error ? { error: s.error } : {})
          }
        })
    }
  }

  private aheadOf(id: string): number | null {
    const stop = stationKitStops().find((k) => k.id === id)
    return stop && Number.isFinite(this.trainS) ? Math.round(forward(this.trainS, stop.stopS)) : null
  }

  private loadScene(slot: PackSlot): Promise<ArrayBuffer | null> {
    if (slot.scenePromise) return slot.scenePromise
    const f = slot.entry.files.scene
    if (!f) return Promise.resolve(null)
    const p = this.get(this.url(slot.entry, f), slot)
      .then((res) => res.arrayBuffer())
      .then((buf) => {
        if (slot.scenePromise === p) slot.sceneLoaded = true
        return buf
      })
      .catch((err: unknown) => {
        if (slot.scenePromise === p) slot.scenePromise = null
        throw err
      })
    slot.scenePromise = p
    return p
  }

  private loadRoads(slot: PackSlot): Promise<RoadSplatAsset | null> {
    if (slot.roadsPromise) return slot.roadsPromise
    const f = slot.entry.files.roads
    if (
      !f ||
      typeof f.w !== 'number' ||
      typeof f.h !== 'number' ||
      typeof f.minA !== 'number' ||
      typeof f.maxA !== 'number' ||
      typeof f.minL !== 'number' ||
      typeof f.maxL !== 'number'
    ) {
      return Promise.resolve(null)
    }
    const meta: RoadSplatMeta = { w: f.w, h: f.h, minA: f.minA, maxA: f.maxA, minL: f.minL, maxL: f.maxL }
    const p = this.get(this.url(slot.entry, f), slot)
      .then((res) => res.arrayBuffer())
      .then((bytes) => {
        if (slot.roadsPromise === p) slot.roadsLoaded = true
        return { bytes, meta }
      })
      .catch((err: unknown) => {
        if (slot.roadsPromise === p) slot.roadsPromise = null
        throw err
      })
    slot.roadsPromise = p
    return p
  }

  private loadHero(slot: PackSlot): Promise<ArrayBuffer | null> {
    if (slot.heroPromise) return slot.heroPromise
    const f = slot.entry.files.hero
    if (!f) return Promise.resolve(null)
    const p = this.get(this.url(slot.entry, f), slot)
      .then((res) => res.arrayBuffer())
      .then((buf) => {
        if (slot.heroPromise === p) slot.heroLoaded = true
        return buf
      })
      .catch((err: unknown) => {
        if (slot.heroPromise === p) slot.heroPromise = null
        throw err
      })
    slot.heroPromise = p
    return p
  }

  private loadLandmarks(slot: PackSlot): Promise<ArrayBuffer | null> {
    if (slot.landmarksPromise) return slot.landmarksPromise
    const f = slot.entry.files.landmarks
    if (!f) return Promise.resolve(null)
    const p = this.get(this.url(slot.entry, f), slot)
      .then((res) => res.arrayBuffer())
      .then((buf) => {
        if (slot.landmarksPromise === p) slot.landmarksLoaded = true
        return buf
      })
      .catch((err: unknown) => {
        if (slot.landmarksPromise === p) slot.landmarksPromise = null
        throw err
      })
    slot.landmarksPromise = p
    return p
  }

  private loadTerrain(slot: PackSlot): Promise<StationKitTerrain | null> {
    if (slot.terrainPromise) return slot.terrainPromise
    const f = slot.entry.files.terrain
    if (!f || !f.n || !f.cellM) return Promise.resolve(null)
    const n = f.n
    const cellM = f.cellM
    const p = this.get(this.url(slot.entry, f), slot)
      .then((res) => res.arrayBuffer())
      .then((buf) => {
        const levelBytes = f.levels ? f.levels.rows * f.levels.columns : 0
        const expected = n * n * 2, tracksideEnd = buf.byteLength - levelBytes
        if (f.trackside ? tracksideEnd <= expected : tracksideEnd !== expected) throw new Error(`terrain.bin is ${buf.byteLength} bytes, expected ${expected}`)
        const terrain: StationKitTerrain = {
          cellM, n, h: new Int16Array(buf, 0, n * n),
          ...(f.trackDatum ? { trackDatum: true } : {}),
          ...(f.trackside ? { trackside: makeTrackside(f.trackside, new Int8Array(buf, expected, tracksideEnd - expected)) } : {}),
          ...(f.levels ? { levels: makeLevelGround(f.levels, new Int8Array(buf, tracksideEnd)) } : {})
        }
        if (slot.terrainPromise === p) {
          slot.terrainLoaded = true
          setStationKitTerrain(slot.entry.id, terrain)
        }
        return terrain
      })
      .catch((err: unknown) => {
        if (slot.terrainPromise === p) slot.terrainPromise = null
        throw err
      })
    slot.terrainPromise = p
    return p
  }

  private loadTrack(slot: PackSlot): Promise<RealTrackLine | null> {
    if (slot.trackPromise) return slot.trackPromise
    const f = slot.entry.files.track
    if (!f || typeof f.inbound !== 'number' || typeof f.outbound !== 'number') return Promise.resolve(null)
    const meta = { terminus: Boolean(f.terminus), inbound: f.inbound, outbound: f.outbound }
    const p = this.get(this.url(slot.entry, f), slot)
      .then((res) => res.arrayBuffer())
      .then((buf) => {
        const line = decodeRealTrackBin(buf, meta)
        if (slot.trackPromise === p) {
          slot.trackLoaded = true
          setRealTrackLine(slot.entry.id, line)
        }
        return line
      })
      .catch((err: unknown) => {
        if (slot.trackPromise === p) slot.trackPromise = null
        throw err
      })
    slot.trackPromise = p
    return p
  }

  private loadKit(slot: PackSlot, reason: 'prefetch' | 'demand'): Promise<string> {
    const t0 = performance.now()
    slot.state = 'fetching'
    slot.reason = reason
    slot.requestedAheadM = this.aheadOf(slot.entry.id)
    const text = this.get(this.url(slot.entry, slot.entry.files.kit), slot).then((res) => res.text())
    slot.text = text
    text.then(
      (t) => {
        if (slot.text !== text) return
        slot.state = 'held'
        slot.lastBytes = t.length
        slot.lastFetchMs = performance.now() - t0
        slot.heldAheadM = this.aheadOf(slot.entry.id)
        delete slot.error
      },
      (err: unknown) => {
        if (slot.text !== text) return
        slot.state = 'error'
        slot.text = null
        slot.error = err instanceof Error ? err.message : String(err)
      }
    )
    return text
  }

  private evict(slot: PackSlot): void {
    slot.state = 'idle'
    slot.text = null
    slot.scenePromise = null
    slot.sceneLoaded = false
    slot.roadsPromise = null
    slot.roadsLoaded = false
    slot.heroPromise = null
    slot.heroLoaded = false
    slot.landmarksPromise = null
    slot.landmarksLoaded = false
    slot.terrainPromise = null
    if (slot.terrainLoaded) {
      slot.terrainLoaded = false
      setStationKitTerrain(slot.entry.id, null)
    }
    slot.trackPromise = null
    if (slot.trackLoaded) {
      slot.trackLoaded = false
      setRealTrackLine(slot.entry.id, null)
    }
  }

  private url(entry: StationPackEntry, f: StationPackFile): string {
    return `${this.base}${entry.path}${f.file}`
  }

  private openCache(): Promise<Cache | null> {
    this.cache ??= this.cacheStorage ? this.cacheStorage.open(CACHE_NAME).catch(() => null) : Promise.resolve(null)
    return this.cache
  }

  private async get(url: string, slot?: PackSlot): Promise<Response> {
    const cache = await this.openCache()
    const hit = cache ? await cache.match(url).catch(() => undefined) : undefined
    if (hit) {
      if (slot) slot.cacheHits++
      return hit
    }
    if (slot) slot.fetches++
    let pending = this.inFlight.get(url)
    if (!pending) {
      pending = this.fetchFn(url).then(async (res) => {
        if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
        if (cache) await cache.put(url, res.clone()).catch(() => {})
        return res
      })
      this.inFlight.set(url, pending)
      const forget = () => void this.inFlight.delete(url)
      pending.then(forget, forget)
    }
    return (await pending).clone()
  }

  /** Drops cached files of packs no longer in the index (an older bake). */
  private async pruneCache(): Promise<void> {
    const cache = await this.openCache()
    if (!cache || !this.index) return
    const live = new Set<string>()
    for (const p of this.index.packs) for (const f of Object.values(p.files)) if (f) live.add(this.url(p, f))
    for (const req of await cache.keys().catch(() => [] as readonly Request[])) {
      if (!live.has(new URL(req.url).pathname)) await cache.delete(req).catch(() => false)
    }
  }
}
