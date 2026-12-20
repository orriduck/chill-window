import type * as THREE from 'three/webgpu'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { runPipelineWarmup, type WarmupBatch, type WarmupTick } from '../core/pipelineWarmup'

const steady = (name: string, items: number, stepMs: number): WarmupBatch => ({
  name,
  compile: async (onItem) => {
    for (let i = 1; i <= items; i++) {
      await new Promise((r) => setTimeout(r, stepMs))
      onItem(i, items)
    }
  }
})

describe('runPipelineWarmup', () => {
  afterEach(() => vi.useRealTimers())

  it('logs a batch that makes no progress for the stall time and moves on to the next batch', async () => {
    vi.useFakeTimers()
    const hung: WarmupBatch = {
      name: 'WorldStreamer',
      compile: (onItem) => {
        onItem(1, 3)
        return new Promise(() => {})
      }
    }
    const stalls: string[] = []
    const run = runPipelineWarmup([hung, steady('TrainConsist', 2, 100)], {
      stallMs: 10_000,
      now: () => Date.now(),
      onStall: (r) => stalls.push(`${r.name} ${r.items}/${r.total}`)
    })
    await vi.advanceTimersByTimeAsync(9_999)
    expect(stalls).toEqual([])
    await vi.advanceTimersByTimeAsync(1 + 200)
    const records = await run
    expect(stalls).toEqual(['WorldStreamer 1/3'])
    expect(records.map((r) => [r.name, r.stalled, r.items])).toEqual([
      ['WorldStreamer', true, 1],
      ['TrainConsist', false, 2]
    ])
  })

  it('does not time out a long batch that keeps finishing items', async () => {
    vi.useFakeTimers()
    const run = runPipelineWarmup([steady('StationManager', 30, 900)], { stallMs: 1_000, now: () => Date.now() })
    await vi.advanceTimersByTimeAsync(30 * 900)
    const [rec] = await run
    expect(rec.stalled).toBe(false)
    expect(rec.items).toBe(30)
    expect(rec.ms).toBe(27_000)
    expect(rec.slowestItemMs).toBe(900)
  })

  it('reports running done / total across batches and keeps going after a failed batch', async () => {
    const ticks: WarmupTick[] = []
    const broken: WarmupBatch = { name: 'Broken', compile: () => Promise.reject(new Error('device lost')) }
    const records = await runPipelineWarmup([steady('A', 2, 0), broken, steady('B', 3, 0)], { onTick: (t) => ticks.push(t) })
    expect(records[1].error).toBe('device lost')
    expect(records[1].stalled).toBe(false)
    const last = ticks[ticks.length - 1]
    expect([last.done, last.total, last.batch, last.index, last.count]).toEqual([5, 5, 'B', 2, 3])
  })
})

describe('compileAgainstTarget', () => {
  it('binds the pass target and depth/stencil flags only while compileAsync collects, and restores previous state', async () => {
    const { compileAgainstTarget } = await import('../core/bootPipelineWarmup')
    const passTarget = { name: 'bloomBright', depthBuffer: false, stencilBuffer: false }
    let bound: unknown = null
    let duringCollect: unknown = 'unset'
    let depthDuringCollect: boolean | null = null
    const queue: { precompilationState: { outputRenderTarget: unknown; outputMRT?: unknown } }[] = []
    class FakeRenderer {
      depth = true
      stencil = true
      _compilationPromises: typeof queue | null = null
      getRenderTarget = () => bound
      setRenderTarget = (t: unknown) => {
        bound = t
      }
      getMRT = () => null
      setMRT = () => {}
      _createObjectPipeline() {
        this._compilationPromises?.push({ precompilationState: { outputRenderTarget: bound, outputMRT: null } })
      }
      compileAsync() {
        this._compilationPromises = queue
        duringCollect = bound
        depthDuringCollect = this.depth
        this._createObjectPipeline()
        this._compilationPromises = null
        return Promise.resolve()
      }
    }
    const r = new FakeRenderer()
    const original = r._createObjectPipeline
    await compileAgainstTarget(r as never, {} as never, {} as never, {} as never, passTarget as never, null)
    expect(duringCollect).toBe(passTarget)
    expect(depthDuringCollect).toBe(false)
    expect(r.depth).toBe(true)
    expect(r.stencil).toBe(true)
    expect(queue[0].precompilationState.outputRenderTarget).toBe(null)
    expect(bound).toBe(null)
    expect(r._createObjectPipeline).toBe(original)
    expect(Object.prototype.hasOwnProperty.call(r, '_createObjectPipeline')).toBe(false)
  })

  it('marks fullscreen QuadMesh compiles against canvas with renderContext.fullscreenPass = true', async () => {
    const { compileAgainstTarget } = await import('../core/bootPipelineWarmup')
    const queue: { renderContext: { fullscreenPass: boolean } }[] = []
    class FakeRenderer {
      depth = true
      stencil = false
      _compilationPromises: typeof queue | null = null
      getRenderTarget = () => null
      setRenderTarget = () => {}
      getMRT = () => null
      setMRT = () => {}
      _createObjectPipeline() {
        this._compilationPromises?.push({ renderContext: { fullscreenPass: false } })
      }
      compileAsync() {
        this._compilationPromises = queue
        this._createObjectPipeline()
        this._compilationPromises = null
        return Promise.resolve()
      }
    }
    const r = new FakeRenderer()
    await compileAgainstTarget(r as never, { isQuadMesh: true } as never, {} as never, null, null, null)
    expect(queue[0].renderContext.fullscreenPass).toBe(true)
    expect(Object.prototype.hasOwnProperty.call(r, '_createObjectPipeline')).toBe(false)
  })
})

