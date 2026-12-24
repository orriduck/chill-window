import { describe, expect, it } from 'vitest'
import { getStationStopS } from '../../world/GlobalRailNetwork'
import { distanceUnitM, signSitesInRange, speedBoardLabel } from '../../world/trackside/TracksideSigns'

describe('trackside signs', () => {
  it('uses miles in North America and the UK, kilometres elsewhere', () => {
    expect(distanceUnitM('us')).toBeCloseTo(1609.344)
    expect(distanceUnitM('uk')).toBeCloseTo(1609.344)
    expect(distanceUnitM('ch')).toBe(1000)
    expect(speedBoardLabel('de')).toBe('6')
  })

  it('places distance posts and speed boards on both tracks around a station', () => {
    const stop = getStationStopS(2)
    const sites = signSitesInRange(stop - 4000, stop + 4000)
    expect(sites.filter((s) => s.kind === 'distance').length).toBeGreaterThanOrEqual(6)
    expect(sites.some((s) => s.kind === 'speed' && s.track === 1)).toBe(true)
    expect(sites.some((s) => s.kind === 'speed' && s.track === 2)).toBe(true)
    for (const s of sites) expect(s.label).toMatch(/^\d{1,3}$/)
  })
})
