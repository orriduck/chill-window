/**
 * Weather ease probe: a filmstrip of a clear -> mist change and of a Route Atlas station jump
 * (dry Jiayuguan South -> wet Wien) after the curtain lifts, plus fps over 8 s of moving window view.
 *
 *   node scripts/probe-weather-ease.mjs --url http://127.0.0.1:4173/ --label after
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
const URL_BASE = arg('url', 'http://127.0.0.1:4173/')
const LABEL = arg('label', 'probe')
const OUT = resolve(arg('out', '.verify/weather-ease'))
const TIMES = [0, 1, 2.5, 5, 7.5, 10]
const NOW_MS = Date.parse('2026-12-18T12:00:00Z')
const climate = (weather) => ({ localSolarTime: 13, weather, wetness: 0.2, snowCover: 0, freezeClock: true, nowMs: NOW_MS })

mkdirSync(OUT, { recursive: true })
const { browser, context } = await launchWebGpuBrowser({ width: 1280, height: 800, dpr: 1, extraArgs: ['--mute-audio'] })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(`${URL_BASE}?debug=1`)
await waitForEngine(page, 120000)
await waitFrames(page, 30)

const capture = () => page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())
const windowView = () =>
  page.evaluate(() => {
    const api = window.__CHILL_WINDOW_ENGINE__
    api.setCameraMode('window', true)
    api.setWindowLookForTest(-90, -2)
  })

async function filmstrip(prefix) {
  const t0 = Date.now()
  const tiles = []
  for (const t of TIMES) {
    const wait = t0 + t * 1000 - Date.now()
    if (wait > 0) await page.waitForTimeout(wait)
    tiles.push(await capture())
  }
  return { tiles, labels: TIMES.map((t) => `${LABEL} ${prefix} +${t}s`) }
}

await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.jumpToStationApproach(2))
await page.evaluate((c) => window.__CHILL_WINDOW_ENGINE__.setClimateForTest(c), climate('clear'))
await windowView()
await page.waitForTimeout(6000)
await page.evaluate((c) => window.__CHILL_WINDOW_ENGINE__.setClimateForTest(c, true), climate('mist'))
const weatherRow = await filmstrip('clear->mist')

await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.jumpToStationApproach(47))
await page.evaluate((c) => window.__CHILL_WINDOW_ENGINE__.setClimateForTest(c), climate('clear'))
await windowView()
await page.waitForTimeout(6000)
await page.click('button[aria-label="Route Atlas"]')
await page.locator('.atlas-row', { hasText: 'Wien Hauptbahnhof' }).first().click()
await page.waitForSelector('.loading-screen', { timeout: 10000 })
await page.waitForSelector('.loading-screen.is-revealing', { timeout: 60000 })
await windowView()
const jumpRow = await filmstrip('jump->Wien')

await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.takeFrameSamplesForTest())
await page.waitForTimeout(8000)
const samples = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.takeFrameSamplesForTest())
const deltas = samples.map((s) => s.frameDeltaMs).filter((d) => d > 0)
const mean = deltas.reduce((a, b) => a + b, 0) / Math.max(1, deltas.length)
const sorted = [...deltas].sort((a, b) => a - b)
const perf = {
  frames: deltas.length,
  fps: Math.round((1000 / mean) * 10) / 10,
  p95Ms: Math.round(sorted[Math.floor(sorted.length * 0.95)] * 10) / 10,
  maxMs: Math.round(sorted[sorted.length - 1] * 10) / 10
}
console.log(`[weather-ease] ${LABEL} perf`, JSON.stringify(perf))

for (const [name, row] of [['weather', weatherRow], ['jump', jumpRow]]) {
  const webp = await compose(page, row.tiles, { width: 1800, labels: row.labels, quality: 0.8 })
  writeFileSync(resolve(OUT, `${LABEL}-${name}.webp`), Buffer.from(webp))
}
writeFileSync(resolve(OUT, `${LABEL}.json`), JSON.stringify({ label: LABEL, perf, errors }, null, 2))
console.log(`[weather-ease] errors ${errors.length}`, errors.slice(0, 5))
await page.close()
await browser.close()
