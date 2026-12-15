import { mkdirSync, renameSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { launchWebGpuBrowser, startPreview } from './lib/browser.mjs'

export const DEFAULT_URL = 'https://chill-window.orriduck.workers.dev'

function parseArgs(argv) {
  const opts = {
    url: process.env.SMOKE_URL || DEFAULT_URL,
    outDir: resolve('.verify/live'),
    timeoutS: 120,
    shots: [],
    video: false,
    preview: false,
    webgl: process.platform === 'linux'
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--out-dir') opts.outDir = resolve(argv[++i])
    else if (a === '--timeout') opts.timeoutS = Number(argv[++i])
    else if (a === '--shots') opts.shots = argv[++i].split(',').map(Number)
    else if (a === '--video') opts.video = true
    else if (a === '--preview') opts.preview = true
    else if (a === '--webgl') opts.webgl = true
    else if (a === '--webgpu') opts.webgl = false
    else if (!a.startsWith('--')) opts.url = a
  }
  return opts
}

const readState = (page) =>
  page.evaluate(() => {
    const loading = document.querySelector('.loading-screen')
    const fill = document.querySelector('.loading-meter-fill')
    const track = document.querySelector('.loading-meter-track')
    const engine = window.__CHILL_WINDOW_ENGINE__
    let frames = null
    try {
      frames = engine?.getPerfProfile?.().frameCount ?? null
    } catch {
      frames = null
    }
    return {
      loadingVisible: Boolean(loading && !loading.classList.contains('is-revealing')),
      stage: document.querySelector('.loading-stage-pill')?.textContent ?? null,
      status: document.querySelector('.loading-progress')?.textContent ?? null,
      pctText: document.querySelector('.loading-pct')?.textContent ?? null,
      fillPct: fill && track ? Math.round((fill.getBoundingClientRect().width / track.getBoundingClientRect().width) * 100) : null,
      engine: Boolean(engine),
      hud: Boolean(document.querySelector('.hud-shell')),
      frames,
      error: document.querySelector('.loading-screen[role="alert"]')?.textContent ?? null
    }
  })

const canvasStats = (page) =>
  page.evaluate(async () => {
    const src = window.__CHILL_WINDOW_ENGINE__.captureFrame()
    if (!src) return null
    const img = new Image()
    img.src = src
    await img.decode()
    const c = document.createElement('canvas')
    c.width = 160
    c.height = 100
    const ctx = c.getContext('2d')
    ctx.drawImage(img, 0, 0, c.width, c.height)
    const d = ctx.getImageData(0, 0, c.width, c.height).data
    let sum = 0
    let sq = 0
    const n = d.length / 4
    for (let i = 0; i < d.length; i += 4) {
      const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
      sum += l
      sq += l * l
    }
    const mean = sum / n
    return { mean: Math.round(mean * 10) / 10, std: Math.round(Math.sqrt(Math.max(0, sq / n - mean * mean)) * 10) / 10 }
  })

const MIN_CANVAS_STD = 6

export async function smokeLive({ url, outDir, timeoutS = 120, shots = [], video = false, webgl = false, log = console.log }) {
  mkdirSync(outDir, { recursive: true })
  const softwareGpu = process.platform === 'linux' ? ['--enable-unsafe-swiftshader'] : []
  const { browser } = await launchWebGpuBrowser({ width: 1280, height: 800, dpr: 1, extraArgs: softwareGpu })
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    ...(video ? { recordVideo: { dir: outDir, size: { width: 1280, height: 800 } } } : {})
  })
  const consoleErrors = []
  const pageErrors = []
  const timeline = []
  const result = { url, ok: false, consoleErrors, pageErrors, timeline, shots: [] }
  const page = await context.newPage()
  if (webgl) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined }))
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()))
  page.on('pageerror', (e) => pageErrors.push(e.message || String(e)))
  const t0 = Date.now()
  const elapsed = () => (Date.now() - t0) / 1000
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
    result.gpu = await page.evaluate(async () => {
      if (!navigator.gpu) return 'no navigator.gpu (WebGL fallback)'
      const a = await navigator.gpu.requestAdapter()
      return a ? 'adapter ok' : 'no adapter'
    })
    const pending = [...shots].sort((a, b) => a - b)
    const snap = async (label) => {
      const path = join(outDir, `live-${label}.png`)
      await page.screenshot({ path })
      result.shots.push(path)
    }
    await snap('load')
    let lastLog = -1
    const deadline = Math.max(timeoutS, ...shots, 0)
    while (elapsed() < deadline) {
      const s = { t: Math.round(elapsed() * 10) / 10, ...(await readState(page)) }
      if (Math.floor(s.t / 5) !== lastLog) {
        lastLog = Math.floor(s.t / 5)
        timeline.push(s)
        log(`[${s.t.toFixed(1)}s] loading=${s.loadingVisible} ${s.stage ?? ''} ${s.status ?? ''} ${s.pctText ?? ''} fill=${s.fillPct ?? '-'}% engine=${s.engine} hud=${s.hud} frames=${s.frames}`)
      }
      if (result.firstFrameS == null && s.engine && s.hud && !s.loadingVisible && s.frames > 0) {
        result.firstFrameS = s.t
        timeline.push(s)
        log(`First rendered frame after ${s.t}s`)
        await snap('first-frame')
      }
      if (s.error) {
        result.rendererError = s.error
        break
      }
      while (pending.length && elapsed() >= pending[0]) await snap(`${pending.shift()}s`)
      if (result.firstFrameS != null && !pending.length && elapsed() >= result.firstFrameS + 2) break
      await page.waitForTimeout(250)
    }
    result.final = await readState(page)
    if (result.firstFrameS != null) {
      await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.resetPerfProfile())
      await page.waitForTimeout(3000)
      const prof = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getPerfProfile())
      result.framesIn3s = prof.frameCount
      result.realFps = prof.realFps
      result.canvas = await canvasStats(page)
    }
    result.ok =
      result.firstFrameS != null &&
      result.framesIn3s > 0 &&
      (result.canvas?.std ?? 0) >= MIN_CANVAS_STD &&
      pageErrors.length === 0
  } finally {
    const v = page.video()
    await context.close()
    await browser.close()
    if (v) {
      const raw = await v.path()
      const dest = join(outDir, 'live-session.webm')
      renameSync(raw, dest)
      result.video = dest
    }
  }
  return result
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  const opts = parseArgs(process.argv.slice(2))
  const attempts = Number(process.env.SMOKE_ATTEMPTS ?? 1)
  const preview = opts.preview ? await startPreview(4187) : null
  if (preview) opts.url = preview.url
  let r
  try {
    for (let i = 1; i <= attempts; i++) {
      r = await smokeLive(opts)
      if (r.ok || i === attempts) break
      console.log(`Attempt ${i}/${attempts} did not reach a rendered frame; retrying`)
    }
  } finally {
    preview?.stop()
  }
  console.log(`\nChill Window live render check: ${opts.url}`)
  console.log('=========================================')
  console.log(`WebGPU: ${r.gpu}`)
  console.log(`First rendered frame: ${r.firstFrameS != null ? `${r.firstFrameS}s` : 'never'}`)
  console.log(`Frames in 3 s after first frame: ${r.framesIn3s ?? '-'} (${r.realFps ?? '-'} fps)`)
  console.log(`Canvas luminance: ${r.canvas ? `mean ${r.canvas.mean}, std ${r.canvas.std} (need std >= ${MIN_CANVAS_STD})` : 'not captured'}`)
  console.log(`Final state: ${JSON.stringify(r.final)}`)
  console.log(`Console errors (${r.consoleErrors.length}): ${r.consoleErrors.slice(0, 5).join(' | ')}`)
  console.log(`Page errors (${r.pageErrors.length}): ${r.pageErrors.slice(0, 5).join(' | ')}`)
  console.log(`Screenshots: ${r.shots.join(', ')}`)
  if (r.video) console.log(`Video: ${r.video}`)
  if (r.rendererError) console.log(`Renderer error screen: ${r.rendererError}`)
  if (!r.ok) {
    console.error('\nLive render check FAILED.')
    process.exit(1)
  }
  console.log('\nLive render check PASSED.')
}
