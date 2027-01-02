import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, Fn, If, cos, exp, float, max, mix, positionGeometry, positionWorld, sin, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { SNOW_BAND_ABOVE_M, SNOW_BAND_BELOW_M } from '../../../atmosphere/seasonalSnow'
import { tslFbm3Pair, tslNoise2D } from '../../../core/tslNoise'
import { sampleBiomeAt } from '../../BiomeRegistry'
import { REGION_PALETTE_UNIFORMS } from '../RegionPaletteUniforms'
import { onStationKitPanoramaEvicted, type StationKitPanorama } from '../../stations/stationKits'
import { GLOBAL_LOOP_LENGTH_M, getLegAtDistance, getStationIndexById, getStationStopS } from '../../GlobalRailNetwork'
import {
  HORIZON_BANDS,
  HORIZON_IMAGE_HEIGHT,
  HORIZON_IMAGE_WIDTH,
  horizonBandPaths,
  skylineWeightAt,
  type HorizonBandSpec,
  type SkylineBandSpec
} from '../HorizonCatalog'
import { regionWeightOf, sampleRegionWeights } from '../RegionSampler'
import { RING2_GRID_STEP_M, RING2_HALF_EXTENT_M } from '../../UnifiedWorldSurface'
import type { RegionId } from '../RegionSpec'
import { PANORAMA_EYE_M, stationPanoramaTerrainLayer } from '../../stations/StationPanorama'

type Node = any

/** Ring radius of regional bands; skylines stand a little nearer so they cover the ring behind them. */
export const REGIONAL_RADIUS_M = 4700
export const SKYLINE_RADIUS_M = 4450
const RING_SEGMENTS = 96
/** Higher silhouette tessellation for the procedural mountain ring while keeping the 96-column CPU ridge scan. */
export const PROCEDURAL_RING_SEGMENTS = 256
const ARC_SEGMENTS = 40
const GROUND_HAZE_M = 70
/** Minimum depth (m) each horizon skirt extends below baseY so elevated exterior views never peek underneath. */
export const BAND_SKIRT_DEPTH_M = 120
export const PROCEDURAL_SKIRT_DEPTH_M = 160
export const CITY_RING_SKIRT_DEPTH_M = 160
const SKIRT_FADE_M = 40
const SILHOUETTE_HAZE_GAIN = 2.2
const WEATHER_HAZE_CAP = 0.97
const EMISSIVE_GAIN = 0.9
const GROUND_SAMPLE_RADIUS_M = 3000
const GROUND_SAMPLE_STEP_M = 60
const GROUND_SMOOTH_PER_S = 0.8
const GROUND_SNAP_M = 1000
/** Bands never stand higher than this below the camera, so hills higher than the eye cannot lift them into the sky. */
const BASE_BELOW_CAMERA_M = 2
const SKYLINE_HAZE_REF_M = 3000
const SKYLINE_FAR_HAZE_MAX = 0.92
/** Standard terrestrial refraction lifts far objects by k of the curvature drop (k = 0.13, effective radius 7/6 R). */
const REFRACTION_K = 0.13
const EARTH_RADIUS_M = 6_371_000
const WARM_FRAMES = 3
const ASPECT = HORIZON_IMAGE_HEIGHT / HORIZON_IMAGE_WIDTH
/** Procedural far-hills ring: shows wherever no textured regional ring does, so every bearing has a band. */
export const PROCEDURAL_RING_ID = 'horizon-procedural'
export const PROCEDURAL_RADIUS_M = 7800
const PROCEDURAL_RELIEF_PER_HILL_M = 3.2
const PROCEDURAL_RELIEF_MIN_M = 36
const PROCEDURAL_RELIEF_MAX_M = 330
const PROCEDURAL_RELIEF_EASE_PER_S = 0.25
const PROCEDURAL_NEAR_HAZE = 0.56
const PROCEDURAL_FAR_HAZE = 0.72
const PROCEDURAL_PEAK_HAZE_CLEAR = 0.10
const PROCEDURAL_MIN_HAZE_CAP = 0.44
const PROCEDURAL_SLOPE_DANG = 0.0035
const PROCEDURAL_SNOW_ALBEDO = 0.74
const RIDGE_SCAN_NEAR_M = 1600
const RIDGE_SCAN_STEP_M = 200
const RIDGE_EDGE_MARGIN_M = RING2_GRID_STEP_M + 60
const RIDGE_CAP_M = 1400
const RIDGE_FILL_QUANTILE = 0.75
const RIDGE_RESCAN_M = 200
const RIDGE_COLUMNS_PER_FRAME = 16
const RIDGE_EASE_PER_S = 0.5
const RIDGE_COVER_GAIN = 1.04
const RIDGE_TOP_GAIN = 1.25

/**
 * Real terrain silhouette on each ring column, projected out to the ring radius (m above base). The ring2
 * square ends at RING2_HALF_EXTENT_M, so a ridge that crosses it is cut; the ring must stand above this
 * height so the cut never shows against the sky. Neighbour columns are dilated so a peak between two
 * column rays is still covered.
 */
export function scanRidgeColumn(sample: (wx: number, wz: number) => number, wx: number, wz: number, baseWY: number, angle: number): number {
  const sx = Math.sin(angle)
  const sz = Math.cos(angle)
  const edge = (RING2_HALF_EXTENT_M - RIDGE_EDGE_MARGIN_M) / Math.max(Math.abs(sx), Math.abs(sz))
  let best = 0
  for (let step = RIDGE_SCAN_NEAR_M; ; step += RIDGE_SCAN_STEP_M) {
    const d = Math.min(step, edge)
    best = Math.max(best, ((sample(wx + sx * d, wz + sz * d) - baseWY) * PROCEDURAL_RADIUS_M) / d)
    if (d >= edge) break
  }
  return Math.min(RIDGE_CAP_M, best)
}

export function dilateColumns(raw: Float32Array, out: Float32Array): void {
  const n = raw.length
  for (let i = 0; i < n; i++) out[i] = Math.max(raw[(i + n - 1) % n], raw[i], raw[(i + 1) % n])
}

export function fillRelief(cols: Float32Array): number {
  const sorted = Array.from(cols).sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * RIDGE_FILL_QUANTILE))]
}
/** Closed city ring painted from the station kit: drawn just behind the skyline arcs, faded in time as the train enters its range. */
export const CITY_RING_ID = 'city-ring'
export const CITY_RING_RADIUS_M = 4600
export const CITY_RING_FULL_M = 3000
export const CITY_RING_FADE_START_M = 7000
const CITY_RING_FADE_PER_S = 0.5
const CITY_RING_HAZE_DIST_M = 3500
const CITY_RING_HAZE_CAP = 0.4
const CITY_RING_MAX_RIDGE_DIST_M = 12_000

/** Move the virtual ring along the source-to-camera ray, preserving a measured ridge's angle. */
export function cityRingEyeParallaxM(eyeY: number, sourceEyeY: number, ridgeDistM: number): number {
  return (eyeY - sourceEyeY) * (1 - CITY_RING_RADIUS_M / Math.max(1500, ridgeDistM))
}

/** Optional live seasonal snow parameters passed from WorldStreamer to align CityRing and ProceduralRing with 3D terrain. */
export interface HorizonSnowState {
  snowLineM?: number
  trackElevationM?: number
  elevDatumM?: number
  freshSnow?: number
  arcticFactor?: number
}

export interface HorizonBandSpline {
  sampleLocal(s: number): { pos: THREE.Vector3; tangent: THREE.Vector3; flatRight: THREE.Vector3 }
  readonly originOffset: THREE.Vector3
  getRebaseVersion?(): number
  getFrameVersion?(): number
}

export interface HorizonBandSurface {
  sampleTerrainHeight(wx: number, wz: number): number
}

export interface HorizonBandSources {
  /** The loaded texture for a versioned or plain asset URL, or null while it is not resident. */
  texture(path: string): THREE.Texture | null
  isRegionReady(id: RegionId): boolean
  /** Closed city ring of the loaded station kit nearest to `trainS`, or null. */
  cityPanorama?: (trainS?: number) => StationKitPanorama | null
}

export interface HorizonBandAtmosphereNodes {
  fogColor: Node
  fogFactor: Node
  fogDensity: Node
  mist: Node
  night: Node
  light: Node
  sunDir?: Node
}

export interface HorizonBandStat {
  id: string
  bound: boolean
  weight: number
  arcDeg: number
  bearingDeg: number
  /** Skylines: real camera-to-city distance; 0 for regional rings. */
  distM: number
  /** City ring only: eye-level atlas buildings; measured terrain stays present at every height. */
  atlasBuildingsWeight?: number
}

/**
 * Unit strip: x = position along the arc (0..1), y = image row (0 top .. 1 bottom).
 * When `inwardFlip` is false (angle decreases with x, as in `Band`), triangles wind with
 * front-face normals pointing inward toward the camera. When `inwardFlip` is true (angle
 * increases with x, as in `ProceduralRing` and `CityRing`), winding is flipped so every
 * triangle's front-face normal points inward toward the camera under `THREE.FrontSide`.
 */