describe('materialShaderKey & drawableKindKey', () => {
  it('collapses plain materials with identical shader structure and keeps custom TSL shaders distinct', async () => {
    const THREE = await import('three/webgpu')
    const { color, uniform } = await import('three/tsl')
    const { drawableKindKey, materialShaderKey } = await import('../core/bootPipelineWarmup')

    const m1 = new THREE.MeshStandardNodeMaterial({ color: '#aa2222', roughness: 0.4 })
    const m2 = new THREE.MeshStandardNodeMaterial({ color: '#22aa22', roughness: 0.9 })
    expect(materialShaderKey(m1)).toBe(materialShaderKey(m2))

    const u1 = uniform(1.0)
    const u2 = uniform(0.5)
    m1.opacityNode = u1
    m2.opacityNode = u2
    expect(materialShaderKey(m1)).toBe(materialShaderKey(m2))

    const mCustomA = new THREE.MeshStandardNodeMaterial()
    mCustomA.colorNode = color('#ff0000')
    const mCustomB = new THREE.MeshStandardNodeMaterial()
    mCustomB.colorNode = color('#00ff00')
    expect(materialShaderKey(mCustomA)).not.toBe(materialShaderKey(mCustomB))

    const geom = new THREE.BoxGeometry(1, 1, 1)
    const meshCast = new THREE.Mesh(geom, m1)
    meshCast.castShadow = true
    meshCast.receiveShadow = true
    const meshNoCast = new THREE.Mesh(geom, m2)
    meshNoCast.castShadow = false
    meshNoCast.receiveShadow = true
    // Main pass key ignores castShadow so Full/Light meshes sharing a shader collapse to one warmup item.
    expect(drawableKindKey(meshCast, false)).toBe(drawableKindKey(meshNoCast, false))
    // Negative winding stays distinct.
    meshNoCast.scale.set(-1, 1, 1)
    meshNoCast.updateMatrixWorld(true)
    expect(drawableKindKey(meshCast, false)).not.toBe(drawableKindKey(meshNoCast, false))
    geom.dispose()
    m1.dispose()
    m2.dispose()
    mCustomA.dispose()
    mCustomB.dispose()
  })
})

describe('compileShadowPassAsync', () => {
  it('restores scene.overrideMaterial before item #0 and reapplies per-item shadow snapshots safely across yields', async () => {
    const THREE = await import('three/webgpu')
    const { compileShadowPassAsync } = await import('../core/bootPipelineWarmup')

    const scene = new THREE.Scene()
    const geom = new THREE.BoxGeometry(1, 1, 1)
    const srcMat = new THREE.MeshStandardNodeMaterial({ alphaTest: 0.5 })
    const caster = new THREE.Mesh(geom, srcMat)
    caster.castShadow = true
    const nonCaster = new THREE.Mesh(geom, srcMat)
    nonCaster.castShadow = false
    scene.add(caster, nonCaster)

    const shadowMat = new THREE.NodeMaterial() as THREE.NodeMaterial & { _alphaTest: number }
    shadowMat.name = 'ShadowMaterial'
    shadowMat._alphaTest = 0
    const shadowMap = new THREE.RenderTarget(64, 64)
    const shadowCamera = new THREE.OrthographicCamera(-10, 10, 10, -10, 1, 100)

    const observed: { overrideDuringItem: unknown; alphaDuringItem: number; sourceDuringItem: unknown; overrideDuringYield: unknown } = {
      overrideDuringItem: null,
      alphaDuringItem: -1,
      sourceDuringItem: null,
      overrideDuringYield: 'unset'
    }

    type Item = { material: unknown; precompilationState: { outputRenderTarget: unknown } }
    class FakeShadowRenderer {
      depth = true
      stencil = true
      _compilationPromises: Item[] | null = null
      _precompilationState: { item: Item | null } | null = null
      _currentSourceMaterial: unknown = null
      private rt: unknown = null
      getRenderTarget = () => this.rt
      setRenderTarget = (t: unknown) => {
        this.rt = t
      }
      getMRT = () => null
      setMRT = () => {}
      _beginPreCompile(state: { item: Item | null }) {
        this._precompilationState = state
      }
      _finishPreCompile() {
        this._precompilationState = null
      }
      _createObjectPipeline() {
        this._compilationPromises?.push({ material: shadowMat, precompilationState: { outputRenderTarget: this.rt } })
      }
      async compileAsync() {
        // 1. Synchronous collection phase (mirrors Three.js 0.187)
        this._beginPreCompile({ item: null })
        this._compilationPromises = []
        expect(nonCaster.layers.mask).toBe(0)
        expect(caster.layers.mask).toBe(1)
        this._currentSourceMaterial = srcMat
        shadowMat._alphaTest = 0.5
        this._createObjectPipeline()
        shadowMat._alphaTest = 0
        this._currentSourceMaterial = null
        const items = this._compilationPromises
        this._compilationPromises = null
        this._finishPreCompile()

        // 2. Item #0 starts synchronously before first await (the exact trigger for overrideMaterial leaks)
        this._beginPreCompile({ item: items[0] })
        observed.overrideDuringItem = scene.overrideMaterial
        observed.alphaDuringItem = shadowMat._alphaTest
        observed.sourceDuringItem = this._currentSourceMaterial

        // Simulate yield mid-item
        const saved = this._precompilationState!
        this._finishPreCompile()
        observed.overrideDuringYield = scene.overrideMaterial
        await Promise.resolve()
        this._beginPreCompile(saved)
        this._finishPreCompile()
      }
    }

    const r = new FakeShadowRenderer()
    await compileShadowPassAsync(r as never, scene, {
      shadowMap,
      shadow: { camera: shadowCamera },
      getShadowMaterial: () => shadowMat
    })

    expect(observed.overrideDuringItem).toBe(shadowMat)
    expect(observed.alphaDuringItem).toBe(0.5)
    expect(observed.sourceDuringItem).toBe(srcMat)
    expect(observed.overrideDuringYield).toBe(null)
    expect(scene.overrideMaterial).toBe(null)
    expect(r._currentSourceMaterial).toBe(null)
    expect(shadowMat._alphaTest).toBe(0)
    expect(nonCaster.layers.mask).toBe(1)
    expect(Object.prototype.hasOwnProperty.call(r, '_beginPreCompile')).toBe(false)
    expect(Object.prototype.hasOwnProperty.call(r, '_finishPreCompile')).toBe(false)
    expect(Object.prototype.hasOwnProperty.call(r, '_createObjectPipeline')).toBe(false)

    geom.dispose()
    srcMat.dispose()
    shadowMat.dispose()
    shadowMap.dispose()
  })
})

