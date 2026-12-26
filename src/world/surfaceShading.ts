import { Fn, dot, float, floor, fract, mix, sin, smoothstep, vec2, vec3 } from 'three/tsl'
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
  /** Peak darkening at base contact (0..1, default 0.28). */
  baseDarken?: number
  /** Peak desaturation at wall base (0..1, default 0.26). */
  baseDesat?: number
  /** Peak darkening directly under roof eaves (0..1, default 0.17). */
  eaveDarken?: number
  /** Peak darkening on downward-facing overhangs & bridge soffits (0..1, default 0.28). */
  overhangDarken?: number
  /** Amplitude of deterministic block/pier luminance variation (default 0.12 -> +-6%). */
  tonalAmp?: number
}

/**
 * In-place TSL steps for callers already inside an outer `Fn()` block (avoids nested `Fn()` build depth on iOS JSC).
 */
export function buildWallGroundAndEaveAo(albedo: Node, opts: WallAoOptions): Node {
  const tilePitch = opts.tilePitchM ?? 18.0
  const baseDarken = opts.baseDarken ?? 0.28
  const baseDesat = opts.baseDesat ?? 0.26
  const eaveDarken = opts.eaveDarken ?? 0.17
  const overhangDarken = opts.overhangDarken ?? 0.28
  const tonalAmp = opts.tonalAmp ?? 0.12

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
  const tempTint = mix(vec3(0.968, 0.988, 1.028), vec3(1.032, 1.004, 0.964), h2).toVar()
  col.assign(mix(col, col.mul(lumaShift).mul(tempTint), wMask))

  // 2. Wall-base grounding AO (0..2.0 m broad rise + 0..0.45 m crisp ground/road contact seam)
  const h = opts.heightAboveBase.toVar()
  const baseBroad = float(1.0).sub(smoothstep(float(0.0), float(2.0), h)).mul(wMask).toVar()
  const baseSeam = float(1.0).sub(smoothstep(float(0.0), float(0.45), h)).mul(wMask).toVar()
  const rainSplash = (opts.uWetness ? smoothstep(float(0.12), float(0.85), opts.uWetness).mul(0.12) : float(0.0)).toVar()
  const baseOcc = baseBroad.mul(0.56).add(baseSeam.mul(0.44)).clamp(0.0, 1.0).toVar()
  const luma = dot(col, vec3(0.2126, 0.7152, 0.0722)).toVar()
  const dampTint = vec3(luma.mul(0.95), luma.mul(0.965), luma.mul(0.995)).toVar()
  const desatW = baseBroad.mul(float(baseDesat).add(rainSplash)).clamp(0.0, 0.55).toVar()
  col.assign(mix(col, dampTint, desatW))
  const occScale = float(1.0).sub(baseOcc.mul(float(baseDarken).add(rainSplash))).toVar()
  col.assign(col.mul(occScale))

  // 3. Top eave shadow under roof overhang (0..1.15 m below eave)
  if (opts.distanceBelowEave) {
    const eMask = (opts.eaveMask ?? wMask).toVar()
    const eaveGrad = float(1.0).sub(smoothstep(float(0.0), float(1.15), opts.distanceBelowEave)).mul(eMask).toVar()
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
  /** Peak albedo darkening factor in rain (0..1, e.g. 0.34 asphalt/roofs, 0.24 stone). */
  darkenStrength?: number
  /** Wet minimum roughness in rain puddles/sheen streaks (e.g. 0.07 asphalt/roof, 0.18 stone). */
  wetRoughMin?: number
  /** Wet maximum roughness in rain damp patches (e.g. 0.18 asphalt/roof, 0.30 stone). */
  wetRoughMax?: number
}

/** In-place weather albedo darkening for callers already inside an outer `Fn()` block. */
export function buildWeatherWetnessAlbedo(albedo: Node, opts: WeatherWetnessOptions): Node {
  const darkenStrength = opts.darkenStrength ?? 0.28
  const col = albedo.toVar()
  const dryGate = (opts.snowMask ? float(1.0).sub(opts.snowMask.mul(0.88)) : float(1.0)).toVar()
  const sMask = (opts.surfaceMask ?? float(1.0)).toVar()
  const wetRamp = smoothstep(float(0.08), float(0.86), opts.uWetness).toVar()
  const wetDrive = wetRamp.mul(dryGate).mul(sMask).clamp(0.0, 1.0).toVar()
  const breakup = (opts.sheenNoise ? float(0.82).add(opts.sheenNoise.mul(0.36)) : float(1.0)).toVar()
  const darkAmt = wetDrive.mul(float(darkenStrength)).mul(breakup).clamp(0.0, 0.52).toVar()
  return col.mul(float(1.0).sub(darkAmt))
}

/** In-place weather roughness response for callers already inside an outer `Fn()` block. */
export function buildWeatherWetnessRoughness(dryRoughness: Node, opts: WeatherWetnessOptions): Node {
  const wetMin = opts.wetRoughMin ?? 0.09
  const wetMax = opts.wetRoughMax ?? 0.22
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
