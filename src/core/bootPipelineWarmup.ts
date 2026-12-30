import * as THREE from 'three/webgpu'
import type { PassNode } from 'three/webgpu'
import { array, vec4, vertexIndex } from 'three/tsl'
import type BloomNode from 'three/addons/tsl/display/BloomNode.js'
import type GTAONode from 'three/addons/tsl/display/GTAONode.js'
import { type AssetRegistry, type ModelKey } from './Assets'
import { getAllSharedConsolidatedTrimMaterials } from './staticMerge'
import { runPipelineWarmup, watchBatch, type WarmupBatch, type WarmupBatchRecord } from './pipelineWarmup'

/** Runs one compile under the 10 s no-progress watch; a stalled compile is logged and left to finish in the background. */
export async function watchCompile(name: string, compile: WarmupBatch['compile']): Promise<void> {
  const r = await watchBatch({ name, compile })
  if (r.stalled) console.warn(`Pipeline compile: "${name}" made no progress for 10 s at ${r.items}/${r.total}; continuing, it finishes in the background.`)
}

/** Loading-curtain line: heartbeat glyph, label, pipelines done / queued, elapsed seconds. */
export function curtainLine(beat: number, label: string, done: number, total: number, elapsedMs: number): string {
  const parts = [label, total > 0 ? `pipelines ${done} / ${total}` : '', `${(elapsedMs / 1000).toFixed(1)} s`]
  return `${'◐◓◑◒'[beat % 4]} ${parts.filter(Boolean).join(' · ')}`
}

const DEFERRED_GLB_KEYS: readonly ModelKey[] = [
  'station-european-stone',
  'canopy-european-arch',
  'station-metro-terminal',
  'canopy-metro-modern',
  'station-eastasian-modern',
  'canopy-eastasian',
  'station-arctic-modern',
  'canopy-arctic-modern',
  'city-block-a',
  'city-block-b',
  'city-block-c',
  'boathouse',
  'lighthouse',
  'observatory',
  'tunnel-portal',
  'level-crossing',
  'nordic-car',
  'marsh-reeds',
  'cable-stayed-pylon'
]

/** Tiny proxies for deferred corridor, station and shared trim materials, plus the shared regional GLBs. */
export function mountWarmupProxies(scene: THREE.Scene, at: THREE.Vector3, deferredMats: THREE.Material[], assets: AssetRegistry): () => void {
  const group = new THREE.Group()
  group.name = 'DeferredMaterialWarmupProxies'
  const proxyGeom = new THREE.PlaneGeometry(0.02, 0.02)
  const vcProxyGeom = new THREE.PlaneGeometry(0.02, 0.02)
  vcProxyGeom.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vcProxyGeom.attributes.position.count * 3).fill(1), 3))
  const extraProxyGeoms = new Map<string, THREE.BufferGeometry>()
  const getProxyGeometry = (mat: THREE.Material): THREE.BufferGeometry => {
    const needsVc = Boolean((mat as THREE.MeshStandardNodeMaterial).vertexColors)
    const req = (mat.userData as { requiredAttributes?: Record<string, number> } | undefined)?.requiredAttributes
    if (!req) return needsVc ? vcProxyGeom : proxyGeom
    const entries = Object.entries(req).sort(([a], [b]) => a.localeCompare(b))
    if (entries.length === 0) return needsVc ? vcProxyGeom : proxyGeom
    const key = `${needsVc ? 'vc' : 'base'}|${entries.map(([name, size]) => `${name}:${size}`).join(',')}`
    let geom = extraProxyGeoms.get(key)
    if (!geom) {
      geom = (needsVc ? vcProxyGeom : proxyGeom).clone()
      const vertCount = geom.getAttribute('position')?.count ?? 0
      for (const [name, itemSize] of entries) {
        if (!geom.getAttribute(name)) {
          geom.setAttribute(name, new THREE.BufferAttribute(new Float32Array(vertCount * itemSize), itemSize))
        }
      }
      extraProxyGeoms.set(key, geom)
    }
    return geom
  }
  const pos = at.clone().add(new THREE.Vector3(0, 1.5, 0))
  for (const mat of [...deferredMats, ...getAllSharedConsolidatedTrimMaterials()]) {
    const m = new THREE.Mesh(getProxyGeometry(mat), mat)
    m.position.copy(pos)
    m.frustumCulled = false
    m.castShadow = true
    m.receiveShadow = true
    group.add(m)
  }
  for (const key of DEFERRED_GLB_KEYS) {
    if (!assets.hasModel(key)) continue
    const tpl = assets.cloneModel(key, { cloneMaterials: false })
    tpl.position.copy(pos)
    tpl.scale.setScalar(0.001)
    tpl.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.frustumCulled = false
        o.castShadow = false
        o.receiveShadow = false
      }
    })
    group.add(tpl)
  }
  scene.add(group)
  return () => {
    scene.remove(group)
    proxyGeom.dispose()
    vcProxyGeom.dispose()
    for (const geom of extraProxyGeoms.values()) geom.dispose()
    extraProxyGeoms.clear()
  }
}

