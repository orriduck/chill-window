/**
 * Shadow temporal-stability probe. Drives the real engine tick on a virtual 45 fps clock (fixed dt, no
 * wall-clock jitter), with the train cruising through fixed German-speaking stretches at low sun, and
 * measures how much the shadows at a fixed view change from one frame to the next.
 *
 * Scene motion is cancelled by rendering each new frame k from the previous camera pose P(k-1): the
 * frame-k world (tree packing, LOD, cascade fit for P(k)) seen from P(k-1) is compared with frame k-1 seen
 * from P(k-1). Trains are hidden in both probe renders, so only world shadows count. Probe renders set
 * `csmShadowNode.suspendUpdates`, so they never refit the cascades. Steps with an origin shift or a camera
 * jump (exterior boom snap) are skipped and counted, since the pose swap cannot cancel them.
 *
 *   npm run probe:shadows                                  # all stretches, prints the table
 *   npm run probe:shadows -- --label before
 *   npm run probe:shadows -- --label after --compare before
 *   npm run probe:shadows -- --stretch salzburg-linz --frames 60 --images
 *   npm run probe:shadows -- --max-toggle 0.6              # gate: fail if mean toggle % exceeds 0.6
 *   npm run verify:stability                               # whole frame, wind frozen: fail if one frame toggles > 2 %
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitForEngine } from './lib/browser.mjs'
import { dataUrlBytes } from './lib/imageDiff.mjs'

const FPS = 45
const SEED = 20261213
const NOW_MS = Date.UTC(2026, 5, 21, 12, 0, 0)
const LOW_SUN_HOURS = 17.8
const WIDTH = 960
const HEIGHT = 600
const SETTLE_FRAMES = 150
const ROI_TOP = 0.38
const TOGGLE_RATIO = 1.4
const TOGGLE_FLOOR = 20
// Summed luma change that maps to full brightness in the heat image; fixed so runs compare by eye
const HEAT_FULL_SCALE = 400
// A camera that moves more than this in one frame (the train moves ~1.2 m) cut or snapped; the pose swap cannot cancel that
const CAMERA_JUMP_M = 2.5

export const STRETCHES = [
  { id: 'basel-zurich', label: 'Basel SBB -> Zürich HB', s: 44_683_351 + 41_000, camera: 'window' },
  { id: 'zurich-sargans', label: 'Zürich HB -> Sargans', s: 52_000, camera: 'window' },
  { id: 'salzburg-linz', label: 'Salzburg Hbf -> Linz Hbf', s: 431_191 + 56_000, camera: 'window' },
  { id: 'salzburg-linz-ext', label: 'Salzburg Hbf -> Linz Hbf, exterior', s: 431_191 + 56_000, camera: 'exterior' },
  { id: 'salzburg-yard', label: 'Into Salzburg Hbf, multi-track station', s: 431_191 - 600, camera: 'window' }
]

function parseArgs(argv) {
  const opts = { stretches: [], frames: 90, label: null, compare: null, images: false, noShadows: false, dump: [], maxToggle: null, maxSpike: null, roiTop: ROI_TOP, freezeWind: false, outDir: resolve('.verify/shadows'), port: 4191 }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--stretch' && argv[i + 1]) opts.stretches.push(argv[++i])
    else if (a === '--frames' && argv[i + 1]) opts.frames = Math.max(8, Number(argv[++i]) || opts.frames)
    else if (a === '--label' && argv[i + 1]) opts.label = argv[++i]
    else if (a === '--compare' && argv[i + 1]) opts.compare = argv[++i]
    else if (a === '--images') opts.images = true
    else if (a === '--no-shadows') opts.noShadows = true
    else if (a === '--full-frame') opts.roiTop = 0
    else if (a === '--freeze-wind') opts.freezeWind = true
    else if (a === '--across-shifts') opts.acrossShifts = true
    else if (a === '--dump' && argv[i + 1]) opts.dump = argv[++i].split(',').map(Number)
    else if (a === '--max-toggle' && argv[i + 1]) opts.maxToggle = Number(argv[++i])
    else if (a === '--max-spike' && argv[i + 1]) opts.maxSpike = Number(argv[++i])
    else if (a === '--out-dir' && argv[i + 1]) opts.outDir = resolve(argv[++i])
    else if (a === '--port' && argv[i + 1]) opts.port = Number(argv[++i]) || opts.port
  }
  return opts
}

/**
 * Virtual rAF clock. When on, time only moves on frames the probe marks with `advance`, so the engine's
 * frame limiter ticks exactly once per probe step at dt = 1/fps and skips the probe's own render frames.
 * three's node frame id still moves every real rAF, which the probe renders need (the post pass and the
 * shadow nodes render at most once per frame id).
 */