function stripGeometry(segments: number, inwardFlip = false): THREE.BufferGeometry {
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    pos.push(t, 0, 0, t, 1, 0)
    if (i < segments) {
      const a = i * 2
      if (inwardFlip) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
      else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  return g
}

class Band {
  readonly mesh: THREE.Mesh
  readonly uWeight = uniform(0)
  readonly uBearing = uniform(0)
  readonly uArc = uniform(Math.PI * 2)
  readonly uRepeat = uniform(1)
  readonly uHeight = uniform(1000)
  readonly uGroundY = uniform(0)
  /** Skylines: real camera-to-city distance (m) and the curvature drop net of refraction there (m). */
  readonly uTrueDist = uniform(SKYLINE_HAZE_REF_M)
  readonly uDrop = uniform(0)
  readonly albedoNode: Node
  readonly emissiveNode: Node | null
  private readonly mat: THREE.MeshBasicNodeMaterial
  // Separate placeholder textures so Three.js WebGPU never merges albedoNode and emissiveNode into one binding.
  readonly placeholderAlbedo = new THREE.Texture()
  readonly placeholderEmissive = new THREE.Texture()
  albedo: THREE.Texture | null = null
  emissive: THREE.Texture | null = null
  warmFrames = 0
  arcDeg = 360
  trueDistM = 0
  bearingDeg = 0

  constructor(readonly spec: HorizonBandSpec, atm: HorizonBandAtmosphereNodes) {
    const radius = spec.kind === 'regional' ? REGIONAL_RADIUS_M : SKYLINE_RADIUS_M
    const t = positionGeometry.x
    const row = positionGeometry.y
    const ang = this.uBearing.sub(t.sub(0.5).mul(this.uArc))
    const safeHeight = this.uHeight.max(float(1))
    const yTop = float(spec.groundV).mul(safeHeight)
    const yBottom = float(spec.groundV - 1).mul(safeHeight).min(float(-BAND_SKIRT_DEPTH_M))
    const yLocal = mix(yTop, yBottom, row)
    const vTex = float(spec.groundV).sub(yLocal.div(safeHeight)).clamp(0, 1)
    const uvN = vec2(t.mul(this.uRepeat), vTex)
    this.albedoNode = texture(this.placeholderAlbedo, uvN)
    this.emissiveNode = spec.emissive ? texture(this.placeholderEmissive, uvN) : null

    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.FrontSide })
    mat.positionNode = vec3(sin(ang).mul(radius), yLocal.sub(this.uDrop), cos(ang).mul(radius))
    const above = positionWorld.y.sub(this.uGroundY)
    const ground = float(1).sub(smoothstep(0, GROUND_HAZE_M, above))
    const dist = positionWorld.sub(cameraPosition).length()
    const weather = smoothstep(0.2, 0.8, atm.mist)
    let silhouetteHaze: Node
    if (spec.kind === 'regional') {
      const clearHaze = float(1).sub(exp(dist.mul(atm.fogDensity).mul(SILHOUETTE_HAZE_GAIN).negate()))
      silhouetteHaze = clearHaze.min(mix(float(spec.hazeCap), float(WEATHER_HAZE_CAP), weather))
    } else {
      // Transmittance compounds with the real distance to the city: hazeCap at 3 km, thicker further out
      const atRef = mix(float(spec.hazeCap), float(WEATHER_HAZE_CAP), weather)
      const far = float(1).sub(float(1).sub(atRef).pow(this.uTrueDist.div(SKYLINE_HAZE_REF_M)))
      silhouetteHaze = far.min(mix(float(SKYLINE_FAR_HAZE_MAX), float(WEATHER_HAZE_CAP), weather))
    }
    const haze = spec.kind === 'skyline'
      ? atm.fogFactor.max(silhouetteHaze)
      : mix(silhouetteHaze, silhouetteHaze.add(0.28).min(atm.fogFactor), ground)
    let rgb: Node = mix(this.albedoNode.rgb.mul(atm.light), atm.fogColor, haze)
    if (this.emissiveNode) {
      const lights = this.emissiveNode.rgb.mul(smoothstep(0.12, 0.7, atm.night)).mul(EMISSIVE_GAIN)
      rgb = rgb.add(lights.mul(float(1).sub(haze.mul(0.7))))
    }
    mat.colorNode = rgb
    const skirtFade = smoothstep(float(-BAND_SKIRT_DEPTH_M), float(-BAND_SKIRT_DEPTH_M + SKIRT_FADE_M), above)
    let opacity: Node = this.albedoNode.a.mul(this.uWeight).mul(skirtFade)
    if (spec.kind === 'skyline') {
      // The image boundary exists above the horizon too: feather the whole arc,
      // including tower silhouettes, rather than only the buried ground skirt.
      const arcEdge = smoothstep(float(0), float(0.25), t).mul(float(1).sub(smoothstep(float(0.75), float(1), t)))
      const topEdge = smoothstep(float(0), float(0.08), vTex)
      opacity = opacity.mul(arcEdge).mul(topEdge)
    }
    mat.opacityNode = opacity
    this.mat = mat

    this.mesh = new THREE.Mesh(stripGeometry(spec.kind === 'regional' ? RING_SEGMENTS : ARC_SEGMENTS, false), mat)
    this.mesh.name = `HorizonBand_${spec.id}`
    this.mesh.frustumCulled = false
    this.mesh.castShadow = false
    this.mesh.receiveShadow = false
    this.mesh.renderOrder = spec.kind === 'regional' ? -20 : -19
    this.mesh.visible = false
    if (spec.kind === 'regional') {
      this.uRepeat.value = 360 / spec.tileDeg
      this.uHeight.value = radius * THREE.MathUtils.degToRad(spec.tileDeg) * ASPECT
    }
  }

  bind(albedo: THREE.Texture, emissive: THREE.Texture | null): void {
    const wrap = this.spec.kind === 'regional' ? THREE.MirroredRepeatWrapping : THREE.ClampToEdgeWrapping
    for (const tex of [albedo, emissive]) {
      if (!tex) continue
      if (tex.wrapS !== wrap || tex.colorSpace !== THREE.SRGBColorSpace) {
        tex.wrapS = wrap
        tex.wrapT = THREE.ClampToEdgeWrapping
        tex.colorSpace = THREE.SRGBColorSpace
        tex.needsUpdate = true
      }
    }
    this.albedo = albedo
    this.emissive = emissive
    this.albedoNode.value = albedo
    if (this.emissiveNode && emissive) this.emissiveNode.value = emissive
    this.warmFrames = WARM_FRAMES
  }

  unbind(): void {
    this.albedo = null
    this.emissive = null
    this.albedoNode.value = this.placeholderAlbedo
    if (this.emissiveNode) this.emissiveNode.value = this.placeholderEmissive
    this.mesh.visible = false
    this.uWeight.value = 0
  }

  dispose(): void {
    this.unbind()
    this.mesh.geometry.dispose()
    this.mat.dispose()
    this.placeholderAlbedo.dispose()
    this.placeholderEmissive.dispose()
  }
}

/**
 * Far hills on a full ring, drawn in the shader (no texture): two ridge lines from noise on the circle of
 * bearings, so the ring closes without a seam. Relief follows the corridor's hill amplitude; layered 2.5D
 * azimuthal slope shading tracks the live sun direction, elevation transitions from forest into alpine
 * granite and seasonal snow, and a deep skirt prevents floating gaps from elevated exterior cameras.
 */
class ProceduralRing {
  readonly mesh: THREE.Mesh
  readonly uWeight = uniform(0)
  readonly uRelief = uniform(PROCEDURAL_RELIEF_MIN_M)
  readonly uGroundY = uniform(0)
  readonly uSnow = uniform(0)
  readonly uSnowLineM = uniform(4000)
  readonly uFreshSnow = uniform(0)
  readonly uElevDatumM = uniform(0)
  readonly uArctic = uniform(0)
  private readonly mat: THREE.MeshBasicNodeMaterial
  private readonly edgeAttr: THREE.BufferAttribute
  readonly raw = new Float32Array(RING_SEGMENTS)
  readonly target = new Float32Array(RING_SEGMENTS)
  readonly edge = new Float32Array(RING_SEGMENTS)
  relief = Number.NaN
  biomeRelief = PROCEDURAL_RELIEF_MIN_M

