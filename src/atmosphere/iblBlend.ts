import type { WeatherPreset } from '../store/trainStore'

export type IblPresetId = 'noon' | 'golden' | 'overcast' | 'night'
export const IBL_PRESET_IDS: readonly IblPresetId[] = ['noon', 'golden', 'overcast', 'night']

export interface IblBlendState {
  primary: IblPresetId
  secondary: IblPresetId
  blend: number
  dominant: IblPresetId
}

const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x))
const smoothstep = (lo: number, hi: number, x: number): number => {
  const t = clamp((x - lo) / (hi - lo), 0, 1)
  return t * t * (3 - 2 * t)
}

// A two-map schedule: reach the common overcast endpoint before changing
// map identity, then add night. Outside this narrow mist band the R5 weights
// are unchanged. No texture binding, clock or intensity lives in this helper.
export function computeIblBlendState(params: {
  daylightFactor: number
  goldenFactor: number
  nightFactor: number
  weather: WeatherPreset
}): IblBlendState {
  const golden = clamp(params.goldenFactor, 0, 1)
  const night = clamp(params.nightFactor, 0, 1)

  if (params.weather === 'rain') {
    return {
      primary: 'overcast',
      secondary: 'night',
      blend: night,
      dominant: night >= 0.5 ? 'night' : 'overcast'
    }
  }

  if (params.weather === 'mist') {
    if (night >= 0.08) {
      return {
        primary: 'overcast',
        secondary: 'night',
        // At the switch both pairs must represent pure overcast.
        blend: night * smoothstep(0.08, 0.10, night),
        dominant: night >= 0.5 ? 'night' : 'overcast'
      }
    }
    return {
      primary: golden >= 0.45 ? 'golden' : 'noon',
      secondary: 'overcast',
      blend: 0.78 + 0.22 * smoothstep(0.06, 0.08, night),
      dominant: 'overcast'
    }
  }

  if (night >= 0.02) {
    return {
      primary: 'golden',
      secondary: 'night',
      blend: night,
      dominant: night >= 0.5 ? 'night' : 'golden'
    }
  }

  const blend = clamp(golden * 1.15, 0, 1)
  return {
    primary: 'noon',
    secondary: 'golden',
    blend,
    dominant: blend >= 0.5 ? 'golden' : 'noon'
  }
}
