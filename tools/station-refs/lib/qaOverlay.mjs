// Road Stage C — Legal open-data orthophoto & street-level QA overlay helper (offline-only, 0 client JS).
// Builds a read-only 4th QA comparison manifest (and optional cached tile fetch / HTML review sheet) using
// open-licence national orthophotos and open street-level imagery APIs ONLY.
// NEVER scrapes Google Street View / Earth, and NEVER uses CC BY-NC-SA EOX Sentinel-2 Cloudless.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { USER_AGENT } from './http.mjs'
import { CACHE_DIR } from './paths.mjs'

export const BLOCKED_HOSTS = Object.freeze([
  'google.com',
  'googleapis.com',
  'ggpht.com',
  'googleusercontent.com',
  'tiles.maps.eox.at',
  'openstreetcam.org'
])

export const ORTHO_PROVIDERS = Object.freeze({
  swisstopo: Object.freeze({
    id: 'swisstopo',
    name: 'swisstopo SWISSIMAGE',
    countries: Object.freeze(['Switzerland']),
    licence: 'swisstopo OGD (commercial OK with attribution)',
    attribution: '© swisstopo',
    maxZoom: 19,
    format: 'jpeg',
    tileUrl: (z, x, y) => `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/${z}/${x}/${y}.jpeg`
  }),
  'basemap-at': Object.freeze({
    id: 'basemap-at',
    name: 'basemap.at bmaporthofoto30cm',
    countries: Object.freeze(['Austria']),
    licence: 'CC BY 4.0 (basemap.at)',
    attribution: 'Datenquelle: basemap.at',
    maxZoom: 19,
    format: 'jpeg',
    tileUrl: (z, x, y) => `https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/${z}/${y}/${x}.jpeg`
  }),
  ign: Object.freeze({
    id: 'ign',
    name: 'IGN BD ORTHO (Géoplateforme)',
    countries: Object.freeze(['France']),
    licence: 'Licence Ouverte Etalab 2.0',
    attribution: '© IGN — Géoplateforme',
    maxZoom: 19,
    format: 'jpeg',
    tileUrl: (z, x, y) =>
      `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}`
  }),
  naip: Object.freeze({
    id: 'naip',
    name: 'USGS / NAIP ImageryOnly',
    countries: Object.freeze(['USA', 'United States']),
    licence: 'US Public Domain (USGS National Map)',
    attribution: 'USGS / NAIP',
    maxZoom: 16,
    format: 'jpeg',
    tileUrl: (z, x, y) => `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`
  })
})

/** Rejects non-HTTPS URLs and any TOS-restricted / CC BY-NC-SA / deprecated endpoint host. */
export function assertLegalOpenDataUrl(rawUrl) {
  let parsed
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new Error(`Invalid QA overlay URL: ${rawUrl}`)
  }
  if (parsed.protocol !== 'https:') throw new Error(`QA overlay URL must use HTTPS: ${rawUrl}`)
  const host = parsed.hostname.toLowerCase()
  for (const blocked of BLOCKED_HOSTS) {
    if (host === blocked || host.endsWith(`.${blocked}`)) {
      throw new Error(`Disallowed host "${host}" in Stage C QA overlay URL: ${rawUrl}`)
    }
  }
  return rawUrl
}

/** Converts WGS84 (lon, lat) degrees to fractional Web Mercator tile coordinates at zoom z. */
export function lonLatToTile(lon, lat, z) {
  const n = 2 ** z
  const x = Math.floor(((lon + 180) / 360) * n)
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat))
  const r = (clampedLat * Math.PI) / 180
  const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)
  return { x: Math.max(0, Math.min(n - 1, x)), y: Math.max(0, Math.min(n - 1, y)) }
}