  constructor(atm: HorizonBandAtmosphereNodes) {
    const t = positionGeometry.x
    const row = positionGeometry.y
    const ang = t.mul(Math.PI * 2)
    const circle = vec2(cos(ang), sin(ang))
    const ridged2D = (p: Node): Node => float(1).sub(tslNoise2D(p).mul(2).sub(1).abs())
    const ridgedOctave = (p: Node, sharpness: number): Node =>
      float(1).sub(tslNoise2D(p).mul(2).sub(1).abs()).clamp(0, 1).pow(sharpness)
    // Classic 4-octave domain-warped ridged multifractal on the bearing circle.
    // Blended strictly via `alpineFactor` so low-relief hills (Brunswick / Great Plains) stay smooth.
    const alpineRidgedProfile = (c: Node, baseFreq: number, seedOff: Node): Node => {
      const warp = tslFbm3Pair(c.mul(baseFreq * 0.72).add(seedOff)).sub(0.5).mul(0.58)
      const p = c.mul(baseFreq).add(seedOff).add(warp)
      const o1 = ridgedOctave(p, 1.55)
      const w2 = o1.mul(1.65).clamp(0.28, 1.0)
      const o2 = ridgedOctave(p.mul(2.13).add(vec2(11.7, 5.3)), 1.75).mul(w2)
      const w3 = o2.mul(1.75).clamp(0.22, 1.0)
      const o3 = ridgedOctave(p.mul(4.37).add(vec2(23.1, 17.9)), 1.9).mul(w3)
      const w4 = o3.mul(1.85).clamp(0.18, 1.0)
      const o4 = ridgedOctave(p.mul(8.61).add(vec2(41.3, 9.7)), 2.0).mul(w4)
      return o1.mul(0.48).add(o2.mul(0.28)).add(o3.mul(0.15)).add(o4.mul(0.09))
    }
    const alpineFactor = smoothstep(float(180), float(340), this.uRelief)
    const lowlandFactor = float(1).sub(alpineFactor)
    const sampleNearProfile = (a: Node): Node => {
      const c = vec2(cos(a), sin(a))
      const smoothBase = tslNoise2D(c.mul(2.6).add(vec2(13.1, 7.7))).mul(0.32)
        .add(tslNoise2D(c.mul(9.0).add(vec2(3.3, 41.9))).mul(0.18))
        .add(tslNoise2D(c.mul(26.0).add(vec2(53.7, 19.3))).mul(0.12))
        .add(tslNoise2D(c.mul(64.0).add(vec2(71.3, 5.1))).mul(0.075))
        .add(0.03)
      // Coastal headland / bay dips & wooded treeline silhouette serration on low-relief horizons
      const coveMod = mix(float(1.0), tslNoise2D(c.mul(5.5).add(vec2(41.2, 9.7))).mul(0.55).add(0.45), lowlandFactor)
      const treeline = tslNoise2D(c.mul(108.0).add(vec2(17.1, 63.4))).mul(0.085).mul(lowlandFactor)
      const peakDetail = ridged2D(c.mul(5.5).add(vec2(13.1, 7.7))).pow(1.6).mul(0.22)
        .add(ridged2D(c.mul(16.0).add(vec2(3.3, 41.9))).pow(1.8).mul(0.09))
      const lowland = smoothBase.mul(coveMod).add(peakDetail.mul(mix(float(0.34), float(1.0), alpineFactor))).add(treeline)
      const alpine = alpineRidgedProfile(c, 3.8, vec2(13.1, 7.7)).mul(0.68).add(smoothBase.mul(0.28)).add(0.04)
      return mix(lowland, alpine, alpineFactor)
    }
    const sampleFarProfile = (a: Node): Node => {
      const c = vec2(cos(a), sin(a))
      const smoothBase = tslNoise2D(c.mul(1.9).add(vec2(29.5, 61.2))).mul(0.38)
        .add(tslNoise2D(c.mul(7.5).add(vec2(17.9, 2.4))).mul(0.20))
        .add(tslNoise2D(c.mul(22.0).add(vec2(47.3, 83.1))).mul(0.12))
        .add(tslNoise2D(c.mul(54.0).add(vec2(11.9, 37.6))).mul(0.065))
        .add(0.14)
      const coveMod = mix(float(1.0), tslNoise2D(c.mul(4.8).add(vec2(67.4, 23.1))).mul(0.50).add(0.50), lowlandFactor)
      const treeline = tslNoise2D(c.mul(96.0).add(vec2(31.7, 14.9))).mul(0.07).mul(lowlandFactor)
      const peakDetail = ridged2D(c.mul(4.2).add(vec2(29.5, 61.2))).pow(1.6).mul(0.24)
        .add(ridged2D(c.mul(12.5).add(vec2(17.9, 2.4))).pow(1.8).mul(0.11))
      const lowland = smoothBase.mul(coveMod).add(peakDetail.mul(mix(float(0.28), float(1.0), alpineFactor))).add(treeline)
      const alpine = alpineRidgedProfile(c, 2.9, vec2(29.5, 61.2)).mul(0.74).add(smoothBase.mul(0.26)).add(0.13)
      return mix(lowland, alpine, alpineFactor)
    }
    const angP = ang.add(PROCEDURAL_SLOPE_DANG)
    const angM = ang.sub(PROCEDURAL_SLOPE_DANG)
    const ridgeNear = sampleNearProfile(ang)
    const ridgeFar = sampleFarProfile(ang)
    const nearSlopeCrest = sampleNearProfile(angP).sub(sampleNearProfile(angM)).div(PROCEDURAL_SLOPE_DANG * 2)
    const farSlopeCrest = sampleFarProfile(angP).sub(sampleFarProfile(angM)).div(PROCEDURAL_SLOPE_DANG * 2)

    const edge = attribute('aRidge', 'float')
    const relief = this.uRelief
    const top = max(relief, edge.mul(RIDGE_TOP_GAIN))
    const h = float(1).sub(row)
    const y = h.mul(top.add(PROCEDURAL_SKIRT_DEPTH_M)).sub(PROCEDURAL_SKIRT_DEPTH_M)
    const coverRidges = ridged2D(circle.mul(14.0).add(vec2(5.5, 9.1))).pow(1.4).mul(0.65)
      .add(ridged2D(circle.mul(32.0).add(vec2(21.7, 3.3))).pow(1.6).mul(0.35))
    const cover = edge.mul(float(RIDGE_COVER_GAIN).add(coverRidges.mul(RIDGE_TOP_GAIN - RIDGE_COVER_GAIN - 0.01)))
    const nearLine = ridgeNear.mul(relief)
    const farLine = max(ridgeFar.mul(relief), cover)
    const aa = max(float(0.5), top.mul(0.012))
    const nearMask = float(1).sub(smoothstep(nearLine.sub(aa), nearLine.add(aa), y))
    const farMask = float(1).sub(smoothstep(farLine.sub(aa), farLine.add(aa), y))

    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.FrontSide })
    mat.positionNode = vec3(sin(ang).mul(PROCEDURAL_RADIUS_M), y, cos(ang).mul(PROCEDURAL_RADIUS_M))
    const above = positionWorld.y.sub(this.uGroundY)
    const activeLine = mix(farLine, nearLine, nearMask).max(float(1))
    const elevFrac = y.max(float(0)).div(activeLine).clamp(0, 1)

    // 2.5D faceted alpine arête / gully relief shading relative to live sun direction
    const tall = smoothstep(float(PROCEDURAL_RELIEF_MAX_M), float(RIDGE_CAP_M * 0.6), relief).max(this.uArctic.mul(0.76))
    const heightArc = y.max(float(0)).div(PROCEDURAL_RADIUS_M)
    const spurWander = tslNoise2D(circle.mul(heightArc.add(1)).mul(17.0).add(vec2(8.9, 27.3))).sub(0.5).mul(tall).mul(0.09)
    const spurField = (bearing: Node): Node => {
      const a = bearing.add(spurWander)
      const c = vec2(cos(a), sin(a)).mul(heightArc.mul(tall).add(1))
      const broad = tslNoise2D(c.mul(7.5).add(vec2(elevFrac.mul(0.9), float(4.3))))
      const ribs = ridged2D(c.mul(16.0).add(vec2(elevFrac.mul(1.7), float(19.7))))
      const fine = ridged2D(c.mul(30.0).add(vec2(elevFrac.mul(2.8), float(31.1))))
      return broad.mul(0.64).add(ribs.mul(0.24)).add(fine.mul(0.12))
    }
    const spurDang = PROCEDURAL_SLOPE_DANG * 6
    const angSpurP = ang.add(spurDang)
    const angSpurM = ang.sub(spurDang)
    const spurVal = spurField(ang)
    const spurSlopeAz = spurField(angSpurP).sub(spurField(angSpurM)).div(spurDang * 2)
    // Domain-warped alpine arête/gully field (strictly gated by `tall` so lowlands stay smooth)
    const alpineSpurField = (bearing: Node): Node => {
      const c = vec2(cos(bearing), sin(bearing)).mul(heightArc.mul(tall).add(1))
      const warp = tslFbm3Pair(c.mul(4.8).add(vec2(elevFrac.mul(1.2), float(12.5)))).sub(0.5).mul(0.32)
      const p = c.mul(9.2).add(vec2(elevFrac.mul(1.4), float(7.1))).add(warp)
      const primary = ridgedOctave(p, 1.65)
      const secondary = ridgedOctave(p.mul(2.15).add(vec2(15.3, 27.9)), 1.85).mul(primary.mul(1.6).clamp(0.25, 1.0))
      const rib = ridgedOctave(p.mul(4.2).add(vec2(33.7, 11.4)), 1.95).mul(0.28)
      return primary.mul(0.54).add(secondary.mul(0.32)).add(rib.mul(0.14))
    }
    const alpineDang = PROCEDURAL_SLOPE_DANG * 3.5
    const alpineSpurVal = alpineSpurField(ang)
    const alpineSpurSlopeAz = alpineSpurField(ang.add(alpineDang)).sub(alpineSpurField(ang.sub(alpineDang))).div(alpineDang * 2)
    const crestSlopeAz = mix(farSlopeCrest, nearSlopeCrest, nearMask)
    const spurWeight = mix(float(0.24), float(0.46), tall)
    const slopeAz = crestSlopeAz.mul(0.55).add(spurSlopeAz.mul(spurWeight)).clamp(-1.0, 1.0)
    const effectiveSlopeAz = mix(slopeAz, slopeAz.mul(0.48).add(alpineSpurSlopeAz.mul(0.72)).clamp(-1.35, 1.35), tall)
    const nIn = vec3(sin(ang).negate(), float(0), cos(ang).negate())
    const tAz = vec3(cos(ang), float(0), sin(ang).negate())
    const slopeUp = mix(float(0.42), float(0.62), elevFrac)
    // A flank rising along +tAz tilts its outward normal toward -tAz
    const nFlank = nIn.mul(0.65).sub(tAz.mul(effectiveSlopeAz.mul(0.88))).add(vec3(0, slopeUp, 0)).normalize()
    const sunDir = (atm.sunDir ?? vec3(0.5, 0.4, 0.6)).normalize()
    const ndotl = nFlank.dot(sunDir)
    const sunFacing = smoothstep(float(-0.45), float(0.75), ndotl)
    const slopeLightBase = mix(vec3(0.54, 0.64, 0.80), vec3(1.24, 1.19, 1.10), sunFacing)
    const alpineSunFacing = smoothstep(float(-0.28), float(0.58), ndotl)
    const alpineSlopeLight = mix(vec3(0.42, 0.54, 0.78), vec3(1.30, 1.24, 1.12), alpineSunFacing)
    const slopeLight = mix(slopeLightBase, alpineSlopeLight, tall)
    const troughAo = mix(float(0.80), float(1.10), smoothstep(float(0), float(0.82), elevFrac))
    const layerTint = mix(vec3(0.84, 0.90, 1.02), vec3(1.04, 1.03, 1.0), nearMask)

    // Elevation-zone albedo (montane forest -> stratified alpine granite) + live snowLineM / freshSnow sync
    const relElevM = above.max(float(0))
    const ridgeNoise = tslNoise2D(circle.mul(18.0).add(vec2(elevFrac.mul(2.5), float(3.7))))
    const strataNoise = tslNoise2D(circle.mul(42.0).add(vec2(elevFrac.mul(6.0), float(19.1))))
    const detailNoise = tslNoise2D(circle.mul(84.0).add(vec2(elevFrac.mul(11.0), float(41.7))))
    const microShade = mix(float(0.86), float(1.12), mix(spurVal, alpineSpurVal, tall).mul(0.62).add(detailNoise.mul(0.38)))

    const strataWarp = tslFbm3Pair(circle.mul(5.8).add(vec2(elevFrac.mul(1.9), float(14.2)))).sub(0.5)
    // Aperiodic fractured bedding planes (circle-periodic, zero 0/2π seam) instead of regular sine stripes
    const strataMacro = tslFbm3Pair(vec2(circle.x.mul(3.6).add(strataWarp.x.mul(1.2)), elevFrac.mul(5.2).add(strataWarp.y.mul(1.1)).add(circle.y.mul(1.6)))).x
    const strataFine = tslNoise2D(circle.mul(26.0).add(vec2(elevFrac.mul(11.5).add(strataWarp.x.mul(2.2)), float(27.3))))
    const strataBand = strataMacro.mul(0.62).add(strataFine.mul(0.38)).clamp(0, 1)
    const steepFlank = smoothstep(float(0.24), float(0.78), effectiveSlopeAz.abs()).mul(tall)

    const forestBase = mix(
      vec3(0.19, 0.25, 0.19).mul(REGION_PALETTE_UNIFORMS.uFoliageTint),
      mix(vec3(0.14, 0.16, 0.20), vec3(0.24, 0.27, 0.32), strataBand),
      this.uArctic
    )
    const rockLow = mix(vec3(0.25, 0.28, 0.34), vec3(0.16, 0.19, 0.23), this.uArctic)
    const rockHigh = mix(vec3(0.47, 0.49, 0.54), vec3(0.36, 0.40, 0.46), this.uArctic)
    const rockShare = smoothstep(float(220), float(640), relElevM.add(ridgeNoise.sub(0.5).mul(150))).max(this.uArctic.mul(0.82))
    const highRock = smoothstep(float(540), float(1150), relElevM.add(strataNoise.sub(0.5).mul(140)))
    const strataShade = mix(float(1.0), mix(float(0.84), float(1.12), strataBand), steepFlank.mul(mix(float(0.48), float(0.68), this.uArctic)).mul(rockShare))
    const rockTone = mix(rockLow, rockHigh, highRock.mul(0.72).add(strataBand.mul(0.28).mul(tall))).mul(strataShade)
    const bare = mix(forestBase, rockTone, rockShare).mul(microShade)

    const realElevM = positionWorld.y.add(this.uElevDatumM).add(relElevM.mul(0.22)).add(ridgeNoise.sub(0.5).mul(140)).add(strataNoise.sub(0.5).mul(65))
    const lyingSnow = smoothstep(this.uSnowLineM.sub(SNOW_BAND_BELOW_M), this.uSnowLineM.add(SNOW_BAND_ABOVE_M), realElevM)
    const cragOutcrop = smoothstep(float(0.56), float(0.84), strataNoise.mul(0.65).add(detailNoise.mul(0.35)))
    const snowElevFactor = smoothstep(float(450), float(1250), relElevM)
    // Continental Arctic glacier-cirque vs nunatak-buttress modulation (domain-warped, zero repeating dots)
    const arcticBasin = tslFbm3Pair(circle.mul(3.1).add(strataWarp.mul(0.85))).x
    // High alpine crest snow tongues & glacier remnants in sheltered high gullies
    const crestSnow = smoothstep(float(0.66), float(0.95), elevFrac.add(alpineSpurVal.sub(0.5).mul(0.18))).mul(tall).mul(0.78)
    // Steep sunlit alpine faces shed snow slightly to reveal stratified rock ribs; gullies keep snow tongues
    const aspectShed = steepFlank.mul(alpineSunFacing.mul(mix(float(0.20), float(0.34), this.uArctic)).add(mix(float(0.06), float(0.14), this.uArctic)))
    const effectiveSnow = lyingSnow
      .max(this.uFreshSnow)
      .max(this.uSnow.mul(0.85))
      .max(crestSnow)
      .add(arcticBasin.sub(0.46).mul(0.32).mul(this.uArctic))
      .sub(cragOutcrop.mul(mix(float(0.14), float(0.34), snowElevFactor)))
      .sub(aspectShed)
      .add(ridgeNoise.sub(0.5).mul(0.18))
      .clamp(0, 1)
    const snowMask = smoothstep(float(0.26), float(0.58), effectiveSnow)
    const glacierCirque = float(1).sub(smoothstep(float(0.22), float(0.68), alpineSpurVal))
      .mul(smoothstep(float(0.25), float(0.82), elevFrac))
      .mul(this.uArctic)
      .mul(0.45)
    const snowPeakBase = mix(
      vec3(PROCEDURAL_SNOW_ALBEDO + 0.18, PROCEDURAL_SNOW_ALBEDO + 0.21, PROCEDURAL_SNOW_ALBEDO + 0.25),
      vec3(0.80, 0.85, 0.90),
      this.uArctic
    )
    const snowAlbedoBase = mix(
      mix(vec3(0.68, 0.76, 0.88), vec3(0.56, 0.68, 0.82), this.uArctic),
      snowPeakBase,
      ridgeNoise.mul(0.45).add(detailNoise.mul(0.35)).add(0.2)
    )
    const snowAlbedo = mix(snowAlbedoBase, vec3(0.54, 0.71, 0.86), glacierCirque)
    const albedo = mix(bare, snowAlbedo, snowMask).mul(slopeLight).mul(troughAo).mul(layerTint)

    // Single-pass atmospheric depth (mat.fog = false avoids double-haze; monotonic depth behind Ring 2)
    const ground = float(1).sub(smoothstep(float(-20), float(GROUND_HAZE_M), above))
    const dist = positionWorld.sub(cameraPosition).length()
    const weather = smoothstep(0.2, 0.8, atm.mist)
    const clearHaze = float(1).sub(exp(dist.mul(atm.fogDensity).mul(SILHOUETTE_HAZE_GAIN).negate()))
    const peakClear = smoothstep(float(140), float(800), above).mul(PROCEDURAL_PEAK_HAZE_CLEAR)
    const arcticNearClarify = this.uArctic.mul(nearMask).mul(0.20)
    const layerCap = mix(float(PROCEDURAL_FAR_HAZE), float(PROCEDURAL_NEAR_HAZE), nearMask)
      .sub(peakClear)
      .sub(arcticNearClarify)
      .max(mix(float(PROCEDURAL_MIN_HAZE_CAP), float(0.22), this.uArctic.mul(nearMask)))
    const silhouetteHaze = clearHaze.min(mix(layerCap, float(WEATHER_HAZE_CAP), weather))
    const haze = mix(silhouetteHaze, atm.fogFactor.max(silhouetteHaze), ground.mul(0.65))
    // Layered Arctic slate-blue aerial tint separating mid fjord ridges from 10+ km inland ice-cap peaks
    const arcticFarTint = mix(atm.fogColor, atm.fogColor.mul(vec3(0.80, 0.90, 1.12)), this.uArctic.mul(float(1).sub(nearMask.mul(0.58))).mul(0.62))
    mat.colorNode = mix(albedo.mul(atm.light), arcticFarTint, haze)
    const skirtFade = smoothstep(float(-PROCEDURAL_SKIRT_DEPTH_M), float(-PROCEDURAL_SKIRT_DEPTH_M + SKIRT_FADE_M), above)
    mat.opacityNode = farMask.max(nearMask).mul(this.uWeight).mul(skirtFade)
    this.mat = mat

    const geom = stripGeometry(PROCEDURAL_RING_SEGMENTS, true)
    this.edgeAttr = new THREE.Float32BufferAttribute(new Float32Array((PROCEDURAL_RING_SEGMENTS + 1) * 2), 1)
    geom.setAttribute('aRidge', this.edgeAttr)
    this.mesh = new THREE.Mesh(geom, mat)
    this.mesh.name = `HorizonBand_${PROCEDURAL_RING_ID}`
    this.mesh.frustumCulled = false
    this.mesh.castShadow = false
    this.mesh.receiveShadow = false
    this.mesh.renderOrder = -21
    this.mesh.visible = false
  }

  update(trainS: number, dt: number, snap = false): void {
    const b = sampleBiomeAt(trainS)
    const hill = b.primary.hillAmplitudeM
    const loc = getLegAtDistance(trainS)
    const hudsonOpenSea = loc.leg.fromStationId === 'quaqtaq-portal'
    let seaSuppress = 1
    if (hudsonOpenSea) {
      // Keep open Hudson Strait (between Ungava and Baffin coasts) free of synthetic far mountains
      // even when passing the low artificial subsea-portal islands mid-strait.
      const coastSouth = 1 - THREE.MathUtils.smoothstep(loc.localS, 8_000, 14_000)
      const coastNorth = THREE.MathUtils.smoothstep(loc.localS, loc.leg.lengthM - 18_000, loc.leg.lengthM - 12_000)
      let maxRidge = 0
      for (let c = 0; c < RING_SEGMENTS; c++) if (this.target[c] > maxRidge) maxRidge = this.target[c]
      seaSuppress = Math.max(coastSouth, coastNorth) * THREE.MathUtils.smoothstep(maxRidge, 12, 60)
    }
    this.biomeRelief = THREE.MathUtils.clamp(hill * PROCEDURAL_RELIEF_PER_HILL_M, PROCEDURAL_RELIEF_MIN_M, PROCEDURAL_RELIEF_MAX_M) * seaSuppress
    const target = Math.max(this.biomeRelief, Math.min(RIDGE_CAP_M, fillRelief(this.target)))
    const ease = Math.min(1, dt * PROCEDURAL_RELIEF_EASE_PER_S)
    if (!Number.isFinite(this.relief) || dt <= 0 || snap) this.relief = target
    else this.relief += (target - this.relief) * ease
    this.uRelief.value = this.relief
    const k = dt <= 0 || snap ? 1 : Math.min(1, dt * RIDGE_EASE_PER_S)
    for (let c = 0; c < RING_SEGMENTS; c++) {
      this.edge[c] += (this.target[c] - this.edge[c]) * k
    }
    const arr = this.edgeAttr.array as Float32Array
    for (let i = 0; i <= PROCEDURAL_RING_SEGMENTS; i++) {
      const u = (i / PROCEDURAL_RING_SEGMENTS) * RING_SEGMENTS
      const i0 = Math.floor(u) % RING_SEGMENTS
      const i1 = (i0 + 1) % RING_SEGMENTS
      const frac = u - Math.floor(u)
      arr[i * 2] = arr[i * 2 + 1] = this.edge[i0] + (this.edge[i1] - this.edge[i0]) * frac
    }
    this.edgeAttr.needsUpdate = true
  }

  dispose(): void {
    this.mesh.geometry.dispose()
    this.mat.dispose()
  }
}

