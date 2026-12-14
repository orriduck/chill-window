import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'

const OUT_DIR =
  process.env.CHILL_STAGE3_OUT_DIR ||
  '/Users/ruyyi/Library/Application Support/orca/chat-scratch/9b705c0e99f48b64cb72c10775e0b590/overnight-stage3'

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

async function waitFrames(page, n = 12) {
  await page.evaluate(
    (count) =>
      new Promise((res) => {
        let i = 0
        const step = () => (++i >= count ? res() : requestAnimationFrame(step))
        requestAnimationFrame(step)
      }),
    n
  )
}

async function run() {
  const port = 4193
  const url = `http://127.0.0.1:${port}/`
  const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], {
    stdio: ['ignore', 'pipe', 'pipe']
  })

  const consoleErrors = []
  const consoleWarnings = []
  const pageErrors = []
  const assertionFailures = []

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
        '--window-size=1440,900'
      ]
    })

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1.5
    })
    const page = await context.newPage()

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
      else if (msg.type() === 'warning') consoleWarnings.push(msg.text())
    })
    page.on('pageerror', (err) => pageErrors.push(err.message || String(err)))

    await page.goto(url, { waitUntil: 'networkidle' })
    await page.waitForFunction(
      () => Boolean(window.__CHILL_WINDOW_ENGINE__ && document.querySelector('.hud-shell')),
      null,
      { timeout: 45000 }
    )
    await page.evaluate(() => {
      window.__CHILL_WINDOW_ENGINE__.setTerrainSeedForTest(20261213)
    })

    const shots = []

    // 1. s3-01-edinburgh-sign-clock-fixed.png
    // Right-side-up EDINBURGH WAVERLEY NORTH sign + right-side-up live-time Swiss clock + open carriage sliding door + varied travelers!
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.jumpToStationDwell(3)
      e.setClimateForTest({ localSolarTime: 18.25, weather: 'rain', wetness: 0.92, snowCover: 0.02, freezeClock: true })
      e.setCameraMode('platform', true)
    })
    await waitFrames(page, 16)
    const shot1Path = resolve(OUT_DIR, 's3-01-edinburgh-sign-clock-fixed.png')
    await page.screenshot({ path: shot1Path })
    const diag1 = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
    shots.push({ file: 's3-01-edinburgh-sign-clock-fixed.png', path: shot1Path, bytes: statSync(shot1Path).size, draws: diag1.drawCalls, tris: diag1.triangles })
    console.log(`[SHOT] s3-01-edinburgh-sign-clock-fixed.png | draws=${diag1.drawCalls} tris=${diag1.triangles}`)

    // 2. s3-02-lounge-warm-desk-props.png
    // Warm 2700K lit Lounge hero desk, mug & book, sunbeams inside cabin, non-clipping props!
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setRouteDistanceForTest(2 * 35000 + 8200)
      e.setClimateForTest({ localSolarTime: 16.35, weather: 'clear', wetness: 0.08, snowCover: 0.45, freezeClock: true })
      e.setCarriage('lounge', true)
      e.setEnabledProps(['gramophone', 'sketchbook', 'blanket', 'lantern', 'fern', 'spyglass'])
      e.setCabinState({ lamps: true, stove: true, curtains: false })
      e.setCameraMode('window', true)
    })
    await waitFrames(page, 24)
    const shot2Path = resolve(OUT_DIR, 's3-02-lounge-warm-desk-props.png')
    await page.screenshot({ path: shot2Path })
    const diag2 = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
    shots.push({ file: 's3-02-lounge-warm-desk-props.png', path: shot2Path, bytes: statSync(shot2Path).size, draws: diag2.drawCalls, tris: diag2.triangles })
    console.log(`[SHOT] s3-02-lounge-warm-desk-props.png | draws=${diag2.drawCalls} tris=${diag2.triangles}`)

    // 3. s3-03-unified-foliage-and-pier-water.png
    // Unified Near/Mid/Far snow foliage with zero white-donut contrast + smooth fjord/river bank + bridge pier wet collars!
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setRouteDistanceForTest(35000 + 9920)
      e.setClimateForTest({ localSolarTime: 15.65, weather: 'clear', wetness: 0.06, snowCover: 0.84, freezeClock: true })
      e.setCarriage('lounge', true)
      e.setCameraMode('exterior', true)
    })
    await waitFrames(page, 18)
    const shot3Path = resolve(OUT_DIR, 's3-03-unified-foliage-and-pier-water.png')
    await page.screenshot({ path: shot3Path })
    const diag3 = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
    shots.push({ file: 's3-03-unified-foliage-and-pier-water.png', path: shot3Path, bytes: statSync(shot3Path).size, draws: diag3.drawCalls, tris: diag3.triangles, floatingTrees: diag3.groundContactAudit?.floatingTreeCount })
    console.log(`[SHOT] s3-03-unified-foliage-and-pier-water.png | draws=${diag3.drawCalls} tris=${diag3.triangles} float=${diag3.groundContactAudit?.floatingTreeCount}`)

    // 5. s3-05-tunnel-clean-arch.png
    // Clean tunnel portal arch with zero hanging snow veil! (Station 1 Zurich tunnel starts at s = 19,400m)
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setRouteDistanceForTest(19345)
      e.setClimateForTest({ localSolarTime: 14.5, weather: 'clear', wetness: 0.05, snowCover: 0.86, freezeClock: true })
      e.setCarriage('lounge', true)
      e.setCameraMode('exterior', true)
    })
    await waitFrames(page, 18)
    const shot5Path = resolve(OUT_DIR, 's3-05-tunnel-clean-arch.png')
    await page.screenshot({ path: shot5Path })
    const diag5 = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
    shots.push({ file: 's3-05-tunnel-clean-arch.png', path: shot5Path, bytes: statSync(shot5Path).size, draws: diag5.drawCalls, tris: diag5.triangles })
    console.log(`[SHOT] s3-05-tunnel-clean-arch.png | draws=${diag5.drawCalls} tris=${diag5.triangles}`)

    // 6. s3-06-bering-arctic-aurora-seaice.png
    // Bering Strait at 65.7°N with aurora, fractured sea ice, and insulated Arctic transit buildings!
    // Station 6 Bering Strait is at s = 6 * 35000 = 210000m (arctic-hub with insulated transit modules + fractured frozen sea ice + 65.7°N aurora!)
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.jumpToStationDwell(6)
      e.setClimateForTest({ localSolarTime: 22.8, weather: 'clear', wetness: 0.05, snowCover: 0.92, freezeClock: true })
      e.setCameraMode('exterior', true)
    })
    await waitFrames(page, 20)
    const shot6Path = resolve(OUT_DIR, 's3-06-bering-arctic-aurora-seaice.png')
    await page.screenshot({ path: shot6Path })
    const diag6 = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
    shots.push({ file: 's3-06-bering-arctic-aurora-seaice.png', path: shot6Path, bytes: statSync(shot6Path).size, draws: diag6.drawCalls, tris: diag6.triangles })
    console.log(`[SHOT] s3-06-bering-arctic-aurora-seaice.png | draws=${diag6.drawCalls} tris=${diag6.triangles}`)

    // 4. s3-04-narrow-1024-menu-sticky.png
    // 1024×680 Menu scrolled down with sticky header + × button clearly visible + unwrapped shortcuts!
    await page.setViewportSize({ width: 1024, height: 680 })
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.jumpToStationDwell(1)
      e.setClimateForTest({ localSolarTime: 13.0, weather: 'clear', wetness: 0.04, snowCover: 0.88, freezeClock: true })
      e.setCameraMode('window', true)
      e.setActiveDrawer('menu')
    })
    await waitFrames(page, 12)
    const stickyMetrics = await page.evaluate(() => {
      const drawer = document.querySelector('.menu-drawer')
      if (!drawer) return { ok: false, reason: 'no drawer' }
      drawer.scrollTop = drawer.scrollHeight
      const dRect = drawer.getBoundingClientRect()
      const header = drawer.querySelector('.drawer-header')
      const closeBtn = drawer.querySelector('.nordic-close-btn')
      const hRect = header ? header.getBoundingClientRect() : null
      const cRect = closeBtn ? closeBtn.getBoundingClientRect() : null
      const kbds = Array.from(drawer.querySelectorAll('.keybind-kbd')).map((el) => ({
        text: el.textContent,
        height: Math.round(el.getBoundingClientRect().height)
      }))
      return {
        ok: true,
        scrollTop: Math.round(drawer.scrollTop),
        drawerTop: Math.round(dRect.top),
        headerTop: hRect ? Math.round(hRect.top) : -1,
        closeVisible: Boolean(cRect && cRect.top >= dRect.top && cRect.bottom <= dRect.bottom),
        kbds
      }
    })
    await waitFrames(page, 6)
    const shot4Path = resolve(OUT_DIR, 's3-04-narrow-1024-menu-sticky.png')
    await page.screenshot({ path: shot4Path })
    shots.push({ file: 's3-04-narrow-1024-menu-sticky.png', path: shot4Path, bytes: statSync(shot4Path).size, stickyMetrics })
    console.log(`[SHOT] s3-04-narrow-1024-menu-sticky.png | sticky=${JSON.stringify(stickyMetrics)}`)

    if (!stickyMetrics.ok || !stickyMetrics.closeVisible) {
      assertionFailures.push(`Sticky menu header failed on 1024x680: ${JSON.stringify(stickyMetrics)}`)
    }
    const wrappedKbd = (stickyMetrics.kbds || []).find((k) => k.height > 20)
    if (wrappedKbd) {
      assertionFailures.push(`Shortcut label wrapped: ${JSON.stringify(wrappedKbd)}`)
    }

    await browser.close()

    for (const sh of shots) {
      if (typeof sh.draws === 'number' && sh.draws > 220) {
        assertionFailures.push(`${sh.file} drawCalls=${sh.draws} exceeded 220`)
      }
    }

    if (consoleErrors.length > 0) assertionFailures.push(`consoleErrors=${consoleErrors.length}`)
    if (consoleWarnings.length > 0) assertionFailures.push(`consoleWarnings=${consoleWarnings.length}`)
    if (pageErrors.length > 0) assertionFailures.push(`pageErrors=${pageErrors.length}`)

    const report = {
      timestamp: new Date().toISOString(),
      shots,
      stickyMetrics,
      consoleErrors,
      consoleWarnings,
      pageErrors,
      assertionFailures
    }
    const reportPath = resolve(OUT_DIR, 'stage3-polish-report.json')
    writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8')
    console.log(`[REPORT] Saved to ${reportPath}`)
    if (assertionFailures.length > 0) {
      console.error('ASSERTION FAILURES:', assertionFailures)
      process.exitCode = 1
    } else {
      console.log('ALL STAGE 3 VISUAL & UI POLISH CHECKS PASSED!')
    }
  } finally {
    server.kill('SIGTERM')
  }
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
