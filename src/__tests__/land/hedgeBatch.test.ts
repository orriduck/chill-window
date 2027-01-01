import { describe, expect, it } from 'vitest'
import { BufferGeometry, Float32BufferAttribute, Uint8BufferAttribute } from 'three/webgpu'
import { splitHedges } from '../../world/stations/hedgeBatch'

describe('leaf-textured edge batches', () => {
  // One triangle per surface code, with the upward part of its normal.
  const batch = (codes: number[], up: number[]) => {
    const g = new BufferGeometry(), each = <T,>(v: T[]) => v.flatMap((x) => [x, x, x])
    g.setAttribute('tint', new Uint8BufferAttribute(each(codes).flatMap((code) => [60, 80, 40, code]), 4, true))
    g.setAttribute('normal', new Float32BufferAttribute(each(up).flatMap((y) => [Math.sqrt(1 - y * y), y, 0]), 3))
    g.setIndex(codes.flatMap((_, i) => [i * 3, i * 3 + 1, i * 3 + 2]))
    return g
  }
  const codesOf = (g: BufferGeometry) => [...g.index!.array].filter((_, i) => i % 3 === 0).map((v) => Math.round(g.getAttribute('tint').getW(v) * 255))

  it('draws every hedge with leaves, also where its batch holds lawn, paving or ballast', () => {
    for (const [codes, up, leafy, ground] of [
      [[14, 10, 13, 11], [1, 0.5, 0, 1], true, null],
      [[14, 3], [1, 0.45], true, null],
      [[14, 3, 10], [1, 1, 0.2], false, [3]],
      [[14, 1], [1, 1], false, [1]],
      [[14, 8], [1, 0], false, [8]],
      [[13], [0], false, null]
    ] as [number[], number[], boolean, number[] | null][]) {
      const geometry = batch(codes, up), split = splitHedges('StationKit_test_edges_0', geometry)
      expect(split.leafy).toBe(leafy)
      expect(split.hedges ? codesOf(geometry) : null).toEqual(ground)
      if (split.hedges) expect(codesOf(split.hedges)).toEqual(codes.filter((c) => c === 14 || c === 10))
      expect(splitHedges('StationKit_test_roads_near', batch(codes, up))).toEqual({ leafy: false })
    }
  })
})