class CityRing {
  readonly mesh: THREE.Mesh
  readonly uWeight = uniform(0)
  readonly uHeight = uniform(1)
  readonly uGroundV = uniform(0.875)
  readonly uTopFadeV = uniform(2 / 128)
  readonly uTerrainOnly = uniform(0)
  readonly uSnowLineM = uniform(4000)
  readonly uFreshSnow = uniform(0)
  readonly uStopElevM = uniform(0)
  private readonly albedoNode: Node
  private readonly emissiveNode: Node
  private readonly terrainNode: Node
  private readonly ridgeDistNode: Node
  private readonly mat: THREE.MeshBasicNodeMaterial
  // Separate placeholder textures so Three.js WebGPU never merges albedoNode and emissiveNode into one binding.
  private readonly placeholderAlbedo = new THREE.Texture()
  private readonly placeholderEmissive = new THREE.Texture()
  private readonly placeholderTerrain = new THREE.Texture()
  private readonly ridgePlaceholder: THREE.DataTexture
  private readonly parallaxAttr: THREE.BufferAttribute
  private parallaxEyeDelta = Number.NaN
  private albedoTex: THREE.CanvasTexture | null = null
  private emissiveTex: THREE.CanvasTexture | null = null
  private terrainTex: THREE.CanvasTexture | null = null
  private nearestRidgeM = CITY_RING_RADIUS_M
  private ridgeDistTex: THREE.DataTexture | null = null
  panorama: StationKitPanorama | null = null
  weight = 0
  warmFrames = 0