const isDrawable = (o: THREE.Object3D): boolean => {
  const d = o as Partial<THREE.Mesh & THREE.Points & THREE.Line & THREE.Sprite>
  return Boolean(d.isMesh || d.isPoints || d.isLine || d.isSprite)
}

export interface ShadowPassNodeLike {
  shadowMap?: THREE.RenderTarget | null
  shadow?: { camera?: THREE.Camera } | null
  getShadowMaterial?: () => THREE.NodeMaterial
}

export interface CsmShadowWarmupLike {
  _shadowNodes?: readonly ShadowPassNodeLike[]
}

export interface ScenePipelineWarmupOptions {
  renderer: THREE.WebGPURenderer
  scene: THREE.Scene
  camera: THREE.Camera
  passNode: PassNode | null
  csmShadowNode?: CsmShadowWarmupLike | null
  renderPipeline?: THREE.RenderPipeline | null
  bloomNode?: BloomNode | null
  aoNode?: GTAONode | null
  aoBlurNode?: unknown | null
  onStatus: (text: string, fraction: number) => void
  stallMs?: number
}

export interface ScenePipelineWarmupReport {
  batches: WarmupBatchRecord[]
  slowestPipelines: [string, number][]
}

interface ShadowOverrideSnapshot {
  sourceMaterial: THREE.Material | null
  colorNode: THREE.NodeMaterial['colorNode']
  depthNode: THREE.NodeMaterial['depthNode']
  positionNode: THREE.NodeMaterial['positionNode']
  side: THREE.Side
  _alphaTest: number
  alphaMap: THREE.Texture | null
  displacementMap: THREE.Texture | null
  displacementScale: number
  displacementBias: number
  transparent: boolean
}

interface QueuedCompileItem {
  material?: THREE.Material
  renderContext?: { fullscreenPass?: boolean }
  precompilationState?: { outputRenderTarget: unknown; outputMRT?: unknown }
  __shadowOverride?: ShadowOverrideSnapshot
}

type PrecompileRenderer = {
  _createObjectPipeline: (...a: unknown[]) => void
  _beginPreCompile?: (state: { item?: QueuedCompileItem | null }) => void
  _finishPreCompile?: () => void
  _precompilationState?: { item?: QueuedCompileItem | null } | null
  _currentSourceMaterial?: THREE.Material | null
  _compilationPromises: QueuedCompileItem[] | null
}

/**
 * `renderer.compileAsync` against `target` (null: the canvas). The target is bound only for the synchronous
 * collection step; each queued item gets the previous target as the one it restores at every yield, so frames
 * rendered while the compile runs keep drawing to their own target.
 */
export function compileAgainstTarget(
  renderer: THREE.WebGPURenderer,
  root: THREE.Object3D,
  camera: THREE.Camera,
  scene: THREE.Scene | null,
  target: THREE.RenderTarget | null,
  mrt: ReturnType<PassNode['getMRT']>,
  onItem?: (loaded: number, total: number) => void
): Promise<void> {
  const progress = onItem ? (e: ProgressEvent) => onItem(e.loaded, e.total) : undefined
  const isFullscreenQuad = !target && Boolean((root as { isQuadMesh?: boolean }).isQuadMesh)
  if (!target && !isFullscreenQuad) return renderer.compileAsync(root, camera, scene ?? undefined, progress)
  const r = renderer as unknown as PrecompileRenderer
  const prevTarget = renderer.getRenderTarget()
  const prevMrt = renderer.getMRT()
  const prevDepth = renderer.depth
  const prevStencil = renderer.stencil
  const create = r._createObjectPipeline
  r._createObjectPipeline = function (this: PrecompileRenderer, ...a: unknown[]) {
    create.apply(this, a)
    const queued = this._compilationPromises
    const item = queued?.[queued.length - 1]
    if (item?.precompilationState) {
      item.precompilationState.outputRenderTarget = prevTarget
      if ('outputMRT' in item.precompilationState) item.precompilationState.outputMRT = prevMrt
    }
    // Three.js 0.187 render() sets renderContext.fullscreenPass = scene.isQuadMesh (so currentSamples = 0 / x1),
    // whereas compileAsync() omits it and compiles screen quads with MSAA x4 on antialiased canvases.
    if (isFullscreenQuad && item?.renderContext) {
      item.renderContext.fullscreenPass = true
    }
  }
  if (target) {
    renderer.setRenderTarget(target)
    renderer.setMRT(mrt)
    // Three.js 0.187 compileAsync sets renderContext.depth = renderer.depth instead of target.depthBuffer
    // (unlike render()), which causes depthless targets like Bloom to compile with depth24plus and miss at draw time.
    renderer.depth = target.depthBuffer
    renderer.stencil = target.stencilBuffer
  }
  try {
    return renderer.compileAsync(root, camera, scene ?? undefined, progress)
  } finally {
    delete (r as Partial<PrecompileRenderer>)._createObjectPipeline
    if (r._createObjectPipeline !== create) r._createObjectPipeline = create
    if (target) {
      renderer.depth = prevDepth
      renderer.stencil = prevStencil
      renderer.setRenderTarget(prevTarget)
      renderer.setMRT(prevMrt)
    }
  }
}

