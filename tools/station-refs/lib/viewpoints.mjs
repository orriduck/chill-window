// Matched-viewpoint references (.agents/skills/landscape-acceptance/SKILL.md, "Matched viewpoints"): pictures with a
// known camera position and heading, turned into the station's track-local frame so the scorer can render the scene
// from the same camera. Links and poses only; the images stay in .cache/ (COLLECTING.md section 1).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cachedJson } from './http.mjs'
import { haversineM, makeFrame } from './geo.mjs'
import { OSM_DIR, REFS_DIR } from './paths.mjs'

const RADIUS_M = 400
const MAX_VIEWPOINTS = 8
const STREET_EYE_M = 2.2
/** A camera this close to the main-line axis is inside the consist or under the tracks (station subways). */
const TRACK_CLEAR_M = 6

/** The fixed shots (VERIFY.md section 3) and how to get a reference with a known camera for each. */
const SHOT_SOURCES = {
  platform: 'Commons platform photo: add it to refs/<id>.manual.json "viewpoints" with lat, lon and heading read off the OSM map (platform number, canopy line)',
  arrive: 'Cab-ride or window video in the card (look only): note the timestamp and the route distance in "viewpoints" with "serves": ["arrive"]; no frame is copied',
  depart: 'As arrive, for the departure side',
  exterior: 'Google Earth view at the station building (look only): pass it with --earth-view; or a Commons exterior photo with its camera point',
  skyline: 'Commons or Panoramax photo from a raised point (bridge, tower) looking at the skyline bearing in the card; add its camera point and heading',
  aerial: 'Google Earth oblique view (look only, --earth-view) or a Commons aerial photo with a known camera point',
  horizon: 'Panoramax 360° picture from a raised open point within 2 km, or a Commons panorama with its camera point'
}

function panoramaxBbox(point) {
  const d = 0.0025
  return [point.lon - d, point.lat - d * 0.7, point.lon + d, point.lat + d * 0.7].map((v) => v.toFixed(5)).join(',')
}

function headingDiff(a, b) {
  return Math.abs(((a - b + 540) % 360) - 180)
}

function toLocal(frame, v) {
  const [along, left] = frame.toTrack(v.lat, v.lon)
  return { ...v, along: Math.round(along * 10) / 10, left: Math.round(left * 10) / 10, headingRelDeg: Math.round((((v.headingDeg - frame.travelBearingDeg) % 360) + 540) % 360 - 180) }
}

async function panoramax(point) {
  const bbox = panoramaxBbox(point)
  const r = await cachedJson('panoramax', bbox, `https://api.panoramax.xyz/api/search?bbox=${bbox}&limit=200`, { timeoutMs: 40000 })
  if (!r.ok) return { status: 'error', error: r.error, items: [] }
  const items = []
  for (const f of r.json.features ?? []) {
    const [lon, lat] = f.geometry?.coordinates ?? []
    const heading = f.properties?.['view:azimuth']
    const image = f.assets?.sd?.href ?? f.assets?.hd?.href
    if (typeof lat !== 'number' || typeof heading !== 'number' || !image) continue
    const lic = (f.links ?? []).find((l) => l.rel === 'license')
    const fov = f.properties?.['pers:interior_orientation']?.field_of_view
    items.push({
      id: `panoramax-${f.id.slice(0, 8)}`,
      source: 'panoramax',
      page: `https://api.panoramax.xyz/#focus=pic&pic=${f.id}`,
      image,
      licence: lic?.title?.replace(/^License for this object \((.*)\)$/, '$1') ?? 'see item',
      captured: f.properties?.datetime?.slice(0, 10),
      lat,
      lon,
      headingDeg: heading,
      pano: fov === 360,
      fovDeg: fov === 360 ? 60 : typeof fov === 'number' ? fov : 65,
      eyeM: STREET_EYE_M,
      distM: Math.round(haversineM(point.lat, point.lon, lat, lon)),
      serves: ['street']
    })
  }
  return { status: items.length ? 'ok' : 'empty', items }
}

/** Nearest pictures, up to 6 flat and 2 panoramas, keeping headings at least 25° apart from the same spot. */
function pick(items) {
  const ranked = items.filter((v) => v.distM <= RADIUS_M).sort((a, b) => a.distM - b.distM)
  const out = []
  const cap = { flat: MAX_VIEWPOINTS - 2, pano: 2 }
  for (const v of ranked) {
    const kind = v.pano ? 'pano' : 'flat'
    if (!cap[kind]) continue
    if (out.some((o) => haversineM(o.lat, o.lon, v.lat, v.lon) < 30 && headingDiff(o.headingDeg, v.headingDeg) < 25)) continue
    out.push(v)
    cap[kind]--
  }
  return out
}

export async function collectViewpoints(st) {
  const osm = JSON.parse(readFileSync(join(OSM_DIR, `${st.id}.json`), 'utf8'))
  const [lat0, lon0] = osm.frame.origin
  const frame = makeFrame(lat0, lon0, osm.frame.travelBearingDeg)
  const manualPath = join(REFS_DIR, `${st.id}.manual.json`)
  const manualJson = existsSync(manualPath) ? JSON.parse(readFileSync(manualPath, 'utf8')) : {}
  const manual = manualJson.viewpoints ?? []
  const exclude = new Set(manualJson.excludeViewpoints ?? [])
  const pmx = await panoramax({ lat: lat0, lon: lon0 })
  const manualVps = manual
    .filter((v) => typeof v.lat === 'number' && typeof v.headingDeg === 'number')
    .map((v, i) => ({ id: v.id ?? `manual-${i + 1}`, source: v.source ?? 'manual', eyeM: STREET_EYE_M, fovDeg: 60, pano: false, serves: ['street'], ...v, distM: Math.round(haversineM(lat0, lon0, v.lat, v.lon)) }))
  const auto = pmx.items.map((v) => toLocal(frame, v)).filter((v) => !exclude.has(v.id) && Math.abs(v.left) >= TRACK_CLEAR_M)
  const viewpoints = [...manualVps.map((v) => toLocal(frame, v)), ...pick(auto)]
  const served = new Set(viewpoints.flatMap((v) => v.serves ?? []))
  const missing = Object.entries(SHOT_SOURCES)
    .filter(([shot]) => !served.has(shot))
    .map(([shot, how]) => ({ shot, how: how.replace('<id>', st.id) }))
  const out = {
    id: st.id,
    generated: new Date().toISOString().slice(0, 10),
    frame: { origin: osm.frame.origin, travelBearingDeg: osm.frame.travelBearingDeg },
    note: 'Pictures with a known camera point and heading, in the track-local frame of osm/<id>.json. Links only; the scorer caches the images under .cache/ and never commits Google Earth.',
    sources: { panoramax: pmx.status, manual: manualVps.length },
    viewpoints,
    missing
  }
  writeFileSync(join(REFS_DIR, `${st.id}.viewpoints.json`), JSON.stringify(out, null, 1) + '\n')
  return out
}
