#!/usr/bin/env node
/**
 * Fetch and stitch Esri World Imagery north-up reference tiles with exact
 * Web Mercator / WGS84 framing metadata for 1:1 WebGPU camera matching.
 *
 * Usage:
 *   node tools/audit/fetchRefTile.mjs --lat 47.3781 --lon 8.5394 --zoom 17 --out ref.jpg [--size 1024] [--half-m 250] [--meta ref.json]
 *   node tools/audit/fetchRefTile.mjs --bbox 8.53,47.37,8.55,47.39 --zoom 17 --out ref.jpg [--meta ref.json]
 *   node tools/audit/fetchRefTile.mjs --station zurich-hb --zoom 17 --out ref.jpg [--size 1024] [--meta ref.json]
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { CACHE_DIR, ROOT } from '../station-refs/lib/paths.mjs'
import { USER_AGENT } from '../station-refs/lib/http.mjs'

export const TILE_SIZE_PX = 256
export const EARTH_RADIUS_M = 6378137 // WGS84 semi-major axis (EPSG:3857)
export const MAX_MERCATOR_LAT = 85.0511287798066
export const EQUATOR_M = 2 * Math.PI * EARTH_RADIUS_M
export const ESRI_WORLD_IMAGERY_TEMPLATE =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
export const ESRI_ATTRIBUTION = 'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community'
export const DEFAULT_SIZE_PX = 1024
export const DEFAULT_ZOOM = 17
export const MAX_TILES = 64

export function clampLat(lat) {
  return Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat))
}

export function normalizeLon(lon) {
  let x = lon
  while (x < -180) x += 360
  while (x > 180) x -= 360
  return x
}

/** Fractional Web Mercator tile X coordinate (0 .. 2^z). */
export function lonToTileX(lon, zoom) {
  const n = 2 ** zoom
  return ((lon + 180) / 360) * n
}

/** Fractional Web Mercator tile Y coordinate (0 .. 2^z). */
export function latToTileY(lat, zoom) {
  const n = 2 ** zoom
  const r = (clampLat(lat) * Math.PI) / 180
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n
}

/** WGS84 longitude corresponding to fractional tile X at zoom. */
export function tileXToLon(tileX, zoom) {
  return (tileX / 2 ** zoom) * 360 - 180
}

/** WGS84 latitude corresponding to fractional tile Y at zoom. */
export function tileYToLat(tileY, zoom) {
  const n = Math.PI - (2 * Math.PI * tileY) / 2 ** zoom
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)))
}

/** Exact EPSG:3857 ground resolution (meters per pixel) at the given latitude and zoom. */
export function metersPerPixel(lat, zoom) {
  const r = (clampLat(lat) * Math.PI) / 180
  return (EQUATOR_M * Math.cos(r)) / (TILE_SIZE_PX * 2 ** zoom)
}

/** Exact EPSG:3857 world coordinates (meters) from WGS84 lat/lon. */
export function lonLatToMercatorM(lon, lat) {
  const x = (lon * Math.PI * EARTH_RADIUS_M) / 180
  const r = (clampLat(lat) * Math.PI) / 180
  const y = EARTH_RADIUS_M * Math.log(Math.tan(Math.PI / 4 + r / 2))
  return [x, y]
}

/** Builds an Esri World Imagery tile URL for (z, y, x). */
export function esriTileUrl(z, x, y) {
  return ESRI_WORLD_IMAGERY_TEMPLATE
    .replace('{z}', String(z))
    .replace('{y}', String(y))
    .replace('{x}', String(x))
}

/** Parses `W,S,E,N` bbox string into validated `[west, south, east, north]`. */
export function parseBbox(raw) {
  const parts = String(raw ?? '').split(',').map((v) => Number(v.trim()))
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    throw new Error(`Invalid --bbox "${raw}": expected W,S,E,N decimal degrees`)
  }
  const [west, south, east, north] = parts
  if (west >= east) throw new Error(`Invalid --bbox "${raw}": west (${west}) must be < east (${east})`)
  if (south >= north) throw new Error(`Invalid --bbox "${raw}": south (${south}) must be < north (${north})`)
  if (west < -180 || east > 180 || south < -90 || north > 90) {
    throw new Error(`Invalid --bbox "${raw}": coordinates out of WGS84 bounds`)
  }
  return [west, south, east, north]
}

