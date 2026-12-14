export {
  CSM_BASE_SPLITS_M,
  CSM_ZOOM_MAX_FAR_M,
  RENDER_BASELINE_NEAR_M,
  RENDER_CAMERA_FAR_M,
  RENDER_CAMERA_NEAR_MAX_M,
  RENDER_CAMERA_NEAR_MIN_M,
  RenderFoundation,
  computeAdaptiveCameraClip,
  computeLodState,
  computeZoomShadowPolicy,
  type CameraClipPlanes,
  type LodBand,
  type LodState,
  type RenderFoundationDiagnostics,
  type RenderFoundationUniforms,
  type ZoomShadowPolicy,
  type ZoomShadowPolicyConsumer
} from './RenderFoundation'

export { computeOptimalDpr } from '../core/renderQuality'
export {
  RailCSMShadowNode,
  CSM_CASCADE_SPLITS_M,
  CSM_CASCADE_COUNT,
  CSM_CASCADE_MAP_SIZE,
  CSM_MAX_FAR,
  computeCsmCascadeBreaks,
  evaluateCsmBlendWeights,
  snapCascadeCenterToTexelGrid,
  type CsmDiagnostics
} from '../atmosphere/RailCSMShadowNode'
export { Engine, computePerfProfileReport, type VisualDiagnostics, type PerfProfileReport } from '../core/Engine'