  constructor(atm: HorizonBandAtmosphereNodes) {
    const defaultDistByte = Math.round((CITY_RING_RADIUS_M / CITY_RING_MAX_RIDGE_DIST_M) * 255)
    this.ridgePlaceholder = new THREE.DataTexture(new Uint8Array([defaultDistByte, 0, 0, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType)
    this.ridgePlaceholder.colorSpace = THREE.NoColorSpace
    this.ridgePlaceholder.flipY = false
    this.ridgePlaceholder.needsUpdate = true

    const t = positionGeometry.x
    const row = positionGeometry.y
    const ang = t.mul(Math.PI * 2)
    const safeHeight = this.uHeight.max(float(1))
    const yTop = this.uGroundV.mul(safeHeight)
    const yBottom = this.uGroundV.sub(1).mul(safeHeight).min(float(-CITY_RING_SKIRT_DEPTH_M))
    const yLocal = mix(yTop, yBottom, row)
    const vTex = this.uGroundV.sub(yLocal.div(safeHeight)).clamp(0, 1)
    const uvN = vec2(t, vTex)
    this.albedoNode = texture(this.placeholderAlbedo, uvN)
    this.emissiveNode = texture(this.placeholderEmissive, uvN)
    this.terrainNode = texture(this.placeholderTerrain, uvN)
    const surface = Fn(() => {
      const sampled = vec4(0).toVar()
      If(this.uTerrainOnly.lessThan(0.001), () => { sampled.assign(this.albedoNode) })
        .ElseIf(this.uTerrainOnly.greaterThan(0.999), () => { sampled.assign(this.terrainNode) })
        .Else(() => { sampled.assign(mix(this.albedoNode, this.terrainNode, this.uTerrainOnly)) })
      return sampled
    })()
    this.ridgeDistNode = texture(this.ridgePlaceholder, vec2(t, float(0.5)))

    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.FrontSide })
    mat.positionNode = vec3(sin(ang).mul(CITY_RING_RADIUS_M), yLocal.add(attribute('aEyeParallax', 'float')), cos(ang).mul(CITY_RING_RADIUS_M))
    const above = yLocal
    const ground = float(1).sub(smoothstep(float(-60), float(GROUND_HAZE_M), above))
    const weather = smoothstep(0.2, 0.8, atm.mist)
    const atRef = mix(float(CITY_RING_HAZE_CAP), float(WEATHER_HAZE_CAP), weather)
    const silhouetteHaze = float(1).sub(float(1).sub(atRef).pow(CITY_RING_HAZE_DIST_M / SKYLINE_HAZE_REF_M))

    // Terrain pixels clear emissive alpha to 0 in StationPanorama; buildings and sky stay at 1.
    // Keep smoothstep edges strictly ascending (low < high) for WGSL conformance.
    const isTerrain = float(1).sub(smoothstep(float(0.25), float(0.65), this.emissiveNode.a)).max(this.uTerrainOnly)
    const ridgeDistM = this.ridgeDistNode.r.mul(CITY_RING_MAX_RIDGE_DIST_M)
    const distRatio = max(float(0.25), ridgeDistM.div(CITY_RING_RADIUS_M))
    const relElevM = above.max(0).mul(distRatio)
    // Stratified marine haze: denser cool fog layer hugging sea level, clearing slightly on high snowy fjord ridges
    // so distant mountain relief and snow highlights remain legible at blue-hour and twilight.
    const seaMist = float(1).sub(smoothstep(float(-20.0), float(150.0), relElevM))
    const highRidgeClear = smoothstep(float(140.0), float(720.0), relElevM).mul(0.16)
    const baseTerrainHaze = atm.fogFactor.max(silhouetteHaze)
    const stratifiedTerrainHaze = baseTerrainHaze.sub(highRidgeClear.mul(float(1).sub(weather.mul(0.75)))).max(silhouetteHaze.mul(0.78))
    const haze = mix(silhouetteHaze, mix(stratifiedTerrainHaze, baseTerrainHaze.add(0.08).min(float(WEATHER_HAZE_CAP)), seaMist.mul(0.55)), ground.max(isTerrain))

    const ridgeNoise = tslNoise2D(vec2(t.mul(96.0), vTex.mul(10.0)).add(vec2(3.7, 11.3)))
    const strataNoise = tslNoise2D(vec2(t.mul(220.0), vTex.mul(24.0)).add(vec2(19.1, 5.4)))
    const detailNoise = tslNoise2D(vec2(t.mul(420.0), vTex.mul(42.0)).add(vec2(41.7, 23.9)))

    const realElevM = this.uStopElevM.add(relElevM).add(ridgeNoise.sub(0.5).mul(160.0)).add(strataNoise.sub(0.5).mul(70.0))
    const lyingSnow = smoothstep(this.uSnowLineM.sub(SNOW_BAND_BELOW_M), this.uSnowLineM.add(SNOW_BAND_ABOVE_M), realElevM)
    const cragOutcrop = smoothstep(float(0.58), float(0.86), strataNoise.mul(0.65).add(detailNoise.mul(0.35)))
    const snowElevFactor = smoothstep(float(650.0), float(1500.0), relElevM)
    const effectiveSnow = lyingSnow
      .max(this.uFreshSnow)
      .sub(cragOutcrop.mul(mix(float(0.14), float(0.32), snowElevFactor)))
      .add(ridgeNoise.sub(0.5).mul(0.20))
      .clamp(0.0, 1.0)
    const snowMask = smoothstep(float(0.28), float(0.60), effectiveSnow).mul(isTerrain)

    // Subtle ridge/gully relief contrast so glaciated flanks read with depth even under blue-hour / twilight sky.
    const spurField = ridgeNoise.mul(0.55).add(strataNoise.mul(0.30)).add(detailNoise.mul(0.15))
    const twilightRidgeLift = smoothstep(float(90.0), float(460.0), relElevM).mul(smoothstep(float(0.45), float(0.85), spurField)).mul(snowMask).mul(0.22)
    const rockShade = mix(float(0.78), float(1.16), spurField)
    const baseAlbedo = mix(surface.rgb, surface.rgb.mul(rockShade), isTerrain)
    const snowAlbedo = mix(vec3(0.58, 0.69, 0.84), vec3(0.92, 0.96, 1.0), ridgeNoise.mul(0.45).add(detailNoise.mul(0.35)).add(0.2))
      .add(vec3(0.10, 0.14, 0.22).mul(twilightRidgeLift))
    const finalAlbedo = mix(baseAlbedo, snowAlbedo, snowMask)

    const lights = this.emissiveNode.rgb.mul(smoothstep(0.12, 0.7, atm.night)).mul(EMISSIVE_GAIN).mul(float(1).sub(this.uTerrainOnly))
    const stratifiedFogCol = mix(atm.fogColor, atm.fogColor.mul(vec3(0.86, 0.93, 1.06)), seaMist.mul(isTerrain).mul(0.45))
    mat.colorNode = mix(finalAlbedo.mul(atm.light), stratifiedFogCol, haze).add(lights.mul(float(1).sub(haze.mul(0.7))))
    const skirtFade = smoothstep(float(-CITY_RING_SKIRT_DEPTH_M), float(-CITY_RING_SKIRT_DEPTH_M + SKIRT_FADE_M), above)
    const topFade = smoothstep(float(0), this.uTopFadeV, vTex)
    // Gentle periodic treeline / coastal bluff silhouette breakup on low-elevation terrain crests (never clips buildings)
    const crestCircle = vec2(cos(ang), sin(ang))
    const crestNoise = tslNoise2D(crestCircle.mul(44.0).add(vec2(9.3, 21.7))).mul(0.58)
      .add(tslNoise2D(crestCircle.mul(112.0).add(vec2(37.1, 6.4))).mul(0.42))
    const lowCoastal = float(1).sub(smoothstep(float(90.0), float(260.0), relElevM))
    const crestEdge = smoothstep(float(0.15), float(0.95), surface.a).mul(float(1).sub(smoothstep(float(0.96), float(1.0), surface.a)))
    const crestBreak = mix(float(1.0), smoothstep(float(0.24), float(0.76), crestNoise.add(surface.a.sub(0.5).mul(0.75))), isTerrain.mul(lowCoastal).mul(crestEdge))
    mat.opacityNode = surface.a.mul(crestBreak).mul(this.uWeight).mul(skirtFade).mul(topFade)
    this.mat = mat
    const geom = stripGeometry(PROCEDURAL_RING_SEGMENTS, true)
    this.parallaxAttr = new THREE.Float32BufferAttribute(new Float32Array((PROCEDURAL_RING_SEGMENTS + 1) * 2), 1)
    geom.setAttribute('aEyeParallax', this.parallaxAttr)
    this.mesh = new THREE.Mesh(geom, mat)
    this.mesh.name = `HorizonBand_${CITY_RING_ID}`
    this.mesh.frustumCulled = false
    this.mesh.castShadow = false
    this.mesh.receiveShadow = false
    this.mesh.renderOrder = -19.5
    this.mesh.visible = false
  }

