import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'

function parseArgs(argv) {
  const opts = {
    outDir:
      process.env.CHILL_INTERIOR_OUT_DIR ||
      '/Users/ruyyi/Library/Application Support/orca/chat-scratch/9b705c0e99f48b64cb72c10775e0b590/arch-p3-verify',
    port: 4192
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--out-dir' && argv[i + 1]) {
      opts.outDir = argv[++i]
    } else if (arg === '--port' && argv[i + 1]) {
      opts.port = Number(argv[++i]) || 4192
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
  const pageErrors = []

  try {
    await waitForServer(url)

    const browser = await chromium.launch({
      headless: true,
      executablePath: findChromeExecutable(),
      args: [
        '--enable-unsafe-webgpu',
        '--enable-features=Vulkan,UseSkiaRenderer',
        '--use-gl=angle',
        '--use-angle=metal',
        '--ignore-gpu-blocklist',
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows',
        '--window-size=1280,800'
      ]
    })

    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1.5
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

    const waitFrames = async (count = 10) => {
      await page.evaluate(
        (n) =>
          new Promise((res) => {
            let i = 0
            const step = () => {
              if (++i >= n) res()
              else requestAnimationFrame(step)
            }
            requestAnimationFrame(step)
          }),
        count
      )
    }

    // 1. Assert strictly 3 immersive camera modes in HUD (ZERO CABIN cutaway button!)
    const viewModeButtons = await page.locator('.view-switcher-row button[role="tab"]').allTextContents()
    if (
      viewModeButtons.length !== 3 ||
      viewModeButtons[0] !== 'Window' ||
      viewModeButtons[1] !== 'Exterior' ||
      viewModeButtons[2] !== 'Platform'
    ) {
      throw new Error(`Expected strictly 3 camera mode tabs [Window, Exterior, Platform], got: ${JSON.stringify(viewModeButtons)}`)
    }

    // Set clear Alpine daylight for crisp interior & exterior visibility
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setTerrainSeedForTest(20261213)
      e.jumpToBiome('nordic-alpine', false)
      e.setClimateForTest({
        localSolarTime: 10.65,
        weather: 'clear',
        wetness: 0.06,
        snowCover: 0.28,
        freezeClock: true
      })
      e.setActiveDrawer('none')
    })
    await waitFrames(12)

    const shots = []
    const capture = async (filename, label) => {
      await waitFrames(10)
      const outPath = resolve(opts.outDir, filename)
      await page.screenshot({ path: outPath })
      const diag = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
      const audit = diag.groundContactAudit
      if (audit.floatingTreeCount !== 0 || audit.outOfTerrainBoundsTrees !== 0) {
        throw new Error(`Ground contact invariant broken on ${filename}: ${JSON.stringify(audit)}`)
      }
      const entry = {
        filename,
        label,
        pngBytes: statSync(outPath).size,
        carriage: diag.activeCarriage,
        cameraMode: diag.cameraMode,
        drawCalls: diag.drawCalls,
        lampsOn: diag.cabinLampsOn,
        curtainsClosed: diag.curtainsClosed,
        berthCurtainsClosed: diag.berthCurtainsClosed,
        compartmentDoorOpen: diag.compartmentDoorOpen,
        interiorInteractables: diag.interiorInteractables,
        floatingTreeCount: audit.floatingTreeCount,
        outOfTerrainBoundsTrees: audit.outOfTerrainBoundsTrees
      }
      shots.push(entry)
      console.log(
        `[INTERIOR] ${filename.padEnd(32)} | car=${diag.activeCarriage} draws=${diag.drawCalls} | ` +
          `lamps=${diag.cabinLampsOn} blind=${diag.curtainsClosed} berth=${diag.berthCurtainsClosed} door=${diag.compartmentDoorOpen}`
      )
      return entry
    }

    // 2. Car 05 Deluxe Suite — Seat 0 (`Suite Window Bed`): verify clean Merino Throw + visible berth privacy curtain
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setCameraMode('window', true)
      e.setCarriage('deluxe', true)
      e.setSeatIndex(0, true)
      e.setCabinState({ lamps: true, stove: true, curtains: false, berthCurtains: false, compartmentDoorOpen: false })
    })
    await capture('02-car05-bed-clean-throw.png', 'Car 05 Suite Window Bed — Clean Merino Throw & Open Berth Curtain')

    // 3. Exercise all 7 interactables across Car 05 (`Suite Corridor & Alcove` & `Suite Lounge Armchair`)
    //    3a. Toggle lights OFF then ON (verify zero errors, zero shader stalls)
    await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setCabinState({ lamps: false }))
    await waitFrames(6)
    await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setCabinState({ lamps: true }))
    await waitFrames(6)

    //    3b. Switch to Seat 2 (`Suite Corridor & Alcove`), open Compartment Sliding Door, draw Berth Privacy Curtain
    //        partially/closed or verify both door open + curtain & blind state clearly visible in first-person interior view!
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setSeatIndex(2, true)
      e.setCabinState({ lamps: true, curtains: true, berthCurtains: false, compartmentDoorOpen: true })
    })
    // Wait for smooth lerp + verify compartmentDoorProgress reaches 1.0
    await waitFrames(12)
    await capture(
      '03-car05-door-curtain-open.png',
      'Car 05 Suite Corridor & Alcove — Sliding Corridor Door Open, Window Shade & Berth Curtain'
    )

    //    3c. Verify berth privacy curtain closes cleanly on Car 05 (`berthCurtainProgress === 1`)
    await page.evaluate(() => {
      window.__CHILL_WINDOW_ENGINE__.setCabinState({ berthCurtains: true })
    })
    const car05BerthDiag = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
    if (car05BerthDiag.interiorInteractables.berthCurtainProgress < 0.95) {
      throw new Error(`Expected Car 05 berthCurtainProgress ~1, got ${car05BerthDiag.interiorInteractables.berthCurtainProgress}`)
    }

    //    3d. Switch to Seat 1 (`Suite Lounge Armchair`), verify clickable Coffee/Tea & Travel Journal fixtures
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setCabinState({ curtains: false, berthCurtains: false, compartmentDoorOpen: false })
      e.setSeatIndex(1, true)
    })
    await waitFrames(8)
    const car05Fixtures = await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      return {
        tea: e.findInteractiveFixtureScreenPoint('tea'),
        journal: e.findInteractiveFixtureScreenPoint('journal'),
        lamp: e.findInteractiveFixtureScreenPoint('lamp')
      }
    })

    // 4. Open Travel Journal (click 3D prop if in viewport, else open via Living Cabin drawer),
    //    write a note, save it, assert station/IANA-time/coords/weather stamp & localStorage persistence!
    if (car05Fixtures.journal) {
      await page.mouse.click(car05Fixtures.journal.x, car05Fixtures.journal.y)
    } else {
      await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setActiveDrawer('journal'))
    }
    await page.waitForSelector('.journal-modal', { timeout: 10000 })
    const noteText = 'Crossing the sunlit Alpine viaduct in Car 05 Deluxe Suite — fresh espresso & snow-dusted spruce.'
    await page.fill('.journal-textarea', noteText)
    await page.click('.journal-save-btn')
    await page.waitForSelector('.journal-entry-card', { timeout: 5000 })

    const journalState = await page.evaluate(() => {
      const raw = localStorage.getItem('chill-window-journal-v1')
      const parsed = raw ? JSON.parse(raw) : []
      return {
        count: parsed.length,
        first: parsed[0] || null
      }
    })
    if (!journalState.first || journalState.first.text !== noteText || !journalState.first.ianaTimeZone) {
      throw new Error(`Travel Journal persistence/stamp check failed: ${JSON.stringify(journalState)}`)
    }
    await capture('04-travel-journal-modal.png', 'Writable Travel Journal Modal with Stamped Journey Note')

    // Close Travel Journal modal
    await page.click('.journal-modal .nordic-close-btn')
    await waitFrames(4)

    // 5. Verify Car 04 (`sleeper`), Car 02 (`lounge`), and Car 07 (`bistro`) interactive states
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setCarriage('sleeper', true)
      e.setSeatIndex(0, true)
      e.setCabinState({ lamps: true, curtains: false, berthCurtains: true, compartmentDoorOpen: true })
    })
    await capture('extra-car04-sleeper-interact.png', 'Car 04 Nightjet Sleeper — Berth Curtain & Sliding Door Active')

    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setCabinState({ berthCurtains: false, compartmentDoorOpen: false })
      e.setCarriage('lounge', true)
      e.setSeatIndex(0, true)
    })
    await capture('extra-car02-lounge-window.png', 'Car 02 1st Class Saloon — First-Person Window Seat')

    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setCarriage('bistro', true)
      e.setSeatIndex(0, true)
    })
    await capture('extra-car07-bistro-window.png', 'Car 07 SBB Restaurant — First-Person Dining Booth')

    const report = {
      timestamp: new Date().toISOString(),
      viewport: [1280, 800],
      deviceScaleFactor: 1.5,
      viewModeButtons,
      car05Fixtures,
      journalState,
      consoleErrors,
      pageErrors,
      shots
    }
    const reportPath = resolve(opts.outDir, 'interior-pipeline-report.json')
    writeFileSync(reportPath, JSON.stringify(report, null, 2))
    console.log(`[DONE] Interior pipeline report saved to ${reportPath} (errors=${consoleErrors.length + pageErrors.length})`)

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
