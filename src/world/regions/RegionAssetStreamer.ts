import { ASSET_HASHES } from '../../generated/assetHashes'
import { withAssetVersion } from '../../core/assetVersion'
import { GLOBAL_LEGS, GLOBAL_STATIONS, getLegAtDistance } from '../GlobalRailNetwork'
import { horizonBandPaths, horizonBandsOf } from './HorizonCatalog'
import { REGION_REGISTRY } from './RegionRegistry'
import type { RegionId } from './RegionSpec'

export const REGION_ASSET_ROOTS = ['/models/regions/', '/textures/regions/'] as const
export const SHARED_REGION_KIT = 'shared'
export const REGION_PRELOAD_AHEAD_M = 40_000
export const REGION_KEEP_BEHIND_M = 15_000
const UPDATE_STEP_M = 500

export interface RegionAssetBackend {
  load: (url: string) => Promise<unknown>
  release: (url: string) => void
}

export interface RegionAssetStats {
  wantedRegions: RegionId[]
  readyRegions: RegionId[]
  loadedUrls: number
  pendingUrls: number
  failedUrls: string[]
}

function assetPathsUnder(dir: string, hashes: Readonly<Record<string, string>>): string[] {
  return REGION_ASSET_ROOTS.flatMap((root) => Object.keys(hashes).filter((p) => p.startsWith(`${root}${dir}/`))).sort()
}

/** Horizon band textures (HorizonCatalog) a region shows, limited to files that ship. */
export function horizonAssetPaths(id: RegionId, hashes: Readonly<Record<string, string>> = ASSET_HASHES): string[] {
  return horizonBandsOf(id)
    .flatMap((b) => {
      const p = horizonBandPaths(b)
      return p.emissive ? [p.albedo, p.emissive] : [p.albedo]
    })
    .filter((p) => p in hashes)
}

/** Versioned URLs a region needs: its own folder, its horizon bands, plus the shared kit once it ships art. */
export function regionAssetUrls(id: RegionId, hashes: Readonly<Record<string, string>> = ASSET_HASHES): string[] {
  const own = assetPathsUnder(id, hashes)
  const shared = REGION_REGISTRY[id].art ? assetPathsUnder(SHARED_REGION_KIT, hashes) : []
  return [...shared, ...own, ...horizonAssetPaths(id, hashes)].map((p) => withAssetVersion(p))
}

/** Regions whose stations touch the window `[s - behindM, s + aheadM]`, in travel order. */
export function regionsWantedAt(s: number, aheadM = REGION_PRELOAD_AHEAD_M, behindM = REGION_KEEP_BEHIND_M): RegionId[] {
  const out: RegionId[] = []
  const add = (id: RegionId) => {
    if (!out.includes(id)) out.push(id)
  }
  const start = getLegAtDistance(s - behindM)
  let legIndex = start.leg.index
  let covered = start.leg.lengthM - start.localS
  add(GLOBAL_STATIONS[start.leg.fromStationIndex].region)
  add(GLOBAL_STATIONS[start.leg.toStationIndex].region)
  const span = aheadM + behindM
  while (covered < span) {
    legIndex = (legIndex + 1) % GLOBAL_LEGS.length
    const leg = GLOBAL_LEGS[legIndex]
    add(GLOBAL_STATIONS[leg.toStationIndex].region)
    covered += leg.lengthM
  }
  return out
}

/** Loads each region's assets when the train gets near and releases them after it leaves. */
export class RegionAssetStreamer {
  private readonly backend: RegionAssetBackend
  private readonly hashes: Readonly<Record<string, string>>
  private readonly urlRefs = new Map<string, number>()
  private readonly urlState = new Map<string, 'pending' | 'loaded' | 'failed'>()
  private readonly regionUrls = new Map<RegionId, string[]>()
  private wanted: RegionId[] = []
  private lastS = Number.NaN
  private disposed = false

  constructor(backend: RegionAssetBackend, hashes: Readonly<Record<string, string>> = ASSET_HASHES) {
    this.backend = backend
    this.hashes = hashes
  }

  update(s: number, force = false): void {
    if (this.disposed) return
    if (!force && Math.abs(s - this.lastS) < UPDATE_STEP_M) return
    this.lastS = s
    const next = regionsWantedAt(s)
    for (const id of next) if (!this.regionUrls.has(id)) this.acquire(id)
    for (const id of [...this.regionUrls.keys()]) if (!next.includes(id)) this.releaseRegion(id)
    this.wanted = next
  }

  isRegionReady(id: RegionId): boolean {
    const urls = this.regionUrls.get(id)
    return Boolean(urls && urls.every((u) => this.urlState.get(u) === 'loaded'))
  }

  getStats(): RegionAssetStats {
    const states = [...this.urlState.entries()]
    return {
      wantedRegions: [...this.wanted],
      readyRegions: this.wanted.filter((id) => this.isRegionReady(id)),
      loadedUrls: states.filter(([, st]) => st === 'loaded').length,
      pendingUrls: states.filter(([, st]) => st === 'pending').length,
      failedUrls: states.filter(([, st]) => st === 'failed').map(([u]) => u)
    }
  }

  dispose(): void {
    if (this.disposed) return
    for (const id of [...this.regionUrls.keys()]) this.releaseRegion(id)
    this.disposed = true
  }

  private acquire(id: RegionId): void {
    const urls = regionAssetUrls(id, this.hashes)
    this.regionUrls.set(id, urls)
    for (const url of urls) {
      const refs = (this.urlRefs.get(url) ?? 0) + 1
      this.urlRefs.set(url, refs)
      if (refs > 1) continue
      this.urlState.set(url, 'pending')
      this.backend.load(url).then(
        () => {
          if (this.urlRefs.has(url)) this.urlState.set(url, 'loaded')
          else this.backend.release(url)
        },
        () => {
          if (this.urlRefs.has(url)) this.urlState.set(url, 'failed')
        }
      )
    }
  }

  private releaseRegion(id: RegionId): void {
    const urls = this.regionUrls.get(id) ?? []
    this.regionUrls.delete(id)
    for (const url of urls) {
      const refs = (this.urlRefs.get(url) ?? 1) - 1
      if (refs > 0) {
        this.urlRefs.set(url, refs)
        continue
      }
      this.urlRefs.delete(url)
      const state = this.urlState.get(url)
      this.urlState.delete(url)
      if (state === 'loaded') this.backend.release(url)
    }
  }
}
