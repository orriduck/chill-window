#!/usr/bin/env node
/**
 * Bakes the map data of a whole open leg again: extract, filters and leg scripts in the right order. Run it after a change of tools/station-refs/lines/<LINE>.json.
 *
 * usage: node tools/station-refs/rebakeLeg.mjs LINE --profile PROFILE.json.gz --extract REGION.osm.pbf [--steps crossings,roads,towns] [--keep] [--pin] [--buildings-supplement overture] [--overture-release 2026-12-16.0]
 *
 * PROFILE is the rail of the leg: the survey on branch data/global-rail-network, or the output of openline.py. REGION is a Geofabrik extract; a bare name is
 * looked up in the extracts of the cache. Steps: crossings, roads, towns (these three without --steps), scape, trackside, ground. `scape` is for a leg without tidal
 * water, `trackside` and `ground` for a leg with that block (`openGround`) in its settings. --keep takes the map files of the last run.
 * --pin adds the ground tiles that a longer `openGround` needs to the list of its source. Needs osmium and uv.
 * --service-only with --steps roads refreshes class-9 service streets while preserving every other road and level crossing.
 * --buildings-supplement overture fetches non-OSM Overture Maps building footprints (and OSM height backfill) into the local cache and appends them before legtowns.py.
 */
import { spawn } from 'node:child_process'
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { DEFAULT_OVERTURE_RELEASE } from './lib/extract.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const CACHE = process.env.CHILL_REFS_CACHE_DIR ?? resolve(homedir(), '.cache/chill-window/station-refs')
const ALL = ['crossings', 'roads', 'towns', 'scape', 'trackside', 'ground']
/** Map files: osmium filter, geometry types, and the steps that read them. */
const FILES = {
  roads: [['w/highway', 'n/railway=level_crossing', 'n/highway=motorway_junction', 'w/wall=noise_barrier', 'w/barrier=noise_barrier'], 'point,linestring', ['crossings', 'roads']],
  water: [['w/waterway=river,stream,canal'], 'linestring', ['crossings']],
  buildings: [['a/building'], 'polygon', ['towns']],
  rivers: [['w/waterway=river'], 'linestring', ['towns']],
  cover: [['a/natural=water,wood,scrub,bare_rock,scree', 'a/landuse=forest,residential,industrial,commercial,retail,farmyard', 'a/waterway=riverbank'], 'polygon', ['scape']]
}
const BOX = `
import gzip, json, sys
sys.path.insert(0, 'tools/station-refs')
from line import load_line, map_coordinates
rows = [r for r in json.load(gzip.open(sys.argv[2]))['samples'] if r[5] is not None]
to_wgs, _ = map_coordinates(load_line(sys.argv[1])['epsg'])
import numpy as np
e, n = (np.array([r[k] for r in rows], float) for k in (3, 4))
lon, lat = to_wgs(e, n)
print(f'{lon.min() - .11:.3f},{lat.min() - .08:.3f},{lon.max() + .11:.3f},{lat.max() + .08:.3f}')
`

const args = process.argv.slice(2), line = args[0]
const option = (name, or) => { const i = args.indexOf(`--${name}`); return i < 0 ? or : args[i + 1] }
const steps = option('steps', 'crossings,roads,towns').split(','), profile = option('profile'), region = option('extract')
const buildingsSupplement = option('buildings-supplement'), overtureRelease = option('overture-release', DEFAULT_OVERTURE_RELEASE)
const settings = resolve(ROOT, `tools/station-refs/lines/${line}.json`)
if (!line || line.startsWith('--') || !existsSync(settings) || !profile || !region || steps.some((s) => !ALL.includes(s))) throw new Error(`usage: rebakeLeg.mjs LINE --profile FILE --extract FILE [--steps ${ALL.join(',')}] [--keep] [--pin] [--buildings-supplement overture] [--overture-release ${DEFAULT_OVERTURE_RELEASE}]`)
if (buildingsSupplement && buildingsSupplement !== 'overture') throw new Error(`unsupported --buildings-supplement "${buildingsSupplement}" (supported: overture)`)
if (args.includes('--service-only') && (steps.length !== 1 || steps[0] !== 'roads')) throw new Error('--service-only requires --steps roads')
const config = JSON.parse(readFileSync(settings, 'utf8')), dir = resolve(CACHE, 'legs', line), rail = resolve(profile)
const extract = [region, resolve(CACHE, 'extracts', region)].find((f) => existsSync(f))
if (!extract || !existsSync(rail)) throw new Error(`Not found: ${extract ? rail : region}`)
if (steps.includes('trackside') && !config.trackside) throw new Error(`${line} has no trackside block`)
if (steps.includes('ground') && !config.openGround) throw new Error(`${line} has no openGround block`)
mkdirSync(dir, { recursive: true })
const file = (name, type = 'geojsonl') => resolve(dir, `${name}.${type}`)

function run(label, command, ...argv) {
  const t0 = performance.now()
  return new Promise((done, fail) => {
    const child = spawn(command, argv, { cwd: ROOT }), out = []
    child.stdout.on('data', (d) => out.push(d))
    child.stderr.on('data', (d) => out.push(d))
    child.on('error', fail)
    child.on('close', (code) => {
      const text = Buffer.concat(out).toString().trim()
      if (code) return fail(new Error(`${label} failed\n${text}`))
      console.log(`${label.padEnd(10)} ${((performance.now() - t0) / 1000).toFixed(0).padStart(3)} s  ${text.split('\n').at(-1).slice(-160)}`)
      done(text)
    })
  })
}
const python = (label, script, ...argv) => run(label, 'uv', 'run', '--with', 'pyproj', '--with', 'pillow', ...(script === 'legcrossings.py' || script === 'trackside.py' ? [] : ['--with', 'numpy', 'python']), `tools/station-refs/${script}`, line, rail, ...argv)

