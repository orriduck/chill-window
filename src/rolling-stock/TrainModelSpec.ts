import type { ModelKey } from '../core/Assets'

export type TrainModelId =
  | 'sbb-giruno-rabe501'
  | 'cr400bf-fuxing'
  | 'e5-shinkansen'
  | 'tgv-lyria'
  | 'amtrak-acela'
  | 'cr220j-fuxing'
  | 'amtrak-avelia-liberty'
  | 'sncf-tgv-m'

/** Paint split by height above the rail, in the car's own frame. */
export interface LiveryPaintBands {
  /** Body colour below `splitHeightM`; `bodyHex` is the colour above it, roof included */
  lowerHex: string
  splitHeightM: number
  /** One waist stripe; width 0 for none */
  stripeHex: string
  stripeCenterM: number
  stripeWidthM: number
}

export interface ExteriorLiveryPalette {
  /** Primary fuselage / composite body hex color */
  bodyHex: string
  /** Signature speed ribbon, roof cant stripe, nose smile & plug-door accent hex */
  accentStripeHex: string
  /** Continuous window band, nose frit & underbody fairing hex */
  windowBandHex: string
  /** Rooftop equipment shroud & pantograph well hex */
  roofHex: string
  /** Under-frame chassis & bogie steel hex */
  underframeHex: string
  /** Forward LED headlamp / DRL tint hex */
  headlampHex: string
  /** Metallic response for hull paint (higher on brushed stainless / silver liveries) */
  bodyMetalness: number
  /** Surface roughness for hull composite / clearcoat */
  bodyRoughness: number
  /** Metallic response for signature accent stripe (e.g. Fuxing metallic gold) */
  accentMetalness: number
  /** Only for a type that wears its colours on the Giruno model; doors and nose follow the bands */
  paintBands?: LiveryPaintBands
}

export interface InteriorPaletteSpec {
  wallHex: string
  upholsteryHex: string
  headrestAccentHex: string
  floorHex: string
  trimMetalHex: string
}

export interface TractionProfile {
  voltageSystem: string
  accelMs2: number
  brakeMs2: number
  pantographCount: number
  articulatedJacobs: boolean
}

export interface RollingStockAssetPack {
  seatModel: ModelKey
  standardSeatModel: ModelKey
  counterModel: ModelKey
  locomotiveModel: ModelKey
  saloonModel: ModelKey
  sleeperModel: ModelKey
  deluxeModel: ModelKey
  bistroModel: ModelKey
}

export interface TrainModelSpec {
  id: TrainModelId
  displayName: string
  operator: string
  country: string
  regionCorridors: readonly string[]
  carCount: number
  carLengthM: number
  topSpeedKmh: number
  exteriorLivery: ExteriorLiveryPalette
  interiorPalette: InteriorPaletteSpec
  tractionProfile: TractionProfile
  assetPack: RollingStockAssetPack
  isPlayerFlagship?: boolean
}
