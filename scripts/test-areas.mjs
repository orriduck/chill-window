// Runs `core` plus the test groups that the changed files touch. See AGENTS.md "Tests".
//   npm run test:areas [-- --list] [-- --base <ref>]
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export const AREAS = {
  train: [/^src\/(train|train-exterior|train-interior|rolling-stock|camera)\//, /^public\/models\//, /^tools\/asset-studio\//],
  track: [
    /^src\/world\/(track\w*|lineTracks|secondTrack|terminus|realTrack|railProfile|surveyedRail|WorldSpline|GlobalRailNetwork|openStations)\b/,
    /^src\/world\/(boston|trackside)\//, /^src\/world\/stations\/(kitTrack\w*|railEdges|viaduct|trackside|yard\w*)\./,
    /^src\/generated\//, /^tools\/station-refs\//, /^tools\/station-packs\/track/, /^docs\/landscape\/stations\/osm\//
  ],
  roads: [
    /^src\/world\/(crossings|WorldStreamer)\./, /^src\/world\/stations\/(leg\w+|houseFootprints|mappedDecks|StationKitGeometry)\./,
    /^src\/world\/boston\/portland\/towns/, /^src\/generated\/.*(roads|towns)/,
    /^scripts\/lib\/roadMetrics/, /^tools\/station-refs\/lib\/(streets|kit)\./
  ],
  land: [
    /^src\/world\/(UnifiedWorldSurface|ConcentricTerrainSystem|TerrainPatchField|ForestLodSystem|BiomeRegistry|legScape)\./,
    /^src\/world\/(regions|treejs)\//, /^src\/atmosphere\//, /^public\/textures\//,
    /^tools\/station-refs\/lib\/(coastline|terrainGrid|qaOverlay)/, /^public\/stations\/.*\.terrain\.json$/
  ],
  stations: [/^src\/(stations|world\/stations)\//, /^src\/world\/boston\/portland\//, /^public\/stations\//, /^tools\/station-packs\//],
  ui: [/^src\/(ui|store)\//],
  tools: [/^scripts\//, /^src\/core\/localDebugSession/]
}
/** A change here can reach any group. */
const EVERYTHING = /^(package(-lock)?\.json|vite\.config\.ts|tsconfig\.json|src\/__tests__\/(setup|support)\/)/
/** Source that only `core` covers. */
const CORE_ONLY = /^src\/(core|audio|__tests__\/(core|baselines))\/|^src\/(main\.tsx|[\w-]+\.(css|d\.ts))$/

/** Recursively lists test source files inside `dir`, skipping fixture subdirectories and data files. */
function testFilesIn(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name)
    if (entry.isDirectory()) out.push(...testFilesIn(full))
    else if (entry.isFile() && /\.(tsx?|mjs|js)$/.test(entry.name)) out.push(full)
  }
  return out
}

/** The groups whose tests import this file by name. */
function importersOf(file) {
  const wanted = resolve(ROOT, file).replace(/(\/index)?\.(tsx?|mjs|json)$/, '')
  return Object.keys(AREAS).filter((area) => {
    const folder = resolve(ROOT, 'src/__tests__', area)
    return testFilesIn(folder).some((testFile) => {
      const fromDir = dirname(testFile)
      return [...readFileSync(testFile, 'utf8').matchAll(/from '(\.[^']+)'/g)]
        .some(([, spec]) => resolve(fromDir, spec).replace(/(\/index)?\.(tsx?|mjs|json)$/, '') === wanted)
    })
  })
}

export function areasFor(files) {
  const picked = new Set(['core'])
  for (const file of files) {
    const own = /^src\/__tests__\/(\w+)\/.*\.test\.ts$/.exec(file)?.[1]
    const hits = own ? [own] : [...Object.keys(AREAS).filter((area) => AREAS[area].some((re) => re.test(file))), ...importersOf(file)]
    // Source that no group claims runs them all, so a new folder is never skipped.
    if (EVERYTHING.test(file) || (!hits.length && file.startsWith('src/') && !CORE_ONLY.test(file))) return ['core', ...Object.keys(AREAS)]
    for (const area of hits) picked.add(area)
  }
  return [...picked]
}

function git(args) {
  const r = spawnSync('git', args, { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr.trim()}`)
  return r.stdout.split('\n').filter(Boolean)
}

function main() {
  const args = process.argv.slice(2)
  const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'origin/main'
  const files = [
    ...git(['diff', '--name-only', '--no-renames', git(['merge-base', base, 'HEAD'])[0]]),
    ...git(['ls-files', '--others', '--exclude-standard'])
  ]
  const areas = areasFor(files)
  console.log(`[test-areas] ${files.length} changed files -> ${areas.join(', ')}`)
  if (args.includes('--list')) return
  const r = spawnSync('npx', ['vitest', 'run', ...areas.map((area) => `src/__tests__/${area}/`)], { stdio: 'inherit' })
  process.exit(r.status ?? 1)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main()
