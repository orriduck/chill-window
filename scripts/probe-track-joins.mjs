/**
 * Track-join views for one station: top-down tiles along the game line and ground-level views at chosen points,
 * with the `?debugCamera=1` free camera. Never clicks the entry screen, so audio stays locked.
 *
 *   node scripts/probe-track-joins.mjs --url http://127.0.0.1:5297/ --station zurich-hb --label before
 *   node scripts/probe-track-joins.mjs --station sargans --from -3000 --to 3000 --step 600 --up 220 --hour 18.4
 *   node scripts/probe-track-joins.mjs --station sargans --shots shots.json   # [{ "at": 120, "hour": 13, "position": {...}, "lookAt": {...}, "label": "..." }] debug-camera poses
 *   node scripts/probe-track-joins.mjs --station sargans --left -12 --side -24      # centre the tiles on the yard, ground views from the yard side
 *   node scripts/probe-track-joins.mjs --station sargans --date 2026-01-15       # one fixed day for all sheets (default 2026-07-01)
 *
 * Writes <out>/<station>/<label>-top.jpg (top-down strip) and <label>-ground.jpg (ground level at the same points).
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { launchWebGpuBrowser, startPreview, waitFrames, withMutedQuery } from './lib/browser.mjs'

function parseArgs(argv) {
  const o = { station: 'zurich-hb', from: -2000, to: 2000, step: 500, up: 160, hour: 13, label: 'probe', out: '.verify/track-joins', url: null, port: 4233, cell: 480, ground: true, s: null, left: 0, side: 14, shots: null, date: '2026-07-01' }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--station') o.station = argv[++i]
    else if (a === '--from') o.from = Number(argv[++i])
    else if (a === '--to') o.to = Number(argv[++i])
    else if (a === '--step') o.step = Number(argv[++i])
    else if (a === '--up') o.up = Number(argv[++i])
    else if (a === '--hour') o.hour = Number(argv[++i])
    else if (a === '--label') o.label = argv[++i]
    else if (a === '--out') o.out = argv[++i]
    else if (a === '--url') o.url = argv[++i]
    else if (a === '--cell') o.cell = Number(argv[++i])
    else if (a === '--no-ground') o.ground = false
    else if (a === '--s') o.s = Number(argv[++i])
    else if (a === '--left') o.left = Number(argv[++i])
    else if (a === '--shots') o.shots = JSON.parse(readFileSync(argv[++i], 'utf8'))
    else if (a === '--date') o.date = argv[++i]
    else if (a === '--side') o.side = Number(argv[++i])
  }
  return o
}

const label = (text, w) =>
  Buffer.from(`<svg width="${w}" height="28"><rect width="100%" height="100%" fill="black" fill-opacity="0.55"/><text x="8" y="19" font-family="Helvetica" font-size="16" fill="white">${text}</text></svg>`)

async function cell(dataUrl, w, text) {
  const buf = await sharp(Buffer.from(dataUrl.split(',')[1], 'base64')).resize({ width: w, height: w }).toBuffer()
  return sharp(buf).composite([{ input: label(text, w), top: 0, left: 0 }]).jpeg({ quality: 82 }).toBuffer()
}

async function strip(cells, w, path, cols) {
  const rows = Math.ceil(cells.length / cols)
  const comps = cells.map((input, i) => ({ input, top: Math.floor(i / cols) * w, left: (i % cols) * w }))
  await sharp({ create: { width: cols * w, height: rows * w, channels: 3, background: '#111' } }).composite(comps).jpeg({ quality: 80 }).toFile(path)
}

async function main() {
  const o = parseArgs(process.argv.slice(2))
  const outDir = resolve(o.out, o.station)
  mkdirSync(outDir, { recursive: true })
  const preview = o.url ? null : await startPreview(o.port)
  const base = withMutedQuery(o.url ?? preview.url)
  const url = base + (base.includes('?') ? '&' : '?') + 'debugCamera=1'
  const { browser, context } = await launchWebGpuBrowser({ width: 900, height: 900, dpr: 1 })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(url)
  await page.waitForFunction(() => Boolean(window.__CHILL_WINDOW_ENGINE__ && window.__chillDebug && document.querySelector('.hud-shell')), null, { timeout: 90_000 })
  await page.addStyleTag({ content: '.loading-screen,.hud-shell{display:none!important}' })
  const { stop, loop } = await page.evaluate(async (id) => {
    const m = await import('/src/world/GlobalRailNetwork.ts')
    return { stop: m.getStationStopS(m.getStationIndexById(id)), loop: m.GLOBAL_LOOP_LENGTH_M }
  }, o.station)
  const routeS = (along) => (((o.s ?? stop) + along) % loop + loop) % loop
  // Jump, then wait until every station kit near the train is built and faded in, so the tiles show it.
  const place = (along, hour) =>
    page.evaluate(async ({ s, hour, nowMs }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setRouteDistanceForTest(s)
      e.setClimateForTest({ localSolarTime: hour, weather: 'clear', wetness: 0.1, freezeClock: true, nowMs })
      const t0 = performance.now()
      while (performance.now() - t0 < 30_000) {
        await new Promise((r) => setTimeout(r, 250))
        const st = e.getStationSurroundingsDiagnostics?.().stations ?? []
        if (st.every((k) => k.state === 'ready' && (k.reveal ?? 1) >= 1)) break
      }
    }, { s: routeS(along), hour, nowMs: Date.parse(`${o.date}T12:00:00Z`) })
  if (o.shots) {
    const cells = []
    for (const shot of o.shots) {
      await place(shot.at ?? 0, shot.hour ?? o.hour)
      await waitFrames(page, 40)
      await page.evaluate((p) => window.__chillDebug.camera.set({ position: p.position, lookAt: p.lookAt, fov: p.fov ?? 55 }), shot)
      await waitFrames(page, 60)
      cells.push(await cell(await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame()), o.cell, shot.label ?? `at ${shot.at}`))
      console.log(`[joins] ${o.station} ${shot.label ?? shot.at}`)
    }
    await strip(cells, o.cell, resolve(outDir, `${o.label}-shots.jpg`), Math.min(4, cells.length))
    console.log(`[joins] ${outDir}/${o.label}-shots.jpg errors=${errors.length}`)
    await browser.close()
    preview?.stop()
    return
  }
  const tops = []
  const grounds = []
  for (let along = o.from; along <= o.to; along += o.step) {
    await place(along, o.hour)
    await waitFrames(page, 40)
    await page.evaluate(({ up, left }) => window.__chillDebug.camera.set({ position: { along: 0, left, up }, lookAt: { along: 0.5, left, up: 0 }, fov: 60 }), { up: o.up, left: o.left })
    await waitFrames(page, 60)
    tops.push(await cell(await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame()), o.cell, `top ${along} m`))
    if (o.ground) {
      await page.evaluate((side) => window.__chillDebug.camera.set({ position: { along: -30, left: side, up: 2.2, aboveGround: true }, lookAt: { along: 60, left: side * 0.4, up: 0 }, fov: 60 }), o.side)
      await waitFrames(page, 40)
      grounds.push(await cell(await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame()), o.cell, `ground ${along} m`))
    }
    console.log(`[joins] ${o.station} ${along} m`)
  }
  const cols = Math.min(5, tops.length)
  await strip(tops, o.cell, resolve(outDir, `${o.label}-top.jpg`), cols)
  if (grounds.length) await strip(grounds, o.cell, resolve(outDir, `${o.label}-ground.jpg`), cols)
  writeFileSync(resolve(outDir, `${o.label}.json`), JSON.stringify({ station: o.station, stop, errors }, null, 2))
  console.log(`[joins] ${outDir}/${o.label}-top.jpg errors=${errors.length}`)
  await browser.close()
  preview?.stop()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
