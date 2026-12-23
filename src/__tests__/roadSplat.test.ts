import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
// @ts-expect-error -- ESM Node baker module without .d.ts
import { ROAD_SPLAT_CORE_ZERO_M, ROAD_SPLAT_MAX_DIM, bakeRoadSplat, decodeGray4Png, encodeGray4Png } from '../../tools/station-packs/bakeRoadSplat.mjs'
// @ts-expect-error -- ESM Node compiler module without .d.ts
import { compileRoadGraph, serializeRoadGraph } from '../../tools/station-refs/lib/roadGraph.mjs'
import {
  ROAD_MARK_CODE,
  ROAD_NEAR_MAX_M,
  ROAD_ZEBRA_CODE,
  buildRoads,
  newAcc,
  type KitExclusion,
  type KitPlacer,
  type SerializedRoadGraph,
  type StationKitData
} from '../world/stations/StationKitGeometry'
import { StationSurroundingsSystem, type StationSplineLike, type StationSurfaceLike } from '../world/stations/StationSurroundings'
import {
  computeRoadSplatUvTransform,
  evaluateRoadSplatUv,
  roadSplatGrassShare,
  type RoadSplatMeta
} from '../world/stations/roadSplat'

function drain(gen: Generator<void, void, void>): void {
  for (const _ of gen) {
    // run generator to completion
  }
}

function v2Road(cls: number, halfWidthM: number, pts: [number, number][], { bridge = false, oneway = false, layer = 0 } = {}): number[] {
  const encLayer = layer < 0 ? layer + 8 : layer
  const flags = (bridge ? 1 : 0) | (oneway ? 2 : 0) | ((encLayer & 7) << 2)
  const flat: number[] = []
  for (const [a, l] of pts) flat.push(Math.round(a * 10), Math.round(l * 10))
  return [cls, flags, Math.round(halfWidthM * 10), ...flat]
}

function baseKit(roads: number[][], extra: Partial<StationKitData> = {}): StationKitData {
  return {
    v: 1,
    id: 'test-splat',
    name: 'Test Road Splat',
    attribution: 'test',
    license: 'ODbL 1.0',
    travelBearingDeg: 0,
    platformSideInGame: 'left',
    tileM: 250,
    station: null,
    canopies: [],
    a: [],
    b: [],
    c: [],
    d: [],
    roads,
    rM: 10_500,
    skyline: { far: [], outer: [], terrain: [] },
    ...extra
  }
}

const flatPlacer: KitPlacer = {
  fx: 0,
  fz: 1,
  lx: 1,
  lz: 0,
  track: (x, z) => [z, x],
  ground: () => ({ low: 0, mid: 0, high: 0 }),
  line: (along) => ({ x: 0, z: along, lx: 1, lz: 0, y: 0 })
}