async function mergeLegBuildings(osmPath, overturePath, heightsPath, outPath) {
  const heights = existsSync(heightsPath) ? JSON.parse(readFileSync(heightsPath, 'utf8')) : {}
  const out = createWriteStream(outPath, { encoding: 'utf8' })
  for await (const rawLine of createInterface({ input: createReadStream(osmPath), crlfDelay: Infinity })) {
    const lineText = rawLine.replace(/^\x1e/, '').trim()
    if (!lineText) continue
    const f = JSON.parse(lineText)
    const props = f.properties ?? {}
    if (!props.height && !props['building:levels'] && props['@type'] && props['@id'] != null) {
      const h = heights[`${props['@type']}/${props['@id']}`]
      if (typeof h === 'number' && Number.isFinite(h) && h > 0 && h < 400) props.height = String(h)
    }
    out.write(JSON.stringify(f) + '\n')
  }
  for await (const rawLine of createInterface({ input: createReadStream(overturePath), crlfDelay: Infinity })) {
    const lineText = rawLine.replace(/^\x1e/, '').trim()
    if (lineText) out.write(lineText + '\n')
  }
  await new Promise((done, fail) => { out.on('error', fail); out.end(done) })
}

const wanted = Object.entries(FILES).filter(([name, [, , readers]]) => readers.some((s) => steps.includes(s)) && (name !== 'rivers' || config.towns?.rivers))
const missing = wanted.filter(([name]) => !args.includes('--keep') || !existsSync(file(name)))
let legBox = null
if (missing.length) {
  legBox = (await run('box', 'uv', 'run', '--with', 'numpy', '--with', 'pyproj', 'python', '-c', BOX, line, rail)).split('\n').at(-1)
  // The Saguenay and St Lawrence polygons extend far beyond the ride box.
  const strategy = config.scape?.completeWaterRelations ? 'smart' : 'complete_ways'
  await run('extract', 'osmium', 'extract', '-b', legBox, '-s', strategy, extract, '-o', file('leg', 'osm.pbf'), '-O', '--no-progress')
  await Promise.all(missing.map(async ([name, [filter, types]]) => {
    await run(name, 'osmium', 'tags-filter', file('leg', 'osm.pbf'), ...filter, '-o', file(name, 'osm.pbf'), '-O', '--no-progress')
    const ids = (name === 'buildings' && buildingsSupplement === 'overture') || (name === 'cover' && config.scape.lakes?.some(lake => lake.relations?.length))
    const attrs = ids ? ['-a', 'type,id'] : []
    await run(name, 'osmium', 'export', file(name, 'osm.pbf'), `--geometry-types=${types}`, ...attrs, '-f', 'geojsonseq', '-O', '-o', file(name), '--no-progress')
  }))
}
let buildingsInput = file('buildings')
if (steps.includes('towns') && buildingsSupplement === 'overture') {
  if (!legBox) legBox = (await run('box', 'uv', 'run', '--with', 'numpy', '--with', 'pyproj', 'python', '-c', BOX, line, rail)).split('\n').at(-1)
  const ovDir = resolve(CACHE, 'overture')
  mkdirSync(ovDir, { recursive: true })
  const ovGeo = resolve(ovDir, `leg-${line}.${overtureRelease}.non-osm.geojsonl`)
  const ovHeights = resolve(ovDir, `leg-${line}.${overtureRelease}.osm-heights.json`)
  await run('overture', 'uv', 'run', '--with', 'duckdb', 'python', 'tools/station-refs/overture_buildings.py', `--bbox=${legBox}`, '--release', overtureRelease, '--non-osm-only', '--out', ovGeo, '--heights-out', ovHeights, ...(args.includes('--keep') ? [] : ['--refresh']))
  buildingsInput = file('buildings-overture')
  await mergeLegBuildings(file('buildings'), ovGeo, ovHeights, buildingsInput)
}
// legroads.py leaves out what crossings.ts holds, so the crossings come first.
if (steps.includes('crossings')) await python('crossings', 'legcrossings.py', file('roads'), file('water'))
// legtowns.py keeps the houses off the streets of roads.ts.
const roads = steps.includes('roads') ? python('roads', 'legroads.py', file('roads'), ...(args.includes('--service-only') ? ['service'] : [])) : null
const townFlags = buildingsSupplement === 'overture' ? ['--buildings-supplement', 'overture', '--overture-release', overtureRelease] : []
await Promise.all([
  roads,
  steps.includes('towns') && Promise.resolve(roads).then(() => python('towns', 'legtowns.py', buildingsInput, ...(config.towns?.rivers ? [file('rivers')] : []), ...townFlags)),
  steps.includes('scape') && python('scape', 'legscape.py', file('cover')),
  steps.includes('trackside') && python('trackside', 'trackside.py'),
  steps.includes('ground') && python('ground', 'trackside.py', 'open', ...(args.includes('--pin') ? ['--pin'] : []))
])
await run('index', 'node', 'tools/station-refs/lib/lines.mjs')
// trackside.py writes the block without its cuts.
if (steps.includes('trackside')) await run('cuts', 'node', 'tools/station-packs/trackCuts.mjs', config.from)
