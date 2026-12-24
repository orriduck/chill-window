import { describe, expect, it } from 'vitest'
import { getStationStopS } from '../../world/GlobalRailNetwork'
import { signalSitesInRange } from '../../world/trackside/TracksideSignals'

describe('trackside signals', () => {
  it('places home and starter signals for both tracks around a station', () => {
    const stop = getStationStopS(2)
    const sites = signalSitesInRange(stop - 3000, stop + 3000)
    for (const track of [1, 2] as const) {
      expect(sites.some((x) => x.track === track && x.role === 'home')).toBe(true)
      expect(sites.some((x) => x.track === track && x.role === 'starter')).toBe(true)
    }
    for (const x of sites) expect(((x.s - 30) % 60 + 60) % 60).toBe(0)
  })
})
