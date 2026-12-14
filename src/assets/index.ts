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

export {
  ALL_MODEL_KEYS,
  ASSET_MANIFEST,
  AssetRegistry,
  SharedTextureCache,
  WAVE1_MODEL_KEYS,
  WAVE2_MODEL_KEYS,
  classifyStaticTrimMaterial,
  consolidateUntexturedStaticMeshes,
  dequantizeLoadedScene,
  getAllSharedConsolidatedTrimMaterials,
  getSharedConsolidatedTrimMaterial,
  mergeStaticMeshesByMaterial,
  normalizeSharedTextureUrl,
  type AssetRegistryStats,
  type CustomModelLoadFn,
  type ModelKey,
  type SharedTextureCacheStats,
  type StaticTrimMaterialClass,
  type TextureLoadFn
} from '../core/Assets'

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
