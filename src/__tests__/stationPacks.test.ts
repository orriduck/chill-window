import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node build script without TypeScript declaration file
import { buildPacks } from '../../tools/station-packs/bake.mjs'
// @ts-expect-error -- ESM Node CI script without TypeScript declaration file
import { parseRealTrackLines } from '../../scripts/ci/check-packs.mjs'
import { REAL_TRACK_LINE_DELTAS } from '../generated/realTrackLines'
import { realTrackLine } from '../world/realTrack'
import { decodeStationKitTerrain } from '../world/stations/stationKits'

interface PackEntry {
  id: string
  path: string
  hash: string
  files: Record<string, { file: string; bytes: number; hash: string; n?: number; cellM?: number; inbound?: number; outbound?: number }>
}

const stations = new Proxy({}, { get: (_t, id: string) => ({ name: id, lonDeg: 8.5, latDeg: 47.4, routeKm: 1 }) })

describe('station packs', () => {
  it('is deterministic and names each pack folder by its content hash', async () => {
    const baked = (await buildPacks({ stationsDir: 'public/stations', stations, tracks: REAL_TRACK_LINE_DELTAS })) as {
      index: { packs: PackEntry[] }
      files: Map<string, Buffer>
    }
    const again = (await buildPacks({ stationsDir: 'public/stations', stations, tracks: REAL_TRACK_LINE_DELTAS })) as typeof baked
    expect([...again.files.keys()]).toEqual([...baked.files.keys()])
    expect(again.files.get('index.json')!.equals(baked.files.get('index.json')!)).toBe(true)
    for (const p of baked.index.packs) expect(p.path).toBe(`stations/${p.id}/${p.hash}/`)
  })

  it('keeps the kit bytes and decodes terrain and track to the same numbers as the sources', async () => {
    const baked = (await buildPacks({ stationsDir: 'public/stations', stations, tracks: REAL_TRACK_LINE_DELTAS })) as {
      index: { packs: PackEntry[] }
      files: Map<string, Buffer>
    }
    const zurich = baked.index.packs.find((p) => p.id === 'zurich-hb')!
    expect(baked.files.get(zurich.path + 'kit.json')!.equals(readFileSync('public/stations/zurich-hb.json'))).toBe(true)
    const tBuf = baked.files.get(zurich.path + 'terrain.bin')!
    const terrain = new Int16Array(tBuf.buffer.slice(tBuf.byteOffset, tBuf.byteOffset + tBuf.length))
    const legacy = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/zurich-hb.terrain.json', 'utf8')))
    expect(zurich.files.terrain.n).toBe(legacy.n)
    expect(Array.from(terrain.subarray(0, legacy.h.length))).toEqual(Array.from(legacy.h))
    expect(Array.from(new Int8Array(terrain.buffer, legacy.h.byteLength))).toEqual(Array.from(legacy.trackside!.h))
    const kBuf = baked.files.get(zurich.path + 'track.bin')!
    const track = Array.from(new Int16Array(kBuf.buffer.slice(kBuf.byteOffset, kBuf.byteOffset + kBuf.length)))
    const line = realTrackLine('zurich-hb')!
    expect(track).toEqual([...line.inbound, ...line.outbound])
    expect(zurich.files.track.inbound).toBe(line.inbound.length)
  })

  it('reads the generated real-track table the same way the app does', () => {
    expect(parseRealTrackLines(readFileSync('src/generated/realTrackLines.ts', 'utf8'))).toEqual(REAL_TRACK_LINE_DELTAS)
  })
})
