import * as THREE from 'three/webgpu'
import type { PassNode } from 'three/webgpu'
import { type AssetRegistry, type ModelKey, getAllSharedConsolidatedTrimMaterials } from './Assets'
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
  const pos = at.clone().add(new THREE.Vector3(0, 1.5, 0))
  for (const mat of [...deferredMats, ...getAllSharedConsolidatedTrimMaterials()]) {
    const m = new THREE.Mesh((mat as THREE.MeshStandardNodeMaterial).vertexColors ? vcProxyGeom : proxyGeom, mat)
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
  }
}

const isDrawable = (o: THREE.Object3D): boolean => {
  const d = o as Partial<THREE.Mesh & THREE.Points & THREE.Line & THREE.Sprite>
  return Boolean(d.isMesh || d.isPoints || d.isLine || d.isSprite)
}

export interface ScenePipelineWarmupOptions {
  renderer: THREE.WebGPURenderer
  scene: THREE.Scene
  camera: THREE.Camera
  passNode: PassNode | null
  onStatus: (text: string, fraction: number) => void
  stallMs?: number
}

export interface ScenePipelineWarmupReport {
  batches: WarmupBatchRecord[]
  slowestPipelines: [string, number][]
}

type PrecompileRenderer = {
  _createObjectPipeline: (...a: unknown[]) => void
  _compilationPromises: { precompilationState?: { outputRenderTarget: unknown } }[] | null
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
  scene: THREE.Scene,
  target: THREE.RenderTarget | null,
  mrt: ReturnType<PassNode['getMRT']>,
  onItem?: (loaded: number, total: number) => void
): Promise<void> {
  const progress = onItem ? (e: ProgressEvent) => onItem(e.loaded, e.total) : undefined
  if (!target) return renderer.compileAsync(root, camera, scene, progress)
  const r = renderer as unknown as PrecompileRenderer
  const prevTarget = renderer.getRenderTarget()
  const prevMrt = renderer.getMRT()
  const create = r._createObjectPipeline
  r._createObjectPipeline = function (this: PrecompileRenderer, ...a: unknown[]) {
    create.apply(this, a)
    const queued = this._compilationPromises
    const item = queued?.[queued.length - 1]
    if (item?.precompilationState) item.precompilationState.outputRenderTarget = prevTarget
  }
  renderer.setRenderTarget(target)
  renderer.setMRT(mrt)
  try {
    return renderer.compileAsync(root, camera, scene, progress)
  } finally {
    delete (r as Partial<PrecompileRenderer>)._createObjectPipeline
    if (r._createObjectPipeline !== create) r._createObjectPipeline = create
    renderer.setRenderTarget(prevTarget)
    renderer.setMRT(prevMrt)
  }
}

/** One mesh per material, vertex layout, draw kind, shadow flags and winding: the meshes that need distinct pipelines. */
export function distinctDrawKinds(root: THREE.Object3D): THREE.Mesh[] {
  root.updateMatrixWorld(true)
  const seen = new Set<string>()
  const picks: THREE.Mesh[] = []
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    const key = [
      mats.map((x) => x.uuid).join(','),
      Object.keys(m.geometry.attributes).sort().join(','),
      m.geometry.index !== null,
      (m as THREE.InstancedMesh).isInstancedMesh === true,
      m.castShadow,
      m.receiveShadow,
      m.matrixWorld.determinant() < 0
    ].join('|')
    if (seen.has(key)) return
    seen.add(key)
    picks.push(m)
  })
  return picks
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
  const groups = scene.children
    .filter((c) => c.visible)
    .map((root) => {
      const drawables: THREE.Object3D[] = []
      root.traverse((x) => {
        if (isDrawable(x)) drawables.push(x)
      })
      return { name: root.name || root.type, drawables }
    })
    .filter((g) => g.drawables.length > 0)

  const target = passNode?.renderTarget ?? null
  const mrt = passNode?.getMRT() ?? null
  const batches: WarmupBatch[] = groups.map((g) => ({
    name: g.name,
    compile: (onItem) => {
      const saved: [THREE.Object3D, number][] = []
      const shown = g.drawables.filter((d) => !d.visible)
      for (const d of shown) d.visible = true
      for (const other of groups) {
        if (other === g) continue
        for (const d of other.drawables) {
          saved.push([d, d.layers.mask])
          d.layers.mask = 0
        }
      }
      try {
        return compileAgainstTarget(renderer, scene, camera, scene, target, mrt, onItem)
      } finally {
        for (const [d, mask] of saved) d.layers.mask = mask
        for (const d of shown) d.visible = false
      }
    }
  }))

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
    o.onStatus(`${spin[beat++ % 4]} Pipelines ${of} · group ${latest.index + 1}/${latest.count} · ${secs} s`, latest.count ? latest.index / latest.count : 1)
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
