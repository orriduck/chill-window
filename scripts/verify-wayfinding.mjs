import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from 'node:net'
import { cpus, loadavg, platform, release } from 'node:os'
import { execFileSync } from 'node:child_process'
import { launchWebGpuBrowser, startPreview, assertAudioMuted, waitFrames } from './lib/browser.mjs'

// Run under /usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock. Each mode owns its browser and server.
const mobile = process.argv.includes('--mobile')
const perf = process.argv.includes('--perf')
const outArg = process.argv.indexOf('--out-dir')
const out = resolve(outArg >= 0 ? process.argv[outArg + 1] : `.verify/five-lanes-ui/${mobile ? 'mobile' : 'desktop'}`)
const portArg = process.argv.indexOf('--port')
const reservation = createServer()
await new Promise((resolvePort, reject) => {
  reservation.once('error', reject)
  reservation.listen(portArg >= 0 ? Number(process.argv[portArg + 1]) : 0, '127.0.0.1', resolvePort)
})
const port = reservation.address().port
await new Promise((close) => reservation.close(close))
mkdirSync(out, { recursive: true })
copyFileSync(new URL(import.meta.url), resolve(out, 'harness.mjs'))
process.env.npm_config_cache ??= resolve('.cache/npm')
const results = {
  gitHead: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  trackedWorktreeDirty: execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { encoding: 'utf8' }).trim() !== '',
  version: JSON.parse(readFileSync('package.json')).version,
  mode: mobile ? 'desktop Chrome touch emulation, 390x844' : 'desktop Chrome, 1440x900',
  environment: { cpu: cpus()[0]?.model, cores: cpus().length, os: `${platform()} ${release()}`, loadAverage: loadavg(), lockInode: statSync('/tmp/chill-window-gpu.lock').ino, backgroundLoad: 'An inherited iOS 17.2 simulator/WebKit workload remains running; this host is not performance-isolated.' },
  checks: [], errors: [], screenshots: [], performance: []
}
const preview = await startPreview(port)
let browser
let page
process.once('SIGTERM', () => {
  results.failure = 'The bounded probe received SIGTERM.'
  results.verdict = 'NOT VERIFIED'
  void (async () => {
    if (browser) await browser.close().catch(() => {})
    preview.stop()
    writeFileSync(resolve(out, 'results.json'), JSON.stringify(results, null, 2))
    process.exit(124)
  })()
})
const check = (name, condition) => { assert.ok(condition, name); results.checks.push(name) }
async function shot(name) {
  await page.waitForTimeout(260)
  await page.screenshot({ path: resolve(out, `${name}.png`) })
  results.screenshots.push(`${name}.png`)
}
const diagnostic = () => page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
try {
  const launched = await launchWebGpuBrowser({ width: mobile ? 390 : 1440, height: mobile ? 844 : 900, dpr: mobile ? 2 : 1 })
  browser = launched.browser
  results.browserVersion = browser.version()
  const context = mobile ? await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }) : launched.context
  page = await context.newPage()
  page.on('pageerror', (error) => results.errors.push(`page: ${error.message}`))
  page.on('console', (message) => { if (message.type() === 'error') results.errors.push(`console: ${message.text()}`) })
  const activate = (locator) => mobile ? locator.tap() : locator.click()
  await page.goto(preview.url, { waitUntil: 'domcontentloaded' })
  await page.locator('[data-entry-action="continue"]').waitFor({ timeout: 90000 })
  await page.locator('.hud-shell').waitFor({ state: 'attached', timeout: 90000 })
  results.start = await page.evaluate(() => ({
    version: document.querySelector('[data-testid="start-version"]')?.textContent,
    station: document.querySelector('.loading-screen .departure-name')?.innerText,
    entryCovered: (() => { const el = document.querySelector('[data-entry-action="continue"]'); const r = el.getBoundingClientRect(); return !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) })(),
    loadingMeterPresent: !!document.querySelector('.loading-cell'),
    ua: navigator.userAgent, touch: matchMedia('(pointer: coarse)').matches
  }))
  check('ready entry has no overlapping progress meter', !results.start.loadingMeterPresent && !results.start.entryCovered)
  check('start version matches build', results.start.version === `v${results.version}`)
  check('entry identifies the journey', !!results.start.station?.trim())
  await shot('start')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('.station-scene[data-ready=true]').waitFor()
  const background = page.locator('.station-portrait img')
  const staticBackground = await background.getAttribute('src')
  await page.waitForTimeout(250)
  check('reduced motion keeps the start background static', staticBackground === await background.getAttribute('src'))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  if (mobile) await activate(page.locator('[data-entry-action="continue"]'))
  else { await page.locator('[data-entry-action="continue"]').focus(); await page.keyboard.press('Enter') }
  await page.locator('.loading-screen').waitFor({ state: 'detached', timeout: 25000 })
  await waitFrames(page, 12)
  check('journey launched with native input', await page.locator('.hud-shell.is-entered').count() === 1)
  results.audio = await assertAudioMuted(page)
  results.renderer = await diagnostic()
  results.device = await page.evaluate(async () => {
    const adapter = await navigator.gpu?.requestAdapter()
    const info = adapter?.info
    return info ? { vendor: info.vendor, architecture: info.architecture, device: info.device, description: info.description } : null
  })
  await shot('ride')

  results.badges = await page.evaluate(() => {
    const rect = (selector) => { const r = document.querySelector(selector).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right } }
    return { first: rect('.wayfind-pill-telemetry'), second: rect('.wayfind-pill-controls'), blocks: Array.from(document.querySelectorAll('[data-solari-block]')).map((el) => ({ id: el.dataset.solariBlock, height: el.getBoundingClientRect().height, width: el.getBoundingClientRect().width })), viewportWidth: innerWidth }
  })
  check('core instrument order', results.badges.blocks.map((block) => block.id).join(',') === 'next-station,time,weather,speed,view,audio,options')
  check('all badge targets are at least 44px', results.badges.blocks.every((block) => block.height >= 44 && block.width >= 44))
  check('badges fit viewport', results.badges.first.x >= 0 && results.badges.first.right <= results.badges.viewportWidth + 1)
  if (mobile) {
    check('mobile instruments place the icon and reading on one line', await page.locator('.solari-block.is-telemetry').evaluateAll((buttons) =>
      buttons.length === 3 && buttons.every((button) => {
        const icon = button.querySelector('.wayfind-icon').getBoundingClientRect()
        const value = button.querySelector('.wayfind-value').getBoundingClientRect()
        const target = button.getBoundingClientRect()
        return icon.left >= target.left && icon.right <= value.left && value.right <= target.right
          && Math.abs(icon.y + icon.height / 2 - value.y - value.height / 2) < 1
      })
    ))
    check('mobile icon controls are 44px squares', results.badges.blocks.slice(-3).every((block) => block.width === 44 && block.height === 44))
    check('mobile controls have no visible text labels', await page.locator('.wayfind-pill-controls button').evaluateAll((buttons) => buttons.every((button) => button.innerText.trim() === '')))
  }
  const carousel = page.locator('.journey-carousel')
  const barBox = () => page.locator('.solari-bar').evaluate(bar => {
    const box = bar.getBoundingClientRect()
    const name = bar.querySelector('.solari-text-face:not(.is-leaving)')
    return { width: box.width, offset: box.x + box.width / 2 - innerWidth / 2, cut: name.scrollWidth > name.clientWidth + 1 }
  })
  async function checkMobileJoint(label, selector) {
    if (!mobile) return
    const panel = page.locator(selector)
    await panel.waitFor({ state: 'visible' })
    const joint = await panel.evaluate((element) => {
      const sheet = element.getBoundingClientRect()
      const bar = document.querySelector('.solari-bar').getBoundingClientRect()
      return [sheet.left - bar.left, sheet.right - bar.right, bar.top - sheet.bottom]
    })
    assert.deepEqual(joint, [0, 0, 0], label + ' must meet both edges and the top of the instrument bar')
    results.checks.push(label + ' shares both edges and has no gap')
  }
  async function verifyCarousel() {
    const initial = await barBox()
    const first = await carousel.getAttribute('data-face')
    for (const face of [first === 'station' ? 'region' : 'station', first]) {
      await activate(carousel)
      await page.locator(`.journey-carousel[data-face="${face}"]`).waitFor()
      for (let i = 0; i < 6; i++) {
        assert(Math.abs((await barBox()).offset) <= 1, 'the bar stays centred while its width changes')
        await page.waitForTimeout(80)
      }
      assert.equal((await barBox()).cut, false, `the ${face} view shows its full text`)
    }
    assert(Math.abs((await barBox()).width - initial.width) < 1, 'returning to the first view restores the width')
    results.checks.push('station and region views stay centred and show their full text')
  }
  await verifyCarousel()
  const time = page.locator('[data-solari-block="time"]')
  const timeDetail = page.locator('#wayfind-detail-time')
  if (!mobile) {
    await time.hover()
    await time.focus()
    check('telemetry stays collapsed on hover and focus', await time.getAttribute('aria-expanded') === 'false' && !(await timeDetail.isVisible()))
  }
  await activate(time)
  check('telemetry details open on click or tap', await time.getAttribute('aria-expanded') === 'true')
  await timeDetail.waitFor({ state: 'visible' })
  check('time context adds only the zone inside the clock target', await timeDetail.evaluate((element) => {
    const context = element.querySelector('.journey-value-announcement')?.textContent
    const button = element.closest('button')
    const detail = element.getBoundingClientRect()
    const target = button.getBoundingClientRect()
    return !!context && button.getAttribute('aria-label').endsWith(' ' + context) && !context.includes('Local time')
      && detail.left >= target.left && detail.right <= target.right
      && detail.top >= target.top && detail.bottom <= target.bottom
  }))
  await shot('details')
  await activate(time)
  check('a second click or tap closes telemetry details', await time.getAttribute('aria-expanded') === 'false' && !(await timeDetail.isVisible()))

  await activate(page.locator('[data-solari-block="next-station"]'))
  await page.locator('.atlas-search input').waitFor()
  check('atlas receives initial focus', await page.locator('.atlas-header .nordic-close-btn').evaluate((el) => el === document.activeElement))
  const atlasCamera = (await diagnostic()).cameraMode
  await page.keyboard.press('2')
  check('atlas keeps view shortcuts inside the dialog', (await diagnostic()).cameraMode === atlasCamera)
  await page.keyboard.press('Shift+Tab')
  check('atlas traps reverse Tab in its station directory', await page.evaluate(() => document.activeElement?.hasAttribute('data-closed-toggle')))
  await page.keyboard.press('Tab')
  check('atlas wraps Tab to Close', await page.locator('.atlas-header .nordic-close-btn').evaluate((el) => el === document.activeElement))
  const closed = page.locator('[data-closed-toggle]')
  check('closed stations start folded', await page.locator('[data-station-row]:disabled').count() === 0)
  await activate(closed)
  results.timetable = await page.evaluate(() => ({ height: document.querySelector('.atlas-list').clientHeight, fontSize: getComputedStyle(document.querySelector('.atlas-row-title')).fontSize, rows: document.querySelectorAll('[data-station-row]').length, dialogOverflow: document.querySelector('.atlas-modal').scrollWidth > document.querySelector('.atlas-modal').clientWidth + 1 }))
  check('all 190 station rows are available', results.timetable.rows === 190)
  check('timetable is readable with no horizontal overflow', results.timetable.height >= (mobile ? 350 : 300) && !results.timetable.dialogOverflow)
  await shot('timetable')
  await activate(closed)
  if (mobile) {
    await activate(page.locator('.atlas-map-toggle'))
    await page.locator('.atlas-world-frame').waitFor({ state: 'visible' })
    await shot('map')
    await activate(page.locator('.atlas-map-toggle'))
  }
  const firstRow = page.locator('[data-station-row="zurich-hb"]')
  await firstRow.focus()
  await page.keyboard.press('End')
  check('End navigates to the last open station without boarding', await page.evaluate(() => document.activeElement?.getAttribute('data-station-row')) === 'salzburg-hbf')
  await page.keyboard.press('Home')
  check('Home returns to first station', await firstRow.evaluate((el) => el === document.activeElement))
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  check('Tab after the last control remains inside the atlas', await page.locator('.atlas-header .nordic-close-btn').evaluate((el) => el === document.activeElement))
  await page.locator('.atlas-search input').fill('no-such-station-xyz')
  await page.locator('.atlas-empty').waitFor()
  check('search has an honest empty state', await page.locator('[data-station-row]').count() === 0)
  await page.locator('.atlas-search input').fill('Sargans')
  check('search narrows to the named station', await page.locator('[data-station-row]').count() === 1)
  if (mobile) await activate(page.locator('[data-station-row="sargans"]'))
  else { await page.locator('[data-station-row="sargans"]').focus(); await page.keyboard.press('Enter') }
  check('a selected station does not load before the start', await page.locator('.atlas-modal').isVisible() && await page.locator('.boarding-panel').count() === 0)
  await activate(page.locator('[data-atlas-start]'))
  const board = page.locator('[data-entry-action="board"]')
  await page.waitForFunction(() => document.querySelector('.boarding-conditions'), null, { timeout: 60_000 })
  await page.waitForTimeout(1600)
  check('Sargans stays behind the ready board until confirmed', await board.isVisible() && await page.locator('.hud-shell').evaluate(el => el.inert))
  await activate(board)
  await page.waitForFunction(() => window.__CHILL_WINDOW_ENGINE__.getMotionDiagnostics().currentStation?.name === 'Sargans', null, { timeout: 25000 })
  await page.locator('.loading-screen').waitFor({ state: 'detached', timeout: 30000 })
  check('explicit confirmation boards at Sargans', (await diagnostic()).stationPhase === 'dwelling')

  if (mobile) {
    const sound = page.locator('[data-solari-block="audio"]')
    await activate(sound)
    await checkMobileJoint('Sound', '.solari-popover-audio')
    await activate(page.locator('[aria-label="Close Sound"]'))
  }
  await activate(page.locator('[data-solari-block="view"]'))
  await checkMobileJoint('View', '.solari-popover-view')
  await activate(page.locator('[aria-label="Exterior"]'))
  await waitFrames(page, 10)
  check('exterior view still works', (await diagnostic()).cameraMode === 'exterior')
  await activate(page.locator('[aria-label="Window"]'))
  await waitFrames(page, 10)
  check('return to the cabin still works', (await diagnostic()).cameraMode === 'window')
  // Close View if the selected mode did not close it, then use only the ordinary Options actions.
  await activate(page.locator('[data-solari-block="options"]'))
  await checkMobileJoint('Options', '.wayfind-options-stack')
  if (await page.locator('[aria-label="Depart Station"]').isVisible()) await activate(page.locator('[aria-label="Depart Station"]'))
  await page.waitForTimeout(2000)
  await activate(page.locator('[aria-label="Close Menu"]'))
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.locator('[data-testid="standby-overlay"]').waitFor()
  check('standby focus starts on Resume', await page.locator('[data-testid="standby-resume"]').evaluate((el) => el === document.activeElement))
  await page.keyboard.press('Tab')
  check('standby traps Tab on its sound control', await page.locator('[data-testid="standby-audio-toggle"]').evaluate((el) => el === document.activeElement))
  const standbyCamera = (await diagnostic()).cameraMode
  await page.keyboard.press('2')
  check('standby keeps view shortcuts inside the dialog', (await diagnostic()).cameraMode === standbyCamera)
  await page.keyboard.press('Shift+Tab')
  check('standby sound preference defaults On', await page.locator('[data-testid="standby-audio-toggle"]').getAttribute('aria-pressed') === 'true')
  await shot('standby')
  const beforePause = await page.evaluate(() => { const e = window.__CHILL_WINDOW_ENGINE__; e.resetPerfProfile(); return e.getMotionDiagnostics().s })
  await page.waitForTimeout(3200)
  results.pause = await page.evaluate(() => { const e = window.__CHILL_WINDOW_ENGINE__; return { renderedFrames: e.getPerfProfile().frameCount, motion: e.getMotionDiagnostics().s } })
  results.pause.beforeS = beforePause
  results.pause.movedM = results.pause.motion - beforePause
  check('standby renders zero 3D frames', results.pause.renderedFrames === 0)
  check('the train advances while the view rests', results.pause.motion > beforePause)
  await activate(page.locator('[data-testid="standby-audio-toggle"]'))
  check('background sound can be disabled', await page.locator('[data-testid="standby-audio-toggle"]').getAttribute('aria-pressed') === 'false')
  await activate(page.locator('[data-testid="standby-audio-toggle"]'))
  if (mobile) await activate(page.locator('[data-testid="standby-resume"]'))
  else await page.keyboard.press('Escape')
  await page.evaluate(() => {
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.locator('[data-testid="standby-overlay"]').waitFor({ state: 'detached' })
  await waitFrames(page, 12)
  check('resume restarts 3D frames', await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getPerfProfile().frameCount > 0))
  check('resume retains elapsed train position', (await diagnostic()).trainS >= Math.floor(results.pause.motion))
  check('resume retains the selected camera', (await diagnostic()).cameraMode === standbyCamera)
  await shot('resumed')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  const beforeFace = await carousel.getAttribute('data-face')
  assert.ok(beforeFace === 'station' || beforeFace === 'region')
  await activate(carousel)
  results.reducedMotion = await carousel.evaluate((el) => ({
    face: el.dataset.face,
    outgoing: el.querySelectorAll('.is-leaving').length,
    animations: el.getAnimations({ subtree: true }).length
  }))
  check('reduced motion shows the new face immediately', results.reducedMotion.face === (beforeFace === 'station' ? 'region' : 'station')
    && results.reducedMotion.outgoing === 0 && results.reducedMotion.animations === 0)
  check('reduced motion keeps the bar centred with its full text', Math.abs((await barBox()).offset) <= 1 && !(await barBox()).cut)
  await activate(carousel)
  if (perf) {
    // Five sequential ordinary cruise windows. No frame-cap override, freeze, profiler or debug isolation.
    await page.waitForTimeout(3000)
    for (let run = 0; run < 5; run++) {
      await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.resetPerfProfile())
      await page.waitForTimeout(8000)
      const profile = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getPerfProfile())
      results.performance.push(profile)
      check(`cruise window ${run + 1} contains rendered work`, profile.frameCount > 100 && profile.realFps > 0)
    }
  }
  results.finalRenderer = await diagnostic()
  check('no console or page errors', results.errors.length === 0)
  results.verdict = 'VERIFIED'
} catch (error) {
  results.failure = error.stack
  results.verdict = 'NOT VERIFIED'
  if (page) await shot('failure').catch(() => {})
  process.exitCode = 1
} finally {
  results.finalLockInode = statSync('/tmp/chill-window-gpu.lock').ino
  writeFileSync(resolve(out, 'results.json'), JSON.stringify(results, null, 2))
  if (browser) await browser.close()
  preview.stop()
}
console.log(`${results.mode}: ${results.verdict}, ${results.checks.length} checks, ${results.errors.length} console/page errors`)
