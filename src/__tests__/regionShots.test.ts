import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { REGION_IDS } from '../world/regions/RegionSpec'
import { REGION_SHOT_IDS, buildRegionShotPlan, regionHub } from '../world/regions/RegionShots'
import { auditedRegions } from '../world/regions/RegionTransects'
import { dominantRegion, regionWeightOf, sampleRegionWeights } from '../world/regions/RegionSampler'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { MIN_REVIEW_ACCURACY, NOT_SURE, scoreReview } from '../../scripts/lib/reviewScore.mjs'

describe('region shot plan (plan 4.1)', () => {
  it('builds the same 8 shots in a fixed order for every region', () => {
    for (const id of REGION_IDS) {
      const plan = buildRegionShotPlan(id)
      expect(plan.map((s) => s.id)).toEqual([...REGION_SHOT_IDS])
      expect(buildRegionShotPlan(id)).toEqual(plan)
      for (const s of plan) {
        expect(Number.isFinite(s.routeS)).toBe(true)
        expect(s.region).toBe(id)
      }
    }
  })

  it('places in-region shots inside the region and border shots on its borders', () => {
    for (const id of REGION_IDS) {
      const byId = Object.fromEntries(buildRegionShotPlan(id).map((s) => [s.id, s]))
      for (const k of ['window-left', 'window-dusk'] as const) {
        expect(regionWeightOf(sampleRegionWeights(byId[k].routeS), id), `${id} ${k}`).toBe(1)
      }
      for (const k of ['exterior-bridge', 'hub-approach'] as const) {
        expect(dominantRegion(sampleRegionWeights(byId[k].routeS)), `${id} ${k}`).toBe(id)
      }
      for (const k of ['border-in', 'border-out'] as const) {
        const w = sampleRegionWeights(byId[k].routeS)
        expect([w.a, w.b], `${id} ${k}`).toContain(id)
      }
    }
  })

  it('uses the right seats, the dusk hour and the busiest hub platform', () => {
    const plan = Object.fromEntries(buildRegionShotPlan('jiangnan').map((s) => [s.id, s]))
    expect(plan['window-left'].seatIndex).toBe(0)
    expect(plan['window-right'].seatIndex).toBe(1)
    expect(plan['window-right'].yawDeg).toBe(270)
    expect(plan['window-left'].routeS).toBe(plan['window-right'].routeS)
    expect(plan['window-dusk'].localHours).toBeGreaterThan(18)
    expect(plan['exterior-bridge'].camera).toBe('exterior')
    expect(regionHub('jiangnan').id).toBe('shanghai-hongqiao')
    const hub = plan['hub-platform']
    expect(hub.camera).toBe('platform')
    expect(GLOBAL_STATIONS[hub.stationNumber! - 1].id).toBe('shanghai-hongqiao')
    expect(hub.routeS - plan['hub-approach'].routeS).toBe(1500)
  })

  it('adds fixed material shots for wet surfaces, water, glass and night', () => {
    const plan = Object.fromEntries(buildRegionShotPlan('jiangnan').map((s) => [s.id, s]))
    expect(plan['platform-wet']).toMatchObject({ camera: 'platform', weather: 'rain', stationNumber: plan['hub-platform'].stationNumber })
    expect(plan['platform-wet'].wetness).toBeGreaterThan(0.9)
    expect(plan['bridge-low-sun']).toMatchObject({ camera: 'exterior', routeS: plan['exterior-bridge'].routeS })
    expect(plan['bridge-low-sun'].localHours).toBeGreaterThan(17)
    expect(plan['window-glass']).toMatchObject({ routeS: plan['window-left'].routeS, seatIndex: 0, yawDeg: -30, pitchDeg: -20 })
    expect(plan['cabin-night'].localHours).toBeGreaterThan(21)
    expect(plan['window-left'].wetness).toBeLessThan(0.2)
  })

  it('has a checked-in baseline for every shot of every audited region', () => {
    for (const region of auditedRegions()) {
      for (const shot of REGION_SHOT_IDS) {
        const p = resolve(process.cwd(), 'tests/baselines/regions', region, `${shot}.webp`)
        expect(existsSync(p), `missing baseline ${region}/${shot}; run npm run verify:regions -- --update-baseline`).toBe(true)
      }
    }
  })
})

describe('blind review scorer (plan 4.3)', () => {
  const key = { 'view-01': 'jiangnan', 'view-02': 'jiangnan', 'view-03': 'alps', 'view-04': 'central-china', 'view-05': 'jiangnan' }

  it('passes at 80 % on target images with no alps confusion', () => {
    const r = scoreReview(key, { 'view-01': 'jiangnan', 'view-02': 'jiangnan', 'view-03': 'alps', 'view-04': NOT_SURE, 'view-05': 'jiangnan' }, ['jiangnan'])
    expect(r.accuracy).toBe(1)
    expect(r.passed).toBe(true)
    expect(MIN_REVIEW_ACCURACY).toBe(0.8)
  })

  it('fails below 80 %, on any alps confusion, and on unanswered images', () => {
    const low = scoreReview(key, { 'view-01': 'jiangnan', 'view-02': NOT_SURE, 'view-03': 'alps', 'view-04': 'central-china', 'view-05': 'central-china' }, ['jiangnan'])
    expect(low.accuracy).toBeCloseTo(1 / 3, 2)
    expect(low.passed).toBe(false)

    const alpsRead = scoreReview(key, { 'view-01': 'jiangnan', 'view-02': 'jiangnan', 'view-03': 'jiangnan', 'view-04': 'central-china', 'view-05': 'jiangnan' }, ['jiangnan'])
    expect(alpsRead.accuracy).toBe(1)
    expect(alpsRead.confusions).toEqual([{ id: 'view-03', truth: 'alps', pick: 'jiangnan' }])
    expect(alpsRead.passed).toBe(false)

    const missing = scoreReview(key, { 'view-01': 'jiangnan', 'view-02': 'jiangnan', 'view-05': 'jiangnan', 'view-03': 'alps' }, ['jiangnan'])
    expect(missing.missing).toEqual(['view-04'])
    expect(missing.passed).toBe(false)
  })
})
