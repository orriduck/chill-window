import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, waitForEngine, waitFrames } from './lib/browser.mjs'

// Run under the shared GPU lock (see docs/DEBUG.md). The only server binds to loopback.
const args = process.argv.slice(2)
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback
const url = new URL(option('--url', 'http://127.0.0.1:4319/'))
assert(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'Use a loopback Vite dev URL')
const out = resolve(option('--out', '.verify/debug-controls'))
mkdirSync(out, { recursive: true })

async function runNode(file, args = []) {
  const child = spawn(process.execPath, [file, ...args], { stdio: 'inherit' })
  await new Promise((resolve, reject) => {
    child.on('error', reject)
    child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`${file} exited ${code}`)))
  })
}

let server
let browser
const errors = []
try {
  if (!args.includes('--url')) {
    await runNode('tools/station-packs/bake.mjs')
    server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', url.port, '--strictPort'], { stdio: 'inherit' })
    for (let i = 0; ; i++) {
      if (server.exitCode !== null) throw new Error(`Vite exited ${server.exitCode}`)
      try { if ((await fetch(url)).ok) break } catch { /* Server starting. */ }
      if (i > 120) throw new Error('Vite did not start')
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
  }
  const launched = await launchWebGpuBrowser({ width: 960, height: 640, dpr: 1 })
  browser = launched.browser
  const page = await launched.context.newPage()
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('response', (response) => { if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`) })
  url.searchParams.set('mute', '1')
  await page.goto(url.href)
  await waitForEngine(page, 120000)
  assert.equal(await page.evaluate(() => typeof window.__chillControls), 'undefined')
  const baseline = await page.evaluate(() => {
    const e = window.__CHILL_WINDOW_ENGINE__
    e.setCameraMode('exterior', true)
    const exterior = e.getViewpointProfileDiagnostics().profileId
    e.setCameraMode('window', true)
    return { exterior, window: e.getViewpointProfileDiagnostics().profileId, storage: { ...localStorage } }
  })
  assert.equal(baseline.exterior, 'exterior')
  assert.equal(baseline.window, 'window')
  url.searchParams.set('debugControls', '1')
  url.searchParams.set('debugCamera', '1')
  await page.goto(url.href)
  await waitForEngine(page, 120000)
  await page.waitForFunction(() => Boolean(window.__chillControls), null, { timeout: 10000 })
  const before = await page.evaluate(() => ({ state: window.__chillControls.get(), storage: { ...localStorage } }))
  const views = []
  for (const view of ['exterior', 'platform', 'window']) {
    const result = await page.evaluate((view) => {
      const d = window.__chillControls
      const state = d.run({ op: 'view', value: view })[0]
      return { state, profile: window.__CHILL_WINDOW_ENGINE__.getViewpointProfileDiagnostics(), camera: window.__chillDebug.camera.get() }
    }, view)
    assert.equal(result.state.view, view)
    assert.equal(result.profile.profileId, view)
    await waitFrames(page, 4)
    await page.screenshot({ path: resolve(out, `${view}.png`) })
    views.push(result)
  }
  assert.notDeepEqual(views[0].camera.position, views[1].camera.position)
  const platformCarriage = await page.evaluate(() => {
    const d = window.__chillControls
    d.run([{ op: 'view', value: 'platform' }, { op: 'carriage', value: 'bistro' }])
    return { state: d.get(), profile: window.__CHILL_WINDOW_ENGINE__.getViewpointProfileDiagnostics() }
  })
  assert.equal(platformCarriage.state.carriage, 'bistro')
  assert.equal(platformCarriage.state.view, 'platform')
  assert.equal(platformCarriage.profile.profileId, 'platform')
  const changed = await page.evaluate(() => window.__chillControls.run([
    { op: 'view', value: 'window' },
    { op: 'carriage', value: 'sleeper' }, { op: 'seat', value: 1 },
    { op: 'time', value: 18.5 }, { op: 'weather', value: 'rain' },
    { op: 'display', value: { train: false, stations: false, forest: false } }
  ]).at(-1))
  assert.equal(changed.carriage, 'sleeper')
  assert.equal(changed.seat.index, 1)
  assert.equal(changed.time.solarHour, 18.5)
  assert.equal(changed.time.override, 18.5)
  assert.equal(changed.weather.current, 'rain')
  assert.equal(changed.display.train, false)
  await waitFrames(page, 8)
  const settled = await page.evaluate(() => window.__chillControls.get())
  assert.equal(settled.display.train, false)
  assert.equal(settled.display.stations, false)
  assert.equal(settled.display.forest, false)
  await page.screenshot({ path: resolve(out, 'hidden.png') })
  const invalid = await page.evaluate(() => {
    const d = window.__chillControls
    const before = d.get()
    let error
    try { d.run([{ op: 'time', value: 4 }, { op: 'weather', value: 'storm' }]) } catch (e) { error = e.message }
    return { error, before, after: d.get() }
  })
  assert.match(invalid.error, /available values: clear, snow, rain, mist, auto/)
  assert.equal(invalid.after.time.override, invalid.before.time.override)
  const independent = await page.evaluate(() => {
    const d = window.__chillControls
    const live = d.run({ op: 'time', value: 'live' })[0]
    d.run([{ op: 'time', value: 'night' }, { op: 'weather', value: 'auto' }])
    return { live, auto: d.get(), legacyCamera: typeof window.__chillDebug.camera.set }
  })
  assert.equal(independent.live.weather.override, 'rain')
  assert.equal(independent.live.time.override, null)
  assert.equal(independent.auto.time.override, 22)
  assert.equal(independent.auto.weather.override, null)
  assert.equal(independent.legacyCamera, 'function')
  const reset = await page.evaluate(() => window.__chillControls.run({ op: 'reset' })[0])
  assert.equal(reset.view, 'window')
  assert.equal(reset.carriage, 'lounge')
  assert.equal(reset.seat.index, 0)
  assert.equal(reset.time.override, null)
  assert.equal(reset.weather.override, null)
  assert.deepEqual(reset.display, before.state.display)
  await waitFrames(page, 8)
  await page.screenshot({ path: resolve(out, 'reset.png') })
  assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), before.storage)
  // Reload proves the in-tab shadow writes did not replace the saved ride.
  await page.reload()
  await waitForEngine(page, 120000)
  assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), before.storage)
  assert.deepEqual(errors, [])
  const report = { baseline, before, views, platformCarriage, changed, settled, invalid, independent, reset, errors }
  writeFileSync(resolve(out, 'report.json'), JSON.stringify(report, null, 2) + '\n')
  console.log(`PASS: read/write, three views, seat, visibility, climate, reset and storage isolation. Evidence: ${out}`)
} catch (error) {
  writeFileSync(resolve(out, 'failure.json'), JSON.stringify({ error: String(error.stack ?? error), errors }, null, 2) + '\n')
  throw error
} finally {
  await browser?.close()
  server?.kill('SIGTERM')
}
