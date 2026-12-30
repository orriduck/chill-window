import * as THREE from 'three/webgpu'
import { SharedTextureCache } from './Assets'
import { withAssetVersion } from './assetVersion'
import { loadKtx2RgbaPixels, type DecodedKtx2Rgba } from './ktx2Loader'
import {
  DEFAULT_ANISOTROPY_CAP,
  applyTextureSamplingDiscipline,
  resolveTargetAnisotropy
} from '../assets/AssetFoundation'

export const PBR_FAMILY_IDS = [
  'brushed-aluminum',
  'mineral-composite',
  'kvadrat-wool',
  'sbb-dotted-fabric',
  'perforated-ceiling',
  'scandi-oak',
  'smoked-walnut',
  'ashlar-stone',
  'arch-concrete',
  'platform-deck',
  'alpine-granite',
  'snow-sastrugi'
] as const

export type PbrFamilyId = (typeof PBR_FAMILY_IDS)[number]

export interface PbrTextureSet {
  id: PbrFamilyId
  albedo: THREE.Texture
  normal: THREE.Texture
  roughness: THREE.Texture
}

export interface PbrMaterialLibrary {
  brushedAluminum: PbrTextureSet
  mineralComposite: PbrTextureSet
  kvadratWool: PbrTextureSet
  sbbDottedFabric: PbrTextureSet
  perforatedCeiling: PbrTextureSet
  scandiOak: PbrTextureSet
  smokedWalnut: PbrTextureSet
  /** Alias to `kvadratWool` for shared callers */
  woolFelt: PbrTextureSet
  /** Alias to `brushedAluminum` for shared world/station steel callers */
  brushedMetal: PbrTextureSet
  ashlarStone: PbrTextureSet
  archConcrete: PbrTextureSet
  platformDeck: PbrTextureSet
  alpineGranite: PbrTextureSet
  snowSastrugi: PbrTextureSet
  byId: Record<PbrFamilyId, PbrTextureSet>
  dispose: () => void
}

let activePbrLibrary: PbrMaterialLibrary | null = null
let activePbrAnisotropy = DEFAULT_ANISOTROPY_CAP

export function getLoadedPbrLibrary(): PbrMaterialLibrary | null {
  return activePbrLibrary
}

function configureLoadedPbrTexture(
  tex: THREE.Texture,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  anisotropy = activePbrAnisotropy
): THREE.Texture {
  applyTextureSamplingDiscipline(tex, {
    isColor,
    anisotropy,
    wrapRepeat: true,
    repeatX,
    repeatY
  })
  return tex
}

/**
 * WebGPU-safe PBR texture repeat cloner:
 * Only clones textures AFTER async ImageBitmap/image decode has completed (`tex.image != null`)
 * so WebGPU never encounters an uninitialized null-source texture copy.
 */
export function clonePbrTextureWithRepeat(
  src: THREE.Texture | null | undefined,
  isColor: boolean,
  repeatX: number,
  repeatY = repeatX
): THREE.Texture | null {
  if (!src || !src.image) return null
  if (Math.abs(src.repeat.x - repeatX) < 1e-4 && Math.abs(src.repeat.y - repeatY) < 1e-4) {
    return src
  }
  const cloned = src.clone()
  cloned.image = src.image
  cloned.source = src.source
  configureLoadedPbrTexture(cloned, isColor, repeatX, repeatY)
  return cloned
}

export function clonePbrSetWithRepeat(
  set: PbrTextureSet | null | undefined,
  repeatX: number,
  repeatY = repeatX
): {
  albedo: THREE.Texture | null
  normal: THREE.Texture | null
  roughness: THREE.Texture | null
} {
  if (!set) return { albedo: null, normal: null, roughness: null }
  return {
    albedo: clonePbrTextureWithRepeat(set.albedo, true, repeatX, repeatY),
    normal: clonePbrTextureWithRepeat(set.normal, false, repeatX, repeatY),
    roughness: clonePbrTextureWithRepeat(set.roughness, false, repeatX, repeatY)
  }
}

/** Not in `userData`: `Texture.clone()` sends that through JSON, which took 3 s for these pixels. */
const rgbaPixels = new WeakMap<THREE.Texture['source'], DecodedKtx2Rgba>()

