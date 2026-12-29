import {
  Fn,
  abs,
  dFdx,
  dFdy,
  dot,
  float,
  floor,
  fract,
  fwidth,
  mix,
  sin,
  smoothstep,
  step,
  texture,
  vec2,
  vec3
} from 'three/tsl'
import { getSharedTslNoiseTexture } from '../core/tslNoise'
import { worldXZ } from '../core/worldAnchor'

type Node = any

export interface WallAoOptions {
  /** Local or world height above ground/waterline in metres (0 = base contact). */
  heightAboveBase: Node
  /** Optional distance below roof eave/cornice in metres (0 = right under eave). */
  distanceBelowEave?: Node
  /** Surface normal Y component (negative on downward-facing overhangs & bridge soffits). */
  normalY: Node
  /** Mask in [0, 1] restricting base/eave AO to vertical wall/pier surfaces. */
  wallMask?: Node
  /** Optional mask in [0, 1] enabling eave darkening (e.g. tall walls with eaves). */
  eaveMask?: Node
  /** Optional per-building/style seed mixed into deterministic world-tile tonal variation. */
  seed?: Node
  /** Optional live wetness uniform (0..1) subtly boosting lower-wall capillary splashback in rain. */
  uWetness?: Node
  /** World tile pitch in metres for deterministic block/pier tonal variation (default 18 m). */
  tilePitchM?: number
  /** Peak darkening at base contact (0..1, default 0.34). */
  baseDarken?: number
  /** Peak desaturation at wall base (0..1, default 0.28). */
  baseDesat?: number
  /** Peak darkening directly under roof eaves (0..1, default 0.22). */
  eaveDarken?: number
  /** Peak darkening on downward-facing overhangs & bridge soffits (0..1, default 0.36). */
  overhangDarken?: number
  /** Amplitude of deterministic block/pier luminance variation (default 0.13 -> +-6.5%). */
  tonalAmp?: number
}

/**
 * In-place TSL steps for callers already inside an outer `Fn()` block (avoids nested `Fn()` build depth on iOS JSC).
 */
export function buildWallGroundAndEaveAo(albedo: Node, opts: WallAoOptions): Node {
  const tilePitch = opts.tilePitchM ?? 18.0
  const baseDarken = opts.baseDarken ?? 0.34
  const baseDesat = opts.baseDesat ?? 0.28
  const eaveDarken = opts.eaveDarken ?? 0.22
  const overhangDarken = opts.overhangDarken ?? 0.36
  const tonalAmp = opts.tonalAmp ?? 0.13

  const col = albedo.toVar()
  const wMask = (opts.wallMask ?? float(1.0)).toVar()

  // 1. Deterministic tile-seeded block/pier tonal & subtle warm/cool mineral variation
  const tile: Node = floor(worldXZ().div(float(tilePitch))).toVar()
  const seed = (opts.seed ?? float(0.0)).toVar()
  const p1 = tile.x.mul(12.9898).add(tile.y.mul(78.233)).toVar()
  const h1 = fract(sin(p1.add(seed.mul(37.719))).mul(43758.5453)).toVar()
  const p2 = tile.x.mul(41.123).add(tile.y.mul(19.713)).toVar()
  const h2 = fract(sin(p2.add(seed.mul(11.31))).mul(24634.6345)).toVar()
  const lumaShift = float(1.0).add(h1.sub(0.5).mul(float(tonalAmp))).toVar()
  const tempTint = mix(vec3(0.964, 0.986, 1.032), vec3(1.036, 1.005, 0.960), h2).toVar()
  col.assign(mix(col, col.mul(lumaShift).mul(tempTint), wMask))

  // 2. Wall-base grounding AO (0..2.2 m broad rise + 0..0.55 m crisp ground/road contact seam)
  const h = opts.heightAboveBase.toVar()
  const baseBroad = float(1.0).sub(smoothstep(float(0.0), float(2.2), h)).mul(wMask).toVar()
  const baseSeam = float(1.0).sub(smoothstep(float(0.0), float(0.55), h)).mul(wMask).toVar()
  const rainSplash = (opts.uWetness ? smoothstep(float(0.12), float(0.85), opts.uWetness).mul(0.14) : float(0.0)).toVar()
  const baseOcc = baseBroad.mul(0.54).add(baseSeam.mul(0.46)).clamp(0.0, 1.0).toVar()
  const luma = dot(col, vec3(0.2126, 0.7152, 0.0722)).toVar()
  const dampTint = vec3(luma.mul(0.94), luma.mul(0.96), luma.mul(0.995)).toVar()
  const desatW = baseBroad.mul(float(baseDesat).add(rainSplash)).clamp(0.0, 0.58).toVar()
  col.assign(mix(col, dampTint, desatW))
  const occScale = float(1.0).sub(baseOcc.mul(float(baseDarken).add(rainSplash)).clamp(0.0, 0.62)).toVar()
  col.assign(col.mul(occScale))

  // 3. Top eave shadow under roof overhang (0..1.25 m below eave)
  if (opts.distanceBelowEave) {
    const eMask = (opts.eaveMask ?? wMask).toVar()
    const eaveGrad = float(1.0).sub(smoothstep(float(0.0), float(1.25), opts.distanceBelowEave)).mul(eMask).toVar()
    col.assign(col.mul(float(1.0).sub(eaveGrad.mul(float(eaveDarken)))))
  }

  // 4. Downward overhang / soffit / bridge underside ambient occlusion
  const downAo = smoothstep(float(-0.12), float(-0.72), opts.normalY).toVar()
  col.assign(col.mul(float(1.0).sub(downAo.mul(float(overhangDarken)))))

  return col
}

