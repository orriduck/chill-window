// Zurich HB cold start: fresh storage and cache, wait for ready, enter, then check the station was already built and
// nothing blocks or hangs while riding out.
//   node scripts/probe-zurich-cold.mjs [url] [--headed] [--pick] [--dpr 2] [--secs 60] [--label name] [--check]
// Without a url it serves dist/ (run `npm run build` first). --check exits 1 when a limit below fails.

import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { launchWebGpuBrowser, readAudioMuteState, startPreview, withMutedQuery } from './lib/browser.mjs'

export const LIMITS = { readyMs: 30_000, longestBlockMs: 250, longestFrameMs: 500, hangMs: 3_000, viewFrozenShots: 2 }
const VIEW_SHOT_FROM_MS = 22_000
const VIEW_SHOT_EVERY_MS = 4_000

const args = process.argv.slice(2)
const flag = (n) => args.includes(n)
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d }
const urlArg = args.find((a) => /^https?:/.test(a))
const headed = flag('--headed')
const secs = Number(opt('--secs', 60))
const label = opt('--label', headed ? 'headed' : 'headless')
const pick = flag('--pick')

const preview = urlArg ? null : await startPreview(4199)
const url = withMutedQuery(urlArg ?? preview.url)
const { browser, context } = await launchWebGpuBrowser({
  width: 1440,
  height: 900,
  dpr: Number(opt('--dpr', 1.5)),
  headless: !headed
})
const page = await context.newPage()
const net = []
page.on('response', async (r) => {
  const u = r.url()
  if (!/\.(glb|json|webp|js|wasm)(\?|$)/.test(u)) return
  const len = Number(r.headers()['content-length'] || 0)
  net.push({ url: u.replace(/^https?:\/\/[^/]+/, '').split('?')[0], status: r.status(), bytes: len, t: Date.now() })
})
const errors = []
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)) })
await page.addInitScript(() => {
  const p = (window.__probe = { longTasks: [], gaps: [], beat: 0, t0: performance.now() })
  try { new PerformanceObserver((l) => { for (const x of l.getEntries()) p.longTasks.push([Math.round(x.startTime), Math.round(x.duration)]) }).observe({ type: 'longtask', buffered: true }) } catch {}
  let last = performance.now()
  setInterval(() => { const now = performance.now(); const gap = now - last; if (gap > 120) p.gaps.push([Math.round(last), Math.round(gap)]); last = now; p.beat = now }, 25)
  p.frames = []
  let lf = 0
  const raf = (t) => { if (lf) { const d = t - lf; if (d > 100) p.frames.push([Math.round(lf), Math.round(d)]) } lf = t; requestAnimationFrame(raf) }
  requestAnimationFrame(raf)
})

