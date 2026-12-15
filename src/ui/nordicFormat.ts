import type { CarriageId, StationPhase, WeatherPreset } from '../store/trainStore'
import { formatUtcOffset } from '../world/GlobalRailNetwork'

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

export function formatSolarWeatherReadout(
  hourFloat: number,
  utcOffsetHours: number,
  weather: WeatherPreset,
  tempC: number,
  localTimeLabel?: string,
  localZoneLabel?: string
): string {
  const clockStr = localTimeLabel && localTimeLabel.length > 0 ? localTimeLabel : formatClock12(hourFloat)
  const zoneStr = localZoneLabel && localZoneLabel.length > 0 ? localZoneLabel : formatUtcOffset(utcOffsetHours)
  return `${clockStr} ${zoneStr} · ${formatWeatherLabel(weather)} ${formatTemperatureC(tempC)}`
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

export function formatStationStatus(params: {
  phase: StationPhase
  hold: boolean
  dwellRemainingSec: number
  nextStationName: string
  nextStationDistanceM: number
  currentStationName: string | null
}): { primary: string; detail: string } {
  if (params.phase === 'dwelling') {
    const mins = Math.floor(params.dwellRemainingSec / 60)
    const secs = params.dwellRemainingSec % 60
    const timer = params.hold
      ? 'HOLDING'
      : `DWELLING · ${mins}:${String(secs).padStart(2, '0')}`
    return {
      primary: params.currentStationName ?? params.nextStationName,
      detail: timer
    }
  }
  if (params.phase === 'braking') {
    return {
      primary: params.nextStationName,
      detail: `BRAKING · ${Math.max(1, params.nextStationDistanceM)} M`
    }
  }
  if (params.phase === 'approaching') {
    return {
      primary: params.nextStationName,
      detail: `APPROACHING · ${params.nextStationDistanceM} M`
    }
  }
  if (params.phase === 'departing') {
    const departedName = params.currentStationName ?? params.nextStationName
    return {
      primary: `DEPARTING ${departedName}`,
      detail: `NEXT · ${params.nextStationName}`
    }
  }
  const distStr =
    params.nextStationDistanceM >= 1000
      ? `${(params.nextStationDistanceM / 1000).toFixed(1)} KM`
      : `${params.nextStationDistanceM} M`
  return {
    primary: params.nextStationName,
    detail: distStr
  }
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
