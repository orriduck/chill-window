import * as THREE from 'three/webgpu'
import type { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'

export const BASIS_TRANSCODER_PATH = '/basis/'

type LoaderMode = 'compressed' | 'rgba'

export interface DecodedKtx2Rgba {
  data: Uint8Array
  width: number
  height: number
}

interface Ktx2RuntimeConfig {
  renderer: THREE.WebGPURenderer | null
  workerLimit: number
}

const runtimeConfig: Ktx2RuntimeConfig = {
  renderer: null,
  workerLimit: 2
}

const RGBA_ONLY_RENDERER = {
  isWebGPURenderer: true,
  hasFeature: () => false
} as unknown as THREE.WebGPURenderer

let ktx2ModulePromise: Promise<typeof import('three/examples/jsm/loaders/KTX2Loader.js')> | null = null
let activeMode: LoaderMode | null = null
let activeLoaderPromise: Promise<KTX2Loader> | null = null
let activeLoaderInstance: KTX2Loader | null = null
let inFlightCount = 0

const pendingQueue: Record<LoaderMode, Array<() => void>> = {
  compressed: [],
  rgba: []
}

/**
 * Configure the renderer & worker cap used by the shared lazy KTX2Loader pool.
 * Safe to call multiple times (e.g. during Engine init or test resets).
 */
export function configureKtx2Loader(renderer: THREE.WebGPURenderer | null, workerLimit = 2): void {
  const nextLimit = Math.max(1, Math.floor(workerLimit))
  const changed = runtimeConfig.renderer !== renderer || runtimeConfig.workerLimit !== nextLimit
  runtimeConfig.renderer = renderer
  runtimeConfig.workerLimit = nextLimit
  if (changed && activeMode === 'compressed' && inFlightCount === 0) {
    disposeActiveLoader()
  }
}

export function disposeKtx2LoaderPool(): void {
  if (inFlightCount === 0) {
    disposeActiveLoader()
  }
}

function disposeActiveLoader(): void {
  if (activeLoaderInstance) {
    try {
      activeLoaderInstance.dispose()
    } catch {
      // ignore dispose errors on already-torn-down workers
    }
  }
  activeLoaderInstance = null
  activeLoaderPromise = null
  activeMode = null
}

function loadKtx2Class(): Promise<typeof import('three/examples/jsm/loaders/KTX2Loader.js')> {
  ktx2ModulePromise ??= import('three/examples/jsm/loaders/KTX2Loader.js')
  return ktx2ModulePromise
}

function createLoaderForMode(mode: LoaderMode): Promise<KTX2Loader> {
  return loadKtx2Class().then(({ KTX2Loader: KTX2LoaderCtor }) => {
    const loader = new KTX2LoaderCtor()
      .setWorkerLimit(runtimeConfig.workerLimit)
      .setTranscoderPath(BASIS_TRANSCODER_PATH)
    if (mode === 'rgba' || !runtimeConfig.renderer) {
      loader.detectSupport(RGBA_ONLY_RENDERER)
    } else {
      loader.detectSupport(runtimeConfig.renderer)
    }
    activeLoaderInstance = loader
    return loader
  })
}

function pumpQueues(): void {
  if (inFlightCount > 0) return
  const other: LoaderMode | null = activeMode === 'compressed' ? 'rgba' : activeMode === 'rgba' ? 'compressed' : null

  if (other && pendingQueue[other].length > 0) {
    disposeActiveLoader()
    activeMode = other
    activeLoaderPromise = createLoaderForMode(other)
    const batch = pendingQueue[other].splice(0)
    for (const start of batch) start()
    return
  }

  if (activeMode && pendingQueue[activeMode].length > 0) {
    const batch = pendingQueue[activeMode].splice(0)
    for (const start of batch) start()
    return
  }

  if (!activeMode) {
    const nextMode: LoaderMode | null =
      pendingQueue.compressed.length > 0 ? 'compressed' : pendingQueue.rgba.length > 0 ? 'rgba' : null
    if (nextMode) {
      activeMode = nextMode
      activeLoaderPromise = createLoaderForMode(nextMode)
      const batch = pendingQueue[nextMode].splice(0)
      for (const start of batch) start()
    }
  }
}

function runWithLoader<T>(mode: LoaderMode, task: (loader: KTX2Loader) => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      inFlightCount++
      const loaderPromise = activeLoaderPromise
      if (!loaderPromise) {
        inFlightCount--
        reject(new Error('[KTX2] Loader failed to initialize'))
        pumpQueues()
        return
      }
      loaderPromise
        .then((loader) => task(loader))
        .then(
          (value) => {
            inFlightCount--
            resolve(value)
            pumpQueues()
          },
          (err) => {
            inFlightCount--
            reject(err)
            pumpQueues()
          }
        )
    }

    const other: LoaderMode = mode === 'compressed' ? 'rgba' : 'compressed'
    if (activeMode === null) {
      activeMode = mode
      activeLoaderPromise = createLoaderForMode(mode)
      start()
    } else if (activeMode === mode && pendingQueue[other].length === 0) {
      start()
    } else {
      pendingQueue[mode].push(start)
    }
  })
}

/**
 * Load a `.ktx2` texture into a GPU-compressed `THREE.CompressedTexture` (BC7/ETC2/ASTC/BC1/BC3
 * matching the active WebGPU/WebGL renderer) using the single shared lazy `KTX2Loader` pool.
 */
export function loadKtx2Texture(url: string): Promise<THREE.Texture> {
  return runWithLoader('compressed', async (loader) => {
    const tex = (await loader.loadAsync(url)) as THREE.Texture
    tex.flipY = false
    return tex
  })
}

/**
 * Transcode a `.ktx2` texture to uncompressed RGBA8 mip-0 pixels on CPU for systems that require
 * direct pixel readback (e.g. `TerrainPbrArrayPack` or `@casmo/tree.js` neutral leaf synthesis).
 * Serialized against the compressed loader so only one `KTX2Loader` instance is ever active.
 */
export function loadKtx2RgbaPixels(url: string): Promise<DecodedKtx2Rgba> {
  return runWithLoader('rgba', async (loader) => {
    const tex = (await loader.loadAsync(url)) as THREE.CompressedTexture
    const mip0 = tex.mipmaps?.[0]
    if (!mip0?.data || mip0.width <= 0 || mip0.height <= 0) {
      tex.dispose()
      throw new Error(`[KTX2] Missing RGBA mip0 data for ${url}`)
    }
    const raw = mip0.data as ArrayBufferView
    const data =
      raw instanceof Uint8Array
        ? new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength).slice()
        : new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength).slice()
    const width = mip0.width
    const height = mip0.height
    tex.dispose()
    return { data, width, height }
  })
}
