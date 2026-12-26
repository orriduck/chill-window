import { describe, expect, it } from 'vitest'
import { OPEN_SECTIONS } from '../../world/openStations'
import {
  planCorridorSegments,
  sliceLegSegments
  // @ts-expect-error -- ESM Node script without TypeScript declaration file
} from '../../../tools/station-refs/planSegments.mjs'
import {
  verifySegment
  // @ts-expect-error -- ESM Node script without TypeScript declaration file
} from '../../../tools/station-refs/verifySegment.mjs'

describe('20 km x 5 km corridor segment planner & verifier', () => {
  it('slices every open leg into non-overlapping 20 km segments in P1 -> P2 -> P3 order with single station owners', () => {
    const plan = planCorridorSegments()

    expect(plan.missingOpenLegs).toEqual([])
    expect(plan.totals.legs).toBe(OPEN_SECTIONS.reduce((n, section) => n + section.length - 1, 0))
    expect(plan.summaryByPriority.map((g: { priority: string }) => g.priority)).toEqual(['P1', 'P2', 'P3'])

    // Priority order is strictly non-decreasing across legs (P1 Chicago<->NY -> P2 NEC/Maine -> P3 Europe).
    const order: Record<string, number> = { P1: 1, P2: 2, P3: 3 }
    for (let i = 1; i < plan.legs.length; i++) {
      expect(order[plan.legs[i].priority]).toBeGreaterThanOrEqual(order[plan.legs[i - 1].priority])
    }

    // Every station across all open sections is owned by at most one segment (prevents Swarm edit collisions).
    const owners = new Map<string, string>()
    for (const leg of plan.legs) {
      let prevEnd = 0
      for (const seg of leg.segments) {
        expect(seg.startKm).toBe(prevEnd)
        expect(seg.endKm).toBeGreaterThan(seg.startKm)
        expect(seg.lateralHalfKm).toBe(2.5)
        prevEnd = seg.endKm
        for (const st of seg.ownedStations) {
          expect(owners.has(st)).toBe(false)
          owners.set(st, seg.id)
        }
      }
      expect(prevEnd).toBeCloseTo(leg.legKm, 2)
    }

    // Folds tiny trailing tails (< 4 km) into the last segment instead of emitting tiny stubs.
    const syracuse = sliceLegSegments({
      id: 'syracuse-albany',
      from: 'syracuse',
      to: 'albany-rensselaer',
      legM: 240_204,
      priority: 'P1',
      priorityLabel: 'P1: Chicago ↔ New York',
      toIsSectionEnd: false,
      terrainSource: '3dep'
    })
    expect(syracuse).toHaveLength(12)
    expect(syracuse.at(-1)?.startKm).toBe(220)
    expect(syracuse.at(-1)?.endKm).toBe(240.2)
  })

  it('verifies a measured 20 km x 5 km slice across all 6 lenses and reports missing data cleanly on alternate-branch legs', async () => {
    const measured = await verifySegment({ segment: 'providence-boston-s01' })
    expect(measured.lineId).toBe('providence-boston')
    expect(measured.rangeKm).toEqual([0, 20])
    expect(measured.lateralHalfKm).toBe(2.5)
    expect(measured.missingData).toEqual([])
    expect(measured.lenses.station).toHaveLength(1)
    expect(measured.lenses.station[0]).toMatchObject({
      id: 'providence',
      role: 'owned',
      hasHeroGlb: true,
      signagePresent: true,
      signageVerified: 'photo'
    })
    expect(measured.lenses.roads?.count).toBeGreaterThan(0)
    expect(measured.lenses.bridgesTunnels?.crossingsTotal).toBeGreaterThan(0)
    expect(measured.lenses.environment?.buildingsTotal).toBeGreaterThan(0)
    expect(measured.lenses.environment?.hasBuildingFlags).toBe(true)
    expect(measured.lenses.assets.lazyLineImportOk).toBe(true)
    expect(measured.lenses.terrain?.voidCells).toBe(0)

    // Downeaster branch leg (Boston-Portland) is wired into verifySegment.mjs (PR #634) via src/world/boston/portland/towns/.
    const branch = await verifySegment({ line: 'boston-portland', fromKm: 0, toKm: 20 })
    expect(branch.missingData).toEqual([])
    expect(['pass', 'warn']).toContain(branch.status)
    expect(branch.lenses.station[0]?.id).toBe('boston-south')
    expect(branch.lenses.station[0]?.signageVerified).toBe('photo')
    expect(branch.lenses.roads?.count).toBeGreaterThan(0)
    expect(branch.lenses.roads?.bridgeFlagCount).toBeGreaterThan(0)
    expect(branch.lenses.bridgesTunnels?.crossingsTotal).toBeGreaterThan(0)
    expect(branch.lenses.environment?.buildingsTotal).toBeGreaterThan(0)
  })
})
