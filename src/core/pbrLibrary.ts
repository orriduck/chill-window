import * as THREE from 'three/webgpu'
import { SharedTextureCache } from './Assets'

export const PBR_FAMILY_IDS = [
  'brushed-aluminum',
  'mineral-composite',
  'kvadrat-wool',
  'sbb-dotted-fabric',
  'acoustic-terrazzo',
  'perforated-ceiling',
  'exterior-composite',
  'scandi-oak',
  'smoked-walnut',
  'ashlar-stone',
  'arch-concrete',
  'platform-deck',
  'alpine-granite',
  'snow-sastrugi',
  'forest-duff'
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
  acousticTerrazzo: PbrTextureSet
  perforatedCeiling: PbrTextureSet
  exteriorComposite: PbrTextureSet
  scandiOak: PbrTextureSet
  smokedWalnut: PbrTextureSet
  /** Alias to `kvadratWool` for shared callers */
  woolFelt: PbrTextureSet
  /** Alias to `brushedAluminum` for shared world/station steel callers */
  brushedMetal: PbrTextureSet
  /** Alias to `exteriorComposite` for shared callers */
  satinTrainPaint: PbrTextureSet
  ashlarStone: PbrTextureSet
  archConcrete: PbrTextureSet
  platformDeck: PbrTextureSet
  alpineGranite: PbrTextureSet
  snowSastrugi: PbrTextureSet
  forestDuff: PbrTextureSet
  byId: Record<PbrFamilyId, PbrTextureSet>
  dispose: () => void
}

let activePbrLibrary: PbrMaterialLibrary | null = null

export function getLoadedPbrLibrary(): PbrMaterialLibrary | null {
  return activePbrLibrary
}

function configureLoadedPbrTexture(
  tex: THREE.Texture,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.Texture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.anisotropy = 8
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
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

async function loadFamily(
  cache: SharedTextureCache,
  id: PbrFamilyId
): Promise<PbrTextureSet | null> {
  try {
    const [albedo, normal, roughness] = await Promise.all([
      cache.getOrLoad(`/textures/pbr/${id}_albedo.webp`),
      cache.getOrLoad(`/textures/pbr/${id}_normal.webp`),
      cache.getOrLoad(`/textures/pbr/${id}_roughness.webp`)
    ])
    configureLoadedPbrTexture(albedo, true)
    configureLoadedPbrTexture(normal, false)
    configureLoadedPbrTexture(roughness, false)
    return { id, albedo, normal, roughness }
  } catch (err) {
    console.warn(`[PBR] Failed to load shared PBR family '${id}':`, err)
    return null
  }
}

/**
 * Preload all 11 shared tileable WebP PBR material families (33 maps) ONCE through `SharedTextureCache`.
 * Safe no-op returning `null` in synchronous Node/Vitest environments without browser fetch.
 */
export async function loadSharedPbrLibrary(
  cache: SharedTextureCache
): Promise<PbrMaterialLibrary | null> {
  if (typeof window === 'undefined') return null

  const loaded = await Promise.all(PBR_FAMILY_IDS.map((id) => loadFamily(cache, id)))
  const byId = {} as Record<PbrFamilyId, PbrTextureSet>
  for (const set of loaded) {
    if (!set) return null
    byId[set.id] = set
  }

  const lib: PbrMaterialLibrary = {
    brushedAluminum: byId['brushed-aluminum'],
    mineralComposite: byId['mineral-composite'],
    kvadratWool: byId['kvadrat-wool'],
    sbbDottedFabric: byId['sbb-dotted-fabric'],
    acousticTerrazzo: byId['acoustic-terrazzo'],
    perforatedCeiling: byId['perforated-ceiling'],
    exteriorComposite: byId['exterior-composite'],
    scandiOak: byId['scandi-oak'],
    smokedWalnut: byId['smoked-walnut'],
    woolFelt: byId['kvadrat-wool'],
    brushedMetal: byId['brushed-aluminum'],
    satinTrainPaint: byId['exterior-composite'],
    ashlarStone: byId['ashlar-stone'],
    archConcrete: byId['arch-concrete'],
    platformDeck: byId['platform-deck'],
    alpineGranite: byId['alpine-granite'],
    snowSastrugi: byId['snow-sastrugi'],
    forestDuff: byId['forest-duff'],
    byId,
    dispose: () => {
      if (activePbrLibrary === lib) activePbrLibrary = null
    }
  }

  activePbrLibrary = lib
  return lib
}