/** Computes the Web Mercator tile grid covering ±halfExtentM around (lat, lon). */
export function tilesForBbox(lat, lon, halfExtentM, z) {
  const dLat = (halfExtentM / 6371008.8) * (180 / Math.PI)
  const dLon = dLat / Math.max(0.1, Math.cos((lat * Math.PI) / 180))
  const nw = lonLatToTile(lon - dLon, lat + dLat, z)
  const se = lonLatToTile(lon + dLon, lat - dLat, z)
  const tiles = []
  for (let y = nw.y; y <= se.y; y++) {
    for (let x = nw.x; x <= se.x; x++) tiles.push({ z, x, y })
  }
  return { cols: se.x - nw.x + 1, rows: se.y - nw.y + 1, tiles }
}

/** Selects the matching open national orthophoto WMTS provider for a station country, or null. */
export function selectOrthoProvider(country) {
  const norm = String(country ?? '').trim().toLowerCase()
  if (!norm) return null
  for (const p of Object.values(ORTHO_PROVIDERS)) {
    if (p.countries.some((c) => c.toLowerCase() === norm)) return p
  }
  return null
}

/**
 * Builds a deterministic, 100% offline Stage C QA overlay manifest (4th-panel orthophoto tiles +
 * open street-level API/viewer links). Performs zero network requests.
 */
export function buildQaOverlayManifest({ id, name, country, lat, lon, zoom = 16, halfExtentM = 500, travelBearingDeg = 0 }) {
  const provider = selectOrthoProvider(country)
  const effectiveZoom = provider ? Math.min(zoom, provider.maxZoom) : zoom
  const grid = tilesForBbox(lat, lon, halfExtentM, effectiveZoom)
  const orthoTiles = provider
    ? grid.tiles.map((t) => ({
        ...t,
        url: assertLegalOpenDataUrl(provider.tileUrl(t.z, t.x, t.y)),
        cacheKey: `${provider.id}-${t.z}-${t.x}-${t.y}.${provider.format}`
      }))
    : []

  const dLat = 0.0025
  const dLon = 0.0025
  const bbox = [lon - dLon, lat - dLat * 0.7, lon + dLon, lat + dLat * 0.7].map((v) => v.toFixed(5)).join(',')
  const streetSources = {
    panoramax: {
      licence: 'CC BY-SA 4.0 / Licence Ouverte 2.0',
      apiUrl: assertLegalOpenDataUrl(`https://api.panoramax.xyz/api/search?bbox=${bbox}&limit=20`),
      viewerUrl: assertLegalOpenDataUrl(`https://api.panoramax.xyz/#focus=map&map=17/${lat}/${lon}`)
    },
    mapillary: {
      licence: 'CC BY-SA 4.0 (requires free MAPILLARY_ACCESS_TOKEN for API)',
      apiUrl: assertLegalOpenDataUrl(
        `https://graph.mapillary.com/images?fields=id,captured_at,compass_angle,is_pano,thumb_1024_url&bbox=${bbox}&limit=20`
      ),
      viewerUrl: assertLegalOpenDataUrl(`https://www.mapillary.com/app/?lat=${lat}&lng=${lon}&z=17`)
    },
    kartaview: {
      licence: 'CC BY-SA 4.0 (KartaView API v2.0)',
      apiUrl: assertLegalOpenDataUrl(`https://api.kartaview.org/2.0/photo/?lat=${lat}&lng=${lon}&radius=250&itemsPerPage=10`),
      viewerUrl: assertLegalOpenDataUrl(`https://kartaview.org/map/@${lat},${lon},17z`)
    }
  }

  return {
    v: 1,
    id,
    name,
    country,
    point: { lat, lon },
    travelBearingDeg: Math.round(travelBearingDeg),
    halfExtentM,
    zoom: effectiveZoom,
    note: 'Open-data QA reference manifest only. Never commit downloaded tiles, never scrape Google, never use CC BY-NC-SA EOX Cloudless.',
    ortho: provider
      ? {
          status: 'available',
          provider: provider.id,
          name: provider.name,
          licence: provider.licence,
          attribution: provider.attribution,
          cols: grid.cols,
          rows: grid.rows,
          tileCount: orthoTiles.length,
          tiles: orthoTiles
        }
      : {
          status: 'no-open-national-ortho',
          provider: null,
          licence: null,
          cols: 0,
          rows: 0,
          tileCount: 0,
          tiles: [],
          fallbackNote: 'Use Panoramax, Mapillary, KartaView, or OSM vector layers for this country.'
        },
    street: streetSources
  }
}

