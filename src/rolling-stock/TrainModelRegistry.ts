import { DEFAULT_PLAYER_TRAIN_ID } from './playerFleet'
import type { ModelKey } from '../core/Assets'
import type { PassingShapeId, RollingStockAssetPack, TrainModelId, TrainModelSpec } from './TrainModelSpec'

export type ParkedTrainModelSpec = TrainModelSpec & { passingShape: PassingShapeId }

/** Shared GLB model keys for every dedicated regional rolling-stock shape (passing & parked). */
export const PASSING_SHAPE_MODELS: Readonly<Record<PassingShapeId, { loco: ModelKey; coach: ModelKey }>> = {
  cr220j: { loco: 'passing-cr220j-power', coach: 'passing-cr220j-coach' },
  'avelia-liberty': { loco: 'passing-avelia-liberty-power', coach: 'passing-avelia-liberty-coach' },
  'tgv-m': { loco: 'passing-tgv-m-power', coach: 'passing-tgv-m-coach' }
}

const SHARED_EXPRESS_ASSET_PACK: RollingStockAssetPack = {
  seatModel: 'armchair',
  standardSeatModel: 'seat-second',
  counterModel: 'cafe-counter',
  locomotiveModel: 'locomotive',
  saloonModel: 'coach-lounge',
  sleeperModel: 'coach-sleeper',
  deluxeModel: 'coach-deluxe',
  bistroModel: 'coach-cafe'
}

export { DEFAULT_PLAYER_TRAIN_ID }

/**
 * Layer 2 Composable Rolling Stock Registry:
 * 8 national rolling-stock specifications grounded in real photography:
 *   1. `sbb-giruno-rabe501` (Player Flagship — SBB / ÖBB Transcontinental Express)
 *   2. `cr400bf-fuxing`     (China Railway — CR400BF Fuxing Hao "Golden Phoenix")
 *   3. `e5-shinkansen`      (JR Hokkaido / JR East — Series E5 Hayabusa)
 *   4. `tgv-lyria`          (SNCF / SBB — TGV Lyria Euroduplex)
 *   5. `amtrak-acela`       (Amtrak — Northeast Corridor Acela Express)
 *   6. `cr220j-fuxing`      (China Railway — CR220J power-concentrated Fuxing, blue livery)
 *   7. `amtrak-avelia-liberty` (Amtrak — NextGen Acela, Alstom Avelia Liberty)
 *   8. `sncf-tgv-m`         (SNCF — TGV M, Alstom Avelia Horizon double-deck)
 */
