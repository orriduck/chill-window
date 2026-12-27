import { execFile, execFileSync } from 'node:child_process'
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { USER_AGENT } from './http.mjs'
import { CACHE_DIR, TOOL_DIR } from './paths.mjs'

export const DEFAULT_OVERTURE_RELEASE = '2026-12-16.0'

export function overtureAttribution(release = DEFAULT_OVERTURE_RELEASE) {
  return {
    source: `OpenStreetMap contributors via Geofabrik + Overture Maps buildings (${release})`,
    attribution: `Overture Maps Foundation (overturemaps.org, release ${release}, ODbL 1.0); © OpenStreetMap contributors (ODbL 1.0); Microsoft ML Buildings (ODbL 1.0); Esri Community Maps contributors (CC BY 4.0); USGS 3DEP (Public Domain)`,
    license: 'ODbL 1.0',
    licenseUrl: 'https://opendatacommons.org/licenses/odbl/',
    copyrightUrl: 'https://www.openstreetmap.org/copyright',
    overtureRelease: release
  }
}

export function overtureCacheDir() {
  return join(CACHE_DIR, 'overture')
}

// Regional OSM extracts from Geofabrik, cut locally with osmium-tool (brew install osmium-tool).
// Raw .osm.pbf files live in .cache/station-refs/extracts and never go into git.
const DIR = join(CACHE_DIR, 'extracts')
const INDEX_URL = 'https://download.geofabrik.de/index-v1.json'
export const CUT_HALF_M = 14500
const FILTER = [
  'nwr/building', 'w/building:part', 'w/highway', 'w/railway', 'n/railway=station,halt', 'nwr/public_transport=station,platform',
  'nwr/man_made', 'nwr/natural', 'w/waterway', 'nwr/landuse', 'nwr/leisure', 'nwr/tourism', 'nwr/historic',
  'nwr/amenity=parking,university,school,hospital,grave_yard,place_of_worship'
]

function run(cmd, args) {
  return execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }).toString()
}

export function hasOsmium() {
  try {
    run('osmium', ['--version'])
    return true
  } catch {
    return false
  }
}

let index = null
function loadIndex() {
  if (index) return index
  const path = join(DIR, 'index-v1.json')
  if (!existsSync(path)) {
    mkdirSync(DIR, { recursive: true })
    run('curl', ['-sfL', '-m', '120', '-A', USER_AGENT, '-o', path, INDEX_URL])
  }
  index = JSON.parse(readFileSync(path, 'utf8')).features.filter((f) => f.geometry && f.properties.urls?.pbf)
  for (const f of index) f.area = geomArea(f.geometry)
  return index
}

function inRing(p, ring) {
  let ins = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) ins = !ins
  }
  return ins
}
const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
const inGeom = (p, g) => polys(g).some((poly) => inRing(p, poly[0]) && !poly.slice(1).some((h) => inRing(p, h)))
function geomArea(g) {
  let a = 0
  for (const poly of polys(g)) {
    const r = poly[0]
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1])
  }
  return Math.abs(a / 2)
}

export function cutBox(lat, lon, halfM = CUT_HALF_M) {
  const dLat = (halfM / 6371008.8) * (180 / Math.PI)
  const dLon = dLat / Math.cos((lat * Math.PI) / 180)
  return [lon - dLon, lat - dLat, lon + dLon, lat + dLat]
}

/**
 * Smallest Geofabrik region holding the station, plus neighbours that hold the corners of the cut box.
 * A corner region more than 4x larger than the station's region is skipped (usually open sea or a huge parent).
 */
export function regionsFor(st) {
  const feats = loadIndex()
  const [w, s, e, n] = cutBox(st.lat, st.lon)
  const pts = [[st.lon, st.lat], [w, s], [e, s], [w, n], [e, n]]
  const out = []
  let base = 0
  pts.forEach((p, k) => {
    const r = feats.filter((f) => inGeom(p, f.geometry)).sort((a, b) => a.area - b.area)[0]
    if (!r) return
    if (k === 0) base = r.area
    if ((k === 0 || r.area <= base * 4) && !out.some((x) => x.id === r.properties.id)) out.push({ id: r.properties.id, url: r.properties.urls.pbf })
  })
  return out
}

