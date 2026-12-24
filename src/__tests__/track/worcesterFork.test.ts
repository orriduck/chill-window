import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { SOUTH_S } from '../../world/boston/BostonService'
import { portlandGeometry as rail } from '../../world/boston/portland/geometry'
import { PortlandRoute } from '../../world/boston/portland/route'
import { ConcentricTerrainSystem } from '../../world/ConcentricTerrainSystem'
import { ForestLodSystem } from '../../world/ForestLodSystem'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'

describe('the change of ends at Worcester', () => {
  const stopS = SOUTH_S - rail.stop, route = new PortlandRoute(), spline = new WorldSpline(stopS)
  let surface: UnifiedWorldSurface, rings: ConcentricTerrainSystem, forest: ForestLodSystem

  beforeAll(() => {
    spline.bostonDeparture = true
    spline.portland = route
    route.distance = rail.stop
    spline.recenterOriginImmediate(stopS)
    surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(stopS)
    surface.armEndS.worcester = surface.armEndS.north = route.forkS + 780
    rings = new ConcentricTerrainSystem(spline, surface, new THREE.MeshStandardMaterial())
    rings.rebuildAround(stopS, spline.sampleLocal(stopS).worldPos, stopS - 720, route.forkS)
    forest = new ForestLodSystem(spline, null, surface)
    forest.rebuildAround(stopS, spline.sampleLocal(stopS).pos)
  }, 60_000)

  afterAll(() => {
    route.leg = 'worcester'
    rings.dispose()
    forest.dispose()
  })

  const onLeg = <T>(leg: 'worcester' | 'north', fn: () => T): T => {
    route.leg = leg
    surface.ensureCacheAround(stopS)
    return fn()
  }

  it('keeps the land, whichever leg the train is on', () => {
    const fork = spline.sampleLocal(route.forkS).worldPos, points = Array.from({ length: 900 }, (_, i) => [fork.x + (i % 30 - 15) * 97, fork.z + (Math.floor(i / 30) - 15) * 97])
    const land = () => points.map(([x, z]) => { const { height, leg } = surface.evaluateWorldSurface(x, z); return { height, leg } })
    const before = onLeg('worcester', land)
    expect(onLeg('north', land)).toEqual(before)
    expect(new Set(before.map(p => p.leg)).size).toBe(2)
  })

  it('puts the track of each leg on its own bed', () => {
    for (const leg of ['worcester', 'north'] as const) for (const past of [5, 30, 60, 120, 300, 900]) {
      const p = onLeg(leg, () => spline.sampleWorldPosition(route.forkS + past)), land = surface.evaluateWorldSurface(p.x, p.z)
      expect(Math.abs(land.lateralM)).toBeLessThan(0.5)
      expect(p.y - land.height).toBeGreaterThan(0.2)
      expect(p.y - land.height).toBeLessThan(0.7)
    }
  })

  it('has trees beside both legs, on the ground, and plants none when the train changes ends', () => {
    onLeg('worcester', () => undefined)
    const trees = () => JSON.stringify([...(forest as unknown as { sliceCache: Map<number, { totalTrees: number }> }).sliceCache].map(([key, slice]) => [key, slice.totalTrees]))
    const before = trees(), audit = forest.auditGroundContact()
    expect(audit.checkedTrees).toBeGreaterThan(200)
    expect(audit.floatingTreeCount).toBe(0)
    expect(audit.outOfTerrainBoundsTrees).toBe(0)
    onLeg('north', () => forest.update(stopS, 1, 0, spline.sampleLocal(stopS).pos, new THREE.Color()))
    expect(trees()).toBe(before)
    expect(JSON.parse(before).some(([key, count]: number[]) => key > 1e6 && count > 0)).toBe(true)
  }, 60_000)

  it('leaves no hole in the land when only one leg is near', () => {
    for (const [leg, d] of [['north', 20_000], ['north', -95_063], ['worcester', 40_000]] as const) {
      const line = new WorldSpline(SOUTH_S - d), s = SOUTH_S - d
      line.bostonDeparture = true
      line.portland = new PortlandRoute()
      line.portland.leg = leg
      line.portland.distance = d
      line.recenterOriginImmediate(s)
      const land = new UnifiedWorldSurface(line)
      land.ensureCacheAround(s)
      const terrain = new ConcentricTerrainSystem(line, land, new THREE.MeshStandardMaterial())
      terrain.rebuildAround(s, line.sampleLocal(s).worldPos, s - 720, s + 1440)
      terrain.group.traverse(object => {
        if (object instanceof THREE.Mesh) expect((object.geometry.attributes.position.array as Float32Array).every(Number.isFinite)).toBe(true)
      })
      terrain.dispose()
    }
  }, 60_000)
})
