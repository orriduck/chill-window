import * as THREE from 'three/webgpu'
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js'
import { CSMFrustum } from 'three/addons/csm/CSMFrustum.js'
import { Fn, float, positionView, smoothstep, step, uniform, vec4 } from 'three/tsl'
import type { ZoomShadowPolicy } from '../engine/RenderFoundation'

export const CSM_CASCADE_SPLITS_M = [35, 120, 300] as const
export const CSM_CASCADE_COUNT = 3
export const CSM_CASCADE_MAP_SIZE = 1024
export const CSM_MAX_FAR = 300
export const CSM_LIGHT_MARGIN = 180
/** Meshes on this layer render into the cascade maps only, never into the main view. */
export const CSM_SHADOW_ONLY_LAYER = 1
/** Casters that only a high camera needs: whole towns and forests, in the maps from above and nowhere else. */
export const CSM_FROM_ABOVE_LAYER = 2
const LONGEST_LIGHT_M = 3000

export const CSM_BLEND_BAND_01_M = 8.0
export const CSM_BLEND_BAND_12_M = 24.0
export const CSM_FAR_FADEOUT_M = 40.0

export interface CascadeShadowTuning {
  splitNearM: number
  splitFarM: number
  mapSize: number
  bias: number
  normalBias: number
  cameraNear: number
  cameraFar: number
  fadePadM: number
  /** Extra cover on each side, so a cascade that skips renders still covers the view while the camera moves. */
  stalePadM: number
  /** PCF filter radius in texels: wider on the far cascades for softer, steadier edges. */
  radius: number
}

export const CSM_CASCADE_TUNING: readonly CascadeShadowTuning[] = [
  {
    splitNearM: 0,
    splitFarM: CSM_CASCADE_SPLITS_M[0],
    mapSize: CSM_CASCADE_MAP_SIZE,
    bias: -0.00018,
    normalBias: 0.016,
    cameraNear: 1,
    cameraFar: 420,
    fadePadM: CSM_BLEND_BAND_01_M * 0.6,
    stalePadM: 0,
    radius: 1.0
  },
  {
    splitNearM: CSM_CASCADE_SPLITS_M[0],
    splitFarM: CSM_CASCADE_SPLITS_M[1],
    mapSize: CSM_CASCADE_MAP_SIZE,
    bias: -0.00042,
    normalBias: 0.054,
    cameraNear: 1,
    cameraFar: 600,
    fadePadM: CSM_BLEND_BAND_12_M * 0.6,
    stalePadM: 8.0,
    radius: 1.5
  },
  {
    splitNearM: CSM_CASCADE_SPLITS_M[1],
    splitFarM: CSM_CASCADE_SPLITS_M[2],
    mapSize: CSM_CASCADE_MAP_SIZE,
    bias: -0.00095,
    normalBias: 0.145,
    cameraNear: 1,
    cameraFar: 860,
    fadePadM: 6.0,
    stalePadM: 16.0,
    radius: 2.0
  }
] as const

export interface CsmDiagnostics {
  cascadeCount: number
  mapSize: number
  maxFarM: number
  splitsM: readonly [number, number, number]
  texelSizesM: number[]
  frustumWidthsM: number[]
  texelSnappingEnabled: boolean
  updateEveryFrames: number[]
  fadeEnabled: boolean
  farGroundingStrength: number
}

export function computeCsmCascadeBreaks(
  cameraNear: number,
  effectiveFar: number,
  splitDistancesM: readonly number[] = CSM_CASCADE_SPLITS_M
): number[] {
  const safeFar = Math.max(cameraNear + 1, effectiveFar)
  const breaks: number[] = []
  let prev = 0
  for (let i = 0; i < splitDistancesM.length; i++) {
    const isLast = i === splitDistancesM.length - 1
    const raw = isLast ? 1.0 : splitDistancesM[i] / safeFar
    const clamped = isLast ? 1.0 : Math.max(prev + 0.01, Math.min(0.98, raw))
    breaks.push(clamped)
    prev = clamped
  }
  return breaks
}

export function snapCascadeCenterToTexelGrid(
  centerLightSpace: THREE.Vector3,
  texelWidth: number,
  texelHeight: number,
  out: THREE.Vector3 = centerLightSpace
): THREE.Vector3 {
  const tw = Math.max(1e-5, texelWidth)
  const th = Math.max(1e-5, texelHeight)
  const sx = Math.round(centerLightSpace.x / tw) * tw
  const sy = Math.round(centerLightSpace.y / th) * th
  return out.set(sx, sy, centerLightSpace.z)
}

