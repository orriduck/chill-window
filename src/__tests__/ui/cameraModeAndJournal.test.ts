import { describe, expect, it } from 'vitest'
import * as TrainInteriorLayer from '../../train-interior'
import {
  loadPersistedCameraMode,
  resolveCameraMode,
  useTrainStore
} from '../../store/trainStore'

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial))
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
    dump: () => Object.fromEntries(map.entries())
  }
}

describe('7-Layer Composable Architecture, 3-Mode Camera & 7 Interior Interactables', () => {
  it('enforces strictly 3 immersive camera modes and migrates legacy cabin cutaway state cleanly', () => {
    expect(resolveCameraMode('window')).toBe('window')
    expect(resolveCameraMode('exterior')).toBe('exterior')
    expect(resolveCameraMode('platform')).toBe('window')
    expect(resolveCameraMode('cabin')).toBe('window')
    expect(resolveCameraMode('unknown')).toBe('window')

    const storage = createMemoryStorage({ 'chill-window:camera-mode:v1': 'cabin' })
    expect(loadPersistedCameraMode(storage)).toBe('window')
    expect(storage.getItem('chill-window:camera-mode:v1')).toBe('window')

    // Runtime store guard also migrates legacy `'cabin'` safely to `'window'`
    useTrainStore.getState().setCameraMode('cabin' as unknown as 'window')
    expect(useTrainStore.getState().cameraMode).toBe('window')
  })

  it('persists, stamps, lists newest-first, and deletes Travel Journal notes cleanly in localStorage', () => {
    const storage = createMemoryStorage()
    expect(TrainInteriorLayer.loadTravelJournalEntries(storage)).toEqual([])

    const res1 = TrainInteriorLayer.addTravelJournalEntry(
      {
        text: 'Morning coffee departing Zürich HB.',
        stationName: 'Zürich HB',
        localTimeLabel: '8:15 AM',
        localZoneLabel: 'CET',
        ianaTimeZone: 'Europe/Zurich',
        latitudeDeg: 47.38,
        longitudeDeg: 8.54,
        weather: 'snow',
        temperatureC: -2,
        carriageTitle: 'Car 05 · Deluxe Suite',
        now: new Date('2026-12-14T07:15:00.000Z')
      },
      storage
    )
    expect(res1.entry).not.toBeNull()
    expect(res1.entries).toHaveLength(1)
    expect(res1.entry?.stationName).toBe('Zürich HB')
    expect(res1.entry?.ianaTimeZone).toBe('Europe/Zurich')
    expect(res1.entry?.localTimeLabel).toBe('8:15 AM')
    expect(res1.entry?.weather).toBe('snow')

    const res2 = TrainInteriorLayer.addTravelJournalEntry(
      {
        text: 'Clear alpine ridge above the Gotthard viaduct.',
        stationName: 'Arth-Goldau',
        localTimeLabel: '9:04 AM',
        localZoneLabel: 'CET',
        ianaTimeZone: 'Europe/Zurich',
        latitudeDeg: 47.05,
        longitudeDeg: 8.55,
        weather: 'clear',
        temperatureC: 1,
        carriageTitle: 'Car 04 · Nightjet Sleeper',
        now: new Date('2026-12-14T08:04:00.000Z')
      },
      storage
    )
    expect(res2.entries).toHaveLength(2)
    // Newest-first ordering
    expect(res2.entries[0].stationName).toBe('Arth-Goldau')
    expect(res2.entries[1].stationName).toBe('Zürich HB')

    // Reload from storage verifies persistence
    const reloaded = TrainInteriorLayer.loadTravelJournalEntries(storage)
    expect(reloaded).toHaveLength(2)
    expect(reloaded[0].text).toContain('Gotthard')

    // Blank notes are ignored
    const blank = TrainInteriorLayer.addTravelJournalEntry(
      {
        text: '   ',
        stationName: 'Zürich HB',
        localTimeLabel: '9:10 AM',
        localZoneLabel: 'CET',
        ianaTimeZone: 'Europe/Zurich',
        latitudeDeg: 47.38,
        longitudeDeg: 8.54,
        weather: 'clear',
        temperatureC: 0,
        carriageTitle: 'Car 02 · 1st Class Saloon'
      },
      storage
    )
    expect(blank.entry).toBeNull()
    expect(blank.entries).toHaveLength(2)

    // Delete first entry
    const afterDelete = TrainInteriorLayer.deleteTravelJournalEntry(res2.entry!.id, storage)
    expect(afterDelete).toHaveLength(1)
    expect(afterDelete[0].id).toBe(res1.entry!.id)
  })
})
