import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
// @ts-expect-error The script has no types.
import { findChromeExecutable } from '../../../scripts/lib/browser.mjs'
import { useTrainStore } from '../../store/trainStore'
import { App } from '../../ui/App'

const css = ['tokens', 'base', 'hud', 'overlays'].map((name) => readFileSync(`src/styles/${name}.css`, 'utf8')).join('\n')
const station = { request: 1, stationName: 'Providence', stage: 'Preparing station' }
const states = {
  start: { entryKnown: true, jumpLoading: null },
  preparing: { entryKnown: true, jumpLoading: { ...station, progress: 49 } },
  ready: { entryKnown: true, jumpLoading: { ...station, progress: 100 } }
}

it('keeps the start bar at the bottom of the picture in every state and window', async () => {
  const browser = await chromium.launch({ headless: true, executablePath: findChromeExecutable() })
  const wrong: string[] = []
  try {
    const page = await browser.newPage()
    for (const [state, values] of Object.entries(states)) for (const debugMode of [false, true]) {
      Object.assign(useTrainStore.getInitialState(), values, { debugMode })
      await page.setContent(`<style>${css}</style><div id="root">${renderToStaticMarkup(createElement(App))}</div>`)
      for (const [width, height] of [[2176, 1346], [1280, 720], [390, 844]]) {
        await page.setViewportSize({ width, height })
        const below = await page.locator('.loading-screen .departure-anchor').evaluate((bar) => innerHeight - bar.getBoundingClientRect().bottom)
        if (below < 0 || below > 60) wrong.push(`${state}, debug ${debugMode}, ${width}x${height}: ${Math.round(below)} px above the lower edge`)
      }
    }
  } finally {
    await browser.close()
  }
  expect(wrong).toEqual([])
}, 30_000)
