import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { compareParts, lightStats, proxyRows, scoreTrain } from '../../scripts/lib/trainScore.mjs'

type Row = { layer: string; material: string; meshes: number; triangles: number; instances: number; trisPerInstance: number; maps: string[]; receiveShadowTriangles: number }

const row = (material: string, triangles: number, maps: string[], extra: Partial<Row> = {}): Row => ({
  layer: 'player-active',
  material,
  meshes: 1,
  triangles,
  instances: 1,
  trisPerInstance: triangles,
  maps,
  receiveShadowTriangles: triangles,
  ...extra
})

const stat = (v: number) => ({ mean: v, spread: 0, max: v })
const perfShot = (id: string) => ({ id, camera: 'window', runs: 3, triangles: stat(400_000), drawCalls: stat(150), fps: stat(45), avgMs: stat(22), p95Ms: stat(24), maxMs: stat(30), gpuAvgMs: stat(9), gpuP95Ms: stat(12) })
const allShots = ['seat-day', 'aisle', 'window', 'table', 'ext-front', 'ext-side', 'bogie', 'roof', 'passing', 'passing-cr220j', 'passing-avelia-liberty', 'passing-tgv-m']

function evidence(over: Record<string, unknown> = {}) {
  const cabin = ['seat_fabric', 'table_laminate', 'trim_metal', 'carpet', 'wall_panel', 'headrest', 'rubber', 'signage'].map((m) => row(m, 10_000, ['map', 'normalMap', 'roughnessMap']))
  return {
    materials: cabin,
    refShots: Object.fromEntries(allShots.map((s) => [s, 1])),
    refs: [{ shot: 'seat-day', colourDist: 0.45, edgeRatio: 0.9, paletteRatio: 0.9 }],
    refNoise: { 'seat-day': 0.42, all: 0.42 },
    shots: allShots.map((shot) => ({ shot, trainTriangles: { total: 300_000 } })),
    light: [{ shot: 'seat-night', crushedPct: 2, blownPct: 1, meanLuma: 60 }],
    viewpoints: [{ shot: 'seat-day', occluded: false }],
    interiors: { ok: true },
    stability: { ok: true },
    partsSweep: { player: [{ label: 'day 15 m', parts: 40, lost: [], added: [], changed: false }] },
    perf: { runs: 3, shots: allShots.map(perfShot), budgets: { ok: true }, errors: [] },
    ...over
  }
}

const dim = (card: { dimensions: { id: string; score: number | null; caps: { cause: string }[]; binding: { cause: string }[] }[] }, id: string) => card.dimensions.find((d) => d.id === id)!

describe('train scorecard rules', () => {
  it('scores a well-made train at the pass level where judges are not needed', () => {
    const card = scoreTrain(evidence())
    expect(dim(card, 'detail').score).toBeNull()
    expect(dim(card, 'completeness').score).toBe(3)
    expect(dim(card, 'stability').score).toBe(3)
    expect(dim(card, 'performance').score).toBe(4)
    expect(card.mergeBlockedBy).toEqual([])
  })

  it('caps detail and material when the cabin is flat colour with no roughness variation', () => {
    const flat = ['seat_fabric', 'table', 'trim', 'carpet', 'wall', 'headrest', 'rubber', 'sign'].map((m) => row(m, 10_000, []))
    const card = scoreTrain(evidence({ materials: flat }))
    expect(dim(card, 'detail').score).toBe(1)
    expect(dim(card, 'material').score).toBe(2)
    expect(card.topCauses[0].dimension).toBe('detail')
  })

  it('flags box proxies and a LOD swap in the live sweep, and blocks the merge on the swap', () => {
    const proxies = [row('coach_far_proxy', 1200, [], { layer: 'player', trisPerInstance: 12, instances: 11 })]
    expect(proxyRows({ materials: [row('battery_box', 168, [], { layer: 'player', trisPerInstance: 12, instances: 14 })] })).toHaveLength(0)
    expect(proxyRows({ materials: proxies })).toHaveLength(1)
    const sweep = compareParts([
      { label: '15 m', parts: ['body', 'bogie', 'pantograph'] },
      { label: '250 m', parts: ['body_proxy'] }
    ])
    expect(sweep[1]).toMatchObject({ changed: true, lost: ['body', 'bogie', 'pantograph'], added: ['body_proxy'] })
    const card = scoreTrain(evidence({ materials: [...evidence().materials as Row[], ...proxies], partsSweep: { player: sweep } }))
    expect(dim(card, 'detail').score).toBe(1)
    expect(dim(card, 'stability').score).toBe(1)
    expect(card.mergeBlockedBy).toContain('stability')
  })

  it('reads crushed blacks in the night cabin as lost dark detail', () => {
    const black = { w: 10, h: 10, data: new Uint8Array(400).map((_, i) => (i % 4 === 3 ? 255 : i < 160 ? 0 : 120)) }
    const s = lightStats(black)
    expect(s.crushedPct).toBe(40)
    const card = scoreTrain(evidence({ light: [{ shot: 'seat-night', ...s }] }))
    expect(dim(card, 'material').score).toBe(2)
    expect(dim(card, 'material').binding[0].cause).toMatch(/crushed/)
  })

  it('measures cabin colour against the spread between real photos, not a fixed bar', () => {
    const near = scoreTrain(evidence())
    expect(dim(near, 'fidelity').caps).toEqual([])
    const far = scoreTrain(evidence({ refs: [{ shot: 'seat-day', colourDist: 0.7, edgeRatio: 0.9, paletteRatio: 0.9 }] }))
    expect(dim(far, 'fidelity').score).toBe(2)
  })

  it('caps performance on the measured uncapped frame time, not on triangle counts', () => {
    const many = evidence({ perf: { runs: 3, shots: allShots.map((id) => ({ ...perfShot(id), triangles: stat(1_900_000) })), budgets: { ok: true }, errors: [] } })
    expect(dim(scoreTrain(many), 'performance').score).toBe(4)
    const slow = evidence({ perf: { runs: 3, shots: allShots.map((id) => ({ ...perfShot(id), gpuAvgMs: stat(id === 'ext-front' ? 26 : 9) })), budgets: { ok: true }, errors: [] } })
    const card = scoreTrain(slow)
    expect(dim(card, 'performance').score).toBe(1)
    expect(dim(card, 'performance').binding[0].cause).toMatch(/ext-front: uncapped avg frame/)
  })

  it('keeps fidelity unmeasured (at most 3) for shots without a reference photo', () => {
    const card = scoreTrain(evidence({ refShots: { 'seat-day': 2 } }))
    expect(dim(card, 'fidelity').score).toBe(3)
    expect(dim(card, 'fidelity').binding[0].cause).toMatch(/no reference photo .*bogie/)
  })
})
