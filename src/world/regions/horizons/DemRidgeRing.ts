import * as THREE from 'three/webgpu'
import { attribute, exp, float, mix, positionGeometry, positionWorld, sin, cos, smoothstep, tan, uniform, vec3 } from 'three/tsl'
import { withAssetVersion } from '../../../core/assetVersion'
import { GLOBAL_LOOP_LENGTH_M, getStationIndexById, getStationStopS } from '../../GlobalRailNetwork'
import type { HorizonBandAtmosphereNodes, HorizonBandSpline } from './HorizonBandSystem'

/**
 * Scale-out prototype B (`?far=dem`): the far horizon of one route leg drawn from real DEM ridgelines
 * (`tools/far-view/bake-ridgelines.mjs`). One closed ring per leg; each column is the highest real ridge
 * between 5 and 60 km on that bearing, blended between the two nearest bake samples along the leg.
 * Column count comes from the bake's screen-space error budget (0.25 px at 1080 rows over 44 degrees).
 */
export const DEM_RIDGE_LEGS: readonly { from: string; to: string }[] = [{ from: 'zurich-hb', to: 'sargans' }]

const RADIUS_M = 4700
const BELOW_GROUND_M = 40
const FADE_M = 1500
const GROUND_FADE_M = 28
const HAZE_GAIN = 0.55
const HAZE_CAP = 0.9
const TO_RAD = Math.PI / 180

export function demRidgeEnabled(search?: string): boolean {
  const q = search ?? (typeof window !== 'undefined' && window.location ? window.location.search : '')
  return new URLSearchParams(q).get('far') === 'dem'
}

interface RidgeSample {
  t: number
  elev: Int16Array
  dist: Int16Array
}

interface RidgeLeg {
  from: string
  to: string
  headingDeg: number
  cols: number
  samples: RidgeSample[]
  startS: number
  endS: number
}

function decode(b64: string): Int16Array {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Int16Array(bytes.buffer)
}

