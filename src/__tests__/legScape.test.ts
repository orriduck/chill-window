import { readFileSync } from 'node:fs'
import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import type { AssetRegistry } from '../core/Assets'
import { buildSettlementApproachCluster, createStructureMaterials } from '../world/WorldStructures'
import { GRASS, buildRingB, groundClasses, newAcc, type KitPlacer, type StationKitData } from '../world/stations/StationKitGeometry'
import { applyLegScape, legLakeOverStop, legScapeCover, legScapeShare } from '../world/legScape'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { WorldSpline, computeTunnelFactor } from '../world/WorldSpline'

function ground(at: number) {
  const spline = new WorldSpline(at)
  spline.recenterOriginImmediate(at)
  const surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(at)
  const p = spline.sampleLocal(at)
  return { spline, surface, over: (lat: number) => surface.evaluateWorldSurface(p.worldPos.x + p.flatRight.x * lat, p.worldPos.z + p.flatRight.z * lat).height - p.worldPos.y }
}

describe('measured land beside the open line Zürich-Sargans', () => {
  it('has Lake Zürich and the Walensee on the left of the line, below the rail', () => {
    for (const at of [15_000, 20_000, 70_000]) {
      expect(legScapeCover(at, -800)?.lake).toBe(true)
      expect(legScapeCover(at, 400)?.lake).toBe(false)
      expect(legLakeOverStop(at)).toBeTypeOf('number')
      expect(ground(at).over(-800)).toBeLessThan(0)
    }
    expect(legLakeOverStop(50_000)).toBeNull()
  })

  it('raises the Churfirsten over the Walensee and keeps the Linth plain flat', () => {
    const walensee = ground(70_000), plain = ground(50_000)
    expect(Math.max(...[2_600, 3_400, 4_200, 5_000].map((d) => walensee.over(-d)))).toBeGreaterThan(500)
    for (const lat of [-400, -200, 200, 400]) expect(Math.abs(plain.over(lat))).toBeLessThan(12)
  })

  it('leaves every other line and the track bed alone', () => {
    for (const s of [5_000, 98_000, 570_000, 12_990_000]) {
      expect(legScapeShare(s)).toBe(0)
      expect(legScapeCover(s, 200)).toBeNull()
      expect(legLakeOverStop(s)).toBeUndefined()
      expect(applyLegScape(7, s, 300, 0, 0, 0, 0)).toBe(7)
    }
    for (const lat of [-9, 0, 4, 13]) expect(applyLegScape(7, 30_000, lat, 0, 0, 0, 0)).toBe(7)
  })

  it('makes no cliff through the far hills on the inner side of a bend', () => {
    const { spline, surface } = ground(63_000)
    const p = spline.sampleLocal(63_000)
    let last: number | null = null
    for (let along = -900; along <= 900; along += 20) {
      const x = p.worldPos.x + p.tangent.x * along + p.flatRight.x * 1_300, z = p.worldPos.z + p.tangent.z * along + p.flatRight.z * 1_300
      const h = surface.evaluateWorldSurface(x, z).height
      if (last !== null) expect(Math.abs(h - last)).toBeLessThan(45)
      last = h
    }
  })

  it('keeps the mountains in view through the stop at Sargans', () => {
    const { over } = ground(91_100)
    expect(Math.max(...[2_200, 3_000, 4_000].flatMap((d) => [over(-d), over(d)]))).toBeGreaterThan(400)
    expect(legScapeCover(91_100, 200)).toBeNull()
  })

  it('puts no hill over the short space under a road bridge', () => {
    expect(computeTunnelFactor(12_405)).toBe(0)
    expect(computeTunnelFactor(63_000)).toBe(1)
  })

  it('closes the skyline of Sargans with the mountains beyond the height grid of its kit', () => {
    const kit = JSON.parse(readFileSync('public/stations/sargans.json', 'utf8')) as StationKitData
    expect(Math.min(...kit.skyline!.terrain!.map((v) => v ?? 0))).toBeGreaterThan(2)
  })

  it('gives a small town gardens where a city has paving', () => {
    const block = [100, 0, 0, 18, 0, 18, 20, 0, 20]
    const b = Array.from({ length: 9 }, (_, k) => block.map((v, i) => (i === 0 ? v : v + 40 * (i % 2 ? k % 3 : Math.floor(k / 3)))))
    expect(groundClasses({ b })(60, 60, 1, 1)).not.toBe(GRASS)
    expect(groundClasses({ b, gardenCover: 0.3 })(60, 60, 1, 1)).toBe(GRASS)
  })

  it('puts no building of a kit on a steep slope', () => {
    const row = [80, 0, 200, 20, 200, 20, 220, 0, 220]
    const count = (slope: number, maxSlope?: number) => {
      const at = (x: number) => ({ low: x * slope, mid: x * slope, high: x * slope })
      const placer: KitPlacer = { fx: 1, fz: 0, lx: 0, lz: 1, maxSlope, track: (x, z) => [x, z], ground: at, line: (a) => ({ x: a, z: 0, lx: 0, lz: 1 }) }
      const out: never[] = []
      for (const _ of buildRingB({ b: [row] } as unknown as StationKitData, placer, { trackMinLeft: -12, trackMaxLeft: 8, trackEndAlong: Infinity, boxes: [], rails: [], ballast: [] }, 500, new Map([['0,0', newAcc()]]), out)) void _
      return out.length
    }
    expect(count(0.1, 0.36)).toBe(1)
    expect(count(0.7, 0.36)).toBe(0)
    expect(count(0.7)).toBe(1)
  })

  it('builds light plaster villages on this line and keeps the timber ones elsewhere', () => {
    const mats = createStructureMaterials(null, new THREE.MeshStandardNodeMaterial(), new THREE.MeshStandardNodeMaterial())
    const used = (at: number) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 6, 8), new THREE.MeshStandardNodeMaterial({ name: 'wall_primary' }))
      const bound = new Set<THREE.Material>()
      const assets = {
        hasModel: () => true,
        cloneModel: () => {
          const g = new THREE.Group(), m = wall.clone()
          Object.defineProperty(m, 'material', { get: () => wall.material, set: (v: THREE.Material) => void bound.add(v) })
          return g.add(m)
        }
      } as unknown as AssetRegistry
      buildSettlementApproachCluster('town', 'swiss-gleishalle', new WorldSpline(at).sampleLocal(at), 40, mats, assets, 1, 'regional')
      return bound
    }
    expect([...used(50_000)].every((m) => mats.plasterMats.includes(m as never))).toBe(true)
    expect([...used(570_000)].some((m) => mats.chaletWallMats.includes(m as never))).toBe(true)
  })
})