/**
 * Pure Web Mercator tile mosaic & north-up crop plan.
 * Accepts either `bbox: [west, south, east, north]` or `lat, lon` (with optional `widthPx`/`heightPx` or `halfM`).
 * Returns exact stitched tile indices, pixel crop rect, final WGS84 bbox, meters-per-pixel,
 * and exact ground width/height in meters (for 1:1 WebGPU orthographic / north-up camera framing).
 */
export function computeTilePlan({
  lat,
  lon,
  bbox,
  zoom = DEFAULT_ZOOM,
  widthPx = DEFAULT_SIZE_PX,
  heightPx = DEFAULT_SIZE_PX,
  halfM = null,
  maxTiles = MAX_TILES
} = {}) {
  const z = Number(zoom)
  if (!Number.isInteger(z) || z < 0 || z > 20) {
    throw new Error(`Invalid zoom "${zoom}": expected integer 0..20`)
  }
  const nTiles = 2 ** z
  const maxPx = nTiles * TILE_SIZE_PX

  let gx0
  let gx1
  let gy0
  let gy1

  if (bbox) {
    const [west, south, east, north] = Array.isArray(bbox) ? bbox : parseBbox(bbox)
    gx0 = Math.floor(lonToTileX(west, z) * TILE_SIZE_PX)
    gx1 = Math.ceil(lonToTileX(east, z) * TILE_SIZE_PX)
    gy0 = Math.floor(latToTileY(north, z) * TILE_SIZE_PX)
    gy1 = Math.ceil(latToTileY(south, z) * TILE_SIZE_PX)
  } else {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      throw new Error('Specify either --bbox W,S,E,N, --lat/--lon, or --station <id>')
    }
    const cx = lonToTileX(normalizeLon(lon), z) * TILE_SIZE_PX
    const cy = latToTileY(lat, z) * TILE_SIZE_PX
    let w = Math.max(1, Math.round(Number(widthPx) || DEFAULT_SIZE_PX))
    let h = Math.max(1, Math.round(Number(heightPx) || DEFAULT_SIZE_PX))
    if (halfM !== null && halfM !== undefined && Number.isFinite(Number(halfM))) {
      const mpp = metersPerPixel(lat, z)
      const side = Math.max(1, Math.round((Number(halfM) * 2) / mpp))
      w = side
      h = side
    }
    gx0 = Math.round(cx - w / 2)
    gx1 = gx0 + w
    gy0 = Math.round(cy - h / 2)
    gy1 = gy0 + h
  }

  gx0 = Math.max(0, Math.min(maxPx - 1, gx0))
  gx1 = Math.max(gx0 + 1, Math.min(maxPx, gx1))
  gy0 = Math.max(0, Math.min(maxPx - 1, gy0))
  gy1 = Math.max(gy0 + 1, Math.min(maxPx, gy1))

  const outWidthPx = gx1 - gx0
  const outHeightPx = gy1 - gy0

  const x0 = Math.floor(gx0 / TILE_SIZE_PX)
  const x1 = Math.floor((gx1 - 1) / TILE_SIZE_PX)
  const y0 = Math.floor(gy0 / TILE_SIZE_PX)
  const y1 = Math.floor((gy1 - 1) / TILE_SIZE_PX)

  const cols = x1 - x0 + 1
  const rows = y1 - y0 + 1
  const tileCount = cols * rows
  if (tileCount > maxTiles) {
    throw new Error(
      `Refusing to fetch ${tileCount} tiles (${cols}×${rows}) at z=${z}; max is ${maxTiles}. Lower --zoom or shrink --size/--bbox.`
    )
  }

  const cropX = gx0 - x0 * TILE_SIZE_PX
  const cropY = gy0 - y0 * TILE_SIZE_PX

  const west = tileXToLon(gx0 / TILE_SIZE_PX, z)
  const east = tileXToLon(gx1 / TILE_SIZE_PX, z)
  const north = tileYToLat(gy0 / TILE_SIZE_PX, z)
  const south = tileYToLat(gy1 / TILE_SIZE_PX, z)
  const centerLon = tileXToLon((gx0 + gx1) / 2 / TILE_SIZE_PX, z)
  const centerLat = tileYToLat((gy0 + gy1) / 2 / TILE_SIZE_PX, z)

  // EPSG:3857 ground dimensions at center latitude (exact match to WebGPU flat-tangent frame).
  const mppCenter = metersPerPixel(centerLat, z)
  const mppTop = metersPerPixel(north, z)
  const mppBottom = metersPerPixel(south, z)
  const groundWidthM = outWidthPx * mppCenter
  const groundHeightM = outHeightPx * mppCenter

  const tiles = []
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      tiles.push({ z, x, y, col: x - x0, row: y - y0, url: esriTileUrl(z, x, y) })
    }
  }

  return {
    zoom: z,
    tileSizePx: TILE_SIZE_PX,
    grid: { x0, y0, x1, y1, cols, rows, tileCount },
    mosaicPx: { width: cols * TILE_SIZE_PX, height: rows * TILE_SIZE_PX },
    crop: { x: cropX, y: cropY, width: outWidthPx, height: outHeightPx },
    pixelSize: { width: outWidthPx, height: outHeightPx },
    center: { lat: centerLat, lon: centerLon },
    bbox: [west, south, east, north],
    bboxObj: { west, south, east, north },
    metersPerPixel: mppCenter,
    metersPerPixelX: mppCenter,
    metersPerPixelY: mppCenter,
    metersPerPixelRange: { north: mppTop, center: mppCenter, south: mppBottom },
    groundWidthM,
    groundHeightM,
    northUp: true,
    sourceUrlTemplate: ESRI_WORLD_IMAGERY_TEMPLATE,
    attribution: ESRI_ATTRIBUTION,
    tiles
  }
}

