import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ENABLED_PROPS,
  loadPersistedCabinPrefs,
  savePersistedCabinPrefs,
  type CabinPropId
} from '../train/cabinThemes'
import { RADIO_CHANNELS, Soundscape, resolveRadioChannelId } from '../audio/Soundscape'
import { GLOBAL_LOOP_LENGTH_M, GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { computeAtlasPoint } from '../ui/RouteAtlasModal'

function createMemoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k)
    },
    setItem: (k: string, v: string) => {
      map.set(k, v)
    }
  }
}

describe('Phase 3 Living Cabin Themes, Cozy Props, Generative Radio & Route Atlas', () => {
  it('restores selected props and tolerates legacy themes and corrupt storage', () => {
    const mem = createMemoryStorage()
    const defaults = loadPersistedCabinPrefs(mem)
    expect(defaults.enabledProps).toEqual(DEFAULT_ENABLED_PROPS)

    const customProps: CabinPropId[] = ['gramophone', 'fern', 'spyglass', 'lantern']
    savePersistedCabinPrefs({ enabledProps: customProps }, mem)

    const restored = loadPersistedCabinPrefs(mem)
    expect(restored.enabledProps).toEqual(customProps)

    // Legacy payloads containing obsolete `theme` keys load cleanly while ignoring multi-theme fields
    mem.setItem('chill-window:cabin-prefs:v1', JSON.stringify({ theme: 'nightjet-midnight', enabledProps: customProps }))
    expect(loadPersistedCabinPrefs(mem)).toEqual({ enabledProps: customProps })

    // Corrupt storage falls back cleanly without throwing
    mem.setItem('chill-window:cabin-prefs:v1', '{not valid json')
    expect(loadPersistedCabinPrefs(mem).enabledProps).toEqual(DEFAULT_ENABLED_PROPS)
  })

  it('defines 4 pure Web Audio Focus Music channels, migrates legacy IDs, and boots Soundscape strictly muted', () => {
    expect(RADIO_CHANNELS.map((c) => c.id)).toEqual([
      'felt-piano',
      'alpine-rhodes',
      'nocturne-strings',
      'minimalist-pulse'
    ])
    expect(resolveRadioChannelId('ambient-piano')).toBe('felt-piano')
    expect(resolveRadioChannelId('nordic-piano')).toBe('felt-piano')
    expect(resolveRadioChannelId('rails-only')).toBe('felt-piano')
    expect(resolveRadioChannelId('warm-rhodes')).toBe('alpine-rhodes')
    expect(resolveRadioChannelId('fireside-cello')).toBe('nocturne-strings')
    expect(resolveRadioChannelId('unknown-legacy')).toBe('felt-piano')

    const s = new Soundscape()
    expect(s.isMuted).toBe(true)
    expect(s.isRunning).toBe(false)
    expect(s.getRadioChannel()).toBeNull()
    s.setRadioChannel('alpine-rhodes')
    expect(s.getRadioChannel()).toBe('alpine-rhodes')
    s.setRadioChannel(null)
    expect(s.getRadioChannel()).toBeNull()
    expect(s.isMuted).toBe(true)
    s.dispose()
  })

  it('places all ~190 Global Rail Atlas stations cleanly around the closed 1:1 planetary loop', () => {
    expect(GLOBAL_STATIONS.length).toBeGreaterThanOrEqual(160)
    const start = computeAtlasPoint(0)
    const end = computeAtlasPoint(GLOBAL_LOOP_LENGTH_M)
    expect(start.x).toBeCloseTo(end.x, 4)
    expect(start.y).toBeCloseTo(end.y, 4)

    for (const st of GLOBAL_STATIONS) {
      const p = computeAtlasPoint(st.stationDistanceM)
      expect(p.x).toBeGreaterThan(20)
      expect(p.x).toBeLessThan(320)
      expect(p.y).toBeGreaterThan(15)
      expect(p.y).toBeLessThan(290)
    }
  })
})
