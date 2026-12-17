import * as THREE from 'three/webgpu'
import { cameraPosition, cos, exp, float, mix, positionGeometry, positionWorld, sin, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl'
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
import type { RegionId } from '../RegionSpec'
import { DemRidgeRing, demRidgeEnabled } from './DemRidgeRing'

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
export const PROCEDURAL_RADIUS_M = 4800
const PROCEDURAL_RELIEF_PER_HILL_M = 3.4
const PROCEDURAL_RELIEF_MIN_M = 45
const PROCEDURAL_RELIEF_MAX_M = 330
const PROCEDURAL_BELOW_GROUND_M = 40
const PROCEDURAL_RELIEF_EASE_PER_S = 0.25
const PROCEDURAL_NEAR_HAZE = 0.62
const PROCEDURAL_FAR_HAZE = 0.8
/** Closed city ring painted from the station kit: drawn just behind the skyline arcs, faded in time as the train enters its range. */
export const CITY_RING_ID = 'city-ring'
export const CITY_RING_RADIUS_M = 4600
export const CITY_RING_FULL_M = 3000
export const CITY_RING_FADE_START_M = 7000
const CITY_RING_FADE_PER_S = 0.5
const CITY_RING_HAZE_DIST_M = 3500
const CITY_RING_HAZE_CAP = 0.4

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
  /** Closed city ring of the loaded station kit, or null. */
  cityPanorama?: () => StationKitPanorama | null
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
  private readonly mat: THREE.MeshBasicNodeMaterial
  relief = Number.NaN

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
    const h = float(1).sub(row)
    const groundShare = float(PROCEDURAL_BELOW_GROUND_M).div(this.uRelief.add(PROCEDURAL_BELOW_GROUND_M))
    const above01 = h.sub(groundShare).div(float(1).sub(groundShare))
    const aa = float(0.012)
    const nearMask = smoothstep(ridgeNear.add(aa), ridgeNear.sub(aa), above01)
    const farMask = smoothstep(ridgeFar.add(aa), ridgeFar.sub(aa), above01)

    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })
    mat.positionNode = vec3(sin(ang).mul(PROCEDURAL_RADIUS_M), h.mul(this.uRelief.add(PROCEDURAL_BELOW_GROUND_M)).sub(PROCEDURAL_BELOW_GROUND_M), cos(ang).mul(PROCEDURAL_RADIUS_M))
    const above = positionWorld.y.sub(this.uGroundY)
    const ground = float(1).sub(smoothstep(0, GROUND_HAZE_M, above))
    const dist = positionWorld.sub(cameraPosition).length()
    const weather = smoothstep(0.2, 0.8, atm.mist)
    const clearHaze = float(1).sub(exp(dist.mul(atm.fogDensity).mul(SILHOUETTE_HAZE_GAIN).negate()))
    const layerCap = mix(float(PROCEDURAL_FAR_HAZE), float(PROCEDURAL_NEAR_HAZE), nearMask)
    const silhouetteHaze = clearHaze.min(mix(layerCap, float(WEATHER_HAZE_CAP), weather))
    const haze = mix(silhouetteHaze, atm.fogFactor.max(silhouetteHaze), ground)
    const shade = mix(float(0.86), float(1.08), tslNoise2D(vec2(t.mul(180.0), row.mul(6.0))))
    const albedo = vec3(0.26, 0.31, 0.25).mul(REGION_PALETTE_UNIFORMS.uFoliageTint).mul(shade)
    mat.colorNode = mix(albedo.mul(atm.light), atm.fogColor, haze)
    mat.opacityNode = farMask.max(nearMask).mul(this.uWeight).mul(smoothstep(0, GROUND_FADE_M, above))
    this.mat = mat

    this.mesh = new THREE.Mesh(stripGeometry(RING_SEGMENTS), mat)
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
    const target = THREE.MathUtils.clamp(hill * PROCEDURAL_RELIEF_PER_HILL_M, PROCEDURAL_RELIEF_MIN_M, PROCEDURAL_RELIEF_MAX_M)
    if (!Number.isFinite(this.relief) || dt <= 0) this.relief = target
    else this.relief += (target - this.relief) * Math.min(1, dt * PROCEDURAL_RELIEF_EASE_PER_S)
    this.uRelief.value = this.relief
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
  private readonly albedoNode: Node
  private readonly emissiveNode: Node
  private readonly mat: THREE.MeshBasicNodeMaterial
  private readonly placeholder = new THREE.Texture()
  private albedoTex: THREE.CanvasTexture | null = null
  private emissiveTex: THREE.CanvasTexture | null = null
  panorama: StationKitPanorama | null = null
  weight = 0
  warmFrames = 0

  constructor(atm: HorizonBandAtmosphereNodes) {
    const t = positionGeometry.x
    const row = positionGeometry.y
    const ang = t.mul(Math.PI * 2)
    const uvN = vec2(t, row)
    this.albedoNode = texture(this.placeholder, uvN)
    this.emissiveNode = texture(this.placeholder, uvN)
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })
    mat.positionNode = vec3(sin(ang).mul(CITY_RING_RADIUS_M), this.uGroundV.sub(row).mul(this.uHeight), cos(ang).mul(CITY_RING_RADIUS_M))
    const above = positionWorld.y.sub(this.uGroundY)
    const ground = float(1).sub(smoothstep(0, GROUND_HAZE_M, above))
    const weather = smoothstep(0.2, 0.8, atm.mist)
    const atRef = mix(float(CITY_RING_HAZE_CAP), float(WEATHER_HAZE_CAP), weather)
    const silhouetteHaze = float(1).sub(float(1).sub(atRef).pow(CITY_RING_HAZE_DIST_M / SKYLINE_HAZE_REF_M))
    const haze = mix(silhouetteHaze, atm.fogFactor.max(silhouetteHaze), ground)
    const lights = this.emissiveNode.rgb.mul(smoothstep(0.12, 0.7, atm.night)).mul(EMISSIVE_GAIN)
    mat.colorNode = mix(this.albedoNode.rgb.mul(atm.light), atm.fogColor, haze).add(lights.mul(float(1).sub(haze.mul(0.7))))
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
    this.albedoTex = this.emissiveTex = null
    this.panorama = p
    if (!p) {
      this.albedoNode.value = this.placeholder
      this.emissiveNode.value = this.placeholder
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
    this.placeholder.dispose()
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
  private readonly demRidge: DemRidgeRing | null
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
    this.demRidge = demRidgeEnabled() ? new DemRidgeRing(atm) : null
    if (this.demRidge) this.group.add(this.demRidge.group)
  }

  update(trainS: number, cameraPos: THREE.Vector3, dt: number): void {
    const weights = sampleRegionWeights(trainS)
    this.updateGround(cameraPos, dt)
    this.baseY = Math.min(this.groundY, cameraPos.y - BASE_BELOW_CAMERA_M)
    const dem = this.demRidge?.update(trainS, cameraPos, this.baseY, this.spline) ?? 0
    for (const band of this.bands) {
      this.syncTextures(band)
      if (!band.albedo) continue
      const w = band.spec.kind === 'regional' ? regionWeightOf(weights, band.spec.region) * (1 - dem) : this.placeSkyline(band, band.spec, trainS, cameraPos)
      band.uWeight.value = w
      band.uGroundY.value = this.baseY
      band.mesh.position.set(cameraPos.x, this.baseY, cameraPos.z)
      const warming = band.warmFrames > 0
      if (warming) band.warmFrames--
      band.mesh.visible = w > 0.002 || warming
    }
    this.updateCityRing(trainS, cameraPos, dt)
    let textured = 0
    for (const band of this.bands) if (band.spec.kind === 'regional' && band.albedo) textured += band.uWeight.value
    const pw = Math.max(0, 1 - Math.min(1, textured) - dem) * (1 - (this.cityRing.panorama ? this.cityRing.weight : 0))
    const ring = this.procedural
    ring.update(trainS, dt)
    ring.uWeight.value = pw
    ring.uGroundY.value = this.baseY
    ring.mesh.position.set(cameraPos.x, this.baseY, cameraPos.z)
    ring.mesh.visible = pw > 0.002
  }

  private updateCityRing(trainS: number, cameraPos: THREE.Vector3, dt: number): void {
    const city = this.cityRing
    city.bind(this.sources.cityPanorama?.() ?? null)
    const p = city.panorama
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
      { id: CITY_RING_ID, bound: Boolean(this.cityRing.panorama), weight: r(this.cityRing.weight), arcDeg: cityRingClosed(this.cityRing.panorama) ? 360 : 0, bearingDeg: 0, distM: 0 },
      ...(this.demRidge ? [{ id: 'dem-ridge', bound: true, weight: r(this.demRidge.weight), arcDeg: 360, bearingDeg: 0, distM: 0 }] : [])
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
    this.demRidge?.dispose()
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
