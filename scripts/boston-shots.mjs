#!/usr/bin/env node
/**
 * Pictures of the built app at fixed places of the ride out of Boston South, also in the west cut and behind the switch at Allston.
 *
 * usage: npx vite preview --port 4467 &
 *        node scripts/boston-shots.mjs --ch 5050 --jobs JOBS.json --out /tmp/shots [--url http://127.0.0.1:4467/] [--hour 13]
 *
 * `ch` is the way from Boston South in metres: past the change of ends (5,615) it goes on along the north line.
 * JOBS is [{ name, p, l, fov, ch, hour, train }]: camera and target as [along, right, up] of the direction of travel, from the rail at `ch`.
 * --ride SECONDS rides on from `ch` at the 45 fps cap in place of the pictures and prints the frame rate; run one at a time, with the display on.
 * Keep all the places of one run within some 400 m: the ride waits for the scenery once. For more places start several runs at a time.
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { enterRide, launchWebGpuBrowser, waitFrames, withMutedQuery } from './lib/browser.mjs'
import { summariseFrames } from './lib/frameStability.mjs'
import { loadSourceModules } from './lib/ssr.mjs'

const option = (name, or) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : process.argv[i + 1] }
const url = option('url', 'http://127.0.0.1:4467/'), out = option('out', '/tmp/boston-shots'), ch0 = Number(option('ch', 0)), hour = Number(option('hour', 13)), ride = Number(option('ride', 0))
const jobs = ride ? [] : JSON.parse(readFileSync(option('jobs'), 'utf8'))
const { server, modules: [{ SOUTH_S }, { portlandGeometry: rail }] } = await loadSourceModules(['/src/world/boston/BostonService.ts', '/src/world/boston/portland/geometry.ts'])
await server.close()
const STOP = rail.stop, north = ch0 >= STOP, d0 = north ? 2 * STOP - ch0 : Math.max(2, ch0)
const boston = { route: 'allston-reading-ptc-v1', next: 164, phase: 'cruising', speedMs: 13, dwell: 0, hold: false, stage: north ? 'north' : ch0 > 900 ? 'west' : 'launch', d: d0, direction: north ? -1 : 1, carry: 0 }
const save = JSON.stringify({ routeDistanceM: SOUTH_S - d0 + 12_360, visitedStationIds: ['boston-south'], backgroundTrack: null, boston })

if (!ride) mkdirSync(out, { recursive: true })
const { browser, context } = await launchWebGpuBrowser(ride ? { width: 1440, height: 900, dpr: 1.5 } : { width: 1280, height: 720, dpr: 1 }), page = await context.newPage()
await page.addInitScript((r) => localStorage.setItem('chill-window:journey-progress:v2', r), save)
await page.goto(withMutedQuery(`${url}?debugCamera=1`))
await page.waitForFunction(() => Boolean(window.__CHILL_WINDOW_ENGINE__ && window.__chillDebug && document.querySelector('.hud-shell')), null, { timeout: 120_000 })
await page.waitForTimeout(500)
await enterRide(page, 60_000)
await page.addStyleTag({ content: '.loading-screen,.hud-shell{display:none!important}' })
await page.evaluate(async () => {
  const e = window.__CHILL_WINDOW_ENGINE__, t0 = performance.now()
  e.setActiveDrawer('none')
  e.setFreezeForTest({ motion: true })
  while (performance.now() - t0 < 60_000) {
    const kits = e.getStationSurroundingsDiagnostics?.().stations ?? []
    if (performance.now() - t0 > 6_000 && kits.every((k) => k.state === 'ready' && (k.reveal ?? 1) >= 1)) break
    await new Promise((r) => setTimeout(r, 100))
  }
})
const { s, heading } = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getMotionDiagnostics())
const d = SOUTH_S - s, side = north && (heading ?? 1) > 0 ? 1 : -1, now = side > 0 ? 2 * STOP - d : d
for (const job of jobs) {
  await page.evaluate(({ job, side, fix, hour }) => {
    const e = window.__CHILL_WINDOW_ENGINE__, at = ([along, right, up]) => ({ along: (along + fix) * side, left: -right * side, up })
    e.setClimateForTest({ localSolarTime: hour, weather: job.weather ?? 'clear', wetness: job.wetness ?? 0.1, freezeClock: true })
    e.setDebugIsolation({ train: Boolean(job.train) })
    window.__chillDebug.camera.set({ position: at(job.p), lookAt: at(job.l), fov: job.fov ?? 55 })
  }, { job, side, fix: (job.ch ?? ch0) - now, hour: job.hour ?? hour })
  await waitFrames(page, 12)
  const frame = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())
  await sharp(Buffer.from(frame.split(',')[1], 'base64')).jpeg({ quality: 90 }).toFile(join(out, `${job.name}.jpg`))
}
if (ride) {
  const r = await page.evaluate(async ({ ride, hour }) => {
    const e = window.__CHILL_WINDOW_ENGINE__, wait = (ms) => new Promise((r) => setTimeout(r, ms)), deltas = [], draws = [], triangles = []
    e.setClimateForTest({ localSolarTime: hour, weather: 'clear', wetness: 0.1, freezeClock: true })
    e.setCarriage('lounge', true)
    e.setCameraMode('window', true)
    e.setFreezeForTest({ motion: false })
    await wait(6_000)
    e.takeFrameDeltasForTest()
    for (let i = 0; i < ride; i++) {
      await wait(1_000)
      const { phases } = e.getPerfProfile()
      deltas.push(...e.takeFrameDeltasForTest())
      draws.push(phases.drawCalls?.max ?? 0)
      triangles.push(phases.triangles?.max ?? 0)
    }
    return { deltas, draws: Math.max(...draws), triangles: Math.max(...triangles), s: e.getMotionDiagnostics().s }
  }, { ride, hour })
  const f = summariseFrames(r.deltas), end = side > 0 ? 2 * STOP - (SOUTH_S - r.s) : SOUTH_S - r.s
  console.log(`${now.toFixed(0)}-${end.toFixed(0)} m, ${hour} h: ${f.fps} fps, worst second ${f.worstSecondFps}, p95 ${f.p95Ms} ms, p99 ${f.p99Ms} ms, max ${f.maxMs} ms, ${f.hitches} hitches, ${r.draws} draws, ${(r.triangles / 1e6).toFixed(1)} M triangles`)
}
await browser.close()
if (!ride) console.log(`${jobs.length} pictures in ${out}; the train stands at ${now.toFixed(0)} m`)
