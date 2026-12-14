import { describe, expect, it } from 'vitest'
import {
  CABIN_THEMES,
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
import { RADIO_CHANNELS, Soundscape } from '../audio/Soundscape'
import { GLOBAL_LOOP_LENGTH_M, GLOBAL_STATION_SPACING_M, GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { computeAtlasPoint } from '../ui/RouteAtlasModal'
import {
  FOCUS_PRESET_MINUTES,
  INITIAL_FOCUS_JOURNEY,
  formatFocusCountdown,
  startFocusJourney,
  stepFocusJourney,
  stopFocusJourney
} from '../systems/focusJourney'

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

describe('Phase 3 Living Cabin Themes, Cozy Props, Generative Radio, Route Atlas & Focus Journey', () => {
  it('persists, migrates legacy wood IDs, and sanitizes non-wood Swiss/Nordic themes & 6 cozy props cleanly', () => {
    expect(Object.keys(CABIN_THEMES)).toEqual([
      'alpine-glacier',
      'fjord-graphite',
      'nordic-sand'
    ])
    expect(CABIN_PROP_CATALOG).toHaveLength(6)

    // Verify all 3 themes are strictly non-wood contemporary Swiss/Nordic palettes
    for (const spec of Object.values(CABIN_THEMES)) {
      expect(spec.label).not.toMatch(/wood|oak|walnut|mahogany|birch|ash/i)
      expect(spec.subtitle).not.toMatch(/wood|oak|walnut|mahogany|birch|ash/i)
    }

    const mem = createMemoryStorage()
    const defaults = loadPersistedCabinPrefs(mem)
    expect(defaults.theme).toBe('alpine-glacier')
    expect(defaults.enabledProps).toEqual(DEFAULT_ENABLED_PROPS)

    const customProps: CabinPropId[] = ['gramophone', 'fern', 'spyglass', 'lantern']
    savePersistedCabinPrefs({ theme: 'fjord-graphite', enabledProps: customProps }, mem)

    const restored = loadPersistedCabinPrefs(mem)
    expect(restored.theme).toBe('fjord-graphite')
    expect(restored.enabledProps).toEqual(customProps)

    // Graceful migration of all legacy saved wood theme IDs
    for (const [legacyId, expectedId] of [
      ['nordic-birch', 'alpine-glacier'],
      ['nordic-oak', 'alpine-glacier'],
      ['alpine-slate', 'fjord-graphite'],
      ['midnight-slate', 'fjord-graphite'],
      ['orient-walnut', 'nordic-sand'],
      ['mahogany-velvet', 'nordic-sand']
    ] as const) {
      mem.setItem('chill-window:cabin-prefs:v1', JSON.stringify({ theme: legacyId, enabledProps: customProps }))
      expect(loadPersistedCabinPrefs(mem).theme).toBe(expectedId)
    }

    // Corrupt storage falls back cleanly without throwing
    mem.setItem('chill-window:cabin-prefs:v1', '{not valid json')
    expect(loadPersistedCabinPrefs(mem).theme).toBe('alpine-glacier')
  })

  it('switches all 3 live non-wood interior themes and animates 6 cozy props smoothly', () => {
    const consist = new TrainConsist()
    const initialUpholstery = consist.palette.velvetTerracotta.color.getHex()
    const initialAcoustic = consist.palette.acousticPanel.color.getHex()
    expect(consist.getCabinTheme()).toBe('alpine-glacier')

    consist.applyCabinTheme('fjord-graphite')
    expect(consist.getCabinTheme()).toBe('fjord-graphite')
    const graphiteUpholstery = consist.palette.velvetTerracotta.color.getHex()
    expect(graphiteUpholstery).not.toBe(initialUpholstery)
    expect(consist.palette.acousticPanel.color.getHex()).not.toBe(initialAcoustic)

    consist.applyCabinTheme('nordic-sand')
    expect(consist.getCabinTheme()).toBe('nordic-sand')
    expect(consist.palette.velvetTerracotta.color.getHex()).not.toBe(graphiteUpholstery)

    // Legacy ID passed directly to applyCabinTheme migrates gracefully
    consist.applyCabinTheme('nordic-oak')
    expect(consist.getCabinTheme()).toBe('alpine-glacier')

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

  it('defines 4 pure Web Audio cabin radio channels and boots Soundscape strictly muted', () => {
    expect(RADIO_CHANNELS.map((c) => c.id)).toEqual([
      'rails-only',
      'nordic-piano',
      'warm-rhodes',
      'fireside-cello'
    ])
    const s = new Soundscape()
    expect(s.isMuted).toBe(true)
    expect(s.isRunning).toBe(false)
    expect(s.getRadioChannel()).toBe('rails-only')
    s.setRadioChannel('nordic-piano')
    expect(s.getRadioChannel()).toBe('nordic-piano')
    expect(s.isMuted).toBe(true)
    s.dispose()
  })

  it('places all 12 Global Rail Atlas stations cleanly around the closed 36 km planetary loop', () => {
    expect(GLOBAL_STATIONS).toHaveLength(12)
    const start = computeAtlasPoint(0)
    const end = computeAtlasPoint(GLOBAL_LOOP_LENGTH_M)
    expect(start.x).toBeCloseTo(end.x, 4)
    expect(start.y).toBeCloseTo(end.y, 4)

    for (let i = 0; i < 12; i++) {
      const p = computeAtlasPoint(i * GLOBAL_STATION_SPACING_M)
      expect(p.x).toBeGreaterThan(20)
      expect(p.x).toBeLessThan(320)
      expect(p.y).toBeGreaterThan(15)
      expect(p.y).toBeLessThan(290)
    }
  })

  it('coordinates Focus Journey timer, station approach trigger, and completion cleanly', () => {
    expect(INITIAL_FOCUS_JOURNEY.active).toBe(false)
    expect(FOCUS_PRESET_MINUTES).toEqual([15, 25, 45, 60])

    let st = startFocusJourney(INITIAL_FOCUS_JOURNEY, 15)
    expect(st.active).toBe(true)
    expect(st.remainingSec).toBe(900)
    expect(formatFocusCountdown(st.remainingSec)).toBe('15:00')

    // Advance to 25 seconds remaining -> not yet approach trigger
    const step1 = stepFocusJourney(st, 875)
    st = step1.next
    expect(st.remainingSec).toBe(25)
    expect(step1.events.triggerStationApproach).toBe(false)
    expect(step1.events.completed).toBe(false)

    // Advance 10s -> crosses <= 18s threshold and fires station approach once
    const step2 = stepFocusJourney(st, 10)
    st = step2.next
    expect(st.remainingSec).toBe(15)
    expect(step2.events.triggerStationApproach).toBe(true)
    expect(st.approachTriggered).toBe(true)

    // Advance remaining 15s -> completes cleanly
    const step3 = stepFocusJourney(st, 15)
    st = step3.next
    expect(st.active).toBe(false)
    expect(st.completedCount).toBe(1)
    expect(step3.events.completed).toBe(true)
    expect(formatFocusCountdown(0)).toBe('0:00')

    // Stop cancels an active focus session
    const activeAgain = startFocusJourney(st, 25)
    const stopped = stopFocusJourney(activeAgain)
    expect(stopped.active).toBe(false)
    expect(stopped.remainingSec).toBe(0)
  })
})
