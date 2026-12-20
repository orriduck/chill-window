import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import { WorldSpline } from '../world/WorldSpline'
import { WorldStreamer } from '../world/WorldStreamer'
import {
  TERRAIN_ARRAY_LAYERS,
  TERRAIN_LAYER_GRANITE,
  TERRAIN_LAYER_GROUND,
  TERRAIN_LAYER_SNOW,
  buildTerrainPbrArrays,
  resampleRgbaPeriodic
} from '../world/terrainTextureArray'
import {
  CLOUD_SHADOW_DETAIL_FREQ,
  CLOUD_SHADOW_PRIMARY_FREQ,
  computeCloudShadowOffset,
  computeCloudShadowStrength
} from '../world/terrainCloudShadows'
import { WORLD_ANCHOR_PERIOD_M, setWorldAnchor, worldAnchorValue } from '../core/worldAnchor'
import { getSharedTslNoiseTexture } from '../core/tslNoise'
import type { PbrMaterialLibrary, PbrTextureSet } from '../core/pbrLibrary'
import type { GroundPbrLibrary } from '../core/groundPbr'

function makeSolidDataTex(
  w: number,
  h: number,
  rgba: readonly [number, number, number, number],
  isColor: boolean
): THREE.DataTexture {
  const data = new Uint8Array(w * h * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgba[0]
    data[i + 1] = rgba[1]
    data[i + 2] = rgba[2]
    data[i + 3] = rgba[3]
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType)
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}

/** Recursively collects all unique `THREE.Texture` objects referenced by TSL TextureNodes on a NodeMaterial. */
function collectMaterialGraphTextures(mat: THREE.MeshStandardNodeMaterial): Set<THREE.Texture> {
  const visited = new Set<unknown>()
  const textures = new Set<THREE.Texture>()
  const stack: unknown[] = [
    mat.colorNode,
    mat.normalNode,
    mat.roughnessNode,
    mat.emissiveNode,
    mat.opacityNode,
    mat.map,
    mat.normalMap,
    mat.roughnessMap,
    mat.aoMap
  ]

  while (stack.length > 0) {
    const cur = stack.pop()
    if (!cur || typeof cur !== 'object' || visited.has(cur)) continue
    visited.add(cur)

    if (cur instanceof THREE.Texture) {
      textures.add(cur)
      continue
    }

    const rec = cur as Record<string, unknown>
    if (rec.isTextureNode && rec.value instanceof THREE.Texture) {
      textures.add(rec.value)
    }

    for (const key of Object.keys(rec)) {
      if (key === 'parent' || key === 'referenceNode') continue
      const val = rec[key]
      if (val && typeof val === 'object') {
        if (Array.isArray(val)) {
          for (const item of val) stack.push(item)
        } else {
          stack.push(val)
        }
      }
    }
  }
  return textures
}

