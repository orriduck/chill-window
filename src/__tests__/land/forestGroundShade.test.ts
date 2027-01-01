import { needleFanWidth } from '../../world/treejs/TreeJsForestLayer'
import { expect, it } from 'vitest'
import { DataTexture, MeshStandardNodeMaterial, Vector2 } from 'three/webgpu'
import { vec3 } from 'three/tsl'
import { ForestGroundShade } from '../../world/ForestGroundShade'

it('keeps a soft footprint at the same trunk through camera movement and an origin shift, then clears it on unload', () => {
  const ground = new MeshStandardNodeMaterial()
  ground.colorNode = vec3(1)
  const shade = new ForestGroundShade(ground)
  const rootX = 20_000_031.5, rootZ = -14_000_007.5
  // Read the actual texture and coordinates supplied to the terrain shader.
  let map!: DataTexture, corner!: Vector2
  ground.colorNode.traverse(node => {
    if ('value' in node && node.value instanceof DataTexture) map = node.value
    if ('value' in node && node.value instanceof Vector2) corner = node.value
  })
  const profile = (originX: number, originZ: number, eye: number) => {
    const x = rootX - originX, z = rootZ - originZ
    if (shade.begin(x + eye, z, originX, originZ, true)) {
      shade.stamp(rootX, rootZ, 4)
      shade.stamp(rootX + 1, rootZ, 3)
    }
    const pixel = Math.floor(z - corner.y) * map.image.width + Math.floor(x - corner.x)
    return [0, 2, 4, 6, 9].map(dx => map.image.data![pixel - dx])
  }
  try {
    const [base, inner, edge, fringe, clearing] = profile(rootX, rootZ, 0)
    expect(base).toBeLessThan(255)
    expect(base).toBeGreaterThan(inner)
    expect(inner).toBeGreaterThan(edge)
    expect(edge).toBeGreaterThan(fringe)
    expect(fringe).toBeLessThan(5)
    expect(clearing).toBe(0)
    expect(profile(rootX - 300, rootZ + 511, 0)).toEqual([base, inner, edge, fringe, clearing])
    expect(profile(rootX, rootZ, 80)).toEqual([base, inner, edge, fringe, clearing])
    shade.dirty = true
    shade.begin(80, 0, rootX, rootZ, true)
    expect(map.image.data!.some(value => value > 0)).toBe(false)
  } finally {
    shade.map.dispose()
    ground.dispose()
  }
})

it('breaks up the two sides of a needle spray and tapers its tips before mip filtering', () => {
  const samples = Array.from({ length: 101 }, (_, i) => i / 100)
  const left = samples.map(t => needleFanWidth(t, -1))
  const right = samples.map(t => needleFanWidth(t, 1))
  for (const reach of [left, right]) {
    expect(Math.max(...reach.slice(90))).toBeLessThan(Math.max(...reach) * 0.3)
    expect(Math.min(...reach)).toBeGreaterThanOrEqual(0)
  }
  // Avoid a straight fan silhouette or matching notches in both sides.
  expect(left.some((v, i) => right[i] - v > 0.3)).toBe(true)
  expect(right.some((v, i) => left[i] - v > 0.3)).toBe(true)
})
