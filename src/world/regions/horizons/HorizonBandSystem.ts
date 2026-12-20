import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, cos, exp, float, max, mix, positionGeometry, positionWorld, sin, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl'
import { SNOW_BAND_ABOVE_M, SNOW_BAND_BELOW_M } from '../../../atmosphere/seasonalSnow'
import { tslNoise2D } from '../../../core/tslNoise'
import { sampleBiomeAt } from '../../BiomeRegistry'
import { REGION_PALETTE_UNIFORMS } from '../RegionPaletteUniforms'
import type { StationKitPanorama } from '../../stations/stationKits'
import { GLOBAL_LOOP_LENGTH_M, getStationIndexById, getStationStopS } from '../../GlobalRailNetwork'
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

type Node = any

/** Ring radius of regional bands; skylines stand a little nearer so they cover the ring behind them. */
export const REGIONAL_RADIUS_M = 4700
export const SKYLINE_RADIUS_M = 4450
const RING_SEGMENTS = 96
const ARC_SEGMENTS = 40
const GROUND_FADE_M = 28
const GROUND_HAZE_M = 70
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
const PROCEDURAL_RELIEF_PER_HILL_M = 3.4
const PROCEDURAL_RELIEF_MIN_M = 45
const PROCEDURAL_RELIEF_MAX_M = 330
const PROCEDURAL_BELOW_GROUND_M = 40
const PROCEDURAL_RELIEF_EASE_PER_S = 0.25
const PROCEDURAL_NEAR_HAZE = 0.62
const PROCEDURAL_FAR_HAZE = 0.8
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

/** Optional live seasonal snow parameters passed from WorldStreamer to align CityRing with 3D terrain. */
export interface HorizonSnowState {
  snowLineM?: number
  trackElevationM?: number
  freshSnow?: number
}

export interface HorizonBandSpline {
  sampleLocal(s: number): { pos: THREE.Vector3; tangent: THREE.Vector3; flatRight: THREE.Vector3 }
  readonly originOffset: THREE.Vector3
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
}

export interface HorizonBandStat {
  id: string
  bound: boolean
  weight: number
  arcDeg: number
  bearingDeg: number
  /** Skylines: real camera-to-city distance; 0 for regional rings. */
  distM: number
}

/** Unit strip: x = position along the arc (0..1), y = image row (0 top .. 1 bottom). */
function stripGeometry(segments: number): THREE.BufferGeometry {
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    pos.push(t, 0, 0, t, 1, 0)
    if (i < segments) {
      const a = i * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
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
  private readonly albedoNode: Node
  private readonly emissiveNode: Node | null
  private readonly mat: THREE.MeshBasicNodeMaterial
  private readonly placeholder = new THREE.Texture()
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
    const uvN = vec2(t.mul(this.uRepeat), row)
    this.albedoNode = texture(this.placeholder, uvN)
    this.emissiveNode = spec.emissive ? texture(this.placeholder, uvN) : null

    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })
    mat.positionNode = vec3(sin(ang).mul(radius), float(spec.groundV).sub(row).mul(this.uHeight).sub(this.uDrop), cos(ang).mul(radius))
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
    const haze = mix(silhouetteHaze, atm.fogFactor.max(silhouetteHaze), ground)
    let rgb: Node = mix(this.albedoNode.rgb.mul(atm.light), atm.fogColor, haze)
    if (this.emissiveNode) {
      const lights = this.emissiveNode.rgb.mul(smoothstep(0.12, 0.7, atm.night)).mul(EMISSIVE_GAIN)
      rgb = rgb.add(lights.mul(float(1).sub(haze.mul(0.7))))
    }
    mat.colorNode = rgb
    mat.opacityNode = this.albedoNode.a.mul(this.uWeight).mul(smoothstep(0, GROUND_FADE_M, above))
    this.mat = mat

    this.mesh = new THREE.Mesh(stripGeometry(spec.kind === 'regional' ? RING_SEGMENTS : ARC_SEGMENTS), mat)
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
    this.albedoNode.value = this.placeholder
    if (this.emissiveNode) this.emissiveNode.value = this.placeholder
    this.mesh.visible = false
    this.uWeight.value = 0
  }

  dispose(): void {
    this.unbind()
    this.mesh.geometry.dispose()
    this.mat.dispose()
    this.placeholder.dispose()
  }
}

