import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  PASSING_SHAPE_MODELS,
  resolveRegionalParkedTrainSpec,
  type PassingShapeId
} from '../../rolling-stock'
import {
  ASSET_MANIFEST
} from '../../core/Assets'
import { stripAssetQuery } from '../../core/assetVersion'
import { GLOBAL_STATIONS } from '../../world/GlobalRailNetwork'
import {
  TrainConsist
} from '../../train-exterior'

describe('Layer 2 Rolling Stock Registry & Multi-Country National Specs', () => {
  it('resolves every global station region to a valid dedicated parked GLB shape whose files exist on disk', () => {
    const validShapes = new Set<PassingShapeId>(['tgv-m', 'cr220j', 'avelia-liberty'])

    // Explicit regional mapping checks
    expect(resolveRegionalParkedTrainSpec('France', 'Europe').passingShape).toBe('tgv-m')
    expect(resolveRegionalParkedTrainSpec('Switzerland', 'Europe').passingShape).toBe('tgv-m')
    expect(resolveRegionalParkedTrainSpec('Austria', 'Central Europe').passingShape).toBe('tgv-m')
    expect(resolveRegionalParkedTrainSpec('Hungary', 'Central Europe').passingShape).toBe('tgv-m')
    expect(resolveRegionalParkedTrainSpec('Serbia', 'Southeast Europe').passingShape).toBe('tgv-m')
    expect(resolveRegionalParkedTrainSpec('UK', 'Europe').passingShape).toBe('tgv-m')
    expect(resolveRegionalParkedTrainSpec('Türkiye', 'Southeast Europe').passingShape).toBe('tgv-m')
    expect(resolveRegionalParkedTrainSpec('China', 'East Asia').passingShape).toBe('cr220j')
    expect(resolveRegionalParkedTrainSpec('Japan', 'East Asia').passingShape).toBe('cr220j')
    expect(resolveRegionalParkedTrainSpec('Kazakhstan', 'Central Asia').passingShape).toBe('cr220j')
    expect(resolveRegionalParkedTrainSpec('Russia', 'Russian Far East').passingShape).toBe('cr220j')
    expect(resolveRegionalParkedTrainSpec('USA', 'North America').passingShape).toBe('avelia-liberty')
    expect(resolveRegionalParkedTrainSpec('Canada', 'North America').passingShape).toBe('avelia-liberty')

    // Every station across the 190-station network resolves to a non-player dedicated parked GLB shape
    const seenShapes = new Set<PassingShapeId>()
    for (const st of GLOBAL_STATIONS) {
      const spec = resolveRegionalParkedTrainSpec(st.country, st.continentBand)
      expect(validShapes.has(spec.passingShape), `${st.id} (${st.country} / ${st.continentBand})`).toBe(true)
      expect(spec.isPlayerFlagship).not.toBe(true)
      seenShapes.add(spec.passingShape)

      const keys = PASSING_SHAPE_MODELS[spec.passingShape]
      for (const modelKey of [keys.loco, keys.coach]) {
        const relPath = stripAssetQuery(ASSET_MANIFEST[modelKey].url).replace(/^\/+/, '')
        expect(existsSync(resolve(process.cwd(), 'public', relPath)), `Missing GLB ${relPath}`).toBe(true)
      }
    }
    expect(seenShapes).toEqual(validShapes)
  })
})

describe('Layer 3A Multi-Distance Exterior LOD Policy', () => {
  it('offers calibrated suite seats with lights clear of the floor', () => {
    const consist = new TrainConsist(null)
    const seats = consist.getCarriageSeats('deluxe')
    expect(seats).toHaveLength(3)
    expect(seats.map((s) => s.label)).toEqual([
      'Suite Window Bed',
      'Suite Lounge Armchair',
      'Suite Corridor & Alcove'
    ])

    const cutaway = consist.getCutawayDiagnostics('deluxe')
    expect(cutaway.minLightFloorClearanceM).toBeGreaterThan(0)

    consist.dispose()
  })
})
