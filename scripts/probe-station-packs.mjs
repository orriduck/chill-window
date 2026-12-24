// Muted real-browser probe of station pack streaming (.agents/skills/station-surroundings-10km/SKILL.md "Station packs and streaming").
//   node scripts/probe-station-packs.mjs <scenario> [--url http://127.0.0.1:8791/] [--out .verify/packs]
// Scenarios:
//   cold-zurich   fresh visit at Zurich HB, then a reload (second visit must take the packs from Cache Storage)
//   cold-linz     fresh visit with a saved ride at Linz Hbf
//   jump          Zurich HB, then a jump to the Linz Hbf platform (the pack is fetched on demand)
//   ride-<id>     ride in real time from 34 km before the stop to the stop (ride-zurich-hb starts at Zurich and rides to Sargans)
// The browser runs with --mute-audio. Without --url it serves dist/ with vite preview (run `npm run build` first).
// Writes <out>/<scenario>.json: pack network log, per-second train position, frame times, pack and kit states.

import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, withMutedQuery } from './lib/browser.mjs'
import { loadSourceModules } from './lib/ssr.mjs'

const args = process.argv.slice(2)
const scenario = args[0]
const opt = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt)
const outDir = resolve(opt('--out', '.verify/packs'))
const HITCH_MS = 33.4
if (!scenario) throw new Error('usage: probe-station-packs.mjs <cold-zurich|cold-linz|jump|ride-<id>>')

const ssr = await loadSourceModules(['/src/world/GlobalRailNetwork.ts'])
const [net] = ssr.modules
await ssr.server.close()
const station = (id) => ({ index: net.getStationIndexById(id), stopS: net.getStationStopS(net.getStationIndexById(id)) })

const preview = opt('--url', null) ? null : await startPreview(4239)
const baseUrl = withMutedQuery(opt('--url', preview?.url))
const { browser, context } = await launchWebGpuBrowser({ width: 1280, height: 800, dpr: 1, extraArgs: ['--mute-audio', '--enable-precise-memory-info'] })
const page = await context.newPage()
const t0 = Date.now()
const errors = []
const network = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('requestfinished', async (req) => {
  const u = new URL(req.url())
  if (!u.pathname.startsWith('/packs/') && !u.pathname.startsWith('/stations/')) return
  const sizes = await req.sizes().catch(() => null)
  const res = await req.response().catch(() => null)
  const timing = req.timing()
  network.push({ path: u.pathname, atS: Math.round((Date.now() - t0) / 100) / 10, status: res?.status() ?? 0, encodedBytes: sizes ? sizes.responseBodySize : null, ms: Math.round(timing.responseEnd), cacheControl: res ? await res.headerValue('cache-control') : null })
})

const engine = (fn, arg) => page.evaluate(fn, arg)

async function bootTo(url) {
  const navAt = Date.now()
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  const entry = page.locator('[data-entry-action="continue"]')
  await entry.waitFor({ state: 'visible', timeout: 180_000 })
  await page.locator('.hud-shell').waitFor({ state: 'attached', timeout: 180_000 })
  const curtainMs = Date.now() - navAt
  await entry.click()
  return curtainMs
}

