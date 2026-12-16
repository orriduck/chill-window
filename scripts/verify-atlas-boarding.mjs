/**
 * Click-to-board check: opens the Global Rail Atlas, clicks a station dot (or a timetable row with `row:<id>`), and confirms the train docks
 * at that platform with the HUD naming it, region assets loaded, no errors and a steady frame rate.
 *
 *   npm run build && node scripts/verify-atlas-boarding.mjs [--station <id>|row:<id>]... [--out-dir <dir>]
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'

const DEFAULT_STATIONS = ['wien-hbf', 'suzhou-north', 'new-york-penn', 'row:nanjing-south']
const REGION_TIMEOUT_MS = 30000
const PERF_FRAMES = 135
const MIN_FPS = 40

function parseArgs(argv) {
  const opts = { stations: [], outDir: resolve('.verify/atlas-boarding'), port: 4193 }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--station' && argv[i + 1]) opts.stations.push(argv[++i])
    else if (argv[i] === '--out-dir' && argv[i + 1]) opts.outDir = resolve(argv[++i])
    else if (argv[i] === '--port' && argv[i + 1]) opts.port = Number(argv[++i]) || opts.port
  }
  if (!opts.stations.length) opts.stations = DEFAULT_STATIONS
  return opts
}

async function boardViaAtlas(page, target) {
  const viaRow = target.startsWith('row:')
  const stationId = viaRow ? target.slice(4) : target
  await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setActiveDrawer('route'))
  const holder = viaRow
    ? page.locator(`[data-station-row="${stationId}"]`)
    : page.locator(`.atlas-world-svg g[data-station-id="${stationId}"]`)
  await holder.waitFor({ state: 'attached', timeout: 10000 })
  const label = await holder.getAttribute('aria-label')
  if (viaRow) {
    await holder.click({ timeout: 10000 })
  } else {
    const box = await holder.locator('.atlas-station-dot').boundingBox()
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  }
  await page.waitForSelector('.atlas-backdrop', { state: 'detached', timeout: 10000 })
  return label.replace(/^Board at /, '')
}

async function waitRegionReady(page) {
  const t0 = Date.now()
  for (;;) {
    const stats = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics().region)
    const a = stats?.assets
    const ready = a && a.pendingUrls === 0 && a.wantedRegions.every((r) => a.readyRegions.includes(r))
    if (ready) return { ms: Date.now() - t0, dominant: stats.dominant, wanted: a.wantedRegions, failed: a.failedUrls }
    if (Date.now() - t0 > REGION_TIMEOUT_MS) return { ms: Date.now() - t0, dominant: stats?.dominant ?? null, wanted: a?.wantedRegions ?? [], failed: a?.failedUrls ?? [], timedOut: true }
    await waitFrames(page, 10)
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  mkdirSync(opts.outDir, { recursive: true })
  const preview = await startPreview(opts.port)
  const { browser, context } = await launchWebGpuBrowser({ width: 1280, height: 800, dpr: 1 })
  const errors = []
  const results = []
  try {
    const page = await context.newPage()
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console: ${msg.text()}`)
    })
    await page.goto(preview.url)
    await waitForEngine(page, 90000)
    await waitFrames(page, 60)

    for (const stationId of opts.stations) {
      const expectedName = await boardViaAtlas(page, stationId)
      const region = await waitRegionReady(page)
      await waitFrames(page, 45)
      await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.resetPerfProfile())
      await waitFrames(page, PERF_FRAMES)
      const state = await page.evaluate(() => {
        const e = window.__CHILL_WINDOW_ENGINE__
        const p = e.getPerfProfile()
        const d = e.getVisualDiagnostics()
        return {
          hudStation: document.querySelector('.station-whisper-name')?.textContent ?? null,
          hudPlace: document.querySelector('[data-testid="place-panel"]')?.getAttribute('aria-label') ?? null,
          loadingVisible: Boolean(document.querySelector('.loading-screen')),
          fps: p.realFps,
          p95Ms: p.phases.frameDeltaMs.p95,
          drawCallsMax: p.phases.drawCalls.max,
          store: {
            phase: d.stationPhase,
            biomeName: d.biomeName,
            nextStationName: d.nextStationName,
            audioMuted: d.audioMuted,
            weather: d.weather
          }
        }
      })
      await page.screenshot({ path: resolve(opts.outDir, `${stationId.replace(':', '-')}-window.png`) })
      await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setCameraMode('platform', true))
      await waitFrames(page, 30)
      await page.screenshot({ path: resolve(opts.outDir, `${stationId.replace(':', '-')}-platform.png`) })
      await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setCameraMode('window', true))
      await waitFrames(page, 10)
      results.push({ stationId, expectedName, region, ...state })
      console.log(JSON.stringify(results[results.length - 1]))
    }
  } finally {
    await browser.close()
    preview.stop()
  }
  writeFileSync(resolve(opts.outDir, 'report.json'), JSON.stringify({ results, errors }, null, 2))
  const failures = []
  for (const r of results) {
    if (r.region.timedOut) failures.push(`${r.stationId}: region assets not ready`)
    if (r.region.failed.length) failures.push(`${r.stationId}: failed assets ${r.region.failed.join(', ')}`)
    if (r.hudStation !== r.expectedName) failures.push(`${r.stationId}: HUD shows ${r.hudStation}, expected ${r.expectedName}`)
    if (r.loadingVisible) failures.push(`${r.stationId}: loading screen visible`)
    if (r.store && r.store.phase !== 'dwelling') failures.push(`${r.stationId}: phase ${r.store.phase}`)
    if (r.store && !r.store.audioMuted) failures.push(`${r.stationId}: audio unmuted`)
    if (r.fps < MIN_FPS) failures.push(`${r.stationId}: ${r.fps} fps`)
    if (r.drawCallsMax > 220) failures.push(`${r.stationId}: ${r.drawCallsMax} draw calls`)
  }
  if (errors.length) failures.push(...errors)
  console.log(failures.length ? `FAIL\n${failures.join('\n')}` : 'PASS')
  process.exit(failures.length ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