describe('compilePostProcessAsync', () => {
  it('suppresses nested updateBefore passes, compiles quads with NoToneMapping, and restores state', async () => {
    const THREE = await import('three/webgpu')
    const { compilePostProcessAsync } = await import('../core/bootPipelineWarmup')

    const rpMat = new THREE.NodeMaterial()
    const rpQuad = new THREE.QuadMesh(rpMat)
    const rttMat = new THREE.NodeMaterial()
    const rttQuad = new THREE.QuadMesh(rttMat)
    const rttTarget = new THREE.RenderTarget(64, 64)
    let passUpdates = 0
    let rttUpdates = 0
    const fakePass = { updateBefore: () => { passUpdates++ } }
    const fakeRtt = {
      isRTTNode: true,
      renderTarget: rttTarget,
      _quadMesh: rttQuad,
      setSize: () => {},
      updateBefore: () => { rttUpdates++ }
    }
    const fakePipeline = {
      outputNode: { textureNode: fakeRtt },
      _quadMesh: rpQuad,
      _update: () => {}
    }

    const toneMappingsDuringCompile: number[] = []
    const vertexNodesDuringCompile: unknown[] = []
    const fakeRenderer = {
      toneMapping: THREE.AgXToneMapping,
      outputColorSpace: THREE.SRGBColorSpace,
      depth: true,
      stencil: false,
      getRenderTarget: () => null,
      setRenderTarget: () => {},
      getMRT: () => null,
      setMRT: () => {},
      getDrawingBufferSize: (v: THREE.Vector2) => v.set(1280, 720),
      _compilationPromises: null,
      _createObjectPipeline() {},
      compileAsync(root: THREE.Mesh) {
        toneMappingsDuringCompile.push(this.toneMapping)
        vertexNodesDuringCompile.push((root.material as THREE.NodeMaterial).vertexNode)
        fakePass.updateBefore()
        fakeRtt.updateBefore()
        return Promise.resolve()
      }
    }

    await compilePostProcessAsync(fakeRenderer as never, fakePipeline as never, fakePass as never, null)
    expect(passUpdates).toBe(0)
    expect(rttUpdates).toBe(0)
    expect(toneMappingsDuringCompile).toEqual([THREE.NoToneMapping, THREE.NoToneMapping])
    expect(vertexNodesDuringCompile.every(Boolean)).toBe(true)
    expect(fakeRenderer.toneMapping).toBe(THREE.AgXToneMapping)
    expect(fakeRenderer.outputColorSpace).toBe(THREE.SRGBColorSpace)
    expect(rpMat.vertexNode).toBe(null)
    expect(rttMat.vertexNode).toBe(null)

    // Restored updateBefore hooks work again after compilation finishes.
    fakePass.updateBefore()
    fakeRtt.updateBefore()
    expect(passUpdates).toBe(1)
    expect(rttUpdates).toBe(1)

    rpMat.dispose()
    rttMat.dispose()
    rttTarget.dispose()
  })
})
