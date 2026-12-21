// Matched-viewpoint references (.agents/skills/landscape-acceptance/SKILL.md, "Matched viewpoints"): pictures with a
// known camera position and heading, turned into the station's track-local frame so the scorer can render the scene
// from the same camera. Links and poses only; the images stay in .cache/ (COLLECTING.md section 1).
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cachePath, cachedJson } from './http.mjs'
import { assertFrame, haversineM, makeFrame } from './geo.mjs'
import { OSM_DIR, REFS_DIR } from './paths.mjs'

const RADIUS_M = 400
const MAX_VIEWPOINTS = 8
const STREET_EYE_M = 2.2
/** A camera this close to the main-line axis is inside the consist or under the tracks (station subways). */
const TRACK_CLEAR_M = 6

/** The fixed shots (VERIFY.md section 3) and how to get a reference with a known camera for each. */
const SHOT_SOURCES = {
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

function photoPose(frame, v) {
  const [along, left] = frame.toTrack(v.lat, v.lon)
  const headingRelDeg = (((v.headingDeg - frame.travelBearingDeg) % 360) + 540) % 360 - 180
  return { ...v, along, left, headingRelDeg }
}

function toLocal(frame, v) {
  const { along, left, headingRelDeg } = photoPose(frame, v)
  return { ...v, along: Math.round(along * 10) / 10, left: Math.round(left * 10) / 10, headingRelDeg: Math.round(headingRelDeg) }
}

/** The scorer can use the original camera coordinates without the file format's rounding. */
export function viewpointsInFrame(refs, target) {
  assertFrame(refs.frame)
  assertFrame(target)
  const frame = makeFrame(...target.origin, target.travelBearingDeg)
  return refs.viewpoints.map((v) => {
    if (![v.lat, v.lon, v.headingDeg].every(Number.isFinite) || Math.abs(v.lat) > 90 || Math.abs(v.lon) > 180) {
      throw new Error(`Invalid photo coordinates or heading for ${v.id}`)
    }
    return photoPose(frame, v)
  })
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

const COMPASS = { N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5, S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5 }
const COMMONS_PAGES = 6

/** Camera heading from the {{Location}} / {{Camera location}} template of a Commons file page, or null. */
export function commonsHeading(wikitext) {
  const m = /\{\{\s*(?:Location|Camera[ _]location)(?:[ _]dec)?\s*\|[^}]*?heading\s*:\s*([A-Za-z]{1,3}|-?\d+(?:\.\d+)?)/i.exec(wikitext ?? '')
  if (!m) return null
  const v = m[1].toUpperCase()
  if (v in COMPASS) return COMPASS[v]
  const n = Number(v)
  return Number.isFinite(n) ? ((n % 360) + 360) % 360 : null
}

/** Commons photos with a camera point (GeoData primary coordinate) and a heading in their location template. */
async function commons(point) {
  const items = []
  let cont = ''
  for (let page = 0; page < COMMONS_PAGES; page++) {
    const url =
      'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&generator=geosearch' +
      `&ggscoord=${point.lat.toFixed(6)}|${point.lon.toFixed(6)}&ggsradius=${RADIUS_M}&ggsnamespace=6&ggslimit=50` +
      '&prop=revisions|coordinates|imageinfo&rvprop=content&rvslots=main&coprimary=primary' +
      '&iiprop=url|extmetadata&iiurlwidth=1280&iiextmetadatafilter=LicenseShortName|DateTimeOriginal' +
      cont
    const key = `${point.lat.toFixed(5)},${point.lon.toFixed(5)},${page}`
    let r = await cachedJson('commons-geo', key, url, { timeoutMs: 60000 })
    for (let tries = 0; r.ok && r.json.error && tries < 4; tries++) {
      rmSync(cachePath('commons-geo', key), { force: true })
      await new Promise((done) => setTimeout(done, 5000 * (tries + 1)))
      r = await cachedJson('commons-geo', key, url, { timeoutMs: 60000 })
    }
    if (r.ok && r.json.error) {
      rmSync(cachePath('commons-geo', key), { force: true })
      r = { ok: false, error: r.json.error.code }
    }
    if (!r.ok) return { status: items.length ? 'ok' : 'error', error: r.error, items }
    for (const p of r.json.query?.pages ?? []) {
      const heading = commonsHeading(p.revisions?.[0]?.slots?.main?.content)
      const c = p.coordinates?.[0]
      const ii = p.imageinfo?.[0]
      if (heading === null || !c || !ii?.thumburl || !/\.(jpe?g|png|webp)$/i.test(p.title)) continue
      const meta = ii.extmetadata ?? {}
      items.push({
        id: `commons-${p.pageid}`,
        source: 'commons',
        page: ii.descriptionurl,
        image: ii.thumburl,
        licence: meta.LicenseShortName?.value ?? 'see page',
        captured: String(meta.DateTimeOriginal?.value ?? '').replace(/<[^>]*>/g, '').slice(0, 10) || undefined,
        lat: c.lat,
        lon: c.lon,
        headingDeg: heading,
        pano: false,
        fovDeg: 60,
        eyeM: STREET_EYE_M,
        distM: Math.round(haversineM(point.lat, point.lon, c.lat, c.lon)),
        serves: ['street']
      })
    }
    const next = r.json.continue
    if (!next) break
    cont = Object.entries(next).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join('')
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
  const cms = await commons({ lat: lat0, lon: lon0 })
  const manualVps = manual
    .filter((v) => typeof v.lat === 'number' && typeof v.headingDeg === 'number')
    .map((v, i) => ({ id: v.id ?? `manual-${i + 1}`, source: v.source ?? 'manual', eyeM: STREET_EYE_M, fovDeg: 60, pano: false, serves: ['street'], ...v, distM: Math.round(haversineM(lat0, lon0, v.lat, v.lon)) }))
  const auto = [...pmx.items, ...cms.items].map((v) => toLocal(frame, v)).filter((v) => !exclude.has(v.id) && Math.abs(v.left) >= TRACK_CLEAR_M)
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
    sources: { panoramax: pmx.status, commons: cms.status, manual: manualVps.length },
    viewpoints,
    missing
  }
  writeFileSync(join(REFS_DIR, `${st.id}.viewpoints.json`), JSON.stringify(out, null, 1) + '\n')
  return out
}
