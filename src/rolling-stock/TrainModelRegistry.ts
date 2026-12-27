import { DEFAULT_PLAYER_TRAIN_ID } from './playerFleet'
import type { ModelKey } from '../core/Assets'
import type { RollingStockAssetPack, TrainModelId, TrainModelSpec } from './TrainModelSpec'

/** The Giruno set, with the parts every type shares. */
const SHARED_EXPRESS_ASSET_PACK: RollingStockAssetPack = {
  seatModel: 'armchair',
  standardSeatModel: 'seat-second',
  counterModel: 'cafe-counter',
  locomotiveModel: 'giruno-power',
  saloonModel: 'coach-lounge',
  sleeperModel: 'coach-sleeper',
  deluxeModel: 'coach-deluxe',
  bistroModel: 'coach-cafe'
}

/** The five models that make a type its own. */
function ownPack(id: 'cr220j' | 'avelia' | 'inoui' | 'cr400bf' | 'e5' | 'lyria' | 'acela'): RollingStockAssetPack {
  return {
    ...SHARED_EXPRESS_ASSET_PACK,
    locomotiveModel: `${id}-power`,
    saloonModel: `${id}-coach`,
    seatModel: `seat-${id}`,
    standardSeatModel: `seat-${id}-standard`,
    counterModel: `cafe-${id}`
  }
}

