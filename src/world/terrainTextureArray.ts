import * as THREE from 'three/webgpu'
import { Fn, float, int, smoothstep, texture, vec3 } from 'three/tsl'
import type { PbrMaterialLibrary } from '../core/pbrLibrary'
import type { GroundPbrLibrary, GroundSurfaceNodes } from '../core/groundPbr'
import type { getProceduralTextureLibrary } from '../core/proceduralPbr'
import { buildHexTileCoords } from './surfaceShading'

export const TERRAIN_LAYER_GRANITE = 0
export const TERRAIN_LAYER_SNOW = 1
export const TERRAIN_LAYER_GROUND = 2
export const TERRAIN_LAYER_GRASS = 3
export const TERRAIN_ARRAY_LAYERS = 4
export const TERRAIN_ARRAY_SIZE = 1024

export interface TerrainPbrArrayPack {
  /** 4-layer sRGB RGBA8 DataArrayTexture: [0]=alpineGranite, [1]=snowSastrugi, [2]=forestGround, [3]=meadowGrass. */
  albedoArray: THREE.DataArrayTexture
  /** 4-layer linear RGBA8 DataArrayTexture: RGB=tangent normal, A=roughness. */
  normalRoughArray: THREE.DataArrayTexture
  hasGraniteAlbedo: boolean
  hasGraniteNormal: boolean
  hasSnowAlbedo: boolean
  hasSnowNormal: boolean
  hasGroundScan: boolean
  hasGrassScan: boolean
  dispose: () => void
}

type ScratchCtx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

function createScratchContext(size: number): ScratchCtx2D | null {
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(size, size)
    return c.getContext('2d', { willReadFrequently: true })
  }
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas')
    c.width = size
    c.height = size
    return c.getContext('2d', { willReadFrequently: true })
  }
  return null
}

/** Seamless tileable bilinear resample from RGBA8 source buffer into target `size x size`. */
export function resampleRgbaPeriodic(
  src: Uint8Array | Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstSize: number
): Uint8Array {
  if (srcW === dstSize && srcH === dstSize && src.byteLength >= dstSize * dstSize * 4) {
    return src instanceof Uint8Array
      ? src.subarray(0, dstSize * dstSize * 4)
      : new Uint8Array(src.buffer, src.byteOffset, dstSize * dstSize * 4)
  }
  const out = new Uint8Array(dstSize * dstSize * 4)
  const sxScale = srcW / dstSize
  const syScale = srcH / dstSize
  let ptr = 0
  for (let y = 0; y < dstSize; y++) {
    const fy = (y + 0.5) * syScale - 0.5
    const y0 = ((Math.floor(fy) % srcH) + srcH) % srcH
    const y1 = (y0 + 1) % srcH
    const wy = fy - Math.floor(fy)
    const wy0 = 1 - wy
    const row0 = y0 * srcW
    const row1 = y1 * srcW
    for (let x = 0; x < dstSize; x++) {
      const fx = (x + 0.5) * sxScale - 0.5
      const x0 = ((Math.floor(fx) % srcW) + srcW) % srcW
      const x1 = (x0 + 1) % srcW
      const wx = fx - Math.floor(fx)
      const wx0 = 1 - wx

      const i00 = (row0 + x0) * 4
      const i10 = (row0 + x1) * 4
      const i01 = (row1 + x0) * 4
      const i11 = (row1 + x1) * 4

      const w00 = wx0 * wy0
      const w10 = wx * wy0
      const w01 = wx0 * wy
      const w11 = wx * wy

      out[ptr++] = Math.round(src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11)
      out[ptr++] = Math.round(src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11)
      out[ptr++] = Math.round(src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11)
      out[ptr++] = Math.round(src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11)
    }
  }
  return out
}

