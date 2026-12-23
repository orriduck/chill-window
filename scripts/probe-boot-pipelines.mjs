// Loading-screen timeline: how long each loading stage takes, the longest main-thread blocks inside the TSL
// pipelines stage, and the engine's per-batch pipeline warmup log when the build has one.
//   node scripts/probe-boot-pipelines.mjs [--dist dir] [--start zurich|kazakhstan] [--warm] [--jump "Almaty-2"] [--shot file.png] [--label name]
// --shot file.png saves the loading screen mid pipeline warmup (--shot-stage picks the stage, default TSL PIPELINES).
// --warm boots once, then reloads in the same browser profile (GPU shader cache filled) and reports the reload.
// PROBE_WIPE_DIRS (colon-separated) are deleted before the measured browser starts, after a --start scout run.
// Serves dist/ by default (run `npm run build` first).

import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'
import { buildWebGpuLaunchArgs, findChromeExecutable, withMutedQuery } from './lib/browser.mjs'

const args = process.argv.slice(2)
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d }
const dist = opt('--dist', 'dist')
const start = opt('--start', 'zurich')
const warm = args.includes('--warm')
const jump = opt('--jump', null)
const label = opt('--label', `${start}${warm ? '-warm' : '-cold'}`)
const port = Number(opt('--port', 4261))
const shot = opt('--shot', null)
const shotStage = opt('--shot-stage', 'TSL PIPELINES')

const server = spawn('npx', ['vite', 'preview', '--outDir', dist, '--port', String(port), '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore' })
const baseUrl = `http://127.0.0.1:${port}/`
for (let i = 0; i < 80; i++) { try { if ((await fetch(baseUrl)).ok) break } catch {} await new Promise((r) => setTimeout(r, 250)) }
const url = withMutedQuery(baseUrl)

const launch = () => chromium.launch({
  headless: true,
  executablePath: findChromeExecutable(),
  args: buildWebGpuLaunchArgs({ width: 1440, height: 900 })
})
let browser = await launch()
const errors = []
const probeInit = () => {
  const p = (window.__bootProbe = { stages: [], longTasks: [], gaps: [], pipes: [] })
  if (typeof GPUDevice !== 'undefined') {
    const proto = GPUDevice.prototype
    const sync = proto.createRenderPipeline
    const async = proto.createRenderPipelineAsync
    proto.createRenderPipeline = function (d) { const t = performance.now(); const r = sync.call(this, d); p.pipes.push([Math.round(t), 1, Math.round(performance.now() - t), `${d.label} | ${(d.fragment?.targets ?? []).map((x) => x.format).join('+') || 'no-color'} | ${d.depthStencil?.format ?? 'no-depth'} | x${d.multisample?.count ?? 1}`]); return r }
    proto.createRenderPipelineAsync = function (d) { p.pipes.push([Math.round(performance.now()), 0, 0]); return async.call(this, d) }
  }
  try { new PerformanceObserver((l) => { for (const x of l.getEntries()) p.longTasks.push([Math.round(x.startTime), Math.round(x.duration)]) }).observe({ type: 'longtask', buffered: true }) } catch {}
  let last = performance.now()
  setInterval(() => { const now = performance.now(); if (now - last > 120) p.gaps.push([Math.round(last), Math.round(now - last)]); last = now }, 25)
  p.kit = []
  setInterval(() => {
    const k = window.__CHILL_WINDOW_ENGINE__?.getStationSurroundingsDiagnostics?.()?.stations?.[0]
    const last = p.kit[p.kit.length - 1]
    if (k && (!last || last[1] !== k.state)) p.kit.push([Math.round(performance.now()), k.state, k.fetchMs, Math.round(k.buildMs ?? 0)])
  }, 50)
  let prev = ''
  const read = () => {
    const pill = document.querySelector('.loading-stage-pill')?.textContent ?? ''
    if (pill && pill !== prev) { prev = pill; p.stages.push([Math.round(performance.now()), pill]) }
  }
  new MutationObserver(read).observe(document, { subtree: true, childList: true, characterData: true })
}
async function newPage(seedRide = null) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 })
  if (seedRide) await ctx.addInitScript((v) => { if (!localStorage.getItem('chill-window:journey-progress:v2')) localStorage.setItem('chill-window:journey-progress:v2', v) }, seedRide)
  await ctx.addInitScript(probeInit)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)))
  page.on('console', (m) => { if (m.type() === 'error' || /pipeline/i.test(m.text())) errors.push(`${m.type()}: ${m.text().slice(0, 300)}`) })
  return page
}

