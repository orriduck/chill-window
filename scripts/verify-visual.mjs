import { mkdirSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'

const MAX_DRAW_CALLS = 200
/** Luminance range (max - min, 0-255) of the central scene crop; a blank 3D view is one flat colour */
const MIN_SCENE_RANGE = 16
/** Mean luminance change (0-255) of the central scene crop over MOTION_WINDOW_MS while the train cruises */
const MIN_MOTION_DIFF = 2
const MOTION_WINDOW_MS = 3000
const MAX_TRIANGLES = 850000
const MAX_PLATFORM_TRIANGLES = 1100000
const TARGET_FPS = 45
const FPS_TOLERANCE = 2
const MAX_AVG_FRAME_MS = 24.0
const MAX_CRUISE_P95_MS = 34.0
const MAX_CRUISE_SPREAD_MS = 17.5
const MAX_CRUISE_SPIKE_MS = 40.0
const CRUISE_START_S = 240

function parseArgs(argv) {
  const opts = { outDir: resolve(process.env.CHILL_VISUAL_OUT_DIR || '.verify/visual'), port: 4185 }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out-dir' && argv[i + 1]) opts.outDir = resolve(argv[++i])
    else if (argv[i] === '--port' && argv[i + 1]) opts.port = Number(argv[++i]) || opts.port
  }
  return opts
}

/** The HUD sits on the frame edges, so the central 40 % of the screenshot is the 3D canvas. */
async function sceneCrop(input) {
  const img = sharp(input)
  const { width, height } = await img.metadata()
  const crop = { left: Math.round(width * 0.3), top: Math.round(height * 0.3), width: Math.round(width * 0.4), height: Math.round(height * 0.4) }
  return img.extract(crop).greyscale().raw().toBuffer()
}

async function sceneMotion(a, b) {
  const [pa, pb] = await Promise.all([sceneCrop(a), sceneCrop(b)])
  let sum = 0
  for (let i = 0; i < pa.length; i++) sum += Math.abs(pa[i] - pb[i])
  return Math.round((sum / pa.length) * 100) / 100
}