/**
 * Resolves WGS84 coordinates for a station ID using the highest-precision source available:
 *   1. docs/landscape/stations/osm/<id>.json (`resolved.lat`, `resolved.lon`)
 *   2. public/stations/<id>.json (if it ever carries `lat`/`lon`)
 *   3. docs/landscape/stations/manifest.json (`stations[]`)
 *   4. src/world/GlobalRailNetwork.ts (`GLOBAL_STATIONS` literal fallback)
 */
export function resolveStationCoords(stationId, rootDir = ROOT) {
  const id = String(stationId ?? '').trim()
  if (!id) throw new Error('Empty station id')
  let travelBearingDeg = null

  const pubPath = join(rootDir, 'public', 'stations', `${id}.json`)
  if (existsSync(pubPath)) {
    try {
      const pub = JSON.parse(readFileSync(pubPath, 'utf8'))
      if (Number.isFinite(pub.travelBearingDeg)) travelBearingDeg = pub.travelBearingDeg
      if (Number.isFinite(pub.lat) && Number.isFinite(pub.lon)) {
        return {
          id,
          name: pub.name ?? id,
          lat: pub.lat,
          lon: pub.lon,
          travelBearingDeg,
          precision: 'public-station-json',
          source: `public/stations/${id}.json`
        }
      }
    } catch {
      // fall through to OSM / manifest / GlobalRailNetwork
    }
  }

  const osmPath = join(rootDir, 'docs', 'landscape', 'stations', 'osm', `${id}.json`)
  if (existsSync(osmPath)) {
    const osm = JSON.parse(readFileSync(osmPath, 'utf8'))
    if (Number.isFinite(osm.resolved?.lat) && Number.isFinite(osm.resolved?.lon)) {
      return {
        id,
        name: osm.name ?? id,
        lat: osm.resolved.lat,
        lon: osm.resolved.lon,
        travelBearingDeg: travelBearingDeg ?? (Number.isFinite(osm.frame?.travelBearingDeg) ? osm.frame.travelBearingDeg : null),
        precision: 'osm-resolved',
        source: `docs/landscape/stations/osm/${id}.json`
      }
    }
  }

  const manifestPath = join(rootDir, 'docs', 'landscape', 'stations', 'manifest.json')
  if (existsSync(manifestPath)) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const list = Array.isArray(manifest) ? manifest : manifest.stations ?? []
    const hit = list.find((s) => s.id === id)
    if (hit && Number.isFinite(hit.lat) && Number.isFinite(hit.lon)) {
      return {
        id,
        name: hit.name ?? id,
        lat: hit.lat,
        lon: hit.lon,
        travelBearingDeg,
        precision: 'route-table-rounded',
        source: 'docs/landscape/stations/manifest.json'
      }
    }
  }

  const netPath = join(rootDir, 'src', 'world', 'GlobalRailNetwork.ts')
  if (existsSync(netPath)) {
    const text = readFileSync(netPath, 'utf8')
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(`\\{[^\\n]*\\bid:\\s*'${escaped}'[^\\n]*\\blat:\\s*(-?[\\d.]+)[^\\n]*\\blon:\\s*(-?[\\d.]+)`)
    const m = re.exec(text)
    if (m) {
      const nameM = /name:\s*'([^']+)'/.exec(m[0])
      return {
        id,
        name: nameM ? nameM[1] : id,
        lat: Number(m[1]),
        lon: Number(m[2]),
        travelBearingDeg,
        precision: 'route-table-rounded',
        source: 'src/world/GlobalRailNetwork.ts'
      }
    }
  }

  throw new Error(`Station "${id}" not found in osm/<id>.json, public/stations/<id>.json, manifest.json, or GlobalRailNetwork.ts`)
}

