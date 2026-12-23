import { readFileSync } from 'node:fs'
import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { TOWNS } from '../generated/lines/zurich-sargans/towns'
import { LegTowns, decodeTowns } from '../world/stations/LegTowns'
import { GRASS, buildRingB, groundClasses, newAcc, type KitPlacer, type StationKitData } from '../world/stations/StationKitGeometry'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { applyLegScape, legLakeOverStop, legLineAt, legScapeCover, legScapePast, legScapeShare, legScapeStopS } from '../world/legScape'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { WorldSpline, computeTunnelFactor, evaluateElevation } from '../world/WorldSpline'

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

  it('makes no cliff where the line curls and comes near again 10 km farther on', () => {
    const at = getStationStopS(getStationIndexById('innsbruck-hbf')) - 11_000
    const { spline, surface } = ground(at), p = spline.sampleLocal(at)
    for (const yaw of [15, 20, 25, 30]) {
      const c = Math.cos((yaw * Math.PI) / 180), q = Math.sin((yaw * Math.PI) / 180)
      let last: number | null = null
      for (let d = 1_600; d <= 5_000; d += 50) {
        const h = surface.sampleTerrainHeight(p.worldPos.x + (p.tangent.x * c + p.flatRight.x * q) * d, p.worldPos.z + (p.tangent.z * c + p.flatRight.z * q) * d)
        if (last !== null) expect(Math.abs(h - last), `${yaw} deg, ${d} m`).toBeLessThan(110)
        last = h
      }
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

  it('stands the real houses on the ground beside the track, thinning out only where the towns do', () => {
    const houses = decodeTowns(TOWNS)
    const near = (from: number, to: number) => houses.filter((h) => h.past >= from && h.past < to && Math.abs(h.lateralM) < 750).length
    expect(houses.every((h, i) => i === 0 || h.past >= houses[i - 1].past)).toBe(true)
    expect(houses.every((h) => (h.lateralM > 0 ? h.lateralM - 12.5 : -h.lateralM - 8.5) >= Math.min(h.widthM, h.lengthM) / 2)).toBe(true)
    for (let k = 11_000; k < 26_000; k += 2_000) expect(near(k, k + 2_000)).toBeGreaterThan(250)

    const at = 13_000 + 13_000 - legScapePast(13_000, 0)!
    const spline = new WorldSpline(at), surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(at)
    const towns = new LegTowns(spline, surface, new THREE.MeshStandardNodeMaterial()), { group } = towns
    ;Object.assign(towns, { line: legLineAt(at, 0)!.line, houses: houses.filter((h) => h.past > 12_000 && h.past < 13_000) })
    towns.update(at, 1, 60_000)
    const meshes: THREE.Mesh[] = []
    group.traverse((o) => { if (o instanceof THREE.Mesh) meshes.push(o) })
    expect(meshes).toHaveLength(1)
    expect(meshes[0].geometry.getAttribute('position').count).toBeGreaterThan(5_000)
    const m = meshes[0].geometry.boundingBox!, y = meshes[0].parent!.position.y + spline.originOffset.y - spline.sampleLocal(at).worldPos.y
    expect(m.min.y + y).toBeGreaterThan(-120)
    expect(m.max.y + y).toBeLessThan(260)
    towns.update(at + 200_000, 1, 1)
    expect(group.children).toHaveLength(0)
  }, 60_000)

  it('puts no house in Lake Zürich where the bend of the game carries a village over the water', () => {
    const at = 21_600, { spline, surface } = ground(at), { line, past, toGame } = legLineAt(at, 0)!
    const houses = decodeTowns(TOWNS).map((h) => ({ ...h, past: toGame(h.past) })).filter((h) => Math.abs(h.past - past) < 500 && h.lateralM < 0)
    const towns = new LegTowns(spline, surface, new THREE.MeshStandardNodeMaterial()), lake = evaluateElevation(legScapeStopS(at)) + legLakeOverStop(at)!
    Object.assign(towns, { line, houses })
    towns.update(at, 1, 60_000)
    let corners = 0, wet = 0
    towns.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const p = o.geometry.getAttribute('position'), base = o.parent!.position
      for (let i = 0; i < p.count; i += 5) {
        corners++
        if (surface.evaluateWorldSurface(p.getX(i) + base.x + spline.originOffset.x, p.getZ(i) + base.z + spline.originOffset.z).height < lake - 0.5) wet++
      }
    })
    expect(corners).toBeGreaterThan(500)
    expect(wet / corners).toBeLessThan(0.01)
  }, 60_000)
})