const CUSTOM_NODE_SLOTS = [
  'colorNode',
  'positionNode',
  'fragmentNode',
  'vertexNode',
  'opacityNode',
  'emissiveNode',
  'normalNode',
  'roughnessNode',
  'metalnessNode',
  'maskNode',
  'maskShadowNode',
  'depthNode',
  'castShadowNode',
  'castShadowPositionNode',
  'receivedShadowNode',
  'receivedShadowPositionNode',
  'backdropNode',
  'backdropAlphaNode',
  'envNode',
  'mrtNode',
  'aoNode',
  'lightsNode',
  'clearcoatNode',
  'clearcoatRoughnessNode',
  'clearcoatNormalNode',
  'sheenNode',
  'sheenRoughnessNode',
  'transmissionNode',
  'iorNode',
  'iridescenceNode',
  'iridescenceIORNode',
  'iridescenceThicknessNode',
  'anisotropyNode',
  'specularColorNode',
  'specularIntensityNode',
  'thicknessNode',
  'attenuationColorNode',
  'attenuationDistanceNode',
  'dispersionNode',
  'contextNode',
  'outputNode',
  'alphaTestNode'
] as const

const SHADOW_CUSTOM_NODE_SLOTS = [
  'colorNode',
  'positionNode',
  'depthNode',
  'maskNode',
  'maskShadowNode',
  'castShadowNode',
  'castShadowPositionNode',
  'transmissionNode',
  'backdropNode',
  'alphaTestNode',
  'vertexNode'
] as const

const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
  'envMap',
  'lightMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'specularMap',
  'specularColorMap',
  'specularIntensityMap',
  'transmissionMap',
  'thicknessMap',
  'iridescenceMap',
  'iridescenceThicknessMap',
  'anisotropyMap'
] as const

function texSig(tex: THREE.Texture | null | undefined): string {
  if (!tex || !tex.isTexture) return ''
  return `${tex.mapping}:${tex.channel}:${tex.magFilter}:${tex.minFilter}:${tex.wrapS}:${tex.wrapT}:${tex.colorSpace}`
}

/**
 * Structural shader/pipeline key for a material. Any material with custom TSL nodes or non-default
 * customProgramCacheKey falls back to `mat.uuid` (zero risk of collapsing distinct custom shaders),
 * while plain standard/physical/basic GLB materials with identical pipeline & texture-slot structure
 * collapse to one warmup item instead of compiling hundreds of color-only duplicates.
 */
export function materialShaderKey(mat: THREE.Material, forShadowPass = false): string {
  const m = mat as unknown as Record<string, unknown>
  if (
    mat.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey &&
    mat.customProgramCacheKey !== THREE.NodeMaterial.prototype.customProgramCacheKey
  ) {
    return mat.uuid
  }
  if (forShadowPass) {
    if (m.allowOverride === false) return mat.uuid
    for (let i = 0; i < SHADOW_CUSTOM_NODE_SLOTS.length; i++) {
      if (m[SHADOW_CUSTOM_NODE_SLOTS[i]]) return mat.uuid
    }
    const mapSig = texSig(m.map as THREE.Texture | undefined)
    const alphaSig = texSig(m.alphaMap as THREE.Texture | undefined)
    const dispSig = texSig(m.displacementMap as THREE.Texture | undefined)
    const transparent = Boolean(mat.transparent || Number(m.transmission ?? 0) > 0)
    return `sh:${mat.shadowSide ?? mat.side}:${mat.alphaTest > 0 ? 1 : 0}:${transparent ? 1 : 0}:${mat.forceSinglePass ? 1 : 0}:${mapSig}:${alphaSig}:${dispSig}`
  }
  let opacityUniformSig = ''
  for (let i = 0; i < CUSTOM_NODE_SLOTS.length; i++) {
    const slot = CUSTOM_NODE_SLOTS[i]
    const node = m[slot] as { isUniformNode?: boolean; nodeType?: string } | null | undefined
    if (!node) continue
    if (slot === 'opacityNode' && node.isUniformNode === true) {
      opacityUniformSig = `ou:${node.nodeType ?? 'float'}`
      continue
    }
    return mat.uuid
  }
  const texParts: string[] = []
  for (let i = 0; i < TEXTURE_SLOTS.length; i++) {
    const slot = TEXTURE_SLOTS[i]
    const sig = texSig(m[slot] as THREE.Texture | undefined)
    if (sig) texParts.push(`${slot}=${sig}`)
  }
  return [
    mat.type,
    opacityUniformSig,
    mat.side,
    mat.transparent ? 1 : 0,
    mat.alphaTest > 0 ? 1 : 0,
    mat.alphaHash ? 1 : 0,
    mat.alphaToCoverage ? 1 : 0,
    mat.depthTest ? 1 : 0,
    mat.depthWrite ? 1 : 0,
    mat.depthFunc,
    mat.blending,
    mat.blendSrc,
    mat.blendDst,
    mat.blendEquation,
    mat.blendSrcAlpha ?? '',
    mat.blendDstAlpha ?? '',
    mat.blendEquationAlpha ?? '',
    mat.colorWrite ? 1 : 0,
    mat.vertexColors ? 1 : 0,
    m.flatShading ? 1 : 0,
    m.wireframe ? 1 : 0,
    m.fog === false ? 0 : 1,
    mat.toneMapped ? 1 : 0,
    mat.dithering ? 1 : 0,
    mat.polygonOffset ? 1 : 0,
    mat.premultipliedAlpha ? 1 : 0,
    mat.forceSinglePass ? 1 : 0,
    m.lights === false ? 0 : 1,
    Number(m.transmission ?? 0) > 0 ? 1 : 0,
    Number(m.clearcoat ?? 0) > 0 ? 1 : 0,
    Number(m.sheen ?? 0) > 0 ? 1 : 0,
    Number(m.iridescence ?? 0) > 0 ? 1 : 0,
    Number(m.anisotropy ?? 0) > 0 ? 1 : 0,
    Number(m.specularIntensity ?? 1) !== 1 ? 1 : 0,
    Number(m.thickness ?? 0) > 0 ? 1 : 0,
    Number(m.dispersion ?? 0) > 0 ? 1 : 0,
    m.normalMapType ?? '',
    m.envMapMode ?? '',
    m.sizeAttenuation === false ? 0 : 1,
    texParts.join(';')
  ].join(':')
}

