import type { WeatherPreset } from '../store/trainStore'
import type { IblBlendState } from '../atmosphere/Atmosphere'
import type { PlanetaryClimateSnapshot } from '../atmosphere/GlobalClimateClock'
import type { CsmDiagnostics } from '../atmosphere/RailCSMShadowNode'
import type { AtmosphereLightingProfile } from '../atmosphere/atmosphereOptics'

export interface EnvironmentLayerDescriptor {
  readonly layerNumber: 6
  readonly id: 'environment'
  readonly name: 'Atmosphere, Optics & Soundscape'
  readonly audioBootPolicy: 'strictly-muted-on-boot'
  readonly toneMapping: 'AgXToneMapping'
}

export const ENVIRONMENT_LAYER_META: EnvironmentLayerDescriptor = {
  layerNumber: 6,
  id: 'environment',
  name: 'Atmosphere, Optics & Soundscape',
  audioBootPolicy: 'strictly-muted-on-boot',
  toneMapping: 'AgXToneMapping'
}

export interface SoundscapeContract {
  readonly muted: boolean
  readonly running: boolean
  setMuted(muted: boolean): void
  setRailsVolume(vol: number): void
  setRadioVolume(vol: number): void
}

export interface EnvironmentLayerContract {
  readonly daylightFactor: number
  readonly activeIblState: IblBlendState
  getCsmDiagnostics(): CsmDiagnostics
  sampleClimate(routeDistanceM: number, nowMs?: number): PlanetaryClimateSnapshot
  computeLightingProfile(params: { timeOfDay: number; weather: WeatherPreset }): AtmosphereLightingProfile
}
