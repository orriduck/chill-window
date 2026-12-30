import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { INITIAL_TRAIN_STATE, resolveInitialDebugMode, useTrainStore } from '../../store/trainStore'
import { App } from '../../ui/App'
import { MenuSheet } from '../../ui/NordicDrawers'
import { ViewPopover } from '../../ui/ViewPopover'

vi.mock('zustand', async () => {
  const actual = await vi.importActual<typeof import('zustand')>('zustand')
  return {
    ...actual,
    create: <T,>(createState: import('zustand').StateCreator<T, [], []>) => {
      const store = actual.create<T>(createState)
      const wrapped = ((selector?: (s: T) => unknown) => selector ? selector(store.getState()) : store.getState()) as typeof store
      Object.assign(wrapped, store)
      return wrapped
    }
  }
})

afterEach(() => useTrainStore.setState({ ...INITIAL_TRAIN_STATE, actions: {} }))

describe('entry and player controls', () => {
  it('starts muted in the window with drawers and developer controls closed', () => {
    expect(INITIAL_TRAIN_STATE.audioMuted).toBe(true)
    expect(INITIAL_TRAIN_STATE.activeDrawer).toBe('none')
    expect(INITIAL_TRAIN_STATE.cameraMode).toBe('window')
    expect(INITIAL_TRAIN_STATE.debugMode).toBe(false)
    expect(INITIAL_TRAIN_STATE.loadingProgress).toBeGreaterThanOrEqual(0)
    expect(INITIAL_TRAIN_STATE.loadingProgress).toBeLessThanOrEqual(100)
  })

  it('offers player views while keeping developer controls behind an explicit debug URL', () => {
    for (const query of ['', '?foo=1', '?debug=0', '?debug=true']) expect(resolveInitialDebugMode(query)).toBe(false)
    expect(resolveInitialDebugMode('?carriage=sleeper&debug=1')).toBe(true)
    useTrainStore.setState({ ready: true, debugMode: false, activeDrawer: 'menu' })
    const menu = () => renderToStaticMarkup(createElement(MenuSheet, { onClose: () => {} }))
    const normal = menu() + renderToStaticMarkup(createElement(ViewPopover, { onClose: () => {} }))
    expect(normal).toContain('aria-label="Window"')
    expect(normal).toContain('aria-label="Exterior"')
    expect(normal).toContain('aria-label="Itinerary"')
    expect(normal).not.toMatch(/Display Clarity|Cruise Speed|Time of Day|Set Weather|Developer/)
    useTrainStore.setState({ debugMode: true })
    expect(menu()).toContain('Display Clarity')
    expect(menu()).toContain('Cruise Speed')
  })

  it('offers the saved ride while its world still loads', () => {
    const render = () => renderToStaticMarkup(createElement(App))
    useTrainStore.getState().setLoadingProgress(46, 'Loading assets', 'ASSET FOUNDRY')
    expect(render()).not.toContain('Start ride')
    useTrainStore.setState({ entryKnown: true })
    expect(useTrainStore.getState().ready).toBe(false)
    expect(render()).toContain('Start ride')
    expect(render()).toContain('aria-label="Choose a station"')
    useTrainStore.setState({ hasSavedRide: true, currentCountry: 'Scotland, UK', currentRegionId: 'britain' })
    expect(render()).toContain('Continue ride')
    expect(render()).toContain('Scotland')
    expect(render()).toContain('Britain')
  })

  it('keeps the top-left streaming loader mounted for fade transitions and toggles visibility', () => {
    const render = () => renderToStaticMarkup(createElement(App))
    useTrainStore.setState({ ready: true, streamingStatus: null })
    const hidden = render()
    expect(hidden).toContain('class="hud-dock-row"')
    expect(hidden).toContain('class="streaming-loader"')
    expect(hidden).toContain('aria-hidden="true"')
    expect(hidden).not.toContain('streaming-loader is-visible')

    useTrainStore.setState({ ready: true, streamingStatus: { active: true, label: 'Loading station' } })
    const visible = render()
    expect(visible).toContain('class="hud-dock-row is-expanded"')
    expect(visible).toContain('class="streaming-loader is-visible"')
    expect(visible).toContain('aria-hidden="false"')
    expect(visible).toContain('Loading station')

    useTrainStore.setState({ ready: true, streamingStatus: null, toastMessage: 'Developer mode enabled' })
    const toast = render()
    expect(toast).toContain('class="hud-dock-row is-expanded"')
    expect(toast).toContain('class="streaming-loader is-suppressed"')
    expect(toast).toContain('data-testid="toast-banner"')
    expect(toast).toContain('Developer mode enabled')
  })

  it('hides Hold and Depart and shows the top-left loader while loading during dwell', () => {
    const renderApp = () => renderToStaticMarkup(createElement(App))
    const renderMenu = () => renderToStaticMarkup(createElement(MenuSheet, { onClose: () => {} }))

    // Dwell + next-leg download active (even when streamingStatus is null)
    useTrainStore.setState({
      ready: true,
      stationPhase: 'dwelling',
      serviceEnded: false,
      activeDrawer: 'menu',
      legLoadingPercent: 42,
      streamingStatus: null
    })
    const legMenu = renderMenu()
    expect(legMenu).not.toContain('Hold at Station')
    expect(legMenu).not.toContain('Depart Station')
    expect(legMenu).not.toContain('42%')
    const legApp = renderApp()
    expect(legApp).toContain('class="streaming-loader is-visible"')
    expect(legApp).toContain('aria-hidden="false"')
    expect(legApp).toContain('Loading 42%')

    // Dwell + station/scenery streaming active
    useTrainStore.setState({
      legLoadingPercent: null,
      streamingStatus: { active: true, label: 'Boston South' }
    })
    const streamMenu = renderMenu()
    expect(streamMenu).not.toContain('Hold at Station')
    expect(streamMenu).not.toContain('Depart Station')
    const streamApp = renderApp()
    expect(streamApp).toContain('class="streaming-loader is-visible"')
    expect(streamApp).toContain('aria-hidden="false"')
    expect(streamApp).toContain('Boston South')

    // Dwell + loaded
    useTrainStore.setState({
      legLoadingPercent: null,
      streamingStatus: null
    })
    const readyMenu = renderMenu()
    expect(readyMenu).toContain('Hold at Station')
    expect(readyMenu).toContain('Depart Station')
    const readyApp = renderApp()
    expect(readyApp).toContain('class="streaming-loader"')
    expect(readyApp).toContain('aria-hidden="true"')
    expect(readyApp).not.toContain('streaming-loader is-visible')
  })
})
