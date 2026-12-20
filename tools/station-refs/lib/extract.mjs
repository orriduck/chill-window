import { execFile, execFileSync } from 'node:child_process'
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { USER_AGENT } from './http.mjs'
import { CACHE_DIR, TOOL_DIR } from './paths.mjs'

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

/** Stream osmium's GeoJSON export as Overpass-like elements: node / way / relation with geometry. */
export async function readElements(pbf) {
  const geo = pbf.replace(/\.osm\.pbf$/, '.geojsonseq')
  if (!existsSync(geo) || statSync(geo).mtimeMs < statSync(pbf).mtimeMs) {
    run('osmium', ['export', '--overwrite', '-f', 'geojsonseq', '-x', 'print_record_separator=false', '-a', 'type,id', '--geometry-types', 'point,linestring,polygon', '-o', geo, pbf])
  }
  const elements = []
  const rl = createInterface({ input: createReadStream(geo), crlfDelay: Infinity })
  for await (const line of rl) {
    if (!line) continue
    const f = JSON.parse(line)
    const { '@type': type, '@id': id, ...tags } = f.properties
    const g = f.geometry
    if (g.type === 'Point') elements.push({ type: 'node', id, tags, lat: g.coordinates[1], lon: g.coordinates[0] })
    else if (g.type === 'LineString') elements.push({ type: 'way', id, tags, line: g.coordinates })
    else if (g.type === 'Polygon' || g.type === 'MultiPolygon') elements.push({ type: type === 'relation' ? 'relation' : 'way', id, tags, polygons: polys(g) })
  }
  return elements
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
