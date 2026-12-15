import type { ModelKey } from '../core/Assets'
import type { CabinThemeId } from '../train/cabinThemes'

export type TrainModelId =
  | 'sbb-giruno-rabe501'
  | 'cr400bf-fuxing'
  | 'e5-shinkansen'
  | 'tgv-lyria'
  | 'amtrak-acela'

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
}

export interface InteriorPaletteSpec {
  defaultThemeId: CabinThemeId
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
