import { describe, expect, it } from 'vitest'
import { OPEN_SECTIONS } from '../../world/openStations'
import { getStationIndexById } from '../../world/GlobalRailNetwork'
import { getStationDescriptor } from '../../world/BiomeRegistry'
import { OPEN_STATION_SIGNAGE, resolveStationSignageConfig } from '../../stations/stationSignage'
import { resolvePlatformPidSpec } from '../../stations/StationDwellCraft'

describe('Open station photo-backed signage & US PID boards', () => {
  const openIds = OPEN_SECTIONS.flat()

  it('distinguishes proposed or estimated boards from photo-verified platform signs', () => {
    // Regional photographs can establish a setting without showing a legible sign.
    const estimates = new Set(['tadoussac', 'baie-comeau', 'port-cartier', 'sept-iles', 'oreway',
      'emeril-junction', 'menihek', 'schefferville', 'kuujjuaq',
      'kangirsuk', 'quaqtaq-portal', 'kimmirut', 'iqaluit', 'pangnirtung', 'qikiqtarjuaq', 'sisimiut', 'kangerlussuaq', 'maniitsoq', 'nuuk-greenland', 'paamiut', 'qaqortoq', 'prins-christian-sund', 'skjoldungen-halt', 'tasiilaq'])
    for (const id of openIds) {
      const desc = getStationDescriptor(getStationIndexById(id))
      const cfg = resolveStationSignageConfig(id, desc)
      expect(cfg, `${id} should have a signage config`).not.toBeNull()
      expect(OPEN_STATION_SIGNAGE[id], `${id} should be explicitly registered`).toBeDefined()
      expect(cfg!.primary.trim().length, `${id} primary nameplate text`).toBeGreaterThan(2)
      const estimated = estimates.has(id)
      expect(cfg!.verified, `${id} photo verification status`).toBe(estimated ? 'estimated' : 'photo')
      if (estimated) expect(cfg!.note?.trim().length, `${id} design rationale`).toBeGreaterThan(0)
      const ref = new URL(cfg!.photoRef)
      expect(ref.protocol).toBe('https:')
      const host = id === 'oreway' ? 'museevirtuel.schefferville.ca' : id === 'menihek' ? 'nlhydro.com' : 'commons.wikimedia.org'
      expect(ref.hostname, `${id} sign or setting reference`).toBe(host)
    }
    expect(OPEN_STATION_SIGNAGE['zurich-hb'].style).toBe('sbb-cobalt')
    expect(OPEN_STATION_SIGNAGE['salzburg-hbf'].style).toBe('oebb-blue')
    expect(OPEN_STATION_SIGNAGE['new-york-penn'].style).toBe('nyc-penn-triband')
    expect(OPEN_STATION_SIGNAGE['new-haven-union'].style).toBe('mta-metro-north-nh')
    expect(OPEN_STATION_SIGNAGE.poughkeepsie.style).toBe('mta-metro-north-hudson')
    expect(OPEN_STATION_SIGNAGE.providence.style).toBe('providence-joint')
    expect(OPEN_STATION_SIGNAGE['boston-south'].style).toBe('boston-south-hub')
    for (const id of ['portland-me', 'freeport', 'brunswick']) {
      expect(OPEN_STATION_SIGNAGE[id].style).toBe('amtrak-downeaster')
    }
  })

  it('resolves Boston–Portland–Brunswick corridor pack signage by operator without bleeding MBTA purple into Maine', () => {
    expect(resolveStationSignageConfig('r2-portland-transportation-center')?.style).toBe('amtrak-downeaster')
    expect(resolveStationSignageConfig('r2-freeport')?.style).toBe('amtrak-downeaster')
    expect(resolveStationSignageConfig('r2-brunswick')?.style).toBe('amtrak-downeaster')
    expect(resolveStationSignageConfig('r2-back-bay-7')?.style).toBe('mbta-commuter')
    expect(resolveStationSignageConfig('r2-haverhill')?.style).toBe('mbta-commuter')
    expect(resolveStationSignageConfig('north-0')).toBeNull()
  })

  it('renders authentic US operator PID departures without stale Providence end-of-route or European EC codes', () => {
    const pvd = resolvePlatformPidSpec(getStationDescriptor(getStationIndexById('providence')))
    expect(pvd.headerTitle).not.toContain('End of route')
    expect(pvd.rows[0].service).toBe('ACELA')

    const bos = resolvePlatformPidSpec(getStationDescriptor(getStationIndexById('boston-south')), 10.2, true)
    expect(bos.platformLabel).toBe('Track 4')
    expect(bos.rows[0].service).toBe('ACELA')

    const penn = resolvePlatformPidSpec(getStationDescriptor(getStationIndexById('new-york-penn')))
    expect(penn.platformLabel).toBe('Track 9')
    expect(penn.headerTitle).toContain('Penn')

    const por = resolvePlatformPidSpec(getStationDescriptor(getStationIndexById('portland-me')))
    expect(por.headerTitle).toContain('Downeaster')
    expect(por.rows[0].service).toBe('DWN')

    const qc = resolvePlatformPidSpec(getStationDescriptor(getStationIndexById('quebec-city')))
    expect(OPEN_STATION_SIGNAGE['quebec-city'].style).toBe('via-rail-canada')
    expect(qc.headerTitle).toBe('Départs / Departures · VIA Rail')
    const sg = resolvePlatformPidSpec(getStationDescriptor(getStationIndexById('saint-georges-qc')))
    expect(OPEN_STATION_SIGNAGE['saint-georges-qc'].style).toBe('via-rail-canada')
    expect(sg.headerTitle).toContain('VIA Rail')
    expect(sg.platformLabel).toBe('Voie 1')
    expect(sg.rows[0].service).toBe('VIA')
  })
})
