import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import { describe, expect, it } from 'vitest'
import { appendAll, arrayMax, arrayMin } from '../../core/stackSafe'
import { AssetRegistry } from '../../core/Assets'
import { WorldSpline } from '../../world/WorldSpline'
import { WorldStreamer } from '../../world/WorldStreamer'
import { waterMaterial } from '../../world/water/waterMaterial'
import { createStationKitMaterials } from '../../world/stations/StationKitMaterials'
import { createTrackBedMaterial } from '../../world/trackBedPattern'
import { cutTracks, openingAway, type Trackside } from '../../world/stations/trackside'

function measureNodeTraverse(root: unknown, cap = 50_000): { visits: number; maxDepth: number } {
  if (!root || typeof (root as { getChildren?: unknown }).getChildren !== 'function') {
    return { visits: 0, maxDepth: 0 }
  }
  let visits = 0
  let maxDepth = 0
  const walk = (node: { getChildren?: () => Iterable<unknown> }, depth: number) => {
    visits++
    if (depth > maxDepth) maxDepth = depth
    if (visits > cap) {
      throw new Error(`TSL node graph exceeded traversal cap (${cap}); exponential DAG blowup detected`)
    }
    if (typeof node.getChildren === 'function') {
      for (const child of node.getChildren()) {
        if (child && typeof child === 'object') {
          walk(child as { getChildren?: () => Iterable<unknown> }, depth + 1)
        }
      }
    }
  }
  walk(root as { getChildren?: () => Iterable<unknown> }, 1)
  return { visits, maxDepth }
}

function makeMockGL2() {
  const noop = () => {}
  const base: Record<string, unknown> = {
    VERTEX_SHADER: 35633,
    FRAGMENT_SHADER: 35632,
    COMPILE_STATUS: 35713,
    LINK_STATUS: 35714,
    MAX_TEXTURE_IMAGE_UNITS: 34930,
    MAX_VERTEX_TEXTURE_IMAGE_UNITS: 35660,
    MAX_COMBINED_TEXTURE_IMAGE_UNITS: 35661,
    MAX_TEXTURE_SIZE: 3379,
    MAX_SAMPLES: 36183,
    VERSION: 7938,
    SHADING_LANGUAGE_VERSION: 35724,
    getParameter: (p: number) => (p === 7938 ? 'WebGL 2.0' : p === 35724 ? 'WebGL GLSL ES 3.00' : 16),
    getExtension: () => null,
    getSupportedExtensions: () => [],
    getContextAttributes: () => ({ alpha: true, antialias: false, depth: true, stencil: true }),
    getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
    getError: () => 0,
    isContextLost: () => false
  }
  return new Proxy(base, { get: (t, k) => (k in t ? t[k as string] : noop) })
}

function makeMockCanvas() {
  return {
    width: 64,
    height: 64,
    style: {},
    setAttribute: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    getContext: (type: string) => {
      if (type === 'webgl2') return makeMockGL2()
      return new Proxy(
        {
          getImageData: (_x: number, _y: number, w: number, h: number) => ({
            data: new Uint8ClampedArray(w * h * 4),
            width: w,
            height: h
          }),
          createImageData: (w: number, h: number) => ({
            data: new Uint8ClampedArray(w * h * 4),
            width: w,
            height: h
          }),
          createLinearGradient: () => ({ addColorStop: () => {} }),
          createRadialGradient: () => ({ addColorStop: () => {} }),
          measureText: () => ({ width: 10 })
        } as Record<string, unknown>,
        { get: (t, k) => (k in t ? t[k as string] : () => {}) }
      )
    }
  }
}