export const TRAIN_MODEL_REGISTRY: Readonly<Record<TrainModelId, TrainModelSpec>> = {
  'sbb-giruno-rabe501': {
    id: 'sbb-giruno-rabe501',
    displayName: 'SBB Giruno RABe 501',
    operator: 'SBB CFF FFS / ÖBB',
    country: 'Switzerland',
    regionCorridors: ['Swiss & Tyrolean Alps', 'Gotthard Base Corridor', 'Central Europe'],
    carCount: 16,
    carLengthM: 18.0,
    topSpeedKmh: 250,
    exteriorLivery: {
      bodyHex: '#eef2f6',
      accentStripeHex: '#df001b',
      windowBandHex: '#14181e',
      roofHex: '#20262f',
      underframeHex: '#1b2028',
      headlampHex: '#f4f7ff',
      bodyMetalness: 0,
      bodyRoughness: 0.22,
      accentMetalness: 0.16,
      paintBands: { lowerHex: '#eef2f6', splitHeightM: 0.0, stripeHex: '#df001b', stripeCenterM: 0, stripeWidthM: 0, accentFollowsBody: false }
    },
    interiorPalette: {
      wallHex: '#edf1f5',
      upholsteryHex: '#666d7b',
      headrestAccentHex: '#d60b22',
      floorHex: '#252a32',
      trimMetalHex: '#d0d8e0'
    },
    tractionProfile: {
      voltageSystem: '15 kV 16.7 Hz AC / 25 kV 50 Hz AC / 3 kV DC',
      accelMs2: 0.85,
      brakeMs2: 1.15,
      pantographCount: 4,
      articulatedJacobs: true
    },
    assetPack: SHARED_EXPRESS_ASSET_PACK,
    isPlayerFlagship: true
  },

  'cr400bf-fuxing': {
    id: 'cr400bf-fuxing',
    displayName: 'CR400BF Fuxing Hao',
    operator: 'China Railway',
    country: 'China',
    regionCorridors: ['Lanxin High-Speed', 'Yangtze River HSR', 'Beijing–Shanghai Jinghu HSR', 'Northeast HSR'],
    carCount: 16,
    carLengthM: 18.0,
    topSpeedKmh: 350,
    exteriorLivery: {
      bodyHex: '#f4f1e8',
      accentStripeHex: '#c87c24',
      windowBandHex: '#1b1d22',
      roofHex: '#d4d0c7',
      underframeHex: '#22262e',
      headlampHex: '#fff4dc',
      bodyMetalness: 0,
      bodyRoughness: 0.20,
      accentMetalness: 0.62,
      paintBands: { lowerHex: '#f4f1e8', splitHeightM: 0.0, stripeHex: '#c89a3c', stripeCenterM: 1.58, stripeWidthM: 0.12, accentFollowsBody: true }
    },
    interiorPalette: {
      wallHex: '#f0ece4',
      upholsteryHex: '#633d28',
      headrestAccentHex: '#ebe7df',
      floorHex: '#3c3e44',
      trimMetalHex: '#c9b898'
    },
    tractionProfile: {
      voltageSystem: '25 kV 50 Hz AC',
      accelMs2: 0.92,
      brakeMs2: 1.22,
      pantographCount: 4,
      articulatedJacobs: false
    },
    assetPack: SHARED_EXPRESS_ASSET_PACK
  },

  'e5-shinkansen': {
    id: 'e5-shinkansen',
    displayName: 'JR Series E5 Shinkansen',
    operator: 'JR Hokkaido / JR East',
    country: 'Japan',
    regionCorridors: ['Hokkaido Shinkansen', 'Seikan Undersea Tunnel', 'Tohoku High-Speed'],
    carCount: 10,
    carLengthM: 18.0,
    topSpeedKmh: 320,
    exteriorLivery: {
      bodyHex: '#00866e',
      accentStripeHex: '#e64991',
      windowBandHex: '#1d272e',
      roofHex: '#007465',
      underframeHex: '#8d969f',
      headlampHex: '#f0f7ff',
      bodyMetalness: 0,
      bodyRoughness: 0.18,
      accentMetalness: 0.22,
      paintBands: { lowerHex: '#f3f4f1', splitHeightM: 1.72, stripeHex: '#e4007f', stripeCenterM: 1.7, stripeWidthM: 0.08, accentFollowsBody: true }
    },
    interiorPalette: {
      wallHex: '#eceff2',
      upholsteryHex: '#395569',
      headrestAccentHex: '#d8e0e6',
      floorHex: '#323840',
      trimMetalHex: '#cfd7df'
    },
    tractionProfile: {
      voltageSystem: '25 kV 50 Hz AC',
      accelMs2: 0.78,
      brakeMs2: 1.25,
      pantographCount: 2,
      articulatedJacobs: false
    },
    assetPack: SHARED_EXPRESS_ASSET_PACK
  },

  'tgv-lyria': {
    id: 'tgv-lyria',
    displayName: 'TGV Lyria Euroduplex',
    operator: 'SNCF / SBB',
    country: 'France',
    regionCorridors: ['LGV Rhin-Rhône', 'Paris–Geneva–Zürich', 'Channel Tunnel Eurostar Link'],
    carCount: 10,
    carLengthM: 18.0,
    topSpeedKmh: 320,
    exteriorLivery: {
      bodyHex: '#e6e9ec',
      accentStripeHex: '#b91c34',
      windowBandHex: '#282d35',
      roofHex: '#434a54',
      underframeHex: '#232830',
      headlampHex: '#fff3d6',
      bodyMetalness: 0.08,
      bodyRoughness: 0.24,
      accentMetalness: 0.18,
      paintBands: { lowerHex: '#a7aeb6', splitHeightM: 1.32, stripeHex: '#b91c34', stripeCenterM: 1.46, stripeWidthM: 0.12, accentFollowsBody: true }
    },
    interiorPalette: {
      wallHex: '#e3e6ea',
      upholsteryHex: '#5a2234',
      headrestAccentHex: '#c82038',
      floorHex: '#2c3038',
      trimMetalHex: '#bec6cf'
    },
    tractionProfile: {
      voltageSystem: '25 kV 50 Hz AC / 15 kV 16.7 Hz AC / 1.5 kV DC',
      accelMs2: 0.74,
      brakeMs2: 1.12,
      pantographCount: 2,
      articulatedJacobs: true
    },
    assetPack: SHARED_EXPRESS_ASSET_PACK
  },

  'amtrak-acela': {
    id: 'amtrak-acela',
    displayName: 'Amtrak Acela Express',
    operator: 'Amtrak',
    country: 'USA',
    regionCorridors: ['Northeast Corridor', 'Great Lakes–Chicago', 'Trans-American & Canadian Mainline'],
    carCount: 8,
    carLengthM: 18.0,
    topSpeedKmh: 240,
    exteriorLivery: {
      bodyHex: '#c6ccd2',
      accentStripeHex: '#1f5692',
      windowBandHex: '#182233',
      roofHex: '#5c6672',
      underframeHex: '#222832',
      headlampHex: '#fff1cc',
      bodyMetalness: 0.12,
      bodyRoughness: 0.26,
      accentMetalness: 0.24,
      paintBands: { lowerHex: '#c6ccd2', splitHeightM: 0.0, stripeHex: '#1f4f8a', stripeCenterM: 1.58, stripeWidthM: 0.14, accentFollowsBody: true }
    },
    interiorPalette: {
      wallHex: '#dfe4ea',
      upholsteryHex: '#28456c',
      headrestAccentHex: '#b62430',
      floorHex: '#28303b',
      trimMetalHex: '#b8c2cc'
    },
    tractionProfile: {
      voltageSystem: '25 kV 60 Hz AC / 12 kV 25 Hz AC',
      accelMs2: 0.72,
      brakeMs2: 1.10,
      pantographCount: 2,
      articulatedJacobs: false
    },
    assetPack: SHARED_EXPRESS_ASSET_PACK
  },
  'cr220j-fuxing': {
    id: 'cr220j-fuxing',
    displayName: 'China Railway CR220J Fuxing',
    operator: 'China Railway',
    country: 'China',
    regionCorridors: ['Mile–Mengzi', 'Regional intercity lines'],
    carCount: 9,
    carLengthM: 18.0,
    topSpeedKmh: 200,
    exteriorLivery: {
      bodyHex: '#eef1f3',
      accentStripeHex: '#1e9bd7',
      windowBandHex: '#2f343b',
      roofHex: '#d9dee2',
      underframeHex: '#2a2e34',
      headlampHex: '#f4f8ff',
      bodyMetalness: 0.06,
      bodyRoughness: 0.3,
      accentMetalness: 0.1,
      paintBands: { lowerHex: '#eef1f3', splitHeightM: 0.0, stripeHex: '#1e9bd7', stripeCenterM: 0, stripeWidthM: 0, accentFollowsBody: false }
    },
    interiorPalette: {
      wallHex: '#e8ecef',
      upholsteryHex: '#2f5f8a',
      headrestAccentHex: '#1e9bd7',
      floorHex: '#3a3f46',
      trimMetalHex: '#c3cad1'
    },
    tractionProfile: {
      voltageSystem: '25 kV 50 Hz AC',
      accelMs2: 0.6,
      brakeMs2: 1.0,
      pantographCount: 1,
      articulatedJacobs: false
    },
    assetPack: {
      ...SHARED_EXPRESS_ASSET_PACK,
      locomotiveModel: 'cr220j-power',
      saloonModel: 'cr220j-coach',
      seatModel: 'seat-cr220j',
      standardSeatModel: 'seat-cr220j-standard',
      counterModel: 'cafe-cr220j'
    },
    passingShape: 'cr220j'
  },
  'amtrak-avelia-liberty': {
    id: 'amtrak-avelia-liberty',
    displayName: 'Amtrak NextGen Acela (Avelia Liberty)',
    operator: 'Amtrak',
    country: 'USA',
    regionCorridors: ['Northeast Corridor'],
    carCount: 11,
    carLengthM: 18.0,
    topSpeedKmh: 257,
    exteriorLivery: {
      bodyHex: '#e9ecef',
      accentStripeHex: '#1d4f91',
      windowBandHex: '#1d2633',
      roofHex: '#c8ced4',
      underframeHex: '#222832',
      headlampHex: '#fff4dc',
      bodyMetalness: 0.08,
      bodyRoughness: 0.26,
      accentMetalness: 0.16,
      paintBands: { lowerHex: '#e9ecef', splitHeightM: 0.0, stripeHex: '#c8102e', stripeCenterM: 1.14, stripeWidthM: 0.07, accentFollowsBody: false }
    },
    interiorPalette: {
      wallHex: '#e2e6eb',
      upholsteryHex: '#687789',
      headrestAccentHex: '#31516e',
      floorHex: '#2a313b',
      trimMetalHex: '#b9c3cd'
    },
    tractionProfile: {
      voltageSystem: '25 kV 60 Hz AC / 12 kV 60 Hz AC / 12 kV 25 Hz AC',
      accelMs2: 0.75,
      brakeMs2: 1.12,
      pantographCount: 2,
      articulatedJacobs: true
    },
    assetPack: {
      ...SHARED_EXPRESS_ASSET_PACK,
      locomotiveModel: 'avelia-power',
      saloonModel: 'avelia-coach',
      seatModel: 'seat-avelia',
      standardSeatModel: 'seat-avelia-standard',
      counterModel: 'cafe-avelia'
    },
    passingShape: 'avelia-liberty'
  },
  'sncf-tgv-m': {
    id: 'sncf-tgv-m',
    displayName: 'SNCF TGV inOUI (TGV M)',
    operator: 'SNCF Voyageurs',
    country: 'France',
    regionCorridors: ['LGV Sud-Est', 'Paris–Lyon–Marseille'],
    carCount: 9,
    carLengthM: 18.0,
    topSpeedKmh: 320,
    exteriorLivery: {
      bodyHex: '#eceef0',
      accentStripeHex: '#b0153a',
      windowBandHex: '#15181c',
      roofHex: '#d4d8dc',
      underframeHex: '#22262c',
      headlampHex: '#f6f8ff',
      bodyMetalness: 0.06,
      bodyRoughness: 0.24,
      accentMetalness: 0.14,
      paintBands: { lowerHex: '#a3a9b0', splitHeightM: 1.22, stripeHex: '#b0153a', stripeCenterM: 0, stripeWidthM: 0, accentFollowsBody: false }
    },
    interiorPalette: {
      wallHex: '#e6e8eb',
      upholsteryHex: '#a65462',
      headrestAccentHex: '#b3a5a9',
      floorHex: '#2b2f36',
      trimMetalHex: '#c0c6cd'
    },
    tractionProfile: {
      voltageSystem: '25 kV 50 Hz AC / 1.5 kV DC',
      accelMs2: 0.76,
      brakeMs2: 1.12,
      pantographCount: 2,
      articulatedJacobs: true
    },
    assetPack: {
      ...SHARED_EXPRESS_ASSET_PACK,
      locomotiveModel: 'inoui-power',
      saloonModel: 'inoui-coach',
      seatModel: 'seat-inoui',
      standardSeatModel: 'seat-inoui-standard',
      counterModel: 'cafe-inoui'
    },
    passingShape: 'tgv-m'
  }
}

