import * as THREE from 'three/webgpu'
import { SharedTextureCache } from './Assets'
import { withAssetVersion } from './assetVersion'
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
  liveryLettering: THREE.Texture | null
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

async function loadFamily(
  cache: SharedTextureCache,
  id: PbrFamilyId,
  anisotropy: number
): Promise<PbrTextureSet | null> {
  try {
    const [albedo, normal, roughness] = await Promise.all([
      cache.getOrLoad(withAssetVersion(`/textures/pbr/${id}_albedo.webp`)),
      cache.getOrLoad(withAssetVersion(`/textures/pbr/${id}_normal.webp`)),
      cache.getOrLoad(withAssetVersion(`/textures/pbr/${id}_roughness.webp`))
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

async function loadLiveryLettering(cache: SharedTextureCache, anisotropy: number): Promise<THREE.Texture | null> {
  try {
    const tex = await cache.getOrLoad(withAssetVersion('/textures/livery/giruno-sbb-lettering.webp'))
    applyTextureSamplingDiscipline(tex, { isColor: true, anisotropy, wrapRepeat: false })
    return tex
  } catch (err) {
    console.warn('[PBR] Failed to load Giruno livery lettering:', err)
    return null
  }
}

/**
 * Preload all shared tileable WebP PBR material families ONCE through `SharedTextureCache`
 * with renderer-capped anisotropic filtering & trilinear mipmap discipline.
 * Safe no-op returning `null` in synchronous Node/Vitest environments without browser fetch.
 */
export async function loadSharedPbrLibrary(
  cache: SharedTextureCache
): Promise<PbrMaterialLibrary | null> {
  if (typeof window === 'undefined') return null

  const targetAniso = resolveTargetAnisotropy(cache.getTargetAnisotropy())
  activePbrAnisotropy = targetAniso
  const [loaded, liveryLettering] = await Promise.all([
    Promise.all(PBR_FAMILY_IDS.map((id) => loadFamily(cache, id, targetAniso))),
    loadLiveryLettering(cache, targetAniso)
  ])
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
    liveryLettering,
    byId,
    dispose: () => {
      if (activePbrLibrary === lib) activePbrLibrary = null
    }
  }

  activePbrLibrary = lib
  return lib
}
