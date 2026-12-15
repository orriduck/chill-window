import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'

const OUT_DIR =
  process.env.CHILL_STAGE2_OUT_DIR ||
  '/Users/ruyyi/Library/Application Support/orca/chat-scratch/9b705c0e99f48b64cb72c10775e0b590/overnight-stage2'

const args = new Set(process.argv.slice(2))
const MODE = args.has('--profile') ? 'profile' : 'soak'
const LABEL =
  process.argv.find((a) => a.startsWith('--label='))?.slice('--label='.length) ||
  (MODE === 'profile' ? 'baseline-profile' : 'stage2-soak')
const SOAK_SECONDS = Number(
  process.argv.find((a) => a.startsWith('--seconds='))?.slice('--seconds='.length) ||
    (MODE === 'profile' ? 20 : 92)
)

mkdirSync(OUT_DIR, { recursive: true })

function findChromeExecutable() {
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Users/ruyyi/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    '/Users/ruyyi/Library/Caches/ms-playwright/chromium-1255/chrome-mac/Chromium.app/Contents/MacOS/Chromium'
  ]
  for (const p of candidates) {
    if (existsSync(p)) return p
  }
  return undefined
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`Preview server did not become ready at ${url}`)
}

function summarizeDeltas(deltas) {
  if (!deltas.length) {
    return { count: 0, avgMs: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0, maxMs: 0, realFps: 0, over25: 0, over38: 0, over50: 0 }
  }
  const sorted = [...deltas].sort((a, b) => a - b)
  const n = sorted.length
  const sum = sorted.reduce((a, b) => a + b, 0)
  const avgMs = sum / n
  const round2 = (v) => Math.round(v * 100) / 100
  return {
    count: n,
    avgMs: round2(avgMs),
    p50Ms: round2(sorted[Math.floor(n * 0.5)]),
    p95Ms: round2(sorted[Math.min(n - 1, Math.floor(n * 0.95))]),
    p99Ms: round2(sorted[Math.min(n - 1, Math.floor(n * 0.99))]),
    maxMs: round2(sorted[n - 1]),
    realFps: avgMs > 0 ? round2(1000 / avgMs) : 0,
    over25: deltas.filter((d) => d > 25).length,
    over38: deltas.filter((d) => d > 38).length,
    over50: deltas.filter((d) => d > 50).length
  }
}

async function sampleFrames(page, frameCount, warmup = 8) {
  return await page.evaluate(
    ({ targetFrames, warm }) =>
      new Promise((resolveFn) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        let w = 0
        const waitWarm = () => {
          if (++w < warm) {
            requestAnimationFrame(waitWarm)
            return
          }
          e.resetPerfProfile()
          const deltas = []
          let prev = performance.now()
          const t0 = prev
          const step = (now) => {
            deltas.push(now - prev)
            prev = now
            if (deltas.length >= targetFrames) {
              const elapsedSec = (now - t0) / 1000
              const prof = e.getPerfProfile()
              const diag = e.getVisualDiagnostics()
              resolveFn({ deltas, elapsedSec, prof, diag })
              return
            }
            requestAnimationFrame(step)
          }
          requestAnimationFrame(step)
        }
        requestAnimationFrame(waitWarm)
      }),
    { targetFrames: frameCount, warm: warmup }
  )
}

