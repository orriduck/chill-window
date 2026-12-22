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
    const dot = page.locator('.atlas-world-svg [data-station-id="boston-south"] .atlas-station-dot').first()
    await dot.waitFor()
    const pt = await dot.boundingBox()
    await page.mouse.click(pt.x + pt.width / 2, pt.y + pt.height / 2)
    await action('board').waitFor()
  }
  const south = 'Boston South Station'
  const url = server.resolvedUrls.local[0] + '?mute=1'
  await page.goto(url)
  await ready()
  await action('continue').click()
  await station(south, true)
  // Seed an untagged global save only in this throwaway profile.
  await page.evaluate(() => window.boarding.seedLegacy())
  await page.reload()
  await ready()
  const legacy = await station(south, false)
  // A missing terminal must never fall through to the global asset or
  // enable boarding on an empty track. Cancel returns to the saved ride.
  await page.route('**/boston-terminal.glb*', route => route.fulfill({ status: 503, body: '' }), { times: 1 })
  await action('choose-station').click()
  await row('boston-south').click()
  await page.getByRole('alert').filter({ hasText: 'Track 4 unavailable' }).waitFor()
  assert.equal(await action('board').isDisabled(), true)
  await action('cancel').click()
  assert.deepEqual((await station(south, false)).save, legacy.save)
  await page.evaluate(() => window.boarding.delayDecode())
  await action('choose-station').click()
  await row('boston-south').click()
  await page.waitForFunction(() => window.boarding.held())
  assert.equal(await action('board').isDisabled(), true)
  await action('cancel').click()
  assert.deepEqual((await station(south, false)).save, legacy.save)
  await action('choose-station').click()
  await row('boston-south').click()
  await page.waitForFunction(() => document.querySelector('[data-entry-action="board"]')?.disabled === false)
  await page.evaluate(() => window.boarding.release())
  await page.waitForFunction(() => window.boarding.disposed())
  const preview = await station(south, true)
  assert.deepEqual(preview.save, legacy.save)
  await action('cancel').click()
  assert.deepEqual((await station(south, false)).save, legacy.save)
  // Commit from the title screen too, then restore the untagged fixture
  // to exercise the in-ride map at the same chainage.
  await action('choose-station').click()
  await row('boston-south').click()
  await board()
  assert.equal((await station(south, true)).save.boston.route, 'south-nec-v1')
  await page.evaluate(() => window.boarding.seedLegacy())
  await page.reload()
  await ready()
  await station(south, false)
  await action('continue').click()
  await open()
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
  await row('portland-me').click()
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
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