describe('iOS JavaScriptCore stack safety', () => {
  it('keeps core TSL shader graphs flat in both Node.traverse() and GLSL Node.build() depth', async () => {
    const prevDoc = (globalThis as Record<string, unknown>).document
    const prevWin = (globalThis as Record<string, unknown>).window
    const mockEl = () => makeMockCanvas()
    ;(globalThis as Record<string, unknown>).document = {
      createElement: mockEl,
      createElementNS: mockEl,
      hidden: false
    }
    ;(globalThis as Record<string, unknown>).window = {
      innerWidth: 393,
      innerHeight: 852,
      devicePixelRatio: 3,
      location: { origin: 'http://localhost', search: '' },
      addEventListener: () => {},
      removeEventListener: () => {}
    }

    const NodeProto = THREE.Node.prototype as unknown as { build: (...a: unknown[]) => unknown }
    const origBuild = NodeProto.build
    let curDepth = 0
    let maxDepth = 0
    NodeProto.build = function (...args: unknown[]) {
      curDepth++
      if (curDepth > maxDepth) maxDepth = curDepth
      try {
        return origBuild.apply(this, args)
      } finally {
        curDepth--
      }
    }

    const renderer = new THREE.WebGPURenderer({ canvas: makeMockCanvas() as unknown as HTMLCanvasElement, forceWebGL: true })
    const spline = new WorldSpline(0)
    const assets = new AssetRegistry()
    const ws = new WorldStreamer(spline, assets)
    const kit = createStationKitMaterials(uniform(1), uniform(0), uniform(0))
    const trackBed = createTrackBedMaterial('#554433', true)
    const water = waterMaterial()
    const terrainMat = ws.getTerrainMaterialDiagnostics().terrainMat

    try {
      await renderer.init()

      // 1. Bounded Node.traverse() visits (previously water=32,636,603 and kitFacade=511,924).
      expect(measureNodeTraverse(water.positionNode).visits).toBeLessThan(1_000)
      expect(measureNodeTraverse(water.colorNode).visits).toBeLessThan(1_000)
      expect(measureNodeTraverse(water.opacityNode).visits).toBeLessThan(1_000)
      expect(measureNodeTraverse(terrainMat.colorNode).visits).toBeLessThan(1_000)
      expect(measureNodeTraverse(terrainMat.normalNode).visits).toBeLessThan(1_000)
      expect(measureNodeTraverse(terrainMat.roughnessNode).visits).toBeLessThan(1_000)
      expect(measureNodeTraverse(kit.facade.colorNode).visits).toBeLessThan(1_000)
      expect(measureNodeTraverse(kit.road.colorNode).visits).toBeLessThan(1_000)

      // 2. Bounded recursive Node.build() stack depth during actual GLSL shader build
      // (previously terrainMat=77 and waterMat=59, overflowing JSC tight stack budgets).
      const geom = new THREE.PlaneGeometry(10, 10)
      geom.setAttribute('aBiomeData', new THREE.BufferAttribute(new Float32Array(16), 4))
      geom.setAttribute('aPatchData', new THREE.BufferAttribute(new Float32Array(16), 4))
      geom.setAttribute('aFlow', new THREE.BufferAttribute(new Float32Array(8), 2))
      geom.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(16), 4))
      geom.setAttribute('span', new THREE.BufferAttribute(new Float32Array(8), 2))
      const scene = new THREE.Scene()
      const camera = new THREE.PerspectiveCamera(50, 0.5, 0.1, 1000)
      const backend = renderer.backend as unknown as {
        createNodeBuilder: (obj: THREE.Object3D, r: THREE.WebGPURenderer) => {
          scene: THREE.Scene
          camera: THREE.Camera
          build: () => void
          fragmentShader?: string
        }
      }

      const measureBuildDepth = (mat: THREE.Material) => {
        curDepth = 0
        maxDepth = 0
        const mesh = new THREE.Mesh(geom, mat)
        const builder = backend.createNodeBuilder(mesh, renderer)
        builder.scene = scene
        builder.camera = camera
        builder.build()
        expect(builder.fragmentShader?.length ?? 0).toBeGreaterThan(200)
        return maxDepth
      }

      expect(measureBuildDepth(terrainMat)).toBeLessThanOrEqual(45)
      expect(measureBuildDepth(water)).toBeLessThanOrEqual(35)
      expect(measureBuildDepth(kit.facade)).toBeLessThanOrEqual(38)
      expect(measureBuildDepth(kit.road)).toBeLessThanOrEqual(35)
      expect(measureBuildDepth(trackBed)).toBeLessThanOrEqual(35)
      geom.dispose()
    } finally {
      NodeProto.build = origBuild
      trackBed.dispose()
      kit.dispose()
      ws.dispose()
      assets.dispose()
      renderer.dispose()
      if (prevDoc === undefined) delete (globalThis as Record<string, unknown>).document
      else (globalThis as Record<string, unknown>).document = prevDoc
      if (prevWin === undefined) delete (globalThis as Record<string, unknown>).window
      else (globalThis as Record<string, unknown>).window = prevWin
    }
  })

  it('handles 150,000-element arrays without variadic spread stack overflow', () => {
    const N = 150_000
    const large = new Array<number>(N)
    for (let i = 0; i < N; i++) large[i] = i - 75_000

    const dst: number[] = []
    appendAll(dst, large)
    expect(dst.length).toBe(N)
    expect(arrayMin(large)).toBe(-75_000)
    expect(arrayMax(large)).toBe(74_999)
    expect(arrayMin(large, 10_000, 20_000)).toBe(-65_000)
    expect(arrayMax(large, 10_000, 20_000)).toBe(-55_001)

    // Large trackside openings & cut polylines must not rely on Math.min/max(...arr).
    const openings = Array.from({ length: 100_000 }, (_, i): [number, number, number] => [i * 10, i * 10 + 4, -2])
    const cut = Array.from({ length: 100_000 }, (_, i): [number, number, number] => [i * 10, 0, -100])
    const ts = {
      startM: 0,
      stepM: 10,
      offsets: [0, 10],
      unitM: 0.1,
      openings,
      cuts: [cut],
      h: new Int8Array(4),
      rows: 1
    } as Trackside
    expect(openingAway(ts, 50_002)).toBe(0)
    expect(cutTracks(ts, 5, 500, 0)).toBeLessThan(5)
  })
})
