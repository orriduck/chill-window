import type { CarriageId, StationPhase, WeatherPreset } from '../store/trainStore'

export function formatClock12(hourFloat: number): string {
  const norm = ((hourFloat % 24) + 24) % 24
  const h24 = Math.floor(norm)
  const mins = Math.floor((norm - h24) * 60)
  const suffix = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h12}:${String(mins).padStart(2, '0')} ${suffix}`
}

export function formatWeatherLabel(weather: WeatherPreset): string {
  if (weather === 'snow') return 'SNOW'
  if (weather === 'rain') return 'RAIN'
  if (weather === 'mist') return 'MIST'
  return 'CLEAR'
}

export function formatTemperatureC(tempC: number): string {
  const rounded = Math.round(tempC)
  return `${rounded}°C`
}

export function formatClock24(hourFloat: number): string {
  const norm = ((hourFloat % 24) + 24) % 24
  const totalMinutes = Math.floor(norm * 60 + 1e-9) % (24 * 60)
  const h24 = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  return `${String(h24).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}

/** Compact first-screen line: what the next stop is, or how long the train still waits here. */
export function formatNextStop(params: {
  phase: StationPhase
  hold: boolean
  dwellRemainingSec: number
  nextStationName: string
  nextStationDistanceM: number
  currentStationName: string | null
}): { name: string; detail: string; atStation: boolean } {
  if (params.phase === 'dwelling') {
    const mins = Math.floor(params.dwellRemainingSec / 60)
    const secs = params.dwellRemainingSec % 60
    return {
      name: params.currentStationName ?? params.nextStationName,
      detail: params.hold ? 'Held' : `${mins}:${String(secs).padStart(2, '0')}`,
      atStation: true
    }
  }
  const m = Math.max(0, params.nextStationDistanceM)
  return {
    name: params.nextStationName,
    detail: m >= 1000 ? `${Math.round(m / 1000)} km` : `${Math.round(m / 10) * 10} m`,
    atStation: false
  }
}

/** Compact Solari drum readout for Block 4: next station + estimated arrival or dwell time. */
export function formatSolariEta(params: {
  phase: StationPhase
  hold: boolean
  dwellRemainingSec: number
  nextStationName: string
  nextStationDistanceM: number
  nextStationEtaSec: number
  currentStationName: string | null
}): { name: string; eta: string; atStation: boolean } {
  if (params.phase === 'dwelling') {
    const safeSec = Math.max(0, Math.round(params.dwellRemainingSec))
    const mins = Math.floor(safeSec / 60)
    const secs = safeSec % 60
    return {
      name: params.currentStationName ?? params.nextStationName,
      eta: params.hold ? 'Held' : `Dep ${mins}:${String(secs).padStart(2, '0')}`,
      atStation: true
    }
  }
  const etaSec = Math.max(0, Math.round(params.nextStationEtaSec))
  if (etaSec > 0) {
    if (etaSec < 60) {
      return { name: params.nextStationName, eta: 'ETA <1m', atStation: false }
    }
    const mins = Math.round(etaSec / 60)
    if (mins >= 60) {
      const hrs = Math.floor(mins / 60)
      const rem = mins % 60
      return {
        name: params.nextStationName,
        eta: rem === 0 ? `ETA ${hrs}h` : `ETA ${hrs}h ${String(rem).padStart(2, '0')}m`,
        atStation: false
      }
    }
    return { name: params.nextStationName, eta: `ETA ${mins}m`, atStation: false }
  }
  const m = Math.max(0, params.nextStationDistanceM)
  const fallback = m >= 1000 ? `${Math.round(m / 1000)} km` : m > 0 ? `${Math.round(m / 10) * 10} m` : 'At stop'
  return { name: params.nextStationName, eta: fallback, atStation: false }
}

/** Ultra-compact icon+number ETA token for resting wayfinding bar (e.g. `32m`, `1h14m`, `0:16`, `HOLD`). */
export function formatCompactEta(params: {
  phase: StationPhase
  hold: boolean
  dwellRemainingSec: number
  nextStationDistanceM: number
  nextStationEtaSec: number
}): string {
  if (params.phase === 'dwelling') {
    if (params.hold) return 'HOLD'
    const safeSec = Math.max(0, Math.round(params.dwellRemainingSec))
    const mins = Math.floor(safeSec / 60)
    const secs = safeSec % 60
    return `${mins}:${String(secs).padStart(2, '0')}`
  }
  const etaSec = Math.max(0, Math.round(params.nextStationEtaSec))
  if (etaSec > 0) {
    if (etaSec < 60) return '<1m'
    const mins = Math.round(etaSec / 60)
    if (mins >= 60) {
      const hrs = Math.floor(mins / 60)
      const rem = mins % 60
      return rem === 0 ? `${hrs}h` : `${hrs}h${String(rem).padStart(2, '0')}m`
    }
    return `${mins}m`
  }
  const m = Math.max(0, params.nextStationDistanceM)
  return m >= 1000 ? `${Math.round(m / 1000)}km` : m > 0 ? `${Math.round(m / 10) * 10}m` : '0m'
}

export function formatLegMinutes(minutes: number): string {
  const safe = Math.max(1, Math.round(minutes))
  if (safe < 60) return `~${safe} min`
  const hrs = Math.floor(safe / 60)
  const mins = safe % 60
  return mins === 0 ? `~${hrs}h` : `~${hrs}h ${String(mins).padStart(2, '0')}m`
}

export function formatEtaShort(etaSec: number): string {
  const safe = Math.max(0, Math.round(etaSec))
  if (safe < 60) return `${safe}S`
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60)
    const remM = mins % 60
    return remM === 0 ? `${hrs}H` : `${hrs}H ${String(remM).padStart(2, '0')}M`
  }
  return secs > 0 && mins < 5 ? `${mins}M ${secs}S` : `${mins} MIN`
}

export const CARRIAGE_OPTIONS: readonly { id: CarriageId; label: string }[] = [
  { id: 'lounge', label: 'Car 02 · 1st Class' },
  { id: 'sleeper', label: 'Car 04 · Nightjet Sleeper' },
  { id: 'deluxe', label: 'Car 05 · Deluxe Suite' },
  { id: 'bistro', label: 'Car 07 · SBB Restaurant' }
] as const

export const KEYBIND_HINTS: readonly [string, string][] = [
  ['1 – 3', 'Camera views'],
  ['[ / ]', 'Switch seat'],
  ['Drag', 'Look / orbit'],
  ['Dbl-click', 'Recenter'],
  ['R', 'Reset camera'],
  ['M', 'Toggle sound'],
  ['Esc', 'Close drawer']
] as const
