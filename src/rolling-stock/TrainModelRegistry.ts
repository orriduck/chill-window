import type { RollingStockAssetPack, TrainModelId, TrainModelSpec } from './TrainModelSpec'

const SHARED_EXPRESS_ASSET_PACK: RollingStockAssetPack = {
  locomotiveModel: 'locomotive',
  saloonModel: 'coach-lounge',
  sleeperModel: 'coach-sleeper',
  deluxeModel: 'coach-deluxe',
  bistroModel: 'coach-cafe'
}

export const DEFAULT_PLAYER_TRAIN_ID: TrainModelId = 'sbb-giruno-rabe501'

/**
 * Layer 2 Composable Rolling Stock Registry:
 * 5 authentic national high-speed rolling-stock specifications grounded in real photography:
 *   1. `sbb-giruno-rabe501` (Player Flagship — SBB / ÖBB Transcontinental Express)
 *   2. `cr400bf-fuxing`     (China Railway — CR400BF Fuxing Hao "Golden Phoenix")
 *   3. `e5-shinkansen`      (JR Hokkaido / JR East — Series E5 Hayabusa)
 *   4. `tgv-lyria`          (SNCF / SBB — TGV Lyria Euroduplex)
 *   5. `amtrak-acela`       (Amtrak — Northeast Corridor Acela Express)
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
      bodyMetalness: 0.28,
      bodyRoughness: 0.22,
      accentMetalness: 0.16
    },
    interiorPalette: {
      defaultThemeId: 'sbb-giruno',
      wallHex: '#edf1f5',
      upholsteryHex: '#464e5a',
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
      bodyMetalness: 0.24,
      bodyRoughness: 0.20,
      accentMetalness: 0.62
    },
    interiorPalette: {
      defaultThemeId: 'glacier-sand',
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
      bodyHex: '#008c7a',
      accentStripeHex: '#e64991',
      windowBandHex: '#1d272e',
      roofHex: '#007465',
      underframeHex: '#8d969f',
      headlampHex: '#f0f7ff',
      bodyMetalness: 0.42,
      bodyRoughness: 0.18,
      accentMetalness: 0.22
    },
    interiorPalette: {
      defaultThemeId: 'sbb-giruno',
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
      bodyHex: '#cfd5dc',
      accentStripeHex: '#b91c34',
      windowBandHex: '#282d35',
      roofHex: '#434a54',
      underframeHex: '#232830',
      headlampHex: '#fff3d6',
      bodyMetalness: 0.56,
      bodyRoughness: 0.24,
      accentMetalness: 0.18
    },
    interiorPalette: {
      defaultThemeId: 'nightjet-midnight',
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
      bodyHex: '#b7c0c9',
      accentStripeHex: '#1f5692',
      windowBandHex: '#182233',
      roofHex: '#5c6672',
      underframeHex: '#222832',
      headlampHex: '#fff1cc',
      bodyMetalness: 0.72,
      bodyRoughness: 0.26,
      accentMetalness: 0.24
    },
    interiorPalette: {
      defaultThemeId: 'nightjet-midnight',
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
  }
}

export const TRAIN_MODEL_LIST: readonly TrainModelSpec[] = [
  TRAIN_MODEL_REGISTRY['sbb-giruno-rabe501'],
  TRAIN_MODEL_REGISTRY['cr400bf-fuxing'],
  TRAIN_MODEL_REGISTRY['e5-shinkansen'],
  TRAIN_MODEL_REGISTRY['tgv-lyria'],
  TRAIN_MODEL_REGISTRY['amtrak-acela']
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
  continentBand?: string | null
): TrainModelSpec {
  const c = (stationCountry ?? '').trim().toLowerCase()
  const band = (continentBand ?? '').trim().toLowerCase()

  if (c.includes('china')) {
    return TRAIN_MODEL_REGISTRY['cr400bf-fuxing']
  }
  if (c.includes('japan')) {
    return TRAIN_MODEL_REGISTRY['e5-shinkansen']
  }
  if (c.includes('france') || c === 'uk' || c.includes('united kingdom') || c.includes('scotland')) {
    return TRAIN_MODEL_REGISTRY['tgv-lyria']
  }
  if (c.includes('usa') || c.includes('united states') || c.includes('canada')) {
    return TRAIN_MODEL_REGISTRY['amtrak-acela']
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
    return TRAIN_MODEL_REGISTRY['cr400bf-fuxing']
  }
  if (band.includes('north america')) {
    return TRAIN_MODEL_REGISTRY['amtrak-acela']
  }

  return TRAIN_MODEL_REGISTRY['sbb-giruno-rabe501']
}
