// Street channel: the OSM road graph within 2 km of a station, for the roads dimension of the landscape scorer.
// Cut from the same Geofabrik extract as the `osm` channel; only this derived JSON goes into git (ODbL attribution).
// Format (v1), positions in the card's track-local frame [along, left], decimetres:
//   ways:      [osmId, class, lanes (-1 untagged), widthDm (-1 untagged), oneway (1 | -1 | 0), surface, flags (1 bridge, 2 tunnel), layer, x0, y0, x1, y1, ...]
//   junctions: [x, y, degree] graph nodes where three or more road edges meet
//   joins:     [x, y] nodes where exactly two ways meet end to end (a seam the scene must hide)
//   ends:      [x, y] dead ends (degree 1)
//   signals:   [x, y] highway=traffic_signals nodes
//   crossings: [x, y, kind] highway=crossing nodes on the road graph (kind indexes crossingKinds)
//   tram:      [x0, y0, x1, y1, ...] railway=tram ways, not in tunnels
//   stops:     [x, y, kind] kind 0 bus stop, 1 tram stop
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CACHE_DIR, OSM_DIR, STREETS_DIR } from './paths.mjs'
import { cutBox, readElements, regionPath } from './extract.mjs'
import { clipLineToCircle, makeFrame } from './geo.mjs'

export const STREETS_VERSION = 1
export const STREET_RADIUS_M = 2000
export const STREET_CLASSES = [
  'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'pedestrian', 'service', 'busway', 'road',
  'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'
]
export const SURFACES = ['', 'asphalt', 'paved', 'concrete', 'paving_stones', 'sett', 'cobblestone', 'unpaved', 'gravel', 'compacted', 'other']
export const CROSSING_KINDS = ['', 'zebra', 'marked', 'uncontrolled', 'traffic_signals', 'unmarked', 'no', 'other']
const FILTER = [
  'w/highway', 'n/highway=traffic_signals,crossing,bus_stop', 'w/railway=tram', 'n/railway=tram_stop',
  'n/public_transport=platform,stop_position'
]

const dm = (v) => Math.round(v * 10)
const num = (v) => {
  const m = /^\s*([\d.]+)/.exec(String(v ?? ''))
  return m ? Number(m[1]) : null
}
const key = ([lon, lat]) => `${lon.toFixed(7)},${lat.toFixed(7)}`

function surfaceCode(s) {
  if (!s) return 0
  const i = SURFACES.indexOf(s)
  return i > 0 ? i : SURFACES.length - 1
}

function crossingKind(t) {
  const v = t.crossing_ref === 'zebra' ? 'zebra' : t.crossing ?? (t['crossing:markings'] && t['crossing:markings'] !== 'no' ? 'marked' : '')
  const i = CROSSING_KINDS.indexOf(v)
  return i >= 0 ? i : CROSSING_KINDS.length - 1
}

function run(cmd, args) {
  return execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }).toString()
}

/** 2.4 km box around the card origin, filtered to streets, signals, crossings, tram and stops, from each region. */
export function cutStreets(id, lat, lon, regions) {
  const dir = join(CACHE_DIR, 'extracts', 'streets')
  const out = join(dir, `${id}.osm.pbf`)
  if (existsSync(out)) return out
  mkdirSync(dir, { recursive: true })
  const bbox = cutBox(lat, lon, STREET_RADIUS_M * 1.2).map((v) => v.toFixed(6)).join(',')
  const parts = regions.map((r, i) => {
    const cut = join(dir, `${id}.${i}.cut.pbf`)
    const filtered = join(dir, `${id}.${i}.pbf`)
    run('osmium', ['extract', '-b', bbox, '-s', 'complete_ways', '--overwrite', '-o', cut, regionPath(r.id)])
    run('osmium', ['tags-filter', '--overwrite', '-o', filtered, cut, ...FILTER])
    rmSync(cut)
    return filtered
  })
  if (parts.length === 1) run('mv', [parts[0], out])
  else {
    run('osmium', ['merge', '--overwrite', '-o', out, ...parts])
    for (const p of parts) rmSync(p)
  }
  return out
}

