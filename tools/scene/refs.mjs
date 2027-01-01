/** Real references of a place without a login or a key: an aerial photo, the height of the land and photos from the street. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import sharp from 'sharp'
import { cachePath, USER_AGENT } from '../station-refs/lib/http.mjs'
import { assertLegalOpenDataUrl, selectOrthoProvider } from '../station-refs/lib/qaOverlay.mjs'
import { commons, panoramax } from '../station-refs/lib/viewpoints.mjs'

const TILE = 256
const M_PER_PX_Z0 = 156_543.034
const GRID = 24
const AT_ONCE = 12
/** Where no open photo exists. Its terms allow looking, so a picture with it stays out of the repository and out of a PR. */
const LOOK_ONLY = {
  id: 'esri', name: 'Esri World Imagery', licence: 'look only: do not commit or publish', attribution: 'Esri, Maxar, Earthstar Geographics, GIS User Community', maxZoom: 19, lookOnly: true,
  tileUrl: (z, x, y) => `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`
}
/** One state has a far sharper photo than the one of the whole country. */
const MASSACHUSETTS = {
  id: 'massgis-2025', name: 'MassGIS 2025 aerial imagery', licence: 'no restrictions apply (MassGIS)', attribution: 'MassGIS, Commonwealth of Massachusetts', maxZoom: 20, box: [41.2, -73.5, 42.89, -69.9],
  tileUrl: (z, x, y) => `https://tiles.arcgis.com/tiles/hGdibHYSPO59RG1h/arcgis/rest/services/Massachusetts_Aerial_Imagery_2025/MapServer/tile/${z}/${y}/${x}`
}
const inside = ({ box: [s, w, n, e] }, { lat, lon }) => lat > s && lat < n && lon > w && lon < e
const LAND = { id: 'terrarium', name: 'AWS Terrain Tiles (Terrarium)', licence: 'open data, see github.com/tilezen/joerd attribution', maxZoom: 14, tileUrl: (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png` }

const tileAt = ({ lat, lon }, z) => { const n = 2 ** z, r = (lat * Math.PI) / 180; return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n] }

/** Tiles of a source as one raw picture: `read(tileX, tileY)` gives the bytes of a pixel. */
async function mosaic(source, z, corners) {
  const at = corners.map((c) => tileAt(c, z)), [x0, x1] = [Math.min, Math.max].map((f) => Math.floor(f(...at.map((p) => p[0])))), [y0, y1] = [Math.min, Math.max].map((f) => Math.floor(f(...at.map((p) => p[1])))), w = (x1 - x0 + 1) * TILE, h = (y1 - y0 + 1) * TILE
  const pixels = Buffer.alloc(w * h * 3), jobs = []
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) jobs.push([x, y])
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let job; (job = jobs.pop());) {
      const [x, y] = job, url = source.tileUrl(z, x, y), path = cachePath('scene-tiles', `${source.id}-${z}-${x}-${y}`, 'bin')
      if (!existsSync(path)) {
        const answer = await fetch(source.lookOnly || source === LAND ? url : assertLegalOpenDataUrl(url), { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(30_000) })
        if (!answer.ok) throw new Error(`${source.name}: ${answer.status} for tile ${z}/${x}/${y}`)
        mkdirSync(dirname(path), { recursive: true })
        writeFileSync(path, Buffer.from(await answer.arrayBuffer()))
      }
      const tile = await sharp(readFileSync(path)).removeAlpha().toColourspace('srgb').raw().toBuffer()
      for (let row = 0; row < TILE; row++) tile.copy(pixels, ((y - y0) * TILE + row) * w * 3 + (x - x0) * TILE * 3, row * TILE * 3, (row + 1) * TILE * 3)
    }
  }))
  return (tx, ty) => { const px = Math.min(w - 1, Math.max(0, Math.floor((tx - x0) * TILE))), py = Math.min(h - 1, Math.max(0, Math.floor((ty - y0) * TILE))); return pixels.subarray((py * w + px) * 3, (py * w + px) * 3 + 3) }
}

/** The aerial photo as the game sees the place from above: `toLatLon(ahead, left)` bends it to the line of the game. */
export async function aerial(countries, toLatLon, half, size, lookOnly = false) {
  const node = [], span = GRID + 1, out = Buffer.alloc(size * size * 3)
  for (let j = 0; j < span; j++) for (let i = 0; i < span; i++) node.push(toLatLon([half - (2 * half * j) / GRID, half - (2 * half * i) / GRID]))
  // Past its border a national photo has no tiles, or white ones. The Swiss one goes on there with 10 m a pixel, so it comes last.
  let source, z, read
  for (source of [...(!lookOnly && node.every((c) => inside(MASSACHUSETTS, c)) ? [MASSACHUSETTS] : []), ...(lookOnly ? [] : countries.map(selectOrthoProvider).filter(Boolean).sort((a, b) => (a.id === 'swisstopo') - (b.id === 'swisstopo'))), LOOK_ONLY]) {
    z = Math.min(source.maxZoom, Math.ceil(Math.log2((M_PER_PX_Z0 * Math.cos((node[0].lat * Math.PI) / 180) * size) / (2 * half))))
    read = await mosaic(source, z, node).catch((e) => { if (source === LOOK_ONLY) throw e; return null })
    if (read && (source === LOOK_ONLY || node.some((c) => read(...tileAt(c, z)).some((v) => v < 245)))) break
  }
  const at = node.map((c) => tileAt(c, z))
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * GRID, v = (y / size) * GRID, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, k = j * span + i
    const mix = (n) => (at[k][n] * (1 - s) + at[k + 1][n] * s) * (1 - t) + (at[k + span][n] * (1 - s) + at[k + span + 1][n] * s) * t
    read(mix(0), mix(1)).copy(out, (y * size + x) * 3)
  }
  return { image: await sharp(out, { raw: { width: size, height: size, channels: 3 } }).png().toBuffer(), source: { kind: 'aerial', name: source.name, licence: source.licence, credit: source.attribution, mayPublish: !source.lookOnly, zoom: z } }
}

/** Height of the land over the rail, across the line at the place and along it. Good to some metres: it finds a missing hill, not a kerb. */
export async function landHeights({ toLatLon, reach, left }) {
  const across = [], along = []
  for (let d = -reach; d <= reach; d += Math.max(5, reach / 40)) { across.push([d + left, toLatLon([0, d + left])]); along.push([d, toLatLon([d, 0])]) }
  const all = [...across, ...along, [0, toLatLon([0, 0])]], z = LAND.maxZoom, read = await mosaic(LAND, z, all.map((p) => p[1]))
  const height = (c) => { const [r, g, b] = read(...tileAt(c, z)); return r * 256 + g + b / 256 - 32_768 }, zero = height(toLatLon([0, 0])), rows = (list) => list.map(([d, c]) => [Math.round(d), Number((height(c) - zero).toFixed(1))])
  return { railLandM: Number(zero.toFixed(1)), across: rows(across), along: rows(along), source: { kind: 'height', name: LAND.name, licence: LAND.licence, credit: 'Mapzen, USGS, NASA and national surveys', mayPublish: true } }
}

/** Photos with a camera point and a heading, the nearest first. `most` of them are loaded for the contact sheet. */
export async function streetPhotos({ toLatLon, toPlan, left }, most = 12) {
  const at = toLatLon([0, left]), [a, b] = await Promise.all([commons(at), panoramax(at)]), list = [...a.items, ...b.items].map((p) => { const [along, side] = toPlan(p); return { ...p, along: Math.round(along), left: Math.round(side) } }).sort((p, q) => p.distM - q.distM)
  const shown = []
  await Promise.all(list.filter((p) => !p.pano).slice(0, most).map(async (p, i) => {
    const answer = await fetch(p.image, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(30_000) }).catch(() => null)
    if (answer?.ok) shown[i] = { photo: p, input: Buffer.from(await answer.arrayBuffer()) }
  }))
  return { list, shown: shown.filter(Boolean), state: { commons: a.status, panoramax: b.status } }
}
