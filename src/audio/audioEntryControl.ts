import type { RadioChannelId } from './radioChannels'
import { resolveMutedPreviewMode } from '../store/trainStore'

export interface AudioEntrySoundscape {
  prewarmAudioDevice(): void
  prime?(): void
  setRadioChannel(channel: RadioChannelId | null): void
  unlockAndUnmute(railsVol?: number, radioVol?: number): Promise<boolean>
  setMuted(muted: boolean): void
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
  /** A slider moved: tries again where the browser refused the sound at entry. */
  volumeMoved(): void
  toggleBackgroundTrack(channel: RadioChannelId): void
}

/**
 * Coordinates Web Audio boot prewarm, ride entry unlock, and background tracks.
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

  const unmuteAudio = (): void => {
    if (forceMuted) return
    const s = deps.getStore()
    deps.soundscape.setRadioChannel(s.radioChannel)
    void deps.soundscape.unlockAndUnmute(s.railsVolume, s.radioVolume).then((ok) => {
      const latest = deps.getStore()
      latest.setAudioUnlocked(ok)
      if (ok) {
        latest.setAudioMuted(false)
      } else {
        latest.setAudioMuted(true)
        deps.soundscape.setMuted(true)
        latest.showToast('Audio unavailable — move a Sound slider to retry')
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
      if (deps.getStore().audioMuted) unmuteAudio()
    },
    volumeMoved: () => {
      if (!forceMuted && deps.getStore().audioMuted) unmuteAudio()
    },
    toggleBackgroundTrack: (channel: RadioChannelId) => {
      const s = deps.getStore()
      s.setRadioChannel(s.radioChannel === channel ? null : channel)
      deps.persistJourneySnapshot()
      if (!forceMuted && s.audioMuted) unmuteAudio()
    }
  }
}