async function run() {
  const port = 4192
  const url = `http://127.0.0.1:${port}/`
  const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], {
    stdio: ['ignore', 'pipe', 'pipe']
  })

  const consoleErrors = []
  const consoleWarnings = []
  const pageErrors = []
  const assertionFailures = []

  try {
    await waitForServer(url)
    const executablePath = findChromeExecutable()
    const browser = await chromium.launch({
      headless: true,
      executablePath,
      args: [
        '--enable-unsafe-webgpu',
        '--enable-features=Vulkan,UseSkiaRenderer',
        '--use-gl=angle',
        '--use-angle=metal',
        '--ignore-gpu-blocklist',
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows',
        '--window-size=1440,900'
      ]
    })

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1.5
    })
    const page = await context.newPage()

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
      else if (msg.type() === 'warning') consoleWarnings.push(msg.text())
    })
    page.on('pageerror', (err) => pageErrors.push(err.message || String(err)))

    const navT0 = Date.now()
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.waitForFunction(
      () => Boolean(window.__CHILL_WINDOW_ENGINE__ && document.querySelector('.hud-shell')),
      null,
      { timeout: 45000 }
    )
    const bootMs = Date.now() - navT0

    await page.evaluate(() => {
      window.__CHILL_WINDOW_ENGINE__.setTerrainSeedForTest(20261213)
    })

    const bootDiag = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
    console.log(
      `[${LABEL}] Boot ${bootMs}ms | ${bootDiag.backend} | ${bootDiag.viewport.join('x')} @ DPR ${bootDiag.dpr} | ` +
        `MSAA=${bootDiag.msaaSamples} FXAA=${bootDiag.fxaaActive} Bloom=${bootDiag.bloomActive} | ` +
        `draws=${bootDiag.drawCalls} tris=${bootDiag.triangles} geo=${bootDiag.geometries} tex=${bootDiag.textures}`
    )

    let isolationResults = null
    if (MODE === 'profile') {
      // Limiter isolation pass on steady cruising in BOTH window mode (s=3650m) and exterior mode (s=320m)
      isolationResults = []
      const runIsoSet = async (prefix, targetS, camMode) => {
        await page.evaluate(({ s, m }) => {
          const e = window.__CHILL_WINDOW_ENGINE__
          e.setRouteDistanceForTest(s)
          e.setCameraMode(m, true)
        }, { s: targetS, m: camMode })
        const isoCases = [
          { name: `${prefix}-full`, flags: { postProcess: true, shadows: true, terrain: true, forest: true, groundCover: true, train: true, valleyMist: true, skipRender: false } },
          { name: `${prefix}-no-post`, flags: { postProcess: false, shadows: true, terrain: true, forest: true, groundCover: true, train: true, valleyMist: true, skipRender: false } },
          { name: `${prefix}-no-shadows`, flags: { postProcess: true, shadows: false, terrain: true, forest: true, groundCover: true, train: true, valleyMist: true, skipRender: false } },
          { name: `${prefix}-no-terrain`, flags: { postProcess: true, shadows: true, terrain: false, forest: true, groundCover: true, train: true, valleyMist: true, skipRender: false } },
          { name: `${prefix}-no-forest`, flags: { postProcess: true, shadows: true, terrain: true, forest: false, groundCover: true, train: true, valleyMist: true, skipRender: false } },
          { name: `${prefix}-no-train`, flags: { postProcess: true, shadows: true, terrain: true, forest: true, groundCover: true, train: false, valleyMist: true, skipRender: false } },
          { name: `${prefix}-cpu-only`, flags: { postProcess: true, shadows: true, terrain: true, forest: true, groundCover: true, train: true, valleyMist: true, skipRender: true } }
        ]
        for (const c of isoCases) {
          await page.evaluate((f) => window.__CHILL_WINDOW_ENGINE__.setDebugIsolation(f), c.flags)
          const r = await sampleFrames(page, 60, 8)
          const s = summarizeDeltas(r.deltas)
          isolationResults.push({
            name: c.name,
            ...s,
            cpuAvgMs: r.prof.phases.cpuTotalMs.avg,
            renderAvgMs: r.prof.phases.renderSubmitMs.avg,
            draws: r.diag.drawCalls,
            tris: r.diag.triangles
          })
          console.log(
            `[ISO] ${c.name.padEnd(18)} | avg=${s.avgMs}ms p50=${s.p50Ms}ms p95=${s.p95Ms}ms max=${s.maxMs}ms (${s.realFps}fps) | ` +
              `cpu=${r.prof.phases.cpuTotalMs.avg}ms renderSub=${r.prof.phases.renderSubmitMs.avg}ms draws=${r.diag.drawCalls} tris=${r.diag.triangles}`
          )
        }
        await page.evaluate(() => {
          window.__CHILL_WINDOW_ENGINE__.setDebugIsolation({
            postProcess: true, shadows: true, terrain: true, forest: true, groundCover: true, train: true, valleyMist: true, skipRender: false
          })
        })
      }
      await runIsoSet('win3650', 3650, 'window')
      await runIsoSet('ext320', 320, 'exterior')
    }

    // Continuous Moving Cruise Soak starting ahead of Station 2 (Bergen at s = 70,000m, spawn window 67,800m!)
    // Starting at s = 67,680m: train cruises ~2,200m+ (~92s @ 88 km/h = 24.4 m/s), crossing Ring 1/2 shifts,
    // chunk boundaries, Station 2 build at s=67,800m, approach, braking, and arrival/dwell at Station 2!
    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setCameraMode('window', true)
      e.setRouteDistanceForTest(67680)
    })
    // Wait 12 frames for jump settle
    await sampleFrames(page, 12, 4)

    console.log(`[${LABEL}] Starting ${SOAK_SECONDS}s continuous moving cruise from s=67680m (Station 2 spawn at 67800m + Ring shifts + approach/dwell)...`)
    const soakData = await page.evaluate(
      (durationSec) =>
        new Promise((resolveSoak) => {
          const e = window.__CHILL_WINDOW_ENGINE__
          e.resetPerfProfile()
          const startDiag = e.getVisualDiagnostics()
          const deltas = []
          const spikes = []
          const timeline = []
          let maxDrawCalls = startDiag.drawCalls
          let maxTriangles = startDiag.triangles
          let maxFloatingTrees = startDiag.groundContactAudit?.floatingTreeCount ?? 0
          let maxOobTrees = startDiag.groundContactAudit?.outOfTerrainBoundsTrees ?? 0
          let lastSampleMs = performance.now()
          const tStart = lastSampleMs
          let prev = tStart
          let modeSwitchIdx = 0

          const step = (now) => {
            const dtMs = now - prev
            prev = now
            deltas.push(dtMs)
            const elapsedSec = (now - tStart) / 1000

            if (dtMs > 30) {
              const prof = e.getPerfProfile()
              const latest = prof.worstSpikes?.[0] ?? null
              spikes.push({
                tSec: Math.round(elapsedSec * 100) / 100,
                dtMs: Math.round(dtMs * 100) / 100,
                worstPhaseSnapshot: latest
                  ? {
                      trainS: latest.trainS,
                      mode: latest.cameraMode,
                      cpu: latest.cpuTotalMs,
                      terrain: latest.concentricTerrainMs,
                      forest: latest.forestLodMs,
                      gc: latest.groundCoverMs,
                      chunk: latest.chunkRebuildMs,
                      station: latest.stationMs,
                      render: latest.renderSubmitMs
                    }
                  : null
              })
            }

            // Lightweight telemetry sampling from Engine perf profile every 10s (does NOT call heavy auditGroundContact mid-rAF!)
            if (now - lastSampleMs >= 10000) {
              lastSampleMs = now
              const prof = e.getPerfProfile()
              const recent = prof.worstSpikes?.[0]
              timeline.push({
                tSec: Math.round(elapsedSec * 10) / 10,
                engineRealFps: prof.realFps,
                engineElapsedSec: prof.elapsedSec,
                engineFrameCount: prof.frameCount,
                cpuAvg: prof.phases.cpuTotalMs.avg,
                cpuMax: prof.phases.cpuTotalMs.max,
                stationMax: prof.phases.stationMs.max,
                chunkMax: prof.phases.chunkRebuildMs.max,
                terrainMax: prof.phases.concentricTerrainMs.max,
                sampleS: recent?.trainS ?? 0
              })
              // Gently exercise camera modes mid-soak without teleporting
              if (durationSec >= 60) {
                modeSwitchIdx++
                if (modeSwitchIdx === 3) e.setCameraMode('exterior', false)
                else if (modeSwitchIdx === 5) e.setCameraMode('platform', false)
                else if (modeSwitchIdx === 7) e.setCameraMode('window', false)
              }
            }

            if (elapsedSec >= durationSec) {
              const endProf = e.getPerfProfile()
              const endDiag = e.getVisualDiagnostics()
              maxDrawCalls = Math.max(maxDrawCalls, endDiag.drawCalls)
              maxTriangles = Math.max(maxTriangles, endDiag.triangles)
              maxFloatingTrees = Math.max(maxFloatingTrees, endDiag.groundContactAudit?.floatingTreeCount ?? 0)
              maxOobTrees = Math.max(maxOobTrees, endDiag.groundContactAudit?.outOfTerrainBoundsTrees ?? 0)
              resolveSoak({
                elapsedSec: Math.round(elapsedSec * 100) / 100,
                deltas,
                spikes,
                timeline,
                startDiag: {
                  trainS: startDiag.trainS,
                  geo: startDiag.geometries,
                  tex: startDiag.textures,
                  ring1: startDiag.concentricTerrain?.ring1Rebuilds,
                  ring2: startDiag.concentricTerrain?.ring2Rebuilds
                },
                endDiag: {
                  trainS: endDiag.trainS,
                  geo: endDiag.geometries,
                  tex: endDiag.textures,
                  ring1: endDiag.concentricTerrain?.ring1Rebuilds,
                  ring2: endDiag.concentricTerrain?.ring2Rebuilds,
                  phase: endDiag.stationPhase,
                  nextStation: endDiag.nextStationName,
                  nextDist: endDiag.nextStationDistanceM
                },
                endProf,
                maxDrawCalls,
                maxTriangles,
                maxFloatingTrees,
                maxOobTrees
              })
              return
            }
            requestAnimationFrame(step)
          }
          requestAnimationFrame(step)
        }),
      SOAK_SECONDS
    )

    const soakStats = summarizeDeltas(soakData.deltas)
    // Rolling window (last 600 frames) measured independently from deltas to cross-check Engine.getPerfProfile().realFps!
    const last600 = soakData.deltas.slice(-600)
    const last600Stats = summarizeDeltas(last600)
    const engineRealFps = soakData.endProf.realFps
    const realFpsDiff = Math.round(Math.abs(engineRealFps - last600Stats.realFps) * 100) / 100

    console.log(
      `[SOAK] ${soakData.elapsedSec}s | frames=${soakStats.count} | traveled=${Math.round((soakData.endDiag.trainS - soakData.startDiag.trainS) * 10) / 10}m ` +
        `(s=${soakData.startDiag.trainS}->${soakData.endDiag.trainS}) | ring1Δ=${(soakData.endDiag.ring1 ?? 0) - (soakData.startDiag.ring1 ?? 0)} ` +
        `ring2Δ=${(soakData.endDiag.ring2 ?? 0) - (soakData.startDiag.ring2 ?? 0)}`
    )
    console.log(
      `[SOAK-FPS] avg=${soakStats.avgMs}ms p50=${soakStats.p50Ms}ms p95=${soakStats.p95Ms}ms p99=${soakStats.p99Ms}ms max=${soakStats.maxMs}ms ` +
        `(${soakStats.realFps}fps) | >25ms=${soakStats.over25} >38ms=${soakStats.over38} >50ms=${soakStats.over50}`
    )
    console.log(
      `[SOAK-PROF] Engine.realFps=${engineRealFps} vs last-600 measured=${last600Stats.realFps} (diff=${realFpsDiff}fps, window=${soakData.endProf.elapsedSec}s) | ` +
        `cpuAvg=${soakData.endProf.phases.cpuTotalMs.avg}ms cpuMax=${soakData.endProf.phases.cpuTotalMs.max}ms ` +
        `stationMax=${soakData.endProf.phases.stationMs.max}ms chunkMax=${soakData.endProf.phases.chunkRebuildMs.max}ms ` +
        `terrainMax=${soakData.endProf.phases.concentricTerrainMs.max}ms renderMax=${soakData.endProf.phases.renderSubmitMs.max}ms`
    )
    console.log(
      `[SOAK-MEM] geo=${soakData.startDiag.geo}->${soakData.endDiag.geo} (Δ=${soakData.endDiag.geo - soakData.startDiag.geo}) | ` +
        `tex=${soakData.startDiag.tex}->${soakData.endDiag.tex} (Δ=${soakData.endDiag.tex - soakData.startDiag.tex}) | ` +
        `maxDraws=${soakData.maxDrawCalls} maxTris=${soakData.maxTriangles} floatTrees=${soakData.maxFloatingTrees} oobTrees=${soakData.maxOobTrees}`
    )
    if (soakData.spikes.length > 0) {
      const topSpikes = [...soakData.spikes].sort((a, b) => b.dtMs - a.dtMs).slice(0, 8)
      console.log('[SOAK-TOP-SPIKES]', JSON.stringify(topSpikes))
    }

    // 3-Station Spawn + Dwell + Dispose GPU Resource Soak Check!
    // Visit Station 1 -> Station 2 -> Station 3 -> Station 4 -> return to Station 1 (same exact location & station style!)
    // so geoStart -> geoEnd and texStart -> texEnd compare identical world states after spawning & disposing 3 full stations!
    const threeStationSoak = await page.evaluate(async () => {
      const e = window.__CHILL_WINDOW_ENGINE__
      const waitFrames = (n) =>
        new Promise((res) => {
          let i = 0
          const f = () => (++i >= n ? res() : requestAnimationFrame(f))
          requestAnimationFrame(f)
        })

      e.setCameraMode('window', true)
      e.jumpToStationDwell(1)
      await waitFrames(10)
      const s1Start = e.getVisualDiagnostics()

      const hops = []
      for (const stIdx of [2, 3, 4, 1]) {
        e.jumpToStationDwell(stIdx)
        await waitFrames(12)
        const d = e.getVisualDiagnostics()
        hops.push({ stIdx, station: d.nextStationName, geo: d.geometries, tex: d.textures, draws: d.drawCalls })
      }
      const s1End = hops[hops.length - 1]
      return {
        geoStart: s1Start.geometries,
        texStart: s1Start.textures,
        geoEnd: s1End.geo,
        texEnd: s1End.tex,
        geoDelta: s1End.geo - s1Start.geometries,
        texDelta: s1End.tex - s1Start.textures,
        hops
      }
    })
    console.log(
      `[3-STATION-SOAK] geo=${threeStationSoak.geoStart}->${threeStationSoak.geoEnd} (Δ=${threeStationSoak.geoDelta}) | ` +
        `tex=${threeStationSoak.texStart}->${threeStationSoak.texEnd} (Δ=${threeStationSoak.texDelta}) | hops=${JSON.stringify(threeStationSoak.hops)}`
    )

    // Save 3 Retina screenshots (only in soak mode)
    const screenshots = []
    if (MODE === 'soak') {
      const shotDefs = [
        {
          file: 's2-01-window.png',
          setup: () => {
            const e = window.__CHILL_WINDOW_ENGINE__
            e.setActiveDrawer('none')
            e.setRouteDistanceForTest(2 * 3000 + 1780)
            e.setClimateForTest({ localSolarTime: 16.05, weather: 'clear', wetness: 0.28, snowCover: 0.02, freezeClock: true })
            e.setCarriage('lounge', true)
            e.setCameraMode('window', true)
          }
        },
        {
          file: 's2-02-exterior-viaduct.png',
          setup: () => {
            const e = window.__CHILL_WINDOW_ENGINE__
            e.setActiveDrawer('none')
            e.setRouteDistanceForTest(11470)
            e.setClimateForTest({ localSolarTime: 15.65, weather: 'clear', wetness: 0.06, snowCover: 0.86, freezeClock: true })
            e.setCarriage('lounge', true)
            e.setCameraMode('exterior', true)
          }
        },
        {
          file: 's2-03-station-platform.png',
          setup: () => {
            const e = window.__CHILL_WINDOW_ENGINE__
            e.setActiveDrawer('none')
            e.jumpToStationDwell(3)
            e.setClimateForTest({ localSolarTime: 18.2, weather: 'rain', wetness: 0.94, snowCover: 0.02, freezeClock: true })
            e.setCameraMode('platform', true)
          }
        }
      ]
      for (const sd of shotDefs) {
        await page.evaluate(sd.setup)
        await sampleFrames(page, 10, 4)
        const outPath = resolve(OUT_DIR, sd.file)
        await page.screenshot({ path: outPath })
        const bytes = statSync(outPath).size
        const d = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics())
        screenshots.push({ file: sd.file, path: outPath, bytes, draws: d.drawCalls, tris: d.triangles, backend: d.backend })
        console.log(`[SHOT] ${sd.file} (${bytes} bytes) | draws=${d.drawCalls} tris=${d.triangles}`)
      }
    }

    await browser.close()

    // Hard Acceptance Assertions (in soak mode)
    if (MODE === 'soak') {
      if (soakStats.avgMs > 17.5) assertionFailures.push(`avgMs=${soakStats.avgMs}ms exceeded 17.5ms`)
      if (soakStats.p95Ms > 18.5) assertionFailures.push(`p95Ms=${soakStats.p95Ms}ms exceeded 18.5ms`)
      if (soakStats.maxMs > 38.0) assertionFailures.push(`maxMs=${soakStats.maxMs}ms exceeded 38.0ms`)
      if (realFpsDiff > 2.0) assertionFailures.push(`Engine.realFps=${engineRealFps} drifted by ${realFpsDiff}fps vs measured ${last600Stats.realFps}fps`)
      if (Math.abs(threeStationSoak.geoDelta) > 2) assertionFailures.push(`3-station geoDelta=${threeStationSoak.geoDelta} exceeded ±2`)
      if (Math.abs(threeStationSoak.texDelta) > 2) assertionFailures.push(`3-station texDelta=${threeStationSoak.texDelta} exceeded ±2`)
      if (soakData.maxFloatingTrees !== 0 || soakData.maxOobTrees !== 0) {
        assertionFailures.push(`Tree contact invariant broken: floating=${soakData.maxFloatingTrees}, oob=${soakData.maxOobTrees}`)
      }
      if (soakData.maxDrawCalls > 220) assertionFailures.push(`maxDrawCalls=${soakData.maxDrawCalls} exceeded 220`)
      if (consoleErrors.length > 0) assertionFailures.push(`consoleErrors=${consoleErrors.length}`)
      if (consoleWarnings.length > 0) assertionFailures.push(`consoleWarnings=${consoleWarnings.length}`)
      if (pageErrors.length > 0) assertionFailures.push(`pageErrors=${pageErrors.length}`)
    }

    const report = {
      label: LABEL,
      mode: MODE,
      timestamp: new Date().toISOString(),
      bootMs,
      bootDiag: {
        backend: bootDiag.backend,
        viewport: bootDiag.viewport,
        dpr: bootDiag.dpr,
        msaaSamples: bootDiag.msaaSamples,
        fxaaActive: bootDiag.fxaaActive,
        bloomActive: bootDiag.bloomActive
      },
      isolationResults,
      soak: {
        elapsedSec: soakData.elapsedSec,
        stats: soakStats,
        last600Stats,
        engineRealFps,
        realFpsDiff,
        startDiag: soakData.startDiag,
        endDiag: soakData.endDiag,
        maxDrawCalls: soakData.maxDrawCalls,
        maxTriangles: soakData.maxTriangles,
        maxFloatingTrees: soakData.maxFloatingTrees,
        maxOobTrees: soakData.maxOobTrees,
        phases: soakData.endProf.phases,
        topSpikes: [...soakData.spikes].sort((a, b) => b.dtMs - a.dtMs).slice(0, 12),
        timeline: soakData.timeline
      },
      threeStationSoak,
      screenshots,
      consoleErrors,
      consoleWarnings,
      pageErrors,
      assertionFailures
    }

    const reportPath = resolve(OUT_DIR, `${LABEL}.json`)
    writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8')
    console.log(`[REPORT] Saved to ${reportPath}`)
    if (consoleErrors.length) console.error('Console errors:', consoleErrors)
    if (consoleWarnings.length) console.error('Console warnings:', consoleWarnings)
    if (pageErrors.length) console.error('Page errors:', pageErrors)
    if (assertionFailures.length) {
      console.error('ASSERTION FAILURES:', assertionFailures)
      process.exitCode = 1
    } else if (MODE === 'soak') {
      console.log('ALL STAGE 2 HARD ACCEPTANCE GATES PASSED!')
    }
  } finally {
    server.kill('SIGTERM')
  }
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
