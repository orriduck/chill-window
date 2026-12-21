import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'
import { waitForEngine, withMutedQuery } from './lib/browser.mjs'
import { computeAssetHashes } from './generate-asset-hashes.mjs'

function parseArgs(argv) {
  const opts = {
    outDir:
      process.env.CHILL_INTERIOR_OUT_DIR ||
      '/Users/ruyyi/Library/Application Support/orca/chat-scratch/9b705c0e99f48b64cb72c10775e0b590/v2.1.1-verify',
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
  const expectedAssetHashes = computeAssetHashes(process.cwd())

  const url = `http://127.0.0.1:${opts.port}/`
  const server = spawn('npx', ['vite', 'preview', '--port', String(opts.port), '--host', '127.0.0.1'], {
    stdio: ['ignore', 'pipe', 'pipe']
  })

  const consoleErrors = []
  const pageErrors = []
  const assetRequests = []
  const badAssetRequests = []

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
        '--mute-audio',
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
    page.on('response', (res) => {
      const reqUrl = res.url()
      try {
        const u = new URL(reqUrl)
        if (u.pathname.startsWith('/models/') || u.pathname.startsWith('/textures/')) {
          const h = u.searchParams.get('h')
          const expected = expectedAssetHashes[u.pathname]
          const hashOk = Boolean(h && expected && h === expected)
          const statusOk = res.status() === 200
          const rec = {
            path: u.pathname,
            query: u.search,
            status: res.status(),
            hashOk,
            expected: expected || null
          }
          assetRequests.push(rec)
          if (!hashOk || !statusOk) {
            badAssetRequests.push(rec)
          }
        }
      } catch {
        // ignore non-HTTP URLs
      }
    })

    await page.goto(withMutedQuery(url), { waitUntil: 'networkidle' })
    await waitForEngine(page)
    await page.locator('[data-solari-block="view"]').click()
    await page.locator('.view-switcher-row').waitFor()

    const waitFrames = async (count = 8) => {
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

    // 1. Two player views in the HUD: Window and the far oblique Exterior
    const viewModeAria = await page
      .locator('.view-switcher-row button[role="tab"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
    if (viewModeAria.length !== 2 || viewModeAria[0] !== 'Window' || viewModeAria[1] !== 'Exterior') {
      throw new Error(`Expected camera view tabs [Window, Exterior], got: ${JSON.stringify(viewModeAria)}`)
    }

    // Send both clicks before the first crossfade finishes. A locator retry can mask a blocked chip.
    const coach = id => page.locator(`.view-drawer [data-carriage="${id}"]`)
    await coach('sleeper').hover()
    const targets = await Promise.all(['sleeper', 'lounge'].map(id => coach(id).boundingBox()))
    for (const box of targets) {
      if (!box) throw new Error('Missing carriage chip')
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    }
    await page.evaluate(async () => {
      await document.activeViewTransition?.finished
      await document.getElementById('scene-canvas').activeViewTransition?.finished
    })
    if (await coach('lounge').getAttribute('aria-checked') !== 'true') {
      throw new Error('Rapid Car 04 → 02 clicks lost the return to Car 02')
    }
    await page.locator('.view-drawer [aria-label="Close View"]').click()

    // A chair on the other side of the table must be usable before the player pans.
    // Validate the eye and its local viewing axis, not just the selected index in the store.
    for (const seat of [2, 0]) {
      const pt = await page.evaluate(index => window.__CHILL_WINDOW_ENGINE__.findSeatTriggerScreenPoint(index), seat)
      if (!pt) throw new Error(`Cannot reach facing chair ${seat} from the resting view`)
      await page.mouse.click(pt.x, pt.y)
      await page.waitForFunction(index => {
        const e = window.__CHILL_WINDOW_ENGINE__
        return !e.getCameraDiagnostics().isTransitioning && e.auditInteriorViewpoint().seatIndex === index
      }, seat, { timeout: 5000 })
      const result = await page.evaluate(() => {
        const e = window.__CHILL_WINDOW_ENGINE__
        const [, , z, qx, qy] = e.getCameraPoseForTest()
        return { z, forward: 2 * (qx * qx + qy * qy) - 1, blocked: e.auditInteriorViewpoint().occluded }
      })
      const sign = seat === 0 ? 1 : -1
      if (result.blocked || sign * result.z >= 0 || sign * result.forward <= 0) {
        throw new Error(`Invalid chair ${seat} pose: ${JSON.stringify(result)}`)
      }
      const lamp = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.findInteractiveFixtureScreenPoint('lamp'))
      if (!lamp) throw new Error(`No lamp in the resting view at chair ${seat}`)
      await page.mouse.click(lamp.x, lamp.y)
      const on = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics().cabinLampsOn)
      if (on !== (seat === 0)) throw new Error(`Light switch failed at chair ${seat}`)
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
      e.setCameraMode('window', true)
      e.setCabinState({ lamps: true, stove: true, curtains: false, berthCurtains: false, compartmentDoorOpen: false })
    })
    await waitFrames(12)

    const shots = []
    const capture = async (filename, label) => {
      await waitFrames(6)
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
        floatingTreeCount: audit.floatingTreeCount,
        outOfTerrainBoundsTrees: audit.outOfTerrainBoundsTrees
      }
      shots.push(entry)
      console.log(
        `[CAPTURE] ${filename.padEnd(28)} | car=${diag.activeCarriage.padEnd(7)} draws=${String(diag.drawCalls).padStart(3)} | ` +
          `${(entry.pngBytes / 1024).toFixed(0)} KB`
      )
      return entry
    }

    // 2. FULL 4-CAR × ALL-SEAT × (0° & 180°) MATRIX SWEEP
    const carriages = ['lounge', 'sleeper', 'deluxe', 'bistro']
    const matrixResults = []
    const matrixFailures = []
    const keyShotMap = new Map([
      ['lounge:2:0', { file: '06-car02-reverse.png', label: 'Car 02 · Facing window chair' }],
      ['lounge:0:0', { file: '01-car02-0deg.png', label: 'Car 02 · 1st Class Saloon (Seat 0 · 0°)' }],
      ['sleeper:0:0', { file: '02-car04-bunk-0deg.png', label: 'Car 04 · Nightjet Sleeper Compartment (Seat 0 · 0°)' }],
      ['deluxe:0:0', { file: '03-car05-bed-0deg.png', label: 'Car 05 · Deluxe Suite Window Bed (Seat 0 · 0°)' }],
      ['deluxe:1:180', { file: '04-car05-lounge-180deg.png', label: 'Car 05 · Deluxe Suite Lounge Armchair Lookback (Seat 1 · 180°)' }],
      ['bistro:0:0', { file: '05-car07-bistro-0deg.png', label: 'Car 07 · SBB Restaurant Dining Booth (Seat 0 · 0°)' }]
    ])

    console.log('\n=== 4-Carriage × All-Seat 0°/180° Matrix Sweep ===')
    for (const carId of carriages) {
      await page.evaluate((id) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        e.setCameraMode('window', true)
        e.setCarriage(id, true)
        e.setCabinState({ lamps: true, stove: true, curtains: false, berthCurtains: false, compartmentDoorOpen: false })
        e.setEnabledProps(['gramophone', 'sketchbook', 'blanket', 'lantern', 'fern', 'spyglass'])
      }, carId)
      await waitFrames(4)

      const seatCount = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.auditInteriorViewpoint(0.55).seatCount)

      for (let seatIdx = 0; seatIdx < seatCount; seatIdx++) {
        for (const yawDeg of [0, 180]) {
          await page.evaluate(
            ({ sIdx, yaw }) => {
              const e = window.__CHILL_WINDOW_ENGINE__
              e.setSeatIndex(sIdx, true)
              e.setWindowLookForTest(yaw, 0)
            },
            { sIdx: seatIdx, yaw: yawDeg }
          )
          await waitFrames(4)

          const res = await page.evaluate(() => {
            const e = window.__CHILL_WINDOW_ENGINE__
            const vp = e.auditInteriorViewpoint(0.55)
            const diag = e.getVisualDiagnostics()
            return {
              ...vp,
              drawCalls: diag.drawCalls,
              floatingTreeCount: diag.groundContactAudit.floatingTreeCount,
              outOfTerrainBoundsTrees: diag.groundContactAudit.outOfTerrainBoundsTrees
            }
          })
          matrixResults.push(res)

          const distStr = res.centerHitDistM === null ? 'sky/open' : `${res.centerHitDistM.toFixed(3)}m (${res.centerHitName})`
          const status =
            !res.occluded &&
            res.duplicatePropIds.length === 0 &&
            res.teaServiceCount === 1 &&
            res.journalCount === 1 &&
            res.glbSocketPropsCount === res.totalMountedProps &&
            res.floatingTreeCount === 0 &&
            res.outOfTerrainBoundsTrees === 0
              ? 'PASS'
              : 'FAIL'

          console.log(
            `  [${status}] ${carId.padEnd(7)} seat=${seatIdx} (${res.seatLabel.padEnd(24)}) yaw=${String(yawDeg).padStart(3)}° | ` +
              `center=${distStr.padEnd(36)} | sockets=${res.glbSocketPropsCount}/${res.totalMountedProps} tea=${res.teaServiceCount} jrn=${res.journalCount} draws=${res.drawCalls}`
          )

          if (res.occluded) {
            matrixFailures.push(
              `${carId} seat=${seatIdx} (${res.seatLabel}) yaw=${yawDeg}°: near-occlusion at ${res.centerHitDistM}m (< 0.55m) hitting '${res.centerHitName}'`
            )
          }
          if (res.duplicatePropIds.length > 0) {
            matrixFailures.push(`${carId}: duplicate prop IDs [${res.duplicatePropIds.join(', ')}]`)
          }
          if (res.teaServiceCount !== 1) {
            matrixFailures.push(`${carId}: expected 1 InteractiveTeaService, got ${res.teaServiceCount}`)
          }
          if (res.journalCount !== 1) {
            matrixFailures.push(`${carId}: expected 1 Travel Journal, got ${res.journalCount}`)
          }
          if (res.glbSocketPropsCount !== res.totalMountedProps) {
            matrixFailures.push(
              `${carId}: expected all ${res.totalMountedProps} props from GLB sockets, got ${res.glbSocketPropsCount}`
            )
          }
          if (res.floatingTreeCount !== 0 || res.outOfTerrainBoundsTrees !== 0) {
            matrixFailures.push(`${carId} seat=${seatIdx}: floatingTreeCount=${res.floatingTreeCount}`)
          }

          const key = `${carId}:${seatIdx}:${yawDeg}`
          const shotSpec = keyShotMap.get(key)
          if (shotSpec) {
            await capture(shotSpec.file, shotSpec.label)
          }
        }
      }
    }

    // 3. Exercise interactables (lights, berth curtain, compartment door, writable Travel Journal)
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setCarriage('deluxe', true)
      e.setSeatIndex(1, true)
      e.setWindowLookForTest(0, 0)
      e.setCabinState({ lamps: false })
    })
    await waitFrames(4)
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setCabinState({ lamps: true, berthCurtains: true, compartmentDoorOpen: true })
    })
    await waitFrames(6)
    const car05InteractDiag = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
    if (car05InteractDiag.interiorInteractables.berthCurtainProgress < 0.95) {
      matrixFailures.push(`Car 05 berthCurtainProgress expected ~1, got ${car05InteractDiag.interiorInteractables.berthCurtainProgress}`)
    }
    await page.evaluate(() => {
      window.__CHILL_WINDOW_ENGINE__.setCabinState({ berthCurtains: false, compartmentDoorOpen: false })
      window.__CHILL_WINDOW_ENGINE__.setActiveDrawer('journal')
    })
    await page.waitForSelector('.journal-modal', { timeout: 10000 })
    const noteText = 'v2.1.1 structural guard audit — all 4 carriages & sockets verified.'
    await page.fill('.journal-textarea', noteText)
    await page.click('.journal-save-btn')
    await page.waitForSelector('.journal-entry-card', { timeout: 5000 })
    const journalState = await page.evaluate(() => {
      const raw = localStorage.getItem('chill-window-journal-v1')
      const parsed = raw ? JSON.parse(raw) : []
      return { count: parsed.length, first: parsed[0] || null }
    })
    if (!journalState.first || journalState.first.text !== noteText || !journalState.first.ianaTimeZone) {
      matrixFailures.push(`Travel Journal persistence check failed: ${JSON.stringify(journalState)}`)
    }
    await page.click('.journal-modal .nordic-close-btn')

    // 4. Asset hash network check
    const hashedCount = assetRequests.filter((r) => r.hashOk && r.status === 200).length
    console.log(
      `\n[ASSET-HASH-NET] ${hashedCount}/${assetRequests.length} /models/* & /textures/* responses carried valid ?h=<sha256> (bad=${badAssetRequests.length})`
    )
    if (assetRequests.length === 0) {
      matrixFailures.push('No /models/* or /textures/* asset requests observed!')
    }
    if (badAssetRequests.length > 0) {
      matrixFailures.push(`Invalid/unhashed asset responses: ${JSON.stringify(badAssetRequests.slice(0, 5))}`)
    }

    const report = {
      timestamp: new Date().toISOString(),
      viewport: [1280, 800],
      deviceScaleFactor: 1.5,
      viewModeAria,
      matrixViewpointsChecked: matrixResults.length,
      matrixFailures,
      matrixResults,
      assetHashSummary: {
        totalRequests: assetRequests.length,
        validHashed200: hashedCount,
        badCount: badAssetRequests.length,
        badSamples: badAssetRequests.slice(0, 10)
      },
      journalState,
      consoleErrors,
      pageErrors,
      shots
    }
    const reportPath = resolve(opts.outDir, 'interior-pipeline-report.json')
    writeFileSync(reportPath, JSON.stringify(report, null, 2))
    console.log(
      `[DONE] Interior matrix report saved to ${reportPath} (viewpoints=${matrixResults.length}, failures=${matrixFailures.length}, errors=${consoleErrors.length + pageErrors.length})`
    )

    await browser.close()

    if (consoleErrors.length > 0 || pageErrors.length > 0 || matrixFailures.length > 0) {
      console.error('Interior pipeline audit FAILED:', { consoleErrors, pageErrors, matrixFailures })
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
