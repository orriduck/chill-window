/**
 * Debug-camera view pack: one place on the route, several viewpoints and times of day, one grid.
 * Uses the `?debugCamera=1` free camera (docs/DEBUG.md). Never clicks the entry screen, so audio stays locked.
 *
 *   node scripts/probe-debug-views.mjs --station kyzylorda --before-m 60000 --label after
 *   node scripts/probe-debug-views.mjs --s 6153000 --hours 13,18.4,22 --views window,chase,ground,opposite,high
 *   node scripts/probe-debug-views.mjs --url http://localhost:5297/ ...     # use a running dev server instead of vite preview
 *   node scripts/probe-debug-views.mjs ... --moving 6                       # also capture the opposite-track view 6x, 1 s apart, while the train runs
 *
 * Writes <out>/<label>-grid.jpg, one JPEG per cell, and <label>.json (fps, draw calls, frame shares per cell).
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { launchWebGpuBrowser, startPreview, waitFrames, withMutedQuery } from './lib/browser.mjs'
import { classShares, readFrameClasses } from './lib/frameShare.mjs'

const CLASSES = readFrameClasses()

const VIEWS = {
  window: null,
  chase: { position: { along: -46, left: 16, up: 11 }, lookAt: { along: 30, up: 2.5 }, fov: 44 },
  ground: { position: { along: 40, left: 9, up: 1.7, aboveGround: true }, lookAt: { along: 160, left: -6, up: 1.2 }, fov: 50 },
  opposite: { position: { along: 0, left: -2.6, up: 3.4 }, lookAt: { along: 60, left: -4.6, up: 0 }, fov: 50 },
  high: { position: { along: -300, left: 260, up: 220, aboveGround: true }, lookAt: { along: 900, left: -400, up: 0 }, fov: 50 },
  far: { position: { along: 0, left: 0, up: 12 }, lookAt: { along: 0, left: 3000, up: 120 }, fov: 40 }
}

function parseArgs(argv) {
  const o = { station: 'kyzylorda', beforeM: 60_000, s: null, hours: [13, 16.3, 21], views: ['window', 'chase', 'ground', 'opposite', 'high'], label: 'probe', out: '.verify/debug-views', url: null, port: 4231, moving: 0, cell: 640, weather: 'clear', yaw: 0 }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--station') o.station = argv[++i]
    else if (a === '--before-m') o.beforeM = Number(argv[++i])
    else if (a === '--s') o.s = Number(argv[++i])
    else if (a === '--hours') o.hours = argv[++i].split(',').map(Number)
    else if (a === '--views') o.views = argv[++i].split(',')
    else if (a === '--label') o.label = argv[++i]
    else if (a === '--out') o.out = argv[++i]
    else if (a === '--url') o.url = argv[++i]
    else if (a === '--moving') o.moving = Number(argv[++i])
    else if (a === '--cell') o.cell = Number(argv[++i])
    else if (a === '--weather') o.weather = argv[++i]
    else if (a === '--yaw') o.yaw = Number(argv[++i])
  }
  return o
}

const label = (text, w) =>
  Buffer.from(`<svg width="${w}" height="34"><rect width="100%" height="100%" fill="black" fill-opacity="0.55"/><text x="10" y="23" font-family="Helvetica" font-size="19" fill="white">${text}</text></svg>`)

async function cellJpeg(dataUrl, w, text) {
  const img = sharp(Buffer.from(dataUrl.split(',')[1], 'base64')).resize({ width: w })
  const buf = await img.toBuffer()
  return sharp(buf).composite([{ input: label(text, w), top: 0, left: 0 }]).jpeg({ quality: 82 }).toBuffer()
}

async function grid(rows, w, path) {
  const h = Math.round((w * 800) / 1280)
  const cols = Math.max(...rows.map((r) => r.length))
  const comps = []
  rows.forEach((r, y) => r.forEach((buf, x) => comps.push({ input: buf, top: y * h, left: x * w })))
  await sharp({ create: { width: cols * w, height: rows.length * h, channels: 3, background: '#111' } }).composite(comps).jpeg({ quality: 80 }).toFile(path)
}

async function waitKitReady(page, timeoutMs = 60_000) {
  const t0 = Date.now()
  while (Date.now() - t0 < timeoutMs) {
    const d = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getStationSurroundingsDiagnostics?.() ?? null)
    const kits = d?.stations ?? []
    if (kits.length ? kits.every((k) => k.state === 'ready' && k.reveal >= 0.99) : Date.now() - t0 > 3000) return
    if (kits.some((k) => k.state === 'error')) throw new Error(`station kit failed: ${JSON.stringify(kits)}`)
    await waitFrames(page, 15)
  }
  throw new Error('station kit never became ready')
}

async function main() {
  const o = parseArgs(process.argv.slice(2))
  const outDir = resolve(o.out)
  mkdirSync(outDir, { recursive: true })
  const preview = o.url ? null : await startPreview(o.port)
  const base = withMutedQuery(o.url ?? preview.url)
  const url = base + (base.includes('?') ? '&' : '?') + 'debugCamera=1'
  const { browser, context } = await launchWebGpuBrowser({ width: 1280, height: 800, dpr: 1 })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(url)
  await page.waitForFunction(() => Boolean(window.__CHILL_WINDOW_ENGINE__ && window.__chillDebug && document.querySelector('.hud-shell')), null, { timeout: 60_000 })
  await page.addStyleTag({ content: '.loading-screen,.hud-shell{display:none!important}' })

  const s = await page.evaluate(async ({ station, beforeM, s }) => {
    if (s) return s
    const m = await import('/src/world/GlobalRailNetwork.ts').catch(() => null)
    const st = m?.GLOBAL_STATIONS.find((x) => x.id === station)
    return st ? st.stationDistanceM - beforeM : null
  }, o)
  if (!s) throw new Error('No route position: pass --s when probing a build (station lookup needs the dev server)')

  const report = { label: o.label, s, url, cells: [], moving: [], errors }
  const rows = []
  for (const hour of o.hours) {
    const row = []
    for (const view of o.views) {
      await page.evaluate(({ s, hour, weather }) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        e.setActiveDrawer('none')
        e.setRouteDistanceForTest(s)
        e.setClimateForTest({ localSolarTime: hour, weather, freezeClock: true })
      }, { s, hour, weather: o.weather })
      await waitFrames(page, 30)
      await waitKitReady(page)
      await page.evaluate(({ pose, yaw }) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        if (pose) window.__chillDebug.camera.set(pose)
        else {
          window.__chillDebug.camera.window()
          e.setCarriage('lounge', true)
          e.setCameraMode('window', true)
          e.setWindowLookForTest?.(yaw, 0)
        }
        e.resetPerfProfile()
      }, { pose: VIEWS[view], yaw: o.yaw })
      await waitFrames(page, 150)
      const cell = await page.evaluate(async () => {
        const e = window.__CHILL_WINDOW_ENGINE__
        const p = e.getPerfProfile()
        const v = e.getVisualDiagnostics()
        const mask = await e.captureClassMaskForTest?.().catch(() => null)
        return { fps: p.realFps, drawCalls: v.drawCalls, maskPng: mask?.png ?? null, frame: e.captureFrame() }
      })
      if (cell.maskPng) {
        const { data, info } = await sharp(Buffer.from(cell.maskPng.split(',')[1], 'base64')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        cell.shares = Object.fromEntries(Object.entries(classShares({ data, w: info.width, h: info.height }, CLASSES)).filter(([, v]) => v > 0.005))
      }
      delete cell.maskPng
      const text = `${view} ${hour}h  ${cell.fps ? Math.round(cell.fps) + ' fps' : ''} ${cell.drawCalls ?? ''} dc`
      const buf = await cellJpeg(cell.frame, o.cell, text)
      writeFileSync(resolve(outDir, `${o.label}-${view}-${hour}.jpg`), buf)
      row.push(buf)
      delete cell.frame
      report.cells.push({ view, hour, ...cell })
      console.log(`[cell] ${text}`)
    }
    rows.push(row)
  }
  await grid(rows, o.cell, resolve(outDir, `${o.label}-grid.jpg`))

  if (o.moving > 0) {
    await page.evaluate(({ s }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setRouteDistanceForTest(s)
      e.setClimateForTest({ localSolarTime: 13, weather: 'clear', freezeClock: true })
      e.setFreezeForTest?.({ motion: false, time: false })
    }, { s })
    await waitFrames(page, 30)
    const strip = []
    for (const pose of ['opposite', 'chase']) {
      await page.evaluate((p) => window.__chillDebug.camera.set(p), VIEWS[pose])
      const row = []
      for (let i = 0; i < o.moving; i++) {
        await page.waitForTimeout(1000)
        const f = await page.evaluate(() => {
          const e = window.__CHILL_WINDOW_ENGINE__
          return { s: e.getMotionDiagnostics().s, v: e.getMotionDiagnostics().speedMs, frame: e.captureFrame() }
        })
        const buf = await cellJpeg(f.frame, o.cell, `${pose} moving t=${i + 1}s s=${Math.round(f.s)} ${Math.round(f.v * 3.6)} km/h`)
        writeFileSync(resolve(outDir, `${o.label}-moving-${pose}-${i}.jpg`), buf)
        row.push(buf)
        report.moving.push({ pose, i, s: f.s, speedMs: f.v })
      }
      strip.push(row)
    }
    await grid(strip, o.cell, resolve(outDir, `${o.label}-moving.jpg`))
  }

  writeFileSync(resolve(outDir, `${o.label}.json`), JSON.stringify(report, null, 2))
  console.log(`[probe] ${outDir}/${o.label}-grid.jpg  errors=${errors.length}`)
  await browser.close()
  preview?.stop()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