/**
 * Computes a pipeline-equivalence key for any drawable (Mesh, InstancedMesh, SkinnedMesh, Points, Line, Sprite)
 * so boot and kit warmups compile each unique (material shader, vertex layout, draw kind, shadow flags, winding) once.
 */
export function drawableKindKey(o: THREE.Object3D, forShadowPass = false): string {
  const m = o as THREE.Mesh
  const rawMat = m.material
  const mats = Array.isArray(rawMat) ? rawMat : rawMat ? [rawMat] : []
  const geom = m.geometry
  const attrParts: string[] = []
  if (geom?.attributes) {
    const names = Object.keys(geom.attributes).sort()
    for (let i = 0; i < names.length; i++) {
      const name = names[i]
      const attr = geom.attributes[name] as THREE.BufferAttribute & { isInterleavedBufferAttribute?: boolean }
      const ctor = attr.array?.constructor?.name ?? ''
      attrParts.push(`${name}:${attr.itemSize}:${ctor}:${attr.normalized ? 1 : 0}:${attr.isInterleavedBufferAttribute ? 1 : 0}`)
    }
  }
  const indexType = geom?.index ? (geom.index.array?.constructor?.name ?? 'idx') : 'no-idx'
  const inst = o as THREE.InstancedMesh
  const skinned = o as THREE.SkinnedMesh
  return [
    o.type,
    mats.map((x) => materialShaderKey(x, forShadowPass)).join(','),
    attrParts.join(','),
    indexType,
    inst.isInstancedMesh === true,
    Boolean(inst.instanceColor),
    skinned.isSkinnedMesh === true,
    Boolean(m.morphTargetInfluences?.length),
    forShadowPass ? false : o.receiveShadow,
    o.matrixWorld.determinant() < 0
  ].join('|')
}

/** One mesh per material shader, vertex layout, draw kind, shadow flags and winding: the meshes that need distinct pipelines. */
export function distinctDrawKinds(root: THREE.Object3D): THREE.Mesh[] {
  root.updateMatrixWorld(true)
  const seen = new Set<string>()
  const picks: THREE.Mesh[] = []
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    if (m.userData?.skipWarmup) return
    const key = drawableKindKey(m, false)
    if (seen.has(key)) return
    seen.add(key)
    picks.push(m)
  })
  return picks
}

function isAncestorChainVisible(obj: THREE.Object3D, stopAt: THREE.Object3D): boolean {
  for (let p = obj.parent; p && p !== stopAt; p = p.parent) {
    if (!p.visible) return false
  }
  return true
}

function collectAllSceneDrawables(scene: THREE.Scene): THREE.Object3D[] {
  const all: THREE.Object3D[] = []
  scene.traverse((x) => {
    if (isDrawable(x)) all.push(x)
  })
  return all
}

type ShadowNodeMat = THREE.NodeMaterial & {
  _alphaTest: number
  alphaMap: THREE.Texture | null
  displacementMap: THREE.Texture | null
  displacementScale: number
  displacementBias: number
}

function snapshotShadowOverride(mat: ShadowNodeMat, sourceMaterial: THREE.Material | null): ShadowOverrideSnapshot {
  return {
    sourceMaterial,
    colorNode: mat.colorNode,
    depthNode: mat.depthNode,
    positionNode: mat.positionNode,
    side: mat.side,
    _alphaTest: mat._alphaTest,
    alphaMap: mat.alphaMap,
    displacementMap: mat.displacementMap,
    displacementScale: mat.displacementScale,
    displacementBias: mat.displacementBias,
    transparent: mat.transparent
  }
}

function applyShadowOverride(mat: ShadowNodeMat, snap: ShadowOverrideSnapshot): void {
  mat.colorNode = snap.colorNode
  mat.depthNode = snap.depthNode
  mat.positionNode = snap.positionNode
  mat.side = snap.side
  mat._alphaTest = snap._alphaTest
  mat.alphaMap = snap.alphaMap
  mat.displacementMap = snap.displacementMap
  mat.displacementScale = snap.displacementScale
  mat.displacementBias = snap.displacementBias
  mat.transparent = snap.transparent
}

