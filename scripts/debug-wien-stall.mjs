// Rides route-stability segments and lists every render pipeline created while riding (SYNC = first-sight GPU compile).
//   node scripts/debug-wien-stall.mjs <label> [segment indexes, default 4 = Wien city approach]

import { writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'
import { loadSourceModules } from './lib/ssr.mjs'
const ROUTE = [
  { label: 'dense city', station: 'zurich-hb', fromM: 400, mode: 'seconds' },
  { label: 'mountains', station: 'sargans', fromM: 25_000, mode: 'seconds' },
  { label: 'station approach', station: 'innsbruck-hbf', fromM: -2_500, mode: 'arrive' },
  { label: 'open country', station: 'linz-hbf', fromM: 40_000, mode: 'seconds' },
  { label: 'city approach', station: 'wien-hbf', fromM: -2_500, mode: 'arrive' },
  { label: 'border plain', station: 'wien-hbf', fromM: 50_000, mode: 'seconds' }
]
const SECS = Number(process.env.SECS || 40)

const label = process.argv[2] || 'run'
const onlyIdx = process.argv[3] ? process.argv[3].split(',').map(Number) : [4]
const SEED = 20261213, NOW_MS = Date.UTC(2026, 5, 21, 12, 0, 0)
const { server, modules } = await loadSourceModules(['/src/world/GlobalRailNetwork.ts'])
const [net] = modules
const plan = ROUTE.map((seg) => { const n = net.getStationIndexById(seg.station); return { ...seg, startS: net.getStationStopS(n + net.GLOBAL_STATIONS.length) + seg.fromM } })
await server.close()
const preview = await startPreview(4197)
const { browser, context } = await launchWebGpuBrowser({ width: 1440, height: 900, dpr: 1.5 })
const out = {}
try {
  const page = await context.newPage()
  page.on('console', (m) => { const t = m.text(); if (t.startsWith('[stall]') || m.type() === 'error') console.log(`[console ${m.type()} ${new Date().toISOString().slice(11, 19)}] ${t.slice(0, 200)}`) })
  await page.goto(preview.url, { waitUntil: 'networkidle' })
  await waitForEngine(page); await waitFrames(page, 60)
  const segs = onlyIdx
  for (let i = 0; i < plan.length; i++) {
    if (!segs.includes(i)) continue
    console.log(`[seg start ${i} ${new Date().toISOString().slice(11, 19)}]`)
    const seg = plan[i]
    await page.evaluate(({ s, seed, nowMs }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setConsistForwardForTest?.(true); e.setTerrainSeedForTest(seed); e.setElapsedForTest(null); e.setActiveDrawer('none')
      e.setClimateForTest({ localSolarTime: 14.5, weather: 'clear', wetness: 0.1, snowCover: 0, freezeClock: true, nowMs })
      e.setCarriage('lounge', true); e.setSeatIndex(0, true); e.setCameraMode('window', true); e.jumpToS(s)
    }, { s: seg.startS, seed: SEED, nowMs: NOW_MS })
    const r = await page.evaluate(({ mode, secs }) => new Promise((res) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      const longTasks = []
      let po; try { po = new PerformanceObserver((l) => { for (const x of l.getEntries()) longTasks.push({ start: x.startTime, dur: x.duration }) }); po.observe({ type: 'longtask', buffered: false }) } catch {}
      const t0 = performance.now(); const samples = []; let recording = false
      const tick = (now) => {
        const t = (now - t0) / 1000
        if (!recording && t >= 6) { recording = true; e.resetPerfProfile(); e.takePipelineTraceForTest() }
        const m = e.getMotionDiagnostics()
        const over = recording && (mode === 'arrive' ? m.phase === 'dwelling' : t - 6 >= secs)
        if (recording) samples.push(...(e.takeFrameSamplesForTest?.() ?? []))
        if (over || t > 6 + 120) { samples.push(...(e.takeFrameSamplesForTest?.() ?? [])); po?.disconnect(); res({ samples, longTasks, t0, pipes: e.takePipelineTraceForTest() }) } else requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }), { mode: seg.mode, secs: SECS })
    const worst = [...r.samples].sort((a, b) => b.frameDeltaMs - a.frameDeltaMs).slice(0, 5)
    console.log(`[seg ${i}] ${seg.label} frames ${r.samples.length}`)
    for (const w of worst) {
      const idx = r.samples.indexOf(w); const prev = r.samples[idx - 1]
      console.log(`  delta ${w.frameDeltaMs.toFixed(1)} at s=${w.trainS} | this cpu ${w.cpuTotalMs.toFixed(1)} | prev cpu ${prev?.cpuTotalMs.toFixed(1)} world ${prev?.worldStreamMs.toFixed(1)} station ${prev?.stationMs.toFixed(1)} render ${prev?.renderSubmitMs.toFixed(1)}`)
    }
    console.log('  longtasks>50:', r.longTasks.filter((x) => x.dur > 50).map((x) => `${(x.start - r.t0).toFixed(0)}+${x.dur.toFixed(0)}`).join(' '))
    const pipes = r.pipes
    console.log(`  pipelines created while recording: ${pipes.length} (sync ${pipes.filter((p) => !p.async).length})`)
    out.pipes = pipes
    for (const p of pipes) console.log(`    t=${(p.t - r.t0).toFixed(0)} s=${p.trainS} ${p.async ? 'async' : 'SYNC '} ${p.shadow ? 'shadow' : 'main  '} ${p.ms.toFixed(1)}ms ${p.material} | ${p.object}`)
    const heavy = [...r.samples].sort((a, b) => b.cpuTotalMs - a.cpuTotalMs).slice(0, 4)
    for (const h of heavy) console.log(`  cpu ${h.cpuTotalMs.toFixed(1)} station ${h.stationMs.toFixed(1)} render ${h.renderSubmitMs.toFixed(1)} world ${h.worldStreamMs.toFixed(1)} s=${h.trainS} delta ${h.frameDeltaMs.toFixed(1)}`)
    out[i] = r
  }
} finally { await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 10000))]); preview.stop() }
mkdirSync('.verify/wien', { recursive: true })
writeFileSync(resolve('.verify/wien', `${label}.json`), JSON.stringify(out))
process.exit(0)