/**
 * Zero-bake procedural TSL wall-base AO, eave/overhang darkening, and deterministic tile-seeded
 * block tonal variation. Wrapped in a single flat `Fn()` with `.toVar()` so Three.js `Node.build()`
 * recursion stays O(1) and safe on iOS JavaScriptCore (`<= 35`).
 */
export function applyWallGroundAndEaveAo(albedo: Node, opts: WallAoOptions): Node {
  return Fn(() => buildWallGroundAndEaveAo(albedo, opts))()
}

export interface WeatherWetnessOptions {
  /** Live weather wetness uniform (0..1; ~0.04 clear, ~0.92 rain). */
  uWetness: Node
  /** Optional snow-cover mask (0..1) that keeps snow-covered areas dry and matte. */
  snowMask?: Node
  /** Optional surface eligibility mask (0..1, default 1.0). */
  surfaceMask?: Node
  /** Optional pre-sampled [0, 1] noise for organic rain sheen/puddle breakup (zero extra texture fetch). */
  sheenNoise?: Node
  /** Peak albedo darkening factor in rain (0..1, e.g. 0.36 asphalt/roofs, 0.26 stone). */
  darkenStrength?: number
  /** Wet minimum roughness in rain puddles/sheen streaks (e.g. 0.05 asphalt/roof, 0.16 stone). */
  wetRoughMin?: number
  /** Wet maximum roughness in rain damp patches (e.g. 0.15 asphalt/roof, 0.28 stone). */
  wetRoughMax?: number
}

/** In-place weather albedo darkening for callers already inside an outer `Fn()` block. */
export function buildWeatherWetnessAlbedo(albedo: Node, opts: WeatherWetnessOptions): Node {
  const darkenStrength = opts.darkenStrength ?? 0.30
  const col = albedo.toVar()
  const dryGate = (opts.snowMask ? float(1.0).sub(opts.snowMask.mul(0.88)) : float(1.0)).toVar()
  const sMask = (opts.surfaceMask ?? float(1.0)).toVar()
  const wetRamp = smoothstep(float(0.08), float(0.86), opts.uWetness).toVar()
  const wetDrive = wetRamp.mul(dryGate).mul(sMask).clamp(0.0, 1.0).toVar()
  const breakup = (opts.sheenNoise ? float(0.82).add(opts.sheenNoise.mul(0.36)) : float(1.0)).toVar()
  const darkAmt = wetDrive.mul(float(darkenStrength)).mul(breakup).clamp(0.0, 0.56).toVar()
  return col.mul(float(1.0).sub(darkAmt))
}

/** In-place weather roughness response for callers already inside an outer `Fn()` block. */
export function buildWeatherWetnessRoughness(dryRoughness: Node, opts: WeatherWetnessOptions): Node {
  const wetMin = opts.wetRoughMin ?? 0.08
  const wetMax = opts.wetRoughMax ?? 0.20
  const baseR = dryRoughness.toVar()
  const dryGate = (opts.snowMask ? float(1.0).sub(opts.snowMask.mul(0.88)) : float(1.0)).toVar()
  const sMask = (opts.surfaceMask ?? float(1.0)).toVar()
  const wetRamp = smoothstep(float(0.08), float(0.86), opts.uWetness).toVar()
  const wetDrive = wetRamp.mul(dryGate).mul(sMask).clamp(0.0, 1.0).toVar()
  const sheenTile: Node = floor(worldXZ().mul(0.35)).toVar()
  const sheen = (opts.sheenNoise
    ? opts.sheenNoise
    : fract(sin(dot(sheenTile, vec2(12.9898, 78.233))).mul(43758.5453))).toVar()
  const targetWet = mix(float(wetMin), float(wetMax), sheen).toVar()
  return mix(baseR, targetWet.min(baseR), wetDrive)
}

