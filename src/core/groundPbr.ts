import * as THREE from 'three/webgpu'
import { Fn, abs, float, mix, step, texture, vec3 } from 'three/tsl'
import { withAssetVersion } from './assetVersion'
import { BASIS_TRANSCODER_PATH, configureKtx2Loader, loadKtx2RgbaPixels, loadKtx2Texture } from './ktx2Loader'
import { buildHexTileCoords } from '../world/surfaceShading'

export const GROUND_PBR_SET_IDS = ['ballast', 'cess', 'ground', 'asphalt', 'grass'] as const
export type GroundPbrSetId = (typeof GROUND_PBR_SET_IDS)[number]

interface GroundPbrSpec {
  file: string
  tileM: number
  meanLinear: [number, number, number]
}

/** CC0 Poly Haven & ambientCG real-world scans (see REFERENCES.md); tileM is the scan's physical width. */
export const GROUND_PBR_SPECS: Record<GroundPbrSetId, GroundPbrSpec> = {
  ballast: { file: 'gray-rocks', tileM: 0.6, meanLinear: [0.197, 0.175, 0.1366] },
  cess: { file: 'gravel-ground', tileM: 3.0, meanLinear: [0.2978, 0.2362, 0.1512] },
  ground: { file: 'forest-ground', tileM: 2.0, meanLinear: [0.2934, 0.2497, 0.1215] },
  asphalt: { file: 'road-asphalt', tileM: 2.0, meanLinear: [0.0579, 0.0462, 0.0369] },
  grass: { file: 'meadow-grass', tileM: 2.4, meanLinear: [0.0603, 0.1091, 0.0226] }
}

export { BASIS_TRANSCODER_PATH }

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
    albedo: withAssetVersion(`/textures/ground/${f}_albedo.ktx2`),
    normal: withAssetVersion(`/textures/ground/${f}_normal.ktx2`),
    roughness: withAssetVersion(`/textures/ground/${f}_roughness.ktx2`)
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
    configureKtx2Loader(renderer, options?.workerLimit ?? 2)
    const configure = (tex: THREE.Texture, isColor: boolean): THREE.Texture => {
      tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
      tex.wrapS = THREE.RepeatWrapping
      tex.wrapT = THREE.RepeatWrapping
      tex.anisotropy = anisotropy
      tex.needsUpdate = true
      return tex
    }
    const loadCompressedSet = async (id: GroundPbrSetId): Promise<GroundPbrSet> => {
      const u = groundPbrUrls(id)
      const [albedo, normal, roughness] = await Promise.all([
        loadKtx2Texture(u.albedo).then((t) => configure(t, true)),
        loadKtx2Texture(u.normal).then((t) => configure(t, false)),
        loadKtx2Texture(u.roughness).then((t) => configure(t, false))
      ])
      return { id, albedo, normal, roughness }
    }
    const loadRgbaSet = async (id: GroundPbrSetId): Promise<GroundPbrSet> => {
      const u = groundPbrUrls(id)
      const loadOne = async (url: string, isColor: boolean): Promise<THREE.Texture> => {
        const { data, width, height } = await loadKtx2RgbaPixels(url)
        const dataTex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType)
        dataTex.minFilter = THREE.LinearMipmapLinearFilter
        dataTex.magFilter = THREE.LinearFilter
        dataTex.generateMipmaps = true
        dataTex.flipY = false
        return configure(dataTex, isColor)
      }
      const [albedo, normal, roughness] = await Promise.all([
        loadOne(u.albedo, true),
        loadOne(u.normal, false),
        loadOne(u.roughness, false)
      ])
      return { id, albedo, normal, roughness }
    }

    const [ballast, cess, asphalt, ground, grass] = await Promise.all([
      loadCompressedSet('ballast'),
      loadCompressedSet('cess'),
      loadCompressedSet('asphalt'),
      loadRgbaSet('ground'),
      loadRgbaSet('grass')
    ])

    activeGroundPbr = { ballast, cess, asphalt, ground, grass }
    return activeGroundPbr
  } catch (err) {
    console.warn('[GroundPBR] KTX2 ground scans failed to load:', err)
    return null
  }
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

