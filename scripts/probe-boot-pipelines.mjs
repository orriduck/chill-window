// Loading-screen timeline: how long each loading stage takes, the longest main-thread blocks inside the TSL
// pipelines stage, and the engine's per-batch pipeline warmup log when the build has one.
//   node scripts/probe-boot-pipelines.mjs [--dist dir] [--start zurich|kazakhstan] [--warm] [--jump "Almaty-2"] [--shot file.png] [--label name]
// --shot file.png saves the loading screen mid pipeline warmup.
// --warm boots once, then reloads in the same browser profile (GPU shader cache filled) and reports the reload.
// Serves dist/ by default (run `npm run build` first).

import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'
import { findChromeExecutable } from './lib/browser.mjs'

const args = process.argv.slice(2)
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d }
const dist = opt('--dist', 'dist')
const start = opt('--start', 'zurich')
const warm = args.includes('--warm')
const jump = opt('--jump', null)
const label = opt('--label', `${start}${warm ? '-warm' : '-cold'}`)
const port = Number(opt('--port', 4261))
const shot = opt('--shot', null)

const server = spawn('npx', ['vite', 'preview', '--outDir', dist, '--port', String(port), '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore' })
const url = `http://127.0.0.1:${port}/`
for (let i = 0; i < 80; i++) { try { if ((await fetch(url)).ok) break } catch {} await new Promise((r) => setTimeout(r, 250)) }

const launch = () => chromium.launch({
  headless: true,
  executablePath: findChromeExecutable(),
  args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan,UseSkiaRenderer', '--use-gl=angle', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--mute-audio', '--window-size=1440,900']
})
let browser = await launch()
const errors = []
const probeInit = () => {
  const p = (window.__bootProbe = { stages: [], longTasks: [], gaps: [] })
  try { new PerformanceObserver((l) => { for (const x of l.getEntries()) p.longTasks.push([Math.round(x.startTime), Math.round(x.duration)]) }).observe({ type: 'longtask', buffered: true }) } catch {}
  let last = performance.now()
  setInterval(() => { const now = performance.now(); if (now - last > 120) p.gaps.push([Math.round(last), Math.round(now - last)]); last = now }, 25)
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
    await page.waitForFunction(() => Number(/Pipelines (\d+) \//.exec(document.querySelector('.loading-detail')?.textContent ?? '')?.[1] ?? 0) > 300, null, { timeout: 120_000, polling: 50 })
    await page.screenshot({ path: shot })
  }
  await page.locator('[data-entry-action="continue"]').waitFor({ state: 'visible', timeout: 180_000 })
  const readyMs = Date.now() - t0
  const probe = await page.evaluate(() => {
    const e = window.__CHILL_WINDOW_ENGINE__
    return { ...window.__bootProbe, now: Math.round(performance.now()), warmup: e?.getPipelineWarmupDiagnostics?.() ?? null, marks: performance.getEntriesByType('mark').filter((m) => m.name.startsWith('tsl:')).map((m) => [m.name, Math.round(m.startTime), m.detail]) }
  })
  const stages = probe.stages.map(([t, name], i) => ({ name, startMs: t, ms: (probe.stages[i + 1]?.[0] ?? probe.now) - t }))
  const tsl = stages.find((s) => s.name === 'TSL PIPELINES')
  const inTsl = (list) => (tsl ? list.filter(([s]) => s >= tsl.startMs && s < tsl.startMs + tsl.ms) : [])
  const blocks = [...inTsl(probe.longTasks), ...inTsl(probe.gaps)]
  return {
    readyMs,
    stages: stages.map((s) => `${s.name} ${s.ms} ms`),
    tslStageMs: tsl?.ms ?? null,
    tslLongestBlockMs: Math.max(0, ...blocks.map((b) => b[1])),
    tslLongTaskTotalMs: inTsl(probe.longTasks).reduce((a, b) => a + b[1], 0),
    tslTopBlocks: [...blocks].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([s, d]) => `${s - (tsl?.startMs ?? 0)}+${d}`),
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
  const row = page.getByRole('button', { name: `Board at ${name}` }).last()
  await row.waitFor({ state: 'visible', timeout: 10_000 })
  const t = Date.now()
  await row.click()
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
    await enter(scout)
    await jumpTo(scout, 'Almaty-2')
    await scout.waitForTimeout(6000)
    seed = await scout.evaluate(() => localStorage.getItem('chill-window:journey-progress:v2'))
    await browser.close()
    browser = await launch()
    out.seedRide = seed
  }
  const page = await newPage(seed)
  if (warm) { await boot(page); await page.waitForTimeout(2000); Object.assign(out, await boot(page, true)) }
  else Object.assign(out, await boot(page))
  if (jump) {
    await enter(page)
    await page.waitForTimeout(3000)
    out.jump = { to: jump, curtainMs: await jumpTo(page, jump) }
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