const tStart = Date.now()
const out = { url, label, headed, secs, limits: LIMITS }
const evalT = (fn, arg, ms = 5000) => Promise.race([page.evaluate(fn, arg).then((v) => ({ v })), new Promise((r) => setTimeout(() => r({ timeout: true }), ms))])
try {
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  const btn = page.locator('[data-entry-action="continue"]')
  await btn.waitFor({ state: 'visible', timeout: 90_000 })
  await page.locator('.hud-shell').waitFor({ state: 'attached', timeout: 90_000 })
  out.readyMs = Date.now() - tStart
  const atEntry = await evalT(() => window.__CHILL_WINDOW_ENGINE__?.getStationSurroundingsDiagnostics?.().stations?.[0] ?? null)
  out.kitAtEntry = atEntry.v ? { state: atEntry.v.state, reveal: atEntry.v.reveal } : null
  if (pick) {
    await page.locator('[data-entry-action="choose-station"]').click()
    const row = page.getByRole('button', { name: 'Select Zürich HB' }).last()
    await row.waitFor({ state: 'visible', timeout: 10_000 })
    await row.click()
    await page.locator('[data-entry-action="board"]').click({ timeout: 90_000 })
  } else await btn.click()
  out.audio = await readAudioMuteState(page).catch(() => null)
  const tClick = Date.now()
  let worstPollMs = 0, hung = false, firstBuildingMs = null, readyMs = null, kit = null
  const states = []
  const viewShots = []
  let nextShot = VIEW_SHOT_FROM_MS
  while (Date.now() - tClick < secs * 1000) {
    const t = Date.now()
    const r = await evalT(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      const k = e?.getStationSurroundingsDiagnostics?.().stations?.[0] ?? null
      return k ? { id: k.id, state: k.state, reveal: k.reveal, bytes: k.bytes, fetchMs: k.fetchMs, buildMs: k.buildMs, worstStepMs: k.worstStepMs, tris: Object.values(k.rings).reduce((a, x) => a + x.triangles, 0) } : null
    }, null, LIMITS.hangMs + 2000)
    const pollMs = Date.now() - t
    worstPollMs = Math.max(worstPollMs, pollMs)
    if (r.timeout) { hung = true; states.push({ t: Date.now() - tClick, hang: true }); break }
    kit = r.v
    const last = states[states.length - 1]
    if (kit && (!last || last.state !== kit.state)) states.push({ t: Date.now() - tClick, state: kit.state })
    if (kit && kit.reveal > 0 && firstBuildingMs === null) firstBuildingMs = Date.now() - tClick
    if (kit && kit.reveal >= 1 && readyMs === null) { readyMs = Date.now() - tClick; }
    if (Date.now() - tClick >= nextShot) {
      nextShot += VIEW_SHOT_EVERY_MS
      const buf = await page.screenshot({ clip: { x: 520, y: 330, width: 400, height: 240 }, timeout: 10_000 }).catch(() => null)
      viewShots.push(buf ? createHash('sha1').update(buf).digest('hex').slice(0, 10) : 'none')
    }
    await new Promise((res) => setTimeout(res, 200))
  }
  let run = 0
  out.viewFrozenShots = 0
  for (let i = 1; i < viewShots.length; i++) {
    run = viewShots[i] === viewShots[i - 1] ? run + 1 : 0
    out.viewFrozenShots = Math.max(out.viewFrozenShots, run)
  }
  out.viewShots = viewShots
  if (!hung) await new Promise((res) => setTimeout(res, 3000))
  const p = await evalT(() => ({ ...window.__probe, now: performance.now(), mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null }), null, 10_000)
  const probe = p.v ?? null
  const clickPerf = probe ? probe.now - (Date.now() - tClick) : 0
  const after = (list) => (list ?? []).filter(([s]) => s >= clickPerf - 500)
  const lt = after(probe?.longTasks)
  const gaps = after(probe?.gaps)
  const frames = after(probe?.frames)
  const before = (list) => (list ?? []).filter(([st]) => st < clickPerf - 500)
  const loadBlocks = [...before(probe?.longTasks), ...before(probe?.gaps)]
  Object.assign(out, {
    hung: hung || !probe,
    worstPollMs,
    firstBuildingMs,
    revealDoneMs: readyMs,
    kit,
    states,
    longestBlockMs: Math.max(0, ...lt.map((x) => x[1]), ...gaps.map((x) => x[1])),
    loadingLongestBlockMs: Math.max(0, ...loadBlocks.map((x) => x[1])),
    loadingTopBlocks: [...loadBlocks].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([st, d]) => `${st}+${d}`),
    longTaskCount: lt.length,
    longTaskTotalMs: lt.reduce((a, x) => a + x[1], 0),
    top: [...lt].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([s, d]) => `${Math.round(s - clickPerf)}+${d}`),
    heapMB: probe?.mem,
    longestFrameMs: Math.max(0, ...frames.map((x) => x[1])),
    framesOver250: frames.filter((x) => x[1] > 250).length,
    topFrames: [...frames].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([s, d]) => `${Math.round(s - clickPerf)}+${d}`),
    network: net.filter((n) => /\.(glb|json)$/.test(n.url)).map((n) => `${n.url} ${(n.bytes / 1e3).toFixed(0)}kB`),
    errors: errors.slice(0, 10)
  })
} catch (e) {
  out.error = String(e).slice(0, 400)
} finally {
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 8000))])
  preview?.stop()
}
const fails = []
if (out.error) fails.push(out.error)
if (out.hung) fails.push(`main thread hung (poll waited ${out.worstPollMs} ms)`)
if (!(out.readyMs <= LIMITS.readyMs)) fails.push(`ready after ${out.readyMs} ms > ${LIMITS.readyMs}`)
if (out.kitAtEntry?.state !== 'ready' || out.kitAtEntry?.reveal !== 1) fails.push(`station buildings not shown at entry: ${JSON.stringify(out.kitAtEntry)}`)
if (out.longestBlockMs > LIMITS.longestBlockMs) fails.push(`longest main-thread block ${out.longestBlockMs} ms > ${LIMITS.longestBlockMs}`)
if (out.secs * 1000 > VIEW_SHOT_FROM_MS + VIEW_SHOT_EVERY_MS && !(out.viewFrozenShots < LIMITS.viewFrozenShots)) fails.push(`3D view stopped changing: ${out.viewFrozenShots} identical shots in a row (${(out.viewShots ?? []).join(' ')})`)
if (out.longestFrameMs > LIMITS.longestFrameMs) fails.push(`longest frame ${out.longestFrameMs} ms > ${LIMITS.longestFrameMs}`)
if (
  !urlArg &&
  out.audio &&
  (out.audio.audioMuted === false ||
    out.audio.running === true ||
    out.audio.muted === false ||
    (out.audio.contextState !== null && out.audio.contextState !== 'uninitialized'))
) {
  fails.push(`audio unlocked during muted probe: ${JSON.stringify(out.audio)}`)
}
out.fails = fails
console.log(JSON.stringify(out, null, 1))
mkdirSync('.verify/zurich-cold', { recursive: true })
writeFileSync(resolve('.verify/zurich-cold', `${label}.json`), JSON.stringify(out, null, 1))
process.exit(flag('--check') && fails.length ? 1 : 0)
