import * as THREE from 'three/webgpu'
import { beforeAll, expect, it } from 'vitest'
import { ForestLodSystem } from '../../world/ForestLodSystem'
import { getGlobalStationById } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { riverSpot, riversOfLine } from '../../world/rivers'
import { LegTowns } from '../../world/stations/LegTowns'
import { setStationKitTreesFor, setStationKitWater } from '../../world/stations/stationKits'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { classifyTree, SKY, snapshotInstances } from '../support/vegetationRig'

beforeAll(loadScapes)

function forestAt(s: number) {
  const spline = new WorldSpline()
  spline.rebaseToS(s)
  spline.recenterOriginImmediate(s)
  const surface = new UnifiedWorldSurface(spline)
  const forest = new ForestLodSystem(spline, null, surface)
  const { pos, worldPos } = spline.sampleLocal(s)
  const trees = () => snapshotInstances(forest.group, spline, classifyTree)
  return { forest, spline, surface, pos, worldPos, trees }
}

it('keeps the Arctic stations treeless even with a street planting on the pad', () => {
  for (const id of ['kangirsuk', 'quaqtaq-portal', 'kimmirut', 'iqaluit', 'pangnirtung', 'qikiqtarjuaq', 'sisimiut', 'kangerlussuaq', 'maniitsoq', 'nuuk-greenland', 'paamiut', 'qaqortoq', 'prins-christian-sund', 'skjoldungen-halt', 'tasiilaq']) {
    const s = getGlobalStationById(id).stationDistanceM
    const { forest, pos, worldPos, trees } = forestAt(s)
    try {
      setStationKitTreesFor(id, new Float64Array([worldPos.x + 32, worldPos.z, s, 1]))
      forest.rebuildAround(s, pos)
      expect(trees(), id).toHaveLength(0)
    } finally {
      setStationKitTreesFor(id, null)
      forest.dispose()
    }
  }
}, 30_000)

it('keeps the Chaudière channel clear through the fade into Saint-Georges without stripping the banks', () => {
  const s = getGlobalStationById('jackman-me').stationDistanceM + 68_830
  const { forest, surface, pos, trees } = forestAt(s)
  try {
    forest.rebuildAround(s, pos)
    const edges = trees().map(({ world }) => {
      const at = surface.evaluateWorldSurface(world.x, world.z)
      return riverSpot(at.nearestS, at.lateralM)?.out ?? Infinity
    })
    expect(edges.some(d => d > 4 && d < 20)).toBe(true)
    expect(edges.filter(d => d <= 0)).toHaveLength(0)
  } finally {
    forest.dispose()
  }
}, 30_000)

it('removes cached trees inside a late mapped water polygon and keeps the dry neighbour', () => {
  const s = getGlobalStationById('saint-georges-qc').stationDistanceM
  const { forest, pos, worldPos, trees } = forestAt(s)
  const { x, z } = worldPos, key = `water-test@${s}`
  const present = (dx: number) => trees().some(({ world }) => Math.hypot(world.x - x - dx, world.z - z) < 0.1)
  try {
    setStationKitTreesFor(key, new Float64Array([x + 32, z, s, 1, x + 48, z, s, 1]))
    forest.rebuildAround(s, pos)
    expect(present(32)).toBe(true)
    setStationKitWater(key, { originX: x, originY: worldPos.y, originZ: z, contains: [(u, v) => u > 20 && u < 40 && Math.abs(v) < 10], banks: [] })
    for (let frame = 0; frame < 80; frame++) forest.update(s, frame / 45, 0, pos, SKY)
    expect(present(32)).toBe(false)
    expect(present(48)).toBe(true)
  } finally {
    setStationKitWater(key, null)
    setStationKitTreesFor(key, null)
    forest.dispose()
  }
}, 30_000)

it('keeps trunks off the Grand River ribbon where the bend shifts it beyond the channel buffer', () => {
  const s = getGlobalStationById('cleveland').stationDistanceM + 46_860
  const { forest, spline, surface, pos, trees } = forestAt(s)
  const { line, toGame } = legLineAt(s, 0)!
  const material = new THREE.MeshStandardNodeMaterial()
  const towns = new LegTowns(spline, surface, material)
  try {
    surface.ensureCacheAround(s)
    Object.assign(towns, { line, houses: [], rivers: riversOfLine(line, toGame) })
    towns.update(s, 1, 60_000)
    towns.group.updateMatrixWorld()
    const water: THREE.Mesh[] = []
    towns.group.traverse(o => { if (o instanceof THREE.Mesh && o.userData.water) water.push(o) })
    expect(water.length).toBeGreaterThan(0)
    forest.rebuildAround(s, pos)
    const ray = new THREE.Raycaster()
    ray.ray.direction.set(0, -1, 0)
    const trunks = trees()
    expect(trunks.length).toBeGreaterThan(0)
    expect(trunks.filter(({ world }) => {
      ray.ray.origin.copy(world).sub(spline.originOffset).y += 500
      return ray.intersectObjects(water, false).length > 0
    })).toHaveLength(0)
  } finally {
    towns.dispose()
    forest.dispose()
    material.dispose()
  }
}, 30_000)