function installVirtualClock(fps) {
  const realRaf = window.requestAnimationFrame.bind(window)
  const clock = { on: false, advance: false, now: 0, lastReal: -1, step: 1000 / fps }
  window.__probeClock = clock
  window.requestAnimationFrame = (cb) =>
    realRaf((t) => {
      if (!clock.on) return cb(t)
      if (t !== clock.lastReal) {
        clock.lastReal = t
        if (clock.advance) clock.now += clock.step
        clock.advance = false
      }
      return cb(clock.now)
    })
}

async function setupStretch(page, stretch) {
  await page.evaluate(
    ({ stretch, seed, nowMs, hours }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setConsistForwardForTest?.(true)
      e.setTerrainSeedForTest(seed)
      e.setActiveDrawer('none')
      e.setRouteDistanceForTest(stretch.s)
      e.setClimateForTest({ localSolarTime: hours, weather: 'clear', wetness: 0.1, snowCover: 0, freezeClock: true, nowMs })
      e.setCarriage('lounge', true)
      e.setSeatIndex(0, true)
      e.setCameraMode(stretch.camera, true)
      if (stretch.camera === 'exterior') e.setExteriorZoomForTest({ distanceM: 34, elevationDeg: 16, azimuthDeg: 70, targetAlongTrainM: -40 })
    },
    { stretch, seed: SEED, nowMs: NOW_MS, hours: LOW_SUN_HOURS }
  )
}

/** Runs entirely in the page: steps the engine on the virtual clock and scores each frame pair. */
async function measure(page, frames, settle, wantImages, dump = [], roiTop = ROI_TOP, acrossShifts = false) {
  return page.evaluate(
    ({ frames, settle, wantImages, dump, heatFullScale, jumpM, roiTop, ratio, floor, acrossShifts }) =>
      new Promise((resolveRun, rejectRun) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        const src = document.querySelector('canvas')
        const w = src.width
        const h = src.height
        const y0 = Math.floor(h * roiTop)
        const rh = h - y0
        const n = w * rh
        const cv = new OffscreenCanvas(w, h)
        const ctx = cv.getContext('2d', { willReadFrequently: true })
        const luma = () => {
          ctx.drawImage(src, 0, 0)
          const d = ctx.getImageData(0, y0, w, rh).data
          const out = new Float32Array(n)
          for (let i = 0, j = 0; i < n; i++, j += 4) out[i] = 0.2126 * d[j] + 0.7152 * d[j + 1] + 0.0722 * d[j + 2]
          return out
        }
        const heat = new Float32Array(n)
        const stepHeat = new Float32Array(n)
        let pending = null
        let jumps = 0
        const dumps = []
        let prevUrl = null
        const steps = []
        let prevPose = null
        let prevA = null
        let firstA = null
        let probeShadowRenders = 0
        let shadowStart = 0
        let i = 0
        let shifts = -1
        let prevOrigin = null
        let crossed = 0
        let skipped = 0
        const clock = window.__probeClock
        let phase = 'advance'
        const next = (advance) => {
          clock.advance = advance
          requestAnimationFrame(tick)
        }
        const tick = () => {
          try {
            if (i < settle) {
              i++
              return next(true)
            }
            if (i === settle && phase === 'advance' && shadowStart === 0) shadowStart = e.getShadowMapRenderCount()
            if (phase === 'advance') {
              let shifted = e.getVisualDiagnostics().originShiftCount !== shifts
              if (shifted && acrossShifts && prevPose && prevOrigin) {
                const o = e.getOriginOffsetForTest()
                prevPose = [prevPose[0] - (o[0] - prevOrigin[0]), prevPose[1] - (o[1] - prevOrigin[1]), prevPose[2] - (o[2] - prevOrigin[2]), ...prevPose.slice(3)]
                crossed++
                shifted = false
              }
              if (shifted) skipped++
              phase = prevPose && !shifted ? 'B' : 'A'
              return next(false)
            }
            const c0 = e.getShadowMapRenderCount()
            if (phase === 'B') {
              e.renderShadowProbeView(prevPose)
              const b = luma()
              if (dump.includes(steps.length)) dumps.push({ step: steps.length, prev: prevUrl, next: src.toDataURL('image/png') })
              let sum = 0
              let toggles = 0
              for (let p = 0; p < n; p++) {
                const a = prevA[p]
                const v = b[p]
                const diff = Math.abs(a - v)
                sum += diff
                stepHeat[p] = diff
                const hi = Math.max(a, v)
                if (hi > floor && hi > ratio * Math.max(1, Math.min(a, v))) toggles++
              }
              pending = { mad: sum / n, togglePct: (toggles / n) * 100 }
              probeShadowRenders += e.getShadowMapRenderCount() - c0
              phase = 'A'
              return next(false)
            }
            const live = e.renderShadowProbeView(null)
            if (pending) {
              const jump = Math.hypot(live.pose[0] - prevPose[0], live.pose[1] - prevPose[1], live.pose[2] - prevPose[2])
              if (jump > jumpM) {
                jumps++
              } else {
                steps.push(pending)
                for (let p = 0; p < n; p++) heat[p] += stepHeat[p]
              }
              pending = null
            }
            prevPose = live.pose
            prevOrigin = live.origin
            shifts = live.originShifts
            prevA = luma()
            if (dump.length) prevUrl = src.toDataURL('image/png')
            if (!firstA) firstA = { url: wantImages ? src.toDataURL('image/png') : null }
            probeShadowRenders += e.getShadowMapRenderCount() - c0
            phase = 'advance'
            i++
            if (i < settle + frames) return next(true)
            const liveShadowRenders = e.getShadowMapRenderCount() - shadowStart - probeShadowRenders
            const finish = async () => {
              let heatPng = null
              let framePng = null
              if (wantImages) {
                const hc = new OffscreenCanvas(w, rh)
                const hx = hc.getContext('2d')
                const img = hx.createImageData(w, rh)
                const scale = 255 / heatFullScale
                for (let p = 0, j = 0; p < n; p++, j += 4) {
                  const v = Math.min(255, heat[p] * scale)
                  img.data[j] = v
                  img.data[j + 1] = v * 0.55
                  img.data[j + 2] = 0
                  img.data[j + 3] = 255
                }
                hx.putImageData(img, 0, 0)
                const toUrl = (blob) =>
                  new Promise((r) => {
                    const fr = new FileReader()
                    fr.onload = () => r(fr.result)
                    fr.readAsDataURL(blob)
                  })
                heatPng = await toUrl(await hc.convertToBlob({ type: 'image/png' }))
                framePng = firstA.url
              }
              resolveRun({ steps, dumps, skipped, crossed, jumps, liveShadowRenders, frames, heatPng, framePng, diag: e.getVisualDiagnostics(), grass: e.getNearGrassStatsForTest?.() ?? null })
            }
            finish().catch(rejectRun)
          } catch (err) {
            rejectRun(String(err?.stack || err))
          }
        }
        clock.now = performance.now()
        clock.on = true
        next(true)
      }),
    { frames: frames + 1, settle, wantImages, dump, heatFullScale: HEAT_FULL_SCALE, jumpM: CAMERA_JUMP_M, roiTop, ratio: TOGGLE_RATIO, floor: TOGGLE_FLOOR, acrossShifts }
  )
}

