import { expect, it } from 'vitest'
import { BufferGeometry, Color, Float32BufferAttribute, IndirectStorageBufferAttribute, type InstancedMesh, type MeshStandardNodeMaterial } from 'three/webgpu'
import { impostorHalfWidth, simplifyImpostorCard } from '../../world/treejs/TreeJsForestLayer'
import { ForestLodSystem } from '../../world/ForestLodSystem'
import { getGlobalStationById } from '../../world/GlobalRailNetwork'
import { WorldSpline } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { snapshotInstances, classifyTree } from '../support/vegetationRig'

it('keeps evergreen pigments independent of a bright pink horizon and lets scene fog tint the lit crown', () => {
  const s = getGlobalStationById('sargans').stationDistanceM
  const spline = new WorldSpline(s)
  const forest = new ForestLodSystem(spline)
  try {
    const pigments = (sky: string) => {
      forest.update(s, 0, 0, spline.sampleLocal(s).pos, new Color(sky))
      return ['nordic-spruce', 'scots-pine', 'tundra-pine'].map(id => {
        const tree = forest.group.getObjectByName(`ForestFarImp_${id}`) as InstancedMesh
        const material = tree.material as MeshStandardNodeMaterial
        expect(material.fog).toBe(true)
        const colours = new Map<number, Color>()
        material.colorNode!.traverse(node => {
          if ('value' in node && node.value instanceof Color) colours.set(node.value.getHex(), node.value.clone())
        })
        expect([...colours.values()].some(({ r, g, b }) =>
          g > 2 * r && g > 1.25 * b && g > 0.03 && g < 0.2
        )).toBe(true)
        return [...colours.keys()]
      })
    }
    expect(pigments('#ffbdcd')).toEqual(pigments('#c2dcf0'))
  } finally {
    forest.dispose()
  }
})

it('keeps the widest branch inside the trimmed card at every viewing angle', () => {
  const center = [5, 10, -4]
  const trunk = new Float32Array([5, 0, -4, 5, 20, -4])
  const leaves = new Float32Array([8, 7, 0, 4, 18, -5])
  const width = impostorHalfWidth(center, 10, [trunk, leaves])
  expect(width).toBeLessThan(0.65)
  for (let a = 0; a < 2 * Math.PI; a += Math.PI / 72) {
    expect(Math.abs(3 * Math.cos(a) + 4 * Math.sin(a))).toBeLessThan(10 * width)
  }
})

it('draws the full impostor silhouette with two triangles and preserves adjacent indirect draws', () => {
  const card = new BufferGeometry()
  const positions: number[] = [], indices: number[] = []
  for (let row = 0; row <= 4; row++) {
    const y = row / 2 - 1, i = 2 * row
    positions.push(-1, y, 0, 1, y, 0)
    if (row < 4) indices.push(i, i + 1, i + 3, i, i + 3, i + 2)
  }
  const commands = new Uint32Array([240, 3, 0, 0, 0, 24, 217, 0, 0, 0])
  card.setAttribute('position', new Float32BufferAttribute(positions, 3))
  card.setIndex(indices)
  card.setIndirect(new IndirectStorageBufferAttribute(commands, 1), 5 * commands.BYTES_PER_ELEMENT)
  simplifyImpostorCard(card)
  expect([...commands]).toEqual([240, 3, 0, 0, 0, 6, 217, 0, 0, 0])
  const p = card.getAttribute('position')
  let area = 0
  for (let i = 0; i < commands[5]; i += 3) {
    const [a, b, c] = card.index!.array.slice(i, i + 3)
    area += ((p.getX(b) - p.getX(a)) * (p.getY(c) - p.getY(a)) - (p.getY(b) - p.getY(a)) * (p.getX(c) - p.getX(a))) / 2
  }
  expect(area).toBe(4)
  card.dispose()
})

it('keeps grounded shadow-free canopy across the distant side of a wooded valley', () => {
  const s = getGlobalStationById('sargans').stationDistanceM + 5_000
  const spline = new WorldSpline(s)
  spline.recenterOriginImmediate(s)
  const surface = new UnifiedWorldSurface(spline)
  const forest = new ForestLodSystem(spline, null, surface)
  try {
    forest.rebuildAround(s, spline.sampleLocal(s).pos)
    const distant = snapshotInstances(forest.group, spline, classifyTree).filter(({ world }) =>
      Math.abs(surface.evaluateWorldSurface(world.x, world.z).lateralM) > 1_150)
    expect(distant.length).toBeGreaterThan(10)
    expect(distant.every(t => t.tiers.size === 1 && t.tiers.has('far'))).toBe(true)
    expect(forest.auditGroundContact()).toMatchObject({ floatingTreeCount: 0, outOfTerrainBoundsTrees: 0 })
  } finally {
    forest.dispose()
  }
}, 30_000)