const _csmCameraToLight = new THREE.Matrix4()
const _csmLightSpaceFrustum = new CSMFrustum()
const _csmCenter = new THREE.Vector3()
const _csmBbox = new THREE.Box3()
const _csmLightDirection = new THREE.Vector3()
const _csmLightOrient = new THREE.Matrix4()
const _csmLightOrientInv = new THREE.Matrix4()
const _csmUp = new THREE.Vector3(0, 1, 0)
const _csmDrift = new THREE.Vector3()

/**
 * 3-Cascade WGSL-safe zoom-adaptive CSM shadow node with branchless uniform-control-flow
 * cascade blending, light-space texel-grid snapping, and smooth far-distance grounding.
 */
export class RailCSMShadowNode extends CSMShadowNode {
  public mainCamera: THREE.PerspectiveCamera | null = null
  public suspendUpdates = false
  public readonly cascadeTexelSizesM: number[] = [0, 0, 0]
  public readonly cascadeFrustumWidthsM: number[] = [0, 0, 0]

  private activeSplitsM: [number, number, number] = [
    CSM_CASCADE_SPLITS_M[0],
    CSM_CASCADE_SPLITS_M[1],
    CSM_CASCADE_SPLITS_M[2]
  ]
  private activeFarGrounding = 0.14
  private nearestM = 0
  private readonly updateEvery: [number, number, number] = [1, 1, 2]

  private readonly uSplit0 = uniform(CSM_CASCADE_SPLITS_M[0])
  private readonly uSplit1 = uniform(CSM_CASCADE_SPLITS_M[1])
  private readonly uSplit2 = uniform(CSM_CASCADE_SPLITS_M[2])
  private readonly uHalf01 = uniform(CSM_BLEND_BAND_01_M * 0.5)
  private readonly uHalf12 = uniform(CSM_BLEND_BAND_12_M * 0.5)
  private readonly uFarFade = uniform(CSM_FAR_FADEOUT_M)
  private readonly uFarGroundStrength = uniform(0.14)
  private readonly uSunDir = uniform(new THREE.Vector3(0.5, 0.5, 0.5).normalize())

  private lastAspect = -1
  private lastFov = -1
  private lastNear = -1
  private lastFrustumMaxFar: number = CSM_MAX_FAR
  private lastFrustumSplit0: number = CSM_CASCADE_SPLITS_M[0]
  private lastFrustumSplit1: number = CSM_CASCADE_SPLITS_M[1]
  private frameCounter = 0
  private forceCascadeUpdate = true

  constructor(light: THREE.DirectionalLight, mainCamera?: THREE.PerspectiveCamera) {
    super(light, {
      cascades: CSM_CASCADE_COUNT,
      maxFar: CSM_MAX_FAR,
      mode: 'custom',
      lightMargin: CSM_LIGHT_MARGIN,
      customSplitsCallback: (_cascades, cameraNear, cameraFar, breaks) => {
        const computed = computeCsmCascadeBreaks(cameraNear, cameraFar, this.activeSplitsM)
        for (let i = 0; i < computed.length; i++) {
          breaks.push(computed[i])
        }
      }
    })
    this.fade = true
    if (mainCamera) {
      this.mainCamera = mainCamera
    }
  }

  public setSunDirection(dir: THREE.Vector3): void {
    this.uSunDir.value.copy(dir).normalize()
  }