/**
 * Precompiles the shadow-depth pass asynchronously against a CSM cascade shadow target.
 * Three.js 0.187 skips shadow passes during `compileAsync` (`ShadowNode.updateBefore` bails on
 * `_precompilationState !== null`) and `compileAsync` does not preserve per-object `overrideMaterial`
 * mutations across its async queue. Capturing the override snapshot in `_createObjectPipeline` and
 * reapplying/restoring it around `_beginPreCompile`/`_finishPreCompile` warms all 3 cascades cleanly
 * via `device.createRenderPipelineAsync` without leaking override state across yields.
 */
export function compileShadowPassAsync(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Scene,
  shadowNode: ShadowPassNodeLike,
  onItem?: (loaded: number, total: number) => void
): Promise<void> {
  const shadowMap = shadowNode.shadowMap
  const shadowCamera = shadowNode.shadow?.camera
  const shadowMat = shadowNode.getShadowMaterial?.() as ShadowNodeMat | undefined
  if (!shadowMap || !shadowCamera || !shadowMat) return Promise.resolve()

  scene.updateMatrixWorld(true)
  shadowCamera.updateMatrixWorld()

  const seen = new Set<string>()
  const casters: THREE.Object3D[] = []
  for (const root of scene.children) {
    if (!root.visible) continue
    root.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh || !m.castShadow || m.userData?.skipWarmup) return
      if (!isAncestorChainVisible(m, root)) return
      const key = drawableKindKey(m, true)
      if (seen.has(key)) return
      seen.add(key)
      casters.push(m)
    })
  }
  if (casters.length === 0) return Promise.resolve()

  const keep = new Set<THREE.Object3D>(casters)
  const allDrawables = collectAllSceneDrawables(scene)
  const masked: [THREE.Object3D, number][] = []
  const unculled: THREE.Object3D[] = []
  const shown: THREE.Object3D[] = []

  for (const d of allDrawables) {
    if (!keep.has(d)) {
      masked.push([d, d.layers.mask])
      d.layers.mask = 0
    }
  }
  for (const c of casters) {
    if (!c.visible) {
      shown.push(c)
      c.visible = true
    }
    if (c.frustumCulled) {
      unculled.push(c)
      c.frustumCulled = false
    }
  }

  const r = renderer as unknown as PrecompileRenderer
  const prevTarget = renderer.getRenderTarget()
  const prevMrt = renderer.getMRT()
  const prevDepth = renderer.depth
  const prevStencil = renderer.stencil
  const prevOverride = scene.overrideMaterial
  const create = r._createObjectPipeline
  const origBegin = r._beginPreCompile
  const origFinish = r._finishPreCompile
  const progress = onItem ? (e: ProgressEvent) => onItem(e.loaded, e.total) : undefined

  let activeRestore: { sourceMaterial: THREE.Material | null; snapshot: ShadowOverrideSnapshot } | null = null
  const restoreActive = () => {
    if (!activeRestore) return
    scene.overrideMaterial = prevOverride
    r._currentSourceMaterial = activeRestore.sourceMaterial
    applyShadowOverride(shadowMat, activeRestore.snapshot)
    activeRestore = null
  }

  if (origBegin && origFinish) {
    r._beginPreCompile = function (this: PrecompileRenderer, state: { item?: QueuedCompileItem | null }) {
      origBegin.call(this, state)
      const snap = state?.item?.__shadowOverride
      if (snap) {
        activeRestore = {
          sourceMaterial: this._currentSourceMaterial ?? null,
          snapshot: snapshotShadowOverride(shadowMat, null)
        }
        scene.overrideMaterial = shadowMat
        this._currentSourceMaterial = snap.sourceMaterial
        applyShadowOverride(shadowMat, snap)
      }
    }
    r._finishPreCompile = function (this: PrecompileRenderer) {
      if (activeRestore) {
        restoreActive()
      } else if (this._precompilationState?.item === null) {
        // Collection just finished; restore scene.overrideMaterial before item #0 starts synchronously.
        scene.overrideMaterial = prevOverride
      }
      origFinish.call(this)
    }
  }

  r._createObjectPipeline = function (this: PrecompileRenderer, ...a: unknown[]) {
    create.apply(this, a)
    const queued = this._compilationPromises
    const item = queued?.[queued.length - 1]
    if (item?.precompilationState) {
      item.precompilationState.outputRenderTarget = prevTarget
      if ('outputMRT' in item.precompilationState) item.precompilationState.outputMRT = prevMrt
    }
    if (item && item.material === shadowMat) {
      item.__shadowOverride = snapshotShadowOverride(shadowMat, this._currentSourceMaterial ?? null)
    }
  }

  scene.overrideMaterial = shadowMat
  renderer.setRenderTarget(shadowMap)
  renderer.setMRT(null)
  renderer.depth = shadowMap.depthBuffer
  renderer.stencil = shadowMap.stencilBuffer

  let compilePromise: Promise<void>
  try {
    compilePromise = renderer.compileAsync(scene, shadowCamera, scene, progress)
  } catch (err) {
    restoreActive()
    if (origBegin) delete (r as Partial<PrecompileRenderer>)._beginPreCompile
    if (origFinish) delete (r as Partial<PrecompileRenderer>)._finishPreCompile
    throw err
  } finally {
    delete (r as Partial<PrecompileRenderer>)._createObjectPipeline
    if (r._createObjectPipeline !== create) r._createObjectPipeline = create
    scene.overrideMaterial = prevOverride
    renderer.depth = prevDepth
    renderer.stencil = prevStencil
    renderer.setRenderTarget(prevTarget)
    renderer.setMRT(prevMrt)
    for (const [d, mask] of masked) d.layers.mask = mask
    for (const c of unculled) c.frustumCulled = true
    for (const c of shown) c.visible = false
  }

  return compilePromise.finally(() => {
    restoreActive()
    if (origBegin) {
      delete (r as Partial<PrecompileRenderer>)._beginPreCompile
      if (r._beginPreCompile !== origBegin) r._beginPreCompile = origBegin
    }
    if (origFinish) {
      delete (r as Partial<PrecompileRenderer>)._finishPreCompile
      if (r._finishPreCompile !== origFinish) r._finishPreCompile = origFinish
    }
  })
}