  bind(p: StationKitPanorama | null): void {
    if (p === this.panorama) return
    this.albedoTex?.dispose()
    this.emissiveTex?.dispose()
    this.terrainTex?.dispose()
    this.ridgeDistTex?.dispose()
    this.albedoTex = this.emissiveTex = this.terrainTex = null
    this.ridgeDistTex = null
    this.panorama = p
    this.parallaxEyeDelta = Number.NaN
    if (!p) {
      this.albedoNode.value = this.placeholderAlbedo
      this.emissiveNode.value = this.placeholderEmissive
      this.terrainNode.value = this.placeholderTerrain
      this.uTerrainOnly.value = 0
      this.ridgeDistNode.value = this.ridgePlaceholder
      this.uStopElevM.value = 0
      return
    }
    const make = (src: HTMLCanvasElement | OffscreenCanvas) => {
      const tex = new THREE.CanvasTexture(src as HTMLCanvasElement)
      tex.flipY = false
      tex.wrapS = THREE.RepeatWrapping
      tex.wrapT = THREE.ClampToEdgeWrapping
      tex.colorSpace = THREE.SRGBColorSpace
      // A horizon silhouette has transparent padding, not a clamped opaque mip border.
      tex.minFilter = THREE.LinearFilter
      tex.generateMipmaps = false
      tex.needsUpdate = true
      return tex
    }
    this.albedoTex = make(p.albedo)
    this.emissiveTex = make(p.emissive)
    const terrain = stationPanoramaTerrainLayer(p.albedo)
    this.terrainTex = terrain ? make(terrain) : null
    this.terrainNode.value = this.terrainTex ?? this.albedoTex
    this.nearestRidgeM = CITY_RING_RADIUS_M
    for (const d of p.ridgeDistM ?? []) if (d > 0) this.nearestRidgeM = Math.min(this.nearestRidgeM, d)
    this.albedoNode.value = this.albedoTex
    this.emissiveNode.value = this.emissiveTex
    if (p.ridgeDistM && p.ridgeDistM.length > 0) {
      const n = p.ridgeDistM.length
      const bytes = new Uint8Array(n * 4)
      for (let i = 0; i < n; i++) {
        bytes[i * 4] = Math.max(0, Math.min(255, Math.round((p.ridgeDistM[i] / CITY_RING_MAX_RIDGE_DIST_M) * 255)))
        bytes[i * 4 + 3] = 255
      }
      const distTex = new THREE.DataTexture(bytes, n, 1, THREE.RGBAFormat, THREE.UnsignedByteType)
      distTex.colorSpace = THREE.NoColorSpace
      distTex.flipY = false
      distTex.wrapS = THREE.RepeatWrapping
      distTex.wrapT = THREE.ClampToEdgeWrapping
      distTex.magFilter = THREE.LinearFilter
      distTex.minFilter = THREE.LinearFilter
      distTex.generateMipmaps = false
      distTex.needsUpdate = true
      this.ridgeDistTex = distTex
      this.ridgeDistNode.value = distTex
    } else {
      this.ridgeDistNode.value = this.ridgePlaceholder
    }
    if (typeof p.stopElevM === 'number') this.uStopElevM.value = p.stopElevM
    const w = p.albedo.width
    const h = p.albedo.height
    this.uHeight.value = CITY_RING_RADIUS_M * Math.PI * 2 * (h / w)
    this.uGroundV.value = p.groundV
    this.uTopFadeV.value = 2 / h
    this.warmFrames = WARM_FRAMES
  }