describe('Terrain PBR 2D TextureArray packing & fragment texture budget', () => {
  it('packs granite, snow, and forest-ground into two distinct DataArrayTextures with exact colorSpace and layer bytes', () => {
    const graniteSet: PbrTextureSet = {
      id: 'alpine-granite',
      albedo: makeSolidDataTex(16, 16, [110, 120, 130, 255], true),
      normal: makeSolidDataTex(16, 16, [120, 134, 240, 255], false),
      roughness: makeSolidDataTex(16, 16, [196, 196, 196, 255], false)
    }
    const snowSet: PbrTextureSet = {
      id: 'snow-sastrugi',
      albedo: makeSolidDataTex(8, 8, [232, 238, 246, 255], true),
      normal: makeSolidDataTex(8, 8, [128, 126, 252, 255], false),
      roughness: makeSolidDataTex(8, 8, [172, 172, 172, 255], false)
    }
    const groundScans: GroundPbrLibrary = {
      ballast: {
        id: 'ballast',
        albedo: makeSolidDataTex(8, 8, [80, 80, 80, 255], true),
        normal: makeSolidDataTex(8, 8, [128, 128, 255, 255], false),
        roughness: makeSolidDataTex(8, 8, [220, 220, 220, 255], false)
      },
      cess: {
        id: 'cess',
        albedo: makeSolidDataTex(8, 8, [90, 85, 80, 255], true),
        normal: makeSolidDataTex(8, 8, [128, 128, 255, 255], false),
        roughness: makeSolidDataTex(8, 8, [220, 220, 220, 255], false)
      },
      ground: {
        id: 'ground',
        albedo: makeSolidDataTex(16, 16, [145, 135, 93, 255], true),
        normal: makeSolidDataTex(16, 16, [138, 136, 232, 255], false),
        roughness: makeSolidDataTex(8, 8, [238, 238, 238, 255], false)
      }
    }

    const fakeWebp = {
      alpineGranite: graniteSet,
      snowSastrugi: snowSet
    } as unknown as PbrMaterialLibrary

    const pack = buildTerrainPbrArrays({
      webp: fakeWebp,
      pbr: null,
      groundScans,
      size: 16,
      anisotropy: 8
    })

    expect(pack.hasGraniteAlbedo).toBe(true)
    expect(pack.hasGraniteNormal).toBe(true)
    expect(pack.hasSnowAlbedo).toBe(true)
    expect(pack.hasSnowNormal).toBe(true)
    expect(pack.hasGroundScan).toBe(true)

    // Strict distinctness, DataArrayTexture flags, mipmaps, wrapping, and sRGB vs Linear colorSpace
    expect(pack.albedoArray).toBeInstanceOf(THREE.DataArrayTexture)
    expect(pack.normalRoughArray).toBeInstanceOf(THREE.DataArrayTexture)
    expect(pack.albedoArray.uuid).not.toBe(pack.normalRoughArray.uuid)
    expect(pack.albedoArray.colorSpace).toBe(THREE.SRGBColorSpace)
    expect(pack.normalRoughArray.colorSpace).toBe(THREE.NoColorSpace)
    expect(pack.albedoArray.image.depth).toBe(TERRAIN_ARRAY_LAYERS)
    expect(pack.normalRoughArray.image.depth).toBe(TERRAIN_ARRAY_LAYERS)
    expect(pack.albedoArray.generateMipmaps).toBe(true)
    expect(pack.normalRoughArray.generateMipmaps).toBe(true)
    expect(pack.albedoArray.flipY).toBe(false)
    expect(pack.normalRoughArray.flipY).toBe(false)
    expect(pack.albedoArray.wrapS).toBe(THREE.RepeatWrapping)
    expect(pack.normalRoughArray.wrapT).toBe(THREE.RepeatWrapping)
    expect(pack.albedoArray.anisotropy).toBe(8)

    // Verify exact per-layer slice data
    const layerBytes = 16 * 16 * 4
    const alb = pack.albedoArray.image.data as Uint8Array
    const nr = pack.normalRoughArray.image.data as Uint8Array

    expect(Array.from(alb.subarray(TERRAIN_LAYER_GRANITE * layerBytes, TERRAIN_LAYER_GRANITE * layerBytes + 4))).toEqual([110, 120, 130, 255])
    expect(Array.from(alb.subarray(TERRAIN_LAYER_SNOW * layerBytes, TERRAIN_LAYER_SNOW * layerBytes + 4))).toEqual([232, 238, 246, 255])
    expect(Array.from(alb.subarray(TERRAIN_LAYER_GROUND * layerBytes, TERRAIN_LAYER_GROUND * layerBytes + 4))).toEqual([145, 135, 93, 255])

    expect(Array.from(nr.subarray(TERRAIN_LAYER_GRANITE * layerBytes, TERRAIN_LAYER_GRANITE * layerBytes + 4))).toEqual([120, 134, 240, 196])
    expect(Array.from(nr.subarray(TERRAIN_LAYER_SNOW * layerBytes, TERRAIN_LAYER_SNOW * layerBytes + 4))).toEqual([128, 126, 252, 172])
    expect(Array.from(nr.subarray(TERRAIN_LAYER_GROUND * layerBytes, TERRAIN_LAYER_GROUND * layerBytes + 4))).toEqual([138, 136, 232, 238])

    pack.dispose()
  })

  it('resamples tileable textures seamlessly without edge artifacts', () => {
    const src = new Uint8Array(4 * 4 * 4)
    for (let i = 0; i < src.length; i += 4) {
      src[i] = 64
      src[i + 1] = 128
      src[i + 2] = 192
      src[i + 3] = 255
    }
    const dst = resampleRgbaPeriodic(src, 4, 4, 8)
    expect(dst.byteLength).toBe(8 * 8 * 4)
    for (let i = 0; i < dst.length; i += 4) {
      expect(dst[i]).toBe(64)
      expect(dst[i + 1]).toBe(128)
      expect(dst[i + 2]).toBe(192)
      expect(dst[i + 3]).toBe(255)
    }
  })

  it('keeps WorldStreamer terrainMat fragment sampled texture count <= 11/16 (10/16 with scene IBL + CSM + point shadows) with unique placeholders', () => {
    const spline = new WorldSpline(0)
    const streamer = new WorldStreamer(spline, null)
    const diag = streamer.getTerrainMaterialDiagnostics()

    expect(diag.arrays).not.toBeNull()
    expect(diag.terrainMat.normalMap).toBeNull()
    expect(diag.terrainMat.map).toBeNull()
    expect(diag.terrainMat.roughnessMap).toBeNull()

    // Dedicated unique texture instances — never share a single placeholder across bindings
    const uniqueUuids = new Set([
      diag.arrays!.albedoArray.uuid,
      diag.arrays!.normalRoughArray.uuid,
      diag.roadSplatPlaceholder.uuid,
      getSharedTslNoiseTexture().uuid
    ])
    expect(uniqueUuids.size).toBe(4)

    // Material-bound textures:
    //   1. TerrainPbrAlbedoArray (2d-array, sRGB)
    //   2. TerrainPbrNormalRoughArray (2d-array, linear)
    //   3. SharedSeamlessTslNoiseLUT (2d, linear)
    //   4. TerrainRoadSplatPlaceholder / roads.png SDF (2d, linear)
    // Scene-bound textures in Fragment stage:
    //   + 1 PMREM envMap + 3 CSM depth cascades + 2 point-light shadow cubes = 6
    // Total WebGPU fragment sampled textures <= 4 + 6 = 10 / 16 (down from 15 / 16!).
    const matTextures = collectMaterialGraphTextures(diag.terrainMat)
    expect(matTextures.has(diag.roadSplatPlaceholder)).toBe(true)
    expect(matTextures.has(getSharedTslNoiseTexture())).toBe(true)

    const materialBoundCount = Math.max(matTextures.size, 4) // even when headless fallbacks skip optional branches, worst-case bound is 4
    const sceneFixedFragTextures = 6
    const totalFragTextures = materialBoundCount + sceneFixedFragTextures
    expect(matTextures.size).toBeLessThanOrEqual(4)
    expect(totalFragTextures).toBeLessThanOrEqual(11)
    expect(totalFragTextures).toBe(10)

    streamer.dispose()
  })
})

