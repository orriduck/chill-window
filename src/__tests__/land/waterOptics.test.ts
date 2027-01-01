import { float } from 'three/tsl'
import type { Node } from 'three/webgpu'
import { expect, it } from 'vitest'
import { WATER_LOOKS, shoreDepth, waterReflectance } from '../../world/water/waterMaterial'

// Evaluate the material's scalar TSL expressions with fixed samples from a shore transect.
function scalar(node: Node): number {
  const n = node as Node & { value?: number; op?: string; method?: string; aNode: Node; bNode: Node }
  if (typeof n.value === 'number') return n.value
  const a = scalar(n.aNode), b = scalar(n.bNode)
  switch (n.op ?? n.method) {
    case '+': return a + b
    case '-': return a - b
    case '*': return a * b
    case '/': return a / b
    case 'max': return Math.max(a, b)
    default: throw new Error(`Unsupported scalar node: ${node.type}`)
  }
}

it('lets the real bed show through the last half metre of a natural shore', () => {
  for (const inward of [0.25, 0.5, 1]) {
    for (const depth of [-0.02, 0, 0.05, 0.1, 0.2, 0.4, 0.5, 3]) {
      expect(scalar(shoreDepth(float(depth), float(inward), float(0)))).toBeCloseTo(Math.max(0, depth))
    }
  }
  // Station sheets can have no bed below the cut. Keep the substitute depth there.
  expect(scalar(shoreDepth(float(0), float(1), float(1)))).toBeGreaterThan(2)
})

it('keeps different ripple angles visible in a grazing lake reflection', () => {
  const reflected = (nv: number) => scalar(waterReflectance(float(0.02 + 0.98 * (1 - nv) ** 5), float(WATER_LOOKS.lake.reflectivity)))
  const samples = [0.03, 0.06, 0.1, 0.15, 0.3, 1].map(reflected)
  expect(samples[0]).toBeLessThan(1)
  expect(samples[0]).toBeGreaterThan(0.75)
  for (let i = 1; i < samples.length; i++) expect(samples[i]).toBeLessThan(samples[i - 1])
  expect(samples.at(-1)).toBeLessThan(0.05)
})
