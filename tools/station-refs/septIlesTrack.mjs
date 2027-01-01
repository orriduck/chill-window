// Fit the proposed bay approach and the mapped QNS&L departure with the standard track tool.
// Keep the design geometry out of the shared OSM cache.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const cache = mkdtempSync(join(tmpdir(), 'sept-iles-track-'))
process.env.CHILL_REFS_CACHE_DIR = cache
try {
  const { readGeojsonSeq } = await import('./lib/extract.mjs')
  const { cachePath, writeCache } = await import('./lib/http.mjs')
  const { OSM_DIR } = await import('./lib/paths.mjs')
  const id = 'sept-iles'
  const card = JSON.parse(readFileSync(join(OSM_DIR, id + '.json')))
  const [lat, lon] = card.frame.origin
  const approach = JSON.parse(readFileSync(process.argv[3]))
  const elements = (await readGeojsonSeq(process.argv[2]))
    .filter((e) => e.line && e.tags.railway === 'rail')
    .map(({ type, id, tags, line }) => ({ type, id, tags, geometry: line.map(([lon, lat]) => ({ lat, lon })) }))
  // Replace the short dock stub behind the platform. Leave the mapped branch to Arnaud Junction intact.
  const platform = elements.find((e) => e.id === 768000539)
  const east = platform.geometry.slice(1)
  platform.geometry = [{ lat, lon }, ...east]
  elements.push({ type: 'way', id: -1, tags: { railway: 'proposed', proposed: 'rail' },
    geometry: [...approach.slice(0, -1).map(([lat, lon]) => ({ lat, lon })), { lat, lon }] })
  writeCache(cachePath('osm-track', id), { center: { lat, lon }, osmBase: card.osmDataTimestamp,
    endpoint: 'Geofabrik Québec and proposed western approach', elements })
  execFileSync(process.execPath, ['tools/station-refs/cli.mjs', 'track', '--only', id], { stdio: 'inherit' })
} finally {
  rmSync(cache, { recursive: true, force: true })
}
