/**
 * Do the rails read as two lines from above? Stands 20, 40 and 80 m over the line at three places (Boston to Portland, the
 * Alps, the plains), measures the brightness across both rails of the near track, and fails where a rail melts into the stones.
 *
 *   npm run build && node scripts/probe-far-rails.mjs
 *   node scripts/probe-far-rails.mjs --url http://127.0.0.1:5297/ --out /tmp/rails   # another site; keep the pictures
 *
 * The value is the step from the darkest to the brightest part of the rail, as a share of the stones beside it, in the
 * weakest tenth of the 4 m pieces in view. About 40 seconds, no sound.
 */
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { loadNetworkFacts } from '../tools/station-packs/bake.mjs'
import { openWorld, savedRideAt } from '../tools/station-refs/lib/openLine.mjs'
import { assertAudioMuted, launchWebGpuBrowser, startPreview, waitFrames, withMutedQuery } from './lib/browser.mjs'

const LIMIT = 0.25
const W = 1440, H = 900, FOV = 55, AHEAD_M = 60, GAUGE_HALF_M = 0.7175, PIECE_M = 4
const HEIGHTS_M = [20, 40, 80]
const option = (name, or) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : process.argv[i + 1] }

async function places() {
  const facts = await loadNetworkFacts(resolve(import.meta.dirname, '..')), at = (id, m) => facts.stations[id].routeKm * 1_000 + m
  const world = await openWorld(), leg = world.legs.find((l) => l.from === 'boston-south'), s = leg.fromS + 4_300, { routeM, ...boston } = savedRideAt(world, leg, s)
  await Promise.all([facts.close(), world.close()])
  return [
    { name: 'Boston to Portland, 4.3 km', s, ride: { routeDistanceM: routeM, visitedStationIds: ['boston-south'], backgroundTrack: null, boston } },
    { name: 'Alps, 26 km before Innsbruck', s: at('innsbruck-hbf', -26_000) },
    { name: 'Plains, 40 km past Fort Morgan', s: at('fort-morgan', 40_000) }
  ]
}

/** Screen position of world points for a camera that looks from `eye` to `target`. */
function projector(eye, target) {
  const unit = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l) }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const f = unit(target.map((c, i) => c - eye[i])), r = unit([-f[2], 0, f[0]]), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
  const k = H / 2 / Math.tan((FOV * Math.PI) / 360)
  return (p) => { const d = p.map((c, i) => c - eye[i]), z = dot(d, f); return [W / 2 + (dot(d, r) / z) * k, H / 2 - (dot(d, u) / z) * k] }
}

/** The step in brightness across a rail for each piece of it, as a share of the stones beside it. */
function steps(img, project, rows) {
  const light = ([x, y]) => {
    const i = Math.floor(x), j = Math.floor(y)
    if (i < 0 || j < 0 || i + 1 >= W || j + 1 >= H) return NaN
    const at = (a, b) => img[b * W + a], u = x - i, v = y - j
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
  }
  const across = Array.from({ length: 31 }, (_, k) => (k - 15) * 0.04), pieces = new Map()
  for (const { a, on, left } of rows) for (const side of [-1, 1]) {
    const line = across.map((o) => light(project(on.map((c, i) => c + (left[i] - c) * (side * GAUGE_HALF_M + o)))))
    if (line.some(Number.isNaN)) continue
    const key = `${side},${Math.floor(a / PIECE_M)}`, sum = pieces.get(key) ?? { n: 0, line: across.map(() => 0) }
    sum.n++
    line.forEach((v, k) => { sum.line[k] += v })
    pieces.set(key, sum)
  }
  return [...pieces.values()].filter(({ n }) => n >= 8).map(({ line }) => {
    const rail = line.filter((_, k) => Math.abs(across[k]) <= 0.3), stones = line.filter((_, k) => Math.abs(across[k]) > 0.4)
    return (Math.max(...rail) - Math.min(...rail)) / (stones.reduce((a, b) => a + b, 0) / stones.length)
  }).sort((a, b) => a - b)
}

async function measure(url, { name, s, ride }, out) {
  const { browser, context } = await launchWebGpuBrowser({ width: W, height: H, dpr: 1 })
  try {
    const page = await context.newPage()
    if (ride) await page.addInitScript((r) => localStorage.setItem('chill-window:journey-progress:v2', r), JSON.stringify(ride))
    await page.goto(url)
    await page.waitForFunction(() => Boolean(window.__CHILL_WINDOW_ENGINE__ && window.__chillDebug && document.querySelector('.hud-shell')), null, { timeout: 60_000 })
    await assertAudioMuted(page)
    await page.addStyleTag({ content: '.loading-screen,.hud-shell{display:none!important}' })
    await page.evaluate(async ({ s, ride }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setFreezeForTest({ motion: true })
      if (!ride) e.setRouteDistanceForTest(s)
      e.setClimateForTest({ localSolarTime: 13, weather: 'clear', wetness: 0.05, snowCover: 0, freezeClock: true, nowMs: Date.parse('2026-07-01T12:00:00Z') })
      await new Promise((r) => setTimeout(r, 10_000))
    }, { s, ride: Boolean(ride) })
    const result = []
    for (const up of HEIGHTS_M) {
      const { eye, target, rows } = await page.evaluate(({ up, ahead, fov }) => {
        const cam = window.__chillDebug.camera, at = (along, left) => cam.set({ position: { along, left, up: 0 }, lookAt: { along, left, up: -1 }, fov }).position
        const rows = []
        for (let a = ahead - up * 0.2; a < ahead + up * 0.7; a += 0.25) rows.push({ a, on: at(a, 0), left: at(a, 1) })
        const { position: eye, lookAt: target } = cam.set({ position: { along: ahead - up * 0.45, left: 6, up }, lookAt: { along: ahead + up * 0.35, left: 1, up: 0 }, fov })
        return { eye, target, rows }
      }, { up, ahead: AHEAD_M, fov: FOV })
      await waitFrames(page, 90)
      const png = Buffer.from((await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())).split(',')[1], 'base64')
      if (out) await sharp(png).jpeg({ quality: 88 }).toFile(resolve(out, `${name.split(/[ ,]/)[0].toLowerCase()}-${up}m.jpg`))
      const all = steps(await sharp(png).resize(W, H).greyscale().raw().toBuffer(), projector(eye, target), rows)
      if (all.length < 6) throw new Error(`${name}, ${up} m: only ${all.length} pieces of rail in view`)
      result.push({ name, up, step: all[Math.floor(all.length / 10)] })
    }
    return result
  } finally {
    await browser.close()
  }
}

const out = option('out') && resolve(option('out'))
if (out) mkdirSync(out, { recursive: true })
const preview = option('url') ? null : await startPreview(4263)
try {
  const base = withMutedQuery(option('url') ?? preview.url), list = await places()
  const rows = (await Promise.all(list.map((p) => measure(`${base}&debugCamera=1`, p, out)))).flat()
  for (const { name, up, step } of rows) console.log(`${step < LIMIT ? 'FAIL' : 'ok  '} ${name.padEnd(31)} ${up} m up: step ${step.toFixed(2)}`)
  if (rows.some(({ step }) => step < LIMIT)) process.exitCode = 1
} finally {
  preview?.stop()
}
