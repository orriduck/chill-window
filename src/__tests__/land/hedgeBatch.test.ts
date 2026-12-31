import { describe, expect, it } from 'vitest'
import { BufferGeometry, Float32BufferAttribute, Uint8BufferAttribute } from 'three/webgpu'
import { isHedgeOnlyEdgeBatch } from '../../world/stations/hedgeBatch'

describe('leaf-textured edge batches', () => {
  it('keeps ground normal maps on batches that can contain lawn, paving or ballast', () => {
    const batch = (codes: number[], up: number[]) => {
      const g = new BufferGeometry()
      g.setAttribute('tint', new Uint8BufferAttribute(codes.flatMap((code) => [60, 80, 40, code]), 4, true))
      g.setAttribute('normal', new Float32BufferAttribute(up.flatMap((y) => [Math.sqrt(1 - y * y), y, 0]), 3))
      return g
    }
    for (const [codes, up, eligible] of [
      [[14, 10, 13, 11], [1, 0.5, 0, 1], true],
      [[14, 3], [1, 0.45], true],
      [[14, 3], [1, 1], false],
      [[14, 1], [1, 1], false],
      [[14, 8], [1, 0], false],
      [[14, 8], [1, 1], false],
      [[13], [0], false]
    ] as [number[], number[], boolean][]) {
      const geometry = batch(codes, up)
      expect(isHedgeOnlyEdgeBatch('StationKit_test_edges_0', geometry)).toBe(eligible)
      expect(isHedgeOnlyEdgeBatch('StationKit_test_roads_near', geometry)).toBe(false)
      geometry.dispose()
    }
  })
})