  /**
   * Apply zoom-adaptive CSM reach, cascade split distribution, and far-distance grounding
   * with ZERO WebGPU shader recompilations (uniform-driven fade + hysteresis frustum refresh).
   */
  public applyZoomShadowPolicy(policy: ZoomShadowPolicy): void {
    const [s0, s1, s2] = policy.splitsM
    this.activeSplitsM[0] = s0
    this.activeSplitsM[1] = s1
    this.activeSplitsM[2] = s2
    this.maxFar = policy.maxFarM
    this.activeFarGrounding = policy.farGroundingStrength
    this.nearestM = policy.nearestM
    for (let i = 0; i < 3; i++) this.updateEvery[i] = Math.max(1, policy.cascadeUpdateEvery[i])

    this.uSplit0.value = s0
    this.uSplit1.value = s1
    this.uSplit2.value = s2
    this.uHalf01.value = policy.blendBand01M * 0.5
    this.uHalf12.value = policy.blendBand12M * 0.5
    this.uFarFade.value = policy.farFadeOutM
    this.uFarGroundStrength.value = policy.farGroundingStrength

    const significantShift =
      Math.abs(this.maxFar - this.lastFrustumMaxFar) >= 4.0 ||
      Math.abs(s0 - this.lastFrustumSplit0) >= 3.0 ||
      Math.abs(s1 - this.lastFrustumSplit1) >= 4.0

    if (significantShift && this.camera !== null && this.frustums.length > 0) {
      this.lastFrustumMaxFar = this.maxFar
      this.lastFrustumSplit0 = s0
      this.lastFrustumSplit1 = s1
      this.fitMapsToRanges()
      this.updateFrustums()
      this.forceUpdateAllCascades()
    }
  }

  /** A longer range has coarser texels and a deeper box. From a seat the tuned values stay exactly as they are. */
  private fitMapsToRanges(): void {
    for (let i = 0; i < this.lights.length; i++) {
      const lShadow = this.lights[i].shadow
      if (!lShadow) continue
      const tuning = CSM_CASCADE_TUNING[i], grow = this.nearestM > 0 ? this.activeSplitsM[i] / tuning.splitFarM : 1
      lShadow.normalBias = tuning.normalBias * grow
      lShadow.camera.far = Math.max(tuning.cameraFar, Math.min(LONGEST_LIGHT_M, tuning.cameraFar * grow))
      if (this.nearestM > 0) lShadow.camera.layers.enable(CSM_FROM_ABOVE_LAYER)
      else lShadow.camera.layers.disable(CSM_FROM_ABOVE_LAYER)
    }
  }

  public setMainCamera(camera: THREE.PerspectiveCamera): void {
    this.mainCamera = camera
    if (this.camera !== null) {
      this.camera = camera
      this.updateFrustums()
      this.lastAspect = camera.aspect
      this.lastFov = camera.fov
      this.lastNear = camera.near
    }
  }

  public forceUpdateAllCascades(): void {
    this.forceCascadeUpdate = true
    for (let i = 0; i < this.lights.length; i++) {
      const lShadow = this.lights[i]?.shadow
      if (lShadow) lShadow.needsUpdate = true
    }
  }

  public _init(builder: { camera: THREE.Camera; renderer: THREE.WebGPURenderer }): void {
    const boundCamera = this.mainCamera ?? builder.camera
    ;(CSMShadowNode.prototype as unknown as {
      _init(b: { camera: THREE.Camera; renderer: THREE.WebGPURenderer }): void
    })._init.call(this, {
      camera: boundCamera,
      renderer: builder.renderer
    })

    for (let i = 0; i < this.lights.length; i++) {
      const tuning = CSM_CASCADE_TUNING[i] ?? CSM_CASCADE_TUNING[CSM_CASCADE_TUNING.length - 1]
      const lShadow = this.lights[i].shadow
      if (!lShadow) continue
      lShadow.mapSize.set(tuning.mapSize, tuning.mapSize)
      lShadow.bias = tuning.bias
      lShadow.normalBias = tuning.normalBias
      lShadow.radius = tuning.radius
      lShadow.camera.near = tuning.cameraNear
      lShadow.camera.far = tuning.cameraFar
      lShadow.camera.layers.enable(CSM_SHADOW_ONLY_LAYER)
      lShadow.camera.updateProjectionMatrix()
      if (i > 0) {
        lShadow.autoUpdate = false
        lShadow.needsUpdate = true
      }
    }

    if (boundCamera instanceof THREE.PerspectiveCamera) {
      this.lastAspect = boundCamera.aspect
      this.lastFov = boundCamera.fov
      this.lastNear = boundCamera.near
    }
    this.lastFrustumMaxFar = this.maxFar
    this.lastFrustumSplit0 = this.activeSplitsM[0]
    this.lastFrustumSplit1 = this.activeSplitsM[1]
    this.fitMapsToRanges()
    this.updateFrustums()
  }