/** Every model that a train of this type needs (including train-specific sleeper cabins). */
export function trainModelKeys(spec: TrainModelSpec): ModelKey[] {
  const keys = Object.values(spec.assetPack) as ModelKey[]
  if (spec.id === 'cr220j-fuxing' || spec.id === 'cr400bf-fuxing') {
    keys.push('cr200j-wy', 'cr200j-we')
  }
  return [...new Set(keys)]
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
    carCount: 16,
    exteriorLivery: {
      bodyHex: '#eef2f6',
      accentStripeHex: '#df001b',
      windowBandHex: '#14181e',
      roofHex: '#20262f',
      bodyMetalness: 0
    },
    interiorPalette: {
      wallHex: '#edf1f5',
      upholsteryHex: '#666d7b',
      headrestAccentHex: '#d60b22',
      floorHex: '#252a32',
      trimMetalHex: '#d0d8e0'
    },
    articulatedJacobs: true,
    assetPack: SHARED_EXPRESS_ASSET_PACK
  },

  'cr400bf-fuxing': {
    id: 'cr400bf-fuxing',
    displayName: 'CR400BF Fuxing Hao',
    operator: 'China Railway',
    country: 'China',
    carCount: 16,
    exteriorLivery: {
      bodyHex: '#f3f3f0',
      accentStripeHex: '#b98a3a',
      windowBandHex: '#17191d',
      roofHex: '#d4d0c7',
      bodyMetalness: 0
    },
    interiorPalette: {
      wallHex: '#f0ece4',
      upholsteryHex: '#633d28',
      headrestAccentHex: '#ebe7df',
      floorHex: '#3c3e44',
      trimMetalHex: '#c9b898',
      woodVeneer: true
    },
    articulatedJacobs: false,
    assetPack: ownPack('cr400bf')
  },

  'e5-shinkansen': {
    id: 'e5-shinkansen',
    displayName: 'JR Series E5 Shinkansen',
    operator: 'JR Hokkaido / JR East',
    country: 'Japan',
    carCount: 10,
    exteriorLivery: {
      bodyHex: '#008e80',
      accentStripeHex: '#e0559a',
      windowBandHex: '#1d272e',
      roofHex: '#007465',
      bodyMetalness: 0.3
    },
    interiorPalette: {
      wallHex: '#eceff2',
      upholsteryHex: '#6a4a39',
      secondUpholsteryHex: '#41454c',
      headrestAccentHex: '#c4b07e',
      floorHex: '#323840',
      trimMetalHex: '#cfd7df',
      woodVeneer: true
    },
    articulatedJacobs: false,
    assetPack: ownPack('e5')
  },

  'tgv-lyria': {
    id: 'tgv-lyria',
    displayName: 'TGV Lyria Euroduplex',
    operator: 'SNCF / SBB',
    country: 'France',
    carCount: 10,
    exteriorLivery: {
      bodyHex: '#a9aeb4',
      accentStripeHex: '#cf1f35',
      windowBandHex: '#34373e',
      roofHex: '#434a54',
      bodyMetalness: 0.08
    },
    interiorPalette: {
      wallHex: '#e3e6ea',
      upholsteryHex: '#5a2234',
      secondUpholsteryHex: '#454b57',
      headrestAccentHex: '#c82038',
      floorHex: '#2c3038',
      trimMetalHex: '#bec6cf'
    },
    articulatedJacobs: true,
    assetPack: ownPack('lyria')
  },

  'amtrak-acela': {
    id: 'amtrak-acela',
    displayName: 'Amtrak Acela Express',
    operator: 'Amtrak',
    country: 'USA',
    carCount: 8,
    exteriorLivery: {
      bodyHex: '#a2a9b0',
      accentStripeHex: '#1f4f9e',
      windowBandHex: '#39424e',
      roofHex: '#5c6672',
      bodyMetalness: 0.12
    },
    interiorPalette: {
      wallHex: '#dfe4ea',
      upholsteryHex: '#4c6078',
      secondUpholsteryHex: '#4c5057',
      headrestAccentHex: '#a2a9b0',
      floorHex: '#28303b',
      trimMetalHex: '#b8c2cc',
      woodVeneer: true
    },
    articulatedJacobs: false,
    assetPack: ownPack('acela')
  },
  'cr220j-fuxing': {
    id: 'cr220j-fuxing',
    displayName: 'China Railway CR220J Fuxing',
    operator: 'China Railway',
    country: 'China',
    carCount: 9,
    exteriorLivery: {
      bodyHex: '#eef1f3',
      accentStripeHex: '#0fa9cf',
      windowBandHex: '#2f343b',
      roofHex: '#d9dee2',
      bodyMetalness: 0.06
    },
    interiorPalette: {
      wallHex: '#e8ecef',
      upholsteryHex: '#2f5f8a',
      headrestAccentHex: '#1e9bd7',
      floorHex: '#3a3f46',
      trimMetalHex: '#c3cad1',
      woodVeneer: true
    },
    articulatedJacobs: false,
    assetPack: ownPack('cr220j')
  },
  'amtrak-avelia-liberty': {
    id: 'amtrak-avelia-liberty',
    displayName: 'Amtrak NextGen Acela (Avelia Liberty)',
    operator: 'Amtrak',
    country: 'USA',
    carCount: 11,
    exteriorLivery: {
      bodyHex: '#e9ecef',
      accentStripeHex: '#1b5f9e',
      windowBandHex: '#1d2633',
      roofHex: '#c8ced4',
      bodyMetalness: 0.08
    },
    interiorPalette: {
      wallHex: '#e2e6eb',
      upholsteryHex: '#687789',
      headrestAccentHex: '#31516e',
      floorHex: '#2a313b',
      trimMetalHex: '#b9c3cd'
    },
    articulatedJacobs: true,
    assetPack: ownPack('avelia')
  },
  'sncf-tgv-m': {
    id: 'sncf-tgv-m',
    displayName: 'SNCF TGV inOUI (TGV M)',
    operator: 'SNCF Voyageurs',
    country: 'France',
    carCount: 9,
    exteriorLivery: {
      bodyHex: '#eceef0',
      accentStripeHex: '#a31540',
      windowBandHex: '#15181c',
      roofHex: '#d4d8dc',
      bodyMetalness: 0.06
    },
    interiorPalette: {
      wallHex: '#e6e8eb',
      upholsteryHex: '#a65462',
      secondUpholsteryHex: '#677c92',
      headrestAccentHex: '#b3a5a9',
      floorHex: '#2b2f36',
      rugHex: '#703342',
      trimMetalHex: '#c0c6cd'
    },
    articulatedJacobs: true,
    assetPack: ownPack('inoui')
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
 * Regional fleet lookup for parked and yard trains. Live oncoming trains instead
 * cycle through the full TRAIN_MODEL_LIST, independently of the corridor's country.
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

/** The type that stands on a hub siding (Track 3): never the Giruno. */
export function resolveRegionalParkedTrainSpec(
  stationCountry?: string | null,
  continentBand?: string | null
): TrainModelSpec {
  const passing = resolveRegionalPassingTrainSpec(stationCountry, continentBand, 0)
  if (passing.id !== DEFAULT_PLAYER_TRAIN_ID) return passing

  const c = (stationCountry ?? '').trim().toLowerCase()
  const band = (continentBand ?? '').trim().toLowerCase()

  if (
    c.includes('kazakhstan') ||
    c.includes('russia') ||
    band.includes('asia') && !band.includes('western asia') ||
    band.includes('siberia') ||
    band.includes('far east') ||
    band.includes('arctic')
  ) {
    return TRAIN_MODEL_REGISTRY['cr220j-fuxing']
  }

  return TRAIN_MODEL_REGISTRY['sncf-tgv-m']
}

/** A yard in the home country of the Giruno holds Giruno trains; every other yard holds the regional parked type. */
export function resolveYardTrainSpec(stationCountry?: string | null, continentBand?: string | null): TrainModelSpec {
  const giruno = TRAIN_MODEL_REGISTRY['sbb-giruno-rabe501']
  return stationCountry === giruno.country ? giruno : resolveRegionalParkedTrainSpec(stationCountry, continentBand)
}