/**
 * Weather-driven albedo deepening & roughness response for exterior roads, roofs, and stone/concrete.
 * Strictly zero effect in clear weather (`wetness <= 0.08`, preserving naturally matte dry surfaces);
 * in rain, deepens porous albedo and drops roughness with organic sheen variation for crisp reflections.
 */
export function applyWeatherWetnessAlbedo(albedo: Node, opts: WeatherWetnessOptions): Node {
  return Fn(() => buildWeatherWetnessAlbedo(albedo, opts))()
}

export function applyWeatherWetnessRoughness(dryRoughness: Node, opts: WeatherWetnessOptions): Node {
  return Fn(() => buildWeatherWetnessRoughness(dryRoughness, opts))()
}

export interface HexTileCoords {
  uv1: Node
  uv2: Node
  uv3: Node
  w1: Node
  w2: Node
  w3: Node
  gx: Node
  gy: Node
}

function hexCellOffset(cell: Node): Node {
  const ox = fract(sin(cell.x.mul(127.1).add(cell.y.mul(311.7))).mul(43758.5453))
  const oy = fract(sin(cell.x.mul(269.5).add(cell.y.mul(183.3))).mul(43758.5453))
  return vec2(ox, oy)
}

/**
 * Equilateral hex-lattice stochastic UV decomposition (zero new textures, flat `.toVar()` graph):
 * Splits any 2D coordinate into 3 surrounding hex-cell UVs with power-4 normalized barycentric weights
 * and explicit screen-space gradients `(gx, gy)` so `.grad(gx, gy)` preserves full 16x anisotropic
 * filtering with zero mip seams at cell boundaries and zero periodic repetition at distance.
 */
export function buildHexTileCoords(uvCoord: Node): HexTileCoords {
  const uvBase: Node = vec2(uvCoord).toVar()
  const gx: Node = dFdx(uvBase).toVar()
  const gy: Node = dFdy(uvBase).toVar()
  // Skew into equilateral triangle/hex lattice: [[1, -1/sqrt(3)], [0, 2/sqrt(3)]]
  const sx = uvBase.x.sub(uvBase.y.mul(0.57735027)).toVar()
  const sy = uvBase.y.mul(1.15470054).toVar()
  const ix = floor(sx).toVar()
  const iy = floor(sy).toVar()
  const fx = fract(sx).toVar()
  const fy = fract(sy).toVar()
  const upper = step(fy, fx).toVar()

  const c1 = vec2(ix, iy).toVar()
  const c2 = vec2(ix.add(upper), iy.add(float(1.0).sub(upper))).toVar()
  const c3 = vec2(ix.add(1.0), iy.add(1.0)).toVar()

  const r1 = float(1.0).sub(fx.max(fy)).max(0.0).toVar()
  const r2 = abs(fx.sub(fy)).toVar()
  const r3 = fx.min(fy).max(0.0).toVar()

  // Power-4 contrast-preserving barycentric weights keep hex seams crisp without washing micro-detail.
  // Use exact algebraic squaring (r^2 * r^2) instead of transcendental pow(r, 4.0).
  const r1Sq = r1.mul(r1).toVar()
  const r2Sq = r2.mul(r2).toVar()
  const r3Sq = r3.mul(r3).toVar()
  const p1 = r1Sq.mul(r1Sq).toVar()
  const p2 = r2Sq.mul(r2Sq).toVar()
  const p3 = r3Sq.mul(r3Sq).toVar()
  const wSum = p1.add(p2).add(p3).max(0.0001).toVar()

  const w1 = p1.div(wSum).toVar()
  const w2 = p2.div(wSum).toVar()
  const w3 = p3.div(wSum).toVar()

  const uv1 = uvBase.add(hexCellOffset(c1)).toVar()
  const uv2 = uvBase.add(hexCellOffset(c2)).toVar()
  const uv3 = uvBase.add(hexCellOffset(c3)).toVar()

  return { uv1, uv2, uv3, w1, w2, w3, gx, gy }
}

/**
 * Hex-stochastic 3-tap RGBA texture sampler using explicit gradients (preserves 16x anisotropy,
 * zero tile-grid repetition on asphalt, stone, plaster, and gravel).
 */
