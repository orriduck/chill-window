import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { CROSSINGS as LINCOLN_OMAHA_CROSSINGS } from '../../generated/lines/lincoln-ne-omaha/crossings'
import { CROSSINGS as MCCOOK_HASTINGS_CROSSINGS } from '../../generated/lines/mccook-hastings-ne/crossings'
import { getBorderCrossingById } from '../../world/borderCrossing'
import { crossingAt, crossingBreaksFenceInList, crossingSkew, decodeCrossings, type Crossing } from '../../world/crossings'
import { getStationStopS } from '../../world/GlobalRailNetwork'
import { gamePast, surveyedLines } from '../../world/surveyedRail'
import { signalFamilyForCountry } from '../../world/trackside/signalStyles'
import { concreteSleeperWeightAtS, sleeperKindForFamily } from '../../world/trackside/sleepers'
import { signalSitesInRange } from '../../world/trackside/TracksideSignals'
import { TracksideSigns, distanceUnitM, microDetailSitesInRange, signSitesInRange, speedBoardLabel } from '../../world/trackside/TracksideSigns'
import type { SplineSample } from '../../world/WorldSpline'

function mockSample(s: number): SplineSample {
  return {
    s,
    pos: new THREE.Vector3(s, 0, 0),
    tangent: new THREE.Vector3(1, 0, 0),
    flatRight: new THREE.Vector3(0, 0, 1),
    normal: new THREE.Vector3(0, 1, 0),
    bank: 0,
    tunnelFactor: 0,
    viaductFactor: 0,
    snowShedFactor: 0
  } as unknown as SplineSample
}

function insideLevelCrossing(past: number, lat: number, list: readonly Crossing[]): boolean {
  return list.some((c) => {
    if (c.kind !== 'level') return false
    const half = (c.halfM + 0.5) * crossingSkew(c)
    return Math.abs(past - crossingAt(c, lat).past) < half
  })
}

function postPositionsX(signs: TracksideSigns): number[] {
  const posts = signs.group.getObjectByName('TracksideSignPosts') as THREE.InstancedMesh
  const m = new THREE.Matrix4()
  const p = new THREE.Vector3()
  const xs: number[] = []
  for (let i = 0; i < posts.count; i++) {
    posts.getMatrixAt(i, m)
    p.setFromMatrixPosition(m)
    xs.push(p.x)
  }
  return xs
}