  updatePerspective(eyeY: number, sourceEyeY: number): void {
    const delta = eyeY - sourceEyeY
    // A single eye-level city image cannot reveal buildings hidden by other buildings.
    // Hand those pixels to the real 3D city as parallax grows; retain the measured hills.
    const angle = THREE.MathUtils.radToDeg(Math.atan2(Math.abs(delta), Math.max(1500, this.nearestRidgeM)))
    this.uTerrainOnly.value = this.terrainTex ? THREE.MathUtils.smoothstep(angle, 1, 3) : 0
    if (Math.abs(delta - this.parallaxEyeDelta) < 0.01) return
    this.parallaxEyeDelta = delta
    const distances = this.panorama?.ridgeDistM
    const values = this.parallaxAttr.array as Float32Array
    for (let i = 0; i <= PROCEDURAL_RING_SEGMENTS; i++) {
      const x = (i / PROCEDURAL_RING_SEGMENTS) * (distances?.length ?? 1)
      const i0 = Math.floor(x)
      const d0 = distances?.[i0 % distances.length] ?? CITY_RING_RADIUS_M
      const d1 = distances?.[(i0 + 1) % distances.length] ?? CITY_RING_RADIUS_M
      const d = d0 + (d1 - d0) * (x - i0)
      const offset = cityRingEyeParallaxM(eyeY, sourceEyeY, d)
      values[i * 2] = values[i * 2 + 1] = offset
    }
    this.parallaxAttr.needsUpdate = true
  }

  releaseIfMatching(evicted: StationKitPanorama): void {
    if (this.panorama !== evicted) return
    this.bind(null)
    this.weight = 0
    this.uWeight.value = 0
    this.mesh.visible = false
  }

  activeTexturesForTest(): { albedo: THREE.CanvasTexture | null; emissive: THREE.CanvasTexture | null; ridgeDist: THREE.DataTexture | null } {
    return { albedo: this.albedoTex, emissive: this.emissiveTex, ridgeDist: this.ridgeDistTex }
  }

  dispose(): void {
    this.bind(null)
    this.mesh.geometry.dispose()
    this.mat.dispose()
    this.placeholderAlbedo.dispose()
    this.placeholderEmissive.dispose()
    this.placeholderTerrain.dispose()
    this.ridgePlaceholder.dispose()
  }
}

/** True when the ring has a drawn silhouette in every column (no bearing without city or hills). */
export function cityRingClosed(p: StationKitPanorama | null): boolean {
  if (!p || p.profile.length === 0) return false
  for (let i = 0; i < p.profile.length; i++) if (!(p.profile[i] > 0)) return false
  return true
}

/** How far below a flat horizon an object `d` metres away appears: Earth curvature minus standard refraction. */
export function curvatureDropM(d: number): number {
  return ((1 - REFRACTION_K) * d * d) / (2 * EARTH_RADIUS_M)
}

function nearestStopS(stationId: string, trainS: number): number {
  const stop = getStationStopS(getStationIndexById(stationId))
  return stop + Math.round((trainS - stop) / GLOBAL_LOOP_LENGTH_M) * GLOBAL_LOOP_LENGTH_M
}

/**
 * Far horizon bands (issue #224): one camera-centred ring per region (mirrored tiles, no seam) and one
 * arc per city skyline, aimed at the city's real position so it swings across the window on curves and
 * widens on approach. Matte albedo lit by the live sun and sky fill, hazed toward the scene fog colour
 * (full fog at the ground line, so the band meets the terrain haze without a seam), night lights from
 * the emissive map. About 200 triangles and one draw per resident band.
 */
export class HorizonBandSystem {
  readonly group = new THREE.Group()
  private readonly bands: Band[]
  private readonly procedural: ProceduralRing
  private readonly cityRing: CityRing
  private readonly spline: HorizonBandSpline
  private readonly surface: HorizonBandSurface
  private readonly sources: HorizonBandSources
  private readonly anchor = new THREE.Vector3()
  private readonly tmpFwd = new THREE.Vector3()
  private readonly tmpWorldCam = new THREE.Vector3()
  private anchorKey = ''
  private lastFrameKey = ''
  private lastTrainS = Number.NaN
  private groundWorldY = Number.NaN
  private groundY = Number.NaN
  private baseY = 0
  private readonly groundSampledWorld = new THREE.Vector3(Number.NaN, 0, 0)
  private groundTargetWorld = 0
  private readonly ridgeScanWorld = new THREE.Vector3(Number.NaN, 0, 0)
  private readonly ridgeScanBase = new THREE.Vector3()
  private ridgeCursor = RING_SEGMENTS
  private readonly unsubPanoramaEvict: () => void

  constructor(spline: HorizonBandSpline, surface: HorizonBandSurface, sources: HorizonBandSources, atm: HorizonBandAtmosphereNodes, specs: readonly HorizonBandSpec[] = HORIZON_BANDS) {
    this.spline = spline
    this.surface = surface
    this.sources = sources
    this.group.name = 'HorizonBands'
    this.bands = specs.map((s) => new Band(s, atm))
    for (const b of this.bands) this.group.add(b.mesh)
    this.procedural = new ProceduralRing(atm)
    this.group.add(this.procedural.mesh)
    this.cityRing = new CityRing(atm)
    this.group.add(this.cityRing.mesh)
    this.unsubPanoramaEvict = onStationKitPanoramaEvicted((evicted) => this.cityRing.releaseIfMatching(evicted))
  }

  update(trainS: number, cameraPos: THREE.Vector3, dt: number, snowCover = 0, snowState?: HorizonSnowState): void {
    const weights = sampleRegionWeights(trainS)
    const snowLineM = snowState?.snowLineM ?? 4000
    const freshSnow = THREE.MathUtils.clamp(snowState?.freshSnow ?? 0, 0, 1)
    const elevDatumM = snowState?.elevDatumM ?? snowState?.trackElevationM ?? 0
    this.procedural.uSnow.value = THREE.MathUtils.clamp(snowCover, 0, 1)
    this.procedural.uSnowLineM.value = snowLineM
    this.procedural.uFreshSnow.value = freshSnow
    this.procedural.uElevDatumM.value = elevDatumM
    this.procedural.uArctic.value = THREE.MathUtils.clamp(snowState?.arcticFactor ?? 0, 0, 1)
    this.cityRing.uSnowLineM.value = snowLineM
    this.cityRing.uFreshSnow.value = freshSnow
    const o = this.spline.originOffset
    const frameKey = `${this.spline.getRebaseVersion?.() ?? 0}:${this.spline.getFrameVersion?.() ?? 0}`
    const frameChanged = this.lastFrameKey !== frameKey
    const sJumped = !Number.isFinite(this.lastTrainS) || !(Math.abs(trainS - this.lastTrainS) < GROUND_SNAP_M)
    const worldCam = this.tmpWorldCam.set(cameraPos.x + o.x, cameraPos.y + o.y, cameraPos.z + o.z)
    const hardSnap = frameChanged || sJumped || dt <= 0
    this.lastFrameKey = frameKey
    this.lastTrainS = trainS
    this.updateGround(worldCam, o.y, dt, hardSnap)
    this.baseY = Math.min(this.groundY, cameraPos.y - BASE_BELOW_CAMERA_M)
    for (const band of this.bands) {
      this.syncTextures(band)
      if (!band.albedo) continue
      const w = band.spec.kind === 'regional' ? regionWeightOf(weights, band.spec.region) : this.placeSkyline(band, band.spec, trainS, cameraPos)
      band.uWeight.value = w
      // A city card belongs at its mapped anchor's ground, not the surrounding mountain mean.
      const bandBaseY = band.spec.kind === 'skyline' && w > 0
        ? this.surface.sampleTerrainHeight(this.anchor.x + o.x, this.anchor.z + o.z) - o.y
        : this.baseY
      band.uGroundY.value = bandBaseY
      band.mesh.position.set(cameraPos.x, bandBaseY, cameraPos.z)
      const warming = band.warmFrames > 0
      if (warming) band.warmFrames--
      band.mesh.visible = w > 0.002 || warming
    }
    this.updateCityRing(trainS, cameraPos, dt, snowState?.trackElevationM, hardSnap)
    let textured = 0
    for (const band of this.bands) if (band.spec.kind === 'regional' && band.albedo) textured += band.uWeight.value
    const pw = Math.max(0, 1 - Math.min(1, textured)) * (1 - (cityRingClosed(this.cityRing.panorama) ? this.cityRing.weight : 0))
    const ring = this.procedural
    const ridgeSnapped = this.scanRidges(worldCam, o.y, dt, hardSnap)
    ring.update(trainS, dt, ridgeSnapped)
    ring.uWeight.value = pw
    ring.uGroundY.value = this.baseY
    ring.mesh.position.set(cameraPos.x, this.baseY, cameraPos.z)
    ring.mesh.visible = pw > 0.002
  }