const quadArray = array as unknown as (values: number[]) => { element: (i: unknown) => Parameters<typeof vec4>[0] }
const QUAD_VERTEX_NODE = vec4(
  quadArray([-1, -1, 3.0]).element(vertexIndex),
  quadArray([3.0, -1, -1]).element(vertexIndex),
  0.0,
  1.0
) as THREE.NodeMaterial['vertexNode']

interface RttNodeLike {
  isRTTNode?: boolean
  renderTarget: THREE.RenderTarget
  _quadMesh: THREE.QuadMesh
  setSize: (w: number, h: number) => void
  updateBefore?: (frame: unknown) => void
}

interface BloomNodeInternals {
  _nMips: number
  _renderTargetBright: THREE.RenderTarget
  _renderTargetsHorizontal: THREE.RenderTarget[]
  _renderTargetsVertical: THREE.RenderTarget[]
  _highPassFilterMaterial: THREE.NodeMaterial | null
  _compositeMaterial: THREE.NodeMaterial | null
  _separableBlurMaterials: Array<THREE.NodeMaterial & { colorTexture: { value: THREE.Texture | null } }>
  setSize: (w: number, h: number) => void
  updateBefore?: (frame: unknown) => void
}

interface AoNodeInternals {
  _material: THREE.NodeMaterial | null
  _aoRenderTarget: THREE.RenderTarget
  setSize: (w: number, h: number) => void
  updateBefore?: (frame: unknown) => void
}

interface RenderPipelineInternals {
  outputNode?: { textureNode?: RttNodeLike } | null
  _quadMesh: THREE.QuadMesh
  _update: () => void
}

/**
 * Precompiles the RenderPipeline final composite, FXAA RTT pass, GTAO + depth-aware blur passes, and
 * Bloom passes asynchronously so the first `renderPipeline.render()` hits warm GPU pipelines.
 */
