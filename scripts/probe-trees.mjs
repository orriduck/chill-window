/**
 * Tree multi-view probe: window, exterior chase, ground beside a tree and a high wide view, at 13:00 and night,
 * in the Alps, the Maine snow coast and the Danube. Writes one grid per run plus fps and draw-call numbers.
 *
 *   node scripts/probe-trees.mjs --url http://127.0.0.1:5173/ --query treejs=1 --label after
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, waitForEngine, waitFrames } from './lib/browser.mjs'
import { compose } from './lib/scoreShared.mjs'

const args = process.argv.slice(2)
const arg = (k, d) => {
  const i = args.indexOf(`--${k}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : d
}
const URL_BASE = arg('url', 'http://127.0.0.1:5173/')
const QUERY = arg('query', '')
const LABEL = arg('label', 'probe')
const OUT = resolve(arg('out', '.verify/trees'))
const REGIONS = arg('regions', 'alps,maine,danube').split(',')
const HOURS = arg('hours', '13,22.5').split(',').map(Number)
const VIEWS = arg('views', 'window,chase,ground,high').split(',')
const PERF_SEC = Number(arg('perf', '8'))

const STATIONS = { alps: 2, maine: 164, danube: 5 }
const SNOW = { alps: 0.35, maine: 0.9, danube: 0 }
const NOW_MS = Date.parse('2026-12-18T12:00:00Z')

const VIEW_SETUPS = {
  window: (api) => {
    api.setCameraMode('window', true)
    api.setWindowLookForTest(-90, -2)
  },
  chase: (api) => api.setExteriorZoomForTest({ distanceM: 45, elevationDeg: 14, azimuthDeg: 160, targetAlongTrainM: -20 }),
  ground: (api) => api.setExteriorZoomForTest({ distanceM: 10, ground: { leftM: 24, eyeM: 1.7, headingRelDeg: 60, pitchDeg: 6 } }),
  high: (api) => api.setExteriorZoomForTest({ distanceM: 520, elevationDeg: 32, azimuthDeg: 70, fov: 50 }),
  horizonL: (api) => api.setExteriorZoomForTest({ distanceM: 10, fov: 50, ground: { leftM: 6, eyeM: 4, headingRelDeg: -90, pitchDeg: 3 } }),
  horizonR: (api) => api.setExteriorZoomForTest({ distanceM: 10, fov: 50, ground: { leftM: -6, eyeM: 4, headingRelDeg: 90, pitchDeg: 3 } })
}

mkdirSync(OUT, { recursive: true })
const { browser, context } = await launchWebGpuBrowser({ width: 1280, height: 800, dpr: 1.5, extraArgs: ['--mute-audio'] })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`.slice(0, 300))
})
const url = `${URL_BASE}?debug=1${QUERY ? `&${QUERY}` : ''}`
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
  const r = (report.regions[region] = {})
  for (const hour of HOURS) {
    await page.evaluate(
      ({ h, snow, now }) => window.__CHILL_WINDOW_ENGINE__.setClimateForTest({ localSolarTime: h, weather: 'clear', wetness: 0, snowCover: snow, freezeClock: true, nowMs: now }),
      { h: hour, snow: SNOW[region], now: NOW_MS }
    )
    for (const view of VIEWS) {
      await page.evaluate(`(${VIEW_SETUPS[view].toString()})(window.__CHILL_WINDOW_ENGINE__)`)
      await waitFrames(page, 40)
      const img = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())
      if (img) {
        writeFileSync(resolve(OUT, `${LABEL}-${region}-${hour}-${view}.${img.startsWith('data:image/png') ? 'png' : 'jpg'}`), Buffer.from(img.split(',')[1], 'base64'))
        tiles.push(img)
        labels.push(`${region} ${hour}h ${view}`)
      }
    }
  }
  await page.evaluate(
    ({ snow, now }) => window.__CHILL_WINDOW_ENGINE__.setClimateForTest({ localSolarTime: 13, weather: 'clear', wetness: 0, snowCover: snow, freezeClock: true, nowMs: now }),
    { snow: SNOW[region], now: NOW_MS }
  )
  await page.evaluate(() => {
    const api = window.__CHILL_WINDOW_ENGINE__
    api.setCameraMode('window', true)
    api.setFreezeForTest({ motion: false })
    api.resetPerfProfile()
  })
  await page.waitForTimeout(PERF_SEC * 1000)
  const perf = await page.evaluate(() => {
    const api = window.__CHILL_WINDOW_ENGINE__
    const p = api.getPerfProfile()
    const d = api.getVisualDiagnostics()
    return { realFps: p.realFps, frame: p.phases.frameDeltaMs, drawCalls: d.drawCalls ?? null, biome: d.biomeId, snow: d.snowCover }
  })
  r.perf = perf
  console.log(`[trees] ${region}`, JSON.stringify(perf))
}

const rows = []
const perRow = VIEWS.length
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
  return c.toDataURL('image/jpeg', 0.82).split(',')[1]
}, rows.map((r) => Buffer.from(r).toString('base64')))
const gridPath = resolve(OUT, `${LABEL}-grid.jpg`)
writeFileSync(gridPath, Buffer.from(grid, 'base64'))
writeFileSync(resolve(OUT, `${LABEL}.json`), JSON.stringify(report, null, 2))
console.log(`[trees] grid ${gridPath}`)
console.log(`[trees] errors ${errors.length}`, errors.slice(0, 8))
await page.close()
await browser.close()
