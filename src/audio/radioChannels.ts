import { withAssetVersion } from '../core/assetVersion'

export interface RadioChannelMeta {
  id: string
  label: string
  shortLabel: string
  tagline: string
  src: string
  /** Linear per-track trim so mastered tracks sit calmly inside the cabin bed. */
  gain: number
}

export const RADIO_CHANNELS = [
  {
    id: 'glass-and-iron',
    label: 'Glass and Iron',
    shortLabel: 'Glass & Iron',
    tagline: '63 BPM · 4/4 · warm ambient loop',
    src: withAssetVersion('/audio/glass-and-iron.mp3'),
    gain: 0.3
  }
] as const satisfies readonly RadioChannelMeta[]

export type RadioChannelId = (typeof RADIO_CHANNELS)[number]['id']

export const DEFAULT_RADIO_CHANNEL: RadioChannelId = RADIO_CHANNELS[0].id

export function getRadioChannelMeta(channel: RadioChannelId): RadioChannelMeta | undefined {
  return RADIO_CHANNELS.find((c) => c.id === channel)
}

/**
 * Safely resolve any persisted or legacy radio channel ID into one of the available
 * background tracks. Returning riders whose save referenced a retired track stay
 * opted into music on the current default track; `null` stays off.
 */
export function resolveRadioChannelId(raw: unknown): RadioChannelId {
  if (typeof raw !== 'string') return DEFAULT_RADIO_CHANNEL
  const key = raw.trim().toLowerCase()
  const exact = RADIO_CHANNELS.find((c) => c.id === key)
  if (exact) return exact.id
  return DEFAULT_RADIO_CHANNEL
}

export function getRadioChannelLabel(channel: RadioChannelId): string {
  return getRadioChannelMeta(channel)?.label ?? RADIO_CHANNELS[0].label
}

export function getRadioChannelShortLabel(channel: RadioChannelId): string {
  return getRadioChannelMeta(channel)?.shortLabel ?? RADIO_CHANNELS[0].shortLabel
}
