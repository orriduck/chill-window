import { describe, expect, it } from 'vitest'
import { buildRingB, type StationKitData } from '../world/stations/StationKitGeometry'

const placer = {
  fx: 1, fz: 0, lx: 0, lz: 1, ax: 0, az: 0,
  track: (x: number, z: number): [number, number] => [x, z],
  ground: () => ({ low: 0, mid: 0, high: 0 }),
  line: (a: number) => ({ x: a, z: 0, lx: 0, lz: 1 })
}
const ex = { trackMinLeft: -5, trackMaxLeft: 5, trackEndAlong: Infinity, boxes: [], rails: [], ballast: [] }
const inside = (x: number, z: number, p: number[][]) => {
  let on = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) on = !on
  return on
}

describe('pitched roofs on outlines that do not fill their box', () => {
  it('stay inside the walls', () => {
    const outline = [[100, 100], [130, 100], [130, 106], [122, 114], [100, 114]]
    let pitched = 0
    for (let i = 0; i < 60; i++) {
      const accs = new Map()
      for (const _ of buildRingB({ b: [] } as unknown as StationKitData, placer as never, ex as never, 1000, accs, [], [[80, ...outline.flat()]], i));
      const acc = [...accs.values()][0]
      const P = (k: number) => acc.pos.slice(k * 3, k * 3 + 3) as number[]
      let sloped = false
      for (let t = 0; t < acc.idx.length; t += 3) {
        const v = [0, 1, 2].map((k) => P(acc.idx[t + k]))
        for (const [x, , z] of v) expect(inside(100 + (x - 100) * 0.998 + 0.02, 100 + (z - 100) * 0.998 + 0.02, outline)).toBe(true)
        if (new Set(v.map((q) => q[1].toFixed(2))).size > 1 && v.every((q) => q[1] > 5)) sloped = true
      }
      if (sloped) pitched++
    }
    expect(pitched).toBeGreaterThan(10)
  })
})
