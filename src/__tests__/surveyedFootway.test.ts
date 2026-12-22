import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error Offline ESM baker
import { addFootway } from '../../tools/station-packs/footway.mjs'
import { newAcc } from '../world/stations/StationKitGeometry'

const survey = JSON.parse(readFileSync('docs/landscape/stations/footways/sargans.json', 'utf8'))
const wall = [-1780, 185, -1639, 240]
const block = { ring: 'A', index: 0, local: [[-178, 18.5], [-163.9, 24], [-174.3, 49.7], [-190, 49.2]] }
function bake(opts: { folded?: boolean; reserved?: boolean; missing?: boolean; stale?: boolean; overlay?: boolean; rails?: number[][]; tram?: number[][]; lane?: number; data?: object | null } = {}) {
  const acc = newAcc()
  const plane = (a: number, l: number) => 0.005 * a - 0.009 * l
  const quad = (points: number[][], code: number, h: number) => {
    const first = acc.pos.length / 3
    for (const [a, l] of points) {
      acc.pos.push(l, plane(a, l) + h, a)
      acc.nrm.push(0, 1, 0)
      acc.tint.push(0, 0, 0, code / 255)
      acc.span.push(0, 0)
    }
    acc.idx.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  if (!opts.missing) quad([[-176, 4.5], [-160, 4.5], [-160, 24.4], [-176, 24.4]], 3, 0)
  if (opts.folded) acc.pos[1] += 1
  quad([[-176, 9], [-160, 9], [-160, opts.lane ?? 16.2], [-176, 15.48]], 22, 0.077)
  if (opts.overlay) quad([[-170, 10], [-169.9, 10], [-169, 20], [-169.1, 20]], 15, 0.09)
  const kit = { travelBearingDeg: 114.9, a: [[112, 0, -1, 0, 4, ...wall]], rails: opts.rails, tram: opts.tram }
  const building = structuredClone(block)
  if (opts.stale) building.local[0][0] += 0.1
  const before = structuredClone(acc)
  const ok = addFootway(opts.data === undefined ? survey : opts.data, kit, acc, [building], () => Boolean(opts.reserved))
  return { acc, before, ok, plane }
}

describe('surveyed independent footways', () => {
  it('preserves the original slab and lane, crosses the sloping grade and repeats deterministically', () => {
    const { acc, before, ok, plane } = bake()
    expect(ok).toBe(true)
    expect(acc.idx.slice(0, before.idx.length)).toEqual(before.idx)
    expect(acc.pos.slice(0, before.pos.length)).toEqual(before.pos)
    const lift = new Set<number>()
    for (let i = before.pos.length; i < acc.pos.length; i += 3) {
      const [l, y, a] = acc.pos.slice(i, i + 3)
      expect(l).toBeGreaterThan(15.48 + (a + 176) * 0.045)
      lift.add(Math.round((y - plane(a, l)) * 1000))
    }
    expect(lift).toEqual(new Set([-25, 97, 417, 497]))
    expect(acc.nrm.every(Number.isFinite)).toBe(true)
    expect(bake().acc).toEqual(acc)
  })

  it('continues only the paved bands up to the approach to the first side street', () => {
    const { ok, acc, before } = bake()
    expect(ok).toBe(true)
    const end = (rgb: number) => Math.max(...acc.pos.filter((_, i) =>
      i >= before.pos.length && i % 3 === 2 && Math.round(acc.tint[(i - 2) / 3 * 4] * 255) === rgb))
    expect(end(0x53)).toBe(-164.26)
    expect(end(0xba)).toBe(-164.26)
    expect(end(0x63)).toBe(-164.96)
    expect(bake({ data: { ...survey, greenEndM: -164 } }).ok).toBe(false)
  })

  it('never extrapolates missing evidence or paints a changed building, unsafe grade, lane or rail', () => {
    for (const opts of [
      { data: null }, { missing: true }, { folded: true }, { stale: true }, { overlay: true }, { reserved: true },
      { lane: 20 }, { rails: [[-1800, 170, -1600, 170]] }, { tram: [[-1600, 170, -1800, 170]] },
      { data: { ...survey, axis: survey.curb } }, { data: { ...survey, hedge: survey.hedge.slice(1) } },
      { data: { ...survey, surface: 'unknown' } }
    ]) {
      const { acc, before, ok } = bake(opts)
      expect(ok).toBe(false)
      expect(acc).toEqual(before)
    }
  })
})