export async function compilePostProcessAsync(
  renderer: THREE.WebGPURenderer,
  renderPipeline: THREE.RenderPipeline,
  scenePassNode: PassNode | null,
  bloomNode: BloomNode | null,
  onItem?: (loaded: number, total: number) => void,
  aoNode?: GTAONode | null,
  aoBlurNode?: unknown | null
): Promise<void> {
  const rp = renderPipeline as unknown as RenderPipelineInternals
  if (!rp._quadMesh || typeof rp._update !== 'function') return
  rp._update()

  const rttCandidate = rp.outputNode?.textureNode
  const rttNode = rttCandidate?.isRTTNode ? rttCandidate : null
  const bloom = bloomNode as unknown as BloomNodeInternals | null
  const ao = aoNode as unknown as AoNodeInternals | null
  const aoBlur = (aoBlurNode as RttNodeLike | null | undefined)?.isRTTNode
    ? (aoBlurNode as RttNodeLike)
    : null

  // Suppress nested updateBefore renders while compiling post-process quads so PassNode/Bloom/GTAO/RTT
  // do not execute synchronous renders during compileAsync.
  const suppressed: Array<{ node: { updateBefore?: (frame: unknown) => void }; hadOwn: boolean; prev: ((frame: unknown) => void) | undefined }> = []
  const suppress = (node: { updateBefore?: (frame: unknown) => void } | null | undefined) => {
    if (!node) return
    suppressed.push({
      node,
      hadOwn: Object.prototype.hasOwnProperty.call(node, 'updateBefore'),
      prev: node.updateBefore
    })
    node.updateBefore = () => {}
  }
  suppress(scenePassNode as unknown as { updateBefore?: (frame: unknown) => void } | null)
  suppress(bloom)
  suppress(ao)
  suppress(aoBlur)
  suppress(rttNode)

  const prevToneMapping = renderer.toneMapping
  const prevColorSpace = renderer.outputColorSpace
  const tempQuad = new THREE.QuadMesh(rp._quadMesh.material as THREE.NodeMaterial)
  let done = 0
  const totalSteps = 1 + (rttNode ? 1 : 0) + (ao ? 1 : 0) + (aoBlur ? 1 : 0) + (bloom ? 2 + bloom._nMips : 0)
  const report = () => onItem?.(done, totalSteps)
  const compileQuad = async (quad: THREE.QuadMesh, target: THREE.RenderTarget | null) => {
    const mat = quad.material as THREE.NodeMaterial
    const prevVertexNode = mat.vertexNode
    mat.vertexNode = QUAD_VERTEX_NODE
    try {
      await compileAgainstTarget(renderer, quad, quad.camera, null, target, null)
    } finally {
      mat.vertexNode = prevVertexNode
    }
    done++
    report()
  }

  renderer.toneMapping = THREE.NoToneMapping
  renderer.outputColorSpace = THREE.ColorManagement.workingColorSpace
  try {
    report()
    // 1. Final RenderPipeline quad (canvas target) — triggers setup() on BloomNode, GTAONode and RTTNodes.
    await compileQuad(rp._quadMesh, null)

    const size = renderer.getDrawingBufferSize(new THREE.Vector2())
    const w = Math.max(1, size.x)
    const h = Math.max(1, size.y)

    // 2. FXAA intermediate RTT pass (rgba16float + depth24plus).
    if (rttNode?._quadMesh?.material && rttNode.renderTarget) {
      rttNode.setSize(w, h)
      await compileQuad(rttNode._quadMesh, rttNode.renderTarget)
    }

    // 2b. Half-res GTAO pass and horizontal depth-aware blur RTT pass.
    if (ao?._material && ao._aoRenderTarget) {
      ao.setSize(w, h)
      tempQuad.material = ao._material
      await compileQuad(tempQuad, ao._aoRenderTarget)
    }
    if (aoBlur?._quadMesh?.material && aoBlur.renderTarget) {
      aoBlur.setSize(w, h)
      await compileQuad(aoBlur._quadMesh, aoBlur.renderTarget)
    }

    // 3. Bloom high-pass, 5 separable blur mip kernels, and composite pass (rgba16float, no-depth).
    if (bloom && bloom._highPassFilterMaterial && bloom._compositeMaterial && bloom._separableBlurMaterials.length >= bloom._nMips) {
      bloom.setSize(w, h)
      tempQuad.material = bloom._highPassFilterMaterial
      await compileQuad(tempQuad, bloom._renderTargetBright)

      let inputTex = bloom._renderTargetBright.texture
      for (let i = 0; i < bloom._nMips; i++) {
        const blurMat = bloom._separableBlurMaterials[i]
        blurMat.colorTexture.value = inputTex
        tempQuad.material = blurMat
        await compileQuad(tempQuad, bloom._renderTargetsHorizontal[i])
        inputTex = bloom._renderTargetsVertical[i].texture
      }

      tempQuad.material = bloom._compositeMaterial
      await compileQuad(tempQuad, bloom._renderTargetsHorizontal[0])
    }
  } finally {
    renderer.toneMapping = prevToneMapping
    renderer.outputColorSpace = prevColorSpace
    for (const s of suppressed) {
      if (s.hadOwn) s.node.updateBefore = s.prev
      else delete s.node.updateBefore
    }
  }
}

/**
 * Compiles `root` against the scene pass (or the canvas without one). With `expose`, the subtree is drawable for the
 * synchronous collection step only: root and the compiled meshes visible, frustum culling off. With `distinct`, only
 * `distinctDrawKinds(root)` compile; the subtree's other meshes leave every layer.
 */
export function compileSubtree(
  renderer: THREE.WebGPURenderer,
  root: THREE.Object3D,
  camera: THREE.Camera,
  scene: THREE.Scene,
  pass: PassNode | null,
  o: { expose: boolean; distinct?: boolean; onItem?: (loaded: number, total: number) => void }
): Promise<void> {
  const culled: THREE.Object3D[] = []
  const masked: [THREE.Object3D, number][] = []
  const hidden: THREE.Object3D[] = []
  const only = o.distinct ? distinctDrawKinds(root) : null
  const keep = only ? new Set<THREE.Object3D>(only) : null
  const wasVisible = root.visible
  if (o.expose) {
    root.traverse((x) => {
      if (!(x as THREE.Mesh).isMesh) return
      if (keep && !keep.has(x)) {
        masked.push([x, x.layers.mask])
        x.layers.mask = 0
      }
      if (x.frustumCulled) {
        x.frustumCulled = false
        culled.push(x)
      }
    })
    root.visible = true
    for (const m of only ?? []) {
      for (let x: THREE.Object3D | null = m; x && x !== root; x = x.parent) {
        if (!x.visible) {
          hidden.push(x)
          x.visible = true
        }
      }
    }
  }
  try {
    return compileAgainstTarget(renderer, root, camera, scene, pass?.renderTarget ?? null, pass?.getMRT() ?? null, o.onItem)
  } finally {
    root.visible = wasVisible
    for (const x of culled) x.frustumCulled = true
    for (const [x, mask] of masked) x.layers.mask = mask
    for (const x of hidden) x.visible = false
  }
}

