import type { ModelKey } from '../core/Assets'

export type FleetModelId =
  | 'sbb-giruno-rabe501'
  | 'crh2e-longitudinal'
  | 'jr285-sunrise'
  | 'tgv-lyria'
  | 'amtrak-acela'
  | 'cr220j-fuxing'
  | 'amtrak-avelia-liberty'
  | 'sncf-tgv-m'

// The sound bank still indexes these two profiles by the original IDs.
export const audioTrainId = (id: FleetModelId) =>
  id === 'jr285-sunrise' ? 'e5-shinkansen' : id === 'crh2e-longitudinal' ? 'cr400bf-fuxing' : id
export type TrainModelId = ReturnType<typeof audioTrainId>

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

export type RollingStockAssetPack = {
  locomotiveModel: ModelKey
  saloonModel: ModelKey
} & ({
  bayModel: 'jr285-bay' | 'crh2e-bay'
} | {
  seatModel: ModelKey
  standardSeatModel: ModelKey
  counterModel: ModelKey
  sleeperModel: ModelKey
  deluxeModel: ModelKey
  bistroModel: ModelKey
})

export interface TrainModelSpec {
  id: FleetModelId
  displayName: string
  operator: string
  country: string
  carCount: number
  exteriorLivery: ExteriorLiveryPalette
  interiorPalette: InteriorPaletteSpec
  articulatedJacobs: boolean
  assetPack: RollingStockAssetPack
}
