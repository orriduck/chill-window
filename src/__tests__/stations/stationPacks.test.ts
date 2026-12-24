import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node build script without TypeScript declaration file
import { buildPacks } from '../../../tools/station-packs/bake.mjs'
import { REAL_TRACK_LINE_DELTAS } from '../../generated/realTrackLines'

interface PackEntry {
  id: string
  path: string
  hash: string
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
})