type PipelineDevice = { createRenderPipelineAsync: (d: { label?: string }) => Promise<unknown> }

/**
 * Precompiles the scene against the scene pass target (its sample count and formats), so the first frame through the
 * render pipeline finds its pipelines built. One batch per top-level scene child; the other batches' drawables are
 * taken off every layer for the synchronous collection step only, so lights and cache keys match a full-scene render.
 */
export async function warmScenePipelines(o: ScenePipelineWarmupOptions): Promise<ScenePipelineWarmupReport> {
  const { renderer, scene, camera, passNode } = o
  scene.updateMatrixWorld(true)

  const seenKeys = new Set<string>()
  const groups = scene.children
    .filter((c) => c.visible)
    .map((root) => {
      const selected: THREE.Object3D[] = []
      root.traverse((x) => {
        if (!isDrawable(x) || x.userData?.skipWarmup) return
        if (!isAncestorChainVisible(x, root)) return
        const key = drawableKindKey(x, false)
        if (seenKeys.has(key)) return
        seenKeys.add(key)
        selected.push(x)
      })
      return { name: root.name || root.type, selected, keep: new Set<THREE.Object3D>(selected) }
    })
    .filter((g) => g.selected.length > 0)

  const target = passNode?.renderTarget ?? null
  const mrt = passNode?.getMRT() ?? null
  const batches: WarmupBatch[] = groups.map((g) => ({
    name: g.name,
    compile: (onItem) => {
      const saved: [THREE.Object3D, number][] = []
      const shown = g.selected.filter((d) => !d.visible)
      for (const d of shown) d.visible = true
      for (const d of collectAllSceneDrawables(scene)) {
        if (g.keep.has(d)) continue
        saved.push([d, d.layers.mask])
        d.layers.mask = 0
      }
      try {
        return compileAgainstTarget(renderer, scene, camera, scene, target, mrt, onItem)
      } finally {
        for (const [d, mask] of saved) d.layers.mask = mask
        for (const d of shown) d.visible = false
      }
    }
  }))

  if (o.csmShadowNode) {
    const csm = o.csmShadowNode
    batches.push({
      name: 'ShadowPass',
      compile: (onItem) => {
        const shadowNode = csm._shadowNodes?.[0]
        if (!shadowNode) return Promise.resolve()
        return compileShadowPassAsync(renderer, scene, shadowNode, onItem)
      }
    })
  }

  if (o.renderPipeline) {
    const rp = o.renderPipeline
    batches.push({
      name: 'PostProcessing',
      compile: (onItem) => compilePostProcessAsync(renderer, rp, passNode, o.bloomNode ?? null, onItem, o.aoNode ?? null, o.aoBlurNode ?? null)
    })
  }

  if (passNode) {
    passNode.renderTarget.samples = passNode.options?.samples ?? renderer.samples
    const size = renderer.getDrawingBufferSize(new THREE.Vector2())
    passNode.setSize(size.x, size.y)
  }

  const t0 = performance.now()
  const spin = '◐◓◑◒'
  let beat = 0
  let latest = { done: 0, total: 0, batch: '', index: 0, count: batches.length }
  const show = () => {
    const secs = ((performance.now() - t0) / 1000).toFixed(1)
    const of = latest.total > 0 ? `${latest.done} / ${latest.total}` : '…'
    o.onStatus(`${spin[beat++ % 4]} Pipelines ${of} · group ${latest.index + 1}/${latest.count} · ${secs} s`, latest.count ? (latest.index + (latest.total ? latest.done / latest.total : 0)) / latest.count : 1)
  }
  const device = (renderer.backend as { device?: PipelineDevice }).device
  const createAsync = device?.createRenderPipelineAsync
  const pending = new Map<string, number>()
  const timings: [string, number][] = []
  if (device && createAsync) {
    device.createRenderPipelineAsync = function (d) {
      const label = d.label ?? 'renderPipeline'
      const t = performance.now()
      pending.set(label, t)
      const p = createAsync.call(this, d)
      const done = () => {
        pending.delete(label)
        timings.push([label, Math.round(performance.now() - t)])
      }
      p.then(done, done)
      return p
    }
  }
  const heartbeat = setInterval(show, 200)
  try {
    const records = await runPipelineWarmup(batches, {
      stallMs: o.stallMs,
      onTick: (t) => {
        latest = t
      },
      onStall: (r) => {
        const waiting = [...pending].map(([label, t]) => `${label} ${Math.round((performance.now() - t) / 1000)} s`).join(', ')
        console.warn(`Pipeline warmup: "${r.name}" made no progress for ${Math.round(r.ms / 1000)} s at ${r.items}/${r.total} (still compiling: ${waiting || 'node build'}); continuing, it finishes in the background.`)
      }
    })
    return { batches: records, slowestPipelines: timings.sort((a, b) => b[1] - a[1]).slice(0, 8) }
  } finally {
    if (device && createAsync) device.createRenderPipelineAsync = createAsync
    clearInterval(heartbeat)
    show()
  }
}
