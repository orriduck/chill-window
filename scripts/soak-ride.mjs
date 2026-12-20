/**
 * Long-ride soak: camera shake and leak check.
 *
 *   node scripts/soak-ride.mjs --mode quick              # departs at elapsed 0 / 1500 / 6000 s, measures shake
 *   node scripts/soak-ride.mjs --mode soak --minutes 22  # real-time ride from far along the route
 *
 * Shake = mean second difference of the camera position relative to the active car (mm per frame)
 * and of its angular step (millidegrees per frame), sampled on every engine frame.
 * Soak also samples fps, frame p95, JS heap, GPU geometries and textures each window and fits a slope;
 * it fails when the later half of the windows at one speed (20 km/h buckets) shakes more than the earlier half, on resource growth, or on fps below 43.5.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames, withMutedQuery } from './lib/browser.mjs'

const args = process.argv.slice(2)
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : d
}
const MODE = opt('mode', 'quick')
const MINUTES = Number(opt('minutes', 22))
const WINDOW_S = Number(opt('window', 30))
const START_STATION = Number(opt('station', 120))
const OUT = resolve(opt('out', `.verify/soak-ride-${MODE}.json`))
const URL_OVERRIDE = opt('url', '')
const MAX_SHAKE_MM = 0.05
const MAX_SHAKE_MDEG = 0.5
const SOAK_LIMITS = { heapMbPerMin: 2, geometriesPerMin: 1, texturesPerMin: 1 }

const preview = URL_OVERRIDE ? null : await startPreview(Number(opt('port', 4331)))
const url = withMutedQuery(URL_OVERRIDE || preview.url)
const { browser, context } = await launchWebGpuBrowser({ width: 1280, height: 800, dpr: 1, extraArgs: ['--mute-audio', '--js-flags=--expose-gc', '--enable-precise-memory-info'] })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(url)
await waitForEngine(page, 90000)
await waitFrames(page, 30)

const measureShake = (seconds) =>
  page.evaluate(
    (sec) =>
      new Promise((res) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        const poses = []
        let lastElapsed = -1
        const t0 = performance.now()
        const step = () => {
          const p = e.getCameraPoseForTest()
          if (p[7] !== lastElapsed) {
            lastElapsed = p[7]
            poses.push(p)
          }
          if (performance.now() - t0 < sec * 1000) requestAnimationFrame(step)
          else {
            const ang = (a, b) => {
              const d = Math.abs(a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6])
              return 2 * Math.acos(Math.min(1, d)) * (180 / Math.PI)
            }
            let pos = 0
            let rot = 0
            let n = 0
            let maxPos = 0
            for (let i = 2; i < poses.length; i++) {
              const [a, b, c] = [poses[i - 2], poses[i - 1], poses[i]]
              const d = Math.hypot(c[0] - 2 * b[0] + a[0], c[1] - 2 * b[1] + a[1], c[2] - 2 * b[2] + a[2]) * 1000
              const r = Math.abs(ang(b, c) - ang(a, b)) * 1000
              pos += d
              rot += r
              maxPos = Math.max(maxPos, d)
              n++
            }
            const last = poses[poses.length - 1]
            res({ frames: poses.length, shakeMm: n ? pos / n : 0, shakeMaxMm: maxPos, shakeMdeg: n ? rot / n : 0, elapsed: last[7], s: last[8] })
          }
        }
        requestAnimationFrame(step)
      }),
    seconds
  )

const round = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d
let report
if (MODE === 'quick') {
  const rows = []
  for (const startElapsed of [0, 1500, 6000]) {
    await page.evaluate(
      ({ st, el }) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        e.setCameraMode('window', true)
        e.jumpToStationDwell(st)
        e.setElapsedForTest(el)
        e.setElapsedForTest(null)
        e.departNow()
      },
      { st: START_STATION, el: startElapsed }
    )
    await waitFrames(page, 20)
    const m = await measureShake(8)
    rows.push({ startElapsed, ...Object.fromEntries(Object.entries(m).map(([k, v]) => [k, round(v)])) })
    console.log(`elapsed ${startElapsed}s: shake ${round(m.shakeMm)} mm (max ${round(m.shakeMaxMm)}), ${round(m.shakeMdeg)} mdeg, ${m.frames} frames`)
  }
  const pass = rows.every((r) => r.shakeMm <= MAX_SHAKE_MM && r.shakeMdeg <= MAX_SHAKE_MDEG)
  report = { mode: MODE, rows, limits: { MAX_SHAKE_MM, MAX_SHAKE_MDEG }, pass, errors }
} else {
  await page.evaluate((st) => {
    const e = window.__CHILL_WINDOW_ENGINE__
    e.setCameraMode('window', true)
    e.jumpToStationDwell(st)
    e.departNow()
  }, START_STATION)
  await waitFrames(page, 60)
  const samples = []
  const t0 = Date.now()
  while ((Date.now() - t0) / 60000 < MINUTES) {
    await page.evaluate(() => {
      window.gc?.()
      window.__CHILL_WINDOW_ENGINE__.resetPerfProfile()
    })
    const m = await measureShake(WINDOW_S)
    const p = await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      const r = e.getPerfProfile()
      const d = e.getMotionDiagnostics()
      return {
        fps: r.realFps,
        p95: r.phases.frameDeltaMs?.p95 ?? 0,
        heapMb: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : NaN,
        geometries: r.memEnd.geometries,
        textures: r.memEnd.textures,
        speedKmh: d.speedMs * 3.6,
        phase: d.phase
      }
    })
    const row = { t: round((Date.now() - t0) / 60000, 2), ...Object.fromEntries(Object.entries({ ...m, ...p }).map(([k, v]) => [k, typeof v === 'number' ? round(v) : v])) }
    samples.push(row)
    console.log(`${row.t} min s=${Math.round(row.s)} el=${Math.round(row.elapsed)} fps ${row.fps} p95 ${row.p95} shake ${row.shakeMm}mm/${row.shakeMdeg}mdeg heap ${round(row.heapMb, 1)} geo ${row.geometries} tex ${row.textures} ${row.phase} ${Math.round(row.speedKmh)} km/h`)
  }
  const slope = (k) => {
    const xs = samples.map((r) => r.t)
    const ys = samples.map((r) => r[k])
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length
    const my = ys.reduce((a, b) => a + b, 0) / ys.length
    let num = 0
    let den = 0
    for (let i = 0; i < xs.length; i++) {
      num += (xs[i] - mx) * (ys[i] - my)
      den += (xs[i] - mx) ** 2
    }
    return den ? round(num / den) : 0
  }
  const slopes = { heapMbPerMin: slope('heapMb'), geometriesPerMin: slope('geometries'), texturesPerMin: slope('textures'), fpsPerMin: slope('fps'), shakeMmPerMin: slope('shakeMm') }
  const buckets = new Map()
  for (const r of samples) {
    const k = Math.round(r.speedKmh / 20)
    if (!buckets.has(k)) buckets.set(k, [])
    buckets.get(k).push(r)
  }
  const mean = (rows, k) => rows.reduce((a, r) => a + r[k], 0) / rows.length
  const shakeFlat = [...buckets.values()].every((rows) => {
    if (rows.length < 4) return true
    const half = Math.floor(rows.length / 2)
    const early = rows.slice(0, half)
    const late = rows.slice(half)
    return mean(late, 'shakeMm') <= mean(early, 'shakeMm') * 1.3 + 0.01 && mean(late, 'shakeMdeg') <= mean(early, 'shakeMdeg') * 1.3 + 0.1
  })
  const checks = {
    shakeFlat,
    heap: slopes.heapMbPerMin <= SOAK_LIMITS.heapMbPerMin,
    geometries: slopes.geometriesPerMin <= SOAK_LIMITS.geometriesPerMin,
    textures: slopes.texturesPerMin <= SOAK_LIMITS.texturesPerMin,
    fps: samples.every((r) => r.fps >= 43.5)
  }
  const pass = Object.values(checks).every(Boolean)
  report = { mode: MODE, minutes: MINUTES, samples, slopes, limits: SOAK_LIMITS, checks, pass, errors }
  console.log('checks', JSON.stringify(checks))
  console.log('slopes', JSON.stringify(slopes))
}
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, JSON.stringify(report, null, 2))
console.log(report.pass ? 'PASS' : 'FAIL', OUT, `errors ${errors.length}`)
await browser.close()
preview?.stop()
process.exit(report.pass ? 0 : 1)
