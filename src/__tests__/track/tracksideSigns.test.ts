import { describe, expect, it } from 'vitest'
import { getBorderCrossingById } from '../../world/borderCrossing'
import { getStationStopS } from '../../world/GlobalRailNetwork'
import { signalFamilyForCountry } from '../../world/trackside/signalStyles'
import { concreteSleeperWeightAtS, sleeperKindForFamily } from '../../world/trackside/sleepers'
import { signalSitesInRange } from '../../world/trackside/TracksideSignals'
import { distanceUnitM, signSitesInRange, speedBoardLabel } from '../../world/trackside/TracksideSigns'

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
})