  public _updateShadowBounds(): void {
    const frustums = this.frustums
    for (let i = 0; i < frustums.length; i++) {
      const lShadow = this.lights[i]?.shadow
      if (!lShadow) continue
      const shadowCam = lShadow.camera
      const frustum = frustums[i]
      const tuning = CSM_CASCADE_TUNING[i] ?? CSM_CASCADE_TUNING[CSM_CASCADE_TUNING.length - 1]

      const nearVerts = frustum.vertices.near
      const farVerts = frustum.vertices.far
      const point1 = farVerts[0]
      const point2 =
        point1.distanceTo(farVerts[2]) > point1.distanceTo(nearVerts[2])
          ? farVerts[2]
          : nearVerts[2]

      let squaredBBWidth = point1.distanceTo(point2)
      if (this.fade) {
        squaredBBWidth += tuning.fadePadM * 2.0
      }
      squaredBBWidth += tuning.stalePadM * 2.0
      squaredBBWidth = Math.ceil(squaredBBWidth * 2.0) * 0.5

      shadowCam.left = -squaredBBWidth * 0.5
      shadowCam.right = squaredBBWidth * 0.5
      shadowCam.top = squaredBBWidth * 0.5
      shadowCam.bottom = -squaredBBWidth * 0.5
      shadowCam.updateProjectionMatrix()

      const mapW = Math.max(1, lShadow.mapSize.width || CSM_CASCADE_MAP_SIZE)
      this.cascadeFrustumWidthsM[i] = squaredBBWidth
      this.cascadeTexelSizesM[i] = squaredBBWidth / mapW
    }
  }

  public _setupFade(): unknown {
    const shadowNodes = (this as unknown as { _shadowNodes: Array<any> })._shadowNodes

    return Fn((builder: any) => {
      ;(this as unknown as { setupShadowPosition(b: any): void }).setupShadowPosition(builder)

      const viewDist = positionView.z.negate().toVar('csmViewDist')
      const inFront = step(float(0.0), viewDist)
      const inFar = float(1.0).sub(step(this.uSplit2, viewDist))
      const inRange = inFront.mul(inFar)

      const t01 = smoothstep(this.uSplit0.sub(this.uHalf01), this.uSplit0.add(this.uHalf01), viewDist)
      const t12 = smoothstep(this.uSplit1.sub(this.uHalf12), this.uSplit1.add(this.uHalf12), viewDist)
      const farFade = float(1.0).sub(smoothstep(this.uSplit2.sub(this.uFarFade), this.uSplit2, viewDist))

      const w0 = float(1.0).sub(t01).mul(inRange)
      const w1 = t01.mul(float(1.0).sub(t12)).mul(inRange)
      const w2 = t12.mul(farFade).mul(inRange)

      // Smooth analytical far-distance grounding beyond Cascade 2 (zero extra vertex varyings!)
      // so distant viaducts, ridges, and valley slopes never snap abruptly into flat unshaded surfaces.
      const beyondFar = smoothstep(
        this.uSplit2.sub(this.uFarFade),
        this.uSplit2.add(this.uFarFade.mul(0.65)),
        viewDist
      ).mul(inFront)
      const farGrounding = beyondFar.mul(this.uFarGroundStrength).mul(0.55)

      // Branchless uniform control flow for WGSL textureSampleCompare safety
      const ret = vec4(1, 1, 1, 1).toVar('csmShadowValue')
      ret.subAssign(shadowNodes[0].oneMinus().mul(w0))
      ret.subAssign(shadowNodes[1].oneMinus().mul(w1))
      ret.subAssign(shadowNodes[2].oneMinus().mul(w2))
      ret.subAssign(vec4(farGrounding, farGrounding, farGrounding, float(0.0)))
      return vec4(ret.xyz.clamp(0.0, 1.0), ret.w)
    })()
  }

