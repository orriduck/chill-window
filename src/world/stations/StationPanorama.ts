import { finishSteps, type Steps } from '../../core/slicedWork'
import type { StationKitData } from './StationKitGeometry'
import { sampleStationKitTerrain, stationTerrainRadius, STATION_KIT_FLAT_OUTER_M, STATION_KIT_TERRAIN_OUTER_M, type StationKitTerrain } from './stationKits'

type PanoramaCanvas = HTMLCanvasElement | OffscreenCanvas
const terrainLayers = new WeakMap<PanoramaCanvas, PanoramaCanvas>()

/** Terrain before city paint: elevated views use measured hills and the existing 3D buildings. */
export function stationPanoramaTerrainLayer(albedo: PanoramaCanvas): PanoramaCanvas | null {
  return terrainLayers.get(albedo) ?? null
}

/** Columns and rows of the city ring image: square pixels of 360/4096 degrees. */
export const PANORAMA_WIDTH = 4096
export const PANORAMA_HEIGHT = 128
/** Elevation of the top image row, and the image row that sits on the horizon (0 top, 1 bottom). */
export const PANORAMA_MAX_ELEV_DEG = (PANORAMA_HEIGHT * 0.875 * 360) / PANORAMA_WIDTH
export const PANORAMA_GROUND_V = 0.875
/** Default effective ridge distance (m) matching CITY_RING_RADIUS_M when DEM terrain is unavailable. */
export const DEFAULT_RIDGE_DIST_M = 4600
export const TERRAIN_RIDGE_DIST_MIN_M = 1500
export const TERRAIN_RIDGE_DIST_MAX_M = 11_000
const PX_PER_DEG = PANORAMA_WIDTH / 360
const BELOW_ROWS = PANORAMA_HEIGHT * (1 - PANORAMA_GROUND_V)
/** Buildings nearer than this stay 3D only; the ring shows what lies beyond. */
const PANORAMA_MIN_DIST_M = 1100
/**
 * The ring turns with the camera, 4.6 km away. A near tower or block that stands higher than this (height by distance) has its own mesh
 * and would show a second time behind it, too large. Low blocks stay: they close the skyline.
 */
const TWICE_SEEN = 0.025
const RING_STANDS_M = 4600
export const PANORAMA_EYE_M = 4
const TERRAIN_BIN_DEG = 2
const TERRAIN_BIN_COUNT = Math.round(360 / TERRAIN_BIN_DEG)
const TILE_BUILDINGS_MAX = 10

const FACADES = [0xe6dfcf, 0xddd0b4, 0xd9c49c, 0xcdbb9c, 0xc2b08e, 0xd2b6a1, 0xc3c6ba, 0xb3b7b4, 0xa6a39c, 0xdccab0]
const OFFICES = [0xbfc4c6, 0xafb5b9, 0xcbcbc5, 0xa3abb1]
const ROOFS = [0x8e4b3b, 0x7c4334, 0x6f6c68, 0x86847f]
const HAZE = [0xc9d2d8]

/** Un-hazed natural alpine terrain palette (sRGB): montane forest -> sub-alpine slope -> granite crags. */
const TERRAIN_FOREST_LOW: readonly [number, number, number] = [42, 58, 36]
const TERRAIN_FOREST_HIGH: readonly [number, number, number] = [62, 78, 50]
const TERRAIN_SUBALPINE: readonly [number, number, number] = [78, 86, 68]
const TERRAIN_ROCK_MID: readonly [number, number, number] = [80, 88, 96]
const TERRAIN_ROCK_HIGH: readonly [number, number, number] = [108, 115, 124]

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
  /** Effective distance (m) of the ridge crest per column, mapping angle to real elevation above the stop. */
  ridgeDistM: Float32Array
  /** Estimated real height (m above stop) of the terrain crest per column. */
  ridgeTopElevM: Float32Array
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
  shapes.push({ c0: mid - half, c1: mid + half, topDeg: (Math.atan2(h - PANORAMA_EYE_M, d) * 180) / Math.PI, distM: d, wall, roof, windows: h > 9 })
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

function mixRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number
): [number, number, number] {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  ]
}

function hashPeriodic(ix: number, iy: number, periodX: number, seed: number): number {
  const wx = ((ix % periodX) + periodX) % periodX
  const s = Math.sin(wx * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123
  return s - Math.floor(s)
}

function periodicNoise2D(u: number, v: number, periodX: number, periodY: number, seed: number): number {
  const x = u * periodX
  const y = v * periodY
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const a = hashPeriodic(ix, iy, periodX, seed)
  const b = hashPeriodic(ix + 1, iy, periodX, seed)
  const c = hashPeriodic(ix, iy + 1, periodX, seed)
  const d = hashPeriodic(ix + 1, iy + 1, periodX, seed)
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}

/**
 * Un-hazed natural terrain base colour (sRGB 0..255) for a ridge column pixel at `elevM` metres above the
 * stop. Atmospheric haze is applied once live by HorizonBandSystem, never baked here.
 */
export function terrainBaseRgb(elevM: number, elevFrac: number, x: number, y: number): [number, number, number] {
  const u = x / PANORAMA_WIDTH
  const v = elevFrac
  // Seamless periodic 2D value noise (zero horizontal, vertical, or diagonal striping)
  const macro = periodicNoise2D(u, v, 32, 3, 11.3)
  const mid = periodicNoise2D(u, v, 96, 6, 37.9)
  const fine = periodicNoise2D(u, y / 224, 256, 20, 71.5)
  const fold = macro * 0.55 + mid * 0.30 + fine * 0.15

  // Monotonic elevation zones: montane spruce forest (0..380m) -> sub-alpine (380..760m) -> granite crags (760m+)
  const toSub = smoothstep(260, 560, elevM + (fold - 0.5) * 140)
  const toRock = smoothstep(620, 1080, elevM + (fold - 0.5) * 180)
  const highRock = smoothstep(1050, 1650, elevM + (mid - 0.5) * 160)

  let c = mixRgb(TERRAIN_FOREST_LOW, TERRAIN_FOREST_HIGH, fold * 0.65 + elevFrac * 0.35)
  c = mixRgb(c, TERRAIN_SUBALPINE, toSub)
  c = mixRgb(c, mixRgb(TERRAIN_ROCK_MID, TERRAIN_ROCK_HIGH, highRock * 0.7 + fine * 0.3), toRock)

  // Subtle dimensional spur/gully shading from organic fBM folds
  const shade = 0.86 + fold * 0.24 + (elevFrac - 0.4) * 0.08
  return [
    Math.max(0, Math.min(255, Math.round(c[0] * shade))),
    Math.max(0, Math.min(255, Math.round(c[1] * shade))),
    Math.max(0, Math.min(255, Math.round(c[2] * shade)))
  ]
}

/**
 * Computes effective ridge crest distance (m) per panorama column from the station's DEM terrain grid
 * so CityRing can map elevation angle back to real elevation (m ASL) for accurate snow line alignment.
 */
function buildRidgeDistances(dem: StationKitTerrain | null | undefined, f: PanoramaFrame, terrain: Float32Array, distantOnly: boolean): Float32Array {
  const out = new Float32Array(PANORAMA_WIDTH).fill(DEFAULT_RIDGE_DIST_M)
  if (!dem || dem.n < 3 || dem.cellM <= 0 || dem.h.length < dem.n * dem.n) return out
  const minDistM = distantOnly ? STATION_KIT_FLAT_OUTER_M : 500
  const maxDistM = distantOnly ? stationTerrainRadius(dem) : Math.min(10_000, stationTerrainRadius(dem))
  const stepM = Math.max(40, dem.cellM * 0.5)
  const bestAng = new Float32Array(TERRAIN_BIN_COUNT).fill(-90)
  const bestDist = new Float32Array(TERRAIN_BIN_COUNT).fill(DEFAULT_RIDGE_DIST_M)
  const hasBin = new Uint8Array(TERRAIN_BIN_COUNT)
  // Ray-march each 2° bearing through the bilinear DEM so nearby 150 m grid corners never create isolated 2° spires.
  for (let b = 0; b < TERRAIN_BIN_COUNT; b++) {
    const beta = ((b + 0.5) / TERRAIN_BIN_COUNT) * TAU
    const wx = Math.sin(beta), wz = Math.cos(beta)
    const alongDir = wx * f.fx + wz * f.fz
    const leftDir = wx * f.lx + wz * f.lz
    for (let d = minDistM; d <= maxDistM; d += stepM) {
      const elev = sampleStationKitTerrain(dem, alongDir * d, leftDir * d)
      const ang = (Math.atan2(elev - PANORAMA_EYE_M, d) * 180) / Math.PI
      if (ang > bestAng[b]) {
        bestAng[b] = ang
        bestDist[b] = Math.max(TERRAIN_RIDGE_DIST_MIN_M, Math.min(TERRAIN_RIDGE_DIST_MAX_M, d))
        hasBin[b] = 1
      }
    }
  }
  // At Kuujjuaq the source skyline includes a nearby rock cut. Keep that
  // foreground off the distant ring. Average adjacent bearings across north
  // to resolve the 150 m DEM cells straddling the 2° bins.
  const smooth = distantOnly && hasBin.every(Boolean)
  const useDemProfile = smooth || stationTerrainRadius(dem) === STATION_KIT_TERRAIN_OUTER_M
  const sample = (v: Float32Array, b: number) => {
    if (!smooth) return v[b]
    const at = (offset: number) => v[(b + offset + TERRAIN_BIN_COUNT) % TERRAIN_BIN_COUNT]
    return (at(-2) + 2 * at(-1) + 3 * at(0) + 2 * at(1) + at(2)) / 9
  }
  const dBins: { c: number; d: number; angle: number }[] = []
  for (let b = 0; b < TERRAIN_BIN_COUNT; b++) {
    if (!hasBin[b]) continue
    dBins.push({ c: ((b + 0.5) / TERRAIN_BIN_COUNT) * PANORAMA_WIDTH, d: sample(bestDist, b), angle: sample(bestAng, b) })
  }
  if (!dBins.length) return out
  for (let x = 0; x < PANORAMA_WIDTH; x++) {
    let k = dBins.findIndex((b) => b.c > x)
    if (k < 0) k = 0
    const p = dBins[(k - 1 + dBins.length) % dBins.length]
    const q = dBins[k]
    const span = (q.c - p.c + PANORAMA_WIDTH) % PANORAMA_WIDTH || PANORAMA_WIDTH
    const t = ((x - p.c + PANORAMA_WIDTH) % PANORAMA_WIDTH) / span
    const blend = t * t * (3 - 2 * t)
    out[x] = p.d + (q.d - p.d) * blend
    if (useDemProfile) terrain[x] = Math.max(0.15, p.angle + (q.angle - p.angle) * blend)
  }
  return out
}

function silhouetteColumns(bins: readonly (number | null)[] | null | undefined, f: PanoramaFrame, put: (x: number, deg: number) => void): void {
  const cBins = (bins ?? []).map((v, k) => {
    const az = ((k + 0.5) * TERRAIN_BIN_DEG - f.travelBearingDeg) * (Math.PI / 180)
    return { c: col(bearingOf(f, Math.cos(az), -Math.sin(az))), v: v ?? 0 }
  }).sort((p, q) => p.c - q.c)
  if (!cBins.length) return
  for (let x = 0; x < PANORAMA_WIDTH; x++) {
    let k = cBins.findIndex((b) => b.c > x)
    if (k < 0) k = 0
    const p = cBins[(k - 1 + cBins.length) % cBins.length]
    const q = cBins[k]
    const span = (q.c - p.c + PANORAMA_WIDTH) % PANORAMA_WIDTH || PANORAMA_WIDTH
    const t = ((x - p.c + PANORAMA_WIDTH) % PANORAMA_WIDTH) / span
    put(x, p.v + (q.v - p.v) * (t * t * (3 - 2 * t)))
  }
}

/**
 * Shapes of the closed city ring seen from the stop: ring B block hulls beyond 1.1 km, ring C tiles split
 * into buildings, ring D towers and landmarks, and the real terrain silhouette (`skyline.terrain`, 2-degree
 * compass bins) behind them, raised to `skyline.mountains` where ridges beyond the ground grid stand higher. When `demTerrain` is supplied, each column also stores its effective ridge
 * crest distance so CityRing aligns the live snow line with the 3D DEM mountains.
 */
export const stationPanoramaShapes = (...on: Parameters<typeof panoramaShapeSteps>): StationPanoramaData => finishSteps(panoramaShapeSteps(...on))

export function* panoramaShapeSteps(kit: StationKitData, f: PanoramaFrame, demTerrain?: StationKitTerrain | null): Steps<StationPanoramaData> {
  const shapes: PanoramaShape[] = []
  for (let i = 0; i < (kit.bf ?? []).length; i++) {
    const row = kit.bf![i]
    let sa = 0, sl = 0, n = 0, r = 0
    for (let k = 1; k + 1 < row.length; k += 2) { sa += row[k]; sl += row[k + 1]; n++ }
    if (!n) continue
    sa /= n; sl /= n
    for (let k = 1; k + 1 < row.length; k += 2) r = Math.max(r, Math.hypot(row[k] - sa, row[k + 1] - sl))
    const h = Math.max(3, row[0] / 10)
    if (h > Math.hypot(sa, sl) * TWICE_SEEN) continue
    pushShape(shapes, f, sa, sl, r * 0.8, h, h > 30 ? OFFICES[i % OFFICES.length] : FACADES[i % FACADES.length], ROOFS[i % 2])
  }
  const tile = kit.tileM
  for (let i = 0; i < kit.c.length; i++) {
    if (i % 400 === 0) yield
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
    const [a, l, h, area] = kit.d[i], dist = Math.hypot(a, l)
    if (dist < RING_STANDS_M && h > dist * TWICE_SEEN) continue
    pushShape(shapes, f, a, l, Math.max(4, Math.min(30, Math.sqrt(area || 200) / 2)), h, OFFICES[i % OFFICES.length], ROOFS[2 + (i % 2)])
  }
  yield
  shapes.sort((p, q) => q.distM - p.distM)
  yield

  const terrain = new Float32Array(PANORAMA_WIDTH)
  // Sisimiut, Qikiqtarjuaq, and the Nunavik/Hudson Strait halts sit beside steep coastal bluffs whose
  // nearby DEM corners fall into isolated 2° bins, creating sharp volcano-like spires.
  // Ray-march each bearing through the bilinear DEM beyond the site (and smooth coastal halts).
  let ridges = kit.skyline?.terrain
  const polarCoastalHorizon = kit.id === 'kangirsuk' || kit.id === 'quaqtaq-portal' || kit.id === 'kimmirut'
  if ((kit.id === 'sisimiut' || kit.id === 'qikiqtarjuaq' || polarCoastalHorizon) && demTerrain) {
    const radius = stationTerrainRadius(demTerrain)
    const startD = polarCoastalHorizon ? 2600 : kit.id === 'qikiqtarjuaq' ? 850 : 500
    const rawRidges = Array.from({ length: TERRAIN_BIN_COUNT }, (_, i) => {
      const az = ((i + 0.5) * TERRAIN_BIN_DEG - f.travelBearingDeg) * Math.PI / 180
      const along = Math.cos(az), left = -Math.sin(az)
      let slope = 0
      for (let d = startD; d <= radius; d += demTerrain.cellM / 2) {
        slope = Math.max(slope, (sampleStationKitTerrain(demTerrain, along * d, left * d) - PANORAMA_EYE_M) / d)
      }
      return Math.atan(slope) * 180 / Math.PI
    })
    if (polarCoastalHorizon) {
      const at = (i: number) => rawRidges[(i + TERRAIN_BIN_COUNT) % TERRAIN_BIN_COUNT]
      ridges = rawRidges.map((_, i) => (at(i - 2) + 2 * at(i - 1) + 3 * at(i) + 2 * at(i + 1) + at(i + 2)) / 9)
    } else if (kit.id === 'qikiqtarjuaq') {
      // Broad glaciated Baffin fjord silhouette: gentle 5-tap Gaussian filter removes artificial narrow peaks.
      const at = (i: number) => rawRidges[(i + TERRAIN_BIN_COUNT) % TERRAIN_BIN_COUNT]
      ridges = rawRidges.map((_, i) => (at(i - 2) + 4 * at(i - 1) + 6 * at(i) + 4 * at(i + 1) + at(i + 2)) / 16)
    } else {
      ridges = rawRidges
    }
  }
  silhouetteColumns(ridges, f, (x, deg) => { terrain[x] = Math.max(0.15, deg) })
  yield
  const ridgeDistM = buildRidgeDistances(demTerrain, f, terrain, kit.id === 'kuujjuaq')
  yield
  silhouetteColumns(kit.skyline?.mountains, f, (x, deg) => {
    if (deg <= terrain[x]) return
    terrain[x] = deg
    ridgeDistM[x] = TERRAIN_RIDGE_DIST_MAX_M
  })
  const ridgeTopElevM = new Float32Array(PANORAMA_WIDTH)
  for (let x = 0; x < PANORAMA_WIDTH; x++) {
    ridgeTopElevM[x] = terrain[x] > 0 ? Math.max(0, Math.tan((terrain[x] * Math.PI) / 180) * ridgeDistM[x] + PANORAMA_EYE_M) : 0
  }
  yield
  const profile = Float32Array.from(terrain)
  for (const s of shapes) {
    for (let x = Math.floor(s.c0); x <= Math.ceil(s.c1); x++) {
      const w = ((x % PANORAMA_WIDTH) + PANORAMA_WIDTH) % PANORAMA_WIDTH
      if (s.topDeg > profile[w]) profile[w] = s.topDeg
    }
  }
  const top = profile.reduce((m, v) => Math.max(m, v), 0)
  const height = Math.max(PANORAMA_HEIGHT, Math.ceil((Math.ceil((top + 0.5) * PX_PER_DEG) + BELOW_ROWS) / 32) * 32)
  return { shapes, terrain, ridgeDistM, ridgeTopElevM, profile, height, groundV: 1 - BELOW_ROWS / height, maxElevDeg: (height - BELOW_ROWS) / PX_PER_DEG }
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

/**
 * Paints the ring: un-hazed matte albedo with a transparent sky, and window lights on black for night.
 * Terrain pixels clear emissive alpha to 0 so CityRing applies live alpine rock shading and seasonal snow
 * exclusively to terrain, while buildings keep emissive alpha at 1 (never snowed as mountain peaks).
 */
export function* paintStationPanorama(data: StationPanoramaData, albedo: Ctx2D, emissive: Ctx2D): Generator<void, void, void> {
  const W = PANORAMA_WIDTH, H = data.height
  const groundRow = H - BELOW_ROWS
  const rowOf = (deg: number) => groundRow - deg * PX_PER_DEG
  albedo.clearRect(0, 0, W, H)
  emissive.fillStyle = '#000'
  emissive.fillRect(0, 0, W, H)

  if (typeof albedo.createImageData === 'function' && typeof albedo.putImageData === 'function' && typeof emissive.createImageData === 'function' && typeof emissive.putImageData === 'function') {
    const aImg = albedo.createImageData(W, H)
    const eImg = emissive.createImageData(W, H)
    const aData = aImg.data
    const eData = eImg.data
    // Initialize emissive as opaque black (alpha = 255 -> non-terrain sky/buildings)
    for (let i = 3; i < eData.length; i += 4) eData[i] = 255

    for (let x = 0; x < W; x++) {
      if (x % 24 === 23) yield
      const baseDeg = data.terrain[x]
      // Subtle organic crest micro-relief on mountain silhouettes (zero at flat sea level)
      const u = x / W
      const micro = baseDeg > 0.35
        ? ((periodicNoise2D(u, 0.25, 192, 2, 17.3) - 0.5) * 0.09 + (periodicNoise2D(u, 0.75, 480, 2, 53.1) - 0.5) * 0.04) * smoothstep(0.35, 1.4, baseDeg)
        : 0
      const topDeg = Math.max(0.15, baseDeg + micro)
      const exactTop = Math.max(0, Math.min(H - 1, rowOf(topDeg)))
      const topFloor = Math.floor(exactTop)
      const topCoverage = clamp01(1 - (exactTop - topFloor))
      const topElevM = data.ridgeTopElevM[x]
      // Clear 1 row above the anti-aliased crest in emissive alpha so bilinear filtering at the skyline stays terrain
      if (topFloor > 0) eData[((topFloor - 1) * W + x) * 4 + 3] = 0
      // Sub-pixel anti-aliased crest pixel eliminates discrete vertical stair-stepping on gentle ridges
      const [cr, cg, cb] = terrainBaseRgb(topElevM, 1, x, topFloor)
      const topOff = (topFloor * W + x) * 4
      aData[topOff] = cr
      aData[topOff + 1] = cg
      aData[topOff + 2] = cb
      aData[topOff + 3] = Math.round(topCoverage * 255)
      eData[topOff + 3] = 0
      for (let y = topFloor + 1; y < H; y++) {
        const deg = (groundRow - y) / PX_PER_DEG
        const elevFrac = topDeg > 0 ? clamp01(deg / topDeg) : 0
        const [r, g, b] = terrainBaseRgb(topElevM * elevFrac, elevFrac, x, y)
        const off = (y * W + x) * 4
        aData[off] = r
        aData[off + 1] = g
        aData[off + 2] = b
        aData[off + 3] = 255
        eData[off + 3] = 0
      }
    }
    yield
    albedo.putImageData(aImg, 0, 0)
    emissive.putImageData(eImg, 0, 0)
  } else {
    for (let x = 0; x < W; x++) {
      const topDeg = data.terrain[x]
      const yTop = Math.max(0, rowOf(topDeg))
      const topElevM = data.ridgeTopElevM[x]
      const [r, g, b] = terrainBaseRgb(topElevM, 1, x, yTop)
      albedo.fillStyle = `rgb(${r},${g},${b})`
      albedo.fillRect(x, yTop, 1, H - yTop)
      const ey = Math.max(0, Math.floor(yTop) - 1)
      emissive.clearRect(x, ey, 1, H - ey)
    }
  }
  yield
  const source = albedo.canvas
  if (source && typeof source.width === 'number') {
    const terrain = typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(W, H)
      : typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: W, height: H }) : null
    const ctx = terrain?.getContext('2d') as Ctx2D | null | undefined
    if (terrain && ctx) {
      ctx.drawImage(source, 0, 0)
      terrainLayers.set(source, terrain)
    }
  }

  for (let i = 0; i < data.shapes.length; i++) {
    if ((i & 31) === 31) yield
    const s = data.shapes[i]
    const haze = Math.min(0.55, (s.distM - PANORAMA_MIN_DIST_M) / 16000)
    const top = Math.min(groundRow - 1, rowOf(s.topDeg))
    albedo.fillStyle = mixHex(s.wall, HAZE[0], haze)
    wrapRect(albedo, s.c0, top, s.c1, H)
    albedo.fillStyle = mixHex(s.roof, HAZE[0], haze)
    wrapRect(albedo, s.c0, top, s.c1, top + 1)
    // Restore opaque alpha on building silhouettes so CityRing never applies mountain snow to facades
    emissive.fillStyle = '#000'
    wrapRect(emissive, s.c0, top, s.c1, H)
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
