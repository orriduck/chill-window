/**
 * Dense contact sheets of one ride: from above, from the front of the train, left window and right window, at every
 * step along the line and at a fine step around tunnel mouths, bridges and street bridges.
 *
 *   node scripts/ride-sweep.mjs --from 0 --to 10650 --step 50 --near 2688,3544 --reach 60 --fine 5
 *   node scripts/ride-sweep.mjs --url http://127.0.0.1:5297/ --ranges 1240-2760:5 --label before
 *
 * Without --url it serves `dist` (npm run build first). Distances are route metres from the stop of --station (default
 * zurich-hb). The script looks up the stop; --s gives another route metre, as for the way in of a terminus. --jobs splits the ride over that many browsers.
 * Writes <out>/<station>/<label>-<first>-<last>.jpg: 8 places per band, 2 bands per sheet.
 */
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { loadNetworkFacts } from '../tools/station-packs/bake.mjs'
import { launchWebGpuBrowser, startPreview, waitFrames, withMutedQuery } from './lib/browser.mjs'

const VIEWS = [
  ['above', { position: { along: -30, left: 0, up: 62 }, lookAt: { along: 14, left: 0, up: 0 }, fov: 62 }],
  ['front', { position: { along: 0, left: 0, up: 2.7 }, lookAt: { along: 60, left: 0, up: 1.6 }, fov: 62 }],
  ['left', { position: { along: 0, left: 1.7, up: 2.5 }, lookAt: { along: 1, left: 40, up: 1.6 }, fov: 62 }],
  ['right', { position: { along: 0, left: -1.7, up: 2.5 }, lookAt: { along: 1, left: -40, up: 1.6 }, fov: 62 }]
]
/** The views stand this far before the front of the train, so the train is in none of them. */
const AHEAD_M = 30
const COLS = 8
const BANDS = 2
const W = 240
const H = 160

function parseArgs(argv) {
  const o = { station: 'zurich-hb', s: null, from: 0, to: 10650, step: 50, near: [], reach: 60, fine: 5, ranges: null, hour: 13, date: '2026-07-01', label: 'ride', out: '.verify/ride-sweep', url: null, port: 4243, jobs: 3 }
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].replace(/^--/, ''), value = argv[++i]
    if (!(key in o)) throw new Error(`unknown option --${key}`)
    o[key] = key === 'near' ? value.split(',').map(Number) : ['station', 'date', 'label', 'out', 'url', 'ranges'].includes(key) ? value : Number(value)
  }
  return o
}

function places(o) {
  const at = new Set()
  const add = (a, b, step) => { for (let d = a; d <= b; d += step) at.add(Math.round(d)) }
  if (o.ranges) for (const part of o.ranges.split(',')) { const [, a, b, step] = part.match(/^(-?\d+)-(-?\d+):(\d+)$/); add(+a, +b, +step) }
  else add(o.from, o.to, o.step)
  for (const n of o.near) add(n - o.reach, n + o.reach, o.fine)
  return [...at].sort((a, b) => a - b)
}

const caption = (text) => Buffer.from(`<svg width="${W}" height="16"><rect width="100%" height="100%" fill="black" fill-opacity="0.6"/><text x="4" y="12" font-family="Helvetica" font-size="11" fill="white">${text}</text></svg>`)

async function sheet(o, cells, path) {
  const rows = Math.ceil(cells.length / COLS) * VIEWS.length
  const comps = cells.flatMap(({ views }, i) => views.map((input, v) => ({ input, left: (i % COLS) * W, top: (Math.floor(i / COLS) * VIEWS.length + v) * H })))
  await sharp({ create: { width: COLS * W, height: rows * H, channels: 3, background: '#111' } }).composite(comps).jpeg({ quality: 80 }).toFile(path)
}

