/**
 * Far-field probe: the fixed far exterior view (key 2) plus window and chase views, at 13:00 and night, in the Alps,
 * the Maine snow coast and the Danube. Writes one grid and fps / draw-call numbers of moving runs per view.
 *
 *   node scripts/probe-far-camera.mjs --label after [--views exterior,exteriorNoHorizon,window,chase] [--perf-views exterior,window]
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'
import { compose } from './lib/scoreShared.mjs'

const args = process.argv.slice(2)
const arg = (k, d) => {
  const i = args.indexOf(`--${k}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : d
}
const LABEL = arg('label', 'probe')
const OUT = resolve(arg('out', '.verify/far-camera'))
const REGIONS = arg('regions', 'alps,maine,danube').split(',')
const HOURS = arg('hours', '13,22.5').split(',').map(Number)
const VIEWS = arg('views', 'exterior').split(',')
const PERF_VIEWS = arg('perf-views', 'exterior,window').split(',').filter(Boolean)
const PERF_SEC = Number(arg('perf', '8'))

const STATIONS = { alps: 2, maine: 164, danube: 5 }
const SNOW = { alps: 0.35, maine: 0.9, danube: 0 }
const NOW_MS = Date.parse('2026-12-18T12:00:00Z')

const VIEW_SETUPS = {
  exterior: (api) => {
    api.setLandscapeIsolationForTest(null)
    api.setDebugIsolation({ valleyMist: true, forest: true })
    api.setCameraMode('exterior', true)
  },
  exteriorNoHorizon: (api) => {
    api.setDebugIsolation({ valleyMist: true, forest: true })
    api.setCameraMode('exterior', true)
    api.setLandscapeIsolationForTest('noHorizon')
  },
  window: (api) => {
    api.setLandscapeIsolationForTest(null)
    api.setDebugIsolation({ valleyMist: true, forest: true })
    api.setCameraMode('window', true)
    api.setWindowLookForTest(-90, -2)
  },
  side: (api) => {
    api.setLandscapeIsolationForTest(null)
    api.setDebugIsolation({ valleyMist: true, forest: true })
    api.setExteriorZoomForTest({ distanceM: 10, fov: 50, ground: { leftM: 6 * (window.__FAR_SIDE__ ?? 1), eyeM: 4, headingRelDeg: -90 * (window.__FAR_SIDE__ ?? 1), pitchDeg: 2 } })
  },
  sideNoHorizon: (api) => {
    api.setExteriorZoomForTest({ distanceM: 10, fov: 50, ground: { leftM: 6 * (window.__FAR_SIDE__ ?? 1), eyeM: 4, headingRelDeg: -90 * (window.__FAR_SIDE__ ?? 1), pitchDeg: 2 } })
    api.setLandscapeIsolationForTest('noHorizon')
  },
  sideTerrainOnly: (api) => {
    api.setExteriorZoomForTest({ distanceM: 10, fov: 50, ground: { leftM: 6 * (window.__FAR_SIDE__ ?? 1), eyeM: 4, headingRelDeg: -90 * (window.__FAR_SIDE__ ?? 1), pitchDeg: 2 } })
    api.setLandscapeIsolationForTest('noHorizon')
    api.setDebugIsolation({ valleyMist: false, forest: false })
  },
  chase: (api) => {
    api.setLandscapeIsolationForTest(null)
    api.setDebugIsolation({ valleyMist: true, forest: true })
    api.setExteriorZoomForTest({ distanceM: 45, elevationDeg: 14, azimuthDeg: 160, targetAlongTrainM: -20 })
  }
}

mkdirSync(OUT, { recursive: true })
const preview = arg('url', '') ? null : await startPreview(Number(arg('port', '4719')))
const URL_BASE = arg('url', preview?.url ?? '')
const { browser, context } = await launchWebGpuBrowser({ width: 1280, height: 800, dpr: 1.5, extraArgs: ['--mute-audio'] })
try {
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${m.type()}: ${m.text()}`.slice(0, 300))
  })
  const url = `${URL_BASE}${URL_BASE.includes('?') ? '&' : '?'}debug=1`
  await page.goto(url)
  await waitForEngine(page, 120000)
  await waitFrames(page, 30)

  const report = { url, label: LABEL, regions: {}, errors }
  const tiles = []
  const labels = []
  for (const region of REGIONS) {
    await page.evaluate((i) => window.__CHILL_WINDOW_ENGINE__.jumpToStationApproach(i), STATIONS[region])
    await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setFreezeForTest({ motion: true }))
    await page.waitForTimeout(6000)
    await waitFrames(page, 60)
    const r = (report.regions[region] = { perf: {} })
    await page.evaluate((side) => (window.__FAR_SIDE__ = side), region === 'alps' ? -1 : 1)
    for (const hour of HOURS) {
      await page.evaluate(
        ({ h, snow, now }) => window.__CHILL_WINDOW_ENGINE__.setClimateForTest({ localSolarTime: h, weather: 'clear', wetness: 0, snowCover: snow, freezeClock: true, nowMs: now }),
        { h: hour, snow: SNOW[region], now: NOW_MS }
      )
      for (const view of VIEWS) {
        await page.evaluate(`(${VIEW_SETUPS[view].toString()})(window.__CHILL_WINDOW_ENGINE__)`)
        await waitFrames(page, 50)
        const img = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())
        if (img) {
          writeFileSync(resolve(OUT, `${LABEL}-${region}-${hour}-${view}.${img.startsWith('data:image/png') ? 'png' : 'jpg'}`), Buffer.from(img.split(',')[1], 'base64'))
          tiles.push(img)
          labels.push(`${LABEL} ${region} ${hour}h ${view}`)
        }
      }
    }
    await page.evaluate(
      ({ snow, now }) => window.__CHILL_WINDOW_ENGINE__.setClimateForTest({ localSolarTime: 13, weather: 'clear', wetness: 0, snowCover: snow, freezeClock: true, nowMs: now }),
      { snow: SNOW[region], now: NOW_MS }
    )
    for (const view of PERF_VIEWS) {
      await page.evaluate(`(${VIEW_SETUPS[view].toString()})(window.__CHILL_WINDOW_ENGINE__)`)
      await page.evaluate(() => {
        const api = window.__CHILL_WINDOW_ENGINE__
        api.setFreezeForTest({ motion: false })
        api.resetPerfProfile()
      })
      const calls = []
      for (let t = 0; t < PERF_SEC; t++) {
        await page.waitForTimeout(1000)
        calls.push(await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics().drawCalls ?? 0))
      }
      const perf = await page.evaluate(() => {
        const p = window.__CHILL_WINDOW_ENGINE__.getPerfProfile()
        return { realFps: p.realFps, frame: p.phases.frameDeltaMs }
      })
      r.perf[view] = { ...perf, drawCallsMax: Math.max(...calls), drawCallsMean: Math.round(calls.reduce((a, b) => a + b, 0) / calls.length) }
      console.log(`[far] ${LABEL} ${region} ${view}`, JSON.stringify(r.perf[view]))
    }
    await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setLandscapeIsolationForTest(null))
  }

  const rows = []
  const perRow = VIEWS.length * HOURS.length
  for (let i = 0; i < tiles.length; i += perRow) {
    rows.push(await compose(page, tiles.slice(i, i + perRow), { width: 1600, labels: labels.slice(i, i + perRow), quality: 0.8 }))
  }
  const grid = await page.evaluate(async (rowsB64) => {
    const imgs = await Promise.all(
      rowsB64.map(
        (b) =>
          new Promise((res) => {
            const i = new Image()
            i.onload = () => res(i)
            i.src = `data:image/webp;base64,${b}`
          })
      )
    )
    const c = document.createElement('canvas')
    c.width = imgs[0].width
    c.height = imgs.reduce((h, i) => h + i.height, 0)
    const ctx = c.getContext('2d')
    let y = 0
    for (const i of imgs) {
      ctx.drawImage(i, 0, y)
      y += i.height
    }
    return c.toDataURL('image/jpeg', 0.8).split(',')[1]
  }, rows.map((r) => Buffer.from(r).toString('base64')))
  const gridPath = resolve(OUT, `${LABEL}-grid.jpg`)
  writeFileSync(gridPath, Buffer.from(grid, 'base64'))
  writeFileSync(resolve(OUT, `${LABEL}.json`), JSON.stringify(report, null, 2))
  console.log(`[far] grid ${gridPath}`)
  console.log(`[far] errors ${errors.length}`, errors.slice(0, 8))
} finally {
  await browser.close()
  preview?.stop()
}
