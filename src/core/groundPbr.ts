import * as THREE from 'three/webgpu'
import { float, mix, smoothstep, texture, vec2, vec3 } from 'three/tsl'
import { withAssetVersion } from './assetVersion'
import { tslFbm3 } from './tslNoise'

export const GROUND_PBR_SET_IDS = ['ballast', 'cess', 'ground'] as const
export type GroundPbrSetId = (typeof GROUND_PBR_SET_IDS)[number]

interface GroundPbrSpec {
  file: string
  tileM: number
  meanLinear: [number, number, number]
}

/** CC0 Poly Haven scans (see REFERENCES.md); tile size is the scan's real-world width. */
export const GROUND_PBR_SPECS: Record<GroundPbrSetId, GroundPbrSpec> = {
  ballast: { file: 'gray-rocks', tileM: 1.8, meanLinear: [0.197, 0.175, 0.1366] },
  cess: { file: 'gravel-ground', tileM: 3.0, meanLinear: [0.2978, 0.2362, 0.1512] },
  ground: { file: 'forest-ground', tileM: 2.0, meanLinear: [0.2934, 0.2497, 0.1215] }
}

export const BASIS_TRANSCODER_PATH = '/basis/'

export interface GroundPbrSet {
  id: GroundPbrSetId
  albedo: THREE.Texture
  normal: THREE.Texture
  roughness: THREE.Texture
}

export type GroundPbrLibrary = Record<GroundPbrSetId, GroundPbrSet>

let activeGroundPbr: GroundPbrLibrary | null = null

export function getLoadedGroundPbr(): GroundPbrLibrary | null {
  return activeGroundPbr
}

export function groundPbrUrls(id: GroundPbrSetId): { albedo: string; normal: string; roughness: string } {
  const f = GROUND_PBR_SPECS[id].file
  return {
    albedo: `/textures/ground/${f}_albedo.ktx2`,
    normal: `/textures/ground/${f}_normal.ktx2`,
    roughness: `/textures/ground/${f}_roughness.ktx2`
  }
}

/** Loads the KTX2 ground scans; the loader and Basis transcoder load lazily, outside the initial bundle. */
export async function loadGroundPbrLibrary(
  renderer: THREE.WebGPURenderer,
  anisotropy: number,
  options?: { workerLimit?: number }
): Promise<GroundPbrLibrary | null> {
  if (typeof window === 'undefined') return null
  try {
    const { KTX2Loader } = await import('three/examples/jsm/loaders/KTX2Loader.js')
    const workerLimit = Math.max(1, Math.floor(options?.workerLimit ?? 2))
    const configure = (tex: THREE.Texture, isColor: boolean): THREE.Texture => {
      tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
      tex.wrapS = THREE.RepeatWrapping
      tex.wrapT = THREE.RepeatWrapping
      tex.anisotropy = anisotropy
      tex.needsUpdate = true
      return tex
    }
    const loadSet = async (
      activeLoader: InstanceType<typeof KTX2Loader>,
      id: GroundPbrSetId,
      unpackRgba: boolean
    ): Promise<GroundPbrSet> => {
      const u = groundPbrUrls(id)
      const loadOne = async (url: string, isColor: boolean): Promise<THREE.Texture> => {
        const tex = (await activeLoader.loadAsync(withAssetVersion(url))) as THREE.Texture
        if (unpackRgba) {
          const mip0 = (tex as THREE.CompressedTexture).mipmaps?.[0]
          if (mip0?.data && mip0.width > 0 && mip0.height > 0) {
            const dataTex = new THREE.DataTexture(
              mip0.data,
              mip0.width,
              mip0.height,
              THREE.RGBAFormat,
              THREE.UnsignedByteType
            )
            dataTex.minFilter = THREE.LinearMipmapLinearFilter
            dataTex.magFilter = THREE.LinearFilter
            dataTex.generateMipmaps = true
            dataTex.flipY = false
            tex.dispose()
            return configure(dataTex, isColor)
          }
        }
        return configure(tex, isColor)
      }
      const [albedo, normal, roughness] = await Promise.all([
        loadOne(u.albedo, true),
        loadOne(u.normal, false),
        loadOne(u.roughness, false)
      ])
      return { id, albedo, normal, roughness }
    }

    // Load GPU-compressed ballast + cess first, dispose loader, then decode `ground` to RGBA8 sequentially
    // so only one KTX2Loader instance is active at a time (zero multiple-loader warnings, zero GPU readbacks).
    const loader = new KTX2Loader()
      .setWorkerLimit(workerLimit)
      .setTranscoderPath(BASIS_TRANSCODER_PATH)
      .detectSupport(renderer)
    const compressedSets = await Promise.all(
      (['ballast', 'cess'] as const).map((id) => loadSet(loader, id, false))
    )
    loader.dispose()

    const rgbaLoader = new KTX2Loader()
      .setWorkerLimit(1)
      .setTranscoderPath(BASIS_TRANSCODER_PATH)
      .detectSupport({ isWebGPURenderer: true, hasFeature: () => false } as unknown as THREE.WebGPURenderer)
    const groundSet = await loadSet(rgbaLoader, 'ground', true)
    rgbaLoader.dispose()

    activeGroundPbr = Object.fromEntries([...compressedSets, groundSet].map((s) => [s.id, s])) as GroundPbrLibrary
    return activeGroundPbr
  } catch (err) {
    console.warn('[GroundPBR] KTX2 ground scans failed to load:', err)
    return null
  }
}

