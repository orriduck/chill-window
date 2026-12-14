import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'

const OUT_DIR =
  process.env.CHILL_VISUAL_OUT_DIR ||
  '/Users/ruyyi/Library/Application Support/orca/chat-scratch/9b705c0e99f48b64cb72c10775e0b590/perf-60fps-verify'

const MAX_DRAW_CALLS = 200
const MAX_TRIANGLES = 850000
const MAX_AVG_FRAME_MS = 18.0
const MAX_CRUISE_P95_MS = 18.0
const MAX_CRUISE_SPIKE_MS = 35.0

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
        '--window-size=1322,1216'
      ]
    })

    const context = await browser.newContext({
      viewport: { width: 1322, height: 1216 },
      deviceScaleFactor: 2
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

    const captureShot = async (filename, label, opts = {}) => {
      const timing = await settleAndSampleTiming()
      const outPath = resolve(OUT_DIR, filename)
      await page.screenshot({ path: outPath })
      const pngBytes = statSync(outPath).size
      const diag = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
      const audit =
        diag.groundContactAudit ??
        (await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.auditGroundContact()))
      const forestTotal =
        (diag.forestInstances?.near ?? 0) +
        (diag.forestInstances?.mid ?? 0) +
        (diag.forestInstances?.far ?? 0)

      shots.push({ filename, label, path: outPath, pngBytes, timing, diag, groundContactAudit: audit })

      console.log(
        `[SHOT] ${filename} | ${diag.backend} | draws=${diag.drawCalls} tris=${diag.triangles} | ` +
          `avg=${timing.avgFrameMs}ms p95=${timing.p95FrameMs}ms (${timing.estimatedFps}fps) | ` +
          `cars=${diag.consistMetrics?.carCount ?? 0} instCoaches=${diag.consistMetrics?.instancedCoachCount ?? 0} | ` +
          `audit=checked:${audit.checkedTrees} float:${audit.floatingTreeCount} oob:${audit.outOfTerrainBoundsTrees} maxGap:${audit.maxTreeGapM}m | ` +
          `forest=${diag.forestInstances?.near}/${diag.forestInstances?.mid}/${diag.forestInstances?.far} ` +
          `grass=${diag.groundCoverInstances}`
      )

      if (pngBytes < 18000) {
        assertionFailures.push(`${filename}: suspiciously small/blank PNG (${pngBytes} bytes)`)
      }
      if (diag.loadedModelsCount < 55) {
        assertionFailures.push(`${filename}: expected 55 loaded GLBs, got ${diag.loadedModelsCount}`)
      }
      if (diag.drawCalls > MAX_DRAW_CALLS) {
        assertionFailures.push(`${filename}: drawCalls=${diag.drawCalls} exceeded limit ${MAX_DRAW_CALLS}`)
      }
      if (timing.avgFrameMs > MAX_AVG_FRAME_MS) {
        assertionFailures.push(`${filename}: avgFrameMs=${timing.avgFrameMs}ms exceeded limit ${MAX_AVG_FRAME_MS}ms`)
      }
      if (forestTotal <= 0) {
        assertionFailures.push(`${filename}: 3-tier forestInstances is empty`)
      }
      if (audit.floatingTreeCount !== 0 || audit.outOfTerrainBoundsTrees !== 0) {
        assertionFailures.push(
          `${filename}: ground-contact audit failed (floating=${audit.floatingTreeCount}, oob=${audit.outOfTerrainBoundsTrees}, maxGap=${audit.maxTreeGapM}m)`
        )
      }
      if (!opts.allowOpenWater && (diag.groundCoverInstances ?? 0) <= 0) {
        assertionFailures.push(`${filename}: groundCoverInstances is empty`)
      }
    }

    // Deterministic terrain seed for reproducible Wave B PBR visual verification shots
    await page.evaluate(() => {
      window.__CHILL_WINDOW_ENGINE__.setTerrainSeedForTest(20261213)
    })

    // 0. 120-Frame Continuous Moving Cruise Benchmark across ALL 4 camera modes (Retina 1.5x WebGPU!)
    const cruiseModes = ['window', 'cabin', 'exterior', 'platform']
    const cruiseBench = []
    await page.evaluate(() => {
      window.__CHILL_WINDOW_ENGINE__.setRouteDistanceForTest(240)
    })
    const cruiseStartMeta = await page.evaluate(() => {
      const d = window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics()
      return { trainS: d.trainS, geo: d.geometries, tex: d.textures, dpr: d.dpr, viewport: d.viewport }
    })

    for (const mode of cruiseModes) {
      await page.evaluate((m) => {
        window.__CHILL_WINDOW_ENGINE__.setCameraMode(m, false)
      }, mode)
      const res = await page.evaluate(
        () =>
          new Promise((resolveCruise) => {
            const e = window.__CHILL_WINDOW_ENGINE__
            // Wait 4 frames for mode transition settle, then record 120 continuous moving frames
            let warm = 0
            const waitWarm = () => {
              if (++warm < 4) {
                requestAnimationFrame(waitWarm)
                return
              }
              e.resetPerfProfile()
              let count = 0
              const step = () => {
                if (++count >= 120) {
                  const prof = e.getPerfProfile()
                  const diag = e.getVisualDiagnostics()
                  resolveCruise({ prof, diag })
                  return
                }
                requestAnimationFrame(step)
              }
              requestAnimationFrame(step)
            }
            requestAnimationFrame(waitWarm)
          })
      )
      const p = res.prof.phases
      const d = res.diag
      const row = {
        mode,
        frames: res.prof.frameCount,
        realFps: res.prof.realFps,
        avgMs: p.frameDeltaMs.avg,
        p50Ms: p.frameDeltaMs.p50,
        p95Ms: p.frameDeltaMs.p95,
        maxMs: p.frameDeltaMs.max,
        cpuAvgMs: p.cpuTotalMs.avg,
        cpuMaxMs: p.cpuTotalMs.max,
        renderMaxMs: p.renderSubmitMs.max,
        triangles: d.triangles,
        drawCalls: d.drawCalls,
        geoDelta: res.prof.memEnd.geometries - res.prof.memStart.geometries,
        texDelta: res.prof.memEnd.textures - res.prof.memStart.textures,
        geometries: res.prof.memEnd.geometries,
        textures: res.prof.memEnd.textures,
        trainS: d.trainS
      }
      cruiseBench.push(row)
      console.log(
        `[CRUISE-120f] ${mode.padEnd(8)} | fps=${row.realFps} | avg=${row.avgMs}ms p50=${row.p50Ms}ms p95=${row.p95Ms}ms max=${row.maxMs}ms | ` +
          `cpu(avg=${row.cpuAvgMs},max=${row.cpuMaxMs}) renderMax=${row.renderMaxMs}ms | ` +
          `tris=${row.triangles} draws=${row.drawCalls} geoΔ=${row.geoDelta} texΔ=${row.texDelta} s=${row.trainS}`
      )
      if (row.triangles > MAX_TRIANGLES) {
        assertionFailures.push(`cruise[${mode}]: triangles=${row.triangles} exceeded ${MAX_TRIANGLES}`)
      }
      if (row.drawCalls > MAX_DRAW_CALLS) {
        assertionFailures.push(`cruise[${mode}]: drawCalls=${row.drawCalls} exceeded ${MAX_DRAW_CALLS}`)
      }
      if (row.p95Ms > MAX_CRUISE_P95_MS) {
        assertionFailures.push(`cruise[${mode}]: p95Ms=${row.p95Ms}ms exceeded ${MAX_CRUISE_P95_MS}ms`)
      }
      if (row.maxMs > MAX_CRUISE_SPIKE_MS) {
        assertionFailures.push(`cruise[${mode}]: maxMs=${row.maxMs}ms exceeded ${MAX_CRUISE_SPIKE_MS}ms`)
      }
    }
    const cruiseEndMeta = await page.evaluate(() => {
      const d = window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics()
      return { trainS: d.trainS, geo: d.geometries, tex: d.textures }
    })
    const totalGeoDelta = cruiseEndMeta.geo - cruiseStartMeta.geo
    const totalTexDelta = cruiseEndMeta.tex - cruiseStartMeta.tex
    console.log(
      `[CRUISE-MEM] traveled=${Math.round((cruiseEndMeta.trainS - cruiseStartMeta.trainS) * 10) / 10}m | ` +
        `geo: ${cruiseStartMeta.geo}->${cruiseEndMeta.geo} (Δ=${totalGeoDelta}) | ` +
        `tex: ${cruiseStartMeta.tex}->${cruiseEndMeta.tex} (Δ=${totalTexDelta})`
    )
    if (Math.abs(totalGeoDelta) > 2 || Math.abs(totalTexDelta) > 2) {
      assertionFailures.push(`GPU resource leak during cruise: geoΔ=${totalGeoDelta}, texΔ=${totalTexDelta}`)
    }

    // 0b. Exhaustive UI Option Click-Through Stress Test (ZERO hangs, maxFrameMs <= 50ms across EVERY UI toggle!)
    const uiStressSteps = [
      { name: 'Camera: Cabin', selector: 'button[role="tab"]', text: 'Cabin' },
      { name: 'Camera: Exterior', selector: 'button[role="tab"]', text: 'Exterior' },
      { name: 'Camera: Platform', selector: 'button[role="tab"]', text: 'Platform' },
      { name: 'Camera: Window', selector: 'button[role="tab"]', text: 'Window' },
      { name: 'Open Display Clarity', selector: 'button.time-trigger', text: 'Display Clarity' },
      { name: 'Clarity: 1.0x', selector: '.time-popover button', text: '1.0×' },
      { name: 'Clarity: 2.0x', selector: '.time-popover button', text: '2.0×' },
      { name: 'Clarity: 1.5x', selector: '.time-popover button', text: '1.5×' },
      { name: 'Close Display Clarity', selector: '.time-popover button.nordic-close-btn', text: '×' },
      { name: 'Open Sound', selector: '.whisper-links button', text: 'Sound' },
      { name: 'Radio: Nordic Piano', selector: '.sound-drawer button[role="radio"]', text: 'Nordic Piano' },
      { name: 'Radio: Warm Rhodes', selector: '.sound-drawer button[role="radio"]', text: 'Warm Rhodes' },
      { name: 'Radio: Fireside Cello', selector: '.sound-drawer button[role="radio"]', text: 'Fireside Cello' },
      { name: 'Radio: Rails Only', selector: '.sound-drawer button[role="radio"]', text: 'Rails Only' },
      { name: 'Audio: Mute', selector: '.sound-drawer button', text: 'Master Audio' },
      { name: 'Close Sound', selector: '.sound-drawer button.nordic-close-btn', text: '×' },
      { name: 'Open Route Atlas', selector: '.whisper-links button', text: 'Route' },
      { name: 'Close Route Atlas', selector: '.atlas-modal button.nordic-close-btn', text: '×' },
      { name: 'Open Menu', selector: '.whisper-links button', text: 'Menu' },
      { name: 'Carriage: Sleeper', selector: '.menu-drawer button', text: 'Sleeper' },
      { name: 'Carriage: Bistro', selector: '.menu-drawer button', text: 'Bistro' },
      { name: 'Carriage: Tail', selector: '.menu-drawer button', text: 'Tail' },
      { name: 'Carriage: Lounge', selector: '.menu-drawer button', text: 'Lounge' },
      { name: 'Theme: Fjord Graphite', selector: '.menu-drawer button', text: 'Fjord Graphite' },
      { name: 'Theme: Nordic Sand', selector: '.menu-drawer button', text: 'Nordic Sand' },
      { name: 'Theme: Alpine Glacier', selector: '.menu-drawer button', text: 'Alpine Glacier' },
      { name: 'Prop: Hi-Fi Speaker', selector: '.menu-drawer .props-row button', text: 'Hi-Fi Speaker' },
      { name: 'Prop: Hi-Fi Speaker (restore)', selector: '.menu-drawer .props-row button', text: 'Hi-Fi Speaker' },
      { name: 'Toggle: Cabin Lamps Off', selector: '.menu-drawer button', text: 'Cabin Lamps' },
      { name: 'Toggle: Cabin Lamps On', selector: '.menu-drawer button', text: 'Cabin Lamps' },
      { name: 'Toggle: Ambient Glow Off', selector: '.menu-drawer button', text: 'Ambient Glow' },
      { name: 'Toggle: Ambient Glow On', selector: '.menu-drawer button', text: 'Ambient Glow' },
      { name: 'Toggle: Window Shades Closed', selector: '.menu-drawer button', text: 'Window Shades' },
      { name: 'Toggle: Window Shades Open', selector: '.menu-drawer button', text: 'Window Shades' },
      { name: 'Focus: 15m', selector: '.menu-drawer button', text: '15m' },
      { name: 'Focus: Stop', selector: '.menu-drawer button', text: 'Stop' },
      { name: 'Reset Camera', selector: '.menu-drawer button', text: 'Reset Camera' }
    ]
    let uiStressWorstMaxMs = 0
    let uiStressWorstStep = ''
    for (const step of uiStressSteps) {
      const res = await page.evaluate(
        (st) =>
          new Promise((resolveStep) => {
            const e = window.__CHILL_WINDOW_ENGINE__
            const btns = Array.from(document.querySelectorAll(st.selector))
            const btn = btns.find((b) => (b.textContent || '').trim().includes(st.text))
            if (!btn) {
              resolveStep({ found: false })
              return
            }
            e.resetPerfProfile()
            const t0 = performance.now()
            btn.click()
            const clickMs = Math.round((performance.now() - t0) * 100) / 100
            let frames = 0
            const tick = () => {
              if (++frames >= 12) {
                const prof = e.getPerfProfile()
                resolveStep({
                  found: true,
                  clickMs,
                  frames: prof.frameCount,
                  maxMs: prof.phases.frameDeltaMs?.max ?? 0,
                  cpuMax: prof.phases.cpuTotalMs?.max ?? 0,
                  renderMax: prof.phases.renderSubmitMs?.max ?? 0
                })
                return
              }
              requestAnimationFrame(tick)
            }
            requestAnimationFrame(tick)
          }),
        step
      )
      if (!res.found) {
        assertionFailures.push(`ui-stress[${step.name}]: button not found`)
      } else {
        if (res.maxMs > uiStressWorstMaxMs) {
          uiStressWorstMaxMs = res.maxMs
          uiStressWorstStep = step.name
        }
        if (res.maxMs > 50 || res.renderMax > 45) {
          assertionFailures.push(
            `ui-stress[${step.name}]: maxMs=${res.maxMs}ms, renderMax=${res.renderMax}ms exceeded 50ms`
          )
        }
      }
    }
    console.log(
      `[UI-STRESS] ${uiStressSteps.length} UI toggles clicked in sequence | worstMaxMs=${uiStressWorstMaxMs}ms (${uiStressWorstStep})`
    )

    // 1. Seated Window View — Modern Nordic Lounge (quarter-sawn oak grain, wool fabric, stoneware mug, linen curtain & marsh horizon)
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setRouteDistanceForTest(2 * 3000 + 1780)
      e.setClimateForTest({
        localSolarTime: 16.05,
        weather: 'clear',
        wetness: 0.28,
        snowCover: 0.02,
        freezeClock: true
      })
      e.setCarriage('lounge', true)
      e.setCameraMode('window', true)
    })
    await captureShot(
      '01-window-pbr-oak-marsh.png',
      'Modern Nordic Lounge Window Seat — Quarter-Sawn Oak Grain, Woven Wool Chair, Matte Stoneware Mug, Linen Curtain & Marsh Horizon'
    )

    // 2. Cabin Cutaway — Car 04 Modern Nordic Sleeper with tactile oak grain, wool/linen bedding & 2700K indirect lighting
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setRouteDistanceForTest(1 * 3000 + 1420)
      e.setClimateForTest({
        localSolarTime: 18.45,
        weather: 'rain',
        wetness: 0.88,
        snowCover: 0.06,
        freezeClock: true
      })
      e.setCarriage('sleeper', true)
      e.setCameraMode('cabin', true)
    })
    await captureShot(
      '02-cabin-cutaway-pbr-sleeper.png',
      'Modern Nordic Sleeper Cutaway — Quarter-Sawn Oak Bunks, Woven Wool/Linen Bedding, Brushed Metal Accents & Rainy Dusk'
    )

    // 3. Swiss Alps 16-Car Express crossing high-detail ashlar stone viaduct with triplanar granite & snow sastrugi mountains to 3.8 km
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setCarriage('lounge', true)
      e.setRouteDistanceForTest(1240)
      e.setClimateForTest({
        localSolarTime: 15.65,
        weather: 'clear',
        wetness: 0.06,
        snowCover: 0.86,
        freezeClock: true
      })
      e.setCameraMode('exterior', true)
    })
    await captureShot(
      '03-alps-16car-viaduct-pbr.png',
      '16-Car Modern Nordic Express on Ashlar Stone Viaduct — Triplanar Alpine Granite, Snow Sastrugi & Zero Floating Trees'
    )

    // 4. Bering Strait 16-Car Express spanning concrete cable-stayed bridge under vivid northern aurora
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
      e.setCameraMode('exterior', true)
    })
    await captureShot(
      '04-bering-16car-bridge-aurora.png',
      '16-Car Modern Nordic Express on Architectural Concrete Bering Cable-Stayed Bridge under Arctic Aurora',
      { allowOpenWater: true }
    )

    // 5. Edinburgh Waverley North — Unobstructed platform dwell with weathered stone/stucco PBR, wet grooved timber deck & Swiss clock
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.jumpToStationDwell(3)
      e.setClimateForTest({
        localSolarTime: 18.20,
        weather: 'rain',
        wetness: 0.94,
        snowCover: 0.02,
        freezeClock: true
      })
      e.setCameraMode('platform', true)
    })
    await captureShot(
      '05-edinburgh-stone-station-rain.png',
      'Edinburgh Waverley North in Rain — Unobstructed Platform, Weathered Stone PBR, Wet Grooved Deck, Crisp Clock & 16-Car Express'
    )

    // 6. New York Hudson Central — Limestone & curtainwall metropolitan terminal dwell
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.jumpToStationDwell(4)
      e.setClimateForTest({
        localSolarTime: 17.35,
        weather: 'clear',
        wetness: 0.14,
        snowCover: 0.04,
        freezeClock: true
      })
      e.setCameraMode('platform', true)
    })
    await captureShot(
      '06-nyc-metro-station-city.png',
      'New York Hudson Central — Board-Formed Limestone Terminal, Cantilevered Steel Canopy & Mid-Rise City Blocks'
    )

    // 7. Sapporo Kita-Terminal — Textured vertical cedar wood-slat canopy, warm vertical totems & snow
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.jumpToStationDwell(8)
      e.setClimateForTest({
        localSolarTime: 17.65,
        weather: 'snow',
        wetness: 0.22,
        snowCover: 0.90,
        freezeClock: true
      })
      e.setCameraMode('platform', true)
    })
    await captureShot(
      '07-sapporo-cedar-station-snow.png',
      'Sapporo Kita-Terminal in Snow — Vertical Cedar Slat PBR Canopy, Warm Vertical Light Totems & 16-Car Express'
    )

    // 8. Read-Only 12-Station Global Rail Atlas Modal over Live Moving Scene
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setRouteDistanceForTest(11 * 3000 + 1500)
      e.setClimateForTest({
        localSolarTime: 16.6,
        weather: 'clear',
        wetness: 0.18,
        snowCover: 0.10,
        freezeClock: true
      })
      e.setCameraMode('window', true)
      e.setActiveDrawer('route')
    })
    await captureShot(
      '08-global-rail-atlas-readonly.png',
      'Read-Only 12-Station Global Rail Atlas Modal (Zero Manual World/Time/Weather Switch Controls)'
    )

    // Verify in live DOM that ZERO manual switch buttons exist in Atlas or Display Clarity popover
    const uiSwitchAudit = await page.evaluate(() => {
      const atlasButtons = Array.from(document.querySelectorAll('.atlas-modal button')).map(
        (b) => b.textContent?.trim() || b.getAttribute('aria-label') || ''
      )
      window.__CHILL_WINDOW_ENGINE__.setActiveDrawer('time')
      return { atlasButtons }
    })
    await page.waitForTimeout(100)
    const clarityAudit = await page.evaluate(() => {
      const clarityInputs = document.querySelectorAll('.time-popover input').length
      const clarityButtons = Array.from(document.querySelectorAll('.time-popover button')).map(
        (b) => b.textContent?.trim() || ''
      )
      return { clarityInputs, clarityButtons }
    })
    console.log('[UX-AUDIT]', JSON.stringify({ ...uiSwitchAudit, ...clarityAudit }))
    if (uiSwitchAudit.atlasButtons.length !== 1) {
      assertionFailures.push(`Atlas should have only 1 button (close), found: ${uiSwitchAudit.atlasButtons.join(', ')}`)
    }
    if (clarityAudit.clarityInputs !== 0) {
      assertionFailures.push(`Display Clarity popover should have 0 range inputs, found ${clarityAudit.clarityInputs}`)
    }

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

    const totalCheckedTrees = shots.reduce((acc, s) => acc + (s.groundContactAudit?.checkedTrees ?? 0), 0)
    const totalFloatingTrees = shots.reduce((acc, s) => acc + (s.groundContactAudit?.floatingTreeCount ?? 0), 0)
    const totalOutOfBoundsTrees = shots.reduce(
      (acc, s) => acc + (s.groundContactAudit?.outOfTerrainBoundsTrees ?? 0),
      0
    )
    const maxTreeGapM = Math.max(...shots.map((s) => s.groundContactAudit?.maxTreeGapM ?? 0))

    const summary = {
      outDir: OUT_DIR,
      shotCount: shots.length,
      maxDrawCalls,
      avgDrawCalls,
      maxTriangles,
      avgFrameMsOverall,
      p95FrameMsWorst,
      avgFpsOverall,
      totalCheckedTrees,
      totalFloatingTrees,
      totalOutOfBoundsTrees,
      maxTreeGapM,
      consoleErrorCount: consoleErrors.length,
      consoleWarningCount: consoleWarnings.length,
      pageErrorCount: pageErrors.length,
      cruiseBench,
      cruiseMem: {
        traveledM: Math.round((cruiseEndMeta.trainS - cruiseStartMeta.trainS) * 10) / 10,
        geoStart: cruiseStartMeta.geo,
        geoEnd: cruiseEndMeta.geo,
        texStart: cruiseStartMeta.tex,
        texEnd: cruiseEndMeta.tex
      },
      assertionFailures
    }

    const reportPath = resolve(OUT_DIR, 'visual-report.json')
    writeFileSync(
      reportPath,
      JSON.stringify({ summary, consoleErrors, consoleWarnings, pageErrors, cruiseBench, shots }, null, 2),
      'utf8'
    )

    console.log(`\nVisual verification saved ${shots.length} PNGs to: ${OUT_DIR}`)
    console.log(
      `Performance summary: avgDrawCalls=${avgDrawCalls}, maxDrawCalls=${maxDrawCalls} (limit <= ${MAX_DRAW_CALLS}), ` +
        `maxTris=${maxTriangles}, avgFrame=${avgFrameMsOverall}ms, worstP95=${p95FrameMsWorst}ms (~${avgFpsOverall} FPS)`
    )
    console.log(`Console errors: ${consoleErrors.length}, Console warnings: ${consoleWarnings.length}, Page errors: ${pageErrors.length}`)
    if (consoleErrors.length > 0) console.error('Console errors:', consoleErrors)
    if (consoleWarnings.length > 0) console.error('Console warnings:', consoleWarnings)
    if (pageErrors.length > 0) console.error('Page errors:', pageErrors)
    if (assertionFailures.length > 0) {
      console.error('Efficiency/Quality assertion failures:', assertionFailures)
    }
    if (consoleErrors.length > 0 || consoleWarnings.length > 0 || pageErrors.length > 0 || assertionFailures.length > 0) {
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
