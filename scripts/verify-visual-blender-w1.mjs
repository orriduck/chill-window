import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'

const OUT_DIR =
  process.env.CHILL_VISUAL_OUT_DIR ||
  '/Users/ruyyi/Library/Application Support/orca/chat-scratch/0e86cd12431eb65d87d6553dc78c9e6e/visual-verify-blender-w1'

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
  const port = 4185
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
      { timeout: 30000 }
    )

    const settleFrames = async (ms = 420) => {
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
      await settleFrames(420)
      const outPath = resolve(OUT_DIR, filename)
      await page.screenshot({ path: outPath })
      const diag = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
      shots.push({ filename, label, path: outPath, diag })
      console.log(
        `[SHOT] ${filename} | backend=${diag.backend} models=${diag.loadedModelsCount} blender=${diag.blenderAssetsActive} mode=${diag.cameraMode} theme=${diag.cabinTheme} biome=${diag.biomeId}`
      )
      if (!diag.blenderAssetsActive || diag.loadedModelsCount < 18) {
        throw new Error(
          `Expected all 18 Blender GLBs active, got loadedModelsCount=${diag.loadedModelsCount}, blenderAssetsActive=${diag.blenderAssetsActive}`
        )
      }
    }

    // 1. Close-up Seated Window View showcasing sculpted armchair, fiddle-rail table, pleated brass lamp, curved porcelain teacup, open book, draped curtain & sculpted window frame
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setCabinTheme('orient-walnut')
      e.setCabinState({ lamps: true, stove: true, curtains: false })
      e.setEnabledProps(['gramophone', 'sketchbook', 'blanket', 'fern', 'lantern', 'spyglass'])
      e.jumpToBiome('nordic-alpine', false)
      e.setTimeOfDay(16.55)
      e.setWeather('snow')
      e.setCarriage('lounge', true)
      e.setCameraMode('window', true)
    })
    await captureShot(
      '01-window-blender-cozy.png',
      'Close-up Seated Window View — Sculpted Blender Armchair, Fiddle-Rail Table, Pleated Lamp, Porcelain Tea Service, Draped Curtain & Rounded Frame'
    )

    // 2. Cabin Cutaway (Orient Walnut) showcasing all sculpted furniture, cast-iron parlor stove, arched skylight ribs & cozy props
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setCabinTheme('orient-walnut')
      e.setCabinState({ lamps: true, stove: true, curtains: false })
      e.setEnabledProps(['gramophone', 'sketchbook', 'blanket', 'lantern', 'fern', 'spyglass'])
      e.jumpToBiome('nordic-alpine', false)
      e.setTimeOfDay(16.65)
      e.setWeather('snow')
      e.setCarriage('lounge', true)
      e.setCameraMode('cabin', true)
    })
    await captureShot(
      '02-cabin-cutaway-blender-walnut.png',
      'Cabin Cutaway (Orient Walnut) — Sculpted Furniture, Cast-Iron Parlor Stove & All 6 Cozy Props'
    )

    // 3. Cabin Cutaway (Nordic Birch) verifying live theme material tinting on Blender GLBs
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setCabinTheme('nordic-birch')
      e.setEnabledProps(['gramophone', 'sketchbook', 'blanket', 'lantern', 'fern', 'spyglass'])
      e.setCarriage('lounge', true)
      e.setCameraMode('cabin', true)
    })
    await captureShot(
      '03-cabin-cutaway-blender-birch.png',
      'Cabin Cutaway (Nordic Birch) — Live Theme Tinting Verified on Blender GLBs'
    )

    // 4. Close-up 3/4 Exterior shot of the sculpted Blender Snowpiercer-inspired locomotive prow, recessed windshield, headlamps, V-snowplow, bogies & pantograph
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setCabinTheme('orient-walnut')
      e.jumpToBiome('fjord-coast', false)
      e.setTimeOfDay(15.6)
      e.setWeather('clear')
      e.focusLocomotiveCloseup()
    })
    await captureShot(
      '04-exterior-locomotive-closeup.png',
      'Close-up 3/4 Exterior — Sculpted Blender Locomotive Prow, Recessed Windshield, Headlamps, V-Snowplow, Bogies & Pantograph'
    )

    // 5. Full 4-car Blender express crossing the fjord viaduct
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.jumpToBiome('fjord-coast', true)
      e.setTimeOfDay(15.4)
      e.setWeather('clear')
      e.setCameraMode('exterior', true)
    })
    await captureShot(
      '05-exterior-full-consist-viaduct.png',
      'Full 4-Car Blender Express Crossing the Fjord Masonry Viaduct'
    )

    await browser.close()

    const reportPath = resolve(OUT_DIR, 'visual-report.json')
    writeFileSync(
      reportPath,
      JSON.stringify({ consoleErrors, pageErrors, shots }, null, 2),
      'utf8'
    )

    console.log(`\nWave 1 visual verification saved ${shots.length} PNGs to: ${OUT_DIR}`)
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
