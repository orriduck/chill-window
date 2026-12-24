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

export interface ExteriorLiveryPalette {
  /** Primary fuselage / composite body hex color */
  bodyHex: string
  /** Signature speed ribbon, roof cant stripe, nose smile & plug-door accent hex */
  accentStripeHex: string
  /** Continuous window band, nose frit & underbody fairing hex */
  windowBandHex: string
  /** Rooftop equipment shroud & pantograph well hex */
  roofHex: string
  /** Metallic response for hull paint (higher on brushed stainless / silver liveries) */
  bodyMetalness: number
}

export interface InteriorPaletteSpec {
  wallHex: string
  upholsteryHex: string
  /** Second class, when its cloth is another colour */
  secondUpholsteryHex?: string
  headrestAccentHex: string
  floorHex: string
  rugHex?: string
  trimMetalHex: string
  /** Wood parts show their grain */
  woodVeneer?: boolean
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
  carCount: number
  exteriorLivery: ExteriorLiveryPalette
  interiorPalette: InteriorPaletteSpec
  articulatedJacobs: boolean
  assetPack: RollingStockAssetPack
}
