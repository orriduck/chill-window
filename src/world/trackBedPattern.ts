import * as THREE from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, color, cross, dFdx, dFdy, dot, float, floor, fract, fwidth, log2, mix, modelWorldMatrix, normalGeometry, normalWorld, normalWorldGeometry, positionGeometry, positionLocal, positionWorld, pow, screenCoordinate, screenSize, sign, sin, smoothstep, step, texture, transformNormalByViewMatrix, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { GROUND_PBR_SPECS, getLoadedGroundPbr, groundSurfaceNodes, planarXzNormalWorld } from '../core/groundPbr'
import { tslFbm3, tslNoise2D } from '../core/tslNoise'
import { worldXZ } from '../core/worldAnchor'
import { buildMicroDetailPerturb } from './surfaceShading'
import type { SleeperKind } from './trackside/sleepers'
import { GAUGE_HALF_M, RAIL_HEAD_HALF_M, SLEEPER_FILL, SLEEPER_HALF_LENGTH_M, SLEEPER_PITCH_M, SLEEPER_WIDTH_M } from './trackSection'

export * from './trackSection'

type FloatNode = any

// Flat structural deck below both canted ballast beds, including the low sleeper ends.
export const BRIDGE_BED_Y = -0.32

/** Height a sleeper top stands above the ballast between sleepers; at grazing views it hides the ballast behind it. */
export const SLEEPER_RELIEF_M = 0.04

function sleeperVisibleFill(along: FloatNode): FloatNode {
  const toCam = cameraPosition.sub(positionWorld)
  const dx = dFdx(positionWorld)
  const dy = dFdy(positionWorld)
  const n = cross(dx, dy)
  const alongGrad = cross(dy, n).mul(dFdx(along)).add(cross(n, dx).mul(dFdy(along))).div(dot(n, n).max(1e-12))
  const hidden = abs(dot(toCam, alongGrad)).mul(SLEEPER_RELIEF_M).div(toCam.y.max(0.05))
  return clamp(hidden.div(SLEEPER_PITCH_M).add(SLEEPER_FILL), SLEEPER_FILL, 1)
}

/** 3D sleepers stand in relief out to this camera distance, then dither out over the band onto the bed pattern. */
export const SLEEPER_3D_FADE_START_M = 60
export const SLEEPER_3D_FADE_END_M = 90

/**
 * Sleeper cover of a bed point, box-filtered by its pixel footprint: crisp stripes near, the mean visible fill
 * once a stripe is under a pixel. The visible fill grows at grazing views (`sleeperVisibleFill`), so a far track
 * seen from low reads as a sleeper band, as the 3D sleepers do before they dither out. `across` is metres from the track centre line, `along` metres along it.
 */
export function sleeperCoverage(across: FloatNode, along: FloatNode): FloatNode {
  const px = fwidth(along).max(0.0005).div(SLEEPER_PITCH_M)
  const fill = sleeperVisibleFill(along)
  const d = abs(fract(along.div(SLEEPER_PITCH_M).add(0.5)).sub(0.5))
  const half = fill.mul(0.5)
  const sharp = float(1).sub(smoothstep(half.sub(px), half.add(px), d))
  const narrow = fill.min(float(1).sub(fill)).max(0.02)
  const alongCov = mix(sharp, fill, smoothstep(0.3, 1.1, px.div(narrow)))
  const acrossPx = fwidth(across).max(0.0005)
  const acrossCov = float(1).sub(smoothstep(float(SLEEPER_HALF_LENGTH_M).sub(acrossPx), float(SLEEPER_HALF_LENGTH_M).add(acrossPx), abs(across)))
  return alongCov.mul(acrossCov)
}

function screenIgn(): FloatNode {
  const sc = screenCoordinate.xy
  return fract(sin(sc.x.mul(0.06711056).add(sc.y.mul(0.00583715)).mul(52.9829189)).mul(43758.5453))
}