/** Street graph in the card frame from Overpass-like elements (pure: no IO). */
export function deriveStreets(elements, frame, radiusM = STREET_RADIUS_M) {
  const local = (lon, lat) => frame.toTrack(lat, lon)
  const inside = ([x, y]) => Math.hypot(x, y) <= radiusM
  const ways = []
  const degree = new Map()
  const wayEnds = new Map()
  const at = new Map()
  const tram = []
  for (const e of elements) {
    if (e.type !== 'way' || !e.line) continue
    const t = e.tags
    if (t.railway === 'tram' && t.tunnel !== 'yes') {
      for (const run of clipLineToCircle(e.line.map(([lon, lat]) => local(lon, lat)), radiusM)) tram.push(run.flatMap(([x, y]) => [dm(x), dm(y)]))
      continue
    }
    const cls = STREET_CLASSES.indexOf(t.highway)
    if (cls < 0 || t.area === 'yes') continue
    const pts = e.line.map(([lon, lat]) => local(lon, lat))
    if (!pts.some(inside)) continue
    e.line.forEach((p, i) => {
      const k = key(p)
      const inner = i > 0 && i < e.line.length - 1
      degree.set(k, (degree.get(k) ?? 0) + (inner ? 2 : 1))
      at.set(k, pts[i])
      if (!inner) wayEnds.set(k, (wayEnds.get(k) ?? 0) + 1)
    })
    const flags = (t.bridge && t.bridge !== 'no' ? 1 : 0) | (t.tunnel && t.tunnel !== 'no' ? 2 : 0)
    const oneway = t.oneway === 'yes' || t.oneway === '1' || t.junction === 'roundabout' ? 1 : t.oneway === '-1' ? -1 : 0
    const lanes = num(t.lanes)
    const width = num(t.width)
    for (const run of clipLineToCircle(pts, radiusM * 1.02)) {
      ways.push([e.id, cls, lanes ?? -1, width ? dm(width) : -1, oneway, surfaceCode(t.surface), flags, Number(t.layer) || 0, ...run.flatMap(([x, y]) => [dm(x), dm(y)])])
    }
  }
  const junctions = []
  const joins = []
  const ends = []
  for (const [k, d] of degree) {
    const p = at.get(k)
    if (!inside(p)) continue
    if (d >= 3) junctions.push([dm(p[0]), dm(p[1]), d])
    else if (d === 2 && wayEnds.get(k) === 2) joins.push([dm(p[0]), dm(p[1])])
    else if (d === 1) ends.push([dm(p[0]), dm(p[1])])
  }
  const signals = []
  const crossings = []
  const stops = []
  for (const e of elements) {
    if (e.type !== 'node') continue
    const t = e.tags
    const p = local(e.lon, e.lat)
    if (!inside(p)) continue
    const onRoad = degree.has(key([e.lon, e.lat]))
    if (t.highway === 'traffic_signals') signals.push([dm(p[0]), dm(p[1])])
    else if (t.highway === 'crossing' && onRoad) crossings.push([dm(p[0]), dm(p[1]), crossingKind(t)])
    if (t.highway === 'bus_stop' || (t.public_transport === 'platform' && t.bus === 'yes')) stops.push([dm(p[0]), dm(p[1]), 0])
    else if (t.railway === 'tram_stop' || (t.public_transport === 'platform' && t.tram === 'yes')) stops.push([dm(p[0]), dm(p[1]), 1])
  }
  return { ways, junctions, joins, ends, signals, crossings, tram, stops }
}

/** Write docs/landscape/stations/streets/<id>.json from the station's card frame and the regional extract. */
export async function writeStreets(st, regions, osmDataTimestamp) {
  const card = JSON.parse(readFileSync(join(OSM_DIR, `${st.id}.json`), 'utf8'))
  const [lat0, lon0] = card.frame.origin
  const frame = makeFrame(lat0, lon0, card.frame.travelBearingDeg)
  const elements = await readElements(cutStreets(st.id, lat0, lon0, regions))
  const s = deriveStreets(elements, frame)
  const out = {
    v: STREETS_VERSION,
    id: st.id,
    name: card.name,
    source: `OpenStreetMap, Geofabrik extract ${regions.map((r) => r.id).join('+')}`,
    attribution: '© OpenStreetMap contributors',
    license: 'ODbL 1.0',
    licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
    copyrightUrl: 'https://www.openstreetmap.org/copyright',
    osmDataTimestamp,
    radiusM: STREET_RADIUS_M,
    frame: { origin: card.frame.origin, travelBearingDeg: card.frame.travelBearingDeg, local: card.frame.local },
    format: 'see tools/station-refs/lib/streets.mjs (v1): positions in decimetres',
    classes: STREET_CLASSES,
    surfaces: SURFACES,
    crossingKinds: CROSSING_KINDS,
    ...s
  }
  mkdirSync(STREETS_DIR, { recursive: true })
  const body = JSON.stringify(out)
  writeFileSync(join(STREETS_DIR, `${st.id}.json`), body + '\n')
  return { id: st.id, kb: Math.round(body.length / 1024), ways: s.ways.length, junctions: s.junctions.length, joins: s.joins.length, ends: s.ends.length, signals: s.signals.length, crossings: s.crossings.length, tram: s.tram.length, stops: s.stops.length }
}
