import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'

const SEED = 20261213
const NOW_MS = Date.UTC(2026, 5, 21, 12, 0, 0)
const TARGET_FPS = 45
const FRAME_BUDGET_MS = 1000 / TARGET_FPS

const LIGHTING_SCENES = [
  {
    id: 'exterior-golden-hour',
    biome: 'nordic-alpine',
    climate: { localSolarTime: 18.2, weather: 'clear', wetness: 0.05, snowCover: 0.25 },
    camera: { mode: 'exterior', zoom: { distanceM: 70, elevationDeg: 11, azimuthDeg: 64, side: 1, targetAlongTrainM: -110 } }
  },
  {
    id: 'exterior-overcast-snow',
    biome: 'nordic-alpine',
    climate: { localSolarTime: 13.0, weather: 'snow', wetness: 0.3, snowCover: 0.9 },
    camera: { mode: 'exterior', zoom: { distanceM: 140, elevationDeg: 18, azimuthDeg: 120, side: -1, targetAlongTrainM: -150 } }
  },
  {
    id: 'window-night-cabin',
    biome: 'nordic-alpine',
    climate: { localSolarTime: 22.5, weather: 'clear', wetness: 0.0, snowCover: 0.3 },
    camera: { mode: 'window', carriage: 'lounge', seat: 0, yawDeg: 0 }
  }
]

function parseArgs(argv) {
  const opts = { label: new Date().toISOString().replace(/[:.]/g, '-'), compare: null, frames: 240, port: 4198, root: resolve('.verify/bench-lighting') }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--label' && argv[i + 1]) opts.label = argv[++i]
    else if (a === '--compare' && argv[i + 1]) opts.compare = argv[++i]
    else if (a === '--frames' && argv[i + 1]) opts.frames = Math.max(30, Number(argv[++i]) || opts.frames)
    else if (a === '--port' && argv[i + 1]) opts.port = Number(argv[++i]) || opts.port
  }
  return opts
}

function stats(deltas) {
  const sorted = [...deltas].sort((a, b) => a - b)
  const pick = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
  const avg = deltas.reduce((s, v) => s + v, 0) / deltas.length
  const r = (v) => Math.round(v * 100) / 100
  return { avgMs: r(avg), p50Ms: r(pick(0.5)), p95Ms: r(pick(0.95)), maxMs: r(sorted[sorted.length - 1]), fps: r(1000 / avg) }
}

async function applyScene(page, scene) {
  await page.evaluate(
    ({ scene, seed, nowMs }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setTerrainSeedForTest(seed)
      e.setActiveDrawer('none')
      e.jumpToBiome(scene.biome, false)
      e.setClimateForTest({ ...scene.climate, freezeClock: true, nowMs })
      e.setCameraMode(scene.camera.mode, true)
      if (scene.camera.mode === 'window') {
        e.setCarriage(scene.camera.carriage, true)
        e.setSeatIndex(scene.camera.seat, true)
        e.setWindowLookForTest(scene.camera.yawDeg, 0)
        e.setCabinState({ lamps: true, stove: true, curtains: false })
      } else {
        e.setExteriorZoomForTest(scene.camera.zoom)
      }
    },
    { scene, seed: SEED, nowMs: NOW_MS }
  )
}

async function measure(page, scene, frames) {
  await applyScene(page, scene)
  await waitFrames(page, 90)
  await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.resetPerfProfile())
  const deltas = await page.evaluate(
    (n) =>
      new Promise((res) => {
        const out = []
        let last = performance.now()
        const step = (t) => {
          out.push(t - last)
          last = t
          if (out.length < n) requestAnimationFrame(step)
          else res(out)
        }
        requestAnimationFrame(step)
      }),
    frames
  )
  const diag = await page.evaluate(() => {
    const e = window.__CHILL_WINDOW_ENGINE__
    const d = e.getVisualDiagnostics()
    const p = e.getPerfProfile().phases
    const r = (v) => Math.round(v * 100) / 100
    return {
      backend: d.backend,
      drawCalls: d.drawCalls,
      triangles: d.triangles,
      shadowCasters: d.shadowCasterCount,
      viewport: d.viewport,
      dpr: d.dpr,
      cpuAvgMs: r(p.cpuTotalMs.avg),
      renderSubmitAvgMs: r(p.renderSubmitMs.avg)
    }
  })
  await applyScene(page, scene)
  const png = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())
  return { id: scene.id, frame: stats(deltas.slice(1)), ...diag, png }
}