export function parseArgs(argv) {
  const args = {
    lat: null,
    lon: null,
    bbox: null,
    station: null,
    zoom: DEFAULT_ZOOM,
    size: DEFAULT_SIZE_PX,
    width: null,
    height: null,
    halfM: null,
    out: null,
    meta: null,
    quality: 90,
    tileCache: join(CACHE_DIR, 'esri-world-imagery'),
    dryRun: false
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${a}`)
      return argv[++i]
    }
    if (a === '--lat') args.lat = Number(next())
    else if (a === '--lon') args.lon = Number(next())
    else if (a === '--bbox') args.bbox = next()
    else if (a === '--station') args.station = next()
    else if (a === '--zoom' || a === '-z') args.zoom = Number(next())
    else if (a === '--size') args.size = Number(next())
    else if (a === '--width') args.width = Number(next())
    else if (a === '--height') args.height = Number(next())
    else if (a === '--half-m') args.halfM = Number(next())
    else if (a === '--out' || a === '-o') args.out = next()
    else if (a === '--meta') args.meta = next()
    else if (a === '--quality') args.quality = Number(next())
    else if (a === '--tile-cache') args.tileCache = next()
    else if (a === '--dry-run') args.dryRun = true
    else if (a === '--help' || a === '-h') args.help = true
    else throw new Error(`Unknown flag: ${a}`)
  }
  return args
}

async function fetchOneTile(tile, cacheDir) {
  const cached = join(cacheDir, `${tile.z}`, `${tile.x}`, `${tile.y}.jpg`)
  if (existsSync(cached)) return { ...tile, path: cached, cached: true }

  let lastErr = null
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(tile.url, { headers: { 'User-Agent': USER_AGENT } })
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${tile.url}`)
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length < 128) throw new Error(`Tile too small (${buf.length} B) for ${tile.url}`)
      mkdirSync(dirname(cached), { recursive: true })
      writeFileSync(cached, buf)
      return { ...tile, path: cached, cached: false }
    } catch (err) {
      lastErr = err
      if (attempt < 2) await new Promise((r) => setTimeout(r, 300 * (attempt + 1)))
    }
  }
  throw lastErr
}

async function fetchTiles(tiles, cacheDir, concurrency = 4) {
  const results = new Array(tiles.length)
  let nextIdx = 0
  async function worker() {
    while (nextIdx < tiles.length) {
      const idx = nextIdx++
      results[idx] = await fetchOneTile(tiles[idx], cacheDir)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, tiles.length) }, () => worker()))
  return results
}

