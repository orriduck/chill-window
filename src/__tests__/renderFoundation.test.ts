import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import {
  CSM_BASE_SPLITS_M,
  CSM_ZOOM_MAX_FAR_M,
  RENDER_CAMERA_FAR_M,
  RENDER_CAMERA_NEAR_MAX_M,
  RENDER_CAMERA_NEAR_MIN_M,
  RenderFoundation,
  computeAdaptiveCameraClip,
  computeLodState,
  computeZoomShadowPolicy,
  type ZoomShadowPolicy
} from '../engine/RenderFoundation'
import {
  DEFAULT_ANISOTROPY_CAP,
  applyTextureSamplingDiscipline,
  computeGpuResourceDelta,
  queryRendererMaxAnisotropy,
  resolveTargetAnisotropy
} from '../assets/AssetFoundation'
import { AssetRegistry, SharedTextureCache } from '../core/Assets'

describe('Layer 1 — RenderFoundation (Zoom-Adaptive Depth, CSM & Unified LOD)', () => {
  it('scales camera.near monotonically with distance while keeping camera.far = 9000m', () => {
    const windowClip = computeAdaptiveCameraClip(2.0, 'window')
    expect(windowClip.near).toBeGreaterThanOrEqual(RENDER_CAMERA_NEAR_MIN_M)
    expect(windowClip.near).toBeLessThanOrEqual(0.12)
    expect(windowClip.far).toBe(RENDER_CAMERA_FAR_M)

    const platformClip = computeAdaptiveCameraClip(12.0, 'platform')
    expect(platformClip.near).toBeGreaterThanOrEqual(0.12)
    expect(platformClip.near).toBeLessThanOrEqual(0.44)
    expect(platformClip.far).toBe(RENDER_CAMERA_FAR_M)

    const distances = [8, 18, 40, 65, 110, 150, 190, 260, 340, 420]
    let prevNear = 0
    for (const d of distances) {
      const clip = computeAdaptiveCameraClip(d, 'exterior')
      expect(clip.far).toBe(RENDER_CAMERA_FAR_M)
      expect(clip.near).toBeGreaterThanOrEqual(prevNear)
      expect(clip.near).toBeLessThanOrEqual(RENDER_CAMERA_NEAR_MAX_M)
      prevNear = clip.near
    }

    const midClip = computeAdaptiveCameraClip(65, 'exterior')
    expect(midClip.near).toBeCloseTo(0.45, 2)

    const farClip = computeAdaptiveCameraClip(190, 'exterior')
    expect(farClip.near).toBeGreaterThanOrEqual(1.5)
    expect(farClip.near).toBeLessThanOrEqual(2.0)
    expect(farClip.precisionGainVsBaseline).toBeGreaterThan(10)

    const horizonClip = computeAdaptiveCameraClip(340, 'exterior')
    expect(horizonClip.near).toBeGreaterThanOrEqual(2.4)
    expect(horizonClip.near).toBeLessThanOrEqual(RENDER_CAMERA_NEAR_MAX_M)
    expect(horizonClip.precisionGainVsBaseline).toBeGreaterThan(15)
  })

  it('produces strictly monotonic LodState fades and accurate distance bands', () => {
    const hero = computeLodState(18, 40, 'exterior')
    const mid = computeLodState(65, 44, 'exterior')
    const far = computeLodState(190, 44, 'exterior')
    const horizon = computeLodState(340, 46, 'exterior')

    expect(hero.band).toBe('hero')
    expect(mid.band).toBe('mid')
    expect(far.band).toBe('far')
    expect(horizon.band).toBe('horizon')

    const samples = [10, 25, 50, 75, 100, 135, 170, 210, 280, 360].map((d) =>
      computeLodState(d, 44, 'exterior')
    )
    for (let i = 1; i < samples.length; i++) {
      const prev = samples[i - 1]
      const cur = samples[i]
      expect(cur.wireFade).toBeLessThanOrEqual(prev.wireFade)
      expect(cur.trimDetailFade).toBeLessThanOrEqual(prev.trimDetailFade)
      expect(cur.foliageSoftness).toBeGreaterThanOrEqual(prev.foliageSoftness)
      expect(cur.aerialHazeBoost).toBeGreaterThanOrEqual(prev.aerialHazeBoost)
      expect(cur.wireFade).toBeGreaterThanOrEqual(0)
      expect(cur.wireFade).toBeLessThanOrEqual(1)
      expect(cur.foliageSoftness).toBeGreaterThanOrEqual(0)
      expect(cur.foliageSoftness).toBeLessThanOrEqual(1)
    }

    // Wires fade completely before far-zoom shimmer while staying crisp up close
    expect(hero.wireFade).toBe(1)
    expect(far.wireFade).toBe(0)
    expect(horizon.wireFade).toBe(0)
    expect(horizon.foliageSoftness).toBe(1)
    expect(horizon.aerialHazeBoost).toBe(1)
  })

  it('clamps zoom-adaptive CSM shadow policy cleanly up to 420m with ordered splits', () => {
    const windowPolicy = computeZoomShadowPolicy(5, 'window')
    expect(windowPolicy.splitsM).toEqual([...CSM_BASE_SPLITS_M])
    expect(windowPolicy.maxFarM).toBe(300)

    const closePolicy = computeZoomShadowPolicy(18, 'exterior')
    expect(closePolicy.maxFarM).toBe(300)
    expect(closePolicy.structureShadowBackM).toBeGreaterThanOrEqual(300)

    const farPolicy = computeZoomShadowPolicy(190, 'exterior')
    expect(farPolicy.maxFarM).toBeGreaterThan(340)
    expect(farPolicy.maxFarM).toBeLessThanOrEqual(CSM_ZOOM_MAX_FAR_M)
    expect(farPolicy.splitsM[0]).toBeLessThan(farPolicy.splitsM[1])
    expect(farPolicy.splitsM[1]).toBeLessThan(farPolicy.splitsM[2])

    const horizonPolicy = computeZoomShadowPolicy(340, 'exterior')
    expect(horizonPolicy.maxFarM).toBe(CSM_ZOOM_MAX_FAR_M)
    expect(horizonPolicy.farGroundingStrength).toBeGreaterThan(closePolicy.farGroundingStrength)

    const extremePolicy = computeZoomShadowPolicy(9999, 'exterior')
    expect(extremePolicy.maxFarM).toBe(CSM_ZOOM_MAX_FAR_M)
  })

  it('renders the far cascades less often from a window seat and keeps the base cadence outside the train', () => {
    expect(computeZoomShadowPolicy(5, 'window').cascadeUpdateEvery).toEqual([1, 4, 8])
    expect(computeZoomShadowPolicy(34, 'exterior').cascadeUpdateEvery).toEqual([1, 1, 2])
    expect(computeZoomShadowPolicy(12, 'platform').cascadeUpdateEvery).toEqual([1, 1, 2])
  })

  it('synchronizes camera clip planes, CSM shadow policy, and TSL uniforms via RenderFoundation', () => {
    const rf = new RenderFoundation()
    const cam = new THREE.PerspectiveCamera(44, 16 / 10, 0.14, 8000)
    let receivedPolicy: ZoomShadowPolicy | null = null

    rf.update({
      camera: cam,
      cameraDistanceM: 340,
      cameraMode: 'exterior',
      csmShadowNode: {
        applyZoomShadowPolicy: (p) => {
          receivedPolicy = p
        }
      }
    })

    expect(cam.near).toBeGreaterThan(2.4)
    expect(cam.far).toBe(RENDER_CAMERA_FAR_M)
    expect(receivedPolicy).not.toBeNull()
    expect(receivedPolicy!.maxFarM).toBe(CSM_ZOOM_MAX_FAR_M)
    expect(rf.uniforms.uWireFade.value).toBe(0)
    expect(rf.uniforms.uFoliageSoftness.value).toBe(1)
    expect(rf.uniforms.uAerialHazeBoost.value).toBe(1)

    const diag = rf.getDiagnostics()
    expect(diag.lodBand).toBe('horizon')
    expect(diag.cameraFarM).toBe(RENDER_CAMERA_FAR_M)
    expect(diag.shadowMaxFarM).toBe(CSM_ZOOM_MAX_FAR_M)
  })
})

