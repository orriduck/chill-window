import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'
import { withMutedQuery } from './lib/browser.mjs'

function parseArgs(argv) {
  const opts = {
    outDir:
      process.env.CHILL_ZOOM_OUT_DIR ||
      resolve('.verify/zoom-quality'),
    port: 4189,
    includeBoot: false,
    soakSec: 0
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--out-dir' && argv[i + 1]) {
      opts.outDir = argv[++i]
    } else if (arg === '--port' && argv[i + 1]) {
      opts.port = Number(argv[++i]) || 4189
    } else if (arg === '--include-boot') {
      opts.includeBoot = true
    } else if (arg === '--soak-sec' && argv[i + 1]) {
      opts.soakSec = Math.max(0, Number(argv[++i]) || 0)
    }
  }
  return opts
}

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
  const opts = parseArgs(process.argv.slice(2))
  mkdirSync(opts.outDir, { recursive: true })

  const url = `http://127.0.0.1:${opts.port}/`
  const server = spawn('npx', ['vite', 'preview', '--port', String(opts.port), '--host', '127.0.0.1'], {
    stdio: ['ignore', 'pipe', 'pipe']
  })

  const consoleErrors = []
  const consoleWarnings = []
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
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows',
        '--window-size=1280,800',
        '--mute-audio'
      ]
    })

    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1.5
    })
    const page = await context.newPage()

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text())
      } else if (msg.type() === 'warning') {
        consoleWarnings.push(msg.text())
      }
    })
    page.on('pageerror', (err) => {
      pageErrors.push(err.message || String(err))
    })

    await page.goto(withMutedQuery(url), { waitUntil: 'networkidle' })
    await page.waitForFunction(
      () => Boolean(window.__CHILL_WINDOW_ENGINE__ && document.querySelector('.hud-shell')),
      null,
      { timeout: 35000 }
    )

    const settleAndSampleTiming = async (warmup = 8, targetSamples = 24) => {
      return await page.evaluate(
        ({ warmupFrames, sampleFrames }) =>
          new Promise((resolveTiming) => {
            const deltas = []
            let prev = performance.now()
            let count = 0
            function step(now) {
              const dt = now - prev
              prev = now
              count++
              if (count > warmupFrames) {
                deltas.push(dt)
              }
              if (deltas.length >= sampleFrames) {
                const sorted = [...deltas].sort((a, b) => a - b)
                const avgFrameMs = deltas.reduce((s, v) => s + v, 0) / deltas.length
                const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))
                const p95FrameMs = sorted[p95Idx]
                const maxFrameMs = sorted[sorted.length - 1]
                const estimatedFps = avgFrameMs > 0 ? 1000 / avgFrameMs : 0
                resolveTiming({
                  samples: deltas.length,
                  avgFrameMs: Math.round(avgFrameMs * 100) / 100,
                  p95FrameMs: Math.round(p95FrameMs * 100) / 100,
                  maxFrameMs: Math.round(maxFrameMs * 100) / 100,
                  estimatedFps: Math.round(estimatedFps * 10) / 10
                })
                return
              }
              requestAnimationFrame(step)
            }
            requestAnimationFrame(step)
          }),
        { warmupFrames: warmup, sampleFrames: targetSamples }
      )
    }

    const shots = []
    const captureCurrent = async (filename, label, camMeta = null) => {
      const timing = await settleAndSampleTiming(8, 24)
      const outPath = resolve(opts.outDir, filename)
      await page.screenshot({ path: outPath })
      const pngBytes = statSync(outPath).size
      const diag = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
      const audit =
        diag.groundContactAudit ??
        (await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.auditGroundContact()))
      const shot = {
        filename,
        label,
        path: outPath,
        pngBytes,
        timing,
        camMeta,
        backend: diag.backend,
        dpr: diag.dpr,
        viewport: diag.viewport,
        drawCalls: diag.drawCalls,
        triangles: diag.triangles,
        geometries: diag.geometries,
        textures: diag.textures,
        csmDiagnostics: diag.csmDiagnostics,
        renderFoundation: diag.renderFoundation ?? null,
        assetFoundation: diag.assetFoundation ?? null,
        groundContactAudit: audit,
        forestInstances: diag.forestInstances
      }
      shots.push(shot)
      const nearFarStr = camMeta
        ? `near=${camMeta.cameraNear}m far=${camMeta.cameraFar}m dist=${camMeta.cameraDistanceM}m`
        : 'boot'
      console.log(
        `[ZOOM] ${filename.padEnd(22)} | ${diag.backend} dpr=${diag.dpr} | ${nearFarStr} | ` +
          `draws=${diag.drawCalls} tris=${diag.triangles} | ` +
          `avg=${timing.avgFrameMs}ms p95=${timing.p95FrameMs}ms (${timing.estimatedFps}fps) | ` +
          `float=${audit.floatingTreeCount} oob=${audit.outOfTerrainBoundsTrees}`
      )
      return shot
    }

    // Optional cold-boot parity shot at Zürich HB before jumping to viaduct showcase
    if (opts.includeBoot) {
      await captureCurrent('05-zurich-boot.png', 'Zürich HB Cold-Boot Parity Check')
    }

    // Deterministic terrain seed for reproducible pixel-aligned before/after captures
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setTerrainSeedForTest(20261213)
    })

    // Daylight Alpine mountain-viaduct / valley stretch with full 16-car train, Ring 0/1/2 terrain & conifers
    const DAYLIGHT_ZOOM_SHOTS = [
      {
        filename: 'zoom-01-close.png',
        label: 'Close (~18m) — Hero flank, windows, red roof stripe, bogies & grazing-angle PBR',
        zoom: {
          distanceM: 18,
          elevationDeg: 11,
          azimuthDeg: 58,
          side: 1,
          fov: 40,
          targetAlongTrainM: -22
        }
      },
      {
        filename: 'zoom-02-mid.png',
        label: 'Mid (~65m) — 8-10 cars, viaduct arches, trackbed & treeline',
        zoom: {
          distanceM: 65,
          elevationDeg: 15,
          azimuthDeg: 52,
          side: 1,
          fov: 44,
          targetAlongTrainM: -68
        }
      },
      {
        filename: 'zoom-03-far.png',
        label: 'Far (~190m) — Full 300m 16-car consist, valley slopes & mid-range hills',
        zoom: {
          distanceM: 190,
          elevationDeg: 19,
          azimuthDeg: 54,
          side: 1,
          fov: 44,
          targetAlongTrainM: -125
        }
      },
      {
        filename: 'zoom-04-horizon.png',
        label: 'Horizon (~340m) — High overview framing full train, Ring 0/1/2 transitions & distant ridges',
        zoom: {
          distanceM: 340,
          elevationDeg: 25,
          azimuthDeg: 56,
          side: 1,
          fov: 46,
          targetAlongTrainM: -135
        }
      }
    ]

    for (const spec of DAYLIGHT_ZOOM_SHOTS) {
      const camMeta = await page.evaluate((z) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        e.jumpToBiome('nordic-alpine', true)
        e.setClimateForTest({
          localSolarTime: 10.65,
          weather: 'clear',
          wetness: 0.08,
          snowCover: 0.24,
          freezeClock: true
        })
        return e.setExteriorZoomForTest(z)
      }, spec.zoom)
      await captureCurrent(spec.filename, spec.label, camMeta)
    }

    // Dusk/Night illuminated train stretch (far zoom) verifying warm cabin window emission, trim stability & atmosphere
    const duskCamMeta = await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.jumpToBiome('nordic-alpine', true)
      e.setCabinState({ lamps: true })
      e.setClimateForTest({
        localSolarTime: 20.75,
        weather: 'clear',
        wetness: 0.14,
        snowCover: 0.24,
        freezeClock: true
      })
      return e.setExteriorZoomForTest({
        distanceM: 165,
        elevationDeg: 17,
        azimuthDeg: 52,
        side: 1,
        fov: 44,
        targetAlongTrainM: -115
      })
    })
    await captureCurrent(
      'zoom-05-dusk-far.png',
      'Dusk/Night Far (~165m) — Illuminated 16-car train, warm windows & twilight alpine valley',
      duskCamMeta
    )

    // Optional continuous Retina 1.5x WebGPU soak benchmark (e.g. 65s)
    let soakReport = null
    if (opts.soakSec > 0) {
      console.log(`[SOAK] Starting ${opts.soakSec}s continuous Retina 1.5x WebGPU soak...`)
      await page.evaluate(() => {
        const e = window.__CHILL_WINDOW_ENGINE__
        e.setClimateForTest(null)
        e.setCameraMode('window', true)
        e.setRouteDistanceForTest(67680)
      })
      await settleAndSampleTiming(10, 12)

      soakReport = await page.evaluate(
        (durationSec) =>
          new Promise((resolveSoak) => {
            const e = window.__CHILL_WINDOW_ENGINE__
            e.resetPerfProfile()
            const startDiag = e.getVisualDiagnostics()
            const startGeo = startDiag.geometries
            const startTex = startDiag.textures
            const startS = startDiag.trainS
            const deltas = []
            let framesOver50ms = 0
            let maxDraws = startDiag.drawCalls
            let prev = performance.now()
            const startMs = prev
            const targetEndMs = startMs + durationSec * 1000
            let modeSwitchIdx = 0
            let nextSwitchMs = startMs + 15000

            function step(now) {
              const dt = now - prev
              prev = now
              deltas.push(dt)
              if (dt > 50.0) framesOver50ms++

              if (now >= nextSwitchMs && now < targetEndMs - 4000) {
                modeSwitchIdx++
                if (modeSwitchIdx === 1) {
                  e.setCameraMode('exterior', false)
                } else if (modeSwitchIdx === 2) {
                  e.setExteriorZoomForTest({
                    distanceM: 190,
                    elevationDeg: 19,
                    azimuthDeg: 54,
                    side: 1,
                    fov: 44,
                    targetAlongTrainM: -125,
                    skipRender: true
                  })
                } else if (modeSwitchIdx === 3) {
                  e.setExteriorZoomForTest({
                    distanceM: 340,
                    elevationDeg: 25,
                    azimuthDeg: 56,
                    side: 1,
                    fov: 46,
                    targetAlongTrainM: -135,
                    skipRender: true
                  })
                } else if (modeSwitchIdx === 4) {
                  e.setCameraMode('window', false)
                }
                nextSwitchMs = now + 13000
              }

              if (now >= targetEndMs) {
                const endDiag = e.getVisualDiagnostics()
                const endAudit = endDiag.groundContactAudit ?? e.auditGroundContact()
                maxDraws = Math.max(maxDraws, endDiag.drawCalls)
                const sorted = [...deltas].sort((a, b) => a - b)
                const avgMs = deltas.reduce((s, v) => s + v, 0) / Math.max(1, deltas.length)
                const p95Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0
                const maxMs = sorted[sorted.length - 1] ?? 0
                resolveSoak({
                  durationSec: Math.round(((now - startMs) / 1000) * 10) / 10,
                  frames: deltas.length,
                  avgMs: Math.round(avgMs * 100) / 100,
                  p95Ms: Math.round(p95Ms * 100) / 100,
                  maxMs: Math.round(maxMs * 100) / 100,
                  estimatedFps: Math.round((1000 / Math.max(0.01, avgMs)) * 10) / 10,
                  framesOver50ms,
                  maxDraws,
                  geoStart: startGeo,
                  geoEnd: endDiag.geometries,
                  geoDelta: endDiag.geometries - startGeo,
                  texStart: startTex,
                  texEnd: endDiag.textures,
                  texDelta: endDiag.textures - startTex,
                  floatingTreeCount: endAudit.floatingTreeCount,
                  outOfTerrainBoundsTrees: endAudit.outOfTerrainBoundsTrees,
                  traveledM: Math.round((endDiag.trainS - startS) * 10) / 10,
                  dpr: endDiag.dpr,
                  backend: endDiag.backend
                })
                return
              }
              requestAnimationFrame(step)
            }
            requestAnimationFrame(step)
          }),
        opts.soakSec
      )
      console.log(
        `[SOAK] ${soakReport.durationSec}s | ${soakReport.backend} dpr=${soakReport.dpr} | ` +
          `frames=${soakReport.frames} avg=${soakReport.avgMs}ms p95=${soakReport.p95Ms}ms max=${soakReport.maxMs}ms (${soakReport.estimatedFps}fps) | ` +
          `over50ms=${soakReport.framesOver50ms} maxDraws=${soakReport.maxDraws} | ` +
          `geoΔ=${soakReport.geoDelta} texΔ=${soakReport.texDelta} | ` +
          `float=${soakReport.floatingTreeCount} oob=${soakReport.outOfTerrainBoundsTrees} traveled=${soakReport.traveledM}m`
      )
    }

    const report = {
      timestamp: new Date().toISOString(),
      outDir: opts.outDir,
      viewport: [1280, 800],
      deviceScaleFactor: 1.5,
      consoleErrors,
      consoleWarningsCount: consoleWarnings.length,
      pageErrors,
      shots,
      soakReport
    }

    const reportPath = resolve(opts.outDir, 'zoom-quality-report.json')
    writeFileSync(reportPath, JSON.stringify(report, null, 2))
    console.log(`[DONE] Report saved to ${reportPath} (consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length})`)

    await browser.close()

    if (consoleErrors.length > 0 || pageErrors.length > 0) {
      console.error('Console/page errors detected:', { consoleErrors, pageErrors })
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