  private updateCityRing(trainS: number, cameraPos: THREE.Vector3, dt: number, fallbackElevM?: number, snap = false): void {
    const city = this.cityRing
    city.bind(this.sources.cityPanorama?.(trainS) ?? null)
    const p = city.panorama
    if (p && typeof p.stopElevM !== 'number' && typeof fallbackElevM === 'number') city.uStopElevM.value = fallbackElevM
    let target = 0
    if (p) {
      const d = Math.abs(trainS - p.stopS)
      target = d <= CITY_RING_FULL_M ? 1 : d >= CITY_RING_FADE_START_M ? 0 : THREE.MathUtils.smoothstep(CITY_RING_FADE_START_M - d, 0, CITY_RING_FADE_START_M - CITY_RING_FULL_M)
    }
    city.weight = !snap && dt > 0 ? city.weight + THREE.MathUtils.clamp(target - city.weight, -CITY_RING_FADE_PER_S * dt, CITY_RING_FADE_PER_S * dt) : target
    city.uWeight.value = city.weight
    // The atlas was measured at this station's eye height, not the mean hills around the live camera.
    const sourceEyeY = p ? this.spline.sampleLocal(p.stopS).pos.y + PANORAMA_EYE_M : this.baseY
    city.mesh.position.set(cameraPos.x, sourceEyeY, cameraPos.z)
    city.updatePerspective(cameraPos.y, sourceEyeY)
    const warming = city.warmFrames > 0
    if (warming) city.warmFrames--
    city.mesh.visible = Boolean(p) && (city.weight > 0.002 || warming)
  }

  getStats(): HorizonBandStat[] {
    const r = (v: number) => Math.round(v * 1000) / 1000
    return [
      ...this.bands.map((b) => ({
        id: b.spec.id,
        bound: Boolean(b.albedo),
        weight: r(b.uWeight.value),
        arcDeg: Math.round(b.arcDeg * 10) / 10,
        bearingDeg: Math.round(b.bearingDeg * 10) / 10,
        distM: Math.round(b.trueDistM)
      })),
      { id: PROCEDURAL_RING_ID, bound: true, weight: r(this.procedural.uWeight.value), arcDeg: 360, bearingDeg: 0, distM: 0 },
      { id: CITY_RING_ID, bound: Boolean(this.cityRing.panorama), weight: r(this.cityRing.weight), arcDeg: cityRingClosed(this.cityRing.panorama) ? 360 : 0, bearingDeg: 0, distM: 0, atlasBuildingsWeight: r(1 - this.cityRing.uTerrainOnly.value) }
    ]
  }

  /** Weight of full 360-degree rings (textured regional plus procedural) at the last update; 1 means every bearing has a band. */
  ringCoverage(): number {
    let w = this.procedural.uWeight.value + (this.cityRing.panorama && cityRingClosed(this.cityRing.panorama) ? this.cityRing.weight : 0)
    for (const b of this.bands) if (b.spec.kind === 'regional' && b.albedo) w += b.uWeight.value
    return w
  }

  dispose(): void {
    this.unsubPanoramaEvict()
    for (const b of this.bands) b.dispose()
    this.procedural.dispose()
    this.cityRing.dispose()
    this.group.removeFromParent()
  }

  private syncTextures(band: Band): void {
    if (!this.sources.isRegionReady(band.spec.region)) {
      if (band.albedo) band.unbind()
      return
    }
    const paths = horizonBandPaths(band.spec)
    const albedo = this.sources.texture(paths.albedo)
    const emissive = paths.emissive ? this.sources.texture(paths.emissive) : null
    if (!albedo || (paths.emissive && !emissive)) {
      if (band.albedo) band.unbind()
      return
    }
    if (band.albedo !== albedo || band.emissive !== emissive) band.bind(albedo, emissive)
  }

  /** Aims the arc at the city and sizes it from the camera distance; returns the skyline weight. */
  private placeSkyline(band: Band, spec: SkylineBandSpec, trainS: number, cameraPos: THREE.Vector3): number {
    const hubS = nearestStopS(spec.hubStationId, trainS)
    const w = skylineWeightAt(trainS - hubS)
    if (w <= 0) return 0
    const o = this.spline.originOffset
    const key = `${this.lastFrameKey}|${hubS}|${o.x}|${o.z}`
    if (key !== this.anchorKey) {
      const smp = this.spline.sampleLocal(hubS + spec.viewAlongM)
      const fwd = this.tmpFwd.set(smp.tangent.x, 0, smp.tangent.z).normalize()
      this.anchor.copy(smp.pos).addScaledVector(fwd, spec.anchorForwardM).addScaledVector(smp.flatRight, spec.anchorLateralM)
      this.anchorKey = key
    }
    const dx = this.anchor.x - cameraPos.x
    const dz = this.anchor.z - cameraPos.z
    const dist = Math.max(1, Math.hypot(dx, dz))
    band.uTrueDist.value = dist
    band.uDrop.value = curvatureDropM(dist)
    band.trueDistM = dist
    const arc = spec.heightM
      ? Math.atan(spec.heightM / dist) / ASPECT
      : THREE.MathUtils.clamp(2 * Math.atan(spec.widthM / 2 / dist), THREE.MathUtils.degToRad(spec.minArcDeg), THREE.MathUtils.degToRad(spec.maxArcDeg))
    band.uBearing.value = Math.atan2(dx, dz)
    band.uArc.value = arc
    band.uHeight.value = SKYLINE_RADIUS_M * arc * ASPECT
    band.arcDeg = THREE.MathUtils.radToDeg(arc)
    band.bearingDeg = THREE.MathUtils.radToDeg(band.uBearing.value)
    return w
  }

  /** Mean terrain height on a 3 km circle round the camera, eased so the bands never jump. */
  private scanRidges(worldCam: THREE.Vector3, originY: number, dt: number, forceSnap: boolean): boolean {
    const moved = this.ridgeScanWorld.distanceTo(worldCam)
    const jump = forceSnap || !(moved < GROUND_SNAP_M) || dt <= 0
    if (jump || (this.ridgeCursor >= RING_SEGMENTS && !(moved < RIDGE_RESCAN_M))) {
      this.ridgeScanWorld.copy(worldCam)
      this.ridgeScanBase.set(worldCam.x, this.baseY + originY, worldCam.z)
      this.ridgeCursor = 0
    }
    if (this.ridgeCursor >= RING_SEGMENTS) return false
    const ring = this.procedural
    const end = jump ? RING_SEGMENTS : Math.min(RING_SEGMENTS, this.ridgeCursor + RIDGE_COLUMNS_PER_FRAME)
    const sample = (x: number, z: number) => this.surface.sampleTerrainHeight(x, z)
    const b = this.ridgeScanBase
    for (; this.ridgeCursor < end; this.ridgeCursor++) {
      const a0 = (this.ridgeCursor / RING_SEGMENTS) * Math.PI * 2
      const a1 = ((this.ridgeCursor + 0.5) / RING_SEGMENTS) * Math.PI * 2
      ring.raw[this.ridgeCursor] = Math.max(
        scanRidgeColumn(sample, b.x, b.z, b.y, a0),
        scanRidgeColumn(sample, b.x, b.z, b.y, a1)
      )
    }
    if (this.ridgeCursor >= RING_SEGMENTS) dilateColumns(ring.raw, ring.target)
    return jump
  }

  /** Far ring silhouette per column (m above base at the ring radius) and the shared relief, for tests. */
  ridgeForTest(): { edge: Float32Array; relief: number; columns: number; baseWY: number } {
    const r = this.procedural
    return { edge: r.edge.slice(), relief: r.relief, columns: RING_SEGMENTS, baseWY: this.ridgeScanBase.y }
  }

  /** Placeholder texture binding audit for tests: verifies albedo and emissive never share one Texture instance. */
  placeholderTexturesForTest(): { id: string; albedo: THREE.Texture; emissive: THREE.Texture | null }[] {
    return this.bands.map((b) => ({
      id: b.spec.id,
      albedo: b.albedoNode.value,
      emissive: b.emissiveNode ? b.emissiveNode.value : null
    }))
  }

  /** Active CityRing GPU textures for eviction/disposal tests. */
  cityPanoramaTexturesForTest(): { albedo: THREE.CanvasTexture | null; emissive: THREE.CanvasTexture | null; ridgeDist: THREE.DataTexture | null } {
    return this.cityRing.activeTexturesForTest()
  }

  private updateGround(worldCam: THREE.Vector3, originY: number, dt: number, forceSnap: boolean): void {
    const moved = this.groundSampledWorld.distanceTo(worldCam)
    const snap = forceSnap || !(moved < GROUND_SNAP_M)
    if (forceSnap || !(moved < GROUND_SAMPLE_STEP_M)) {
      let sum = 0
      const n = 12
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        sum += this.surface.sampleTerrainHeight(worldCam.x + Math.sin(a) * GROUND_SAMPLE_RADIUS_M, worldCam.z + Math.cos(a) * GROUND_SAMPLE_RADIUS_M)
      }
      this.groundTargetWorld = sum / n
      this.groundSampledWorld.copy(worldCam)
    }
    if (snap || !Number.isFinite(this.groundWorldY) || dt <= 0) this.groundWorldY = this.groundTargetWorld
    else this.groundWorldY += (this.groundTargetWorld - this.groundWorldY) * Math.min(1, dt * GROUND_SMOOTH_PER_S)
    this.groundY = this.groundWorldY - originY
  }
}
