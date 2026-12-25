// Jump away from a kit station: enter at Zurich HB, wait for its kit, start from another station in the Itinerary,
// then check every frame until one second after boarding that the Zurich kit is no longer held (it used to fade out
// over 2.5 s around the new stop, drawn in the old spline frame).
//   node scripts/probe-kit-jump.mjs [id of an open station, default salzburg-hbf]
// Serves dist/ (run `npm run build` first). Exits 1 when the old kit is still held after the jump.

import { launchWebGpuBrowser, startPreview } from './lib/browser.mjs'

const target = process.argv[2] || 'salzburg-hbf'
const preview = await startPreview(4231)
const { browser, context } = await launchWebGpuBrowser({ width: 1280, height: 800, dpr: 1 })
const page = await context.newPage()
page.setDefaultTimeout(30_000)
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
let failed = false
try {
  await page.goto(preview.url, { waitUntil: 'domcontentloaded' })
  const entry = page.locator('[data-entry-action="continue"]')
  await entry.waitFor({ state: 'visible', timeout: 90_000 })
  await page.locator('.hud-shell').waitFor({ state: 'attached', timeout: 90_000 })
  await entry.click()
  await page.waitForFunction(() => {
    const kit = window.__CHILL_WINDOW_ENGINE__?.getStationSurroundingsDiagnostics?.()?.stations?.[0]
    return kit?.id === 'zurich-hb' && kit.reveal >= 1
  }, null, { timeout: 60_000 })
  await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setActiveDrawer('route'))
  await page.locator(`[data-station-row="${target}"]`).click()
  await page.evaluate((id) => {
    const log = (window.__kitJump = { frames: 0, held: [] })
    let jumped = false
    const step = () => {
      const kits = window.__CHILL_WINDOW_ENGINE__.getStationSurroundingsDiagnostics()?.stations ?? []
      jumped ||= kits.some((k) => k.id === id)
      if (jumped) {
        const old = kits.find((k) => k.id === 'zurich-hb')
        if (old) log.held.push({ frame: log.frames, state: old.state, reveal: old.reveal })
        log.frames++
      }
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }, target)
  await page.locator('[data-atlas-start]').click()
  await page.locator('[data-entry-action="board"]').click()
  await page.locator('[data-entry-action="board"]').waitFor({ state: 'detached', timeout: 90_000 })
  await page.waitForTimeout(1000)
  const { frames, held } = await page.evaluate(() => window.__kitJump)
  failed = frames < 45 || held.length > 0 || errors.length > 0
  console.log(JSON.stringify({ target, frames, framesWithZurichKit: held.length, first: held[0] ?? null, errors: errors.slice(0, 3) }))
} finally {
  await browser.close()
  preview.stop()
}
process.exit(failed ? 1 : 0)
