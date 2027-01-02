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

/** The environment light never changes faster than this share of a map in a second. */
export const IBL_SHARE_PER_SEC = 0.12

/**
 * The next environment light on the way to `target`. The materials read only two maps, and the weather and the hour can ask
 * for another pair. So the light first goes to the map that both pairs share, and then the other map changes while it is unseen.
 */
export function easeIbl(shown: IblBlendState, target: IblBlendState, dt: number): IblBlendState {
  const share = (s: IblBlendState, id: IblPresetId) => (s.primary === id ? 1 - s.blend : s.secondary === id ? s.blend : 0)
  const pair = (s: IblBlendState) => [s.primary, s.secondary]
  const as = (primary: IblPresetId, secondary: IblPresetId, blend: number): IblBlendState => ({ primary, secondary, blend, dominant: blend >= 0.5 ? secondary : primary })
  const step = IBL_SHARE_PER_SEC * Math.max(0, dt)
  if (pair(target).every((id) => pair(shown).includes(id))) {
    const goal = share(target, target.secondary), now = share(shown, target.secondary)
    return { ...target, blend: now + clamp(goal - now, -step, step) }
  }
  const common = pair(shown).filter((id) => pair(target).includes(id))
  const keep = common[0] ?? (shown.blend >= 0.5 ? shown.secondary : shown.primary)
  const left = 1 - share(shown, keep)
  const other = keep === shown.primary ? shown.secondary : shown.primary
  if (left > step) return as(keep, other, left - step)
  const next = common.length ? pair(target).find((id) => id !== keep)! : target.blend >= 0.5 ? target.secondary : target.primary
  return as(keep, next, 0)
}
