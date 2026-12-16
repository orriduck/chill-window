/**
 * Border soak (docs/LANDSCAPE_PLAN.md 4.5). Drives through the full blend band of each audited region's
 * borders in real time, then holds 3 minutes at its busiest hub (half platform view, half window view).
 * Samples JS heap and GPU geometry/texture counts every second. Fails on steady growth (linear fit),
 * slow frames or ground-contact misses.
 *
 *   npm run soak:borders                                   # about 20 min for Jiangnan
 *   npm run soak:borders -- --region jiangnan --cross-seconds 120 --dwell-seconds 60
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'
import { loadSourceModules } from './lib/ssr.mjs'

const SEED = 20261213
const NOW_MS = Date.UTC(2026, 5, 21, 12, 0, 0)
const CRUISE_MS = 55
const WARMUP_SEC = 10
const GC_EVERY_SEC = 15
const SLOW_FRAME_MS = 50
const MAX_P95_MS = 34
const BAND_LEAD_M = 1_000
const LIMITS = {
  cross: { heapMbPerMin: 4, geometriesPerMin: 6, texturesPerMin: 3 },
  dwell: { heapMbPerMin: 2, geometriesPerMin: 1, texturesPerMin: 1 }
}

function parseArgs(argv) {
  const opts = { regions: [], crossSeconds: 0, dwellSeconds: 180, sampleSeconds: 1, out: resolve('.verify/soak-borders.json'), port: 4188 }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--region' && argv[i + 1]) opts.regions.push(argv[++i])
    else if (a === '--cross-seconds') opts.crossSeconds = Number(argv[++i]) || opts.crossSeconds
    else if (a === '--dwell-seconds') opts.dwellSeconds = Number(argv[++i]) || opts.dwellSeconds
    else if (a === '--sample-seconds') opts.sampleSeconds = Number(argv[++i]) || opts.sampleSeconds
    else if (a === '--out' && argv[i + 1]) opts.out = resolve(argv[++i])
    else if (a === '--port' && argv[i + 1]) opts.port = Number(argv[++i]) || opts.port
  }
  return opts
}

async function planSegments(opts) {
  const { server, modules } = await loadSourceModules([
    '/src/world/regions/RegionTransects.ts',
    '/src/world/regions/RegionSampler.ts',
    '/src/world/regions/RegionShots.ts'
  ])
  try {
    const [transects, sampler, shots] = modules
    const regions = opts.regions.length ? opts.regions : transects.auditedRegions()
    const borders = sampler.listRegionBorders()
    const segments = []
    for (const region of regions) {
      for (const b of borders.filter((x) => x.from === region || x.to === region)) {
        const label = `${b.from} → ${b.to}${b.hard ? ' (hard)' : ''}`
        if (opts.crossSeconds > 0) {
          const mid = (b.startS + b.endS) / 2
          segments.push({ kind: 'cross', region, label, startS: Math.round(mid - (opts.crossSeconds * CRUISE_MS) / 2), seconds: opts.crossSeconds })
        } else {
          const seconds = Math.ceil((b.endS - b.startS + 2 * BAND_LEAD_M) / CRUISE_MS)
          segments.push({ kind: 'cross', region, label, startS: Math.round(b.startS - BAND_LEAD_M), seconds })
        }
      }
      const hub = shots.regionHub(region)
      const half = Math.round(opts.dwellSeconds / 2)
      for (const view of ['platform', 'window']) {
        segments.push({ kind: 'dwell', region, view, label: `${hub.id} hold (${view})`, stationNumber: hub.index + 1, seconds: half })
      }
    }
    const regionAt = (s) => sampler.dominantRegion(sampler.sampleRegionWeights(s))
    return { segments, regionAt, close: () => server.close() }
  } catch (err) {
    await server.close()
    throw err
  }
}

function slopePerMinute(samples, key) {
  const pts = samples.filter((s) => s.t >= WARMUP_SEC && Number.isFinite(s[key]))
  if (pts.length < 3) return 0
  const n = pts.length
  const mx = pts.reduce((a, p) => a + p.t, 0) / n
  const my = pts.reduce((a, p) => a + p[key], 0) / n
  let num = 0
  let den = 0
  for (const p of pts) {
    num += (p.t - mx) * (p[key] - my)
    den += (p.t - mx) ** 2
  }
  return den > 0 ? (num / den) * 60 : 0
}

async function startSegment(page, seg) {
  await page.evaluate(
    ({ seg, seed, nowMs }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setConsistForwardForTest?.(true)
      e.setTerrainSeedForTest(seed)
      e.setActiveDrawer('none')
      if (seg.kind === 'dwell') e.jumpToStationDwell(seg.stationNumber)
      else e.setRouteDistanceForTest(seg.startS)
      e.setClimateForTest({ localSolarTime: 14.5, weather: 'clear', wetness: 0.1, snowCover: 0, freezeClock: true, nowMs })
      e.setCarriage('lounge', true)
      e.setSeatIndex(0, true)
      e.setCameraMode(seg.view ?? 'window', true)
    },
    { seg, seed: SEED, nowMs: NOW_MS }
  )
  await waitFrames(page, 30)
  if (seg.kind === 'dwell') {
    const held = await page.locator('button[aria-label="Release Hold"]').count()
    if (!held) await page.locator('button[aria-label="Hold at Station"]').click({ timeout: 5000 })
  }
}

async function recordSegment(page, seconds, sampleSeconds) {
  return page.evaluate(
    ({ seconds, sampleSeconds, warmup, slowMs, gcEvery }) =>
      new Promise((res) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        const deltas = []
        const samples = []
        const slowAt = []
        const heap = []
        let nextGc = 0
        let skipDelta = false
        const t0 = performance.now()
        let last = t0
        let nextSample = 0
        e.resetPerfProfile()
        const sample = (t) => {
          const p = e.getPerfProfile()
          e.resetPerfProfile()
          samples.push({
            t: Math.round(t * 10) / 10,
            trainS: Math.round(e.getMotionDiagnostics().s),
            frames: p.frameCount,
            frameP95Ms: p.phases.frameDeltaMs?.p95 ?? 0,
            frameMaxMs: p.phases.frameDeltaMs?.max ?? 0,
            heapMb: performance.memory ? Math.round((performance.memory.usedJSHeapSize / 1048576) * 100) / 100 : NaN,
            geometries: p.memEnd.geometries,
            textures: p.memEnd.textures
          })
        }
        const step = (now) => {
          const t = (now - t0) / 1000
          if (skipDelta) skipDelta = false
          else if (t > warmup) {
            deltas.push(now - last)
            if (now - last > slowMs) slowAt.push({ t: Math.round(t * 10) / 10, ms: Math.round((now - last) * 10) / 10, trainS: Math.round(e.getMotionDiagnostics().s) })
          }
          if (t >= nextGc && typeof window.gc === 'function') {
            window.gc()
            heap.push({ t: Math.round(t * 10) / 10, heapMb: Math.round((performance.memory.usedJSHeapSize / 1048576) * 100) / 100 })
            nextGc += gcEvery
            skipDelta = true
          }
          last = now
          if (t >= nextSample) {
            sample(t)
            nextSample += sampleSeconds
          }
          if (t < seconds) requestAnimationFrame(step)
          else res({ deltas, samples, slowAt, heap, audit: e.auditGroundContact() })
        }
        requestAnimationFrame(step)
      }),
    { seconds, sampleSeconds, warmup: 1, slowMs: SLOW_FRAME_MS, gcEvery: GC_EVERY_SEC }
  )
}

function analyse(seg, rec, failures, regionAt) {
  const r = (v) => Math.round(v * 100) / 100
  const windows = rec.samples.slice(1).filter((s) => s.t >= WARMUP_SEC && s.frames > 0)
  const p95s = windows.map((s) => s.frameP95Ms).sort((a, b) => a - b)
  const p95 = p95s.length ? p95s[Math.min(p95s.length - 1, Math.floor(p95s.length * 0.95))] : 0
  const frames = windows.reduce((a, s) => a + s.frames, 0)
  const span = windows.length > 1 ? windows[windows.length - 1].t - windows[0].t + (windows[1].t - windows[0].t) : 0
  const maxMs = Math.max(0, ...windows.map((s) => s.frameMaxMs), ...rec.deltas)
  const slow = rec.deltas.filter((d) => d > SLOW_FRAME_MS).length
  const slopes = {
    heapMbPerMin: r(slopePerMinute(rec.heap, 'heapMb')),
    geometriesPerMin: r(slopePerMinute(rec.samples, 'geometries')),
    texturesPerMin: r(slopePerMinute(rec.samples, 'textures'))
  }
  const tag = `${seg.region} ${seg.label}`
  const lim = LIMITS[seg.kind]
  for (const k of Object.keys(lim)) if (slopes[k] > lim[k]) failures.push(`${tag}: ${k} ${slopes[k]} > ${lim[k]}`)
  if (p95 > MAX_P95_MS) failures.push(`${tag}: p95 frame ${r(p95)} ms > ${MAX_P95_MS} ms`)
  if (slow > 0) failures.push(`${tag}: ${slow} frames over ${SLOW_FRAME_MS} ms`)
  if (rec.audit.floatingTreeCount !== 0 || rec.audit.outOfTerrainBoundsTrees !== 0) {
    failures.push(`${tag}: ground contact (floating ${rec.audit.floatingTreeCount}, out of bounds ${rec.audit.outOfTerrainBoundsTrees})`)
  }
  const first = rec.samples[0]
  const lastS = rec.samples[rec.samples.length - 1]
  return {
    ...seg,
    frames,
    fps: span > 0 ? r(frames / span) : 0,
    p95Ms: r(p95),
    maxMs: r(maxMs),
    slowFrames: slow,
    slowAt: rec.slowAt,
    slopes,
    regionsSeen: [...new Set(rec.samples.map((s) => regionAt(s.trainS)))],
    distanceM: lastS && first ? lastS.trainS - first.trainS : 0,
    audit: rec.audit,
    heapAfterGc: rec.heap,
    samples: rec.samples
  }
}

async function run() {
  const opts = parseArgs(process.argv.slice(2))
  const { segments, regionAt, close } = await planSegments(opts)
  const total = segments.reduce((a, s) => a + s.seconds, 0)
  console.log(`[soak] ${segments.length} segments, about ${Math.round(total / 60)} min`)
  const preview = await startPreview(opts.port)
  let browser
  const failures = []
  const errors = []
  const rows = []
  try {
    const launched = await launchWebGpuBrowser({ width: 1440, height: 900, dpr: 1.5, extraArgs: ['--enable-precise-memory-info', '--js-flags=--expose-gc'] })
    browser = launched.browser
    const page = await launched.context.newPage()
    page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
    page.on('pageerror', (e) => errors.push(`page: ${e.message || e}`))
    await page.goto(preview.url, { waitUntil: 'networkidle' })
    await waitForEngine(page)
    await waitFrames(page, 60)
    for (const seg of segments) {
      await startSegment(page, seg)
      const row = analyse(seg, await recordSegment(page, seg.seconds, opts.sampleSeconds), failures, regionAt)
      rows.push(row)
      console.log(
        `[soak] ${seg.region} ${seg.label.padEnd(36)} ${row.distanceM} m | ${row.fps} fps p95 ${row.p95Ms} max ${row.maxMs} ms, slow ${row.slowFrames} | ` +
          `heap ${row.slopes.heapMbPerMin} MB/min geo ${row.slopes.geometriesPerMin}/min tex ${row.slopes.texturesPerMin}/min | regions ${row.regionsSeen.join(' → ')}`
      )
    }
  } finally {
    await browser?.close()
    preview.stop()
    await close()
  }
  failures.push(...errors)
  mkdirSync(dirname(opts.out), { recursive: true })
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version
  writeFileSync(opts.out, JSON.stringify({ version, seed: SEED, limits: LIMITS, segments: rows, failures }, null, 2))
  if (failures.length) {
    console.error(`[soak] FAILED (${failures.length})`)
    for (const f of failures) console.error(`  - ${f}`)
    process.exit(1)
  }
  console.log(`[soak] PASSED -> ${opts.out}`)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
