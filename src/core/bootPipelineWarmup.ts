import * as THREE from 'three/webgpu'
import type { PassNode } from 'three/webgpu'
import { type AssetRegistry, type ModelKey, getAllSharedConsolidatedTrimMaterials } from './Assets'
import { runPipelineWarmup, type WarmupBatch, type WarmupBatchRecord } from './pipelineWarmup'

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

/**
 * Precompiles the scene against the scene pass target (its sample count and formats), so the first frame through the
 * render pipeline finds its pipelines built. Runs only while no frame renders: the pass target stays bound in between.
 * One batch per top-level scene child; the other batches' drawables are taken off every layer for the synchronous
 * collection step only, so lights and cache keys match a full-scene render.
 */
export interface ScenePipelineWarmupReport {
  batches: WarmupBatchRecord[]
  slowestPipelines: [string, number][]
}

type PipelineDevice = { createRenderPipelineAsync: (d: { label?: string }) => Promise<unknown> }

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

  const batches: WarmupBatch[] = groups.map((g) => ({
    name: g.name,
    compile: (onItem) => {
      const saved: [THREE.Object3D, number][] = []
      for (const other of groups) {
        if (other === g) continue
        for (const d of other.drawables) {
          saved.push([d, d.layers.mask])
          d.layers.mask = 0
        }
      }
      try {
        return renderer.compileAsync(scene, camera, null, (e: ProgressEvent) => onItem(e.loaded, e.total))
      } finally {
        for (const [d, mask] of saved) d.layers.mask = mask
      }
    }
  }))

  const prevTarget = renderer.getRenderTarget()
  const prevMrt = renderer.getMRT()
  if (passNode) {
    passNode.renderTarget.samples = passNode.options?.samples ?? renderer.samples
    const size = renderer.getDrawingBufferSize(new THREE.Vector2())
    passNode.setSize(size.x, size.y)
    renderer.setRenderTarget(passNode.renderTarget)
    renderer.setMRT(passNode.getMRT())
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
    if (passNode) {
      renderer.setRenderTarget(prevTarget)
      renderer.setMRT(prevMrt)
    }
  }
}
