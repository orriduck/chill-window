import { rideStorage } from '../debug/localDebugSession'
import type { WeatherPreset } from '../store/trainStore'

export const TRAVEL_JOURNAL_STORAGE_KEY = 'chill-window-journal-v1'
export const MAX_TRAVEL_JOURNAL_ENTRIES = 120

export interface TravelJournalEntry {
  readonly id: string
  readonly text: string
  readonly createdAtIso: string
  readonly stationName: string
  readonly localTimeLabel: string
  readonly localZoneLabel: string
  readonly ianaTimeZone: string
  readonly latitudeDeg: number
  readonly longitudeDeg: number
  readonly weather: WeatherPreset
  readonly temperatureC: number
  readonly carriageTitle: string
}

export interface CreateTravelJournalInput {
  text: string
  stationName: string
  localTimeLabel: string
  localZoneLabel: string
  ianaTimeZone: string
  latitudeDeg: number
  longitudeDeg: number
  weather: WeatherPreset
  temperatureC: number
  carriageTitle: string
  now?: Date
}

function resolveStorage(
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): Pick<Storage, 'getItem' | 'setItem'> | null {
  if (storage !== undefined) return storage
  return rideStorage()
}

function isValidEntry(raw: unknown): raw is TravelJournalEntry {
  if (!raw || typeof raw !== 'object') return false
  const e = raw as Record<string, unknown>
  return (
    typeof e.id === 'string' &&
    e.id.length > 0 &&
    typeof e.text === 'string' &&
    e.text.trim().length > 0 &&
    typeof e.createdAtIso === 'string' &&
    typeof e.stationName === 'string' &&
    typeof e.localTimeLabel === 'string' &&
    typeof e.ianaTimeZone === 'string' &&
    typeof e.latitudeDeg === 'number' &&
    Number.isFinite(e.latitudeDeg) &&
    typeof e.longitudeDeg === 'number' &&
    Number.isFinite(e.longitudeDeg) &&
    typeof e.weather === 'string' &&
    typeof e.temperatureC === 'number'
  )
}

export function loadTravelJournalEntries(
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): TravelJournalEntry[] {
  const store = resolveStorage(storage)
  if (!store) return []
  try {
    const raw = store.getItem(TRAVEL_JOURNAL_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isValidEntry)
  } catch {
    return []
  }
}

export function saveTravelJournalEntries(
  entries: readonly TravelJournalEntry[],
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): void {
  const store = resolveStorage(storage)
  if (!store) return
  try {
    store.setItem(
      TRAVEL_JOURNAL_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_TRAVEL_JOURNAL_ENTRIES))
    )
  } catch {
    // Ignore privacy/quota storage errors
  }
}

export function createTravelJournalEntry(input: CreateTravelJournalInput): TravelJournalEntry | null {
  const trimmed = input.text.trim()
  if (!trimmed) return null
  const now = input.now ?? new Date()
  const randSuffix = Math.random().toString(36).slice(2, 7)
  return {
    id: `note-${now.getTime()}-${randSuffix}`,
    text: trimmed.slice(0, 600),
    createdAtIso: now.toISOString(),
    stationName: input.stationName || 'Zürich HB',
    localTimeLabel: input.localTimeLabel || '12:00 PM',
    localZoneLabel: input.localZoneLabel || 'UTC+1',
    ianaTimeZone: input.ianaTimeZone || 'Europe/Zurich',
    latitudeDeg: Math.round(input.latitudeDeg * 100) / 100,
    longitudeDeg: Math.round(input.longitudeDeg * 100) / 100,
    weather: input.weather,
    temperatureC: Math.round(input.temperatureC),
    carriageTitle: input.carriageTitle || 'Car 02 · 1st Class'
  }
}

export function addTravelJournalEntry(
  input: CreateTravelJournalInput,
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): { entry: TravelJournalEntry | null; entries: TravelJournalEntry[] } {
  const existing = loadTravelJournalEntries(storage)
  const entry = createTravelJournalEntry(input)
  if (!entry) return { entry: null, entries: existing }
  const next = [entry, ...existing].slice(0, MAX_TRAVEL_JOURNAL_ENTRIES)
  saveTravelJournalEntries(next, storage)
  return { entry, entries: next }
}

export function deleteTravelJournalEntry(
  id: string,
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): TravelJournalEntry[] {
  const existing = loadTravelJournalEntries(storage)
  const next = existing.filter((e) => e.id !== id)
  saveTravelJournalEntries(next, storage)
  return next
}