function summarize(stretch, r) {
  const mads = r.steps.map((s) => s.mad)
  const tog = r.steps.map((s) => s.togglePct)
  const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)
  const p95 = (a) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * 0.95))]
  const seconds = r.steps.length / FPS
  return {
    id: stretch.id,
    label: stretch.label,
    camera: stretch.camera,
    s: stretch.s,
    frames: r.steps.length,
    madMean: +mean(mads).toFixed(3),
    madP95: +p95(mads).toFixed(3),
    togglePctMean: +mean(tog).toFixed(3),
    togglePctP95: +p95(tog).toFixed(3),
    togglePctMax: +Math.max(...tog).toFixed(3),
    shadowRendersPerSec: +(r.liveShadowRenders / seconds).toFixed(1),
    region: r.diag?.region?.dominant ?? null,
    biome: r.diag?.biomeName ?? null,
    speedKmh: r.diag?.speedKmh ?? null,
    skippedOriginShiftSteps: r.skipped,
    crossedOriginShiftSteps: r.crossed,
    skippedCameraJumpSteps: r.jumps,
    grass: r.grass ? { lost: r.grass.lost, jobPhase: r.grass.jobPhase, recenters: r.grass.recenters, camera: r.grass.camera, bake: r.grass.bake } : null,
    steps: r.steps.map((x) => [+x.mad.toFixed(3), +x.togglePct.toFixed(3)]),
    csm: r.diag?.csmDiagnostics ?? null
  }
}