/**
 * Far hills on a full ring, drawn in the shader (no texture): two ridge lines from noise on the circle of
 * bearings, so the ring closes without a seam. Relief follows the corridor's hill amplitude; colour
 * follows the region foliage tint, lit and hazed like the textured rings.
 */
class ProceduralRing {
  readonly mesh: THREE.Mesh
  readonly uWeight = uniform(0)
  readonly uRelief = uniform(PROCEDURAL_RELIEF_MIN_M)
  readonly uGroundY = uniform(0)
  readonly uSnow = uniform(0)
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
    const ridgeNear = tslNoise2D(circle.mul(2.6).add(vec2(13.1, 7.7))).mul(0.42)
      .add(tslNoise2D(circle.mul(9.0).add(vec2(3.3, 41.9))).mul(0.18))
      .add(tslNoise2D(circle.mul(31.0).add(vec2(71.3, 5.1))).mul(0.06))
      .add(0.04)
    const ridgeFar = tslNoise2D(circle.mul(1.7).add(vec2(29.5, 61.2))).mul(0.55)
      .add(tslNoise2D(circle.mul(6.5).add(vec2(17.9, 2.4))).mul(0.2))
      .add(0.22)
    const edge = attribute('aRidge', 'float')
    const relief = this.uRelief
    const top = max(relief, edge.mul(RIDGE_TOP_GAIN))
    const h = float(1).sub(row)
    const y = h.mul(top.add(PROCEDURAL_BELOW_GROUND_M)).sub(PROCEDURAL_BELOW_GROUND_M)
    const cover = edge.mul(float(RIDGE_COVER_GAIN).add(tslNoise2D(circle.mul(23.0).add(vec2(5.5, 9.1))).mul(RIDGE_TOP_GAIN - RIDGE_COVER_GAIN - 0.02)))
    const nearLine = ridgeNear.mul(relief)
    const farLine = max(ridgeFar.mul(relief), cover)
    const aa = top.mul(0.012)
    const nearMask = float(1).sub(smoothstep(nearLine.sub(aa), nearLine.add(aa), y))
    const farMask = float(1).sub(smoothstep(farLine.sub(aa), farLine.add(aa), y))

    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })
    mat.positionNode = vec3(sin(ang).mul(PROCEDURAL_RADIUS_M), y, cos(ang).mul(PROCEDURAL_RADIUS_M))
    const above = positionWorld.y.sub(this.uGroundY)
    const ground = float(1).sub(smoothstep(0, GROUND_HAZE_M, above))
    const dist = positionWorld.sub(cameraPosition).length()
    const weather = smoothstep(0.2, 0.8, atm.mist)
    const clearHaze = float(1).sub(exp(dist.mul(atm.fogDensity).mul(SILHOUETTE_HAZE_GAIN).negate()))
    const layerCap = mix(float(PROCEDURAL_FAR_HAZE), float(PROCEDURAL_NEAR_HAZE), nearMask)
    const silhouetteHaze = clearHaze.min(mix(layerCap, float(WEATHER_HAZE_CAP), weather))
    const haze = mix(silhouetteHaze, atm.fogFactor.max(silhouetteHaze), ground)
    const shade = mix(float(0.86), float(1.08), tslNoise2D(vec2(t.mul(180.0), row.mul(6.0))))
    const bare = vec3(0.26, 0.31, 0.25).mul(REGION_PALETTE_UNIFORMS.uFoliageTint).mul(shade)
    const drift = tslNoise2D(vec2(t.mul(140.0), row.mul(3.0)).add(vec2(11.3, 4.1))).mul(0.5).add(0.5)
    const snowShare = this.uSnow.mul(mix(float(0.72), float(0.97), drift))
    const albedo = mix(bare, vec3(PROCEDURAL_SNOW_ALBEDO, PROCEDURAL_SNOW_ALBEDO, PROCEDURAL_SNOW_ALBEDO + 0.03).mul(shade), snowShare)
    mat.colorNode = mix(albedo.mul(atm.light), atm.fogColor, haze)
    mat.opacityNode = farMask.max(nearMask).mul(this.uWeight).mul(smoothstep(0, GROUND_FADE_M, above))
    this.mat = mat

    const geom = stripGeometry(RING_SEGMENTS)
    this.edgeAttr = new THREE.Float32BufferAttribute(new Float32Array((RING_SEGMENTS + 1) * 2), 1)
    geom.setAttribute('aRidge', this.edgeAttr)
    this.mesh = new THREE.Mesh(geom, mat)
    this.mesh.name = `HorizonBand_${PROCEDURAL_RING_ID}`
    this.mesh.frustumCulled = false
    this.mesh.castShadow = false
    this.mesh.receiveShadow = false
    this.mesh.renderOrder = -21
    this.mesh.visible = false
  }

  update(trainS: number, dt: number): void {
    const b = sampleBiomeAt(trainS)
    const hill = b.primary.hillAmplitudeM
    this.biomeRelief = THREE.MathUtils.clamp(hill * PROCEDURAL_RELIEF_PER_HILL_M, PROCEDURAL_RELIEF_MIN_M, PROCEDURAL_RELIEF_MAX_M)
    const target = Math.max(this.biomeRelief, Math.min(RIDGE_CAP_M, fillRelief(this.target)))
    const ease = Math.min(1, dt * PROCEDURAL_RELIEF_EASE_PER_S)
    if (!Number.isFinite(this.relief) || dt <= 0) this.relief = target
    else this.relief += (target - this.relief) * ease
    this.uRelief.value = this.relief
    const k = dt <= 0 ? 1 : Math.min(1, dt * RIDGE_EASE_PER_S)
    const arr = this.edgeAttr.array as Float32Array
    for (let i = 0; i <= RING_SEGMENTS; i++) {
      const c = i % RING_SEGMENTS
      if (i < RING_SEGMENTS) this.edge[c] += (this.target[c] - this.edge[c]) * k
      arr[i * 2] = arr[i * 2 + 1] = this.edge[c]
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
  readonly uGroundY = uniform(0)
  readonly uHeight = uniform(1)
  readonly uGroundV = uniform(0.875)
  readonly uSnowLineM = uniform(4000)
  readonly uFreshSnow = uniform(0)
  readonly uStopElevM = uniform(0)
  private readonly albedoNode: Node
  private readonly emissiveNode: Node
  private readonly ridgeDistNode: Node
  private readonly mat: THREE.MeshBasicNodeMaterial
  // Separate placeholder textures so Three.js WebGPU never merges albedoNode and emissiveNode into one binding.
  private readonly placeholderAlbedo = new THREE.Texture()
  private readonly placeholderEmissive = new THREE.Texture()
  private readonly ridgePlaceholder: THREE.DataTexture
  private albedoTex: THREE.CanvasTexture | null = null
  private emissiveTex: THREE.CanvasTexture | null = null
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
    const uvN = vec2(t, row)
    this.albedoNode = texture(this.placeholderAlbedo, uvN)
    this.emissiveNode = texture(this.placeholderEmissive, uvN)
    this.ridgeDistNode = texture(this.ridgePlaceholder, vec2(t, float(0.5)))

    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })
    mat.positionNode = vec3(sin(ang).mul(CITY_RING_RADIUS_M), this.uGroundV.sub(row).mul(this.uHeight), cos(ang).mul(CITY_RING_RADIUS_M))
    const above = positionWorld.y.sub(this.uGroundY)
    const ground = float(1).sub(smoothstep(0, GROUND_HAZE_M, above))
    const weather = smoothstep(0.2, 0.8, atm.mist)
    const atRef = mix(float(CITY_RING_HAZE_CAP), float(WEATHER_HAZE_CAP), weather)
    const silhouetteHaze = float(1).sub(float(1).sub(atRef).pow(CITY_RING_HAZE_DIST_M / SKYLINE_HAZE_REF_M))
    const haze = mix(silhouetteHaze, atm.fogFactor.max(silhouetteHaze), ground)

    // Terrain pixels clear emissive alpha to 0 in StationPanorama; buildings and sky stay at 1.
    // Keep smoothstep edges strictly ascending (low < high) for WGSL conformance.
    const isTerrain = float(1).sub(smoothstep(float(0.25), float(0.65), this.emissiveNode.a))
    const ridgeDistM = this.ridgeDistNode.r.mul(CITY_RING_MAX_RIDGE_DIST_M)
    const distRatio = max(float(0.25), ridgeDistM.div(CITY_RING_RADIUS_M))
    const relElevM = above.max(0).mul(distRatio)

    const ridgeNoise = tslNoise2D(vec2(t.mul(96.0), row.mul(10.0)).add(vec2(3.7, 11.3)))
    const strataNoise = tslNoise2D(vec2(t.mul(220.0), row.mul(24.0)).add(vec2(19.1, 5.4)))
    const detailNoise = tslNoise2D(vec2(t.mul(420.0), row.mul(42.0)).add(vec2(41.7, 23.9)))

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

    const rockShade = mix(float(0.86), float(1.10), strataNoise.mul(0.6).add(detailNoise.mul(0.4)))
    const baseAlbedo = mix(this.albedoNode.rgb, this.albedoNode.rgb.mul(rockShade), isTerrain)
    const snowAlbedo = mix(vec3(0.66, 0.74, 0.84), vec3(0.92, 0.95, 0.99), ridgeNoise.mul(0.45).add(detailNoise.mul(0.35)).add(0.2))
    const finalAlbedo = mix(baseAlbedo, snowAlbedo, snowMask)

    const lights = this.emissiveNode.rgb.mul(smoothstep(0.12, 0.7, atm.night)).mul(EMISSIVE_GAIN)
    mat.colorNode = mix(finalAlbedo.mul(atm.light), atm.fogColor, haze).add(lights.mul(float(1).sub(haze.mul(0.7))))
    mat.opacityNode = this.albedoNode.a.mul(this.uWeight).mul(smoothstep(0, GROUND_FADE_M, above))
    this.mat = mat
    this.mesh = new THREE.Mesh(stripGeometry(RING_SEGMENTS), mat)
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
    this.ridgeDistTex?.dispose()
    this.albedoTex = this.emissiveTex = null
    this.ridgeDistTex = null
    this.panorama = p
    if (!p) {
      this.albedoNode.value = this.placeholderAlbedo
      this.emissiveNode.value = this.placeholderEmissive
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
      tex.needsUpdate = true
      return tex
    }
    this.albedoTex = make(p.albedo)
    this.emissiveTex = make(p.emissive)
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
    this.warmFrames = WARM_FRAMES
  }

  dispose(): void {
    this.bind(null)
    this.mesh.geometry.dispose()
    this.mat.dispose()
    this.placeholderAlbedo.dispose()
    this.placeholderEmissive.dispose()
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
  private anchorKey = ''
  private groundY = Number.NaN
  private baseY = 0
  private groundSampledAt = new THREE.Vector3(Number.NaN, 0, 0)
  private groundTarget = 0
  private readonly ridgeScanAt = new THREE.Vector3(Number.NaN, 0, 0)
  private readonly ridgeScanBase = new THREE.Vector3()
  private ridgeCursor = RING_SEGMENTS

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
  }

  update(trainS: number, cameraPos: THREE.Vector3, dt: number, snowCover = 0, snowState?: HorizonSnowState): void {
    const weights = sampleRegionWeights(trainS)
    this.procedural.uSnow.value = THREE.MathUtils.clamp(snowCover, 0, 1)
    this.cityRing.uSnowLineM.value = snowState?.snowLineM ?? 4000
    this.cityRing.uFreshSnow.value = THREE.MathUtils.clamp(snowState?.freshSnow ?? 0, 0, 1)
    this.updateGround(cameraPos, dt)
    this.baseY = Math.min(this.groundY, cameraPos.y - BASE_BELOW_CAMERA_M)
    for (const band of this.bands) {
      this.syncTextures(band)
      if (!band.albedo) continue
      const w = band.spec.kind === 'regional' ? regionWeightOf(weights, band.spec.region) : this.placeSkyline(band, band.spec, trainS, cameraPos)
      band.uWeight.value = w
      band.uGroundY.value = this.baseY
      band.mesh.position.set(cameraPos.x, this.baseY, cameraPos.z)
      const warming = band.warmFrames > 0
      if (warming) band.warmFrames--
      band.mesh.visible = w > 0.002 || warming
    }
    this.updateCityRing(trainS, cameraPos, dt, snowState?.trackElevationM)
    let textured = 0
    for (const band of this.bands) if (band.spec.kind === 'regional' && band.albedo) textured += band.uWeight.value
    const pw = Math.max(0, 1 - Math.min(1, textured)) * (1 - (cityRingClosed(this.cityRing.panorama) ? this.cityRing.weight : 0))
    const ring = this.procedural
    this.scanRidges(cameraPos, dt)
    ring.update(trainS, dt)
    ring.uWeight.value = pw
    ring.uGroundY.value = this.baseY
    ring.mesh.position.set(cameraPos.x, this.baseY, cameraPos.z)
    ring.mesh.visible = pw > 0.002
  }

  private updateCityRing(trainS: number, cameraPos: THREE.Vector3, dt: number, fallbackElevM?: number): void {
    const city = this.cityRing
    city.bind(this.sources.cityPanorama?.(trainS) ?? null)
    const p = city.panorama
    if (p && typeof p.stopElevM !== 'number' && typeof fallbackElevM === 'number') city.uStopElevM.value = fallbackElevM
    let target = 0
    if (p) {
      const d = Math.abs(trainS - p.stopS)
      target = d <= CITY_RING_FULL_M ? 1 : d >= CITY_RING_FADE_START_M ? 0 : THREE.MathUtils.smoothstep(CITY_RING_FADE_START_M - d, 0, CITY_RING_FADE_START_M - CITY_RING_FULL_M)
    }
    city.weight = dt > 0 ? city.weight + THREE.MathUtils.clamp(target - city.weight, -CITY_RING_FADE_PER_S * dt, CITY_RING_FADE_PER_S * dt) : target
    city.uWeight.value = city.weight
    city.uGroundY.value = this.baseY
    city.mesh.position.set(cameraPos.x, this.baseY, cameraPos.z)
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
      { id: CITY_RING_ID, bound: Boolean(this.cityRing.panorama), weight: r(this.cityRing.weight), arcDeg: cityRingClosed(this.cityRing.panorama) ? 360 : 0, bearingDeg: 0, distM: 0 }
    ]
  }

  /** Weight of full 360-degree rings (textured regional plus procedural) at the last update; 1 means every bearing has a band. */
  ringCoverage(): number {
    let w = this.procedural.uWeight.value + (this.cityRing.panorama && cityRingClosed(this.cityRing.panorama) ? this.cityRing.weight : 0)
    for (const b of this.bands) if (b.spec.kind === 'regional' && b.albedo) w += b.uWeight.value
    return w
  }

  dispose(): void {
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
    const key = `${hubS}|${o.x}|${o.z}`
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
  private scanRidges(cameraPos: THREE.Vector3, dt: number): void {
    const moved = this.ridgeScanAt.distanceTo(cameraPos)
    const jump = !(moved < GROUND_SNAP_M) || dt <= 0
    if (jump || (this.ridgeCursor >= RING_SEGMENTS && !(moved < RIDGE_RESCAN_M))) {
      const o = this.spline.originOffset
      this.ridgeScanAt.copy(cameraPos)
      this.ridgeScanBase.set(cameraPos.x + o.x, this.baseY + o.y, cameraPos.z + o.z)
      this.ridgeCursor = 0
    }
    if (this.ridgeCursor >= RING_SEGMENTS) return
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
  }

  /** Far ring silhouette per column (m above base at the ring radius) and the shared relief, for tests. */
  ridgeForTest(): { edge: Float32Array; relief: number; columns: number; baseWY: number } {
    const r = this.procedural
    return { edge: r.edge.slice(), relief: r.relief, columns: RING_SEGMENTS, baseWY: this.ridgeScanBase.y }
  }

  private updateGround(cameraPos: THREE.Vector3, dt: number): void {
    const moved = this.groundSampledAt.distanceTo(cameraPos)
    const snap = !(moved < GROUND_SNAP_M)
    if (!(moved < GROUND_SAMPLE_STEP_M)) {
      const o = this.spline.originOffset
      let sum = 0
      const n = 12
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        sum += this.surface.sampleTerrainHeight(cameraPos.x + o.x + Math.sin(a) * GROUND_SAMPLE_RADIUS_M, cameraPos.z + o.z + Math.cos(a) * GROUND_SAMPLE_RADIUS_M)
      }
      this.groundTarget = sum / n - o.y
      this.groundSampledAt.copy(cameraPos)
    }
    if (snap || !Number.isFinite(this.groundY) || dt <= 0) this.groundY = this.groundTarget
    else this.groundY += (this.groundTarget - this.groundY) * Math.min(1, dt * GROUND_SMOOTH_PER_S)
  }
}
