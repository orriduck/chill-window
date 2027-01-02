/**
 * Frame-time stability on real route runs through several regions (landscape-acceptance, performance).
 * Each segment teleports to a point on the loop, lets the world rebuild, then rides in real time at the
 * 60 fps step and records the delta and the CPU work of every rendered frame.
 *
 *   npm run verify:route-stability                                   # default route, about 6 min
 *   node scripts/verify-route-stability.mjs --seconds 30 --out-dir .verify/route
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'
import { loadSourceModules } from './lib/ssr.mjs'
import { segmentLevel, STABILITY_RULES, summariseFrames, summariseWork } from './lib/frameStability.mjs'

const SEED = 20261213
const NOW_MS = Date.UTC(2026, 5, 21, 12, 0, 0)
const REBUILD_S = 6

export const ROUTE = [
  { label: 'dense city', kind: 'city', station: 'zurich-hb', fromM: 400, mode: 'seconds' },
  { label: 'mountains', kind: 'mountains', station: 'sargans', fromM: 25_000, mode: 'seconds' },
  { label: 'station approach', kind: 'approach', station: 'innsbruck-hbf', fromM: -2_500, mode: 'arrive' },
  { label: 'open country', kind: 'open', station: 'linz-hbf', fromM: 40_000, mode: 'seconds' },
  { label: 'city approach', kind: 'approach', station: 'wien-hbf', fromM: -2_500, mode: 'arrive' },
  { label: 'border plain', kind: 'open', station: 'wien-hbf', fromM: 50_000, mode: 'seconds' },
  { label: 'maine forest', kind: 'forest', station: 'waterville-me', fromM: 60_000, mode: 'seconds' }
]

function parseArgs(argv) {
  const o = { seconds: 40, outDir: resolve('.verify/route'), port: 4193 }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--seconds') o.seconds = Number(argv[++i]) || o.seconds
    else if (a === '--out-dir' && argv[i + 1]) o.outDir = resolve(argv[++i])
    else if (a === '--port' && argv[i + 1]) o.port = Number(argv[++i]) || o.port
  }
  return o
}

async function planRoute() {
  const { server, modules } = await loadSourceModules(['/src/world/GlobalRailNetwork.ts'])
  try {
    const [net] = modules
    return ROUTE.map((seg) => {
      const number = net.getStationIndexById(seg.station)
      const st = net.GLOBAL_STATIONS[number - 1]
      if (!st || st.id !== seg.station) throw new Error(`unknown station "${seg.station}"`)
      const stopS = net.getStationStopS(number + net.GLOBAL_STATIONS.length)
      return { ...seg, country: st.country, profile: st.profile, startS: stopS + seg.fromM, stopS }
    })
  } finally {
    await server.close()
  }
}

async function rideSegment(page, seg, seconds) {
  await page.evaluate(
    ({ s, seed, nowMs }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setConsistForwardForTest?.(true)
      e.setFrameCapForTest(60)
      e.setTerrainSeedForTest(seed)
      e.setElapsedForTest(null)
      e.setActiveDrawer('none')
      e.setClimateForTest({ localSolarTime: 14.5, weather: 'clear', wetness: 0.1, snowCover: 0, freezeClock: true, nowMs })
      e.setCarriage('lounge', true)
      e.setSeatIndex(0, true)
      e.setCameraMode('window', true)
      e.jumpToS(s)
    },
    { s: seg.startS, seed: SEED, nowMs: NOW_MS }
  )
  return page.evaluate(
    ({ rebuildS, seconds, mode }) =>
      new Promise((res) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        const t0 = performance.now()
        const samples = []
        const diag = []
        let recording = false
        let nextDiag = 0
        const tick = (now) => {
          const t = (now - t0) / 1000
          if (!recording && t >= rebuildS) {
            recording = true
            e.takeFrameSamplesForTest()
            nextDiag = t + 1
          } else if (recording && t >= nextDiag) {
            nextDiag += 1
            const p = e.getPerfProfile()
            samples.push(...e.takeFrameSamplesForTest())
            diag.push({ triangles: Math.round(p.phases.triangles?.max ?? 0), drawCalls: p.phases.drawCalls?.max ?? 0 })
          }
          const m = e.getMotionDiagnostics()
          const over = recording && (mode === 'arrive' ? m.phase === 'dwelling' : t - rebuildS >= seconds)
          if (over || t > rebuildS + seconds * 3) {
            samples.push(...e.takeFrameSamplesForTest())
            res({ deltas: samples.map((x) => x.frameDeltaMs), work: samples.map((x) => x.cpuTotalMs), diag, endKmh: Math.round(m.speedMs * 3.6) })
          } else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      }),
    { rebuildS: REBUILD_S, seconds, mode: seg.mode }
  )
}

async function run() {
  const opts = parseArgs(process.argv.slice(2))
  const route = await planRoute()
  mkdirSync(opts.outDir, { recursive: true })
  const errors = []
  const segments = []
  const preview = await startPreview(opts.port)
  let browser
  try {
    const launched = await launchWebGpuBrowser({ width: 1440, height: 900, dpr: 1.5 })
    browser = launched.browser
    const page = await launched.context.newPage()
    page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
    page.on('pageerror', (e) => errors.push(`page: ${e.message || e}`))
    await page.goto(preview.url, { waitUntil: 'networkidle' })
    await waitForEngine(page)
    await waitFrames(page, 60)
    for (const seg of route) {
      const r = await rideSegment(page, seg, opts.seconds)
      const summary = { ...summariseFrames(r.deltas), ...summariseWork(r.work) }
      const lvl = segmentLevel(summary)
      const diagnostics = {
        maxTriangles: Math.max(0, ...r.diag.map((d) => d.triangles)),
        maxDrawCalls: Math.max(0, ...r.diag.map((d) => d.drawCalls))
      }
      segments.push({ label: seg.label, kind: seg.kind, station: seg.station, country: seg.country, profile: seg.profile, fromM: seg.fromM, ...summary, level: lvl.level, why: lvl.why, diagnostics })
      console.log(`[route] ${seg.label.padEnd(16)} ${seg.country.padEnd(11)} ${summary.fps} fps held ${summary.heldShare} p95 ${summary.p95Ms} p99 ${summary.p99Ms} max ${summary.maxMs} work max ${summary.workMaxMs} over 16.7 ms ${summary.workOver60Share} over 22.2 ms ${summary.workOverShare} hitches ${summary.hitches} → ${lvl.level} (${lvl.why})`)
    }
  } finally {
    await browser?.close()
    preview.stop()
  }
  const report = { version: JSON.parse(readFileSync('package.json', 'utf8')).version, seed: SEED, rules: STABILITY_RULES, segmentSeconds: opts.seconds, segments, errors }
  writeFileSync(resolve(opts.outDir, 'report-route.json'), JSON.stringify(report, null, 2))
  console.log(`[route] wrote ${resolve(opts.outDir, 'report-route.json')}`)
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})
