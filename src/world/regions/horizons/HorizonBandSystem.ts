import * as THREE from 'three/webgpu'
import { cameraPosition, cos, exp, float, mix, positionGeometry, positionWorld, sin, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl'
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
const SKYLINE_HAZE_REF_M = 3000
const SKYLINE_FAR_HAZE_MAX = 0.92
/** Standard terrestrial refraction lifts far objects by k of the curvature drop (k = 0.13, effective radius 7/6 R). */
const REFRACTION_K = 0.13
const EARTH_RADIUS_M = 6_371_000
const WARM_FRAMES = 3
const ASPECT = HORIZON_IMAGE_HEIGHT / HORIZON_IMAGE_WIDTH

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
  private readonly spline: HorizonBandSpline
  private readonly surface: HorizonBandSurface
  private readonly sources: HorizonBandSources
  private readonly anchor = new THREE.Vector3()
  private readonly tmpFwd = new THREE.Vector3()
  private anchorKey = ''
  private groundY = Number.NaN
  private groundSampledAt = new THREE.Vector3(Number.NaN, 0, 0)
  private groundTarget = 0

  constructor(spline: HorizonBandSpline, surface: HorizonBandSurface, sources: HorizonBandSources, atm: HorizonBandAtmosphereNodes, specs: readonly HorizonBandSpec[] = HORIZON_BANDS) {
    this.spline = spline
    this.surface = surface
    this.sources = sources
    this.group.name = 'HorizonBands'
    this.bands = specs.map((s) => new Band(s, atm))
    for (const b of this.bands) this.group.add(b.mesh)
  }

  update(trainS: number, cameraPos: THREE.Vector3, dt: number): void {
    const weights = sampleRegionWeights(trainS)
    this.updateGround(cameraPos, dt)
    for (const band of this.bands) {
      this.syncTextures(band)
      if (!band.albedo) continue
      const w = band.spec.kind === 'regional' ? regionWeightOf(weights, band.spec.region) : this.placeSkyline(band, band.spec, trainS, cameraPos)
      band.uWeight.value = w
      band.uGroundY.value = this.groundY
      band.mesh.position.set(cameraPos.x, this.groundY, cameraPos.z)
      const warming = band.warmFrames > 0
      if (warming) band.warmFrames--
      band.mesh.visible = w > 0.002 || warming
    }
  }

  getStats(): HorizonBandStat[] {
    return this.bands.map((b) => ({
      id: b.spec.id,
      bound: Boolean(b.albedo),
      weight: Math.round(b.uWeight.value * 1000) / 1000,
      arcDeg: Math.round(b.arcDeg * 10) / 10,
      bearingDeg: Math.round(b.bearingDeg * 10) / 10,
      distM: Math.round(b.trueDistM)
    }))
  }

  dispose(): void {
    for (const b of this.bands) b.dispose()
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
    const arc = THREE.MathUtils.clamp(2 * Math.atan(spec.widthM / 2 / dist), THREE.MathUtils.degToRad(spec.minArcDeg), THREE.MathUtils.degToRad(spec.maxArcDeg))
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