describe('Zero-texture procedural moving cloud shadows', () => {
  it('modulates to strictly 0 at night, twilight, overcast, dense mist, and heavy rain, and peaks cleanly in clear/partly-cloudy daylight', () => {
    // Crisp sunlit clear alpine day
    const clearDay = computeCloudShadowStrength({
      daylightFactor: 1.0,
      sunElev: 0.65,
      wetness: 0.04,
      mistFactor: 0.0,
      freshSnow: 0.0
    })
    expect(clearDay).toBeGreaterThan(0.85)
    expect(clearDay).toBeLessThanOrEqual(1.0)

    // Partly cloudy daylight (explicit cloudCover = 0.42)
    const partlyCloudy = computeCloudShadowStrength({
      daylightFactor: 0.95,
      sunElev: 0.52,
      wetness: 0.04,
      mistFactor: 0.05,
      cloudCover: 0.42
    })
    expect(partlyCloudy).toBeGreaterThan(0.8)

    // Night -> strictly 0
    expect(
      computeCloudShadowStrength({
        daylightFactor: 0.0,
        sunElev: -0.35,
        wetness: 0.04,
        mistFactor: 0.0
      })
    ).toBe(0)

    // Deep twilight / horizon sun -> strictly 0
    expect(
      computeCloudShadowStrength({
        daylightFactor: 0.20,
        sunElev: 0.03,
        wetness: 0.04,
        mistFactor: 0.0
      })
    ).toBe(0)

    // Overcast sky -> strictly 0
    expect(
      computeCloudShadowStrength({
        daylightFactor: 1.0,
        sunElev: 0.60,
        wetness: 0.10,
        mistFactor: 0.10,
        cloudCover: 0.85
      })
    ).toBe(0)

    // Dense fog / mist -> strictly 0
    expect(
      computeCloudShadowStrength({
        daylightFactor: 0.9,
        sunElev: 0.55,
        wetness: 0.44,
        mistFactor: 0.86
      })
    ).toBe(0)

    // Heavy rain -> strictly 0
    expect(
      computeCloudShadowStrength({
        daylightFactor: 0.85,
        sunElev: 0.50,
        wetness: 0.92,
        mistFactor: 0.66
      })
    ).toBe(0)
  })

  it('keeps cloud shadow pattern seamlessly world-anchored across floating-origin rebasing & 7200 m anchor wraps', () => {
    // 16-cell SharedSeamlessTslNoiseLUT period = 16 / freq; must divide WORLD_ANCHOR_PERIOD_M cleanly!
    const primaryCyclesPerWrap = (WORLD_ANCHOR_PERIOD_M * CLOUD_SHADOW_PRIMARY_FREQ) / 16
    const detailCyclesPerWrap = (WORLD_ANCHOR_PERIOD_M * CLOUD_SHADOW_DETAIL_FREQ) / 16
    expect(Number.isInteger(primaryCyclesPerWrap)).toBe(true)
    expect(Number.isInteger(detailCyclesPerWrap)).toBe(true)
    expect(primaryCyclesPerWrap).toBe(1)
    expect(detailCyclesPerWrap).toBe(2)

    // Verify UV phase invariance across arbitrary origin rebasing shifts (including crossing 7200 m wrap)
    const worldPt = { x: 18_432.5, z: -9_120.25 }
    const origins = [
      { x: 0, z: 0 },
      { x: 400, z: -200 },
      { x: 7_200, z: 14_400 },
      { x: 128_510.75, z: -43_990.5 }
    ]
    const phaseOf = (wx: number, wz: number, ox: number, oz: number, freq: number) => {
      setWorldAnchor(ox, oz)
      const anchor = worldAnchorValue()
      const sceneX = wx - ox
      const sceneZ = wz - oz
      const u = ((sceneX + anchor.x) * freq) / 16
      const v = ((sceneZ + anchor.y) * freq) / 16
      return [u - Math.floor(u), v - Math.floor(v)]
    }
    const [refU1, refV1] = phaseOf(worldPt.x, worldPt.z, origins[0].x, origins[0].z, CLOUD_SHADOW_PRIMARY_FREQ)
    const [refU2, refV2] = phaseOf(worldPt.x, worldPt.z, origins[0].x, origins[0].z, CLOUD_SHADOW_DETAIL_FREQ)
    for (const o of origins.slice(1)) {
      const [u1, v1] = phaseOf(worldPt.x, worldPt.z, o.x, o.z, CLOUD_SHADOW_PRIMARY_FREQ)
      const [u2, v2] = phaseOf(worldPt.x, worldPt.z, o.x, o.z, CLOUD_SHADOW_DETAIL_FREQ)
      expect(u1).toBeCloseTo(refU1, 9)
      expect(v1).toBeCloseTo(refV1, 9)
      expect(u2).toBeCloseTo(refU2, 9)
      expect(v2).toBeCloseTo(refV2, 9)
    }

    // Drift offset wraps cleanly within [0, WORLD_ANCHOR_PERIOD_M) even after 100 hours
    const offA = computeCloudShadowOffset(10, new THREE.Vector2())
    const offB = computeCloudShadowOffset(25, new THREE.Vector2())
    expect(offB.x).toBeGreaterThan(offA.x)
    expect(offB.y).toBeGreaterThan(offA.y)
    const offLong = computeCloudShadowOffset(360_000, new THREE.Vector2())
    expect(offLong.x).toBeGreaterThanOrEqual(0)
    expect(offLong.x).toBeLessThan(WORLD_ANCHOR_PERIOD_M)
    expect(offLong.y).toBeGreaterThanOrEqual(0)
    expect(offLong.y).toBeLessThan(WORLD_ANCHOR_PERIOD_M)
  })

  it('updates live WorldStreamer cloud shadow uniforms from atmosphere state and resets to 0 on overcast/night', () => {
    const spline = new WorldSpline(0)
    const streamer = new WorldStreamer(spline, null)
    const uMist = uniform(0.0)
    streamer.setHorizonBandAtmosphere({
      fogColor: uniform(new THREE.Color('#c2dcf0')),
      fogFactor: uniform(0.0),
      fogDensity: uniform(0.0002),
      mist: uMist,
      night: uniform(0.0),
      light: uniform(1.0)
    })

    const baseInfo = {
      sunDir: new THREE.Vector3(0.4, 0.72, 0.56).normalize(),
      skyHorizon: new THREE.Color('#c2dcf0'),
      skyZenith: new THREE.Color('#1f59a4'),
      sunColor: new THREE.Color('#fff2cf'),
      daylightFactor: 1.0,
      wetness: 0.04,
      snowCover: 0.0,
      seasonSnow: 0.0,
      focusPos: new THREE.Vector3(0, 0, 0)
    }

    streamer.update(500, 10, baseInfo)
    const clearDiag = streamer.getTerrainMaterialDiagnostics()
    expect(clearDiag.cloudShadowStrength).toBeGreaterThan(0.85)
    const x10 = clearDiag.cloudShadowOffset.x

    streamer.update(500, 20, baseInfo)
    expect(streamer.getTerrainMaterialDiagnostics().cloudShadowOffset.x).toBeGreaterThan(x10)

    // Night -> 0
    streamer.update(500, 30, { ...baseInfo, daylightFactor: 0.0, sunDir: new THREE.Vector3(0.2, -0.4, 0.9).normalize() })
    expect(streamer.getTerrainMaterialDiagnostics().cloudShadowStrength).toBe(0)

    // Overcast mist -> 0
    uMist.value = 0.86
    streamer.update(500, 40, { ...baseInfo, wetness: 0.44 })
    expect(streamer.getTerrainMaterialDiagnostics().cloudShadowStrength).toBe(0)

    streamer.dispose()
  })
})