// At a grazing angle the sleeper pitch projects to less than a pixel
// well inside the distance fade. Blend to the filtered bed before the
// rows alias into dark bands. Keep full relief close to the camera.
function sleeperDetailDistance(distance: FloatNode): FloatNode {
  const height = abs(cameraPosition.y.sub(positionWorld.y))
  const focalPx = abs((cameraProjectionMatrix as FloatNode).element(1).element(1)).mul(screenSize.y).mul(0.5)
  const projected = focalPx.mul(SLEEPER_PITCH_M).mul(height).div(distance.mul(distance).max(1))
  const unresolved = float(1).sub(smoothstep(0.5, 3, projected)).mul(smoothstep(10, 20, distance))
  return distance.max(mix(float(SLEEPER_3D_FADE_START_M - 18), float(SLEEPER_3D_FADE_END_M), unresolved))
}

/** Screen-door fade for 3D sleepers by camera distance; pair with `alphaTest` 0.5 on the material. */
export function sleeper3dOpacity(cameraDistM: FloatNode): FloatNode {
  const keep = float(1).sub(smoothstep(float(SLEEPER_3D_FADE_START_M), float(SLEEPER_3D_FADE_END_M), sleeperDetailDistance(cameraDistM)))
  return step(screenIgn(), keep)
}

/**
 * 3D sleeper material that dithers out by camera distance onto the bed pattern. Concrete is cast and pale with rust below
 * the rails; timber is dark creosoted wood with cracks along its grain. No map: the noise is shared.
 */
export function createSleeperMaterial(kind: SleeperKind): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ alphaTest: 0.5 })
  mat.name = 'TrackSleeper3d'
  mat.userData.sleeperKind = kind
  const timber = kind === 'timber'
  const part = attribute('aPart', 'float')
  const isRust = step(0.5, part).mul(step(part, 1.5)), isClip = step(1.5, part).mul(step(part, 2.5)), isPad = step(2.5, part)
  const absX = abs(positionLocal.x), railDist = abs(absX.sub(float(GAUGE_HALF_M)))
  const world = worldXZ(), tie = tslNoise2D(floor(world.mul(1.65)).mul(0.37).add(vec2(7.1, 13.4)))
  // Metres along and across the sleeper itself, shifted for each one.
  const own = vec2(positionGeometry.x, positionGeometry.z).add(tie.mul(37))
  const grain = timber ? tslNoise2D(own.mul(vec2(1.6, 62))) : tslNoise2D(own.mul(46))
  const blotch = tslNoise2D(own.mul(timber ? vec2(2.2, 9) : vec2(5, 5)))
  mat.colorNode = Fn(() => {
    const col = (timber
      ? mix(mix(color('#3a302a'), color('#625850'), blotch), color('#211b18'), smoothstep(0.62, 0.86, grain).mul(0.75))
      : mix(color('#8f8b83'), color('#b3aea4'), blotch).mul(mix(float(0.84), float(1.08), grain))).toVar()
    col.assign(col.mul(mix(float(0.78), float(1.16), tie)))
    col.assign(mix(col, col.mul(vec3(0.55, 0.52, 0.5)), smoothstep(0.6, 0.1, absX).mul(blotch).mul(0.75)))
    col.assign(mix(col, col.mul(vec3(0.72, 0.53, 0.4)), smoothstep(0.3, 0.07, railDist).mul(timber ? 0.45 : 0.6)))
    // Dirt from the stones around the foot of the sleeper.
    col.assign(col.mul(mix(float(0.55), float(1), smoothstep(float(0.012), float(0.055), positionGeometry.y))))
    col.assign(mix(col, mix(color('#45352b'), color('#6b5140'), grain), isRust))
    col.assign(mix(col, color('#54483f'), isClip))
    return mix(col, color('#3b3a38'), isPad)
  })()
  mat.roughnessNode = mix(mix(float(timber ? 0.8 : 0.86), float(0.96), blotch), float(0.62), isClip.max(isRust))
  mat.metalnessNode = isClip.max(isRust).mul(0.3)
  mat.opacityNode = sleeper3dOpacity(cameraPosition.sub(positionWorld).length())
  return mat
}

/** Share of the painted sleepers in the bed: none where the solid ones stand. */
export function paintedSleeperShare(): FloatNode {
  return smoothstep(SLEEPER_3D_FADE_START_M - 18, SLEEPER_3D_FADE_START_M, sleeperDetailDistance(cameraPosition.sub(positionWorld).length()))
}

/**
 * When a rail grows with the pixel, one set for each kind of view. `trueUntilPxM`: metres in one pixel up to which it keeps
 * its real width. `growth`: metres of half width for each metre of pixel past that. `coreHalfPx`: half width of the bright band.
 */
