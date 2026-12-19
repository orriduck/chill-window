import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node build script without TypeScript declaration file
import { buildPacks } from '../../tools/station-packs/bake.mjs'
import { REAL_TRACK_LINE_DELTAS } from '../generated/realTrackLines'
import { GLOBAL_LOOP_LENGTH_M, getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { PACK_KEEP_BEHIND_M, PACK_PREFETCH_AHEAD_M, StationPackLoader } from '../world/stations/StationPackLoader'
import { decodeStationKitTerrain } from '../world/stations/stationKits'

const stations = new Proxy({}, { get: (_t, id: string) => ({ name: id, lonDeg: 0, latDeg: 0, routeKm: 0 }) })
const { files } = buildPacks({ stationsDir: 'public/stations', stations, tracks: REAL_TRACK_LINE_DELTAS }) as { files: Map<string, Buffer> }

function rig() {
  const requests: string[] = []
  const fetchFn = (async (input: RequestInfo | URL) => {
    const url = String(input)
    requests.push(url)
    const buf = files.get(url.replace(/^\/packs\//, ''))
    return buf ? new Response(new Uint8Array(buf)) : new Response('Not found', { status: 404 })
  }) as typeof fetch
  const store = new Map<string, Response>()
  const cache = {
    match: async (url: string) => store.get(url)?.clone(),
    put: async (url: string, res: Response) => void store.set(url, res.clone()),
    keys: async () => [...store.keys()].map((u) => new Request(`http://localhost${u}`)),
    delete: async (req: Request) => store.delete(new URL(req.url).pathname)
  }
  const cacheStorage = { open: async () => cache } as unknown as CacheStorage
  return { requests, store, loader: new StationPackLoader(fetchFn, cacheStorage) }
}

const settle = () => new Promise((r) => setTimeout(r, 0))
const kitRequests = (r: string[], id: string) => r.filter((u) => u.includes(`/stations/${id}/`) && u.endsWith('kit.json'))

describe('StationPackLoader', () => {
  const linz = getStationStopS(getStationIndexById('linz-hbf'))
  const at = (aheadM: number) => (((linz - aheadM) % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M

  it('prefetches inside the prefetch ring, serves the held copy, evicts behind the keep ring, and reuses Cache Storage', async () => {
    const { requests, loader } = rig()
    await loader.init()
    expect(requests).toEqual(['/packs/index.json'])
    loader.update(at(PACK_PREFETCH_AHEAD_M + 5_000))
    await settle()
    expect(kitRequests(requests, 'linz-hbf')).toHaveLength(0)
    loader.update(at(PACK_PREFETCH_AHEAD_M - 1_000))
    await settle()
    expect(kitRequests(requests, 'linz-hbf')).toHaveLength(1)
    const d = loader.diagnostics().packs.find((p) => p.id === 'linz-hbf')!
    expect(d.state).toBe('held')
    expect(d.reason).toBe('prefetch')
    expect(d.requestedAheadM).toBe(PACK_PREFETCH_AHEAD_M - 1_000)
    const text = await loader.kitText('linz-hbf')
    expect(text).toBe(readFileSync('public/stations/linz-hbf.json', 'utf8'))
    expect(kitRequests(requests, 'linz-hbf')).toHaveLength(1)

    loader.update(at(-PACK_KEEP_BEHIND_M + 1_000))
    expect(loader.diagnostics().packs.find((p) => p.id === 'linz-hbf')!.state).toBe('held')
    loader.update(at(-PACK_KEEP_BEHIND_M - 1_000))
    expect(loader.diagnostics().packs.find((p) => p.id === 'linz-hbf')!.state).toBe('idle')

    loader.update(at(10_000))
    await settle()
    const again = loader.diagnostics().packs.find((p) => p.id === 'linz-hbf')!
    expect(again).toMatchObject({ state: 'held', fetches: 1, cacheHits: 1 })
    expect(kitRequests(requests, 'linz-hbf')).toHaveLength(1)
  })

  it('fetches on demand after a jump and shares one request between callers', async () => {
    const { requests, loader } = rig()
    await loader.init()
    const [a, b] = await Promise.all([loader.kitText('sargans'), loader.kitText('sargans')])
    expect(a).toBe(b)
    expect(kitRequests(requests, 'sargans')).toHaveLength(1)
    expect(loader.diagnostics().packs.find((p) => p.id === 'sargans')!.reason).toBe('demand')
  })

  it('decodes terrain.bin to the same grid as the legacy terrain JSON', async () => {
    const { loader } = rig()
    await loader.init()
    const t = (await loader.terrain('zurich-hb'))!
    const legacy = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/zurich-hb.terrain.json', 'utf8')))
    expect(t.n).toBe(legacy.n)
    expect(t.cellM).toBe(legacy.cellM)
    expect(Array.from(t.h)).toEqual(Array.from(legacy.h))
  })
})