/** Samples once per second until `until(state)` is true or maxS passed; every frame delta above HITCH_MS is kept. */
async function record(label, untilSrc, maxS) {
  return engine(
    ({ label, untilSrc, maxS, hitchMs }) =>
      new Promise((res) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        const until = new Function('m', 'packs', 'kit', `return (${untilSrc})`)
        const samples = []
        const hitches = []
        const start = performance.now()
        let last = start
        let next = 1000
        e.resetPerfProfile()
        const step = (now) => {
          const gap = now - last
          last = now
          const m = e.getMotionDiagnostics()
          if (gap > hitchMs && now - start > 1500) hitches.push({ t: Math.round(now - start), gapMs: Math.round(gap * 10) / 10, s: Math.round(m.s) })
          const t = now - start
          if (t >= next) {
            next += 1000
            const p = e.getPerfProfile()
            e.resetPerfProfile()
            const packs = e.getStationPackDiagnostics()
            const kit = e.getStationSurroundingsDiagnostics()?.stations?.[0] ?? null
            samples.push({
              t: Math.round(t / 1000),
              s: Math.round(m.s),
              phase: m.phase,
              kmh: Math.round(m.speedMs * 3.6),
              frames: p.frameCount,
              p95Ms: p.phases.frameDeltaMs?.p95 ?? 0,
              maxMs: p.phases.frameDeltaMs?.max ?? 0,
              drawCalls: p.phases.drawCalls?.max ?? 0,
              heapMb: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
              packs: packs ? packs.packs.filter((x) => x.state !== 'idle' || x.fetches + x.cacheHits > 0).map((x) => `${x.id}:${x.state}:${x.fetches}/${x.cacheHits}`).join(',') : null,
              kit: kit ? { id: kit.id, state: kit.state, fetchMs: kit.fetchMs, parseMs: kit.parseMs, buildMs: kit.buildMs, worstStepMs: kit.worstStepMs, reveal: kit.reveal } : null
            })
            if (until(m, packs, kit) || t / 1000 > maxS) {
              res({ label, samples, hitches, packs: e.getStationPackDiagnostics() })
              return
            }
          }
          requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
    { label, untilSrc, maxS, hitchMs: HITCH_MS }
  )
}

const report = { scenario, url: baseUrl, startedAt: new Date().toISOString(), phases: [] }
try {
  if (scenario === 'cold-zurich' || scenario === 'jump') {
    report.curtainMs = await bootTo(baseUrl)
    report.bootNetwork = [...network]
    report.phases.push(await record('settle', 'false', 20))
    if (scenario === 'cold-zurich') {
      const before = network.length
      report.reloadCurtainMs = await bootTo(baseUrl)
      report.reloadNetwork = network.slice(before)
      report.phases.push(await record('reload-settle', "kit && kit.state === 'ready' && kit.reveal >= 1", 60))
    } else {
      const before = network.length
      await engine((i) => window.__CHILL_WINDOW_ENGINE__.jumpToStationDwell(i), station('linz-hbf').index)
      report.phases.push(await record('jump', "kit && kit.id === 'linz-hbf' && kit.state === 'ready' && kit.reveal >= 1", 90))
      report.jumpNetwork = network.slice(before)
    }
  } else if (scenario === 'cold-linz') {
    await context.addInitScript((stopS) => {
      if (!sessionStorage.getItem('probe-seeded')) {
        sessionStorage.setItem('probe-seeded', '1')
        localStorage.setItem('chill-window:journey-progress:v2', JSON.stringify({ routeDistanceM: stopS, visitedStationIds: ['zurich-hb'] }))
      }
    }, net.sceneryS(station('linz-hbf').stopS))
    report.curtainMs = await bootTo(baseUrl)
    report.bootNetwork = [...network]
    report.phases.push(await record('settle', "kit && kit.state === 'ready' && kit.reveal >= 1", 60))
  } else if (scenario.startsWith('ride-')) {
    const id = scenario.slice(5)
    report.curtainMs = await bootTo(baseUrl)
    await record('boot-settle', 'false', 10)
    const before = network.length
    if (id === 'zurich-hb') {
      await engine(() => window.__CHILL_WINDOW_ENGINE__.departNow())
      report.phases.push(await record('ride', "m.phase === 'dwelling' && m.s > 80000", 3600))
    } else {
      const { stopS } = station(id)
      await engine((s) => window.__CHILL_WINDOW_ENGINE__.jumpToS(s), stopS - 34_000)
      report.phases.push(await record('ride', `m.phase === 'dwelling' && m.s > ${stopS - 2000}`, 3600))
    }
    report.rideNetwork = network.slice(before)
  } else {
    throw new Error(`unknown scenario ${scenario}`)
  }
} finally {
  report.network = network
  report.errors = errors
  mkdirSync(outDir, { recursive: true })
  writeFileSync(resolve(outDir, `${scenario}.json`), JSON.stringify(report, null, 2))
  await browser.close()
  preview?.stop()
}

const summary = {
  scenario,
  curtainMs: report.curtainMs,
  reloadCurtainMs: report.reloadCurtainMs,
  packRequests: network.filter((n) => n.path.startsWith('/packs/')).map((n) => `${n.atS}s ${n.path.replace(/\/[0-9a-f]{12}\//, '/…/')} ${n.encodedBytes}B ${n.ms}ms`),
  legacyKitRequests: network.filter((n) => n.path.startsWith('/stations/')).length,
  phases: report.phases.map((p) => {
    const w = p.samples.filter((s) => s.t > 2)
    const frames = w.reduce((a, s) => a + s.frames, 0)
    return { label: p.label, seconds: w.length, fps: w.length ? Math.round((frames / w.length) * 10) / 10 : 0, worstFrameMs: Math.max(0, ...w.map((s) => s.maxMs)), hitches: p.hitches.length, packs: p.packs?.packs?.filter((x) => x.fetches + x.cacheHits > 0) }
  }),
  errors: errors.slice(0, 5)
}
console.log(JSON.stringify(summary, null, 2))