const ROT_C = Math.cos(0.83)
const ROT_S = Math.sin(0.83)

/**
 * Two-sample anti-tiling: the second tap is rotated, rescaled and offset, and a low-frequency
 * noise picks between them so the tile grid never repeats visibly.
 */
function antiTileUvs(xz: any, tileM: number) {
  const uvA = xz.div(tileM)
  const uvB = vec2(
    uvA.x.mul(ROT_C).sub(uvA.y.mul(ROT_S)),
    uvA.x.mul(ROT_S).add(uvA.y.mul(ROT_C))
  )
    .mul(0.77)
    .add(vec2(0.37, 0.61))
  const pick = smoothstep(float(0.38), float(0.62), tslFbm3(xz.mul(0.09 / tileM)))
  return { uvA, uvB, pick }
}

export interface GroundSurfaceNodes {
  /** Linear albedo. */
  albedo: any
  /** Albedo divided by the scan's mean colour: carries the photo's local detail around 1.0. */
  detail: any
  /** Tangent-space normal for an XZ-planar mapping (x along +X, y along +Z). */
  normalTS: any
  roughness: any
}

export function groundSurfaceNodes(set: GroundPbrSet, xz: any): GroundSurfaceNodes {
  const spec = GROUND_PBR_SPECS[set.id]
  const { uvA, uvB, pick } = antiTileUvs(xz, spec.tileM)
  const albedo = mix(texture(set.albedo, uvA).rgb, texture(set.albedo, uvB).rgb, pick)
  // Rows are stored top-down (no flipY), so the OpenGL green axis points along -v.
  const nA = texture(set.normal, uvA).rgb.mul(2.0).sub(1.0).mul(vec3(1.0, -1.0, 1.0))
  const nBRaw = texture(set.normal, uvB).rgb.mul(2.0).sub(1.0).mul(vec3(1.0, -1.0, 1.0))
  const nB = vec3(
    nBRaw.x.mul(ROT_C).add(nBRaw.y.mul(ROT_S)),
    nBRaw.y.mul(ROT_C).sub(nBRaw.x.mul(ROT_S)),
    nBRaw.z
  )
  const nMix = mix(nA, nB, pick)
  const normalTS = vec3(nMix.x, nMix.y, nMix.z.max(0.05)).normalize()
  const roughness = mix(texture(set.roughness, uvA).r, texture(set.roughness, uvB).r, pick)
  const detail = albedo.div(vec3(...spec.meanLinear))
  return { albedo, detail, normalTS, roughness }
}

/** World normal for a tangent-space normal on XZ-planar mapping, around the geometric world normal. */
export function planarXzNormalWorld(normalTS: any, geomNormalWorld: any, strength: any): any {
  const t = vec3(1.0, 0.0, 0.0).sub(geomNormalWorld.mul(geomNormalWorld.x)).normalize()
  const b = t.cross(geomNormalWorld)
  const n = vec3(normalTS.x.mul(strength), normalTS.y.mul(strength), normalTS.z)
  return t.mul(n.x).add(b.mul(n.y)).add(geomNormalWorld.mul(n.z)).normalize()
}