export function sampleHexRgba(tex: any, uvCoord: Node): Node {
  return Fn(() => {
    const h = buildHexTileCoords(uvCoord)
    const s1 = texture(tex, h.uv1).grad(h.gx, h.gy).toVar()
    const s2 = texture(tex, h.uv2).grad(h.gx, h.gy).toVar()
    const s3 = texture(tex, h.uv3).grad(h.gx, h.gy).toVar()
    return s1.mul(h.w1).add(s2.mul(h.w2)).add(s3.mul(h.w3))
  })()
}

export interface MicroDetailOptions {
  /** Primary micro-grain scale in cycles per metre (default 3.8). */
  freq?: number
  /** Peak normal perturbation amplitude (default 0.24). */
  normalStrength?: number
  /** Peak roughness modulation amplitude +- (default 0.08). */
  roughStrength?: number
  /** Distance in metres where micro-detail starts fading out (default 14 m). */
  fadeStartM?: number
  /** Distance in metres where micro-detail reaches zero (default 52 m). */
  fadeEndM?: number
}

/**
 * Zero-download high-frequency micro-detail normal & micro-roughness perturbation reusing the
 * already-bound anisotropic `SharedSeamlessTslNoiseLUT`. Strictly pixel-footprint (`fwidth`) and
 * distance-gated so near-window ballast, asphalt, concrete, and brick gain crisp tactile grain
 * with zero aliasing or far-field shimmer. Must be called inside an outer `Fn()` block.
 */
export function buildMicroDetailPerturb(
  coord: Node,
  camDist: Node,
  opts: MicroDetailOptions = {}
): { dNx: Node; dNz: Node; dRough: Node; mask: Node } {
  const freq = opts.freq ?? 3.8
  const normalStrength = opts.normalStrength ?? 0.24
  const roughStrength = opts.roughStrength ?? 0.08
  const fadeStartM = opts.fadeStartM ?? 14.0
  const fadeEndM = opts.fadeEndM ?? 52.0

  const tex = getSharedTslNoiseTexture()
  const c = vec2(coord).toVar()
  const px = fwidth(c.x).max(fwidth(c.y)).toVar()
  const aaGate = float(1.0).sub(smoothstep(float(0.08 / freq), float(0.42 / freq), px)).toVar()
  const distGate = float(1.0).sub(smoothstep(float(fadeStartM), float(fadeEndM), camDist)).toVar()
  const mask = aaGate.mul(distGate).toVar()

  // Single 4-channel fetch from SharedSeamlessTslNoiseLUT (RGBA packs independent low/mid/ridged/high octaves)
  const uvHi = c.mul(float(freq / 16.0)).toVar()
  const tap = texture(tex, uvHi).toVar()
  const dNx = tap.g.sub(0.5).mul(0.62).add(tap.b.sub(0.5).mul(0.38)).mul(float(normalStrength)).mul(mask).toVar()
  const dNz = tap.a.sub(0.5).mul(0.62).add(tap.r.sub(0.5).mul(0.38)).mul(float(normalStrength)).mul(mask).toVar()
  const dRough = tap.r.sub(0.5).mul(0.55).add(tap.a.sub(0.5).mul(0.45)).mul(float(roughStrength * 2.0)).mul(mask).toVar()
  return { dNx, dNz, dRough, mask }
}

/**
 * World-space triplanar normal perturbation (UDN/Whiteout axis swizzle) for steep cliffs,
 * gorge cuts, and bridge embankments so vertical rock & soil faces have true 3D relief from every angle.
 */
export function buildTriplanarNormalDelta(
  nX: Node,
  nY: Node,
  nZ: Node,
  triW: Node,
  strength: Node
): Node {
  // Unpack tangent-space normals [0,1] -> [-1,1] (flipY=false -> green points along -v)
  const tx = nX.xy.mul(2.0).sub(1.0).mul(vec2(1.0, -1.0)).toVar()
  const ty = nY.xy.mul(2.0).sub(1.0).mul(vec2(1.0, -1.0)).toVar()
  const tz = nZ.xy.mul(2.0).sub(1.0).mul(vec2(1.0, -1.0)).toVar()

  // Swizzle each projection's tangent axes into world space (X->ZY, Y->XZ, Z->XY)
  const worldX = vec3(float(0.0), tx.y, tx.x).mul(triW.x).toVar()
  const worldY = vec3(ty.x, float(0.0), ty.y).mul(triW.y).toVar()
  const worldZ = vec3(tz.x, tz.y, float(0.0)).mul(triW.z).toVar()
  return worldX.add(worldY).add(worldZ).mul(strength).toVar()
}
