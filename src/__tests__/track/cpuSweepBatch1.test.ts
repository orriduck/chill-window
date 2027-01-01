import { describe, expect, it } from 'vitest'
import { CROSSINGS as ce } from '../../generated/lines/cleveland-erie/crossings'
import { CROSSINGS as eb } from '../../generated/lines/erie-buffalo/crossings'
import { CROSSINGS as nhp } from '../../generated/lines/new-haven-providence/crossings'
import { CROSSINGS as oo } from '../../generated/lines/omaha-osceola/crossings'
import { CROSSINGS as qc } from '../../generated/lines/saint-georges-qc-quebec-city/crossings'
import { PATH_CLS, decodeCrossings, type Crossing } from '../../world/crossings'
import { clampCrossingApproachSpikes } from '../../world/stations/legCrossings'
import { measuredLineWaterKind } from '../../world/water/waterMaterial'

function maxOuterGrade(c: Crossing, h: readonly number[]): number {
  let maxG = 0
  for (let i = 1; i < c.points.length; i++) {
    const a = c.points[i - 1], b = c.points[i]
    if (i - 1 >= c.lo && i <= c.hi) continue
    const dr = Math.abs(b.run - a.run)
    if (dr > 0.01) maxG = Math.max(maxG, Math.abs(h[i] - h[i - 1]) / dr)
  }
  return maxG
}

describe('CPU sweep batch 1 regressions', () => {
  it('maps all seven inland wide-river corridors to river water look', () => {
    const riverLines = [
      'saint-georges-qc-quebec-city',
      'omaha-osceola',
      'osceola-galesburg',
      'lincoln-ne-omaha',
      'brunswick-waterville-me',
      'jackman-me-saint-georges-qc',
      'rochester-syracuse'
    ]
    for (const id of riverLines) {
      expect(measuredLineWaterKind({ id }), id).toBe('river')
    }
    // Keep existing Great Lakes and coastal ocean mappings intact.
    expect(measuredLineWaterKind({ id: 'cleveland-erie' })).toBe('lake')
    expect(measuredLineWaterKind({ id: 'penn-new-haven' })).toBe('sea')
    expect(measuredLineWaterKind({ id: 'new-haven-providence' })).toBe('sea')
  })

  it('marks zero-transverse-span parallel PATH_CLS crossings as non-crossing', () => {
    const list = decodeCrossings(qc)
    const degenerateOver = list.find((c) => c.kind === 'over' && Math.abs(c.points[c.mid].past - 25524) < 15)!
    expect(degenerateOver.cls).toBe(PATH_CLS)
    expect(degenerateOver.crossesRail).toBe(false)

    for (const past of [5162, 5170, 13195, 13209]) {
      const c = list.find((o) => o.kind === 'under' && Math.abs(o.points[o.mid].past - past) < 2)!
      expect(c.cls, `qc @ ${past}`).toBe(PATH_CLS)
      expect(c.crossesRail, `qc @ ${past}`).toBe(false)
    }

    // Real transverse footpath underpass at 115.910 km remains active.
    const realPath = list.find((o) => o.kind === 'under' && Math.abs(o.points[o.mid].past - 115910) < 2)!
    expect(realPath.cls).toBe(PATH_CLS)
    expect(realPath.crossesRail).not.toBe(false)
  })

  it('smooths extreme DEM dropout spikes on overbridge and underpass approaches without moving endpoints or core span', () => {
    const cases = [
      // ce-140768, ce-9274, and ce-142431 were smoothed directly in cleveland-erie/crossings.ts;
      // keep asserting they stay clean and unchanged by the clamp guard.
      { name: 'ce-140768', data: ce, past: 140768, kind: 'over' as const, maxAfter: 0.181, cleanData: true },
      { name: 'ce-9274', data: ce, past: 9274, kind: 'over' as const, maxAfter: 0.181, cleanData: true },
      { name: 'ce-142431', data: ce, past: 142431, kind: 'under' as const, maxAfter: 0.181, cleanData: true },
      { name: 'nhp-10509', data: nhp, past: 10509, kind: 'over' as const, maxAfter: 0.181, cleanData: false }
    ]
    for (const tc of cases) {
      const c = decodeCrossings(tc.data).find((o) => o.kind === tc.kind && Math.abs(o.points[o.mid].past - tc.past) < 5)!
      const rawH = c.points.map((p) => p.h)
      const clampedH = clampCrossingApproachSpikes(c.points, c.kind, c.lo, c.hi, 0.18)
      if (tc.cleanData) {
        expect(maxOuterGrade(c, rawH), `${tc.name} before`).toBeLessThanOrEqual(tc.maxAfter)
      } else {
        expect(maxOuterGrade(c, rawH), `${tc.name} before`).toBeGreaterThan(0.5)
      }
      expect(maxOuterGrade(c, clampedH), `${tc.name} after`).toBeLessThanOrEqual(tc.maxAfter)
      // Endpoints and core span [lo..hi] stay exact.
      expect(clampedH[0], `${tc.name} start`).toBe(rawH[0])
      expect(clampedH[clampedH.length - 1], `${tc.name} end`).toBe(rawH[rawH.length - 1])
      for (let i = c.lo; i <= c.hi; i++) {
        expect(clampedH[i], `${tc.name} core[${i}]`).toBe(rawH[i])
      }
    }

    // Real monotonic drop between pinned endpoints (eb 139549) is not artificially distorted.
    const ebC = decodeCrossings(eb).find((o) => o.kind === 'under' && Math.abs(o.points[o.mid].past - 139549) < 5)!
    const ebClamped = clampCrossingApproachSpikes(ebC.points, ebC.kind, ebC.lo, ebC.hi, 0.18)
    expect(ebClamped[0]).toBe(ebC.points[0].h)
    expect(ebClamped[ebClamped.length - 1]).toBe(ebC.points[ebC.points.length - 1].h)
    for (let i = ebC.lo; i <= ebC.hi; i++) expect(ebClamped[i]).toBe(ebC.points[i].h)
  })

  it('confirms both saturated 1-byte river crossings have matching wideSpans overrides', () => {
    for (const [name, data, target] of [
      ['saint-georges-qc-quebec-city', qc, 95035],
      ['omaha-osceola', oo, 35439]
    ] as const) {
      const list = decodeCrossings(data)
      const c = list.find((o) => o.kind === 'water' && Math.abs(o.points[o.mid].past - target) < 5)!
      expect(c.halfM, `${name} packed ceiling`).toBe(63.75)
      const ws = data.wideSpans?.find(([past]) => Math.abs(past - c.points[c.mid].past) < 0.5)
      expect(ws, `${name} wideSpans entry`).toBeDefined()
      expect(ws![2] - ws![1], `${name} span width`).toBeGreaterThan(400)
    }
  })
})
