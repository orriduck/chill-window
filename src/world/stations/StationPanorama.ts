import type { StationKitData } from './StationKitGeometry'

/** Columns and rows of the city ring image: square pixels of 360/4096 degrees. */
export const PANORAMA_WIDTH = 4096
export const PANORAMA_HEIGHT = 128
/** Elevation of the top image row, and the image row that sits on the horizon (0 top, 1 bottom). */
export const PANORAMA_MAX_ELEV_DEG = (PANORAMA_HEIGHT * 0.875 * 360) / PANORAMA_WIDTH
export const PANORAMA_GROUND_V = 0.875
const PX_PER_DEG = PANORAMA_WIDTH / 360
const BELOW_ROWS = PANORAMA_HEIGHT * (1 - PANORAMA_GROUND_V)
/** Buildings nearer than this stay 3D only; the ring shows what lies beyond. */
const PANORAMA_MIN_DIST_M = 1100
const EYE_M = 4
const TERRAIN_BIN_DEG = 2
const TILE_BUILDINGS_MAX = 10

const FACADES = [0xe6dfcf, 0xddd0b4, 0xd9c49c, 0xcdbb9c, 0xc2b08e, 0xd2b6a1, 0xc3c6ba, 0xb3b7b4, 0xa6a39c, 0xdccab0]
const OFFICES = [0xbfc4c6, 0xafb5b9, 0xcbcbc5, 0xa3abb1]
const ROOFS = [0x8e4b3b, 0x7c4334, 0x6f6c68, 0x86847f]
const HILL = [0x5b6a52, 0x66735a, 0x56634e]
const HAZE = [0xc9d2d8]

/** Kit frame: forward and left unit vectors of the stop in world XZ. */
export interface PanoramaFrame {
  fx: number
  fz: number
  lx: number
  lz: number
  travelBearingDeg: number
}

export interface PanoramaShape {
  /** Column span (may pass the image edge and wrap), top elevation (deg), distance (m), colours. */
  c0: number
  c1: number
  topDeg: number
  distM: number
  wall: number
  roof: number
  windows: boolean
}

export interface StationPanoramaData {
  shapes: PanoramaShape[]
  /** Terrain silhouette elevation (deg) per column. */
  terrain: Float32Array
  /** Highest elevation (deg) drawn in each column: terrain or building; > 0 everywhere means the ring is closed. */
  profile: Float32Array
  /** Image rows: taller than PANORAMA_HEIGHT where the real ridges rise above PANORAMA_MAX_ELEV_DEG (square pixels). */
  height: number
  groundV: number
  maxElevDeg: number
}

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

const TAU = Math.PI * 2

/** World bearing (radians, atan2(x, z) convention, 0..2pi) of a kit-local direction [along, left]. */
function bearingOf(f: PanoramaFrame, a: number, l: number): number {
  const b = Math.atan2(f.fx * a + f.lx * l, f.fz * a + f.lz * l)
  return b < 0 ? b + TAU : b
}

const col = (bearing: number) => (bearing / TAU) * PANORAMA_WIDTH

function pushShape(shapes: PanoramaShape[], f: PanoramaFrame, a: number, l: number, halfW: number, h: number, wall: number, roof: number) {
  const d = Math.hypot(a, l)
  if (d < PANORAMA_MIN_DIST_M) return
  const mid = col(bearingOf(f, a, l))
  const half = Math.max(0.6, (Math.atan2(halfW, d) / TAU) * PANORAMA_WIDTH)
  shapes.push({ c0: mid - half, c1: mid + half, topDeg: (Math.atan2(h - EYE_M, d) * 180) / Math.PI, distM: d, wall, roof, windows: h > 9 })
}

/**
 * Shapes of the closed city ring seen from the stop: ring B block hulls beyond 1.1 km, ring C tiles split
 * into buildings, ring D towers and landmarks, and the real terrain silhouette (`skyline.terrain`, 2-degree
 * compass bins) behind them.
 */
