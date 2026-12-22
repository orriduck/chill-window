import { afterEach, describe, expect, it, vi } from 'vitest'
import { localDebugRequested } from '../debug/localDebugSession'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

describe('local debug session boundary', () => {
  it('requires a dev build, loopback host and explicit query opt-in', () => {
    expect(localDebugRequested(true, 'localhost', '?debugControls=1')).toBe(true)
    expect(localDebugRequested(true, '[::1]', '?debugControls=1')).toBe(true)
    expect(localDebugRequested(false, 'localhost', '?debugControls=1')).toBe(false)
    expect(localDebugRequested(true, 'example.com', '?debugControls=1')).toBe(false)
    expect(localDebugRequested(true, '127.0.0.1', '?debug=1&debugCamera=1')).toBe(false)
  })

  it('keeps camera, carriage, cabin, journey and journal writes in memory, even after query removal', async () => {
    vi.resetModules()
    vi.stubEnv('DEV', true)
    const disk = new Map<string, string>([['chill-window:camera-mode:v1', 'cabin']])
    const setItem = vi.fn((key: string, value: string) => { disk.set(key, value) })
    vi.stubGlobal('localStorage', { getItem: (key: string) => disk.get(key) ?? null, setItem })
    const location = { hostname: 'localhost', search: '?debugControls=1' }
    vi.stubGlobal('window', { location })
    const { rideStorage } = await import('../debug/localDebugSession')
    const store = await import('../store/trainStore')
    const { saveTravelJournalEntries } = await import('../train-interior/travelJournal')
    const { savePersistedCabinPrefs } = await import('../train/cabinThemes')
    location.search = ''
    store.useTrainStore.getState().setActiveCarriage('sleeper')
    store.useTrainStore.getState().setCameraMode('exterior')
    store.useTrainStore.getState().setActiveSeat(1, ['One', 'Two'])
    store.useTrainStore.getState().setCurtainsClosed(true)
    store.savePersistedJourneyProgress({ routeDistanceM: 123, visitedStationIds: [] })
    saveTravelJournalEntries([])
    savePersistedCabinPrefs({ enabledProps: [] })
    expect(setItem).not.toHaveBeenCalled()
    expect(disk.get('chill-window:camera-mode:v1')).toBe('cabin')
    expect(rideStorage()?.getItem('chill-window:camera-mode:v1')).toBe('exterior')
    expect(rideStorage()?.getItem('chill-window:car-interiors:v1')).toContain('"curtainsClosed":true')
    expect(store.useTrainStore.getState().activeSeatIndex).toBe(1)
  })

  it('preserves normal persistence when debug controls are not opted in', async () => {
    vi.resetModules()
    vi.stubEnv('DEV', true)
    vi.stubGlobal('window', { location: { hostname: 'localhost', search: '' } })
    const storage = { getItem: vi.fn(), setItem: vi.fn() }
    vi.stubGlobal('localStorage', storage)
    const { rideStorage } = await import('../debug/localDebugSession')
    expect(rideStorage()).toBe(storage)
    rideStorage()?.setItem('key', 'value')
    expect(storage.setItem).toHaveBeenCalledWith('key', 'value')
  })
})