async function run() {
  const opts = parseArgs(process.argv.slice(2))
  const stretches = opts.stretches.length ? STRETCHES.filter((s) => opts.stretches.includes(s.id)) : STRETCHES
  if (!stretches.length) throw new Error(`unknown stretch; choose from ${STRETCHES.map((s) => s.id).join(', ')}`)
  mkdirSync(opts.outDir, { recursive: true })
  const preview = await startPreview(opts.port)
  let browser
  const errors = []
  const rows = []
  try {
    const launched = await launchWebGpuBrowser({ width: WIDTH, height: HEIGHT, dpr: 1 })
    browser = launched.browser
    const page = await launched.context.newPage()
    page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
    page.on('pageerror', (e) => errors.push(`page: ${e.message || e}`))
    await page.addInitScript(installVirtualClock, FPS)
    await page.goto(preview.url, { waitUntil: 'networkidle' })
    await waitForEngine(page)
    if (opts.noShadows) await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setDebugIsolation({ shadows: false }))
    if (opts.freezeWind) await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setFreezeForTest({ time: true }))
    for (const stretch of stretches) {
      await page.evaluate(() => (window.__probeClock.on = false))
      await setupStretch(page, stretch)
      const r = await measure(page, opts.frames, SETTLE_FRAMES, opts.images, opts.dump, opts.roiTop, opts.acrossShifts)
      for (const d of r.dumps) {
        writeFileSync(resolve(opts.outDir, `${stretch.id}-step${d.step}-a.png`), dataUrlBytes(d.prev))
        writeFileSync(resolve(opts.outDir, `${stretch.id}-step${d.step}-b.png`), dataUrlBytes(d.next))
      }
      const row = summarize(stretch, r)
      rows.push(row)
      if (opts.images) {
        const tag = opts.label ? `${opts.label}-` : ''
        writeFileSync(resolve(opts.outDir, `${tag}${stretch.id}-frame.png`), dataUrlBytes(r.framePng))
        writeFileSync(resolve(opts.outDir, `${tag}${stretch.id}-flicker-heat.png`), dataUrlBytes(r.heatPng))
      }
      console.log(
        `[shadows] ${row.id.padEnd(18)} ${row.camera.padEnd(8)} mad ${row.madMean.toFixed(3)} (p95 ${row.madP95.toFixed(3)}) | ` +
          `toggle ${row.togglePctMean.toFixed(3)}% (p95 ${row.togglePctP95.toFixed(3)}%, max ${row.togglePctMax.toFixed(3)}%) | ` +
          `shadow renders ${row.shadowRendersPerSec}/s | ${row.region ?? '?'}`
      )
    }
  } finally {
    await browser?.close()
    preview.stop()
  }

  const report = { version: JSON.parse(readFileSync('package.json', 'utf8')).version, seed: SEED, hours: LOW_SUN_HOURS, fps: FPS, frames: opts.frames, rows, errors }
  const name = opts.label ? `probe-${opts.label}.json` : 'probe.json'
  writeFileSync(resolve(opts.outDir, name), JSON.stringify(report, null, 2))

  const failures = [...errors]
  if (opts.compare) {
    const basePath = resolve(opts.outDir, `probe-${opts.compare}.json`)
    if (!existsSync(basePath)) throw new Error(`no ${basePath}`)
    const base = JSON.parse(readFileSync(basePath, 'utf8'))
    console.log(`\n[shadows] ${opts.label ?? 'current'} vs ${opts.compare}`)
    for (const row of rows) {
      const b = base.rows.find((x) => x.id === row.id)
      if (!b) continue
      const pct = (a, z) => (z > 0 ? `${(((a - z) / z) * 100).toFixed(0)}%` : 'n/a')
      console.log(
        `  ${row.id.padEnd(18)} mad ${b.madMean} -> ${row.madMean} (${pct(row.madMean, b.madMean)}) | toggle ${b.togglePctMean}% -> ${row.togglePctMean}% (${pct(row.togglePctMean, b.togglePctMean)}) | ` +
          `renders ${b.shadowRendersPerSec}/s -> ${row.shadowRendersPerSec}/s`
      )
    }
  }
  if (opts.maxToggle !== null) {
    for (const row of rows) {
      if (row.togglePctMean > opts.maxToggle) failures.push(`${row.id}: mean toggle ${row.togglePctMean}% > ${opts.maxToggle}%`)
    }
  }
  if (opts.maxSpike !== null) {
    for (const row of rows) {
      if (row.togglePctMax > opts.maxSpike) failures.push(`${row.id}: one frame toggled ${row.togglePctMax}% > ${opts.maxSpike}%`)
    }
  }
  if (failures.length) {
    console.error(`[shadows] FAILED (${failures.length})`)
    for (const f of failures) console.error(`  - ${f}`)
    process.exit(1)
  }
  console.log(`[shadows] done -> ${resolve(opts.outDir, name)}`)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
