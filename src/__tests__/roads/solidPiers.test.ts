import { describe, expect, it } from 'vitest'
import { EDGE_CONCRETE_CODE, newAcc } from '../../world/stations/StationKitGeometry'
import { emitSolidPier } from '../../world/stations/legCrossings'

describe('solid bridge pier geometry', () => {
  it('converts wide, tall road overbridge piers into multi-column octagonal bents with stepped footings and overhanging cap beam', () => {
    const acc = newAcc()
    // 10.0 m long x 1.7 m thick road overbridge pier, embedded to y = -1.5, soffit at y = 7.5 (height = 9.0 m).
    const ring = [
      { x: -5, z: -0.85 },
      { x: 5, z: -0.85 },
      { x: 5, z: 0.85 },
      { x: -5, z: 0.85 }
    ]
    emitSolidPier(acc, ring, -1.5, 7.5, [0.6, 0.6, 0.6], EDGE_CONCRETE_CODE, [0.7, 0.7, 0.7], {
      footGrow: 0.32,
      footH: 1.9,
      capGrow: 0.26,
      capH: 0.78,
      allowBent: true,
      groundY: 0
    })

    const xs: number[] = []
    const ys: number[] = []
    const zs: number[] = []
    for (let i = 0; i < acc.pos.length; i += 3) {
      xs.push(acc.pos[i])
      ys.push(acc.pos[i + 1])
      zs.push(acc.pos[i + 2])
    }
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    const maxZ = Math.max(...zs)
    const minZ = Math.min(...zs)
    const maxX = Math.max(...xs)
    const minX = Math.min(...xs)

    // Deep embedment & full contact to soffit height.
    expect(minY).toBeCloseTo(-1.5, 3)
    expect(maxY).toBeCloseTo(7.5, 3)
    // Footing extends cleanly wider than the 1.7 m shaft (1.7 + 2 * 0.32 = 2.34 m).
    expect(maxZ - minZ).toBeGreaterThanOrEqual(2.3)
    // Bent cap overhangs ends of the 10 m span (10 + 2 * 0.26 = 10.52 m).
    expect(maxX - minX).toBeGreaterThanOrEqual(10.5)
    // Multi-column bent leaves open daylight gap at mid-span (x = 0, y = 3.0) between columns.
    let midSpanVerts = 0
    for (let i = 0; i < acc.pos.length; i += 3) {
      const x = acc.pos[i]
      const y = acc.pos[i + 1]
      if (Math.abs(x) < 1.2 && y > 1.5 && y < 6.0) midSpanVerts++
    }
    expect(midSpanVerts).toBe(0)
  })

  it('builds a chamfered solid shaft with footing and cap for narrower piers', () => {
    const acc = newAcc()
    const ring = [
      { x: -1.6, z: -0.85 },
      { x: 1.6, z: -0.85 },
      { x: 1.6, z: 0.85 },
      { x: -1.6, z: 0.85 }
    ]
    emitSolidPier(acc, ring, -1.2, 5.8, [0.6, 0.6, 0.6], EDGE_CONCRETE_CODE, [0.7, 0.7, 0.7], {
      footGrow: 0.32,
      footH: 1.65,
      capGrow: 0.24,
      capH: 0.68,
      allowBent: false,
      groundY: 0
    })

    let minZ = Infinity
    let maxZ = -Infinity
    for (let i = 0; i < acc.pos.length; i += 3) {
      minZ = Math.min(minZ, acc.pos[i + 2])
      maxZ = Math.max(maxZ, acc.pos[i + 2])
    }
    // Overall footing depth >= 2.34 m (never paper-thin).
    expect(maxZ - minZ).toBeGreaterThanOrEqual(2.3)
    expect(acc.idx.length).toBeGreaterThan(60)
  })
})