function geometry(cols: number): THREE.BufferGeometry {
  const pos = new Float32Array((cols + 1) * 2 * 3)
  const idx: number[] = []
  for (let i = 0; i <= cols; i++) {
    const t = i / cols
    pos.set([t, 0, 0, t, 1, 0], i * 6)
    if (i < cols) {
      const a = i * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aRidgeElev', new THREE.Float32BufferAttribute(new Float32Array((cols + 1) * 2), 1))
  g.setAttribute('aRidgeDist', new THREE.Float32BufferAttribute(new Float32Array((cols + 1) * 2), 1))
  g.setIndex(idx)
  return g
}

export class DemRidgeRing {
  readonly group = new THREE.Group()
  readonly uGroundY = uniform(0)
  readonly uEye = uniform(0)
  readonly uWeight = uniform(0)
  readonly uSign = uniform(1)
  readonly uOffset = uniform(0)
  private legs: RidgeLeg[] = []
  private mesh: THREE.Mesh | null = null
  private active: RidgeLeg | null = null
  private lastT = Number.NaN
  weight = 0

  constructor(private readonly atm: HorizonBandAtmosphereNodes) {
    this.group.name = 'DemRidgeRing'
    for (const leg of DEM_RIDGE_LEGS) void this.load(leg.from, leg.to)
  }

  private async load(from: string, to: string): Promise<void> {
    try {
      const res = await fetch(withAssetVersion(`/far/${from}--${to}.json`))
      if (!res.ok) return
      const d = await res.json()
      const leg: RidgeLeg = {
        from,
        to,
        headingDeg: d.headingDeg,
        cols: d.cols,
        samples: d.samples.map((s: { t: number; elev: string; dist: string }) => ({ t: s.t, elev: decode(s.elev), dist: decode(s.dist) })),
        startS: getStationStopS(getStationIndexById(from)),
        endS: getStationStopS(getStationIndexById(to))
      }
      this.legs.push(leg)
      if (!this.mesh) this.build(leg.cols)
    } catch {
      // A missing bake leaves the regional bands in place.
    }
  }

  private build(cols: number): void {
    const t = positionGeometry.x
    const row = positionGeometry.y
    const ang = t.mul(Math.PI * 2).mul(this.uSign).add(this.uOffset)
    const elev = attribute('aRidgeElev', 'float')
    const ridgeDist = attribute('aRidgeDist', 'float')
    const top = this.uEye.add(tan(elev.mul(TO_RAD)).mul(RADIUS_M))
    const y = mix(top, float(-BELOW_GROUND_M), row)
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })
    mat.positionNode = vec3(sin(ang).mul(RADIUS_M), y, cos(ang).mul(RADIUS_M))
    const above = positionWorld.y.sub(this.uGroundY)
    const ground = float(1).sub(smoothstep(0, 70, above))
    const weather = smoothstep(0.2, 0.8, this.atm.mist)
    const clearHaze = float(1).sub(exp(ridgeDist.mul(this.atm.fogDensity).mul(HAZE_GAIN).negate()))
    const silhouetteHaze = clearHaze.min(mix(float(HAZE_CAP), float(0.97), weather))
    const haze = mix(silhouetteHaze, this.atm.fogFactor.max(silhouetteHaze), ground)
    const shade = mix(float(0.82), float(1.06), smoothstep(5000, 40000, ridgeDist))
    const albedo = vec3(0.27, 0.31, 0.26).mul(shade)
    mat.colorNode = mix(albedo.mul(this.atm.light), this.atm.fogColor, haze)
    mat.opacityNode = this.uWeight.mul(smoothstep(0, GROUND_FADE_M, above))
    const mesh = new THREE.Mesh(geometry(cols), mat)
    mesh.name = 'HorizonBand_dem-ridge'
    mesh.frustumCulled = false
    mesh.castShadow = false
    mesh.receiveShadow = false
    mesh.renderOrder = -20.5
    mesh.visible = false
    this.mesh = mesh
    this.group.add(mesh)
  }

  /** Weight of the DEM ring at `trainS` (0 off the baked legs); the regional and procedural rings take the rest. */
  update(trainS: number, cameraPos: THREE.Vector3, baseY: number, spline: HorizonBandSpline): number {
    const mesh = this.mesh
    let leg: RidgeLeg | null = null
    let along = 0
    for (const l of this.legs) {
      const L = GLOBAL_LOOP_LENGTH_M
      let a = (((trainS - l.startS) % L) + L) % L
      if (a > L - FADE_M) a -= L
      if (a >= -FADE_M && a <= l.endS - l.startS + FADE_M) {
        leg = l
        along = a
      }
    }
    if (!mesh || !leg) {
      this.weight = 0
      if (mesh) mesh.visible = false
      return 0
    }
    const len = leg.endS - leg.startS
    const w = Math.min(1, Math.min(along + FADE_M, len + FADE_M - along) / FADE_M)
    const t = THREE.MathUtils.clamp(along / len, 0, 1)
    if (leg !== this.active || Math.abs(t - this.lastT) > 1e-4) this.fill(leg, t)

    const s = spline.sampleLocal(trainS)
    const worldHeading = Math.atan2(s.tangent.x, s.tangent.z)
    const rightBearing = Math.atan2(s.flatRight.x, s.flatRight.z)
    const sign = Math.sin(rightBearing - worldHeading) >= 0 ? 1 : -1
    this.uSign.value = sign
    this.uOffset.value = worldHeading - sign * leg.headingDeg * TO_RAD
    this.uGroundY.value = baseY
    this.uEye.value = cameraPos.y - baseY
    this.uWeight.value = w
    this.weight = w
    mesh.position.set(cameraPos.x, baseY, cameraPos.z)
    mesh.visible = w > 0.002
    return w
  }

  private fill(leg: RidgeLeg, t: number): void {
    const mesh = this.mesh!
    const ss = leg.samples
    let i = 0
    while (i < ss.length - 2 && ss[i + 1].t < t) i++
    const a = ss[i]
    const b = ss[Math.min(i + 1, ss.length - 1)]
    const f = b.t > a.t ? THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1) : 0
    const elev = mesh.geometry.getAttribute('aRidgeElev') as THREE.BufferAttribute
    const dist = mesh.geometry.getAttribute('aRidgeDist') as THREE.BufferAttribute
    const ea = elev.array as Float32Array
    const da = dist.array as Float32Array
    for (let c = 0; c <= leg.cols; c++) {
      const k = c % leg.cols
      const e = (a.elev[k] + (b.elev[k] - a.elev[k]) * f) / 1000
      const d = (a.dist[k] + (b.dist[k] - a.dist[k]) * f) * 10
      ea[c * 2] = ea[c * 2 + 1] = e
      da[c * 2] = da[c * 2 + 1] = d
    }
    elev.needsUpdate = true
    dist.needsUpdate = true
    this.active = leg
    this.lastT = t
  }

  dispose(): void {
    if (!this.mesh) return
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }
}