export const TRAIN_MODEL_LIST: readonly TrainModelSpec[] = [
  TRAIN_MODEL_REGISTRY['sbb-giruno-rabe501'],
  TRAIN_MODEL_REGISTRY['cr400bf-fuxing'],
  TRAIN_MODEL_REGISTRY['e5-shinkansen'],
  TRAIN_MODEL_REGISTRY['tgv-lyria'],
  TRAIN_MODEL_REGISTRY['amtrak-acela'],
  TRAIN_MODEL_REGISTRY['cr220j-fuxing'],
  TRAIN_MODEL_REGISTRY['amtrak-avelia-liberty'],
  TRAIN_MODEL_REGISTRY['sncf-tgv-m']
]

export function getTrainModelSpec(id: TrainModelId): TrainModelSpec {
  return TRAIN_MODEL_REGISTRY[id]
}

export function getPlayerFlagshipSpec(): TrainModelSpec {
  return TRAIN_MODEL_REGISTRY[DEFAULT_PLAYER_TRAIN_ID]
}

/**
 * Resolve the authentic regional Track 2 passing-train rolling-stock specification from
 * the current corridor's `stationCountry` and `continentBand`.
 */
export function resolveRegionalPassingTrainSpec(
  stationCountry?: string | null,
  continentBand?: string | null,
  encounterIndex = 0
): TrainModelSpec {
  const c = (stationCountry ?? '').trim().toLowerCase()
  const band = (continentBand ?? '').trim().toLowerCase()
  const newer = encounterIndex % 3 !== 2
  const china = TRAIN_MODEL_REGISTRY[newer ? 'cr220j-fuxing' : 'cr400bf-fuxing']
  const usa = TRAIN_MODEL_REGISTRY[newer ? 'amtrak-avelia-liberty' : 'amtrak-acela']

  if (c.includes('china')) {
    return china
  }
  if (c.includes('japan')) {
    return TRAIN_MODEL_REGISTRY['e5-shinkansen']
  }
  if (c.includes('france')) {
    return TRAIN_MODEL_REGISTRY[newer ? 'sncf-tgv-m' : 'tgv-lyria']
  }
  if (c === 'uk' || c.includes('united kingdom') || c.includes('scotland')) {
    return TRAIN_MODEL_REGISTRY['tgv-lyria']
  }
  if (c.includes('usa') || c.includes('united states') || c.includes('canada')) {
    return usa
  }
  if (
    c.includes('switzerland') ||
    c.includes('austria') ||
    c.includes('hungary') ||
    c.includes('serbia') ||
    c.includes('bulgaria') ||
    c.includes('germany') ||
    c.includes('italy')
  ) {
    return TRAIN_MODEL_REGISTRY['sbb-giruno-rabe501']
  }

  // Fallback to continent band when crossing regional/international corridors
  if (band.includes('northeast asia')) {
    return TRAIN_MODEL_REGISTRY['e5-shinkansen']
  }
  if (band.includes('east asia')) {
    return china
  }
  if (band.includes('north america')) {
    return usa
  }

  return TRAIN_MODEL_REGISTRY['sbb-giruno-rabe501']
}

