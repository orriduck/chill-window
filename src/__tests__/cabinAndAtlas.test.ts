import { describe, expect, it } from 'vitest'
import {
  CANONICAL_CABIN_STYLE,
  DEFAULT_ENABLED_PROPS,
  loadPersistedCabinPrefs,
  savePersistedCabinPrefs,
  type CabinPropId
} from '../train/cabinThemes'
import {
  CABIN_PROP_CATALOG,
  buildLoungeCabinProps,
  updateCabinPropsAnimation
} from '../train/cabinProps'
import { TrainConsist } from '../train/TrainConsist'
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
  it('enforces single canonical non-wood SBB Giruno interior style and persists 6 cozy props cleanly', () => {
    expect(CANONICAL_CABIN_STYLE.id).toBe('sbb-giruno')
    expect(CANONICAL_CABIN_STYLE.label).not.toMatch(/wood|oak|walnut|mahogany|birch|ash/i)
    expect(CANONICAL_CABIN_STYLE.subtitle).not.toMatch(/wood|oak|walnut|mahogany|birch|ash/i)
    expect(CABIN_PROP_CATALOG).toHaveLength(6)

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

  it('mounts canonical SBB Giruno interior palette and animates 6 cozy props smoothly', () => {
    const consist = new TrainConsist()
    expect(consist.palette.headrestAccent.color.getHexString()).toBe('d60b22')
    expect(consist.palette.sleeperPrivacyLinen.side).toBe(2) // THREE.DoubleSide

    consist.triggerTeaSteamRitual()
    expect(consist.palette.shared.uSteamBoost.value).toBeGreaterThanOrEqual(1.0)

    const { props } = buildLoungeCabinProps(consist.palette)
    expect(props).toHaveLength(6)

    const enabled = new Set<CabinPropId>(['gramophone', 'sketchbook'])
    for (let i = 0; i < 40; i++) {
      updateCabinPropsAnimation(props, enabled, 0.05, true)
    }
    const gram = props.find((p) => p.id === 'gramophone')!
    const fern = props.find((p) => p.id === 'fern')!
    expect(gram.group.visible).toBe(true)
    expect(gram.progress).toBeGreaterThan(0.95)
    expect(fern.group.visible).toBe(false)
    expect(fern.progress).toBeLessThan(0.05)

    consist.dispose()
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
