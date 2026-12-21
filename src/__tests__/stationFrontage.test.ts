import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- offline ESM compiler has no TypeScript declarations
import { joinFrontages } from '../../tools/station-refs/lib/streetEvidence.mjs'
import { inlayFrontages } from '../world/stations/StationFrontage'
import { newAcc, type KitExclusion, type KitPlacer, type StationKitData } from '../world/stations/StationKitGeometry'

const placer: KitPlacer = {
  fx: 1, fz: 0, lx: 0, lz: 1,
  track: (x, z) => [x, z],
  ground: () => ({ low: 0, mid: 0, high: 0 }),
  line: x => ({ x, z: 0, lx: 0, lz: 1 })
}
const ex: KitExclusion = { trackMinLeft: -40, trackMaxLeft: -37, trackEndAlong: Infinity, boxes: [], ballast: [], rails: [] }
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))

function sample(edge = -4, support = true, extra: Partial<StationKitData> = {}) {
  const acc = newAcc()
  const add = (near: number, far: number, code: number) => {
    const base = acc.pos.length / 3
    for (const [x, z] of [[-1, near], [11, near], [11, far], [-1, far]]) {
      acc.pos.push(x, z / 20, z)
      acc.nrm.push(0, 1, 0)
      acc.tint.push(0, 0, 0, code / 255)
      acc.span.push(0, 0)
    }
    acc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  if (support) add(1, -32, 3)
  add(edge, -8, 15)
  const kit = {
    a: [[160, 0, -1, 0, 4, 0, 0, 100, 0, 100, 100, 0, 100]],
    apartmentFronts: { 0: [5, 21] }, frontageSections: [[0, 0, 5, 0, 6]], ...extra
  } as StationKitData
  const before = structuredClone(acc)
  inlayFrontages(kit, placer, ex, acc, () => false)
  return { before, acc }
}

describe('baked station frontage', () => {
  it('keeps the original grade and lane, closes the perimeter through a sloping surface and repeats exactly', () => {
    const { before, acc } = sample()
    expect(acc.idx.slice(0, before.idx.length)).toEqual(before.idx)
    expect(acc.pos.slice(0, before.pos.length)).toEqual(before.pos)
    const lifts = new Set()
    for (let i = before.pos.length; i < acc.pos.length; i += 3) {
      const [x, y, z] = acc.pos.slice(i, i + 3)
      expect(x > 0 && x < 10 && z < 0 && (z > -4 || z < -8)).toBe(true)
      lifts.add(Math.round((y - z / 20) * 1000))
    }
    expect(lifts).toEqual(new Set([45, -25]))
    expect(sample().acc).toEqual(acc)
  })

  it('fails closed on unsupported, covered and missing entrances, and reserves the tram corridor', () => {
    for (const { before, acc } of [sample(0.1), sample(-4, false), sample(-4, true, { frontageSections: [] })]) {
      expect(acc).toEqual(before)
    }
    const { acc, before } = sample(-4, true, { tram: [[0, -110, 100, -110]] })
    for (let i = before.pos.length; i < acc.pos.length; i += 3) expect(Math.abs(acc.pos[i + 2] + 11)).toBeGreaterThan(1.4)
  })

  it('joins reviewed ways without rewriting an existing station field and rejects stale outlines', () => {
    const card = read('docs/landscape/stations/osm/innsbruck-hbf.json')
    const sidecar = read('docs/landscape/stations/frontages/innsbruck-hbf.json')
    const kit = read('public/stations/innsbruck-hbf.json')
    delete kit.apartmentFronts
    delete kit.frontageSections
    const original = JSON.stringify(kit)
    const { apartmentFronts, frontageSections, ...unchanged } = joinFrontages(card, kit, sidecar)
    expect(JSON.stringify(unchanged)).toEqual(original)
    expect(Object.keys(apartmentFronts)).toHaveLength(10)
    expect(frontageSections).toHaveLength(9)
    sidecar.apartments[0].outlineDm[0]++
    expect(() => joinFrontages(card, kit, sidecar)).toThrow(/stale/)
  })
})
