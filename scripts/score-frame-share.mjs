/**
 * Frame share along the route for the scorers' cause ranking (landscape-acceptance and train-acceptance skills).
 * Real WebGPU renders: one object-ID render per pose (`captureClassMaskForTest`), classes in src/core/frameClasses.ts.
 *
 *   npm run score:frame-share                      # seat view + the left-window shot of each route region
 *   npm run score:frame-share -- --regions alps,danube
 *   npm run score:frame-share -- --skip-capture        # re-rank the latest scorecards against route.json
 *
 * Writes docs/landscape/frame-share/route.json (read by both scorers), route-masks.webp (the masks, for a look) and
 * RANKED.md: the causes of the latest train and station scorecards ranked by route share × gap.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'
import { classShares, judgedCauses, meanShares, rankByFrameShare, readFrameClasses } from './lib/frameShare.mjs'
import { TARGET } from './lib/landscapeScore.mjs'
import { compose, freePort } from './lib/scoreShared.mjs'
import { loadSourceModules } from './lib/ssr.mjs'
import { planStation, SEED } from './verify-stations.mjs'

const NOW_MS = Date.UTC(2026, 5, 21, 12, 0, 0)
const W = 480
const H = 300
const SETTLE_FRAMES = 150
/** One region per landscape family, so the route mean is not Zürich alone. */
const ROUTE_REGIONS = ['alps', 'danube', 'france', 'britain', 'jiangnan', 'hexi-desert', 'kazakh-steppe', 'great-plains', 'california-sierra', 'subarctic-wild']
/** The train scorer's seat-day pose: 1st-class lounge, seat 0, open line 45 km past Zürich HB. */
const SEAT = { station: 'zurich-hb', afterM: 45_000 }

function parseArgs(argv) {
  const o = { regions: ROUTE_REGIONS, port: 4395, out: resolve('docs/landscape/frame-share'), skipCapture: false }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--regions' && argv[i + 1]) o.regions = argv[++i].split(',').map((s) => s.trim())
    else if (argv[i] === '--port' && argv[i + 1]) o.port = Number(argv[++i]) || o.port
    else if (argv[i] === '--out' && argv[i + 1]) o.out = resolve(argv[++i])
    else if (argv[i] === '--skip-capture') o.skipCapture = true
  }
  return o
}

async function routePoses(regions) {
  const { server, modules } = await loadSourceModules(['/src/world/regions/RegionShots.ts'])
  try {
    return regions.map((r) => {
      const s = modules[0].buildRegionShotPlan(r).find((x) => x.id === 'window-left')
      return { id: r, label: s.label, routeS: s.routeS, seatIndex: s.seatIndex, yawDeg: s.yawDeg, pitchDeg: s.pitchDeg }
    })
  } finally {
    await server.close()
  }
}

/**
 * Pose the seat camera at one route point. The clock moves forward per pose (never back), so a station kit left
 * behind by the jump can fade out and free itself; a frozen clock keeps it drawn in the wrong place.
 */
async function pose(page, p, i) {
  const set = ({ p, seed, nowMs, elapsed }) => {
    const e = window.__CHILL_WINDOW_ENGINE__
    e.setConsistForwardForTest?.(true)
    e.setTerrainSeedForTest(seed)
    if (elapsed !== null) e.setElapsedForTest(elapsed)
    e.setActiveDrawer('none')
    e.setRouteDistanceForTest(p.routeS)
    e.setClimateForTest({ localSolarTime: 14.5, weather: 'clear', wetness: 0.1, snowCover: 0, freezeClock: true, nowMs })
    e.setCarriage('lounge', true)
    e.setSeatIndex(p.seatIndex, true)
    e.setCabinState({ lamps: false, curtains: false })
    e.setCameraMode('window', true)
    e.setWindowLookForTest(p.yawDeg, p.pitchDeg)
  }
  await page.evaluate(set, { p, seed: SEED, nowMs: NOW_MS, elapsed: 120 + i * 60 })
  await waitFrames(page, SETTLE_FRAMES)
  await page.evaluate(set, { p, seed: SEED, nowMs: NOW_MS, elapsed: null })
  await waitFrames(page, 4)
  const kits = (await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getStationSurroundingsDiagnostics()))?.stations ?? []
  return { ...(await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureClassMaskForTest())), kits: kits.map((k) => `${k.id} ${k.state} reveal ${k.reveal}`) }
}

/** Decode a PNG data URL without smoothing, so a pixel keeps its class colour. */
async function rawPixels(page, src) {
  const b64 = await page.evaluate(
    async ({ src, w, h }) => {
      const img = await new Promise((res, rej) => {
        const i = new Image()
        i.onload = () => res(i)
        i.onerror = rej
        i.src = src
      })
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const ctx = c.getContext('2d', { willReadFrequently: true })
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(img, 0, 0, w, h)
      const d = ctx.getImageData(0, 0, w, h).data
      let s = ''
      for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000))
      return btoa(s)
    },
    { src, w: W, h: H }
  )
  return { w: W, h: H, data: new Uint8ClampedArray(Buffer.from(b64, 'base64')) }
}

