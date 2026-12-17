import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { inflateSync } from 'node:zlib'
import { USER_AGENT } from './http.mjs'
import { CACHE_DIR } from './paths.mjs'

// AWS Open Data "Terrain Tiles" (Mapzen terrarium encoding). Sources and licences:
// https://github.com/tilezen/joerd/blob/master/docs/attribution.md
export const TERRAIN_SOURCE = {
  name: 'AWS Terrain Tiles (terrarium), zoom 12',
  url: 'https://registry.opendata.aws/terrain-tiles/',
  attribution: 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md'
}
const ZOOM = 12
const TILE_URL = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`

function decodePng(buf) {
  let off = 8
  let w = 0
  let h = 0
  let colorType = 0
  const idat = []
  while (off < buf.length) {
    const len = buf.readUInt32BE(off)
    const type = buf.toString('ascii', off + 4, off + 8)
    const data = buf.subarray(off + 8, off + 8 + len)
    if (type === 'IHDR') {
      w = data.readUInt32BE(0)
      h = data.readUInt32BE(4)
      colorType = data[9]
      if (data[8] !== 8 || data[12] !== 0) throw new Error('unsupported PNG')
    } else if (type === 'IDAT') idat.push(data)
    else if (type === 'IEND') break
    off += 12 + len
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 0
  if (!bpp) throw new Error(`unsupported PNG colour type ${colorType}`)
  const raw = inflateSync(Buffer.concat(idat))
  const stride = w * bpp
  const out = Buffer.alloc(h * stride)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]
    const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    const row = out.subarray(y * stride, (y + 1) * stride)
    const prev = y ? out.subarray((y - 1) * stride, y * stride) : null
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? row[i - bpp] : 0
      const b = prev ? prev[i] : 0
      const c = prev && i >= bpp ? prev[i - bpp] : 0
      let v = src[i]
      if (f === 1) v += a
      else if (f === 2) v += b
      else if (f === 3) v += (a + b) >> 1
      else if (f === 4) {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      row[i] = v & 255
    }
  }
  return { w, h, bpp, px: out }
}

async function tile(x, y, zoom = ZOOM) {
  const dir = join(CACHE_DIR, 'terrain')
  const path = join(dir, `${zoom}-${x}-${y}.png`)
  if (!existsSync(path)) {
    const res = await fetch(TILE_URL(zoom, x, y), { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(30000) })
    if (!res.ok) throw new Error(`terrain tile HTTP ${res.status}`)
    mkdirSync(dir, { recursive: true })
    writeFileSync(path, Buffer.from(await res.arrayBuffer()))
  }
  const img = decodePng(readFileSync(path))
  const elev = new Float32Array(img.w * img.h)
  for (let i = 0; i < elev.length; i++) {
    const p = i * img.bpp
    elev[i] = img.px[p] * 256 + img.px[p + 1] + img.px[p + 2] / 256 - 32768
  }
  return { w: img.w, elev }
}

const lonToX = (lon, zoom = ZOOM) => ((lon + 180) / 360) * 2 ** zoom
const latToY = (lat, zoom = ZOOM) => {
  const r = (lat * Math.PI) / 180
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** zoom
}

/** Returns ground(lat, lon) in metres for the area within radiusM of the point, or null when tiles fail. */
export async function loadGround(lat, lon, radiusM, zoom = ZOOM) {
  const dLat = (radiusM / 6371008.8) * (180 / Math.PI)
  const dLon = dLat / Math.cos((lat * Math.PI) / 180)
  const x0 = Math.floor(lonToX(lon - dLon, zoom))
  const x1 = Math.floor(lonToX(lon + dLon, zoom))
  const y0 = Math.floor(latToY(lat + dLat, zoom))
  const y1 = Math.floor(latToY(lat - dLat, zoom))
  const tiles = new Map()
  try {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) tiles.set(`${x},${y}`, await tile(x, y, zoom))
  } catch (err) {
    return { ground: null, error: String(err.message ?? err) }
  }
  const sample = (fx, fy) => {
    const tx = Math.floor(fx)
    const ty = Math.floor(fy)
    const t = tiles.get(`${tx},${ty}`)
    if (!t) return 0
    const px = Math.min(t.w - 1, Math.max(0, Math.floor((fx - tx) * t.w)))
    const py = Math.min(t.w - 1, Math.max(0, Math.floor((fy - ty) * t.w)))
    return t.elev[py * t.w + px]
  }
  return {
    ground(la, lo) {
      const fx = lonToX(lo, zoom)
      const fy = latToY(la, zoom)
      const step = 1 / 256
      const gx = fx - step / 2
      const gy = fy - step / 2
      const ix = Math.floor(gx * 256) / 256
      const iy = Math.floor(gy * 256) / 256
      const ax = (gx - ix) * 256
      const ay = (gy - iy) * 256
      const s00 = sample(ix + step / 2, iy + step / 2)
      const s10 = sample(ix + step * 1.5, iy + step / 2)
      const s01 = sample(ix + step / 2, iy + step * 1.5)
      const s11 = sample(ix + step * 1.5, iy + step * 1.5)
      return s00 * (1 - ax) * (1 - ay) + s10 * ax * (1 - ay) + s01 * (1 - ax) * ay + s11 * ax * ay
    }
  }
}