function extractTextureRgba(
  tex: THREE.Texture | null | undefined,
  size: number,
  scratchCtx: ScratchCtx2D | null
): Uint8Array | null {
  if (!tex) return null
  const decoded = (tex.userData as { rgbaPixels?: { data: Uint8Array; width: number; height: number } } | undefined)
    ?.rgbaPixels
  if (decoded?.data && decoded.width > 0 && decoded.height > 0 && decoded.data.byteLength >= decoded.width * decoded.height * 4) {
    return resampleRgbaPeriodic(decoded.data, decoded.width, decoded.height, size)
  }
  const img = tex.image as
    | { data?: ArrayBufferView; width?: number; height?: number }
    | CanvasImageSource
    | null
    | undefined
  if (!img) return null

  if ('data' in img && img.data && typeof img.width === 'number' && typeof img.height === 'number' && img.width > 0 && img.height > 0) {
    const view =
      img.data instanceof Uint8Array || img.data instanceof Uint8ClampedArray
        ? img.data
        : new Uint8Array(img.data.buffer, img.data.byteOffset, img.data.byteLength)
    if (view.byteLength >= img.width * img.height * 4) {
      return resampleRgbaPeriodic(view, img.width, img.height, size)
    }
  }

  if (scratchCtx) {
    try {
      scratchCtx.clearRect(0, 0, size, size)
      scratchCtx.drawImage(img as CanvasImageSource, 0, 0, size, size)
      const imgData = scratchCtx.getImageData(0, 0, size, size).data
      return new Uint8Array(imgData.buffer, imgData.byteOffset, imgData.byteLength)
    } catch {
      return null
    }
  }
  return null
}

function fillLayerSolid(
  dst: Uint8Array,
  layer: number,
  layerBytes: number,
  rgba: readonly [number, number, number, number]
): void {
  const start = layer * layerBytes
  const end = start + layerBytes
  for (let i = start; i < end; i += 4) {
    dst[i] = rgba[0]
    dst[i + 1] = rgba[1]
    dst[i + 2] = rgba[2]
    dst[i + 3] = rgba[3]
  }
}

function copyRgbLayer(
  dst: Uint8Array,
  layer: number,
  layerBytes: number,
  src: Uint8Array
): void {
  const start = layer * layerBytes
  for (let i = 0; i < layerBytes; i += 4) {
    dst[start + i] = src[i]
    dst[start + i + 1] = src[i + 1]
    dst[start + i + 2] = src[i + 2]
    dst[start + i + 3] = 255
  }
}

function packNormalRoughLayer(
  dst: Uint8Array,
  layer: number,
  layerBytes: number,
  normalSrc: Uint8Array | null,
  roughSrc: Uint8Array | null,
  fallbackRoughByte: number
): void {
  const start = layer * layerBytes
  for (let i = 0; i < layerBytes; i += 4) {
    dst[start + i] = normalSrc ? normalSrc[i] : 128
    dst[start + i + 1] = normalSrc ? normalSrc[i + 1] : 128
    dst[start + i + 2] = normalSrc ? normalSrc[i + 2] : 255
    dst[start + i + 3] = roughSrc ? roughSrc[i] : fallbackRoughByte
  }
}

function configureArrayTexture(
  data: Uint8Array,
  size: number,
  name: string,
  isColor: boolean,
  anisotropy: number
): THREE.DataArrayTexture {
  const tex = new THREE.DataArrayTexture(data, size, size, TERRAIN_ARRAY_LAYERS)
  tex.name = name
  tex.format = THREE.RGBAFormat
  tex.type = THREE.UnsignedByteType
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.flipY = false
  tex.anisotropy = Math.max(1, anisotropy)
  tex.needsUpdate = true
  return tex
}

/**
 * Packs all 7 terrain PBR maps (granite albedo/normal, snow albedo/normal, forest-ground albedo/normal/roughness)
 * into TWO dedicated 2D DataArrayTextures (1 sRGB albedo array + 1 linear normal+roughness array),
 * reclaiming 5 WebGPU fragment texture slots (`15/16 -> 10/16`) with zero extra static files.
 */
