import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('zustand', async () => {
  const actual = await vi.importActual<typeof import('zustand')>('zustand')
  return {
    ...actual,
    create: <T,>(createState: import('zustand').StateCreator<T, [], []>) => {
      const store = actual.create<T>(createState)
      const wrapped = ((selector?: (s: T) => unknown) =>
        selector ? selector(store.getState()) : store.getState()) as typeof store
      Object.assign(wrapped, store)
      return wrapped
    }
  }
})

import { INITIAL_TRAIN_STATE, useTrainStore } from '../store/trainStore'
import {
  DITHER_PALETTE,
  DitherBackground,
  computeDitherLevel,
  shouldAnimateDither
} from '../ui/DitherBackground'
import { SOLARI_BLOCK_ORDER, SolariBar, resolveSpeedFlipKey } from '../ui/SolariBar'
import { StandbyOverlay } from '../ui/StandbyOverlay'
import depot from '../ui/art/depot.webp'
import { formatSolariEta } from '../ui/nordicFormat'
import { App } from '../ui/App'
import { StationMotion } from '../stations/StationMotion'
import { advanceMotionInBackground } from '../core/backgroundAdvance'

afterEach(() => {
  useTrainStore.setState({
    ...INITIAL_TRAIN_STATE,
    actions: {}
  })
})

describe('DitherBackground pause, reduced-motion, and Bayer 4x4 quantization', () => {
  it('pauses cleanly when inactive or when prefers-reduced-motion is active', () => {
    expect(shouldAnimateDither(true, false)).toBe(true)
    expect(shouldAnimateDither(false, false)).toBe(false)
    expect(shouldAnimateDither(true, true)).toBe(false)
    expect(shouldAnimateDither(false, true)).toBe(false)
  })

  it('quantizes scalar field values into strictly 4 monochrome Bayer shades', () => {
    expect(DITHER_PALETTE).toHaveLength(4)
    expect(computeDitherLevel(0, 0, 0)).toBe(0)
    expect(computeDitherLevel(1, 3, 3)).toBe(3)

    // Mid-tone 0.5 should vary across a 4x4 tile (genuine ordered dithering, not flat posterization)
    const levels = new Set<number>()
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const lvl = computeDitherLevel(0.5, x, y)
        expect(lvl).toBeGreaterThanOrEqual(0)
        expect(lvl).toBeLessThanOrEqual(3)
        levels.add(lvl)
      }
    }
    expect(levels.size).toBeGreaterThanOrEqual(2)
  })

  it('renders canvas with active state attribute matching lifecycle', () => {
    const activeHtml = renderToStaticMarkup(React.createElement(DitherBackground, { active: true }))
    const pausedHtml = renderToStaticMarkup(React.createElement(DitherBackground, { active: false }))
    expect(activeHtml).toContain('data-testid="dither-background"')
    expect(activeHtml).toContain('data-active="true"')
    expect(pausedHtml).toContain('data-active="false"')
  })
})