async function sceneLumaRange(path) {
  const px = await sceneCrop(path)
  let lo = 255
  let hi = 0
  for (const v of px) {
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  return hi - lo
}

async function run() {
  const { outDir: OUT_DIR, port } = parseArgs(process.argv.slice(2))
  mkdirSync(OUT_DIR, { recursive: true })
  const preview = await startPreview(port)
  let browser

  const consoleErrors = []
  const consoleWarnings = []
  const pageErrors = []

  try {
    const launched = await launchWebGpuBrowser({ width: 1322, height: 1216, dpr: 2 })
    browser = launched.browser
    const page = await launched.context.newPage()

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

    await page.goto(preview.url, { waitUntil: 'networkidle' })
    await waitForEngine(page)

    const settleAndSampleTiming = async () => {
      await waitFrames(page, 8)
      await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.resetPerfProfile())
      await waitFrames(page, 32)
      return await page.evaluate(() => {
        const prof = window.__CHILL_WINDOW_ENGINE__.getPerfProfile()
        const d = prof.phases.frameDeltaMs
        return { samples: prof.frameCount, avgFrameMs: d.avg, p95FrameMs: d.p95, estimatedFps: prof.realFps }
      })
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

      const sceneRange = await sceneLumaRange(outPath)
      if (sceneRange < MIN_SCENE_RANGE) {
        assertionFailures.push(`${filename}: the 3D view is blank (luminance range ${sceneRange} < ${MIN_SCENE_RANGE})`)
      }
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
      if (!opts.allowOpenWater && !opts.stationDwell && (diag.groundCoverInstances ?? 0) <= 0) {
        assertionFailures.push(`${filename}: groundCoverInstances is empty`)
      }
    }

    // Deterministic terrain seed for reproducible Wave B PBR visual verification shots
    await page.evaluate(() => {
      window.__CHILL_WINDOW_ENGINE__.setTerrainSeedForTest(20261213)
    })

    // 0. 120-frame moving cruise in all 3 camera modes
    const cruiseModes = ['window', 'exterior', 'platform']
    const cruiseBench = []
    const readMem = () =>
      page.evaluate(() => {
        const d = window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics()
        return { trainS: d.trainS, geo: d.geometries, tex: d.textures }
      })
    const returnToCruiseStart = async () => {
      await page.evaluate((s) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        e.setCameraMode('window', true)
        e.setRouteDistanceForTest(s)
      }, CRUISE_START_S)
      await waitFrames(page, 10)
      return readMem()
    }
    const runCruisePass = async (record) => {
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
          spreadMs: Math.round((p.frameDeltaMs.p95 - p.frameDeltaMs.p50) * 100) / 100,
          cpuAvgMs: p.cpuTotalMs.avg,
          cpuMaxMs: p.cpuTotalMs.max,
          renderMaxMs: p.renderSubmitMs.max,
          triangles: Math.round(p.triangles.avg),
          trianglesMax: p.triangles.max,
          drawCalls: p.drawCalls.max,
          geoDelta: res.prof.memEnd.geometries - res.prof.memStart.geometries,
          texDelta: res.prof.memEnd.textures - res.prof.memStart.textures,
          geometries: res.prof.memEnd.geometries,
          textures: res.prof.memEnd.textures,
          trainS: d.trainS
        }
        if (!record) continue
        cruiseBench.push(row)
        console.log(
          `[CRUISE-120f] ${mode.padEnd(8)} | fps=${row.realFps} | avg=${row.avgMs}ms p50=${row.p50Ms}ms p95=${row.p95Ms}ms max=${row.maxMs}ms spread=${row.spreadMs}ms | ` +
            `cpu(avg=${row.cpuAvgMs},max=${row.cpuMaxMs}) renderMax=${row.renderMaxMs}ms | ` +
            `tris avg=${row.triangles} max=${row.trianglesMax} draws max=${row.drawCalls} geoΔ=${row.geoDelta} texΔ=${row.texDelta} s=${row.trainS}`
        )
        const triangleLimit = mode === 'platform' ? MAX_PLATFORM_TRIANGLES : MAX_TRIANGLES
        if (row.triangles > triangleLimit) {
          assertionFailures.push(`cruise[${mode}]: mean triangles over 120 frames=${row.triangles} exceeded ${triangleLimit}`)
        }
        if (row.drawCalls > MAX_DRAW_CALLS) {
          assertionFailures.push(`cruise[${mode}]: max drawCalls over 120 frames=${row.drawCalls} exceeded ${MAX_DRAW_CALLS}`)
        }
        if (Math.abs(row.realFps - TARGET_FPS) > FPS_TOLERANCE) {
          assertionFailures.push(`cruise[${mode}]: fps=${row.realFps} is not a steady ${TARGET_FPS} fps (±${FPS_TOLERANCE})`)
        }
        if (row.spreadMs > MAX_CRUISE_SPREAD_MS) {
          assertionFailures.push(`cruise[${mode}]: frame-interval spread p95-p50=${row.spreadMs}ms exceeded ${MAX_CRUISE_SPREAD_MS}ms`)
        }
        if (row.p95Ms > MAX_CRUISE_P95_MS) {
          assertionFailures.push(`cruise[${mode}]: p95Ms=${row.p95Ms}ms exceeded ${MAX_CRUISE_P95_MS}ms`)
        }
        if (row.maxMs > MAX_CRUISE_SPIKE_MS) {
          assertionFailures.push(`cruise[${mode}]: maxMs=${row.maxMs}ms exceeded ${MAX_CRUISE_SPIKE_MS}ms`)
        }
      }
    }

    await page.evaluate((s) => window.__CHILL_WINDOW_ENGINE__.setRouteDistanceForTest(s), CRUISE_START_S)
    const cruiseStartMeta = await readMem()
    await runCruisePass(true)
    const cruiseEndMeta = await readMem()
    const leakBase = await returnToCruiseStart()
    await runCruisePass(false)
    const leakAfter = await returnToCruiseStart()
    const totalGeoDelta = leakAfter.geo - leakBase.geo
    const totalTexDelta = leakAfter.tex - leakBase.tex
    console.log(
      `[CRUISE-MEM] traveled=${Math.round((cruiseEndMeta.trainS - cruiseStartMeta.trainS) * 10) / 10}m | ` +
        `first pass geo ${cruiseStartMeta.geo}->${cruiseEndMeta.geo} tex ${cruiseStartMeta.tex}->${cruiseEndMeta.tex} | ` +
        `repeat pass at s=${CRUISE_START_S}: geo ${leakBase.geo}->${leakAfter.geo} (Δ=${totalGeoDelta}) tex ${leakBase.tex}->${leakAfter.tex} (Δ=${totalTexDelta})`
    )
    if (Math.abs(totalGeoDelta) > 2 || Math.abs(totalTexDelta) > 2) {
      assertionFailures.push(`GPU resource leak across a repeated cruise: geoΔ=${totalGeoDelta}, texΔ=${totalTexDelta}`)
    }

    await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setCameraMode('window', true))
    await waitFrames(page, 30)
    const motionA = await page.screenshot({ path: resolve(OUT_DIR, 'motion-a.png') })
    await page.waitForTimeout(MOTION_WINDOW_MS)
    const motionB = await page.screenshot({ path: resolve(OUT_DIR, 'motion-b.png') })
    const motion = await sceneMotion(motionA, motionB)
    console.log(`[MOTION] window view change over ${MOTION_WINDOW_MS} ms while cruising: ${motion}`)
    if (motion < MIN_MOTION_DIFF) {
      assertionFailures.push(`the 3D view did not change over ${MOTION_WINDOW_MS} ms of cruising (mean luminance change ${motion} < ${MIN_MOTION_DIFF}): frozen view`)
    }

    // 0b. Click every HUD control in sequence: no hangs, maxFrameMs <= 50ms
    const uiStressSteps = [
      { name: 'Camera: Exterior', selector: '.view-switcher-row button[data-camera-mode="exterior"]' },
      { name: 'Camera: Platform', selector: '.view-switcher-row button[data-camera-mode="platform"]' },
      { name: 'Camera: Window', selector: '.view-switcher-row button[data-camera-mode="window"]' },
      { name: 'Open Sound', selector: '.hud-right-actions button[aria-label^="Sound"]' },
      { name: 'Radio: Felt Piano', selector: '.sound-drawer button[data-track][aria-label="Felt Piano"]' },
      { name: 'Radio: Alpine Rhodes', selector: '.sound-drawer button[data-track][aria-label="Alpine Rhodes"]' },
      { name: 'Radio: Nocturne Strings', selector: '.sound-drawer button[data-track][aria-label="Nocturne Strings"]' },
      { name: 'Radio: Minimalist Pulse', selector: '.sound-drawer button[data-track][aria-label="Minimalist Pulse"]' },
      { name: 'Audio: Toggle', selector: '.sound-drawer button.compact-toggle-chip' },
      { name: 'Audio: Toggle Back', selector: '.sound-drawer button.compact-toggle-chip' },
      { name: 'Close Sound', selector: '.sound-drawer button[aria-label="Close Sound"]' },
      { name: 'Open Route Atlas', selector: '.hud-right-actions button[aria-label="Route Atlas"]' },
      { name: 'Close Route Atlas', selector: '.atlas-modal button.nordic-close-btn' },
      { name: 'Open Travel Journal', selector: '.hud-right-actions button[aria-label="Travel Journal"]' },
      { name: 'Close Travel Journal', selector: '.journal-modal button.nordic-close-btn' },
      { name: 'Open Menu', selector: '.hud-right-actions button[aria-label="Cabin Menu"]' },
      { name: 'Carriage: Sleeper', selector: '.menu-drawer button[data-carriage="sleeper"]' },
      { name: 'Carriage: Deluxe', selector: '.menu-drawer button[data-carriage="deluxe"]' },
      { name: 'Carriage: Bistro', selector: '.menu-drawer button[data-carriage="bistro"]' },
      { name: 'Carriage: 1st Class', selector: '.menu-drawer button[data-carriage="lounge"]' },
      { name: 'Prop: Hi-Fi Speaker', selector: '.menu-drawer button[data-prop-id="gramophone"]' },
      { name: 'Prop: Hi-Fi Speaker (restore)', selector: '.menu-drawer button[data-prop-id="gramophone"]' },
      { name: 'Close Menu', selector: '.menu-drawer button[aria-label="Close Menu"]' }
    ]
    let uiStressWorstMaxMs = 0
    let uiStressWorstStep = ''
    for (const step of uiStressSteps) {
      const res = await page.evaluate(
        (st) =>
          new Promise((resolveStep) => {
            const e = window.__CHILL_WINDOW_ENGINE__
            const btn = document.querySelector(st.selector)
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
                  renderMax: prof.phases.renderSubmitMs?.max ?? 0,
                  worstSpike: prof.worstSpikes?.[0] ?? null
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
            `ui-stress[${step.name}]: maxMs=${res.maxMs}ms, renderMax=${res.renderMax}ms exceeded 50ms ` +
              `(worst frame: ${JSON.stringify(res.worstSpike)})`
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
      e.setCameraMode('window', true)
    })
    await captureShot(
      '02-sleeper-window-pbr-rainy-dusk.png',
      'Nightjet Sleeper First-Person Compartment — Acoustic Wool, Brushed Metal Accents & Rainy Dusk'
    )

    // 3. Exterior view, snowy afternoon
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
      '03-exterior-snow-afternoon.png',
      'Exterior view of the 16-car express, snowy afternoon'
    )

    // 4. Exterior view, clear snowy night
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
      '04-exterior-snow-night.png',
      'Exterior view of the 16-car express, clear snowy night',
      { allowOpenWater: true }
    )

    // 5-7. Platform view during station dwells (stations clear ground cover around the platforms)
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
      '05-station-3-dwell-rain.png',
      'Platform view, station 3 dwell, rain',
      { stationDwell: true }
    )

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
      '06-station-4-dwell-dusk.png',
      'Platform view, station 4 dwell, clear dusk',
      { stationDwell: true }
    )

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
      '07-station-8-dwell-snow.png',
      'Platform view, station 8 dwell, snow',
      { stationDwell: true }
    )

    // 8. Read-only Global Rail Atlas over the moving scene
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
      '08-route-atlas-readonly.png',
      'Read-only Global Rail Atlas over the moving scene'
    )

    // Verify in live DOM that ZERO manual switch buttons or developer knobs exist in normal mode
    const uiSwitchAudit = await page.evaluate(() => {
      const atlasButtons = Array.from(document.querySelectorAll('.atlas-modal button')).map(
        (b) => b.textContent?.trim() || b.getAttribute('aria-label') || ''
      )
      window.__CHILL_WINDOW_ENGINE__.setActiveDrawer('menu')
      return { atlasButtons }
    })
    await page.waitForTimeout(100)
    const menuAudit = await page.evaluate(() => {
      const menuInputs = document.querySelectorAll('.menu-drawer input').length
      const hasDisplayClarity = /Display Clarity/i.test(document.body.innerText)
      const hasCruiseSpeed = /Cruise Speed/i.test(document.body.innerText)
      return { menuInputs, hasDisplayClarity, hasCruiseSpeed }
    })
    console.log('[UX-AUDIT]', JSON.stringify({ ...uiSwitchAudit, ...menuAudit }))
    if (uiSwitchAudit.atlasButtons.length !== 1) {
      assertionFailures.push(`Atlas should have only 1 button (close), found: ${uiSwitchAudit.atlasButtons.join(', ')}`)
    }
    if (menuAudit.menuInputs !== 0 || menuAudit.hasDisplayClarity || menuAudit.hasCruiseSpeed) {
      assertionFailures.push(`Normal mode leaked debug controls: ${JSON.stringify(menuAudit)}`)
    }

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
        texEnd: cruiseEndMeta.tex,
        repeatGeoDelta: totalGeoDelta,
        repeatTexDelta: totalTexDelta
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
    await browser?.close()
    preview.stop()
  }
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
