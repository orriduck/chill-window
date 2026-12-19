import { GLOBAL_LOOP_LENGTH_M } from '../GlobalRailNetwork'
import { STATION_KIT_RELEASE_M, activeStationKitIds, stationKitStops, type StationKitTerrain } from './stationKits'

/** One file of a station pack (tools/station-packs/bake.mjs). */
export interface StationPackFile {
  file: string
  bytes: number
  hash: string
  n?: number
  cellM?: number
}

export interface StationPackEntry {
  id: string
  name: string
  lon: number
  lat: number
  routeKm: number
  path: string
  hash: string
  bytes: number
  files: { kit: StationPackFile; terrain?: StationPackFile; track?: StationPackFile }
}

export interface StationPackIndex {
  v: number
  shared: unknown[]
  packs: StationPackEntry[]
}

/**
 * Rings by route distance to the stop. Prefetch: the kit bytes download in the background when the stop is this far
 * ahead or nearer. Ready: StationSurroundings parses and builds the kit inside STATION_KIT_LOAD_M (the per-frame
 * build budget and scene-pass compile). Evict: once the stop is more than STATION_KIT_RELEASE_M behind, the GPU kit
 * is freed and the held bytes are dropped.
 */
export const PACK_PREFETCH_AHEAD_M = 60_000
export const PACK_KEEP_BEHIND_M = STATION_KIT_RELEASE_M
/** The rings are re-checked after the train moved this far. */
const RING_CHECK_STEP_M = 250
const CACHE_NAME = 'chill-window-packs-v1'

type PackState = 'idle' | 'fetching' | 'held' | 'error'

interface PackSlot {
  entry: StationPackEntry
  state: PackState
  text: Promise<string> | null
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
  packs: {
    id: string
    state: PackState
    fetches: number
    cacheHits: number
    bytes: number
    fetchMs: number
    reason: 'prefetch' | 'demand' | null
    requestedAheadM: number | null
    heldAheadM: number | null
    error?: string
  }[]
}

const forward = (from: number, to: number): number => (((to - from) % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M

/**
 * Reads public/packs/index.json once, then streams station packs by route distance (see the rings above). Pack files
 * are content-hashed, so a copy in Cache Storage is always current and a second visit downloads nothing.
 */
export class StationPackLoader {
  private index: StationPackIndex | null = null
  private readonly slots = new Map<string, PackSlot>()
  private lastCheckS = Number.NaN
  private trainS = Number.NaN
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
    for (const entry of this.index.packs) this.slots.set(entry.id, { entry, state: 'idle', text: null, fetches: 0, cacheHits: 0, lastBytes: 0, lastFetchMs: 0, requestedAheadM: null, heldAheadM: null, reason: null })
    void this.pruneCache()
  }

  entry(id: string): StationPackEntry | null {
    return this.slots.get(id)?.entry ?? null
  }

  /** Call every frame with the train's route distance; cheap until the train has moved RING_CHECK_STEP_M. */
  update(trainS: number): void {
    if (!this.index || !Number.isFinite(trainS)) return
    this.trainS = trainS
    if (Math.abs(trainS - this.lastCheckS) < RING_CHECK_STEP_M) return
    this.lastCheckS = trainS
    for (const { id, stopS } of stationKitStops()) {
      const slot = this.slots.get(id)
      if (!slot) continue
      const ahead = forward(trainS, stopS)
      const behind = forward(stopS, trainS)
      const wanted = ahead <= PACK_PREFETCH_AHEAD_M || behind <= PACK_KEEP_BEHIND_M
      if (wanted && slot.state === 'idle') void this.loadKit(slot, 'prefetch').catch(() => {})
      else if (!wanted && slot.state === 'held') this.evict(slot)
    }
  }

  /** The kit JSON text: the prefetched copy when there is one, otherwise fetched now. */
  kitText(id: string): Promise<string> {
    const slot = this.slots.get(id)
    if (!slot) return Promise.reject(new Error(`no station pack for ${id}`))
    return slot.text ?? this.loadKit(slot, 'demand')
  }

  /** The real terrain grid of a pack, or null when the pack has none. */
  async terrain(id: string): Promise<StationKitTerrain | null> {
    const entry = this.entry(id)
    const f = entry?.files.terrain
    if (!entry || !f || !f.n || !f.cellM) return null
    const res = await this.get(this.url(entry, f))
    return { cellM: f.cellM, n: f.n, h: new Int16Array(await res.arrayBuffer()) }
  }

  diagnostics(): StationPackDiagnostics {
    const ids = new Set(activeStationKitIds())
    return {
      indexLoaded: this.index !== null,
      packs: [...this.slots.values()]
        .filter((s) => ids.has(s.entry.id))
        .map((s) => ({
          id: s.entry.id,
          state: s.state,
          fetches: s.fetches,
          cacheHits: s.cacheHits,
          bytes: s.lastBytes,
          fetchMs: Math.round(s.lastFetchMs),
          reason: s.reason,
          requestedAheadM: s.requestedAheadM,
          heldAheadM: s.heldAheadM,
          ...(s.error ? { error: s.error } : {})
        }))
    }
  }

  private aheadOf(id: string): number | null {
    const stop = stationKitStops().find((k) => k.id === id)
    return stop && Number.isFinite(this.trainS) ? Math.round(forward(this.trainS, stop.stopS)) : null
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
    const res = await this.fetchFn(url)
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
    if (cache) await cache.put(url, res.clone()).catch(() => {})
    return res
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