describe('SolariBar compact signs, flip keys, and ETA formatting', () => {
  it('keeps the ETA and instruments visible and initially shows the station in the carousel', () => {
    const html = renderToStaticMarkup(
      React.createElement(SolariBar, {
        timeOfDay: 14.09,
        localZoneLabel: 'CET',
        daylightFactor: 0.85,
        weather: 'clear',
        temperatureC: 4,
        currentCountry: 'Switzerland',
        currentRegionId: 'alps',
        stationPhase: 'cruising',
        stationHold: false,
        dwellRemainingSec: 0,
        nextStationName: 'Sargans',
        nextStationDistanceM: 28_000,
        nextStationEtaSec: 18 * 60,
        currentStationName: null,
        speedKmh: 142,
        cameraMode: 'window',
        activeCarriage: 'lounge',
        audioMuted: true,
        radioChannel: null,
        activeDrawer: 'none',
        debugMode: false,
        onToggleDrawer: () => {}
      })
    )

    const matches = [...html.matchAll(/data-solari-block="([^"]+)"/g)].map((m) => m[1])
    expect(matches).toEqual([...SOLARI_BLOCK_ORDER])
    expect(matches).toEqual([
      'next-station',
      'time',
      'weather',
      'speed',
      'view',
      'audio',
      'options'
    ])

    expect(html).toContain('data-testid="wayfind-pill-telemetry"')
    expect(html).toContain('data-testid="wayfind-pill-controls"')
    expect(html).toContain('14:05')
    expect(html).toContain('CET')
    expect(html).toContain('data-light="day"')
    expect(html).toContain('class="wayfind-unit">°C</span>')
    expect(html).toContain('class="wayfind-unit">km/h</span>')
    expect(html).toContain('class="wayfind-unit">min</span>')
    expect(html).toContain('Sargans, Switzerland. Show region')
    expect(html).not.toContain('data-solari-block="region"')
    expect(html).toContain('18m')
    expect(html).toContain('Sargans')
    expect(html).toContain('142')
    expect(html).toContain('km/h')
    expect(html).toContain('View · Window')
    expect(html).toContain('Audio · Muted')
    expect(html).toContain('Options · Car 02')
  })

  it('flips each displayed speed change and formats ETA / dwell states accurately', () => {
    expect(resolveSpeedFlipKey(0)).toBe('0')
    expect(resolveSpeedFlipKey(140.6)).toBe('141')
    expect(resolveSpeedFlipKey(141.3)).toBe('141')
    expect(resolveSpeedFlipKey(144)).toBe('144')
    expect(resolveSpeedFlipKey(145)).toBe('145')

    expect(
      formatSolariEta({
        phase: 'cruising',
        hold: false,
        dwellRemainingSec: 0,
        nextStationName: 'Sargans',
        nextStationDistanceM: 12_000,
        nextStationEtaSec: 18 * 60,
        currentStationName: null
      })
    ).toEqual({ name: 'Sargans', eta: 'ETA 18m', atStation: false })

    expect(
      formatSolariEta({
        phase: 'cruising',
        hold: false,
        dwellRemainingSec: 0,
        nextStationName: 'Innsbruck Hbf',
        nextStationDistanceM: 90_000,
        nextStationEtaSec: 74 * 60,
        currentStationName: null
      })
    ).toEqual({ name: 'Innsbruck Hbf', eta: 'ETA 1h 14m', atStation: false })

    expect(
      formatSolariEta({
        phase: 'dwelling',
        hold: true,
        dwellRemainingSec: 12,
        nextStationName: 'Zürich HB',
        nextStationDistanceM: 0,
        nextStationEtaSec: 0,
        currentStationName: 'Zürich HB'
      })
    ).toEqual({ name: 'Zürich HB', eta: 'Held', atStation: true })
  })

  it('marks the active menu block with is-active and aria-expanded="true"', () => {
    const html = renderToStaticMarkup(
      React.createElement(SolariBar, {
        timeOfDay: 14.09,
        localZoneLabel: 'CET',
        daylightFactor: 0.04,
        weather: 'snow',
        temperatureC: -3,
        currentCountry: 'Switzerland',
        currentRegionId: 'alps',
        stationPhase: 'cruising',
        stationHold: false,
        dwellRemainingSec: 0,
        nextStationName: 'Sargans',
        nextStationDistanceM: 28_000,
        nextStationEtaSec: 1080,
        currentStationName: null,
        speedKmh: 164,
        cameraMode: 'window',
        activeCarriage: 'lounge',
        audioMuted: false,
        radioChannel: 'felt-piano',
        activeDrawer: 'view',
        debugMode: false,
        onToggleDrawer: () => {}
      })
    )

    expect(html).toMatch(/class="solari-block solari-block-view is-interactive is-icon-only is-active"[^>]*aria-expanded="true"/)
    expect(html).toContain('Audio · Piano')
    expect(html).toContain('data-light="night"')
    expect(html).toContain('data-weather="snow"')
  })
})

