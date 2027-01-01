import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cachePath, fetchJson, readCache, writeCache } from './http.mjs'
import {
  centroid,
  haversineM,
  joinRings,
  lineLength,
  lineLengthInsideCircle,
  makeFrame,
  polygonArea,
  principalAxisDeg,
  round,
  simplifyIndices
} from './geo.mjs'
import { TOOL_DIR } from './paths.mjs'

export const RADIUS_M = 2000
export const FAR_RADIUS_M = 5000
export const OUTER_RADIUS_M = 10000
export const NEAR_RING_M = 500
export const ATTRIBUTION = {
  source: 'OpenStreetMap contributors via the Overpass API',
  attribution: '© OpenStreetMap contributors',
  license: 'ODbL 1.0',
  licenseUrl: 'https://opendatacommons.org/licenses/odbl/',
  copyrightUrl: 'https://www.openstreetmap.org/copyright'
}

// Order reflects what answered from this network on 2026-12-15 (see docs/landscape/stations/README.md).
const ENDPOINTS = [
  { url: 'https://overpass.openstreetmap.fr/api/interpreter' },
  { url: 'https://maps.mail.ru/osm/tools/overpass/api/interpreter' },
  { url: 'https://overpass-api.de/api/interpreter' },
  { url: 'https://overpass.private.coffee/api/interpreter' },
  { url: 'https://overpass.osm.ch/api/interpreter', countries: ['Switzerland'] },
  { url: 'https://overpass.atownsend.org.uk/api/interpreter', countries: ['UK', 'Scotland, UK'] }
]

export const endpointLog = []

export async function overpass(query, country) {
  const errors = []
  // A national mirror is the least busy one: ask it before the worldwide servers.
  const usable = ENDPOINTS.filter((ep) => !ep.countries || ep.countries.includes(country)).sort((a, b) => Number(!a.countries) - Number(!b.countries))
  for (const ep of usable) {
    const res = await fetchJson(ep.url, {
      method: 'POST',
      body: new URLSearchParams({ data: query }),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      minGapMs: 8000,
      retries: 1,
      timeoutMs: 200000
    })
    endpointLog.push({ endpoint: ep.url, ok: res.ok, error: res.ok ? undefined : res.error?.slice(0, 120) })
    if (res.ok && !res.json.remark?.includes('error')) return { json: res.json, endpoint: ep.url }
    errors.push(`${ep.url}: ${res.ok ? res.json.remark : res.error}`)
  }
  throw new Error(`all Overpass endpoints failed:\n  ${errors.join('\n  ')}`)
}

const STOP_WORDS = new Set([
  'hbf', 'hb', 'hauptbahnhof', 'bahnhof', 'station', 'railway', 'rail', 'central', 'centar', 'centralna', 'centrale',
  'gare', 'stazione', 'estacion', 'estacao', 'vokzal', 'yht', 'gar', 'dworzec', 'glowny', 'main', 'terminal', 'union',
  'de', 'la', 'le', 'the', 'di', 'do', 'da', 'of', 'nadrazi', 'hlavni', 'pu', 'jr', 'centro', 'garcentral', 'portal'
])

