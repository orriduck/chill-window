/** What the ground really is: the open point cloud and the near-infrared photo of a place, read per point. */
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import { cachePath } from '../station-refs/lib/http.mjs'
import { ROOT } from '../station-refs/lib/paths.mjs'
import { M_PER_DEG } from './place.mjs'

/** Point clouds of USGS 3DEP by box [south, west, north, east], the best first. */
const CLOUDS = [{ id: 'MA_CentralEastern_1_2021', box: [41.9, -71.9, 42.75, -70.6] }]
const LAYERS = ['land', 'deck', 'low', 'top', 'water', 'house', 'plant']
const NAIP = 'https://planetarycomputer.microsoft.com/api'
const PHOTO_SIDE = 800, SHEETS = 6
/** Red, green, blue, near infrared and the mask: sharp puts copies of the first one before them. */
const BANDS = 5
const TRIES = 3, WAIT_MS = 60_000
/** Near infrared over red: over the first a place is green, under the second it is hard ground. Dry grass, mulch and shade lie between. */
export const GREEN = 0.06, HARD = -0.25

const frame = ({ lat, lon }, half) => { const k = Math.cos((lat * Math.PI) / 180) * M_PER_DEG; return { at: (p) => [(p.lon - lon) * k, (p.lat - lat) * M_PER_DEG], box: [lon - half / k, lat - half / M_PER_DEG, lon + half / k, lat + half / M_PER_DEG] } }
const round = ({ lat, lon }) => ({ lat: Number(lat.toFixed(4)), lon: Number(lon.toFixed(4)) })

/** Heights and classes of the point cloud: `(latLon) => { land, deck, low, top, water, house, plant }`, null where no cloud is open. */
export async function pointCloud(middle, half) {
  const c = round(middle), cloud = CLOUDS.find(({ box: [s, w, n, e] }) => c.lat > s && c.lat < n && c.lon > w && c.lon < e)
  if (!cloud) return null
  const r = Math.ceil(half / 50) * 50, path = cachePath('scene-cloud', `${cloud.id},${c.lat},${c.lon},${r},1`, 'bin')
  if (!existsSync(path)) { mkdirSync(dirname(path), { recursive: true }); await promisify(execFile)('uv', ['run', ...(process.env.UV_OFFLINE ? ['--offline'] : []), '-q', join(ROOT, 'tools/scene/lidar.py'), cloud.id, String(c.lat), String(c.lon), String(r), path]) }
  const raw = readFileSync(path), grid = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4), n = 2 * r, { at } = frame(c, r)
  const read = (p) => { const [x, y] = at(p), i = Math.floor(x + r), j = Math.floor(r - y); return i < 0 || j < 0 || i >= n || j >= n ? null : Object.fromEntries(LAYERS.map((key, l) => [key, grid[l * n * n + j * n + i]])) }
  return { source: { kind: 'point cloud', name: `USGS 3DEP ${cloud.id}`, licence: 'public domain', credit: 'U.S. Geological Survey', mayPublish: true }, read }
}

async function ask(url) {
  for (let n = 1; ; n++) {
    const res = await fetch(url, { headers: { 'User-Agent': 'chill-window-tools/1.0' }, signal: AbortSignal.timeout(WAIT_MS) }).catch(() => null)
    if (res?.ok) return res
    if (n === TRIES) throw new Error(`The infrared photo did not come (${res?.status ?? 'no answer'})`)
  }
}

/** How green a place is in the summer photo, from -1 to 1: `(latLon) => number`, null outside the USA. */
export async function greenness(countries, middle, half) {
  if (!countries.includes('USA')) return null
  const c = round(middle), r = Math.ceil(half / 50) * 50, path = cachePath('scene-infrared', `naip,${c.lat},${c.lon},${r},3`, 'png'), { at, box } = frame(c, r)
  if (!existsSync(path)) {
    const found = await ask(`${NAIP}/stac/v1/search?${new URLSearchParams({ collections: 'naip', bbox: box.join(), limit: 60 })}`).then((res) => res.json())
    // One photo sheet has an entry for each state that it touches. Newest first: a sheet fills what the sheets before it leave open.
    const sheets = [...new Map(found.features.map((f) => [f.id.slice(3), f])).values()].sort((a, b) => b.properties.datetime.localeCompare(a.properties.datetime)).slice(0, SHEETS)
    const crops = await Promise.all(sheets.map(async ({ id }) => sharp(Buffer.from(await ask(`${NAIP}/data/v1/item/bbox/${box.join()}/${PHOTO_SIDE}x${PHOTO_SIDE}.tif?${new URLSearchParams({ collection: 'naip', item: id, assets: 'image', asset_bidx: 'image|1,2,3,4', dst_crs: 'epsg:3857' })}`).then((res) => res.arrayBuffer()))).raw().toBuffer({ resolveWithObject: true })))
    if (!crops.length) return null
    const out = Buffer.alloc(PHOTO_SIDE * PHOTO_SIDE * 4)
    for (let i = 0; i < PHOTO_SIDE * PHOTO_SIDE; i++) for (const { data, info: { channels } } of crops) { const end = (i + 1) * channels; if (data[end - 1]) { data.copy(out, i * 4, end - BANDS, end - 1); break } }
    mkdirSync(dirname(path), { recursive: true })
    await sharp(out, { raw: { width: PHOTO_SIDE, height: PHOTO_SIDE, channels: 4 } }).png().toFile(path)
  }
  const { data, info } = await sharp(path).raw().toBuffer({ resolveWithObject: true }), k = info.width / (2 * r)
  if (info.channels < 4) return null
  const read = (p) => { const [x, y] = at(p), i = Math.floor((x + r) * k), j = Math.floor((r - y) * k); if (i < 0 || j < 0 || i >= info.width || j >= info.height) return null; const o = (j * info.width + i) * info.channels, red = data[o], ir = data[o + 3]; return red + ir === 0 ? null : (ir - red) / (ir + red + 1) }
  return { source: { kind: 'infrared', name: 'USDA NAIP, near infrared', licence: 'public domain', credit: 'USDA NAIP', mayPublish: true }, read }
}
