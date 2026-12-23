import { afterEach, describe, expect, it, vi } from 'vitest'
import { createEngineAudioController, type AudioEntrySoundscape } from '../audio/audioEntryControl'
import { Soundscape } from '../audio/Soundscape'
import { INITIAL_TRAIN_STATE, useTrainStore } from '../store/trainStore'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { buildWebGpuLaunchArgs, withMutedQuery } from '../../scripts/lib/browser.mjs'

function createSpySoundscape() {
  return {
    prewarmAudioDevice: vi.fn(),
    setRadioChannel: vi.fn(),
    unlockAndUnmute: vi.fn(async () => true),
    setMuted: vi.fn(),
    playStationChime: vi.fn()
  } satisfies AudioEntrySoundscape
}

afterEach(() => {
  useTrainStore.setState({ ...INITIAL_TRAIN_STATE, actions: {} })
  vi.restoreAllMocks()
})

describe('Muted preview mode (?mute=1) & browser launcher defaults', () => {
  it('never instantiates AudioContext or unlocks a real Soundscape under ?mute=1', async () => {
    const audioCtor = vi.fn()
    const origWindow = (globalThis as Record<string, unknown>).window
    const origAudio = (globalThis as Record<string, unknown>).AudioContext
    ;(globalThis as Record<string, unknown>).window = { AudioContext: audioCtor }
    ;(globalThis as Record<string, unknown>).AudioContext = audioCtor

    const soundscape = new Soundscape()
    try {
      const ctrl = createEngineAudioController({
        soundscape,
        getStore: () => useTrainStore.getState(),
        persistJourneySnapshot: () => {},
        search: '?mute=1'
      })
      ctrl.prewarmIfAllowed()
      ctrl.enterRide()
      ctrl.toggleAudio()
      await Promise.resolve()

      expect(audioCtor).not.toHaveBeenCalled()
      const diag = soundscape.getTopologyDiagnostics()
      expect(diag.running).toBe(false)
      expect(diag.muted).toBe(true)
      expect(diag.contextState).toBe('uninitialized')
      expect(useTrainStore.getState().audioMuted).toBe(true)
      expect(useTrainStore.getState().audioUnlocked).toBe(false)
    } finally {
      soundscape.dispose()
      if (origWindow === undefined) delete (globalThis as Record<string, unknown>).window
      else (globalThis as Record<string, unknown>).window = origWindow
      if (origAudio === undefined) delete (globalThis as Record<string, unknown>).AudioContext
      else (globalThis as Record<string, unknown>).AudioContext = origAudio
    }
  })

  it('preserves normal player audio unlock on entry without ?mute=1, while honoring explicit muted entry', async () => {
    const soundscape = createSpySoundscape()
    const persist = vi.fn()
    const ctrl = createEngineAudioController({
      soundscape,
      getStore: () => useTrainStore.getState(),
      persistJourneySnapshot: persist,
      search: ''
    })

    expect(ctrl.forceMuted).toBe(false)

    // Explicit muted entry skips unlock even on a normal URL
    ctrl.enterRide({ muted: true })
    await Promise.resolve()
    expect(soundscape.unlockAndUnmute).not.toHaveBeenCalled()
    expect(useTrainStore.getState().audioMuted).toBe(true)

    // Normal player boot + entry click unlocks & unmutes train sound (no arrival chime)
    ctrl.prewarmIfAllowed()
    expect(soundscape.prewarmAudioDevice).toHaveBeenCalledTimes(1)

    ctrl.enterRide()
    await Promise.resolve()
    expect(soundscape.unlockAndUnmute).toHaveBeenCalledTimes(1)
    expect(soundscape.playStationChime).not.toHaveBeenCalled()
    expect(useTrainStore.getState().audioMuted).toBe(false)
    expect(useTrainStore.getState().audioUnlocked).toBe(true)

    // Toggle off mutes, toggle back on unmutes with chime
    ctrl.toggleAudio()
    expect(useTrainStore.getState().audioMuted).toBe(true)
    expect(soundscape.setMuted).toHaveBeenCalledWith(true)

    ctrl.toggleAudio()
    await Promise.resolve()
    expect(soundscape.unlockAndUnmute).toHaveBeenCalledTimes(2)
    expect(soundscape.playStationChime).toHaveBeenCalledWith('arrival')
    expect(useTrainStore.getState().audioMuted).toBe(false)
  })
})
