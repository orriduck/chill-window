import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'

const OUT_DIR =
  process.env.CHILL_VISUAL_OUT_DIR ||
  '/Users/ruyyi/Library/Application Support/orca/chat-scratch/0e86cd12431eb65d87d6553dc78c9e6e/visual-verify'

mkdirSync(OUT_DIR, { recursive: true })

function findChromeExecutable() {
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Users/ruyyi/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    '/Users/ruyyi/Library/Caches/ms-playwright/chromium-1255/chrome-mac/Chromium.app/Contents/MacOS/Chromium'
  ]
  for (const p of candidates) {
    if (existsSync(p)) return p
  }
  return undefined
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`Preview server did not become ready at ${url}`)
}

async function run() {
  const port = 4179
  const url = `http://127.0.0.1:${port}/`
  const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--host', '127.0.0.1'], {
    stdio: ['ignore', 'pipe', 'pipe']
  })

  const consoleErrors = []
  const pageErrors = []

  try {
    await waitForServer(url)

    const executablePath = findChromeExecutable()
    const browser = await chromium.launch({
      headless: true,
      executablePath,
      args: [
        '--enable-unsafe-webgpu',
        '--enable-features=Vulkan,UseSkiaRenderer',
        '--use-gl=angle',
        '--use-angle=metal',
        '--ignore-gpu-blocklist',
        '--window-size=1280,800'
      ]
    })

    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1
    })
    const page = await context.newPage()

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text())
      }
    })
    page.on('pageerror', (err) => {
      pageErrors.push(err.message || String(err))
    })

    await page.goto(url, { waitUntil: 'networkidle' })
    await page.waitForFunction(
      () => Boolean(window.__CHILL_WINDOW_ENGINE__ && document.querySelector('.hud-shell')),
      null,
      { timeout: 25000 }
    )

    const settleFrames = async (ms = 600) => {
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))
          )
      )
      await page.waitForTimeout(ms)
    }

    const shots = []
    const captureShot = async (filename, label) => {
      await settleFrames(450)
      const outPath = resolve(OUT_DIR, filename)
      await page.screenshot({ path: outPath })
      const diag = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
      shots.push({ filename, label, path: outPath, diag })
      console.log(
        `[SHOT] ${filename} | backend=${diag.backend} mode=${diag.cameraMode} biome=${diag.biomeId} phase=${diag.stationPhase} speed=${diag.speedKmh}km/h chunks=${diag.activeChunks}`
      )
    }

    // 1. Seated Window View in Alpine Golden Hour + Snow
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.jumpToBiome('nordic-alpine', false)
      e.setTimeOfDay(16.67)
      e.setWeather('snow')
      e.setCarriage('lounge', true)
      e.setCameraMode('window', true)
    })
    await captureShot('01-window-alpine-golden.png', 'Seated Window View — Alpine Golden Hour')

    // 2. Cabin Cutaway Interior revealing full warm Panorama Lounge + moving alpine scenery
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setTimeOfDay(16.9)
      e.setWeather('snow')
      e.setCarriage('lounge', true)
      e.setCameraMode('cabin', true)
    })
    await captureShot('02-cabin-cutaway-interior.png', 'Cabin Cutaway Interior — Panorama Lounge')

    // 3. Exterior Chase View showing full 4-car articulated train on curved Fjord Viaduct with 360° scenery
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.jumpToBiome('fjord-coast', true)
      e.setTimeOfDay(15.2)
      e.setWeather('clear')
      e.setCameraMode('exterior', true)
    })
    await captureShot('03-exterior-viaduct-fjord.png', 'Exterior Chase — 4-Car Train on Fjord Viaduct')

    // 4. Station Dwell at Nordlys Glacier (Platform angle showing train aligned to canopy, lamps, clock & hillside village)
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.jumpToStationDwell(1)
      e.setTimeOfDay(17.15)
      e.setWeather('snow')
      e.setCameraMode('platform', true)
    })
    await captureShot('04-station-dwell-nordlys.png', 'Station Dwell — Nordlys Glacier Platform & Village')

    // 5. Night + Snow Atmosphere showing warm glowing train windows, headlamps & Nordic aurora
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.jumpToBiome('nordic-alpine', true)
      e.setTimeOfDay(22.6)
      e.setWeather('snow')
      e.setCameraMode('exterior', true)
    })
    await captureShot('05-night-snow-atmosphere.png', 'Night + Snow — Glowing Train & Nordic Aurora')

    await browser.close()

    const reportPath = resolve(OUT_DIR, 'visual-report.json')
    writeFileSync(
      reportPath,
      JSON.stringify({ consoleErrors, pageErrors, shots }, null, 2),
      'utf8'
    )

    console.log(`\nVisual verification saved ${shots.length} PNGs to: ${OUT_DIR}`)
    console.log(`Console errors: ${consoleErrors.length}, Page errors: ${pageErrors.length}`)
    if (consoleErrors.length > 0) {
      console.error('Console errors:', consoleErrors)
    }
    if (pageErrors.length > 0) {
      console.error('Page errors:', pageErrors)
    }
    if (consoleErrors.length > 0 || pageErrors.length > 0) {
      process.exitCode = 1
    }
  } finally {
    server.kill('SIGTERM')
  }
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
