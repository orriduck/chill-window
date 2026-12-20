import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cachedJson, fetchJson } from './http.mjs'
import { haversineM, round } from './geo.mjs'
import { REFS_DIR, TOOL_DIR } from './paths.mjs'
import { findVideos } from './videos.mjs'

const COMMONS = 'https://commons.wikimedia.org/w/api.php'
const WIKIDATA = 'https://www.wikidata.org/w/api.php'
const PER_CLASS = 6
const PER_CLASS_WIDE = { skyline: 6, landmark: 8 }

const qs = (o) => new URLSearchParams({ format: 'json', formatversion: '2', ...o }).toString()
const stripHtml = (s) => (s ?? '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim()

export function cityOf(st) {
  return st.name
    .split('/')[0]
    .replace(/\b(Hbf|HB|Hauptbahnhof|Central|Centar|Station|North|South|East|West|Union|Depot|Halt|Portal|YHT|Penn|Moynihan|Keleti|Marmaray|Pacific|King Street|Gare de Lyon|St Pancras|Waverley|Europe|Ville|Frethun|SBB|Rensselaer|Depew|Hongqiao)\b/gi, '')
    .replace(/[-·]+\s*\d*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const CLASS_RULES = [
  ['aerial', /aerial|luftbild|luftaufnahme|drone|from above|bird'?s[- ]eye|vogelperspektive|航拍|鸟瞰|空撮|俯瞰|from the air|vue a[ée]rienne/],
  ['platform', /platform|bahnsteig|gleis|perron|\bquai|binario|站台|ホーム|peron|and[ée]n|track \d/],
  ['interior', /concourse|interior|innenansicht|\binnen|waiting room|wartesaal|ticket hall|haupthalle|halle|hall\b|候车|コンコース|inside|atrium/],
  ['rolling-stock', /locomotive|lokomotive|\bzug\b|railjet|\bice\b|\bcrh\d|\bcr\d{3}|series \d|baureihe|class \d{2,3}|\bemu\b|shinkansen|amtrak \w+ \d|acela|\btrain\b(?!.*station)/],
  ['skyline', /skyline|panorama|cityscape|view (from|over|of the city)|stadtansicht|aussicht|stadtpanorama|全景|天际线|夜景|眺望|vue sur|vista de/],
  ['street', /street|stra(ss|ß)e|gasse|avenue|\bave\b|road|boulevard|platz|square|plaza|路|街|通り|广场|piazza|place\b/],
  ['exterior', /station|bahnhof|gare|stazione|vokzal|vasútállomás|pályaudvar|站|駅|depot|terminal|facade|fassade|front|entrance|eingang|exterior|aussen/]
]

export function classifyPhoto(text) {
  const t = text.toLowerCase()
  for (const [cls, re] of CLASS_RULES) if (re.test(t)) return cls
  return 'area'
}

const OPEN_LICENCE = /^(cc|public domain|pd|cc0|gfdl|attribution|copyrighted free use|no restrictions|ogl|fal)/i

async function wikidataInfo(qid) {
  if (!qid) return { status: 'no-wikidata-tag' }
  const res = await cachedJson('wikidata', qid, `${WIKIDATA}?${qs({ action: 'wbgetentities', ids: qid, props: 'claims|sitelinks|labels', languages: 'en' })}`)
  if (!res.ok) return { status: 'error', error: res.error }
  const e = res.json.entities?.[qid]
  if (!e) return { status: 'missing' }
  const val = (p) => e.claims?.[p]?.[0]?.mainsnak?.datavalue?.value
  return {
    status: 'ok',
    qid,
    label: e.labels?.en?.value,
    commonsCategory: val('P373'),
    image: val('P18'),
    aerialImage: val('P8592'),
    inception: val('P571')?.time?.slice(1, 5),
    url: `https://www.wikidata.org/wiki/${qid}`,
    enwiki: e.sitelinks?.enwiki ? `https://en.wikipedia.org/wiki/${encodeURIComponent(e.sitelinks.enwiki.title.replace(/ /g, '_'))}` : undefined
  }
}

async function commonsPhotos(st, point, wd, osm) {
  const found = new Map()
  const add = (title, via) => {
    if (!/\.(jpe?g|png|webp|tiff?)$/i.test(title)) return
    if (!found.has(title)) found.set(title, { via })
  }
  if (wd.image) add(`File:${wd.image}`, 'wikidata-image')
  if (wd.aerialImage) add(`File:${wd.aerialImage}`, 'wikidata-aerial')
  if (wd.commonsCategory) {
    const cat = `Category:${wd.commonsCategory}`
    const files = await cachedJson('commons', `cm-${cat}`, `${COMMONS}?${qs({ action: 'query', list: 'categorymembers', cmtitle: cat, cmtype: 'file', cmlimit: '80' })}`)
    for (const m of files.json?.query?.categorymembers ?? []) add(m.title, 'category')
    const subs = await cachedJson('commons', `sub-${cat}`, `${COMMONS}?${qs({ action: 'query', list: 'categorymembers', cmtitle: cat, cmtype: 'subcat', cmlimit: '60' })}`)
    const useful = (subs.json?.query?.categorymembers ?? [])
      .map((m) => m.title)
      .filter((t) => /platform|bahnsteig|gleis|exterior|aerial|luftbild|building|gebäude|facade|night|hall|square|platz|plaza|entrance|front|from|view|interior|tracks/i.test(t))
      .slice(0, 8)
    for (const sub of useful) {
      const r = await cachedJson('commons', `cm-${sub}`, `${COMMONS}?${qs({ action: 'query', list: 'categorymembers', cmtitle: sub, cmtype: 'file', cmlimit: '30' })}`)
      for (const m of r.json?.query?.categorymembers ?? []) add(m.title, `subcategory:${sub.replace(/^Category:/, '')}`)
    }
  }
  const geo = await cachedJson(
    'commons',
    `geo-${point.lat},${point.lon}`,
    `${COMMONS}?${qs({ action: 'query', list: 'geosearch', gscoord: `${point.lat}|${point.lon}`, gsradius: '2000', gsnamespace: '6', gslimit: '300' })}`
  )
  if (!geo.ok) return { status: 'error', error: geo.error, photos: [] }
  for (const g of geo.json?.query?.geosearch ?? []) add(g.title, 'geosearch')
  // 2-10 km: only skyline, aerial and landmark views are kept from this wider search (filtered below).
  const wide = await cachedJson(
    'commons',
    `geo10-${point.lat},${point.lon}`,
    `${COMMONS}?${qs({ action: 'query', list: 'geosearch', gscoord: `${point.lat}|${point.lon}`, gsradius: '10000', gsnamespace: '6', gslimit: '500' })}`
  )
  for (const g of wide.json?.query?.geosearch ?? []) if (g.dist > 2000) add(g.title, 'geosearch-10km')

  const titles = [...found.keys()]
  const info = []
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50)
    const r = await cachedJson(
      'commons',
      `ii-${batch.join('|')}`,
      `${COMMONS}?${qs({
        action: 'query',
        titles: batch.join('|'),
        prop: 'imageinfo|coordinates',
        iiprop: 'extmetadata|url|size',
        iiurlwidth: '640',
        iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|DateTimeOriginal|ImageDescription|Categories|ObjectName'
      })}`
    )
    for (const p of r.json?.query?.pages ?? []) info.push(p)
  }
  const landmarkNames = [...(osm?.landmarks ?? []), ...(osm?.rings?.farLandmarks ?? []), ...(osm?.rings?.D?.landmarks ?? [])].map((l) => l.n).filter((n) => n && n.length > 3).map((n) => n.toLowerCase())
  const photos = []
  for (const p of info) {
    const ii = p.imageinfo?.[0]
    if (!ii) continue
    const md = ii.extmetadata ?? {}
    const licence = stripHtml(md.LicenseShortName?.value)
    const desc = stripHtml(md.ImageDescription?.value).slice(0, 160)
    const cats = stripHtml(md.Categories?.value).replace(/\|/g, '; ')
    const text = `${p.title} ${desc} ${cats}`
    let shows = classifyPhoto(p.title.replace(/^File:/, '').replace(/\.[a-z]+$/i, ''))
    if (shows === 'area') shows = classifyPhoto(`${desc} ${cats}`)
    if (shows === 'area' && landmarkNames.some((n) => text.toLowerCase().includes(n))) shows = 'landmark'
    const c = p.coordinates?.[0]
    const dist = c ? Math.round(haversineM(point.lat, point.lon, c.lat, c.lon)) : undefined
    const via = found.get(p.title)?.via
    if (via === 'wikidata-aerial') shows = 'aerial'
    if (via === 'geosearch-10km' && !['skyline', 'aerial', 'landmark'].includes(shows)) continue
    photos.push({
      title: p.title.replace(/^File:/, ''),
      page: ii.descriptionurl,
      thumb: ii.thumburl,
      width: ii.width,
      height: ii.height,
      licence,
      licenceUrl: md.LicenseUrl?.value,
      open: OPEN_LICENCE.test(licence),
      author: stripHtml(md.Artist?.value).slice(0, 80),
      captured: stripHtml(md.DateTimeOriginal?.value).slice(0, 10) || undefined,
      shows,
      description: desc || undefined,
      via,
      distM: dist
    })
  }
  const rank = (x) => (x.via?.startsWith('wikidata') ? 0 : x.via === 'category' ? 1 : x.via?.startsWith('subcategory') ? 2 : 3) * 3000 + (x.distM ?? 1500) + (x.width >= 1600 ? 0 : 800)
  const picked = []
  const byClass = new Map()
  for (const ph of photos.filter((x) => x.open).sort((a, b) => rank(a) - rank(b))) {
    const list = byClass.get(ph.shows) ?? []
    const cap = ph.shows === 'area' || ph.shows === 'rolling-stock' ? 3 : PER_CLASS_WIDE[ph.shows] ?? PER_CLASS
    if (list.length >= cap) continue
    list.push(ph)
    byClass.set(ph.shows, list)
    picked.push(ph)
  }
  return {
    status: 'ok',
    candidates: photos.length,
    notOpen: photos.filter((x) => !x.open).length,
    count: picked.length,
    photos: picked
  }
}

async function panoramax(point) {
  const d = 0.0025
  const bbox = [point.lon - d, point.lat - d * 0.7, point.lon + d, point.lat + d * 0.7].map((v) => v.toFixed(5)).join(',')
  const r = await cachedJson('panoramax', bbox, `https://api.panoramax.xyz/api/search?bbox=${bbox}&limit=200`, { timeoutMs: 40000 })
  if (!r.ok) return { status: 'error', error: r.error, items: [] }
  const perSeq = new Map()
  const items = []
  const feats = (r.json.features ?? [])
    .map((f) => ({ f, dist: haversineM(point.lat, point.lon, f.geometry.coordinates[1], f.geometry.coordinates[0]) }))
    .sort((a, b) => a.dist - b.dist)
  for (const { f, dist } of feats) {
    const seq = f.collection
    if ((perSeq.get(seq) ?? 0) >= 2) continue
    perSeq.set(seq, (perSeq.get(seq) ?? 0) + 1)
    const lic = (f.links ?? []).find((l) => l.rel === 'license')
    items.push({
      id: f.id,
      viewer: `https://api.panoramax.xyz/#focus=pic&pic=${f.id}`,
      thumb: f.assets?.thumb?.href,
      captured: f.properties?.datetime?.slice(0, 10),
      azimuthDeg: f.properties?.['view:azimuth'],
      pano: f.properties?.['pers:interior_orientation']?.field_of_view === 360 || undefined,
      licence: lic?.title?.replace(/^License for this object \((.*)\)$/, '$1') ?? 'see item',
      distM: Math.round(dist)
    })
    if (items.length >= 10) break
  }
  return { status: items.length ? 'ok' : 'empty', count: items.length, total: feats.length, items }
}

async function mapillary(point) {
  const token = process.env.MAPILLARY_ACCESS_TOKEN
  const link = `https://www.mapillary.com/app/?lat=${point.lat}&lng=${point.lon}&z=17`
  if (!token) return { status: 'needs-token', note: 'Graph API needs MAPILLARY_ACCESS_TOKEN (free account). Browse link only.', link, items: [] }
  const d = 0.002
  const bbox = [point.lon - d, point.lat - d, point.lon + d, point.lat + d].join(',')
  const r = await fetchJson(`https://graph.mapillary.com/images?fields=id,captured_at,compass_angle,is_pano,thumb_1024_url&bbox=${bbox}&limit=20`, {
    headers: { Authorization: `OAuth ${token}` }
  })
  if (!r.ok) return { status: 'error', error: r.error, link, items: [] }
  const items = (r.json.data ?? []).slice(0, 10).map((x) => ({
    id: x.id,
    viewer: `https://www.mapillary.com/app/?pKey=${x.id}`,
    captured: x.captured_at ? new Date(x.captured_at).toISOString().slice(0, 10) : undefined,
    azimuthDeg: x.compass_angle,
    pano: x.is_pano,
    licence: 'CC BY-SA 4.0 (Mapillary)'
  }))
  return { status: items.length ? 'ok' : 'empty', count: items.length, link, items }
}

let kartaviewDown = null
async function kartaview(point) {
  const link = `https://kartaview.org/map/@${point.lat},${point.lon},17z`
  if (kartaviewDown) return { status: 'blocked', error: kartaviewDown, link, items: [] }
  const r = await fetchJson(`https://api.kartaview.org/2.0/photo/?lat=${point.lat}&lng=${point.lon}&radius=250&itemsPerPage=10`, { retries: 0, timeoutMs: 20000 })
  if (!r.ok) {
    kartaviewDown = r.error || 'no response'
    return { status: 'blocked', error: kartaviewDown, link, items: [] }
  }
  const items = (r.json.result?.data ?? []).slice(0, 10).map((x) => ({
    id: x.id,
    viewer: `https://kartaview.org/details/${x.sequenceId}/${x.sequenceIndex}`,
    thumb: x.imageThUrl ?? x.imageLthUrl ?? x.fileurlTh,
    captured: x.shotDate?.slice(0, 10),
    azimuthDeg: x.heading,
    licence: 'CC BY-SA 4.0 (KartaView)'
  }))
  return { status: items.length ? 'ok' : 'empty', count: items.length, link, items }
}

async function sketchfab(st, osm) {
  const city = cityOf(st)
  const queries = [...new Set([osm?.resolved?.osmNameEn ?? st.name, `${city} station`, city].filter(Boolean))]
  const tokens = [city, ...st.name.split(/[\s/]+/)].map((t) => t.toLowerCase()).filter((t) => t.length > 3)
  const seen = new Set()
  const items = []
  for (const q of queries) {
    const r = await cachedJson('sketchfab', q, `https://api.sketchfab.com/v3/search?type=models&q=${encodeURIComponent(q)}&count=24`, { minGapMs: 1500 })
    if (!r.ok) return { status: 'error', error: r.error, items }
    for (const m of r.json.results ?? []) {
      if (seen.has(m.uid)) continue
      seen.add(m.uid)
      const text = `${m.name} ${m.description ?? ''} ${(m.tags ?? []).map((t) => t.name).join(' ')}`.toLowerCase()
      if (!tokens.some((t) => text.includes(t))) continue
      const kind = /splat|gaussian|3dgs/.test(text) ? 'gaussian-splat' : /scan|photogrammetry|reality ?capture|polycam|luma|lidar|drone/.test(text) ? 'photogrammetry' : 'model'
      items.push({ uid: m.uid, name: m.name, url: m.viewerUrl, licence: m.license?.label ?? 'not stated', downloadable: m.isDownloadable, author: m.user?.username, published: m.publishedAt?.slice(0, 10), kind })
    }
  }
  items.sort((a, b) => (a.kind === 'model') - (b.kind === 'model'))
  const names = new Set()
  const kept = items.filter((x) => !names.has(x.name) && names.add(x.name)).slice(0, 10)
  for (const it of kept) {
    if (it.licence !== 'not stated') continue
    const d = await cachedJson('sketchfab', `model-${it.uid}`, `https://api.sketchfab.com/v3/models/${it.uid}`, { minGapMs: 1500 })
    it.licence = d.json?.license?.label ?? (d.ok ? 'Standard (view only; no licence label)' : 'unknown')
  }
  return { status: kept.length ? 'ok' : 'empty', count: kept.length, queries, items: kept.map(({ uid, ...x }) => x) }
}

function open3d(st, point) {
  const cat = JSON.parse(readFileSync(join(TOOL_DIR, 'catalog/open-3d.json'), 'utf8'))
  const hits = cat.datasets.filter((d) => {
    if (d.bbox) return point.lat >= d.bbox[0] && point.lon >= d.bbox[1] && point.lat <= d.bbox[2] && point.lon <= d.bbox[3]
    if (d.countries) return d.countries.some((c) => st.country.includes(c))
    return d.global
  })
  return hits.map(({ bbox, countries, global, ...d }) => d)
}

function viewLinks(st, point, osm) {
  const heading = Math.round(osm?.frame?.travelBearingDeg ?? st.bearingToNextDeg)
  const q = (s) => encodeURIComponent(s)
  const city = cityOf(st)
  const name = osm?.resolved?.osmNameEn ?? st.name
  return {
    osm: `https://www.openstreetmap.org/#map=16/${point.lat}/${point.lon}`,
    overture: `https://explore.overturemaps.org/#16.5/${point.lat}/${point.lon}`,
    googleEarth3d: `https://earth.google.com/web/@${point.lat},${point.lon},${st.elevationM}a,1500d,35y,${heading}h,60t,0r`,
    commonsMap: `https://commons.wikimedia.org/wiki/Special:Map/16/${point.lat}/${point.lon}`,
    mapillary: `https://www.mapillary.com/app/?lat=${point.lat}&lng=${point.lon}&z=17`,
    panoramax: `https://api.panoramax.xyz/#focus=map&map=17/${point.lat}/${point.lon}`,
    youtubeCabRide: `https://www.youtube.com/results?search_query=${q(`${name} cab ride`)}`,
    youtubeWalk: `https://www.youtube.com/results?search_query=${q(`${city} station walking tour`)}`,
    youtubeDrone: `https://www.youtube.com/results?search_query=${q(`${name} drone`)}`,
    sketchfab: `https://sketchfab.com/search?q=${q(name)}&type=models`,
    polycam: 'https://poly.cam/explore',
    superSplat: 'https://superspl.at/'
  }
}

function readManual(id) {
  const p = join(REFS_DIR, `${id}.manual.json`)
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null
}

export async function collectVisual(st, osm) {
  const point = osm?.resolved ? { lat: osm.resolved.lat, lon: osm.resolved.lon } : { lat: st.lat, lon: st.lon }
  const wd = await wikidataInfo(osm?.resolved?.wikidata)
  const commons = await commonsPhotos(st, point, wd, osm)
  const pmx = await panoramax(point)
  const mly = await mapillary(point)
  const kv = await kartaview(point)
  const sf = await sketchfab(st, osm)
  const yt = await findVideos(st, osm).catch((err) => ({ status: 'error', error: String(err.message ?? err), videos: [] }))
  const manual = readManual(st.id)
  const sourceStatus = {
    wikidata: { status: wd.status },
    commons: { status: commons.status, count: commons.count, candidates: commons.candidates, notOpen: commons.notOpen, error: commons.error },
    panoramax: { status: pmx.status, count: pmx.count, error: pmx.error },
    mapillary: { status: mly.status, count: mly.count, error: mly.error },
    kartaview: { status: kv.status, count: kv.count, error: kv.error },
    sketchfab: { status: sf.status, count: sf.count, error: sf.error },
    youtube: { status: yt.status, count: yt.count, error: yt.error },
    manual: { status: manual ? 'ok' : 'none', count: manual ? ['videos', 'splats', 'threeD', 'photos', 'street'].reduce((s, k) => s + (manual[k]?.length ?? 0), 0) : 0 }
  }
  return {
    id: st.id,
    name: st.name,
    generated: new Date().toISOString().slice(0, 10),
    point,
    note: 'Links and licence notes only. No photo, video or model is copied into the repo. Thumbnails are hot links for review, not assets.',
    sourceStatus,
    wikidata: wd.status === 'ok' ? wd : undefined,
    photos: commons.photos ?? [],
    street: { panoramax: pmx.items, mapillary: mly.items, kartaview: kv.items },
    videos: yt.videos,
    threeD: { openData: open3d(st, point), sketchfab: sf.items },
    links: viewLinks(st, point, osm),
    manual: manual ?? undefined
  }
}

export { round }