export function stationPanoramaShapes(kit: StationKitData, f: PanoramaFrame): StationPanoramaData {
  const shapes: PanoramaShape[] = []
  for (let i = 0; i < (kit.bf ?? []).length; i++) {
    const row = kit.bf![i]
    let sa = 0, sl = 0, n = 0, r = 0
    for (let k = 1; k + 1 < row.length; k += 2) { sa += row[k]; sl += row[k + 1]; n++ }
    if (!n) continue
    sa /= n; sl /= n
    for (let k = 1; k + 1 < row.length; k += 2) r = Math.max(r, Math.hypot(row[k] - sa, row[k + 1] - sl))
    const h = Math.max(3, row[0] / 10)
    pushShape(shapes, f, sa, sl, r * 0.8, h, h > 30 ? OFFICES[i % OFFICES.length] : FACADES[i % FACADES.length], ROOFS[i % 2])
  }
  const tile = kit.tileM
  for (let i = 0; i < kit.c.length; i++) {
    const [a, l, foot, meanDm, p90Dm, , count] = kit.c[i]
    const k = Math.max(2, Math.min(TILE_BUILDINGS_MAX, Math.round(count / 2)))
    const side = Math.max(10, Math.min(tile * 0.45, Math.sqrt(foot / k)))
    for (let j = 0; j < k; j++) {
      const oa = (hash(i * 31 + j) - 0.5) * (tile - side)
      const ol = (hash(i * 57 + j + 3) - 0.5) * (tile - side)
      const h = Math.max(5, ((j === 0 ? p90Dm : meanDm) / 10) * (0.8 + hash(i * 13 + j) * 0.4))
      pushShape(shapes, f, a + oa, l + ol, side / 2, h, FACADES[(i * 3 + j) % FACADES.length], ROOFS[(i + j) % ROOFS.length])
    }
  }
  for (let i = 0; i < kit.d.length; i++) {
    const [a, l, h, area] = kit.d[i]
    pushShape(shapes, f, a, l, Math.max(4, Math.min(30, Math.sqrt(area || 200) / 2)), h, OFFICES[i % OFFICES.length], ROOFS[2 + (i % 2)])
  }
  shapes.sort((p, q) => q.distM - p.distM)

  const terrain = new Float32Array(PANORAMA_WIDTH)
  const bins = kit.skyline?.terrain ?? []
  const cBins = bins.map((v, k) => {
    const az = ((k + 0.5) * TERRAIN_BIN_DEG - f.travelBearingDeg) * (Math.PI / 180)
    return { c: col(bearingOf(f, Math.cos(az), -Math.sin(az))), v: v ?? 0 }
  }).sort((p, q) => p.c - q.c)
  if (cBins.length) {
    for (let x = 0; x < PANORAMA_WIDTH; x++) {
      let k = cBins.findIndex((b) => b.c > x)
      if (k < 0) k = 0
      const p = cBins[(k - 1 + cBins.length) % cBins.length]
      const q = cBins[k]
      const span = (q.c - p.c + PANORAMA_WIDTH) % PANORAMA_WIDTH || PANORAMA_WIDTH
      const t = ((x - p.c + PANORAMA_WIDTH) % PANORAMA_WIDTH) / span
      terrain[x] = Math.max(0.15, p.v + (q.v - p.v) * (t * t * (3 - 2 * t)))
    }
  }
  const profile = Float32Array.from(terrain)
  for (const s of shapes) {
    for (let x = Math.floor(s.c0); x <= Math.ceil(s.c1); x++) {
      const w = ((x % PANORAMA_WIDTH) + PANORAMA_WIDTH) % PANORAMA_WIDTH
      if (s.topDeg > profile[w]) profile[w] = s.topDeg
    }
  }
  const top = profile.reduce((m, v) => Math.max(m, v), 0)
  const height = Math.max(PANORAMA_HEIGHT, Math.ceil((Math.ceil((top + 0.5) * PX_PER_DEG) + BELOW_ROWS) / 32) * 32)
  return { shapes, terrain, profile, height, groundV: 1 - BELOW_ROWS / height, maxElevDeg: (height - BELOW_ROWS) / PX_PER_DEG }
}

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D


function mixHex(a: number, b: number, t: number): string {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t)
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`
}

function wrapRect(ctx: Ctx2D, c0: number, y0: number, c1: number, y1: number) {
  const W = PANORAMA_WIDTH
  for (const off of [-W, 0, W]) {
    const a = c0 + off, b = c1 + off
    if (b < 0 || a > W) continue
    ctx.fillRect(a, y0, b - a, y1 - y0)
  }
}

/** Paints the ring: matte albedo with a transparent sky, and window lights on black for night. */
export function* paintStationPanorama(data: StationPanoramaData, albedo: Ctx2D, emissive: Ctx2D): Generator<void, void, void> {
  const W = PANORAMA_WIDTH, H = data.height
  const groundRow = H - BELOW_ROWS
  const rowOf = (deg: number) => groundRow - deg * PX_PER_DEG
  albedo.clearRect(0, 0, W, H)
  emissive.fillStyle = '#000'
  emissive.fillRect(0, 0, W, H)
  for (let x = 0; x < W; x++) {
    albedo.fillStyle = mixHex(HILL[(x >> 7) % HILL.length], HAZE[0], 0.35)
    const y = rowOf(data.terrain[x])
    albedo.fillRect(x, y, 1, H - y)
  }
  yield
  for (let i = 0; i < data.shapes.length; i++) {
    if ((i & 255) === 255) yield
    const s = data.shapes[i]
    const haze = Math.min(0.55, (s.distM - PANORAMA_MIN_DIST_M) / 16000)
    const top = Math.min(groundRow - 1, rowOf(s.topDeg))
    albedo.fillStyle = mixHex(s.wall, HAZE[0], haze)
    wrapRect(albedo, s.c0, top, s.c1, H)
    albedo.fillStyle = mixHex(s.roof, HAZE[0], haze)
    wrapRect(albedo, s.c0, top, s.c1, top + 1)
    if (!s.windows || s.c1 - s.c0 < 2) continue
    for (let y = top + 2; y < groundRow - 1; y += 2) {
      for (let x = Math.ceil(s.c0) + 0.5; x < s.c1 - 0.5; x += 2) {
        const lit = hash(i * 7.31 + x * 1.7 + y * 3.1)
        albedo.fillStyle = mixHex(0x5a6066, HAZE[0], haze)
        wrapRect(albedo, x, y, x + 1, y + 1)
        if (lit > 0.62) {
          emissive.fillStyle = lit > 0.9 ? '#fff1c8' : '#e8b866'
          wrapRect(emissive, x, y, x + 1, y + 1)
        }
      }
    }
  }
}

/** PNG data URL of a painted city ring (tests and evidence). */
export async function panoramaDataUrl(p: { albedo: HTMLCanvasElement | OffscreenCanvas } | null): Promise<string | null> {
  const c = p?.albedo
  if (!c) return null
  if ('toDataURL' in c) return c.toDataURL('image/png')
  const blob = await c.convertToBlob({ type: 'image/png' })
  return await new Promise<string>((res) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.readAsDataURL(blob)
  })
}