async function boot(page, reload = false) {
  const t0 = Date.now()
  if (reload) await page.reload({ waitUntil: 'domcontentloaded' })
  else await page.goto(url, { waitUntil: 'domcontentloaded' })
  if (shot) {
    await page.waitForFunction((stage) => {
      if (document.querySelector('.loading-stage-pill')?.textContent !== stage) return false
      const text = document.querySelector('.loading-detail')?.textContent ?? ''
      return stage !== 'TSL PIPELINES' ? /[1-9]\.\d s$/.test(text) : Number(/pipelines (\d+) \//i.exec(text)?.[1] ?? 0) > 300
    }, shotStage, { timeout: 120_000, polling: 50 })
    await page.screenshot({ path: shot })
  }
  await page.locator('[data-entry-action="continue"]').waitFor({ state: 'visible', timeout: 180_000 })
  await page.locator('.hud-shell').waitFor({ state: 'attached', timeout: 180_000 })
  const readyMs = Date.now() - t0
  const probe = await page.evaluate(() => {
    const e = window.__CHILL_WINDOW_ENGINE__
    return { ...window.__bootProbe, now: Math.round(performance.now()), warmup: e?.getPipelineWarmupDiagnostics?.() ?? null, marks: performance.getEntriesByType('mark').filter((m) => m.name.startsWith('tsl:')).map((m) => [m.name, Math.round(m.startTime), m.detail]) }
  })
  const stages = probe.stages.map(([t, name], i) => ({ name, startMs: t, ms: (probe.stages[i + 1]?.[0] ?? probe.now) - t }))
  const pipesIn = (st) => probe.pipes.filter(([t]) => t >= st.startMs && t < st.startMs + st.ms)
  const tsl = stages.find((s) => s.name === 'TSL PIPELINES')
  const inTsl = (list) => (tsl ? list.filter(([s]) => s >= tsl.startMs && s < tsl.startMs + tsl.ms) : [])
  const blocks = [...inTsl(probe.longTasks), ...inTsl(probe.gaps)]
  return {
    readyMs,
    stages: stages.map((s) => { const ps = pipesIn(s); return `${s.name} ${s.ms} ms (pipelines sync ${ps.filter((x) => x[1]).length}, async ${ps.filter((x) => !x[1]).length})` }),
    tslStageMs: tsl?.ms ?? null,
    tslLongestBlockMs: Math.max(0, ...blocks.map((b) => b[1])),
    tslLongTaskTotalMs: inTsl(probe.longTasks).reduce((a, b) => a + b[1], 0),
    tslTopBlocks: [...blocks].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([s, d]) => `${s - (tsl?.startMs ?? 0)}+${d}`),
    kit: (probe.kit ?? []).map(([t, st, f, b]) => `${st} +${t - (stages.find((x) => x.name === 'STATION SURROUNDINGS')?.startMs ?? 0)} fetch ${f} build ${b}`),
    syncLabels: Object.entries(probe.pipes.filter((x) => x[1] && x[3]).reduce((a, x) => { const k = x[3].replace(/_\d+ \|/, ' |'); a[k] = (a[k] ?? 0) + 1; return a }, {})).sort((a, b) => b[1] - a[1]).slice(0, 30),
    marks: probe.marks.map(([n, t, d]) => `${n} +${t - (tsl?.startMs ?? 0)} ${d ? JSON.stringify(d) : ''}`),
    warmup: probe.warmup
  }
}

