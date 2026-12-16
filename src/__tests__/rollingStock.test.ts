import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type { AssetRegistry } from '../core/Assets'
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
  it('registers all 8 national rolling-stock specs with valid palettes & asset packs', () => {
    const expectedIds: TrainModelId[] = [
      'sbb-giruno-rabe501',
      'cr400bf-fuxing',
      'e5-shinkansen',
      'tgv-lyria',
      'amtrak-acela',
      'cr220j-fuxing',
      'amtrak-avelia-liberty',
      'sncf-tgv-m'
    ]
    expect(TRAIN_MODEL_LIST).toHaveLength(8)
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
      expect(spec.topSpeedKmh).toBeGreaterThanOrEqual(200)
      expect(spec.exteriorLivery.bodyHex).toMatch(/^#[0-9a-f]{6}$/i)
      expect(spec.exteriorLivery.accentStripeHex).toMatch(/^#[0-9a-f]{6}$/i)
      expect(spec.exteriorLivery.windowBandHex).toMatch(/^#[0-9a-f]{6}$/i)
      expect(spec.interiorPalette.wallHex).toMatch(/^#[0-9a-f]{6}$/i)
      expect(spec.tractionProfile.pantographCount).toBeGreaterThanOrEqual(1)
      expect(spec.assetPack.locomotiveModel).toBe('locomotive')
      expect(spec.assetPack.saloonModel).toBe('coach-lounge')
      expect(spec.assetPack.sleeperModel).toBe('coach-sleeper')
      expect(spec.assetPack.deluxeModel).toBe('coach-deluxe')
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
    expect(resolveRegionalPassingTrainSpec('China', 'East Asia').id).toBe('cr220j-fuxing')
    expect(resolveRegionalPassingTrainSpec('Japan', 'Northeast Asia').id).toBe('e5-shinkansen')
    expect(resolveRegionalPassingTrainSpec('France', 'Europe').id).toBe('sncf-tgv-m')
    expect(resolveRegionalPassingTrainSpec('UK', 'Europe').id).toBe('tgv-lyria')
    expect(resolveRegionalPassingTrainSpec('Scotland, UK', 'Europe').id).toBe('tgv-lyria')
    expect(resolveRegionalPassingTrainSpec('USA', 'North America').id).toBe('amtrak-avelia-liberty')
    expect(resolveRegionalPassingTrainSpec('Canada', 'North America').id).toBe('amtrak-avelia-liberty')

    expect(resolveRegionalPassingTrainSpec(null, 'East Asia').id).toBe('cr220j-fuxing')
    expect(resolveRegionalPassingTrainSpec(null, 'Northeast Asia').id).toBe('e5-shinkansen')
    expect(resolveRegionalPassingTrainSpec(null, 'North America').id).toBe('amtrak-avelia-liberty')
    expect(resolveRegionalPassingTrainSpec(null, null).id).toBe('sbb-giruno-rabe501')
  })

  it('keeps the older national model on every third encounter', () => {
    const pick = (country: string, band: string) =>
      [0, 1, 2, 3, 4, 5].map((i) => resolveRegionalPassingTrainSpec(country, band, i).id)
    expect(pick('China', 'East Asia')).toEqual(['cr220j-fuxing', 'cr220j-fuxing', 'cr400bf-fuxing', 'cr220j-fuxing', 'cr220j-fuxing', 'cr400bf-fuxing'])
    expect(pick('USA', 'North America')).toEqual(['amtrak-avelia-liberty', 'amtrak-avelia-liberty', 'amtrak-acela', 'amtrak-avelia-liberty', 'amtrak-avelia-liberty', 'amtrak-acela'])
    expect(pick('France', 'Europe')).toEqual(['sncf-tgv-m', 'sncf-tgv-m', 'tgv-lyria', 'sncf-tgv-m', 'sncf-tgv-m', 'tgv-lyria'])
    expect(new Set(pick('Japan', 'Northeast Asia'))).toEqual(new Set(['e5-shinkansen']))
  })

  it('switches PassingTrainSystem regional liveries in-place with zero extra draw calls', () => {
    const palette = new TrainMaterialPalette()
    const passing = new PassingTrainSystem(palette, null)
    const spline = new WorldSpline()
    const baseDraws = passing.getDrawCallCount()
    expect(baseDraws).toBeGreaterThan(0)
    expect(baseDraws).toBeLessThanOrEqual(12)

    const regions: Array<[string, string, TrainModelId]> = [
      ['Switzerland', 'Europe', 'sbb-giruno-rabe501'],
      ['China', 'East Asia', 'cr220j-fuxing'],
      ['Japan', 'Northeast Asia', 'e5-shinkansen'],
      ['France', 'Europe', 'sncf-tgv-m'],
      ['USA', 'North America', 'amtrak-avelia-liberty']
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

  it('draws the dedicated CR220J, Avelia Liberty and TGV M shapes from their shipped GLBs', async () => {
    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    const shapes = ['cr220j', 'avelia-liberty', 'tgv-m']
    const scenes = new Map<string, THREE.Group>()
    for (const shape of shapes) {
      for (const part of ['power', 'coach']) {
        const buf = readFileSync(`public/models/train/passing-${shape}-${part}.glb`)
        const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, '')
        scenes.set(`passing-${shape}-${part}`, gltf.scene as unknown as THREE.Group)
      }
    }
    const assets = {
      hasModel: (key: string) => scenes.has(key),
      cloneModel: (key: string) => scenes.get(key)!.clone(true)
    } as unknown as AssetRegistry
    const passing = new PassingTrainSystem(new TrainMaterialPalette(), assets)
    const spline = new WorldSpline()
    const visibleNames = () =>
      passing.group.children.filter((c) => c.visible && (c as THREE.InstancedMesh).count > 0).map((c) => c.name)

    passing.spawnNow(spline, 2500, 60, { stationCountry: 'Japan', continentBand: 'Northeast Asia' })
    expect(visibleNames().every((n) => !/_(cr220j|avelia-liberty|tgv-m)$/.test(n))).toBe(true)

    const cases: Array<[TrainModelId, string]> = [
      ['cr220j-fuxing', 'cr220j'],
      ['amtrak-avelia-liberty', 'avelia-liberty'],
      ['sncf-tgv-m', 'tgv-m']
    ]
    for (const [id, shape] of cases) {
      passing.setModelForTest(id)
      const names = visibleNames()
      expect(names.length).toBeGreaterThan(0)
      expect(names.every((n) => n.endsWith(`_${shape}`))).toBe(true)
      expect(passing.getDrawCallCount()).toBeLessThanOrEqual(8)
    }
    passing.setModelForTest('cr400bf-fuxing')
    expect(visibleNames().every((n) => !/_(cr220j|avelia-liberty|tgv-m)$/.test(n))).toBe(true)
    passing.dispose()
  })
})

describe('Layer 3B CarInteriorSpec 4-Car Contract', () => {
  it('enforces all 4 selectable passenger carriages including Car 05 Deluxe Suite with calibrated viewpoints and train-sim trim', () => {
    expect(SELECTABLE_CAR_INTERIOR_SPECS).toHaveLength(4)
    expect(SELECTABLE_CAR_INTERIOR_SPECS.map((s) => s.id)).toEqual(['lounge', 'sleeper', 'deluxe', 'bistro'])

    const lounge = getCarInteriorSpec('lounge')
    const sleeper = getCarInteriorSpec('sleeper')
    const deluxe = getCarInteriorSpec('deluxe')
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

    expect(deluxe.carNumber).toBe(5)
    expect(deluxe.consistIndex).toBe(4)
    expect(deluxe.title).toBe('Car 05 · Deluxe Suite')
    expect(deluxe.shellModelKey).toBe('coach-deluxe')
    expect(deluxe.seatCount).toBe(3)
    expect(deluxe.windowBayPitchM).toBe(5.0)
    expect(deluxe.hasGlassVestibulePartition).toBe(true)
    expect(deluxe.hasOverheadLuggageRacks).toBe(false)
    expect(deluxe.hasPierCoatHooks).toBe(true)
    expect(deluxe.floorZoning).toBe('suite-carpet-corridor-terrazzo')
    expect(deluxe.interactiveFixtures).toEqual([
      'lamp',
      'stove',
      'curtain',
      'berthCurtain',
      'compartmentDoor',
      'tea',
      'journal',
      'prop'
    ])

    expect(bistro.carNumber).toBe(7)
    expect(bistro.shellModelKey).toBe('coach-cafe')
    expect(bistro.hasGlassVestibulePartition).toBe(true)
    expect(bistro.hasOverheadLuggageRacks).toBe(true)
    expect(Object.keys(CAR_INTERIOR_REGISTRY)).toHaveLength(4)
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

    expect(dFar.tier).toBe('LOD2')
    expect(dFar.showMicroExteriorDetails).toBe(false)
    expect(dFar.showUnderCarWheelsets).toBe(false)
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

  it('mounts Car 05 Deluxe Suite with 3 calibrated viewpoints, floor-cleared lights, and permanent LocoHeadlightRig', () => {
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

    // Lead locomotive SpotLight must sit on the permanent always-visible LocoHeadlightRig
    // directly under consist.group (never under loco.root) so interior frustum culling cannot
    // mutate LightsNode and cause full-scene WebGPU shader recompiles.
    const loco = consist.carriages[0]
    expect(loco.headlightSpot).not.toBeNull()
    expect(loco.headlightSpot?.parent?.name).toBe('LocoHeadlightRig')
    expect(loco.headlightSpot?.parent?.parent).toBe(consist.group)
    expect(loco.headlightSpot?.parent).not.toBe(loco.root)
    consist.dispose()
  })
})

describe('Passing-train paint bands', () => {
  it('swaps every band uniform with the region without new materials, and keeps each stripe on the body side', async () => {
    const { createPassingLiveryMaterials, applyPassingTrainLivery } = await import('../train-exterior/PassingTrainLivery')
    const mats = createPassingLiveryMaterials(new TrainMaterialPalette(), TRAIN_MODEL_REGISTRY['sbb-giruno-rabe501'])
    const bodyMat = mats.body
    for (const spec of TRAIN_MODEL_LIST) {
      applyPassingTrainLivery(mats, spec)
      const b = spec.exteriorLivery.paintBands
      expect(mats.body).toBe(bodyMat)
      expect(`#${mats.bands.upper.value.getHexString()}`).toBe(spec.exteriorLivery.bodyHex)
      expect(`#${mats.bands.lower.value.getHexString()}`).toBe(b.lowerHex)
      expect(mats.bands.stripeHalfWidth.value).toBeCloseTo(b.stripeWidthM / 2)
      expect(mats.bands.accentFollowsBody.value).toBe(b.accentFollowsBody ? 1 : 0)
      if (b.stripeWidthM > 0) {
        expect(b.stripeCenterM - b.stripeWidthM / 2).toBeGreaterThan(1.1)
        expect(b.stripeCenterM + b.stripeWidthM / 2).toBeLessThan(1.9)
      }
    }
  })
})
