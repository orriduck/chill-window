export type RadioChannelId = 'felt-piano' | 'alpine-rhodes' | 'nocturne-strings' | 'minimalist-pulse'

export interface RadioChannelMeta {
  id: RadioChannelId
  label: string
  tagline: string
}

export const RADIO_CHANNELS: readonly RadioChannelMeta[] = [
  { id: 'felt-piano', label: 'Felt Piano', tagline: 'Nordic solo felt piano · warm hall' },
  { id: 'alpine-rhodes', label: 'Alpine Rhodes', tagline: 'Warm electric piano · twilight pad' },
  { id: 'nocturne-strings', label: 'Nocturne Strings', tagline: 'Slow chamber cello · glass bloom' },
  { id: 'minimalist-pulse', label: 'Minimalist Pulse', tagline: '68 BPM muted marimba · focus flow' }
] as const

export const DEFAULT_RADIO_CHANNEL: RadioChannelId = 'felt-piano'

/**
 * Safely resolve any persisted or legacy radio channel ID into one of the 4 generative
 * Focus Music channels (`felt-piano`, `alpine-rhodes`, `nocturne-strings`, `minimalist-pulse`).
 */
export function resolveRadioChannelId(raw: unknown): RadioChannelId {
  if (typeof raw !== 'string') return DEFAULT_RADIO_CHANNEL
  const key = raw.trim().toLowerCase()
  switch (key) {
    case 'felt-piano':
    case 'nordic-piano':
    case 'ambient-piano':
    case 'piano':
    case 'rails-only':
      return 'felt-piano'
    case 'alpine-rhodes':
    case 'warm-rhodes':
    case 'rhodes':
      return 'alpine-rhodes'
    case 'nocturne-strings':
    case 'fireside-cello':
    case 'strings':
    case 'cello':
      return 'nocturne-strings'
    case 'minimalist-pulse':
    case 'marimba':
    case 'kalimba':
    case 'pulse':
      return 'minimalist-pulse'
    default:
      return DEFAULT_RADIO_CHANNEL
  }
}

export function getRadioChannelLabel(channel: RadioChannelId): string {
  return RADIO_CHANNELS.find((c) => c.id === channel)?.label ?? 'Felt Piano'
}