export function regionPath(id) {
  return join(DIR, `${id.replace(/\//g, '_')}.osm.pbf`)
}

export function ensureRegion(region) {
  const path = regionPath(region.id)
  const part = `${path}.part`
  // A parallel `prefetch` may be writing this file: wait while the partial file keeps growing.
  while (!existsSync(path) && existsSync(part) && Date.now() - statSync(part).mtimeMs < 60000) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000)
  }
  if (existsSync(path)) return path
  mkdirSync(DIR, { recursive: true })
  run('curl', ['-sfL', '-C', '-', '--retry', '3', '-A', USER_AGENT, '-o', part, region.url])
  renameSync(part, path)
  return path
}

export function stationPbf(id) {
  return join(DIR, 'stations', `${id}.osm.pbf`)
}

function overrideCenter(st) {
  const p = join(TOOL_DIR, 'overrides.json')
  if (!existsSync(p)) return st
  const o = JSON.parse(readFileSync(p, 'utf8'))[st.id]
  return o?.lat != null && o?.lon != null ? { lat: o.lat, lon: o.lon } : st
}

/** Cut the 23 km box around the route-table (or override) point from each region, filter to the tags we use, merge. */
export function cutStation(st, regions) {
  const out = stationPbf(st.id)
  if (existsSync(out)) return out
  mkdirSync(join(DIR, 'stations'), { recursive: true })
  const c = overrideCenter(st)
  const bbox = cutBox(c.lat, c.lon).map((v) => v.toFixed(6)).join(',')
  const parts = []
  regions.forEach((r, i) => {
    const cut = join(DIR, 'stations', `${st.id}.${i}.cut.pbf`)
    const filtered = join(DIR, 'stations', `${st.id}.${i}.pbf`)
    run('osmium', ['extract', '-b', bbox, '-s', 'smart', '--overwrite', '-o', cut, regionPath(r.id)])
    run('osmium', ['tags-filter', '--overwrite', '-o', filtered, cut, ...FILTER])
    rmSync(cut)
    parts.push(filtered)
  })
  if (parts.length === 1) renameSync(parts[0], out)
  else {
    run('osmium', ['merge', '--overwrite', '-o', out, ...parts])
    for (const p of parts) rmSync(p)
  }
  return out
}

function featureToElement(f) {
  const { '@type': type, '@id': id, ...tags } = f.properties ?? {}
  const g = f.geometry
  if (!g) return null
  if (g.type === 'Point') return { type: 'node', id, tags, lat: g.coordinates[1], lon: g.coordinates[0] }
  if (g.type === 'LineString') return { type: 'way', id, tags, line: g.coordinates }
  if (g.type === 'Polygon' || g.type === 'MultiPolygon') return { type: type === 'relation' ? 'relation' : 'way', id, tags, polygons: polys(g) }
  return null
}

/** Parse newline-delimited GeoJSON (geojsonseq) text into Overpass-like elements. */
export function parseGeojsonSeq(text) {
  const elements = []
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/^\x1e/, '').trim()
    if (!line) continue
    const el = featureToElement(JSON.parse(line))
    if (el) elements.push(el)
  }
  return elements
}

export async function readGeojsonSeq(path) {
  const elements = []
  const rl = createInterface({ input: createReadStream(path), crlfDelay: Infinity })
  for await (const rawLine of rl) {
    const line = rawLine.replace(/^\x1e/, '').trim()
    if (!line) continue
    const el = featureToElement(JSON.parse(line))
    if (el) elements.push(el)
  }
  return elements
}

/** Stream osmium's GeoJSON export as Overpass-like elements: node / way / relation with geometry. */
export async function readElements(pbf) {
  const geo = pbf.replace(/\.osm\.pbf$/, '.geojsonseq')
  if (!existsSync(geo) || statSync(geo).mtimeMs < statSync(pbf).mtimeMs) {
    run('osmium', ['export', '--overwrite', '-f', 'geojsonseq', '-x', 'print_record_separator=false', '-a', 'type,id', '--geometry-types', 'point,linestring,polygon', '-o', geo, pbf])
  }
  return readGeojsonSeq(geo)
}