function stitchWithPillow(plan, fetchedTiles, outPath, quality) {
  const tmpDir = mkdtempSync(join(tmpdir(), 'cw-ref-tile-'))
  const specPath = join(tmpDir, 'spec.json')
  try {
    writeFileSync(
      specPath,
      JSON.stringify({
        mosaicW: plan.mosaicPx.width,
        mosaicH: plan.mosaicPx.height,
        tileSize: plan.tileSizePx,
        crop: plan.crop,
        outPath: resolve(outPath),
        quality: Math.max(50, Math.min(100, Math.round(quality || 90))),
        tiles: fetchedTiles.map((t) => ({ col: t.col, row: t.row, path: t.path }))
      })
    )
    const py = [
      'import json, sys',
      'from PIL import Image',
      'with open(sys.argv[1], "r", encoding="utf-8") as f: spec = json.load(f)',
      'canvas = Image.new("RGB", (spec["mosaicW"], spec["mosaicH"]))',
      'ts = spec["tileSize"]',
      'for t in spec["tiles"]:',
      '    with Image.open(t["path"]) as im:',
      '        canvas.paste(im.convert("RGB"), (t["col"] * ts, t["row"] * ts))',
      'c = spec["crop"]',
      'cropped = canvas.crop((c["x"], c["y"], c["x"] + c["width"], c["y"] + c["height"]))',
      'out = spec["outPath"]',
      'if out.lower().endswith(".png"): cropped.save(out, "PNG")',
      'else: cropped.save(out, "JPEG", quality=spec["quality"], optimize=True)'
    ].join('\n')
    execFileSync('python3', ['-c', py, specPath], { stdio: ['ignore', 'pipe', 'pipe'] })
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
}

export function buildMetadata(plan, { outPath, stationInfo = null, retrievedAtUtc = new Date().toISOString(), cachedCount = 0 } = {}) {
  return {
    provider: 'Esri World Imagery',
    sourceUrlTemplate: plan.sourceUrlTemplate,
    attribution: plan.attribution,
    retrievedAtUtc,
    northUp: true,
    crs: 'EPSG:4326 (bbox) / EPSG:3857 (Web Mercator crop)',
    zoom: plan.zoom,
    bbox: plan.bbox,
    bboxObj: plan.bboxObj,
    center: plan.center,
    pixelSize: plan.pixelSize,
    metersPerPixel: Number(plan.metersPerPixel.toFixed(6)),
    metersPerPixelRange: {
      north: Number(plan.metersPerPixelRange.north.toFixed(6)),
      center: Number(plan.metersPerPixelRange.center.toFixed(6)),
      south: Number(plan.metersPerPixelRange.south.toFixed(6))
    },
    groundWidthM: Number(plan.groundWidthM.toFixed(2)),
    groundHeightM: Number(plan.groundHeightM.toFixed(2)),
    tileGrid: plan.grid,
    tileCountFetched: plan.grid.tileCount - cachedCount,
    tileCountCached: cachedCount,
    sampleTileUrls: plan.tiles.slice(0, 4).map((t) => t.url),
    tiles: plan.tiles.map((t) => ({ z: t.z, x: t.x, y: t.y, url: t.url })),
    station: stationInfo,
    outputPath: outPath ? resolve(outPath) : null
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    console.log(
      'Usage: node tools/audit/fetchRefTile.mjs (--lat <deg> --lon <deg> | --bbox W,S,E,N | --station <id>) [--zoom <z>] [--size <px> | --width <px> --height <px> | --half-m <m>] --out <path.jpg> [--meta <path.json>] [--dry-run]'
    )
    return
  }

  let stationInfo = null
  let lat = args.lat
  let lon = args.lon
  if (args.station) {
    stationInfo = resolveStationCoords(args.station)
    lat = stationInfo.lat
    lon = stationInfo.lon
    if (stationInfo.precision === 'route-table-rounded') {
      console.warn(`[ref:fetch] warning: ${args.station} using rounded route-table coords from ${stationInfo.source}`)
    }
  }

  const plan = computeTilePlan({
    lat,
    lon,
    bbox: args.bbox,
    zoom: args.zoom,
    widthPx: args.width ?? args.size,
    heightPx: args.height ?? args.size,
    halfM: args.halfM
  })

  if (!args.out && !args.dryRun) {
    throw new Error('Missing --out <path.jpg> (or pass --dry-run to print the plan JSON)')
  }

  if (args.dryRun) {
    const meta = buildMetadata(plan, { outPath: args.out, stationInfo })
    console.log(JSON.stringify(meta, null, 2))
    return
  }

  const outPath = resolve(args.out)
  mkdirSync(dirname(outPath), { recursive: true })

  const fetched = await fetchTiles(plan.tiles, args.tileCache)
  const cachedCount = fetched.filter((t) => t.cached).length
  stitchWithPillow(plan, fetched, outPath, args.quality)

  const defaultMeta = outPath.slice(0, outPath.length - extname(outPath).length) + '.json'
  const metaPath = resolve(args.meta ?? defaultMeta)
  const meta = buildMetadata(plan, { outPath, stationInfo, cachedCount })
  mkdirSync(dirname(metaPath), { recursive: true })
  writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n')

  console.log(
    JSON.stringify(
      {
        out: outPath,
        meta: metaPath,
        zoom: meta.zoom,
        bbox: meta.bbox.map((v) => Number(v.toFixed(6))),
        pixelSize: meta.pixelSize,
        metersPerPixel: meta.metersPerPixel,
        groundWidthM: meta.groundWidthM,
        groundHeightM: meta.groundHeightM,
        tiles: meta.tileGrid.tileCount,
        cached: cachedCount
      },
      null,
      2
    )
  )
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (isDirectRun) {
  main().catch((err) => {
    console.error(`[ref:fetch] ${err.message}`)
    process.exit(1)
  })
}
