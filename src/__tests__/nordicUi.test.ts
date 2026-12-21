import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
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
import {
  INITIAL_TRAIN_STATE,
  resolveInitialDebugMode,
  useTrainStore
} from '../store/trainStore'
import { computeTrainSoundMix } from '../audio/Soundscape'
import {
  CARRIAGE_OPTIONS,
  formatClock12,
  formatClock24,
  formatNextStop
} from '../ui/nordicFormat'
import { App } from '../ui/App'
import { APP_VERSION_TAG } from '../core/assetVersion'
import { MenuSheet } from '../ui/NordicDrawers'
import { ViewPopover } from '../ui/ViewPopover'
import { RouteAtlasModal } from '../ui/RouteAtlasModal'

const ROOT = resolve(process.cwd())

afterEach(() => {
  useTrainStore.setState({
    ...INITIAL_TRAIN_STATE,
    actions: {}
  })
})

describe('Nordic Editorial UI, Zero-Switch UX & Audio hygiene invariants', () => {
  it('contains zero Google Fonts CDN references in index.html or CSS', () => {
    const files = [
      'index.html',
      'src/styles/tokens.css',
      'src/styles/base.css',
      'src/styles/hud.css',
      'src/styles/overlays.css'
    ]
    for (const rel of files) {
      const content = readFileSync(resolve(ROOT, rel), 'utf8')
      expect(content).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/i)
    }
  })

  it('boots strictly muted with all drawers closed, debugMode off, no focus timer, and lean UI component files (<= 800 lines)', () => {
    expect(INITIAL_TRAIN_STATE.audioMuted).toBe(true)
    expect(INITIAL_TRAIN_STATE.activeDrawer).toBe('none')
    expect(INITIAL_TRAIN_STATE.cameraMode).toBe('window')
    expect('focusJourney' in INITIAL_TRAIN_STATE).toBe(false)
    expect(INITIAL_TRAIN_STATE.debugMode).toBe(false)
    expect(INITIAL_TRAIN_STATE.loadingProgress).toBeGreaterThanOrEqual(0)
    expect(INITIAL_TRAIN_STATE.loadingProgress).toBeLessThanOrEqual(100)
    expect(CARRIAGE_OPTIONS).toEqual([
      { id: 'lounge', label: 'Car 02 · 1st Class' },
      { id: 'sleeper', label: 'Car 04 · Nightjet Sleeper' },
      { id: 'deluxe', label: 'Car 05 · Deluxe Suite' },
      { id: 'bistro', label: 'Car 07 · SBB Restaurant' }
    ])

    for (const rel of [
      'src/ui/App.tsx',
      'src/ui/SolariBar.tsx',
      'src/ui/DitherBackground.tsx',
      'src/ui/StandbyOverlay.tsx',
      'src/ui/ViewPopover.tsx',
      'src/ui/NordicDrawers.tsx',
      'src/ui/SoundPopover.tsx',
      'src/ui/RouteAtlasModal.tsx',
      'src/ui/nordicFormat.ts'
    ]) {
      const lines = readFileSync(resolve(ROOT, rel), 'utf8').split('\n').length
      expect(lines).toBeLessThanOrEqual(800)
    }
  })

  it('gates developer controls strictly behind ?debug=1 and strips redundant diegetic toggles from normal Cabin Drawer', () => {
    expect(resolveInitialDebugMode('')).toBe(false)
    expect(resolveInitialDebugMode('?foo=1')).toBe(false)
    expect(resolveInitialDebugMode('?debug=0')).toBe(false)
    expect(resolveInitialDebugMode('?debug=true')).toBe(false)
    expect(resolveInitialDebugMode('?debug=1')).toBe(true)
    expect(resolveInitialDebugMode('?carriage=sleeper&debug=1')).toBe(true)

    // Normal mode: ready=true, Menu open, debugMode=false
    useTrainStore.setState({
      ...INITIAL_TRAIN_STATE,
      ready: true,
      debugMode: false,
      activeDrawer: 'menu'
    })
    const normalAppHtml =
      renderToStaticMarkup(React.createElement(App)) +
      renderToStaticMarkup(React.createElement(ViewPopover, { onClose: () => {} })) +
      renderToStaticMarkup(React.createElement(MenuSheet, { onClose: () => {} }))
    expect(normalAppHtml).not.toMatch(/Display Clarity/i)
    expect(normalAppHtml).not.toMatch(/Cruise Speed/i)
    expect(normalAppHtml).not.toMatch(/Developer/i)
    expect(normalAppHtml).not.toMatch(/Cabin Lamps/i)
    expect(normalAppHtml).not.toMatch(/Ambient Glow/i)
    expect(normalAppHtml).not.toMatch(/Window Shades/i)
    expect(normalAppHtml).not.toMatch(/Reset Camera/i)
    expect(normalAppHtml).not.toMatch(/Shortcuts/i)
    expect(normalAppHtml).not.toContain('Tap a seat to move.')
    expect(normalAppHtml).not.toMatch(/L · Lights|T · Tea|popover-kbd/)

    // Bottom-centered Solari bar, View & Options popovers: version tag, 4 carriage chips, 6 prop icons, ZERO focus timer or verbose footer
    expect(normalAppHtml).toContain(APP_VERSION_TAG)
    expect(normalAppHtml).toContain('data-testid="solari-bar"')
    expect(normalAppHtml).toContain('aria-label="Window"')
    expect(normalAppHtml).toContain('aria-label="Exterior"')
    expect(normalAppHtml).not.toContain('aria-label="Platform"')
    expect(normalAppHtml).toContain('aria-label="Route Atlas"')
    expect(normalAppHtml).toContain('aria-label="Travel Journal"')
    expect(normalAppHtml).toContain('aria-label="Options"')
    expect(normalAppHtml).toContain('aria-label="Car 02 · 1st Class"')
    expect(normalAppHtml).toContain('aria-label="Car 04 · Nightjet Sleeper"')
    expect(normalAppHtml).toContain('aria-label="Car 05 · Deluxe Suite"')
    expect(normalAppHtml).toContain('aria-label="Car 07 · SBB Restaurant"')
    expect(normalAppHtml).not.toContain('aria-label="Cabin Props"')
    expect(normalAppHtml).not.toContain('Focus Timer')
    expect(normalAppHtml).not.toContain('Atmosphere')
    expect(normalAppHtml).not.toContain('Nightjet Midnight')
    expect(normalAppHtml).not.toContain('Glacier Sand')
    expect(normalAppHtml).not.toContain('Click lights, blinds, curtains')
    expect(normalAppHtml).not.toContain('>Cabin<')

    // Debug mode: debugMode=true reveals Display Clarity & Cruise Speed inside Developer section
    useTrainStore.setState({
      ...INITIAL_TRAIN_STATE,
      ready: true,
      debugMode: true,
      activeDrawer: 'menu'
    })
    const debugMenuHtml = renderToStaticMarkup(
      React.createElement(MenuSheet, { onClose: () => {} })
    )
    expect(debugMenuHtml).toContain('Developer')
    expect(debugMenuHtml).toContain('Display Clarity')
    expect(debugMenuHtml).toContain('1.0×')
    expect(debugMenuHtml).toContain('1.5×')
    expect(debugMenuHtml).toContain('2.0×')
    expect(debugMenuHtml).toContain('Cruise Speed')
    expect(debugMenuHtml).toContain('Target Cruise Speed')
  })

  it('renders a calm loading curtain with live progress, then the entry choice once ready', () => {
    useTrainStore.getState().setLoadingProgress(46, 'Loading sculpted 3D assets (26/57)…', 'ASSET FOUNDRY')
    const loadingHtml = renderToStaticMarkup(React.createElement(App))
    expect(loadingHtml).toContain('Chill Window')
    expect(loadingHtml).toContain('role="progressbar"')
    expect(loadingHtml).toContain('aria-valuenow="46"')
    expect(loadingHtml).toContain('46%')
    expect(loadingHtml).toContain('Preparing your ride')
    expect(loadingHtml).toContain('class="journey-horizon" aria-hidden="true"')
    expect(loadingHtml).toContain('class="crossing-train"')
    expect(loadingHtml).toContain('aria-label="Loading progress"')
    expect(loadingHtml).toMatch(/class="loading-diagnostics" hidden="" aria-hidden="true"><span class="loading-stage-pill">ASSET FOUNDRY<\/span>/)
    expect(loadingHtml).not.toContain('Loading sculpted 3D assets')
    expect(loadingHtml).not.toContain('GIRUNO')
    expect(loadingHtml).not.toContain('data-entry-action')

    useTrainStore.getState().setLoadingProgress(64, '◑ Pipelines 378 / 883 · group 6/8 · 2.2 s', 'TSL PIPELINES')
    const warmupHtml = renderToStaticMarkup(React.createElement(App))
    expect(warmupHtml).toContain('<div class="loading-detail">◑ Pipelines 378 / 883 · group 6/8 · 2.2 s</div>')

    expect(warmupHtml).toMatch(/class="loading-diagnostics" hidden="" aria-hidden="true"><span class="loading-stage-pill">TSL PIPELINES<\/span>/)
    useTrainStore.setState({ debugMode: true })
    const debugHtml = renderToStaticMarkup(React.createElement(App))
    expect(debugHtml).toContain('class="loading-diagnostics" aria-hidden="true"')
    useTrainStore.setState({ debugMode: false })

    useTrainStore.getState().setReady(true, 'WebGPU')
    expect(useTrainStore.getState().ready).toBe(true)
    expect(useTrainStore.getState().loadingProgress).toBe(100)
    const readyHtml = renderToStaticMarkup(React.createElement(App))
    expect(readyHtml).toContain('hud-shell')
    expect(readyHtml).toContain('hud-edge-scrim-bottom')
    expect(readyHtml).toContain('data-testid="start-version"')
    expect(readyHtml).toContain('data-entry-action="continue"')
    expect(readyHtml).toContain('data-entry-action="choose-station"')
    expect(readyHtml).toContain('Start ride')

    useTrainStore.setState({ hasSavedRide: true, currentCountry: 'Scotland, UK', currentRegionId: 'britain' })
    const returnHtml = renderToStaticMarkup(React.createElement(App))
    expect(returnHtml).toContain('Continue ride')
    expect(returnHtml).toContain('Scotland')
    expect(returnHtml).toContain('>GB<')
    expect(returnHtml).toContain('Britain')
  })

  it('displays accurate 1:1 real-rail circuit & Local Time in Global Rail Atlas with custom scrollbar and strict read-only invariant', () => {
    const atlasHtml = renderToStaticMarkup(
      React.createElement(RouteAtlasModal, { onClose: () => {} })
    )
    expect(atlasHtml).toContain('Real 1:1 Rail · Real Local Time')
    expect(atlasHtml).toContain('Local Time')
    expect(atlasHtml).not.toContain('Scaled Loop')
    expect(atlasHtml).not.toContain('420.0 km')
    expect(atlasHtml).toContain('viewBox="0 0 1200 580"')
    expect(atlasHtml).toContain('atlas-list')

    const hudCss = readFileSync(resolve(ROOT, 'src/styles/hud.css'), 'utf8')
    expect(hudCss).toMatch(/\.atlas-list[\s\S]*scrollbar-width:\s*thin/)
    expect(hudCss).toMatch(/\.atlas-list::-webkit-scrollbar/)
  })

  it('strictly enforces ZERO manual biome, time, or weather switch controls in the UI', () => {
    const uiFiles = [
      'src/ui/App.tsx',
      'src/ui/SolariBar.tsx',
      'src/ui/ViewPopover.tsx',
      'src/ui/StandbyOverlay.tsx',
      'src/ui/NordicDrawers.tsx',
      'src/ui/SoundPopover.tsx',
      'src/ui/RouteAtlasModal.tsx',
      'src/ui/AtlasTimetable.tsx'
    ]
    const forbiddenUiPatterns = [
      /\bjumpToBiome\b/,
      /\bjumpToStation\b/,
      /\bapproachNextStation\b/,
      /\bsetTimeOfDay\b/,
      /\bsetWeather\b/,
      /\bsetAutoTimeCycle\b/,
      /aria-label="Time of Day"/,
      />Approach Next Stop</,
      />Cruise</,
      /onClick=\{\(\)\s*=>\s*setWeather/,
      /onClick=\{\(\)\s*=>\s*setTimeOfDay/
    ]

    for (const rel of uiFiles) {
      const content = readFileSync(resolve(ROOT, rel), 'utf8')
      for (const pat of forbiddenUiPatterns) {
        expect(content, `${rel} must not contain manual switch pattern ${pat}`).not.toMatch(pat)
      }
    }

    // Boarding keeps one handler shared by the map and the station directory.
    const atlasSrc = readFileSync(resolve(ROOT, 'src/ui/RouteAtlasModal.tsx'), 'utf8')
    expect(atlasSrc).not.toMatch(/atlas-row-actions/)
    expect(atlasSrc).toMatch(/onClick=\{boardAtMapPoint\}/)
    const timetableSrc = readFileSync(resolve(ROOT, 'src/ui/AtlasTimetable.tsx'), 'utf8')
    expect(timetableSrc).toMatch(/onClick=\{\(\) => startFromStation\?\.\(st\.index\)\}/)
  })

  it('muffles cabin interior audio while opening the exterior view to crisp air', () => {
    const interior = computeTrainSoundMix({
      speedRatio: 0.7,
      acceleration: 0,
      weather: 'snow',
      cameraMode: 'window'
    })
    const exterior = computeTrainSoundMix({
      speedRatio: 0.7,
      acceleration: 0,
      weather: 'snow',
      cameraMode: 'exterior'
    })
    const inTunnel = computeTrainSoundMix({
      speedRatio: 0.7,
      acceleration: 0,
      weather: 'snow',
      cameraMode: 'window',
      tunnelFactor: 1.0
    })
    expect(interior.cabinCutoffHz).toBeLessThan(1200)
    expect(exterior.cabinCutoffHz).toBeGreaterThan(10000)
    expect(inTunnel.rollingGain).toBeGreaterThan(interior.rollingGain)
    expect(inTunnel.cabinCutoffHz).toBeLessThan(interior.cabinCutoffHz)
    expect(formatClock12(16.67)).toBe('4:40 PM')
    expect(formatClock24(16.7)).toBe('16:42')
    expect(
      formatNextStop({
        phase: 'dwelling',
        hold: false,
        dwellRemainingSec: 24,
        nextStationName: 'Zurich Alpenbahnhof',
        nextStationDistanceM: 0,
        currentStationName: 'Zurich Alpenbahnhof'
      })
    ).toEqual({ name: 'Zurich Alpenbahnhof', detail: '0:24', atStation: true })
  })
})
