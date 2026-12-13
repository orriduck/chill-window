import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'

const OUT_DIR =
  process.env.CHILL_VISUAL_OUT_DIR ||
  '/Users/ruyyi/Library/Application Support/orca/chat-scratch/9b705c0e99f48b64cb72c10775e0b590/waveA-terrain-16car'

const MAX_DRAW_CALLS = 220
const MAX_AVG_FRAME_MS = 18.0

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
  const port = 4187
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
      if (msg.type() === 'error') consoleErrors.push(msg.text())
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
            const warmup = 8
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
      const audit = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.auditGroundContact())

      shots.push({ filename, label, path: outPath, pngBytes, timing, diag, groundContactAudit: audit })

      console.log(
        `[WAVE-A] ${filename} | ${diag.backend} | draws=${diag.drawCalls} tris=${diag.triangles} | ` +
          `avg=${timing.avgFrameMs}ms p95=${timing.p95FrameMs}ms (${timing.estimatedFps}fps) | ` +
          `cars=${diag.consistMetrics?.carCount} inst=${diag.consistMetrics?.instancedCoachCount} | ` +
          `audit=checked:${audit.checkedTrees} float:${audit.floatingTreeCount} oob:${audit.outOfTerrainBoundsTrees} maxGap:${audit.maxTreeGapM}m`
      )

      if (pngBytes < 18000) {
        assertionFailures.push(`${filename}: suspiciously small PNG (${pngBytes} bytes)`)
      }
      if (diag.drawCalls > MAX_DRAW_CALLS) {
        assertionFailures.push(`${filename}: drawCalls=${diag.drawCalls} > ${MAX_DRAW_CALLS}`)
      }
      if (timing.avgFrameMs > MAX_AVG_FRAME_MS) {
        assertionFailures.push(`${filename}: avgFrameMs=${timing.avgFrameMs}ms > ${MAX_AVG_FRAME_MS}ms`)
      }
      if (diag.consistMetrics?.carCount !== 16) {
        assertionFailures.push(`${filename}: expected 16 cars, got ${diag.consistMetrics?.carCount}`)
      }
      if (audit.floatingTreeCount !== 0 || audit.outOfTerrainBoundsTrees !== 0) {
        assertionFailures.push(
          `${filename}: ground-contact audit failed (floating=${audit.floatingTreeCount}, oob=${audit.outOfTerrainBoundsTrees}, maxGap=${audit.maxTreeGapM}m)`
        )
      }
    }

    await page.evaluate(() => {
      window.__CHILL_WINDOW_ENGINE__.setTerrainSeedForTest(20261213)
    })

    // 1. Wide Exterior shot of 16-car Modern Nordic Express winding across Swiss Alps viaduct
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setRouteDistanceForTest(1240)
      e.setClimateForTest({
        localSolarTime: 15.65,
        weather: 'clear',
        wetness: 0.06,
        snowCover: 0.86,
        freezeClock: true
      })
      e.setCarriage('lounge', true)
      e.setCameraMode('exterior', true)
    })
    await captureShot(
      '01-alps-16car-viaduct-wide.png',
      'Wide Exterior — 16-Car Modern Nordic Express across Swiss Alps Viaduct with Solid Continuous Horizon & Zero Floating Trees'
    )

    // 2. Wide Exterior shot of 16-car Express spanning Bering Strait cable-stayed bridge under Arctic Aurora
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setRouteDistanceForTest(5 * 3000 + 1320)
      e.setClimateForTest({
        localSolarTime: 22.85,
        weather: 'clear',
        wetness: 0.14,
        snowCover: 0.94,
        freezeClock: true
      })
      e.setCarriage('lounge', true)
      e.setCameraMode('exterior', true)
    })
    await captureShot(
      '02-bering-16car-bridge-aurora.png',
      'Wide Exterior — 16-Car Express spanning Bering Strait Cable-Stayed Bridge under Northern Aurora (Zero Floating Trees)'
    )

    // 3. Station Platform Dwell — 16-Car Modern Nordic Express aligned beside extended 216m illuminated concourse
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setCarriage('lounge', true)
      e.jumpToStationDwell(3)
      e.setClimateForTest({
        localSolarTime: 17.85,
        weather: 'clear',
        wetness: 0.35,
        snowCover: 0.18,
        freezeClock: true
      })
      e.setCameraMode('platform', true)
    })
    await captureShot(
      '03-station-16car-platform.png',
      'Station Platform Dwell — 16-Car Express beside Extended 216m GPU-Instanced Illuminated Concourse'
    )

    // 4. Verify live active-car switching across all 4 signature carriages (Lounge -> Sleeper -> Bistro -> Tail -> Sleeper)
    const switchAudit = await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setRouteDistanceForTest(1 * 3000 + 1480)
      e.setClimateForTest({
        localSolarTime: 16.45,
        weather: 'clear',
        wetness: 0.14,
        snowCover: 0.42,
        freezeClock: true
      })
      e.setCameraMode('window', true)
      const switched = []
      for (const id of ['lounge', 'sleeper', 'bistro', 'tail', 'sleeper']) {
        e.setCarriage(id, true)
        const d = e.getVisualDiagnostics()
        switched.push({
          id,
          activeCarriage: d.activeCarriage,
          activeCarIndex: d.consistMetrics.activeCarIndex,
          instancedCoachCount: d.consistMetrics.instancedCoachCount,
          drawCalls: d.drawCalls
        })
      }
      return switched
    })
    console.log('[CARRIAGE-SWITCH-AUDIT]', JSON.stringify(switchAudit))

    await captureShot(
      '04-window-modern-sleeper.png',
      'Window View — Car 04 Modern Nordic Sleeper Berth Coach with Continuous Horizon Hills Outside'
    )

    await browser.close()

    const maxDrawCalls = Math.max(...shots.map((s) => s.diag.drawCalls))
    const avgDrawCalls = Math.round(
      shots.reduce((acc, s) => acc + s.diag.drawCalls, 0) / Math.max(1, shots.length)
    )
    const avgFrameMsOverall =
      Math.round(
        (shots.reduce((acc, s) => acc + s.timing.avgFrameMs, 0) / Math.max(1, shots.length)) * 100
      ) / 100
    const p95FrameMsWorst = Math.max(...shots.map((s) => s.timing.p95FrameMs))
    const avgFpsOverall =
      avgFrameMsOverall > 0 ? Math.round((1000 / avgFrameMsOverall) * 10) / 10 : 0
    const totalFloatingTrees = shots.reduce(
      (acc, s) => acc + (s.groundContactAudit?.floatingTreeCount ?? 0),
      0
    )
    const totalOutOfBoundsTrees = shots.reduce(
      (acc, s) => acc + (s.groundContactAudit?.outOfTerrainBoundsTrees ?? 0),
      0
    )
    const maxTreeGapOverall = Math.max(
      ...shots.map((s) => s.groundContactAudit?.maxTreeGapM ?? 0)
    )

    const summary = {
      outDir: OUT_DIR,
      shotCount: shots.length,
      maxDrawCalls,
      avgDrawCalls,
      avgFrameMsOverall,
      p95FrameMsWorst,
      avgFpsOverall,
      totalFloatingTrees,
      totalOutOfBoundsTrees,
      maxTreeGapOverall,
      carriageSwitchAudit: switchAudit,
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

    console.log(`\nWave A visual verification saved ${shots.length} PNGs to: ${OUT_DIR}`)
    console.log(
      `Summary: avgDrawCalls=${avgDrawCalls}, maxDrawCalls=${maxDrawCalls} (limit <= ${MAX_DRAW_CALLS}), ` +
        `avgFrame=${avgFrameMsOverall}ms, worstP95=${p95FrameMsWorst}ms (~${avgFpsOverall} FPS), ` +
        `floatingTrees=${totalFloatingTrees}, oobTrees=${totalOutOfBoundsTrees}, maxGap=${maxTreeGapOverall}m`
    )
    if (consoleErrors.length > 0) console.error('Console errors:', consoleErrors)
    if (pageErrors.length > 0) console.error('Page errors:', pageErrors)
    if (assertionFailures.length > 0) console.error('Assertion failures:', assertionFailures)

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