/**
 * Keep every Geofabrik OSM element intact, backfill missing `height` tags on OSM buildings from Overture's
 * `osm_record_id -> height` map, and append only non-OSM Overture building footprints.
 */
export function mergeOvertureSupplement(elements, supplementElements, osmHeights = {}) {
  let backfilledHeights = 0
  const existingKeys = new Set()
  const merged = elements.map((el) => {
    const key = `${el.type}/${el.id}`
    existingKeys.add(key)
    const tags = el.tags ?? {}
    if (tags.building && tags.building !== 'no' && !tags.height && !tags['building:levels']) {
      const h = osmHeights[key]
      if (typeof h === 'number' && Number.isFinite(h) && h > 0 && h < 400) {
        backfilledHeights++
        return { ...el, tags: { ...tags, height: String(h) } }
      }
    }
    return el
  })
  let added = 0
  for (const el of supplementElements) {
    const key = `${el.type}/${el.id}`
    if (existingKeys.has(key)) continue
    if (!el.tags?.building || el.tags.building === 'no') continue
    existingKeys.add(key)
    merged.push(el)
    added++
  }
  return { elements: merged, added, backfilledHeights }
}

export async function fetchOvertureSupplement(id, bbox, { release = DEFAULT_OVERTURE_RELEASE, refresh = false } = {}) {
  const cacheDir = overtureCacheDir()
  mkdirSync(cacheDir, { recursive: true })
  const geoPath = join(cacheDir, `${id}.${release}.non-osm.geojsonl`)
  const heightsPath = join(cacheDir, `${id}.${release}.osm-heights.json`)
  const bboxArg = bbox.map((v) => Number(v).toFixed(6)).join(',')
  const args = [
    'run', '--with', 'duckdb', 'python', join(TOOL_DIR, 'overture_buildings.py'),
    `--bbox=${bboxArg}`, '--release', release, '--non-osm-only',
    '--out', geoPath, '--heights-out', heightsPath,
    ...(refresh ? ['--refresh'] : [])
  ]
  run('uv', args)
  const elements = await readGeojsonSeq(geoPath)
  const osmHeights = existsSync(heightsPath) ? JSON.parse(readFileSync(heightsPath, 'utf8')) : {}
  return { geoPath, heightsPath, elements, osmHeights, release }
}

export async function applyOvertureSupplement(st, elements, { release = DEFAULT_OVERTURE_RELEASE, refresh = false, bbox = null } = {}) {
  const c = overrideCenter(st)
  const box = bbox ?? cutBox(c.lat, c.lon)
  const fetched = await fetchOvertureSupplement(st.id, box, { release, refresh })
  const merged = mergeOvertureSupplement(elements, fetched.elements, fetched.osmHeights)
  return { ...merged, release: fetched.release, geoPath: fetched.geoPath, heightsPath: fetched.heightsPath }
}

export function regionTimestamp(id) {
  try {
    return run('osmium', ['fileinfo', '-g', 'header.option.osmosis_replication_timestamp', regionPath(id)]).trim() || undefined
  } catch {
    return undefined
  }
}

export function dropRegion(id) {
  rmSync(regionPath(id), { force: true })
}

/** Download regions ahead of the cutting run, `jobs` at a time (Geofabrik serves about 0.8 MB/s per connection). */
export async function prefetch(regions, jobs = 3, skip = () => false) {
  mkdirSync(DIR, { recursive: true })
  const queue = regions.filter((r) => !existsSync(regionPath(r.id)))
  const worker = async () => {
    while (queue.length) {
      const r = queue.shift()
      if (skip(r) || existsSync(regionPath(r.id))) continue
      const part = `${regionPath(r.id)}.part`
      await new Promise((resolve) =>
        execFile('curl', ['-sfL', '-C', '-', '--retry', '3', '-A', USER_AGENT, '-o', part, r.url], (err) => {
          if (!err) renameSync(part, regionPath(r.id))
          console.log(`${err ? 'FAILED' : 'ok'} ${r.id}`)
          resolve()
        })
      )
    }
  }
  await Promise.all(Array.from({ length: jobs }, worker))
}