export function normalizeName(s) {
  return (s ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[駅站]$/u, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function tokens(s) {
  return normalizeName(s)
    .split(' ')
    .filter((t) => t && !STOP_WORDS.has(t))
}

export function nameScore(wanted, tags) {
  const cands = Object.entries(tags)
    .filter(([k]) => k === 'name' || k.startsWith('name:') || k === 'official_name' || k === 'alt_name' || k === 'short_name')
    .map(([, v]) => v)
  let best = 0
  for (const w of wanted) {
    const wt = tokens(w)
    const wn = normalizeName(w)
    if (!wn) continue
    for (const c of cands) {
      const cn = normalizeName(c)
      if (cn === wn) return 1
      const ct = tokens(c)
      if (!wt.length || !ct.length) continue
      const hit = wt.filter((t) => ct.includes(t)).length
      const s = hit / Math.max(wt.length, ct.length)
      if (/[\p{Script=Han}]/u.test(wn) && (cn.includes(wn) || wn.includes(cn))) best = Math.max(best, 0.9)
      best = Math.max(best, s)
    }
  }
  return best
}

function loadOverrides() {
  const p = join(TOOL_DIR, 'overrides.json')
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {}
}

/** Find the real OSM station near the rounded route-table coordinate. */
export async function resolveStation(st, { refresh = false, elements = null } = {}) {
  const override = loadOverrides()[st.id]
  if (override?.lat != null) {
    return {
      lat: override.lat, lon: override.lon, method: 'override', note: override.note,
      ...(override.travelBearingDeg == null ? {} : { axis: { bearingDeg: override.travelBearingDeg, source: override.note } }),
      offsetFromTableM: Math.round(haversineM(st.lat, st.lon, override.lat, override.lon))
    }
  }
  const path = cachePath('osm-resolve', st.id)
  let data = refresh || elements ? undefined : readCache(path)
  let endpoint = elements ? 'regional extract' : 'cache'
  if (elements) {
    data = {
      elements: elements
        .filter((el) => el.tags && (/^(station|halt)$/.test(el.tags.railway ?? '') || el.tags.public_transport === 'station' || el.tags.building === 'train_station'))
        .map((el) => {
          if (el.lat != null) return el
          const ring = el.polygons ? el.polygons[0][0] : el.line
          return { ...el, center: { lon: ring.reduce((s, p) => s + p[0], 0) / ring.length, lat: ring.reduce((s, p) => s + p[1], 0) / ring.length } }
        })
        .filter((el) => haversineM(st.lat, st.lon, el.lat ?? el.center.lat, el.lon ?? el.center.lon) <= 4500)
    }
  }
  if (!data) {
    const q = `[out:json][timeout:90];(nwr["railway"~"^(station|halt)$"](around:4500,${st.lat},${st.lon});nwr["public_transport"="station"](around:4500,${st.lat},${st.lon});nwr["building"="train_station"](around:4500,${st.lat},${st.lon}););out tags center;`
    const res = await overpass(q, st.country)
    data = res.json
    endpoint = res.endpoint
    writeCache(path, data)
  }
  const wanted = [st.name, st.localName, ...(st.name.split('/').map((s) => s.trim()))].filter(Boolean)
  let best = null
  for (const el of data.elements) {
    const t = el.tags ?? {}
    const lat = el.lat ?? el.center?.lat
    const lon = el.lon ?? el.center?.lon
    if (lat == null) continue
    const kind = t.station ?? ''
    if (/subway|light_rail|monorail|funicular/.test(kind) || t.subway === 'yes' || t.tram === 'yes' && t.train !== 'yes') continue
    if (t.railway === 'tram_stop' || t.highway === 'bus_stop') continue
    const ns = nameScore(wanted, t)
    const dist = haversineM(st.lat, st.lon, lat, lon)
    let score = ns * 3 - dist / 3000
    if (t.railway === 'station') score += 0.4
    if (t.train === 'yes') score += 0.3
    if (t.building === 'train_station') score += 0.1
    if (el.type === 'node') score += 0.05
    if (!best || score > best.score) best = { score, ns, dist, el, lat, lon }
  }
  if (!best || (best.ns < 0.3 && best.dist > 1800)) {
    return { lat: st.lat, lon: st.lon, method: 'table-fallback', note: 'no matching railway station in OSM within 4.5 km of the route-table point', offsetFromTableM: 0, endpoint }
  }
  const t = best.el.tags ?? {}
  return {
    lat: round(best.lat, 6),
    lon: round(best.lon, 6),
    method: best.ns >= 0.3 ? 'name-match' : 'nearest-train-station',
    nameScore: round(best.ns, 2),
    osm: `${best.el.type}/${best.el.id}`,
    osmName: t.name,
    osmNameEn: t['name:en'],
    wikidata: t.wikidata,
    wikipedia: t.wikipedia,
    offsetFromTableM: Math.round(best.dist),
    endpoint
  }
}

export async function fetchArea(st, point, { refresh = false } = {}) {
  const path = cachePath('osm-raw', st.id)
  if (!refresh) {
    const hit = readCache(path)
    if (hit && hit.center?.lat === point.lat && hit.center?.lon === point.lon) return hit
  }
  const dLat = ((RADIUS_M * 1.02) / 6371008.8) * (180 / Math.PI)
  const dLon = dLat / Math.cos((point.lat * Math.PI) / 180)
  const bbox = [point.lat - dLat, point.lon - dLon, point.lat + dLat, point.lon + dLon].map((v) => v.toFixed(6)).join(',')
  const a = bbox
  const near = `around:600,${point.lat},${point.lon}`
  const q = `[out:json][timeout:180][maxsize:1073741824];
(
  way["building"](${a});
  relation["building"](${a});
  way["building:part"](${near});
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|service|road|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|footway|cycleway)$"](${a});
  way["railway"~"^(rail|light_rail|subway|tram|narrow_gauge|platform|station|construction|disused|preserved)$"](${a});
  way["public_transport"="platform"](${a});
  nwr["railway"~"^(station|halt)$"](${a});
  way["man_made"~"^(canopy|bridge|pier|breakwater)$"](${a});
  way["natural"~"^(water|wood|scrub|grassland|heath|wetland|beach|sand|bare_rock|coastline)$"](${a});
  relation["natural"~"^(water|wood|scrub|grassland|heath|wetland|beach|sand|bare_rock)$"](${a});
  way["waterway"~"^(river|canal|stream|riverbank|dock|ditch|drain)$"](${a});
  way["landuse"](${a});
  relation["landuse"](${a});
  way["leisure"~"^(park|garden|pitch|stadium|golf_course|playground|nature_reserve|marina)$"](${a});
  relation["leisure"~"^(park|garden|nature_reserve|stadium)$"](${a});
  way["amenity"~"^(parking|university|school|hospital|grave_yard)$"](${a});
  nwr["tourism"~"^(attraction|museum|viewpoint|artwork|gallery|zoo|theme_park)$"](${a});
  nwr["historic"~"^(monument|memorial|castle|church|city_gate|building|ruins|fort|tower)$"](${a});
  nwr["amenity"="place_of_worship"](${a});
  nwr["man_made"~"^(tower|chimney|water_tower|lighthouse|mast|communications_tower)$"](${a});
)->.all;
node.all;
out tags;
way.all;
out tags geom;
rel.all;
out body geom;`
  const res = await overpass(q, st.country)
  const raw = {
    center: { lat: point.lat, lon: point.lon },
    endpoint: res.endpoint,
    osmBase: res.json.osm3s?.timestamp_osm_base,
    fetchedAt: new Date().toISOString().slice(0, 10),
    elements: res.json.elements
  }
  writeCache(path, raw)
  return raw
}

/** 2-5 km ring: buildings as tags + bounding box only (small payload), plus landmarks. */
export async function fetchFar(st, point, { refresh = false } = {}) {
  const path = cachePath('osm-far', st.id)
  if (!refresh) {
    const hit = readCache(path)
    if (hit && hit.center?.lat === point.lat && hit.center?.lon === point.lon) return hit
  }
  const dLat = ((FAR_RADIUS_M * 1.01) / 6371008.8) * (180 / Math.PI)
  const dLon = dLat / Math.cos((point.lat * Math.PI) / 180)
  const bbox = [point.lat - dLat, point.lon - dLon, point.lat + dLat, point.lon + dLon].map((v) => v.toFixed(6)).join(',')
  const q = `[out:json][timeout:180][maxsize:1073741824][bbox:${bbox}];
(
  way["building"];
  relation["building"];
)->.b;
.b out tags bb;
(
  nwr["man_made"~"^(tower|chimney|water_tower|lighthouse|communications_tower)$"];
  nwr["tourism"~"^(attraction|museum|viewpoint)$"]["wikidata"];
  nwr["historic"]["wikidata"];
  nwr["amenity"="place_of_worship"]["wikidata"];
  nwr["natural"="peak"]["name"];
)->.l;
.l out tags center;`
  const res = await overpass(q, st.country)
  const raw = {
    center: { lat: point.lat, lon: point.lon },
    endpoint: res.endpoint,
    osmBase: res.json.osm3s?.timestamp_osm_base,
    fetchedAt: new Date().toISOString().slice(0, 10),
    elements: res.json.elements
  }
  writeCache(path, raw)
  return raw
}

const AREA_KEYS = ['building', 'building:part', 'landuse', 'leisure', 'amenity', 'man_made', 'public_transport', 'area', 'tourism', 'historic']

function splitNulls(geom, frame) {
  const parts = []
  let cur = []
  for (const g of geom ?? []) {
    if (!g) {
      if (cur.length > 1) parts.push(cur)
      cur = []
    } else cur.push(frame.toEN(g.lat, g.lon))
  }
  if (cur.length > 1) parts.push(cur)
  return parts
}

function isAreaWay(el) {
  const g = el.geometry
  if (!g || g.length < 4 || !g[0] || !g[g.length - 1]) return false
  const closed = g[0].lat === g[g.length - 1].lat && g[0].lon === g[g.length - 1].lon
  if (!closed) return false
  const t = el.tags ?? {}
  if (t.area === 'no') return false
  if (t.highway && t.area !== 'yes') return false
  if (t.railway && t.railway !== 'platform' && t.railway !== 'station') return false
  if (t.natural === 'coastline' || t.waterway && !['riverbank', 'dock'].includes(t.waterway)) return false
  return AREA_KEYS.some((k) => t[k]) || t.natural || t.waterway || t.railway === 'platform'
}

export function toFeatures(raw, frame) {
  const feats = []
  for (const el of raw.elements) {
    const tags = el.tags ?? {}
    const id = `${el.type}/${el.id}`
    if (el.line) {
      feats.push({ id, tags, kind: 'line', lines: [el.line.map(([lon, lat]) => frame.toEN(lat, lon))] })
      continue
    }
    if (el.polygons) {
      const rings = el.polygons.flat().map((r) => r.map(([lon, lat]) => frame.toEN(lat, lon)))
      feats.push({ id, tags, kind: 'area', rings })
      continue
    }
    if (el.type === 'node') {
      feats.push({ id, tags, kind: 'point', pt: frame.toEN(el.lat, el.lon) })
    } else if (el.type === 'way') {
      const parts = splitNulls(el.geometry, frame)
      if (!parts.length) continue
      if (isAreaWay(el)) feats.push({ id, tags, kind: 'area', rings: parts })
      else feats.push({ id, tags, kind: 'line', lines: parts })
    } else if (el.type === 'relation') {
      const segs = []
      for (const m of el.members ?? []) {
        if (m.type !== 'way' || !m.geometry) continue
        segs.push(...splitNulls(m.geometry, frame))
      }
      const rings = joinRings(segs, 0.05)
      const unclosed = segs.length && !rings.length
      if (rings.length) feats.push({ id, tags, kind: 'area', rings })
      else if (unclosed) feats.push({ id, tags, kind: 'line', lines: segs })
      else if (el.center) feats.push({ id, tags, kind: 'point', pt: frame.toEN(el.center.lat, el.center.lon) })
    }
  }
  return feats
}

function pointInRing(p, ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Area of an even-odd ring set: rings inside the largest ring count as holes. */
export function ringsArea(rings) {
  const sorted = rings.map((r) => ({ r, a: polygonArea(r) })).sort((x, y) => y.a - x.a)
  const outer = sorted[0]
  let area = 0
  for (const { r, a } of sorted) area += r === outer.r || !pointInRing(centroid(r), outer.r) ? a : -a
  return Math.max(0, area)
}

export function featureCentre(f) {
  if (f.kind === 'point') return f.pt
  if (f.kind === 'area') return centroid(f.rings.reduce((a, b) => (b.length > a.length ? b : a)))
  const all = f.lines.flat()
  return all[Math.floor(all.length / 2)]
}

export const LANDUSE_CLASS = (t) => {
  if (t.natural === 'water' || t.waterway === 'riverbank' || t.waterway === 'dock' || t.landuse === 'reservoir' || t.landuse === 'basin') return 'water'
  if (t.landuse === 'residential' || t.landuse === 'garages') return 'residential'
  if (['commercial', 'retail'].includes(t.landuse)) return 'commercial'
  if (['industrial', 'port', 'depot', 'quarry', 'landfill'].includes(t.landuse)) return 'industrial'
  if (t.landuse === 'railway') return 'railway'
  if (['construction', 'brownfield', 'greenfield'].includes(t.landuse)) return 'construction'
  if (['farmland', 'farmyard', 'meadow', 'orchard', 'vineyard', 'allotments', 'greenhouse_horticulture', 'plant_nursery', 'aquaculture', 'paddy', 'rice'].includes(t.landuse)) return 'farmland'
  if (t.landuse === 'forest' || t.natural === 'wood') return 'forest'
  if (t.landuse === 'cemetery' || t.amenity === 'grave_yard') return 'cemetery'
  if (['grass', 'recreation_ground', 'village_green'].includes(t.landuse) || ['park', 'garden', 'pitch', 'golf_course', 'playground', 'nature_reserve', 'stadium'].includes(t.leisure) || t.natural === 'grassland' || t.natural === 'heath') return 'park'
  if (['scrub', 'wetland'].includes(t.natural)) return 'scrub'
  if (['beach', 'sand', 'bare_rock'].includes(t.natural)) return 'bare'
  if (['education', 'institutional', 'religious', 'military'].includes(t.landuse) || ['university', 'school', 'hospital'].includes(t.amenity)) return 'civic'
  if (t.amenity === 'parking') return 'parking'
  return null
}

export const MAJOR_ROADS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']
export const MINOR_ROADS = ['unclassified', 'residential', 'living_street', 'pedestrian', 'service', 'road']

export function heightOf(t) {
  const h = parseFloat(String(t.height ?? '').replace(/[^0-9.]/g, ''))
  if (Number.isFinite(h) && h > 0 && h < 1000) return { h, src: 'height' }
  const lv = parseFloat(t['building:levels'])
  if (Number.isFinite(lv) && lv > 0 && lv < 250) {
    const roof = parseFloat(t['roof:levels'])
    return { h: (lv + (Number.isFinite(roof) ? roof * 0.5 : 0)) * 3.2, src: 'levels', levels: lv }
  }
  return null
}

/** Pick the main track axis near the station and orient it with the direction of travel. */
export function travelAxis(feats, st) {
  const lines = []
  for (const f of feats) {
    const t = f.tags
    if (f.kind !== 'line' || t.railway !== 'rail' || ['yard', 'siding', 'spur'].includes(t.service)) continue
    for (const l of f.lines) {
      const near = l.filter((p) => Math.hypot(p[0], p[1]) < 450)
      if (near.length >= 2) lines.push(near)
    }
  }
  const tA = (st.bearingFromPrevDeg * Math.PI) / 180
  const tB = (st.bearingToNextDeg * Math.PI) / 180
  const routeBearing = ((Math.atan2(Math.sin(tA) + Math.sin(tB), Math.cos(tA) + Math.cos(tB)) * 180) / Math.PI + 360) % 360
  const axis = principalAxisDeg(lines)
  if (axis == null) return { bearingDeg: round(routeBearing, 1), source: 'route-bearing (no main rail line within 450 m)' }
  const diff = (a, b) => Math.abs(((a - b + 540) % 360) - 180)
  const sep = diff(axis, routeBearing)
  const oriented = sep <= 90 ? axis : (axis + 180) % 360
  const nearPerp = Math.abs(sep - 90) < 15
  if (nearPerp) {
    console.warn(`[travelAxis] ${st.id}: track axis ${round(axis, 1)}° is near-perpendicular (${round(sep, 1)}°) to route chord ${round(routeBearing, 1)}° — verify travelBearingDeg against traced departure rail (never trust chord dot-product alone!)`)
  }
  return {
    bearingDeg: round(oriented, 1),
    source: 'osm main-line axis within 450 m, oriented by the route bearing',
    routeBearingDeg: round(routeBearing, 1),
    ...(nearPerp ? { nearPerpendicularWarning: true } : {})
  }
}

export { lineLength, lineLengthInsideCircle, makeFrame, simplifyIndices, polygonArea, round, haversineM }
