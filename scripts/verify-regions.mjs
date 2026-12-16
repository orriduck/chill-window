/**
 * Per-region WebGPU shot pack (docs/LANDSCAPE_PLAN.md 4.1). For each audited region (art regions plus the
 * pilot) it renders the 12 fixed shots, checks frame budgets and ground contact, and diffs each shot against
 * tests/baselines/regions/<region>/<shot>.webp.
 *
 *   npm run verify:regions                              # audited regions, diff against baselines
 *   npm run verify:regions -- --region jiangnan
 *   npm run verify:regions -- --update-baseline         # write new baselines (review them before commit)
 *   npm run verify:regions -- --review                  # add alps and neighbours, no baseline check
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'
import { dataUrl, dataUrlBytes, diffImages, encodeWebp } from './lib/imageDiff.mjs'
import { loadSourceModules } from './lib/ssr.mjs'

const MAX_DRAW_CALLS = 220
const MAX_TRIANGLES = 850000
const MAX_PLATFORM_TRIANGLES = 1100000
const MAX_AVG_FRAME_MS = 24
const MAX_P95_FRAME_MS = 34
const MAX_FRAME_MS = 50
const DIFF_WIDTH = 320
const BASELINE_WIDTH = 640
const PREVIEW_WIDTH = 1280
const MAX_MEAN_ABS_DIFF = 6
const MAX_CHANGED_PX_PCT = 10
const SETTLE_FRAMES = 90
const SAMPLE_FRAMES = 120
const PIN_FRAMES = 30
const NOW_MS = Date.UTC(2026, 5, 21, 12, 0, 0)
const ELAPSED_S = 120
const BASELINE_ROOT = resolve('tests/baselines/regions')

function parseArgs(argv) {
  const opts = { regions: [], shots: [], review: false, updateBaseline: false, outDir: resolve('.verify/regions'), port: 4187 }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--region' && argv[i + 1]) opts.regions.push(argv[++i])
    else if (a === '--shot' && argv[i + 1]) opts.shots.push(argv[++i])
    else if (a === '--review') opts.review = true
    else if (a === '--update-baseline') opts.updateBaseline = true
    else if (a === '--out-dir' && argv[i + 1]) opts.outDir = resolve(argv[++i])
    else if (a === '--port' && argv[i + 1]) opts.port = Number(argv[++i]) || opts.port
  }
  return opts
}

async function planShots(opts) {
  const { server, modules } = await loadSourceModules([
    '/src/world/regions/RegionShots.ts',
    '/src/world/regions/RegionTransects.ts',
    '/src/world/regions/RegionSampler.ts',
    '/src/world/regions/RegionRegistry.ts'
  ])
  try {
    const [shots, transects, sampler, registry] = modules
    const targets = opts.regions.length ? opts.regions : transects.auditedRegions()
    let regions = targets
    for (const r of regions) if (!registry.isRegionId(r)) throw new Error(`unknown region "${r}"`)
    if (opts.review) {
      const extra = new Set(['alps'])
      for (const b of sampler.listRegionBorders()) {
        if (regions.includes(b.from)) extra.add(b.to)
        if (regions.includes(b.to)) extra.add(b.from)
      }
      regions = [...new Set([...regions, ...extra])]
    }
    return {
      regions,
      targets,
      plans: regions.map((r) => ({ region: r, name: registry.getRegionSpec(r).name, shots: shots.buildRegionShotPlan(r).filter((s) => !opts.shots.length || opts.shots.includes(s.id)) })),
      seed: shots.SHOT_SEED
    }
  } finally {
    await server.close()
  }
}

async function applyShot(page, shot, seed) {
  await page.evaluate(
    ({ shot, seed, nowMs, elapsedS }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setConsistForwardForTest?.(true)
      e.setTerrainSeedForTest(seed)
      e.setElapsedForTest(elapsedS)
      e.setActiveDrawer('none')
      if (shot.camera === 'platform' && shot.stationNumber) e.jumpToStationDwell(shot.stationNumber)
      else e.setRouteDistanceForTest(shot.routeS)
      e.setClimateForTest({ localSolarTime: shot.localHours, weather: shot.weather, wetness: shot.wetness, snowCover: 0, freezeClock: true, nowMs })
      e.setCarriage('lounge', true)
      e.setSeatIndex(shot.seatIndex, true)
      e.setCameraMode(shot.camera, true)
      if (shot.camera === 'window') e.setWindowLookForTest(shot.yawDeg, shot.pitchDeg)
    },
    { shot, seed, nowMs: NOW_MS, elapsedS: ELAPSED_S }
  )
}

async function sampleFrames(page, n) {
  await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.resetPerfProfile())
  await waitFrames(page, n)
  return page.evaluate(() => {
    const p = window.__CHILL_WINDOW_ENGINE__.getPerfProfile()
    const d = p.phases.frameDeltaMs
    return { frames: p.frameCount, fps: p.realFps, avgMs: d.avg, p95Ms: d.p95, maxMs: d.max }
  })
}

async function captureShot(page, shot, seed) {
  await applyShot(page, shot, seed)
  await waitFrames(page, SETTLE_FRAMES)
  const timing = await sampleFrames(page, SAMPLE_FRAMES)
  const diag = await page.evaluate(() => {
    const e = window.__CHILL_WINDOW_ENGINE__
    const d = e.getVisualDiagnostics()
    const p = e.getPerfProfile()
    return {
      backend: d.backend,
      drawCalls: p.phases.drawCalls.max,
      triangles: Math.round(p.phases.triangles.avg),
      trianglesMax: p.phases.triangles.max,
      geometries: d.geometries,
      textures: d.textures,
      trainS: d.trainS,
      biomeName: d.biomeName,
      region: d.region,
      memStart: p.memStart,
      memEnd: p.memEnd,
      groundContactAudit: d.groundContactAudit ?? e.auditGroundContact()
    }
  })
  await applyShot(page, shot, seed)
  const png = await page.evaluate(
    ({ shot, frames }) =>
      new Promise((res) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        const pin = () => {
          if (shot.camera === 'platform') return
          e.setRouteDistanceForTest(shot.routeS)
          if (shot.camera === 'window') e.setWindowLookForTest(shot.yawDeg, shot.pitchDeg)
        }
        let i = 0
        const step = () => {
          pin()
          if (++i >= frames) res(e.captureFrame())
          else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
    { shot, frames: PIN_FRAMES }
  )
  if (!png) throw new Error(`${shot.region}/${shot.id}: captureFrame returned nothing`)
  return { timing, diag, png }
}

function checkShot(shot, r, failures) {
  const tag = `${shot.region}/${shot.id}`
  const a = r.diag.groundContactAudit
  if (r.diag.drawCalls > MAX_DRAW_CALLS) failures.push(`${tag}: max ${r.diag.drawCalls} draw calls > ${MAX_DRAW_CALLS}`)
  const triangleLimit = shot.camera === 'platform' ? MAX_PLATFORM_TRIANGLES : MAX_TRIANGLES
  if (r.diag.triangles > triangleLimit) failures.push(`${tag}: mean ${r.diag.triangles} triangles > ${triangleLimit}`)
  if (r.timing.avgMs > MAX_AVG_FRAME_MS) failures.push(`${tag}: avg frame ${r.timing.avgMs} ms > ${MAX_AVG_FRAME_MS} ms`)
  if (r.timing.p95Ms > MAX_P95_FRAME_MS) failures.push(`${tag}: p95 frame ${r.timing.p95Ms} ms > ${MAX_P95_FRAME_MS} ms`)
  if (r.timing.maxMs > MAX_FRAME_MS) failures.push(`${tag}: frame of ${r.timing.maxMs} ms > ${MAX_FRAME_MS} ms`)
  if (a.floatingTreeCount !== 0 || a.outOfTerrainBoundsTrees !== 0) {
    failures.push(`${tag}: ground contact (floating ${a.floatingTreeCount}, out of bounds ${a.outOfTerrainBoundsTrees})`)
  }
}

async function run() {
  const opts = parseArgs(process.argv.slice(2))
  const { regions, targets, plans, seed } = await planShots(opts)
  console.log(`[regions] ${regions.join(', ')}${opts.review ? ' (review pack)' : ''}`)
  mkdirSync(opts.outDir, { recursive: true })

  const preview = await startPreview(opts.port)
  let browser
  const errors = []
  const failures = []
  const report = { version: JSON.parse(readFileSync('package.json', 'utf8')).version, seed, nowMs: NOW_MS, targets, regions: [] }
  try {
    const launched = await launchWebGpuBrowser({ width: 1440, height: 900, dpr: 1.5 })
    browser = launched.browser
    const page = await launched.context.newPage()
    page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
    page.on('pageerror', (e) => errors.push(`page: ${e.message || e}`))
    await page.goto(preview.url, { waitUntil: 'networkidle' })
    await waitForEngine(page)
    await waitFrames(page, 60)

    for (const { region, name, shots } of plans) {
      const dir = resolve(opts.outDir, region)
      const baseDir = resolve(BASELINE_ROOT, region)
      mkdirSync(dir, { recursive: true })
      const rows = []
      for (const shot of shots) {
        const r = await captureShot(page, shot, seed)
        checkShot(shot, r, failures)
        writeFileSync(resolve(dir, `${shot.id}.png`), dataUrlBytes(r.png))
        writeFileSync(resolve(dir, `${shot.id}.webp`), dataUrlBytes(await encodeWebp(page, r.png, { width: PREVIEW_WIDTH })))
        const basePath = resolve(baseDir, `${shot.id}.webp`)
        const baselineWebp = await encodeWebp(page, r.png, { width: BASELINE_WIDTH })
        let diff = null
        if (opts.updateBaseline) {
          mkdirSync(baseDir, { recursive: true })
          writeFileSync(basePath, dataUrlBytes(baselineWebp))
        } else if (!opts.review) {
          if (!existsSync(basePath)) {
            failures.push(`${region}/${shot.id}: no baseline at ${basePath} (run with --update-baseline)`)
          } else {
            diff = await diffImages(page, dataUrl('image/webp', readFileSync(basePath)), baselineWebp, { width: DIFF_WIDTH })
            if (diff.meanAbsDiff > MAX_MEAN_ABS_DIFF || diff.changedPixelsPct > MAX_CHANGED_PX_PCT) {
              failures.push(`${region}/${shot.id}: differs from baseline (mean ${diff.meanAbsDiff}, ${diff.changedPixelsPct}% px)`)
            }
          }
        }
        const row = { ...shot, image: `${shot.id}.png`, timing: r.timing, diff, ...r.diag }
        writeFileSync(resolve(dir, `${shot.id}.json`), JSON.stringify(row, null, 2))
        rows.push(row)
        const a = r.diag.groundContactAudit
        console.log(
          `[shot] ${region}/${shot.id.padEnd(15)} draws ${r.diag.drawCalls} tris ${r.diag.triangles} (max ${r.diag.trianglesMax}) | ${r.timing.fps} fps avg ${r.timing.avgMs} p95 ${r.timing.p95Ms} max ${r.timing.maxMs} ms | ` +
            `trees ${a.checkedTrees} float ${a.floatingTreeCount} | region ${r.diag.region?.dominant ?? '?'}` +
            (diff ? ` | diff ${diff.meanAbsDiff} (${diff.changedPixelsPct}% px)` : '')
        )
      }
      report.regions.push({ region, name, shots: rows })
    }
  } finally {
    await browser?.close()
    preview.stop()
  }

  failures.push(...errors)
  report.failures = failures
  writeFileSync(resolve(opts.outDir, 'report.json'), JSON.stringify(report, null, 2))
  if (failures.length) {
    console.error(`[regions] FAILED (${failures.length})`)
    for (const f of failures) console.error(`  - ${f}`)
    process.exit(1)
  }
  console.log(`[regions] PASSED${opts.updateBaseline ? ` (baselines written to ${BASELINE_ROOT})` : ''} -> ${opts.outDir}`)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
