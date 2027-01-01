import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { classifyFaultRow, extractStructuralBlockers, renderTriageMarkdown, triageLegsData } from '../../../tools/station-refs/lib/legTriage.mjs'

describe('legTriage systemic clustering & P0-first ranking', () => {
  const fixtureLegs = [
    {
      id: 'leg-alpha',
      corridor: 'Corridor North',
      legKm: 100,
      pass1: {
        failures: [
          '[Station bearings] alpha (from): kit travelBearingDeg 114.9° diverges 112.8° from traced leg-alpha heading 2.1° (limit < 45°)',
          '[Terrain voids/grade] 5 DEM void cell(s) (< -150 m) in scape.ts'
        ]
      },
      rows: [
        { kind: 'street-gap', level: 'P0', km: 20.1, right: 30, size: 150, deg: 20, seen: 'seat', what: '150 m of a street of class 6 are on the map and not drawn' },
        { kind: 'street-gap', level: 'P0', km: 20.2, right: 32, size: 180, deg: 21, seen: 'seat', what: '180 m of a street of class 6 are on the map and not drawn' },
        { kind: 'street-gap', level: 'P0', km: 55.0, right: 18, size: 40, deg: 15, seen: 'seat', what: '40 m are missing between two ends of a street of class 2' },
        { kind: 'bridge-end-in-air', level: 'P0', km: 20.15, right: 25, size: 30, deg: 40, seen: 'seat', what: 'a bridge of class 0 over the line ends 30.0 m over the land behind it' },
        { kind: 'thing-in-train', level: 'P0', km: 12.5, right: 4, size: 5, lat: 41.1, lon: -88.2, seen: 'seat', what: 'a pier, wall or mast of a street stands 0.1 to 2.0 m over the right rail, where the train passes' }
      ]
    },
    {
      id: 'leg-beta',
      corridor: 'Corridor South',
      legKm: 80,
      runLog: 'Error [ERR_MODULE_NOT_FOUND]: Cannot find module ./registration',
      rows: [
        // Ungraded rows should be auto-graded via faults.mjs.
        { kind: 'street-gap', km: 40.0, right: 28, size: 220, seen: 'seat', what: '220 m of a street of class 6 are on the map and not drawn' },
        { kind: 'street-gap', level: 'P1', km: 10.0, right: 40, size: 12, deg: 2.0, seen: 'seat', what: '12 m of a street of class 9 are on the map and not drawn' },
        { kind: 'thing-in-train', km: 5.2, right: 0, size: 6, lat: 46.7, lon: -71.3, seen: 'seat', what: 'a house stands 0.1 to 3.5 m over the right rail, where the train passes' }
      ]
    }
  ]

  it('clusters street-gap by emitter, class, length, distance, and nearby bridge context', () => {
    const info = classifyFaultRow(fixtureLegs[0].rows[0], { legKm: 100, bridgeKms: [20.15], seamKms: [], airKms: [] })
    expect(info.subtype).toBe('unrendered-road')
    expect(info.streetClassName).toBe('residential')
    expect(info.lengthBand).toBe('100-300m')
    expect(info.distanceBand).toBe('25-50m')
    expect(info.contextTags).toContain('bridge')
  })

  it('ranks P0 multipliers first, extracts structural blockers, grades ungraded rows, and sorts thing-in-train', () => {
    const report = triageLegsData(fixtureLegs, { top: 10 })
    expect(report.totals.ungradedConverted).toBe(2)
    expect(report.totals.p0).toBe(7) // 5 from alpha + 2 ungraded-converted from beta

    // Top cluster must be the 3x unrendered class-6 residential street-gap multiplier
    expect(report.worklist[0].kind).toBe('street-gap')
    expect(report.worklist[0].subtype).toBe('unrendered-road')
    expect(report.worklist[0].p0).toBe(3)
    expect(report.worklist[0].affectedLegCount).toBe(2)

    // P0 clusters must always precede P1-only clusters
    for (let i = 1; i < report.worklist.length; i++) {
      expect(report.worklist[i - 1].p0).toBeGreaterThanOrEqual(report.worklist[i].p0)
    }

    // Structural blockers explicitly extracted
    const blockerKinds = report.structuralBlockers.map((b: { kind: string }) => b.kind)
    expect(blockerKinds).toContain('bearing-mismatch')
    expect(blockerKinds).toContain('dem-void')
    expect(blockerKinds).toContain('pass1-esm-error')
    expect(report.structuralBlockers.find((b: { kind: string; count: number }) => b.kind === 'dem-void')?.count).toBe(5)

    // thing-in-train exact entries sorted by legId + km
    expect(report.thingInTrain).toHaveLength(2)
    expect(report.thingInTrain[0].legId).toBe('leg-alpha')
    expect(report.thingInTrain[0].subtype).toBe('pier-wall-mast')
    expect(report.thingInTrain[1].legId).toBe('leg-beta')
    expect(report.thingInTrain[1].subtype).toBe('house')
    expect(report.thingInTrain[1].lat).toBe(46.7)

    // Markdown rendering contains key headings & blockers
    const md = renderTriageMarkdown(report, { sourceLabel: 'fixture' })
    expect(md).toContain('## Structural Blockers')
    expect(md).toContain('unrendered-road')
    expect(md).toContain('bridge-end-in-air')
    expect(md).toContain('thing-in-train')
  })

  it('supports corridor and fault filters', () => {
    const filtered = triageLegsData(fixtureLegs, { corridor: 'north', fault: 'street-gap', top: 5 })
    expect(filtered.totals.legs).toBe(1)
    expect(filtered.totals.total).toBe(3)
    expect(filtered.worklist.every((c: { kind: string }) => c.kind === 'street-gap')).toBe(true)

    const blockers = extractStructuralBlockers('x', { failures: ['[Rail heights] x: the line moved: run with --fetch'] })
    expect(blockers[0]).toMatchObject({ kind: 'rail-heights-moved', level: 'P0' })
  })
})