/**
 * Resolve the regional parked neighbor train specification for Tier-3 hub sidings (Track 3).
 * Always selects one of the dedicated passing-shape GLB sets (never repurposes player Giruno assets):
 * - France / West, Central & Southeast Europe / UK / Türkiye / Caucasus / North Atlantic -> `sncf-tgv-m` (`tgv-m`)
 * - China / Japan / Central Asia / Russia / East & Northeast Asia -> `cr220j-fuxing` (`cr220j`)
 * - USA / Canada / North America -> `amtrak-avelia-liberty` (`avelia-liberty`)
 */
export function resolveRegionalParkedTrainSpec(
  stationCountry?: string | null,
  continentBand?: string | null
): ParkedTrainModelSpec {
  const passing = resolveRegionalPassingTrainSpec(stationCountry, continentBand, 0)
  if (passing.passingShape) {
    return passing as ParkedTrainModelSpec
  }

  const c = (stationCountry ?? '').trim().toLowerCase()
  const band = (continentBand ?? '').trim().toLowerCase()

  if (
    c.includes('japan') ||
    c.includes('kazakhstan') ||
    c.includes('russia') ||
    band.includes('asia') && !band.includes('western asia') ||
    band.includes('siberia') ||
    band.includes('far east') ||
    band.includes('arctic')
  ) {
    return TRAIN_MODEL_REGISTRY['cr220j-fuxing'] as ParkedTrainModelSpec
  }

  return TRAIN_MODEL_REGISTRY['sncf-tgv-m'] as ParkedTrainModelSpec
}

/** Models and livery of the trains that stand in a mapped yard. */
export interface YardTrainModel {
  spec: TrainModelSpec
  loco: ModelKey
  coach: ModelKey
}

/** A yard in the home country of the Giruno holds Giruno trains; every other yard holds the regional parked shape. */
export function resolveYardTrainModel(stationCountry?: string | null, continentBand?: string | null): YardTrainModel {
  const giruno = TRAIN_MODEL_REGISTRY['sbb-giruno-rabe501']
  if (stationCountry === giruno.country) {
    return { spec: giruno, loco: giruno.assetPack.locomotiveModel, coach: giruno.assetPack.saloonModel }
  }
  const spec = resolveRegionalParkedTrainSpec(stationCountry, continentBand)
  return { spec, ...PASSING_SHAPE_MODELS[spec.passingShape] }
}
