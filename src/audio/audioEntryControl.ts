import type { RadioChannelId } from './radioChannels'
import { resolveMutedPreviewMode } from '../store/trainStore'

export interface AudioEntrySoundscape {
  prewarmAudioDevice(): void
  prime?(): void
  setRadioChannel(channel: RadioChannelId | null): void
  unlockAndUnmute(railsVol?: number, radioVol?: number): Promise<boolean>
  setMuted(muted: boolean): void
  playStationChime(kind: 'arrival' | 'departure'): void
}

export interface AudioEntryStoreSnapshot {
  audioMuted: boolean
  railsVolume: number
  radioVolume: number
  radioChannel: RadioChannelId | null
  setAudioMuted(muted: boolean): void
  setAudioUnlocked(unlocked: boolean): void
  setRadioChannel(channel: RadioChannelId | null): void
  showToast(msg: string | null): void
}

export interface EngineAudioController {
  readonly forceMuted: boolean
  prewarmIfAllowed(): void
  prime(opts?: { muted?: boolean }): void
  enterRide(opts?: { muted?: boolean }): void
  toggleAudio(): void
  toggleBackgroundTrack(channel: RadioChannelId): void
  unmuteAudio(withChime: boolean): void
}

/**
 * Coordinates Web Audio boot prewarm, ride entry unlock, and sound toggles.
 * When `?mute=1` (or `?mute=true`) is present in the URL, audio remains strictly
 * muted and `AudioContext` / `unlockAndUnmute` are never invoked.
 */
export function createEngineAudioController(deps: {
  soundscape: AudioEntrySoundscape
  getStore: () => AudioEntryStoreSnapshot
  persistJourneySnapshot: () => void
  search?: string
}): EngineAudioController {
  const forceMuted = resolveMutedPreviewMode(deps.search)

  const unmuteAudio = (withChime: boolean): void => {
    if (forceMuted) return
    const s = deps.getStore()
    deps.soundscape.setRadioChannel(s.radioChannel)
    void deps.soundscape.unlockAndUnmute(s.railsVolume, s.radioVolume).then((ok) => {
      const latest = deps.getStore()
      latest.setAudioUnlocked(ok)
      if (ok) {
        latest.setAudioMuted(false)
        if (withChime) deps.soundscape.playStationChime('arrival')
      } else {
        latest.setAudioMuted(true)
        deps.soundscape.setMuted(true)
        latest.showToast('Audio unavailable — click Sound to retry')
      }
    })
  }

  return {
    forceMuted,
    prewarmIfAllowed: () => {
      if (!forceMuted) deps.soundscape.prewarmAudioDevice()
    },
    prime: (opts?: { muted?: boolean }) => {
      if (!forceMuted && !opts?.muted) deps.soundscape.prime?.()
    },
    enterRide: (opts?: { muted?: boolean }) => {
      if (forceMuted || opts?.muted) return
      if (deps.getStore().audioMuted) unmuteAudio(false)
    },
    toggleAudio: () => {
      if (forceMuted) return
      const s = deps.getStore()
      if (s.audioMuted) {
        unmuteAudio(true)
      } else {
        s.setAudioMuted(true)
        deps.soundscape.setMuted(true)
      }
    },
    toggleBackgroundTrack: (channel: RadioChannelId) => {
      const s = deps.getStore()
      s.setRadioChannel(s.radioChannel === channel ? null : channel)
      deps.persistJourneySnapshot()
      if (!forceMuted && s.audioMuted) unmuteAudio(false)
    },
    unmuteAudio
  }
}
