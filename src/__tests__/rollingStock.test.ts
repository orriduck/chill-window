import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import {
  DEFAULT_PLAYER_TRAIN_ID,
  TRAIN_MODEL_LIST,
  TRAIN_MODEL_REGISTRY,
  getPlayerFlagshipSpec,
  getTrainModelSpec,
  resolveRegionalPassingTrainSpec,
  type TrainModelId
} from '../rolling-stock'
import {
  PassingTrainSystem,
  TrainConsist,
  resolveCarExteriorLodTier,
  resolveExteriorLodDecision
} from '../train-exterior'
import {
  CAR_INTERIOR_REGISTRY,
  SELECTABLE_CAR_INTERIOR_SPECS,
  TrainMaterialPalette,
  getCarInteriorSpec
} from '../train-interior'
import { computeLodState } from '../engine/RenderFoundation'
import { WorldSpline } from '../world/WorldSpline'

describe('Layer 2 Rolling Stock Registry & Multi-Country National Specs', () => {
  it('registers all 5 authentic national rolling-stock specs with valid palettes & asset packs', () => {
    const expectedIds: TrainModelId[] = [
      'sbb-giruno-rabe501',
      'cr400bf-fuxing',
      'e5-shinkansen',
      'tgv-lyria',
      'amtrak-acela'
    ]
    expect(TRAIN_MODEL_LIST).toHaveLength(5)
    expect(Object.keys(TRAIN_MODEL_REGISTRY).sort()).toEqual([...expectedIds].sort())

    for (const id of expectedIds) {
      const spec = getTrainModelSpec(id)
      expect(spec.id).toBe(id)
      expect(spec.displayName.length).toBeGreaterThan(4)
      expect(spec.operator.length).toBeGreaterThan(2)
      expect(spec.country.length).toBeGreaterThan(1)
      expect(spec.regionCorridors.length).toBeGreaterThan(0)
      expect(spec.carCount).toBeGreaterThanOrEqual(8)
      expect(spec.carLengthM).toBe(18.0)
      expect(spec.topSpeedKmh).toBeGreaterThanOrEqual(240)
      expect(spec.exteriorLivery.bodyHex).toMatch(/^#[0-9a-f]{6}$/i)
      expect(spec.exteriorLivery.accentStripeHex).toMatch(/^#[0-9a-f]{6}$/i)
      expect(spec.exteriorLivery.windowBandHex).toMatch(/^#[0-9a-f]{6}$/i)
      expect(spec.interiorPalette.wallHex).toMatch(/^#[0-9a-f]{6}$/i)
      expect(spec.tractionProfile.pantographCount).toBeGreaterThanOrEqual(2)
      expect(spec.assetPack.locomotiveModel).toBe('locomotive')
      expect(spec.assetPack.saloonModel).toBe('coach-lounge')
      expect(spec.assetPack.sleeperModel).toBe('coach-sleeper')
      expect(spec.assetPack.bistroModel).toBe('coach-cafe')
    }

    const flagship = getPlayerFlagshipSpec()
    expect(flagship.id).toBe(DEFAULT_PLAYER_TRAIN_ID)
    expect(flagship.id).toBe('sbb-giruno-rabe501')
    expect(flagship.isPlayerFlagship).toBe(true)
    expect(flagship.carCount).toBe(16)
  })

  it('resolves regional Track 2 passing-train specs across Switzerland, China, Japan, USA, and France', () => {
    expect(resolveRegionalPassingTrainSpec('Switzerland', 'Europe').id).toBe('sbb-giruno-rabe501')
    expect(resolveRegionalPassingTrainSpec('Austria', 'Central Europe').id).toBe('sbb-giruno-rabe501')
    expect(resolveRegionalPassingTrainSpec('China', 'East Asia').id).toBe('cr400bf-fuxing')
    expect(resolveRegionalPassingTrainSpec('Japan', 'Northeast Asia').id).toBe('e5-shinkansen')
    expect(resolveRegionalPassingTrainSpec('France', 'Europe').id).toBe('tgv-lyria')
    expect(resolveRegionalPassingTrainSpec('UK', 'Europe').id).toBe('tgv-lyria')
    expect(resolveRegionalPassingTrainSpec('Scotland, UK', 'Europe').id).toBe('tgv-lyria')
    expect(resolveRegionalPassingTrainSpec('USA', 'North America').id).toBe('amtrak-acela')
    expect(resolveRegionalPassingTrainSpec('Canada', 'North America').id).toBe('amtrak-acela')

    // Continent-band fallbacks when country is generic/missing
    expect(resolveRegionalPassingTrainSpec(null, 'East Asia').id).toBe('cr400bf-fuxing')
    expect(resolveRegionalPassingTrainSpec(null, 'Northeast Asia').id).toBe('e5-shinkansen')
    expect(resolveRegionalPassingTrainSpec(null, 'North America').id).toBe('amtrak-acela')
    expect(resolveRegionalPassingTrainSpec(null, null).id).toBe('sbb-giruno-rabe501')
  })

  it('switches PassingTrainSystem regional liveries in-place with zero extra draw calls', () => {
    const palette = new TrainMaterialPalette()
    const passing = new PassingTrainSystem(palette, null)
    const spline = new WorldSpline()
    const baseDraws = passing.getDrawCallCount()
    expect(baseDraws).toBeGreaterThan(0)
    expect(baseDraws).toBeLessThanOrEqual(8)

    const regions: Array<[string, string, TrainModelId]> = [
      ['Switzerland', 'Europe', 'sbb-giruno-rabe501'],
      ['China', 'East Asia', 'cr400bf-fuxing'],
      ['Japan', 'Northeast Asia', 'e5-shinkansen'],
      ['France', 'Europe', 'tgv-lyria'],
      ['USA', 'North America', 'amtrak-acela']
    ]

    for (const [country, band, expectedId] of regions) {
      passing.spawnNow(spline, 2500, 60, { stationCountry: country, continentBand: band })
      const snap = passing.getSnapshot()
      expect(snap.active).toBe(true)
      expect(snap.modelId).toBe(expectedId)
      expect(snap.drawCallCount).toBe(baseDraws)
      expect(snap.bodyHex).toBe(TRAIN_MODEL_REGISTRY[expectedId].exteriorLivery.bodyHex)
      expect(snap.accentStripeHex).toBe(TRAIN_MODEL_REGISTRY[expectedId].exteriorLivery.accentStripeHex)
    }

    passing.dispose()
  })
})

describe('Layer 3B CarInteriorSpec 3-Car Contract', () => {
  it('enforces strictly the 3 selectable passenger carriages with 2.20m window alignment and train-sim trim', () => {
    expect(SELECTABLE_CAR_INTERIOR_SPECS).toHaveLength(3)
    expect(SELECTABLE_CAR_INTERIOR_SPECS.map((s) => s.id)).toEqual(['lounge', 'sleeper', 'bistro'])

    const lounge = getCarInteriorSpec('lounge')
    const sleeper = getCarInteriorSpec('sleeper')
    const bistro = getCarInteriorSpec('bistro')

    expect(lounge.carNumber).toBe(2)
    expect(lounge.shellModelKey).toBe('coach-lounge')
    expect(lounge.windowBayPitchM).toBe(2.2)
    expect(lounge.hasGlassVestibulePartition).toBe(true)
    expect(lounge.hasOverheadLuggageRacks).toBe(true)
    expect(lounge.hasPierCoatHooks).toBe(true)

    expect(sleeper.carNumber).toBe(4)
    expect(sleeper.shellModelKey).toBe('coach-sleeper')
    expect(sleeper.seatCount).toBe(4)
    expect(sleeper.hasGlassVestibulePartition).toBe(true)

    expect(bistro.carNumber).toBe(7)
    expect(bistro.shellModelKey).toBe('coach-cafe')
    expect(bistro.hasGlassVestibulePartition).toBe(true)
    expect(bistro.hasOverheadLuggageRacks).toBe(true)
    expect(Object.keys(CAR_INTERIOR_REGISTRY)).toHaveLength(3)
  })
})

describe('Layer 3A Multi-Distance Exterior LOD Policy', () => {
  it('transitions cleanly across LOD0 hero close-up -> LOD1 mid -> LOD2 far 150-350m', () => {
    const heroLod = computeLodState(18, 40, 'exterior')
    const midLod = computeLodState(72, 44, 'exterior')
    const farLod = computeLodState(190, 44, 'exterior')
    const horizonLod = computeLodState(340, 44, 'exterior')

    expect(resolveCarExteriorLodTier(18, heroLod)).toBe('LOD0')
    expect(resolveCarExteriorLodTier(72, midLod)).toBe('LOD1')
    expect(resolveCarExteriorLodTier(190, farLod)).toBe('LOD2')
    expect(resolveCarExteriorLodTier(340, horizonLod)).toBe('LOD2')

    const dHero = resolveExteriorLodDecision(heroLod, 'exterior')
    const dMid = resolveExteriorLodDecision(midLod, 'exterior')
    const dFar = resolveExteriorLodDecision(farLod, 'exterior')

    expect(dHero.tier).toBe('LOD0')
    expect(dHero.showMicroExteriorDetails).toBe(true)
    expect(dHero.showUnderCarWheelsets).toBe(true)

    expect(dMid.tier).toBe('LOD1')
    expect(dMid.nearCoachCutoffM).toBeLessThanOrEqual(dHero.nearCoachCutoffM)

    expect(dFar.tier).toBe('LOD2')
    expect(dFar.showMicroExteriorDetails).toBe(false)
    expect(dFar.showUnderCarWheelsets).toBe(false)
    expect(dFar.nearCoachCutoffM).toBeLessThan(dHero.nearCoachCutoffM)
  })

  it('wires RenderFoundation LodState into TrainConsist metrics and wheelset gating', () => {
    const consist = new TrainConsist(null)
    const spline = new WorldSpline()
    const farLod = computeLodState(190, 44, 'exterior')

    consist.update(spline, 1500, {
      dt: 1 / 60,
      elapsed: 10,
      speedMs: 45,
      accelerationMs2: 0,
      daylightFactor: 0.85,
      weather: 'clear',
      skyHorizon: new THREE.Color('#c8d8e8'),
      cameraMode: 'exterior',
      cameraWorldPos: new THREE.Vector3(140, 55, 80),
      lodState: farLod,
      activeCarriage: 'lounge',
      cabinLampsOn: true,
      stoveLit: true,
      curtainsClosed: false
    })

    const metrics = consist.getConsistMetrics()
    expect(metrics.modelId).toBe('sbb-giruno-rabe501')
    expect(metrics.exteriorLodTier).toBe('LOD2')
    expect(metrics.carCount).toBe(16)
    consist.dispose()
  })
})
