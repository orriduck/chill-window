import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node build script without TypeScript declaration file
import { buildPacks } from '../../tools/station-packs/bake.mjs'
import { REAL_TRACK_LINE_DELTAS } from '../generated/realTrackLines'
import { GLOBAL_LOOP_LENGTH_M, getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { hasRealTrackLine, realTrackLine, setRealTrackLine } from '../world/realTrack'
import {
  PACK_KEEP_BEHIND_M,
  PACK_PREFETCH_AHEAD_M,
  PACK_PREFETCH_ETA_SECONDS,
  PACK_PREFETCH_MAX_AHEAD_M,
  StationPackLoader,
  prefetchAheadForSpeed
} from '../world/stations/StationPackLoader'
import { HERO_STATION_IDS, STATION_DISTRICT_IDS, decodeStationKitTerrain, hasStationKitTerrain, setStationKitTerrain } from '../world/stations/stationKits'

const stations = new Proxy({}, { get: (_t, id: string) => ({ name: id, lonDeg: 0, latDeg: 0, routeKm: 0 }) })
const { files } = (await buildPacks({
  stationsDir: 'public/stations',
  stations,
  tracks: REAL_TRACK_LINE_DELTAS,
  bakeScene: async ({ id, kit }: { id: string; kit: { rM?: number } }) => ({
    glb: Buffer.from(`mock-glb-${id}`),
    trimmedKit: Buffer.from(JSON.stringify(kit)),
    roadSplat:
      (kit.rM ?? 0) > 2000
        ? {
            png: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]),
            meta: { w: 512, h: 256, minA: -10000, maxA: 10000, minL: -5000, maxL: 5000 }
          }
        : null
  })
})) as { files: Map<string, Buffer> }

function undelta(text: string): number[] {
  const out: number[] = []
  let v = 0
  for (const d of text.split(',')) out.push((v += Number(d)))
  return out
}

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
const fileRequests = (r: string[], id: string, file: string) => r.filter((u) => u.includes(`/stations/${id}/`) && u.endsWith(file))