export interface RailDistanceRule { trueUntilPxM: number; growth: number; coreHalfPx: number }
/** From the seat: the real rail to about 70 m, then only enough to stay a line. */
export const RAIL_DISTANCE_WINDOW: RailDistanceRule = { trueUntilPxM: 0.06, growth: 1, coreHalfPx: 0.6 }
/** Chase, high and wide views: the real rail to about 22 m, then a dark line of 3 to 4 pixels with a bright core. */
export const RAIL_DISTANCE_OUTSIDE: RailDistanceRule = { trueUntilPxM: 0.02, growth: 2.4, coreHalfPx: 0.6 }
/** 0 at the window, 1 in the outside views. */
export const uOutsideView = uniform(0)
const RAIL_TOP_MAX_HALF_M = 0.3
/** The rusty side of a rail in a far view. */
export const RAIL_FAR_SIDE_COLOUR = '#3b2f28'

/** Metres that one pixel covers at this vertex. */
function pixelM(): FloatNode {
  const depth = cameraViewMatrix.mul(modelWorldMatrix.mul(vec4(positionGeometry, 1))).z.negate().max(0)
  return depth.mul(2).div(abs((cameraProjectionMatrix as FloatNode).element(1).element(1)).mul(screenSize.y))
}

/** A guard rail sinks into the stones between these pixel sizes: its head is then one pixel wide or less. */
const GUARD_FADE_PX_M = [0.07, 0.15] as const
const GUARD_SINK_M = 0.24
export const guardRailSink = (isGuard: FloatNode): FloatNode => smoothstep(GUARD_FADE_PX_M[0], GUARD_FADE_PX_M[1], pixelM()).mul(GUARD_SINK_M).mul(isGuard)

/**
 * A rail head is 72 mm wide: from far it is less than a pixel, and its bright band and brown sides mix to the grey of the
 * stones. An aerial photo shows a dark rusty line, often with a bright core. So the head grows with the pixel. `steel` is
 * the across share of the head, -1 to 1; only a face with the leaning normals of a rail head moves. `across` replaces
 * `steel` in the colour: up to 1 is the running surface, past it the dark side. `far` is 1 where the head has grown.
 */
export function farRailTop(steel: FloatNode, isTop: FloatNode): { position: FloatNode; across: FloatNode; far: FloatNode } {
  const rule = (key: keyof RailDistanceRule) => mix(float(RAIL_DISTANCE_WINDOW[key]), float(RAIL_DISTANCE_OUTSIDE[key]), uOutsideView)
  const lean = normalGeometry.xz.length(), moves = isTop.mul(step(0.2, lean)).mul(step(lean, 0.5))
  const px = pixelM()
  const half = px.sub(rule('trueUntilPxM')).max(0).mul(rule('growth')).add(RAIL_HEAD_HALF_M).min(RAIL_TOP_MAX_HALF_M)
  const out = normalGeometry.xz.div(lean.max(1e-3)).mul(half.sub(RAIL_HEAD_HALF_M)).mul(moves)
  const core = px.mul(rule('coreHalfPx')).div(RAIL_HEAD_HALF_M).max(1)
  return {
    position: positionGeometry.add(vec3(out.x, 0, out.y)),
    across: varying(mix(steel, sign(steel).mul(half.div(RAIL_HEAD_HALF_M)).div(core), moves)),
    far: varying(smoothstep(RAIL_HEAD_HALF_M, RAIL_HEAD_HALF_M * 2, half).mul(moves))
  }
}

/** Light that reaches the stones beside a sleeper, near the camera only, and below a rail. */
export function bedContactShade(across: FloatNode, along: FloatNode): FloatNode {
  const d = abs(fract(along.div(SLEEPER_PITCH_M).add(0.5)).sub(0.5)).mul(SLEEPER_PITCH_M).sub(SLEEPER_WIDTH_M / 2)
  const sleeper = smoothstep(0.085, 0.0, d).mul(smoothstep(SLEEPER_HALF_LENGTH_M + 0.08, SLEEPER_HALF_LENGTH_M - 0.02, abs(across)))
  const rail = smoothstep(0.17, 0.05, abs(abs(across).sub(GAUGE_HALF_M)))
  return float(1).sub(sleeper.mul(0.42).mul(float(1).sub(paintedSleeperShare())).max(rail.mul(0.5)))
}