describe('Layer 5 — AssetFoundation (Anisotropy Cap, Mipmaps & GPU Accounting)', () => {
  it('clamps renderer anisotropy cleanly to [1, 8] and handles missing/invalid values safely', () => {
    expect(DEFAULT_ANISOTROPY_CAP).toBe(8)
    expect(resolveTargetAnisotropy(16)).toBe(8)
    expect(resolveTargetAnisotropy(8)).toBe(8)
    expect(resolveTargetAnisotropy(4)).toBe(4)
    expect(resolveTargetAnisotropy(0)).toBe(1)
    expect(resolveTargetAnisotropy(-2)).toBe(1)
    expect(resolveTargetAnisotropy(Number.NaN)).toBe(1)

    expect(queryRendererMaxAnisotropy({ getMaxAnisotropy: () => 16 })).toBe(8)
    expect(queryRendererMaxAnisotropy({ getMaxAnisotropy: () => 4 })).toBe(4)
    expect(queryRendererMaxAnisotropy(null)).toBe(1)
  })

  it('enforces trilinear mipmaps and capped anisotropy across cached textures and GLB materials', async () => {
    const tex = new THREE.Texture()
    tex.generateMipmaps = false
    tex.minFilter = THREE.LinearFilter
    tex.anisotropy = 1

    applyTextureSamplingDiscipline(tex, {
      isColor: true,
      anisotropy: 16,
      wrapRepeat: true,
      repeatX: 2,
      repeatY: 3
    })

    expect(tex.colorSpace).toBe(THREE.SRGBColorSpace)
    expect(tex.generateMipmaps).toBe(true)
    expect(tex.minFilter).toBe(THREE.LinearMipmapLinearFilter)
    expect(tex.magFilter).toBe(THREE.LinearFilter)
    expect(tex.anisotropy).toBe(8)
    expect(tex.wrapS).toBe(THREE.RepeatWrapping)
    expect(tex.repeat.x).toBe(2)
    expect(tex.repeat.y).toBe(3)

    const cache = new SharedTextureCache(async () => new THREE.Texture(), 16)
    const loaded = await cache.getOrLoad('/textures/pbr/ashlar-stone_albedo.webp')
    expect(loaded.anisotropy).toBe(8)
    expect(loaded.generateMipmaps).toBe(true)
    expect(loaded.minFilter).toBe(THREE.LinearMipmapLinearFilter)
    expect(cache.getTexturePoolStats().targetAnisotropy).toBe(8)
    expect(cache.getTexturePoolStats().mipmapsEnforced).toBe(true)

    // Retroactive cap update propagates to resolved textures
    cache.setMaxAnisotropy(4)
    expect(loaded.anisotropy).toBe(4)
    expect(cache.getTargetAnisotropy()).toBe(4)

    const registry = new AssetRegistry(cache)
    expect(registry.getTargetAnisotropy()).toBe(4)
    expect(registry.getAssetLayerStats().texturePool.mipmapsEnforced).toBe(true)

    const deltaZero = computeGpuResourceDelta(
      { geometries: 120, textures: 54, timestampMs: 0 },
      { geometries: 120, textures: 54, timestampMs: 65000 }
    )
    expect(deltaZero.geoDelta).toBe(0)
    expect(deltaZero.texDelta).toBe(0)
    expect(deltaZero.isLeakFree).toBe(true)

    registry.dispose()
  })
})
