import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as THREE from 'three/webgpu'

interface FakeInstance {
  mode: 'compressed' | 'rgba' | 'unknown'
  workerLimit: number
  disposed: boolean
}

const loaderState = {
  instances: [] as FakeInstance[],
  activeCount: 0,
  maxActiveCount: 0,
  failNextDetectSupport: false,
  deferLoad: false,
  pendingResolvers: [] as Array<() => void>
}

vi.mock('three/examples/jsm/loaders/KTX2Loader.js', () => {
  class FakeKTX2Loader {
    private readonly record: FakeInstance = {
      mode: 'unknown',
      workerLimit: 0,
      disposed: false
    }

    constructor() {
      loaderState.instances.push(this.record)
      loaderState.activeCount++
      loaderState.maxActiveCount = Math.max(loaderState.maxActiveCount, loaderState.activeCount)
    }

    setWorkerLimit(limit: number) {
      this.record.workerLimit = limit
      return this
    }

    setTranscoderPath(_path: string) {
      return this
    }

    detectSupport(renderer: { hasFeature?: (f: string) => boolean }) {
      if (loaderState.failNextDetectSupport) {
        loaderState.failNextDetectSupport = false
        throw new Error('simulated detectSupport failure')
      }
      this.record.mode = renderer?.hasFeature?.('texture-compression-bc') ? 'compressed' : 'rgba'
      return this
    }

    async loadAsync(url: string) {
      if (loaderState.deferLoad) {
        await new Promise<void>((resolve) => {
          loaderState.pendingResolvers.push(resolve)
        })
      }
      if (this.record.disposed) {
        throw new Error(`Loaded on disposed KTX2Loader for ${url}`)
      }
      const data = new Uint8Array(4 * 2 * 2).fill(128)
      return {
        url,
        flipY: true,
        mipmaps: [{ data, width: 2, height: 2 }],
        dispose: () => {}
      }
    }

    dispose() {
      if (!this.record.disposed) {
        this.record.disposed = true
        loaderState.activeCount--
      }
    }
  }

  return { KTX2Loader: FakeKTX2Loader }
})

import {
  configureKtx2Loader,
  disposeKtx2LoaderPool,
  loadKtx2RgbaPixels,
  loadKtx2Texture
} from '../../core/ktx2Loader'

const FAKE_COMPRESSED_RENDERER = {
  isWebGPURenderer: true,
  hasFeature: (feature: string) => feature === 'texture-compression-bc'
} as unknown as THREE.WebGPURenderer

function withTimeout<T>(promise: Promise<T>, label: string, ms = 300): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error(`Timed out waiting for ${label} (deadlock)`)), ms)
    })
  ])
}

describe('ktx2Loader serialized pool', () => {
  beforeEach(() => {
    disposeKtx2LoaderPool()
    loaderState.instances = []
    loaderState.activeCount = 0
    loaderState.maxActiveCount = 0
    loaderState.failNextDetectSupport = false
    loaderState.deferLoad = false
    loaderState.pendingResolvers = []
    configureKtx2Loader(FAKE_COMPRESSED_RENDERER, 2)
  })

  afterEach(() => {
    disposeKtx2LoaderPool()
  })

  it('switches cleanly between compressed and RGBA modes after going idle (prevents boot 56% deadlock)', async () => {
    // 1. Compressed texture loads complete and pool goes idle (inFlightCount === 0, activeMode === 'compressed').
    const compressedTex = await withTimeout(
      loadKtx2Texture('/textures/pbr/ashlar-stone_albedo.ktx2'),
      'initial compressed texture'
    )
    expect(compressedTex.flipY).toBe(false)

    // 2. TreeJsForestLayer requests RGBA pixels while pool is idle in compressed mode.
    const rgba = await withTimeout(
      loadKtx2RgbaPixels('/textures/foliage/bark_conifer_albedo.ktx2'),
      'RGBA decode after idle compressed'
    )
    expect(rgba.width).toBe(2)
    expect(rgba.height).toBe(2)
    expect(rgba.data.byteLength).toBe(16)

    // 3. Subsequent compressed texture (e.g. ShoreDressing or late region texture) after idle RGBA mode.
    const laterCompressed = await withTimeout(
      loadKtx2Texture('/textures/foliage/bark_birch_albedo.ktx2'),
      'compressed load after idle RGBA'
    )
    expect(laterCompressed.flipY).toBe(false)

    // Single serialized KTX2Loader invariant: never more than 1 live loader instance.
    expect(loaderState.maxActiveCount).toBe(1)
    expect(loaderState.instances.map((i) => i.mode)).toEqual(['compressed', 'rgba', 'compressed'])
  })

  it('serializes overlapping compressed and RGBA batches without deadlocking or duplicating workers', async () => {
    loaderState.deferLoad = true

    const p1 = loadKtx2Texture('/textures/pbr/a.ktx2')
    const p2 = loadKtx2RgbaPixels('/textures/foliage/b.ktx2')
    const p3 = loadKtx2Texture('/textures/pbr/c.ktx2')

    // Drain deferred resolvers in rounds until all settle.
    const drain = async () => {
      for (let round = 0; round < 10; round++) {
        await Promise.resolve()
        await new Promise((r) => setTimeout(r, 5))
        const batch = loaderState.pendingResolvers.splice(0)
        for (const fn of batch) fn()
      }
    }

    const [, [t1, px2, t3]] = await withTimeout(
      Promise.all([drain(), Promise.all([p1, p2, p3])]),
      'overlapping mixed batches',
      1000
    )

    expect(t1.flipY).toBe(false)
    expect(px2.width).toBe(2)
    expect(t3.flipY).toBe(false)
    expect(loaderState.maxActiveCount).toBe(1)
  })

  it('recovers cleanly if loader initialization throws', async () => {
    loaderState.failNextDetectSupport = true

    await expect(loadKtx2Texture('/textures/pbr/fail.ktx2')).rejects.toThrow('simulated detectSupport failure')

    const recoveredSameMode = await withTimeout(
      loadKtx2Texture('/textures/pbr/recover.ktx2'),
      'same-mode recovery after failed init'
    )
    expect(recoveredSameMode.flipY).toBe(false)

    const recoveredCrossMode = await withTimeout(
      loadKtx2RgbaPixels('/textures/foliage/recover.ktx2'),
      'cross-mode recovery after failed init'
    )
    expect(recoveredCrossMode.width).toBe(2)
    expect(loaderState.maxActiveCount).toBe(1)
  })
})