/** Ballast coordinates in metres on the stones themselves: the world position on the top, across and along the track on a slope. */
export function bedSurfaceNode(acrossAlong: FloatNode): FloatNode {
  return mix(acrossAlong, worldXZ(), step(BED_TOP_NORMAL_Y, normalWorldGeometry.y))
}
const BED_TOP_NORMAL_Y = 0.93
/** Metres of the scan that one pixel may cover before its stones run together. */
const STONE_TILE_PER_PX = 60
const SCAN_TEXELS = 1024
const CLUMP_LEVELS = 5
/** The scan is of warm gravel; track ballast is grey granite. */
const GRANITE = vec3(0.88, 0.95, 1.13)
const RUST = vec3(0.66, 0.43, 0.30)
const OIL = vec3(0.44, 0.42, 0.41)

export interface BallastSurface { albedo: FloatNode; normalTS: FloatNode; roughness: FloatNode }

/**
 * Stones of one real size on every bed. Where they get smaller than a pixel, the scan goes on in clumps of stones: the
 * light and dark of the scan at a few pixels each, so the bed stays rough and does not turn into sand. `across` is
 * metres from the track centre: rust and brake dust lie beside the rails, oil between them, clean stones on the shoulder.
 */
export function ballastSurface(surface: FloatNode = worldXZ(), across: FloatNode | null = null): BallastSurface {
  const scans = getLoadedGroundPbr()
  if (!scans) return { albedo: color('#6b6560'), normalTS: vec3(0, 0, 1), roughness: float(0.94) }
  const { tileM, meanLinear } = GROUND_PBR_SPECS.ballast
  const meanScalar = (meanLinear[0] + meanLinear[1] + meanLinear[2]) / 3
  const near = groundSurfaceNodes(scans.ballast, surface)
  const gx: FloatNode = dFdx(surface), gy: FloatNode = dFdy(surface)
  const px = abs(gx.x.mul(gy.y).sub(gx.y.mul(gy.x))).max(1e-10).sqrt()
  const octave = clamp(log2(px.mul(STONE_TILE_PER_PX / tileM)), 0, CLUMP_LEVELS), low = floor(octave), up = octave.sub(low)
  const tap = (level: FloatNode) => {
    const tile = pow(float(2), level).mul(tileM), at = surface.div(tile).add(level.mul(0.37)), mip = log2(px.mul(SCAN_TEXELS).div(tile)).max(0)
    return { light: dot(texture(scans.ballast.albedo, at).level(mip).rgb, vec3(1 / 3)).div(meanScalar), normal: texture(scans.ballast.normal, at).level(mip).rgb.mul(2).sub(1) }
  }
  const a = tap(low), b = tap(low.add(1)), far = smoothstep(0, 1, octave)
  const light = mix(a.light, b.light, up), bump = mix(a.normal, b.normal, up)
  // Compute multi-stage ballast albedo inside a TSL Fn() stack so `.toVar()` / `.assign()` emit flat statements
  // rather than a deep recursive expression chain (prevents JSC stack overflow during shader compilation).
  const albedo = Fn(() => {
    const clumps = mix(float(1), pow(light.max(0.05), float(1.9)), far).toVar()
    const wide = tslFbm3(surface.mul(0.021)).toVar()
    const patch = tslFbm3(surface.mul(0.17).add(vec2(17.3, 5.1))).toVar()
    const col = near.albedo.mul(GRANITE).mul(pow(dot(near.detail, vec3(1 / 3)).max(0.05), float(0.4))).toVar()
    col.assign(col.mul(clumps).mul(mix(float(0.72), float(1.22), wide)).mul(mix(float(0.88), float(1.1), patch)))
    if (across) {
      const d = abs(across).toVar(), rail = abs(d.sub(GAUGE_HALF_M)).toVar()
      const rust = smoothstep(0.72, 0.04, rail).mul(mix(float(0.50), float(1.0), patch)).toVar()
      const oilCenter = smoothstep(0.48, 0.06, d).mul(smoothstep(0.32, 0.68, wide.mul(0.45).add(patch.mul(0.55)))).mul(0.84).toVar()
      const brakeDust = smoothstep(1.08, 0.16, rail).mul(0.28).mul(mix(float(0.55), float(1.0), wide)).toVar()
      col.assign(col.mul(mix(vec3(1), RUST, rust)).mul(mix(vec3(1), OIL, oilCenter)).mul(float(1.0).sub(brakeDust)).mul(mix(float(0.95), float(1.16), smoothstep(1.32, 1.9, d))))
    }
    return col
  })()
  const camDist = cameraPosition.sub(positionWorld).length()
  const normalTS = Fn(() => {
    const micro = buildMicroDetailPerturb(surface, camDist, {
      freq: 5.5,
      normalStrength: 0.26,
      roughStrength: 0.0,
      fadeStartM: 10,
      fadeEndM: 42
    })
    return vec3(
      near.normalTS.x.add(bump.x.mul(far)).add(micro.dNx),
      near.normalTS.y.sub(bump.y.mul(far)).add(micro.dNz),
      near.normalTS.z
    ).normalize()
  })()
  const roughness = Fn(() => {
    const micro = buildMicroDetailPerturb(surface, camDist, {
      freq: 5.5,
      normalStrength: 0.0,
      roughStrength: 0.09,
      fadeStartM: 10,
      fadeEndM: 42
    })
    return near.roughness.add(micro.dRough).clamp(0.45, 1.0)
  })()
  return { albedo, normalTS, roughness }
}

