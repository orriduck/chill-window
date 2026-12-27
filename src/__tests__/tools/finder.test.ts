import { describe, expect, it, vi } from 'vitest'
// @ts-expect-error -- ESM Node tool without a declaration file
import { blocksFinder, compareFaults, gradeRow } from '../../../tools/station-refs/lib/faults.mjs'
// @ts-expect-error -- ESM Node tool without a declaration file
import { inspectLeg } from '../../../tools/station-refs/lib/finder.mjs'
// @ts-expect-error -- ESM Node tool without a declaration file
import { extractHighwayCrossings } from '../../../tools/station-refs/verifyPass1.mjs'
import { CROSSINGS } from '../../generated/lines/galesburg-chicago-union/crossings'

const fault = (overrides = {}) => gradeRow({ kind: 'street-in-air', km: 50, right: 30, size: 0.5, seen: 'seat', count: 5, ...overrides })

describe('Finder regressions and review gates', () => {
  it('reports the same street growing from 0.5m/P2 to 20m/P0 as fresh AND worsened', () => {
    const before = fault(), after = fault({ size: 20 })
    expect(before.level).toBe('P2')
    expect(after.level).toBe('P0')
    const diff = compareFaults([after], [before])
    expect(diff.fresh).toEqual([after])
    expect(diff.worsened).toEqual([{ before, after, reasons: ['severity', 'size'] }])
    expect(diff.added).toEqual([])
    expect(diff.gone).toEqual([])
    expect(blocksFinder({ rows: [after], diff })).toBe(true)
  })

  it('blocks magnitude growth within one tier, even when a size cap hides angular growth', () => {
    const before = fault({ kind: 'street-gap', right: 500, size: 50 })
    const after = fault({ kind: 'street-gap', right: 500, size: 100 })
    expect(before.level).toBe('P2')
    expect(after.deg).toBe(before.deg)
    const diff = compareFaults([after], [before])
    expect(diff.worsened).toEqual([{ before, after, reasons: ['size'] }])
    expect(diff.fresh).toEqual([after])
    expect(blocksFinder({ rows: [after], diff })).toBe(true)
  })

  it('reports a tier upgrade even when the physical size stays unchanged', () => {
    const before = fault({ seen: null, size: 20 }), after = fault({ size: 20 })
    expect(compareFaults([after], [before]).worsened).toEqual([{ before, after, reasons: ['severity'] }])
  })

  it('matches nearby places one-to-one and keeps truly added and gone places', () => {
    const before = fault(), neighbor = fault({ km: 50.04 }), removed = fault({ km: 90 })
    const added = fault({ km: 10 })
    const diff = compareFaults([neighbor, before, added], [before, removed])
    expect(diff.fresh).toEqual([neighbor, added])
    expect(diff.added).toEqual([neighbor, added])
    expect(diff.gone).toEqual([removed])
    expect(diff.worsened).toEqual([])
    const improved = fault({ size: 0.1 })
    expect(compareFaults([improved], [before]).fresh).toEqual([])
  })

  it.each([20, 1])('does not waive an unchanged current P0/P1 with a baseline (size %sm)', (size) => {
    const current = fault({ right: 5, size })
    expect(['P0', 'P1']).toContain(current.level)
    const diff = compareFaults([current], [current])
    expect(diff.fresh).toEqual([])
    expect(blocksFinder({ rows: [current], diff })).toBe(true)
    expect(blocksFinder({ rows: [fault()], diff: compareFaults([fault()], [fault()]) })).toBe(false)
  })

  it('keeps a 20m bridge-end air drop at P0 and explicitly requests review', () => {
    const bridge = fault({ kind: 'bridge-end-in-air', right: 5, size: 20 })
    expect(bridge.deg).toBeCloseTo(64.7, 1)
    expect(bridge.level).toBe('P0')
    expect(bridge.status).toBe('needs-review')
    expect(bridge.reviewReason).toContain('turning ramp')
    expect(blocksFinder({ rows: [bridge], diff: compareFaults([bridge], [bridge]) })).toBe(true)
  })

  it.each(['street-ends-at-line', 'street-cut-by-line', 'land-seam', 'house-in-land'])(
    'preserves visible severity while marking %s for review', (kind) => {
      const row = fault({ kind, size: 20, right: 5 })
      expect(row.level).toBe('P0')
      expect(row.status).toBe('needs-review')
      expect(row.reviewReason).toBeTruthy()
    }
  )

  it('requests review instead of downgrading a large collision supported by only one sample', () => {
    const row = fault({ kind: 'streets-collide', size: 2.9, right: 0, count: 1 })
    expect(row.level).toBe('P0')
    expect(row.status).toBe('needs-review')
  })
})

describe('Finder full-leg Pass-1', () => {
  it('uses one full scan for strict checks and every suspect window, even for a local comparison', async () => {
    const highway = extractHighwayCrossings(CROSSINGS).find((h: { km: number }) => h.km > 10 && h.km < 250 && Math.abs(h.km - 89.892) > 2)
    const full = [
      fault({ km: 2 }), fault({ km: 260 }),
      fault({ km: 89.892 }), fault({ km: highway.km }),
      fault({ kind: 'land-over-rail', km: 80 })
    ]
    const inspect = vi.fn(async () => full)
    const { checks, fullRows, rows } = await inspectLeg({
      leg: 'galesburg-chicago-union', inspect, fromKm: 20, toKm: 40
    })
    expect(inspect).toHaveBeenCalledTimes(1)
    expect(fullRows).toBe(full)
    expect(rows.every((r: { km: number }) => r.km >= 20 && r.km <= 40)).toBe(true)
    expect(checks.strict).toBe(true)
    const suspects = checks.checks.suspects
    expect(suspects.totalSuspects).toBe(full.length)
    expect(suspects.landOverRail).toBe(1)
    expect(suspects.status).toBe('FAIL')
    const windows: { id: string; total: number; fromKm: number; toKm: number }[] = suspects.windows
    expect(windows.find((w) => w.id === 'dep-2min')).toMatchObject({ fromKm: 0, toKm: 5, total: 1 })
    expect(windows.find((w) => w.id === 'arr-2min')).toMatchObject({ fromKm: 256.1, toKm: 261.1, total: 1 })
    expect(windows.find((w) => w.id === 'lm:big-bureau-creek-viaduct')).toMatchObject({ fromKm: 88.89, toKm: 90.89, total: 1 })
    expect(windows.some((w) => w.id.startsWith('hwy:') && w.total > 0 && w.fromKm <= highway.km && w.toKm >= highway.km)).toBe(true)
    expect(checks.failures.some((f: string) => f.includes('land-over-rail'))).toBe(true)
  })

  it('keeps clean dep/arr, landmark and highway windows when the full scan is empty', async () => {
    const { checks } = await inspectLeg({ leg: 'galesburg-chicago-union', inspect: async () => [] })
    expect(checks.strict).toBe(true)
    expect(checks.checks.suspects.totalSuspects).toBe(0)
    const windows: { id: string; total: number }[] = checks.checks.suspects.windows
    expect(windows.some((w) => w.id === 'dep-2min')).toBe(true)
    expect(windows.some((w) => w.id === 'arr-2min')).toBe(true)
    expect(windows.some((w) => w.id.startsWith('lm:'))).toBe(true)
    expect(windows.some((w) => w.id.startsWith('hwy:'))).toBe(true)
    expect(windows.every((w) => w.total === 0)).toBe(true)
  })
})