export const decodedPixels = (tex: THREE.Texture): DecodedKtx2Rgba | undefined => rgbaPixels.get(tex.source)

const TERRAIN_ARRAY_FAMILIES = new Set<PbrFamilyId>(['alpine-granite', 'snow-sastrugi'])

async function loadFamily(
  cache: SharedTextureCache,
  id: PbrFamilyId,
  anisotropy: number
): Promise<PbrTextureSet | null> {
  try {
    const albedoUrl = withAssetVersion(`/textures/pbr/${id}_albedo.ktx2`)
    const normalUrl = withAssetVersion(`/textures/pbr/${id}_normal.ktx2`)
    const roughnessUrl = withAssetVersion(`/textures/pbr/${id}_roughness.ktx2`)
    const [albedo, normal, roughness] = await Promise.all([
      cache.getOrLoad(albedoUrl),
      cache.getOrLoad(normalUrl),
      cache.getOrLoad(roughnessUrl)
    ])
    configureLoadedPbrTexture(albedo, true, 1, 1, anisotropy)
    configureLoadedPbrTexture(normal, false, 1, 1, anisotropy)
    configureLoadedPbrTexture(roughness, false, 1, 1, anisotropy)
    return { id, albedo, normal, roughness }
  } catch (err) {
    console.warn(`[PBR] Failed to load shared PBR family '${id}':`, err)
    return null
  }
}

/**
 * Preload all shared tileable KTX2 PBR material families ONCE through `SharedTextureCache`
 * with renderer-capped anisotropic filtering & trilinear mipmap discipline.
 * Safe no-op returning `null` in synchronous Node/Vitest environments without browser fetch.
 */
export async function loadSharedPbrLibrary(
  cache: SharedTextureCache
): Promise<PbrMaterialLibrary | null> {
  if (typeof window === 'undefined') return null

  const targetAniso = resolveTargetAnisotropy(cache.getTargetAnisotropy())
  activePbrAnisotropy = targetAniso
  const loaded = await Promise.all(PBR_FAMILY_IDS.map((id) => loadFamily(cache, id, targetAniso)))
  const byId = {} as Record<PbrFamilyId, PbrTextureSet>
  for (const set of loaded) {
    if (!set) return null
    byId[set.id] = set
  }

  // Decode CPU RGBA8 mip-0 buffers for the two families packed into TerrainPbrArrayPack while
  // keeping their GPU textures block-compressed for mesh materials.
  await Promise.all(
    [...TERRAIN_ARRAY_FAMILIES].flatMap((id) => {
      const set = byId[id]
      const entries: [THREE.Texture, string][] = [
        [set.albedo, withAssetVersion(`/textures/pbr/${id}_albedo.ktx2`)],
        [set.normal, withAssetVersion(`/textures/pbr/${id}_normal.ktx2`)],
        [set.roughness, withAssetVersion(`/textures/pbr/${id}_roughness.ktx2`)]
      ]
      return entries.map(async ([tex, url]) => {
        if (!rgbaPixels.has(tex.source)) rgbaPixels.set(tex.source, await loadKtx2RgbaPixels(url))
      })
    })
  )

  const lib: PbrMaterialLibrary = {
    brushedAluminum: byId['brushed-aluminum'],
    mineralComposite: byId['mineral-composite'],
    kvadratWool: byId['kvadrat-wool'],
    sbbDottedFabric: byId['sbb-dotted-fabric'],
    perforatedCeiling: byId['perforated-ceiling'],
    scandiOak: byId['scandi-oak'],
    smokedWalnut: byId['smoked-walnut'],
    woolFelt: byId['kvadrat-wool'],
    brushedMetal: byId['brushed-aluminum'],
    ashlarStone: byId['ashlar-stone'],
    archConcrete: byId['arch-concrete'],
    platformDeck: byId['platform-deck'],
    alpineGranite: byId['alpine-granite'],
    snowSastrugi: byId['snow-sastrugi'],
    byId,
    dispose: () => {
      if (activePbrLibrary === lib) activePbrLibrary = null
    }
  }

  activePbrLibrary = lib
  return lib
}
