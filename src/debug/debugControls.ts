import type { CarriageId, WeatherPreset } from '../store/trainStore'
import type { ViewpointProfileId } from '../core/viewpointProfiles'
import { FIXED_SPEED_MAX_KMH } from './localDebugSession'

export const DEBUG_PERIODS = { morning: 9, noon: 12, evening: 18, night: 22 } as const
export const DEBUG_DISPLAYS = ['forest', 'terrain', 'groundCover', 'train', 'stations', 'valleyMist', 'shadows', 'postProcess'] as const
export type DebugDisplay = typeof DEBUG_DISPLAYS[number]
export type DebugDisplays = Record<DebugDisplay, boolean>
export type DebugTime = number | keyof typeof DEBUG_PERIODS | 'live'

export type DebugCommand =
  | { op: 'read' | 'reset' }
  | { op: 'view'; value: ViewpointProfileId }
  | { op: 'carriage'; value: CarriageId }
  | { op: 'seat'; value: number }
  | { op: 'display'; value: Partial<DebugDisplays> }
  | { op: 'time'; value: DebugTime }
  | { op: 'weather'; value: WeatherPreset | 'auto' }
  | { op: 'speed'; value: number | null }

export interface DebugState {
  ready: boolean
  view: ViewpointProfileId
  carriage: CarriageId
  seat: { index: number; label: string; available: readonly string[] }
  display: DebugDisplays
  time: { solarHour: number; civilHour: number; label: string; zone: string; override: number | null }
  weather: { current: WeatherPreset; override: WeatherPreset | null }
  speed: { current: number; override: number | null }
  /** Frames a second: the step in use and the real number, with the refresh rate of the screen. */
  frameRate: { stepFps: number | null; screenHz: number; realFps: number }
}

export interface DebugControlsContext {
  read: () => DebugState
  seats: (carriage: CarriageId) => readonly string[]
  view: (view: ViewpointProfileId) => void
  carriage: (carriage: CarriageId) => void
  seat: (index: number) => void
  display: (flags: Partial<DebugDisplays>) => void
  time: (hour: number | null) => void
  weather: (weather: WeatherPreset | null) => void
  speed: (kmh: number | null) => void
  reset: () => void
}

const VIEWS = ['window', 'exterior', 'platform'] as const
const CARRIAGES = ['lounge', 'sleeper', 'deluxe', 'bistro', 'couchette', 'quiet', 'second', 'family'] as const
const WEATHER = ['clear', 'snow', 'rain', 'mist', 'auto'] as const
const OPS = ['read', 'view', 'carriage', 'seat', 'display', 'time', 'weather', 'speed', 'reset'] as const

function invalid(field: string, values: readonly unknown[]): never {
  throw new Error(`${field}: available values: ${values.join(', ')}`)
}

/** Validate the entire batch before the first mutation, including seat context in command order. */
export function parseDebugCommands(input: unknown, state: DebugState, seats: DebugControlsContext['seats']): DebugCommand[] {
  const batch = Array.isArray(input) ? input : [input]
  let view = state.view
  let carriage = state.carriage
  return batch.map((raw, index) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) invalid(`command ${index}`, OPS)
    const { op, value, ...extra } = raw as Record<string, unknown>
    if (Object.keys(extra).length) invalid(`command ${index} fields`, ['op', 'value'])
    switch (op) {
      case 'read':
      case 'reset':
        if (value !== undefined) invalid(`${op} fields`, ['op'])
        if (op === 'reset') { view = 'window'; carriage = 'lounge' }
        return { op }
      case 'view':
        if (!VIEWS.includes(value as ViewpointProfileId)) invalid('view', VIEWS)
        view = value as ViewpointProfileId
        return { op, value: view }
      case 'carriage':
        if (!CARRIAGES.includes(value as CarriageId)) invalid('carriage', CARRIAGES)
        carriage = value as CarriageId
        return { op, value: carriage }
      case 'seat': {
        if (view !== 'window') invalid('seat requires view', ['window'])
        const available = seats(carriage)
        if (!Number.isInteger(value) || (value as number) < 0 || (value as number) >= available.length) {
          invalid(`seat in ${carriage}`, available.map((label, i) => `${i} (${label})`))
        }
        return { op, value: value as number }
      }
      case 'display':
        if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('display', DEBUG_DISPLAYS)
        for (const [key, on] of Object.entries(value)) {
          if (!DEBUG_DISPLAYS.includes(key as DebugDisplay)) invalid('display', DEBUG_DISPLAYS)
          if (typeof on !== 'boolean') invalid(`display.${key}`, [true, false])
        }
        return { op, value: { ...value } as Partial<DebugDisplays> }
      case 'time':
        if (!(typeof value === 'number' && Number.isFinite(value) && value >= 0 && value < 24) &&
          !(typeof value === 'string' && (value === 'live' || Object.hasOwn(DEBUG_PERIODS, value)))) {
          invalid('time', ['number in [0, 24)', ...Object.keys(DEBUG_PERIODS), 'live'])
        }
        return { op, value: value as DebugTime }
      case 'weather':
        if (!WEATHER.includes(value as typeof WEATHER[number])) invalid('weather', WEATHER)
        return { op, value: value as WeatherPreset | 'auto' }
      case 'speed':
        if (value !== null && !(typeof value === 'number' && value >= 0 && value <= FIXED_SPEED_MAX_KMH)) {
          invalid('speed', [`number in [0, ${FIXED_SPEED_MAX_KMH}] km/h`, null])
        }
        return { op, value: value as number | null }
      default: return invalid('op', OPS)
    }
  })
}

export function createDebugControls(ctx: DebugControlsContext) {
  return {
    get: () => ctx.read(),
    help: () => ({
      ops: [...OPS], views: [...VIEWS], carriages: [...CARRIAGES], displays: [...DEBUG_DISPLAYS],
      time: { hours: '[0, 24)', ...DEBUG_PERIODS, live: 'real clock' }, weather: [...WEATHER],
      speed: { kmh: `[0, ${FIXED_SPEED_MAX_KMH}]`, null: 'normal driving' },
      seats: Object.fromEntries(CARRIAGES.map((id) => [id, ctx.seats(id)]))
    }),
    run(input: DebugCommand | readonly DebugCommand[]): DebugState[] {
      const commands = parseDebugCommands(input, ctx.read(), ctx.seats)
      return commands.map((command) => {
        switch (command.op) {
          case 'view': ctx.view(command.value); break
          case 'carriage': ctx.carriage(command.value); break
          case 'seat': ctx.seat(command.value); break
          case 'display': ctx.display(command.value); break
          case 'time': ctx.time(command.value === 'live' ? null : typeof command.value === 'number' ? command.value : DEBUG_PERIODS[command.value]); break
          case 'weather': ctx.weather(command.value === 'auto' ? null : command.value); break
          case 'speed': ctx.speed(command.value); break
          case 'reset': ctx.reset(); break
        }
        return ctx.read()
      })
    }
  }
}

declare global {
  interface Window {
    __chillControls?: ReturnType<typeof createDebugControls>
  }
}
