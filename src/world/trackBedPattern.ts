import * as THREE from 'three/webgpu'
import { Fn, abs, cameraPosition, cameraViewMatrix, clamp, color, cross, dFdx, dFdy, dot, float, floor, fract, fwidth, log2, mix, normalWorld, normalWorldGeometry, positionWorld, pow, screenCoordinate, sin, smoothstep, step, texture, transformNormalByViewMatrix, uniform, uv, vec2, vec3 } from 'three/tsl'
import { GROUND_PBR_SPECS, getLoadedGroundPbr, groundSurfaceNodes, planarXzNormalWorld } from '../core/groundPbr'
import { tslFbm3 } from '../core/tslNoise'
import { worldXZ } from '../core/worldAnchor'
import { buildMicroDetailPerturb } from './surfaceShading'
import { GAUGE_HALF_M, SLEEPER_FILL, SLEEPER_HALF_LENGTH_M, SLEEPER_PITCH_M, SLEEPER_WIDTH_M } from './trackSection'

export * from './trackSection'

type FloatNode = any

// Flat structural deck below both canted ballast beds, including the low sleeper ends.
export const BRIDGE_BED_Y = -0.32

/** Height a sleeper top stands above the ballast between sleepers; at grazing views it hides the ballast behind it. */
export const SLEEPER_RELIEF_M = 0.09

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

/** Screen-door fade for 3D sleepers by camera distance; pair with `alphaTest` 0.5 on the material. */
export function sleeper3dOpacity(cameraDistM: FloatNode): FloatNode {
  const keep = float(1).sub(smoothstep(float(SLEEPER_3D_FADE_START_M), float(SLEEPER_3D_FADE_END_M), cameraDistM))
  return step(screenIgn(), keep)
}

let yardSleeperGeom: THREE.BoxGeometry | null = null
/** Shared 3D sleeper box: x across the track, z along it. */
export function sharedSleeperGeometry(): THREE.BoxGeometry {
  yardSleeperGeom ??= new THREE.BoxGeometry(SLEEPER_HALF_LENGTH_M * 2, 0.12, SLEEPER_WIDTH_M)
  return yardSleeperGeom
}

/** 3D sleeper material that dithers out by camera distance onto the bed pattern. */
export function createSleeperMaterial(base: { color: string; map?: THREE.Texture | null; normalMap?: THREE.Texture | null }): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({
    color: base.color,
    map: base.map ?? null,
    normalMap: base.normalMap ?? null,
    roughness: 0.92,
    metalness: 0.04,
    alphaTest: 0.5
  })
  mat.name = 'TrackSleeper3d'
  mat.opacityNode = sleeper3dOpacity(cameraPosition.sub(positionWorld).length())
  return mat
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
const RUST = vec3(0.7, 0.47, 0.34)
const OIL = vec3(0.6, 0.58, 0.57)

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
      const rust = smoothstep(0.85, 0.05, rail).mul(mix(float(0.45), float(1), patch)).toVar()
      const oil = smoothstep(0.6, 0.1, d).mul(smoothstep(0.42, 0.7, wide.mul(0.5).add(patch.mul(0.5)))).mul(0.7).toVar()
      col.assign(col.mul(mix(vec3(1), RUST, rust)).mul(mix(vec3(1), OIL, oil)).mul(mix(float(0.96), float(1.14), smoothstep(1.35, 1.9, d))))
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
  const cov = sleeperCoverage(uv().x, uv().y)
  mat.colorNode = wetStone(mix(ballast, typeof sleeper === 'string' ? color(sleeper) : sleeper, cov))
  mat.roughnessNode = wetSheen(mix(roughness, float(0.9), cov))
  mat.normalNode = ballastNormalNode(normalTS, float(1).sub(cov))
  return mat
}
