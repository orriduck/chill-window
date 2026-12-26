// Run against a built preview under the shared GPU lock. Native input except the explicit background lifecycle probe.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { launchWebGpuBrowser } from './lib/browser.mjs'

const [url = 'http://127.0.0.1:4173/', size = '1280', dir = '.verify/entry'] = process.argv.slice(2)
const width = Number(size)
const touch = width < 600
const height = touch ? 640 : 800
const key = 'chill-window:journey-progress:v2'
const { browser } = await launchWebGpuBrowser({ width, height, dpr: 1 })
const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch })
const report = { width, errors: [] }
page.on('pageerror', error => report.errors.push(String(error)))
mkdirSync(dir, { recursive: true })
const shot = name => page.screenshot({ path: `${dir}/${width}-${name}.jpg`, quality: 90 })
const find = selector => page.locator(selector)
const picker = '[data-entry-action="choose-station"]'
const proceed = '[data-entry-action="continue"]'
const board = '[data-entry-action="board"]'
const activate = async selector => {
  if (touch) await find(selector).tap()
  else { await find(selector).focus(); await page.keyboard.press('Enter') }
}
const inspect = () => page.evaluate(key => {
  const engine = window.__CHILL_WINDOW_ENGINE__
  const motion = engine.getMotionDiagnostics()
  return {
    station: motion.currentStation?.name, next: motion.nextStation.name,
    s: motion.s, dwell: motion.dwellRemainingSec, speed: motion.speedKmh, phase: motion.phase,
    portrait: document.querySelector('.station-scene')?.dataset.station,
    condition: document.querySelector('.boarding-conditions')?.innerText,
    muted: engine.getAudioDiagnostics().muted, save: localStorage.getItem(key),
    waiting: document.querySelector('.hud-shell').inert,
    covered: !!document.querySelector('.loading-screen:not(.is-revealing)'),
    ready: !!document.querySelector('[data-entry-action=board]:enabled')
  }
}, key)
async function waitAtBoard(label, before) {
  const start = Date.now()
  assert.equal(before.phase, 'dwelling')
  assert.equal(before.speed, 0)
  await shot(label + '-before')
  // Headless Chrome keeps its tab visible. Exercise the actual hide/show path via its lifecycle hook.
  await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setBackgroundPausedForTest(true))
  await page.waitForTimeout(2300)
  await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setBackgroundPausedForTest(false))
  const returned = await inspect()
  assert.deepEqual(returned, before)
  await page.waitForTimeout(Math.max(0, before.dwell * 1000 + 1700 - (Date.now() - start)))
  const after = await inspect()
  report[label + 'Wait'] = { ms: Date.now() - start, before, returned, after }
  assert.deepEqual(after, before)
  await shot(label + '-after')
}
async function openDirectory(fromRide) {
  if (fromRide) {
    await activate('[data-solari-block="options"]')
    await activate('[aria-label="Itinerary"]')
  } else await activate(picker)
  await find('.atlas-search input').waitFor()
}
async function browse(saved) {
  await find(proceed).waitFor({ timeout: 150000 })
  await find('.hud-shell').waitFor({ state: 'attached', timeout: 150000 })
  await find('.station-scene[data-ready=true]').waitFor()
  await page.waitForTimeout(550)
  const initial = await inspect()
  assert.equal(initial.save, saved)
  assert(initial.muted && initial.waiting && initial.covered)
  await shot(saved ? 'saved' : 'entry')
  if (!saved) await waitAtBoard('fresh', initial)
  await openDirectory(false)
  if (touch) {
    await activate('.atlas-map-toggle')
    await activate('.atlas-map-toggle')
  }
  const search = find('.atlas-search input')
  await search.fill('no-such-place')
  await find('.atlas-empty').waitFor()
  await search.fill('Sargans')
  await page.waitForTimeout(1100)
  await shot(saved ? 'saved-open' : 'open')
  assert.deepEqual(await inspect(), initial)
  await page.keyboard.press('Escape')
  await find(picker + ':focus').waitFor()
  assert.deepEqual(await inspect(), initial)
  await openDirectory(false)
  await activate('.atlas-header .nordic-close-btn')
  await find(picker + ':focus').waitFor()
  assert.deepEqual(await inspect(), initial)
  await shot(saved ? 'saved-close' : 'close')
  return initial
}
async function select(id, name, label) {
  await find('.atlas-search input').fill(name)
  await activate(`[data-station-row="${id}"]`)
  await activate('[data-atlas-start]')
  await find('.boarding-conditions').waitFor({ timeout: 90000 })
  await find('.station-scene[data-ready=true]').waitFor()
  const ready = await inspect()
  assert(ready.ready && ready.covered && ready.waiting && ready.muted)
  assert.equal(ready.station, name)
  assert.equal(await find('.boarding-name').innerText(), name)
  if (!touch) await find(board).dispatchEvent('keydown', { key: 'Enter', repeat: true })
  if (label === 'cancel') await page.waitForTimeout(1800)
  else await waitAtBoard(label, ready)
  assert.deepEqual(await inspect(), ready)
  await shot(label + '-ready')
  return ready
}
async function ride() {
  await find('.loading-screen').waitFor({ state: 'detached', timeout: 30000 })
  const active = await inspect()
  assert(!active.covered && !active.waiting && !active.ready)
  return active
}
try {
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  report.fresh = await browse(null)
  await openDirectory(false)
  report.cancel = await select('sargans', 'Sargans', 'cancel')
  assert.equal(report.cancel.save, null)
  await activate('[data-entry-action=cancel]')
  await find(picker + ':focus').waitFor()
  await find('.hud-shell').waitFor({ state: 'attached', timeout: 90000 })
  await find('.station-scene[data-ready=true]').waitFor()
  assert.deepEqual(await inspect(), report.fresh)
  await openDirectory(false)
  report.entryReady = await select('sargans', 'Sargans', 'entry')
  assert.equal(report.entryReady.save, null)
  await activate(board)
  report.boarded = await ride()
  assert.equal(report.boarded.station, 'Sargans')
  assert(JSON.parse(report.boarded.save).visitedStationIds.includes('sargans'))
  await shot('boarded')
  await page.reload({ waitUntil: 'domcontentloaded' })
  report.saved = await browse(report.boarded.save)
  assert.match(await find(proceed).innerText(), /Continue ride/)
  await activate(proceed)
  report.continued = await ride()
  assert.equal(report.continued.station, 'Sargans')
  // Exercise the visibility listener used when the player backgrounds the page.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await find('.standby-card').waitFor()
  const scene = find('.standby-overlay .station-scene[data-ready=true]')
  await scene.waitFor()
  report.standby = await scene.evaluate(el => {
    const portrait = el.querySelector('.station-portrait img')
    return {
      station: portrait?.dataset.station,
      decoded: !!portrait?.complete && portrait.naturalWidth > 0,
      blackout: getComputedStyle(el.querySelector('.station-blackout')).opacity,
      canvases: el.closest('.standby-overlay').querySelectorAll('canvas').length,
      animations: el.getAnimations({ subtree: true }).length
    }
  })
  assert.deepEqual(report.standby, {
    station: 'sargans', decoded: true, blackout: '0', canvases: 0, animations: 0
  })
  await shot('standby')
  await activate('[data-testid=standby-resume]')
  await page.evaluate(() => {
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await find('.standby-overlay').waitFor({ state: 'detached' })
  report.resumed = await ride()
  await openDirectory(true)
  report.midReady = await select('zurich-hb', 'Zürich HB', 'mid')
  assert.equal(report.midReady.save, report.resumed.save)
  await activate(board)
  report.arrived = await ride()
  assert.equal(report.arrived.station, 'Zürich HB')
  assert(report.arrived.dwell > 100)
  await shot('arrived')
  await page.waitForFunction(() => window.__CHILL_WINDOW_ENGINE__.getMotionDiagnostics().speedKmh > 0,
    null, { timeout: 155000 })
  report.departing = await inspect()
  assert.notEqual(report.departing.phase, 'dwelling')
  await shot('departing')
  await activate('[data-solari-block="options"]')
  await page.getByRole('dialog', { name: 'Options Menu', exact: true }).waitFor()
  await shot('options')
  if (!touch) {
    await page.setViewportSize({ width: 390, height: 844 })
    await shot('options-narrow')
  }
  assert.deepEqual(report.errors, [])
  report.ok = true
} catch (error) {
  report.failure = String(error)
  await shot('failure').catch(() => {})
  throw error
} finally {
  writeFileSync(`${dir}/${width}.json`, JSON.stringify(report, null, 2))
  await browser.close()
}