export function buildTerrainPbrArrays(opts: {
  webp: PbrMaterialLibrary | null
  pbr: ReturnType<typeof getProceduralTextureLibrary> | null
  groundScans: GroundPbrLibrary | null
  anisotropy?: number
  size?: number
}): TerrainPbrArrayPack {
  const { webp, pbr, groundScans } = opts
  const size = opts.size ?? TERRAIN_ARRAY_SIZE
  const anisotropy =
    opts.anisotropy ??
    webp?.alpineGranite.albedo.anisotropy ??
    groundScans?.ground.albedo.anisotropy ??
    8

  const layerBytes = size * size * 4
  const albedoData = new Uint8Array(layerBytes * TERRAIN_ARRAY_LAYERS)
  const normalRoughData = new Uint8Array(layerBytes * TERRAIN_ARRAY_LAYERS)
  const scratchCtx = createScratchContext(size)

  const graniteAlbedoTex = webp?.alpineGranite.albedo ?? null
  const graniteNormalTex = webp?.alpineGranite.normal ?? null
  const graniteRoughTex = webp?.alpineGranite.roughness ?? null
  const snowAlbedoTex = webp?.snowSastrugi.albedo ?? pbr?.snowMicro.albedo ?? null
  const snowNormalTex = webp?.snowSastrugi.normal ?? pbr?.snowMicro.normal ?? null
  const snowRoughTex = webp?.snowSastrugi.roughness ?? pbr?.snowMicro.roughness ?? null
  const groundAlbedoTex = groundScans?.ground.albedo ?? null
  const groundNormalTex = groundScans?.ground.normal ?? null
  const groundRoughTex = groundScans?.ground.roughness ?? null
  const grassAlbedoTex = groundScans?.grass.albedo ?? null
  const grassNormalTex = groundScans?.grass.normal ?? null
  const grassRoughTex = groundScans?.grass.roughness ?? null

  const graniteAlbedoPx = extractTextureRgba(graniteAlbedoTex, size, scratchCtx)
  const snowAlbedoPx = extractTextureRgba(snowAlbedoTex, size, scratchCtx)
  const groundAlbedoPx = extractTextureRgba(groundAlbedoTex, size, scratchCtx)
  const grassAlbedoPx = extractTextureRgba(grassAlbedoTex, size, scratchCtx)

  if (graniteAlbedoPx) copyRgbLayer(albedoData, TERRAIN_LAYER_GRANITE, layerBytes, graniteAlbedoPx)
  else fillLayerSolid(albedoData, TERRAIN_LAYER_GRANITE, layerBytes, [120, 128, 138, 255])

  if (snowAlbedoPx) copyRgbLayer(albedoData, TERRAIN_LAYER_SNOW, layerBytes, snowAlbedoPx)
  else fillLayerSolid(albedoData, TERRAIN_LAYER_SNOW, layerBytes, [238, 244, 250, 255])

  if (groundAlbedoPx) copyRgbLayer(albedoData, TERRAIN_LAYER_GROUND, layerBytes, groundAlbedoPx)
  else fillLayerSolid(albedoData, TERRAIN_LAYER_GROUND, layerBytes, [147, 136, 98, 255])

  if (grassAlbedoPx) copyRgbLayer(albedoData, TERRAIN_LAYER_GRASS, layerBytes, grassAlbedoPx)
  else fillLayerSolid(albedoData, TERRAIN_LAYER_GRASS, layerBytes, [98, 118, 62, 255])

  const graniteNormalPx = extractTextureRgba(graniteNormalTex, size, scratchCtx)
  const graniteRoughPx = extractTextureRgba(graniteRoughTex, size, scratchCtx)
  const snowNormalPx = extractTextureRgba(snowNormalTex, size, scratchCtx)
  const snowRoughPx = extractTextureRgba(snowRoughTex, size, scratchCtx)
  const groundNormalPx = extractTextureRgba(groundNormalTex, size, scratchCtx)
  const groundRoughPx = extractTextureRgba(groundRoughTex, size, scratchCtx)
  const grassNormalPx = extractTextureRgba(grassNormalTex, size, scratchCtx)
  const grassRoughPx = extractTextureRgba(grassRoughTex, size, scratchCtx)

  packNormalRoughLayer(normalRoughData, TERRAIN_LAYER_GRANITE, layerBytes, graniteNormalPx, graniteRoughPx, 204)
  packNormalRoughLayer(normalRoughData, TERRAIN_LAYER_SNOW, layerBytes, snowNormalPx, snowRoughPx, 192)
  packNormalRoughLayer(normalRoughData, TERRAIN_LAYER_GROUND, layerBytes, groundNormalPx, groundRoughPx, 218)
  packNormalRoughLayer(normalRoughData, TERRAIN_LAYER_GRASS, layerBytes, grassNormalPx, grassRoughPx, 224)

  const albedoArray = configureArrayTexture(albedoData, size, 'TerrainPbrAlbedoArray', true, anisotropy)
  const normalRoughArray = configureArrayTexture(normalRoughData, size, 'TerrainPbrNormalRoughArray', false, anisotropy)

  return {
    albedoArray,
    normalRoughArray,
    hasGraniteAlbedo: graniteAlbedoPx !== null,
    hasGraniteNormal: graniteNormalPx !== null,
    hasSnowAlbedo: snowAlbedoPx !== null,
    hasSnowNormal: snowNormalPx !== null,
    hasGroundScan: groundAlbedoPx !== null && groundNormalPx !== null,
    hasGrassScan: grassAlbedoPx !== null && grassNormalPx !== null,
    dispose: () => {
      albedoArray.dispose()
      normalRoughArray.dispose()
    }
  }
}