describe('StationPackLoader', () => {
  const linz = getStationStopS(getStationIndexById('linz-hbf'))
  const at = (aheadM: number) => (((linz - aheadM) % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M

  afterEach(() => {
    for (const [id, l] of Object.entries(REAL_TRACK_LINE_DELTAS)) {
      setRealTrackLine(id, { terminus: l.terminus, inbound: undelta(l.inbound), outbound: undelta(l.outbound) })
      setStationKitTerrain(id, null)
    }
  })

  it('prefetches kit, track.bin and terrain.bin inside the prefetch ring, evicts behind the keep ring, and reuses Cache Storage', async () => {
    setRealTrackLine('linz-hbf', null)
    setStationKitTerrain('linz-hbf', null)
    const { requests, loader } = rig()
    await loader.init()
    expect(requests).toEqual(['/packs/index.json'])
    loader.update(at(PACK_PREFETCH_AHEAD_M + 5_000))
    await settle()
    expect(fileRequests(requests, 'linz-hbf', 'kit.json')).toHaveLength(0)
    expect(fileRequests(requests, 'linz-hbf', 'scene.glb')).toHaveLength(0)
    expect(fileRequests(requests, 'linz-hbf', 'track.bin')).toHaveLength(0)
    expect(fileRequests(requests, 'linz-hbf', 'terrain.bin')).toHaveLength(0)

    loader.update(at(PACK_PREFETCH_AHEAD_M - 1_000))
    await settle()
    expect(fileRequests(requests, 'linz-hbf', 'kit.json')).toHaveLength(1)
    expect(fileRequests(requests, 'linz-hbf', 'scene.glb')).toHaveLength(1)
    expect(fileRequests(requests, 'linz-hbf', 'roads.png')).toHaveLength(1)
    expect(fileRequests(requests, 'linz-hbf', 'track.bin')).toHaveLength(1)
    expect(fileRequests(requests, 'linz-hbf', 'terrain.bin')).toHaveLength(1)
    expect(hasRealTrackLine('linz-hbf')).toBe(true)
    expect(hasStationKitTerrain('linz-hbf')).toBe(true)

    const d = loader.diagnostics().packs.find((p) => p.id === 'linz-hbf')!
    expect(d.state).toBe('held')
    expect(d.sceneLoaded).toBe(true)
    expect(d.roadsLoaded).toBe(true)
    expect(d.trackLoaded).toBe(true)
    expect(d.terrainLoaded).toBe(true)
    expect(d.reason).toBe('prefetch')
    expect(d.requestedAheadM).toBe(PACK_PREFETCH_AHEAD_M - 1_000)
    const text = await loader.kitText('linz-hbf')
    expect(text).toBe(JSON.stringify(JSON.parse(readFileSync('public/stations/linz-hbf.json', 'utf8'))))
    const scene = await loader.kitScene('linz-hbf')
    expect(scene && Buffer.from(scene).toString('utf8')).toBe('mock-glb-linz-hbf')
    const roads = await loader.kitRoadSplat('linz-hbf')
    expect(roads?.meta).toEqual({ w: 512, h: 256, minA: -10000, maxA: 10000, minL: -5000, maxL: 5000 })
    expect(roads?.bytes.byteLength).toBe(16)
    expect(fileRequests(requests, 'linz-hbf', 'kit.json')).toHaveLength(1)
    expect(fileRequests(requests, 'linz-hbf', 'scene.glb')).toHaveLength(1)
    expect(fileRequests(requests, 'linz-hbf', 'roads.png')).toHaveLength(1)

    loader.update(at(-PACK_KEEP_BEHIND_M + 1_000))
    expect(loader.diagnostics().packs.find((p) => p.id === 'linz-hbf')!.state).toBe('held')
    expect(hasRealTrackLine('linz-hbf')).toBe(true)
    expect(hasStationKitTerrain('linz-hbf')).toBe(true)

    loader.update(at(-PACK_KEEP_BEHIND_M - 1_000))
    const evicted = loader.diagnostics().packs.find((p) => p.id === 'linz-hbf')!
    expect(evicted.state).toBe('idle')
    expect(evicted.sceneLoaded).toBe(false)
    expect(evicted.roadsLoaded).toBe(false)
    expect(evicted.trackLoaded).toBe(false)
    expect(evicted.terrainLoaded).toBe(false)
    expect(hasRealTrackLine('linz-hbf')).toBe(false)
    expect(hasStationKitTerrain('linz-hbf')).toBe(false)

    loader.update(at(10_000))
    await settle()
    const again = loader.diagnostics().packs.find((p) => p.id === 'linz-hbf')!
    const expectedFiles = Object.keys(loader.entry('linz-hbf')!.files).length
    expect(again).toMatchObject({ state: 'held', sceneLoaded: true, roadsLoaded: true, heroLoaded: true, trackLoaded: true, terrainLoaded: true, fetches: expectedFiles, cacheHits: expectedFiles })
    expect(fileRequests(requests, 'linz-hbf', 'kit.json')).toHaveLength(1)
    expect(fileRequests(requests, 'linz-hbf', 'scene.glb')).toHaveLength(1)
    expect(fileRequests(requests, 'linz-hbf', 'roads.png')).toHaveLength(1)
    expect(fileRequests(requests, 'linz-hbf', 'hero-station.glb')).toHaveLength(1)
    expect(fileRequests(requests, 'linz-hbf', 'track.bin')).toHaveLength(1)
    expect(fileRequests(requests, 'linz-hbf', 'terrain.bin')).toHaveLength(1)
  })

  it('ensureWindow streams track.bin and terrain.bin ONLY for stations near bootS, not every station in the network', async () => {
    for (const id of Object.keys(REAL_TRACK_LINE_DELTAS)) {
      setRealTrackLine(id, null)
      setStationKitTerrain(id, null)
    }
    const { requests, loader } = rig()
    await loader.init()
    await loader.ensureWindow(0)
    expect(fileRequests(requests, 'zurich-hb', 'track.bin')).toHaveLength(1)
    expect(fileRequests(requests, 'zurich-hb', 'terrain.bin')).toHaveLength(1)
    expect(hasRealTrackLine('zurich-hb')).toBe(true)
    expect(hasStationKitTerrain('zurich-hb')).toBe(true)
    for (const farId of ['sargans', 'innsbruck-hbf', 'salzburg-hbf', 'linz-hbf']) {
      expect(fileRequests(requests, farId, 'track.bin')).toHaveLength(0)
      expect(fileRequests(requests, farId, 'terrain.bin')).toHaveLength(0)
      expect(hasRealTrackLine(farId)).toBe(false)
      expect(hasStationKitTerrain(farId)).toBe(false)
    }
  })

  it('fetches kit and prereqs on demand after a jump and shares one request between callers', async () => {
    setRealTrackLine('sargans', null)
    setStationKitTerrain('sargans', null)
    const { requests, loader } = rig()
    await loader.init()
    const [a, b] = await Promise.all([loader.kitText('sargans'), loader.kitText('sargans'), loader.ensurePrereqs('sargans'), loader.ensurePrereqs('sargans')])
    expect(a).toBe(b)
    expect(fileRequests(requests, 'sargans', 'kit.json')).toHaveLength(1)
    expect(fileRequests(requests, 'sargans', 'track.bin')).toHaveLength(1)
    expect(fileRequests(requests, 'sargans', 'terrain.bin')).toHaveLength(1)
    expect(loader.diagnostics().packs.find((p) => p.id === 'sargans')!.reason).toBe('demand')
  })

  it('decodes terrain.bin and track.bin to the exact same values as their sources', async () => {
    const { loader } = rig()
    await loader.init()
    const t = (await loader.terrain('zurich-hb'))!
    const legacy = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/zurich-hb.terrain.json', 'utf8')))
    expect(t.n).toBe(legacy.n)
    expect(t.cellM).toBe(legacy.cellM)
    expect(Array.from(t.h)).toEqual(Array.from(legacy.h))

    const tr = (await loader.track('zurich-hb'))!
    const src = REAL_TRACK_LINE_DELTAS['zurich-hb']
    expect(tr.terminus).toBe(src.terminus)
    expect(Array.from(tr.inbound)).toEqual(undelta(src.inbound))
    expect(Array.from(tr.outbound)).toEqual(undelta(src.outbound))
    expect(realTrackLine('zurich-hb')).toBe(tr)
  })

  it('extends the prefetch ring by ETA for faster trains and caps it at PACK_PREFETCH_MAX_AHEAD_M', async () => {
    expect(prefetchAheadForSpeed(0)).toBe(PACK_PREFETCH_AHEAD_M)
    expect(prefetchAheadForSpeed(40)).toBe(PACK_PREFETCH_AHEAD_M)
    expect(prefetchAheadForSpeed(85)).toBe(85 * PACK_PREFETCH_ETA_SECONDS)
    expect(prefetchAheadForSpeed(500)).toBe(PACK_PREFETCH_MAX_AHEAD_M)

    setRealTrackLine('linz-hbf', null)
    setStationKitTerrain('linz-hbf', null)
    const { requests, loader } = rig()
    await loader.init()
    const farAhead = 95_000
    loader.update(at(farAhead), 40)
    await settle()
    expect(fileRequests(requests, 'linz-hbf', 'kit.json')).toHaveLength(0)

    // Accelerating to 85 m/s (306 km/h) extends the ETA horizon past 95 km without moving the train.
    loader.update(at(farAhead), 85)
    await settle()
    expect(fileRequests(requests, 'linz-hbf', 'kit.json')).toHaveLength(1)
    expect(fileRequests(requests, 'linz-hbf', 'track.bin')).toHaveLength(1)
    expect(fileRequests(requests, 'linz-hbf', 'terrain.bin')).toHaveLength(1)
    const diag = loader.diagnostics()
    expect(diag.prefetchAheadM).toBe(85 * PACK_PREFETCH_ETA_SECONDS)
    const entry = diag.packs.find((p) => p.id === 'linz-hbf')!
    expect(entry.state).toBe('held')
    expect(entry.etaSeconds).toBe(Math.round(farAhead / 85))
  })

  it('rejects an obsolete Boston index before prefetch or direct reads', async () => {
    const id = 'boston-south'
    const index = JSON.parse(files.get('index.json')!.toString())
    const stale = index.packs.find((p: { id: string }) => p.id === id)
    delete stale.files.corridor
    stale.files.hero.file = 'hero-station.glb'
    stale.files.scene.file = 'scene.glb'
    const requests: string[] = []
    const loader = new StationPackLoader(async input => {
      requests.push(String(input))
      return Response.json(index)
    }, null)
    await loader.init()
    loader.update(getStationStopS(getStationIndexById(id)))
    expect(loader.entry(id)).toBeNull()
    expect(await loader.kitHero(id)).toBeNull()
    expect(await loader.kitScene(id)).toBeNull()
    await expect(loader.kitText(id)).rejects.toThrow('no station pack')
    expect(requests.some(url => url.includes('/boston-south/'))).toBe(false)
    expect(loader.entry('zurich-hb')?.files.hero?.file).toBe('hero-station.glb')
  })

  it('prefetches Boston terrain and loads the unique terminal and approach on demand', async () => {
    const id = 'boston-south'
    expect(STATION_DISTRICT_IDS).toContain(id)
    const { requests, loader } = rig()
    await loader.init()
    expect(loader.entry(id)?.files.hero?.file).toBe('boston-terminal.glb')
    const stop = getStationStopS(getStationIndexById(id))
    loader.update(stop)
    await settle()
    expect(fileRequests(requests, id, 'boston-terminal.glb')).toHaveLength(0)
    expect(fileRequests(requests, id, 'boston-district.glb')).toHaveLength(0)
    expect(fileRequests(requests, id, 'terrain.bin')).toHaveLength(1)
    expect(loader.diagnostics().packs.find(p => p.id === id)?.heroLoaded).toBe(false)
    const hero = await loader.kitHero(id)
    expect(fileRequests(requests, id, 'boston-terminal.glb')).toHaveLength(1)
    expect(loader.diagnostics().packs.find(p => p.id === id)?.heroLoaded).toBe(true)
    expect(hero && Buffer.from(hero)).toEqual(readFileSync('src/world/boston/boston-terminal.glb'))
    const corridor = await loader.kitCorridor(id)
    expect(corridor && Buffer.from(corridor)).toEqual(readFileSync('src/world/boston/boston-corridor.glb'))
    expect(fileRequests(requests, id, 'boston-corridor.glb')).toHaveLength(1)
    loader.update(stop + PACK_KEEP_BEHIND_M + 5_000)
    expect(loader.diagnostics().packs.find(p => p.id === id)?.heroLoaded).toBe(false)
  })

  it('streams and evicts hero-station.glb for stations carrying files.hero', async () => {
    const { requests, loader } = rig()
    await loader.init()
    expect(loader.entry('zurich-hb')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('sargans')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('innsbruck-hbf')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('salzburg-hbf')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('linz-hbf')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('wien-hbf')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('gyor')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('budapest-keleti')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('szeged')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('belgrade-centar')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('nis')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('sofia-central')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('plovdiv')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('edirne')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('izmit')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('eskisehir')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('yozgat')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('sivas')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('erzincan')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('erzurum')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('kars')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('akhalkalaki')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('ganja')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('kurdamir')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('aktau-port')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('beyneu')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('shalkar')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('york')?.files.hero?.file).toBe('hero-station.glb')
    expect(loader.entry('basel-sbb')?.files.hero?.file).toBe('hero-station.glb')
    // Districts keep the playable yard even when a separate hero supplies the station envelope.
    const withoutHero = loader.diagnostics().packs.filter(p => !loader.entry(p.id)?.files.hero).map(p => p.id)
    expect(withoutHero.sort()).toEqual(STATION_DISTRICT_IDS.filter(id => !HERO_STATION_IDS.includes(id)).sort())
    for (const id of STATION_DISTRICT_IDS) {
      expect(loader.entry(id)?.files.terrain?.file).toBe('terrain.bin')
      expect(loader.entry(id)?.files.track).toBeUndefined()
    }
    loader.update(0)
    await settle()
    expect(fileRequests(requests, 'zurich-hb', 'hero-station.glb')).toHaveLength(1)
    expect(loader.diagnostics().packs.find((p) => p.id === 'zurich-hb')?.heroLoaded).toBe(true)
    const hero = await loader.kitHero('zurich-hb')
    expect(hero && hero.byteLength).toBeGreaterThan(10_000)
    expect(await loader.kitHero('paris-gare-de-lyon')).toBeNull()
    loader.update(PACK_KEEP_BEHIND_M + 5_000)
    expect(loader.diagnostics().packs.find((p) => p.id === 'zurich-hb')?.heroLoaded).toBe(false)
  })
})