async function ride(o, url, list, outDir) {
  const { browser, context } = await launchWebGpuBrowser({ width: W * 2, height: H * 2, dpr: 1 })
  await context.addInitScript(() => localStorage.setItem('chill-window:journey-progress:v2', JSON.stringify({ routeDistanceM: 0, visitedStationIds: ['zurich-hb'], backgroundTrack: null })))
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(url)
  await page.waitForFunction(() => Boolean(window.__CHILL_WINDOW_ENGINE__ && window.__chillDebug && document.querySelector('.hud-shell')), null, { timeout: 120_000 })
  await page.addStyleTag({ content: '.loading-screen,.hud-shell{display:none!important}' })
  let cells = []
  const flush = async () => {
    if (!cells.length) return
    const path = resolve(outDir, `${o.label}-${String(cells[0].d).padStart(5, '0')}-${String(cells.at(-1).d).padStart(5, '0')}.jpg`)
    await sheet(o, cells, path)
    console.log(`[ride] ${path} errors=${errors.length}`)
    cells = []
  }
  for (const d of list) {
    await page.evaluate(async ({ s, hour, nowMs }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setActiveDrawer('none')
      e.setFreezeForTest({ motion: true })
      e.setRouteDistanceForTest(s)
      e.setClimateForTest({ localSolarTime: hour, weather: 'clear', wetness: 0.1, freezeClock: true, nowMs })
      const t0 = performance.now()
      while (performance.now() - t0 < 60_000) {
        const kits = e.getStationSurroundingsDiagnostics?.().stations ?? []
        // No kit stands on the open line: its houses and streets need a moment.
        if (kits.length ? kits.every((k) => k.state === 'ready' && (k.reveal ?? 1) >= 1) : performance.now() - t0 > 5_000) break
        await new Promise((r) => setTimeout(r, 100))
      }
    }, { s: Math.max(0, o.s + d - AHEAD_M), hour: o.hour, nowMs: Date.parse(`${o.date}T12:00:00Z`) })
    const lead = o.s + d - Math.max(0, o.s + d - AHEAD_M)
    const views = []
    for (const [name, pose] of VIEWS) {
      await page.evaluate(({ pose, lead }) => {
        const move = (p) => ({ ...p, along: (p.along ?? 0) + lead })
        window.__chillDebug.camera.set({ position: move(pose.position), lookAt: move(pose.lookAt), fov: pose.fov })
      }, { pose, lead })
      await waitFrames(page, views.length ? 3 : 12)
      const png = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())
      views.push(await sharp(await sharp(Buffer.from(png.split(',')[1], 'base64')).resize({ width: W, height: H }).toBuffer()).composite([{ input: caption(`${d} m ${name}`), top: 0, left: 0 }]).jpeg({ quality: 82 }).toBuffer())
    }
    cells.push({ d, views })
    if (cells.length === COLS * BANDS) await flush()
  }
  await flush()
  await browser.close()
}

const o = parseArgs(process.argv.slice(2))
if (o.s === null) {
  const facts = await loadNetworkFacts(resolve(import.meta.dirname, '..')), stop = facts.stations[o.station]
  await facts.close()
  if (!stop) throw new Error(`Unknown station ${o.station}`)
  o.s = stop.routeKm * 1_000
}
const outDir = resolve(o.out, o.station)
mkdirSync(outDir, { recursive: true })
const preview = o.url ? null : await startPreview(o.port)
try {
  const base = withMutedQuery(o.url ?? preview.url)
  const url = `${base}${base.includes('?') ? '&' : '?'}debugCamera=1`
  const list = places(o)
  const perJob = Math.ceil(list.length / o.jobs / (COLS * BANDS)) * COLS * BANDS
  await Promise.all(Array.from({ length: o.jobs }, (_, j) => list.slice(j * perJob, (j + 1) * perJob)).filter((l) => l.length).map((l) => ride(o, url, l, outDir)))
  console.log(`[ride] ${list.length} places, ${outDir}`)
} finally {
  preview?.stop()
}
