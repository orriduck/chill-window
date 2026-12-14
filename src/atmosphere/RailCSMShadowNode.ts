import * as THREE from 'three/webgpu'
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js'
import { CSMFrustum } from 'three/addons/csm/CSMFrustum.js'
import { Fn, float, positionView, smoothstep, step, vec4 } from 'three/tsl'

export const CSM_CASCADE_SPLITS_M = [35, 120, 300] as const
export const CSM_CASCADE_COUNT = 3
export const CSM_CASCADE_MAP_SIZE = 1024
export const CSM_MAX_FAR = 300
export const CSM_LIGHT_MARGIN = 180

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
}

export const CSM_CASCADE_TUNING: readonly CascadeShadowTuning[] = [
  {
    splitNearM: 0,
    splitFarM: CSM_CASCADE_SPLITS_M[0],
    mapSize: CSM_CASCADE_MAP_SIZE,
    bias: -0.00018,
    normalBias: 0.016,
    cameraNear: 1,
    cameraFar: 380,
    fadePadM: CSM_BLEND_BAND_01_M * 0.6
  },
  {
    splitNearM: CSM_CASCADE_SPLITS_M[0],
    splitFarM: CSM_CASCADE_SPLITS_M[1],
    mapSize: CSM_CASCADE_MAP_SIZE,
    bias: -0.00042,
    normalBias: 0.054,
    cameraNear: 1,
    cameraFar: 520,
    fadePadM: CSM_BLEND_BAND_12_M * 0.6
  },
  {
    splitNearM: CSM_CASCADE_SPLITS_M[1],
    splitFarM: CSM_CASCADE_SPLITS_M[2],
    mapSize: CSM_CASCADE_MAP_SIZE,
    bias: -0.00088,
    normalBias: 0.132,
    cameraNear: 1,
    cameraFar: 700,
    fadePadM: 4.0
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
  fadeEnabled: boolean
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

function smoothstepJS(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export function evaluateCsmBlendWeights(
  viewDistM: number,
  splitsM: readonly [number, number, number] = CSM_CASCADE_SPLITS_M
): [number, number, number] {
  const [s0, s1, s2] = splitsM
  if (viewDistM < 0 || viewDistM >= s2) return [0, 0, 0]

  const half01 = CSM_BLEND_BAND_01_M * 0.5
  const half12 = CSM_BLEND_BAND_12_M * 0.5

  const t01 = smoothstepJS(s0 - half01, s0 + half01, viewDistM)
  const t12 = smoothstepJS(s1 - half12, s1 + half12, viewDistM)
  const farFade = 1.0 - smoothstepJS(s2 - CSM_FAR_FADEOUT_M, s2, viewDistM)

  const w0 = 1.0 - t01
  const w1 = t01 * (1.0 - t12)
  const w2 = t12 * farFade
  return [w0, w1, w2]
}

const _csmCameraToLight = new THREE.Matrix4()
const _csmLightSpaceFrustum = new CSMFrustum()
const _csmCenter = new THREE.Vector3()
const _csmBbox = new THREE.Box3()
const _csmLightDirection = new THREE.Vector3()
const _csmLightOrient = new THREE.Matrix4()
const _csmLightOrientInv = new THREE.Matrix4()
const _csmUp = new THREE.Vector3(0, 1, 0)

/**
 * 3-Cascade WGSL-safe CSM shadow node ([35m, 120m, 300m]) with branchless
 * uniform-control-flow cascade blending and light-space texel-grid snapping.
 */
export class RailCSMShadowNode extends CSMShadowNode {
  public mainCamera: THREE.PerspectiveCamera | null = null
  public suspendUpdates = false
  public readonly cascadeTexelSizesM: number[] = [0, 0, 0]
  public readonly cascadeFrustumWidthsM: number[] = [0, 0, 0]

  private lastAspect = -1
  private lastFov = -1
  private frameCounter = 0
  private forceFarCascadeUpdate = true

  constructor(light: THREE.DirectionalLight, mainCamera?: THREE.PerspectiveCamera) {
    super(light, {
      cascades: CSM_CASCADE_COUNT,
      maxFar: CSM_MAX_FAR,
      mode: 'custom',
      lightMargin: CSM_LIGHT_MARGIN,
      customSplitsCallback: (_cascades, cameraNear, cameraFar, breaks) => {
        const computed = computeCsmCascadeBreaks(cameraNear, cameraFar, CSM_CASCADE_SPLITS_M)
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

  public setMainCamera(camera: THREE.PerspectiveCamera): void {
    this.mainCamera = camera
    if (this.camera !== null) {
      this.camera = camera
      this.updateFrustums()
      this.lastAspect = camera.aspect
      this.lastFov = camera.fov
    }
  }

  public forceUpdateAllCascades(): void {
    this.forceFarCascadeUpdate = true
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
      lShadow.camera.near = tuning.cameraNear
      lShadow.camera.far = tuning.cameraFar
      lShadow.camera.updateProjectionMatrix()
      // Cascade 2 (far 120-300m): explicit half-rate cadence (every 2nd frame) with stable texel-snapped matrix!
      if (i === 2) {
        lShadow.autoUpdate = false
        lShadow.needsUpdate = true
      }
    }

    if (boundCamera instanceof THREE.PerspectiveCamera) {
      this.lastAspect = boundCamera.aspect
      this.lastFov = boundCamera.fov
    }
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
    const s0 = CSM_CASCADE_SPLITS_M[0]
    const s1 = CSM_CASCADE_SPLITS_M[1]
    const s2 = CSM_CASCADE_SPLITS_M[2]
    const half01 = CSM_BLEND_BAND_01_M * 0.5
    const half12 = CSM_BLEND_BAND_12_M * 0.5

    return Fn((builder: any) => {
      ;(this as unknown as { setupShadowPosition(b: any): void }).setupShadowPosition(builder)

      const viewDist = positionView.z.negate().toVar('csmViewDist')
      const inFront = step(float(0.0), viewDist)
      const inFar = float(1.0).sub(step(float(s2), viewDist))
      const inRange = inFront.mul(inFar)

      const t01 = smoothstep(float(s0 - half01), float(s0 + half01), viewDist)
      const t12 = smoothstep(float(s1 - half12), float(s1 + half12), viewDist)
      const farFade = float(1.0).sub(smoothstep(float(s2 - CSM_FAR_FADEOUT_M), float(s2), viewDist))

      const w0 = float(1.0).sub(t01).mul(inRange)
      const w1 = t01.mul(float(1.0).sub(t12)).mul(inRange)
      const w2 = t12.mul(farFade).mul(inRange)

      // Branchless uniform control flow for WGSL textureSampleCompare safety
      const ret = vec4(1, 1, 1, 1).toVar('csmShadowValue')
      ret.subAssign(shadowNodes[0].oneMinus().mul(w0))
      ret.subAssign(shadowNodes[1].oneMinus().mul(w1))
      ret.subAssign(shadowNodes[2].oneMinus().mul(w2))
      return ret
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
    } else if (
      camera instanceof THREE.PerspectiveCamera &&
      (Math.abs(camera.aspect - this.lastAspect) > 1e-4 ||
        Math.abs(camera.fov - this.lastFov) > 1e-3)
    ) {
      this.lastAspect = camera.aspect
      this.lastFov = camera.fov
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

    const up = Math.abs(_csmLightDirection.y) > 0.99 ? _csmUp.set(0, 0, 1) : _csmUp.set(0, 1, 0)
    _csmLightOrient.lookAt(light.position, light.target.position, up)
    _csmLightOrientInv.copy(_csmLightOrient).invert()

    camera.updateMatrixWorld()
    _csmCameraToLight.multiplyMatrices(_csmLightOrientInv, camera.matrixWorld)

    const updateFarCascadeThisFrame = this.forceFarCascadeUpdate || (this.frameCounter & 1) === 0
    this.frameCounter++
    this.forceFarCascadeUpdate = false

    for (let i = 0; i < this.frustums.length; i++) {
      const lwLight = this.lights[i]
      const lShadow = lwLight.shadow
      if (!lShadow) continue
      // Cascade 2 (120-300m) refreshes every 2nd frame; keep light matrix frozen on skipped frames for zero shimmer!
      if (i === 2) {
        if (!updateFarCascadeThisFrame) {
          lShadow.needsUpdate = false
          continue
        }
        lShadow.needsUpdate = true
      }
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
      splitsM: CSM_CASCADE_SPLITS_M,
      texelSizesM: this.cascadeTexelSizesM.map((v) => Math.round(v * 1000) / 1000),
      frustumWidthsM: this.cascadeFrustumWidthsM.map((v) => Math.round(v * 10) / 10),
      texelSnappingEnabled: true,
      fadeEnabled: this.fade
    }
  }
}