describe('Road Stage B2 — corridor Road-Splat SDF baker, UV invariance & lifecycle', () => {
  it('keeps scene-space XZ -> splat UV mapping strictly invariant across arbitrary floating-origin rebasing and station headings', () => {
    const meta: RoadSplatMeta = { w: 2048, h: 1408, minA: -10508, maxA: 4308, minL: -8110, maxL: 2103 }
    const anchor = { x: 128_450.25, z: -312_980.75 }
    const heading = 0.73 // arbitrary rotated station heading (radians)
    const fx = Math.sin(heading)
    const fz = Math.cos(heading)
    const lx = Math.cos(heading)
    const lz = -Math.sin(heading)
    const basis = { fx, fz, lx, lz }

    const testPoints: [number, number][] = [
      [3_200, -450],
      [-7_850, 1_120],
      [2_000, 0],
      [-10_400, -7_900]
    ]
    const origins = [
      { x: 0, z: 0 },
      { x: 125_000, z: -310_000 },
      { x: -4_200_000, z: 1_900_000 },
      { x: 44_771_000, z: -880_000 }
    ]

    for (const [along, left] of testPoints) {
      const wx = anchor.x + fx * along + lx * left
      const wz = anchor.z + fz * along + lz * left
      const expectedU = (along - meta.minA) / (meta.maxA - meta.minA)
      const expectedV = (left - meta.minL) / (meta.maxL - meta.minL)

      for (const originOffset of origins) {
        const xform = computeRoadSplatUvTransform(meta, anchor, originOffset, basis)
        const px = wx - originOffset.x
        const pz = wz - originOffset.z
        const [u, v] = evaluateRoadSplatUv(xform, px, pz)
        expect(u).toBeCloseTo(expectedU, 9)
        expect(v).toBeCloseTo(expectedV, 9)
      }
    }
  })

  it('round-trips 4-bit grayscale PNG encoding deterministically', () => {
    const w = 17
    const h = 9
    const src = new Uint8Array(w * h)
    for (let i = 0; i < src.length; i++) src[i] = (i * 7 + 3) & 0x0f
    const a = encodeGray4Png(w, h, src)
    const b = encodeGray4Png(w, h, src)
    expect(a.equals(b)).toBe(true)
    const dec = decodeGray4Png(a)
    expect(dec.w).toBe(w)
    expect(dec.h).toBe(h)
    expect(Array.from(dec.data)).toEqual(Array.from(src))
  })

  it('bakes valid SDF dimensions/bytes, masks rail ballast, zeros inner core, skips footpaths & tunnels, and omits non-corridor kits', () => {
    // Non-corridor kit (no rM > 2000) returns null.
    const noCorridor = bakeRoadSplat({ kit: baseKit([v2Road(2, 6, [[0, 0], [500, 0]])], { rM: undefined }), placer: flatPlacer, ex: { ballast: [] } })
    expect(noCorridor).toBeNull()

    const kit = baseKit([
      // Inner city road (<= 1.9 km): must NOT appear in splat
      v2Road(2, 6, [[0, 100], [1_200, 100]]),
      // Corridor primary road crossing the live track at along = 3500 m, left in [-400, 400]
      v2Road(2, 7.0, [[3_500, -400], [3_500, 400]]),
      // Parallel motorway along along in [2500, 6000] at left = 250 m
      v2Road(0, 10.0, [[2_500, 250], [6_000, 250]]),
      // Sub-pixel footpath (cls = 9) at left = -250 m: must be excluded
      v2Road(9, 1.5, [[2_500, -250], [6_000, -250]]),
      // Subsurface tunnel road (layer = -1) at left = 350 m: must be excluded
      v2Road(2, 6.0, [[2_500, 350], [6_000, 350]], { layer: -1 })
    ])
    const ex: KitExclusion = {
      trackMinLeft: -12,
      trackMaxLeft: 8,
      trackEndAlong: Infinity,
      boxes: [],
      rails: [],
      ballast: [{ along0: -Infinity, along1: Infinity, left0: -9.2, left1: 4.5 }]
    }

    const baked = bakeRoadSplat({ kit, placer: flatPlacer, ex })
    expect(baked).not.toBeNull()
    expect(baked.meta.w).toBeLessThanOrEqual(ROAD_SPLAT_MAX_DIM)
    expect(baked.meta.h).toBeLessThanOrEqual(ROAD_SPLAT_MAX_DIM)
    expect(baked.meta.maxA).toBeGreaterThan(baked.meta.minA)
    expect(baked.meta.maxL).toBeGreaterThan(baked.meta.minL)
    expect(baked.png.length).toBeGreaterThan(100)
    expect(baked.stats.maskedPixels).toBeGreaterThan(0)

    const { w, h, data } = decodeGray4Png(baked.png)
    expect(w).toBe(baked.meta.w)
    expect(h).toBe(baked.meta.h)

    const sampleAt = (a: number, l: number): number => {
      const px = Math.floor(((a - baked.meta.minA) / (baked.meta.maxA - baked.meta.minA)) * w)
      const py = Math.floor(((l - baked.meta.minL) / (baked.meta.maxL - baked.meta.minL)) * h)
      if (px < 0 || px >= w || py < 0 || py >= h) return 0
      return data[py * w + px]
    }

    // Motorway centerline at (4000, 250) must be solidly inside carriageway (SDF nibble >= 12).
    expect(sampleAt(4_000, 250)).toBeGreaterThanOrEqual(12)
    // Crossing road away from track at (3500, 150) must be inside carriageway.
    expect(sampleAt(3_500, 150)).toBeGreaterThanOrEqual(10)
    // Live rail ballast at (3500, 0) and (3500, -4.4) MUST be masked to zero!
    expect(sampleAt(3_500, 0)).toBe(0)
    expect(sampleAt(3_500, -4.4)).toBe(0)
    // Footpath (cls=9) and tunnel (layer=-1) must be zero.
    expect(sampleAt(4_000, -250)).toBe(0)
    expect(sampleAt(4_000, 350)).toBe(0)

    // Strict zero inside ROAD_SPLAT_CORE_ZERO_M.
    const mPerPxA = (baked.meta.maxA - baked.meta.minA) / w
    const mPerPxL = (baked.meta.maxL - baked.meta.minL) / h
    let innerLeaks = 0
    for (let py = 0; py < h; py++) {
      const l = baked.meta.minL + (py + 0.5) * mPerPxL
      for (let px = 0; px < w; px++) {
        if (data[py * w + px] === 0) continue
        const a = baked.meta.minA + (px + 0.5) * mPerPxA
        if (a * a + l * l < ROAD_SPLAT_CORE_ZERO_M * ROAD_SPLAT_CORE_ZERO_M) innerLeaks++
      }
    }
    expect(innerLeaks).toBe(0)
  })

  it('omits > 2 km corridor 3D ribbons when omitCorridorRoads=true while preserving 0–2 km vector roads, junctions, zebras, and bridges', () => {
    const compiled = compileRoadGraph({
      ways: [
        { cls: 'primary', lanes: 4, pts: [[-100, 80], [0, 80], [100, 80]] },
        { cls: 'residential', pts: [[0, 20], [0, 80], [0, 160]] },
        { cls: 'secondary', bridge: true, layer: 1, pts: [[300, -100], [300, 100]] }
      ],
      rails: [[[0, 0], [400, 0]]],
      crossings: [{ x: 0, y: 92, kind: 'zebra' }]
    })
    const roadGraph = serializeRoadGraph(compiled) as SerializedRoadGraph
    const kit = baseKit([
      v2Road(2, 6.0, [[2_200, 100], [4_500, 100]]),
      v2Road(3, 5.0, [[3_000, -300], [3_000, 300]])
    ])
    const ex: KitExclusion = {
      trackMinLeft: -12,
      trackMaxLeft: 8,
      trackEndAlong: Infinity,
      boxes: [],
      rails: [{ along0: -500, along1: 500, left: 0 }],
      ballast: [{ along0: -500, along1: 500, left0: -9.2, left1: 4.5 }]
    }

    const withCorridor = newAcc()
    drain(buildRoads(kit, flatPlacer, ex, withCorridor, 10_500, { roadGraph, omitCorridorRoads: false }))

    const withoutCorridor = newAcc()
    drain(buildRoads(kit, flatPlacer, ex, withoutCorridor, 10_500, { roadGraph, omitCorridorRoads: true }))

    // Without corridor ribbons: strictly fewer triangles, zero vertices beyond ROAD_NEAR_MAX_M + 20 m,
    // and 0–2 km road, junction, zebra, and bridge deck vertices preserved intact!
    expect(withoutCorridor.idx.length).toBeLessThan(withCorridor.idx.length)
    let maxDist = 0
    let nearBridgeVerts = 0
    let zebraVerts = 0
    let junctionVerts = 0
    for (let i = 0; i < withoutCorridor.pos.length / 3; i++) {
      const x = withoutCorridor.pos[i * 3]
      const y = withoutCorridor.pos[i * 3 + 1]
      const z = withoutCorridor.pos[i * 3 + 2]
      maxDist = Math.max(maxDist, Math.hypot(x, z))
      const code = Math.round(withoutCorridor.tint[i * 4 + 3] * 255)
      if (code === ROAD_ZEBRA_CODE) zebraVerts++
      if (code >= ROAD_MARK_CODE && withoutCorridor.tint[i * 4 + 2] > 0.5) junctionVerts++
      if (code === ROAD_MARK_CODE + 3 && Math.abs(z - 300) < 15 && y > 4.0) nearBridgeVerts++
    }
    expect(maxDist).toBeLessThanOrEqual(ROAD_NEAR_MAX_M + 25)
    expect(zebraVerts).toBeGreaterThanOrEqual(4)
    expect(junctionVerts).toBeGreaterThanOrEqual(4)
    expect(nearBridgeVerts).toBeGreaterThanOrEqual(4)
  })

  it('releases and disposes the splat texture cleanly on kit eviction and mid-load abort (texΔ = 0)', async () => {
    const meta: RoadSplatMeta = { w: 256, h: 256, minA: -5000, maxA: 5000, minL: -5000, maxL: 5000 }
    const origin = new THREE.Vector3(0, 0, 0)
    const spline: StationSplineLike = {
      originOffset: origin,
      getAnchorS: () => 0,
      getRebaseVersion: () => 0,
      sampleLocal: (s) => ({
        worldPos: new THREE.Vector3(0, 0, s),
        tangent: new THREE.Vector3(0, 0, 1),
        flatLeft: new THREE.Vector3(1, 0, 0)
      })
    }
    const surface: StationSurfaceLike = {
      sampleTerrainHeight: () => 0,
      sampleGridTriangleHeight: () => ({ y: 0 }),
      evaluateWorldSurface: (wx, wz) => ({ nearestS: wz, lateralM: -wx, height: 0 })
    }

    const fakeClose = vi.fn()
    const fakeTex = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat)
    ;(fakeTex as unknown as { image: { close: () => void } }).image = { close: fakeClose }
    const disposeSpy = vi.spyOn(fakeTex, 'dispose')
    const events: string[] = []
    disposeSpy.mockImplementation(() => {
      events.push('dispose')
    })
    const onRelease = vi.fn((tex: THREE.Texture) => {
      expect(tex).toBe(fakeTex)
      events.push('release')
    })

    const minimalKitJson = JSON.stringify(baseKit([], { id: 'zurich-hb', rM: 10_500 }))
    let inRange = true
    const surroundings = new StationSurroundingsSystem(
      spline,
      surface,
      { uDaylight: uniform(1), uWetness: uniform(0), uSnowCover: uniform(0) },
      null,
      async () => minimalKitJson,
      async () => {},
      () => (inRange ? [{ id: 'zurich-hb', stopS: 0, along: 0 }] : []),
      async () => null,
      async () => null,
      null,
      async () => ({ bytes: new Uint8Array([1, 2, 3, 4]).buffer, meta }),
      async () => fakeTex,
      onRelease
    )
    surroundings.setBooting(true)
    surroundings.update(0, 0.016)
    for (let attempt = 0; attempt < 100; attempt++) {
      await new Promise((r) => setTimeout(r, 5))
      surroundings.update(0, 0.016)
      if (surroundings.getDiagnostics().stations[0]?.state === 'ready') break
    }

    const active = surroundings.getActiveRoadSplat()
    expect(active).not.toBeNull()
    expect(active!.id).toBe('zurich-hb')
    expect(active!.texture).toBe(fakeTex)
    expect(active!.reveal).toBe(1)

    // Origin shift moves active.originX/originZ identically to scene space.
    origin.set(1234, 0, -5678)
    const shifted = surroundings.getActiveRoadSplat()!
    expect(shifted.originX).toBe(-1234)
    expect(shifted.originZ).toBe(5678)

    // Evict immediately via dropUnlessNear -> onRelease MUST fire strictly BEFORE tex.dispose() + image.close().
    inRange = false
    surroundings.dropUnlessNear(90_000)
    expect(surroundings.getActiveRoadSplat()).toBeNull()
    expect(onRelease).toHaveBeenCalledTimes(1)
    expect(disposeSpy).toHaveBeenCalledTimes(1)
    expect(fakeClose).toHaveBeenCalledTimes(1)
    expect(events).toEqual(['release', 'dispose'])

    // Mid-load abort: if the kit is evicted while decodeRoadSplat is still in flight, the decoded texture is disposed immediately.
    let resolveDecode!: (tex: THREE.Texture | null) => void
    const abortedClose = vi.fn()
    const abortedTex = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat)
    ;(abortedTex as unknown as { image: { close: () => void } }).image = { close: abortedClose }
    const abortedDispose = vi.spyOn(abortedTex, 'dispose')
    let abortInRange = true
    const surroundingsAbort = new StationSurroundingsSystem(
      spline,
      surface,
      { uDaylight: uniform(1), uWetness: uniform(0), uSnowCover: uniform(0) },
      null,
      async () => minimalKitJson,
      async () => {},
      () => (abortInRange ? [{ id: 'zurich-hb', stopS: 0, along: 0 }] : []),
      async () => null,
      async () => null,
      null,
      async () => ({ bytes: new Uint8Array([1, 2, 3, 4]).buffer, meta }),
      () =>
        new Promise<THREE.Texture | null>((res) => {
          resolveDecode = res
        }),
      onRelease
    )
    surroundingsAbort.update(0, 0.016)
    await new Promise((r) => setTimeout(r, 10))
    abortInRange = false
    surroundingsAbort.dropUnlessNear(90_000)
    resolveDecode(abortedTex)
    await new Promise((r) => setTimeout(r, 10))
    expect(abortedDispose).toHaveBeenCalledTimes(1)
    expect(abortedClose).toHaveBeenCalledTimes(1)
    expect(surroundingsAbort.getActiveRoadSplat()).toBeNull()

    surroundingsAbort.dispose()
    surroundings.dispose()
  })

  it('verifies baked zurich-hb roads.png exists in public/packs when packs are present', () => {
    const indexPath = resolve('public/packs/index.json')
    if (!existsSync(indexPath)) return
    const index = JSON.parse(readFileSync(indexPath, 'utf8')) as {
      packs: { id: string; path: string; files: { roads?: { file: string; w: number; h: number; minA: number; maxA: number; minL: number; maxL: number } } }[]
    }
    const zurich = index.packs.find((p) => p.id === 'zurich-hb')
    if (!zurich?.files.roads) return
    const buf = readFileSync(resolve('public/packs', zurich.path, zurich.files.roads.file))
    const dec = decodeGray4Png(buf)
    expect(dec.w).toBe(zurich.files.roads.w)
    expect(dec.h).toBe(zurich.files.roads.h)
    expect(dec.data.some((v: number) => v >= 8)).toBe(true)
  })

  it('keeps grass blades off the roads that the terrain draws, and leaves the kit streets alone', () => {
    const meta: RoadSplatMeta = { w: 1000, h: 1000, minA: -5000, maxA: 5000, minL: -5000, maxL: 5000 }
    const transform = computeRoadSplatUvTransform(meta, { x: 700, z: -300 }, { x: 0, z: 0 }, { fx: 1, fz: 0, lx: 0, lz: 1 })
    const w = 40, h = 40
    const rgba = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++) for (let x = 18; x < 22; x++) rgba[(y * w + x) * 4] = 255
    const patchAt = (x0: number) => ({ transform, meta, x0, y0: 480, w, h, rgba })
    const world = (px: number): [number, number] => [700 - 5000 + px * 10, -300]

    const far = patchAt(780)
    expect(roadSplatGrassShare(far, ...world(800))).toBe(0)
    expect(roadSplatGrassShare(far, ...world(790))).toBe(1)
    expect(roadSplatGrassShare(far, ...world(900))).toBe(1)
    expect(roadSplatGrassShare(patchAt(580), ...world(600))).toBe(1)
  })
})
