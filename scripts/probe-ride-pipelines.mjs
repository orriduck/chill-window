// Rides into stations from 2.6 km out (the station builds and compiles mid-ride) and reports frames over budget,
// long tasks and every render pipeline created synchronously inside a frame (a first-sight GPU compile).
//   node scripts/probe-ride-pipelines.mjs [--dist dir] [--label name] [--passes 2] [--segments 0,1,2,3]
// Each pass opens a new page in the same browser: pass 1 meets a cold GPU cache when the browser's cache is empty,
// later passes a warm one. Serves dist/ by default (run `npm run build` first).

import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'
import { findChromeExecutable } from './lib/browser.mjs'
import { loadSourceModules } from './lib/ssr.mjs'

const args = process.argv.slice(2)
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d }
const dist = opt('--dist', 'dist')
const label = opt('--label', 'ride')
const passes = Number(opt('--passes', 2))
const port = Number(opt('--port', 4281))
const ROUTE = [
  { label: 'Zurich kit departure', station: 'zurich-hb', fromM: 300, secs: 40 },
  { label: 'Innsbruck approach', station: 'innsbruck-hbf', fromM: -2_600, secs: 120 },
  { label: 'Wien approach', station: 'wien-hbf', fromM: -2_600, secs: 120 },
  { label: 'Shymkent approach', station: 'shymkent', fromM: -2_600, secs: 120 }
]
const only = opt('--segments', null)?.split(',').map(Number) ?? ROUTE.map((_, i) => i)
const OVER_MS = 40

const { server, modules } = await loadSourceModules(['/src/world/GlobalRailNetwork.ts'])
const [net] = modules
const plan = ROUTE.map((seg) => ({ ...seg, startS: net.getStationStopS(net.getStationIndexById(seg.station) + net.GLOBAL_STATIONS.length) + seg.fromM }))
await server.close()

const preview = spawn('npx', ['vite', 'preview', '--outDir', dist, '--port', String(port), '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore' })
const url = `http://127.0.0.1:${port}/`
for (let i = 0; i < 80; i++) { try { if ((await fetch(url)).ok) break } catch {} await new Promise((r) => setTimeout(r, 250)) }
const browser = await chromium.launch({
  headless: true,
  executablePath: findChromeExecutable(),
  args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan,UseSkiaRenderer', '--use-gl=angle', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--mute-audio', '--window-size=1440,900']
})
const out = { label, dist, passes: [] }
try {
  for (let pass = 0; pass < passes; pass++) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 })
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text().slice(0, 200)}`) })
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.locator('[data-entry-action="continue"]').waitFor({ state: 'visible', timeout: 180_000 })
    await page.locator('[data-entry-action="continue"]').click()
    await page.waitForFunction(() => document.querySelector('.loading-screen') === null, null, { timeout: 90_000 })
    const segs = []
    for (const i of only) {
      const seg = plan[i]
      await page.evaluate((s) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        e.setActiveDrawer('none')
        e.setCameraMode('window', true)
        e.setRouteDistanceForTest(s)
      }, seg.startS)
      const r = await page.evaluate(({ arrive, secs, overMs }) => new Promise((res) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        const longTasks = []
        let po
        try { po = new PerformanceObserver((l) => { for (const x of l.getEntries()) longTasks.push(x.duration) }); po.observe({ type: 'longtask' }) } catch {}
        const t0 = performance.now()
        const s0 = e.getMotionDiagnostics().s
        let recording = false
        const deltas = []
        let last = 0
        const tick = (now) => {
          const t = (now - t0) / 1000
          if (!recording && t >= 3) { recording = true; e.takePipelineTraceForTest(); last = now }
          else if (recording) { deltas.push(now - last); last = now }
          const phase = e.getMotionDiagnostics().phase
          const over = recording && (arrive ? phase === 'dwelling' : t - 3 >= secs)
          if (over || t > 150) {
            po?.disconnect()
            const pipes = e.takePipelineTraceForTest()
            const sync = pipes.filter((p) => !p.async)
            res({
              secs: Math.round(t - 3),
              rodeM: Math.round(e.getMotionDiagnostics().s - s0),
              frames: deltas.length,
              framesOverBudget: deltas.filter((d) => d > overMs).length,
              worstFrameMs: Math.round(Math.max(0, ...deltas)),
              longTasksOver50: longTasks.filter((d) => d > 50).length,
              longestTaskMs: Math.round(Math.max(0, ...longTasks)),
              syncPipelines: sync.length,
              syncShadow: sync.filter((p) => p.shadow).length,
              syncMs: Math.round(sync.reduce((a, p) => a + p.ms, 0)),
              asyncPipelines: pipes.length - sync.length,
              topSync: [...sync].sort((a, b) => b.ms - a.ms).slice(0, 5).map((p) => `${p.ms.toFixed(1)}ms ${p.shadow ? 'shadow' : 'main'} ${p.material} | ${p.object}`)
            })
          } else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      }), { arrive: Boolean(seg.arrive), secs: seg.secs ?? 0, overMs: OVER_MS })
      segs.push({ segment: seg.label, ...r })
    }
    out.passes.push({ pass: pass + 1, segments: segs, errors: errors.slice(0, 10) })
    await ctx.close()
  }
} catch (e) {
  out.error = String(e).slice(0, 400)
} finally {
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 8000))])
  preview.kill('SIGTERM')
}
console.log(JSON.stringify(out, null, 1))
mkdirSync('.verify/ride-pipelines', { recursive: true })
writeFileSync(resolve('.verify/ride-pipelines', `${label}.json`), JSON.stringify(out, null, 1))