  public updateBefore(): boolean | undefined {
    if (this.suspendUpdates) return undefined

    const light = this.light as THREE.DirectionalLight
    const parent = light.parent
    const camera = this.mainCamera ?? this.camera
    if (!parent || !camera || this.frustums.length === 0) return undefined

    if (this.camera !== camera) {
      this.camera = camera
      this.updateFrustums()
      if (camera instanceof THREE.PerspectiveCamera) {
        this.lastAspect = camera.aspect
        this.lastFov = camera.fov
        this.lastNear = camera.near
      }
    } else if (
      camera instanceof THREE.PerspectiveCamera &&
      (Math.abs(camera.aspect - this.lastAspect) > 1e-4 ||
        Math.abs(camera.fov - this.lastFov) > 1e-3 ||
        Math.abs(camera.near - this.lastNear) > 0.08)
    ) {
      this.lastAspect = camera.aspect
      this.lastFov = camera.fov
      this.lastNear = camera.near
      this.updateFrustums()
    }

    for (let i = 0; i < this.lights.length; i++) {
      const lwLight = this.lights[i]
      if (lwLight.parent === null) {
        parent.add(lwLight.target)
        parent.add(lwLight)
      }
    }

    _csmLightDirection.subVectors(light.target.position, light.position)
    if (_csmLightDirection.lengthSq() < 1e-8) {
      _csmLightDirection.set(-0.5, -0.7, -0.4).normalize()
    } else {
      _csmLightDirection.normalize()
    }
    this.uSunDir.value.copy(_csmLightDirection).negate()

    const up = Math.abs(_csmLightDirection.y) > 0.99 ? _csmUp.set(0, 0, 1) : _csmUp.set(0, 1, 0)
    _csmLightOrient.lookAt(light.position, light.target.position, up)
    _csmLightOrientInv.copy(_csmLightOrient).invert()

    camera.updateMatrixWorld()
    _csmCameraToLight.multiplyMatrices(_csmLightOrientInv, camera.matrixWorld)

    const frame = this.frameCounter++
    const forceAll = this.forceCascadeUpdate
    this.forceCascadeUpdate = false

    for (let i = 0; i < this.frustums.length; i++) {
      const lwLight = this.lights[i]
      const lShadow = lwLight.shadow
      if (!lShadow) continue
      const shadowCam = lShadow.camera
      const texelWidth = (shadowCam.right - shadowCam.left) / Math.max(1, lShadow.mapSize.width)
      const texelHeight = (shadowCam.top - shadowCam.bottom) / Math.max(1, lShadow.mapSize.height)

      this.frustums[i].toSpace(_csmCameraToLight, _csmLightSpaceFrustum)
      const nearVerts = _csmLightSpaceFrustum.vertices.near
      const farVerts = _csmLightSpaceFrustum.vertices.far

      _csmBbox.makeEmpty()
      for (let j = 0; j < 4; j++) {
        _csmBbox.expandByPoint(nearVerts[j])
        _csmBbox.expandByPoint(farVerts[j])
      }

      _csmBbox.getCenter(_csmCenter)
      _csmCenter.z = _csmBbox.max.z + this.lightMargin
      snapCascadeCenterToTexelGrid(_csmCenter, texelWidth, texelHeight, _csmCenter)
      _csmCenter.applyMatrix4(_csmLightOrient)

      // Cascades 1 and 2 keep their map and matrix between renders. They render on their staggered turn, or
      // early when the view moved past the spare cover.
      if (i > 0) {
        const every = this.updateEvery[i]
        const onTurn = frame % every === (i === 1 ? every - 1 : 0)
        let due = forceAll || onTurn
        if (!due) {
          _csmDrift.subVectors(_csmCenter, lwLight.position)
          const along = _csmDrift.dot(_csmLightDirection)
          const tuning = CSM_CASCADE_TUNING[i] ?? CSM_CASCADE_TUNING[CSM_CASCADE_TUNING.length - 1]
          due = _csmDrift.lengthSq() - along * along > tuning.stalePadM * tuning.stalePadM
        }
        lShadow.needsUpdate = due
        if (!due) continue
      }

      lwLight.position.copy(_csmCenter)
      lwLight.target.position.copy(_csmCenter).add(_csmLightDirection)
      lwLight.updateMatrixWorld()
      lwLight.target.updateMatrixWorld()
    }
    return undefined
  }

  public getDiagnostics(): CsmDiagnostics {
    return {
      cascadeCount: this.cascades,
      mapSize: CSM_CASCADE_MAP_SIZE,
      maxFarM: this.maxFar,
      splitsM: [this.activeSplitsM[0], this.activeSplitsM[1], this.activeSplitsM[2]],
      texelSizesM: this.cascadeTexelSizesM.map((v) => Math.round(v * 1000) / 1000),
      frustumWidthsM: this.cascadeFrustumWidthsM.map((v) => Math.round(v * 10) / 10),
      texelSnappingEnabled: true,
      updateEveryFrames: [...this.updateEvery],
      fadeEnabled: this.fade,
      farGroundingStrength: this.activeFarGrounding
    }
  }
}
