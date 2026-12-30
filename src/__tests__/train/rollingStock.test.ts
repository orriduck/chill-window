import { describe, expect, it } from 'vitest'
import { resolveRegionalParkedTrainSpec, type TrainModelId } from '../../rolling-stock'
import { GLOBAL_STATIONS } from '../../world/GlobalRailNetwork'
import {
  TrainConsist
} from '../../train-exterior'

describe('Layer 2 Rolling Stock Registry & Multi-Country National Specs', () => {
  it('parks a train of the region at every station, never the Giruno', () => {
    expect(resolveRegionalParkedTrainSpec('France', 'Europe').id).toBe('sncf-tgv-m')
    expect(resolveRegionalParkedTrainSpec('Switzerland', 'Europe').id).toBe('sncf-tgv-m')
    expect(resolveRegionalParkedTrainSpec('Austria', 'Central Europe').id).toBe('sncf-tgv-m')
    expect(resolveRegionalParkedTrainSpec('Hungary', 'Central Europe').id).toBe('sncf-tgv-m')
    expect(resolveRegionalParkedTrainSpec('Serbia', 'Southeast Europe').id).toBe('sncf-tgv-m')
    expect(resolveRegionalParkedTrainSpec('UK', 'Europe').id).toBe('tgv-lyria')
    expect(resolveRegionalParkedTrainSpec('Türkiye', 'Southeast Europe').id).toBe('sncf-tgv-m')
    expect(resolveRegionalParkedTrainSpec('China', 'East Asia').id).toBe('cr220j-fuxing')
    expect(resolveRegionalParkedTrainSpec('Japan', 'East Asia').id).toBe('jr285-sunrise')
    expect(resolveRegionalParkedTrainSpec('Kazakhstan', 'Central Asia').id).toBe('cr220j-fuxing')
    expect(resolveRegionalParkedTrainSpec('Russia', 'Russian Far East').id).toBe('cr220j-fuxing')
    expect(resolveRegionalParkedTrainSpec('USA', 'North America').id).toBe('amtrak-avelia-liberty')
    expect(resolveRegionalParkedTrainSpec('Canada', 'North America').id).toBe('amtrak-avelia-liberty')

    const seen = new Set<TrainModelId>()
    for (const st of GLOBAL_STATIONS) seen.add(resolveRegionalParkedTrainSpec(st.country, st.continentBand).id)
    expect(seen).toEqual(new Set<TrainModelId>(['sncf-tgv-m', 'tgv-lyria', 'cr220j-fuxing', 'jr285-sunrise', 'amtrak-avelia-liberty']))
  })
})

describe('Layer 3A Multi-Distance Exterior LOD Policy', () => {
  it('offers calibrated suite seats with lights clear of the floor', () => {
    const consist = new TrainConsist(null)
    const seats = consist.getCarriageSeats('deluxe')
    expect(seats).toHaveLength(10)
    expect(seats.slice(0, 3).map((s) => s.label)).toEqual([
      'Suite Window Bed',
      'Suite Lounge Armchair',
      'Suite Corridor & Alcove'
    ])

    const cutaway = consist.getCutawayDiagnostics('deluxe')
    expect(cutaway.minLightFloorClearanceM).toBeGreaterThan(0)

    consist.dispose()
  })
})
