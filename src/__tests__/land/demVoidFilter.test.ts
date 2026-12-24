import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- pure-Node ESM tool without TypeScript declaration file
import { BLOCKED_HOSTS, ORTHO_PROVIDERS, assertLegalOpenDataUrl, buildQaOverlayManifest, lonLatToTile, selectOrthoProvider, tilesForBbox } from '../../../tools/station-refs/lib/qaOverlay.mjs'
// @ts-expect-error -- pure-Node ESM tool without TypeScript declaration file
import { DEFAULT_VOID_THRESHOLD_M, filterDemVoids } from '../../../tools/station-refs/lib/terrainGrid.mjs'

const ROOT = resolve(__dirname, '../../..')

describe('Single-pixel DEM void filter (terrainGrid.mjs)', () => {
  it('confirms all shipped public/stations/*.terrain.json files contain zero remaining void pixels', () => {
    const dir = join(ROOT, 'public/stations')
    const files = readdirSync(dir).filter((f) => f.endsWith('.terrain.json')).sort()
    expect(files.length).toBeGreaterThanOrEqual(33)
    const found: string[] = []
    for (const file of files) {
      const json = JSON.parse(readFileSync(join(dir, file), 'utf8'))
      const buf = Buffer.from(json.h, 'base64')
      const h = new Int16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2)
      const res = filterDemVoids(h, json.n)
      if (res.count > 0) found.push(`${file}:${JSON.stringify(res.fixed)}`)
    }
    expect(found).toEqual([])
  })
})