/**
 * 3-tap hex-lattice stochastic ground sampler (replaces legacy 2-tap fixed-angle anti-tiling).
 * Explicit screen-space gradients preserve full 16x anisotropic filtering with zero cell-boundary
 * mip seams, zero repeating distance grids, and O(1) flat iOS JSC Node.build() depth.
 */
export function groundSurfaceNodes(set: GroundPbrSet, xz: any): GroundSurfaceNodes {
  const spec = GROUND_PBR_SPECS[set.id]
  const albedo = Fn(() => {
    const h = buildHexTileCoords(xz.div(spec.tileM))
    const a1 = texture(set.albedo, h.uv1).grad(h.gx, h.gy).rgb.toVar()
    const a2 = texture(set.albedo, h.uv2).grad(h.gx, h.gy).rgb.toVar()
    const a3 = texture(set.albedo, h.uv3).grad(h.gx, h.gy).rgb.toVar()
    return a1.mul(h.w1).add(a2.mul(h.w2)).add(a3.mul(h.w3))
  })()
  const normalTS = Fn(() => {
    const h = buildHexTileCoords(xz.div(spec.tileM))
    // Rows are stored top-down (no flipY), so the OpenGL green axis points along -v.
    const n1 = texture(set.normal, h.uv1).grad(h.gx, h.gy).rgb.toVar()
    const n2 = texture(set.normal, h.uv2).grad(h.gx, h.gy).rgb.toVar()
    const n3 = texture(set.normal, h.uv3).grad(h.gx, h.gy).rgb.toVar()
    const nBlend = n1.mul(h.w1).add(n2.mul(h.w2)).add(n3.mul(h.w3)).mul(2.0).sub(1.0).mul(vec3(1.0, -1.0, 1.0)).toVar()
    return vec3(nBlend.x, nBlend.y, nBlend.z.max(0.05)).normalize()
  })()
  const roughness = Fn(() => {
    const h = buildHexTileCoords(xz.div(spec.tileM))
    const r1 = texture(set.roughness, h.uv1).grad(h.gx, h.gy).r.toVar()
    const r2 = texture(set.roughness, h.uv2).grad(h.gx, h.gy).r.toVar()
    const r3 = texture(set.roughness, h.uv3).grad(h.gx, h.gy).r.toVar()
    return r1.mul(h.w1).add(r2.mul(h.w2)).add(r3.mul(h.w3))
  })()
  const detail = albedo.div(vec3(...spec.meanLinear))
  return { albedo, detail, normalTS, roughness }
}

/** World normal for a tangent-space normal on XZ-planar mapping, around the geometric world normal. */
export function planarXzNormalWorld(normalTS: any, geomNormalWorld: any, strength: any): any {
  // Pick a reference axis non-collinear with geomNormalWorld so Gram-Schmidt projection
  // never degenerates to (0, 0, 0) (which produces NaN on (±1, 0, 0) vertical faces and
  // poisons downstream mix(..., 0.0) in WGSL/Metal via 0.0 * NaN).
  const refAxis = mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), step(float(0.9), abs(geomNormalWorld.x)))
  const rawT = refAxis.sub(geomNormalWorld.mul(geomNormalWorld.dot(refAxis)))
  const t = rawT.div(rawT.length().max(float(1e-5)))
  const b = t.cross(geomNormalWorld)
  const n = vec3(normalTS.x.mul(strength), normalTS.y.mul(strength), normalTS.z)
  const out = t.mul(n.x).add(b.mul(n.y)).add(geomNormalWorld.mul(n.z))
  return out.div(out.length().max(float(1e-5)))
}
