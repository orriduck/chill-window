import { describe, expect, it } from 'vitest'
import { GLOBAL_STATIONS, getStationStopS } from '../world/GlobalRailNetwork'
import { SIGNAL_FAMILIES, getSignalStyle, signalFamilyForCountry } from '../world/trackside/signalStyles'
import { BLOCK_SIGNAL_SPACING_M, signalSitesInRange } from '../world/trackside/TracksideSignals'

describe('trackside signals', () => {
  it('maps every network country to a signal family', () => {
    const families = new Set(GLOBAL_STATIONS.map((s) => signalFamilyForCountry(s.country)))
    expect([...families].sort()).toEqual(['cn', 'de', 'fr', 'jp', 'osjd', 'uk', 'us', 'ch'].sort())
  })

  it('builds a body and lamp slots for every family', () => {
    for (const f of SIGNAL_FAMILIES) {
      const style = getSignalStyle(f)
      expect(style.geometry.getAttribute('color')).toBeTruthy()
      for (const slot of Object.values(style.aspectSlot)) expect(style.slots[slot]).toBeTruthy()
    }
  })

  it('places home and starter signals for both tracks around a station', () => {
    const stop = getStationStopS(2)
    const sites = signalSitesInRange(stop - 3000, stop + 3000)
    for (const track of [1, 2] as const) {
      expect(sites.some((x) => x.track === track && x.role === 'home')).toBe(true)
      expect(sites.some((x) => x.track === track && x.role === 'starter')).toBe(true)
    }
    for (const x of sites) expect(((x.s - 30) % 60 + 60) % 60).toBe(0)
  })

  it('keeps block signals on open line away from stations', () => {
    const a = getStationStopS(40)
    const b = getStationStopS(41)
    const sites = signalSitesInRange(a, b).filter((x) => x.role === 'block')
    if (b - a > 6000) expect(sites.length).toBeGreaterThan(0)
    for (const x of sites) expect(Math.min(x.s - a, b - x.s)).toBeGreaterThan(2000)
    expect(BLOCK_SIGNAL_SPACING_M).toBeGreaterThanOrEqual(1000)
  })
})