async function capture(opts) {
  const classes = readFrameClasses()
  const opaque = classes.filter((c) => c.id !== 'glass')
  const glassOnly = classes.filter((c) => c.id === 'glass')
  const st = await planStation(SEAT.station)
  const seat = { id: 'seat-day', label: `${SEAT.station} +${SEAT.afterM / 1000} km (train seat-day pose)`, routeS: st.lapStopS + SEAT.afterM, seatIndex: 0, yawDeg: 0, pitchDeg: 0 }
  const poses = [seat, ...(await routePoses(opts.regions))]
  const preview = await startPreview(await freePort(opts.port))
  let browser
  const shots = []
  const pngs = []
  const errors = []
  try {
    const launched = await launchWebGpuBrowser({ width: 1440, height: 900, dpr: 1.5, unthrottled: true })
    browser = launched.browser
    const page = await launched.context.newPage()
    page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
    page.on('pageerror', (e) => errors.push(`page: ${e.message || e}`))
    await page.goto(preview.url, { waitUntil: 'networkidle' })
    await waitForEngine(page)
    if (!(await page.evaluate(() => typeof window.__CHILL_WINDOW_ENGINE__.captureClassMaskForTest === 'function'))) throw new Error('this preview has no captureClassMaskForTest; run npm run build')
    await waitFrames(page, 60)
    for (const [i, p] of poses.entries()) {
      const r = await pose(page, p, i)
      if (!r.png || !r.glassPng) throw new Error(`${p.id}: class mask render returned nothing`)
      const shares = classShares(await rawPixels(page, r.png), opaque)
      const glassMask = await rawPixels(page, r.glassPng)
      const g = classShares(glassMask, classes)
      shares.glass = g.glass
      shots.push({ ...p, shares, kits: r.kits, overlays: r.overlays, unmatched: r.unmatched.slice(0, 12), byClass: r.byClass })
      pngs.push(r.png)
      const top = Object.entries(shares).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${Math.round(v * 100)}%`)
      console.log(`[frame-share] ${p.id}: ${top.join(', ')}${shares.other > 0.01 ? ` (other ${Math.round(shares.other * 100)} %)` : ''}`)
    }
    mkdirSync(opts.out, { recursive: true })
    writeFileSync(resolve(opts.out, 'route-masks.webp'), await compose(page, pngs.slice(0, 6), { width: 1440, quality: 0.7, labels: poses.slice(0, 6).map((p) => p.id) }))
  } finally {
    await browser?.close()
    preview.stop()
  }
  const route = shots.slice(1)
  const out = {
    version: JSON.parse(readFileSync('package.json', 'utf8')).version,
    generated: new Date().toISOString(),
    note: 'Share of the frame per class (object-ID render, src/core/frameClasses.ts). glass = pixels seen through glass; the other classes sum to 1.',
    seat: { pose: seat.label, shares: shots[0].shares },
    route: { regions: route.map((s) => s.id), shares: meanShares(route.map((s) => s.shares)) },
    shots,
    errors
  }
  writeFileSync(resolve(opts.out, 'route.json'), JSON.stringify(out, null, 1) + '\n')
  console.log(`[frame-share] -> ${resolve(opts.out, 'route.json')}`)
}

const vkey = (v) => v.split('.').map((n) => n.padStart(4, '0')).join('.')

/** Station scorecards this many patch versions behind the current one describe art that has changed since. */
const STALE_VERSIONS = 20

/** The newest committed scorecard of the train and of each station, without stale ones. */
function latestScorecards(version) {
  const out = []
  const trainDir = resolve('docs/landscape/train/evidence')
  const tv = readdirSync(trainDir).filter((v) => existsSync(resolve(trainDir, v, 'score/scorecard.json'))).sort((a, b) => vkey(b).localeCompare(vkey(a)))[0]
  if (tv) out.push({ label: `train v${tv}`, path: resolve(trainDir, tv, 'score/scorecard.json') })
  const stDir = resolve('docs/landscape/stations/evidence')
  const latest = new Map()
  for (const v of readdirSync(stDir))
    for (const id of existsSync(resolve(stDir, v)) ? readdirSync(resolve(stDir, v)) : [])
      if (existsSync(resolve(stDir, v, id, 'score/scorecard.json')) && (!latest.has(id) || vkey(v) > vkey(latest.get(id)))) latest.set(id, v)
  const patch = (v) => Number(v.split('.')[2])
  for (const [id, v] of latest) out.push({ label: `${id} v${v}`, path: resolve(stDir, v, id, 'score/scorecard.json'), stale: v.split('.').slice(0, 2).join('.') !== version.split('.').slice(0, 2).join('.') || patch(version) - patch(v) > STALE_VERSIONS })
  return out
}

const pct = (v) => (v === null || v === undefined ? '–' : `${Math.round(v * 1000) / 10} %`)

function rank(opts) {
  const route = JSON.parse(readFileSync(resolve(opts.out, 'route.json'), 'utf8'))
  const fs = { seat: route.seat.shares, route: route.route.shares }
  const causes = []
  const cards = latestScorecards(route.version)
  for (const card of cards.filter((c) => !c.stale)) {
    const sc = JSON.parse(readFileSync(card.path, 'utf8'))
    const measured = (sc.allCauses ?? []).filter((c) => !c.judged).map(({ classes, seatShare, routeShare, rank, ...c }) => c)
    const profile = sc.profile === 'train' ? 'train' : 'landscape'
    const judged = judgedCauses(sc.evidence?.judges?.notes, sc.dimensions, TARGET, profile)
    for (const c of rankByFrameShare([...measured, ...judged], fs, profile)) causes.push({ ...c, card: card.label })
  }
  causes.sort((a, b) => b.rank - a.rank || b.lost - a.lost || b.size - a.size)
  const classRows = Object.keys(fs.route).filter((k) => k !== 'other' || fs.route.other > 0).sort((a, b) => fs.route[b] - fs.route[a])
  const L = []
  L.push(`# Causes ranked by frame share × gap (v${route.version})`)
  L.push('')
  L.push('Rule: start each round with the change that covers the largest share of the frame. Rank = route share × points lost (gap to 3).')
  L.push(`Shares come from an object-ID render of the seat view (\`npm run score:frame-share\`, classes in \`src/core/frameClasses.ts\`).`)
  L.push(`Seat view: ${route.seat.pose}. Route: the left-window shot of ${route.route.regions.length} regions (${route.route.regions.join(', ')}).`)
  L.push(`Causes come from the newest committed scorecard of the train and of each station (${cards.filter((c) => !c.stale).map((c) => c.label).join(', ')}); judged dimensions without a measured cause get one cause per class the judges name.`)
  const stale = cards.filter((c) => c.stale)
  if (stale.length) L.push(`Left out as stale (more than ${STALE_VERSIONS} versions old): ${stale.map((c) => c.label).join(', ')}.`)
  L.push('')
  L.push('## Ranked causes')
  L.push('')
  L.push('| # | Rank | Route share | Seat share | Gap | Classes | Scorecard | Dimension | Cause |')
  L.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
  causes.slice(0, 20).forEach((c, i) => L.push(`| ${i + 1} | ${c.rank} | ${pct(c.routeShare)} | ${pct(c.seatShare)} | ${c.lost} | ${c.classes.join(', ')} | ${c.card} | ${c.dimension} | ${c.cause.replace(/\|/g, '/')} |`))
  if (causes.length > 20) L.push('', `${causes.length - 20} more causes rank lower (route share × gap ≤ ${causes[19].rank}).`)
  const named = new Set(causes.filter((c) => c.classes.length <= 2).flatMap((c) => c.classes))
  const uncovered = classRows.filter((k) => k !== 'glass' && fs.route[k] >= 0.05 && !named.has(k))
  if (uncovered.length) L.push('', `No scorecard names a cause for ${uncovered.map((k) => `${k} (${pct(fs.route[k])} of the route frame)`).join(', ')} (only whole-frame colour causes touch them): score the open line before ranking them.`)
  L.push('')
  L.push('## Frame share per class')
  L.push('')
  L.push(`| Class | Route mean | Seat view | ${route.shots.slice(1).map((s) => s.id).join(' | ')} |`)
  L.push(`| --- | --- | --- | ${route.shots.slice(1).map(() => '---').join(' | ')} |`)
  for (const k of classRows) L.push(`| ${k} | ${pct(fs.route[k])} | ${pct(fs.seat[k])} | ${route.shots.slice(1).map((s) => pct(s.shares[k])).join(' | ')} |`)
  L.push('')
  L.push('`glass` is the part of the frame seen through glass (it overlaps the outdoor classes); the other classes sum to 100 %.')
  L.push('')
  L.push('![masks](./route-masks.webp)')
  writeFileSync(resolve(opts.out, 'RANKED.md'), L.join('\n') + '\n')
  console.log(`[frame-share] ranked ${causes.length} causes -> ${resolve(opts.out, 'RANKED.md')}`)
  causes.slice(0, 5).forEach((c, i) => console.log(`  ${i + 1}. ${c.rank} (route ${pct(c.routeShare)}, gap ${c.lost}) ${c.card} ${c.dimension}: ${c.cause.slice(0, 140)}`))
}

export async function main(argv) {
  const opts = parseArgs(argv)
  if (!opts.skipCapture) await capture(opts)
  rank(opts)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
