import { describe, expect, it } from 'vitest'
import { HighwayFurnitureCollector, type HighwayFurnitureSample } from '../../world/stations/highwayFurniture'

function makeHighwayRun(opts: {
  lenM: number
  stepM?: number
  halfM?: number
  cls?: number
  oneway?: boolean
  elevated?: boolean
  approach?: boolean
  dropM?: number
  sharedL?: boolean
  sharedR?: boolean
  deckY?: number
}): HighwayFurnitureSample[] {
  const step = opts.stepM ?? 5
  const half = opts.halfM ?? 5.75
  const y = opts.deckY ?? (opts.elevated ? 10 : 1)
  const drop = opts.dropM ?? (opts.elevated ? 10 : opts.approach ? 2.5 : 0)
  const out: HighwayFurnitureSample[] = []
  for (let d = 0; d <= opts.lenM; d += step) {
    out.push({
      lx: -half, ly: y, lz: d,
      rx: half, ry: y, rz: d,
      lg: y - drop, rg: y - drop,
      elevated: Boolean(opts.elevated),
      approach: Boolean(opts.approach),
      sharedL: opts.sharedL,
      sharedR: opts.sharedR,
      cls: opts.cls ?? 0,
      oneway: opts.oneway ?? true,
      along: d
    })
  }
  return out
}

describe('HighwayFurnitureCollector', () => {
  it('places profiled Jersey barriers on elevated interstate viaducts and skips shared interior edges', () => {
    const c = new HighwayFurnitureCollector()
    c.addRun(makeHighwayRun({ lenM: 360, elevated: true, cls: 0, oneway: true, sharedL: true }))
    expect(c.counts.barriers).toBeGreaterThan(60)
    expect(c.counts.guardrails).toBe(0)
    expect(c.counts.lights).toBeGreaterThanOrEqual(5)
  })

  it('places W-beam guardrails, median Jersey barriers, streetlights, and delineators on grade-separated interstates', () => {
    const c = new HighwayFurnitureCollector()
    c.addRun(makeHighwayRun({ lenM: 420, elevated: false, approach: true, cls: 0, oneway: true, dropM: 3.0 }))
    expect(c.counts.barriers).toBeGreaterThan(80)
    expect(c.counts.guardrails).toBeGreaterThan(80)
    expect(c.counts.lights).toBeGreaterThanOrEqual(6)
    expect(c.counts.delineators).toBeGreaterThanOrEqual(30)
  })

  it('places W-beam guardrails and delineators along highway ramps above grade', () => {
    const c = new HighwayFurnitureCollector()
    c.addRun(makeHighwayRun({ lenM: 120, halfM: 2.5, cls: 5, oneway: true, approach: true, dropM: 1.8 }))
    expect(c.counts.barriers).toBe(0)
    expect(c.counts.guardrails).toBeGreaterThan(40)
    expect(c.counts.delineators).toBeGreaterThanOrEqual(8)
  })

  it('emits zero furniture for ordinary non-elevated local streets', () => {
    const c = new HighwayFurnitureCollector()
    c.addRun(makeHighwayRun({ lenM: 300, halfM: 3.5, cls: 6, oneway: false, elevated: false, approach: false, dropM: 0 }))
    expect(c.empty).toBe(true)
  })

  it('builds instanced meshes tagged as sharedGeo and isHighwayFurniture anchored at deck height', () => {
    const c = new HighwayFurnitureCollector()
    c.addRun(makeHighwayRun({ lenM: 360, elevated: false, approach: true, cls: 0, oneway: true, dropM: 2.0, deckY: 14.5 }))
    const meshes = c.buildMeshes()
    expect(meshes.length).toBe(6)
    for (const m of meshes) {
      expect(m.userData.sharedGeo).toBe(true)
      expect(m.userData.isHighwayFurniture).toBe(true)
      expect(m.castShadow).toBe(false)
      expect(m.count).toBeGreaterThan(0)
    }
    const barriers = meshes.find((m) => m.name === 'HighwayJerseyBarriers')!
    expect(barriers).toBeDefined()
    expect(barriers.instanceMatrix.array[13]).toBeCloseTo(14.5, 2)
    expect(barriers.geometry.getAttribute('position').count).toBeGreaterThan(24)
  })
})
