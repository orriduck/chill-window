import { DEFAULT_PLAYER_TRAIN_ID } from './playerFleet'
import type { ModelKey } from '../core/Assets'
import type { RollingStockAssetPack, FleetModelId, TrainModelSpec } from './TrainModelSpec'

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
function ownPack(id: 'cr220j' | 'avelia' | 'inoui' | 'lyria' | 'acela'): RollingStockAssetPack {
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
  if (spec.id === 'cr220j-fuxing') {
    keys.push('cr200j-wy', 'cr200j-we')
  }
  return [...new Set(keys)]
}

export { DEFAULT_PLAYER_TRAIN_ID }

/**
 * Layer 2 Composable Rolling Stock Registry:
 * 8 national rolling-stock specifications grounded in real photography:
 *   1. `sbb-giruno-rabe501` (Player Flagship — SBB / ÖBB Transcontinental Express)
 *   2. `crh2e-longitudinal`     (China Railway — CRH2E longitudinal sleeper)
 *   3. `jr285-sunrise`      (JR West / JR Central — Series 285 Sunrise Express)
 *   4. `tgv-lyria`          (SNCF / SBB — TGV Lyria Euroduplex)
 *   5. `amtrak-acela`       (Amtrak — Northeast Corridor Acela Express)
 *   6. `cr220j-fuxing`      (China Railway — CR220J power-concentrated Fuxing, blue livery)
 *   7. `amtrak-avelia-liberty` (Amtrak — NextGen Acela, Alstom Avelia Liberty)
 *   8. `sncf-tgv-m`         (SNCF — TGV M, Alstom Avelia Horizon double-deck)
 */
export const TRAIN_MODEL_REGISTRY: Readonly<Record<FleetModelId, TrainModelSpec>> = {
  'sbb-giruno-rabe501': {
    id: 'sbb-giruno-rabe501',
    displayName: 'SBB Giruno RABe 501',
    operator: 'SBB CFF FFS / ÖBB',
    country: 'Switzerland',
    carCount: 16,
    designTopSpeedKmh: 250,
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

  'crh2e-longitudinal': {
    id: 'crh2e-longitudinal',
    displayName: 'CRH2E · 纵向卧铺动车组',
    operator: 'China Railway',
    country: 'China',
    carCount: 16,
    designTopSpeedKmh: 250,
    exteriorLivery: {
      bodyHex: '#f3f5f7', accentStripeHex: '#185389', windowBandHex: '#19212b',
      roofHex: '#b8bdc3', bodyMetalness: .12
    },
    interiorPalette: {
      wallHex: '#eeeae3', upholsteryHex: '#263e6c', headrestAccentHex: '#cdb587',
      floorHex: '#35363d', trimMetalHex: '#919295'
    },
    articulatedJacobs: false,
    assetPack: { locomotiveModel: 'crh2e-power', saloonModel: 'crh2e-coach', bayModel: 'crh2e-bay' }
  },

  'jr285-sunrise': {
    id: 'jr285-sunrise',
    displayName: 'JR 285 Series Sunrise Express',
    operator: 'JR West / JR Central',
    country: 'Japan',
    carCount: 7,
    designTopSpeedKmh: 130,
    exteriorLivery: {
      bodyHex: '#edd8b7', accentStripeHex: '#a62346', windowBandHex: '#292527',
      roofHex: '#686360', bodyMetalness: .04
    },
    interiorPalette: {
      wallHex: '#d4a879', upholsteryHex: '#745040', headrestAccentHex: '#85a8b4',
      floorHex: '#73534d', trimMetalHex: '#bcaf98', woodVeneer: true
    },
    articulatedJacobs: false,
    assetPack: { locomotiveModel: 'jr285-power', saloonModel: 'jr285-coach', bayModel: 'jr285-bay' }
  },

  'tgv-lyria': {
    id: 'tgv-lyria',
    displayName: 'TGV Lyria Euroduplex',
    operator: 'SNCF / SBB',
    country: 'France',
    carCount: 10,
    designTopSpeedKmh: 320,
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
    designTopSpeedKmh: 266,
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
    designTopSpeedKmh: 200,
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
    designTopSpeedKmh: 300,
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
    designTopSpeedKmh: 320,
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
  TRAIN_MODEL_REGISTRY['crh2e-longitudinal'],
  TRAIN_MODEL_REGISTRY['jr285-sunrise'],
  TRAIN_MODEL_REGISTRY['tgv-lyria'],
  TRAIN_MODEL_REGISTRY['amtrak-acela'],
  TRAIN_MODEL_REGISTRY['cr220j-fuxing'],
  TRAIN_MODEL_REGISTRY['amtrak-avelia-liberty'],
  TRAIN_MODEL_REGISTRY['sncf-tgv-m']
]

export function getTrainModelSpec(id: FleetModelId): TrainModelSpec {
  return TRAIN_MODEL_REGISTRY[id]
}

export function getTrainDesignTopSpeedKmh(id: FleetModelId): number {
  return (TRAIN_MODEL_REGISTRY[id] ?? TRAIN_MODEL_REGISTRY[DEFAULT_PLAYER_TRAIN_ID]).designTopSpeedKmh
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
  const china = TRAIN_MODEL_REGISTRY[newer ? 'cr220j-fuxing' : 'crh2e-longitudinal']
  const usa = TRAIN_MODEL_REGISTRY[newer ? 'amtrak-avelia-liberty' : 'amtrak-acela']

  if (c.includes('china')) {
    return china
  }
  if (c.includes('japan')) {
    return TRAIN_MODEL_REGISTRY['jr285-sunrise']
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
    return TRAIN_MODEL_REGISTRY['jr285-sunrise']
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