describe('trackside signs', () => {
  it('uses miles in the USA and UK, kilometres in Canada and elsewhere', () => {
    expect(distanceUnitM('us')).toBeCloseTo(1609.344)
    expect(distanceUnitM('uk')).toBeCloseTo(1609.344)
    expect(distanceUnitM('ca')).toBe(1000)
    expect(distanceUnitM('ch')).toBe(1000)
    expect(speedBoardLabel('us')).toBe('40')
    expect(speedBoardLabel('ca')).toBe('60')
    expect(speedBoardLabel('de')).toBe('6')
    expect(signalFamilyForCountry('USA')).toBe('us')
    expect(signalFamilyForCountry('Canada')).toBe('ca')
    expect(sleeperKindForFamily('us')).toBe('timber')
    expect(sleeperKindForFamily('ca')).toBe('timber')
  })

  it('places distance posts and speed boards on both tracks around a station', () => {
    const stop = getStationStopS(2)
    const sites = signSitesInRange(stop - 4000, stop + 4000)
    expect(sites.filter((s) => s.kind === 'distance').length).toBeGreaterThanOrEqual(6)
    expect(sites.some((s) => s.kind === 'speed' && s.track === 1)).toBe(true)
    expect(sites.some((s) => s.kind === 'speed' && s.track === 2)).toBe(true)
    for (const s of sites.filter((x) => x.kind === 'distance' || x.kind === 'speed')) {
      expect(s.label).toMatch(/^\d{1,3}$/)
    }
  })

  it('switches US -> CA signage strictly at borderS and emits POWER OFF / POWER ON neutral-section boards', () => {
    const maineQc = getBorderCrossingById('us-ca-maine-quebec')!
    const signs = signSitesInRange(maineQc.borderS - 3000, maineQc.borderS + 3000)
    const usPosts = signs.filter((s) => s.kind === 'distance' && s.s < maineQc.borderS)
    const caPosts = signs.filter((s) => s.kind === 'distance' && s.s >= maineQc.borderS)
    expect(usPosts.length).toBeGreaterThanOrEqual(1)
    expect(caPosts.length).toBeGreaterThanOrEqual(1)
    expect(usPosts.every((s) => s.family === 'us')).toBe(true)
    expect(caPosts.every((s) => s.family === 'ca')).toBe(true)

    const off1 = signs.find((s) => s.kind === 'power-off' && s.track === 1)
    const on1 = signs.find((s) => s.kind === 'power-on' && s.track === 1)
    const off2 = signs.find((s) => s.kind === 'power-off' && s.track === 2)
    const on2 = signs.find((s) => s.kind === 'power-on' && s.track === 2)
    expect(off1?.s).toBe(maineQc.borderS - maineQc.neutralHalfSpanM)
    expect(on1?.s).toBe(maineQc.borderS + maineQc.neutralHalfSpanM)
    expect(off2?.s).toBe(maineQc.borderS + maineQc.neutralHalfSpanM)
    expect(on2?.s).toBe(maineQc.borderS - maineQc.neutralHalfSpanM)

    // Signals switch US -> CA across borderS and both keep timber sleepers
    const sigs = signalSitesInRange(maineQc.borderS - 2500, maineQc.borderS + 2500)
    expect(sigs.filter((s) => s.s < maineQc.borderS).every((s) => s.family === 'us')).toBe(true)
    expect(sigs.filter((s) => s.s >= maineQc.borderS).every((s) => s.family === 'ca')).toBe(true)
    expect(concreteSleeperWeightAtS(maineQc.borderS - 10)).toBe(0)
    expect(concreteSleeperWeightAtS(maineQc.borderS + 10)).toBe(0)
  })

  it('clears reflector and sign posts inside Lincoln->Omaha (level 47) and McCook->Hastings (level 12) crossings while keeping non-crossing posts', () => {
    const cases = [
      { id: 'lincoln-ne-omaha', name: 'Lincoln->Omaha level 47', postS: 32913840, raw: LINCOLN_OMAHA_CROSSINGS },
      { id: 'mccook-hastings-ne', name: 'McCook->Hastings level 12', postS: 32538480, raw: MCCOOK_HASTINGS_CROSSINGS }
    ].map((tc) => {
      const line = surveyedLines().find((x) => x.line.id === tc.id)!
      return { ...tc, baseS: line.stopS, crossings: decodeCrossings(tc.raw, (m) => gamePast(line, m)) }
    })

    for (const tc of cases) {
      const levelCrossings = tc.crossings.filter((c) => c.kind === 'level')
      const postPast = tc.postS - tc.baseS
      expect(insideLevelCrossing(postPast, -3.25, levelCrossings), `${tc.name} fixture overlaps level crossing`).toBe(true)
      expect(crossingBreaksFenceInList(postPast, tc.crossings), `${tc.name} flagged by crossingBreaksFenceInList`).toBe(true)

      const minS = tc.postS - 600
      const maxS = tc.postS + 600
      const baseCtx = {
        sampleLocal: mockSample,
        track2LateralM: () => 4.2,
        skip: () => false
      }

      const unfiltered = new TracksideSigns()
      unfiltered.rebuild(minS, maxS, baseCtx)
      const beforeXs = postPositionsX(unfiltered)
      unfiltered.dispose()

      const filtered = new TracksideSigns()
      filtered.rebuild(minS, maxS, {
        ...baseCtx,
        nearLevelCrossing: (s) => crossingBreaksFenceInList(s - tc.baseS, tc.crossings)
      })
      const afterXs = postPositionsX(filtered)
      filtered.dispose()

      const beforeHits = beforeXs.filter((x) => insideLevelCrossing(x - tc.baseS, -3.25, levelCrossings))
      const afterHits = afterXs.filter((x) => insideLevelCrossing(x - tc.baseS, -3.25, levelCrossings))

      expect(beforeHits.length, `${tc.name} had crossing overlap before fix`).toBeGreaterThanOrEqual(1)
      expect(afterHits, `${tc.name} must have 0 posts inside level crossing`).toHaveLength(0)

      // Non-crossing posts in the same window remain intact
      const expectedNonCrossing = beforeXs.filter((x) => !crossingBreaksFenceInList(x - tc.baseS, tc.crossings))
      expect(afterXs.length).toBeGreaterThan(0)
      expect(afterXs.length).toBe(expectedNonCrossing.length)
      expect(microDetailSitesInRange(minS, maxS).some((s) => s.s === tc.postS && s.kind === 'hectometre')).toBe(true)
    }
  })

  it('preserves neutral-section POWER OFF / POWER ON boards even if nearLevelCrossing reports true', () => {
    const maineQc = getBorderCrossingById('us-ca-maine-quebec')!
    const signs = new TracksideSigns()
    signs.rebuild(maineQc.borderS - 1000, maineQc.borderS + 1000, {
      sampleLocal: mockSample,
      track2LateralM: () => 4.2,
      skip: () => false,
      nearLevelCrossing: () => true
    })
    const xs = postPositionsX(signs)
    signs.dispose()
    // Track 1 & 2 POWER OFF / POWER ON boards = 4 posts
    expect(xs.length).toBe(4)
  })
})
