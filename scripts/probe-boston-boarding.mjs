// CPU-only UI regression. Vite serves a private entry with the normal React
// controls, store, motion, camera, models and streamer, without a GPU context.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const server = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error',
  cacheDir: '.cache/boston-ui/vite',
  plugins: [{
    name: 'cpu-boarding-probe',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/src/main.tsx')) return
      if (!code.includes('engine.init()')) throw new Error('CPU probe entry changed')
      return `import { boot } from '/scripts/lib/bostonCpuBoot.mjs'\n${code.replace('engine.init()', 'boot(engine)')}`
    }
  }]
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome', headless: true,
    args: ['--disable-gpu', '--disable-webgpu', '--disable-software-rasterizer', '--disable-gpu-compositing']
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  const errors = []
  const retiredAssets = []
  page.on('request', req => {
    if (/boston-south\/.*\/(scene|hero-station)\.glb/.test(req.url())) retiredAssets.push(req.url())
  })
  page.on('pageerror', error => { errors.push(String(error)); console.error(error.stack) })
  page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text()) })
  const action = name => page.locator(`[data-entry-action="${name}"]`)
  const row = id => page.locator(`[data-station-row="${id}"]`)
  const open = () => page.locator('[data-solari-block="next-station"]').click()
  const state = () => page.evaluate(() => window.boarding.state())
  const ready = async () => {
    await action('continue').waitFor({ timeout: 45000 })
    await page.waitForFunction(() => window.boarding.ready())
  }
  const station = async (name, local) => {
    await page.waitForFunction(name => window.boarding.ready() && window.boarding.state().name === name, name)
    const v = await state()
    console.log(name, v.local ? 'local' : 'global', 'hero', v.count, 'pin', v.pin, 'gap', v.clearance, 'roads', v.roadsBound)
    assert.equal(await page.evaluate(() => window.boarding.mixed()), false)
    assert.equal(v.local, local)
    assert.equal(v.tag, local)
    assert.equal(v.pidLocal, local)
    assert.equal(v.roadsBound, name === south)
    assert.equal(v.count, name === 'Boston South Station' ? 1 : 0)
    assert.equal(v.buffers, local ? 13 : 0)
    assert.equal(v.closedHall, local, JSON.stringify(v))
    if (local) {
      assert.ok(v.pin < .01 && Math.abs(v.clearance - 5.31) < .02)
      assert.ok(v.lamp < .01 && v.traveler < .01)
      assert.equal(v.doors, false)
      assert.equal(v.sign, true)
      assert.equal(v.negative, true)
      assert.ok(v.tracks && v.district && v.corridor, JSON.stringify(v))
    }
    return v
  }
  const board = async () => {
    await action('board').click()
    await page.waitForFunction(() => window.boarding.committed())
  }
  const pickDot = async () => {
    // The map opens on one leg; a click on open map shows the whole route.
    await page.locator('.atlas-world-svg').click({ position: { x: 12, y: 12 } })
    await page.waitForTimeout(1200)
    const dot = page.locator('.atlas-world-svg [data-station-id="boston-south"] .atlas-station-dot').first()
    await dot.waitFor()
    const pt = await dot.boundingBox()
    await page.mouse.click(pt.x + pt.width / 2, pt.y + pt.height / 2)
    await page.locator('[data-atlas-start]').click()
    await action('board').waitFor()
  }
  const south = 'Boston South Station'
  const url = server.resolvedUrls.local[0] + '?mute=1&stations=all'
  await page.goto(url)
  await ready()
  await action('continue').click()
  await station(south, true)
  // Seed only this throwaway profile. Keep an unaffected ride while
  // checking failures, stale decodes and cancel before committing.
  const limits = await page.evaluate(() => window.boarding.limits)
  console.log('service boundaries', limits)
  const disk = () => page.evaluate(() => localStorage.getItem('chill-window:journey-progress:v2'))
  const seed = s => page.evaluate(s => window.boarding.seedLegacy(s), s)
  const portland = 'Portland (ME)'
  await seed(limits.portland)
  await page.reload()
  await ready()
  const legacy = await station(portland, false)
  // A missing terminal must never fall through to the global asset or
  // enable boarding on an empty track. Cancel returns to the saved ride.
  // Remove only this test profile's cached terminal before simulating an outage.
  await page.evaluate(async () => {
    for (const key of await caches.keys()) {
      const cache = await caches.open(key)
      for (const req of await cache.keys()) if (req.url.endsWith('/boston-terminal.glb')) await cache.delete(req)
    }
  })
  await page.route('**/boston-terminal.glb*', route => route.fulfill({ status: 503, body: '' }), { times: 1 })
  await action('choose-station').click()
  await row('boston-south').click(); await page.locator('[data-atlas-start]').click()
  await page.getByRole('alert').filter({ hasText: 'Track 4 unavailable' }).waitFor()
  assert.equal(await action('board').isDisabled(), true)
  await action('cancel').click()
  assert.deepEqual((await station(portland, false)).save, legacy.save)
  await page.evaluate(() => window.boarding.delayDecode())
  await action('choose-station').click()
  await row('boston-south').click(); await page.locator('[data-atlas-start]').click()
  await page.waitForFunction(() => window.boarding.held())
  assert.equal(await action('board').isDisabled(), true)
  await action('cancel').click()
  assert.deepEqual((await station(portland, false)).save, legacy.save)
  await action('choose-station').click()
  await row('boston-south').click(); await page.locator('[data-atlas-start]').click()
  await page.waitForFunction(() => document.querySelector('[data-entry-action="board"]')?.disabled === false)
  await page.evaluate(() => window.boarding.release())
  await page.waitForFunction(() => window.boarding.disposed())
  const preview = await station(south, true)
  assert.deepEqual(preview.save, legacy.save)
  await action('cancel').click()
  assert.deepEqual((await station(portland, false)).save, legacy.save)
  await action('choose-station').click()
  await row('boston-south').click(); await page.locator('[data-atlas-start]').click()
  await board()
  assert.equal((await station(south, true)).save.boston.route, 'south-nec-v1')
  // Migration is visible before Continue. A preview, even fully loaded,
  // must not write to storage. Continue commits once, with the route tag.
  for (const s of [limits.south, limits.providence + 100, limits.portland - 100]) {
    await seed(s)
    await page.evaluate(() => localStorage.setItem('chill-window:car-interiors:v1',
      JSON.stringify({ lounge: { activeSeatIndex: 2 } })))
    const before = await disk()
    await page.reload()
    await ready()
    assert.deepEqual(await page.evaluate(() => window.boarding.initial),
      { s: limits.south, speed: 0, local: true, station: 'boston-south', next: 'boston-south' })
    await station(south, true)
    await page.getByText(/Restored at Boston South/).waitFor()
    await page.evaluate(() => window.boarding.adjustVolume())
    if (s === limits.south) {
      await action('choose-station').click()
      await row('portland-me').click(); await page.locator('[data-atlas-start]').click()
      await page.waitForFunction(() => document.querySelector('[data-entry-action="board"]')?.disabled === false)
      await action('cancel').click()
      await station(south, true)
    }
    assert.equal(await disk(), before)
    await action('continue').click()
    await page.waitForFunction(() => window.boarding.committed())
    assert.deepEqual(await page.evaluate(() => window.boarding.prefs()), { seat: 2, rails: .42, radio: .37 })
    const written = JSON.parse(await disk())
    assert.equal(written.boston.route, 'south-nec-v1')
    assert.equal(written.routeDistanceM, limits.savedSouth)
    assert.equal(written.backgroundTrack, 'glass-and-iron')
    assert.deepEqual(written.visitedStationIds, ['zurich-hb', 'boston-south'])
    await page.reload()
    await ready()
    await station(south, true)
    assert.equal(await page.getByText(/Restored at Boston South/).count(), 0)
    assert.deepEqual(JSON.parse(await disk()), written)
    assert.equal(await page.evaluate(() => window.boarding.prefs().seat), 2)
    await action('continue').click()
  }
  await open()
  assert.doesNotMatch(await row('portland-me').textContent(), /From Boston/)
  await row('providence').click(); await page.locator('[data-atlas-start]').click()
  await board()
  const end = await station('Providence', false)
  assert.equal(end.ended, true)
  await page.locator('[data-solari-block="next-station"]').filter({ hasText: 'Transfer' }).waitFor()
  await open()
  await page.getByText('End of route · Choose a station', { exact: true }).waitFor()
  await pickDot()
  await board()
  const saved = (await station(south, true)).save
  assert.equal(saved.boston.route, 'south-nec-v1')
  assert.ok(saved.visitedStationIds.includes('zurich-hb'))
  await page.reload()
  await ready()
  assert.equal((await station(south, true)).save.boston.route, 'south-nec-v1')
  await action('continue').click()
  await open()
  await row('portland-me').waitFor()
  assert.ok((await state()).mapOK)
  assert.match(await row('boston-south').textContent(), /Track 4 · Back Bay → Route 128/)
  await row('portland-me').click(); await page.locator('[data-atlas-start]').click()
  await board()
  assert.equal((await station('Portland (ME)', false)).save.boston, undefined)
  await open()
  await pickDot()
  await board()
  await station(south, true)
  await page.waitForFunction(() => window.boarding.state().next === 'Back Bay' && window.boarding.state().travel > 1)
  const dep = await state()
  assert.ok(dep.clearance > 6.3 && dep.negative && !dep.doors && dep.pidLocal && dep.pidBackBay)
  console.log('Back Bay', dep.travel, dep.clearance)
  assert.deepEqual(retiredAssets, [])
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