async function diffImages(page, a, b) {
  return page.evaluate(
    async ({ a, b }) => {
      const load = (src) =>
        new Promise((res, rej) => {
          const img = new Image()
          img.onload = () => res(img)
          img.onerror = rej
          img.src = src
        })
      const [ia, ib] = await Promise.all([load(a), load(b)])
      const w = Math.min(ia.width, ib.width)
      const h = Math.min(ia.height, ib.height)
      const px = (img) => {
        const c = document.createElement('canvas')
        c.width = w
        c.height = h
        const ctx = c.getContext('2d')
        ctx.drawImage(img, 0, 0, w, h)
        return ctx.getImageData(0, 0, w, h).data
      }
      const da = px(ia)
      const db = px(ib)
      let sum = 0
      let changed = 0
      let lumA = 0
      let lumB = 0
      for (let i = 0; i < da.length; i += 4) {
        const d = (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])) / 3
        sum += d
        if (d > 16) changed++
        lumA += 0.2126 * da[i] + 0.7152 * da[i + 1] + 0.0722 * da[i + 2]
        lumB += 0.2126 * db[i] + 0.7152 * db[i + 1] + 0.0722 * db[i + 2]
      }
      const n = da.length / 4
      const r = (v) => Math.round(v * 100) / 100
      return { meanAbsDiff: r(sum / n), changedPixelsPct: r((changed / n) * 100), meanLumaBefore: r(lumA / n), meanLumaAfter: r(lumB / n) }
    },
    { a, b }
  )
}

async function run() {
  const opts = parseArgs(process.argv.slice(2))
  const outDir = resolve(opts.root, opts.label)
  mkdirSync(outDir, { recursive: true })
  const baseline = opts.compare ? resolve(opts.root, opts.compare, 'bench.json') : null
  if (baseline && !existsSync(baseline)) throw new Error(`No benchmark at ${baseline}`)

  const preview = await startPreview(opts.port)
  let browser
  try {
    const launched = await launchWebGpuBrowser({ width: 1440, height: 900, dpr: 1.5, unthrottled: true })
    browser = launched.browser
    const page = await launched.context.newPage()
    await page.goto(preview.url, { waitUntil: 'networkidle' })
    await waitForEngine(page)
    await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setFrameCapForTest?.(null))
    await waitFrames(page, 60)

    const results = []
    for (const scene of LIGHTING_SCENES) {
      const r = await measure(page, scene, opts.frames)
      const file = `${scene.id}.png`
      writeFileSync(resolve(outDir, file), Buffer.from(r.png.split(',')[1], 'base64'))
      results.push({ ...r, png: undefined, image: file })
      console.log(
        `[bench] ${scene.id.padEnd(24)} avg ${r.frame.avgMs} ms p95 ${r.frame.p95Ms} ms (${r.frame.fps} fps uncapped, ${Math.round((r.frame.avgMs / FRAME_BUDGET_MS) * 100)}% of the ${TARGET_FPS} fps budget) cpu ${r.cpuAvgMs} ms submit ${r.renderSubmitAvgMs} ms | draws ${r.drawCalls} tris ${r.triangles} | ${r.backend}`
      )
    }

    const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8'))
    const report = { label: opts.label, version: pkg.version, targetFps: TARGET_FPS, timestamp: new Date().toISOString(), frames: opts.frames, seed: SEED, nowMs: NOW_MS, scenes: results }

    if (baseline) {
      const before = JSON.parse(readFileSync(baseline, 'utf8'))
      report.compare = { against: opts.compare, scenes: [] }
      for (const r of results) {
        const b = before.scenes.find((s) => s.id === r.id)
        if (!b) continue
        const toData = (p) => `data:image/png;base64,${readFileSync(p).toString('base64')}`
        const img = await diffImages(page, toData(resolve(opts.root, opts.compare, b.image)), toData(resolve(outDir, r.image)))
        const c = {
          id: r.id,
          avgMsDelta: Math.round((r.frame.avgMs - b.frame.avgMs) * 100) / 100,
          p95MsDelta: Math.round((r.frame.p95Ms - b.frame.p95Ms) * 100) / 100,
          drawCallsDelta: r.drawCalls - b.drawCalls,
          ...img
        }
        report.compare.scenes.push(c)
        console.log(
          `[compare] ${r.id.padEnd(24)} avg ${c.avgMsDelta >= 0 ? '+' : ''}${c.avgMsDelta} ms p95 ${c.p95MsDelta >= 0 ? '+' : ''}${c.p95MsDelta} ms draws ${c.drawCallsDelta >= 0 ? '+' : ''}${c.drawCallsDelta} | image diff ${c.meanAbsDiff} (${c.changedPixelsPct}% px) luma ${c.meanLumaBefore} -> ${c.meanLumaAfter}`
        )
      }
    }

    writeFileSync(resolve(outDir, 'bench.json'), JSON.stringify(report, null, 2))
    console.log(`[bench] saved ${outDir}`)
  } finally {
    await browser?.close()
    preview.stop()
  }
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
