import * as THREE from 'three/webgpu'
import { abs, cameraPosition, clamp, color, cross, dFdx, dFdy, dot, float, fract, fwidth, mix, positionWorld, screenCoordinate, sin, smoothstep, step, uv } from 'three/tsl'
import { getLoadedGroundPbr, groundSurfaceNodes } from '../core/groundPbr'
import { worldXZ } from '../core/worldAnchor'

type FloatNode = any

// Flat structural deck below both canted ballast beds, including the low sleeper ends.
export const BRIDGE_BED_Y = -0.32

/** One sleeper layout for every track in the world: main line, station yards and kit rail beds. */
export const SLEEPER_PITCH_M = 0.6
export const SLEEPER_WIDTH_M = 0.26
export const SLEEPER_HALF_LENGTH_M = 1.3
export const SLEEPER_FILL = SLEEPER_WIDTH_M / SLEEPER_PITCH_M

/**
 * One ballast section for every track: a flat trough that holds the sleepers, a raised shoulder past their ends, then
 * the slope down. Offsets are metres from the track centre; the shoulder stands level with the sleeper tops.
 */
export const BALLAST_TROUGH_HALF_M = 1.36
export const BALLAST_SHOULDER_IN_M = 1.55
export const BALLAST_SHOULDER_OUT_M = 1.95
export const BALLAST_SHOULDER_RISE_M = 0.08

/** Height a sleeper top stands above the ballast between sleepers; at grazing views it hides the ballast behind it. */
export const SLEEPER_RELIEF_M = 0.09

/**
 * Share of the bed a viewer sees as sleeper along a track: the top width plus the ballast each sleeper hides
 * behind it. Looking down the track from low (the opposite track from a window) that reaches 1; looking across
 * the track it stays the plain top fill. `alongToCamM` is how many metres along the track the camera is.
 */
export function sleeperVisibleFillCpu(alongToCamM: number, camHeightM: number): number {
  const hidden = (Math.abs(alongToCamM) * SLEEPER_RELIEF_M) / Math.max(0.05, camHeightM)
  return Math.min(1, SLEEPER_FILL + hidden / SLEEPER_PITCH_M)
}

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

/** Sleeper n of a track sits at along = n * pitch, the same in the 3D layout and in the bed pattern. */
export function sleeperAlongM(index: number): number {
  return index * SLEEPER_PITCH_M
}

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

/** Ballast bed with the filtered sleeper pattern; geometry uv = [across, along] in metres from the track centre. */
export function ballastAlbedoNode(): FloatNode {
  const scans = getLoadedGroundPbr()
  return scans ? groundSurfaceNodes(scans.ballast, worldXZ()).albedo : color('#6b6560')
}

export function createTrackBedMaterial(sleeperColor: string | null): THREE.MeshStandardNodeMaterial {
  const patterned = sleeperColor !== null
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.94, metalness: 0.04, polygonOffset: patterned, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  mat.name = 'TrackBedPattern'
  const ballast = ballastAlbedoNode()
  if (sleeperColor === null) {
    mat.name = 'TrackBallast'
    mat.colorNode = ballast
    return mat
  }
  const cov = sleeperCoverage(uv().x, uv().y)
  mat.colorNode = mix(ballast, color(sleeperColor), cov)
  mat.roughnessNode = mix(float(0.94), float(0.9), cov)
  return mat
}
