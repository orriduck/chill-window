// Atlas jump away from a kit station: enter at Zurich HB, wait for its kit, board another station from the atlas,
// then check every frame for a second that the Zurich kit is no longer held (it used to fade out over 2.5 s around
// the new stop, drawn in the old spline frame).
//   node scripts/probe-kit-jump.mjs ["Board at" station name, default Shanghai Hongqiao]
// Serves dist/ (run `npm run build` first). Exits 1 when the old kit is still held after the jump.

import { chromium } from 'playwright-core'
import { findChromeExecutable, startPreview } from './lib/browser.mjs'

const target = process.argv[2] || 'Shanghai Hongqiao'
const preview = await startPreview(4231)
const browser = await chromium.launch({
  headless: true,
  executablePath: findChromeExecutable(),
  args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan,UseSkiaRenderer', '--use-gl=angle', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--mute-audio', '--window-size=1280,800']
})
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
let failed = false
try {
  await page.goto(preview.url, { waitUntil: 'domcontentloaded' })
  const entry = page.locator('[data-entry-action="continue"]')
  await entry.waitFor({ state: 'visible', timeout: 90_000 })
  await entry.click()
  await page.waitForFunction(() => window.__CHILL_WINDOW_ENGINE__?.getStationSurroundingsDiagnostics?.()?.stations?.[0]?.reveal >= 1, null, { timeout: 60_000 })
  await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setActiveDrawer('route'))
  const row = page.getByRole('button', { name: `Board at ${target}` }).last()
  await row.waitFor({ state: 'visible', timeout: 10_000 })
  await row.click()
  const held = await page.evaluate(
    () =>
      new Promise((res) => {
        const seen = []
        let i = 0
        const step = () => {
          const k = window.__CHILL_WINDOW_ENGINE__.getStationSurroundingsDiagnostics()?.stations?.[0]
          if (k?.id === 'zurich-hb') seen.push({ frame: i, state: k.state, reveal: k.reveal })
          if (++i >= 45) res(seen)
          else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      })
  )
  failed = held.length > 0 || errors.length > 0
  console.log(JSON.stringify({ target, framesWithZurichKit: held.length, first: held[0] ?? null, errors: errors.slice(0, 3) }))
} finally {
  await browser.close()
  preview.stop()
}
process.exit(failed ? 1 : 0)
