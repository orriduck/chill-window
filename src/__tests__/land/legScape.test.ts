import * as THREE from 'three/webgpu'
import { beforeAll, describe, expect, it } from 'vitest'
import { TOWNS } from '../../generated/lines/zurich-sargans/towns'
import { LegTowns, decodeTowns } from '../../world/stations/LegTowns'
import { makePlacer } from '../../world/stations/StationSurroundings'
import { setStationKitTerrain } from '../../world/stations/stationKits'
import { buildRingB, newAcc, type KitPlacer, type StationKitData } from '../../world/stations/StationKitGeometry'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { applyLegScape, legLakeOverStop, legLineAt, legScapeCover, legScapePast, legScapeShare, legScapeStopS, loadScapes } from '../../world/legScape'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline, evaluateElevation } from '../../world/WorldSpline'

function ground(at: number) {
  const spline = new WorldSpline(at)
  spline.recenterOriginImmediate(at)
  const surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(at)
  const p = spline.sampleLocal(at)
  return { spline, surface, over: (lat: number) => surface.evaluateWorldSurface(p.worldPos.x + p.flatRight.x * lat, p.worldPos.z + p.flatRight.z * lat).height - p.worldPos.y }
}

beforeAll(loadScapes)

describe('measured land beside the open line Zürich-Sargans', () => {
  it('leaves every other line and the track bed alone', () => {
    for (const s of [5_000, getStationStopS(getStationIndexById('sargans')) + 6_800, getStationStopS(getStationIndexById('linz-hbf')) + 6_000, 12_990_000]) {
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
    group.traverse((o) => { if (o instanceof THREE.Mesh && o.layers.isEnabled(0)) meshes.push(o) })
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
    const houses = decodeTowns(TOWNS).map((h) => ({ ...h, past: toGame(h.past) })).filter((h) => Math.abs(h.past - past) < 1_500 && h.lateralM < 0)
    const towns = new LegTowns(spline, surface, new THREE.MeshStandardNodeMaterial()), lake = evaluateElevation(legScapeStopS(at)) + legLakeOverStop(at)!
    Object.assign(towns, { line, houses })
    towns.update(at, 1, 60_000)
    let corners = 0, wet = 0
    towns.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.layers.isEnabled(0)) return
      const p = o.geometry.getAttribute('position'), base = o.parent!.position
      for (let i = 0; i < p.count; i += 5) {
        corners++
        if (surface.evaluateWorldSurface(p.getX(i) + base.x + spline.originOffset.x, p.getZ(i) + base.z + spline.originOffset.z).height < lake - 0.5) wet++
      }
    })
    expect(corners).toBeGreaterThan(500)
    expect(wet / corners).toBeLessThan(0.01)
  }, 60_000)

  it('puts no house beside the train that belongs to a town on another stretch of a bend', () => {
    const at = 44_250, { spline, surface } = ground(at), { line, past, toGame } = legLineAt(at, 0)!
    const houses = decodeTowns(TOWNS).map((h) => ({ ...h, past: toGame(h.past) })).filter((h) => Math.abs(h.past - past + 3_100) < 300 && h.lateralM < -1_200)
    expect(houses.length).toBeGreaterThan(50)
    const towns = new LegTowns(spline, surface, new THREE.MeshStandardNodeMaterial())
    Object.assign(towns, { line, houses })
    towns.update(at, 1, 60_000)
    let near = 0
    towns.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const p = o.geometry.getAttribute('position'), base = o.parent!.position
      for (let i = 0; i < p.count; i += 5) if (Math.abs(surface.evaluateWorldSurface(p.getX(i) + base.x + spline.originOffset.x, p.getZ(i) + base.z + spline.originOffset.z).lateralM) < 150) near++
    })
    expect(near).toBe(0)
  }, 60_000)

  it('rebuilds open-line towns and roads when a station kit terrain disk loads later', () => {
    const at = 13_000 + 13_000 - legScapePast(13_000, 0)!
    const spline = new WorldSpline(at), surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(at)
    const { line } = legLineAt(at, 0)!
    const houses = decodeTowns(TOWNS).filter((h) => h.past > 12_000 && h.past < 12_400)
    const towns = new LegTowns(spline, surface, new THREE.MeshStandardNodeMaterial())
    Object.assign(towns, { line, houses })
    towns.update(at, 1, 60_000)
    const firstTile = towns.group.children[0]
    expect(firstTile).toBeDefined()
    setStationKitTerrain('test-late-terrain', { cellM: 100, n: 3, h: new Int16Array(9) })
    try {
      towns.update(at, 1, 60_000)
      expect(towns.group.children[0]).toBeDefined()
      expect(towns.group.children[0]).not.toBe(firstTile)
    } finally {
      setStationKitTerrain('test-late-terrain', null)
    }
  })

  it('drops Ring D towers that land in an open-line river or curl-back bend while keeping valid skyline towers', () => {
    const pennS = getStationStopS(getStationIndexById('new-york-penn'))
    const { spline, surface } = ground(pennS)
    const anchor = spline.sampleLocal(pennS).worldPos.clone()
    const placer = makePlacer(spline, surface, pennS, anchor)
    const toLocal = (along: number, left: number) => [placer.fx * along + placer.lx * left, placer.fz * along + placer.lz * left] as const
    // Lower Manhattan towers (d[104], d[120]) curl back into poughkeepsie-penn's Hudson River at km 108.7.
    expect(placer.farBlocked!(...toLocal(727, -3736), Math.hypot(727, -3736))).toBe(true)
    expect(placer.farBlocked!(...toLocal(813, -3823), Math.hypot(813, -3823))).toBe(true)
    // Midtown skyline tower (d[92]) stays on Manhattan.
    expect(placer.farBlocked!(...toLocal(47, 2039), Math.hypot(47, 2039))).toBe(false)
  })

  it('drops Ring C/D station fillers beyond 2 km that land inside an open leg near-track corridor', () => {
    const chiS = getStationStopS(getStationIndexById('chicago-union'))
    const { spline, surface } = ground(chiS)
    const anchor = spline.sampleLocal(chiS).worldPos.clone()
    const placer = makePlacer(spline, surface, chiS, anchor)
    const toLocal = (along: number, left: number) => [placer.fx * along + placer.lx * left, placer.fz * along + placer.lz * left] as const
    // Streeterville tower at (-2302, +1029) in chicago-union kit frame lands right on the Dan Ryan overpass of galesburg-chicago-union (km 258.55).
    expect(placer.farBlocked!(...toLocal(-2302, 1029), Math.hypot(-2302, 1029))).toBe(true)
    // Farther downtown Chicago skyline tower off the open-line corridor stays visible.
    expect(placer.farBlocked!(...toLocal(-2273, 1450), Math.hypot(-2273, 1450))).toBe(false)
  })
})
