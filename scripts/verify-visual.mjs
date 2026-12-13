import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'

const OUT_DIR =
  process.env.CHILL_VISUAL_OUT_DIR ||
  '/Users/ruyyi/Library/Application Support/orca/chat-scratch/0e86cd12431eb65d87d6553dc78c9e6e/visual-verify-phase3'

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
  const port = 4183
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

    const settleFrames = async (ms = 460) => {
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
      await settleFrames(460)
      const outPath = resolve(OUT_DIR, filename)
      await page.screenshot({ path: outPath })
      const diag = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
      shots.push({ filename, label, path: outPath, diag })
      console.log(
        `[SHOT] ${filename} | backend=${diag.backend} mode=${diag.cameraMode} theme=${diag.cabinTheme} biome=${diag.biomeId} phase=${diag.stationPhase} speed=${diag.speedKmh}km/h`
      )
    }

    // 1. Seated Window View — Orient Walnut cozy frame, curtain, brass lamp, steaming tea & Alpine Golden Hour
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setCabinTheme('orient-walnut')
      e.setEnabledProps(['gramophone', 'sketchbook', 'blanket', 'fern'])
      e.jumpToBiome('nordic-alpine', false)
      e.setTimeOfDay(16.65)
      e.setWeather('snow')
      e.setCarriage('lounge', true)
      e.setCameraMode('window', true)
    })
    await captureShot(
      '01-window-cozy-frame.png',
      'Cozy Window Seat — Walnut Frame, Curtain, Lamp, Steaming Tea & Alpine Pass'
    )

    // 2. Cabin Cutaway in Nordic Birch theme with all 6 cozy props enabled & zero catenary pole occlusion
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setCabinTheme('nordic-birch')
      e.setEnabledProps(['gramophone', 'sketchbook', 'blanket', 'lantern', 'fern', 'spyglass'])
      e.jumpToBiome('nordic-alpine', false)
      e.setTimeOfDay(16.75)
      e.setWeather('snow')
      e.setCarriage('lounge', true)
      e.setCameraMode('cabin', true)
    })
    await captureShot(
      '02-cabin-cutaway-birch-props.png',
      'Cabin Cutaway — Nordic Birch Theme, All 6 Cozy Props & Zero Pole Occlusion'
    )

    // 3. Exterior Chase of sculpted Snowpiercer-style 4-car train on masonry viaduct over Beer-Lambert fjord + lighthouse
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setCabinTheme('orient-walnut')
      e.jumpToBiome('fjord-coast', true)
      e.setTimeOfDay(15.4)
      e.setWeather('clear')
      e.setCameraMode('exterior', true)
    })
    await captureShot(
      '03-exterior-fjord-viaduct.png',
      'Exterior Chase — Fjord Masonry Viaduct & Headland Lighthouse'
    )

    // 4. Cinematic 3/4 Platform Diorama at Nordlys Glacier verifying fixed station house porch & unobstructed windows
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.jumpToStationDwell(1)
      e.setTimeOfDay(17.1)
      e.setWeather('snow')
      e.setCameraMode('platform', true)
    })
    await captureShot(
      '04-station-dwell-diorama.png',
      'Station Dwell Diorama — Nordlys Glacier Platform & Fixed Station House Facade'
    )

    // 5. Lantern Mountain Town — flashing railway level crossing, lowered striped gates & glowing hillside village at dusk
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.jumpToS(3 * 2400 + 1904)
      e.setTimeOfDay(18.5)
      e.setWeather('snow')
      e.setCameraMode('exterior', true)
    })
    await captureShot(
      '05-lantern-town-tunnel-crossing.png',
      'Lantern Mountain Town — Flashing Level Crossing & Glowing Hillside Village'
    )

    // 6. Autumn Maple & Pine Valley — riveted steel truss bridge & crimson/gold maple foliage
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.jumpToBiome('autumn-valley', true)
      e.setTimeOfDay(16.15)
      e.setWeather('clear')
      e.setCameraMode('exterior', true)
    })
    await captureShot(
      '06-autumn-truss-bridge.png',
      'Autumn Maple Valley — Steel Truss Bridge & Vibrant Autumn Foliage'
    )

    // 7. Night + Snow in Aurora Tundra — seamless 3D multi-band northern aurora ribbons (zero azimuthal seam!)
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.jumpToBiome('aurora-tundra', true)
      e.setTimeOfDay(22.7)
      e.setWeather('snow')
      e.setCameraMode('exterior', true)
    })
    await captureShot(
      '07-night-aurora-tundra.png',
      'Aurora Tundra Night — Sculpted Express Beneath Seamless 3D Northern Lights'
    )

    // 8. Minimal Nordic Route Atlas frosted modal open cleanly over the live twilight scene
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.jumpToBiome('nordic-alpine', true)
      e.setTimeOfDay(17.4)
      e.setWeather('snow')
      e.setCameraMode('exterior', true)
      e.setActiveDrawer('route')
    })
    await captureShot(
      '08-route-atlas-modal.png',
      'Minimal Nordic Route Atlas — Frosted Glass 5-Biome Loop Modal Over Live World'
    )

    await browser.close()

    const reportPath = resolve(OUT_DIR, 'visual-report.json')
    writeFileSync(
      reportPath,
      JSON.stringify({ consoleErrors, pageErrors, shots }, null, 2),
      'utf8'
    )

    console.log(`\nVisual verification saved ${shots.length} PNGs to: ${OUT_DIR}`)
    console.log(`Console errors: ${consoleErrors.length}, Page errors: ${pageErrors.length}`)
    if (consoleErrors.length > 0) console.error('Console errors:', consoleErrors)
    if (pageErrors.length > 0) console.error('Page errors:', pageErrors)
    if (consoleErrors.length > 0 || pageErrors.length > 0) process.exitCode = 1
  } finally {
    server.kill('SIGTERM')
  }
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