/** View-space normal of the stones. */
export function ballastNormalNode(normalTS: FloatNode, share: FloatNode = float(1)): FloatNode {
  return transformNormalByViewMatrix(planarXzNormalWorld(normalTS, normalWorld, share.mul(BALLAST_BUMP)), cameraViewMatrix).normalize()
}
export const BALLAST_BUMP = 1.2

/** 0 on dry track, 1 in heavy rain. */
export const uTrackWet = uniform(0.05)
const wetStone = (c: FloatNode): FloatNode => mix(c, c.mul(0.56), uTrackWet.mul(0.80))
const wetSheen = (r: FloatNode): FloatNode => mix(r, float(0.18), uTrackWet.mul(0.88))

/** Ballast bed with the filtered sleeper pattern; geometry uv = [across, along] in metres from the track centre. Without a sleeper colour it is plain ballast around tracks, and the uv is not used. */
export function createTrackBedMaterial(sleeper: string | FloatNode | null, onLine = false): THREE.MeshStandardNodeMaterial {
  const patterned = sleeper !== null
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.94, metalness: 0.04, polygonOffset: patterned && !onLine, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  mat.name = 'TrackBedPattern'
  const { albedo: ballast, normalTS, roughness } = patterned ? ballastSurface(bedSurfaceNode(uv()), uv().x) : ballastSurface()
  if (sleeper === null) {
    mat.name = 'TrackBallast'
    mat.colorNode = wetStone(ballast)
    mat.roughnessNode = wetSheen(roughness)
    mat.normalNode = ballastNormalNode(normalTS)
    return mat
  }
  const cov = sleeperCoverage(uv().x, uv().y).mul(paintedSleeperShare())
  const baseSleeper = typeof sleeper === 'string' ? color(sleeper) : sleeper
  const variedSleeper = Fn(() => {
    const tieIdx = floor(uv().y.div(SLEEPER_PITCH_M)).toVar()
    const tieTone = tslNoise2D(vec2(tieIdx.mul(0.41), uv().x.mul(0.18).add(3.7))).toVar()
    const railDist = abs(abs(uv().x).sub(float(GAUGE_HALF_M))).toVar()
    const plate = smoothstep(float(0.18), float(0.11), railDist).toVar()
    const oil = smoothstep(float(0.58), float(0.08), abs(uv().x)).toVar()
    const col = baseSleeper.mul(mix(float(0.82), float(1.14), tieTone)).toVar()
    col.assign(mix(col, col.mul(vec3(0.60, 0.58, 0.56)), oil.mul(0.48)))
    col.assign(mix(col, color('#2c241f'), plate.mul(0.68)))
    return col
  })()
  mat.colorNode = wetStone(mix(ballast.mul(bedContactShade(uv().x, uv().y)), variedSleeper, cov))
  mat.roughnessNode = wetSheen(mix(roughness, float(0.88), cov))
  mat.normalNode = ballastNormalNode(normalTS, float(1).sub(cov))
  return mat
}