describe('StandbyOverlay, background motion advancement, and top-left streaming loader', () => {
  it('defaults backgroundAudioEnabled to true and renders standby next station + ETA + audio toggle', () => {
    expect(INITIAL_TRAIN_STATE.backgroundAudioEnabled).toBe(true)
    expect(INITIAL_TRAIN_STATE.backgroundPaused).toBe(false)
    expect(INITIAL_TRAIN_STATE.streamingStatus).toBeNull()

    const html = renderToStaticMarkup(
      React.createElement(StandbyOverlay, {
        visible: true,
        timeOfDay: 16.5,
        localZoneLabel: 'UTC+1',
        currentCountry: 'Switzerland',
        currentRegionId: 'alps',
        stationPhase: 'cruising',
        stationHold: false,
        dwellRemainingSec: 0,
        nextStationName: 'Sargans',
        nextStationDistanceM: 22_000,
        nextStationEtaSec: 14 * 60,
        currentStationName: null,
        audioMuted: false,
        backgroundAudioEnabled: true,
        onToggleBackgroundAudio: () => {},
        onResume: () => {}
      })
    )

    expect(html).toContain('data-testid="standby-overlay"')
    // Standby must be static while its station painting is still decoding.
    expect(html).toContain('data-station="sargans"')
    expect(html).toContain('data-ready="false"')
    expect(html).toContain(`<img class="station-depot" src="${depot}"`)
    expect(html).toContain('<div class="station-portrait"></div>')
    expect(html).not.toContain('<canvas')
    expect(html).not.toContain('journey-horizon')
    expect(html).toContain('Sargans')
    expect(html).toContain('14m')
    expect(html).toContain('Switzerland')
    expect(html).toContain('Alps')
    expect(html).toContain('16:30')
    expect(html).toContain('aria-label="Background audio: On"')
    expect(html).toContain('aria-pressed="true"')
  })

  it('advances StationMotion cleanly across short and multi-minute background gaps without overshooting', () => {
    const motion = new StationMotion(5000, 180)
    const startS = motion.s
    const visited: string[] = []

    // 30-second background gap while cruising
    const shortRes = advanceMotionInBackground(motion, 30, (id) => visited.push(id))
    expect(shortRes.movedM).toBeGreaterThan(800)
    expect(motion.s).toBeGreaterThan(startS)
    expect(Number.isFinite(motion.s)).toBe(true)

    // 35-minute background gap: crosses open track and stations cleanly in milliseconds
    const t0 = performance.now()
    const longRes = advanceMotionInBackground(motion, 35 * 60, (id) => visited.push(id))
    const wallMs = performance.now() - t0
    expect(longRes.movedM).toBeGreaterThan(20_000)
    expect(wallMs).toBeLessThan(200)
    expect(Number.isFinite(motion.s)).toBe(true)
    expect(Number.isFinite(motion.speedMs)).toBe(true)

    // Held at platform: stays peacefully docked without advancing
    const heldMotion = new StationMotion(0, 180)
    heldMotion.startAtStationDwell(1, 20)
    heldMotion.setHold(true)
    const heldS = heldMotion.s
    const heldRes = advanceMotionInBackground(heldMotion, 600)
    expect(heldRes.movedM).toBe(0)
    expect(heldMotion.s).toBe(heldS)
    expect(heldMotion.phase).toBe('dwelling')
  })

  it('hides the top-left streaming loader when idle and shows it while streaming station assets', () => {
    useTrainStore.setState({
      ...INITIAL_TRAIN_STATE,
      ready: true,
      streamingStatus: null
    })
    const idleHtml = renderToStaticMarkup(React.createElement(App))
    expect(idleHtml).not.toContain('data-testid="streaming-loader"')

    useTrainStore.setState({
      ...INITIAL_TRAIN_STATE,
      ready: true,
      streamingStatus: { active: true, label: 'Sargans' }
    })
    const loadingHtml = renderToStaticMarkup(React.createElement(App))
    expect(loadingHtml).toContain('data-testid="streaming-loader"')
    expect(loadingHtml).toContain('Sargans')
  })
})
