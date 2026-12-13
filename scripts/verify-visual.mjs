import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'

const OUT_DIR =
  process.env.CHILL_VISUAL_OUT_DIR ||
  '/Users/ruyyi/Library/Application Support/orca/chat-scratch/0e86cd12431eb65d87d6553dc78c9e6e/visual-verify-final'

const MAX_DRAW_CALLS = 220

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
      { timeout: 35000 }
    )

    const settleAndSampleTiming = async () => {
      return await page.evaluate(
        () =>
          new Promise((resolveTiming) => {
            const deltas = []
            let prev = performance.now()
            let count = 0
            const warmup = 6
            const targetSamples = 24

            function step(now) {
              const dt = now - prev
              prev = now
              count++
              if (count > warmup) {
                deltas.push(dt)
              }
              if (deltas.length >= targetSamples) {
                const sorted = [...deltas].sort((a, b) => a - b)
                const avgFrameMs = deltas.reduce((s, v) => s + v, 0) / deltas.length
                const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))
                const p95FrameMs = sorted[p95Idx]
                const estimatedFps = avgFrameMs > 0 ? 1000 / avgFrameMs : 0
                resolveTiming({
                  samples: deltas.length,
                  avgFrameMs: Math.round(avgFrameMs * 100) / 100,
                  p95FrameMs: Math.round(p95FrameMs * 100) / 100,
                  estimatedFps: Math.round(estimatedFps * 10) / 10
                })
                return
              }
              requestAnimationFrame(step)
            }
            requestAnimationFrame(step)
          })
      )
    }

    const shots = []
    const assertionFailures = []

    const captureShot = async (filename, label) => {
      const timing = await settleAndSampleTiming()
      const outPath = resolve(OUT_DIR, filename)
      await page.screenshot({ path: outPath })
      const pngBytes = statSync(outPath).size
      const diag = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
      const forestTotal =
        (diag.forestInstances?.near ?? 0) +
        (diag.forestInstances?.mid ?? 0) +
        (diag.forestInstances?.far ?? 0)

      shots.push({ filename, label, path: outPath, pngBytes, timing, diag })

      console.log(
        `[SHOT] ${filename} | ${diag.backend} | draws=${diag.drawCalls} tris=${diag.triangles} | ` +
          `avg=${timing.avgFrameMs}ms p95=${timing.p95FrameMs}ms (${timing.estimatedFps}fps) | ` +
          `forest=${diag.forestInstances?.near}/${diag.forestInstances?.mid}/${diag.forestInstances?.far} ` +
          `grass=${diag.groundCoverInstances} ao=${diag.contactAoInstances} models=${diag.loadedModelsCount}`
      )

      if (pngBytes < 18000) {
        assertionFailures.push(`${filename}: suspiciously small/blank PNG (${pngBytes} bytes)`)
      }
      if (diag.loadedModelsCount < 39) {
        assertionFailures.push(`${filename}: expected 39 loaded GLBs, got ${diag.loadedModelsCount}`)
      }
      if (diag.drawCalls > MAX_DRAW_CALLS) {
        assertionFailures.push(`${filename}: drawCalls=${diag.drawCalls} exceeded limit ${MAX_DRAW_CALLS}`)
      }
      if (forestTotal <= 0) {
        assertionFailures.push(`${filename}: 3-tier forestInstances is empty`)
      }
      if ((diag.groundCoverInstances ?? 0) <= 0) {
        assertionFailures.push(`${filename}: groundCoverInstances is empty`)
      }
    }

    // 1. Seated Window View — Blender teacup/lamp/curtain looking out at dense snow-draped alpine spruce forest, craggy rock cliffs & snow tufts
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setCabinTheme('orient-walnut')
      e.setEnabledProps(['gramophone', 'sketchbook', 'blanket', 'fern'])
      e.jumpToBiome('nordic-alpine', false)
      e.setTimeOfDay(16.45)
      e.setWeather('snow')
      e.setCarriage('lounge', true)
      e.setCameraMode('window', true)
    })
    await captureShot(
      '01-window-cozy-alpine.png',
      'Seated Window View — Sculpted Blender Cozy Cabin & Dense Snow-Draped Alpine Spruce Forest'
    )

    // 2. Cabin Cutaway showing sculpted Blender interior + dense textured landscape rolling outside
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setCabinTheme('nordic-birch')
      e.setEnabledProps(['gramophone', 'sketchbook', 'blanket', 'lantern', 'fern', 'spyglass'])
      e.jumpToBiome('nordic-alpine', false)
      e.setTimeOfDay(16.55)
      e.setWeather('snow')
      e.setCarriage('lounge', true)
      e.setCameraMode('cabin', true)
    })
    await captureShot(
      '02-cabin-cutaway-interior.png',
      'Cabin Cutaway — Sculpted Blender Interior & Dense Textured Alpine Forest Rolling Outside'
    )

    // 3. Exterior Chase — sculpted Blender locomotive & 4 cars crossing masonry viaduct over misty Beer-Lambert fjord + red-and-white Blender lighthouse + coastal pine forest & granite crags
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setCabinTheme('orient-walnut')
      e.jumpToBiome('fjord-coast', true)
      e.setTimeOfDay(15.35)
      e.setWeather('clear')
      e.setCameraMode('exterior', true)
    })
    await captureShot(
      '03-exterior-fjord-viaduct.png',
      'Exterior Chase — Masonry Fjord Viaduct, Blender Lighthouse, Coastal Pine Forest & Valley Mist'
    )

    // 4. Cinematic 3/4 Platform Diorama — Blender clapboard station house, heavy-timber truss canopy + clock, sculpted winter-coat travelers, luggage cart, benches, Contact AO & snowy village chalets
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.jumpToStationDwell(1)
      e.setTimeOfDay(16.85)
      e.setWeather('snow')
      e.setCameraMode('platform', true)
    })
    await captureShot(
      '04-station-dwell-diorama.png',
      'Station Dwell Diorama — Blender Station House, Timber Truss Canopy, Sculpted Travelers & Contact AO'
    )

    // 5. Lantern Mountain Town — Blender cut-stone tunnel portal / snow-shed, flashing level crossing, terraced Blender chalets & dense forest
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.jumpToS(3 * 2400 + 1904)
      e.setTimeOfDay(18.35)
      e.setWeather('snow')
      e.setCameraMode('exterior', true)
    })
    await captureShot(
      '05-lantern-town-tunnel-crossing.png',
      'Lantern Mountain Town — Blender Level Crossing, Snow-Shed, Terraced Chalets & Dense Forest'
    )

    // 6. Autumn Maple & Pine Valley — dense crimson/gold maple + pine forest, steel truss bridge, valley mist ribbons & grass/heather slopes
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.jumpToBiome('autumn-valley', true)
      e.setTimeOfDay(16.05)
      e.setWeather('clear')
      e.setCameraMode('exterior', true)
    })
    await captureShot(
      '06-autumn-truss-valley.png',
      'Autumn Maple & Pine Valley — Steel Truss Bridge, Dense Crimson/Gold Forest & Valley Mist'
    )

    // 7. Night + Snow in Aurora Tundra — glowing Blender train under seamless aurora ribbons, frosted birch/tundra trees & distant observatory dome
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
      'Aurora Tundra Night — Glowing Blender Express, Seamless Aurora, Frosted Trees & Observatory'
    )

    // 8. Minimal Nordic Route Atlas modal over live scene
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.jumpToBiome('nordic-alpine', true)
      e.setTimeOfDay(17.25)
      e.setWeather('snow')
      e.setCameraMode('exterior', true)
      e.setActiveDrawer('route')
    })
    await captureShot(
      '08-route-atlas-modal.png',
      'Minimal Nordic Route Atlas — Frosted Glass 5-Biome Loop Modal Over Live World'
    )

    await browser.close()

    const maxDrawCalls = Math.max(...shots.map((s) => s.diag.drawCalls))
    const avgDrawCalls = Math.round(
      shots.reduce((acc, s) => acc + s.diag.drawCalls, 0) / Math.max(1, shots.length)
    )
    const maxTriangles = Math.max(...shots.map((s) => s.diag.triangles))
    const avgFrameMsOverall =
      Math.round(
        (shots.reduce((acc, s) => acc + s.timing.avgFrameMs, 0) / Math.max(1, shots.length)) * 100
      ) / 100
    const p95FrameMsWorst = Math.max(...shots.map((s) => s.timing.p95FrameMs))
    const avgFpsOverall =
      avgFrameMsOverall > 0 ? Math.round((1000 / avgFrameMsOverall) * 10) / 10 : 0

    const summary = {
      outDir: OUT_DIR,
      shotCount: shots.length,
      maxDrawCalls,
      avgDrawCalls,
      maxTriangles,
      avgFrameMsOverall,
      p95FrameMsWorst,
      avgFpsOverall,
      consoleErrorCount: consoleErrors.length,
      pageErrorCount: pageErrors.length,
      assertionFailures
    }

    const reportPath = resolve(OUT_DIR, 'visual-report.json')
    writeFileSync(
      reportPath,
      JSON.stringify({ summary, consoleErrors, pageErrors, shots }, null, 2),
      'utf8'
    )

    console.log(`\nVisual verification saved ${shots.length} PNGs to: ${OUT_DIR}`)
    console.log(
      `Performance summary: avgDrawCalls=${avgDrawCalls}, maxDrawCalls=${maxDrawCalls} (limit <= ${MAX_DRAW_CALLS}), ` +
        `maxTris=${maxTriangles}, avgFrame=${avgFrameMsOverall}ms, worstP95=${p95FrameMsWorst}ms (~${avgFpsOverall} FPS)`
    )
    console.log(`Console errors: ${consoleErrors.length}, Page errors: ${pageErrors.length}`)
    if (consoleErrors.length > 0) console.error('Console errors:', consoleErrors)
    if (pageErrors.length > 0) console.error('Page errors:', pageErrors)
    if (assertionFailures.length > 0) {
      console.error('Efficiency/Quality assertion failures:', assertionFailures)
    }
    if (consoleErrors.length > 0 || pageErrors.length > 0 || assertionFailures.length > 0) {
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