/**
 * TextureArray 3-tap hex-lattice stochastic sampler (replaces legacy 2-tap fixed-angle anti-tiling).
 * Samples albedo from `albedoArray[layer]` and tangent-space normal (RGB) + roughness (A) from
 * `normalRoughArray[layer]` with explicit gradients preserving 16x anisotropy and zero tiling grids.
 */
export function groundSurfaceArrayNodes(
  albedoArray: THREE.DataArrayTexture,
  normalRoughArray: THREE.DataArrayTexture,
  layer: number,
  tileM: number,
  meanLinear: readonly [number, number, number],
  xz: any
): GroundSurfaceNodes {
  const layerNode = int(layer)

  const albedo = Fn(() => {
    const h = buildHexTileCoords(xz.div(tileM))
    const a1 = texture(albedoArray, h.uv1).depth(layerNode).grad(h.gx, h.gy).rgb.toVar()
    const a2 = texture(albedoArray, h.uv2).depth(layerNode).grad(h.gx, h.gy).rgb.toVar()
    const a3 = texture(albedoArray, h.uv3).depth(layerNode).grad(h.gx, h.gy).rgb.toVar()
    return a1.mul(h.w1).add(a2.mul(h.w2)).add(a3.mul(h.w3))
  })()

  const nrCombined = Fn(() => {
    const h = buildHexTileCoords(xz.div(tileM))
    const n1 = texture(normalRoughArray, h.uv1).depth(layerNode).grad(h.gx, h.gy).toVar()
    const n2 = texture(normalRoughArray, h.uv2).depth(layerNode).grad(h.gx, h.gy).toVar()
    const n3 = texture(normalRoughArray, h.uv3).depth(layerNode).grad(h.gx, h.gy).toVar()
    return n1.mul(h.w1).add(n2.mul(h.w2)).add(n3.mul(h.w3))
  })()

  // Rows are stored top-down (flipY = false), so the OpenGL green axis points along -v.
  const nUnpacked = nrCombined.rgb.mul(2.0).sub(1.0).mul(vec3(1.0, -1.0, 1.0))
  const normalTS = vec3(nUnpacked.x, nUnpacked.y, nUnpacked.z.max(0.05)).normalize()
  const roughness = nrCombined.a
  const detail = albedo.div(vec3(meanLinear[0], meanLinear[1], meanLinear[2]))

  return { albedo, detail, normalTS, roughness }
}

/**
 * Branchless height-modulated terrain splat weight (replaces soft linear fades).
 * Compares `overlayHeight` against `baseHeight` around `blend` so rock/gravel peeks sharply
 * between grass blades, soil settles naturally in hollows/crevices, and snow catches raised
 * drifts/ridges first while leaving fractured crags crisp.
 * Uses flat `.toVar()` math so iOS JSC `Node.build()` depth stays O(1).
 */
export function buildHeightBlendMask(
  baseHeight: any,
  overlayHeight: any,
  blend: any,
  depth = 0.16
): any {
  const b = blend.clamp(0.0, 1.0).toVar()
  const t = b.mul(2.0).add(overlayHeight.sub(baseHeight).mul(0.85)).sub(0.5).toVar()
  const raw = smoothstep(float(0.5 - depth), float(0.5 + depth), t).toVar()
  return raw
    .mul(smoothstep(float(0.0), float(0.06), b))
    .max(smoothstep(float(0.94), float(1.0), b))
    .clamp(0.0, 1.0)
}
