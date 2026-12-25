import { describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { loadPersistedJourneyProgress, savePersistedJourneyProgress } from '../../store/trainStore'

function storage() {
  const values = new Map<string, string>()
  return { values, getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } }
}

describe('saved journey compatibility', () => {
  it('restores the route, unique passport stamps and selected music after reload', () => {
    const disk = storage()
    savePersistedJourneyProgress({ routeDistanceM: 12_345.678, visitedStationIds: ['zurich-hb', 'sargans', 'zurich-hb'], backgroundTrack: 'glass-and-iron' }, disk)
    expect(loadPersistedJourneyProgress(disk)).toEqual({ routeDistanceM: 12_345.7, visitedStationIds: ['zurich-hb', 'sargans'], backgroundTrack: 'glass-and-iron' })
    savePersistedJourneyProgress({ routeDistanceM: 12_346, visitedStationIds: ['sargans'], backgroundTrack: null }, disk)
    expect(loadPersistedJourneyProgress(disk)?.backgroundTrack).toBeNull()
  })

  it('loads older saves, filters malformed stamps and migrates legacy music ids', () => {
    const read = (value: unknown) => {
      const disk = storage()
      disk.setItem('chill-window:journey-progress:v2', JSON.stringify(value))
      return loadPersistedJourneyProgress(disk)
    }
    expect(read({ routeDistanceM: 2400 })).toEqual({ routeDistanceM: 2400, visitedStationIds: ['zurich-hb'], backgroundTrack: null })
    expect(read({ routeDistanceM: 2400, visitedStationIds: ['', 17, 'sargans', 'sargans'], backgroundTrack: 'warm-rhodes' }))
      .toEqual({ routeDistanceM: 2400, visitedStationIds: ['sargans'], backgroundTrack: 'glass-and-iron' })
    for (const value of [null, {}, { routeDistanceM: -1 }, { routeDistanceM: '2400' }]) expect(read(value)).toBeNull()
    expect(loadPersistedJourneyProgress({ getItem: () => '{' })).toBeNull()
  })

  it('puts a ride from before the measured leg lengths at its station, and a new one at its place', () => {
    const disk = storage(), innsbruck = getStationStopS(getStationIndexById('innsbruck-hbf'))
    disk.setItem('chill-window:journey-progress:v2', JSON.stringify({ routeDistanceM: 268_186 }))
    expect(loadPersistedJourneyProgress(disk)?.routeDistanceM).toBe(innsbruck)
    for (const routeDistanceM of [innsbruck - 90_000, innsbruck - 5_000, innsbruck + 20_000]) {
      savePersistedJourneyProgress({ routeDistanceM, visitedStationIds: [] }, disk)
      expect(loadPersistedJourneyProgress(disk)?.routeDistanceM).toBeCloseTo(routeDistanceM, 0)
    }
  })

  it('does not overwrite the last valid save with an invalid distance', () => {
    const disk = storage()
    const previous = { routeDistanceM: 42, visitedStationIds: ['sargans'], backgroundTrack: null }
    savePersistedJourneyProgress(previous, disk)
    const bytes = [...disk.values]
    for (const routeDistanceM of [NaN, Infinity, -Infinity, -1]) {
      savePersistedJourneyProgress({ ...previous, routeDistanceM }, disk)
      expect([...disk.values]).toEqual(bytes)
    }
    expect(loadPersistedJourneyProgress(disk)).toEqual(previous)
  })

  it('keeps entry and saving usable when browser storage is denied', () => {
    const denied = () => { throw new Error('Storage denied') }
    expect(loadPersistedJourneyProgress({ getItem: denied })).toBeNull()
    expect(() => savePersistedJourneyProgress({ routeDistanceM: 123, visitedStationIds: [] }, { setItem: denied })).not.toThrow()
  })
})
