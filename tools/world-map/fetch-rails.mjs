/**
 * The rails of OpenStreetMap around every leg without a usable trace, in one file: DIR/rails.json.gz.
 *
 *   node tools/world-map/fetch-rails.mjs DIR RELEASE
 *
 * RELEASE is a release of Overture Maps (https://docs.overturemaps.org/release-calendar/), which carries these rails.
 */
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { loadSourceModules } from '../../scripts/lib/ssr.mjs'
import { needsRails } from './routes.mjs'

const MARGIN_DEG = 0.4
const [dir, release] = process.argv.slice(2)
const { server, modules: [{ GLOBAL_STATIONS, GLOBAL_LEGS }] } = await loadSourceModules(['/src/world/GlobalRailNetwork.ts'])
await server.close()
const boxes = needsRails(dir, GLOBAL_STATIONS, GLOBAL_LEGS).map((leg) => {
  const [a, b] = [GLOBAL_STATIONS[leg.fromStationIndex], GLOBAL_STATIONS[leg.toStationIndex]]
  return [Math.min(a.lonDeg, b.lonDeg) - MARGIN_DEG, Math.min(a.latDeg, b.latDeg) - MARGIN_DEG, Math.max(a.lonDeg, b.lonDeg) + MARGIN_DEG, Math.max(a.latDeg, b.latDeg) + MARGIN_DEG]
})
console.log(`${boxes.length} legs`)
execFileSync('uv', ['run', '--system-certs', '--with', 'duckdb==1.4.2', 'python', '-I', join(import.meta.dirname, 'fetch-rails.py'), release, join(dir, 'rails.json.gz')],
  { input: JSON.stringify(boxes), stdio: ['pipe', 'inherit', 'inherit'] })
