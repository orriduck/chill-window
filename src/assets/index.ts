export {
  DEFAULT_ANISOTROPY_CAP,
  applyTextureSamplingDiscipline,
  captureGpuResourceSnapshot,
  computeGpuResourceDelta,
  queryRendererMaxAnisotropy,
  resolveTargetAnisotropy,
  type AssetCategory,
  type AssetLayerContract,
  type AssetLayerStats,
  type AssetManifestEntry,
  type GpuResourceDelta,
  type GpuResourceSnapshot,
  type TexturePoolStats,
  type TextureSamplingOptions
} from './AssetFoundation'

export { ALL_MODEL_KEYS, ASSET_MANIFEST, AssetRegistry, SharedTextureCache, WAVE1_MODEL_KEYS, WAVE2_MODEL_KEYS, dequantizeLoadedScene, normalizeSharedTextureUrl, type AssetRegistryStats, type CustomModelLoadFn, type ModelKey, type SharedTextureCacheStats, type TextureLoadFn } from '../core/Assets'
export { classifyStaticTrimMaterial, consolidateUntexturedStaticMeshes, getAllSharedConsolidatedTrimMaterials, getSharedConsolidatedTrimMaterial, mergeStaticMeshesByMaterial, type StaticTrimMaterialClass } from '../core/staticMerge'

export {
  PBR_FAMILY_IDS,
  clonePbrSetWithRepeat,
  clonePbrTextureWithRepeat,
  getLoadedPbrLibrary,
  loadSharedPbrLibrary,
  type PbrFamilyId,
  type PbrMaterialLibrary,
  type PbrTextureSet
} from '../core/pbrLibrary'