/** Downloads open orthophoto tiles into `.cache/station-refs/ortho/` (gitignored, never committed). */
export async function fetchOrthoTiles(manifest, { cacheDir = join(CACHE_DIR, 'ortho'), fetchFn = fetch } = {}) {
  if (manifest.ortho.status !== 'available') return { fetched: 0, cached: 0, failed: 0, dir: cacheDir, files: [] }
  mkdirSync(cacheDir, { recursive: true })
  let fetched = 0
  let cached = 0
  let failed = 0
  const files = []
  for (const t of manifest.ortho.tiles) {
    assertLegalOpenDataUrl(t.url)
    const outPath = join(cacheDir, t.cacheKey)
    if (existsSync(outPath)) {
      cached++
      files.push({ ...t, path: outPath, cached: true })
      continue
    }
    const res = await fetchFn(t.url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(20000) })
    if (!res.ok) {
      failed++
      continue
    }
    const buf = Buffer.from(await res.arrayBuffer())
    writeFileSync(outPath, buf)
    fetched++
    files.push({ ...t, path: outPath, cached: false, bytes: buf.length })
  }
  return { fetched, cached, failed, dir: cacheDir, files }
}

/** Writes a self-contained local HTML review sheet pairing the 4th orthophoto panel with street-level links. */
export function writeQaOverlayHtml(manifest, outPath) {
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const imgs = manifest.ortho.tiles
    .map((t) => `<img src="${esc(assertLegalOpenDataUrl(t.url))}" alt="tile ${t.z}/${t.x}/${t.y}" loading="lazy" width="256" height="256" />`)
    .join('\n')
  const gridHtml =
    manifest.ortho.status === 'available'
      ? `<div class="grid" style="grid-template-columns:repeat(${manifest.ortho.cols},256px)">${imgs}</div><p class="meta">${esc(manifest.ortho.name)} — ${esc(manifest.ortho.licence)} (${esc(manifest.ortho.attribution)})</p>`
      : `<p class="meta">No open national orthophoto configured for ${esc(manifest.country)}. ${esc(manifest.ortho.fallbackNote)}</p>`
  const links = Object.entries(manifest.street)
    .map(([k, v]) => `<li><strong>${esc(k)}</strong>: <a href="${esc(v.viewerUrl)}" target="_blank" rel="noreferrer">Viewer</a> · <code>${esc(v.licence)}</code></li>`)
    .join('\n')
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Stage C QA Overlay — ${esc(manifest.id)}</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 20px; background: #111; color: #eee; }
  .grid { display: grid; gap: 0; width: fit-content; border: 1px solid #444; }
  img { display: block; }
  .meta { color: #bbb; font-size: 13px; }
  a { color: #7cc4ff; }
</style>
</head>
<body>
<h1>${esc(manifest.name)} (<code>${esc(manifest.id)}</code>) — Road Stage C QA Overlay</h1>
<p class="meta">${esc(manifest.country)} · ${manifest.point.lat.toFixed(5)}, ${manifest.point.lon.toFixed(5)} · zoom ${manifest.zoom} · ±${manifest.halfExtentM} m · bearing ${manifest.travelBearingDeg}°</p>
${gridHtml}
<h2>Open Street-Level Sources</h2>
<ul>${links}</ul>
</body>
</html>
`
  writeFileSync(outPath, html, 'utf8')
  return outPath
}