async function enter(page) {
  await page.locator('[data-entry-action="continue"]').click()
  await page.waitForFunction(() => document.querySelector('.loading-screen') === null, null, { timeout: 90_000 })
}

async function jumpTo(page, name) {
  await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setActiveDrawer('route'))
  const row = page.getByRole('button', { name: `Select ${name}` }).last()
  await row.waitFor({ state: 'visible', timeout: 10_000 })
  const t = Date.now()
  await row.click()
  await page.locator('[data-entry-action="board"]').click({ timeout: 90_000 })
  await page.waitForFunction(() => document.querySelector('.loading-screen') !== null, null, { timeout: 5_000 }).catch(() => {})
  await page.waitForFunction(() => document.querySelector('.loading-screen') === null, null, { timeout: 90_000 })
  return Date.now() - t
}

const out = { label, dist, start, warm }
try {
  let seed = null
  if (start === 'kazakhstan') {
    const scout = await newPage()
    await scout.goto(url, { waitUntil: 'domcontentloaded' })
    await scout.locator('[data-entry-action="continue"]').waitFor({ state: 'visible', timeout: 180_000 })
    await scout.locator('.hud-shell').waitFor({ state: 'attached', timeout: 180_000 })
    await enter(scout)
    await jumpTo(scout, 'Almaty-2')
    await scout.waitForTimeout(6000)
    seed = await scout.evaluate(() => localStorage.getItem('chill-window:journey-progress:v2'))
    await browser.close()
    for (const d of process.env.PROBE_WIPE_DIRS?.split(':').filter(Boolean) ?? []) rmSync(d, { recursive: true, force: true })
    browser = await launch()
    out.seedRide = seed
  }
  const page = await newPage(seed)
  if (warm) { await boot(page); await page.waitForTimeout(2000); Object.assign(out, await boot(page, true)) }
  else Object.assign(out, await boot(page))
  const windowStats = async (fromPerf, toPerf) => page.evaluate(([a, b]) => {
    const p = window.__bootProbe
    const inW = (l) => l.filter(([t]) => t >= a && t < b)
    const ps = inW(p.pipes)
    const blocks = [...inW(p.longTasks), ...inW(p.gaps)]
    return { syncPipelines: ps.filter((x) => x[1]).length, syncPipelineMs: ps.filter((x) => x[1]).reduce((q, x) => q + x[2], 0), asyncPipelines: ps.filter((x) => !x[1]).length, longestBlockMs: Math.max(0, ...blocks.map((x) => x[1])), longTasksOver50: inW(p.longTasks).filter((x) => x[1] > 50).length }
  }, [fromPerf, toPerf])
  const perfNow = () => page.evaluate(() => performance.now())
  await enter(page)
  const tEnter = await perfNow()
  await page.waitForTimeout(6000)
  out.afterEntry6s = await windowStats(tEnter, await perfNow())
  if (jump) {
    const tJump = await perfNow()
    out.jump = { to: jump, curtainMs: await jumpTo(page, jump) }
    const tDrop = await perfNow()
    out.jump.curtain = await windowStats(tJump, tDrop)
    await page.waitForTimeout(6000)
    out.jump.after6s = await windowStats(tDrop, await perfNow())
  }
} catch (e) {
  out.error = String(e).slice(0, 400)
} finally {
  out.errors = errors.slice(0, 12)
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 8000))])
  server.kill('SIGTERM')
}
console.log(JSON.stringify(out, null, 1))
mkdirSync('.verify/boot-pipelines', { recursive: true })
writeFileSync(resolve('.verify/boot-pipelines', `${label}.json`), JSON.stringify(out, null, 1))
